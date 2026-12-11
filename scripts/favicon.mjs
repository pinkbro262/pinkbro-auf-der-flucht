import fs from 'node:fs';
import { PNG } from 'pngjs';
const s = JSON.parse(fs.readFileSync('src/sprites.json', 'utf8')).pinkbro;
const px = 2, size = Math.max(s.w, s.h) * px;
const png = new PNG({ width: size, height: size });
const ox = Math.floor((size - s.w * px) / 2), oy = Math.floor((size - s.h * px) / 2);
s.rows.forEach((r, y) => [...r].forEach((c, x) => {
  const v = parseInt(c, 36); if (!v) return;
  const col = s.palette[v - 1];
  for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < px; dx++) {
    const i = ((oy + y * px + dy) * size + ox + x * px + dx) * 4;
    png.data[i] = col >> 16; png.data[i + 1] = (col >> 8) & 255; png.data[i + 2] = col & 255; png.data[i + 3] = 255;
  }
}));
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/favicon.png', PNG.sync.write(png));
console.log('favicon', size);
