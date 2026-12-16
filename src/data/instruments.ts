import { DeskSettings, Instrument } from '../types/desk';

export const INSTRUMENTS: Instrument[] = [
  {
    id: 'BTCUSDT',
    symbol: 'BTC/USDT',
    base: 'BTC',
    quote: 'USDT',
    name: 'Bitcoin',
    binanceSymbol: 'btcusdt',
    priceDecimals: 2,
    qtyDecimals: 4,
    payoutPct: 92,
  },
  {
    id: 'ETHUSDT',
    symbol: 'ETH/USDT',
    base: 'ETH',
    quote: 'USDT',
    name: 'Ethereum',
    binanceSymbol: 'ethusdt',
    priceDecimals: 2,
    qtyDecimals: 3,
    payoutPct: 91,
  },
  {
    id: 'SOLUSDT',
    symbol: 'SOL/USDT',
    base: 'SOL',
    quote: 'USDT',
    name: 'Solana',
    binanceSymbol: 'solusdt',
    priceDecimals: 2,
    qtyDecimals: 2,
    payoutPct: 90,
  },
  {
    id: 'BNBUSDT',
    symbol: 'BNB/USDT',
    base: 'BNB',
    quote: 'USDT',
    name: 'BNB',
    binanceSymbol: 'bnbusdt',
    priceDecimals: 2,
    qtyDecimals: 3,
    payoutPct: 89,
  },
  {
    id: 'XRPUSDT',
    symbol: 'XRP/USDT',
    base: 'XRP',
    quote: 'USDT',
    name: 'XRP',
    binanceSymbol: 'xrpusdt',
    priceDecimals: 4,
    qtyDecimals: 0,
    payoutPct: 88,
  },
  {
    id: 'DOGEUSDT',
    symbol: 'DOGE/USDT',
    base: 'DOGE',
    quote: 'USDT',
    name: 'Dogecoin',
    binanceSymbol: 'dogeusdt',
    priceDecimals: 5,
    qtyDecimals: 0,
    payoutPct: 87,
  },
  {
    id: 'AVAXUSDT',
    symbol: 'AVAX/USDT',
    base: 'AVAX',
    quote: 'USDT',
    name: 'Avalanche',
    binanceSymbol: 'avaxusdt',
    priceDecimals: 2,
    qtyDecimals: 2,
    payoutPct: 88,
  },
  {
    id: 'LINKUSDT',
    symbol: 'LINK/USDT',
    base: 'LINK',
    quote: 'USDT',
    name: 'Chainlink',
    binanceSymbol: 'linkusdt',
    priceDecimals: 3,
    qtyDecimals: 2,
    payoutPct: 88,
  },
];

export const DEFAULT_DESK_SETTINGS: DeskSettings = {
  startingBalance: 25000,
  chartStyle: 'candles',
  showGrid: true,
  showVolume: true,
  indicators: {
    ema9: true,
    ema21: true,
    vwap: false,
    bollinger: false,
  },
  customPayoutPct: null,
  soundEnabled: false,
};

export const EXPIRY_PRESETS = [5, 15, 30, 60, 180, 300];

export function fmtPrice(val: number, decimals: number): string {
  if (!Number.isFinite(val) || val <= 0) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtQty(val: number, decimals: number): string {
  if (!Number.isFinite(val)) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtUsd(val: number, signed = false): string {
  if (!Number.isFinite(val)) return '$0.00';
  const abs = Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (val < 0) return `-$${abs}`;
  if (signed && val > 0) return `+$${abs}`;
  return `$${abs}`;
}

export function fmtCompact(val: number, prefix = ''): string {
  if (!Number.isFinite(val) || val <= 0) return '—';
  if (val >= 1e9) return `${prefix}${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `${prefix}${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `${prefix}${(val / 1e3).toFixed(1)}K`;
  return `${prefix}${val.toFixed(1)}`;
}

export function fmtTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function fmtClock(ms: number): string {
  const d = new Date(ms);
  return d.toTimeString().slice(0, 8);
}
