export const WORLD_W = 1000;
export const WORLD_H = 620;

export const NOISE_FLOOR_DBM = -102;
export const D0_METERS = 10;

export const CHANNEL_PALETTE = {
  1: { hex: '#38bdf8', soft: 'rgba(56, 189, 248, 0.18)', label: 'CH 1' },
  2: { hex: '#34d399', soft: 'rgba(52, 211, 153, 0.18)', label: 'CH 2' },
  3: { hex: '#fbbf24', soft: 'rgba(251, 191, 36, 0.18)', label: 'CH 3' },
  4: { hex: '#f472b6', soft: 'rgba(244, 114, 182, 0.18)', label: 'CH 4' },
};

export const OBSTACLE_MATERIALS = {
  concrete: { label: 'Concrete', lossDb: 14, fill: 'rgba(71, 85, 105, 0.72)', stroke: '#94a3b8' },
  brick: { label: 'Brick', lossDb: 9, fill: 'rgba(154, 52, 18, 0.52)', stroke: '#ea580c' },
  glass: { label: 'Glass', lossDb: 4, fill: 'rgba(56, 189, 248, 0.22)', stroke: '#7dd3fc' },
};

export const DEFAULT_CONFIG = {
  freqMhz: 1800,
  pathLossExp: 3.3,
  shadowSigmaDb: 2.0,
  hysteresisDb: 4.0,
  tttSec: 0.6,
  minRssiDbm: -94,
  minSinrDb: 0,
  dropGraceSec: 1.0,
  pingPongWindowSec: 5.0,
  speedMps: 22,
  loopPath: true,
};

export function dbmToMw(dbm) {
  return Math.pow(10, dbm / 10);
}

export function mwToDbm(mw) {
  if (mw <= 0) return -140;
  return 10 * Math.log10(mw);
}

function hash2D(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Smooth value noise in [-1, 1] scaled by sigma to emulate spatial slow fading.
export function spatialShadowDb(x, y, sigmaDb) {
  if (!sigmaDb || sigmaDb <= 0) return 0;
  const scale = 38;
  const gx = x / scale;
  const gy = y / scale;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);

  const v = a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  return (v * 2 - 1) * sigmaDb;
}

// Liang-Barsky / slab intersection between segment (x1,y1)-(x2,y2) and rect.
export function segmentIntersectsRect(x1, y1, x2, y2, rect) {
  const minX = rect.x;
  const maxX = rect.x + rect.w;
  const minY = rect.y;
  const maxY = rect.y + rect.h;

  const dx = x2 - x1;
  const dy = y2 - y1;

  let t0 = 0;
  let t1 = 1;

  const p = [-dx, dx, -dy, dy];
  const q = [x1 - minX, maxX - x1, y1 - minY, maxY - y1];

  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

export function computeObstacleLossDb(tx, ty, rx, ry, obstacles) {
  if (!obstacles || obstacles.length === 0) return 0;
  let loss = 0;
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    if (segmentIntersectsRect(tx, ty, rx, ry, ob)) {
      loss += ob.lossDb ?? OBSTACLE_MATERIALS[ob.material]?.lossDb ?? 12;
    }
  }
  return loss;
}

function wrapAngleDeg(deg) {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  return a;
}

// Simplified 3GPP horizontal sector antenna pattern (68 deg HPBW, 20 dB FBR, +3 dBi boresight).
export function sectorAntennaGainDb(tower, sectorIndex, rx, ry) {
  if (tower.mode !== '3-sector') return 0;
  const angleToUe = (Math.atan2(ry - tower.y, rx - tower.x) * 180) / Math.PI;
  const boresight = (tower.rotationDeg || 0) + sectorIndex * 120;
  const phi = wrapAngleDeg(angleToUe - boresight);
  const atten = Math.min(12 * Math.pow(phi / 68, 2), 20);
  return 3 - atten;
}

export function referencePathLossDb(freqMhz) {
  return 20 * Math.log10(D0_METERS) + 20 * Math.log10(freqMhz) - 27.55;
}

