export default function TrackerStreak({ summary }) {
  const stats = summary && [
    ["Current streak", `${summary.current_streak} d`],
    ["Best streak", `${summary.longest_streak} d`],
    ["Actions logged", summary.total_actions],
    ["CO₂ saved, estimate", `${summary.total_co2_kg_saved_est} kg`],
  ];
  return (
    <section aria-labelledby="streak" className="rounded-lg border border-forest/15 p-5">
      <h2 id="streak" className="text-sm font-medium text-forest/70">Your streak</h2>
      {!stats ? (
        <div className="mt-4 h-20 rounded bg-forest/10 motion-safe:animate-pulse" aria-busy="true" />
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-4">
          {stats.map(([k, v]) => (
            <div key={k}><dt className="text-sm text-forest/70">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>
          ))}
        </dl>
      )}
    </section>
  );
}
