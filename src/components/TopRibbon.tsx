import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Search,
  Settings,
  Square,
  Copy,
  X,
} from 'lucide-react';
import { ExchangeStatus, Instrument, Ticker24h } from '../types/desk';
import { WindowState } from '../types/electron';
import { fmtCompact, fmtPrice, fmtUsd } from '../data/instruments';

interface TopRibbonProps {
  instruments: Instrument[];
  activeInstrument: Instrument;
  onSelectInstrument: (id: string) => void;
  tickers: Record<string, Ticker24h>;
  balance: number;
  status: ExchangeStatus;
  onOpenSettings: () => void;
  isElectron: boolean;
  windowState: WindowState;
  onToggleFullScreen: () => void;
  onToggleKiosk: () => void;
}

export const TopRibbon: React.FC<TopRibbonProps> = React.memo(function TopRibbon({
  instruments,
  activeInstrument,
  onSelectInstrument,
  tickers,
  balance,
  status,
  onOpenSettings,
  isElectron,
  windowState,
  onToggleFullScreen,
  onToggleKiosk,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const dropRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const activeTicker = tickers[activeInstrument.id];
  const price = activeTicker?.price ?? 0;
  const chgPct = activeTicker?.changePct ?? 0;
  const chgAbs = activeTicker?.changeAbs ?? 0;
  const isUp = chgPct >= 0;

  const filtered = instruments.filter((i) => {
    const q = query.trim().toLowerCase();
    return !q || i.symbol.toLowerCase().includes(q) || i.name.toLowerCase().includes(q);
  });

  return (
    <header
      className="h-[42px] shrink-0 bg-[#0E1117] border-b border-[#1A1F2B] flex items-center justify-between px-3 select-none z-40"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      {/* Left: Minimal Wordmark + Instrument Switcher + Live 24h Telemetry */}
      <div
        className="flex items-center gap-4 min-w-0"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-2 pr-3 border-r border-[#1A1F2B] shrink-0">
          <span className="w-1.5 h-4 bg-[#0ECB81]" />
          <span className="text-[12px] font-bold tracking-[0.14em] text-[#E6E8EC]">MERIDIAN</span>
        </div>

        {/* Instrument Selector Dropdown */}
        <div className="relative shrink-0" ref={dropRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2 py-1 hover:bg-[#171C26] transition-colors cursor-pointer"
          >
            <span className="text-[13px] font-bold text-white tracking-tight">
              {activeInstrument.symbol}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#788296]" />
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-9 w-[360px] bg-[#0E1117] border border-[#252C3B] shadow-2xl z-50">
              <div className="p-2 border-b border-[#1A1F2B] flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-[#6B7280]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter symbol..."
                  className="w-full bg-transparent text-xs text-white placeholder-[#5B6475] outline-none font-mono"
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-12 px-3 py-1.5 text-[10px] font-mono uppercase text-[#6B7280] border-b border-[#1A1F2B]">
                <span className="col-span-4">Pair</span>
                <span className="col-span-4 text-right">Last</span>
                <span className="col-span-2 text-right">24h %</span>
                <span className="col-span-2 text-right">Vol</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#151A24]">
                {filtered.map((inst) => {
                  const t = tickers[inst.id];
                  const up = (t?.changePct ?? 0) >= 0;
                  return (
                    <button
                      key={inst.id}
                      onClick={() => {
                        onSelectInstrument(inst.id);
                        setMenuOpen(false);
                        setQuery('');
                      }}
                      className={`w-full grid grid-cols-12 items-center px-3 py-2 text-[11px] font-mono tabular-nums text-left cursor-pointer ${
                        inst.id === activeInstrument.id
                          ? 'bg-[#171E2B] text-white'
                          : 'hover:bg-[#141923] text-[#D1D5DB]'
                      }`}
                    >
                      <span className="col-span-4 font-semibold text-white">{inst.symbol}</span>
                      <span className="col-span-4 text-right">
                        {fmtPrice(t?.price ?? 0, inst.priceDecimals)}
                      </span>
                      <span
                        className={`col-span-2 text-right ${
                          up ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                        }`}
                      >
                        {up ? '+' : ''}
                        {(t?.changePct ?? 0).toFixed(2)}%
                      </span>
                      <span className="col-span-2 text-right text-[#788296]">
                        {fmtCompact(t?.quoteVol24h ?? 0, '$')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Live Mark Price */}
        <div
          className={`text-[15px] font-mono font-bold tabular-nums shrink-0 ${
            isUp ? 'text-[#0ECB81]' : 'text-[#F6465D]'
          }`}
        >
          {fmtPrice(price, activeInstrument.priceDecimals)}
        </div>

        {/* Institutional 24h Telemetry Strip */}
        <div className="hidden lg:flex items-center gap-5 text-[10.5px] font-mono tabular-nums pl-2 border-l border-[#1A1F2B]">
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px] text-[#6B7280]">24h Change</span>
            <span className={isUp ? 'text-[#0ECB81]' : 'text-[#F6465D]'}>
              {chgAbs >= 0 ? '+' : ''}
              {fmtPrice(Math.abs(chgAbs), activeInstrument.priceDecimals)} ({isUp ? '+' : ''}
              {chgPct.toFixed(2)}%)
            </span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px] text-[#6B7280]">24h High</span>
            <span className="text-[#D1D5DB]">
              {fmtPrice(activeTicker?.high24h ?? 0, activeInstrument.priceDecimals)}
            </span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px] text-[#6B7280]">24h Low</span>
            <span className="text-[#D1D5DB]">
              {fmtPrice(activeTicker?.low24h ?? 0, activeInstrument.priceDecimals)}
            </span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px] text-[#6B7280]">24h Vol ({activeInstrument.base})</span>
            <span className="text-[#D1D5DB]">{fmtCompact(activeTicker?.baseVol24h ?? 0)}</span>
          </div>
          <div className="hidden xl:flex flex-col leading-tight">
            <span className="text-[9.5px] text-[#6B7280]">24h Turnover</span>
            <span className="text-[#D1D5DB]">
              {fmtCompact(activeTicker?.quoteVol24h ?? 0, '$')}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Account Balance + Feed Dot + Window Controls */}
      <div
        className="flex items-center gap-2 shrink-0"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-2 pr-3 border-r border-[#1A1F2B] font-mono tabular-nums">
          <span
            title={`Exchange feed: ${status}`}
            className={`w-1.5 h-1.5 rounded-full ${
              status === 'connected'
                ? 'bg-[#0ECB81]'
                : status === 'connecting'
                ? 'bg-[#F59E0B]'
                : 'bg-[#F6465D]'
            }`}
          />
          <div className="flex items-baseline gap-1.5">
            <span className="text-[10px] text-[#6B7280] uppercase">Equity</span>
            <span className="text-[13px] font-bold text-white">{fmtUsd(balance)}</span>
          </div>
        </div>

        <button
          onClick={onToggleFullScreen}
          title="Full-Screen (F11)"
          className="p-1.5 text-[#788296] hover:text-white hover:bg-[#171C26] transition-colors cursor-pointer"
        >
          {windowState.isFullScreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>

        {isElectron && (
          <button
            onClick={onToggleKiosk}
            title="Borderless Kiosk (Ctrl+Shift+K)"
            className={`p-1.5 transition-colors cursor-pointer ${
              windowState.isKiosk
                ? 'text-[#F59E0B] bg-[#F59E0B]/10'
                : 'text-[#788296] hover:text-white hover:bg-[#171C26]'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          onClick={onOpenSettings}
          title="Session Settings (,)"
          className="p-1.5 text-[#788296] hover:text-white hover:bg-[#171C26] transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        {isElectron && !windowState.isKiosk && (
          <div className="flex items-center gap-0.5 pl-1.5 ml-0.5 border-l border-[#1A1F2B]">
            <button
              onClick={() => window.electronAPI?.minimize()}
              className="p-1.5 text-[#788296] hover:text-white hover:bg-[#171C26] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => window.electronAPI?.toggleMaximize()}
              className="p-1.5 text-[#788296] hover:text-white hover:bg-[#171C26] cursor-pointer"
            >
              {windowState.isMaximized ? (
                <Copy className="w-3 h-3" />
              ) : (
                <Square className="w-3 h-3" />
              )}
            </button>
            <button
              onClick={() => window.electronAPI?.close()}
              className="p-1.5 text-[#788296] hover:text-white hover:bg-[#F6465D] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
});
