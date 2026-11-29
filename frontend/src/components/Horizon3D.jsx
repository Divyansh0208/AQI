import { useEffect, useRef } from "react";
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { clamp, easeOutCubic, lerp } from "../lib/math";
import { computeAtmosphereParams } from "../lib/aqi";
import { scroll } from "../lib/scroll";
import { detectSoftwareGl, scheduleAfterDraw } from "../lib/webgl";

const FOREST = new THREE.Color("#0F4C5C");
const CANVAS = new THREE.Color("#F4F7F6");
const SMOG_TINT = new THREE.Color("#B8894B");
const WARM_SUN = new THREE.Color("#FFCB6B");
const COOL_SKY = new THREE.Color("#A8D5E2");

const CAMERA_PRESETS = {
  boulevard: { y0: 14, y1: 24, z0: 78, z1: 8, lookY0: 26, lookY1: 48, lookDist: 310, fov: 56 },
  skyline: { y0: 44, y1: 60, z0: 112, z1: 46, lookY0: 26, lookY1: 34, lookDist: 350, fov: 48 },
  aerial: { y0: 96, y1: 118, z0: 138, z1: 68, lookY0: 12, lookY1: 24, lookDist: 340, fov: 46 },
};

const rng = (seed) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

function createFacadeTextures(maxAniso) {
  const w = 256;
  const h = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext("2d");

  // Architectural limestone/steel spandrel base
  ctx.fillStyle = "#5B6F77";
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = "#CCCCCC";
  bctx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#C8C8C8";
  rctx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 20;
  const cw = w / cols;
  const ch = h / rows;
  const r = rng(42);

  for (let row = 0; row < rows; row++) {
    // Horizontal concrete floor slab
    ctx.fillStyle = "#485961";
    ctx.fillRect(0, row * ch, w, 4);
    bctx.fillStyle = "#FFFFFF";
    bctx.fillRect(0, row * ch, w, 4);
    rctx.fillStyle = "#E6E6E6";
    rctx.fillRect(0, row * ch, w, 4);

    for (let col = 0; col < cols; col++) {
      const wx = col * cw + 3;
      const wy = row * ch + 5;
      const ww = cw - 6;
      const wh = ch - 8;

      const shade = 0.72 + r() * 0.25;
      const grd = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grd.addColorStop(0, `rgb(${Math.round(62 * shade)}, ${Math.round(98 * shade)}, ${Math.round(112 * shade)})`);
      grd.addColorStop(1, `rgb(${Math.round(36 * shade)}, ${Math.round(60 * shade)}, ${Math.round(70 * shade)})`);
      ctx.fillStyle = grd;
      ctx.fillRect(wx, wy, ww, wh);

      // Recessed glass in bump + low roughness for realistic sky reflection
      bctx.fillStyle = "#3A3A3A";
      bctx.fillRect(wx, wy, ww, wh);
      rctx.fillStyle = "#2E2E2E";
      rctx.fillRect(wx, wy, ww, wh);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  return { map, bumpMap, roughnessMap };
}

function createRoadTexture(maxAniso) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#1E2B31";
  ctx.fillRect(0, 0, 256, 512);

  // Fine asphalt grain
  const r = rng(99);
  for (let i = 0; i < 4500; i++) {
    const v = 24 + Math.floor(r() * 24);
    ctx.fillStyle = `rgb(${v},${v + 8},${v + 12})`;
    ctx.fillRect(r() * 256, r() * 512, 2, 2);
  }

  // Curb gutters
  ctx.fillStyle = "#3A4E57";
  ctx.fillRect(0, 0, 10, 512);
  ctx.fillRect(246, 0, 10, 512);

  // Double amber center divider
  ctx.fillStyle = "#D49B2A";
  ctx.fillRect(123, 0, 3, 512);
  ctx.fillRect(130, 0, 3, 512);

  // Dashed lane lines
  ctx.fillStyle = "rgba(232, 240, 242, 0.72)";
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(64, y, 3, 28);
    ctx.fillRect(189, y, 3, 28);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.anisotropy = maxAniso;
  return tex;
}

function createParticleTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,0.92)");
  g.addColorStop(0.45, "rgba(255,245,220,0.42)");
  g.addColorStop(1, "rgba(255,245,220,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Composite 6-part architectural landmark tower (podium, fluted core, glass crown, penthouse, spire, beacon). */
function createHeroTower(x, z, scaleH, glassMat, stoneMat, metalMat, beaconMat) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // 1. Stone architectural podium
  const podium = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 16), stoneMat);
  podium.position.y = 5;
  podium.castShadow = true;
  podium.receiveShadow = true;
  group.add(podium);

  // 2. Main curtain-wall shaft
  const shaftH = 52 * scaleH;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(12.2, shaftH, 12.2), glassMat);
  shaft.position.y = 10 + shaftH / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  // 3. Structural corner pilasters (brushed steel)
  const pilasterGeo = new THREE.BoxGeometry(1.1, shaftH + 2, 1.1);
  for (const sx of [-6.0, 6.0]) {
    for (const sz of [-6.0, 6.0]) {
      const p = new THREE.Mesh(pilasterGeo, metalMat);
      p.position.set(sx, 10 + shaftH / 2, sz);
      group.add(p);
    }
  }

  // 4. Setback upper crown
  const crownH = 16 * scaleH;
  const crown = new THREE.Mesh(new THREE.BoxGeometry(8.8, crownH, 8.8), glassMat);
  crown.position.y = 10 + shaftH + crownH / 2;
  crown.castShadow = true;
  group.add(crown);

  // 5. Mechanical roof cap + tapering antenna spire
  const cap = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 5.2), stoneMat);
  cap.position.y = 10 + shaftH + crownH + 1.6;
  group.add(cap);

  const spireH = 14 * scaleH;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.45, spireH, 10), metalMat);
  spire.position.y = 10 + shaftH + crownH + 3.2 + spireH / 2;
  group.add(spire);

  // 6. Aviation warning beacon
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), beaconMat);
  beacon.position.y = 10 + shaftH + crownH + 3.2 + spireH + 0.3;
  group.add(beacon);

  return group;
}

