/* Trailblaze 3D — cinematic terrain, rendered locally with Three.js.
   Loaded only by Advanced Mode, after first paint. Every scene degrades to
   the existing CSS/image experience when WebGL is missing. */
import * as THREE from "../../vendor/three/three.module.min.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function hash2(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, z) {
  let value = 0, amp = 0.55, freq = 1;
  for (let i = 0; i < 4; i++) {
    value += amp * noise2(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (e) { return false; }
}

const reducedMotion = () =>
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function makeGlowTexture(inner, outer) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
  g.addColorStop(0, inner);
  g.addColorStop(0.28, outer);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------------------------------------------------------------- terrain */

function ridgeGeometry(opts) {
  const {
    width = 60, depth = 24, segX = 112, segZ = 48, seed = 7,
    peak = 8, base = 0, snowLine = 0.7,
    low = "#071b17", mid = "#1d5749", high = "#8fb9aa", snow = "#f4e8d0",
    haze = 0,
  } = opts;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const rand = rng(seed);
  const peaks = [];
  const count = 5;
  for (let i = 0; i < count; i++) {
    peaks.push({
      x: (i / (count - 1) - 0.5) * width * 0.86 + (rand() - 0.5) * width * 0.12,
      z: (rand() - 0.5) * depth * 0.46,
      h: peak * (0.62 + rand() * 0.72),
      sx: width * (0.055 + rand() * 0.06),
      sz: depth * (0.18 + rand() * 0.16),
    });
  }
  const cLow = new THREE.Color(low), cMid = new THREE.Color(mid);
  const cHigh = new THREE.Color(high), cSnow = new THREE.Color(snow);
  const cHaze = new THREE.Color("#315b59");
  const c = new THREE.Color();
  let maxH = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    let h = 0;
    for (const p of peaks) {
      const dx = x - p.x, dz = z - p.z;
      h += p.h * Math.exp(-(dx * dx) / (2 * p.sx * p.sx) - (dz * dz) / (2 * p.sz * p.sz));
    }
    const envelope = Math.exp(-Math.pow(z / (depth * 0.55), 2) * 0.35);
    h = (h + fbm(x * 0.075, z * 0.075) * peak * 0.85) * envelope + base;
    h = Math.max(base, h);
    maxH = Math.max(maxH, h);
    pos.setY(i, h);
    const t = clamp((h - base) / (peak * 1.25), 0, 1);
    if (t < 0.5) c.copy(cLow).lerp(cMid, t / 0.5);
    else c.copy(cMid).lerp(cHigh, (t - 0.5) / 0.5);
    if (t > snowLine) c.lerp(cSnow, clamp((t - snowLine) / 0.2, 0, 0.9));
    if (haze) c.lerp(cHaze, haze);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.userData.maxHeight = maxH;
  return geo;
}

function makeCloud(scale, opacity) {
  const tex = makeGlowTexture("rgba(255,248,232,.78)", "rgba(190,214,216,.26)");
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false, blending: THREE.NormalBlending });
  const s = new THREE.Sprite(mat);
  s.scale.set(scale, scale * 0.36, 1);
  return s;
}

/* ------------------------------------------------------------------ hero */

