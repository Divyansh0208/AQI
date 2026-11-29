import { useEffect, useRef } from "react";
import { clamp, lerp, range } from "../lib/math";
import { onFrame, scroll } from "../lib/scroll";

// Streaks of wind. Heavy air = dense and slow; clean air (and scrolling) = sparse and quick.
export default function WindField({ aqi, reduced, mobile }) {
  const cv = useRef(null);
  useEffect(() => {
    const c = cv.current, ctx = c.getContext("2d");
    const N = mobile ? 90 : 220;
    const pts = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 6 }));
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(c);
    let last = 0, time = 0;
    const off = onFrame((now) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
      const w = c.clientWidth, h = c.clientHeight, p = scroll.p;
      const poll = clamp(aqi.current / 250, 0.1, 1), clear = range(p, 0, 0.6), t = range(p, 0.45, 0.8);
      time += reduced ? 0 : dt;
      const speed = (0.35 + (1 - poll) * 1.4 + clear * 0.8) * 70 * dt;
      const active = Math.floor(N * (1 - 0.55 * clear));
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = `rgba(${lerp(244, 15, t)},${lerp(247, 76, t)},${lerp(246, 92, t)},${0.25 + poll * 0.25})`;
      ctx.lineWidth = 1.1; ctx.lineCap = "round"; ctx.beginPath();
      for (let i = 0; i < active; i++) {
        const q = pts[i], X = q.x * w, Y = q.y * h;
        const vx = speed * (1 + 0.5 * Math.sin(Y * 0.008 + time * 0.4 + q.s)) + 0.0001;
        const vy = speed * 0.3 * Math.sin(X * 0.006 + time * 0.3 + q.s * 3);
        if (!reduced) { q.x += vx / w; q.y += vy / h; if (q.x > 1) { q.x = 0; q.y = Math.random(); } if (q.y < 0 || q.y > 1) q.y = (q.y + 1) % 1; }
        ctx.moveTo(X, Y); ctx.lineTo(X - Math.max(vx, 0.6) * 7, Y - vy * 7);
      }
      ctx.stroke();
    });
    return () => { off(); ro.disconnect(); };
  }, [aqi, reduced, mobile]);
  return <canvas ref={cv} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />;
}
