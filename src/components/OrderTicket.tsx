import React, { useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { ClosedTrade, Instrument, Position } from '../types/desk';
import { DeskTheme, fmtPrice, fmtQty, fmtUsd } from '../data/instruments';

interface OrderTicketProps {
  instrument: Instrument;
  lastPrice: number;
  balance: number;
  startingBalance: number;
  qty: number;
  onQtyChange: (val: number) => void;
  position: Position | undefined;
  totalPositionsValue: number;
  closedTrades: ClosedTrade[];
  onBuy: (qty: number) => void;
  onSell: (qty: number) => void;
  theme: DeskTheme;
}

function roundQty(val: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.max(0, Math.round(val * f) / f);
}

export const OrderTicket: React.FC<OrderTicketProps> = React.memo(function OrderTicket({
  instrument,
  lastPrice,
  balance,
  startingBalance,
  qty,
  onQtyChange,
  position,
  totalPositionsValue,
  closedTrades,
  onBuy,
  onSell,
  theme,
}) {
  const [notice, setNotice] = useState<string | null>(null);

  const orderTotal = qty * lastPrice;
  const heldQty = position?.qty ?? 0;

  const unrealizedPnl =
    position && lastPrice > 0 ? (lastPrice - position.avgEntryPrice) * position.qty : 0;
  const unrealizedPct =
    position && position.avgEntryPrice > 0 && lastPrice > 0
      ? ((lastPrice - position.avgEntryPrice) / position.avgEntryPrice) * 100
      : 0;

  const metrics = useMemo(() => {
    const count = closedTrades.length;
    const wins = closedTrades.filter((t) => t.pnl > 0);
    const losses = closedTrades.filter((t) => t.pnl < 0);
    const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
    const netPnl = closedTrades.reduce((s, t) => s + t.pnl, 0);
    const winRate = count > 0 ? (wins.length / count) * 100 : 0;
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;

    let peak = startingBalance;
    let maxDd = 0;
    const chrono = [...closedTrades].reverse();
    for (const t of chrono) {
      if (t.equityAfter > peak) peak = t.equityAfter;
      const dd = peak > 0 ? ((peak - t.equityAfter) / peak) * 100 : 0;
      if (dd > maxDd) maxDd = dd;
    }

    return { count, winRate, netPnl, profitFactor, maxDd };
  }, [closedTrades, startingBalance]);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 1700);
  };

  const handleBuy = () => {
    if (lastPrice <= 0) return flash('Waiting for price');
    if (qty <= 0) return flash('Enter quantity');
    if (orderTotal > balance + 0.001) return flash('Insufficient cash');
    onBuy(qty);
  };

  const handleSell = () => {
    if (lastPrice <= 0) return flash('Waiting for price');
    if (heldQty <= 0) return flash(`No ${instrument.base} held — Buy first`);
    if (qty <= 0) return flash('Enter quantity');
    onSell(Math.min(qty, heldQty));
  };

  const setPercentCash = (pct: number) => {
    if (lastPrice <= 0) return;
    const maxQty = (balance * pct) / lastPrice;
    const f = Math.pow(10, instrument.qtyDecimals);
    const floored = Math.floor(maxQty * f) / f;
    if (floored > 0) onQtyChange(floored);
  };

  return (
    <aside
      className="w-[264px] shrink-0 h-full border-l flex flex-col justify-between overflow-y-auto"
      style={{
        backgroundColor: theme.panel,
        borderColor: theme.border,
        color: theme.textPrimary,
      }}
    >
      <div>
        <div
          className="h-8 border-b px-3 flex items-center justify-between text-[11px]"
          style={{ borderColor: theme.border }}
        >
          <span className="font-semibold">Order Ticket</span>
          <span className="font-mono" style={{ color: theme.textMuted }}>
            {instrument.symbol}
          </span>
        </div>

        <div className="p-3 space-y-3.5">
          {/* Quantity Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px]">
              <span style={{ color: theme.textSecondary }}>Qty ({instrument.base})</span>
              <div className="flex items-center gap-1 font-mono text-[10px]">
                {[0.25, 0.5, 1].map((pct) => (
                  <button
                    key={pct}
                    onClick={() => setPercentCash(pct)}
                    className="px-1 py-0.5 cursor-pointer"
                    style={{ backgroundColor: theme.surface, color: theme.textSecondary }}
                  >
                    {pct === 1 ? 'MAX' : `${pct * 100}%`}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="flex items-center border"
              style={{ backgroundColor: theme.bg, borderColor: theme.border }}
            >
              <button
                onClick={() =>
                  onQtyChange(
                    roundQty(Math.max(instrument.qtyStep, qty - instrument.qtyStep), instrument.qtyDecimals)
                  )
                }
                className="px-2.5 py-2 cursor-pointer"
                style={{ color: theme.textSecondary }}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="flex-1 flex items-center justify-center font-mono">
                <input
                  type="number"
                  min={0}
                  step={instrument.qtyStep}
                  value={qty}
                  onChange={(e) => {
                    const v = Math.max(0, Number(e.target.value));
                    onQtyChange(Number.isFinite(v) ? v : 0);
                  }}
                  className="w-24 bg-transparent text-center text-[14px] font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  style={{ color: theme.textPrimary }}
                />
              </div>
              <button
                onClick={() =>
                  onQtyChange(roundQty(qty + instrument.qtyStep, instrument.qtyDecimals))
                }
                className="px-2.5 py-2 cursor-pointer"
                style={{ color: theme.textSecondary }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {instrument.qtyPresets.map((val) => {
                const active = qty === val;
                return (
                  <button
                    key={val}
                    onClick={() => onQtyChange(val)}
                    className="py-1 text-[10px] font-mono border cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.surface : theme.bg,
                      borderColor: active ? theme.accent : theme.border,
                      color: active ? theme.textPrimary : theme.textSecondary,
                    }}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Order Summary Table */}
          <div
            className="border divide-y text-[11px] font-mono tabular-nums"
            style={{
              backgroundColor: theme.panelAlt,
              borderColor: theme.border,
            }}
          >
            <div
              className="flex justify-between px-2.5 py-1.5"
              style={{ borderColor: theme.borderSubtle }}
            >
              <span style={{ color: theme.textMuted }}>Price</span>
              <span>{fmtPrice(lastPrice, instrument.priceDecimals)}</span>
            </div>
            <div
              className="flex justify-between px-2.5 py-1.5"
              style={{ borderColor: theme.borderSubtle }}
            >
              <span style={{ color: theme.textMuted }}>Order Total</span>
              <span className="font-semibold">{fmtUsd(orderTotal)}</span>
            </div>
            <div
              className="flex justify-between px-2.5 py-1.5"
              style={{ borderColor: theme.borderSubtle }}
            >
              <span style={{ color: theme.textMuted }}>Cash Available</span>
              <span>{fmtUsd(balance)}</span>
            </div>
            <div
              className="flex justify-between px-2.5 py-1.5"
              style={{ borderColor: theme.borderSubtle }}
            >
              <span style={{ color: theme.textMuted }}>Positions Value</span>
              <span>{fmtUsd(totalPositionsValue)}</span>
            </div>
          </div>

          {/* Active Holding Card */}
          {position && position.qty > 0 && (
            <div
              className="border px-2.5 py-2 space-y-1 text-[11px] font-mono tabular-nums"
              style={{
                backgroundColor: theme.panelAlt,
                borderColor: unrealizedPnl >= 0 ? theme.up : theme.down,
              }}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  Held {fmtQty(position.qty, instrument.qtyDecimals)} {instrument.base}
                </span>
                <button
                  onClick={() => onQtyChange(position.qty)}
                  className="text-[10px] underline cursor-pointer"
                  style={{ color: theme.accent }}
                >
                  All
                </button>
              </div>
              <div className="flex items-center justify-between text-[10.5px]">
                <span style={{ color: theme.textMuted }}>
                  Avg {fmtPrice(position.avgEntryPrice, instrument.priceDecimals)}
                </span>
                <span
                  className="font-semibold"
                  style={{ color: unrealizedPnl >= 0 ? theme.up : theme.down }}
                >
                  {fmtUsd(unrealizedPnl, true)} ({unrealizedPct >= 0 ? '+' : ''}
                  {unrealizedPct.toFixed(2)}%)
                </span>
              </div>
            </div>
          )}

          {notice && (
            <div
              className="px-2.5 py-1.5 border text-[11px] font-mono text-center"
              style={{ borderColor: theme.down, color: theme.down }}
            >
              {notice}
            </div>
          )}

          {/* BUY / SELL Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              onClick={handleBuy}
              className="py-3 px-3 font-bold text-[12px] tracking-wide flex flex-col items-center justify-center cursor-pointer active:opacity-90"
              style={{
                backgroundColor: theme.up,
                color: theme.isDark ? '#061810' : '#FFFFFF',
              }}
            >
              <span>BUY {instrument.base}</span>
              <span className="text-[10px] font-mono opacity-75 mt-0.5">[B]</span>
            </button>
            <button
              onClick={handleSell}
              className="py-3 px-3 text-white font-bold text-[12px] tracking-wide flex flex-col items-center justify-center cursor-pointer active:opacity-90"
              style={{
                backgroundColor: theme.down,
                opacity: heldQty > 0 ? 1 : 0.45,
              }}
            >
              <span>SELL {instrument.base}</span>
              <span className="text-[10px] font-mono opacity-80 mt-0.5">[S]</span>
            </button>
          </div>
        </div>
      </div>

      {/* Session Risk Metrics */}
      <div
        className="border-t"
        style={{ backgroundColor: theme.panelAlt, borderColor: theme.border }}
      >
        <div
          className="px-3 py-1.5 border-b text-[10px] font-mono uppercase tracking-wider"
          style={{ borderColor: theme.borderSubtle, color: theme.textMuted }}
        >
          Session Metrics
        </div>
        <div className="grid grid-cols-2 text-[11px] font-mono tabular-nums">
          <div
            className="px-3 py-2 border-r border-b"
            style={{ borderColor: theme.borderSubtle }}
          >
            <div className="text-[9.5px]" style={{ color: theme.textMuted }}>
              REALIZED P&L
            </div>
            <div
              className="font-semibold mt-0.5"
              style={{ color: metrics.netPnl >= 0 ? theme.up : theme.down }}
            >
              {fmtUsd(metrics.netPnl, true)}
            </div>
          </div>
          <div className="px-3 py-2 border-b" style={{ borderColor: theme.borderSubtle }}>
            <div className="text-[9.5px]" style={{ color: theme.textMuted }}>
              WIN RATE
            </div>
            <div className="font-semibold mt-0.5">
              {metrics.count > 0 ? `${metrics.winRate.toFixed(1)}%` : '—'}
            </div>
          </div>
          <div className="px-3 py-2 border-r" style={{ borderColor: theme.borderSubtle }}>
            <div className="text-[9.5px]" style={{ color: theme.textMuted }}>
              PROFIT FACTOR
            </div>
            <div className="font-semibold mt-0.5">
              {metrics.count > 0 ? metrics.profitFactor.toFixed(2) : '—'}
            </div>
          </div>
          <div className="px-3 py-2">
            <div className="text-[9.5px]" style={{ color: theme.textMuted }}>
              MAX DRAWDOWN
            </div>
            <div className="font-semibold mt-0.5">
              {metrics.maxDd > 0 ? `-${metrics.maxDd.toFixed(2)}%` : '0.00%'}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
});
