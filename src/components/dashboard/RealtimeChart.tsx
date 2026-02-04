"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  CandlestickData,
  IChartApi,
  ISeriesApi,
  Time,
  UTCTimestamp,
} from "lightweight-charts";

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL ?? "";

function isoToUnixSeconds(iso: string): UTCTimestamp {
  return Math.floor(new Date(iso).getTime() / 1000) as UTCTimestamp;
}

export default function RealtimeChart({
  symbol,
  timeframe,
  onWsStatus,
}: {
  symbol: string;
  timeframe: string;
  onWsStatus?: (s: "OFF" | "CONNECTING" | "ON") => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick", Time> | null>(null);

  // Mantener el target actual para filtrar mensajes sin “stale closures”
  const targetRef = useRef({ symbol, timeframe });
  useEffect(() => {
    targetRef.current = { symbol, timeframe };
  }, [symbol, timeframe]);

  // WS refs
  const wsRef = useRef<WebSocket | null>(null);
  const aliveTimerRef = useRef<any>(null);
  const lastDataAtRef = useRef<number>(0);

  const key = useMemo(() => `${symbol}:${timeframe}`, [symbol, timeframe]);

  // 1) Chart (una vez)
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
    chartRef.current = chart;
    candleSeriesRef.current = candles;

    const ro = new ResizeObserver(() => {
      chart.resize(
        containerRef.current!.clientWidth,
        containerRef.current!.clientHeight,
      );
    });

    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
    };
  }, []);

  // 2) Abrir WebSocket una sola vez
  useEffect(() => {
    if (!WS_BASE) return;

    const wsUrl = `${WS_BASE}/market`;
    onWsStatus?.("OFF");

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      onWsStatus?.("CONNECTING");

      // Watchdog: si deja de llegar data, baja a CONNECTING
      if (aliveTimerRef.current) clearInterval(aliveTimerRef.current);
      aliveTimerRef.current = setInterval(() => {
        const last = lastDataAtRef.current;
        if (!last) return;
        const ageMs = Date.now() - last;
        if (ageMs > 3000) onWsStatus?.("CONNECTING");
      }, 1000);

      // Suscribir al target actual al conectar
      const t = targetRef.current;
      candleSeriesRef.current?.setData([]);
      ws.send(
        JSON.stringify({
          type: "subscribe",
          symbol: t.symbol,
          timeframe: t.timeframe,
        }),
      );
    };

    ws.onmessage = (ev) => {
      let msg: any;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }

      if (msg.type !== "candle") return;
      const p = msg.payload;
      if (!p) return;

      const t = targetRef.current;
      if (p.symbol !== t.symbol) return;
      if (p.timeframe !== t.timeframe) return;

      lastDataAtRef.current = Date.now();
      onWsStatus?.("ON");

      const candlePoint: CandlestickData<Time> = {
        time: isoToUnixSeconds(p.ts) as unknown as Time,
        open: p.open,
        high: p.high,
        low: p.low,
        close: p.close,
      };

      candleSeriesRef.current?.update(candlePoint);
    };

    ws.onerror = () => onWsStatus?.("OFF");
    ws.onclose = () => onWsStatus?.("OFF");

    return () => {
      try {
        if (aliveTimerRef.current) clearInterval(aliveTimerRef.current);

        const w = wsRef.current;
        if (w && w.readyState === WebSocket.OPEN) {
          const t = targetRef.current;
          w.send(
            JSON.stringify({
              type: "unsubscribe",
              symbol: t.symbol,
              timeframe: t.timeframe,
            }),
          );
        }
        w?.close();
      } catch {}
      wsRef.current = null;
      aliveTimerRef.current = null;
      lastDataAtRef.current = 0;
    };
  }, [onWsStatus]);

  // 3) Al cambiar symbol/timeframe: limpiar y re-subscribe
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;

    // limpiar chart para que no parezca congelado
    candleSeriesRef.current?.setData([]);
    lastDataAtRef.current = 0;
    onWsStatus?.("CONNECTING");

    const t = targetRef.current;
    const sendSub = () =>
      ws.send(
        JSON.stringify({
          type: "subscribe",
          symbol: t.symbol,
          timeframe: t.timeframe,
        }),
      );

    if (ws.readyState === WebSocket.OPEN) {
      sendSub();
    } else {
      // si aún no está abierto, se enviará en onopen
    }
  }, [key, onWsStatus]);

  return (
    <div className="h-40 rounded-lg border border-neutral-800 bg-neutral-950">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
