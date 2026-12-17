import React, { useState } from 'react';
import { Instrument, MarketPrint, OrderBookSnapshot } from '../types/desk';
import { DeskTheme, fmtClock, fmtPrice, fmtQty } from '../data/instruments';

interface OrderBookTapeProps {
  instrument: Instrument;
  orderBook: OrderBookSnapshot | null;
  prints: MarketPrint[];
  lastPrice: number;
  theme: DeskTheme;
}

export const OrderBookTape: React.FC<OrderBookTapeProps> = React.memo(function OrderBookTape({
  instrument,
  orderBook,
  prints,
  lastPrice,
  theme,
}) {
  const [viewMode, setViewMode] = useState<'split' | 'book' | 'tape'>('split');

  const asks = orderBook ? orderBook.asks.slice(viewMode === 'split' ? -8 : -12) : [];
  const bids = orderBook ? orderBook.bids.slice(0, viewMode === 'split' ? 8 : 12) : [];
  const spread = orderBook?.spread ?? 0;
  const spreadBps = orderBook?.spreadBps ?? 0;
  const bidRatio = orderBook?.bidVolumeRatio ?? 50;

  return (
    <aside
      className="w-[252px] shrink-0 h-full border-l flex flex-col overflow-hidden"
      style={{
        backgroundColor: theme.panel,
        borderColor: theme.border,
        color: theme.textPrimary,
      }}
    >
      {/* Header Tabs */}
      <div
        className="h-8 shrink-0 border-b px-2 flex items-center justify-between text-[11px] font-medium"
        style={{ borderColor: theme.border }}
      >
        <div className="flex items-center gap-1">
          {(
            [
              ['split', 'Book + Tape'],
              ['book', 'L2 Book'],
              ['tape', 'Tape'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className="px-1.5 py-0.5 cursor-pointer"
              style={{
                backgroundColor: viewMode === mode ? theme.surface : 'transparent',
                color: viewMode === mode ? theme.textPrimary : theme.textMuted,
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[10px] font-mono" style={{ color: theme.textMuted }}>
          {instrument.base}
        </span>
      </div>

      {/* L2 Order Book */}
      {viewMode !== 'tape' && (
        <div
          className={`flex flex-col min-h-0 ${viewMode === 'split' ? 'h-[57%] border-b' : 'flex-1'}`}
          style={{ borderColor: theme.border }}
        >
          <div
            className="grid grid-cols-3 px-2.5 py-1 text-[9.5px] font-mono uppercase border-b shrink-0"
            style={{ color: theme.textMuted, borderColor: theme.borderSubtle }}
          >
            <span>Price ({instrument.quote})</span>
            <span className="text-right">Size</span>
            <span className="text-right">Total</span>
          </div>

          <div className="flex-1 flex flex-col justify-end overflow-hidden py-0.5">
            {asks.map((level) => (
              <div
                key={`a-${level.price}`}
                className="relative grid grid-cols-3 px-2.5 py-[2px] text-[10.5px] font-mono tabular-nums leading-tight"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 right-0"
                  style={{ width: `${level.depthPct}%`, backgroundColor: theme.downSoft }}
                />
                <span className="relative" style={{ color: theme.down }}>
                  {fmtPrice(level.price, instrument.priceDecimals)}
                </span>
                <span className="relative text-right">
                  {fmtQty(level.size, instrument.qtyDecimals)}
                </span>
                <span className="relative text-right" style={{ color: theme.textMuted }}>
                  {fmtQty(level.total, instrument.qtyDecimals)}
                </span>
              </div>
            ))}
          </div>

          {/* Mid Price & Spread */}
          <div
            className="px-2.5 py-1.5 border-y flex items-center justify-between font-mono tabular-nums shrink-0"
            style={{ backgroundColor: theme.panelAlt, borderColor: theme.border }}
          >
            <span className="text-[12.5px] font-bold">
              {fmtPrice(lastPrice, instrument.priceDecimals)}
            </span>
            <span className="text-[10px]" style={{ color: theme.textMuted }}>
              Spr {fmtPrice(spread, instrument.priceDecimals)} ({spreadBps.toFixed(2)}bp)
            </span>
          </div>

          <div className="flex-1 flex flex-col justify-start overflow-hidden py-0.5">
            {bids.map((level) => (
              <div
                key={`b-${level.price}`}
                className="relative grid grid-cols-3 px-2.5 py-[2px] text-[10.5px] font-mono tabular-nums leading-tight"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 right-0"
                  style={{ width: `${level.depthPct}%`, backgroundColor: theme.upSoft }}
                />
                <span className="relative" style={{ color: theme.up }}>
                  {fmtPrice(level.price, instrument.priceDecimals)}
                </span>
                <span className="relative text-right">
                  {fmtQty(level.size, instrument.qtyDecimals)}
                </span>
                <span className="relative text-right" style={{ color: theme.textMuted }}>
                  {fmtQty(level.total, instrument.qtyDecimals)}
                </span>
              </div>
            ))}
          </div>

          {/* Imbalance Bar */}
          <div
            className="px-2.5 py-1 border-t shrink-0"
            style={{ borderColor: theme.borderSubtle }}
          >
            <div className="flex items-center justify-between text-[9.5px] font-mono tabular-nums mb-1">
              <span style={{ color: theme.up }}>B {bidRatio}%</span>
              <span style={{ color: theme.down }}>{100 - bidRatio}% A</span>
            </div>
            <div
              className="h-[2px] w-full flex overflow-hidden"
              style={{ backgroundColor: theme.down }}
            >
              <div className="h-full" style={{ width: `${bidRatio}%`, backgroundColor: theme.up }} />
            </div>
          </div>
        </div>
      )}

      {/* Live Trade Tape */}
      {viewMode !== 'book' && (
        <div className={`flex flex-col min-h-0 ${viewMode === 'split' ? 'h-[43%]' : 'flex-1'}`}>
          <div
            className="grid grid-cols-3 px-2.5 py-1 text-[9.5px] font-mono uppercase border-b shrink-0"
            style={{ color: theme.textMuted, borderColor: theme.borderSubtle }}
          >
            <span>Price</span>
            <span className="text-right">Size</span>
            <span className="text-right">Time</span>
          </div>

          <div className="flex-1 overflow-y-auto py-0.5">
            {prints.map((p, idx) => (
              <div
                key={`${p.id}-${idx}`}
                className="grid grid-cols-3 px-2.5 py-[2px] text-[10.5px] font-mono tabular-nums leading-tight"
              >
                <span style={{ color: p.side === 'BUY' ? theme.up : theme.down }}>
                  {fmtPrice(p.price, instrument.priceDecimals)}
                </span>
                <span className="text-right">{fmtQty(p.size, instrument.qtyDecimals)}</span>
                <span className="text-right" style={{ color: theme.textMuted }}>
                  {fmtClock(p.timeMs)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
});
