import { useEffect, useRef } from "react";
import * as THREE from "three";
import { clamp, easeOutCubic, lerp, range } from "../lib/math";
import { onFrame, scroll } from "../lib/scroll";

// SPIKE (throwaway until approved): procedural 3D city. Fog density = live AQI.
// Reads aqi.current + scroll.p each frame; nothing goes through React state.
const FOREST = new THREE.Color("#0F4C5C"), CANVAS = new THREE.Color("#F4F7F6"), SUN = new THREE.Color("#FFB703");
const rng = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

function buildCity(mobile) {
  const r = rng(11), K = mobile ? 1.5 : 1, items = [];
  for (let z = 60; z > -720; ) {
    const depth = (60 - z) / 780, step = 10 * K * (1 + depth * 2.2), half = 130 + (60 - z) * 0.7;
    for (let x = -half; x <= half; x += step) {
      if (Math.abs(x) < 14 || r() < 0.16) continue; // keep an avenue clear for the camera
      const px = x + (r() - 0.5) * step * 0.35, pz = z + (r() - 0.5) * step * 0.35;
      const downtown = Math.exp(-((px / (90 + depth * 160)) ** 2) - ((pz + 300) / 220) ** 2);
      const near = (0.1 + 0.9 * clamp((60 - pz) / 360) ** 1.5) * (0.25 + 0.75 * clamp((-pz - 100) / 180)); // low blocks up front, towers on the horizon
      const b = { px, pz, y: 0, w: step * (0.45 + r() * 0.4), d: step * (0.45 + r() * 0.4), tint: r(),
        h: (7 + r() * 24) * (1 + downtown * 3) * (1 + depth * 1.2) * near };
      items.push(b);
      const top = (w, d, h, y) => items.push({ px: b.px, pz: b.pz, w, d, h, y, tint: b.tint });
      if (b.h > 22 && r() < 0.7) top(b.w * 0.62, b.d * 0.62, b.h * 0.22, b.h);                       // setback tier
      if (b.h > 55 && r() < 0.3) top(Math.max(1, step * 0.06), Math.max(1, step * 0.06), b.h * 0.12, b.h * 1.2); // spire
      if (b.h <= 22 && r() < 0.5) top(b.w * 0.25, b.d * 0.25, 3 + r() * 3, b.h);                      // rooftop tank
    }
    z -= step * 0.8;
  }
  return items;
}

