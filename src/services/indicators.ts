import { Candle } from '../types/desk';

export interface LinePoint {
  time: number;
  value: number;
}

export interface BollingerOutput {
  upper: LinePoint[];
  middle: LinePoint[];
  lower: LinePoint[];
}

export function computeEMA(candles: Candle[], period: number): LinePoint[] {
  if (candles.length < period) return [];
  const k = 2 / (period + 1);
  const out: LinePoint[] = [];

  let sum = 0;
  for (let i = 0; i < period; i++) sum += candles[i].close;
  let ema = sum / period;
  out.push({ time: candles[period - 1].time, value: ema });

  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    out.push({ time: candles[i].time, value: ema });
  }
  return out;
}

export function computeVWAP(candles: Candle[]): LinePoint[] {
  if (candles.length === 0) return [];
  const out: LinePoint[] = [];
  let cumPV = 0;
  let cumVol = 0;

  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 0.0001;
    cumPV += typical * vol;
    cumVol += vol;
    out.push({ time: c.time, value: cumPV / cumVol });
  }
  return out;
}

export function computeBollingerBands(
  candles: Candle[],
  period = 20,
  stdDevMult = 2
): BollingerOutput {
  const upper: LinePoint[] = [];
  const middle: LinePoint[] = [];
  const lower: LinePoint[] = [];

  if (candles.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += candles[j].close;
    const mean = sum / period;

    let sqDiff = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      sqDiff += diff * diff;
    }
    const sd = Math.sqrt(sqDiff / period);
    const t = candles[i].time;

    middle.push({ time: t, value: mean });
    upper.push({ time: t, value: mean + stdDevMult * sd });
    lower.push({ time: t, value: mean - stdDevMult * sd });
  }

  return { upper, middle, lower };
}
