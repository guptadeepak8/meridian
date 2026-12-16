import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivePosition,
  ChartSeriesStyle,
  ClosedTrade,
  DeskSettings,
  ExchangeStatus,
  IndicatorConfig,
  MarketPrint,
  OrderBookSnapshot,
  Ticker24h,
  Timeframe,
  TradeOutcome,
  TradeSide,
} from './types/desk';
import { WindowState } from './types/electron';
import { DEFAULT_DESK_SETTINGS, INSTRUMENTS } from './data/instruments';
import { ActiveInstrumentFeed, MultiTickerFeed } from './services/exchangeFeed';
import { deskAudio } from './services/audio';
import { TopRibbon } from './components/TopRibbon';
import { DeskChart, DeskChartHandle } from './components/DeskChart';
import { OrderBookTape } from './components/OrderBookTape';
import { OrderTicket } from './components/OrderTicket';
import { BottomBlotter } from './components/BottomBlotter';
import { SettingsDrawer } from './components/SettingsDrawer';

const STORAGE = {
  balance: 'meridian_balance_v1',
  ledger: 'meridian_ledger_v1',
  settings: 'meridian_settings_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI);

  const [settings, setSettings] = useState<DeskSettings>(() => ({
    ...DEFAULT_DESK_SETTINGS,
    ...loadJson<Partial<DeskSettings>>(STORAGE.settings, {}),
  }));
  const [balance, setBalance] = useState<number>(() =>
    loadJson<number>(STORAGE.balance, DEFAULT_DESK_SETTINGS.startingBalance)
  );
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>(() =>
    loadJson<ClosedTrade[]>(STORAGE.ledger, [])
  );

  const [activeId, setActiveId] = useState<string>('BTCUSDT');
  const [timeframe, setTimeframe] = useState<Timeframe>('15s');
  const [stake, setStake] = useState<number>(250);
  const [durationSec, setDurationSec] = useState<number>(30);
  const [openPositions, setOpenPositions] = useState<ActivePosition[]>([]);

  const [status, setStatus] = useState<ExchangeStatus>('connecting');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [tickers, setTickers] = useState<Record<string, Ticker24h>>({});
  const [orderBook, setOrderBook] = useState<OrderBookSnapshot | null>(null);
  const [prints, setPrints] = useState<MarketPrint[]>([]);

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [windowState, setWindowState] = useState<WindowState>({
    isMaximized: false,
    isFullScreen: false,
    isKiosk: false,
  });

  // High-frequency mutable refs (decoupled from React render cycle)
  const chartRef = useRef<DeskChartHandle | null>(null);
  const livePricesRef = useRef<Record<string, number>>({});
  const pendingBookRef = useRef<OrderBookSnapshot | null>(null);
  const pendingPrintsRef = useRef<MarketPrint[]>([]);
  const pendingActivePriceRef = useRef<{ id: string; price: number } | null>(null);
  const balanceRef = useRef(balance);
  balanceRef.current = balance;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const activeInstrument = useMemo(
    () => INSTRUMENTS.find((i) => i.id === activeId) ?? INSTRUMENTS[0],
    [activeId]
  );
  const activePayout = settings.customPayoutPct ?? activeInstrument.payoutPct;
  const lastPrice = tickers[activeInstrument.id]?.price ?? 0;

  // Persist local session state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE.balance, JSON.stringify(balance));
    } catch {
      // Ignore
    }
  }, [balance]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE.ledger, JSON.stringify(closedTrades.slice(0, 300)));
    } catch {
      // Ignore
    }
  }, [closedTrades]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE.settings, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  // Electron & Browser Fullscreen State Sync
  useEffect(() => {
    if (!window.electronAPI) return;
    window.electronAPI.getWindowState().then(setWindowState).catch(() => {});
    return window.electronAPI.onWindowStateChange(setWindowState);
  }, []);

  useEffect(() => {
    if (isElectron) return;
    const onFs = () =>
      setWindowState((prev) => ({ ...prev, isFullScreen: Boolean(document.fullscreenElement) }));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [isElectron]);

  // 1. Live Multi-Instrument 24h Watchlist Stream
  useEffect(() => {
    const multi = new MultiTickerFeed();
    multi.start(INSTRUMENTS, (batch) => {
      Object.values(batch).forEach((t) => {
        livePricesRef.current[t.id] = t.price;
      });
      setTickers((prev) => ({ ...prev, ...batch }));
    });
    return () => multi.stop();
  }, []);

  // 2. Active Instrument Stream (Candles + Live @trade + Live L2 @depth20@100ms)
  useEffect(() => {
    const feed = new ActiveInstrumentFeed();
    setIsLoading(true);
    setOrderBook(null);
    setPrints([]);
    pendingBookRef.current = null;
    pendingPrintsRef.current = [];

    feed.connect(activeInstrument, timeframe, {
      onHistory: (candles) => {
        setIsLoading(false);
        chartRef.current?.setHistory(candles);
        const last = candles[candles.length - 1];
        if (last) {
          livePricesRef.current[activeInstrument.id] = last.close;
          pendingActivePriceRef.current = { id: activeInstrument.id, price: last.close };
        }
      },
      onTick: (candle, print) => {
        livePricesRef.current[activeInstrument.id] = print.price;
        pendingActivePriceRef.current = { id: activeInstrument.id, price: print.price };
        // Direct imperative 60fps chart update (zero React re-render)
        chartRef.current?.pushTick(candle, print.price);
        // Buffer tape prints for batched flush
        pendingPrintsRef.current.unshift(print);
        if (pendingPrintsRef.current.length > 40) {
          pendingPrintsRef.current.length = 40;
        }
      },
      onOrderBook: (book) => {
        pendingBookRef.current = book;
      },
      onRecentPrints: (initialPrints) => {
        setPrints(initialPrints.slice(0, 35));
      },
      onStatus: (nextStatus) => {
        setStatus(nextStatus);
        if (nextStatus === 'error') setIsLoading(false);
      },
    });

    return () => feed.disconnect();
  }, [activeInstrument.id, timeframe]);

  // 3. Smooth 180ms Batched UI Flush for Order Book, Trade Tape, and Top Mark Price
  useEffect(() => {
    const id = window.setInterval(() => {
      if (pendingBookRef.current) {
        const nextBook = pendingBookRef.current;
        pendingBookRef.current = null;
        setOrderBook(nextBook);
      }

      if (pendingPrintsRef.current.length > 0) {
        const incoming = pendingPrintsRef.current;
        pendingPrintsRef.current = [];
        setPrints((prev) => [...incoming, ...prev].slice(0, 40));
      }

      if (pendingActivePriceRef.current) {
        const { id: instId, price } = pendingActivePriceRef.current;
        pendingActivePriceRef.current = null;
        setTickers((prev) => {
          const ex = prev[instId];
          if (ex && ex.price === price) return prev;
          return {
            ...prev,
            [instId]: {
              id: instId,
              price,
              changeAbs: ex?.changeAbs ?? 0,
              changePct: ex?.changePct ?? 0,
              high24h: Math.max(ex?.high24h ?? price, price),
              low24h: ex?.low24h && ex.low24h > 0 ? Math.min(ex.low24h, price) : price,
              baseVol24h: ex?.baseVol24h ?? 0,
              quoteVol24h: ex?.quoteVol24h ?? 0,
              updatedAt: Date.now(),
            },
          };
        });
      }
    }, 180);

    return () => window.clearInterval(id);
  }, []);

  // 4. Expiration & Automatic Settlement Engine
  useEffect(() => {
    if (openPositions.length === 0) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      const due = openPositions.filter((p) => p.expiryTime <= now);
      if (due.length === 0) return;

      setOpenPositions((prev) => prev.filter((p) => p.expiryTime > now));

      let runningBal = balanceRef.current;
      const settledBatch: ClosedTrade[] = [];

      due.forEach((pos) => {
        const closePrice = livePricesRef.current[pos.instrumentId] ?? pos.entryPrice;
        let outcome: TradeOutcome = 'LOSS';
        let pnl = -pos.stake;
        let returnAmount = 0;

        if (closePrice === pos.entryPrice) {
          outcome = 'TIE';
          pnl = 0;
          returnAmount = pos.stake;
        } else if (
          (pos.side === 'BUY' && closePrice > pos.entryPrice) ||
          (pos.side === 'SELL' && closePrice < pos.entryPrice)
        ) {
          outcome = 'WIN';
          pnl = Number((pos.stake * (pos.payoutPct / 100)).toFixed(2));
          returnAmount = Number((pos.stake + pnl).toFixed(2));
        }

        runningBal = Number((runningBal + returnAmount).toFixed(2));
        settledBatch.push({
          ...pos,
          closePrice,
          outcome,
          pnl,
          returnAmount,
          balanceAfter: runningBal,
        });
      });

      setBalance(runningBal);
      setClosedTrades((prev) => [...settledBatch.reverse(), ...prev].slice(0, 300));

      if (settingsRef.current.soundEnabled && settledBatch.length > 0) {
        deskAudio.playSettle(settledBatch[settledBatch.length - 1].outcome === 'WIN');
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [openPositions]);

  const handleExecute = useCallback(
    (side: TradeSide) => {
      const entryPrice = livePricesRef.current[activeInstrument.id];
      if (!entryPrice || entryPrice <= 0 || stake <= 0 || stake > balanceRef.current) return;

      const now = Date.now();
      const pos: ActivePosition = {
        id: `ORD-${now}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        instrumentId: activeInstrument.id,
        symbol: activeInstrument.symbol,
        side,
        stake,
        payoutPct: activePayout,
        entryPrice,
        entryTime: now,
        expiryTime: now + durationSec * 1000,
        durationSec,
      };

      setBalance((prev) => Number(Math.max(0, prev - stake).toFixed(2)));
      setOpenPositions((prev) => [pos, ...prev]);

      if (settingsRef.current.soundEnabled) {
        deskAudio.playFill();
      }
    },
    [activeInstrument, stake, activePayout, durationSec]
  );

  const toggleFullScreen = useCallback(async () => {
    if (window.electronAPI) {
      await window.electronAPI.toggleFullScreen();
    } else if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      await document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const toggleKiosk = useCallback(async () => {
    if (window.electronAPI) {
      await window.electronAPI.toggleKiosk();
    } else {
      await toggleFullScreen();
    }
  }, [toggleFullScreen]);

  // Global Desk Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing =
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable);

      if (e.key === 'F11') {
        e.preventDefault();
        toggleFullScreen();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggleKiosk();
        return;
      }

      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else if (windowState.isKiosk || windowState.isFullScreen) {
          window.electronAPI?.exitKioskOrFullScreen();
        }
        return;
      }

      if (typing || settingsOpen) return;

      if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleExecute('BUY');
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleExecute('SELL');
      } else if (e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleExecute, toggleFullScreen, toggleKiosk, settingsOpen, windowState]);

  const updateSettings = useCallback((patch: Partial<DeskSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const changeChartStyle = useCallback((chartStyle: ChartSeriesStyle) => {
    setSettings((prev) => ({ ...prev, chartStyle }));
  }, []);

  const toggleIndicator = useCallback((key: keyof IndicatorConfig) => {
    setSettings((prev) => ({
      ...prev,
      indicators: { ...prev.indicators, [key]: !prev.indicators[key] },
    }));
  }, []);

  const resetSession = useCallback((newBal: number) => {
    setSettings((prev) => ({ ...prev, startingBalance: newBal }));
    setBalance(newBal);
    setOpenPositions([]);
    setClosedTrades([]);
  }, []);

  const clearLedger = useCallback(() => setClosedTrades([]), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#090B0F] text-[#E6E8EC] overflow-hidden">
      <TopRibbon
        instruments={INSTRUMENTS}
        activeInstrument={activeInstrument}
        onSelectInstrument={setActiveId}
        tickers={tickers}
        balance={balance}
        status={status}
        onOpenSettings={openSettings}
        isElectron={isElectron}
        windowState={windowState}
        onToggleFullScreen={toggleFullScreen}
        onToggleKiosk={toggleKiosk}
      />

      {/* Primary Multi-Pane Institutional Grid */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left & Center: Main Chart + Docked Bottom Blotter */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="flex-1 flex min-h-0">
            <DeskChart
              ref={chartRef}
              instrument={activeInstrument}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              positions={openPositions}
              selectedDurationSec={durationSec}
              settings={settings}
              onChangeStyle={changeChartStyle}
              onToggleIndicator={toggleIndicator}
              isLoading={isLoading}
            />

            {/* Live Level-2 Order Book + Real-Time Trade Tape */}
            <OrderBookTape
              instrument={activeInstrument}
              orderBook={orderBook}
              prints={prints}
              lastPrice={lastPrice}
            />
          </div>

          {/* Bottom Docked Multi-Tab Blotter (Positions, Ledger, Market Watch, Equity Curve) */}
          <BottomBlotter
            instruments={INSTRUMENTS}
            activeInstrumentId={activeInstrument.id}
            onSelectInstrument={setActiveId}
            tickers={tickers}
            openPositions={openPositions}
            closedTrades={closedTrades}
            startingBalance={settings.startingBalance}
            currentBalance={balance}
            customPayoutPct={settings.customPayoutPct}
            onClearHistory={clearLedger}
          />
        </div>

        {/* Far-Right Order Ticket & Session Risk Matrix */}
        <OrderTicket
          instrument={activeInstrument}
          lastPrice={lastPrice}
          balance={balance}
          startingBalance={settings.startingBalance}
          stake={stake}
          onStakeChange={setStake}
          durationSec={durationSec}
          onDurationChange={setDurationSec}
          payoutPct={activePayout}
          openPositions={openPositions}
          closedTrades={closedTrades}
          onExecute={handleExecute}
        />
      </div>

      <SettingsDrawer
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdate={updateSettings}
        onToggleIndicator={toggleIndicator}
        onResetSession={resetSession}
        onClearLedger={clearLedger}
        isElectron={isElectron}
        onToggleFullScreen={toggleFullScreen}
        onToggleKiosk={toggleKiosk}
      />
    </div>
  );
}
