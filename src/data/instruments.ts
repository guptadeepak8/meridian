import { DeskSettings, DeskThemeId, Instrument } from '../types/desk';

export const INSTRUMENTS: Instrument[] = [
  {
    id: 'BTCUSDT',
    symbol: 'BTC/USDT',
    base: 'BTC',
    quote: 'USDT',
    name: 'Bitcoin',
    binanceSymbol: 'btcusdt',
    krakenSymbol: 'BTC/USD',
    priceDecimals: 2,
    qtyDecimals: 4,
    defaultQty: 0.1,
    qtyStep: 0.01,
    qtyPresets: [0.05, 0.1, 0.25, 0.5],
  },
  {
    id: 'ETHUSDT',
    symbol: 'ETH/USDT',
    base: 'ETH',
    quote: 'USDT',
    name: 'Ethereum',
    binanceSymbol: 'ethusdt',
    krakenSymbol: 'ETH/USD',
    priceDecimals: 2,
    qtyDecimals: 3,
    defaultQty: 1,
    qtyStep: 0.25,
    qtyPresets: [0.5, 1, 2, 5],
  },
  {
    id: 'SOLUSDT',
    symbol: 'SOL/USDT',
    base: 'SOL',
    quote: 'USDT',
    name: 'Solana',
    binanceSymbol: 'solusdt',
    krakenSymbol: 'SOL/USD',
    priceDecimals: 2,
    qtyDecimals: 2,
    defaultQty: 25,
    qtyStep: 5,
    qtyPresets: [5, 10, 25, 50],
  },
  {
    id: 'BNBUSDT',
    symbol: 'BNB/USDT',
    base: 'BNB',
    quote: 'USDT',
    name: 'BNB',
    binanceSymbol: 'bnbusdt',
    krakenSymbol: 'BNB/USD',
    priceDecimals: 2,
    qtyDecimals: 3,
    defaultQty: 5,
    qtyStep: 1,
    qtyPresets: [1, 2, 5, 10],
  },
  {
    id: 'XRPUSDT',
    symbol: 'XRP/USDT',
    base: 'XRP',
    quote: 'USDT',
    name: 'XRP',
    binanceSymbol: 'xrpusdt',
    krakenSymbol: 'XRP/USD',
    priceDecimals: 4,
    qtyDecimals: 0,
    defaultQty: 1000,
    qtyStep: 100,
    qtyPresets: [500, 1000, 2500, 5000],
  },
  {
    id: 'DOGEUSDT',
    symbol: 'DOGE/USDT',
    base: 'DOGE',
    quote: 'USDT',
    name: 'Dogecoin',
    binanceSymbol: 'dogeusdt',
    krakenSymbol: 'DOGE/USD',
    priceDecimals: 5,
    qtyDecimals: 0,
    defaultQty: 5000,
    qtyStep: 1000,
    qtyPresets: [2000, 5000, 10000, 25000],
  },
  {
    id: 'AVAXUSDT',
    symbol: 'AVAX/USDT',
    base: 'AVAX',
    quote: 'USDT',
    name: 'Avalanche',
    binanceSymbol: 'avaxusdt',
    krakenSymbol: 'AVAX/USD',
    priceDecimals: 2,
    qtyDecimals: 2,
    defaultQty: 100,
    qtyStep: 10,
    qtyPresets: [25, 50, 100, 250],
  },
  {
    id: 'LINKUSDT',
    symbol: 'LINK/USDT',
    base: 'LINK',
    quote: 'USDT',
    name: 'Chainlink',
    binanceSymbol: 'linkusdt',
    krakenSymbol: 'LINK/USD',
    priceDecimals: 3,
    qtyDecimals: 2,
    defaultQty: 100,
    qtyStep: 10,
    qtyPresets: [25, 50, 100, 250],
  },
];

export interface DeskTheme {
  id: DeskThemeId;
  isDark: boolean;
  bg: string;
  panel: string;
  panelAlt: string;
  surface: string;
  border: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  up: string;
  down: string;
  upSoft: string;
  downSoft: string;
  accent: string;
  grid: string;
  crosshairLabelBg: string;
}

export const DESK_THEMES: Record<DeskThemeId, DeskTheme> = {
  dark: {
    id: 'dark',
    isDark: true,
    bg: '#090B0F',
    panel: '#0E1117',
    panelAlt: '#0B0E14',
    surface: '#161B26',
    border: '#1A1F2B',
    borderSubtle: '#151A24',
    textPrimary: '#E6E8EC',
    textSecondary: '#9CA3AF',
    textMuted: '#6B7280',
    up: '#0ECB81',
    down: '#F6465D',
    upSoft: 'rgba(14, 203, 129, 0.14)',
    downSoft: 'rgba(246, 70, 93, 0.14)',
    accent: '#2563EB',
    grid: 'rgba(255, 255, 255, 0.035)',
    crosshairLabelBg: '#1E2430',
  },
  light: {
    id: 'light',
    isDark: false,
    bg: '#FFFFFF',
    panel: '#FFFFFF',
    panelAlt: '#F8FAFC',
    surface: '#F1F5F9',
    border: '#E2E8F0',
    borderSubtle: '#F1F5F9',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    up: '#059669',
    down: '#E11D48',
    upSoft: 'rgba(5, 150, 105, 0.11)',
    downSoft: 'rgba(225, 29, 72, 0.11)',
    accent: '#2563EB',
    grid: 'rgba(15, 23, 42, 0.055)',
    crosshairLabelBg: '#0F172A',
  },
};

export function resolveDeskTheme(id: string | undefined): DeskTheme {
  return id === 'light' ? DESK_THEMES.light : DESK_THEMES.dark;
}

export const DEFAULT_DESK_SETTINGS: DeskSettings = {
  startingBalance: 25000,
  theme: 'dark',
  chartStyle: 'candles',
  showGrid: true,
  showVolume: true,
  indicators: {
    ema9: true,
    ema21: true,
    vwap: false,
    bollinger: false,
  },
  soundEnabled: false,
};

export function fmtPrice(val: number, decimals: number): string {
  if (!Number.isFinite(val) || val <= 0) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtQty(val: number, decimals: number): string {
  if (!Number.isFinite(val)) return '—';
  return Number(val.toFixed(decimals)).toLocaleString('en-US', {
    minimumFractionDigits: 0,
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

export function fmtClock(ms: number): string {
  const d = new Date(ms);
  return d.toTimeString().slice(0, 8);
}
