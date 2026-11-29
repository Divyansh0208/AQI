import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import AqiStatus from "../components/AqiStatus";
import SuggestionsFeed from "../components/SuggestionsFeed";
import TrackerStreak from "../components/TrackerStreak";

const day = () => new Date().toLocaleDateString("en-CA"); // the visitor's local date
const norm = (r) => (r ? { id: r.id, created_at: r.created_at, summary: r.payload?.summary ?? r.summary, items: r.payload?.items ?? r.items ?? [] } : null);

export default function Dashboard() {
  const [sp, setSp] = useSearchParams();
  const filter = sp.get("category") || "all";
  const [profile, setProfile] = useState(null);
  const [air, setAir] = useState({ status: "loading" });
  const [plan, setPlan] = useState({ status: "loading" });
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState(null);
  const [busy, setBusy] = useState("");
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState("");

  const loadAir = async (p) => {
    setAir({ status: "loading" });
    try { setAir({ status: "ready", data: await api(`/api/air/current?lat=${p.lat}&lon=${p.lon}`) }); }
    catch (e) { setAir({ status: "error", error: e.message }); }
  };
  const loadPlan = async () => {
    setPlan({ status: "loading" });
    try { const r = await api("/api/recommendations/latest"); setPlan(r ? { status: "ready", data: norm(r) } : { status: "empty" }); }
    catch (e) { setPlan({ status: "error", error: e.message }); }
  };
  const loadSummary = () => api(`/api/tracker/summary?today=${day()}`).then(setSummary).catch(() => {});
  const loadAll = async () => {
    try {
      const p = await api("/api/profile");
      setProfile(p);
      if (!p || p.lat == null) { setAir({ status: "needs" }); setPlan({ status: "needs" }); }
      else { loadAir(p); loadPlan(); }
      api(`/api/tracker/today?day=${day()}`).then(setLogs).catch(() => {});
      loadSummary();
    } catch (e) { setAir({ status: "error", error: e.message }); setPlan({ status: "error", error: e.message }); }
  };
  useEffect(() => { loadAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function generate() {
    setGenerating(true); setNotice("");
    try {
      const r = await api("/api/recommendations/generate", { method: "POST" });
      setPlan({ status: "ready", data: norm(r) });
      if (r.air) setAir({ status: "ready", data: r.air });
    } catch (e) { setNotice(e.message); }
    setGenerating(false);
  }

  async function toggle(item) {
    const existing = logs.find((l) => l.action_key === item.key);
    setBusy(item.key); setNotice("");
    try {
      if (existing) {
        await api(`/api/tracker/log/${existing.id}`, { method: "DELETE" });
        setLogs((l) => l.filter((x) => x.id !== existing.id));
      } else {
        let row = await api("/api/tracker/log", { method: "POST", body: {
          action_key: item.key, action_label: item.action, category: item.category,
          est_pm25_reduction_pct: item.est_pm25_reduction_pct, est_co2_kg_saved: item.est_co2_kg_saved,
          rec_id: plan.data?.id, log_date: day() } });
        if (Array.isArray(row)) row = row[0];
        setLogs((l) => [...l, row]);
      }
      loadSummary();
    } catch (e) { setNotice(e.message); }
    setBusy("");
  }

  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:px-8 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <h1 className="sr-only">Today</h1>
      <div className="min-w-0 space-y-6">
        <AqiStatus state={air} city={profile?.city} onRetry={() => profile && loadAir(profile)} />
        <TrackerStreak summary={summary} />
      </div>
      <SuggestionsFeed plan={plan} logs={logs} busy={busy} generating={generating} notice={notice} filter={filter}
        onFilter={(k) => setSp(k === "all" ? {} : { category: k })} onToggle={toggle} onGenerate={generate} onRetry={loadAll} />
    </main>
  );
}