export function mountHero(host) {
  if (!host || !webglAvailable()) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0a241f, 0.013);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 140);
  camera.position.set(0, 5.6, 17);
  camera.lookAt(0, 2.4, -7);

  const world = new THREE.Group();
  scene.add(world);

  const back = new THREE.Mesh(
    ridgeGeometry({ width: 72, depth: 22, seed: 31, peak: 10.5, snowLine: 0.5, haze: 0.28, low: "#1b4d4b", mid: "#3a8b7e", high: "#c9e3d8", snow: "#fff1d8", segX: 96, segZ: 32 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true })
  );
  back.position.set(0, -0.6, -25);
  world.add(back);

  const mid = new THREE.Mesh(
    ridgeGeometry({ width: 64, depth: 24, seed: 12, peak: 8.8, snowLine: 0.52, haze: 0.12, low: "#123a30", mid: "#327a63", high: "#c4ddc5", snow: "#fff2d9", segX: 104, segZ: 40 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true })
  );
  mid.position.set(0, -0.7, -14);
  world.add(mid);

  const front = new THREE.Mesh(
    ridgeGeometry({ width: 58, depth: 20, seed: 8, peak: 6.4, snowLine: 0.58, low: "#0a2019", mid: "#276451", high: "#9fc3a8", snow: "#fff4de", segX: 112, segZ: 44 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true })
  );
  front.position.set(0, -0.9, -3.5);
  world.add(front);

  // A thin contour veil over the front range, like a field map.
  const contour = new THREE.Mesh(
    front.geometry,
    new THREE.MeshBasicMaterial({ color: 0xd7c6a6, wireframe: true, transparent: true, opacity: 0.055, depthWrite: false })
  );
  contour.position.copy(front.position);
  contour.position.y += 0.02;
  world.add(contour);

  const hemi = new THREE.HemisphereLight(0xb9ece2, 0x2b1709, 2.15);
  scene.add(hemi);
  const sunset = new THREE.DirectionalLight(0xffbd7d, 4.1);
  sunset.position.set(-13, 9, 13);
  scene.add(sunset);
  const aqua = new THREE.PointLight(0x55e6d1, 38, 70, 2);
  aqua.position.set(10, 5, 6);
  scene.add(aqua);

  const sunTex = makeGlowTexture("rgba(255,237,199,1)", "rgba(255,160,92,.55)");
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
  sun.scale.set(9, 9, 1);
  sun.position.set(-9, 7.5, -34);
  scene.add(sun);

  const cloudGroup = new THREE.Group();
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const s = makeCloud(9 + Math.random() * 12, 0.06 + Math.random() * 0.08);
    s.position.set((Math.random() - 0.5) * 65, 4.4 + Math.random() * 7, -22 - Math.random() * 16);
    cloudGroup.add(s);
    clouds.push({ s, speed: 0.08 + Math.random() * 0.14, x0: s.position.x });
  }
  scene.add(cloudGroup);

  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(150 * 3);
  for (let i = 0; i < 150; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 70;
    starPos[i * 3 + 1] = 9 + Math.random() * 17;
    starPos[i * 3 + 2] = -30 - Math.random() * 25;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xd8fff4, size: 0.12, transparent: true, opacity: 0.5, depthWrite: false }));
  scene.add(stars);

  const target = { x: 0, y: 0 };
  let px = 0, py = 0, raf = 0, visible = true, disposed = false, ready = false;
  const clock = new THREE.Clock();
  const reduced = reducedMotion();

  const resize = () => {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 700 ? 62 : 48;
    camera.updateProjectionMatrix();
    if (ready && reduced) draw(performance.now());
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const onPointer = (e) => {
    target.x = (e.clientX / window.innerWidth - 0.5) * 2;
    target.y = (e.clientY / window.innerHeight - 0.5) * 2;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });

  const draw = (t) => {
    const time = t * 0.001;
    px = lerp(px, target.x, 0.035);
    py = lerp(py, target.y, 0.035);
    const drift = reduced ? 0 : Math.sin(time * 0.11) * 0.55;
    camera.position.x = px * 0.85 + drift;
    camera.position.y = 5.6 - py * 0.32 + (reduced ? 0 : Math.sin(time * 0.18) * 0.12);
    camera.lookAt(px * 0.3, 2.4 - py * 0.14, -7);
    if (!reduced) {
      cloudGroup.children.forEach((s, i) => {
        s.position.x += clouds[i].speed * 0.012;
        if (s.position.x > 38) s.position.x = -38;
      });
      contour.rotation.y = Math.sin(time * 0.06) * 0.004;
      sun.material.opacity = 0.78 + Math.sin(time * 0.3) * 0.08;
    }
    renderer.render(scene, camera);
  };

  const loop = (t) => {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    if (!visible || document.hidden) return;
    draw(t);
  };

  const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.02 });
  io.observe(host);

  const onVis = () => { if (!document.hidden && reduced) draw(performance.now()); };
  document.addEventListener("visibilitychange", onVis);
  host.classList.add("is-live");
  const hero = host.closest(".adv-hero");
  if (hero) hero.classList.add("has-3d");
  const onLost = () => {
    host.classList.remove("is-live");
    if (hero) hero.classList.remove("has-3d");
  };
  renderer.domElement.addEventListener("webglcontextlost", onLost);

  ready = true;
  if (reduced) {
    draw(performance.now());
  } else {
    raf = requestAnimationFrame(loop);
  }

  return {
    destroy() {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVis);
      host.classList.remove("is-live");
      if (hero) hero.classList.remove("has-3d");
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    },
  };
}

/* ----------------------------------------------------------------- route */

