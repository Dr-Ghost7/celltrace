import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CHANNEL_PALETTE, OBSTACLE_MATERIALS } from '../rf/engine';

function SliderRow({ label, badge, badgeTone, hint, value, unit, min, max, step, onChange }) {
  return (
    <label className="param-row" title={hint}>
      <div className="param-head">
        <span className="param-label-wrap">
          <span>{label}</span>
          {badge && <span className={`param-tag tag-${badgeTone || 'neutral'}`}>{badge}</span>}
        </span>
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
  activePreset,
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
  const [panelMode, setPanelMode] = useState('simple');
  const selectionKey = selectedTower?.id || selectedObstacle?.id || '';
  const [tabOverride, setTabOverride] = useState({ key: '', tab: 'controls' });

  const hasSelection = Boolean(selectionKey);
  const activeTab =
    tabOverride.key === selectionKey
      ? tabOverride.tab
      : hasSelection
        ? 'inspector'
        : 'controls';

  const setActiveTab = (tab) => setTabOverride({ key: selectionKey, tab });

  const serving = simState.lastEval?.serving;
  const neighbor = simState.lastEval?.neighbor;
  const candidate = simState.candidateCellId
    ? simState.lastEval?.cells?.find((c) => c.cellId === simState.candidateCellId)
    : null;

  const statusLabel =
    simState.status === 'DROPPED'
      ? 'DROPPED'
      : simState.status === 'HANDOFF_PENDING'
        ? 'SWITCHING'
        : simState.status === 'CONNECTED'
          ? 'CONNECTED'
          : 'IDLE';

  const statusClass =
    simState.status === 'DROPPED'
      ? 'badge-red'
      : simState.status === 'HANDOFF_PENDING'
        ? 'badge-amber'
        : 'badge-green';

  let statusHint = 'Waiting to attach to a tower.';
  if (simState.status === 'CONNECTED' && serving) {
    statusHint = `Locked onto ${serving.label} (${Math.round(serving.dist)} m away).`;
  } else if (simState.status === 'HANDOFF_PENDING' && candidate) {
    const rem = Math.max(0, config.tttSec - simState.tttTimer);
    statusHint = `Switching ${serving?.label || ''} -> ${candidate.label} in ${rem.toFixed(1)} s.`;
  } else if (simState.status === 'DROPPED') {
    statusHint = 'Call dropped — move closer or fix interference.';
  }

  let signalBars = 0;
  if (serving && simState.status !== 'DROPPED') {
    const rssiScore = serving.rssi >= -62 ? 5 : serving.rssi >= -72 ? 4 : serving.rssi >= -82 ? 3 : serving.rssi >= -90 ? 2 : 1;
    const sinrCap = serving.sinr >= 12 ? 5 : serving.sinr >= 6 ? 4 : serving.sinr >= 2 ? 3 : serving.sinr >= 0 ? 2 : 1;
    signalBars = Math.min(rssiScore, sinrCap);
  }

  const inspectorLabel = selectedTower
    ? `Tower ${selectedTower.label}`
    : selectedObstacle
      ? 'Selected Wall'
      : 'Inspector';

  return (
    <aside className="sidebar">
      {activePreset?.goal && (
        <div className="goal-banner">
          <span className="goal-k">{activePreset.name}:</span> {activePreset.goal}
        </div>
      )}

      <section className="panel">
        <div className="panel-title-row">
          <h2>Phone Telemetry</h2>
          <div className="telemetry-badges">
            <div className="signal-bars" title={`Signal quality: ${signalBars}/5 bars`}>
              {[1, 2, 3, 4, 5].map((bar) => (
                <span
                  key={bar}
                  className={`sig-bar ${bar <= signalBars ? (signalBars <= 1 ? 'low' : signalBars <= 2 ? 'mid' : 'on') : ''}`}
                  style={{ height: `${4 + bar * 2.5}px` }}
                />
              ))}
            </div>
            <span className={`status-badge ${statusClass}`}>{statusLabel}</span>
          </div>
        </div>

        <div className="status-subline">{statusHint}</div>

        <div className="metrics-flat">
          <div className="metric-cell" title="Active tower or sector carrying the call">
            <span className="metric-k">Connected To</span>
            <span className="metric-v mono">
              {serving ? `${serving.label} (C${serving.channel})` : 'None'}
            </span>
          </div>
          <div className="metric-cell" title="Strongest alternative cell detected">
            <span className="metric-k">Next Best</span>
            <span className="metric-v mono">
              {neighbor ? `${neighbor.label} (${neighbor.rssi.toFixed(0)})` : '—'}
            </span>
          </div>
          <div className="metric-cell" title="Received signal strength (closer to 0 is stronger)">
            <span className="metric-k">Signal (RSSI)</span>
            <span className="metric-v mono">
              {serving ? `${serving.rssi.toFixed(1)} dBm` : '—'}
            </span>
          </div>
          <div className="metric-cell" title="Signal vs interference + noise (higher is cleaner)">
            <span className="metric-k">Quality (SINR)</span>
            <span className="metric-v mono">
              {serving ? `${serving.sinr.toFixed(1)} dB` : '—'}
            </span>
          </div>
          {panelMode === 'advanced' && (
            <>
              <div className="metric-cell">
                <span className="metric-k">Distance</span>
                <span className="metric-v mono">
                  {serving ? `${Math.round(serving.dist)} m` : '—'}
                </span>
              </div>
              <div className="metric-cell">
                <span className="metric-k">Co-Channel Clash</span>
                <span className="metric-v mono">
                  {serving && serving.interferenceDbm > -135
                    ? `${serving.interferenceDbm.toFixed(1)} dBm`
                    : 'None'}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="counters-row">
          <div title="Completed switches from one tower/sector to another">
            <span className="counter-num mono">{simState.handoffCount}</span>
            <span className="counter-lbl">Handoffs</span>
          </div>
          <div title="Unwanted rapid bounce-backs between two towers">
            <span className="counter-num mono warn">{simState.pingPongCount}</span>
            <span className="counter-lbl">Ping-Pong</span>
          </div>
          <div title="Times signal or quality stayed below floor too long">
            <span className="counter-num mono danger">{simState.dropCount}</span>
            <span className="counter-lbl">Drops</span>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-tabs">
          <button
            type="button"
            className={`panel-tab ${activeTab === 'controls' ? 'active' : ''}`}
            onClick={() => setActiveTab('controls')}
          >
            RF Controls
          </button>
          <button
            type="button"
            className={`panel-tab ${activeTab === 'inspector' ? 'active' : ''}`}
            onClick={() => setActiveTab('inspector')}
            disabled={!hasSelection}
          >
            {inspectorLabel}
          </button>
        </div>

        {activeTab === 'inspector' && selectedTower && (
          <div className="tab-stack">
            <div className="inspector-top">
              <span className="field-lbl">Channel (same channel = interferes)</span>
              <button
                type="button"
                className="icon-btn danger"
                title="Delete tower"
                onClick={() => onDeleteTower(selectedTower.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>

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

            <div className="field-block">
              <span className="field-lbl">Antenna Coverage</span>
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
              label="Transmit Power"
              hint="Higher power reaches farther but can interfere with neighbors."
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
                hint="Rotates the three 120-deg directional beams."
                value={selectedTower.rotationDeg || 0}
                unit="°"
                min={0}
                max={355}
                step={5}
                onChange={(v) => onUpdateTower(selectedTower.id, { rotationDeg: v })}
              />
            )}

            <button
              type="button"
              className={`state-toggle ${selectedTower.active ? 'is-on' : 'is-off'}`}
              onClick={() => onUpdateTower(selectedTower.id, { active: !selectedTower.active })}
            >
              <span className="state-toggle-left">
                <span className="state-dot" />
                <span>{selectedTower.active ? 'Tower Online' : 'Tower Offline'}</span>
              </span>
              <span className="state-pill mono">
                {selectedTower.active ? 'ACTIVE' : 'MUTED'}
              </span>
            </button>
          </div>
        )}

        {activeTab === 'inspector' && selectedObstacle && (
          <div className="tab-stack">
            <div className="inspector-top">
              <span className="field-lbl">Wall Material</span>
              <button
                type="button"
                className="icon-btn danger"
                title="Delete wall"
                onClick={() => onDeleteObstacle(selectedObstacle.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>

            <div className="seg-row">
              {Object.entries(OBSTACLE_MATERIALS).map(([key, mat]) => (
                <button
                  key={key}
                  type="button"
                  className={`seg-btn ${selectedObstacle.material === key ? 'active' : ''}`}
                  style={
                    selectedObstacle.material === key
                      ? {
                          borderColor: mat.stroke,
                          color: mat.stroke,
                          background: 'rgba(255,255,255,0.04)',
                        }
                      : undefined
                  }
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

            <SliderRow
              label="Signal Loss"
              hint="How many dB are blocked when a ray crosses this wall."
              value={selectedObstacle.lossDb}
              unit="dB"
              min={2}
              max={25}
              step={1}
              onChange={(v) => onUpdateObstacle(selectedObstacle.id, { lossDb: v })}
            />
          </div>
        )}

        {(activeTab === 'controls' || !hasSelection) && (
          <div className="tab-stack">
            <div className="inspector-top">
              <span className="field-lbl">Frequency Band</span>
              <div className="mode-toggle" role="group" aria-label="Control complexity">
                <button
                  type="button"
                  className={`mode-btn ${panelMode === 'simple' ? 'active' : ''}`}
                  onClick={() => setPanelMode('simple')}
                >
                  Simple
                </button>
                <button
                  type="button"
                  className={`mode-btn ${panelMode === 'advanced' ? 'active' : ''}`}
                  onClick={() => setPanelMode('advanced')}
                >
                  Advanced
                </button>
              </div>
            </div>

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

            <SliderRow
              label="Handoff Margin (H)"
              badge={
                config.hysteresisDb <= 1.5
                  ? 'Ping-pong risk'
                  : config.hysteresisDb >= 8
                    ? 'Late switch'
                    : null
              }
              badgeTone={config.hysteresisDb <= 1.5 ? 'warn' : 'info'}
              hint="How much stronger a new tower must be before switching."
              value={config.hysteresisDb.toFixed(1)}
              unit="dB"
              min={0}
              max={12}
              step={0.5}
              onChange={(v) => onUpdateConfig({ hysteresisDb: v })}
            />

            <SliderRow
              label="Switch Delay (TTT)"
              hint="How long the new tower must stay stronger before switching."
              value={config.tttSec.toFixed(1)}
              unit="s"
              min={0}
              max={3}
              step={0.1}
              onChange={(v) => onUpdateConfig({ tttSec: v })}
            />

            <SliderRow
              label="Phone Speed"
              hint="Movement speed along the drive route."
              value={config.speedMps}
              unit="m/s"
              min={5}
              max={45}
              step={1}
              onChange={(v) => onUpdateConfig({ speedMps: v })}
            />

            {panelMode === 'advanced' && (
              <>
                <SliderRow
                  label="Path Loss Exp (n)"
                  hint="2.0 = open air, 3.5+ = dense urban clutter."
                  value={config.pathLossExp.toFixed(1)}
                  min={2.0}
                  max={4.5}
                  step={0.1}
                  onChange={(v) => onUpdateConfig({ pathLossExp: v })}
                />

                <SliderRow
                  label="Shadow Fading (σ)"
                  hint="Terrain signal ripples that can trigger premature switches."
                  value={config.shadowSigmaDb.toFixed(1)}
                  unit="dB"
                  min={0}
                  max={5}
                  step={0.2}
                  onChange={(v) => onUpdateConfig({ shadowSigmaDb: v })}
                />

                <SliderRow
                  label="Drop Min RSSI"
                  hint="Call drops if signal stays below this floor."
                  value={config.minRssiDbm}
                  unit="dBm"
                  min={-102}
                  max={-75}
                  step={1}
                  onChange={(v) => onUpdateConfig({ minRssiDbm: v })}
                />

                <SliderRow
                  label="Drop Min SINR"
                  hint="Call drops if interference pushes quality below this threshold."
                  value={config.minSinrDb}
                  unit="dB"
                  min={-5}
                  max={10}
                  step={1}
                  onChange={(v) => onUpdateConfig({ minSinrDb: v })}
                />

                <button
                  type="button"
                  className={`state-toggle ${config.loopPath ? 'is-on' : 'is-neutral'}`}
                  onClick={() => onUpdateConfig({ loopPath: !config.loopPath })}
                >
                  <span className="state-toggle-left">
                    <span className="state-dot" />
                    <span>Loop drive-test route</span>
                  </span>
                  <span className="state-pill mono">{config.loopPath ? 'ON' : 'OFF'}</span>
                </button>
              </>
            )}
          </div>
        )}
      </section>
    </aside>
  );
}
