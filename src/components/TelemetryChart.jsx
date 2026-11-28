import { useEffect, useRef } from 'react';
import { CHANNEL_PALETTE } from '../rf/engine';

export default function TelemetryChart({ history, config }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 138;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#0b1018';
    ctx.fillRect(0, 0, width, height);

    const padL = 42;
    const padR = 14;
    const padT = 14;
    const padB = 20;
    const plotW = Math.max(width - padL - padR, 20);
    const plotH = Math.max(height - padT - padB, 20);

    const minDbm = -108;
    const maxDbm = -32;
    const yForDbm = (dbm) => {
      const t = (dbm - minDbm) / (maxDbm - minDbm);
      return padT + plotH * (1 - Math.max(0, Math.min(1, t)));
    };

    // Horizontal grid & labels
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    const ticks = [-100, -80, -60, -40];
    for (let i = 0; i < ticks.length; i++) {
      const y = yForDbm(ticks[i]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.fillText(`${ticks[i]}`, padL - 6, y + 3);
    }

    // Min RSSI drop threshold line
    const dropY = yForDbm(config.minRssiDbm);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, dropY);
    ctx.lineTo(width - padR, dropY);
    ctx.stroke();
    ctx.setLineDash([]);

    if (history.length >= 2) {
      const stepX = plotW / Math.max(history.length - 1, 1);

      // Best neighbor RSSI (dashed muted line)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < history.length; i++) {
        const val = history[i].neighborRssi;
        if (val == null) {
          started = false;
          continue;
        }
        const x = padL + i * stepX;
        const y = yForDbm(val);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Serving RSSI colored per segment by serving channel
      ctx.lineWidth = 2.2;
      for (let i = 1; i < history.length; i++) {
        const prev = history[i - 1];
        const curr = history[i];
        if (prev.servingRssi == null || curr.servingRssi == null) continue;
        const x1 = padL + (i - 1) * stepX;
        const y1 = yForDbm(prev.servingRssi);
        const x2 = padL + i * stepX;
        const y2 = yForDbm(curr.servingRssi);
        const color = CHANNEL_PALETTE[curr.servingChannel]?.hex || '#22c55e';
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      const last = history[history.length - 1];
      if (last.servingRssi != null) {
        const lx = padL + (history.length - 1) * stepX;
        const ly = yForDbm(last.servingRssi);
        const dotColor = CHANNEL_PALETTE[last.servingChannel]?.hex || '#22c55e';
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Drop markers
      for (let i = 0; i < history.length; i++) {
        if (history[i].status === 'DROPPED' && (i === 0 || history[i - 1].status !== 'DROPPED')) {
          const x = padL + i * stepX;
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, padT);
          ctx.lineTo(x, padT + plotH);
          ctx.stroke();
        }
      }
    }

    // Legend
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('RSSI (dBm)  — Serving   --- Best Neighbor   --- Drop Floor', padL + 4, height - 5);

    ctx.restore();
  }, [history, config.minRssiDbm]);

  return <canvas ref={canvasRef} className="telemetry-canvas" />;
}
