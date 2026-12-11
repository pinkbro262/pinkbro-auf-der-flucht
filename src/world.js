// Baut die sichtbare 3D-Welt eines Levels: Themen, prozedurale Texturen, Deko, Tore, Schalter, Verstecke.
import * as THREE from 'three';
import { moverOffset } from '../shared/physics.js';

// ───────── Prozedurale Texturen ─────────
const texCache = new Map();
function canvasTex(key, size, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
function noise(g, s, base, amt, n = 900, sz = 3) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const v = (Math.random() - 0.5) * amt;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(Math.random() * s, Math.random() * s, sz, sz);
  }
}
const T = {
  gravel: (c1) => canvasTex('gravel' + c1, 128, (g, s) => noise(g, s, c1, 0.35, 1400, 2)),
  planks: (c1, c2) => canvasTex('planks' + c1, 128, (g, s) => {
    g.fillStyle = c1; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(0, i * 32, s, 30); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, i * 32 + 30, s, 2); g.fillRect((i * 47) % s, i * 32, 2, 30); }
    for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(Math.random() * s, Math.random() * s, 10 + Math.random() * 20, 1); }
  }),
  bricks: (c1, c2) => canvasTex('bricks' + c1, 128, (g, s) => {
    g.fillStyle = c2; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) {
      g.fillStyle = c1; g.globalAlpha = 0.85 + Math.random() * 0.15;
      g.fillRect(x * 32 - (y % 2) * 16 + 1, y * 16 + 1, 30, 14);
    }
    g.globalAlpha = 1;
  }),
  facade: (c1, win) => canvasTex('facade' + c1 + win, 128, (g, s) => {
    noise(g, s, c1, 0.12, 400, 3);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = Math.random() < 0.45 ? win : '#1d2236';
      g.fillRect(x * 32 + 8, y * 32 + 8, 16, 18);
      g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(x * 32 + 8, y * 32 + 8, 16, 3);
    }
  }),
  stripes: (c1, c2, w = 16) => canvasTex('stripes' + c1 + c2 + w, 128, (g, s) => {
    for (let i = 0; i < s / w; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(i * w, 0, w, s); }
  }),
  plate: (c1) => canvasTex('plate' + c1, 128, (g, s) => {
    noise(g, s, c1, 0.12, 300, 2);
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; g.strokeRect(2, 2, s - 4, s - 4);
    g.fillStyle = 'rgba(255,255,255,.35)';
    for (const [x, y] of [[8, 8], [s - 10, 8], [8, s - 10], [s - 10, s - 10]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  }),
  grate: () => canvasTex('grate', 64, (g, s) => {
    g.fillStyle = '#20252e'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#5b6779'; g.lineWidth = 3;
    for (let i = 0; i <= s; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  }),
  hazard: () => canvasTex('hazard', 64, (g, s) => {
    g.fillStyle = '#ffd21f'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#222';
    for (let i = -s; i < s * 2; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 11, 0); g.lineTo(i + 11 - s, s); g.lineTo(i - s, s); g.fill(); }
  }),
  cloud: () => canvasTex('cloud', 128, (g, s) => {
    g.fillStyle = '#f4f7ff'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) { const r = 8 + Math.random() * 22; const grd = g.createRadialGradient(0, 0, 0, 0, 0, r); grd.addColorStop(0, 'rgba(200,215,255,.35)'); grd.addColorStop(1, 'rgba(200,215,255,0)'); g.save(); g.translate(Math.random() * s, Math.random() * s); g.fillStyle = grd; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
  }),
  gold: () => canvasTex('gold', 64, (g, s) => {
    noise(g, s, '#f6c64a', 0.15, 200, 2);
    g.strokeStyle = '#c48a1c'; g.lineWidth = 3; g.strokeRect(1, 1, s - 2, s - 2);
    g.beginPath(); g.moveTo(s / 2, 8); g.lineTo(s - 8, s / 2); g.lineTo(s / 2, s - 8); g.lineTo(8, s / 2); g.closePath(); g.stroke();
  }),
  ice: () => canvasTex('ice', 128, (g, s) => {
    const grd = g.createLinearGradient(0, 0, s, s); grd.addColorStop(0, '#cfefff'); grd.addColorStop(1, '#9bd3f2'); g.fillStyle = grd; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(Math.random() * s, Math.random() * s); g.lineTo(Math.random() * s, Math.random() * s); g.stroke(); }
  }),
  barrier: () => canvasTex('barrier', 64, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < s; i += 8) { g.fillStyle = i % 16 ? 'rgba(255,80,180,.55)' : 'rgba(255,200,240,.9)'; g.fillRect(0, i, s, 4); }
  }),
};

