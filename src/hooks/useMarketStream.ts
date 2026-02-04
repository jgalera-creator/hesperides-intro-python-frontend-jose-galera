"use client";

import { useMemo, useRef, useState } from "react";
import { useWebSocketStream, WsMessage } from "./useWebSocketStream";

export type MarketTick = {
  symbol: string;
  ts: number; // epoch ms
  price: number;
  qty?: number;
};

export type Candle = {
  symbol: string;
  interval: string; // "1m", "5m", etc
  t: number; // open time (ms)
  o: number;
  h: number;
  l: number;
  c: number;
  v?: number;
};

function normalizeTick(msg: WsMessage<any>): MarketTick | null {
  // Acepta varios formatos típicos
  // 1) {type:"tick", payload:{symbol, ts, price, qty}}
  // 2) {symbol, ts, price, qty}
  const p = msg.payload ?? msg;
  if (!p) return null;
  if (!p.symbol) return null;

  const ts = Number(p.ts ?? p.T ?? p.time ?? p.timestamp);
  const price = Number(p.price ?? p.p ?? p.last);
  const qty =
    p.qty != null ? Number(p.qty) : p.q != null ? Number(p.q) : undefined;

  if (!Number.isFinite(ts) || !Number.isFinite(price)) return null;
  return { symbol: String(p.symbol), ts, price, qty };
}

function normalizeCandle(msg: WsMessage<any>): Candle | null {
  // 1) {type:"candle", payload:{symbol, interval, t,o,h,l,c,v}}
  const p = msg.payload ?? msg;
  if (!p) return null;
  const interval = String(p.interval ?? p.i ?? "");
  if (!p.symbol || !interval) return null;

  const t = Number(p.t ?? p.openTime ?? p.T);
  const o = Number(p.o ?? p.open);
  const h = Number(p.h ?? p.high);
  const l = Number(p.l ?? p.low);
  const c = Number(p.c ?? p.close);
  const v = p.v != null ? Number(p.v) : undefined;

  if (![t, o, h, l, c].every(Number.isFinite)) return null;
  return { symbol: String(p.symbol), interval, t, o, h, l, c, v };
}

export function useMarketStream(params: {
  baseWsUrl: string; // ej: ws://localhost:8000/ws
  symbol: string; // "BTCUSDT"
  mode: "ticks" | "candles";
  interval?: string; // "1m"
  enabled?: boolean;
}) {
  const { baseWsUrl, symbol, mode, interval = "1m", enabled = true } = params;

  // ejemplo: ws://.../ws/market (ajústalo a tu backend)
  // si tu backend usa un único ws: ws://.../ws y luego subscribe, esto funciona igual
  const url = useMemo(() => baseWsUrl, [baseWsUrl]);

  const [tick, setTick] = useState<MarketTick | null>(null);
  const [candle, setCandle] = useState<Candle | null>(null);

  const subscribedRef = useRef(false);

  const { status, lastError, send } = useWebSocketStream({
    url,
    enabled,
    onMessage: (msg) => {
      // si tu backend manda también status/ack, ignóralos
      const t = mode === "ticks" ? normalizeTick(msg) : null;
      const c = mode === "candles" ? normalizeCandle(msg) : null;

      if (t && t.symbol === symbol) setTick(t);
      if (c && c.symbol === symbol && c.interval === interval) setCandle(c);
    },
  });

  // Subscribe “lazy”: solo una vez cuando está open
  if (status === "open" && !subscribedRef.current) {
    subscribedRef.current = true;

    // Si tu backend no necesita subscribe, no pasa nada.
    // Si lo necesita, esto es clave.
    send({
      type: "subscribe",
      channels:
        mode === "ticks"
          ? [{ name: "ticks", symbol }]
          : [{ name: "candles", symbol, interval }],
    });
  }

  // reset subscribe flag si cae
  if (
    (status === "reconnecting" || status === "closed" || status === "error") &&
    subscribedRef.current
  ) {
    subscribedRef.current = false;
  }

  return { status, lastError, tick, candle };
}
