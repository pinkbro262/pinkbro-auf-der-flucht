// Wandelt die PinkBro-Pixelgrafiken in art/ in kompakte Voxel-Raster (src/sprites.json) um.
// Hintergrund wird per Flood-Fill vom Bildrand entfernt, die Zellgröße automatisch erkannt.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const ART = path.resolve('art');
const OUT = path.resolve('src/sprites.json');
const files = fs.readdirSync(ART).filter((f) => f.endsWith('.png'));

function load(file) {
  const png = PNG.sync.read(fs.readFileSync(path.join(ART, file)));
  return png;
}

function px(png, x, y) {
  const i = (y * png.width + x) * 4;
  return [png.data[i], png.data[i + 1], png.data[i + 2], png.data[i + 3]];
}
const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

function backgroundMask(png) {
  const { width: w, height: h } = png;
  const bg = new Uint8Array(w * h);
  const ref = px(png, 0, 0);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push([x, 0], [x, h - 1]);
  for (let y = 0; y < h; y++) stack.push([0, y], [w - 1, y]);
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const k = y * w + x;
    if (bg[k]) continue;
    const c = px(png, x, y);
    if (c[3] > 40 && dist(c, ref) > 60) continue;
    bg[k] = 1;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return bg;
}

function estimateCell(png, bg) {
  // häufigste Lauflänge gleicher Farbe (horizontal) zwischen 8 und 80 px
  const hist = new Map();
  for (let y = 0; y < png.height; y += 3) {
    let run = 1;
    let prev = px(png, 0, y);
    for (let x = 1; x < png.width; x++) {
      const c = px(png, x, y);
      if (dist(c, prev) < 40 && !bg[y * png.width + x]) run++;
      else {
        if (run >= 8 && run <= 80) hist.set(run, (hist.get(run) || 0) + 1);
        run = 1;
      }
      prev = c;
    }
  }
  // Läufe sind Vielfache der Zellgröße: finde Größe mit höchster Abdeckung
  let best = 20, bestScore = -1;
  for (let s = 8; s <= 60; s++) {
    let score = 0;
    for (const [len, n] of hist) {
      const m = len / s;
      const err = Math.abs(m - Math.round(m));
      if (Math.round(m) >= 1 && err < 0.12) score += n * Math.min(4, Math.round(m)) ** 0.3;
    }
    score *= Math.pow(s, 0.35); // größere Zellen bevorzugen (sonst gewinnt s/2)
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return best;
}

const sprites = {};
for (const file of files) {
  const name = file.replace('.png', '');
  const png = load(file);
  const bg = backgroundMask(png);
  let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
  for (let y = 0; y < png.height; y++)
    for (let x = 0; x < png.width; x++)
      if (!bg[y * png.width + x]) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
  const cell = estimateCell(png, bg);
  const gw = Math.max(1, Math.round((maxX - minX + 1) / cell));
  const gh = Math.max(1, Math.round((maxY - minY + 1) / cell));
  const cw = (maxX - minX + 1) / gw, ch = (maxY - minY + 1) / gh;
  const palette = [];
  const rows = [];
  for (let gy = 0; gy < gh; gy++) {
    const row = [];
    for (let gx = 0; gx < gw; gx++) {
      // Mehrheitsfarbe im inneren Bereich der Zelle
      const counts = new Map();
      let bgCount = 0, total = 0;
      for (let sy = 0.25; sy <= 0.75; sy += 0.125)
        for (let sx = 0.25; sx <= 0.75; sx += 0.125) {
          const x = Math.floor(minX + (gx + sx) * cw), y = Math.floor(minY + (gy + sy) * ch);
          total++;
          if (bg[y * png.width + x]) { bgCount++; continue; }
          const c = px(png, x, y);
          const key = ((c[0] >> 3) << 10) | ((c[1] >> 3) << 5) | (c[2] >> 3);
          const e = counts.get(key) || { n: 0, c };
          e.n++; counts.set(key, e);
        }
      if (bgCount > total / 2) { row.push(0); continue; }
      let top = null;
      for (const e of counts.values()) if (!top || e.n > top.n) top = e;
      const hex = (top.c[0] << 16) | (top.c[1] << 8) | top.c[2];
      // Palette mit Toleranz zusammenfassen
      let idx = palette.findIndex((p) => dist([p >> 16, (p >> 8) & 255, p & 255], top.c) < 36);
      if (idx < 0) { palette.push(hex); idx = palette.length - 1; }
      row.push(idx + 1);
    }
    rows.push(row);
  }
  sprites[name] = { w: gw, h: gh, palette, rows: rows.map((r) => r.map((v) => v.toString(36)).join('')) };
  console.log(`${name}: cell ${cell}px -> ${gw}x${gh}, ${palette.length} Farben`);
}
fs.writeFileSync(OUT, JSON.stringify(sprites));
console.log('->', OUT);
