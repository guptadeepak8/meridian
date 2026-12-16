export interface Instrument {
  id: string;
  symbol: string;
  base: string;
  quote: string;
  name: string;
  binanceSymbol: string;
  priceDecimals: number;
  qtyDecimals: number;
  payoutPct: number;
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
  asks: OrderBookLevel[]; // sorted descending (highest top -> best ask bottom)
  bids: OrderBookLevel[]; // sorted descending (best bid top -> lowest bottom)
  bestAsk: number;
  bestBid: number;
  spread: number;
  spreadBps: number;
  bidVolumeRatio: number; // 0..100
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

export type TradeSide = 'BUY' | 'SELL';
export type TradeOutcome = 'WIN' | 'LOSS' | 'TIE';

export interface ActivePosition {
  id: string;
  instrumentId: string;
  symbol: string;
  side: TradeSide;
  stake: number;
  payoutPct: number;
  entryPrice: number;
  entryTime: number; // ms
  expiryTime: number; // ms
  durationSec: number;
}

export interface ClosedTrade extends ActivePosition {
  closePrice: number;
  outcome: TradeOutcome;
  pnl: number;
  returnAmount: number;
  balanceAfter: number;
}

export interface IndicatorConfig {
  ema9: boolean;
  ema21: boolean;
  vwap: boolean;
  bollinger: boolean;
}

export type ChartSeriesStyle = 'candles' | 'hollow' | 'line';
export type ExchangeStatus = 'connected' | 'connecting' | 'error';

export interface DeskSettings {
  startingBalance: number;
  chartStyle: ChartSeriesStyle;
  showGrid: boolean;
  showVolume: boolean;
  indicators: IndicatorConfig;
  customPayoutPct: number | null;
  soundEnabled: boolean;
}
