import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Moon,
  Search,
  Settings,
  Square,
  Copy,
  Sun,
  X,
} from 'lucide-react';
import { ExchangeStatus, Instrument, Ticker24h } from '../types/desk';
import { WindowState } from '../types/electron';
import { DeskTheme, fmtCompact, fmtPrice, fmtUsd } from '../data/instruments';

interface TopRibbonProps {
  instruments: Instrument[];
  activeInstrument: Instrument;
  onSelectInstrument: (id: string) => void;
  tickers: Record<string, Ticker24h>;
  totalEquity: number;
  status: ExchangeStatus;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  isElectron: boolean;
  windowState: WindowState;
  onToggleFullScreen: () => void;
  onToggleKiosk: () => void;
  theme: DeskTheme;
}

export const TopRibbon: React.FC<TopRibbonProps> = React.memo(function TopRibbon({
  instruments,
  activeInstrument,
  onSelectInstrument,
  tickers,
  totalEquity,
  status,
  onToggleTheme,
  onOpenSettings,
  isElectron,
  windowState,
  onToggleFullScreen,
  onToggleKiosk,
  theme,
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
      className="h-[42px] shrink-0 border-b flex items-center justify-between px-3 select-none z-40"
      style={{
        backgroundColor: theme.panel,
        borderColor: theme.border,
        color: theme.textPrimary,
        WebkitAppRegion: 'drag',
      } as React.CSSProperties}
    >
      {/* Left: Brand + Instrument Switcher + 24h Telemetry */}
      <div
        className="flex items-center gap-4 min-w-0"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div
          className="flex items-center gap-2 pr-3 border-r shrink-0"
          style={{ borderColor: theme.border }}
        >
          <span className="w-1.5 h-4" style={{ backgroundColor: theme.up }} />
          <span className="text-[12px] font-bold tracking-[0.14em]">MERIDIAN</span>
        </div>

        {/* Instrument Selector */}
        <div className="relative shrink-0" ref={dropRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2 py-1 cursor-pointer"
            style={{ backgroundColor: menuOpen ? theme.surface : 'transparent' }}
          >
            <span className="text-[13px] font-bold tracking-tight">{activeInstrument.symbol}</span>
            <ChevronDown className="w-3.5 h-3.5" style={{ color: theme.textMuted }} />
          </button>

          {menuOpen && (
            <div
              className="absolute left-0 top-9 w-[360px] border shadow-2xl z-50"
              style={{
                backgroundColor: theme.panel,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
            >
              <div
                className="p-2 border-b flex items-center gap-2"
                style={{ borderColor: theme.border }}
              >
                <Search className="w-3.5 h-3.5" style={{ color: theme.textMuted }} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter symbol..."
                  className="w-full bg-transparent text-xs outline-none font-mono"
                  style={{ color: theme.textPrimary }}
                  autoFocus
                />
              </div>
              <div
                className="grid grid-cols-12 px-3 py-1.5 text-[10px] font-mono uppercase border-b"
                style={{ color: theme.textMuted, borderColor: theme.border }}
              >
                <span className="col-span-4">Pair</span>
                <span className="col-span-4 text-right">Last</span>
                <span className="col-span-2 text-right">24h %</span>
                <span className="col-span-2 text-right">Vol</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: theme.borderSubtle }}>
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
                      className="w-full grid grid-cols-12 items-center px-3 py-2 text-[11px] font-mono tabular-nums text-left cursor-pointer"
                      style={{
                        backgroundColor:
                          inst.id === activeInstrument.id ? theme.surface : 'transparent',
                        borderColor: theme.borderSubtle,
                      }}
                    >
                      <span className="col-span-4 font-semibold">{inst.symbol}</span>
                      <span className="col-span-4 text-right">
                        {fmtPrice(t?.price ?? 0, inst.priceDecimals)}
                      </span>
                      <span
                        className="col-span-2 text-right"
                        style={{ color: up ? theme.up : theme.down }}
                      >
                        {up ? '+' : ''}
                        {(t?.changePct ?? 0).toFixed(2)}%
                      </span>
                      <span className="col-span-2 text-right" style={{ color: theme.textMuted }}>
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
          className="text-[15px] font-mono font-bold tabular-nums shrink-0"
          style={{ color: isUp ? theme.up : theme.down }}
        >
          {fmtPrice(price, activeInstrument.priceDecimals)}
        </div>

        {/* 24h Telemetry */}
        <div
          className="hidden lg:flex items-center gap-5 text-[10.5px] font-mono tabular-nums pl-2 border-l"
          style={{ borderColor: theme.border }}
        >
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px]" style={{ color: theme.textMuted }}>
              24h Change
            </span>
            <span style={{ color: isUp ? theme.up : theme.down }}>
              {chgAbs >= 0 ? '+' : ''}
              {fmtPrice(Math.abs(chgAbs), activeInstrument.priceDecimals)} ({isUp ? '+' : ''}
              {chgPct.toFixed(2)}%)
            </span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px]" style={{ color: theme.textMuted }}>
              24h High
            </span>
            <span>{fmtPrice(activeTicker?.high24h ?? 0, activeInstrument.priceDecimals)}</span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px]" style={{ color: theme.textMuted }}>
              24h Low
            </span>
            <span>{fmtPrice(activeTicker?.low24h ?? 0, activeInstrument.priceDecimals)}</span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px]" style={{ color: theme.textMuted }}>
              24h Vol ({activeInstrument.base})
            </span>
            <span>{fmtCompact(activeTicker?.baseVol24h ?? 0)}</span>
          </div>
          <div className="hidden xl:flex flex-col leading-tight">
            <span className="text-[9.5px]" style={{ color: theme.textMuted }}>
              24h Turnover
            </span>
            <span>{fmtCompact(activeTicker?.quoteVol24h ?? 0, '$')}</span>
          </div>
        </div>
      </div>

      {/* Right: Equity + Theme Toggle + Controls */}
      <div
        className="flex items-center gap-1.5 shrink-0"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div
          className="flex items-center gap-2 pr-3 border-r font-mono tabular-nums"
          style={{ borderColor: theme.border }}
        >
          <span
            title={status}
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor:
                status === 'connected'
                  ? theme.up
                  : status === 'connecting'
                  ? '#D97706'
                  : theme.down,
            }}
          />
          <div className="flex items-baseline gap-1.5">
            <span className="text-[10px] uppercase" style={{ color: theme.textMuted }}>
              Equity
            </span>
            <span className="text-[13px] font-bold">{fmtUsd(totalEquity)}</span>
          </div>
        </div>

        <button
          onClick={onToggleTheme}
          title={theme.isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
          className="p-1.5 cursor-pointer"
          style={{ color: theme.textSecondary }}
        >
          {theme.isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={onToggleFullScreen}
          title="Full-Screen (F11)"
          className="p-1.5 cursor-pointer"
          style={{ color: theme.textSecondary }}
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
            title="Kiosk Mode (Ctrl+Shift+K)"
            className="p-1.5 cursor-pointer"
            style={{ color: windowState.isKiosk ? '#D97706' : theme.textSecondary }}
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          onClick={onOpenSettings}
          title="Settings (,)"
          className="p-1.5 cursor-pointer"
          style={{ color: theme.textSecondary }}
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        {isElectron && !windowState.isKiosk && (
          <div
            className="flex items-center gap-0.5 pl-1.5 ml-0.5 border-l"
            style={{ borderColor: theme.border }}
          >
            <button
              onClick={() => window.electronAPI?.minimize()}
              className="p-1.5 cursor-pointer"
              style={{ color: theme.textSecondary }}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => window.electronAPI?.toggleMaximize()}
              className="p-1.5 cursor-pointer"
              style={{ color: theme.textSecondary }}
            >
              {windowState.isMaximized ? (
                <Copy className="w-3 h-3" />
              ) : (
                <Square className="w-3 h-3" />
              )}
            </button>
            <button
              onClick={() => window.electronAPI?.close()}
              className="p-1.5 hover:bg-rose-600 hover:text-white cursor-pointer"
              style={{ color: theme.textSecondary }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
});
