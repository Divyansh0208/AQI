import { useCallback, useEffect, useState } from "react";
import { API, DEFAULT_CITY } from "../lib/cities";

/** Starts from the visitor's location (Delhi if denied), lets them switch city, polls live air. */
export function useCity() {
  const [city, setCity] = useState(null);
  const [mine, setMine] = useState(null);
  const [air, setAir] = useState(null);
  const [error, setError] = useState("");

  const locate = useCallback(() => {
    if (!navigator.geolocation) { setCity((c) => c || DEFAULT_CITY); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const me = { name: "Your location", lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3) };
        setMine(me); setCity(me);
      },
      () => setCity((c) => c || DEFAULT_CITY),
      { timeout: 6000, maximumAge: 600000 },
    );
  }, []);
  useEffect(locate, [locate]);

  useEffect(() => {
    if (!city) return;
    const ctl = new AbortController();
    const load = async () => {
      try {
        const r = await fetch(`${API}/api/air/current?lat=${city.lat}&lon=${city.lon}`, { signal: ctl.signal });
        if (!r.ok) throw new Error("Live air data unavailable");
        setAir(await r.json()); setError("");
      } catch (e) { if (e.name !== "AbortError") setError(e.message); }
    };
    setAir(null); load();
    const id = setInterval(load, 300000);
    return () => { ctl.abort(); clearInterval(id); };
  }, [city]);

  return { city, mine, air, error, select: setCity, locate };
}
