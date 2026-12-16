import {
  Candle,
  ExchangeStatus,
  Instrument,
  MarketPrint,
  OrderBookLevel,
  OrderBookSnapshot,
  Ticker24h,
  Timeframe,
  TIMEFRAME_SECONDS,
} from '../types/desk';

interface EndpointConfig {
  rest: string;
  ws: string;
}

const ENDPOINTS: EndpointConfig[] = [
  { rest: 'https://api.binance.com/api/v3', ws: 'wss://stream.binance.com:9443' },
  { rest: 'https://api.binance.us/api/v3', ws: 'wss://stream.binance.us:9443' },
];

function roundDec(val: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

function aggregate1s(raw: unknown[][], tfSec: number, decimals: number): Candle[] {
  const map = new Map<number, Candle>();
  for (const row of raw) {
    const sec = Math.floor(Number(row[0]) / 1000);
    const bucket = Math.floor(sec / tfSec) * tfSec;
    const o = roundDec(Number(row[1]), decimals);
    const h = roundDec(Number(row[2]), decimals);
    const l = roundDec(Number(row[3]), decimals);
    const c = roundDec(Number(row[4]), decimals);
    const v = Number(row[5]) || 0;

    const ex = map.get(bucket);
    if (!ex) {
      map.set(bucket, { time: bucket, open: o, high: h, low: l, close: c, volume: v });
    } else {
      ex.high = Math.max(ex.high, h);
      ex.low = Math.min(ex.low, l);
      ex.close = c;
      ex.volume = Number((ex.volume + v).toFixed(4));
    }
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

function buildOrderBook(
  rawAsks: [string, string][],
  rawBids: [string, string][],
  decimals: number,
  levels = 12
): OrderBookSnapshot {
  const asksAsc = rawAsks
    .slice(0, levels)
    .map(([p, q]) => ({ price: roundDec(Number(p), decimals), size: Number(q) }))
    .filter((l) => l.price > 0 && l.size > 0);

  const bidsDesc = rawBids
    .slice(0, levels)
    .map(([p, q]) => ({ price: roundDec(Number(p), decimals), size: Number(q) }))
    .filter((l) => l.price > 0 && l.size > 0);

  let askCum = 0;
  const asksWithCum = asksAsc.map((l) => {
    askCum += l.size;
    return { ...l, total: askCum };
  });

  let bidCum = 0;
  const bidsWithCum = bidsDesc.map((l) => {
    bidCum += l.size;
    return { ...l, total: bidCum };
  });

  const maxCum = Math.max(askCum, bidCum, 0.0001);

  const asks: OrderBookLevel[] = asksWithCum
    .map((l) => ({ ...l, depthPct: Math.min(100, (l.total / maxCum) * 100) }))
    .reverse(); // Display highest ask on top, best ask right above spread

  const bids: OrderBookLevel[] = bidsWithCum.map((l) => ({
    ...l,
    depthPct: Math.min(100, (l.total / maxCum) * 100),
  }));

  const bestAsk = asksAsc[0]?.price ?? 0;
  const bestBid = bidsDesc[0]?.price ?? 0;
  const spread = bestAsk > 0 && bestBid > 0 ? Math.max(0, bestAsk - bestBid) : 0;
  const mid = (bestAsk + bestBid) / 2;
  const spreadBps = mid > 0 ? (spread / mid) * 10000 : 0;
  const totalBook = askCum + bidCum;
  const bidVolumeRatio = totalBook > 0 ? Math.round((bidCum / totalBook) * 100) : 50;

  return {
    asks,
    bids,
    bestAsk,
    bestBid,
    spread,
    spreadBps,
    bidVolumeRatio,
    updatedAt: Date.now(),
  };
}

export interface InstrumentFeedCallbacks {
  onHistory: (candles: Candle[]) => void;
  onTick: (candle: Candle, print: MarketPrint, latencyMs: number) => void;
  onOrderBook: (book: OrderBookSnapshot) => void;
  onRecentPrints: (prints: MarketPrint[]) => void;
  onStatus: (status: ExchangeStatus, error?: string) => void;
}

/**
 * High-frequency real exchange feed for the active instrument:
 * - Real OHLCV history (including 1s kline aggregation for 5s/15s/30s)
 * - Real initial L2 order book snapshot + recent trades
 * - Single combined WebSocket streaming @trade + @depth20@100ms
 */
export class ActiveInstrumentFeed {
  private ws: WebSocket | null = null;
  private abort: AbortController | null = null;
  private reconnectTimer: number | null = null;
  private activeCandle: Candle | null = null;
  private destroyed = false;

  connect(instrument: Instrument, timeframe: Timeframe, cb: InstrumentFeedCallbacks): void {
    this.disconnect();
    this.destroyed = false;
    this.abort = new AbortController();
    cb.onStatus('connecting');
    this.bootstrap(instrument, timeframe, cb);
  }

  private async bootstrap(
    instrument: Instrument,
    timeframe: Timeframe,
    cb: InstrumentFeedCallbacks
  ): Promise<void> {
    const signal = this.abort!.signal;
    const sym = instrument.binanceSymbol.toUpperCase();
    const tfSec = TIMEFRAME_SECONDS[timeframe];

    for (const ep of ENDPOINTS) {
      if (this.destroyed) return;
      try {
        // Parallel fetch: candles + initial depth snapshot + initial recent trades
        let candleReq: Promise<Candle[]>;
        if (timeframe === '5s' || timeframe === '15s' || timeframe === '30s') {
          const batches = timeframe === '5s' ? 1 : 2;
          const now = Date.now();
          const urls = Array.from({ length: batches }, (_, idx) => {
            const endTime = now - idx * 1000 * 1000;
            return `${ep.rest}/klines?symbol=${sym}&interval=1s&limit=1000&endTime=${endTime}`;
          });
          candleReq = Promise.all(urls.map((u) => fetch(u, { signal }))).then(async (resList) => {
            if (!resList.every((r) => r.ok)) throw new Error('klines failed');
            const parsed = (await Promise.all(resList.map((r) => r.json()))) as unknown[][][];
            return aggregate1s(parsed.reverse().flat(), tfSec, instrument.priceDecimals);
          });
        } else {
          const url = `${ep.rest}/klines?symbol=${sym}&interval=${timeframe}&limit=250`;
          candleReq = fetch(url, { signal }).then(async (res) => {
            if (!res.ok) throw new Error('klines failed');
            const raw = (await res.json()) as unknown[][];
            return raw.map((k) => ({
              time: Math.floor(Number(k[0]) / 1000),
              open: roundDec(Number(k[1]), instrument.priceDecimals),
              high: roundDec(Number(k[2]), instrument.priceDecimals),
              low: roundDec(Number(k[3]), instrument.priceDecimals),
              close: roundDec(Number(k[4]), instrument.priceDecimals),
              volume: Number(Number(k[5]).toFixed(4)),
            }));
          });
        }

        const depthReq = fetch(`${ep.rest}/depth?symbol=${sym}&limit=20`, { signal }).then(
          async (r) => {
            if (!r.ok) return null;
            return (await r.json()) as { asks: [string, string][]; bids: [string, string][] };
          }
        );

        const tradesReq = fetch(`${ep.rest}/trades?symbol=${sym}&limit=35`, { signal }).then(
          async (r) => {
            if (!r.ok) return [];
            return (await r.json()) as Array<{
              id: number;
              price: string;
              qty: string;
              time: number;
              isBuyerMaker: boolean;
            }>;
          }
        );

        const [candles, depthData, recentRaw] = await Promise.all([
          candleReq,
          depthReq,
          tradesReq,
        ]);

        if (this.destroyed) return;

        if (candles.length > 0) {
          this.activeCandle = { ...candles[candles.length - 1] };
          cb.onHistory(candles);
        }

        if (depthData) {
          cb.onOrderBook(
            buildOrderBook(depthData.asks, depthData.bids, instrument.priceDecimals, 12)
          );
        }

        if (recentRaw.length > 0) {
          const prints: MarketPrint[] = recentRaw
            .map((t) => ({
              id: t.id,
              price: roundDec(Number(t.price), instrument.priceDecimals),
              size: Number(t.qty),
              side: (t.isBuyerMaker ? 'SELL' : 'BUY') as 'BUY' | 'SELL',
              timeMs: t.time,
            }))
            .reverse();
          cb.onRecentPrints(prints);
        }

        cb.onStatus('connected');
        this.openCombinedStream(ep, instrument, tfSec, cb);
        return;
      } catch {
        // Try fallback exchange endpoint
      }
    }

    if (!this.destroyed) {
      cb.onStatus('error', 'Exchange connection unavailable');
    }
  }

  private openCombinedStream(
    ep: EndpointConfig,
    instrument: Instrument,
    tfSec: number,
    cb: InstrumentFeedCallbacks
  ): void {
    this.closeWs();
    if (this.destroyed) return;

    const s = instrument.binanceSymbol;
    const ws = new WebSocket(`${ep.ws}/stream?streams=${s}@trade/${s}@depth20@100ms`);
    this.ws = ws;

    ws.onopen = () => {
      if (!this.destroyed) cb.onStatus('connected');
    };

    ws.onmessage = (evt) => {
      if (this.destroyed) return;
      try {
        const envelope = JSON.parse(evt.data as string) as {
          stream?: string;
          data?: Record<string, unknown>;
        };
        if (!envelope.stream || !envelope.data) return;

        if (envelope.stream.endsWith('@trade')) {
          const d = envelope.data as {
            t?: number;
            p?: string;
            q?: string;
            T?: number;
            m?: boolean;
          };
          const price = roundDec(Number(d.p), instrument.priceDecimals);
          if (!Number.isFinite(price) || price <= 0) return;

          const size = Number(d.q) || 0;
          const nowMs = Date.now();
          const tradeMs = d.T ? Number(d.T) : nowMs;
          const latencyMs = Math.max(4, Math.min(999, Math.abs(nowMs - tradeMs)));

          const bucket = Math.floor(nowMs / 1000 / tfSec) * tfSec;
          if (!this.activeCandle || bucket > this.activeCandle.time) {
            const open = this.activeCandle ? this.activeCandle.close : price;
            this.activeCandle = {
              time: bucket,
              open,
              high: Math.max(open, price),
              low: Math.min(open, price),
              close: price,
              volume: Number(size.toFixed(4)),
            };
          } else {
            this.activeCandle = {
              ...this.activeCandle,
              high: Math.max(this.activeCandle.high, price),
              low: Math.min(this.activeCandle.low, price),
              close: price,
              volume: Number((this.activeCandle.volume + size).toFixed(4)),
            };
          }

          cb.onTick(
            { ...this.activeCandle },
            {
              id: Number(d.t) || nowMs,
              price,
              size,
              side: d.m ? 'SELL' : 'BUY',
              timeMs: tradeMs,
            },
            latencyMs
          );
        } else if (envelope.stream.includes('@depth20')) {
          const d = envelope.data as {
            asks?: [string, string][];
            bids?: [string, string][];
          };
          if (d.asks && d.bids) {
            cb.onOrderBook(buildOrderBook(d.asks, d.bids, instrument.priceDecimals, 12));
          }
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      if (this.destroyed) return;
      cb.onStatus('connecting');
      this.reconnectTimer = window.setTimeout(() => {
        if (!this.destroyed) this.openCombinedStream(ep, instrument, tfSec, cb);
      }, 2000);
    };
  }

  private closeWs(): void {
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  disconnect(): void {
    this.destroyed = true;
    this.closeWs();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.abort) {
      this.abort.abort();
      this.abort = null;
    }
    this.activeCandle = null;
  }
}

/**
 * Multi-instrument live 24h ticker feed for Top Ribbon & Market Watch blotter.
 */
export class MultiTickerFeed {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private destroyed = false;

  start(instruments: Instrument[], onBatch: (batch: Record<string, Ticker24h>) => void): void {
    this.stop();
    this.destroyed = false;

    const bySym = new Map(instruments.map((i) => [i.binanceSymbol.toUpperCase(), i]));
    const symbolsJson = encodeURIComponent(
      JSON.stringify(instruments.map((i) => i.binanceSymbol.toUpperCase()))
    );

    (async () => {
      for (const ep of ENDPOINTS) {
        if (this.destroyed) return;
        try {
          const res = await fetch(`${ep.rest}/ticker/24hr?symbols=${symbolsJson}`);
          if (!res.ok) continue;
          const rows = (await res.json()) as Array<{
            symbol: string;
            lastPrice: string;
            priceChange: string;
            priceChangePercent: string;
            highPrice: string;
            lowPrice: string;
            volume: string;
            quoteVolume: string;
          }>;
          if (this.destroyed) return;

          const initial: Record<string, Ticker24h> = {};
          for (const r of rows) {
            const inst = bySym.get(r.symbol);
            if (!inst) continue;
            initial[inst.id] = {
              id: inst.id,
              price: roundDec(Number(r.lastPrice), inst.priceDecimals),
              changeAbs: roundDec(Number(r.priceChange), inst.priceDecimals),
              changePct: Number(r.priceChangePercent) || 0,
              high24h: roundDec(Number(r.highPrice), inst.priceDecimals),
              low24h: roundDec(Number(r.lowPrice), inst.priceDecimals),
              baseVol24h: Number(r.volume) || 0,
              quoteVol24h: Number(r.quoteVolume) || 0,
              updatedAt: Date.now(),
            };
          }
          onBatch(initial);
          this.openWs(ep, instruments, bySym, onBatch);
          return;
        } catch {
          // Next endpoint
        }
      }
    })();
  }

  private openWs(
    ep: EndpointConfig,
    instruments: Instrument[],
    bySym: Map<string, Instrument>,
    onBatch: (batch: Record<string, Ticker24h>) => void
  ): void {
    if (this.destroyed) return;
    const streams = instruments.map((i) => `${i.binanceSymbol}@miniTicker`).join('/');
    const ws = new WebSocket(`${ep.ws}/stream?streams=${streams}`);
    this.ws = ws;

    let buffer: Record<string, Ticker24h> = {};
    let flushId: number | null = null;

    ws.onmessage = (evt) => {
      if (this.destroyed) return;
      try {
        const msg = JSON.parse(evt.data as string) as {
          data?: { s?: string; c?: string; o?: string; h?: string; l?: string; v?: string; q?: string };
        };
        const d = msg.data;
        if (!d?.s) return;
        const inst = bySym.get(d.s);
        if (!inst) return;

        const price = roundDec(Number(d.c), inst.priceDecimals);
        const open = Number(d.o) || price;
        const changeAbs = roundDec(price - open, inst.priceDecimals);
        const changePct = open > 0 ? ((price - open) / open) * 100 : 0;

        buffer[inst.id] = {
          id: inst.id,
          price,
          changeAbs,
          changePct,
          high24h: roundDec(Number(d.h), inst.priceDecimals),
          low24h: roundDec(Number(d.l), inst.priceDecimals),
          baseVol24h: Number(d.v) || 0,
          quoteVol24h: Number(d.q) || 0,
          updatedAt: Date.now(),
        };

        if (flushId === null) {
          flushId = window.setTimeout(() => {
            flushId = null;
            if (!this.destroyed && Object.keys(buffer).length > 0) {
              const out = buffer;
              buffer = {};
              onBatch(out);
            }
          }, 350);
        }
      } catch {
        // Ignore
      }
    };

    ws.onclose = () => {
      if (flushId !== null) window.clearTimeout(flushId);
      if (!this.destroyed) {
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.destroyed) this.openWs(ep, instruments, bySym, onBatch);
        }, 3000);
      }
    };
  }

  stop(): void {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}
