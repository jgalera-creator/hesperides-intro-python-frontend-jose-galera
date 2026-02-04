"use client";

export default function ControlBar({
  symbols,
  symbol,
  setSymbol,
  strategy,
  setStrategy,
  timeframe,
  setTimeframe,
  minutes,
  setMinutes,
  showSma,
  setShowSma,
  wsStatus,
}: {
  symbols: string[];
  symbol: string;
  setSymbol: (v: string) => void;

  strategy: string;
  setStrategy: (v: string) => void;

  timeframe: "1m" | "5m" | "1h";
  setTimeframe: (v: "1m" | "5m" | "1h") => void;

  minutes: number;
  setMinutes: (v: number) => void;

  showSma: boolean;
  setShowSma: (v: boolean) => void;

  wsStatus: "OFF" | "CONNECTING" | "ON";
}) {
  return (
    <section className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <select
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          className="w-56 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm"
        >
          {symbols.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={strategy}
          onChange={(e) => setStrategy(e.target.value)}
          className="w-56 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm"
        >
          <option value="ma_crossover">ma_crossover</option>
          <option value="momentum">momentum</option>
          <option value="bullish_engulfing">bullish_engulfing</option>
        </select>

        <select
          value={timeframe}
          onChange={(e) => setTimeframe(e.target.value as "1m" | "5m" | "1h")}
          className="w-28 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm"
        >
          <option value="1m">1m</option>
          <option value="5m">5m</option>
          <option value="1h">1h</option>
        </select>

        <select
          value={minutes}
          onChange={(e) => setMinutes(Number(e.target.value))}
          className="w-28 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm"
        >
          <option value={60}>60</option>
          <option value={240}>240</option>
          <option value={1440}>1440</option>
        </select>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
          <span
            className={[
              "inline-block h-2 w-2 rounded-full",
              wsStatus === "ON"
                ? "bg-green-500"
                : wsStatus === "CONNECTING"
                  ? "bg-yellow-500"
                  : "bg-red-500",
            ].join(" ")}
          />
          WS: {wsStatus}
        </div>

        <button className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
          Dark
        </button>

        <button
          onClick={() => setShowSma(!showSma)}
          className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm"
        >
          SMA: {showSma ? "ON" : "OFF"}
        </button>
      </div>
    </section>
  );
}