// Weltthemen: Himmel, Licht, Materialien
export const THEMES = [
  { // Rooftops – Abenddämmerung
    sky: ['#ff9a8b', '#ffd5a8', '#5a4f8c'], fog: '#e7a5a0', fogNear: 60, fogFar: 190, sun: '#ffe0c0', sunI: 2.2, hemi: ['#ffd9e8', '#3b3550'], hemiI: 1.1,
    mats: { roof: ['gravel:#8d8a93', 'facade:#b9806b:#ffe08a'], b: ['bricks:#a8584a:#5b3b36'], a: ['gravel:#9a96a0'], brick: ['bricks:#9b4b3c:#4c2a25'], plank: ['planks:#a8794d:#94683f'], metal: ['plate:#8d99a6'], fence: ['planks:#d8d2c5:#bfb8aa'], grass: ['gravel:#5fb65a', 'facade:#9b7a6b:#ffe08a'] },
  },
  { // Strand – Mittagssonne
    sky: ['#4fb6ff', '#bfe8ff', '#2f7bd8'], fog: '#bfe3ff', fogNear: 80, fogFar: 240, sun: '#fff6dc', sunI: 2.8, hemi: ['#e8f6ff', '#d9c08a'], hemiI: 1.2, water: '#2fb2d6',
    mats: { sand: ['gravel:#f1d9a0', 'gravel:#d9bd80'], plank: ['planks:#b88655:#a37547'], cloth: ['stripes:#ff6fae:#ffffff:16'], kiosk: ['stripes:#2fb2d6:#ffffff:24'], lighthouse: ['stripes:#ffffff:#e0434b:32'], metal: ['plate:#9fb0bb'], raft: ['planks:#8a5d33:#744d2a'] },
  },
  { // Geisterjahrmarkt – Nacht
    sky: ['#120d2b', '#3b2366', '#06040f'], fog: '#2a1b4d', fogNear: 30, fogFar: 120, sun: '#9aa6ff', sunI: 0.9, hemi: ['#9d84ff', '#3a2a5a'], hemiI: 1.5, night: true,
    mats: { dirt: ['gravel:#4a3b52'], tentwall: ['stripes:#c0365c:#f1e6d0:20'], tentroof: ['stripes:#6d3cc0:#f1e6d0:20'], mirror: ['plate:#7fa6d9'], rail: ['plate:#d9344a'], plank: ['planks:#6b4b3a:#5a3f31'], metal: ['plate:#6c6f86'], gondola: ['stripes:#ffcf3f:#d9344a:16'] },
  },
  { // Neonfabrik
    sky: ['#0b1020', '#1b2440', '#05070d'], fog: '#151b30', fogNear: 30, fogFar: 130, sun: '#b5c8ff', sunI: 1.1, hemi: ['#8ae4ff', '#2a2440'], hemiI: 1.4, night: true,
    mats: { steel: ['plate:#59606f'], grate: ['grate'], piston: ['hazard'], belt: ['grate'], lift: ['hazard'], ice: ['ice'], reactor: ['plate:#2b8bb0'], tentwall: ['plate:#59606f'] },
  },
  { // Wolkenstation
    sky: ['#7cc6ff', '#e6f6ff', '#5aa0ff'], fog: '#d8ecff', fogNear: 70, fogFar: 260, sun: '#fff1c4', sunI: 2.6, hemi: ['#ffffff', '#9cc4ff'], hemiI: 1.3, clouds: true,
    mats: { cloudp: ['cloud', 'cloud'], gold: ['gold'], basket: ['planks:#b07a3f:#996634'], station: ['plate:#e9eef7'], plank: ['planks:#c9a070:#b48c5f'] },
  },
];

