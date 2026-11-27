import { Trash2 } from 'lucide-react';
import { CHANNEL_PALETTE, OBSTACLE_MATERIALS } from '../rf/engine';

function SliderRow({ label, value, unit, min, max, step, onChange }) {
  return (
    <label className="param-row">
      <div className="param-head">
        <span>{label}</span>
        <span className="mono-val">
          {value}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

export default function ControlsPanel({
  simState,
  config,
  onUpdateConfig,
  selectedTower,
  onUpdateTower,
  onDeleteTower,
  selectedObstacle,
  onUpdateObstacle,
  onDeleteObstacle,
}) {
  const serving = simState.lastEval?.serving;
  const neighbor = simState.lastEval?.neighbor;

  const statusLabel =
    simState.status === 'DROPPED'
      ? 'DROPPED'
      : simState.status === 'HANDOFF_PENDING'
        ? 'HO PENDING'
        : simState.status === 'CONNECTED'
          ? 'CONNECTED'
          : 'IDLE';

  const statusClass =
    simState.status === 'DROPPED'
      ? 'badge-red'
      : simState.status === 'HANDOFF_PENDING'
        ? 'badge-amber'
        : 'badge-green';

  return (
    <aside className="sidebar">
      <section className="panel">
        <div className="panel-title-row">
          <h2>UE Telemetry</h2>
          <span className={`status-badge ${statusClass}`}>{statusLabel}</span>
        </div>

        <div className="metrics-grid">
          <div className="metric-box">
            <span className="metric-k">Serving Cell</span>
            <span className="metric-v mono">
              {serving ? `${serving.label} (C${serving.channel})` : 'None'}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-k">Distance</span>
            <span className="metric-v mono">
              {serving ? `${Math.round(serving.dist)} m` : '—'}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-k">RSSI</span>
            <span className="metric-v mono">
              {serving ? `${serving.rssi.toFixed(1)} dBm` : '—'}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-k">SINR</span>
            <span className="metric-v mono">
              {serving ? `${serving.sinr.toFixed(1)} dB` : '—'}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-k">Interference</span>
            <span className="metric-v mono">
              {serving && serving.interferenceDbm > -135
                ? `${serving.interferenceDbm.toFixed(1)} dBm`
                : 'Floor'}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-k">Best Neighbor</span>
            <span className="metric-v mono">
              {neighbor ? `${neighbor.label} (${neighbor.rssi.toFixed(0)})` : '—'}
            </span>
          </div>
        </div>

        <div className="counters-row">
          <div>
            <span className="counter-num mono">{simState.handoffCount}</span>
            <span className="counter-lbl">Handoffs</span>
          </div>
          <div>
            <span className="counter-num mono warn">{simState.pingPongCount}</span>
            <span className="counter-lbl">Ping-Pong</span>
          </div>
          <div>
            <span className="counter-num mono danger">{simState.dropCount}</span>
            <span className="counter-lbl">Drops</span>
          </div>
        </div>
      </section>

      {selectedTower && (
        <section className="panel inspector-panel">
          <div className="panel-title-row">
            <h2>Tower {selectedTower.label}</h2>
            <button
              type="button"
              className="icon-btn danger"
              title="Delete tower"
              onClick={() => onDeleteTower(selectedTower.id)}
            >
              <Trash2 size={14} />
            </button>
          </div>

          <div className="field-block">
            <span className="field-lbl">Channel (Frequency Reuse)</span>
            <div className="seg-row">
              {[1, 2, 3, 4].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  className={`seg-btn ${selectedTower.channel === ch ? 'active' : ''}`}
                  style={
                    selectedTower.channel === ch
                      ? { borderColor: CHANNEL_PALETTE[ch].hex, color: CHANNEL_PALETTE[ch].hex }
                      : undefined
                  }
                  onClick={() => onUpdateTower(selectedTower.id, { channel: ch })}
                >
                  C{ch}
                </button>
              ))}
            </div>
          </div>

          <div className="field-block">
            <span className="field-lbl">Antenna Pattern</span>
            <div className="seg-row">
              <button
                type="button"
                className={`seg-btn ${selectedTower.mode === 'omni' ? 'active' : ''}`}
                onClick={() => onUpdateTower(selectedTower.id, { mode: 'omni' })}
              >
                Omni 360°
              </button>
              <button
                type="button"
                className={`seg-btn ${selectedTower.mode === '3-sector' ? 'active' : ''}`}
                onClick={() => onUpdateTower(selectedTower.id, { mode: '3-sector' })}
              >
                3-Sector 120°
              </button>
            </div>
          </div>

          <SliderRow
            label="Tx Power"
            value={selectedTower.txPowerDbm}
            unit="dBm"
            min={24}
            max={46}
            step={1}
            onChange={(v) => onUpdateTower(selectedTower.id, { txPowerDbm: v })}
          />

          {selectedTower.mode === '3-sector' && (
            <SliderRow
              label="Sector Azimuth"
              value={selectedTower.rotationDeg || 0}
              unit="°"
              min={0}
              max={355}
              step={5}
              onChange={(v) => onUpdateTower(selectedTower.id, { rotationDeg: v })}
            />
          )}

          <label className="check-row">
            <input
              type="checkbox"
              checked={selectedTower.active}
              onChange={(e) => onUpdateTower(selectedTower.id, { active: e.target.checked })}
            />
            <span>Transmitter Active</span>
          </label>
        </section>
      )}

      {selectedObstacle && (
        <section className="panel inspector-panel">
          <div className="panel-title-row">
            <h2>Obstacle</h2>
            <button
              type="button"
              className="icon-btn danger"
              title="Delete obstacle"
              onClick={() => onDeleteObstacle(selectedObstacle.id)}
            >
              <Trash2 size={14} />
            </button>
          </div>

          <div className="field-block">
            <span className="field-lbl">Material</span>
            <div className="seg-row">
              {Object.entries(OBSTACLE_MATERIALS).map(([key, mat]) => (
                <button
                  key={key}
                  type="button"
                  className={`seg-btn ${selectedObstacle.material === key ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateObstacle(selectedObstacle.id, {
                      material: key,
                      lossDb: mat.lossDb,
                    })
                  }
                >
                  {mat.label}
                </button>
              ))}
            </div>
          </div>

          <SliderRow
            label="Penetration Loss"
            value={selectedObstacle.lossDb}
            unit="dB"
            min={2}
            max={25}
            step={1}
            onChange={(v) => onUpdateObstacle(selectedObstacle.id, { lossDb: v })}
          />
        </section>
      )}

      <section className="panel">
        <div className="panel-title-row">
          <h2>RF &amp; Handoff Model</h2>
        </div>

        <div className="field-block">
          <span className="field-lbl">Carrier Band</span>
          <div className="seg-row">
            {[900, 1800, 2600].map((f) => (
              <button
                key={f}
                type="button"
                className={`seg-btn ${config.freqMhz === f ? 'active' : ''}`}
                onClick={() => onUpdateConfig({ freqMhz: f })}
              >
                {f >= 1000 ? `${f / 1000} GHz` : `${f} MHz`}
              </button>
            ))}
          </div>
        </div>

        <SliderRow
          label="Path Loss Exp (n)"
          value={config.pathLossExp.toFixed(1)}
          min={2.0}
          max={4.5}
          step={0.1}
          onChange={(v) => onUpdateConfig({ pathLossExp: v })}
        />

        <SliderRow
          label="Shadow Fading (σ)"
          value={config.shadowSigmaDb.toFixed(1)}
          unit="dB"
          min={0}
          max={5}
          step={0.2}
          onChange={(v) => onUpdateConfig({ shadowSigmaDb: v })}
        />

        <SliderRow
          label="Hysteresis (A3)"
          value={config.hysteresisDb.toFixed(1)}
          unit="dB"
          min={0}
          max={12}
          step={0.5}
          onChange={(v) => onUpdateConfig({ hysteresisDb: v })}
        />

        <SliderRow
          label="Time-to-Trigger"
          value={config.tttSec.toFixed(1)}
          unit="s"
          min={0}
          max={3}
          step={0.1}
          onChange={(v) => onUpdateConfig({ tttSec: v })}
        />

        <SliderRow
          label="Drop Min RSSI"
          value={config.minRssiDbm}
          unit="dBm"
          min={-102}
          max={-75}
          step={1}
          onChange={(v) => onUpdateConfig({ minRssiDbm: v })}
        />

        <SliderRow
          label="Drop Min SINR"
          value={config.minSinrDb}
          unit="dB"
          min={-5}
          max={10}
          step={1}
          onChange={(v) => onUpdateConfig({ minSinrDb: v })}
        />

        <SliderRow
          label="UE Speed"
          value={config.speedMps}
          unit="m/s"
          min={5}
          max={45}
          step={1}
          onChange={(v) => onUpdateConfig({ speedMps: v })}
        />

        <label className="check-row">
          <input
            type="checkbox"
            checked={config.loopPath}
            onChange={(e) => onUpdateConfig({ loopPath: e.target.checked })}
          />
          <span>Loop drive-test route</span>
        </label>
      </section>
    </aside>
  );
}