export function evaluatePoint(x, y, towers, obstacles, config, includeFading = true) {
  const pl0 = referencePathLossDb(config.freqMhz);
  const fadingDb = includeFading ? spatialShadowDb(x, y, config.shadowSigmaDb) : 0;
  const noiseMw = dbmToMw(NOISE_FLOOR_DBM);

  const cells = [];

  for (let i = 0; i < towers.length; i++) {
    const t = towers[i];
    if (!t.active) continue;

    const dx = x - t.x;
    const dy = y - t.y;
    const dist = Math.max(Math.hypot(dx, dy), 5);
    const distLoss = pl0 + 10 * config.pathLossExp * Math.log10(dist / D0_METERS);
    const obLoss = computeObstacleLossDb(t.x, t.y, x, y, obstacles);
    const baseRssi = t.txPowerDbm - distLoss - obLoss + fadingDb;

    if (t.mode === '3-sector') {
      const sectorNames = ['A', 'B', 'C'];
      for (let s = 0; s < 3; s++) {
        const gain = sectorAntennaGainDb(t, s, x, y);
        const rssi = baseRssi + gain;
        cells.push({
          cellId: `${t.id}-S${s}`,
          towerId: t.id,
          label: `${t.label}-${sectorNames[s]}`,
          channel: t.channel,
          sectorIndex: s,
          rssi,
          signalMw: dbmToMw(rssi),
          dist,
          obLoss,
        });
      }
    } else {
      cells.push({
        cellId: t.id,
        towerId: t.id,
        label: t.label,
        channel: t.channel,
        sectorIndex: null,
        rssi: baseRssi,
        signalMw: dbmToMw(baseRssi),
        dist,
        obLoss,
      });
    }
  }

  // Compute co-channel interference from cells belonging to other towers on the same channel.
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    let interfMw = 0;
    for (let j = 0; j < cells.length; j++) {
      const other = cells[j];
      if (other.towerId !== c.towerId && other.channel === c.channel) {
        interfMw += other.signalMw;
      }
    }
    const sinr = 10 * Math.log10(c.signalMw / (interfMw + noiseMw));
    c.interferenceDbm = interfMw > 0 ? mwToDbm(interfMw) : -140;
    c.sinr = sinr;
  }

  cells.sort((a, b) => b.rssi - a.rssi);
  const bestCell = cells[0] || null;
  const secondCell = cells[1] || null;

  return {
    cells,
    bestCell,
    secondCell,
    fadingDb,
  };
}

export function createInitialSimState(ueStart = { x: 140, y: 310 }) {
  return {
    simTime: 0,
    ue: { x: ueStart.x, y: ueStart.y },
    pathIndex: 0,
    pathSegmentProgress: 0,
    status: 'IDLE', // IDLE | CONNECTED | HANDOFF_PENDING | DROPPED
    servingCellId: null,
    candidateCellId: null,
    tttTimer: 0,
    unhealthyTimer: 0,
    prevCellId: null,
    lastHandoffTime: -999,
    handoffCount: 0,
    pingPongCount: 0,
    dropCount: 0,
    events: [],
    history: [],
    lastEval: null,
  };
}

function appendEvent(events, evt) {
  return [evt, ...events].slice(0, 60);
}