const COMMON = { pad: ['stripes:#ff4fa3:#ffd1ea:12'], move: ['hazard'], gate: ['barrier'], bridge: ['barrier'], a: ['gravel:#9a96a0'], b: ['bricks:#a8584a:#5b3b36'], roof: ['gravel:#8d8a93'], metal: ['plate:#8d99a6'], plank: ['planks:#a8794d:#94683f'] };

function texFrom(spec) {
  const [kind, ...args] = spec.split(':');
  if (kind === 'stripes') return T.stripes(args[0], args[1], +args[2] || 16);
  return T[kind](...args);
}

const matCache = new Map();
function material(theme, worldIdx, key) {
  const k = worldIdx + ':' + key;
  if (matCache.has(k)) return matCache.get(k);
  const spec = theme.mats[key] || COMMON[key] || COMMON.a;
  const mk = (s, side) => {
    const opts = { map: texFrom(s) };
    if (key === 'gate' || key === 'bridge') { Object.assign(opts, { transparent: true, emissive: new THREE.Color(key === 'bridge' ? '#4fd6ff' : '#ff4fa3'), emissiveIntensity: 0.8, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }); }
    if (key === 'pad') { opts.emissive = new THREE.Color('#ff4fa3'); opts.emissiveIntensity = 0.4; }
    if (key === 'reactor') { opts.emissive = new THREE.Color('#29d4ff'); opts.emissiveIntensity = 0.6; }
    if (key === 'mirror') { opts.emissive = new THREE.Color('#3a2a7a'); opts.emissiveIntensity = 0.5; }
    if (key === 'facade' || (side && s.startsWith('facade') && theme.night)) opts.emissiveIntensity = 0.3;
    return new THREE.MeshLambertMaterial(opts);
  };
  const top = mk(spec[0]);
  const side = spec[1] ? mk(spec[1], true) : top;
  const m = spec[1] ? [side, side, top, side, side, side] : top;
  matCache.set(k, m);
  return m;
}

// Box mit weltmaßstäblichen UVs (1 Kachel = 2 m)
function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    uv.setXY(k, uv.getX(k) * dims[f][0] / 2, uv.getY(k) * dims[f][1] / 2);
  }
  return g;
}
function boxMesh(b, mat) {
  const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], d = b.max[2] - b.min[2];
  const m = new THREE.Mesh(boxGeo(w, h, d), mat);
  m.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
  m.castShadow = h < 12; m.receiveShadow = true;
  return m;
}

const L = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const E = (c, i = 1) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: i });

