import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  createChart,
  ColorType,
  CrosshairMode,
  IChartApi,
  ISeriesApi,
  UTCTimestamp,
  CandlestickData,
  LineData,
  HistogramData,
  LineStyle,
} from 'lightweight-charts';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  CandlestickChart as CandleIcon,
  Layers,
  TrendingUp,
} from 'lucide-react';
import {
  ActivePosition,
  Candle,
  ChartSeriesStyle,
  DeskSettings,
  IndicatorConfig,
  Instrument,
  Timeframe,
  TIMEFRAME_SECONDS,
} from '../types/desk';
import { fmtPrice, fmtTimer, fmtUsd } from '../data/instruments';
import { computeBollingerBands, computeEMA, computeVWAP } from '../services/indicators';

export interface DeskChartHandle {
  setHistory: (candles: Candle[]) => void;
  pushTick: (candle: Candle, price: number) => void;
}

interface DeskChartProps {
  instrument: Instrument;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  positions: ActivePosition[];
  selectedDurationSec: number;
  settings: DeskSettings;
  onChangeStyle: (style: ChartSeriesStyle) => void;
  onToggleIndicator: (key: keyof IndicatorConfig) => void;
  isLoading: boolean;
}

const TIMEFRAMES: Timeframe[] = ['5s', '15s', '30s', '1m', '5m', '15m', '1h'];
const UP = '#0ECB81';
const DOWN = '#F6465D';
const BG = '#090B0F';
const BORDER = '#1A1F2B';

