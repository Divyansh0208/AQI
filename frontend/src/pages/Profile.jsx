import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";

const COMMUTE = ["Walk", "Cycle", "Bus or metro", "Two-wheeler", "Car", "Work from home"];
const LIFESTYLE = ["Exercise outdoors", "Cook with gas or wood", "Own an air purifier", "Work from home", "Grow plants indoors"];
const SENS = ["Asthma or breathing issues", "Allergies", "Heart condition", "Pregnancy"];
const AGES = [["infant", "Infant"], ["child", "Child"], ["adult", "Adult"], ["senior", "Senior"]];
const field = "h-10 w-full rounded-md border border-forest/30 bg-transparent px-3 text-sm";
const btn = "rounded-md border border-forest/30 px-3 py-2 text-sm hover:bg-forest/10 disabled:opacity-50";
const primary = "rounded-md bg-coral px-4 py-2.5 text-sm font-medium text-forest hover:opacity-90 disabled:opacity-50";

function Group({ legend, options, value, onChange }) {
  const flip = (o) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <fieldset><legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-2 grid gap-1 sm:grid-cols-2">
        {options.map((o) => <label key={o} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-forest" checked={value.includes(o)} onChange={() => flip(o)} />{o}</label>)}
      </div>
    </fieldset>
  );
}

export default function Profile() {
  const [state, setState] = useState("loading"); // loading | ready | error
  const [err, setErr] = useState("");
  const [f, setF] = useState({ display_name: "", city: "", lat: null, lon: null, commute_mode: "", lifestyle: [], sensitivities: [] });
  const [members, setMembers] = useState([]);
  const [q, setQ] = useState(""); const [res, setRes] = useState([]); const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false); const [saved, setSaved] = useState(false);
  const [m, setM] = useState({ label: "", age_group: "adult" });
  const [confirm, setConfirm] = useState("");
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setSaved(false); };

  useEffect(() => {
    (async () => {
      try {
        const [p, h] = await Promise.all([api("/api/profile"), api("/api/household")]);
        if (p) setF({ display_name: p.display_name ?? "", city: p.city ?? "", lat: p.lat, lon: p.lon, commute_mode: p.commute_mode ?? "", lifestyle: p.lifestyle ?? [], sensitivities: p.sensitivities ?? [] });
        setMembers(h || []); setState("ready");
      } catch (e) { setErr(e.message); setState("error"); }
    })();
  }, []);

  async function search(e) {
    e.preventDefault(); setNote("");
    if (q.trim().length < 2) return;
    try { const r = await api(`/api/air/geocode?q=${encodeURIComponent(q.trim())}`); setRes(r); if (!r.length) setNote("No place found. Try the nearest big city."); }
    catch (x) { setNote(x.message); }
  }
  async function save(e) {
    e.preventDefault(); setSaving(true); setNote("");
    try { await api("/api/profile", { method: "PUT", body: f }); setSaved(true); } catch (x) { setNote(x.message); }
    setSaving(false);
  }
  async function addMember(e) {
    e.preventDefault();
    if (!m.label.trim()) return;
    try { let r = await api("/api/household", { method: "POST", body: { ...m, label: m.label.trim(), sensitivities: [] } }); if (Array.isArray(r)) r = r[0]; setMembers((x) => [...x, r]); setM({ label: "", age_group: "adult" }); }
    catch (x) { setNote(x.message); }
  }
  async function remove(id) {
    try { await api(`/api/household/${id}`, { method: "DELETE" }); setMembers((x) => x.filter((y) => y.id !== id)); setConfirm(""); } catch (x) { setNote(x.message); }
  }

  if (state === "loading") return <main className="mx-auto max-w-2xl px-4 py-8" aria-busy="true"><div className="h-64 rounded-lg bg-forest/10 motion-safe:animate-pulse" /></main>;
  if (state === "error") return <main className="mx-auto max-w-2xl px-4 py-8" role="alert"><p className="font-medium">Your profile did not load.</p><p className="mt-1 text-sm">{err}</p><button className={`${btn} mt-4`} onClick={() => location.reload()}>Try again</button></main>;

  return (
    <main className="mx-auto max-w-2xl space-y-10 px-4 py-8 md:px-8">
      <h1 className="font-serif text-3xl">Your household</h1>
      <form onSubmit={save} className="space-y-6">
        <div>
          <p className="text-sm font-medium">Location</p>
          <p className="mt-1 text-sm text-forest/80">{f.lat != null ? `${f.city} is set.` : "Search for your city. Live air data is read for this spot."}</p>
          <div className="mt-2 flex gap-2">
            <input aria-label="Search for your city" placeholder="City name" value={q} onChange={(e) => setQ(e.target.value)} className={field} />
            <button type="button" onClick={search} className={btn}>Search</button>
          </div>
          {res.length > 0 && <ul className="mt-2 divide-y divide-forest/10 rounded-md border border-forest/15">{res.map((r) => <li key={`${r.lat}${r.lon}`}><button type="button" onClick={() => { set("city", r.name); set("lat", r.lat); set("lon", r.lon); setRes([]); setQ(""); }} className="block min-h-11 w-full px-3 text-left text-sm hover:bg-forest/10">{r.name}, {[r.admin1, r.country].filter(Boolean).join(", ")}</button></li>)}</ul>}
        </div>
        <label className="block text-sm font-medium">Your name, optional<input value={f.display_name} onChange={(e) => set("display_name", e.target.value)} className={`${field} mt-2 font-normal`} /></label>
        <label className="block text-sm font-medium">How you usually get around
          <select value={f.commute_mode} onChange={(e) => set("commute_mode", e.target.value)} className={`${field} mt-2 font-normal`}><option value="">Choose one</option>{COMMUTE.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <Group legend="Your day" options={LIFESTYLE} value={f.lifestyle} onChange={(v) => set("lifestyle", v)} />
        <Group legend="Health sensitivities in the household" options={SENS} value={f.sensitivities} onChange={(v) => set("sensitivities", v)} />
        <div className="flex flex-wrap items-center gap-4">
          <button disabled={saving || f.lat == null} className={primary}>{saving ? "Saving…" : "Save profile"}</button>
          {f.lat == null && <span className="text-sm text-forest/80">Pick a city first.</span>}
          {saved && <span role="status" className="text-sm font-medium">Saved. <Link to="/app" className="underline underline-offset-4">Open today’s plan</Link></span>}
        </div>
        {note && <p role="status" className="text-sm font-medium">{note}</p>}
      </form>

      <section aria-labelledby="members">
        <h2 id="members" className="text-xl font-semibold">People at home</h2>
        <p className="mt-1 text-sm text-forest/80">Age groups shape the advice. Infants and seniors get extra care.</p>
        {members.length === 0 ? <p className="mt-4 text-sm text-forest/80">No one added yet.</p> : (
          <ul className="mt-3 divide-y divide-forest/10 border-y border-forest/15">
            {members.map((x) => (
              <li key={x.id} className="flex min-h-12 items-center justify-between gap-3 py-1 text-sm">
                <span>{x.label}, {AGES.find((a) => a[0] === x.age_group)?.[1].toLowerCase()}</span>
                {confirm === x.id ? <span className="flex gap-2"><button className={btn} onClick={() => remove(x.id)}>Confirm remove</button><button className={btn} onClick={() => setConfirm("")}>Keep</button></span> : <button className={btn} onClick={() => setConfirm(x.id)}>Remove</button>}
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addMember} className="mt-4 flex flex-wrap gap-2">
          <input aria-label="Name or role, for example Grandma" placeholder="Name or role" value={m.label} onChange={(e) => setM({ ...m, label: e.target.value })} className={`${field} min-w-0 flex-1`} />
          <select aria-label="Age group" value={m.age_group} onChange={(e) => setM({ ...m, age_group: e.target.value })} className={`${field} w-32`}>{AGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <button className={btn}>Add person</button>
        </form>
      </section>
    </main>
  );
}
