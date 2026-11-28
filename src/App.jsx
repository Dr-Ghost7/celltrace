import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  HelpCircle,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Route,
  Share2,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import ControlsPanel from './components/ControlsPanel';
import QuickGuideModal from './components/QuickGuideModal';
import RfCanvas from './components/RfCanvas';
import TelemetryChart from './components/TelemetryChart';
import {
  DEFAULT_CONFIG,
  OBSTACLE_MATERIALS,
  createInitialSimState,
  decodeScenarioFromHash,
  encodeScenarioToHash,
  stepSimulation,
} from './rf/engine';
import { PRESETS } from './rf/presets';

function loadInitialScenario() {
  const fromHash = decodeScenarioFromHash(window.location.hash);
  if (fromHash && Array.isArray(fromHash.towers)) {
    return {
      presetId: 'custom',
      heatmapMode: fromHash.heatmapMode || 'rssi',
      config: { ...DEFAULT_CONFIG, ...(fromHash.config || {}) },
      towers: fromHash.towers,
      obstacles: Array.isArray(fromHash.obstacles) ? fromHash.obstacles : [],
      path: Array.isArray(fromHash.path) ? fromHash.path : [],
      ueStart: fromHash.ueStart || fromHash.path?.[0] || { x: 180, y: 310 },
    };
  }
  const first = PRESETS[0];
  return {
    presetId: first.id,
    heatmapMode: first.heatmapMode,
    config: { ...first.config },
    towers: first.towers.map((t) => ({ ...t })),
    obstacles: first.obstacles.map((o) => ({ ...o })),
    path: first.path.map((p) => ({ ...p })),
    ueStart: { ...first.ueStart },
  };
}

