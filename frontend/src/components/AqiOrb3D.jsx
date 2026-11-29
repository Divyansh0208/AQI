import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { getAqiBand, POLLUTANT_SPECS } from "../lib/aqi";
import { clamp } from "../lib/math";
import { detectSoftwareGl, scheduleAfterDraw } from "../lib/webgl";

function createShadowDiscTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, "rgba(7, 29, 36, 0.55)");
  g.addColorStop(0.55, "rgba(7, 29, 36, 0.22)");
  g.addColorStop(1, "rgba(7, 29, 36, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createCoreBumpTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const n =
        Math.sin(x * 0.08 + Math.cos(y * 0.11) * 1.8) * 0.5 +
        Math.cos(y * 0.15 - x * 0.04) * 0.5;
      const v = Math.round(128 + n * 64);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Interactive 3D Atmospheric Specimen Instrument (Three.js PBR).
 * Multi-part brushed metal gimbal housing an animated atmospheric core and
 * 6 tilted orbital particulate rings corresponding to live Open-Meteo pollutants.
 */
export default function AqiOrb3D({ air, activePollutant }) {
  const hostRef = useRef(null);
  const stateRef = useRef({ air, activePollutant });

  useEffect(() => {
    stateRef.current = { air, activePollutant };
  }, [air, activePollutant]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor("#071D24", 1);
    Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%" });
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#071D24");
    let envRT = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      pmrem.dispose();
    } catch {
      // Direct 3-point lighting still illuminates the specimen if PMREM fails.
    }

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 1.0, 7.8);
    camera.lookAt(0, -0.35, 0);

    // 3-point studio lighting
    const hemi = new THREE.HemisphereLight("#E2F6F9", "#0D3A46", 1.15);
    const keyLight = new THREE.DirectionalLight("#FFE4AD", 2.6);
    keyLight.position.set(5, 7, 6);
    const rimLight = new THREE.DirectionalLight("#38BDF8", 1.45);
    rimLight.position.set(-6, 3, -5);
    const fillLight = new THREE.DirectionalLight("#B8E6EE", 0.75);
    fillLight.position.set(-4, -2, 6);
    scene.add(hemi, keyLight, rimLight, fillLight);

    const root = new THREE.Group();
    scene.add(root);

    // Brushed titanium / teal observatory gimbal assembly (5 distinct parts)
    const metalMat = new THREE.MeshPhysicalMaterial({
      color: "#8EB2BD",
      metalness: 0.88,
      roughness: 0.24,
      clearcoat: 0.4,
      envMapIntensity: 1.25,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: "#153D49",
      metalness: 0.72,
      roughness: 0.36,
      envMapIntensity: 1.1,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: "#FFB703",
      metalness: 0.86,
      roughness: 0.2,
      clearcoat: 0.5,
    });

    const outerGimbal = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.055, 16, 72), metalMat);
    const innerGimbal = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.032, 14, 64), darkMetalMat);
    innerGimbal.rotation.y = Math.PI / 2;

    // Graduated cardinal pins on outer gimbal
    const pinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.36, 12);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const pin = new THREE.Mesh(pinGeo, goldMat);
      pin.position.set(Math.cos(a) * 2.45, Math.sin(a) * 2.45, 0);
      pin.rotation.z = a + Math.PI / 2;
      outerGimbal.add(pin);
    }

    // Grounded pedestal collar + radial contact shadow disc
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.38, 0.16, 36), darkMetalMat);
    baseRing.position.y = -2.65;
    const baseAccent = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.025, 10, 48), goldMat);
    baseAccent.rotation.x = Math.PI / 2;
    baseAccent.position.y = -2.56;
    const shadowTex = createShadowDiscTexture();
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.4, 32),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.7 })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -2.74;
    scene.add(baseRing, baseAccent, shadowDisc);

    // Inner core sphere + outer atmospheric glass shell
    const coreBump = createCoreBumpTexture();
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: "#FFB703",
      emissive: "#0F4C5C",
      emissiveIntensity: 0.35,
      bumpMap: coreBump,
      bumpScale: 0.09,
      roughness: 0.38,
      metalness: 0.18,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    });
    const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(1.06, 40, 40), coreMat);

    const glassShellMat = new THREE.MeshPhysicalMaterial({
      color: "#DFF4F8",
      roughness: 0.08,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.24 : 1,
      ior: 1.45,
      thickness: 0.65,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const glassShell = new THREE.Mesh(new THREE.SphereGeometry(1.24, 36, 36), glassShellMat);
    glassShell.renderOrder = 3;

    root.add(outerGimbal, innerGimbal, coreMesh, glassShell);

    // 6 Pollutant orbital rings with instanced aerosol nodes
    const orbitGroups = POLLUTANT_SPECS.map((spec, idx) => {
      const grp = new THREE.Group();
      grp.rotation.x = spec.orbitTilt;
      grp.rotation.z = (idx - 2.5) * 0.24;

      const trackMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.25,
        roughness: 0.35,
        metalness: 0.5,
        transparent: true,
        opacity: 0.38,
      });
      const track = new THREE.Mesh(
        new THREE.TorusGeometry(spec.orbitRadius * 0.78, 0.012, 8, 64),
        trackMat
      );
      track.rotation.x = Math.PI / 2;
      grp.add(track);

      const nodeCount = 20;
      const nodeGeo = new THREE.SphereGeometry(0.042, 8, 8);
      const nodeMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.35,
      });
      const nodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
      const _m = new THREE.Matrix4();
      const rad = spec.orbitRadius * 0.78;
      for (let i = 0; i < nodeCount; i++) {
        const a = (i / nodeCount) * Math.PI * 2;
        const jitterY = Math.sin(i * 3.1 + idx) * 0.08;
        const s = 0.65 + (i % 4) * 0.22;
        _m.makeScale(s, s, s).setPosition(Math.cos(a) * rad, jitterY, Math.sin(a) * rad);
        nodes.setMatrixAt(i, _m);
      }
      nodes.instanceMatrix.needsUpdate = true;
      nodes.computeBoundingSphere();
      grp.add(nodes);
      root.add(grp);

      return { spec, grp, trackMat, nodeMat, nodeGeo, trackGeo: track.geometry };
    });

    // Interactive pointer drag rotation
    const drag = { down: false, lastX: 0, lastY: 0, rotY: 0.2, rotX: 0.12, targetY: 0.2, targetX: 0.12 };
    const onDown = (e) => {
      drag.down = true;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
    };
    const onMove = (e) => {
      if (!drag.down) return;
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      drag.targetY += dx * 0.008;
      drag.targetX = clamp(drag.targetX + dy * 0.006, -0.75, 0.75);
    };
    const onUp = () => {
      drag.down = false;
    };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);

    const fit = () => {
      const w = el.clientWidth || 480;
      const h = el.clientHeight || 360;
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

    const _targetColor = new THREE.Color("#FFB703");
    let lastNow = performance.now();
    let elapsed = 0;
    let frameId = 0;
    let disposed = false;
    let visible = true;
    let loopRunning = false;

    const scheduleNext = () => {
      if (disposed || !visible) {
        loopRunning = false;
        return;
      }
      loopRunning = true;
      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          frameId = id;
        }, 120);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.008, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;

      const { air: curAir, activePollutant: focusKey } = stateRef.current;
      const band = getAqiBand(curAir?.us_aqi);
      _targetColor.set(band.accentHex);
      coreMat.color.lerp(_targetColor, 1 - Math.exp(-3 * dt));
      coreMat.emissive.lerp(_targetColor, 1 - Math.exp(-2 * dt));
      coreMat.emissiveIntensity = 0.35 + clamp((curAir?.us_aqi ?? 80) / 300, 0.12, 0.72);

      if (!drag.down) {
        drag.targetY += dt * 0.25;
      }
      drag.rotY = THREE.MathUtils.damp(drag.rotY, drag.targetY, 6, dt);
      drag.rotX = THREE.MathUtils.damp(drag.rotX, drag.targetX, 6, dt);

      root.rotation.y = drag.rotY;
      root.rotation.x = drag.rotX;
      coreMesh.rotation.y = elapsed * 0.35;
      coreMesh.rotation.x = Math.sin(elapsed * 0.5) * 0.18;
      outerGimbal.rotation.z = elapsed * 0.14;
      innerGimbal.rotation.x = -elapsed * 0.18;

      orbitGroups.forEach(({ spec, grp, trackMat, nodeMat }, i) => {
        const val = Number(curAir?.[spec.key] ?? 0);
        const ratio = clamp(val / spec.maxScale, 0.18, 1.35);
        const isFocus = !focusKey || focusKey === spec.key;
        const speed = (0.28 + ratio * 0.55) * (i % 2 === 0 ? 1 : -1);
        grp.rotation.y += speed * dt;
        trackMat.opacity = THREE.MathUtils.damp(trackMat.opacity, isFocus ? 0.78 : 0.16, 7, dt);
        nodeMat.emissiveIntensity = THREE.MathUtils.damp(
          nodeMat.emissiveIntensity,
          isFocus ? 0.95 : 0.18,
          7,
          dt
        );
        const s = THREE.MathUtils.damp(grp.scale.x, focusKey === spec.key ? 1.09 : 1.0, 6, dt);
        grp.scale.setScalar(s);
      });

      renderer.render(scene, camera);
      el.dataset.rendered = "true";
      scheduleNext();
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !loopRunning && !disposed) {
          fit();
          lastNow = performance.now();
          tick();
        }
      },
      { threshold: 0.02 }
    );
    io.observe(el);

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      envRT?.dispose();
      shadowTex.dispose();
      coreBump.dispose();
      metalMat.dispose();
      darkMetalMat.dispose();
      goldMat.dispose();
      coreMat.dispose();
      glassShellMat.dispose();
      orbitGroups.forEach((o) => {
        o.trackMat.dispose();
        o.nodeMat.dispose();
        o.nodeGeo.dispose();
        o.trackGeo.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      data-testid="aqi-orb-3d"
      role="img"
      aria-label="Interactive 3D atmospheric particulate model. Drag to rotate."
      className="h-full w-full cursor-grab select-none active:cursor-grabbing"
    />
  );
}
