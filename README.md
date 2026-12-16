# Meridian — Institutional Local Trading Desk (React / Electron)

Data-dense standalone desktop trading desk built with **React, TypeScript, Tailwind CSS, Electron, and TradingView Lightweight Charts**.

## Capabilities

- **60fps Candlestick Engine + Live Indicators:** Real Japanese candlesticks (`5s`, `15s`, `30s`, `1m`, `5m`, `15m`, `1h`) with live mathematical **EMA 9**, **EMA 21**, **VWAP**, and **Bollinger Bands (20, 2)** plus a synchronized 60fps HTML5 Canvas trade overlay.
- **Live L2 Order Book & Trade Tape:** Real-time 12-level asks/bids depth bars, live spread in basis points, bid/ask book imbalance, and streaming exchange trade prints via free public Binance WebSockets (with Binance US fallback).
- **Multi-Tab Institutional Blotter:** Live Open Positions table (with basis-point move and countdown progress), Settled Trade Ledger with CSV export, 8-pair Market Watch, and live Canvas Equity Curve.
- **Session Risk Analytics & Configuration:** Realized P&L, Win Rate, Profit Factor, Max Drawdown, configurable starting balance, payout overrides, and local persistence.
- **Borderless Desktop Packaging:** Frameless Electron window, native Full-Screen (`F11`), Kiosk Mode (`Ctrl+Shift+K`), and `electron-builder` targets for macOS (`.dmg`) and Windows (`.exe`).

## Commands

```bash
npm install
npm run electron:dev    # Hot-reload Electron desktop dev mode
npm run electron:start  # Build and launch standalone Electron desktop app
npm run package:win     # Build Windows installer + portable .exe
npm run package:mac     # Build macOS universal .dmg
```
