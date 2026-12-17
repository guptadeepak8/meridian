import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChartSeriesStyle,
  ClosedTrade,
  DeskSettings,
  ExchangeStatus,
  IndicatorConfig,
  MarketPrint,
  OrderBookSnapshot,
  Position,
  Ticker24h,
  Timeframe,
} from './types/desk';
import { WindowState } from './types/electron';
import { DEFAULT_DESK_SETTINGS, INSTRUMENTS, resolveDeskTheme } from './data/instruments';
import { ActiveInstrumentFeed, MultiTickerFeed } from './services/exchangeFeed';
import { deskAudio } from './services/audio';
import { TopRibbon } from './components/TopRibbon';
import { DeskChart, DeskChartHandle } from './components/DeskChart';
import { OrderBookTape } from './components/OrderBookTape';
import { OrderTicket } from './components/OrderTicket';
import { BottomBlotter } from './components/BottomBlotter';
import { SettingsDrawer } from './components/SettingsDrawer';

const STORAGE = {
  balance: 'meridian_spot_balance_v1',
  positions: 'meridian_spot_positions_v1',
  ledger: 'meridian_spot_ledger_v1',
  settings: 'meridian_spot_settings_v1',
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
  const [positions, setPositions] = useState<Position[]>(() =>
    loadJson<Position[]>(STORAGE.positions, [])
  );
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>(() =>
    loadJson<ClosedTrade[]>(STORAGE.ledger, [])
  );

  const [activeId, setActiveId] = useState<string>('BTCUSDT');
  const [timeframe, setTimeframe] = useState<Timeframe>('15s');
  const [qty, setQty] = useState<number>(INSTRUMENTS[0].defaultQty);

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

  const chartRef = useRef<DeskChartHandle | null>(null);
  const livePricesRef = useRef<Record<string, number>>({});
  const pendingBookRef = useRef<OrderBookSnapshot | null>(null);
  const pendingPrintsRef = useRef<MarketPrint[]>([]);
  const pendingActivePriceRef = useRef<{ id: string; price: number } | null>(null);
  const balanceRef = useRef(balance);
  balanceRef.current = balance;
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const activeInstrument = useMemo(
    () => INSTRUMENTS.find((i) => i.id === activeId) ?? INSTRUMENTS[0],
    [activeId]
  );
  const activePosition = useMemo(
    () => positions.find((p) => p.instrumentId === activeInstrument.id),
    [positions, activeInstrument.id]
  );
  const lastPrice = tickers[activeInstrument.id]?.price ?? 0;
  const theme = resolveDeskTheme(settings.theme);

  const handleSelectInstrument = useCallback((id: string) => {
    setActiveId(id);
    const nextInst = INSTRUMENTS.find((i) => i.id === id);
    if (nextInst) {
      const held = positionsRef.current.find((p) => p.instrumentId === id);
      setQty(held ? held.qty : nextInst.defaultQty);
    }
  }, []);

  // Persistence
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE.balance, JSON.stringify(balance));
    } catch {
      // Ignore
    }
  }, [balance]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE.positions, JSON.stringify(positions));
    } catch {
      // Ignore
    }
  }, [positions]);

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
        chartRef.current?.pushTick(candle, print.price);
        pendingPrintsRef.current.unshift(print);
        if (pendingPrintsRef.current.length > 40) pendingPrintsRef.current.length = 40;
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

  // 3. Smooth 250ms Batched UI Flush for Order Book, Trade Tape & Mark Price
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
    }, 250);

    return () => window.clearInterval(id);
  }, []);

  // BUY Qty at live price
  const handleBuy = useCallback(
    (buyQty: number) => {
      const price = livePricesRef.current[activeInstrument.id];
      if (!price || price <= 0 || buyQty <= 0) return;
      const cost = buyQty * price;
      if (cost > balanceRef.current + 0.001) return;

      setBalance((prev) => Number(Math.max(0, prev - cost).toFixed(2)));
      setPositions((prev) => {
        const existing = prev.find((p) => p.instrumentId === activeInstrument.id);
        if (!existing) {
          return [
            {
              instrumentId: activeInstrument.id,
              symbol: activeInstrument.symbol,
              base: activeInstrument.base,
              qty: buyQty,
              avgEntryPrice: price,
              openedAt: Date.now(),
            },
            ...prev,
          ];
        }
        const totalQty = existing.qty + buyQty;
        const avgEntry = (existing.qty * existing.avgEntryPrice + buyQty * price) / totalQty;
        return prev.map((p) =>
          p.instrumentId === activeInstrument.id
            ? { ...p, qty: Number(totalQty.toFixed(8)), avgEntryPrice: avgEntry }
            : p
        );
      });

      if (settingsRef.current.soundEnabled) deskAudio.playFill();
    },
    [activeInstrument]
  );

  // SELL Qty of held position at live price
  const handleSellPosition = useCallback((instrumentId: string, requestedQty: number) => {
    const pos = positionsRef.current.find((p) => p.instrumentId === instrumentId);
    if (!pos || pos.qty <= 0 || requestedQty <= 0) return;

    const sellPrice = livePricesRef.current[instrumentId] ?? pos.avgEntryPrice;
    if (!sellPrice || sellPrice <= 0) return;

    const sellQty = Math.min(pos.qty, requestedQty);
    const proceeds = sellQty * sellPrice;
    const pnl = Number(((sellPrice - pos.avgEntryPrice) * sellQty).toFixed(2));
    const pnlPct =
      pos.avgEntryPrice > 0 ? ((sellPrice - pos.avgEntryPrice) / pos.avgEntryPrice) * 100 : 0;

    const nextBalance = Number((balanceRef.current + proceeds).toFixed(2));
    const remaining = Number((pos.qty - sellQty).toFixed(8));

    const remainingPositionsValue = positionsRef.current.reduce((sum, p) => {
      const q = p.instrumentId === instrumentId ? remaining : p.qty;
      if (q <= 1e-8) return sum;
      const px = livePricesRef.current[p.instrumentId] ?? p.avgEntryPrice;
      return sum + q * px;
    }, 0);

    setBalance(nextBalance);
    setPositions((prev) =>
      remaining <= 1e-8
        ? prev.filter((p) => p.instrumentId !== instrumentId)
        : prev.map((p) => (p.instrumentId === instrumentId ? { ...p, qty: remaining } : p))
    );

    const closed: ClosedTrade = {
      id: `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      instrumentId: pos.instrumentId,
      symbol: pos.symbol,
      base: pos.base,
      qty: sellQty,
      buyPrice: pos.avgEntryPrice,
      sellPrice,
      pnl,
      pnlPct,
      closedAt: Date.now(),
      equityAfter: Number((nextBalance + remainingPositionsValue).toFixed(2)),
    };

    setClosedTrades((prev) => [closed, ...prev].slice(0, 300));
    if (settingsRef.current.soundEnabled) deskAudio.playSettle(pnl >= 0);
  }, []);

  const handleSellActive = useCallback(
    (sellQty: number) => handleSellPosition(activeInstrument.id, sellQty),
    [activeInstrument.id, handleSellPosition]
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

  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  }, []);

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
        handleBuy(qty);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSellActive(qty);
      } else if (e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBuy, handleSellActive, qty, toggleFullScreen, toggleKiosk, settingsOpen, windowState]);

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
    setPositions([]);
    setClosedTrades([]);
  }, []);

  const clearLedger = useCallback(() => setClosedTrades([]), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);

  const totalPositionsValue = useMemo(
    () =>
      positions.reduce((sum, p) => {
        const px = tickers[p.instrumentId]?.price ?? p.avgEntryPrice;
        return sum + p.qty * px;
      }, 0),
    [positions, tickers]
  );

  const totalEquity = balance + totalPositionsValue;

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: theme.bg, color: theme.textPrimary }}
    >
      <TopRibbon
        instruments={INSTRUMENTS}
        activeInstrument={activeInstrument}
        onSelectInstrument={handleSelectInstrument}
        tickers={tickers}
        totalEquity={totalEquity}
        status={status}
        onToggleTheme={toggleTheme}
        onOpenSettings={openSettings}
        isElectron={isElectron}
        windowState={windowState}
        onToggleFullScreen={toggleFullScreen}
        onToggleKiosk={toggleKiosk}
        theme={theme}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="flex-1 flex min-h-0">
            <DeskChart
              ref={chartRef}
              instrument={activeInstrument}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              position={activePosition}
              settings={settings}
              onChangeStyle={changeChartStyle}
              onToggleIndicator={toggleIndicator}
              isLoading={isLoading}
              theme={theme}
            />

            <OrderBookTape
              instrument={activeInstrument}
              orderBook={orderBook}
              prints={prints}
              lastPrice={lastPrice}
              theme={theme}
            />
          </div>

          <BottomBlotter
            instruments={INSTRUMENTS}
            activeInstrumentId={activeInstrument.id}
            onSelectInstrument={handleSelectInstrument}
            tickers={tickers}
            positions={positions}
            closedTrades={closedTrades}
            startingBalance={settings.startingBalance}
            currentEquity={totalEquity}
            onSellPosition={handleSellPosition}
            onClearHistory={clearLedger}
            theme={theme}
          />
        </div>

        <OrderTicket
          instrument={activeInstrument}
          lastPrice={lastPrice}
          balance={balance}
          startingBalance={settings.startingBalance}
          qty={qty}
          onQtyChange={setQty}
          position={activePosition}
          totalPositionsValue={totalPositionsValue}
          closedTrades={closedTrades}
          onBuy={handleBuy}
          onSell={handleSellActive}
          theme={theme}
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
        theme={theme}
      />
    </div>
  );
}
