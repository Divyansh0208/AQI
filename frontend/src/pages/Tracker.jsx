import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";

const day = () => new Date().toLocaleDateString("en-CA");
const fmt = (d) => new Date(`${d}T00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const btn = "rounded-md border border-forest/30 px-3 py-2 text-sm hover:bg-forest/10 disabled:opacity-50";
const bar = "rounded bg-forest/10 motion-safe:animate-pulse";

function Region({ state, onRetry, empty, children }) {
  if (state.status === "loading") return <div className={`${bar} mt-4 h-28`} aria-busy="true" />;
  if (state.status === "error") return <div className="mt-4" role="alert"><p className="text-sm">This did not load. {state.error}</p><button className={`${btn} mt-3`} onClick={onRetry}>Try again</button></div>;
  if (state.status === "empty") return empty;
  return children;
}

export default function Tracker() {
  const [sum, setSum] = useState({ status: "loading" });
  const [hist, setHist] = useState({ status: "loading" });
  const [confirm, setConfirm] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setSum({ status: "loading" }); setHist({ status: "loading" });
    api(`/api/tracker/summary?today=${day()}`).then((d) => setSum({ status: d.total_actions ? "ready" : "empty", data: d })).catch((e) => setSum({ status: "error", error: e.message }));
    api("/api/tracker/history?days=60").then((d) => setHist({ status: d.length ? "ready" : "empty", data: d })).catch((e) => setHist({ status: "error", error: e.message }));
  };
  useEffect(() => { load(); }, []);

  async function remove(id) {
    setNotice("");
    try { await api(`/api/tracker/log/${id}`, { method: "DELETE" }); setConfirm(""); load(); }
    catch (e) { setNotice(e.message); }
  }

  const nothing = (
    <div className="mt-4 rounded-lg border border-forest/15 p-6">
      <p className="font-medium">No actions logged yet.</p>
      <p className="mt-1 text-sm text-forest/80">Tick an action in today’s plan and it will show up here, with your streak.</p>
      <Link to="/app" className="mt-4 inline-block rounded-md bg-coral px-4 py-2.5 text-sm font-medium text-forest hover:opacity-90">Open today’s plan</Link>
    </div>
  );
  const d = sum.data;
  const max = d ? Math.max(1, ...d.last_30_days.map((x) => x.count)) : 1;
  const cats = d ? Object.entries(d.by_category).sort((a, b) => b[1] - a[1]) : [];
  const activeDays = d ? d.last_30_days.filter((x) => x.count > 0).length : 0;

  return (
    <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 md:px-8">
      <h1 className="font-serif text-3xl">Your tracker</h1>

      <section aria-labelledby="totals">
        <h2 id="totals" className="text-xl font-semibold">Totals</h2>
        <Region state={sum} onRetry={load} empty={nothing}>
          {d && (
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-forest/15 py-5 md:grid-cols-5">
              {[["Current streak", `${d.current_streak} d`], ["Best streak", `${d.longest_streak} d`], ["Actions logged", d.total_actions], ["Days active", d.active_days], ["CO₂ saved, estimate", `${d.total_co2_kg_saved_est} kg`]].map(([k, v]) => (
                <div key={k}><dt className="text-sm text-forest/75">{k}</dt><dd className="text-3xl font-semibold tabular-nums">{v}</dd></div>
              ))}
            </dl>
          )}
        </Region>
        {d && <p className="mt-2 text-sm text-forest/75">Average PM2.5 exposure cut per action, estimate: {d.avg_pm25_reduction_pct_est}%. {d.note}</p>}
      </section>

      {sum.status === "ready" && (
        <>
          <section aria-labelledby="days">
            <h2 id="days" className="text-xl font-semibold">Last 30 days</h2>
            <p className="mt-1 text-sm text-forest/80">{activeDays} of 30 days with at least one action. Darker means more actions. Today has a ring.</p>
            <ol className="mt-4 flex flex-wrap gap-1.5" aria-label="Actions per day, oldest first">
              {d.last_30_days.map((x, i) => (
                <li key={x.date} aria-label={`${fmt(x.date)}: ${x.count} ${x.count === 1 ? "action" : "actions"}`} title={`${fmt(x.date)}: ${x.count}`}
                  className={`size-6 rounded-sm bg-forest ${i === 29 ? "ring-2 ring-coral ring-offset-2 ring-offset-canvas" : ""}`}
                  style={{ opacity: x.count ? 0.25 + (0.75 * x.count) / max : 0.08 }} />
              ))}
            </ol>
          </section>

          <section aria-labelledby="types">
            <h2 id="types" className="text-xl font-semibold">By type</h2>
            <table className="mt-3 w-full max-w-md text-sm">
              <caption className="sr-only">Actions logged per type</caption>
              <thead><tr className="border-b border-forest/15 text-left text-forest/75"><th className="py-2 font-normal">Type</th><th className="py-2 text-right font-normal">Actions</th><th className="py-2 text-right font-normal">Share</th></tr></thead>
              <tbody>{cats.map(([k, v]) => (
                <tr key={k} className="border-b border-forest/10"><th scope="row" className="py-2 text-left font-normal capitalize">{k}</th><td className="py-2 text-right tabular-nums">{v}</td><td className="py-2 text-right tabular-nums">{Math.round((v / d.total_actions) * 100)}%</td></tr>
              ))}</tbody>
            </table>
          </section>
        </>
      )}

      <section aria-labelledby="history">
        <h2 id="history" className="text-xl font-semibold">Recent actions</h2>
        {notice && <p role="status" className="mt-2 text-sm font-medium">{notice}</p>}
        <Region state={hist} onRetry={load} empty={<p className="mt-3 text-sm text-forest/80">Nothing in the last 60 days.</p>}>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <caption className="sr-only">Actions logged in the last 60 days</caption>
              <thead><tr className="border-b border-forest/15 text-left text-forest/75"><th className="py-2 pr-3 font-normal">Date</th><th className="py-2 pr-3 font-normal">Action</th><th className="py-2 pr-3 font-normal">Type</th><th className="py-2 pr-3 text-right font-normal">CO₂, est.</th><th className="py-2"><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>{hist.data?.map((r) => (
                <tr key={r.id} className="border-b border-forest/10 align-top">
                  <td className="whitespace-nowrap py-2 pr-3 tabular-nums">{fmt(r.log_date)}</td>
                  <td className="py-2 pr-3">{r.action_label}</td>
                  <td className="py-2 pr-3 capitalize">{r.category ?? "other"}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.est_co2_kg_saved ? `${r.est_co2_kg_saved} kg` : "—"}</td>
                  <td className="py-1 text-right">{confirm === r.id
                    ? <span className="flex justify-end gap-2"><button className={btn} onClick={() => remove(r.id)}>Confirm remove</button><button className={btn} onClick={() => setConfirm("")}>Keep</button></span>
                    : <button className={btn} onClick={() => setConfirm(r.id)}>Remove</button>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Region>
      </section>
    </main>
  );
}