export function mountRoute(host, options = {}) {
  if (!host || !webglAvailable()) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const seed = Number(options.seed || 1);
  const duration = Number(options.duration || 6);
  const difficulty = String(options.difficulty || "Moderate");
  const maxAlt = difficulty === "Easy" ? 3200 : difficulty === "Hard" ? 4900 : 3900;
  const height = maxAlt / 1000;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x081a14, 0.026);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 8.5, 16);
  camera.lookAt(0, 1.4, 0);

  const group = new THREE.Group();
  scene.add(group);

  const terrain = new THREE.Mesh(
    ridgeGeometry({ width: 34, depth: 20, seed, peak: height * 1.15, snowLine: 0.58, low: "#051b16", mid: "#1d5a49", high: "#9dc5b1", snow: "#f4e8d1", segX: 92, segZ: 48 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98, metalness: 0.02, flatShading: true })
  );
  terrain.position.y = -0.4;
  group.add(terrain);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 36),
    new THREE.MeshBasicMaterial({ color: 0x03100c, transparent: true, opacity: 0.34 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.45;
  group.add(shadow);

  // Route hugs the generated surface, climbing to the high point and descending.
  const baseY = (x, z) => {
    const n = noise2(x * 0.18 + seed, z * 0.18) * 1.1 + fbm(x * 0.12, z * 0.12) * 0.9;
    return n + Math.max(0, 1 - Math.abs(x) / 16) * height * 0.28;
  };
  const points = [];
  const n = 140;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = lerp(-13, 13, t);
    const z = Math.sin(t * Math.PI * 1.12 - 0.2) * 4.4 + Math.sin(t * 7 + seed) * 0.45;
    const climb = Math.sin(t * Math.PI) * height * 0.95;
    const y = baseY(x, z) + climb + 0.65;
    points.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 180, 0.075, 6, false),
    new THREE.MeshBasicMaterial({ color: 0xffc16f })
  );
  group.add(tube);
  const glow = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 180, 0.22, 6, false),
    new THREE.MeshBasicMaterial({ color: 0xff9a4d, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  group.add(glow);

  const pulse = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff0cf, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  pulse.position.copy(curve.getPoint(0));
  pulse.position.y += 0.08;
  group.add(pulse);

  const waypoints = [0, 0.22, 0.5, 0.74, 1];
  waypoints.forEach((t, i) => {
    const p = curve.getPoint(t);
    const isCamp = i === 2;
    const marker = new THREE.Mesh(
      isCamp ? new THREE.ConeGeometry(0.28, 0.9, 5) : new THREE.SphereGeometry(0.17, 14, 12),
      new THREE.MeshStandardMaterial({
        color: isCamp ? 0xffa45e : 0x8fe8d5,
        emissive: isCamp ? 0xff6a2a : 0x2ecbb4,
        emissiveIntensity: isCamp ? 0.65 : 0.9,
        roughness: 0.4,
      })
    );
    marker.position.copy(p);
    marker.position.y += isCamp ? 0.5 : 0.15;
    group.add(marker);
  });

  const hemi = new THREE.HemisphereLight(0xa9e3d3, 0x1a120b, 1.6);
  scene.add(hemi);
  const warm = new THREE.DirectionalLight(0xffb272, 3.4);
  warm.position.set(-7, 10, 5);
  scene.add(warm);
  const teal = new THREE.PointLight(0x51e1cc, 18, 35, 2);
  teal.position.set(7, 4, 7);
  scene.add(teal);

  const targetRot = { x: 0, y: 0 };
  const rot = { x: 0, y: 0 };
  let raf = 0, visible = true, disposed = false, dragging = false, ready = false, last = { x: 0, y: 0 };
  const reduced = reducedMotion();

  const resize = () => {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 640 ? 58 : 45;
    camera.updateProjectionMatrix();
    if (ready && reduced) draw(performance.now());
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const down = (e) => {
    dragging = true; last.x = e.clientX; last.y = e.clientY;
    host.setPointerCapture && e.pointerId != null && host.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!dragging) return;
    targetRot.y += (e.clientX - last.x) * 0.006;
    targetRot.x = clamp(targetRot.x + (e.clientY - last.y) * 0.003, -0.22, 0.22);
    last.x = e.clientX; last.y = e.clientY;
  };
  const up = () => { dragging = false; };
  host.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerup", up);
  host.addEventListener("pointerleave", up);

  const draw = (t) => {
    const time = t * 0.001;
    rot.x = lerp(rot.x, targetRot.x, 0.07);
    rot.y = lerp(rot.y, targetRot.y, 0.07);
    group.rotation.x = rot.x;
    group.rotation.y = rot.y + (reduced ? 0 : Math.sin(time * 0.1) * 0.035);
    if (!reduced) {
      glow.material.opacity = 0.16 + (Math.sin(time * 1.6) + 1) * 0.035;
      pulse.position.copy(curve.getPointAt((time * 0.055) % 1));
      pulse.position.y += 0.08;
    }
    renderer.render(scene, camera);
  };
  const loop = (t) => {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    if (!visible || document.hidden) return;
    draw(t);
  };
  const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.01 });
  io.observe(host);
  host.classList.add("is-live");
  const onLost = () => host.classList.remove("is-live");
  renderer.domElement.addEventListener("webglcontextlost", onLost);
  ready = true;
  if (reduced) draw(performance.now()); else raf = requestAnimationFrame(loop);

  return {
    destroy() {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointerleave", up);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      host.classList.remove("is-live");
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    },
  };
}