// ───────── Deko-Objekte ─────────
function deco(type, s, theme, rnd) {
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  switch (type) {
    case 'antenna': add(new THREE.CylinderGeometry(0.06, 0.08, 4), L('#9aa4b0'), 0, 2); add(new THREE.BoxGeometry(1.6, 0.06, 0.06), L('#9aa4b0'), 0, 3.2); add(new THREE.BoxGeometry(1.1, 0.06, 0.06), L('#9aa4b0'), 0, 3.6); add(new THREE.SphereGeometry(0.12), E('#ff3355', 2), 0, 4.05); break;
    case 'tank': add(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 12), L('#7b6a5c'), 0, 2.6); add(new THREE.ConeGeometry(1.35, 0.8, 12), L('#5d5048'), 0, 4.1); for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) add(new THREE.CylinderGeometry(0.08, 0.08, 1.5), L('#4d4d4d'), x, 0.75, z); break;
    case 'vent': add(new THREE.BoxGeometry(1.4, 1, 1.4), L('#b7bcc4'), 0, 0.5); add(new THREE.CylinderGeometry(0.5, 0.5, 0.15, 12), L('#6e737a'), 0, 1.05); break;
    case 'tree': add(new THREE.CylinderGeometry(0.15, 0.22, 2), L('#7a5236'), 0, 1); add(new THREE.SphereGeometry(1.3, 10, 8), L('#58b55a'), 0, 2.6); add(new THREE.SphereGeometry(0.9, 10, 8), L('#6fcd5f'), 0.6, 3.1, 0.3); break;
    case 'bench': add(new THREE.BoxGeometry(2, 0.12, 0.6), L('#a8794d'), 0, 0.5); add(new THREE.BoxGeometry(2, 0.5, 0.1), L('#a8794d'), 0, 0.85, -0.3); break;
    case 'palm': {
      for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.2 - i * 0.015, 0.24 - i * 0.015, 0.8), L('#9b6b3d'), Math.sin(i * 0.3) * 0.3 * i * 0.2, 0.4 + i * 0.78);
      for (let i = 0; i < 6; i++) { const leaf = add(new THREE.BoxGeometry(2.6, 0.06, 0.6), L('#3fae4a'), 0, 4.8); leaf.rotation.y = (i / 6) * Math.PI * 2; leaf.rotation.z = -0.35; leaf.position.x = Math.cos(leaf.rotation.y) * 1.1; leaf.position.z = -Math.sin(leaf.rotation.y) * 1.1; }
      add(new THREE.SphereGeometry(0.22), L('#6b4a2a'), 0.2, 4.6, 0.1);
      break;
    }
    case 'umbrella': add(new THREE.CylinderGeometry(0.05, 0.05, 2.6), L('#eee'), 0, 1.3); add(new THREE.ConeGeometry(1.8, 0.7, 10), L(['#ff6fae', '#ffd23f', '#3fc1ff'][Math.floor(rnd() * 3)]), 0, 2.6); break;
    case 'lifeguard': add(new THREE.BoxGeometry(2.4, 1.6, 2.4), L('#ff5252'), 0, 0.8 + 0.6); add(new THREE.ConeGeometry(2, 0.8, 4), L('#ffffff'), 0, 2.6); break;
    case 'icecream': add(new THREE.BoxGeometry(1.6, 1.1, 1), L('#7fd3ff'), 0, 0.55); add(new THREE.ConeGeometry(0.25, 0.6, 8), L('#e5b06a'), 0, 1.4); add(new THREE.SphereGeometry(0.3), L('#ff8fc5'), 0, 1.8); break;
    case 'tent': { const c = add(new THREE.ConeGeometry(3, 3.4, 8), L(['#c0365c', '#6d3cc0', '#2f8f6f', '#d68a1f'][Math.floor(rnd() * 4)]), 0, 1.7); c.material.side = THREE.DoubleSide; add(new THREE.SphereGeometry(0.2), E('#ffd23f', 2), 0, 3.5); break; }
    case 'lantern': add(new THREE.CylinderGeometry(0.06, 0.06, 3), L('#333'), 0, 1.5); add(new THREE.SphereGeometry(0.32, 10, 8), E(theme.night ? '#ffb347' : '#ffe6a8', 2), 0, 3.1); break;
    case 'wheel': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(s, 0.18, 6, 48), E('#ffcf3f', 0.6)); g.add(ring);
      for (let i = 0; i < 12; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.12, s * 2, 0.12), L('#e9e2f0')); sp.rotation.z = (i / 12) * Math.PI; g.add(sp); }
      for (let i = 0; i < 24; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.16), E(i % 2 ? '#ff4fa3' : '#4fd6ff', 2)); const a = (i / 24) * Math.PI * 2; b.position.set(Math.cos(a) * s, Math.sin(a) * s, 0.2); g.add(b); }
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, s + 2, 0.4), L('#8a8098')); leg1.position.set(-2.5, -(s + 2) / 2, -1.6); leg1.rotation.z = -0.2; g.add(leg1);
      const leg2 = leg1.clone(); leg2.position.x = 2.5; leg2.rotation.z = 0.2; g.add(leg2);
      g.position.z -= 1.4; // Rad hinter den Gondeln
      g.userData.spin = 2 * Math.PI / 44;
      return g;
    }
    case 'crate': add(new THREE.BoxGeometry(1.3, 1.3, 1.3), L('#a8794d', { map: T.planks('#a8794d', '#94683f') }), 0, 0.65); break;
    case 'pipe': add(new THREE.CylinderGeometry(0.6, 0.6, 10, 12), L('#7b8699'), 0, 5); add(new THREE.TorusGeometry(0.7, 0.15, 6, 16), E('#29d4ff', 1), 0, 3).rotation.x = Math.PI / 2; break;
    case 'neon': add(new THREE.BoxGeometry(8, 0.25, 0.25), E(['#ff4fa3', '#29d4ff', '#a6ff4f'][Math.floor(rnd() * 3)], 2.5)); break;
    case 'balloon': add(new THREE.SphereGeometry(2.4, 14, 12), L(['#ff6fae', '#ffd23f', '#7fd3ff'][Math.floor(rnd() * 3)]), 0, 3.4); add(new THREE.BoxGeometry(1.4, 0.9, 1.4), L('#a8794d'), 0, -0.5); break;
    case 'windmill': {
      add(new THREE.CylinderGeometry(0.3, 0.5, 6), L('#e9eef7'), 0, 3);
      const rotor = new THREE.Group(); rotor.position.set(0, 6, 0.6); g.add(rotor);
      for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.4, 0.08), L('#ffffff')); bl.position.y = 1.7; const p = new THREE.Group(); p.rotation.z = (i / 3) * Math.PI * 2; p.add(bl); rotor.add(p); }
      g.userData.rotor = rotor;
      break;
    }
    default: break;
  }
  g.scale.setScalar(type === 'wheel' ? 1 : s);
  return g;
}

