"use client";

import { useEffect, useMemo, useState } from "react";

import { apiGet } from "@/lib/api";
import KpiCards from "./KpiCards";
import ControlBar from "./ControlBar";
import ChartsRow from "./ChartsRow";
import MetricsTable from "./MetricsTable";
import TradesTable from "./TradesTable";

const UNIVERSE_10 = [
  "BTCUSDT",
  "ETHUSDT",
  "BNBUSDT",
  "SOLUSDT",
  "XRPUSDT",
  "ADAUSDT",
  "DOGEUSDT",
  "AVAXUSDT",
  "LINKUSDT",
  "MATICUSDT",
] as const;

type MetricsResp = {
  timings: Record<string, { count: number; avg_ms: number; p95_ms: number }>;
};

type ReadyResp = {
  ready: boolean;
  candles_count: number;
  expected: number;
  coverage: number;
};

type TradesResp = {
  symbol: string;
  strategy: string;
  timeframe: string;
  minutes: number;
  trades: Array<{
    strategy: string;
    status: "OPEN" | "CLOSED";
    date_opened: string;
    date_closed: string | null;
    pnl: number;
    rpnl: number;
    upl: number;
    rpnlu: number;
  }>;
};

export default function Dashboard() {
  const [symbol, setSymbol] = useState<string>(UNIVERSE_10[0]);
  const [strategy, setStrategy] = useState<string>("ma_crossover");
  const [timeframe, setTimeframe] = useState<"1m" | "5m" | "1h">("1m");
  const [minutes, setMinutes] = useState<number>(240);

  const [ready, setReady] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [readyInfo, setReadyInfo] = useState<ReadyResp | null>(null);

  const [metrics, setMetrics] = useState<MetricsResp | null>(null);
  const [trades, setTrades] = useState<TradesResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showSma, setShowSma] = useState(true);

  const [wsStatus, setWsStatus] = useState<"OFF" | "CONNECTING" | "ON">("OFF");

  const symbols = [...UNIVERSE_10];

  const kpis = useMemo(() => {
    const t = trades?.trades ?? [];

    const closed = t.filter((x) => x.status === "CLOSED");
    const open = t.filter((x) => x.status === "OPEN");

    const realizedPnl = closed.reduce((acc, x) => acc + x.pnl, 0);
    const unrealizedPnl = open.reduce((acc, x) => acc + x.upl, 0);
    const totalPnl = realizedPnl + unrealizedPnl;

    const nClosed = closed.length;
    const nOpen = open.length;

    const wins = closed.filter((x) => x.pnl > 0).length;
    const winRate = nClosed > 0 ? (wins / nClosed) * 100 : 0;

    const latencySumAvgMs = metrics?.timings
      ? Object.values(metrics.timings).reduce((a, m) => a + m.avg_ms, 0)
      : 0;

    const closedRpnls = closed.map((x) => x.rpnl);
    const sharpe = sharpePerTrade(closedRpnls);

    const closedPnlsOrdered = [...closed]
      .sort(
        (a, b) =>
          new Date(a.date_closed ?? a.date_opened).getTime() -
          new Date(b.date_closed ?? b.date_opened).getTime(),
      )
      .map((x) => x.pnl);

    const maxDd = maxDrawdownFromPnl(closedPnlsOrdered);

    return {
      totalPnl,
      realizedPnl,
      unrealizedPnl,
      nOpen,
      nClosed,
      winRate,
      latencySumAvgMs,
      sharpe,
      maxDd,
    };
  }, [trades, metrics]);

  const showKpis = !loading && ready;

  async function refresh(): Promise<boolean> {
    setError(null);
    setLoading(true);

    try {
      const r = await apiGet<ReadyResp>(
        `/data/ready?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&minutes=${minutes}`,
      );

      setReady(r.ready);
      setReadyInfo(r);

      if (!r.ready) {
        setTrades(null);
        setLoading(false);
        return false;
      }

      const [m, t] = await Promise.all([
        apiGet<MetricsResp>(`/metrics`),
        apiGet<TradesResp>(
          `/trades/simulated?symbol=${encodeURIComponent(symbol)}&strategy=${encodeURIComponent(
            strategy,
          )}&timeframe=${timeframe}&minutes=${minutes}`,
        ),
      ]);

      setMetrics(m);
      setTrades(t);
      return true;
    } catch (e: any) {
      setError(e.message ?? "Error");
      return false;
    } finally {
      setLoading(false);
    }
  }

  function mean(xs: number[]) {
    if (xs.length === 0) return 0;
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  }

  function stdev(xs: number[]) {
    if (xs.length < 2) return 0;
    const m = mean(xs);
    const v = xs.reduce((acc, x) => acc + (x - m) ** 2, 0) / (xs.length - 1);
    return Math.sqrt(v);
  }

  function sharpePerTrade(rpnls: number[]) {
    const s = stdev(rpnls);
    if (s === 0) return 0;
    return (mean(rpnls) / s) * Math.sqrt(rpnls.length);
  }

  function maxDrawdownFromPnl(pnls: number[]) {
    let equity = 0;
    let peak = 0;
    let maxDd = 0;

    for (const p of pnls) {
      equity += p;
      if (equity > peak) peak = equity;
      const dd = peak - equity;
      if (dd > maxDd) maxDd = dd;
    }
    return maxDd;
  }

  useEffect(() => {
    let cancelled = false;
    let timer: any = null;

    const run = async () => {
      const ok = await refresh();
      if (cancelled) return;

      // Si no está listo, reintenta cada 2s
      if (!ok) {
        timer = setTimeout(run, 2000);
      }
    };

    run();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, strategy, timeframe, minutes]);

  useEffect(() => {
    setWsStatus("CONNECTING");
  }, [symbol, timeframe]);

  const fmt = (x: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(x);

  const fmtPct = (x: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(x);

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 p-6">
      <div className="mx-auto max-w-6xl space-y-6 rounded-2xl border border-neutral-800 p-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">Quant Crypto Dashboard</h1>
          <p className="text-sm text-neutral-400">
            REST conectado. Próximo: WebSocket ticks + velas en tiempo real.
          </p>
        </header>

        {showKpis ? (
          <KpiCards kpis={kpis} />
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div className="h-[84px] rounded-xl border border-neutral-800 bg-neutral-950/60 animate-pulse" />
            <div className="h-[84px] rounded-xl border border-neutral-800 bg-neutral-950/60 animate-pulse" />
            <div className="h-[84px] rounded-xl border border-neutral-800 bg-neutral-950/60 animate-pulse" />
          </div>
        )}

        <div className="text-xs text-neutral-400 flex gap-6">
          <span>Win rate (closed): {fmtPct(kpis.winRate)}%</span>
          <span>Latency (avg sum): {fmt(kpis.latencySumAvgMs)} ms</span>
        </div>

        <ControlBar
          symbols={symbols}
          symbol={symbol}
          setSymbol={setSymbol}
          strategy={strategy}
          setStrategy={setStrategy}
          timeframe={timeframe}
          setTimeframe={setTimeframe}
          minutes={minutes}
          setMinutes={setMinutes}
          showSma={showSma}
          setShowSma={setShowSma}
          wsStatus={wsStatus}
        />

        {loading ? (
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 text-sm text-neutral-400">
            Loading data…
          </div>
        ) : !ready ? (
          <div className="rounded-xl border border-amber-800 bg-amber-950/30 p-4 text-sm text-amber-200">
            Data not ready for <b>{symbol}</b> ({timeframe}, last {minutes}m).{" "}
            {readyInfo
              ? `Candles: ${readyInfo.candles_count}/${readyInfo.expected} (coverage ${(
                  readyInfo.coverage * 100
                ).toFixed(0)}%)`
              : null}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-red-900 bg-red-950/30 p-4 text-red-200">
            {error}
          </div>
        ) : null}

        {loading || !ready ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="h-[420px] rounded-xl border border-neutral-800 bg-neutral-950/60 animate-pulse" />
            <div className="h-[420px] rounded-xl border border-neutral-800 bg-neutral-950/60 animate-pulse" />
          </div>
        ) : (
          <ChartsRow
            symbol={symbol}
            strategy={strategy}
            timeframe={timeframe}
            minutes={minutes}
            showSma={showSma}
            onWsStatus={setWsStatus}
          />
        )}

        <MetricsTable timings={metrics?.timings ?? {}} />

        {loading || !ready ? (
          <div className="h-[220px] rounded-xl border border-neutral-800 bg-neutral-950/60 animate-pulse" />
        ) : (
          <TradesTable trades={trades?.trades ?? []} />
        )}
      </div>
    </main>
  );
}
