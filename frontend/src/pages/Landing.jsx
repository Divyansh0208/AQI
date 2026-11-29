import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Skyline, { LAYER_STYLE } from "../components/Skyline";
import WindField from "../components/WindField";
import CityPicker from "../components/CityPicker";
import { useCity } from "../hooks/useCity";
import { COUNTRIES } from "../lib/cities";
import { hasWebGL, useReducedMotion } from "../lib/motion";
import { clamp, easeOutCubic, lerp, range } from "../lib/math";
import { onFrame, scroll, startScroll } from "../lib/scroll";

const HERO_VH = 280;
const mobile = window.matchMedia("(max-width: 767px)").matches;
const WEBGL = hasWebGL();
const Horizon3D = lazy(() => import("../components/Horizon3D")); // three.js loads only when needed
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

export default function Landing() {
  const reduced = useReducedMotion();
  const { city, mine, air, error, select, locate } = useCity();
  const [country, setCountry] = useState(COUNTRIES[0]);
  const aqi = useRef(80);
  const refs = useRef({ layers: [] }).current;
  const ptr = useRef({ x: 0, tx: 0 }).current;
  const set = (k) => (n) => { refs[k] = n; };

  useEffect(() => { aqi.current = air?.us_aqi ?? 80; }, [air]);
  useEffect(() => startScroll(reduced), [reduced]);
  useEffect(() => {
    const f = (e) => { ptr.tx = (e.clientX / innerWidth) * 2 - 1; };
    addEventListener("pointermove", f);
    return () => removeEventListener("pointermove", f);
  }, [ptr]);

  useEffect(() => onFrame(() => {
    const root = refs.root;
    if (!root) return;
    const r = root.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
    scroll.p = p;
    ptr.x += (ptr.tx - ptr.x) * 0.06;
    const poll = clamp(aqi.current / 250, 0.1, 1), clear = range(p, 0, 0.5), t = range(p, 0.45, 0.8);

    refs.wash.style.opacity = t;
    refs.veil.style.opacity = (1 - range(p, 0, 0.45)) * (0.3 + 0.7 * poll);
    // Sun: smog dims and blurs it; clearing the air lets it rise and brighten.
    const dim = lerp(0.9, 0.35, poll);
    refs.sun.style.opacity = dim + (1 - dim) * clear * 0.85;
    refs.sun.style.filter = `blur(${poll * 16 * (1 - clear)}px)`;
    refs.sun.style.transform = `translate3d(${ptr.x * -14}px,${lerp(22, -8, easeOutCubic(range(p, 0, 0.7)))}vh,0) scale(${lerp(0.9, 1.1, p)})`;
    // Camera push-in: nearer layers grow and drift faster.
    LAYER_STYLE.forEach((L, i) => {
      const el = refs.layers[i];
      if (!el) return;
      const [R, G, B, A] = mix(L.dk, L.lt, t);
      el.style.color = `rgba(${R | 0},${G | 0},${B | 0},${A})`;
      el.style.transform = `translate3d(${ptr.x * (i + 1) * 7}px,0,0) scale(${1 + p * L.k})`;
    });
    refs.a.style.opacity = 1 - range(p, 0.12, 0.38);
    refs.a.style.transform = `translate3d(0,${-p * 14}vh,0)`;
    const b = range(p, 0.6, 0.82);
    refs.b.style.opacity = b;
    refs.b.style.transform = `translate3d(0,${(1 - b) * 6}vh,0)`;
    const [R, G, B] = mix([244, 247, 246], [15, 76, 92], t);
    refs.hud.style.color = `rgb(${R | 0},${G | 0},${B | 0})`;
  }), [refs, ptr]);

  const v = (x, d = 0) => (x == null ? "—" : Number(x).toFixed(d));
  const place = (
    <>
      <div ref={set("a")} className="pointer-events-none absolute inset-x-0 top-[22%] px-6 text-center text-canvas lg:top-[26%] lg:right-auto lg:left-[6vw] lg:max-w-[46vw] lg:px-0 lg:text-left">
        <p className="eyebrow text-canvas/70">Scroll to clear the air</p>
        <h1 className="mt-5 font-serif text-[clamp(2.25rem,6.2vw,5.75rem)] leading-[1.02] tracking-tight">
          Is the air outside<br /><em className="text-canvas/70">safe to breathe?</em>
        </h1>
      </div>
      <div ref={set("b")} className="pointer-events-none absolute inset-x-0 top-[18%] px-6 text-center text-forest lg:top-[20%] lg:right-auto lg:left-[6vw] lg:max-w-[46vw] lg:px-0 lg:text-left" style={{ opacity: 0 }}>
        <p className="eyebrow text-forest/70">{city ? city.name : "Locating"} · live · Open-Meteo</p>
        <p className="mt-3 font-serif text-[clamp(5rem,18vw,13rem)] leading-none tracking-tight" aria-live="polite">{v(air?.us_aqi)}</p>
        <span className="mx-auto mt-3 block h-1.5 w-24 bg-coral lg:mx-0" />
        <p className="mt-4 font-serif text-[clamp(1.25rem,3vw,2rem)]">{error ? <em>{error}</em> : air ? <em>{air.us_category}</em> : "Reading the sky…"}</p>
      </div>
    </>
  );

  return (
    <>
      <section ref={set("root")} aria-label="Live air quality" className="relative" style={{ height: `${HERO_VH}svh` }}>
        <div className="sticky top-0 h-dvh overflow-hidden bg-forest">
          <div ref={set("wash")} className="absolute inset-0 bg-canvas" style={{ opacity: 0 }} />
          <div className="pointer-events-none absolute inset-x-0 bottom-[20vh] flex justify-center lg:justify-end lg:pr-[9vw]" aria-hidden="true">
            <div ref={set("sun")} className="size-[clamp(14rem,36vw,30rem)] rounded-full will-change-transform"
              style={{ background: "radial-gradient(circle, #FFB703 0 54%, rgba(255,183,3,.5) 62%, transparent 72%)" }} />
          </div>
          <WindField aqi={aqi} reduced={reduced} mobile={mobile} />
          {reduced || !WEBGL ? <Skyline layers={refs.layers} /> : (
            <Suspense fallback={<Skyline layers={refs.layers} />}><Horizon3D aqi={aqi} mobile={mobile} /></Suspense>
          )}
          <div ref={set("veil")} aria-hidden="true" className="pointer-events-none absolute inset-0"
            style={{ background: "linear-gradient(to top, rgba(244,247,246,.5), transparent 58%), radial-gradient(60% 50% at 70% 55%, rgba(255,183,3,.16), transparent 70%)" }} />
          {place}
          <div ref={set("hud")} className="pointer-events-none absolute inset-0 text-canvas" style={{ fontFamily: "var(--font-mono)" }}>
            <div className="absolute inset-x-5 top-5 flex items-start justify-between md:inset-x-[3vw]">
              <div>
                <p className="eyebrow">Urban Air</p>
                <p className="mt-2 flex items-center gap-2 text-[0.6875rem] tracking-[0.14em] uppercase">
                  <span className="size-1.5 animate-pulse rounded-full bg-coral" />Live · {city ? city.name : "Locating"} · AQI {v(air?.us_aqi)}
                </p>
              </div>
              <Link to="/auth" className="eyebrow pointer-events-auto underline underline-offset-4">Sign in</Link>
            </div>
            <div className="absolute inset-x-5 bottom-5 flex flex-col gap-3 md:inset-x-[3vw]">
              <p className="flex flex-wrap gap-x-5 gap-y-1 text-[0.6875rem] tracking-[0.14em] uppercase">
                <span>PM2.5 {v(air?.pm2_5, 1)}</span><span>PM10 {v(air?.pm10, 1)}</span>
                <span>NO₂ {v(air?.nitrogen_dioxide, 1)}</span><span>O₃ {v(air?.ozone, 1)}</span><span className="opacity-60">µg/m³</span>
              </p>
              <CityPicker city={city} mine={mine} country={country} onCountry={setCountry} onSelect={select} onLocate={locate} />
            </div>
          </div>
        </div>
      </section>

      {/* Stage 6b adds: who it touches, a day cleaner, streak path, compare. */}
      <section className="flex min-h-[60svh] flex-col items-center justify-center gap-6 px-6 text-center">
        <h2 className="font-serif text-5xl leading-tight">Make it a <em className="underline decoration-coral decoration-4 underline-offset-8">habit.</em></h2>
        <Link to="/auth" className="rounded-full bg-coral px-8 py-3.5 font-medium text-forest">Get started</Link>
      </section>
    </>
  );
}