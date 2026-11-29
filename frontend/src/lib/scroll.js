import Lenis from "lenis";

// One rAF loop for the page. Components read scroll and write styles directly;
// nothing continuous goes through React state.
export const scroll = { p: 0 }; // hero progress 0..1, shared with the 3D orb
const subs = new Set();

export function startScroll(reduced) {
  const lenis = reduced ? null : new Lenis({ lerp: 0.09, smoothWheel: true });
  let raf = requestAnimationFrame(function loop(t) {
    lenis?.raf(t);
    subs.forEach((fn) => fn(t));
    raf = requestAnimationFrame(loop);
  });
  return () => { cancelAnimationFrame(raf); lenis?.destroy(); };
}
export const onFrame = (fn) => { subs.add(fn); return () => subs.delete(fn); };
