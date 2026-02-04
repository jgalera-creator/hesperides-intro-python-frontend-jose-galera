"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  CandlestickData,
  LineData,
  IChartApi,
  ISeriesApi,
  Time,
  createSeriesMarkers,
} from "lightweight-charts";

import { UTCTimestamp } from "lightweight-charts";

import { apiGet } from "@/lib/api";

type CandleResp = {
  symbol: string;
  timeframe: string;
  minutes: number;
  candles: Array<{
    ts: string; // ISO
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }>;
};

type SignalsResp = {
  symbol: string;
  strategy: string;
  timeframe: string;
  minutes: number;
  signals: Array<{ ts: string; side: "LONG" | "FLAT"; strength: number }>;
};

function isoToUnixSeconds(iso: string): number {
  return Math.floor(new Date(iso).getTime() / 1000);
}

function sma(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL ?? "";

type WsCandleMsg = { type: "candle"; payload: any } | any;

function parseWsCandle(msg: WsCandleMsg) {
  const p = msg?.payload ?? msg;
  if (!p) return null;

  const symbol = p.symbol ?? p.s;
  const timeframe = p.timeframe ?? p.tf ?? p.interval ?? p.i;

  const tsIso = p.ts ?? p.timestamp ?? p.time ?? p.T;
  if (!symbol || !timeframe || !tsIso) return null;

  const ts =
    typeof tsIso === "string" ? tsIso : new Date(Number(tsIso)).toISOString();

  const open = Number(p.open ?? p.o);
  const high = Number(p.high ?? p.h);
  const low = Number(p.low ?? p.l);
  const close = Number(p.close ?? p.c);

  if (![open, high, low, close].every(Number.isFinite)) return null;

  return {
    symbol: String(symbol),
    timeframe: String(timeframe),
    ts,
    open,
    high,
    low,
    close,
  };
}

export default function HistoricalChart({
  symbol,
  strategy,
  timeframe,
  minutes,
  smaPeriod = 20,
}: {
  symbol: string;
  strategy: string;
  timeframe: string;
  minutes: number;
  smaPeriod?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // markers almacenados para re-aplicar tras setData()
  const markersRef = useRef<any[]>([]);
  // API de markers (v4/v5 lightweight-charts)
  const markersApiRef = useRef<any>(null);

  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick", Time> | null>(null);
  const smaSeriesRef = useRef<ISeriesApi<"Line", Time> | null>(null);

  // refs para realtime
  const lastTimeRef = useRef<number | null>(null);

  // Para SMA incremental
  const smaWindowRef = useRef<number[]>([]);
  const smaSumRef = useRef<number>(0);
  const lastSmaTimeRef = useRef<number | null>(null);

  const key = useMemo(
    () => `${symbol}:${timeframe}:${minutes}:${smaPeriod}`,
    [symbol, timeframe, minutes, smaPeriod],
  );

  // 1) Crear chart + series (una sola vez)
  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      autoSize: true,
      layout: { background: { color: "transparent" }, textColor: "#d4d4d4" },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.06)" },
        horzLines: { color: "rgba(255,255,255,0.06)" },
      },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.12)" as any },
      timeScale: {
        borderColor: "rgba(255,255,255,0.12)" as any,
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candles = chart.addSeries(CandlestickSeries, {});
    // ✅ markers API (NO es candleSeries.setMarkers)
    markersApiRef.current = createSeriesMarkers(candles);

    const smaLine = chart.addSeries(LineSeries, { lineWidth: 2 });

    chartRef.current = chart;
    candleSeriesRef.current = candles;
    smaSeriesRef.current = smaLine;

    const ro = new ResizeObserver(() => {
      const el = containerRef.current;
      if (!el) return;
      chart.resize(el.clientWidth, el.clientHeight);
    });

    if (containerRef.current) ro.observe(containerRef.current);

    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      smaSeriesRef.current = null;
      markersApiRef.current = null;
    };
  }, []);

  // 2) Cargar histórico cuando cambie selección
  useEffect(() => {
    let cancelled = false;

    async function load() {
      let resp: CandleResp | null = null;

      try {
        resp = await apiGet<CandleResp>(
          `/candles?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(
            timeframe,
          )}&minutes=${minutes}&force=1`,
        );
      } catch (e) {
        console.error("Historical candles fetch failed:", e);
        resp = null;
      }

      if (cancelled) return;

      const rawCandles = resp?.candles ?? [];
      if (!Array.isArray(rawCandles) || rawCandles.length === 0) {
        // no rompas UI si no hay datos
        candleSeriesRef.current?.setData([]);
        smaSeriesRef.current?.setData([]);
        lastTimeRef.current = null;
        smaWindowRef.current = [];
        smaSumRef.current = 0;
        lastSmaTimeRef.current = null;
        return;
      }

      const candleData: CandlestickData<Time>[] = rawCandles.map((c) => ({
        time: isoToUnixSeconds(c.ts) as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));

      candleSeriesRef.current?.setData(candleData);
      chartRef.current?.timeScale().scrollToRealTime();

      // re-aplica markers tras setData (si ya estaban cargados)
      if (markersRef.current.length) {
        markersApiRef.current?.setMarkers(markersRef.current);
      }

      // reset refs realtime basadas en histórico
      lastTimeRef.current = candleData.length
        ? (candleData[candleData.length - 1].time as number)
        : null;

      // SMA desde histórico
      smaWindowRef.current = [];
      smaSumRef.current = 0;
      lastSmaTimeRef.current = null;

      if (smaPeriod > 0) {
        const closes = rawCandles.map((c) => c.close);
        const smaVals = sma(closes, smaPeriod);

        const lineData: LineData<Time>[] = rawCandles
          .map((c, i) => {
            const v = smaVals[i];
            if (v === null) return null;
            return { time: isoToUnixSeconds(c.ts) as Time, value: v };
          })
          .filter((x): x is LineData<Time> => x !== null);

        smaSeriesRef.current?.setData(lineData);

        const tail = closes.slice(-smaPeriod);
        smaWindowRef.current = tail;
        smaSumRef.current = tail.reduce((a, b) => a + b, 0);

        if (lineData.length) {
          lastSmaTimeRef.current = lineData[lineData.length - 1].time as number;
        }
      } else {
        smaSeriesRef.current?.setData([]);
      }
    }

    load().catch(console.error);

    return () => {
      cancelled = true;
    };
  }, [key, symbol, timeframe, minutes, smaPeriod]);

  // 4) Cargar señales y pintar markers
  useEffect(() => {
    let cancelled = false;

    async function loadSignals() {
      let resp: SignalsResp | null = null;

      try {
        resp = await apiGet<SignalsResp>(
          `/trades/signals?symbol=${encodeURIComponent(symbol)}&strategy=${encodeURIComponent(
            strategy,
          )}&timeframe=${encodeURIComponent(timeframe)}&minutes=${minutes}`,
        );
      } catch (e) {
        console.error("Signals fetch failed:", e);
        resp = null;
      }

      if (cancelled) return;

      const signals = resp?.signals ?? [];
      if (!Array.isArray(signals) || signals.length === 0) {
        markersRef.current = [];
        markersApiRef.current?.setMarkers([]);
        return;
      }

      const markers = signals.map((s) => {
        const isEntry = s.side === "LONG";
        return {
          time: isoToUnixSeconds(s.ts) as any,
          position: isEntry ? "belowBar" : "aboveBar",
          shape: isEntry ? "arrowUp" : "arrowDown",
          text: isEntry ? "ENTRY" : "EXIT",
        };
      });

      markersRef.current = markers;
      markersApiRef.current?.setMarkers(markers);
    }

    loadSignals().catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [symbol, strategy, timeframe, minutes]);

  return (
    <div className="h-40 rounded-lg border border-neutral-800 bg-neutral-950">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
