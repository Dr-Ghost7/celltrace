import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  CHANNEL_PALETTE,
  OBSTACLE_MATERIALS,
  WORLD_H,
  WORLD_W,
  evaluatePoint,
} from '../rf/engine';

const HEAT_W = 125;
const HEAT_H = 78;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerpColor(c1, c2, t) {
  const k = clamp(t, 0, 1);
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k),
  ];
}

function rssiToRgb(rssi) {
  // -102 dBm (dead) -> -86 (weak blue) -> -70 (fair green) -> -52 (strong yellow) -> orange peak
  if (rssi <= -102) return [13, 14, 17];
  if (rssi <= -86) return lerpColor([24, 24, 52], [37, 99, 235], (rssi + 102) / 16);
  if (rssi <= -70) return lerpColor([37, 99, 235], [16, 185, 129], (rssi + 86) / 16);
  if (rssi <= -52) return lerpColor([16, 185, 129], [234, 179, 8], (rssi + 70) / 18);
  return lerpColor([234, 179, 8], [249, 115, 22], (rssi + 52) / 18);
}

function sinrToRgb(sinr) {
  // -6 dB (interference clash) -> 3 dB (marginal) -> 12 dB (good) -> 24 dB (clean)
  if (sinr <= -5) return [127, 29, 29];
  if (sinr <= 2) return lerpColor([185, 28, 28], [234, 88, 12], (sinr + 5) / 7);
  if (sinr <= 10) return lerpColor([234, 88, 12], [234, 179, 8], (sinr - 2) / 8);
  if (sinr <= 22) return lerpColor([234, 179, 8], [16, 185, 129], (sinr - 10) / 12);
  return [16, 185, 129];
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export default function RfCanvas({
  towers,
  obstacles,
  path,
  config,
  simState,
  heatmapMode,
  tool,
  obstacleMaterial,
  selectedTowerId,
  selectedObstacleId,
  showIntro,
  onDismissIntro,
  onSelectTower,
  onSelectObstacle,
  onMoveTower,
  onMoveUe,
  onMoveWaypoint,
  onAddTower,
  onAddObstacle,
  onAddWaypoint,
  onFinishPath,
}) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const [draftRect, setDraftRect] = useState(null);
  const [hoverInfo, setHoverInfo] = useState(null);

  // Pre-render the RF heatmap offscreen whenever topology or RF parameters change.
  const heatmapCanvas = useMemo(() => {
    if (heatmapMode === 'none') return null;

    const off = document.createElement('canvas');
    off.width = HEAT_W;
    off.height = HEAT_H;
    const ctx = off.getContext('2d');
    const img = ctx.createImageData(HEAT_W, HEAT_H);
    const data = img.data;

    const stepX = WORLD_W / HEAT_W;
    const stepY = WORLD_H / HEAT_H;

    for (let py = 0; py < HEAT_H; py++) {
      const wy = (py + 0.5) * stepY;
      for (let px = 0; px < HEAT_W; px++) {
        const wx = (px + 0.5) * stepX;
        const idx = (py * HEAT_W + px) * 4;
        const res = evaluatePoint(wx, wy, towers, obstacles, config, true);
        const best = res.bestCell;

        if (!best) {
          data[idx] = 10;
          data[idx + 1] = 15;
          data[idx + 2] = 24;
          data[idx + 3] = 255;
          continue;
        }

        let rgb;
        let alpha = 150;

        if (heatmapMode === 'rssi') {
          rgb = rssiToRgb(best.rssi);
          alpha = best.rssi < config.minRssiDbm ? 105 : 165;
        } else if (heatmapMode === 'sinr') {
          rgb = sinrToRgb(best.sinr);
          alpha = 165;
        } else {
          const chColor = CHANNEL_PALETTE[best.channel]?.hex || '#38bdf8';
          const base = hexToRgb(chColor);
          const strength = clamp((best.rssi + 102) / 55, 0.12, 1);
          rgb = [
            Math.round(base[0] * strength),
            Math.round(base[1] * strength),
            Math.round(base[2] * strength),
          ];
          alpha = best.rssi < config.minRssiDbm ? 75 : 155;
        }

        data[idx] = rgb[0];
        data[idx + 1] = rgb[1];
        data[idx + 2] = rgb[2];
        data[idx + 3] = alpha;
      }
    }

    ctx.putImageData(img, 0, 0);
    return off;
  }, [towers, obstacles, config, heatmapMode]);

  function toWorldCoords(clientX, clientY) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = clamp(((clientX - rect.left) / rect.width) * WORLD_W, 0, WORLD_W);
    const y = clamp(((clientY - rect.top) / rect.height) * WORLD_H, 0, WORLD_H);
    return { x, y };
  }

  function handlePointerDown(e) {
    if (e.button === 2) {
      if (tool === 'draw-path') {
        onFinishPath();
      }
      return;
    }

    const pt = toWorldCoords(e.clientX, e.clientY);

    if (tool === 'add-tower') {
      onAddTower(Math.round(pt.x), Math.round(pt.y));
      return;
    }

    if (tool === 'draw-path') {
      onAddWaypoint({ x: Math.round(pt.x), y: Math.round(pt.y) });
      return;
    }

    if (tool === 'add-obstacle') {
      dragRef.current = { type: 'new-obstacle', startX: pt.x, startY: pt.y };
      setDraftRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Select / drag mode: check UE first, then towers, then waypoints, then obstacles.
    const ueDist = Math.hypot(pt.x - simState.ue.x, pt.y - simState.ue.y);
    if (ueDist <= 18) {
      dragRef.current = { type: 'ue' };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    for (let i = towers.length - 1; i >= 0; i--) {
      const t = towers[i];
      if (Math.hypot(pt.x - t.x, pt.y - t.y) <= 20) {
        onSelectTower(t.id);
        onSelectObstacle(null);
        dragRef.current = { type: 'tower', id: t.id };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    for (let i = 0; i < path.length; i++) {
      if (Math.hypot(pt.x - path[i].x, pt.y - path[i].y) <= 12) {
        dragRef.current = { type: 'waypoint', index: i };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const ob = obstacles[i];
      if (pt.x >= ob.x && pt.x <= ob.x + ob.w && pt.y >= ob.y && pt.y <= ob.y + ob.h) {
        onSelectObstacle(ob.id);
        onSelectTower(null);
        dragRef.current = {
          type: 'obstacle',
          id: ob.id,
          offsetX: pt.x - ob.x,
          offsetY: pt.y - ob.y,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    onSelectTower(null);
    onSelectObstacle(null);
  }

  function handlePointerMove(e) {
    const pt = toWorldCoords(e.clientX, e.clientY);

    const probe = evaluatePoint(pt.x, pt.y, towers, obstacles, config, true);
    setHoverInfo({
      x: Math.round(pt.x),
      y: Math.round(pt.y),
      best: probe.bestCell,
    });

    const drag = dragRef.current;
    if (!drag) return;

    if (drag.type === 'ue') {
      onMoveUe(Math.round(pt.x), Math.round(pt.y));
    } else if (drag.type === 'tower') {
      onMoveTower(drag.id, Math.round(pt.x), Math.round(pt.y));
    } else if (drag.type === 'waypoint') {
      onMoveWaypoint(drag.index, Math.round(pt.x), Math.round(pt.y));
    } else if (drag.type === 'obstacle') {
      const ob = obstacles.find((o) => o.id === drag.id);
      if (ob) {
        const nx = clamp(Math.round(pt.x - drag.offsetX), 0, WORLD_W - ob.w);
        const ny = clamp(Math.round(pt.y - drag.offsetY), 0, WORLD_H - ob.h);
        onMoveTower(null, null, null, { id: drag.id, x: nx, y: ny });
      }
    } else if (drag.type === 'new-obstacle') {
      const x = Math.min(drag.startX, pt.x);
      const y = Math.min(drag.startY, pt.y);
      const w = Math.abs(pt.x - drag.startX);
      const h = Math.abs(pt.y - drag.startY);
      setDraftRect({ x, y, w, h });
    }
  }

  function handlePointerUp(e) {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.type === 'new-obstacle' && draftRect) {
      if (draftRect.w >= 16 && draftRect.h >= 16) {
        onAddObstacle({
          x: Math.round(draftRect.x),
          y: Math.round(draftRect.y),
          w: Math.round(draftRect.w),
          h: Math.round(draftRect.h),
        });
      }
      setDraftRect(null);
    }

    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(WORLD_W * dpr);
    const targetH = Math.round(WORLD_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background fill
    ctx.fillStyle = '#0d0e11';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Heatmap layer
    if (heatmapCanvas) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(heatmapCanvas, 0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }

    // Subtle 50m / 100m coordinate grid
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_W; x += 50) {
      ctx.strokeStyle = x % 100 === 0 ? 'rgba(244, 241, 234, 0.08)' : 'rgba(244, 241, 234, 0.03)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_H);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD_H; y += 50) {
      ctx.strokeStyle = y % 100 === 0 ? 'rgba(244, 241, 234, 0.08)' : 'rgba(244, 241, 234, 0.03)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
      ctx.stroke();
    }

    // Obstacles / buildings
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      const mat = OBSTACLE_MATERIALS[ob.material] || OBSTACLE_MATERIALS.concrete;
      const isSelected = ob.id === selectedObstacleId;

      ctx.fillStyle = mat.fill;
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);

      ctx.strokeStyle = isSelected ? '#f8fafc' : mat.stroke;
      ctx.lineWidth = isSelected ? 2 : 1.25;
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);

      if (ob.w >= 48 && ob.h >= 24) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`-${ob.lossDb ?? mat.lossDb} dB`, ob.x + 6, ob.y + 15);
      }
    }

    if (draftRect) {
      const mat = OBSTACLE_MATERIALS[obstacleMaterial] || OBSTACLE_MATERIALS.concrete;
      ctx.fillStyle = mat.fill;
      ctx.fillRect(draftRect.x, draftRect.y, draftRect.w, draftRect.h);
      ctx.strokeStyle = '#f8fafc';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(draftRect.x, draftRect.y, draftRect.w, draftRect.h);
      ctx.setLineDash([]);
    }

    // Drive-test path
    if (path.length >= 1) {
      ctx.save();
      if (path.length >= 2) {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(path[0].x, path[0].y);
        for (let i = 1; i < path.length; i++) {
          ctx.lineTo(path[i].x, path[i].y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      for (let i = 0; i < path.length; i++) {
        const wp = path[i];
        ctx.fillStyle = i === 0 ? '#818cf8' : '#f4f1ea';
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0d0e11';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Serving & interfering RF links to UE
    const ue = simState.ue;
    const servingCell = simState.lastEval?.serving;
    const servingTower = servingCell
      ? towers.find((t) => t.id === servingCell.towerId)
      : null;

    if (servingTower && simState.status !== 'DROPPED') {
      // Draw co-channel interfering rays first
      for (let i = 0; i < towers.length; i++) {
        const t = towers[i];
        if (!t.active || t.id === servingTower.id || t.channel !== servingTower.channel) {
          continue;
        }
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(ue.x, ue.y);
        ctx.stroke();
        ctx.restore();
      }

      // Draw serving link
      const chHex = CHANNEL_PALETTE[servingTower.channel]?.hex || '#22c55e';
      ctx.save();
      ctx.strokeStyle = simState.status === 'HANDOFF_PENDING' ? '#fbbf24' : chHex;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(servingTower.x, servingTower.y);
      ctx.lineTo(ue.x, ue.y);
      ctx.stroke();
      ctx.restore();
    }

    // Towers
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      const palette = CHANNEL_PALETTE[t.channel] || CHANNEL_PALETTE[1];
      const isSelected = t.id === selectedTowerId;
      const isServing = servingTower?.id === t.id;

      ctx.save();
      if (!t.active) {
        ctx.globalAlpha = 0.42;
      }

      // Sector wedges / directional indicators
      if (t.mode === '3-sector') {
        const rot = t.rotationDeg || 0;
        const radius = 58;
        const sectorNames = ['A', 'B', 'C'];
        for (let s = 0; s < 3; s++) {
          const centerDeg = rot + s * 120;
          const startRad = ((centerDeg - 60) * Math.PI) / 180;
          const endRad = ((centerDeg + 60) * Math.PI) / 180;
          const boreRad = (centerDeg * Math.PI) / 180;
          const activeSector =
            isServing && servingCell?.sectorIndex === s;

          ctx.fillStyle = activeSector ? palette.soft : 'rgba(148, 163, 184, 0.05)';
          ctx.beginPath();
          ctx.moveTo(t.x, t.y);
          ctx.arc(t.x, t.y, radius, startRad, endRad);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = activeSector ? palette.hex : 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = activeSector ? 1.4 : 1;
          ctx.beginPath();
          ctx.moveTo(t.x, t.y);
          ctx.lineTo(t.x + Math.cos(startRad) * radius, t.y + Math.sin(startRad) * radius);
          ctx.stroke();

          ctx.fillStyle = activeSector ? '#f8fafc' : '#94a3b8';
          ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillText(
            sectorNames[s],
            t.x + Math.cos(boreRad) * 36 - 3,
            t.y + Math.sin(boreRad) * 36 + 3
          );
        }
      } else {
        ctx.strokeStyle = isServing ? palette.hex : 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 26, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Selection ring
      if (isSelected) {
        ctx.strokeStyle = '#f4f1ea';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 17, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Tower core marker
      ctx.fillStyle = '#121316';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.hex;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Tower triangle mast glyph
      ctx.fillStyle = palette.hex;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y - 6);
      ctx.lineTo(t.x - 5, t.y + 5);
      ctx.lineTo(t.x + 5, t.y + 5);
      ctx.closePath();
      ctx.fill();

      // Label pill
      ctx.fillStyle = 'rgba(13, 14, 17, 0.88)';
      ctx.fillRect(t.x - 34, t.y + 15, 68, 20);
      ctx.fillStyle = '#f4f1ea';
      ctx.font = '600 12.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${t.label} · C${t.channel}`, t.x, t.y + 29);
      ctx.textAlign = 'left';

      ctx.restore();
    }

    // UE (Phone)
    ctx.save();
    const isDropped = simState.status === 'DROPPED';
    const isPending = simState.status === 'HANDOFF_PENDING';
    const ueRingColor = isDropped ? '#ef4444' : isPending ? '#fbbf24' : '#22c55e';

    // Handoff TTT radial progress arc
    if (isPending && config.tttSec > 0) {
      const pct = clamp(simState.tttTimer / config.tttSec, 0, 1);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ue.x, ue.y, 16, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = isDropped ? 'rgba(239, 68, 68, 0.18)' : 'rgba(34, 197, 94, 0.16)';
    ctx.beginPath();
    ctx.arc(ue.x, ue.y, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = ueRingColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ue.x, ue.y, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(13, 14, 17, 0.9)';
    ctx.fillRect(ue.x - 32, ue.y - 33, 64, 19);
    ctx.fillStyle = ueRingColor;
    ctx.font = '700 12.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isDropped ? 'NO SVC' : servingCell?.label || 'UE', ue.x, ue.y - 19);
    ctx.textAlign = 'left';
    ctx.restore();

    // Scale bar (100m)
    ctx.save();
    ctx.fillStyle = 'rgba(13, 14, 17, 0.84)';
    ctx.fillRect(14, WORLD_H - 36, 124, 24);
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(22, WORLD_H - 19);
    ctx.lineTo(122, WORLD_H - 19);
    ctx.moveTo(22, WORLD_H - 23);
    ctx.lineTo(22, WORLD_H - 19);
    ctx.moveTo(122, WORLD_H - 23);
    ctx.lineTo(122, WORLD_H - 19);
    ctx.stroke();
    ctx.fillStyle = '#d4d4d8';
    ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('100 m', 52, WORLD_H - 23);
    ctx.restore();

    ctx.restore();
  }, [
    heatmapCanvas,
    towers,
    obstacles,
    path,
    simState,
    config.tttSec,
    selectedTowerId,
    selectedObstacleId,
    draftRect,
    obstacleMaterial,
  ]);

  const cursorClass =
    tool === 'add-tower' || tool === 'add-obstacle' || tool === 'draw-path'
      ? 'cursor-crosshair'
      : 'cursor-grab';

  return (
    <div className="canvas-shell">
      {showIntro && (
        <div className="canvas-tip">
          <span>Drag the phone or towers · Click a tower to change channel</span>
          <button
            type="button"
            className="tip-close"
            onClick={onDismissIntro}
            aria-label="Dismiss tip"
          >
            <X size={12} />
          </button>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className={`rf-canvas ${cursorClass}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setHoverInfo(null)}
        onContextMenu={(e) => e.preventDefault()}
        onDoubleClick={() => {
          if (tool === 'draw-path') onFinishPath();
        }}
      />
      <div className="canvas-probe">
        <span>
          {hoverInfo ? (
            <>
              ({hoverInfo.x}m, {hoverInfo.y}m)
              {hoverInfo.best
                ? ` | Best ${hoverInfo.best.label} · Signal ${hoverInfo.best.rssi.toFixed(1)} dBm · Quality ${hoverInfo.best.sinr.toFixed(1)} dB`
                : ' | No active tower'}
            </>
          ) : (
            'Drag the phone or towers directly · Right-click or double-click finishes path drawing'
          )}
        </span>

        <div className="map-legend">
          {heatmapMode === 'rssi' && (
            <span className="legend-item">
              <span className="grad-bar grad-rssi" />
              <span>Weak -100 to Strong -45 dBm</span>
            </span>
          )}
          {heatmapMode === 'sinr' && (
            <span className="legend-item">
              <span className="grad-bar grad-sinr" />
              <span>Clash &lt;0 to Clean 20+ dB</span>
            </span>
          )}
          {heatmapMode === 'best' && (
            <span className="legend-item">
              {[1, 2, 3, 4].map((ch) => (
                <span key={ch} className="ch-chip">
                  <span
                    className="ch-dot"
                    style={{ backgroundColor: CHANNEL_PALETTE[ch].hex }}
                  />
                  C{ch}
                </span>
              ))}
            </span>
          )}
          <span className="legend-sep" />
          <span className="legend-item">
            <span className="sym-line sym-interf" />
            <span>Interference</span>
          </span>
        </div>
      </div>
    </div>
  );
}
