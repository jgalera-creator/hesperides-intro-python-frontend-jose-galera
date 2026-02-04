function fmtDate(d: string | null) {
  if (!d) return "—";
  const dt = new Date(d);
  return dt.toLocaleString();
}

function pnlClass(x: number) {
  if (x > 0) return "text-emerald-400";
  if (x < 0) return "text-red-400";
  return "text-neutral-300";
}

export default function TradesTable({
  trades,
}: {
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
}) {
  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
      <div className="mb-3 text-sm text-neutral-300">
        Trades (simulated from strategy signals)
      </div>

      <div className="overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-neutral-400">
            <tr className="border-b border-neutral-800">
              <th className="py-2 text-left">Strategy</th>
              <th className="py-2 text-left">Status</th>
              <th className="py-2 text-left">Date opened</th>
              <th className="py-2 text-left">Date closed</th>
              <th className="py-2 text-right">PnL</th>
              <th className="py-2 text-right">RPnL</th>
              <th className="py-2 text-right">UPL</th>
              <th className="py-2 text-right">URPnL</th>
            </tr>
          </thead>

          <tbody>
            {trades.length === 0 ? (
              <tr>
                <td className="py-4 text-neutral-500" colSpan={8}>
                  No trades for this selection
                </td>
              </tr>
            ) : (
              trades.map((t, i) => {
                const isOpen = t.status === "OPEN";

                return (
                  <tr
                    key={i}
                    className={`border-b border-neutral-900 ${
                      isOpen ? "bg-neutral-900/40" : ""
                    }`}
                  >
                    <td className="py-2">{t.strategy}</td>

                    <td className="py-2">
                      <span
                        className={`rounded px-2 py-0.5 text-xs ${
                          isOpen
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>

                    <td className="py-2">{fmtDate(t.date_opened)}</td>
                    <td className="py-2">{fmtDate(t.date_closed)}</td>

                    <td className={`py-2 text-right ${pnlClass(t.pnl)}`}>
                      {t.pnl.toFixed(4)}
                    </td>

                    <td className={`py-2 text-right ${pnlClass(t.rpnl)}`}>
                      {(t.rpnl * 100).toFixed(2)}%
                    </td>

                    <td className={`py-2 text-right ${pnlClass(t.upl)}`}>
                      {t.upl.toFixed(4)}
                    </td>

                    <td className={`py-2 text-right ${pnlClass(t.rpnlu)}`}>
                      {(t.rpnlu * 100).toFixed(2)}%
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
