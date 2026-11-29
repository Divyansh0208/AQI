// Five-ish layers of procedurally drawn city silhouettes (SVG, no assets).
// Far layers read as haze; near layers as dark mass. Landing.jsx colours and moves them per frame.
const rng = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

function skyline(seed, minH, maxH, wMin, wMax, W = 1600, H = 400) {
  const r = rng(seed);
  let x = 0, d = `M0 ${H}`;
  while (x < W) {
    const w = wMin + r() * (wMax - wMin), h = minH + r() * (maxH - minH);
    d += ` V${(H - h).toFixed(0)} H${(x + w).toFixed(0)}`;
    x += w;
  }
  return d + ` V${H} Z`;
}
const SHAPES = [
  skyline(3, 70, 170, 40, 90), skyline(7, 100, 240, 36, 80),
  skyline(11, 130, 310, 30, 70), skyline(19, 60, 190, 50, 120),
];
// [r,g,b,alpha] in the dark (dusk) phase and the light (dawn) phase. Tints of the palette only.
export const LAYER_STYLE = [
  { dk: [244, 247, 246, 0.16], lt: [15, 76, 92, 0.14], k: 0.05 },
  { dk: [244, 247, 246, 0.09], lt: [15, 76, 92, 0.26], k: 0.12 },
  { dk: [0, 0, 0, 0.22], lt: [15, 76, 92, 0.5], k: 0.22 },
  { dk: [0, 0, 0, 0.45], lt: [15, 76, 92, 0.85], k: 0.4 },
];

export default function Skyline({ layers }) {
  return SHAPES.map((d, i) => (
    <svg key={i} ref={(n) => { layers[i] = n; }} aria-hidden="true" viewBox="0 0 1600 400" preserveAspectRatio="none"
      className="pointer-events-none absolute bottom-0 left-[-6%] h-[44vh] w-[112%] will-change-transform md:h-[54vh]" style={{ transformOrigin: "50% 100%" }}>
      <path d={d} fill="currentColor" />
    </svg>
  ));
}
