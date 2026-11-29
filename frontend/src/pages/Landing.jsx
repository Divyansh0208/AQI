import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import Skyline, { LAYER_STYLE } from "../components/Skyline";
import WindField from "../components/WindField";
import CityPicker from "../components/CityPicker";
import GoogleMap3DExplorer from "../components/GoogleMap3DExplorer";
import { useCity } from "../hooks/useCity";
import { getAqiBand, getAqiGuidance, POLLUTANT_SPECS } from "../lib/aqi";
import { COUNTRIES } from "../lib/cities";
import { hasWebGL, useReducedMotion } from "../lib/motion";
import { clamp, lerp, range } from "../lib/math";
import { onFrame, scroll, startScroll } from "../lib/scroll";

const HERO_VH = 220;
const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
const WEBGL = hasWebGL();
const Horizon3D = lazy(() => import("../components/Horizon3D"));
const AqiOrb3D = lazy(() => import("../components/AqiOrb3D"));
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

const HORIZON_CAMERAS = [
  { id: "boulevard", label: "Boulevard" },
  { id: "skyline", label: "Skyline" },
  { id: "aerial", label: "Aerial" },
];

export default function Landing() {
  const { session } = useAuth();
  const home = session ? "/app" : "/auth";
  const reduced = useReducedMotion();
  const { city, mine, air, error, select, locate } = useCity();
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [cameraPreset, setCameraPreset] = useState("boulevard");
  const [dockOpen, setDockOpen] = useState(true);
  const [activePollutant, setActivePollutant] = useState(null);

  const aqiRef = useRef(80);
  const refs = useRef({ layers: [] }).current;
  const ptr = useRef({ x: 0, tx: 0 }).current;
  const setRef = (k) => (n) => {
    refs[k] = n;
  };

  useEffect(() => {
    aqiRef.current = air?.us_aqi ?? 80;
  }, [air]);

  useEffect(() => startScroll(reduced), [reduced]);

  useEffect(() => {
    const onMove = (e) => {
      ptr.tx = (e.clientX / window.innerWidth) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [ptr]);

  useEffect(
    () =>
      onFrame(() => {
        const root = refs.root;
        if (!root) return;
        const r = root.getBoundingClientRect();
        const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
        scroll.p = p;
        ptr.x += (ptr.tx - ptr.x) * 0.06;

        const t = range(p, 0.45, 0.85);
        if (refs.wash) refs.wash.style.opacity = String(t * 0.52);

        LAYER_STYLE.forEach((L, i) => {
          const el = refs.layers[i];
          if (!el) return;
          const [R, G, B, A] = mix(L.dk, L.lt, t);
          el.style.color = `rgba(${R | 0},${G | 0},${B | 0},${A})`;
          el.style.transform = `translate3d(${ptr.x * (i + 1) * 7}px,0,0) scale(${1 + p * L.k})`;
        });

        if (refs.introCopy) {
          refs.introCopy.style.opacity = String(1 - range(p, 0.14, 0.42));
          refs.introCopy.style.transform = `translate3d(0,${-p * 12}vh,0)`;
        }
        if (refs.aqiStage) {
          const b = range(p, 0.48, 0.76);
          refs.aqiStage.style.opacity = String(b);
          refs.aqiStage.style.transform = `translate3d(0,${(1 - b) * 5}vh,0)`;
        }
      }),
    [refs, ptr]
  );

  const fmt = (x, d = 0) => (x == null ? "—" : Number(x).toFixed(d));
  const band = getAqiBand(air?.us_aqi);
  const guidance = getAqiGuidance(air?.us_aqi);
  const focusedSpec = POLLUTANT_SPECS.find((s) => s.key === activePollutant) || POLLUTANT_SPECS[0];

  return (
    <div className="min-h-screen bg-canvas text-forest">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-canvas/10 bg-[#08222B]/90 text-canvas">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-5 py-3.5 md:px-8">
          <a
            href="#horizon-3d"
            className="shrink-0 whitespace-nowrap font-serif text-lg font-medium tracking-tight text-canvas"
          >
            Urban Air
          </a>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium text-canvas/80 md:flex"
          >
            <a
              href="#horizon-3d"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-canvas"
            >
              3D Horizon
            </a>
            <a
              href="#map-3d"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-canvas"
            >
              3D Map
            </a>
            <a
              href="#atmosphere"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-canvas"
            >
              Atmosphere
            </a>
            <a
              href="#guidance"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-canvas"
            >
              Guidance
            </a>
          </nav>

          <div className="flex shrink-0 items-center">
            <Link
              to={home}
              className="shrink-0 whitespace-nowrap rounded-lg bg-coral px-4 py-2 text-xs font-semibold text-forest transition-colors hover:bg-coral/90"
            >
              {session ? "Open dashboard" : "Sign in"}
            </Link>
          </div>
        </div>
      </header>

      {/* Section 1: Photorealistic PBR 3D Cityscape & Atmospheric Scroll Hero */}
      <section
        id="horizon-3d"
        ref={setRef("root")}
        aria-label="Live 3D urban air quality horizon"
        className="relative"
        style={{ height: `${HERO_VH}svh` }}
      >
        <div className="sticky top-0 h-dvh overflow-hidden bg-[#0B2D38]">
          {reduced || !WEBGL ? (
            <Skyline layers={refs.layers} />
          ) : (
            <Suspense fallback={<Skyline layers={refs.layers} />}>
              <Horizon3D aqi={aqiRef} mobile={mobile} cameraPreset={cameraPreset} />
            </Suspense>
          )}

          <div
            ref={setRef("wash")}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-canvas"
            style={{ opacity: 0 }}
          />
          <WindField aqi={aqiRef} reduced={reduced} mobile={mobile} />

          {/* Contrast scrim strictly over top/left text edge, leaving 3D center unobstructed */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(108deg, rgba(5,20,26,0.86) 0%, rgba(5,20,26,0.58) 38%, rgba(5,20,26,0.14) 64%, transparent 82%)",
            }}
          />

          {/* Stage A: Opening Headline + Live Unboxed Telemetry */}
          <div
            ref={setRef("introCopy")}
            className="pointer-events-none absolute inset-x-5 top-24 max-w-xl text-canvas md:left-10 md:top-28"
          >
            <p className="font-mono text-xs tracking-[0.14em] text-canvas/90 tabular-nums">
              <span>{city ? city.name : "Locating"}</span>
              <span className="mx-2 opacity-50">·</span>
              <span>AQI {fmt(air?.us_aqi)}</span>
              <span className="mx-2 opacity-50">·</span>
              <span>{error ? error : air ? air.us_category : "Reading sky"}</span>
            </p>
            <h1 className="mt-4 font-serif text-[clamp(2.4rem,5.4vw,4.75rem)] leading-[1.03] tracking-tight text-canvas [text-wrap:balance]">
              Is the air outside <em className="text-coral">safe to breathe?</em>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-canvas/90 md:text-base">
              Real-time atmospheric rendering driven by live Open-Meteo pollutant readings and
              photorealistic Google Maps 3D city views.
            </p>
            <div className="pointer-events-auto mt-6 flex flex-wrap items-center gap-3">
              <a
                href="#map-3d"
                className="whitespace-nowrap rounded-lg bg-coral px-5 py-2.5 text-sm font-semibold text-forest transition-colors hover:bg-coral/90"
              >
                Explore 3D City Map
              </a>
              <a
                href="#atmosphere"
                className="whitespace-nowrap rounded-lg border border-canvas/35 bg-[#08222B]/80 px-4 py-2.5 text-sm font-medium text-canvas transition-colors hover:border-canvas/60 hover:bg-[#08222B]/95"
              >
                Inspect 3D Pollutants
              </a>
            </div>
          </div>

          {/* Stage B: Scrolled Full AQI Focus Readout */}
          <div
            ref={setRef("aqiStage")}
            className="pointer-events-none absolute inset-x-5 top-24 max-w-lg text-canvas md:left-10 md:top-28"
            style={{ opacity: 0 }}
          >
            <p className="font-mono text-xs tracking-[0.16em] text-canvas/80 uppercase">
              {city ? city.name : "Locating"} · Live US AQI · Open-Meteo
            </p>
            <p
              className="mt-2 font-serif text-[clamp(4.5rem,13vw,9.5rem)] leading-none tracking-tight tabular-nums text-canvas"
              aria-live="polite"
            >
              {fmt(air?.us_aqi)}
            </p>
            <span
              className="mt-3 block h-1 w-20"
              style={{ backgroundColor: band.accentHex }}
              aria-hidden="true"
            />
            <p className="mt-4 font-serif text-2xl text-canvas md:text-3xl">
              {error ? <em>{error}</em> : air ? <em>{air.us_category}</em> : "Reading sky…"}
            </p>
            <p className="mt-2 max-w-md text-sm text-canvas/80">{band.summary}</p>
          </div>

          {/* Collapsible Bottom Control Dock (zero viewport occlusion) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex flex-col items-center px-4">
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              aria-expanded={dockOpen}
              className="pointer-events-auto mb-1.5 rounded-t-lg border border-b-0 border-canvas/20 bg-[#08222B]/92 px-3.5 py-1 font-mono text-[11px] font-medium text-canvas/90 transition-colors hover:bg-[#0D323E]"
            >
              {dockOpen ? "▾ Hide Controls" : "▴ Show City & 3D Camera Controls"}
            </button>

            {dockOpen && (
              <div className="pointer-events-auto w-full max-w-[960px] rounded-2xl border border-canvas/20 bg-[#08222B]/92 p-3.5 shadow-2xl">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-canvas/10 pb-2.5 font-mono text-[11px] tabular-nums text-canvas/85">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>PM2.5 {fmt(air?.pm2_5, 1)}</span>
                    <span>PM10 {fmt(air?.pm10, 1)}</span>
                    <span>NO₂ {fmt(air?.nitrogen_dioxide, 1)}</span>
                    <span>O₃ {fmt(air?.ozone, 1)}</span>
                    <span className="opacity-60">µg/m³</span>
                  </div>

                  <div className="flex items-center gap-1" role="group" aria-label="3D camera angle">
                    <span className="mr-1.5 text-canvas/55">Camera</span>
                    {HORIZON_CAMERAS.map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setCameraPreset(cam.id)}
                        className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          cameraPreset === cam.id
                            ? "bg-coral text-forest"
                            : "bg-canvas/[0.08] text-canvas/80 hover:bg-canvas/15"
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>
                </div>

                <CityPicker
                  city={city}
                  mine={mine}
                  country={country}
                  onCountry={setCountry}
                  onSelect={select}
                  onLocate={locate}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Google Maps Platform Photorealistic 3D City & AQI Heatmap */}
      <GoogleMap3DExplorer
        city={city}
        air={air}
        country={country}
        onSelectCity={select}
      />

      {/* Section 3: Interactive 3D Atmospheric Specimen Orb & Live Pollutant Telemetry */}
      <section
        id="atmosphere"
        aria-label="3D atmospheric pollutant breakdown"
        className="border-y border-forest/10 bg-[#0B2A34] text-canvas"
      >
        <div className="mx-auto grid max-w-[1380px] items-stretch gap-10 px-5 py-20 md:px-8 lg:grid-cols-[1.05fr_1fr]">
          <div className="flex flex-col justify-between rounded-2xl border border-canvas/12 bg-[#071D24] p-6">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <p className="font-mono text-xs tracking-[0.16em] text-canvas/60 uppercase">
                  3D Atmospheric Specimen
                </p>
                <h2 className="mt-2 font-serif text-3xl text-canvas">
                  {city ? city.name : "Live City"} · AQI{" "}
                  <span className="tabular-nums text-coral">{fmt(air?.us_aqi)}</span>
                </h2>
              </div>
              <p className="font-mono text-xs text-canvas/65">Drag to orbit</p>
            </div>

            <div className="my-4 h-[360px] w-full md:h-[420px]">
              {!reduced && WEBGL ? (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-sm text-canvas/65">
                      Initializing 3D specimen…
                    </div>
                  }
                >
                  <AqiOrb3D air={air} activePollutant={activePollutant} />
                </Suspense>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-canvas/10 text-sm text-canvas/70">
                  3D atmospheric specimen paused (reduced motion active)
                </div>
              )}
            </div>

            <div className="border-t border-canvas/10 pt-4 text-sm text-canvas/80">
              <span className="font-semibold text-coral">{focusedSpec.label}</span>
              <span className="mx-2 opacity-40">·</span>
              <span>{focusedSpec.name}:</span>{" "}
              <span className="text-canvas/75">{focusedSpec.detail}</span>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-8">
            <div>
              <p className="font-mono text-xs tracking-[0.16em] text-canvas/60 uppercase">
                Live Pollutant Spectrum
              </p>
              <h2 className="mt-2 font-serif text-[clamp(1.85rem,3.4vw,2.85rem)] leading-tight text-canvas [text-wrap:balance]">
                Six gases and particulates shaping today’s sky.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-canvas/75">
                Select any pollutant row below to isolate its 3D orbital shell in the specimen
                instrument. Readings update live from Open-Meteo air quality stations.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {POLLUTANT_SPECS.map((spec) => {
                const rawVal = air?.[spec.key];
                const numVal = rawVal == null ? null : Number(rawVal);
                const pct = numVal == null ? 0 : clamp((numVal / spec.maxScale) * 100, 3, 100);
                const isSelected = activePollutant === spec.key;

                return (
                  <button
                    key={spec.key}
                    type="button"
                    onClick={() =>
                      setActivePollutant((cur) => (cur === spec.key ? null : spec.key))
                    }
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      isSelected
                        ? "border-coral bg-canvas/10"
                        : "border-canvas/12 bg-canvas/[0.04] hover:border-canvas/30 hover:bg-canvas/[0.07]"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-canvas/80">
                        {spec.label}
                      </span>
                      <span className="font-mono text-[11px] text-canvas/55">
                        WHO ≤ {spec.guideline}
                      </span>
                    </div>
                    <p className="mt-2 font-serif text-3xl tabular-nums text-canvas">
                      {numVal == null ? "—" : numVal.toFixed(1)}{" "}
                      <span className="font-mono text-xs text-canvas/60">{spec.unit}</span>
                    </p>
                    <p className="mt-1 text-xs text-canvas/65">{spec.name}</p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-canvas/15">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: spec.color }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-canvas/12 pt-5 font-mono text-xs tabular-nums text-canvas/75">
              <span>European AQI: {fmt(air?.european_aqi)}</span>
              <span>US AQI: {fmt(air?.us_aqi)}</span>
              <span>Status: {air?.us_category || band.label}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Live Health & Outdoor Guidance */}
      <section
        id="guidance"
        aria-label="Live health and outdoor guidance"
        className="mx-auto max-w-[1380px] px-5 py-20 md:px-8"
      >
        <div className="flex flex-col justify-between gap-6 border-b border-forest/15 pb-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-xs tracking-[0.16em] text-forest/60 uppercase">
              Daily Action Plan · {city ? city.name : "Your City"}
            </p>
            <h2 className="mt-3 font-serif text-[clamp(2rem,3.8vw,3.1rem)] leading-tight text-forest [text-wrap:balance]">
              Practical precautions matched to today’s {band.shortLabel.toLowerCase()} index.
            </h2>
          </div>
          <Link
            to={home}
            className="shrink-0 self-start whitespace-nowrap rounded-lg bg-forest px-6 py-3 text-sm font-medium text-canvas transition-colors hover:bg-forest/90 lg:self-auto"
          >
            {session ? "Open your plan" : "Personalize for your household"}
          </Link>
        </div>

        <div className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {guidance.map((item, idx) => (
            <article key={item.title} className="space-y-3 border-t border-forest/15 pt-5">
              <p className="font-mono text-xs text-forest/60">
                0{idx + 1}. {item.status}
              </p>
              <h3 className="font-serif text-xl text-forest">{item.title}</h3>
              <p className="text-sm leading-relaxed text-forest/80">{item.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="border-t border-forest/10 px-5 py-8 text-xs text-forest/65 md:px-8">
        <div className="mx-auto flex max-w-[1380px] flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <p>Urban Air Quality Assistant · Live atmospheric telemetry via Open-Meteo & Google Maps Platform</p>
          <p>
            <Link to={home} className="underline underline-offset-4 hover:text-forest">
              Household Dashboard
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}