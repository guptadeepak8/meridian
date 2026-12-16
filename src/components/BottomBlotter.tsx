import React, { useEffect, useRef, useState } from 'react';
import { Download, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { ActivePosition, ClosedTrade, Instrument, Ticker24h } from '../types/desk';
import { fmtClock, fmtCompact, fmtPrice, fmtTimer, fmtUsd } from '../data/instruments';

interface BottomBlotterProps {
  instruments: Instrument[];
  activeInstrumentId: string;
  onSelectInstrument: (id: string) => void;
  tickers: Record<string, Ticker24h>;
  openPositions: ActivePosition[];
  closedTrades: ClosedTrade[];
  startingBalance: number;
  currentBalance: number;
  customPayoutPct: number | null;
  onClearHistory: () => void;
}

type BlotterTab = 'positions' | 'ledger' | 'watchlist' | 'equity';

const EquityCurveCanvas: React.FC<{
  startingBalance: number;
  closedTrades: ClosedTrade[];
  currentBalance: number;
}> = ({ startingBalance, closedTrades, currentBalance }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const chrono = [...closedTrades].reverse();
    const values = [startingBalance, ...chrono.map((t) => t.balanceAfter)];
    if (values.length === 1) values.push(currentBalance);

    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const pad = Math.max((maxVal - minVal) * 0.15, startingBalance * 0.005);
    const lo = minVal - pad;
    const hi = maxVal + pad;

    const padL = 66;
    const padR = 16;
    const padT = 14;
    const padB = 22;
    const w = Math.max(10, rect.width - padL - padR);
    const h = Math.max(10, rect.height - padT - padB);

    const xFor = (i: number) => padL + (i / Math.max(1, values.length - 1)) * w;
    const yFor = (v: number) => padT + (1 - (v - lo) / Math.max(0.01, hi - lo)) * h;

    // Horizontal grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.font = "500 10px 'IBM Plex Mono', monospace";
    ctx.fillStyle = '#6B7280';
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

    // Baseline (starting balance)
    const baseY = yFor(startingBalance);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(156, 163, 175, 0.3)';
    ctx.beginPath();
    ctx.moveTo(padL, baseY);
    ctx.lineTo(padL + w, baseY);
    ctx.stroke();
    ctx.restore();

    const lastVal = values[values.length - 1];
    const lineCol = lastVal >= startingBalance ? '#0ECB81' : '#F6465D';

    // Area fill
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
    ctx.fillStyle = lastVal >= startingBalance ? 'rgba(14, 203, 129, 0.09)' : 'rgba(246, 70, 93, 0.09)';
    ctx.fill();

    // Equity stroke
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

    // End dot
    const ex = xFor(values.length - 1);
    const ey = yFor(lastVal);
    ctx.beginPath();
    ctx.arc(ex, ey, 3, 0, Math.PI * 2);
    ctx.fillStyle = lineCol;
    ctx.fill();

    ctx.restore();
  }, [startingBalance, closedTrades, currentBalance]);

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
  openPositions,
  closedTrades,
  startingBalance,
  currentBalance,
  customPayoutPct,
  onClearHistory,
}) {
  const [tab, setTab] = useState<BlotterTab>('positions');
  const [collapsed, setCollapsed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (openPositions.length === 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [openPositions.length]);

  const instMap = Object.fromEntries(instruments.map((i) => [i.id, i]));

  const exportCsv = () => {
    if (closedTrades.length === 0) return;
    const header = [
      'ID',
      'Time',
      'Symbol',
      'Side',
      'DurationSec',
      'Entry',
      'Close',
      'Stake',
      'Outcome',
      'PnL',
      'BalanceAfter',
    ];
    const rows = closedTrades.map((t) => [
      t.id,
      new Date(t.expiryTime).toISOString(),
      t.symbol,
      t.side,
      t.durationSec,
      t.entryPrice,
      t.closePrice,
      t.stake.toFixed(2),
      t.outcome,
      t.pnl.toFixed(2),
      t.balanceAfter.toFixed(2),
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
      className={`shrink-0 bg-[#0E1117] border-t border-[#1A1F2B] flex flex-col ${
        collapsed ? 'h-8' : 'h-[192px]'
      }`}
    >
      {/* Blotter Tab Bar */}
      <div className="h-8 shrink-0 border-b border-[#1A1F2B] px-2.5 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'positions', label: `Open Positions (${openPositions.length})` },
              { id: 'ledger', label: `Trade Ledger (${closedTrades.length})` },
              { id: 'watchlist', label: `Market Watch (${instruments.length})` },
              { id: 'equity', label: 'Equity Curve' },
            ] as { id: BlotterTab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                if (collapsed) setCollapsed(false);
              }}
              className={`px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                tab === item.id && !collapsed
                  ? 'text-white border-b-2 border-[#3B82F6] -mb-[1px]'
                  : 'text-[#788296] hover:text-[#D1D5DB]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'ledger' && closedTrades.length > 0 && !collapsed && (
            <>
              <button
                onClick={exportCsv}
                className="flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-mono text-[#9CA3AF] hover:text-white hover:bg-[#171C26] cursor-pointer"
              >
                <Download className="w-3 h-3" />
                CSV
              </button>
              <button
                onClick={onClearHistory}
                className="flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-mono text-[#9CA3AF] hover:text-[#F6465D] hover:bg-[#171C26] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            </>
          )}
          <button
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand Blotter' : 'Collapse Blotter'}
            className="p-1 text-[#788296] hover:text-white cursor-pointer"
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
              <thead className="sticky top-0 bg-[#0B0E14] text-[10px] uppercase text-[#6B7280] border-b border-[#1A1F2B]">
                <tr>
                  <th className="py-1.5 px-3 font-medium">Instrument</th>
                  <th className="py-1.5 px-3 font-medium">Side</th>
                  <th className="py-1.5 px-3 font-medium text-right">Entry</th>
                  <th className="py-1.5 px-3 font-medium text-right">Mark</th>
                  <th className="py-1.5 px-3 font-medium text-right">Delta (bps)</th>
                  <th className="py-1.5 px-3 font-medium text-right">Stake</th>
                  <th className="py-1.5 px-3 font-medium text-right">Est. P&L</th>
                  <th className="py-1.5 px-3 font-medium text-right">Expiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151A24]">
                {openPositions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#6B7280] font-sans text-xs">
                      No open positions. Execute Buy [B] or Sell [S] in the order ticket.
                    </td>
                  </tr>
                ) : (
                  openPositions.map((p) => {
                    const inst = instMap[p.instrumentId];
                    const dec = inst?.priceDecimals ?? 2;
                    const mark = tickers[p.instrumentId]?.price ?? p.entryPrice;
                    const isBuy = p.side === 'BUY';
                    const isWin = isBuy ? mark > p.entryPrice : mark < p.entryPrice;
                    const isTie = mark === p.entryPrice;
                    const bps = p.entryPrice > 0 ? ((mark - p.entryPrice) / p.entryPrice) * 10000 : 0;
                    const estPnl = isWin ? p.stake * (p.payoutPct / 100) : isTie ? 0 : -p.stake;
                    const remMs = Math.max(0, p.expiryTime - nowMs);
                    const pct = Math.min(100, (remMs / (p.durationSec * 1000)) * 100);

                    return (
                      <tr
                        key={p.id}
                        onClick={() => onSelectInstrument(p.instrumentId)}
                        className="hover:bg-[#141923] cursor-pointer"
                      >
                        <td className="py-1.5 px-3 font-semibold text-white">{p.symbol}</td>
                        <td
                          className={`py-1.5 px-3 font-semibold ${
                            isBuy ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                          }`}
                        >
                          {p.side}
                        </td>
                        <td className="py-1.5 px-3 text-right text-[#D1D5DB]">
                          {fmtPrice(p.entryPrice, dec)}
                        </td>
                        <td className="py-1.5 px-3 text-right text-white">
                          {fmtPrice(mark, dec)}
                        </td>
                        <td
                          className={`py-1.5 px-3 text-right ${
                            bps >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                          }`}
                        >
                          {bps >= 0 ? '+' : ''}
                          {bps.toFixed(1)}
                        </td>
                        <td className="py-1.5 px-3 text-right text-[#D1D5DB]">
                          {fmtUsd(p.stake)}
                        </td>
                        <td
                          className={`py-1.5 px-3 text-right font-semibold ${
                            isWin ? 'text-[#0ECB81]' : isTie ? 'text-[#F59E0B]' : 'text-[#F6465D]'
                          }`}
                        >
                          {fmtUsd(estPnl, true)}
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <div className="w-14 h-1 bg-[#1C2230] overflow-hidden">
                              <div
                                className={isWin ? 'h-full bg-[#0ECB81]' : 'h-full bg-[#F6465D]'}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-white w-10 text-right">
                              {fmtTimer(Math.ceil(remMs / 1000))}
                            </span>
                          </div>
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
              <thead className="sticky top-0 bg-[#0B0E14] text-[10px] uppercase text-[#6B7280] border-b border-[#1A1F2B]">
                <tr>
                  <th className="py-1.5 px-3 font-medium">Settled</th>
                  <th className="py-1.5 px-3 font-medium">Instrument</th>
                  <th className="py-1.5 px-3 font-medium">Side</th>
                  <th className="py-1.5 px-3 font-medium text-right">Expiry</th>
                  <th className="py-1.5 px-3 font-medium text-right">Entry</th>
                  <th className="py-1.5 px-3 font-medium text-right">Close</th>
                  <th className="py-1.5 px-3 font-medium text-right">Stake</th>
                  <th className="py-1.5 px-3 font-medium text-right">Result</th>
                  <th className="py-1.5 px-3 font-medium text-right">Realized P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151A24]">
                {closedTrades.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-[#6B7280] font-sans text-xs">
                      No settled trades in local session ledger yet.
                    </td>
                  </tr>
                ) : (
                  closedTrades.map((t) => {
                    const dec = instMap[t.instrumentId]?.priceDecimals ?? 2;
                    return (
                      <tr key={t.id} className="hover:bg-[#141923]">
                        <td className="py-1.5 px-3 text-[#788296]">{fmtClock(t.expiryTime)}</td>
                        <td className="py-1.5 px-3 font-semibold text-white">{t.symbol}</td>
                        <td
                          className={`py-1.5 px-3 font-semibold ${
                            t.side === 'BUY' ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                          }`}
                        >
                          {t.side}
                        </td>
                        <td className="py-1.5 px-3 text-right text-[#788296]">
                          {fmtTimer(t.durationSec)}
                        </td>
                        <td className="py-1.5 px-3 text-right text-[#D1D5DB]">
                          {fmtPrice(t.entryPrice, dec)}
                        </td>
                        <td className="py-1.5 px-3 text-right text-white">
                          {fmtPrice(t.closePrice, dec)}
                        </td>
                        <td className="py-1.5 px-3 text-right text-[#D1D5DB]">
                          {fmtUsd(t.stake)}
                        </td>
                        <td
                          className={`py-1.5 px-3 text-right font-semibold ${
                            t.outcome === 'WIN'
                              ? 'text-[#0ECB81]'
                              : t.outcome === 'TIE'
                              ? 'text-[#F59E0B]'
                              : 'text-[#F6465D]'
                          }`}
                        >
                          {t.outcome}
                        </td>
                        <td
                          className={`py-1.5 px-3 text-right font-semibold ${
                            t.pnl > 0
                              ? 'text-[#0ECB81]'
                              : t.pnl < 0
                              ? 'text-[#F6465D]'
                              : 'text-[#9CA3AF]'
                          }`}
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
              <thead className="sticky top-0 bg-[#0B0E14] text-[10px] uppercase text-[#6B7280] border-b border-[#1A1F2B]">
                <tr>
                  <th className="py-1.5 px-3 font-medium">Instrument</th>
                  <th className="py-1.5 px-3 font-medium text-right">Last Price</th>
                  <th className="py-1.5 px-3 font-medium text-right">24h Change</th>
                  <th className="py-1.5 px-3 font-medium text-right">24h High</th>
                  <th className="py-1.5 px-3 font-medium text-right">24h Low</th>
                  <th className="py-1.5 px-3 font-medium text-right">24h Turnover</th>
                  <th className="py-1.5 px-3 font-medium text-right">Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151A24]">
                {instruments.map((inst) => {
                  const t = tickers[inst.id];
                  const up = (t?.changePct ?? 0) >= 0;
                  const active = inst.id === activeInstrumentId;
                  return (
                    <tr
                      key={inst.id}
                      onClick={() => onSelectInstrument(inst.id)}
                      className={`cursor-pointer ${
                        active ? 'bg-[#161D2B]' : 'hover:bg-[#141923]'
                      }`}
                    >
                      <td className="py-1.5 px-3 font-semibold text-white">
                        {inst.symbol}{' '}
                        <span className="text-[#6B7280] font-normal ml-1">{inst.name}</span>
                      </td>
                      <td className="py-1.5 px-3 text-right text-white font-medium">
                        {fmtPrice(t?.price ?? 0, inst.priceDecimals)}
                      </td>
                      <td
                        className={`py-1.5 px-3 text-right ${
                          up ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                        }`}
                      >
                        {up ? '+' : ''}
                        {(t?.changePct ?? 0).toFixed(2)}%
                      </td>
                      <td className="py-1.5 px-3 text-right text-[#D1D5DB]">
                        {fmtPrice(t?.high24h ?? 0, inst.priceDecimals)}
                      </td>
                      <td className="py-1.5 px-3 text-right text-[#D1D5DB]">
                        {fmtPrice(t?.low24h ?? 0, inst.priceDecimals)}
                      </td>
                      <td className="py-1.5 px-3 text-right text-[#9CA3AF]">
                        {fmtCompact(t?.quoteVol24h ?? 0, '$')}
                      </td>
                      <td className="py-1.5 px-3 text-right text-[#0ECB81]">
                        {customPayoutPct ?? inst.payoutPct}%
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
              currentBalance={currentBalance}
            />
          )}
        </div>
      )}
    </section>
  );
});
