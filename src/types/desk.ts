export interface Instrument {
  id: string;
  symbol: string;
  base: string;
  quote: string;
  name: string;
  binanceSymbol: string;
  krakenSymbol: string;
  priceDecimals: number;
  qtyDecimals: number;
  defaultQty: number;
  qtyStep: number;
  qtyPresets: number[];
}

export type Timeframe = '5s' | '15s' | '30s' | '1m' | '5m' | '15m' | '1h';

export const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '5s': 5,
  '15s': 15,
  '30s': 30,
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
};

export interface Candle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
  depthPct: number;
}

export interface OrderBookSnapshot {
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
  bestAsk: number;
  bestBid: number;
  spread: number;
  spreadBps: number;
  bidVolumeRatio: number;
  updatedAt: number;
}

export interface MarketPrint {
  id: number;
  price: number;
  size: number;
  side: 'BUY' | 'SELL';
  timeMs: number;
}

export interface Ticker24h {
  id: string;
  price: number;
  changeAbs: number;
  changePct: number;
  high24h: number;
  low24h: number;
  baseVol24h: number;
  quoteVol24h: number;
  updatedAt: number;
}

export interface Position {
  instrumentId: string;
  symbol: string;
  base: string;
  qty: number;
  avgEntryPrice: number;
  openedAt: number;
}

export interface ClosedTrade {
  id: string;
  instrumentId: string;
  symbol: string;
  base: string;
  qty: number;
  buyPrice: number;
  sellPrice: number;
  pnl: number;
  pnlPct: number;
  closedAt: number;
  equityAfter: number;
}

export interface IndicatorConfig {
  ema9: boolean;
  ema21: boolean;
  vwap: boolean;
  bollinger: boolean;
}

export type ChartSeriesStyle = 'candles' | 'hollow' | 'line';
export type DeskThemeId = 'dark' | 'light';
export type ExchangeStatus = 'connected' | 'connecting' | 'error';

export interface DeskSettings {
  startingBalance: number;
  theme: DeskThemeId;
  chartStyle: ChartSeriesStyle;
  showGrid: boolean;
  showVolume: boolean;
  indicators: IndicatorConfig;
  soundEnabled: boolean;
}
