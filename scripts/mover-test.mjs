// Prüft, dass Figuren auf allen beweglichen Plattformen stehen bleiben – auch bei
// ungleichmäßigen Frames (dt gekappt, Ruckler, nachgeführte Uhr wie im Client).
import { LEVELS } from '../shared/levels.js';
import { stepBody, solidsAt, moverBox } from '../shared/physics.js';
import { PLAYER } from '../shared/constants.js';

let fails = 0, total = 0;
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

for (const level of LEVELS) {
  level.movers.forEach((m, mi) => {
    for (const mode of ['smooth', 'rough']) {
      for (const phase of [0, 0.23, 0.61]) {
        total++;
        const r = rng(mi * 97 + Math.round(phase * 100) + (mode === 'rough' ? 7 : 0));
        let t = 10 + phase * m.period;
        const mb = moverBox(m, t);
        const cx = (mb.min[0] + mb.max[0]) / 2, cz = (mb.min[2] + mb.max[2]) / 2;
        const body = { p: [cx, mb.max[1], cz], v: [0, 0, 0], hw: PLAYER.hw, h: PLAYER.h, onGround: true, ground: mb };
        let bad = null;
        for (let i = 0; i < 600; i++) {
          let real = 1 / 60, dt = real;
          if (mode === 'rough') {
            real = r() < 0.05 ? 0.1 + r() * 0.4 : 1 / 30 + r() * 0.02; // Ruckler
            dt = Math.min(0.1, real);                                   // Client kappt dt
            if (i % 40 === 0) real += (r() - 0.5) * 0.06;               // Uhr wird nachgeführt
          }
          t += real;
          stepBody(body, dt, level, t, {}, solidsAt(level, t, {}));
          const now = moverBox(m, t);
          const onIt = body.p[0] > now.min[0] - 0.2 && body.p[0] < now.max[0] + 0.2 && body.p[2] > now.min[2] - 0.2 && body.p[2] < now.max[2] + 0.2;
          if (!onIt || Math.abs(body.p[1] - now.max[1]) > 0.05) {
            // Eine andere Fläche darf die Figur abstreifen (z. B. Wand) – nur echtes Durchfallen zählt
            if (body.onGround && body.ground && !body.ground.mover) break;
            bad = `i=${i} y=${body.p[1].toFixed(2)} top=${now.max[1].toFixed(2)} onIt=${onIt}`; break;
          }
        }
        if (bad) { fails++; console.log(`FAIL ${level.code} mover#${mi} ${mode} phase=${phase}: ${bad}`); }
      }
    }
  });
}
console.log(fails ? `${fails}/${total} Fahrten fehlgeschlagen` : `Alle ${total} Plattform-Fahrten ok`);
process.exit(fails ? 1 : 0);
