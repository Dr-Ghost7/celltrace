import { X } from 'lucide-react';

export default function QuickGuideModal({ onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="guide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guide-head">
          <h3>How CellTrace Works</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close guide">
            <X size={15} />
          </button>
        </div>

        <div className="guide-body">
          <div className="guide-section">
            <h4>Reading the Map</h4>
            <ul>
              <li>
                <strong>White dot (UE)</strong>: The phone. Drag it anywhere at any time, or press{' '}
                <strong>Play</strong> to drive it along the dashed route.
              </li>
              <li>
                <strong>Triangles (T1, T2...)</strong>: Cell towers. Drag to move them, or click to
                change their channel, power, or antenna sectors.
              </li>
              <li>
                <strong>Solid colored line</strong>: Your active connection. Turns amber while
                waiting to switch towers.
              </li>
              <li>
                <strong>Dashed red lines</strong>: Interference from another tower sharing the same
                channel.
              </li>
            </ul>
          </div>

          <div className="guide-section">
            <h4>RSSI vs. SINR</h4>
            <ul>
              <li>
                <strong>Signal (RSSI)</strong>: Raw loudness from the nearest tower. Blocked by
                walls and distance.
              </li>
              <li>
                <strong>Quality (SINR)</strong>: How clear that signal is compared to same-channel
                interference. You can have strong RSSI and still drop a call if SINR turns red.
              </li>
            </ul>
          </div>

          <div className="guide-section">
            <h4>Shortcuts</h4>
            <div className="shortcut-grid">
              <span><kbd>Space</kbd> Play / Pause</span>
              <span><kbd>R</kbd> Reset drive test</span>
              <span><kbd>1</kbd>–<kbd>4</kbd> Switch map layer</span>
              <span><kbd>Esc</kbd> Select tool / close</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
