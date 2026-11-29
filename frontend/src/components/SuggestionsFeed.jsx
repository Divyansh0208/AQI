import { Link } from "react-router-dom";

const CATS = [["all", "All"], ["routine", "Routine"], ["indoor", "Indoor"], ["travel", "Travel"], ["diet", "Diet"]];
const primary = "rounded-md bg-coral px-4 py-2.5 text-sm font-medium text-forest transition-opacity duration-[120ms] hover:opacity-90 disabled:opacity-50";

function Check({ on }) {
  return (
    <span aria-hidden="true" className={`flex size-6 items-center justify-center rounded border-2 border-forest transition-colors duration-[120ms] ${on ? "bg-coral" : ""}`}>
      {on && <svg viewBox="0 0 16 16" className="size-4"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>}
    </span>
  );
}

export default function SuggestionsFeed({ plan, logs, busy, generating, notice, filter, onFilter, onToggle, onGenerate, onRetry }) {
  const items = plan.data?.items ?? [];
  const shown = filter === "all" ? items : items.filter((i) => i.category === filter);
  const done = items.filter((i) => logs.some((l) => l.action_key === i.key)).length;
  const stale = plan.data && String(plan.data.created_at).slice(0, 10) < new Date().toLocaleDateString("en-CA");

  return (
    <section aria-labelledby="plan" className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="plan" className="text-xl font-semibold">Today’s plan</h2>
          {plan.status === "ready" && <p className="mt-1 max-w-prose text-sm text-forest/80">{plan.data.summary}</p>}
        </div>
        {(plan.status === "ready" || plan.status === "empty") && (
          <button onClick={onGenerate} disabled={generating} className={primary}>{generating ? "Making plan…" : plan.status === "empty" ? "Make today’s plan" : "Refresh plan"}</button>
        )}
      </div>
      {notice && <p role="status" className="mt-3 text-sm font-medium">{notice}</p>}

      {plan.status === "loading" && (
        <ol className="mt-5 divide-y divide-forest/10" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="py-4"><div className="h-5 w-2/3 rounded bg-forest/10 motion-safe:animate-pulse" /><div className="mt-3 h-4 w-full rounded bg-forest/10 motion-safe:animate-pulse" /></li>)}</ol>
      )}
      {plan.status === "needs" && (
        <div className="mt-5 rounded-lg border border-forest/15 p-6"><p className="font-medium">Your plan needs a location.</p><p className="mt-1 text-sm text-forest/80">Add where you live and who is in your household. Then the plan fits your air and your family.</p><Link to="/app/profile" className={`${primary} mt-4 inline-block`}>Set up your profile</Link></div>
      )}
      {plan.status === "empty" && !generating && (
        <div className="mt-5 rounded-lg border border-forest/15 p-6"><p className="font-medium">No plan yet.</p><p className="mt-1 text-sm text-forest/80">One tap builds actions for today’s live air and your household, each with its health and environmental effect.</p></div>
      )}
      {plan.status === "error" && (
        <div className="mt-5 rounded-lg border border-forest/15 p-6" role="alert"><p className="font-medium">Your plan did not load.</p><p className="mt-1 text-sm text-forest/80">{plan.error}</p><button onClick={onRetry} className="mt-4 rounded-md border border-forest/30 px-3 py-2 text-sm hover:bg-forest/10">Try again</button></div>
      )}

      {plan.status === "ready" && (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Filter by type" className="flex flex-wrap gap-1">
              {CATS.map(([k, l]) => <button key={k} aria-pressed={filter === k} onClick={() => onFilter(k)} className={`rounded-md px-3 py-1.5 text-sm transition-colors duration-[120ms] ${filter === k ? "bg-forest text-canvas" : "hover:bg-forest/10"}`}>{l}</button>)}
            </div>
            <p className="text-sm tabular-nums text-forest/80">{done} of {items.length} done</p>
          </div>
          {stale && <p className="mt-3 text-sm text-forest/80">This plan is from {String(plan.data.created_at).slice(0, 10)}. Refresh it for today’s air.</p>}
          <ol className="mt-2 divide-y divide-forest/10 border-y border-forest/15">
            {shown.length === 0 && <li className="py-6 text-sm text-forest/80">Nothing in this type today.</li>}
            {shown.map((it) => {
              const on = logs.some((l) => l.action_key === it.key);
              return (
                <li key={it.key} className="flex gap-1 py-2">
                  <button role="checkbox" aria-checked={on} disabled={busy === it.key} onClick={() => onToggle(it)} aria-label={`Mark done: ${it.action}`} className="flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-forest/10 disabled:opacity-50"><Check on={on} /></button>
                  <div className="min-w-0 py-2">
                    <p className={`font-medium ${on ? "text-forest/70 line-through decoration-forest/40" : ""}`}>{it.action}</p>
                    <p className="mt-1 text-sm text-forest/85"><span className="font-medium">Health </span>{it.health_impact}</p>
                    <p className="mt-0.5 text-sm text-forest/85"><span className="font-medium">Environment </span>{it.env_impact}</p>
                    {(it.est_pm25_reduction_pct > 0 || it.est_co2_kg_saved > 0) && (
                      <p className="mt-1 text-xs text-forest/70">Estimate: {it.est_pm25_reduction_pct > 0 && `about ${Math.round(it.est_pm25_reduction_pct)}% less PM2.5 exposure`}{it.est_pm25_reduction_pct > 0 && it.est_co2_kg_saved > 0 && ", "}{it.est_co2_kg_saved > 0 && `${it.est_co2_kg_saved} kg CO₂ saved`}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
