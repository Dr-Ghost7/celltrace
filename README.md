# CellTrace

A small 2D cellular signal and handoff simulator built with React and HTML5 Canvas. I put this together while studying wireless mobile communication to see how path loss, co-channel interference, sectoring, and handoff thresholds actually behave on a map instead of just reading equations.

**Live demo:** https://celltrace.vercel.app/

## What you can play with

- **Coverage & interference maps**: Switch between received signal strength (`RSSI`), signal quality (`SINR`), and best-server cell footprints.
- **Handoff & ping-pong behavior**: Adjust hysteresis margin, time-to-trigger, and phone speed to watch premature ping-pong handoffs vs. late call drops.
- **Towers & obstacles**: Drag towers around, change channels (`C1`–`C4`) to cause or fix co-channel clashes, toggle 3-sector `120°` antennas, and draw concrete, brick, or glass walls.
- **Presets & shareable links**: Includes four scenarios (`Ping-Pong Alley`, `Co-Channel Clash`, `Urban Canyon`, `3-Sector Highway`) and saves custom layouts in the URL hash.

## Shortcuts

- `Space` — Play / Pause
- `R` — Reset drive test
- `1`–`4` — Switch map layer
- `Esc` — Select tool / close guide

## Run locally

```bash
npm install
npm run dev
```
