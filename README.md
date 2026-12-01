# CellTrace

A 2D cellular signal and handoff simulator made with React and HTML5 Canvas. I built it while preparing for a wireless mobile communication exam so I could actually watch how path loss, co-channel interference, sectoring, and handoff timers behave instead of just reading formulas.

Live demo: https://celltrace.vercel.app/

## Features

- Switch the map between received signal (`RSSI`), signal quality (`SINR`), best-serving cell footprints, and a plain grid.
- Drag the phone or base stations directly, or draw a custom drive-test route and watch the live RSSI chart and event log.
- Click any tower to change its channel (`C1` to `C4`), transmit power, omni vs. 3-sector `120°` antennas, azimuth, or toggle it online/offline.
- Draw concrete, brick, or glass walls on the map to test shadowing and dead zones.
- Tune handoff margin, switch delay, phone speed, and frequency band in `Simple` mode, or switch to `Advanced` for path loss exponent, shadow fading, and drop thresholds.
- Includes four built-in scenarios (`Ping-Pong Alley`, `Co-Channel Clash`, `Urban Canyon`, `3-Sector Highway`) and saves layouts in the URL hash for sharing.

## Keyboard shortcuts

- `Space`: Play or pause
- `R`: Reset drive test
- `1` to `4`: Switch map layer
- `Esc`: Return to Select tool or close Guide

## Running locally

```bash
npm install
npm run dev
```
