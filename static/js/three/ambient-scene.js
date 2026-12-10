/* ==========================================================================
   TRAILBLAZE — LIVING LANDSCAPES
   One WebGL atmosphere, four art-directed states. The scene is deliberately
   composed like a stage: a luminous sky, translucent weather ribbons, glass
   prisms, and layered ridgelines. Simple is quieter; Advanced adds depth,
   route light and more atmosphere. Everything is procedural and local.
   ========================================================================== */
import * as THREE from "../../vendor/three/three.module.min.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/* --------------------------------------------------------------- palettes */
const PALETTES = {
  "simple-light": {
    complexity: "simple",
    sky: ["#ffe4c8", "#ffb995", "#a6e3d5"],
    horizon: "#dff3ec",
    blobs: [
      ["#ff7f5f", .34, .72, .4], ["#2ec7b7", .34, .18, .3],
      ["#ffc247", .28, .52, .46], ["#9a83ff", .24, .9, .24],
    ],
    sun: "#ffb45f", sunCore: "#ffbe82", sunGlow: "#ffb06a", sunOpacity: .86,
    sunPos: [7.6, 8.6, -34], sunScale: 14.5, sunHalo: .10,
    ridges: [
      { colorTop: "#74c3ae", colorBottom: "#c9ecdf", rim: "#ffffff", opacity: .7, z: -48, base: -18, amp: 12, peaks: 6, seed: 3 },
      { colorTop: "#2f8874", colorBottom: "#74c3ae", rim: "#ddfff2", opacity: .84, z: -32, base: -17, amp: 13, peaks: 5, seed: 7 },
      { colorTop: "#0f5a4c", colorBottom: "#2f8874", rim: "#c6f5e2", opacity: .94, z: -18, base: -16, amp: 15, peaks: 4, seed: 11 },
    ],
    ribbons: [
      ["#ff8c62", "#ffc18e"], ["#4ccbb7", "#9be8da"], ["#ab90ff", "#f7a6c2"],
    ],
    ribbonOpacity: .52,
    prisms: ["#ffb592", "#7fe2d3", "#c7b1ff"],
    prismOpacity: .62,
    particles: "#fff8e8", particleOpacity: .36, particleCount: 240,
    route: "#d9a45d", rings: false,
  },
  "simple-dark": {
    complexity: "simple",
    sky: ["#05100d", "#08251e", "#12453a"],
    horizon: "#0d3329",
    blobs: [
      ["#1a6b55", .48, .16, .38], ["#8a5f2a", .16, .82, .3],
      ["#155b4d", .34, .58, .56], ["#2d3d6b", .12, .9, .22],
    ],
    sun: "#f1cf95", sunCore: "#ffdfae", sunGlow: "#e6b76f", sunOpacity: .88,
    sunPos: [8.4, 7.9, -35], sunScale: 10.5, sunHalo: .05,
    ridges: [
      { colorTop: "#1c5849", colorBottom: "#0a211b", rim: "#5ad9b9", opacity: .85, z: -48, base: -18, amp: 12, peaks: 6, seed: 13 },
      { colorTop: "#123e34", colorBottom: "#071b16", rim: "#3fc3a5", opacity: .92, z: -31, base: -17, amp: 14, peaks: 5, seed: 17 },
      { colorTop: "#0a2a23", colorBottom: "#04110d", rim: "#e0bb78", opacity: .98, z: -16, base: -16, amp: 16, peaks: 4, seed: 19 },
    ],
    ribbons: [
      ["#38c7a7", "#88f0d3"], ["#d8a95f", "#ffdca3"], ["#3677a4", "#72d9cf"],
    ],
    ribbonOpacity: .5, additive: true,
    prisms: ["#5fe3c8", "#b8a4ff", "#f0bd7a"],
    prismOpacity: .7, additivePrisms: true,
    particles: "#d7fff2", particleOpacity: .62, particleCount: 360,
    route: "#e2b974", rings: false,
  },
  "advanced-light": {
    complexity: "advanced",
    sky: ["#ffdcc8", "#ffa88f", "#a9e7dc"],
    horizon: "#e4f6f0",
    blobs: [
      ["#ff6a49", .44, .78, .42], ["#805fff", .38, .18, .34],
      ["#00c6b0", .4, .56, .5], ["#ffbc36", .32, .92, .24],
    ],
    sun: "#ffa95f", sunCore: "#ffb372", sunGlow: "#ff9f62", sunOpacity: .88,
    sunPos: [13.0, 8.7, -35], sunScale: 15.5, sunHalo: .11,
    ridges: [
      { colorTop: "#79bdaf", colorBottom: "#d6f0e8", rim: "#ffffff", opacity: .64, z: -52, base: -18, amp: 13, peaks: 7, seed: 23 },
      { colorTop: "#2f8172", colorBottom: "#79bdaf", rim: "#d8fff4", opacity: .8, z: -35, base: -17, amp: 14, peaks: 5, seed: 29 },
      { colorTop: "#0d4f47", colorBottom: "#2f8172", rim: "#c0f4e2", opacity: .92, z: -20, base: -16, amp: 16, peaks: 4, seed: 31 },
    ],
    ribbons: [
      ["#ff7c57", "#ffb894"], ["#8f72ff", "#cbbaff"], ["#22c9b9", "#8cebdd"],
      ["#ffab4f", "#ffd18d"], ["#ed7fa7", "#ffc1d5"],
    ],
    ribbonOpacity: .58,
    prisms: ["#ffb18f", "#b8a4ff", "#75e2d4", "#ffd692"],
    prismOpacity: .58,
    particles: "#fffaf1", particleOpacity: .42, particleCount: 460,
    route: "#c88a46", rings: true,
  },
  "advanced-dark": {
    complexity: "advanced",
    sky: ["#03060f", "#081827", "#0c3336"],
    horizon: "#0a2c31",
    blobs: [
      ["#1b6b57", .5, .14, .4], ["#3a2f78", .3, .82, .34],
      ["#0d5a63", .38, .56, .6], ["#8a5a2c", .18, .95, .24],
    ],
    sun: "#ffbd82", sunCore: "#ffd9a7", sunGlow: "#f0a15f", sunOpacity: .86,
    sunPos: [9.6, 8.1, -36], sunScale: 11.5, sunHalo: .045,
    ridges: [
      { colorTop: "#175157", colorBottom: "#061820", rim: "#56e0cf", opacity: .82, z: -52, base: -18, amp: 13, peaks: 7, seed: 37 },
      { colorTop: "#0c343d", colorBottom: "#04131a", rim: "#3cc5bd", opacity: .9, z: -34, base: -17, amp: 15, peaks: 5, seed: 41 },
      { colorTop: "#08232b", colorBottom: "#020b0f", rim: "#dcb072", opacity: .97, z: -18, base: -16, amp: 17, peaks: 4, seed: 43 },
    ],
    ribbons: [
      ["#3ce0cc", "#9a8cff"], ["#6d7bff", "#e0b276"], ["#27b8b0", "#8ff0df"],
      ["#b784ff", "#4fd7cf"], ["#e8b273", "#ffd9a0"],
    ],
    ribbonOpacity: .62, additive: true,
    prisms: ["#64ead4", "#a590ff", "#f2bd78", "#8ad9ff"],
    prismOpacity: .74, additivePrisms: true,
    particles: "#e5fff8", particleOpacity: .68, particleCount: 700,
    route: "#f0bf7c", rings: true,
  },
};