function buildCity(mobile) {
  const r = rng(17);
  const K = mobile ? 1.55 : 1.05;
  const items = [];
  for (let z = 54; z > -640; ) {
    const depth = (54 - z) / 700;
    const step = 11 * K * (1 + depth * 2.0);
    const half = 135 + (54 - z) * 0.68;
    for (let x = -half; x <= half; x += step) {
      if (Math.abs(x) < 17 || r() < 0.16) continue;
      // Leave clearance for hero landmark towers
      if (Math.abs(Math.abs(x) - 29) < 12 && z < -60 && z > -240) continue;
      const px = x + (r() - 0.5) * step * 0.32;
      const pz = z + (r() - 0.5) * step * 0.32;
      const downtown = Math.exp(-((px / (95 + depth * 150)) ** 2) - ((pz + 270) / 210) ** 2);
      const near = (0.18 + 0.82 * clamp((54 - pz) / 300) ** 1.35) * (0.3 + 0.7 * clamp((-pz - 80) / 170));
      const h = (9 + r() * 25) * (1 + downtown * 2.8) * (1 + depth * 1.1) * near;
      const w = step * (0.48 + r() * 0.36);
      const d = step * (0.48 + r() * 0.36);
      const tint = r();
      items.push({ px, pz, y: 0, w, d, h, tint });

      let topY = h;
      if (h > 24 && r() < 0.72) {
        const crownH = h * 0.22;
        items.push({ px, pz, y: h, w: w * 0.64, d: d * 0.64, h: crownH, tint: clamp(tint + 0.12) });
        topY = h + crownH;
      }
      if (h > 52 && r() < 0.34) {
        items.push({ px, pz, y: topY - 0.6, w: Math.max(0.8, step * 0.05), d: Math.max(0.8, step * 0.05), h: h * 0.14, tint: 0.9 });
      }
      if (h <= 24 && r() < 0.55) {
        items.push({ px: px + w * 0.15, pz, y: h, w: w * 0.26, d: d * 0.26, h: 2.5 + r() * 2.5, tint: 0.25 });
      }
    }
    z -= step * 0.82;
  }
  return items;
}

