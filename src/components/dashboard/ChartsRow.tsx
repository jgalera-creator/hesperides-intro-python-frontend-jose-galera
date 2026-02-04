import HistoricalChart from "./HistoricalChart";
import RealtimeChart from "./RealtimeChart";

export default function ChartsRow({
  symbol,
  strategy,
  timeframe,
  minutes,
  showSma,
  onWsStatus,
}: {
  symbol: string;
  strategy: string;
  timeframe: "1m" | "5m" | "1h";
  minutes: number;
  showSma: boolean;
  onWsStatus: (s: "OFF" | "CONNECTING" | "ON") => void;
}) {
  const rtTimeframe = timeframe === "1h" ? "1m" : timeframe;

  return (
    <section className="grid gap-4 md:grid-cols-2">
      <div className="h-56 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
        <div className="text-sm text-neutral-300">
          Real-time (WebSocket ticks → candles)
        </div>
        <div className="mt-3 h-40 rounded-lg border border-neutral-800 bg-neutral-950">
          <RealtimeChart
            symbol={symbol}
            timeframe={rtTimeframe}
            onWsStatus={onWsStatus}
          />
        </div>
      </div>

      <div className="h-56 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
        <div className="text-sm text-neutral-300">Historical chart + SMA</div>
        <div className="mt-3">
          <HistoricalChart
            symbol={symbol}
            strategy={strategy}
            timeframe={timeframe}
            minutes={minutes}
            smaPeriod={showSma ? 20 : 0}
          />
        </div>
      </div>
    </section>
  );
}
