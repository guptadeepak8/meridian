import React, { useState } from 'react';
import { Instrument, MarketPrint, OrderBookSnapshot } from '../types/desk';
import { fmtClock, fmtPrice, fmtQty } from '../data/instruments';

interface OrderBookTapeProps {
  instrument: Instrument;
  orderBook: OrderBookSnapshot | null;
  prints: MarketPrint[];
  lastPrice: number;
}

export const OrderBookTape: React.FC<OrderBookTapeProps> = React.memo(function OrderBookTape({
  instrument,
  orderBook,
  prints,
  lastPrice,
}) {
  const [viewMode, setViewMode] = useState<'split' | 'book' | 'tape'>('split');

  const asks = orderBook ? orderBook.asks.slice(viewMode === 'split' ? -8 : -12) : [];
  const bids = orderBook ? orderBook.bids.slice(0, viewMode === 'split' ? 8 : 12) : [];
  const spread = orderBook?.spread ?? 0;
  const spreadBps = orderBook?.spreadBps ?? 0;
  const bidRatio = orderBook?.bidVolumeRatio ?? 50;

  return (
    <aside className="w-[252px] shrink-0 h-full bg-[#0E1117] border-l border-[#1A1F2B] flex flex-col overflow-hidden">
      {/* Header Tabs */}
      <div className="h-8 shrink-0 border-b border-[#1A1F2B] px-2 flex items-center justify-between text-[11px] font-medium">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setViewMode('split')}
            className={`px-1.5 py-0.5 cursor-pointer transition-colors ${
              viewMode === 'split' ? 'text-white bg-[#1C2230]' : 'text-[#788296] hover:text-white'
            }`}
          >
            Book + Tape
          </button>
          <button
            onClick={() => setViewMode('book')}
            className={`px-1.5 py-0.5 cursor-pointer transition-colors ${
              viewMode === 'book' ? 'text-white bg-[#1C2230]' : 'text-[#788296] hover:text-white'
            }`}
          >
            L2 Book
          </button>
          <button
            onClick={() => setViewMode('tape')}
            className={`px-1.5 py-0.5 cursor-pointer transition-colors ${
              viewMode === 'tape' ? 'text-white bg-[#1C2230]' : 'text-[#788296] hover:text-white'
            }`}
          >
            Tape
          </button>
        </div>
        <span className="text-[10px] font-mono text-[#6B7280]">{instrument.base}</span>
      </div>

      {/* L2 Order Book Section */}
      {viewMode !== 'tape' && (
        <div
          className={`flex flex-col min-h-0 ${
            viewMode === 'split' ? 'h-[57%] border-b border-[#1A1F2B]' : 'flex-1'
          }`}
        >
          {/* Column Headers */}
          <div className="grid grid-cols-3 px-2.5 py-1 text-[9.5px] font-mono uppercase text-[#6B7280] border-b border-[#151A24] shrink-0">
            <span>Price ({instrument.quote})</span>
            <span className="text-right">Size ({instrument.base})</span>
            <span className="text-right">Total</span>
          </div>

          {/* Asks */}
          <div className="flex-1 flex flex-col justify-end overflow-hidden py-0.5">
            {asks.map((level) => (
              <div
                key={`a-${level.price}`}
                className="relative grid grid-cols-3 px-2.5 py-[2px] text-[10.5px] font-mono tabular-nums leading-tight"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 bg-[#F6465D]/12"
                  style={{ width: `${level.depthPct}%` }}
                />
                <span className="relative text-[#F6465D]">
                  {fmtPrice(level.price, instrument.priceDecimals)}
                </span>
                <span className="relative text-right text-[#D1D5DB]">
                  {fmtQty(level.size, instrument.qtyDecimals)}
                </span>
                <span className="relative text-right text-[#788296]">
                  {fmtQty(level.total, instrument.qtyDecimals)}
                </span>
              </div>
            ))}
          </div>

          {/* Mid Price & Spread Strip */}
          <div className="px-2.5 py-1.5 border-y border-[#1A1F2B] bg-[#0B0E14] flex items-center justify-between font-mono tabular-nums shrink-0">
            <span className="text-[12.5px] font-bold text-white">
              {fmtPrice(lastPrice, instrument.priceDecimals)}
            </span>
            <span className="text-[10px] text-[#788296]">
              Spr {fmtPrice(spread, instrument.priceDecimals)} ({spreadBps.toFixed(2)}bp)
            </span>
          </div>

          {/* Bids */}
          <div className="flex-1 flex flex-col justify-start overflow-hidden py-0.5">
            {bids.map((level) => (
              <div
                key={`b-${level.price}`}
                className="relative grid grid-cols-3 px-2.5 py-[2px] text-[10.5px] font-mono tabular-nums leading-tight"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 bg-[#0ECB81]/12"
                  style={{ width: `${level.depthPct}%` }}
                />
                <span className="relative text-[#0ECB81]">
                  {fmtPrice(level.price, instrument.priceDecimals)}
                </span>
                <span className="relative text-right text-[#D1D5DB]">
                  {fmtQty(level.size, instrument.qtyDecimals)}
                </span>
                <span className="relative text-right text-[#788296]">
                  {fmtQty(level.total, instrument.qtyDecimals)}
                </span>
              </div>
            ))}
          </div>

          {/* Depth Imbalance Bar */}
          <div className="px-2.5 py-1 border-t border-[#151A24] shrink-0">
            <div className="flex items-center justify-between text-[9.5px] font-mono tabular-nums mb-1">
              <span className="text-[#0ECB81]">B {bidRatio}%</span>
              <span className="text-[#F6465D]">{100 - bidRatio}% A</span>
            </div>
            <div className="h-[2px] w-full bg-[#F6465D]/70 flex overflow-hidden">
              <div className="h-full bg-[#0ECB81]" style={{ width: `${bidRatio}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* Live Market Trade Tape Section */}
      {viewMode !== 'book' && (
        <div className={`flex flex-col min-h-0 ${viewMode === 'split' ? 'h-[43%]' : 'flex-1'}`}>
          <div className="grid grid-cols-3 px-2.5 py-1 text-[9.5px] font-mono uppercase text-[#6B7280] border-b border-[#151A24] shrink-0">
            <span>Price</span>
            <span className="text-right">Size</span>
            <span className="text-right">Time</span>
          </div>

          <div className="flex-1 overflow-y-auto py-0.5">
            {prints.map((p, idx) => (
              <div
                key={`${p.id}-${idx}`}
                className="grid grid-cols-3 px-2.5 py-[2px] text-[10.5px] font-mono tabular-nums leading-tight hover:bg-[#141923]"
              >
                <span className={p.side === 'BUY' ? 'text-[#0ECB81]' : 'text-[#F6465D]'}>
                  {fmtPrice(p.price, instrument.priceDecimals)}
                </span>
                <span className="text-right text-[#D1D5DB]">
                  {fmtQty(p.size, instrument.qtyDecimals)}
                </span>
                <span className="text-right text-[#6B7280]">{fmtClock(p.timeMs)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
});
