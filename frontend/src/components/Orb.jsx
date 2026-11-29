import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { scroll } from "../lib/scroll";
import { clamp, lerp, range } from "../lib/math";

const VERT = /* glsl */ `
uniform float uTime, uAmp, uSize; attribute float aSeed; varying float vH, vD;
void main(){
  vec3 p = normalize(position);
  float n = sin(p.x*3.+uTime)*sin(p.y*3.+uTime*1.3)*sin(p.z*3.+uTime*.7);
  p *= 1. + n*uAmp + (aSeed-.5)*uAmp*.5;
  vH = .5 + n*.5;
  vec4 mv = modelViewMatrix * vec4(p*1.6, 1.);
  vD = clamp((-mv.z - 2.4) / 3.2, 0., 1.);
  gl_PointSize = uSize * (3. / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
uniform float uLight, uPoll; varying float vH, vD;
void main(){
  float d = length(gl_PointCoord - .5);
  if (d > .5) discard;
  vec3 canvas = vec3(.973,.980,.976), forest = vec3(.106,.263,.196), coral = vec3(1.,.353,.212);
  vec3 c = mix(mix(canvas, forest, uLight), coral, smoothstep(.35,.9,vH) * uPoll);
  gl_FragColor = vec4(c, smoothstep(.5,.15,d) * mix(.85, .18, vD));
}`;

function Points({ aqi, reduced, count, base }) {
  const grp = useRef();
  const { geo, u } = useMemo(() => {
    const pos = new Float32Array(count * 3), seed = new Float32Array(count);
    const g = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2, r = Math.sqrt(1 - y * y), t = g * i;
      pos.set([Math.cos(t) * r, y, Math.sin(t) * r], i * 3);
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return { geo, u: { uTime: { value: 0 }, uAmp: { value: 0.2 }, uSize: { value: 30 }, uLight: { value: 0 }, uPoll: { value: 0.4 } } };
  }, [count]);

  useFrame((s, dt) => {
    const p = scroll.p;
    const target = clamp(aqi.current / 250, 0.08, 1);
    u.uPoll.value += (target - u.uPoll.value) * Math.min(1, dt * 2);
    u.uAmp.value = lerp(0.06 + u.uPoll.value * 0.32, 0.1, p);
    u.uLight.value = range(p, 0.5, 0.75);
    u.uSize.value = base * s.gl.getPixelRatio();
    if (!reduced) { u.uTime.value += dt * 0.5; grp.current.rotation.y += dt * 0.08; }
    const g = grp.current, k = Math.min(1, dt * 3);
    g.rotation.x += (s.pointer.y * -0.35 - g.rotation.x) * k;
    const wide = s.size.width / s.size.height > 1.2; // desktop: orb sits right, text left
    const x0 = wide ? 1.7 : 0, y0 = wide ? 0 : 1.1, s0 = wide ? 0.95 : 0.66;
    g.position.x += (x0 * lerp(1, 0.75, p) + s.pointer.x * 0.2 - g.position.x) * k;
    g.position.y = y0 - p * 0.3;
    g.scale.setScalar(lerp(s0, s0 * 0.88, p));
  });

  return (
    <group ref={grp}>
      <points geometry={geo}>
        <shaderMaterial vertexShader={VERT} fragmentShader={FRAG} uniforms={u} transparent depthWrite={false} />
      </points>
    </group>
  );
}

export default function Orb({ aqi, reduced, mobile }) {
  return (
    <Canvas
      className="!absolute inset-0"
      dpr={[1, mobile ? 1.25 : 1.75]}
      camera={{ position: [0, 0, 5.4], fov: 45 }}
      gl={{ alpha: true, antialias: false, powerPreference: "high-performance" }}
      aria-hidden="true"
    >
      <Points aqi={aqi} reduced={reduced} count={mobile ? 6000 : 16000} base={mobile ? 8 : 9} />
    </Canvas>
  );
}