const GLOW = (() => {
  let texture = null;
  return () => {
    if (texture) return texture;
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(128, 128, 1, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(.22, "rgba(255,255,255,.85)");
    g.addColorStop(.55, "rgba(255,255,255,.2)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
})();

const SUN_DISC = (() => {
  let texture = null;
  return () => {
    if (texture) return texture;
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(.38, "rgba(255,250,234,.99)");
    g.addColorStop(.58, "rgba(255,232,190,.96)");
    g.addColorStop(.70, "rgba(255,204,146,.78)");
    g.addColorStop(.79, "rgba(255,182,118,.26)");
    g.addColorStop(.88, "rgba(255,170,104,0)");
    g.addColorStop(1, "rgba(255,170,104,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
})();

function skyTexture(palette) {
  const size = 768;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, palette.sky[0]);
  base.addColorStop(.52, palette.sky[1]);
  base.addColorStop(1, palette.sky[2]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const lightSky = palette.sky[0].slice(1, 3).toLowerCase() === "ff";
  ctx.globalCompositeOperation = lightSky ? "source-over" : "lighter";
  for (const [color, x, y, r] of palette.blobs) {
    const g = ctx.createRadialGradient(x * size, y * size, 0, x * size, y * size, r * size);
    g.addColorStop(0, color + (lightSky ? "72" : "55"));
    g.addColorStop(.48, color + (lightSky ? "2e" : "22"));
    g.addColorStop(1, color + "00");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.globalCompositeOperation = "source-over";

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/* ----------------------------------------------------------------- ridges */
function ridgeGeometry(layer) {
  const rand = rng(layer.seed);
  const width = 230;
  const segments = 190;
  const peaks = [];
  for (let i = 0; i < layer.peaks; i++) {
    peaks.push({
      x: (i / (layer.peaks - 1) - .5) * width * .82 + (rand() - .5) * width * .14,
      h: layer.amp * (.5 + rand() * .86),
      w: width * (.07 + rand() * .075),
  });
  }
  const points = [];
  const tops = [];
  const topValues = [];
  for (let i = 0; i <= segments; i++) {
    const x = -width / 2 + (width * i) / segments;
    let h = 0;
    for (const p of peaks) {
      const dx = (x - p.x) / p.w;
      h = Math.max(h, p.h * Math.exp(-dx * dx * 2.1));
    }
    h += Math.sin(x * .55 + layer.seed) * .35 + Math.sin(x * 1.27 + layer.seed * 2) * .18;
    const y = layer.base + h;
    points.push(new THREE.Vector2(x, y));
    tops.push(new THREE.Vector3(x, y, 0));
    topValues.push(y);
  }
  const top = Math.max(...topValues);
  const bottom = layer.base - 28;
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, bottom);
  for (const p of points) shape.lineTo(p.x, p.y);
  shape.lineTo(width / 2, bottom);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cTop = new THREE.Color(layer.colorTop);
  const cBottom = new THREE.Color(layer.colorBottom);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = clamp((pos.getY(i) - bottom) / Math.max(1, top - bottom), 0, 1);
    tmp.copy(cBottom).lerp(cTop, Math.pow(t, 1.35));
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return { geo, tops, width };
}

/* ---------------------------------------------------------------- ribbons */
const RIBBON_VERT = `
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.y += sin(uv.x * 6.2 + uTime * .23 + uPhase) * 1.1;
    p.y += sin(uv.x * 13.0 - uTime * .16 + uPhase * 1.7) * .28;
    p.z += cos(uv.x * 4.4 + uTime * .19 + uPhase) * .9;
    vShade = .5 + .5 * sin(uv.x * 8.0 + uTime * .25 + uPhase);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const RIBBON_FRAG = `
  uniform vec3 uA;
  uniform vec3 uB;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPhase;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    float edge = smoothstep(0.0, .44, vUv.y) * smoothstep(1.0, .56, vUv.y);
    float strands = .62 + .38 * sin(vUv.x * 15.0 - uTime * .22 + uPhase * 2.0);
    float shimmer = pow(.5 + .5 * sin(vUv.x * 30.0 + uTime * .34 + uPhase), 10.0);
    vec3 col = mix(uA, uB, clamp(vUv.x * .82 + vShade * .24, 0.0, 1.0));
    col += shimmer * .34;
    gl_FragColor = vec4(col, edge * (.35 + .42 * strands) * uOpacity);
  }
`;

function makeRibbon(palette, i, count) {
  const phase = i * 1.7 + .4;
  const geometry = new THREE.PlaneGeometry(38 + i * 3, 4.6 + (i % 3) * 1.25, 120, 1);
  const [a, b] = palette.ribbons[i % palette.ribbons.length];
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPhase: { value: phase },
      uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) },
      uOpacity: { value: palette.ribbonOpacity },
    },
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: palette.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  const spread = count > 1 ? i / (count - 1) : .5;
  mesh.position.set(lerp(-7, 12, spread), lerp(9.4, 3.2, spread), -10 - i * 2.6);
  mesh.rotation.z = lerp(.24, -.2, spread);
  mesh.rotation.y = lerp(-.16, .2, spread);
  mesh.userData.baseY = mesh.position.y;
  mesh.userData.phase = phase;
  mesh.userData.ribbon = true;
  return mesh;
}

/* ----------------------------------------------------------------- prisms */
const PRISM_VERT = `
  varying vec3 vNormalView;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const PRISM_FRAG = `
  uniform vec3 uCore;
  uniform vec3 uRim;
  uniform float uOpacity;
  varying vec3 vNormalView;
  varying vec3 vView;
  void main() {
    float f = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vView))), 2.1);
    vec3 col = mix(uCore, uRim, smoothstep(0.0, .9, f));
    gl_FragColor = vec4(col, uOpacity * (.115 + .72 * f));
  }
`;

function makePrism(palette, i) {
  const rand = rng(101 + i * 13);
  const r = .42 + rand() * .9;
  const geometry = new THREE.IcosahedronGeometry(r, 0);
  const color = palette.prisms[i % palette.prisms.length];
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(color).multiplyScalar(.55) },
      uRim: { value: new THREE.Color(color) },
      uOpacity: { value: palette.prismOpacity },
    },
    vertexShader: PRISM_VERT,
    fragmentShader: PRISM_FRAG,
    transparent: true,
    depthWrite: false,
    blending: palette.additivePrisms ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  const angle = rand() * TAU;
  const radius = 7 + rand() * 14;
  mesh.position.set(
    Math.cos(angle) * radius + 4,
    2.5 + rand() * 9.5,
    -7 - rand() * 18
  );
  if (mesh.position.y < 4.5 && mesh.position.x < 2) mesh.position.y += 5;
  mesh.rotation.set(rand() * TAU, rand() * TAU, rand() * TAU);
  mesh.userData = {
    baseY: mesh.position.y,
    phase: rand() * TAU,
    rx: (rand() - .5) * .05,
    ry: (rand() - .5) * .07,
    rise: .1 + rand() * .18,
    prism: true,
  };
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: palette.additivePrisms ? .3 : .2, blending: palette.additivePrisms ? THREE.AdditiveBlending : THREE.NormalBlending })
  );
  mesh.add(edge);
  return mesh;
}

