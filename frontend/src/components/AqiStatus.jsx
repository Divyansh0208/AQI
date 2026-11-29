import { getAqiBand, POLLUTANT_SPECS } from "../lib/aqi";

const bar = "rounded bg-forest/10 motion-safe:animate-pulse";

export default function AqiStatus({ state, onRetry, city }) {
  const { status, data: air, error } = state;
  return (
    <section aria-labelledby="air-now" className="rounded-lg border border-forest/15 p-5">
      <h2 id="air-now" className="text-sm font-medium text-forest/70">Air now{city ? ` in ${city}` : ""}</h2>
      {status === "loading" && (
        <div className="mt-4 space-y-3" aria-busy="true"><div className={`${bar} h-14 w-28`} /><div className={`${bar} h-4 w-40`} /><div className={`${bar} h-24 w-full`} /></div>
      )}
      {status === "needs" && <p className="mt-3 text-sm text-forest/80">Add your location in Profile to see live air quality.</p>}
      {status === "error" && (
        <div className="mt-3 space-y-3" role="alert">
          <p className="text-sm">Live air data did not load. {error}</p>
          <button onClick={onRetry} className="rounded-md border border-forest/30 px-3 py-2 text-sm hover:bg-forest/10">Try again</button>
        </div>
      )}
      {status === "ready" && air && (() => {
        const band = getAqiBand(air.us_aqi);
        return (
          <>
            <p className="mt-3 text-6xl font-semibold tabular-nums leading-none">{air.us_aqi ?? "—"}</p>
            <p className="mt-2 text-lg font-medium">{band.label}</p>
            <p className="mt-1 text-sm text-forest/75">{band.summary}</p>
            <table className="mt-5 w-full text-sm">
              <caption className="sr-only">Pollutant readings against guideline values</caption>
              <thead><tr className="border-b border-forest/15 text-left text-forest/70"><th className="py-2 font-normal">Pollutant</th><th className="py-2 text-right font-normal">Now</th><th className="py-2 text-right font-normal">Guideline</th></tr></thead>
              <tbody>
                {POLLUTANT_SPECS.map((s) => {
                  const v = air[s.key], over = v != null && s.guideline != null && v > s.guideline;
                  return (
                    <tr key={s.key} className="border-b border-forest/10">
                      <th scope="row" className="py-2 text-left font-normal">{s.label}</th>
                      <td className={`py-2 text-right tabular-nums ${over ? "font-semibold" : ""}`}>{v == null ? "—" : Number(v).toFixed(1)}</td>
                      <td className="py-2 text-right tabular-nums text-forest/70">{s.guideline ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-forest/70">Values in µg/m³. Bold means above the guideline. Updated {String(air.time).slice(11, 16)}.</p>
          </>
        );
      })()}
    </section>
  );
}