function hideMesh(style, theme) {
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  switch (style) {
    case 'bush': add(new THREE.SphereGeometry(1.1, 10, 8), L('#4fa84a'), 0, 0.8); add(new THREE.SphereGeometry(0.8, 10, 8), L('#5fc25a'), 0.7, 0.7, 0.3); add(new THREE.SphereGeometry(0.8, 10, 8), L('#3f9a3e'), -0.7, 0.6, -0.2); break;
    case 'barrel': add(new THREE.CylinderGeometry(0.7, 0.7, 1.6, 12), L('#8a5a33', { map: T.planks('#8a5a33', '#7a4f2c') }), 0, 0.8); add(new THREE.TorusGeometry(0.71, 0.05, 4, 16), L('#333'), 0, 0.4).rotation.x = Math.PI / 2; break;
    case 'tent': add(new THREE.BoxGeometry(1.2, 1.4, 0.1), L('#f1e6d0'), 0, 0.7, 2.2); break;
    case 'cloud': for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.8 + Math.random() * 0.4, 10, 8), L('#ffffff'), Math.cos(i) * 0.8, 0.6 + (i % 2) * 0.3, Math.sin(i) * 0.8); break;
    case 'chimney': add(new THREE.BoxGeometry(1.2, 0.9, 0.8), L('#5b3b36', { map: T.bricks('#7b4b3c', '#3c2a25') }), 0, 0.45); add(new THREE.BoxGeometry(0.9, 0.5, 0.1), L('#111'), 0, 0.5, 0.41); break;
    case 'vent': add(new THREE.BoxGeometry(1.4, 1.1, 1.4), L('#b7bcc4', { map: T.grate() }), 0, 0.55); break;
    default: add(new THREE.BoxGeometry(1.4, 1.4, 1.4), L('#a8794d', { map: T.planks('#a8794d', '#94683f') }), 0, 0.7); break;
  }
  return g;
}

