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
    setBusy(true);
    setNote("");
    try {
      const r = await fetch(
        `${API}/api/air/geocode?q=${encodeURIComponent(q.trim())}&country=${country.code}`
      );
      const data = r.ok ? await r.json() : [];
      setRes(data);
      if (!data.length) setNote(`No match in ${country.name}`);
    } catch {
      setRes([]);
      setNote("Search unavailable");
    }
    setBusy(false);
  }

  const pick = (c) => {
    onSelect(c);
    setRes([]);
    setQ("");
    setNote("");
  };

  const chip = (on) =>
    `shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
      on
        ? "border-coral bg-coral text-forest"
        : "border-canvas/20 bg-canvas/[0.06] text-canvas/90 hover:border-canvas/50 hover:bg-canvas/15"
    }`;

  return (
    <div className="relative w-full text-xs text-canvas">
      {res.length > 0 && (
        <ul className="absolute bottom-full left-0 z-30 mb-2 w-80 max-w-full overflow-hidden rounded-xl border border-canvas/20 bg-[#0A252E] text-canvas shadow-xl">
          {res.map((r) => (
            <li key={`${r.lat}${r.lon}`}>
              <button
                type="button"
                onClick={() => pick({ name: r.name, lat: r.lat, lon: r.lon })}
                className="block w-full px-4 py-2.5 text-left hover:bg-canvas/10"
              >
                {r.name}
                <span className="text-canvas/60">
                  {" "}
                  · {[r.admin1, r.country].filter(Boolean).join(", ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={search} className="mb-2.5 flex flex-wrap gap-2 sm:flex-nowrap">
        <select
          value={country.code}
          onChange={(e) => {
            const next = COUNTRIES.find((c) => c.code === e.target.value);
            if (next) {
              onCountry(next);
              if (next.cities?.[0]) onSelect(next.cities[0]);
            }
          }}
          aria-label="Country"
          className="rounded-lg border border-canvas/25 bg-[#0D323E] px-3 py-2 text-xs text-canvas outline-none focus:border-coral [&>option]:bg-[#0A252E] [&>option]:text-canvas"
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search a city in ${country.name}`}
          aria-label="Search a city"
          className="min-w-0 flex-1 rounded-lg border border-canvas/25 bg-[#0D323E]/90 px-3.5 py-2 text-xs text-canvas outline-none placeholder:text-canvas/55 focus:border-coral"
        />

        <button
          type="submit"
          className="shrink-0 whitespace-nowrap rounded-lg bg-coral px-4 py-2 text-xs font-medium text-forest transition-colors hover:bg-coral/90"
        >
          {busy ? "Searching…" : "Search"}
        </button>
      </form>

      {note && (
        <p className="mb-2 text-xs text-coral" role="status">
          {note}
        </p>
      )}

      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
        <button
          type="button"
          onClick={mine ? () => onSelect(mine) : onLocate}
          className={chip(Boolean(mine && city === mine))}
        >
          My location
        </button>
        {country.cities.slice(0, 12).map((c) => (
          <button
            key={c.name}
            type="button"
            onClick={() => pick(c)}
            className={chip(city?.name === c.name)}
          >
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}