export function stepSimulation(prev, towers, obstacles, config, path, dt, isPlaying) {
  let {
    simTime,
    ue,
    pathIndex,
    pathSegmentProgress,
    status,
    servingCellId,
    candidateCellId,
    tttTimer,
    unhealthyTimer,
    prevCellId,
    lastHandoffTime,
    handoffCount,
    pingPongCount,
    dropCount,
    events,
    history,
  } = prev;

  simTime += dt;

  if (isPlaying && path && path.length >= 2) {
    let remainingDist = config.speedMps * dt;
    let nextUe = { ...ue };
    let idx = pathIndex;

    if (idx >= path.length - 1) {
      idx = config.loopPath ? 0 : path.length - 2;
      if (config.loopPath) {
        nextUe = { ...path[0] };
      }
    }

    let guard = 0;
    while (remainingDist > 0 && idx < path.length - 1 && guard < 20) {
      guard++;
      const target = path[idx + 1];
      const dx = target.x - nextUe.x;
      const dy = target.y - nextUe.y;
      const segLen = Math.hypot(dx, dy);

      if (segLen <= 0.001) {
        idx++;
        continue;
      }

      if (remainingDist >= segLen) {
        nextUe = { x: target.x, y: target.y };
        remainingDist -= segLen;
        idx++;
        if (idx >= path.length - 1) {
          if (config.loopPath) {
            idx = 0;
            nextUe = { ...path[0] };
          } else {
            remainingDist = 0;
          }
        }
      } else {
        const ratio = remainingDist / segLen;
        nextUe = {
          x: nextUe.x + dx * ratio,
          y: nextUe.y + dy * ratio,
        };
        remainingDist = 0;
      }
    }

    ue = nextUe;
    pathIndex = idx;
  }

  const evalRes = evaluatePoint(ue.x, ue.y, towers, obstacles, config, true);
  const { cells, bestCell } = evalRes;

  const findCell = (id) => (id ? cells.find((c) => c.cellId === id) || null : null);
  let serving = findCell(servingCellId);

  if (!bestCell) {
    if (servingCellId && status !== 'DROPPED') {
      dropCount += 1;
      events = appendEvent(events, {
        id: `${simTime.toFixed(2)}-drop`,
        time: simTime,
        type: 'DROP',
        detail: 'No active towers in range',
      });
    }
    servingCellId = null;
    candidateCellId = null;
    tttTimer = 0;
    unhealthyTimer = 0;
    status = 'DROPPED';
  } else if (!serving) {
    // Initial attach or re-attach after drop requires small attach margin.
    const canAttach =
      bestCell.rssi >= config.minRssiDbm + 2 && bestCell.sinr >= config.minSinrDb + 1;
    if (canAttach) {
      const wasDropped = status === 'DROPPED';
      servingCellId = bestCell.cellId;
      serving = bestCell;
      candidateCellId = null;
      tttTimer = 0;
      unhealthyTimer = 0;
      status = 'CONNECTED';
      events = appendEvent(events, {
        id: `${simTime.toFixed(2)}-attach`,
        time: simTime,
        type: wasDropped ? 'RECONNECT' : 'ATTACH',
        detail: `${bestCell.label} (${bestCell.rssi.toFixed(1)} dBm, SINR ${bestCell.sinr.toFixed(1)} dB)`,
      });
    } else {
      status = 'DROPPED';
      servingCellId = null;
      candidateCellId = null;
      tttTimer = 0;
    }
  } else {
    // Connected: check A3 handoff condition (neighbor RSSI > serving RSSI + hysteresis).
    if (bestCell.cellId !== serving.cellId && bestCell.rssi >= serving.rssi + config.hysteresisDb) {
      if (candidateCellId === bestCell.cellId) {
        tttTimer += dt;
      } else {
        candidateCellId = bestCell.cellId;
        tttTimer = dt;
      }
      status = 'HANDOFF_PENDING';

      if (tttTimer >= config.tttSec) {
        const isPingPong =
          prevCellId === bestCell.cellId &&
          simTime - lastHandoffTime <= config.pingPongWindowSec;

        handoffCount += 1;
        if (isPingPong) pingPongCount += 1;

        events = appendEvent(events, {
          id: `${simTime.toFixed(2)}-ho-${handoffCount}`,
          time: simTime,
          type: isPingPong ? 'PING_PONG' : 'HANDOFF',
          detail: `${serving.label} -> ${bestCell.label} (+${(bestCell.rssi - serving.rssi).toFixed(1)} dB)`,
        });

        prevCellId = serving.cellId;
        lastHandoffTime = simTime;
        servingCellId = bestCell.cellId;
        serving = bestCell;
        candidateCellId = null;
        tttTimer = 0;
        unhealthyTimer = 0;
        status = 'CONNECTED';
      }
    } else {
      candidateCellId = null;
      tttTimer = 0;
      status = 'CONNECTED';
    }

    // Check link failure / call drop on current serving cell.
    const isHealthy = serving.rssi >= config.minRssiDbm && serving.sinr >= config.minSinrDb;
    if (!isHealthy) {
      unhealthyTimer += dt;
      if (unhealthyTimer >= config.dropGraceSec) {
        const reason =
          serving.sinr < config.minSinrDb
            ? `Low SINR (${serving.sinr.toFixed(1)} dB)`
            : `Weak RSSI (${serving.rssi.toFixed(1)} dBm)`;
        dropCount += 1;
        events = appendEvent(events, {
          id: `${simTime.toFixed(2)}-drop-${dropCount}`,
          time: simTime,
          type: 'DROP',
          detail: `Lost ${serving.label} — ${reason}`,
        });
        prevCellId = serving.cellId;
        servingCellId = null;
        serving = null;
        candidateCellId = null;
        tttTimer = 0;
        unhealthyTimer = 0;
        status = 'DROPPED';
      }
    } else {
      unhealthyTimer = 0;
    }
  }

  const neighbor =
    cells.find((c) => c.cellId !== servingCellId) || null;

  const sample = {
    t: simTime,
    servingRssi: serving ? serving.rssi : null,
    neighborRssi: neighbor ? neighbor.rssi : null,
    sinr: serving ? serving.sinr : bestCell ? bestCell.sinr : null,
    servingTowerId: serving ? serving.towerId : null,
    servingChannel: serving ? serving.channel : null,
    status,
  };

  const nextHistory = [...history, sample];
  if (nextHistory.length > 220) {
    nextHistory.shift();
  }

  return {
    simTime,
    ue,
    pathIndex,
    pathSegmentProgress,
    status,
    servingCellId,
    candidateCellId,
    tttTimer,
    unhealthyTimer,
    prevCellId,
    lastHandoffTime,
    handoffCount,
    pingPongCount,
    dropCount,
    events,
    history: nextHistory,
    lastEval: {
      ...evalRes,
      serving,
      neighbor,
    },
  };
}

export function encodeScenarioToHash(payload) {
  try {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return '#s=' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function decodeScenarioFromHash(hash) {
  if (!hash || !hash.startsWith('#s=')) return null;
  try {
    const b64 = hash.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  } catch {
    return null;
  }
}