function textSprite(text, color = '#fff', bg = 'rgba(30,10,40,.75)') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect(4, 8, 248, 48, 14); g.fill();
  g.fillStyle = color; g.font = 'bold 28px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true }));
  s.scale.set(2.4, 0.6, 1);
  return s;
}

function seeded(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

export class LevelView {
  constructor(scene, level) {
    this.scene = scene;
    this.level = level;
    this.theme = THEMES[level.world];
    this.root = new THREE.Group();
    scene.add(this.root);
    this.movers = []; this.gates = []; this.switches = []; this.hides = []; this.anchors = []; this.checkpoints = []; this.spinners = []; this.water = null;
    const th = this.theme, wi = level.world;
    const rnd = seeded(level.id + 1);
    for (const b of level.solids) this.root.add(boxMesh(b, material(th, wi, b.mat)));
    for (const m of level.movers) {
      const mesh = boxMesh(m.box, material(th, wi, m.mat || m.box.mat));
      mesh.userData.base = mesh.position.clone();
      this.root.add(mesh);
      this.movers.push({ m, mesh });
    }
    for (const g of level.gates) {
      const mesh = boxMesh(g.box, material(th, wi, g.box.mat));
      mesh.castShadow = false;
      this.root.add(mesh);
      this.gates.push({ g, mesh, open: false, k: g.invert ? 0 : 1 });
    }
    for (const s of level.switches) this.switches.push(this.makeSwitch(s));
    for (const h of level.hides) {
      const m = hideMesh(h.style, th);
      m.position.set(...h.p);
      this.root.add(m);
      this.hides.push({ h, mesh: m, wiggle: 0 });
    }
    for (const a of level.anchors) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.12, 8, 20), E('#4fd6ff', 1.6));
      g.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3), new THREE.MeshBasicMaterial({ color: '#4fd6ff', transparent: true, opacity: 0.35 }));
      beam.position.y = -1.5; g.add(beam);
      g.position.set(...a);
      this.root.add(g);
      this.anchors.push({ p: new THREE.Vector3(...a), mesh: g, ring });
    }
    level.checkpoints.slice(1).forEach((c) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2), L('#eee')));
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.04), L('#888'));
      flag.position.set(0.4, 0.8, 0); g.add(flag);
      g.children[0].position.y = 1.1; flag.position.y = 1.9;
      g.position.set(c[0] + 1.2, c[1], c[2]);
      this.root.add(g);
      this.checkpoints.push({ p: c, flag });
    });
    for (const [type, x, y, z, s, rot] of level.deco) {
      const d = deco(type, s, th, rnd);
      d.position.add(new THREE.Vector3(x, y, z));
      d.rotation.y = rot || rnd() * 6.28;
      if (type === 'wheel') d.rotation.y = 0;
      this.root.add(d);
      if (d.userData.spin || d.userData.rotor) this.spinners.push(d);
    }
    this.buildEnvironment(rnd);
  }

  makeSwitch(s) {
    const g = new THREE.Group();
    g.position.set(...s.p);
    let lamp;
    if (s.kind === 'plate') {
      lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.16, 20), E('#ffd23f', 0.3));
      lamp.position.y = 0.08; g.add(lamp);
    } else if (s.kind === 'lever') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), L('#555a66')); base.position.y = 0.4; g.add(base);
      const arm = new THREE.Group(); arm.position.y = 0.8;
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1), L('#ddd')); stick.position.y = 0.55; arm.add(stick);
      lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17), E('#ff4f6a', 1)); lamp.position.y = 1.1; arm.add(lamp);
      arm.rotation.z = 0.6; g.add(arm); g.userData.arm = arm;
    } else {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1, 12), L('#555a66')); post.position.y = 0.5; g.add(post);
      lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.18, 16), E('#ff4f6a', 1)); lamp.position.y = 1.08; g.add(lamp);
    }
    if (s.label) { const t = textSprite(s.label); t.position.y = 2.3; g.add(t); }
    this.root.add(g);
    return { s, mesh: g, lamp, active: false };
  }

  buildEnvironment(rnd) {
    const th = this.theme;
    // Himmelskugel mit Verlauf
    const skyGeo = new THREE.SphereGeometry(400, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(th.sky[2]) }, mid: { value: new THREE.Color(th.sky[0]) }, bot: { value: new THREE.Color(th.sky[1]) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, bot, smoothstep(0.0, -0.3, h)); gl_FragColor = vec4(c, 1.0); }',
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.root.add(this.sky);
    const w = this.level.world;
    if (w === 0) {
      // Skyline
      const mat = L('#4a3f6b', { map: T.facade('#4a3f6b', '#ffcf7a'), emissive: new THREE.Color('#2a2040'), emissiveIntensity: 0.3 });
      for (let i = 0; i < 70; i++) {
        const a = rnd() * Math.PI * 2, r = 90 + rnd() * 80;
        const h = 20 + rnd() * 60, ww = 8 + rnd() * 14;
        const m = new THREE.Mesh(boxGeo(ww, h, ww), mat);
        m.position.set(Math.cos(a) * r, -30 + h / 2, Math.sin(a) * r);
        this.root.add(m);
      }
      const street = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), L('#3a3448'));
      street.rotation.x = -Math.PI / 2; street.position.y = -30; this.root.add(street);
    } else if (w === 1) {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 1, 1), new THREE.MeshLambertMaterial({ color: th.water, transparent: true, opacity: 0.9 }));
      sea.rotation.x = -Math.PI / 2; sea.position.y = -0.3; this.root.add(sea); this.water = sea;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), L('#e6cf95')); floor.rotation.x = -Math.PI / 2; floor.position.y = -4; this.root.add(floor);
      for (let i = 0; i < 8; i++) { const isl = new THREE.Mesh(new THREE.SphereGeometry(14 + rnd() * 10, 12, 8), L('#76c46a')); const a = rnd() * 6.28; isl.position.set(Math.cos(a) * 180, -6, Math.sin(a) * 180); isl.scale.y = 0.4; this.root.add(isl); }
    } else if (w === 2) {
      const moon = new THREE.Mesh(new THREE.SphereGeometry(12, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff4d6', fog: false })); moon.position.set(-120, 110, -200); this.root.add(moon);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), L('#1d1430')); floor.rotation.x = -Math.PI / 2; floor.position.y = -2; this.root.add(floor);
      for (let i = 0; i < 30; i++) { const t = deco('tent', 1, th, rnd); const a = rnd() * 6.28, r = 60 + rnd() * 50; t.position.set(Math.cos(a) * r, -2, Math.sin(a) * r); t.scale.setScalar(2 + rnd() * 2); this.root.add(t); }
      // Lichterketten
      const lights = new THREE.Group();
      for (let i = 0; i < 80; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.15), E(['#ffcf3f', '#ff4fa3', '#4fd6ff'][i % 3], 2)); const a = (i / 80) * Math.PI * 2; b.position.set(Math.cos(a) * 26, 7 + Math.sin(i * 0.8) * 0.6, Math.sin(a) * 26); lights.add(b); }
      this.root.add(lights);
    } else if (w === 3) {
      const wallMat = L('#232a3d', { map: T.plate('#2a3146') });
      const size = 140;
      for (let i = 0; i < 4; i++) { const wall = new THREE.Mesh(boxGeo(size, 60, 2), wallMat); const a = (i / 4) * Math.PI * 2; wall.position.set(Math.sin(a) * size / 2, 20, Math.cos(a) * size / 2); wall.rotation.y = a; this.root.add(wall); }
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), L('#181d2b', { map: T.grate() })); floor.rotation.x = -Math.PI / 2; floor.position.y = -6; this.root.add(floor);
      for (let i = 0; i < 16; i++) { const n = deco('neon', 1, th, rnd); const a = rnd() * 6.28; n.position.set(Math.sin(a) * 68, 6 + rnd() * 30, Math.cos(a) * 68); n.rotation.y = a + Math.PI / 2; n.scale.setScalar(2); this.root.add(n); }
    } else if (w === 4) {
      const cm = L('#ffffff');
      for (let i = 0; i < 60; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(6 + rnd() * 10, 10, 8), cm); const a = rnd() * 6.28, r = 40 + rnd() * 160; c.position.set(Math.cos(a) * r, -18 - rnd() * 20, Math.sin(a) * r); c.scale.y = 0.5; this.root.add(c); }
      for (let i = 0; i < 10; i++) { const b = deco('balloon', 1.5, th, rnd); const a = rnd() * 6.28; b.position.set(Math.cos(a) * 90, 10 + rnd() * 30, Math.sin(a) * 90); this.root.add(b); }
    }
    // Lichter
    const hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemiI);
    this.root.add(hemi);
    const sun = new THREE.DirectionalLight(th.sun, th.sunI);
    sun.position.set(30, 60, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 200;
    sun.shadow.bias = -0.0006;
    this.sun = sun;
    this.root.add(sun); this.root.add(sun.target);
    this.scene.fog = new THREE.Fog(th.fog, th.fogNear, th.fogFar);
    this.scene.background = new THREE.Color(th.sky[0]);
  }

  // jeden Frame
  update(simT, dt, state, focus) {
    for (const { m, mesh } of this.movers) {
      const o = moverOffset(m, simT);
      mesh.position.set(mesh.userData.base.x + o[0], mesh.userData.base.y + o[1], mesh.userData.base.z + o[2]);
    }
    const openSet = new Set(state.gates || []);
    for (const g of this.gates) {
      const open = openSet.has(g.g.id);
      const visible = g.g.invert ? open : !open;
      g.k += ((visible ? 1 : 0) - g.k) * Math.min(1, dt * 8);
      g.mesh.visible = g.k > 0.02;
      g.mesh.scale.y = Math.max(0.02, g.k);
      g.mesh.material.opacity = 0.75 * g.k;
    }
    const act = new Set(state.sw || []);
    for (const s of this.switches) {
      const on = act.has(s.s.id);
      s.lamp.material.color.set(on ? '#4fff7a' : s.s.kind === 'plate' ? '#ffd23f' : '#ff4f6a');
      s.lamp.material.emissive.set(on ? '#4fff7a' : s.s.kind === 'plate' ? '#ffd23f' : '#ff4f6a');
      s.lamp.material.emissiveIntensity = on ? 1.6 : 0.5 + Math.sin(simT * 4) * 0.2;
      if (s.mesh.userData.arm) s.mesh.userData.arm.rotation.z += ((on ? -0.6 : 0.6) - s.mesh.userData.arm.rotation.z) * Math.min(1, dt * 10);
    }
    for (const a of this.anchors) { a.ring.rotation.y += dt * 2; a.ring.scale.setScalar(1 + Math.sin(simT * 3) * 0.08); }
    for (const h of this.hides) {
      if (h.wiggle > 0) { h.wiggle -= dt; h.mesh.rotation.z = Math.sin(h.wiggle * 40) * 0.06 * h.wiggle; h.mesh.scale.y = 1 + Math.sin(h.wiggle * 30) * 0.04; }
    }
    for (const s of this.spinners) {
      if (s.userData.spin) s.rotation.z = simT * s.userData.spin;
      if (s.userData.rotor) s.userData.rotor.rotation.z += dt * 2;
    }
    if (this.water) this.water.position.y = -0.3 + Math.sin(simT * 0.8) * 0.08;
    if (focus) {
      this.sun.position.set(focus.x + 30, focus.y + 60, focus.z + 20);
      this.sun.target.position.copy(focus);
      this.sky.position.copy(focus);
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose(); });
  }
}
