export default function MetricsTable({ timings }: { timings: Record<string, { count: number; avg_ms: number; p95_ms: number }> }) {
  const rows = Object.entries(timings);

  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
      <div className="mb-3 text-sm text-neutral-300">Strategy latency metrics</div>

      <div className="overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-neutral-400">
            <tr className="border-b border-neutral-800">
              <th className="py-2 text-left">Key</th>
              <th className="py-2 text-right">Count</th>
              <th className="py-2 text-right">Avg (ms)</th>
              <th className="py-2 text-right">P95 (ms)</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td className="py-3 text-neutral-500" colSpan={4}>No metrics yet</td></tr>
            ) : (
              rows.map(([k, v]) => (
                <tr key={k} className="border-b border-neutral-900">
                  <td className="py-2">{k}</td>
                  <td className="py-2 text-right">{v.count}</td>
                  <td className="py-2 text-right">{v.avg_ms.toFixed(4)}</td>
                  <td className="py-2 text-right">{v.p95_ms.toFixed(4)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
