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
  Candle,
  ChartSeriesStyle,
  DeskSettings,
  IndicatorConfig,
  Instrument,
  Position,
  Timeframe,
} from '../types/desk';
import { DeskTheme, fmtPrice, fmtQty, fmtUsd } from '../data/instruments';
import { computeBollingerBands, computeEMA, computeVWAP } from '../services/indicators';

export interface DeskChartHandle {
  setHistory: (candles: Candle[]) => void;
  pushTick: (candle: Candle, price: number) => void;
}

interface DeskChartProps {
  instrument: Instrument;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  position: Position | undefined;
  settings: DeskSettings;
  onChangeStyle: (style: ChartSeriesStyle) => void;
  onToggleIndicator: (key: keyof IndicatorConfig) => void;
  isLoading: boolean;
  theme: DeskTheme;
}

const TIMEFRAMES: Timeframe[] = ['5s', '15s', '30s', '1m', '5m', '15m', '1h'];

export const DeskChart = React.memo(
  forwardRef<DeskChartHandle, DeskChartProps>(function DeskChart(
    {
      instrument,
      timeframe,
      onTimeframeChange,
      position,
      settings,
      onChangeStyle,
      onToggleIndicator,
      isLoading,
      theme,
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

    // Direct DOM refs for zero-React-rerender OHLCV & FPS readouts
    const oEl = useRef<HTMLSpanElement | null>(null);
    const hEl = useRef<HTMLSpanElement | null>(null);
    const lEl = useRef<HTMLSpanElement | null>(null);
    const cEl = useRef<HTMLSpanElement | null>(null);
    const pctEl = useRef<HTMLSpanElement | null>(null);
    const volEl = useRef<HTMLSpanElement | null>(null);
    const fpsEl = useRef<HTMLSpanElement | null>(null);

    const candlesCacheRef = useRef<Candle[]>([]);
    const lastInstrumentIdRef = useRef<string>(instrument.id);
    const lastBarTimeRef = useRef<number>(0);
    const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
    const rightScaleWidthRef = useRef<number>(68);
    const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
    const pendingTickRef = useRef<{ candle: Candle; isNewBar: boolean } | null>(null);
    const targetPriceRef = useRef<number>(0);
    const smoothPriceRef = useRef<number>(0);
    const hoveringRef = useRef(false);
    const lastIndicatorRecalcRef = useRef(0);

    const liveRef = useRef({
      instrument,
      timeframe,
      currentPrice: 0,
      latestCandle: null as Candle | null,
      position,
      chartStyle: settings.chartStyle,
      indicators: settings.indicators,
      theme,
    });

    liveRef.current.instrument = instrument;
    liveRef.current.timeframe = timeframe;
    liveRef.current.position = position;
    liveRef.current.chartStyle = settings.chartStyle;
    liveRef.current.indicators = settings.indicators;
    liveRef.current.theme = theme;

    const writeOhlc = (c: Candle | null, dec: number) => {
      if (!c) return;
      const t = liveRef.current.theme;
      const up = c.close >= c.open;
      const chg = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
      if (oEl.current) oEl.current.textContent = fmtPrice(c.open, dec);
      if (hEl.current) hEl.current.textContent = fmtPrice(c.high, dec);
      if (lEl.current) lEl.current.textContent = fmtPrice(c.low, dec);
      if (cEl.current) {
        cEl.current.textContent = fmtPrice(c.close, dec);
        cEl.current.style.color = up ? t.up : t.down;
      }
      if (pctEl.current) {
        pctEl.current.textContent = `${chg >= 0 ? '+' : ''}${chg.toFixed(3)}%`;
        pctEl.current.style.color = up ? t.up : t.down;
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

      const t = liveRef.current.theme;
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
          color: c.close >= c.open ? `${t.up}38` : `${t.down}38`,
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
          const close = last?.close ?? 0;
          lastBarTimeRef.current = last?.time ?? 0;
          liveRef.current.latestCandle = last;
          liveRef.current.currentPrice = close;
          targetPriceRef.current = close;
          smoothPriceRef.current = close;
          pendingTickRef.current = null;
          populateMainSeries();
          if (chartRef.current) {
            rightScaleWidthRef.current = chartRef.current.priceScale('right').width() || 68;
          }
          if (!hoveringRef.current) {
            writeOhlc(last, liveRef.current.instrument.priceDecimals);
          }
        },
        pushTick(candle: Candle, price: number) {
          const cache = candlesCacheRef.current;
          if (cache.length > 0 && candle.time < cache[cache.length - 1].time) {
            return;
          }

          if (lastBarTimeRef.current > 0 && candle.time > lastBarTimeRef.current) {
            smoothPriceRef.current = price;
          }
          lastBarTimeRef.current = candle.time;

          liveRef.current.latestCandle = candle;
          liveRef.current.currentPrice = price;
          targetPriceRef.current = price;
          if (smoothPriceRef.current <= 0) smoothPriceRef.current = price;

          let isNewBar = false;
          if (cache.length > 0 && cache[cache.length - 1].time === candle.time) {
            cache[cache.length - 1] = candle;
          } else {
            isNewBar = true;
            cache.push(candle);
            if (cache.length > 350) cache.shift();
          }

          pendingTickRef.current = {
            candle,
            isNewBar: isNewBar || Boolean(pendingTickRef.current?.isNewBar),
          };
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
          background: { type: ColorType.Solid, color: theme.bg },
          textColor: theme.textMuted,
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: 10.5,
        },
        grid: {
          vertLines: { color: settings.showGrid ? theme.grid : 'transparent' },
          horzLines: { color: settings.showGrid ? theme.grid : 'transparent' },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: {
            color: 'rgba(148, 163, 184, 0.3)',
            width: 1,
            style: LineStyle.Dashed,
            labelBackgroundColor: theme.crosshairLabelBg,
          },
          horzLine: {
            color: 'rgba(148, 163, 184, 0.3)',
            width: 1,
            style: LineStyle.Dashed,
            labelBackgroundColor: theme.crosshairLabelBg,
          },
        },
        rightPriceScale: {
          borderColor: theme.border,
          scaleMargins: {
            top: 0.1,
            bottom: settings.showVolume ? 0.2 : 0.08,
          },
        },
        timeScale: {
          borderColor: theme.border,
          timeVisible: true,
          secondsVisible: true,
          rightOffset: 14,
          barSpacing: 9,
          minBarSpacing: 3,
        },
      });

      chartRef.current = chart;

      ema9SeriesRef.current = chart.addLineSeries({
        color: '#D97706',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      ema21SeriesRef.current = chart.addLineSeries({
        color: '#0284C7',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      vwapSeriesRef.current = chart.addLineSeries({
        color: '#9333EA',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      bbUpperRef.current = chart.addLineSeries({
        color: 'rgba(148, 163, 184, 0.5)',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      bbMidRef.current = chart.addLineSeries({
        color: 'rgba(148, 163, 184, 0.3)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      bbLowerRef.current = chart.addLineSeries({
        color: 'rgba(148, 163, 184, 0.5)',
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

      const syncCanvas = (width: number, height: number) => {
        sizeRef.current = { width, height };
        rightScaleWidthRef.current = chart.priceScale('right').width() || 68;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.floor(width * dpr);
        const h = Math.floor(height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctxRef.current = canvas.getContext('2d', { alpha: true });
      };

      syncCanvas(el.clientWidth, el.clientHeight);

      const ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (rect && rect.width > 0 && rect.height > 0) {
          chart.applyOptions({ width: rect.width, height: rect.height });
          syncCanvas(rect.width, rect.height);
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

    // 2. Sync Theme, Grid & Scale Options
    useEffect(() => {
      chartRef.current?.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: theme.bg },
          textColor: theme.textMuted,
        },
        grid: {
          vertLines: { color: settings.showGrid ? theme.grid : 'transparent' },
          horzLines: { color: settings.showGrid ? theme.grid : 'transparent' },
        },
        crosshair: {
          vertLine: { labelBackgroundColor: theme.crosshairLabelBg },
          horzLine: { labelBackgroundColor: theme.crosshairLabelBg },
        },
        rightPriceScale: {
          borderColor: theme.border,
          scaleMargins: {
            top: 0.1,
            bottom: settings.showVolume ? 0.2 : 0.08,
          },
        },
        timeScale: {
          borderColor: theme.border,
          secondsVisible: timeframe === '5s' || timeframe === '15s' || timeframe === '30s',
        },
      });
    }, [theme, settings.showGrid, settings.showVolume, timeframe]);

    // 3. Rebuild main & volume series on style / instrument / theme / volume change
    useEffect(() => {
      const chart = chartRef.current;
      if (!chart) return;

      if (lastInstrumentIdRef.current !== instrument.id) {
        lastInstrumentIdRef.current = instrument.id;
        candlesCacheRef.current = [];
        liveRef.current.latestCandle = null;
        liveRef.current.currentPrice = 0;
        targetPriceRef.current = 0;
        smoothPriceRef.current = 0;
        pendingTickRef.current = null;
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
          // Already removed
        }
        mainSeriesRef.current = null;
      }
      if (volSeriesRef.current) {
        try {
          chart.removeSeries(volSeriesRef.current);
        } catch {
          // Already removed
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
          color: theme.textPrimary,
          lineWidth: 2,
          priceFormat,
          lastValueVisible: true,
          priceLineVisible: false,
        });
      } else {
        const hollow = settings.chartStyle === 'hollow';
        mainSeriesRef.current = chart.addCandlestickSeries({
          upColor: hollow ? 'transparent' : theme.up,
          downColor: theme.down,
          borderVisible: true,
          borderUpColor: theme.up,
          borderDownColor: theme.down,
          wickUpColor: theme.up,
          wickDownColor: theme.down,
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
    }, [settings.chartStyle, settings.showVolume, theme, instrument.id, instrument.priceDecimals]);

    // 4. Sync indicator visibility
    useEffect(() => {
      syncIndicators();
    }, [
      settings.indicators.ema9,
      settings.indicators.ema21,
      settings.indicators.vwap,
      settings.indicators.bollinger,
    ]);

    // 5. True Locked-60fps Bresenham Accumulator + Position Entry Overlay
    useEffect(() => {
      let raf = 0;
      let renderedFrames = 0;
      let lastFpsSample = performance.now();
      let lastRafPerf = 0;
      let accumulator = 0;
      const FRAME_STEP_MS = 1000 / 60;

      const draw = (nowPerf: number) => {
        raf = window.requestAnimationFrame(draw);

        if (lastRafPerf === 0) {
          lastRafPerf = nowPerf;
        } else {
          accumulator += Math.min(100, nowPerf - lastRafPerf);
          lastRafPerf = nowPerf;
        }

        if (accumulator < FRAME_STEP_MS - 1.5) return;
        const dtSec = Math.min(0.1, accumulator / 1000);
        accumulator = Math.max(0, accumulator - FRAME_STEP_MS);
        if (accumulator > FRAME_STEP_MS) accumulator = accumulator % FRAME_STEP_MS;

        renderedFrames++;
        if (nowPerf - lastFpsSample >= 500) {
          const measured = Math.min(
            60,
            Math.round((renderedFrames * 1000) / (nowPerf - lastFpsSample))
          );
          if (fpsEl.current) fpsEl.current.textContent = `${measured} FPS`;
          renderedFrames = 0;
          lastFpsSample = nowPerf;
        }

        const chart = chartRef.current;
        const series = mainSeriesRef.current;
        if (!chart || !series) return;

        // 5A. Smooth 60fps price easing & frame-paced Lightweight Charts flush
        const target = targetPriceRef.current;
        let eased = smoothPriceRef.current;
        const pending = pendingTickRef.current;
        let stepped = false;

        if (target > 0) {
          if (eased <= 0) {
            eased = target;
            stepped = true;
          } else {
            const diff = target - eased;
            const eps = Math.pow(10, -liveRef.current.instrument.priceDecimals) * 0.35;
            if (Math.abs(diff) > eps) {
              eased += diff * (1 - Math.exp(-dtSec * 20));
              stepped = true;
            } else if (eased !== target) {
              eased = target;
              stepped = true;
            }
          }
          smoothPriceRef.current = eased;
        }

        if (pending || (stepped && liveRef.current.latestCandle)) {
          const curC = pending ? pending.candle : liveRef.current.latestCandle!;
          const renderClose = eased > 0 ? eased : curC.close;
          const t = liveRef.current.theme;
          try {
            if (liveRef.current.chartStyle === 'line') {
              (series as ISeriesApi<'Line'>).update({
                time: curC.time as UTCTimestamp,
                value: renderClose,
              });
            } else {
              (series as ISeriesApi<'Candlestick'>).update({
                time: curC.time as UTCTimestamp,
                open: curC.open,
                high: Math.max(curC.high, renderClose),
                low: Math.min(curC.low, renderClose),
                close: renderClose,
              });
            }
            if (pending && volSeriesRef.current) {
              volSeriesRef.current.update({
                time: curC.time as UTCTimestamp,
                value: curC.volume,
                color: curC.close >= curC.open ? `${t.up}38` : `${t.down}38`,
              });
            }
          } catch {
            // Ignore transient mismatch during series swap
          }

          if (pending) {
            if (pending.isNewBar || nowPerf - lastIndicatorRecalcRef.current > 450) {
              lastIndicatorRecalcRef.current = nowPerf;
              syncIndicators();
            }
            if (!hoveringRef.current) {
              writeOhlc(pending.candle, liveRef.current.instrument.priceDecimals);
            }
            pendingTickRef.current = null;
          }
        }

        // 5B. Draw Position Entry Line & Live Mark Ray (zero DOM reads)
        const canvas = canvasRef.current;
        const { width, height } = sizeRef.current;
        if (!canvas || width <= 0 || height <= 0) return;

        const ctx = ctxRef.current || canvas.getContext('2d', { alpha: true });
        if (!ctx) return;
        ctxRef.current = ctx;

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        const {
          instrument: inst,
          currentPrice: curPrice,
          latestCandle: lastC,
          position: curPos,
          theme: curTheme,
        } = liveRef.current;

        const displayPrice = eased > 0 ? eased : curPrice;
        const plotW = Math.max(0, width - rightScaleWidthRef.current);
        const plotH = Math.max(0, height - 26);

        ctx.beginPath();
        ctx.rect(0, 0, plotW, plotH);
        ctx.clip();

        const ts = chart.timeScale();
        const lastX = lastC ? ts.timeToCoordinate(lastC.time as UTCTimestamp) : null;
        const curY = displayPrice > 0 ? series.priceToCoordinate(displayPrice) : null;

        // Live horizontal mark hairline + dot
        if (curY !== null && curY >= 0 && curY <= plotH) {
          ctx.save();
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = curTheme.isDark
            ? 'rgba(230, 232, 236, 0.22)'
            : 'rgba(15, 23, 42, 0.22)';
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
            ctx.fillStyle = lastC && lastC.close >= lastC.open ? curTheme.up : curTheme.down;
            ctx.fill();
            ctx.restore();
          }
        }

        // Open Position Entry Line & Live Unrealized P&L Tag
        if (curPos && curPos.qty > 0 && curPos.instrumentId === inst.id) {
          const entryY = series.priceToCoordinate(curPos.avgEntryPrice);
          if (entryY !== null && entryY >= 0 && entryY <= plotH) {
            const pnl = (displayPrice - curPos.avgEntryPrice) * curPos.qty;
            const pnlPct =
              curPos.avgEntryPrice > 0
                ? ((displayPrice - curPos.avgEntryPrice) / curPos.avgEntryPrice) * 100
                : 0;
            const pnlCol = pnl >= 0 ? curTheme.up : curTheme.down;

            if (curY !== null) {
              ctx.save();
              ctx.fillStyle = pnlCol;
              ctx.globalAlpha = 0.055;
              ctx.fillRect(0, Math.min(entryY, curY), plotW, Math.abs(curY - entryY));
              ctx.restore();
            }

            ctx.save();
            ctx.strokeStyle = curTheme.up;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([5, 3]);
            ctx.beginPath();
            ctx.moveTo(0, entryY);
            ctx.lineTo(plotW, entryY);
            ctx.stroke();
            ctx.restore();

            const p1 = `BUY ${fmtQty(curPos.qty, inst.qtyDecimals)} ${inst.base}`;
            const p2 = `${fmtUsd(pnl, true)} (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%)`;

            ctx.save();
            ctx.font = "600 10px 'IBM Plex Mono', monospace";
            const w1 = ctx.measureText(p1).width;
            const w2 = ctx.measureText(p2).width;
            const boxW = w1 + w2 + 26;
            const boxH = 21;
            const boxX = Math.max(8, plotW - boxW - 10);
            const boxTop = Math.max(24, Math.min(plotH - boxH - 8, entryY - boxH / 2));

            ctx.fillStyle = curTheme.panel;
            ctx.fillRect(boxX, boxTop, boxW, boxH);
            ctx.strokeStyle = pnlCol;
            ctx.lineWidth = 1;
            ctx.strokeRect(boxX, boxTop, boxW, boxH);

            ctx.fillStyle = curTheme.up;
            ctx.fillRect(boxX, boxTop, 3, boxH);

            ctx.textBaseline = 'middle';
            const ty = boxTop + boxH / 2 + 0.5;
            ctx.fillStyle = curTheme.textPrimary;
            ctx.fillText(p1, boxX + 9, ty);
            ctx.fillStyle = pnlCol;
            ctx.fillText(p2, boxX + 9 + w1 + 10, ty);
            ctx.restore();
          }
        }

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
      <div
        className="flex-1 flex flex-col min-w-0 min-h-0"
        style={{ backgroundColor: theme.bg }}
      >
        {/* Docked Chart Toolbar */}
        <div
          className="h-8 shrink-0 border-b px-2.5 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar"
          style={{ backgroundColor: theme.panel, borderColor: theme.border }}
        >
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5">
              {TIMEFRAMES.map((tf) => {
                const active = tf === timeframe;
                return (
                  <button
                    key={tf}
                    onClick={() => onTimeframeChange(tf)}
                    className="px-1.5 py-0.5 text-[11px] font-mono font-medium cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.surface : 'transparent',
                      color: active ? theme.textPrimary : theme.textMuted,
                    }}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>

            <span className="h-3.5 w-px" style={{ backgroundColor: theme.border }} />

            <div className="flex items-center gap-0.5">
              <button
                onClick={() => onChangeStyle('candles')}
                title="Candlesticks"
                className="p-1 cursor-pointer"
                style={{
                  backgroundColor: settings.chartStyle === 'candles' ? theme.surface : 'transparent',
                  color: settings.chartStyle === 'candles' ? theme.textPrimary : theme.textMuted,
                }}
              >
                <CandleIcon className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeStyle('hollow')}
                title="Hollow"
                className="p-1 cursor-pointer"
                style={{
                  backgroundColor: settings.chartStyle === 'hollow' ? theme.surface : 'transparent',
                  color: settings.chartStyle === 'hollow' ? theme.textPrimary : theme.textMuted,
                }}
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeStyle('line')}
                title="Line"
                className="p-1 cursor-pointer"
                style={{
                  backgroundColor: settings.chartStyle === 'line' ? theme.surface : 'transparent',
                  color: settings.chartStyle === 'line' ? theme.textPrimary : theme.textMuted,
                }}
              >
                <TrendingUp className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="h-3.5 w-px" style={{ backgroundColor: theme.border }} />

            <div className="flex items-center gap-1 text-[10.5px] font-mono">
              {(
                [
                  ['ema9', 'EMA9', '#D97706'],
                  ['ema21', 'EMA21', '#0284C7'],
                  ['vwap', 'VWAP', '#9333EA'],
                  ['bollinger', 'BB(20)', theme.textPrimary],
                ] as [keyof IndicatorConfig, string, string][]
              ).map(([key, label, col]) => {
                const active = settings.indicators[key];
                return (
                  <button
                    key={key}
                    onClick={() => onToggleIndicator(key)}
                    className="px-1.5 py-0.5 cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.surface : 'transparent',
                      color: active ? col : theme.textMuted,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              ref={fpsEl}
              className="text-[10px] font-mono tabular-nums"
              style={{ color: theme.textMuted }}
            >
              60 FPS
            </span>
            <span className="h-3.5 w-px" style={{ backgroundColor: theme.border }} />
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => zoom(1.22)}
                title="Zoom In"
                className="p-1 cursor-pointer"
                style={{ color: theme.textMuted }}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => zoom(0.82)}
                title="Zoom Out"
                className="p-1 cursor-pointer"
                style={{ color: theme.textMuted }}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={resetView}
                title="Reset View"
                className="p-1 cursor-pointer"
                style={{ color: theme.textMuted }}
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Chart Canvas */}
        <div className="relative flex-1 min-h-0">
          <div
            className="pointer-events-none absolute top-1.5 left-2.5 z-20 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] font-mono tabular-nums"
            style={{ color: theme.textMuted }}
          >
            <span className="font-semibold" style={{ color: theme.textPrimary }}>
              {instrument.symbol}
            </span>
            <span>
              O <span ref={oEl} style={{ color: theme.textPrimary }}>—</span>
            </span>
            <span>
              H <span ref={hEl} style={{ color: theme.up }}>—</span>
            </span>
            <span>
              L <span ref={lEl} style={{ color: theme.down }}>—</span>
            </span>
            <span>
              C <span ref={cEl} style={{ color: theme.textPrimary }} className="font-medium">—</span>
            </span>
            <span ref={pctEl} className="font-medium">
              0.000%
            </span>
            <span>
              V <span ref={volEl} style={{ color: theme.textSecondary }}>—</span>
            </span>
          </div>

          <div ref={plotContainerRef} className="w-full h-full" />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full z-10"
          />
          {isLoading && (
            <div
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
              style={{
                backgroundColor: theme.isDark
                  ? 'rgba(9, 11, 15, 0.7)'
                  : 'rgba(255, 255, 255, 0.7)',
              }}
            >
              <span className="text-[11px] font-mono" style={{ color: theme.textSecondary }}>
                Loading {instrument.symbol}...
              </span>
            </div>
          )}
        </div>
      </div>
    );
  })
);