function createWindowPbrMaterial(facade, glowUniform) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: facade.map,
    bumpMap: facade.bumpMap,
    bumpScale: 0.18,
    roughnessMap: facade.roughnessMap,
    roughness: 0.58,
    metalness: 0.34,
    envMapIntensity: 1.05,
  });

  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = glowUniform;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 aSize;\nvarying float vWY;\nvarying vec3 vF;\nvarying vec3 vN;\nvarying float vSeed;"
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;\nvF = position * aSize; vF.y += aSize.y * 0.5;\nvN = normal;\nvSeed = aSize.x * 13.1 + aSize.z * 7.7;"
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vWY;\nvarying vec3 vF;\nvarying vec3 vN;\nvarying float vSeed;\nuniform float uGlow;\nfloat h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}"
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        diffuseColor.rgb *= mix(0.62, 1.05, smoothstep(0.0, 52.0, vWY));
        if (abs(vN.y) < 0.5 && vWY > 3.0) {
          vec2 f = abs(vN.x) > 0.5 ? vec2(vF.z, vF.y) : vec2(vF.x, vF.y);
          vec2 cell = f / vec2(2.6, 3.2), id = floor(cell), fr = fract(cell);
          float wx = smoothstep(0.18, 0.26, fr.x) * (1.0 - smoothstep(0.74, 0.82, fr.x));
          float wy = smoothstep(0.22, 0.30, fr.y) * (1.0 - smoothstep(0.70, 0.78, fr.y));
          float win = wx * wy;
          float lit = step(0.74, h21(id + vSeed));
          totalEmissiveRadiance += mix(vec3(1.0, 0.80, 0.44), vec3(0.78, 0.93, 1.0), step(0.88, h21(id * 2.1 + vSeed))) * win * lit * uGlow * 0.44;
        }`
      );
  };
  return mat;
}

export default function Horizon3D({ aqi, mobile, cameraPreset = "boulevard" }) {
  const hostRef = useRef(null);
  const scrimRef = useRef(null);
  const presetRef = useRef(cameraPreset);

  useEffect(() => {
    presetRef.current = cameraPreset;
  }, [cameraPreset]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !mobile,
      powerPreference: "high-performance",
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
    renderer.shadowMap.enabled = !isSoftwareGl && !mobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%" });
    el.appendChild(renderer.domElement);

    const onContextLost = (e) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const scene = new THREE.Scene();
    scene.background = FOREST.clone();
    scene.fog = new THREE.FogExp2(FOREST.clone(), 0.004);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(56, 1, 1, 1800);

    // Physical Atmospheric Sky Dome
    const sky = new Sky();
    sky.scale.setScalar(2600);
    scene.add(sky);
    const skyUniforms = sky.material.uniforms;
    skyUniforms.turbidity.value = 6.5;
    skyUniforms.rayleigh.value = 1.6;
    skyUniforms.mieCoefficient.value = 0.014;
    skyUniforms.mieDirectionalG.value = 0.84;

    // 3-point warm/cool outdoor lighting rig
    const hemi = new THREE.HemisphereLight(COOL_SKY, FOREST, 0.85);
    const sunLight = new THREE.DirectionalLight(WARM_SUN, 2.2);
    sunLight.position.set(110, 62, -90);
    if (!isSoftwareGl && !mobile) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 20;
      sunLight.shadow.camera.far = 420;
      const d = 110;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    const rimLight = new THREE.DirectionalLight("#7EC8D9", 0.55);
    rimLight.position.set(-90, 40, 80);
    scene.add(hemi, sunLight, rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const facade = createFacadeTextures(maxAniso);
    const roadTex = createRoadTexture(maxAniso);
    const particleTex = createParticleTexture();

    const glowUniform = { value: 1.0 };
    const buildingMat = createWindowPbrMaterial(facade, glowUniform);
    const city = buildCity(mobile);
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const sizeAttr = new Float32Array(city.length * 3);
    const cityMesh = new THREE.InstancedMesh(buildingGeo, buildingMat, city.length);
    cityMesh.receiveShadow = true;
    const _m4 = new THREE.Matrix4();
    const _col = new THREE.Color();
    const archPalette = [
      new THREE.Color("#5E7A85"),
      new THREE.Color("#496873"),
      new THREE.Color("#738C94"),
      new THREE.Color("#3D5B66"),
      new THREE.Color("#889BA1"),
    ];
    city.forEach((b, i) => {
      _m4.makeScale(b.w, b.h, b.d).setPosition(b.px, b.y + b.h / 2, b.pz);
      cityMesh.setMatrixAt(i, _m4);
      const base = archPalette[i % archPalette.length];
      cityMesh.setColorAt(i, _col.copy(base).lerp(CANVAS, b.tint * 0.18));
      sizeAttr.set([b.w, b.h, b.d], i * 3);
    });
    buildingGeo.setAttribute("aSize", new THREE.InstancedBufferAttribute(sizeAttr, 3));
    cityMesh.computeBoundingSphere();
    scene.add(cityMesh);

    // Composite 6-part hero landmark towers flanking the central boulevard
    const heroGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: facade.map,
      bumpMap: facade.bumpMap,
      bumpScale: 0.14,
      roughness: 0.22,
      metalness: 0.48,
      clearcoat: 0.65,
      clearcoatRoughness: 0.15,
      envMapIntensity: 1.25,
    });
    const heroStoneMat = new THREE.MeshStandardMaterial({
      color: "#697E85",
      roughness: 0.82,
      metalness: 0.08,
    });
    const heroMetalMat = new THREE.MeshStandardMaterial({
      color: "#9BB3BC",
      roughness: 0.28,
      metalness: 0.85,
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: "#FF5A36" });

    const heroTowers = [
      createHeroTower(-28, -95, 1.05, heroGlassMat, heroStoneMat, heroMetalMat, beaconMat),
      createHeroTower(29, -135, 1.22, heroGlassMat, heroStoneMat, heroMetalMat, beaconMat),
      createHeroTower(-31, -185, 1.38, heroGlassMat, heroStoneMat, heroMetalMat, beaconMat),
      createHeroTower(32, -225, 1.12, heroGlassMat, heroStoneMat, heroMetalMat, beaconMat),
    ];
    heroTowers.forEach((t) => scene.add(t));

    // Ground plane + textured boulevard road + raised sidewalks (disjoint Y >= 0.04)
    const groundMat = new THREE.MeshStandardMaterial({ color: "#1B343D", roughness: 0.92, metalness: 0.05 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.04, -550);
    ground.receiveShadow = true;
    scene.add(ground);

    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roadTex,
      roughness: 0.52,
      metalness: 0.12,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(24, 900), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.01, -350);
    road.receiveShadow = true;
    scene.add(road);

    const sidewalkMat = new THREE.MeshStandardMaterial({ color: "#50656E", roughness: 0.84, metalness: 0.05 });
    const sidewalkGeo = new THREE.BoxGeometry(5.5, 0.24, 900);
    const leftWalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
    leftWalk.position.set(-14.8, 0.12, -350);
    const rightWalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
    rightWalk.position.set(14.8, 0.12, -350);
    scene.add(leftWalk, rightWalk);

    // Instanced boulevard streetlamps (pole + luminaire)
    const lampCount = 44;
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 6.2, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: "#2D424A", roughness: 0.4, metalness: 0.78 });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const bulbGeo = new THREE.SphereGeometry(0.28, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: "#FFD166" });
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);
    for (let i = 0; i < lampCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 42 - Math.floor(i / 2) * 26;
      _m4.makeTranslation(side * 12.6, 3.2, z);
      poles.setMatrixAt(i, _m4);
      _m4.makeTranslation(side * 11.7, 6.2, z);
      bulbs.setMatrixAt(i, _m4);
    }
    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    scene.add(poles, bulbs);

    // Instanced urban trees along sidewalks (trunk + dual-lobe organic foliage canopy)
    const treeCount = 48;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.5, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#4A3A2E", roughness: 0.9, metalness: 0.0 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crownGeo = new THREE.DodecahedronGeometry(1.55, 1);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02 });
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount * 2);
    const rt = rng(303);
    const treeBaseColor = new THREE.Color("#2A5B4F");
    for (let i = 0; i < treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 34 - Math.floor(i / 2) * 24 + (rt() - 0.5) * 4;
      const x = side * (15.4 + (rt() - 0.5) * 0.8);
      const s = 0.85 + rt() * 0.32;
      _m4.makeScale(s, s, s).setPosition(x, 1.25 * s + 0.2, z);
      trunks.setMatrixAt(i, _m4);
      _m4.makeScale(s * 1.15, s * 1.05, s * 1.1).setPosition(x, 3.15 * s + 0.2, z);
      crowns.setMatrixAt(i * 2, _m4);
      _m4.makeScale(s * 0.82, s * 0.88, s * 0.84).setPosition(x + side * 0.55 * s, 3.95 * s + 0.2, z - 0.4 * s);
      crowns.setMatrixAt(i * 2 + 1, _m4);
      const shadeCol = _col.copy(treeBaseColor).offsetHSL((rt() - 0.5) * 0.04, 0, (rt() - 0.5) * 0.07);
      crowns.setColorAt(i * 2, shadeCol);
      crowns.setColorAt(i * 2 + 1, shadeCol.clone().offsetHSL(0.01, 0, 0.04));
    }
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    scene.add(trunks, crowns);

    // Multi-part vehicles (metallic body + dark glass cabin + headlights/taillights)
    const carCount = mobile ? 30 : 68;
    const carBodyGeo = new THREE.BoxGeometry(1.7, 0.72, 4.1);
    const carBodyMat = new THREE.MeshStandardMaterial({ color: "#CFDCE0", roughness: 0.28, metalness: 0.65 });
    const carBodies = new THREE.InstancedMesh(carBodyGeo, carBodyMat, carCount);
    carBodies.frustumCulled = false;

    const carCabGeo = new THREE.BoxGeometry(1.42, 0.55, 2.0);
    const carCabMat = new THREE.MeshStandardMaterial({ color: "#15262E", roughness: 0.14, metalness: 0.85 });
    const carCabs = new THREE.InstancedMesh(carCabGeo, carCabMat, carCount);
    carCabs.frustumCulled = false;

    const carLightGeo = new THREE.BoxGeometry(1.4, 0.24, 0.18);
    const carLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const carLights = new THREE.InstancedMesh(carLightGeo, carLightMat, carCount);
    carLights.frustumCulled = false;

    const rc = rng(707);
    const cars = Array.from({ length: carCount }, (_, i) => {
      const dir = i % 2 === 0 ? 1 : -1;
      const lane = (i % 4 < 2 ? 2.8 : 7.6) * dir;
      return {
        x: lane,
        z: 65 - rc() * 580,
        v: 15 + rc() * 18,
        dir,
      };
    });
    const carColors = ["#D7E3E6", "#39525E", "#9FB3BA", "#1F3742", "#E2B55A"];
    cars.forEach((c, i) => {
      carBodies.setColorAt(i, _col.set(carColors[i % carColors.length]));
      carLights.setColorAt(i, _col.set(c.dir === 1 ? "#FFF2CC" : "#FF4D3A"));
    });
    scene.add(carBodies, carCabs, carLights);

    // 3D world-space volumetric aerosol / PM2.5 particulate cloud
    const partCount = mobile ? 320 : 720;
    const partPos = new Float32Array(partCount * 3);
    const partVel = new Float32Array(partCount);
    const rp = rng(911);
    for (let i = 0; i < partCount; i++) {
      partPos[i * 3] = (rp() - 0.5) * 260;
      partPos[i * 3 + 1] = 2 + rp() * 88;
      partPos[i * 3 + 2] = 60 - rp() * 380;
      partVel[i] = 3 + rp() * 8;
    }
    const partGeo = new THREE.BufferGeometry();
    partGeo.setAttribute("position", new THREE.BufferAttribute(partPos, 3));
    const partMat = new THREE.PointsMaterial({
      size: 2.6,
      map: particleTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.NormalBlending,
      color: new THREE.Color("#F4D8A8"),
    });
    const particles = new THREE.Points(partGeo, partMat);
    scene.add(particles);

    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    fit();
    const ro = new ResizeObserver(() => {
      fit();
      if (!disposed) {
        renderer.render(scene, camera);
      }
    });
    ro.observe(el);

    let visible = true;
    let loopRunning = false;
    const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e) => {
      ptr.tx = (e.clientX / window.innerWidth) * 2 - 1;
      ptr.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const _haze = new THREE.Color();
    const _sunVec = new THREE.Vector3();
    const _camPos = new THREE.Vector3(0, 18, 78);
    const _camLook = new THREE.Vector3(0, 26, -240);
    let lastNow = performance.now();
    let frameId = 0;
    let disposed = false;

    const scheduleNext = () => {
      if (disposed || !visible) {
        loopRunning = false;
        return;
      }
      loopRunning = true;
      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          frameId = id;
        }, 90);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastNow) / 1000));
      lastNow = now;

      if (visible) {
        const p = scroll.p;
        const atm = computeAtmosphereParams(aqi.current, p);
        ptr.x = THREE.MathUtils.damp(ptr.x, ptr.tx, 4.5, dt);
        ptr.y = THREE.MathUtils.damp(ptr.y, ptr.ty, 4.5, dt);

        // Update physical Sky shader from live AQI + scroll dawn progression
        skyUniforms.turbidity.value = atm.turbidity;
        skyUniforms.rayleigh.value = atm.rayleigh;
        skyUniforms.mieCoefficient.value = atm.mieCoefficient;
        skyUniforms.mieDirectionalG.value = atm.mieDirectionalG;
        const phi = THREE.MathUtils.degToRad(90 - atm.sunElevationDeg);
        const theta = THREE.MathUtils.degToRad(156 + ptr.x * 4);
        _sunVec.setFromSphericalCoords(1, phi, theta);
        skyUniforms.sunPosition.value.copy(_sunVec);

        sunLight.position.copy(_sunVec).multiplyScalar(220);
        sunLight.intensity = lerp(2.5, 1.55, atm.dawn) * lerp(1.05, 0.72, atm.pollution);
        hemi.intensity = lerp(0.65, 1.18, atm.dawn);

        // Horizon-matched atmospheric fog
        _haze
          .copy(FOREST)
          .lerp(SMOG_TINT, atm.pollution * 0.42 * (1 - atm.dawn * 0.65))
          .lerp(CANVAS, clamp(atm.dawn * 0.88 + 0.12));
        scene.fog.color.copy(_haze);
        scene.fog.density = atm.fogDensity;
        glowUniform.value = atm.windowGlow;

        if (scrimRef.current) {
          const rC = Math.round(lerp(12, 244, atm.dawn));
          const gC = Math.round(lerp(42, 247, atm.dawn));
          const bC = Math.round(lerp(52, 246, atm.dawn));
          scrimRef.current.style.background = `linear-gradient(to top, rgba(${rC},${gC},${bC},0.88), transparent)`;
        }

        // Advance vehicles
        for (let i = 0; i < cars.length; i++) {
          const c = cars[i];
          c.z += c.dir * c.v * dt;
          if (c.z < -520) c.z = 65;
          if (c.z > 65) c.z = -520;
          const hidden = c.z > 42 ? -40 : 0;
          _m4.makeTranslation(c.x, 0.42 + hidden, c.z);
          carBodies.setMatrixAt(i, _m4);
          _m4.makeTranslation(c.x, 0.98 + hidden, c.z - c.dir * 0.25);
          carCabs.setMatrixAt(i, _m4);
          _m4.makeTranslation(c.x, 0.45 + hidden, c.z + c.dir * 2.08);
          carLights.setMatrixAt(i, _m4);
        }
        carBodies.instanceMatrix.needsUpdate = true;
        carCabs.instanceMatrix.needsUpdate = true;
        carLights.instanceMatrix.needsUpdate = true;

        // Drift 3D particulate haze
        const pArr = partGeo.attributes.position.array;
        const driftMul = lerp(0.55, 1.5, 1 - atm.pollution);
        for (let i = 0; i < partCount; i++) {
          pArr[i * 3] += partVel[i] * driftMul * dt;
          if (pArr[i * 3] > 130) pArr[i * 3] = -130;
        }
        partGeo.attributes.position.needsUpdate = true;
        partMat.opacity = atm.particleOpacity;
        partMat.color.copy(CANVAS).lerp(SMOG_TINT, atm.pollution * 0.65);

        // Smooth camera choreography with preset damping
        const preset = CAMERA_PRESETS[presetRef.current] || CAMERA_PRESETS.boulevard;
        const e = easeOutCubic(p);
        const drift = Math.sin(now / 6500) * 6.5;
        const tx = drift + ptr.x * 11;
        const ty = lerp(preset.y0, preset.y1, e) - ptr.y * 2.4;
        const tz = lerp(preset.z0, preset.z1, e);
        const lx = -drift * 0.45 - ptr.x * 8;
        const ly = lerp(preset.lookY0, preset.lookY1, e);
        const lz = tz - preset.lookDist;

        _camPos.x = THREE.MathUtils.damp(_camPos.x, tx, 4.5, dt);
        _camPos.y = THREE.MathUtils.damp(_camPos.y, ty, 4.5, dt);
        _camPos.z = THREE.MathUtils.damp(_camPos.z, tz, 4.5, dt);
        _camLook.x = THREE.MathUtils.damp(_camLook.x, lx, 4.5, dt);
        _camLook.y = THREE.MathUtils.damp(_camLook.y, ly, 4.5, dt);
        _camLook.z = THREE.MathUtils.damp(_camLook.z, lz, 4.5, dt);

        if (Math.abs(camera.fov - preset.fov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, preset.fov, 4, dt);
          camera.updateProjectionMatrix();
        }
        camera.position.copy(_camPos);
        camera.lookAt(_camLook);
        renderer.render(scene, camera);
      }

      scheduleNext();
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !disposed) {
          fit();
          if (!loopRunning) {
            lastNow = performance.now();
            tick();
          } else {
            renderer.render(scene, camera);
          }
        }
      },
      { threshold: 0 }
    );
    io.observe(el);

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      envRT.dispose();
      facade.map.dispose();
      facade.bumpMap.dispose();
      facade.roughnessMap.dispose();
      roadTex.dispose();
      particleTex.dispose();
      buildingGeo.dispose();
      buildingMat.dispose();
      heroGlassMat.dispose();
      heroStoneMat.dispose();
      heroMetalMat.dispose();
      beaconMat.dispose();
      ground.geometry.dispose();
      groundMat.dispose();
      road.geometry.dispose();
      roadMat.dispose();
      sidewalkGeo.dispose();
      sidewalkMat.dispose();
      poleGeo.dispose();
      poleMat.dispose();
      bulbGeo.dispose();
      bulbMat.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      crownGeo.dispose();
      crownMat.dispose();
      carBodyGeo.dispose();
      carBodyMat.dispose();
      carCabGeo.dispose();
      carCabMat.dispose();
      carLightGeo.dispose();
      carLightMat.dispose();
      partGeo.dispose();
      partMat.dispose();
      sky.geometry.dispose();
      sky.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [aqi, mobile]);

  return (
    <>
      <div
        ref={hostRef}
        data-testid="horizon-3d-canvas"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      />
      <div
        ref={scrimRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[36%]"
      />
    </>
  );
}