export const DeskChart = React.memo(
  forwardRef<DeskChartHandle, DeskChartProps>(function DeskChart(
    {
      instrument,
      timeframe,
      onTimeframeChange,
      positions,
      selectedDurationSec,
      settings,
      onChangeStyle,
      onToggleIndicator,
      isLoading,
    },
    ref
  ) {
    const plotContainerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const chartRef = useRef<IChartApi | null>(null);
    const mainSeriesRef = useRef<ISeriesApi<'Candlestick'> | ISeriesApi<'Line'> | null>(null);
    const volSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
    const ema9SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const ema21SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const vwapSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
    const bbMidRef = useRef<ISeriesApi<'Line'> | null>(null);
    const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null);

    // Direct DOM refs for OHLC readout (0 React re-renders per tick)
    const oEl = useRef<HTMLSpanElement | null>(null);
    const hEl = useRef<HTMLSpanElement | null>(null);
    const lEl = useRef<HTMLSpanElement | null>(null);
    const cEl = useRef<HTMLSpanElement | null>(null);
    const pctEl = useRef<HTMLSpanElement | null>(null);
    const volEl = useRef<HTMLSpanElement | null>(null);

    const candlesCacheRef = useRef<Candle[]>([]);
    const lastInstrumentIdRef = useRef<string>(instrument.id);
    const hoveringRef = useRef(false);
    const lastIndicatorRecalcRef = useRef(0);

    const liveRef = useRef({
      instrument,
      timeframe,
      currentPrice: 0,
      latestCandle: null as Candle | null,
      positions,
      selectedDurationSec,
      chartStyle: settings.chartStyle,
      indicators: settings.indicators,
    });

    liveRef.current.instrument = instrument;
    liveRef.current.timeframe = timeframe;
    liveRef.current.positions = positions;
    liveRef.current.selectedDurationSec = selectedDurationSec;
    liveRef.current.chartStyle = settings.chartStyle;
    liveRef.current.indicators = settings.indicators;

    const writeOhlc = (c: Candle | null, dec: number) => {
      if (!c) return;
      const up = c.close >= c.open;
      const chg = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
      if (oEl.current) oEl.current.textContent = fmtPrice(c.open, dec);
      if (hEl.current) hEl.current.textContent = fmtPrice(c.high, dec);
      if (lEl.current) lEl.current.textContent = fmtPrice(c.low, dec);
      if (cEl.current) {
        cEl.current.textContent = fmtPrice(c.close, dec);
        cEl.current.style.color = up ? UP : DOWN;
      }
      if (pctEl.current) {
        pctEl.current.textContent = `${chg >= 0 ? '+' : ''}${chg.toFixed(3)}%`;
        pctEl.current.style.color = up ? UP : DOWN;
      }
      if (volEl.current) {
        volEl.current.textContent = c.volume.toFixed(2);
      }
    };

    const syncIndicators = () => {
      const candles = candlesCacheRef.current;
      if (candles.length === 0) return;
      const cfg = liveRef.current.indicators;

      if (ema9SeriesRef.current) {
        const pts = cfg.ema9 ? computeEMA(candles, 9) : [];
        ema9SeriesRef.current.setData(
          pts.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }
      if (ema21SeriesRef.current) {
        const pts = cfg.ema21 ? computeEMA(candles, 21) : [];
        ema21SeriesRef.current.setData(
          pts.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }
      if (vwapSeriesRef.current) {
        const pts = cfg.vwap ? computeVWAP(candles) : [];
        vwapSeriesRef.current.setData(
          pts.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }
      if (bbUpperRef.current && bbMidRef.current && bbLowerRef.current) {
        if (cfg.bollinger) {
          const bb = computeBollingerBands(candles, 20, 2);
          bbUpperRef.current.setData(
            bb.upper.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
          );
          bbMidRef.current.setData(
            bb.middle.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
          );
          bbLowerRef.current.setData(
            bb.lower.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
          );
        } else {
          bbUpperRef.current.setData([]);
          bbMidRef.current.setData([]);
          bbLowerRef.current.setData([]);
        }
      }
    };

    const populateMainSeries = () => {
      const chart = chartRef.current;
      const main = mainSeriesRef.current;
      const candles = candlesCacheRef.current;
      if (!chart || !main || candles.length === 0) return;

      if (liveRef.current.chartStyle === 'line') {
        const data: LineData[] = candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        }));
        (main as ISeriesApi<'Line'>).setData(data);
      } else {
        const data: CandlestickData[] = candles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }));
        (main as ISeriesApi<'Candlestick'>).setData(data);
      }

      if (volSeriesRef.current) {
        const vData: HistogramData[] = candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(14, 203, 129, 0.24)' : 'rgba(246, 70, 93, 0.24)',
        }));
        volSeriesRef.current.setData(vData);
      }

      syncIndicators();
      chart.timeScale().scrollToPosition(14, false);
    };

    useImperativeHandle(
      ref,
      () => ({
        setHistory(candles: Candle[]) {
          candlesCacheRef.current = candles;
          const last = candles[candles.length - 1] ?? null;
          liveRef.current.latestCandle = last;
          liveRef.current.currentPrice = last?.close ?? 0;
          populateMainSeries();
          if (!hoveringRef.current) {
            writeOhlc(last, liveRef.current.instrument.priceDecimals);
          }
        },
        pushTick(candle: Candle, price: number) {
          liveRef.current.latestCandle = candle;
          liveRef.current.currentPrice = price;

          const cache = candlesCacheRef.current;
          if (cache.length > 0 && candle.time < cache[cache.length - 1].time) {
            return;
          }
          let isNewBar = false;
          if (cache.length > 0 && cache[cache.length - 1].time === candle.time) {
            cache[cache.length - 1] = candle;
          } else {
            isNewBar = true;
            cache.push(candle);
            if (cache.length > 350) cache.shift();
          }

          const main = mainSeriesRef.current;
          if (main) {
            try {
              if (liveRef.current.chartStyle === 'line') {
                (main as ISeriesApi<'Line'>).update({
                  time: candle.time as UTCTimestamp,
                  value: candle.close,
                });
              } else {
                (main as ISeriesApi<'Candlestick'>).update({
                  time: candle.time as UTCTimestamp,
                  open: candle.open,
                  high: candle.high,
                  low: candle.low,
                  close: candle.close,
                });
              }
            } catch {
              // Ignore transient update mismatch during series swap
            }
          }

          if (volSeriesRef.current) {
            try {
              volSeriesRef.current.update({
                time: candle.time as UTCTimestamp,
                value: candle.volume,
                color:
                  candle.close >= candle.open
                    ? 'rgba(14, 203, 129, 0.24)'
                    : 'rgba(246, 70, 93, 0.24)',
              });
            } catch {
              // Ignore transient update mismatch
            }
          }

          // Recompute technical overlays on new bar or every 450ms for zero overhead
          const now = performance.now();
          if (isNewBar || now - lastIndicatorRecalcRef.current > 450) {
            lastIndicatorRecalcRef.current = now;
            syncIndicators();
          }

          if (!hoveringRef.current) {
            writeOhlc(candle, liveRef.current.instrument.priceDecimals);
          }
        },
      }),
      []
    );

    // 1. Mount Lightweight Chart once
    useEffect(() => {
      const el = plotContainerRef.current;
      if (!el) return;

      const chart = createChart(el, {
        width: el.clientWidth,
        height: el.clientHeight,
        layout: {
          background: { type: ColorType.Solid, color: BG },
          textColor: '#6B7280',
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: 10.5,
        },
        grid: {
          vertLines: { color: settings.showGrid ? 'rgba(255, 255, 255, 0.035)' : 'transparent' },
          horzLines: { color: settings.showGrid ? 'rgba(255, 255, 255, 0.035)' : 'transparent' },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: {
            color: 'rgba(156, 163, 175, 0.3)',
            width: 1,
            style: LineStyle.Dashed,
            labelBackgroundColor: '#1E2430',
          },
          horzLine: {
            color: 'rgba(156, 163, 175, 0.3)',
            width: 1,
            style: LineStyle.Dashed,
            labelBackgroundColor: '#1E2430',
          },
        },
        rightPriceScale: {
          borderColor: BORDER,
          scaleMargins: {
            top: 0.1,
            bottom: settings.showVolume ? 0.2 : 0.08,
          },
        },
        timeScale: {
          borderColor: BORDER,
          timeVisible: true,
          secondsVisible: true,
          rightOffset: 14,
          barSpacing: 9,
          minBarSpacing: 3,
        },
      });

      chartRef.current = chart;

      // Indicator line series (persistent, hidden when data is empty)
      ema9SeriesRef.current = chart.addLineSeries({
        color: '#F59E0B',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      ema21SeriesRef.current = chart.addLineSeries({
        color: '#38BDF8',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      vwapSeriesRef.current = chart.addLineSeries({
        color: '#A855F7',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      bbUpperRef.current = chart.addLineSeries({
        color: 'rgba(148, 163, 184, 0.45)',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      bbMidRef.current = chart.addLineSeries({
        color: 'rgba(148, 163, 184, 0.28)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      bbLowerRef.current = chart.addLineSeries({
        color: 'rgba(148, 163, 184, 0.45)',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });

      chart.subscribeCrosshairMove((param) => {
        if (!param.time || !mainSeriesRef.current) {
          hoveringRef.current = false;
          writeOhlc(liveRef.current.latestCandle, liveRef.current.instrument.priceDecimals);
          return;
        }
        const d = param.seriesData.get(mainSeriesRef.current);
        if (!d) {
          hoveringRef.current = false;
          return;
        }
        hoveringRef.current = true;
        const vd = volSeriesRef.current ? param.seriesData.get(volSeriesRef.current) : null;
        const vol = vd && 'value' in vd ? Number(vd.value) : 0;
        if ('open' in d) {
          writeOhlc(
            {
              time: Number(param.time),
              open: d.open,
              high: d.high,
              low: d.low,
              close: d.close,
              volume: vol,
            },
            liveRef.current.instrument.priceDecimals
          );
        } else if ('value' in d) {
          writeOhlc(
            {
              time: Number(param.time),
              open: d.value,
              high: d.value,
              low: d.value,
              close: d.value,
              volume: vol,
            },
            liveRef.current.instrument.priceDecimals
          );
        }
      });

      const ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (rect && rect.width > 0 && rect.height > 0) {
          chart.applyOptions({ width: rect.width, height: rect.height });
        }
      });
      ro.observe(el);

      return () => {
        ro.disconnect();
        chart.remove();
        chartRef.current = null;
        mainSeriesRef.current = null;
        volSeriesRef.current = null;
        ema9SeriesRef.current = null;
        ema21SeriesRef.current = null;
        vwapSeriesRef.current = null;
        bbUpperRef.current = null;
        bbMidRef.current = null;
        bbLowerRef.current = null;
      };
    }, []);

    // 2. Sync grid & scale options
    useEffect(() => {
      chartRef.current?.applyOptions({
        grid: {
          vertLines: { color: settings.showGrid ? 'rgba(255, 255, 255, 0.035)' : 'transparent' },
          horzLines: { color: settings.showGrid ? 'rgba(255, 255, 255, 0.035)' : 'transparent' },
        },
        rightPriceScale: {
          scaleMargins: {
            top: 0.1,
            bottom: settings.showVolume ? 0.2 : 0.08,
          },
        },
        timeScale: {
          secondsVisible: timeframe === '5s' || timeframe === '15s' || timeframe === '30s',
        },
      });
    }, [settings.showGrid, settings.showVolume, timeframe]);

    // 3. Rebuild main & volume series on style / instrument / volume change
    useEffect(() => {
      const chart = chartRef.current;
      if (!chart) return;

      if (lastInstrumentIdRef.current !== instrument.id) {
        lastInstrumentIdRef.current = instrument.id;
        candlesCacheRef.current = [];
        liveRef.current.latestCandle = null;
        liveRef.current.currentPrice = 0;
        ema9SeriesRef.current?.setData([]);
        ema21SeriesRef.current?.setData([]);
        vwapSeriesRef.current?.setData([]);
        bbUpperRef.current?.setData([]);
        bbMidRef.current?.setData([]);
        bbLowerRef.current?.setData([]);
      }

      if (mainSeriesRef.current) {
        try {
          chart.removeSeries(mainSeriesRef.current);
        } catch {
          // Series already removed with previous chart instance
        }
        mainSeriesRef.current = null;
      }
      if (volSeriesRef.current) {
        try {
          chart.removeSeries(volSeriesRef.current);
        } catch {
          // Series already removed with previous chart instance
        }
        volSeriesRef.current = null;
      }

      const minMove = Number(
        (1 / Math.pow(10, instrument.priceDecimals)).toFixed(instrument.priceDecimals)
      );
      const priceFormat = {
        type: 'price' as const,
        precision: instrument.priceDecimals,
        minMove,
      };

      if (settings.chartStyle === 'line') {
        mainSeriesRef.current = chart.addLineSeries({
          color: '#E6E8EC',
          lineWidth: 2,
          priceFormat,
          lastValueVisible: true,
          priceLineVisible: false,
        });
      } else {
        const hollow = settings.chartStyle === 'hollow';
        mainSeriesRef.current = chart.addCandlestickSeries({
          upColor: hollow ? 'transparent' : UP,
          downColor: DOWN,
          borderVisible: true,
          borderUpColor: UP,
          borderDownColor: DOWN,
          wickUpColor: UP,
          wickDownColor: DOWN,
          priceFormat,
          lastValueVisible: true,
          priceLineVisible: false,
        });
      }

      if (settings.showVolume) {
        const vs = chart.addHistogramSeries({
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume',
          lastValueVisible: false,
          priceLineVisible: false,
        });
        chart.priceScale('volume').applyOptions({
          scaleMargins: { top: 0.84, bottom: 0 },
        });
        volSeriesRef.current = vs;
      }

      populateMainSeries();
    }, [settings.chartStyle, settings.showVolume, instrument.id, instrument.priceDecimals]);

    // 4. Sync indicator visibility immediately on toggle
    useEffect(() => {
      syncIndicators();
    }, [
      settings.indicators.ema9,
      settings.indicators.ema21,
      settings.indicators.vwap,
      settings.indicators.bollinger,
    ]);

    // 5. 60fps Synchronized Institutional Trade & Price Overlay
    useEffect(() => {
      let raf = 0;

      const draw = () => {
        raf = window.requestAnimationFrame(draw);

        const canvas = canvasRef.current;
        const container = plotContainerRef.current;
        const chart = chartRef.current;
        const series = mainSeriesRef.current;
        if (!canvas || !container || !chart || !series) return;

        const dpr = window.devicePixelRatio || 1;
        const rect = container.getBoundingClientRect();
        const w = Math.floor(rect.width * dpr);
        const h = Math.floor(rect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, rect.width, rect.height);

        const {
          instrument: inst,
          timeframe: tf,
          currentPrice: curPrice,
          latestCandle: lastC,
          positions: activeList,
          selectedDurationSec: durSec,
        } = liveRef.current;

        const rightScaleW = chart.priceScale('right').width() || 68;
        const plotW = Math.max(0, rect.width - rightScaleW);
        const plotH = Math.max(0, rect.height - 26);

        ctx.beginPath();
        ctx.rect(0, 0, plotW, plotH);
        ctx.clip();

        const ts = chart.timeScale();
        const tfSec = TIMEFRAME_SECONDS[tf];
        const nowMs = Date.now();

        const lastX = lastC ? ts.timeToCoordinate(lastC.time as UTCTimestamp) : null;
        const prevX = lastC ? ts.timeToCoordinate((lastC.time - tfSec) as UTCTimestamp) : null;
        let pxPerBar = ts.options().barSpacing || 9;
        if (lastX !== null && prevX !== null && lastX - prevX > 1) {
          pxPerBar = lastX - prevX;
        }
        const pxPerSec = pxPerBar / tfSec;

        const toX = (ms: number): number | null => {
          if (!lastC || lastX === null) return null;
          const sec = ms / 1000;
          const b = Math.floor(sec / tfSec) * tfSec;
          const coord = ts.timeToCoordinate(b as UTCTimestamp);
          if (coord !== null) return coord + (sec - b) * pxPerSec;
          return lastX + (sec - lastC.time) * pxPerSec;
        };

        const curY = curPrice > 0 ? series.priceToCoordinate(curPrice) : null;
        const instPositions = activeList.filter((p) => p.instrumentId === inst.id);

        // Live horizontal mark hairline + subtle dot
        if (curY !== null && curY >= 0 && curY <= plotH) {
          ctx.save();
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = 'rgba(230, 232, 236, 0.22)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, curY);
          ctx.lineTo(plotW, curY);
          ctx.stroke();
          ctx.restore();

          if (lastX !== null && lastX >= 0 && lastX <= plotW) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(lastX, curY, 3, 0, Math.PI * 2);
            ctx.fillStyle = lastC && lastC.close >= lastC.open ? UP : DOWN;
            ctx.fill();
            ctx.restore();
          }
        }

        // Subtle expiry guide when no open trade
        if (instPositions.length === 0 && lastC && lastX !== null) {
          const guideX = toX(nowMs + durSec * 1000);
          if (guideX !== null && guideX > 12 && guideX < plotW - 12) {
            ctx.save();
            ctx.setLineDash([3, 4]);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(guideX, 0);
            ctx.lineTo(guideX, plotH);
            ctx.stroke();

            const txt = `+${fmtTimer(durSec)}`;
            ctx.font = "600 9.5px 'IBM Plex Mono', monospace";
            const tw = ctx.measureText(txt).width + 10;
            const bx = Math.min(plotW - tw - 4, Math.max(4, guideX - tw / 2));
            ctx.fillStyle = '#12161F';
            ctx.fillRect(bx, 6, tw, 17);
            ctx.strokeStyle = '#262E3D';
            ctx.setLineDash([]);
            ctx.strokeRect(bx, 6, tw, 17);
            ctx.fillStyle = '#9CA3AF';
            ctx.textBaseline = 'middle';
            ctx.fillText(txt, bx + 5, 14.5);
            ctx.restore();
          }
        }

        // Open Positions: crisp horizontal entry line, vertical expiry line, sharp rectangular tag
        const usedYs: number[] = [];

        instPositions.forEach((pos) => {
          const entryY = series.priceToCoordinate(pos.entryPrice);
          if (entryY === null) return;

          const isBuy = pos.side === 'BUY';
          const isWin = isBuy ? curPrice > pos.entryPrice : curPrice < pos.entryPrice;
          const isTie = curPrice === pos.entryPrice;
          const remSec = Math.max(0, (pos.expiryTime - nowMs) / 1000);

          const sideCol = isBuy ? UP : DOWN;
          const pnlCol = isWin ? UP : isTie ? '#F59E0B' : DOWN;

          const rawEntryX = toX(pos.entryTime);
          const entryX = rawEntryX !== null ? Math.max(0, Math.min(plotW, rawEntryX)) : 0;
          const expX = toX(pos.expiryTime);

          // Subtle P&L region shading
          if (curY !== null && expX !== null) {
            const x0 = Math.max(0, entryX);
            const x1 = Math.min(plotW, Math.max(x0 + 2, expX));
            if (x1 > x0) {
              ctx.save();
              ctx.fillStyle = pnlCol;
              ctx.globalAlpha = 0.055;
              ctx.fillRect(x0, Math.min(entryY, curY), x1 - x0, Math.abs(curY - entryY));
              ctx.restore();
            }
          }

          // Vertical expiration line + sharp top tag
          if (expX !== null && expX > 4 && expX < plotW - 4) {
            ctx.save();
            ctx.setLineDash([4, 3]);
            ctx.strokeStyle = pnlCol;
            ctx.globalAlpha = 0.7;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(expX, 24);
            ctx.lineTo(expX, plotH);
            ctx.stroke();

            const expTxt = fmtTimer(Math.ceil(remSec));
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
            ctx.font = "600 10px 'IBM Plex Mono', monospace";
            const fw = ctx.measureText(expTxt).width + 12;
            const fx = Math.min(plotW - fw - 4, Math.max(4, expX - fw / 2));
            ctx.fillStyle = '#0E1117';
            ctx.fillRect(fx, 6, fw, 18);
            ctx.strokeStyle = pnlCol;
            ctx.lineWidth = 1;
            ctx.strokeRect(fx, 6, fw, 18);
            ctx.fillStyle = '#E6E8EC';
            ctx.textBaseline = 'middle';
            ctx.fillText(expTxt, fx + 6, 15);
            ctx.restore();
          }

          // Horizontal entry line
          ctx.save();
          ctx.strokeStyle = sideCol;
          ctx.lineWidth = 1.25;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.moveTo(entryX, entryY);
          ctx.lineTo(plotW, entryY);
          ctx.stroke();
          ctx.restore();

          // Entry marker square
          if (rawEntryX !== null && rawEntryX >= 0 && rawEntryX <= plotW) {
            ctx.save();
            ctx.fillStyle = '#090B0F';
            ctx.fillRect(rawEntryX - 3.5, entryY - 3.5, 7, 7);
            ctx.strokeStyle = sideCol;
            ctx.lineWidth = 1.75;
            ctx.strokeRect(rawEntryX - 3.5, entryY - 3.5, 7, 7);
            ctx.restore();
          }

          // Sharp institutional rectangular position tag
          let tagY = Math.max(26, Math.min(plotH - 18, entryY));
          for (const oy of usedYs) {
            if (Math.abs(tagY - oy) < 24) {
              tagY = oy + 25 <= plotH - 16 ? oy + 25 : oy - 25;
            }
          }
          usedYs.push(tagY);

          const estPnl = isWin ? pos.stake * (pos.payoutPct / 100) : isTie ? 0 : -pos.stake;
          const p1 = `${pos.side} ${fmtUsd(pos.stake)}`;
          const p2 = fmtTimer(Math.ceil(remSec));
          const p3 = fmtUsd(estPnl, true);

          ctx.save();
          ctx.font = "600 10px 'IBM Plex Mono', monospace";
          const w1 = ctx.measureText(p1).width;
          const w2 = ctx.measureText(p2).width;
          const w3 = ctx.measureText(p3).width;
          const boxW = w1 + w2 + w3 + 32;
          const boxH = 21;
          const boxX = Math.max(8, Math.min(plotW - boxW - 8, plotW - boxW - 10));
          const boxTop = tagY - boxH / 2;

          ctx.fillStyle = '#0E1117';
          ctx.fillRect(boxX, boxTop, boxW, boxH);
          ctx.strokeStyle = pnlCol;
          ctx.lineWidth = 1;
          ctx.strokeRect(boxX, boxTop, boxW, boxH);

          // Left side color bar
          ctx.fillStyle = sideCol;
          ctx.fillRect(boxX, boxTop, 3, boxH);

          ctx.textBaseline = 'middle';
          const ty = boxTop + boxH / 2 + 0.5;
          ctx.fillStyle = '#E6E8EC';
          ctx.fillText(p1, boxX + 9, ty);
          ctx.fillStyle = '#9CA3AF';
          ctx.fillText(p2, boxX + 9 + w1 + 9, ty);
          ctx.fillStyle = pnlCol;
          ctx.fillText(p3, boxX + 9 + w1 + 9 + w2 + 9, ty);
          ctx.restore();
        });

        ctx.restore();
      };

      raf = window.requestAnimationFrame(draw);
      return () => window.cancelAnimationFrame(raf);
    }, []);

    const zoom = (factor: number) => {
      const chart = chartRef.current;
      if (!chart) return;
      const cur = chart.timeScale().options().barSpacing || 9;
      chart.timeScale().applyOptions({ barSpacing: Math.max(3, Math.min(34, cur * factor)) });
    };

    const resetView = () => {
      chartRef.current?.timeScale().scrollToPosition(14, true);
    };

    return (
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#090B0F]">
        {/* Docked Institutional Chart Toolbar (32px, 1px hairline border) */}
        <div className="h-8 shrink-0 border-b border-[#1A1F2B] bg-[#0E1117] px-2.5 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 shrink-0">
            {/* Timeframes */}
            <div className="flex items-center gap-0.5">
              {TIMEFRAMES.map((tf) => {
                const active = tf === timeframe;
                return (
                  <button
                    key={tf}
                    onClick={() => onTimeframeChange(tf)}
                    className={`px-1.5 py-0.5 text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                      active
                        ? 'text-white bg-[#1C2230]'
                        : 'text-[#788296] hover:text-[#D1D5DB]'
                    }`}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>

            <span className="h-3.5 w-px bg-[#1F2633]" />

            {/* Series Style */}
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => onChangeStyle('candles')}
                title="Candlesticks"
                className={`p-1 transition-colors cursor-pointer ${
                  settings.chartStyle === 'candles'
                    ? 'text-white bg-[#1C2230]'
                    : 'text-[#788296] hover:text-[#D1D5DB]'
                }`}
              >
                <CandleIcon className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeStyle('hollow')}
                title="Hollow Candles"
                className={`p-1 transition-colors cursor-pointer ${
                  settings.chartStyle === 'hollow'
                    ? 'text-white bg-[#1C2230]'
                    : 'text-[#788296] hover:text-[#D1D5DB]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeStyle('line')}
                title="Line"
                className={`p-1 transition-colors cursor-pointer ${
                  settings.chartStyle === 'line'
                    ? 'text-white bg-[#1C2230]'
                    : 'text-[#788296] hover:text-[#D1D5DB]'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="h-3.5 w-px bg-[#1F2633]" />

            {/* Real Mathematical Indicator Toggles */}
            <div className="flex items-center gap-1 text-[10.5px] font-mono">
              <button
                onClick={() => onToggleIndicator('ema9')}
                className={`px-1.5 py-0.5 transition-colors cursor-pointer ${
                  settings.indicators.ema9
                    ? 'text-[#F59E0B] bg-[#F59E0B]/10'
                    : 'text-[#6B7280] hover:text-[#D1D5DB]'
                }`}
              >
                EMA9
              </button>
              <button
                onClick={() => onToggleIndicator('ema21')}
                className={`px-1.5 py-0.5 transition-colors cursor-pointer ${
                  settings.indicators.ema21
                    ? 'text-[#38BDF8] bg-[#38BDF8]/10'
                    : 'text-[#6B7280] hover:text-[#D1D5DB]'
                }`}
              >
                EMA21
              </button>
              <button
                onClick={() => onToggleIndicator('vwap')}
                className={`px-1.5 py-0.5 transition-colors cursor-pointer ${
                  settings.indicators.vwap
                    ? 'text-[#A855F7] bg-[#A855F7]/10'
                    : 'text-[#6B7280] hover:text-[#D1D5DB]'
                }`}
              >
                VWAP
              </button>
              <button
                onClick={() => onToggleIndicator('bollinger')}
                className={`px-1.5 py-0.5 transition-colors cursor-pointer ${
                  settings.indicators.bollinger
                    ? 'text-[#CBD5E1] bg-white/10'
                    : 'text-[#6B7280] hover:text-[#D1D5DB]'
                }`}
              >
                BB(20)
              </button>
            </div>
          </div>

          {/* Zoom & Reset Controls (cleanly anchored right, zero overflow) */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => zoom(1.22)}
              title="Zoom In"
              className="p-1 text-[#788296] hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => zoom(0.82)}
              title="Zoom Out"
              className="p-1 text-[#788296] hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={resetView}
              title="Snap to Real-Time"
              className="p-1 text-[#788296] hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Chart Canvas Area */}
        <div className="relative flex-1 min-h-0">
          {/* Pure TradingView-style borderless inline OHLCV legend */}
          <div className="pointer-events-none absolute top-1.5 left-2.5 z-20 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] font-mono tabular-nums text-[#788296]">
            <span className="text-[#9CA3AF] font-semibold">{instrument.symbol}</span>
            <span>
              O <span ref={oEl} className="text-[#D1D5DB]">—</span>
            </span>
            <span>
              H <span ref={hEl} className="text-[#0ECB81]">—</span>
            </span>
            <span>
              L <span ref={lEl} className="text-[#F6465D]">—</span>
            </span>
            <span>
              C <span ref={cEl} className="text-white font-medium">—</span>
            </span>
            <span ref={pctEl} className="font-medium">
              0.000%
            </span>
            <span>
              Vol <span ref={volEl} className="text-[#9CA3AF]">—</span>
            </span>
          </div>

          <div ref={plotContainerRef} className="w-full h-full" />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full z-10"
          />
          {isLoading && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#090B0F]/70">
              <span className="text-[11px] font-mono text-[#9CA3AF] tracking-wide">
                LOADING {instrument.symbol} {timeframe.toUpperCase()}...
              </span>
            </div>
          )}
        </div>
      </div>
    );
  })
);