export default function App() {
  const initial = useMemo(() => loadInitialScenario(), []);

  const [activePresetId, setActivePresetId] = useState(initial.presetId);
  const [heatmapMode, setHeatmapMode] = useState(initial.heatmapMode);
  const [config, setConfig] = useState(initial.config);
  const [towers, setTowers] = useState(initial.towers);
  const [obstacles, setObstacles] = useState(initial.obstacles);
  const [path, setPath] = useState(initial.path);

  const [tool, setTool] = useState('select'); // select | add-tower | add-obstacle | draw-path
  const [obstacleMaterial, setObstacleMaterial] = useState('concrete');
  const [selectedTowerId, setSelectedTowerId] = useState(initial.towers[0]?.id || null);
  const [selectedObstacleId, setSelectedObstacleId] = useState(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [copied, setCopied] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showIntro, setShowIntro] = useState(() => {
    try {
      return window.localStorage.getItem('celltrace_hide_intro') !== '1';
    } catch {
      return true;
    }
  });

  const [simState, setSimState] = useState(() =>
    stepSimulation(
      createInitialSimState(initial.ueStart),
      initial.towers,
      initial.obstacles,
      initial.config,
      initial.path,
      0,
      false
    )
  );

  const latestRef = useRef({ towers, obstacles, config, path, isPlaying });

  useEffect(() => {
    latestRef.current = { towers, obstacles, config, path, isPlaying };
  }, [towers, obstacles, config, path, isPlaying]);

  useEffect(() => {
    const tickSec = 0.08;
    const id = window.setInterval(() => {
      const cur = latestRef.current;
      setSimState((prev) =>
        stepSimulation(prev, cur.towers, cur.obstacles, cur.config, cur.path, tickSec, cur.isPlaying)
      );
    }, 80);
    return () => window.clearInterval(id);
  }, []);

  const activePreset = PRESETS.find((p) => p.id === activePresetId);
  const selectedTower = towers.find((t) => t.id === selectedTowerId) || null;
  const selectedObstacle = obstacles.find((o) => o.id === selectedObstacleId) || null;

  const applyPreset = useCallback((preset) => {
    const nextTowers = preset.towers.map((t) => ({ ...t }));
    const nextObstacles = preset.obstacles.map((o) => ({ ...o }));
    const nextPath = preset.path.map((p) => ({ ...p }));
    const nextConfig = { ...preset.config };

    setActivePresetId(preset.id);
    setHeatmapMode(preset.heatmapMode);
    setConfig(nextConfig);
    setTowers(nextTowers);
    setObstacles(nextObstacles);
    setPath(nextPath);
    setSelectedTowerId(nextTowers[0]?.id || null);
    setSelectedObstacleId(null);
    setTool('select');
    setIsPlaying(true);

    setSimState(
      stepSimulation(
        createInitialSimState(preset.ueStart),
        nextTowers,
        nextObstacles,
        nextConfig,
        nextPath,
        0,
        false
      )
    );
  }, []);

  const handleResetSim = useCallback(() => {
    const startPt = path[0] || simState.ue;
    setSimState(
      stepSimulation(
        createInitialSimState(startPt),
        towers,
        obstacles,
        config,
        path,
        0,
        false
      )
    );
  }, [path, simState.ue, towers, obstacles, config]);

  useEffect(() => {
    function onKeyDown(e) {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetSim();
      } else if (e.key === '1') {
        setHeatmapMode('rssi');
      } else if (e.key === '2') {
        setHeatmapMode('sinr');
      } else if (e.key === '3') {
        setHeatmapMode('best');
      } else if (e.key === '4') {
        setHeatmapMode('none');
      } else if (e.key === 'Escape') {
        setShowGuide(false);
        setTool('select');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetSim]);

  function handleUpdateConfig(patch) {
    setConfig((prev) => ({ ...prev, ...patch }));
  }

  function handleMoveTower(id, x, y, obstacleMove) {
    if (obstacleMove) {
      setObstacles((prev) =>
        prev.map((o) =>
          o.id === obstacleMove.id ? { ...o, x: obstacleMove.x, y: obstacleMove.y } : o
        )
      );
      return;
    }
    setTowers((prev) => prev.map((t) => (t.id === id ? { ...t, x, y } : t)));
  }

  function handleUpdateTower(id, patch) {
    setTowers((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  function handleDeleteTower(id) {
    setTowers((prev) => prev.filter((t) => t.id !== id));
    if (selectedTowerId === id) setSelectedTowerId(null);
  }

  function handleAddTower(x, y) {
    const nextNum =
      towers.reduce((max, t) => {
        const m = /^T(\d+)$/.exec(t.label);
        return m ? Math.max(max, Number(m[1])) : max;
      }, towers.length) + 1;

    const newTower = {
      id: `T${Date.now().toString(36)}`,
      label: `T${nextNum}`,
      x,
      y,
      txPowerDbm: 38,
      channel: ((nextNum - 1) % 4) + 1,
      mode: 'omni',
      rotationDeg: 0,
      active: true,
    };
    setTowers((prev) => [...prev, newTower]);
    setSelectedTowerId(newTower.id);
    setSelectedObstacleId(null);
    setTool('select');
  }

  function handleAddObstacle(rect) {
    const mat = OBSTACLE_MATERIALS[obstacleMaterial] || OBSTACLE_MATERIALS.concrete;
    const newOb = {
      id: `O${Date.now().toString(36)}`,
      material: obstacleMaterial,
      lossDb: mat.lossDb,
      ...rect,
    };
    setObstacles((prev) => [...prev, newOb]);
    setSelectedObstacleId(newOb.id);
    setSelectedTowerId(null);
    setTool('select');
  }

  function handleUpdateObstacle(id, patch) {
    setObstacles((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  }

  function handleDeleteObstacle(id) {
    setObstacles((prev) => prev.filter((o) => o.id !== id));
    if (selectedObstacleId === id) setSelectedObstacleId(null);
  }

  function handleMoveUe(x, y) {
    setSimState((prev) =>
      stepSimulation({ ...prev, ue: { x, y } }, towers, obstacles, config, path, 0.01, false)
    );
  }

  function handleAddWaypoint(pt) {
    setPath((prev) => {
      const next = [...prev, pt];
      if (next.length === 1) {
        setSimState((s) => ({ ...s, ue: pt, pathIndex: 0 }));
      }
      return next;
    });
  }

  function handleMoveWaypoint(index, x, y) {
    setPath((prev) => prev.map((p, i) => (i === index ? { x, y } : p)));
  }

  function handleClearPath() {
    setPath([]);
    setIsPlaying(false);
  }

  async function handleShareLink() {
    const hash = encodeScenarioToHash({
      heatmapMode,
      config,
      towers,
      obstacles,
      path,
      ueStart: path[0] || simState.ue,
    });
    if (!hash) return;
    window.history.replaceState(null, '', hash);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Radio size={18} className="brand-icon" />
          <span className="brand-name">CellTrace</span>
          <span className="brand-sub">RF &amp; Handoff Simulator</span>
        </div>

        <div className="preset-strip">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`preset-btn ${activePresetId === p.id ? 'active' : ''}`}
              onClick={() => applyPreset(p)}
              title={p.summary}
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="top-actions">
          <button
            type="button"
            className={`action-btn ${isPlaying ? 'playing' : ''}`}
            onClick={() => setIsPlaying((v) => !v)}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button type="button" className="action-btn" onClick={handleResetSim}>
            <RotateCcw size={14} />
            <span>Reset</span>
          </button>

          <button type="button" className="action-btn" onClick={handleShareLink}>
            {copied ? <Check size={14} /> : <Share2 size={14} />}
            <span>{copied ? 'Link Copied' : 'Share'}</span>
          </button>

          <button type="button" className="action-btn" onClick={() => setShowGuide(true)}>
            <HelpCircle size={14} />
            <span>Guide</span>
          </button>
        </div>
      </header>

      {showIntro && (
        <div className="intro-strip">
          <div className="intro-steps">
            <span className="intro-badge">Quick Start</span>
            <span>1. Drag the white phone dot or any tower on the map.</span>
            <span>2. Pick a preset above and watch the Handoff &amp; Ping-Pong counters.</span>
            <span>3. Switch Layer to <strong>Quality (SINR)</strong> to spot same-channel interference.</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Dismiss quick start"
            onClick={() => {
              setShowIntro(false);
              try {
                window.localStorage.setItem('celltrace_hide_intro', '1');
              } catch {
                // ignore storage errors
              }
            }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      <main className="workspace">
        <div className="stage-col">
          <div className="map-toolbar">
            <div className="tool-group">
              <button
                type="button"
                className={`tool-btn ${tool === 'select' ? 'active' : ''}`}
                onClick={() => setTool('select')}
              >
                <MousePointer2 size={14} />
                <span>Select</span>
              </button>
              <button
                type="button"
                className={`tool-btn ${tool === 'add-tower' ? 'active' : ''}`}
                onClick={() => setTool('add-tower')}
              >
                <Plus size={14} />
                <span>Add Tower</span>
              </button>
              <button
                type="button"
                className={`tool-btn ${tool === 'add-obstacle' ? 'active' : ''}`}
                onClick={() => setTool('add-obstacle')}
              >
                <Square size={14} />
                <span>Draw Wall</span>
              </button>

              {tool === 'add-obstacle' && (
                <select
                  className="mat-select"
                  value={obstacleMaterial}
                  onChange={(e) => setObstacleMaterial(e.target.value)}
                >
                  {Object.entries(OBSTACLE_MATERIALS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label} (-{v.lossDb} dB)
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                className={`tool-btn ${tool === 'draw-path' ? 'active' : ''}`}
                onClick={() => setTool('draw-path')}
              >
                <Route size={14} />
                <span>{tool === 'draw-path' ? 'Drawing Path...' : 'Draw Path'}</span>
              </button>

              {path.length > 0 && (
                <button
                  type="button"
                  className="tool-btn subtle"
                  onClick={handleClearPath}
                  title="Clear drive-test path"
                >
                  <Trash2 size={13} />
                  <span>Clear Path</span>
                </button>
              )}
            </div>

            <div className="tool-group">
              <span className="group-lbl">Layer:</span>
              {[
                { id: 'rssi', label: 'Signal (RSSI)', tip: 'Raw signal strength from nearest tower' },
                { id: 'sinr', label: 'Quality (SINR)', tip: 'Signal clarity after co-channel interference' },
                { id: 'best', label: 'Best Cell', tip: 'Coverage area colored by channel' },
                { id: 'none', label: 'Grid', tip: 'Clean vector view' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  title={m.tip}
                  className={`tool-btn ${heatmapMode === m.id ? 'active' : ''}`}
                  onClick={() => setHeatmapMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {activePreset && (
            <div className="scenario-note">
              <span>{activePreset.summary}</span>
              {activePreset.goal && (
                <span className="scenario-goal">Goal: {activePreset.goal}</span>
              )}
            </div>
          )}

          <RfCanvas
            towers={towers}
            obstacles={obstacles}
            path={path}
            config={config}
            simState={simState}
            heatmapMode={heatmapMode}
            tool={tool}
            obstacleMaterial={obstacleMaterial}
            selectedTowerId={selectedTowerId}
            selectedObstacleId={selectedObstacleId}
            onSelectTower={setSelectedTowerId}
            onSelectObstacle={setSelectedObstacleId}
            onMoveTower={handleMoveTower}
            onMoveUe={handleMoveUe}
            onMoveWaypoint={handleMoveWaypoint}
            onAddTower={handleAddTower}
            onAddObstacle={handleAddObstacle}
            onAddWaypoint={handleAddWaypoint}
            onFinishPath={() => setTool('select')}
          />

          <div className="bottom-strip">
            <div className="chart-card">
              <TelemetryChart history={simState.history} config={config} />
            </div>

            <div className="events-card">
              <div className="events-header">
                <span>Event Log</span>
                <div className="events-header-right">
                  <span className="mono-muted">{simState.simTime.toFixed(1)}s</span>
                  {simState.events.length > 0 && (
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => setSimState((s) => ({ ...s, events: [] }))}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="events-list">
                {simState.events.length === 0 ? (
                  <div className="event-empty">Move the UE or press Play to record handoffs.</div>
                ) : (
                  simState.events.map((ev) => {
                    const tagLabel =
                      ev.type === 'ATTACH'
                        ? 'JOIN'
                        : ev.type === 'RECONNECT'
                          ? 'REJOIN'
                          : ev.type === 'HANDOFF'
                            ? 'SWITCH'
                            : ev.type === 'PING_PONG'
                              ? 'PING-PONG'
                              : 'DROP';
                    return (
                      <div key={ev.id} className="event-row">
                        <span className="event-time mono">{ev.time.toFixed(1)}s</span>
                        <span className={`event-tag tag-${ev.type.toLowerCase()}`}>{tagLabel}</span>
                        <span className="event-detail">{ev.detail}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        <ControlsPanel
          simState={simState}
          config={config}
          onUpdateConfig={handleUpdateConfig}
          selectedTower={selectedTower}
          onUpdateTower={handleUpdateTower}
          onDeleteTower={handleDeleteTower}
          selectedObstacle={selectedObstacle}
          onUpdateObstacle={handleUpdateObstacle}
          onDeleteObstacle={handleDeleteObstacle}
        />
      </main>

      {showGuide && <QuickGuideModal onClose={() => setShowGuide(false)} />}
    </div>
  );
}
