# CellTrace

Interactive 2D cellular RF coverage, co-channel interference, and handoff simulator built with React and HTML5 Canvas.

## Features

- **Log-distance propagation & shadowing**: Configurable carrier band (`900 MHz`, `1800 MHz`, `2.6 GHz`), path-loss exponent, spatial slow fading, and attenuating obstacles (concrete, brick, glass).
- **Co-channel interference & SINR**: Assign channels (`C1`–`C4`) per base station and toggle between `RSSI`, `SINR`, and `Best Cell` heatmaps.
- **3-sector & omni antennas**: Switch towers between 360° omnidirectional and 3-sector 120° directional patterns with adjustable boresight azimuth.
- **A3 handoff state machine**: Tune hysteresis margin (dB), time-to-trigger (s), and drop thresholds while tracking handoffs, ping-pongs, and call drops on a live RSSI chart.
- **Shareable scenarios**: Scenario topology and parameters serialize into the URL hash.

## Local development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```