/* -------------------------------------------------------------- glass orbs */
function makeOrb(palette, i) {
  const cfg = i === 0
    ? { r: palette.complexity === "advanced" ? 2.05 : 1.55, x: 3.1, y: 7.9, z: -9 }
    : { r: 1.1, x: 15.6, y: 6.7, z: -13 };
  const color = palette.prisms[(i + 1) % palette.prisms.length];
  const rimColor = palette.prisms[(i + 2) % palette.prisms.length];
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(cfg.r, 40, 28),
    new THREE.ShaderMaterial({
      uniforms: {
        uCore: { value: new THREE.Color(color).multiplyScalar(.20) },
        uRim: { value: new THREE.Color(rimColor) },
        uOpacity: { value: palette.complexity === "advanced" ? .6 : .46 },
      },
      vertexShader: PRISM_VERT,
      fragmentShader: PRISM_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: palette.additivePrisms ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
  );
  mesh.position.set(cfg.x, cfg.y, cfg.z);
  mesh.userData = { orb: true, baseY: cfg.y, phase: i * 2.1, rise: .12 + i * .04 };

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW(), color: new THREE.Color(rimColor), transparent: true,
    opacity: palette.additivePrisms ? .08 : .04,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.setScalar(cfg.r * 1.9);
  mesh.add(halo);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(cfg.r * 1.42, .008, 5, 150),
    new THREE.MeshBasicMaterial({
      color: rimColor, transparent: true, opacity: palette.additivePrisms ? .38 : .22,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  ring.rotation.set(1.18, .28, -.22);
  mesh.add(ring);
  mesh.userData.ring = ring;

  const cage = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.SphereGeometry(cfg.r * 1.005, 12, 8)),
    new THREE.LineBasicMaterial({
      color: rimColor, transparent: true, opacity: palette.additivePrisms ? .11 : .1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  mesh.add(cage);
  return mesh;
}

/* --------------------------------------------------------------- particles */
function makeParticles(palette) {
  const count = palette.particleCount;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const rand = rng(211);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rand() - .5) * 62;
    pos[i * 3 + 1] = -3 + rand() * 26;
    pos[i * 3 + 2] = -38 + rand() * 40;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: palette.complexity === "advanced" ? .145 : .17,
    map: GLOW(),
    color: new THREE.Color(palette.particles),
    transparent: true,
    opacity: palette.particleOpacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.userData = { particles: true };
  return points;
}

/* ------------------------------------------------------------------- route */
function makeRoute(palette) {
  const pts = [
    new THREE.Vector3(-22, 1.1, -19),
    new THREE.Vector3(-12, 3.5, -22),
    new THREE.Vector3(-2, 2.1, -23),
    new THREE.Vector3(7, 4.4, -25),
    new THREE.Vector3(17, 2.6, -26),
    new THREE.Vector3(24, 3.6, -27),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const group = new THREE.Group();
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 130, .022, 5, false),
    new THREE.MeshBasicMaterial({ color: palette.route, transparent: true, opacity: .65, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  group.add(tube);
  for (let i = 0; i < pts.length; i += 2) {
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW(), color: palette.route, transparent: true, opacity: .8,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    dot.position.copy(pts[i]);
    dot.scale.setScalar(.75);
    group.add(dot);
  }
  group.userData = { route: true };
  return group;
}

/* -------------------------------------------------------------------- scene */
export function mountTrailAmbient(host) {
  const canvas = host.querySelector("canvas");
  if (!canvas) throw new Error("ambient canvas missing");

  const root = document.documentElement;
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: true, powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 140);
  camera.position.set(0, 2.2, 18);
  camera.lookAt(0, 1.4, 0);

  const dock = new THREE.Group();
  scene.add(dock);

  let palette = PALETTES["simple-light"];
  let stateKey = "";
  let backgroundTexture = null;
  let ribbons = [];
  let prisms = [];
  let orbs = [];
  let particles = null;
  let reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf = 0;
  let visible = !document.hidden;
  let last = performance.now();
  let elapsed = 0;
  let ready = false;
  let rebuildTimer = 0;
  let disposed = false;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const scroll = { value: 0, target: 0 };

  function currentPalette() {
    const design = root.dataset.design === "advanced" ? "advanced" : "simple";
    const theme = root.dataset.theme === "dark" ? "dark" : "light";
    return { key: `${design}-${theme}`, value: PALETTES[`${design}-${theme}`] };
  }

  function disposeGroup() {
    if (!dock.children.length) return;
    dock.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          for (const value of Object.values(mat)) {
            if (value && value.isTexture && value !== GLOW() && value !== SUN_DISC()) value.dispose();
          }
          mat.dispose();
        }
      }
    });
    dock.clear();
    ribbons = [];
    prisms = [];
    orbs = [];
    particles = null;
  }

  function addSun(p) {
    const light = p.sky[0].slice(1, 3).toLowerCase() === "ff";
    const blend = light ? THREE.NormalBlending : THREE.AdditiveBlending;

    // A wide, low-alpha veil suggests atmosphere without bleaching the scene.
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW(), color: new THREE.Color(p.sunGlow), transparent: true,
      opacity: p.sunHalo, blending: blend, depthWrite: false,
    }));
    halo.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2] - 1);
    halo.scale.setScalar(p.sunScale * 1.45);
    dock.add(halo);

    // The sun itself is a compact, limb-softened disc rather than a white bloom.
    const disk = new THREE.Sprite(new THREE.SpriteMaterial({
      map: SUN_DISC(), color: new THREE.Color(p.sunCore), transparent: true,
      opacity: p.sunOpacity, blending: blend, depthWrite: false,
    }));
    disk.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
    disk.scale.setScalar(p.sunScale * .42);
    dock.add(disk);

    if (p.rings) {
      for (let i = 0; i < 2; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(7.8 + i * 3.1, .009, 5, 160),
          new THREE.MeshBasicMaterial({
            color: p.sunGlow, transparent: true, opacity: .09 - i * .03,
            blending: THREE.AdditiveBlending, depthWrite: false,
          })
        );
        ring.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2] - 2);
        ring.rotation.set(1.15 + i * .18, .25, -.32 + i * .2);
        ring.userData = { haloRing: true, baseRot: ring.rotation.z, speed: .012 + i * .008 };
        dock.add(ring);
      }
    }
  }

  function addRidges(p) {
    p.ridges.forEach((layer, index) => {
      const { geo, tops } = ridgeGeometry(layer);
      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, opacity: layer.opacity,
        depthWrite: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 0, layer.z);
      mesh.renderOrder = index;
      dock.add(mesh);

      const rim = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(tops),
        new THREE.LineBasicMaterial({
          color: layer.rim, transparent: true, opacity: p.complexity === "advanced" ? .3 : .18,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })
      );
      rim.position.copy(mesh.position);
      rim.renderOrder = index + 10;
      dock.add(rim);
    });
  }

  function addRibbons(p) {
    const count = p.complexity === "advanced" ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const ribbon = makeRibbon(p, i, count);
      dock.add(ribbon);
      ribbons.push(ribbon);
    }
  }

  function addPrisms(p) {
    const count = p.complexity === "advanced" ? 13 : 7;
    for (let i = 0; i < count; i++) {
      const prism = makePrism(p, i);
      if (i < 3) {
        prism.scale.set(.62, 2.7, .62);
        prism.position.set(15.5 + i * 2.1, 6.2 + i * 1.5, -8 - i * 2.5);
        prism.rotation.set(.22, .5 + i, .24);
      }
      dock.add(prism);
      prisms.push(prism);
    }
    const orbCount = p.complexity === "advanced" ? 2 : 1;
    for (let i = 0; i < orbCount; i++) {
      const orb = makeOrb(p, i);
      dock.add(orb);
      orbs.push(orb);
    }
  }

  function build() {
    const next = currentPalette();
    palette = next.value;
    stateKey = next.key;

    disposeGroup();
    if (backgroundTexture) backgroundTexture.dispose();
    backgroundTexture = skyTexture(palette);
    scene.background = backgroundTexture;

    addSun(palette);
    addRidges(palette);
    addRibbons(palette);
    addPrisms(palette);
    particles = makeParticles(palette);
    dock.add(particles);
    if (palette.complexity === "advanced") dock.add(makeRoute(palette));

    resize();
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      root.classList.add("ambient-live");
      host.classList.add("ambient-ready");
    }
  }

  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < .8 ? 54 : 42;
    camera.updateProjectionMatrix();
  }

  function update(dt) {
    pointer.x = lerp(pointer.x, pointer.tx, .045);
    pointer.y = lerp(pointer.y, pointer.ty, .045);
    scroll.value = lerp(scroll.value, scroll.target, .05);

    const driftX = Math.sin(elapsed * .045) * .55 + pointer.x * 1.25;
    const driftY = Math.cos(elapsed * .036) * .18 + pointer.y * .45 - scroll.value * .95;
    camera.position.x = driftX;
    camera.position.y = 2.2 + driftY;
    camera.position.z = 18 + scroll.value * 2.2;
    camera.lookAt(0, 1.4 - scroll.value * .35, 0);

    dock.rotation.y = pointer.x * .012;
    dock.rotation.x = pointer.y * .006;

    for (const r of ribbons) {
      if (!r.material.uniforms) continue;
      r.material.uniforms.uTime.value = elapsed;
      r.position.y = r.userData.baseY + Math.sin(elapsed * .28 + r.userData.phase) * .24;
    }
    for (const p of prisms) {
      p.rotation.x += p.userData.rx * dt;
      p.rotation.y += p.userData.ry * dt;
      p.position.y = p.userData.baseY + Math.sin(elapsed * p.userData.rise + p.userData.phase) * .38;
    }
    for (const o of orbs) {
      o.position.y = o.userData.baseY + Math.sin(elapsed * o.userData.rise + o.userData.phase) * .22;
      o.rotation.y += dt * .035;
      if (o.userData.ring) o.userData.ring.rotation.z += dt * .04;
    }
    if (particles) {
      particles.rotation.y = elapsed * .006;
      particles.position.y = Math.sin(elapsed * .06) * .18;
    }
    dock.traverse((obj) => {
      if (obj.userData.haloRing) {
        obj.rotation.z = obj.userData.baseRot + elapsed * obj.userData.speed;
        obj.rotation.x += dt * .002;
      }
    });
  }

  function loop(now) {
    raf = 0;
    if (disposed || !visible) return;
    const dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    elapsed += dt;
    update(dt);
    renderer.render(scene, camera);
    if (!reduced) raf = requestAnimationFrame(loop);
  }

  function start() {
    if (disposed || reduced || !visible) return;
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function scheduleRebuild() {
    clearTimeout(rebuildTimer);
    host.classList.add("ambient-swapping");
    rebuildTimer = setTimeout(() => {
      if (disposed) return;
      build();
      host.classList.remove("ambient-swapping");
      if (!reduced) start();
    }, 190);
  }

  function onAppearance() {
    const next = currentPalette();
    if (next.key === stateKey) return;
    scheduleRebuild();
  }

  function onPointer(e) {
    pointer.tx = clamp((e.clientX / window.innerWidth - .5) * 2, -1, 1);
    pointer.ty = clamp(-(e.clientY / window.innerHeight - .5) * 2, -1, 1);
  }

  function onScroll() {
    scroll.target = clamp(window.scrollY / Math.max(1, window.innerHeight), 0, 1);
  }

  function onVisibility() {
    visible = !document.hidden;
    if (visible) start(); else stop();
  }

  function onResize() {
    resize();
    if (reduced) renderer.render(scene, camera);
  }

  const motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function onMotionChange() {
    reduced = !!(motionQuery && motionQuery.matches);
    if (reduced) { stop(); renderer.render(scene, camera); }
    else start();
  }

  document.addEventListener("tma:appearance", onAppearance);
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  if (motionQuery) {
    if (motionQuery.addEventListener) motionQuery.addEventListener("change", onMotionChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
  }

  build();
  onScroll();
  if (!reduced) start();

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    stop();
    root.classList.remove("ambient-live");
    host.classList.add("ambient-fallback");
  });

  window.addEventListener("pagehide", () => {
    disposed = true;
    stop();
    clearTimeout(rebuildTimer);
    disposeGroup();
    if (backgroundTexture) backgroundTexture.dispose();
    renderer.dispose();
  }, { once: true });

  return { stop, start, rebuild: build };
}
