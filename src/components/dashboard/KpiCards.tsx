export default function KpiCards({
  kpis,
}: {
  kpis: {
    totalPnl: number;
    realizedPnl: number;
    unrealizedPnl: number;
    nOpen: number;
    nClosed: number;
    winRate: number;
    latencySumAvgMs: number;
    sharpe: number;
maxDd: number;

  };
}) {
  const fmt = (x: number) =>
    Number.isFinite(x) ? x.toFixed(4) : "—";

  const pnlColor = (x: number) =>
    x > 0 ? "text-emerald-400" : x < 0 ? "text-red-400" : "text-neutral-200";

  const items = [
    {
      label: "Total PnL",
      value: fmt(kpis.totalPnl),
      className: pnlColor(kpis.totalPnl),
    },
    {
      label: "Realized PnL",
      value: fmt(kpis.realizedPnl),
      className: pnlColor(kpis.realizedPnl),
    },
    {
      label: "Unrealized PnL",
      value: fmt(kpis.unrealizedPnl),
      className: pnlColor(kpis.unrealizedPnl),
    },
    {
      label: "Trades (O / C)",
      value: `${kpis.nOpen} / ${kpis.nClosed}`,
      className: "text-neutral-200",
    },
    {
        label: "Sharpe (per-trade)",
        value: Number.isFinite(kpis.sharpe) ? kpis.sharpe.toFixed(2) : "—",
        className: "text-neutral-200",
        },
        {
        label: "Max Drawdown",
        value: Number.isFinite(kpis.maxDd) ? kpis.maxDd.toFixed(4) : "—",
        className: "text-neutral-200",
        },

  ];

  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-3">

      {items.map((it) => (
        <div
          key={it.label}
          className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4"
        >
          <div className="text-xs text-neutral-400">{it.label}</div>
          <div className={`mt-1 text-lg font-semibold ${it.className}`}>
            {it.value}
          </div>
        </div>
      ))}
    </section>
  );
}
