"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type WsStatus =
  | "idle"
  | "connecting"
  | "open"
  | "closed"
  | "error"
  | "reconnecting";

export type WsMessage<T = any> = {
  type?: string;
  payload?: T;
  [k: string]: any;
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function jitter(ms: number, pct = 0.2) {
  const delta = ms * pct;
  return ms + (Math.random() * 2 - 1) * delta;
}

export function useWebSocketStream<T = any>(opts: {
  url: string; // ws://... endpoint
  enabled?: boolean; // para activar/desactivar
  protocols?: string | string[];
  onMessage?: (msg: WsMessage<T>) => void;
  parse?: (raw: MessageEvent) => WsMessage<T> | null;
  pingEveryMs?: number; // heartbeat opcional
  maxBackoffMs?: number; // límite reconexión
}) {
  const {
    url,
    enabled = true,
    protocols,
    onMessage,
    parse,
    pingEveryMs = 25_000,
    maxBackoffMs = 15_000,
  } = opts;

  const [status, setStatus] = useState<WsStatus>("idle");
  const [lastMessageAt, setLastMessageAt] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const stopRef = useRef(false);
  const backoffRef = useRef(500); // empieza suave
  const pingTimerRef = useRef<number | null>(null);

  const canRun = useMemo(() => enabled && !!url, [enabled, url]);

  useEffect(() => {
    stopRef.current = false;

    const defaultParse = (ev: MessageEvent): WsMessage<T> | null => {
      try {
        if (typeof ev.data !== "string")
          return { type: "binary", payload: ev.data as any };
        return JSON.parse(ev.data) as WsMessage<T>;
      } catch {
        return { type: "text", payload: ev.data as any };
      }
    };

    const parseFn = parse ?? defaultParse;

    async function connectLoop() {
      if (!canRun) return;

      while (!stopRef.current) {
        try {
          setStatus((s) => (s === "open" ? s : "connecting"));
          setLastError(null);

          const ws = new WebSocket(url, protocols);
          wsRef.current = ws;

          await new Promise<void>((resolve, reject) => {
            ws.onopen = () => resolve();
            ws.onerror = () => reject(new Error("WebSocket error"));
          });

          setStatus("open");
          backoffRef.current = 500;

          // Heartbeat (si tu backend lo soporta)
          if (pingEveryMs > 0) {
            if (pingTimerRef.current)
              window.clearInterval(pingTimerRef.current);
            pingTimerRef.current = window.setInterval(() => {
              try {
                if (ws.readyState === WebSocket.OPEN)
                  ws.send(JSON.stringify({ type: "ping" }));
              } catch {}
            }, pingEveryMs);
          }

          ws.onmessage = (ev) => {
            const msg = parseFn(ev);
            if (!msg) return;
            setLastMessageAt(Date.now());
            onMessage?.(msg);
          };

          // Espera hasta cierre
          await new Promise<void>((resolve) => {
            ws.onclose = () => resolve();
          });

          if (stopRef.current) break;

          setStatus("reconnecting");
          const wait = Math.min(backoffRef.current, maxBackoffMs);
          await sleep(jitter(wait, 0.25));
          backoffRef.current = Math.min(backoffRef.current * 1.8, maxBackoffMs);
        } catch (e: any) {
          setStatus("error");
          setLastError(e?.message ?? "WS error");
          if (stopRef.current) break;

          setStatus("reconnecting");
          const wait = Math.min(backoffRef.current, maxBackoffMs);
          await sleep(jitter(wait, 0.25));
          backoffRef.current = Math.min(backoffRef.current * 1.8, maxBackoffMs);
        }
      }
    }

    connectLoop();

    return () => {
      stopRef.current = true;

      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;

      try {
        wsRef.current?.close();
      } catch {}

      wsRef.current = null;
      setStatus("closed");
    };
  }, [canRun, url, protocols, onMessage, parse, pingEveryMs, maxBackoffMs]);

  function send(obj: any) {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(typeof obj === "string" ? obj : JSON.stringify(obj));
    return true;
  }

  return { status, lastMessageAt, lastError, send };
}
