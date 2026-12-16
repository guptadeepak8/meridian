import React, { useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { ActivePosition, ClosedTrade, Instrument, TradeSide } from '../types/desk';
import { EXPIRY_PRESETS, fmtTimer, fmtUsd } from '../data/instruments';

interface OrderTicketProps {
  instrument: Instrument;
  lastPrice: number;
  balance: number;
  startingBalance: number;
  stake: number;
  onStakeChange: (val: number) => void;
  durationSec: number;
  onDurationChange: (sec: number) => void;
  payoutPct: number;
  openPositions: ActivePosition[];
  closedTrades: ClosedTrade[];
  onExecute: (side: TradeSide) => void;
}

export const OrderTicket: React.FC<OrderTicketProps> = React.memo(function OrderTicket({
  instrument,
  lastPrice,
  balance,
  startingBalance,
  stake,
  onStakeChange,
  durationSec,
  onDurationChange,
  payoutPct,
  openPositions,
  closedTrades,
  onExecute,
}) {
  const [notice, setNotice] = useState<string | null>(null);

  const estProfit = stake * (payoutPct / 100);
  const estReturn = stake + estProfit;
  const openRisk = useMemo(
    () => openPositions.reduce((sum, p) => sum + p.stake, 0),
    [openPositions]
  );

  // Real session analytics computed from closed trades
  const metrics = useMemo(() => {
    const count = closedTrades.length;
    const wins = closedTrades.filter((t) => t.outcome === 'WIN');
    const losses = closedTrades.filter((t) => t.outcome === 'LOSS');
    const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
    const netPnl = closedTrades.reduce((s, t) => s + t.pnl, 0);
    const winRate = count > 0 ? (wins.length / count) * 100 : 0;
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;

    // Max drawdown across session balance curve
    let peak = startingBalance;
    let maxDd = 0;
    const chrono = [...closedTrades].reverse();
    for (const t of chrono) {
      if (t.balanceAfter > peak) peak = t.balanceAfter;
      const dd = peak > 0 ? ((peak - t.balanceAfter) / peak) * 100 : 0;
      if (dd > maxDd) maxDd = dd;
    }

    return { count, winRate, netPnl, profitFactor, maxDd };
  }, [closedTrades, startingBalance]);

  const submit = (side: TradeSide) => {
    if (lastPrice <= 0) {
      setNotice('Awaiting market price');
      window.setTimeout(() => setNotice(null), 1600);
      return;
    }
    if (stake <= 0 || stake > balance) {
      setNotice(stake <= 0 ? 'Invalid stake' : 'Insufficient balance');
      window.setTimeout(() => setNotice(null), 1600);
      return;
    }
    onExecute(side);
  };

  const setPercentStake = (pct: number) => {
    const v = Math.max(1, Math.floor((balance * pct) / 100));
    onStakeChange(v);
  };

  return (
    <aside className="w-[264px] shrink-0 h-full bg-[#0E1117] border-l border-[#1A1F2B] flex flex-col justify-between overflow-y-auto">
      <div>
        {/* Ticket Header */}
        <div className="h-8 border-b border-[#1A1F2B] px-3 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[#E6E8EC]">Order Ticket</span>
          <span className="font-mono text-[#788296]">{instrument.symbol}</span>
        </div>

        <div className="p-3 space-y-3.5">
          {/* Expiration Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] text-[#788296]">
              <span>Expiration</span>
              <span className="font-mono">SEC / MIN</span>
            </div>

            <div className="flex items-center border border-[#222836] bg-[#090B0F]">
              <button
                onClick={() =>
                  onDurationChange(Math.max(5, durationSec - (durationSec <= 30 ? 5 : 15)))
                }
                className="px-2.5 py-2 text-[#788296] hover:text-white hover:bg-[#161B26] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="flex-1 text-center font-mono text-[14px] font-semibold tabular-nums text-white">
                {fmtTimer(durationSec)}
              </div>
              <button
                onClick={() =>
                  onDurationChange(Math.min(3600, durationSec + (durationSec < 30 ? 5 : 15)))
                }
                className="px-2.5 py-2 text-[#788296] hover:text-white hover:bg-[#161B26] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-6 gap-1">
              {EXPIRY_PRESETS.map((sec) => {
                const active = durationSec === sec;
                return (
                  <button
                    key={sec}
                    onClick={() => onDurationChange(sec)}
                    className={`py-1 text-[10px] font-mono border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1D2433] border-[#3B82F6] text-white'
                        : 'bg-[#090B0F] border-[#1A1F2B] text-[#788296] hover:text-white'
                    }`}
                  >
                    {sec < 60 ? `${sec}s` : `${sec / 60}m`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stake Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] text-[#788296]">
              <span>Stake (USD)</span>
              <div className="flex items-center gap-1 font-mono text-[10px]">
                {[1, 2, 5, 10].map((pct) => (
                  <button
                    key={pct}
                    onClick={() => setPercentStake(pct)}
                    className="px-1 py-0.5 text-[#788296] hover:text-white hover:bg-[#1A202E] cursor-pointer"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center border border-[#222836] bg-[#090B0F] focus-within:border-[#3B82F6]">
              <button
                onClick={() =>
                  onStakeChange(Math.max(1, stake - (stake <= 100 ? 10 : 50)))
                }
                className="px-2.5 py-2 text-[#788296] hover:text-white hover:bg-[#161B26] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="flex-1 flex items-center justify-center font-mono">
                <span className="text-[#6B7280] text-xs mr-0.5">$</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={stake}
                  onChange={(e) => {
                    const v = Math.max(0, Number(e.target.value));
                    onStakeChange(Number.isFinite(v) ? v : 0);
                  }}
                  className="w-24 bg-transparent text-center text-[14px] font-semibold tabular-nums text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
              <button
                onClick={() =>
                  onStakeChange(Math.min(Math.max(1, Math.floor(balance)), stake + (stake < 100 ? 10 : 50)))
                }
                className="px-2.5 py-2 text-[#788296] hover:text-white hover:bg-[#161B26] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {[50, 100, 250, 500].map((val) => (
                <button
                  key={val}
                  onClick={() => onStakeChange(val)}
                  className={`py-1 text-[10px] font-mono border transition-colors cursor-pointer ${
                    stake === val
                      ? 'bg-[#1D2433] border-[#3B82F6] text-white'
                      : 'bg-[#090B0F] border-[#1A1F2B] text-[#788296] hover:text-white'
                  }`}
                >
                  ${val}
                </button>
              ))}
            </div>
          </div>

          {/* Concise Order Specs Table */}
          <div className="border border-[#1A1F2B] bg-[#090B0F] divide-y divide-[#151A24] text-[11px] font-mono tabular-nums">
            <div className="flex justify-between px-2.5 py-1.5">
              <span className="text-[#6B7280]">Payout Rate</span>
              <span className="text-[#E6E8EC]">{payoutPct}%</span>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <span className="text-[#6B7280]">Net Profit</span>
              <span className="text-[#0ECB81]">+{fmtUsd(estProfit)}</span>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <span className="text-[#6B7280]">Total Return</span>
              <span className="text-white font-semibold">{fmtUsd(estReturn)}</span>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <span className="text-[#6B7280]">Open Risk</span>
              <span className="text-[#D1D5DB]">{fmtUsd(openRisk)}</span>
            </div>
          </div>

          {notice && (
            <div className="px-2.5 py-1.5 border border-[#F6465D]/40 bg-[#F6465D]/10 text-[#F6465D] text-[11px] font-mono text-center">
              {notice}
            </div>
          )}

          {/* Crisp Flat Institutional Execution Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              onClick={() => submit('BUY')}
              className="py-3 px-3 bg-[#0ECB81] hover:bg-[#14DE90] active:opacity-90 text-[#061810] font-bold text-[12px] tracking-wide flex flex-col items-center justify-center transition-colors cursor-pointer"
            >
              <span>BUY / LONG</span>
              <span className="text-[10px] font-mono font-semibold opacity-75 mt-0.5">[B]</span>
            </button>
            <button
              onClick={() => submit('SELL')}
              className="py-3 px-3 bg-[#F6465D] hover:bg-[#FF586E] active:opacity-90 text-white font-bold text-[12px] tracking-wide flex flex-col items-center justify-center transition-colors cursor-pointer"
            >
              <span>SELL / SHORT</span>
              <span className="text-[10px] font-mono font-semibold opacity-80 mt-0.5">[S]</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Session Analytics Matrix */}
      <div className="border-t border-[#1A1F2B] bg-[#0B0E14]">
        <div className="px-3 py-1.5 border-b border-[#151A24] text-[10px] font-mono uppercase tracking-wider text-[#6B7280]">
          Session Risk Metrics
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-[#151A24] text-[11px] font-mono tabular-nums">
          <div className="px-3 py-2">
            <div className="text-[9.5px] text-[#6B7280]">REALIZED P&L</div>
            <div
              className={`font-semibold mt-0.5 ${
                metrics.netPnl >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
              }`}
            >
              {fmtUsd(metrics.netPnl, true)}
            </div>
          </div>
          <div className="px-3 py-2">
            <div className="text-[9.5px] text-[#6B7280]">WIN RATE</div>
            <div className="text-white font-semibold mt-0.5">
              {metrics.count > 0 ? `${metrics.winRate.toFixed(1)}%` : '—'}
            </div>
          </div>
          <div className="px-3 py-2">
            <div className="text-[9.5px] text-[#6B7280]">PROFIT FACTOR</div>
            <div className="text-[#D1D5DB] font-semibold mt-0.5">
              {metrics.count > 0 ? metrics.profitFactor.toFixed(2) : '—'}
            </div>
          </div>
          <div className="px-3 py-2">
            <div className="text-[9.5px] text-[#6B7280]">MAX DRAWDOWN</div>
            <div className="text-[#D1D5DB] font-semibold mt-0.5">
              {metrics.maxDd > 0 ? `-${metrics.maxDd.toFixed(2)}%` : '0.00%'}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
});
