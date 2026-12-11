// Baut aus den PinkBro-Pixelgrafiken (sprites.json) dreidimensionale Voxel-Figuren.
import * as THREE from 'three';
import SPRITES from './sprites.json';

const cache = new Map();

function grid(name) {
  const s = SPRITES[name];
  return s.rows.map((r) => [...r].map((c) => parseInt(c, 36)));
}

// Liefert eine BufferGeometry (Ursprung: Fußmitte, Blick +Z) mit Vertexfarben.
export function voxelGeometry(name, height = 1.6, depthLayers = 4) {
  const key = name + ':' + height;
  if (cache.has(key)) return cache.get(key);
  const s = SPRITES[name];
  const g = grid(name);
  const H = s.h, W = s.w;
  const vs = height / H;
  const colors = s.palette.map((hex) => new THREE.Color(hex).convertSRGBToLinear());
  const pos = [], nor = [], col = [];
  // Tiefe: Umrisslinien und Körper bekommen volle Tiefe; dunkle Konturfarbe etwas weniger
  const filled = (x, y, z) => x >= 0 && y >= 0 && x < W && y < H && z >= 0 && z < depthLayers && g[y][x] > 0 && depthAt(x, y) > z;
  const depthCache = new Map();
  function depthAt(x, y) {
    const k = x + ',' + y;
    if (depthCache.has(k)) return depthCache.get(k);
    // Rundung: Pixel nah am Rand sind dünner -> wirkt plastischer
    let edge = 0;
    for (let r = 1; r <= 2; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || g[ny][nx] === 0) edge = Math.max(edge, 3 - r);
    }
    const d = Math.max(2, depthLayers + 2 - edge);
    depthCache.set(k, d);
    return d;
  }
  const D = depthLayers + 2;
  const faces = [
    { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
    { n: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
    { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const ci = g[y][x];
      if (!ci) continue;
      const depth = depthAt(x, y);
      const z0 = (D - depth) / 2; // zentriert
      for (let z = 0; z < depth; z++) {
        const zz = z0 + z;
        for (const f of faces) {
          const [nx, ny, nz] = f.n;
          // Nachbar prüfen (Bildkoordinate y zeigt nach unten)
          const ox = x + nx, oy = y - ny;
          let occluded;
          if (nz !== 0) occluded = z + nz >= 0 && z + nz < depth;
          else if (ox < 0 || oy < 0 || ox >= W || oy >= H || g[oy][ox] === 0) occluded = false;
          else {
            const od = depthAt(ox, oy), oz0 = (D - od) / 2;
            occluded = zz >= oz0 && zz + 1 <= oz0 + od;
          }
          if (occluded) continue;
          // Rückseite: Gesicht weglassen -> Körperfarbe
          let c = colors[ci - 1];
          if (nz === -1 && isFaceDetail(g, x, y, s)) c = colors[bodyIndex(s, g) - 1];
          const shade = ny === 1 ? 1.08 : ny === -1 ? 0.6 : nx !== 0 ? 0.82 : 1;
          const quad = f.c.map(([a, b, cc]) => [(x + a - W / 2) * vs, (H - y - 1 + b) * vs, (zz + cc - D / 2) * vs]);
          for (const idx of [0, 1, 2, 0, 2, 3]) {
            pos.push(...quad[idx]);
            nor.push(nx, ny, nz);
            col.push(c.r * shade, c.g * shade, c.b * shade);
          }
        }
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  cache.set(key, geo);
  return geo;
}

// häufigste Farbe = Körperfarbe
const bodyCache = new Map();
function bodyIndex(s, g) {
  if (bodyCache.has(s)) return bodyCache.get(s);
  const cnt = new Map();
  for (const r of g) for (const c of r) if (c) cnt.set(c, (cnt.get(c) || 0) + 1);
  let best = 1, bn = 0;
  for (const [c, n] of cnt) if (n > bn) { bn = n; best = c; }
  bodyCache.set(s, best);
  return best;
}
function isFaceDetail(g, x, y, s) {
  // dunkle Pixel im Inneren (Augen, Mund) – umgeben von Nicht-Hintergrund
  const c = s.palette[g[y][x] - 1];
  const lum = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
  if (lum > 60) return false;
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
    const nx = x + dx, ny = y + dy;
    if (ny < 0 || nx < 0 || ny >= g.length || nx >= g[0].length || g[ny][nx] === 0) return false;
  }
  return true;
}

export const voxelMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });

export function makeCharacter(name, height) {
  const geo = voxelGeometry(name, height);
  const mesh = new THREE.Mesh(geo, voxelMaterial);
  mesh.castShadow = true;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.add(mesh);
  root.add(body);
  root.userData.body = body;
  root.userData.mesh = mesh;
  return root;
}

// Kleines 2D-Symbol der Figur als Data-URL (für HUD und Menüs)
const iconCache = new Map();
export function spriteIcon(name, px = 4) {
  const k = name + px;
  if (iconCache.has(k)) return iconCache.get(k);
  const s = SPRITES[name];
  const g = grid(name);
  const c = document.createElement('canvas');
  c.width = s.w * px; c.height = s.h * px;
  const x = c.getContext('2d');
  for (let yy = 0; yy < s.h; yy++) for (let xx = 0; xx < s.w; xx++) {
    const v = g[yy][xx];
    if (!v) continue;
    x.fillStyle = '#' + s.palette[v - 1].toString(16).padStart(6, '0');
    x.fillRect(xx * px, yy * px, px, px);
  }
  const url = c.toDataURL();
  iconCache.set(k, url);
  return url;
}