// Windows are drawn in the shader from facade coordinates, so they never stretch with building size.
function windowMaterial(glow) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = glow;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aSize;\nvarying float vWY;\nvarying vec3 vF;\nvarying vec3 vN;\nvarying float vSeed;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;\nvF = position * aSize; vF.y += aSize.y * 0.5;\nvN = normal;\nvSeed = aSize.x * 13.1 + aSize.z * 7.7;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vWY;\nvarying vec3 vF;\nvarying vec3 vN;\nvarying float vSeed;\nuniform float uGlow;\nfloat h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.0, 55.0, vWY));
        diffuseColor.rgb *= vN.x > 0.5 ? vec3(1.3, 1.12, 0.8) : (vN.x < -0.5 ? vec3(0.72, 0.8, 0.9) : vec3(1.0));
        if (abs(vN.y) < 0.5) {
          vec2 f = abs(vN.x) > 0.5 ? vec2(vF.z, vF.y) : vec2(vF.x, vF.y);
          vec2 cell = f / vec2(1.4, 1.9), id = floor(cell), fr = fract(cell);
          float win = step(0.28, fr.x) * step(fr.x, 0.72) * step(0.30, fr.y) * step(fr.y, 0.72);
          float on = step(0.7, h21(id + vSeed)) * (1.0 - smoothstep(110.0, 320.0, vFogDepth));
          diffuseColor.rgb *= 1.0 - 0.35 * win;
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.15) * win * on * uGlow;
        }`);
  };
  return m;
}

export default function Horizon3D({ aqi, mobile }) {
  const host = useRef(null), scrim = useRef(null);
  useEffect(() => {
    const el = host.current;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !mobile });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5));
    Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%" });
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(FOREST, 0.006);
    const camera = new THREE.PerspectiveCamera(62, 1, 1, 1400);
    const hemi = new THREE.HemisphereLight(CANVAS, FOREST, 1);
    const sun = new THREE.DirectionalLight(SUN, 1);
    sun.position.set(90, 45, 25);
    scene.add(hemi, sun);

    const glow = { value: 1 };
    const city = buildCity(mobile);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const size = new Float32Array(city.length * 3);
    const mat = windowMaterial(glow);
    const mesh = new THREE.InstancedMesh(geo, mat, city.length);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    city.forEach((b, i) => {
      m4.makeScale(b.w, b.h, b.d).setPosition(b.px, b.y + b.h / 2, b.pz);
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, col.copy(FOREST).lerp(CANVAS, b.tint * 0.16));
      size.set([b.w, b.h, b.d], i * 3);
    });
    geo.setAttribute("aSize", new THREE.InstancedBufferAttribute(size, 3));
    scene.add(mesh);

    const CARS = mobile ? 40 : 90, carGeo = new THREE.BoxGeometry(1.1, 0.7, 3);
    const carMat = new THREE.MeshBasicMaterial({ transparent: true });
    const cars = new THREE.InstancedMesh(carGeo, carMat, CARS);
    const car = Array.from({ length: CARS }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (3 + (i % 3) * 3.2), z: 70 - Math.random() * 640, v: 14 + Math.random() * 16 }));
    car.forEach((c, i) => cars.setColorAt(i, i % 2 ? SUN : CANVAS));
    scene.add(cars);
    const groundMat = new THREE.MeshLambertMaterial({ color: FOREST });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.z = -600;
    scene.add(ground);

    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(el);
    const ptr = { x: 0, tx: 0 };
    const onMove = (e) => { ptr.tx = (e.clientX / innerWidth) * 2 - 1; };
    addEventListener("pointermove", onMove);

    const haze = new THREE.Color(), sky = new THREE.Color();
    let last = 0;
    const off = onFrame((now) => {
      if (!visible) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
      const p = scroll.p, poll = clamp(aqi.current / 250, 0.1, 1), clear = range(p, 0, 0.5), t = range(p, 0.45, 0.8);
      ptr.x += (ptr.tx - ptr.x) * 0.05;
      // Smog thickens the fog; clearing air and the dawn wash thin it and bleach it toward paper.
      haze.copy(FOREST).lerp(CANVAS, clamp(poll * 0.55 * (1 - clear * 0.6) + t)).lerp(SUN, 0.07 * poll * (1 - t));
      scene.fog.color.copy(haze);
      scene.fog.density = lerp(0.0022, 0.0062, poll) * (1 - 0.3 * clear);
      groundMat.color.copy(FOREST).lerp(haze, 0.55 + 0.45 * t);
      glow.value = (1 - range(p, 0.1, 0.5)) * 1.1; // lights are off by the time the daylight text appears
      scrim.current.style.background = `linear-gradient(to top, rgba(${lerp(15, 244, t) | 0},${lerp(76, 247, t) | 0},${lerp(92, 246, t) | 0},.93), transparent)`;
      hemi.color.copy(sky.copy(CANVAS).lerp(FOREST, 0.35 * (1 - t))); hemi.intensity = lerp(0.55, 1.2, t);
      sun.intensity = lerp(2.4, 1.0, t);
      car.forEach((c, i) => {
        c.z += (i % 2 ? -1 : 1) * c.v * dt;                       // one lane away, one lane toward
        if (c.z < -560) c.z = 70; if (c.z > 70) c.z = -560;
        cars.setMatrixAt(i, m4.makeTranslation(c.x, c.z > 25 ? -50 : 0.4, c.z)); // hide cars right at the lens
      });
      cars.instanceMatrix.needsUpdate = true; carMat.opacity = 1 - t;
      const e = easeOutCubic(p), drift = Math.sin(now / 6000) * 9;
      camera.position.set(drift + ptr.x * 10, lerp(18, 26, e), lerp(70, 0, e));
      camera.lookAt(drift * -0.5 + ptr.x * -10, lerp(30, 62, e), camera.position.z - 330);
      renderer.render(scene, camera);
    });

    return () => {
      off(); ro.disconnect(); io.disconnect(); removeEventListener("pointermove", onMove);
      geo.dispose(); mat.dispose(); carGeo.dispose(); carMat.dispose(); cars.dispose(); mesh.dispose(); groundMat.dispose(); ground.geometry.dispose();
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    };
  }, [aqi, mobile]);
  return (
    <>
      <div ref={host} aria-hidden="true" className="pointer-events-none absolute inset-0" />
      <div ref={scrim} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%]" />
    </>
  );
}