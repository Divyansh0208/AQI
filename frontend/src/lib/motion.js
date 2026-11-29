import { useEffect, useState } from "react";

const Q = "(prefers-reduced-motion: reduce)";
export function useReducedMotion() {
  const [r, setR] = useState(() => window.matchMedia(Q).matches);
  useEffect(() => {
    const mq = window.matchMedia(Q);
    const f = () => setR(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return r;
}
export function hasWebGL() {
  try { return !!document.createElement("canvas").getContext("webgl"); } catch { return false; }
}
