import React, { useEffect, useRef, useState } from 'react';
import { Download, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { ClosedTrade, Instrument, Position, Ticker24h } from '../types/desk';
import { DeskTheme, fmtClock, fmtCompact, fmtPrice, fmtQty, fmtUsd } from '../data/instruments';

interface BottomBlotterProps {
  instruments: Instrument[];
  activeInstrumentId: string;
  onSelectInstrument: (id: string) => void;
  tickers: Record<string, Ticker24h>;
  positions: Position[];
  closedTrades: ClosedTrade[];
  startingBalance: number;
  currentEquity: number;
  onSellPosition: (instrumentId: string, qty: number) => void;
  onClearHistory: () => void;
  theme: DeskTheme;
}

type BlotterTab = 'positions' | 'ledger' | 'watchlist' | 'equity';

const EquityCurveCanvas: React.FC<{
  startingBalance: number;
  closedTrades: ClosedTrade[];
  currentEquity: number;
  theme: DeskTheme;
}> = ({ startingBalance, closedTrades, currentEquity, theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const chrono = [...closedTrades].reverse();
    const values = [startingBalance, ...chrono.map((t) => t.equityAfter)];
    if (values.length === 1) values.push(currentEquity);

    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const pad = Math.max((maxVal - minVal) * 0.15, startingBalance * 0.005);
    const lo = minVal - pad;
    const hi = maxVal + pad;

    const padL = 70;
    const padR = 16;
    const padT = 14;
    const padB = 22;
    const w = Math.max(10, rect.width - padL - padR);
    const h = Math.max(10, rect.height - padT - padB);

    const xFor = (i: number) => padL + (i / Math.max(1, values.length - 1)) * w;
    const yFor = (v: number) => padT + (1 - (v - lo) / Math.max(0.01, hi - lo)) * h;

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.font = "500 10px 'IBM Plex Mono', monospace";
    ctx.fillStyle = theme.textMuted;
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= 3; i++) {
      const val = lo + ((hi - lo) * i) / 3;
      const y = yFor(val);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + w, y);
      ctx.stroke();
      ctx.fillText(fmtUsd(val), 6, y);
    }

    const baseY = yFor(startingBalance);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = theme.textMuted;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.moveTo(padL, baseY);
    ctx.lineTo(padL + w, baseY);
    ctx.stroke();
    ctx.restore();

    const lastVal = values[values.length - 1];
    const lineCol = lastVal >= startingBalance ? theme.up : theme.down;

    ctx.beginPath();
    values.forEach((v, i) => {
      const x = xFor(i);
      const y = yFor(v);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(xFor(values.length - 1), padT + h);
    ctx.lineTo(xFor(0), padT + h);
    ctx.closePath();
    ctx.fillStyle = lastVal >= startingBalance ? theme.upSoft : theme.downSoft;
    ctx.fill();

    ctx.beginPath();
    values.forEach((v, i) => {
      const x = xFor(i);
      const y = yFor(v);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.75;
    ctx.stroke();

    const ex = xFor(values.length - 1);
    const ey = yFor(lastVal);
    ctx.beginPath();
    ctx.arc(ex, ey, 3, 0, Math.PI * 2);
    ctx.fillStyle = lineCol;
    ctx.fill();

    ctx.restore();
  }, [startingBalance, closedTrades, currentEquity, theme]);

  return (
    <div className="w-full h-full px-2 py-1">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};

export const BottomBlotter: React.FC<BottomBlotterProps> = React.memo(function BottomBlotter({
  instruments,
  activeInstrumentId,
  onSelectInstrument,
  tickers,
  positions,
  closedTrades,
  startingBalance,
  currentEquity,
  onSellPosition,
  onClearHistory,
  theme,
}) {
  const [tab, setTab] = useState<BlotterTab>('positions');
  const [collapsed, setCollapsed] = useState(false);

  const instMap = Object.fromEntries(instruments.map((i) => [i.id, i]));

  const exportCsv = () => {
    if (closedTrades.length === 0) return;
    const header = ['ID', 'ClosedAt', 'Symbol', 'Qty', 'Buy', 'Sell', 'PnL', 'PnLPct', 'EquityAfter'];
    const rows = closedTrades.map((t) => [
      t.id,
      new Date(t.closedAt).toISOString(),
      t.symbol,
      t.qty,
      t.buyPrice,
      t.sellPrice,
      t.pnl.toFixed(2),
      t.pnlPct.toFixed(2),
      t.equityAfter.toFixed(2),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      className={`shrink-0 border-t flex flex-col ${collapsed ? 'h-8' : 'h-[192px]'}`}
      style={{
        backgroundColor: theme.panel,
        borderColor: theme.border,
        color: theme.textPrimary,
      }}
    >
      {/* Blotter Tab Bar */}
      <div
        className="h-8 shrink-0 border-b px-2.5 flex items-center justify-between text-[11px]"
        style={{ borderColor: theme.border }}
      >
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'positions', label: `Positions (${positions.length})` },
              { id: 'ledger', label: `Trade Ledger (${closedTrades.length})` },
              { id: 'watchlist', label: `Market Watch (${instruments.length})` },
              { id: 'equity', label: 'Equity Curve' },
            ] as { id: BlotterTab; label: string }[]
          ).map((item) => {
            const active = tab === item.id && !collapsed;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  if (collapsed) setCollapsed(false);
                }}
                className="px-2.5 py-1 font-medium cursor-pointer"
                style={{
                  color: active ? theme.textPrimary : theme.textMuted,
                  borderBottom: active ? `2px solid ${theme.accent}` : '2px solid transparent',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'ledger' && closedTrades.length > 0 && !collapsed && (
            <>
              <button
                onClick={exportCsv}
                className="flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-mono cursor-pointer"
                style={{ color: theme.textSecondary }}
              >
                <Download className="w-3 h-3" />
                CSV
              </button>
              <button
                onClick={onClearHistory}
                className="flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-mono cursor-pointer"
                style={{ color: theme.down }}
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            </>
          )}
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="p-1 cursor-pointer"
            style={{ color: theme.textMuted }}
          >
            {collapsed ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Tab Body */}
      {!collapsed && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {tab === 'positions' && (
            <table className="w-full text-left border-collapse font-mono tabular-nums text-[11px]">
              <thead
                className="sticky top-0 text-[10px] uppercase border-b"
                style={{
                  backgroundColor: theme.panelAlt,
                  color: theme.textMuted,
                  borderColor: theme.border,
                }}
              >
                <tr>
                  <th className="py-1.5 px-3 font-medium">Instrument</th>
                  <th className="py-1.5 px-3 font-medium text-right">Qty</th>
                  <th className="py-1.5 px-3 font-medium text-right">Avg Entry</th>
                  <th className="py-1.5 px-3 font-medium text-right">Mark</th>
                  <th className="py-1.5 px-3 font-medium text-right">Value</th>
                  <th className="py-1.5 px-3 font-medium text-right">Unrealized P&L</th>
                  <th className="py-1.5 px-3 font-medium text-right">Return</th>
                  <th className="py-1.5 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {positions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center font-sans text-xs"
                      style={{ color: theme.textMuted }}
                    >
                      No open positions
                    </td>
                  </tr>
                ) : (
                  positions.map((p) => {
                    const inst = instMap[p.instrumentId];
                    const dec = inst?.priceDecimals ?? 2;
                    const qDec = inst?.qtyDecimals ?? 4;
                    const mark = tickers[p.instrumentId]?.price ?? p.avgEntryPrice;
                    const value = p.qty * mark;
                    const pnl = (mark - p.avgEntryPrice) * p.qty;
                    const pct =
                      p.avgEntryPrice > 0 ? ((mark - p.avgEntryPrice) / p.avgEntryPrice) * 100 : 0;

                    return (
                      <tr
                        key={p.instrumentId}
                        onClick={() => onSelectInstrument(p.instrumentId)}
                        className="border-b cursor-pointer"
                        style={{ borderColor: theme.borderSubtle }}
                      >
                        <td className="py-1.5 px-3 font-semibold">{p.symbol}</td>
                        <td className="py-1.5 px-3 text-right">
                          {fmtQty(p.qty, qDec)} {p.base}
                        </td>
                        <td className="py-1.5 px-3 text-right" style={{ color: theme.textSecondary }}>
                          {fmtPrice(p.avgEntryPrice, dec)}
                        </td>
                        <td className="py-1.5 px-3 text-right">{fmtPrice(mark, dec)}</td>
                        <td className="py-1.5 px-3 text-right">{fmtUsd(value)}</td>
                        <td
                          className="py-1.5 px-3 text-right font-semibold"
                          style={{ color: pnl >= 0 ? theme.up : theme.down }}
                        >
                          {fmtUsd(pnl, true)}
                        </td>
                        <td
                          className="py-1.5 px-3 text-right"
                          style={{ color: pct >= 0 ? theme.up : theme.down }}
                        >
                          {pct >= 0 ? '+' : ''}
                          {pct.toFixed(2)}%
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSellPosition(p.instrumentId, p.qty);
                            }}
                            className="px-2.5 py-0.5 text-[10.5px] font-sans font-semibold text-white cursor-pointer"
                            style={{ backgroundColor: theme.down }}
                          >
                            Sell
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'ledger' && (
            <table className="w-full text-left border-collapse font-mono tabular-nums text-[11px]">
              <thead
                className="sticky top-0 text-[10px] uppercase border-b"
                style={{
                  backgroundColor: theme.panelAlt,
                  color: theme.textMuted,
                  borderColor: theme.border,
                }}
              >
                <tr>
                  <th className="py-1.5 px-3 font-medium">Closed</th>
                  <th className="py-1.5 px-3 font-medium">Instrument</th>
                  <th className="py-1.5 px-3 font-medium text-right">Qty</th>
                  <th className="py-1.5 px-3 font-medium text-right">Buy</th>
                  <th className="py-1.5 px-3 font-medium text-right">Sell</th>
                  <th className="py-1.5 px-3 font-medium text-right">Return</th>
                  <th className="py-1.5 px-3 font-medium text-right">Realized P&L</th>
                </tr>
              </thead>
              <tbody>
                {closedTrades.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center font-sans text-xs"
                      style={{ color: theme.textMuted }}
                    >
                      No closed trades
                    </td>
                  </tr>
                ) : (
                  closedTrades.map((t) => {
                    const inst = instMap[t.instrumentId];
                    const dec = inst?.priceDecimals ?? 2;
                    const qDec = inst?.qtyDecimals ?? 4;
                    return (
                      <tr
                        key={t.id}
                        className="border-b"
                        style={{ borderColor: theme.borderSubtle }}
                      >
                        <td className="py-1.5 px-3" style={{ color: theme.textMuted }}>
                          {fmtClock(t.closedAt)}
                        </td>
                        <td className="py-1.5 px-3 font-semibold">{t.symbol}</td>
                        <td className="py-1.5 px-3 text-right">
                          {fmtQty(t.qty, qDec)} {t.base}
                        </td>
                        <td className="py-1.5 px-3 text-right" style={{ color: theme.textSecondary }}>
                          {fmtPrice(t.buyPrice, dec)}
                        </td>
                        <td className="py-1.5 px-3 text-right">{fmtPrice(t.sellPrice, dec)}</td>
                        <td
                          className="py-1.5 px-3 text-right"
                          style={{ color: t.pnlPct >= 0 ? theme.up : theme.down }}
                        >
                          {t.pnlPct >= 0 ? '+' : ''}
                          {t.pnlPct.toFixed(2)}%
                        </td>
                        <td
                          className="py-1.5 px-3 text-right font-semibold"
                          style={{ color: t.pnl >= 0 ? theme.up : theme.down }}
                        >
                          {fmtUsd(t.pnl, true)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'watchlist' && (
            <table className="w-full text-left border-collapse font-mono tabular-nums text-[11px]">
              <thead
                className="sticky top-0 text-[10px] uppercase border-b"
                style={{
                  backgroundColor: theme.panelAlt,
                  color: theme.textMuted,
                  borderColor: theme.border,
                }}
              >
                <tr>
                  <th className="py-1.5 px-3 font-medium">Instrument</th>
                  <th className="py-1.5 px-3 font-medium text-right">Last Price</th>
                  <th className="py-1.5 px-3 font-medium text-right">24h Change</th>
                  <th className="py-1.5 px-3 font-medium text-right">24h High</th>
                  <th className="py-1.5 px-3 font-medium text-right">24h Low</th>
                  <th className="py-1.5 px-3 font-medium text-right">24h Turnover</th>
                </tr>
              </thead>
              <tbody>
                {instruments.map((inst) => {
                  const t = tickers[inst.id];
                  const up = (t?.changePct ?? 0) >= 0;
                  const active = inst.id === activeInstrumentId;
                  return (
                    <tr
                      key={inst.id}
                      onClick={() => onSelectInstrument(inst.id)}
                      className="border-b cursor-pointer"
                      style={{
                        borderColor: theme.borderSubtle,
                        backgroundColor: active ? theme.surface : 'transparent',
                      }}
                    >
                      <td className="py-1.5 px-3 font-semibold">
                        {inst.symbol}{' '}
                        <span style={{ color: theme.textMuted }} className="font-normal ml-1">
                          {inst.name}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right font-medium">
                        {fmtPrice(t?.price ?? 0, inst.priceDecimals)}
                      </td>
                      <td
                        className="py-1.5 px-3 text-right"
                        style={{ color: up ? theme.up : theme.down }}
                      >
                        {up ? '+' : ''}
                        {(t?.changePct ?? 0).toFixed(2)}%
                      </td>
                      <td className="py-1.5 px-3 text-right" style={{ color: theme.textSecondary }}>
                        {fmtPrice(t?.high24h ?? 0, inst.priceDecimals)}
                      </td>
                      <td className="py-1.5 px-3 text-right" style={{ color: theme.textSecondary }}>
                        {fmtPrice(t?.low24h ?? 0, inst.priceDecimals)}
                      </td>
                      <td className="py-1.5 px-3 text-right" style={{ color: theme.textMuted }}>
                        {fmtCompact(t?.quoteVol24h ?? 0, '$')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === 'equity' && (
            <EquityCurveCanvas
              startingBalance={startingBalance}
              closedTrades={closedTrades}
              currentEquity={currentEquity}
              theme={theme}
            />
          )}
        </div>
      )}
    </section>
  );
});
