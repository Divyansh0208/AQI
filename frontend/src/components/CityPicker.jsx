import { useState } from "react";
import { API, COUNTRIES } from "../lib/cities";

export default function CityPicker({ city, mine, country, onCountry, onSelect, onLocate }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function search(e) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true); setNote("");
    try {
      const r = await fetch(`${API}/api/air/geocode?q=${encodeURIComponent(q.trim())}&country=${country.code}`);
      const data = r.ok ? await r.json() : [];
      setRes(data); if (!data.length) setNote(`No match in ${country.name}`);
    } catch { setRes([]); setNote("Search unavailable"); }
    setBusy(false);
  }
  const pick = (c) => { onSelect(c); setRes([]); setQ(""); setNote(""); };
  const chip = (on) => `shrink-0 rounded-full border px-3 py-1.5 transition ${on ? "border-coral bg-coral text-forest" : "border-current/30 hover:border-current"}`;

  return (
    <div className="pointer-events-auto relative w-full max-w-[min(92vw,46rem)] text-[0.6875rem]">
      {res.length > 0 && (
        <ul className="absolute bottom-full mb-2 w-80 max-w-full overflow-hidden rounded-xl bg-forest text-canvas shadow-xl ring-1 ring-canvas/20">
          {res.map((r) => (
            <li key={`${r.lat}${r.lon}`}>
              <button onClick={() => pick({ name: r.name, lat: r.lat, lon: r.lon })} className="block w-full px-4 py-2.5 text-left hover:bg-canvas/10">
                {r.name}<span className="text-canvas/60"> · {[r.admin1, r.country].filter(Boolean).join(", ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={search} className="mb-2 flex gap-2">
        <select value={country.code} onChange={(e) => onCountry(COUNTRIES.find((c) => c.code === e.target.value))} aria-label="Country"
          className="rounded-full border border-current/30 bg-transparent px-3 py-1.5 outline-none [&>option]:bg-forest [&>option]:text-canvas">
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search a city in ${country.name}`} aria-label="Search a city"
          className="min-w-0 flex-1 rounded-full border border-current/30 bg-transparent px-4 py-1.5 outline-none placeholder:text-current/50 focus:border-current" />
        <button className={chip(false)}>{busy ? "…" : "Go"}</button>
      </form>
      {note && <p className="mb-2 opacity-70" role="status">{note}</p>}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        <button onClick={mine ? () => onSelect(mine) : onLocate} className={chip(!!mine && city === mine)}>◎ My location</button>
        {country.cities.map((c) => <button key={c.name} onClick={() => pick(c)} className={chip(city?.name === c.name)}>{c.name}</button>)}
      </div>
    </div>
  );
}
