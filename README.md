# CellTrace

Interactive 2D cellular RF coverage, co-channel interference, and handoff simulator built with React and HTML5 Canvas.

## Features

- **Log-distance propagation & shadowing**: Configurable carrier band (`900 MHz`, `1800 MHz`, `2.6 GHz`), path-loss exponent, spatial slow fading, and attenuating obstacles (concrete, brick, glass).
- **Co-channel interference & SINR**: Assign channels (`C1`–`C4`) per base station and toggle between `Signal (RSSI)`, `Quality (SINR)`, `Best Cell`, and `Grid` layers with a live color scale legend.
- **3-sector & omni antennas**: Switch towers between 360° omnidirectional and 3-sector 120° directional patterns with adjustable boresight azimuth.
- **A3 handoff state machine**: Tune hysteresis margin (dB), time-to-trigger (s), and drop thresholds in `Simple` or `Advanced` mode while watching signal bars, a live RSSI trace, and handoff/ping-pong/drop events.
- **Built-in presets & shareable URLs**: Guided scenarios (`Ping-Pong Alley`, `Co-Channel Clash`, `Urban Canyon`, `3-Sector Highway`) plus URL-hash serialization.

## Shortcuts

- `Space` — Play / Pause
- `R` — Reset drive test
- `1`–`4` — Switch map layer
- `Esc` — Return to Select tool / close Guide

## Local development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```
