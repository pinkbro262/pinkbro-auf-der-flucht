// Prüft jedes Sprungpolster: Springt man (in normalem Lauftempo) in eine der 32 Richtungen,
// muss man auf einer höheren Fläche landen können – und darf sich nicht den Kopf stoßen.
import { LEVELS } from '../shared/levels.js';
import { stepBody, solidsAt } from '../shared/physics.js';
import { PLAYER } from '../shared/constants.js';

const DT = 1 / 60;

// Simuliert einen Sprung vom Polster: Figur läuft mit Geschwindigkeit speed in Richtung dir.
export function bounceFrom(level, pad, dir, speed = PLAYER.walk, gates = {}) {
  const cx = (pad.min[0] + pad.max[0]) / 2, cz = (pad.min[2] + pad.max[2]) / 2;
  const body = { p: [cx, pad.max[1] + 0.02, cz], v: [dir[0] * speed, -1, dir[1] * speed], hw: PLAYER.hw, h: PLAYER.h, onGround: false, ground: null, padStep: true };
  let bounced = false, apex = -Infinity, bumped = false;
  for (let i = 0; i < 400; i++) {
    const t = i * DT;
    const k = body.onGround ? 16 : 4.5;
    body.v[0] += (dir[0] * speed - body.v[0]) * Math.min(1, k * DT);
    body.v[2] += (dir[1] * speed - body.v[2]) * Math.min(1, k * DT);
    const vy = body.v[1];
    stepBody(body, DT, level, t, gates, solidsAt(level, t, gates));
    if (body.bounced) { bounced = true; body.bounced = false; }
    if (bounced && vy > 2 && body.v[1] === 0 && !body.onGround) bumped = true;
    apex = Math.max(apex, body.p[1]);
    if (bounced && body.onGround && i > 5) return { land: body.ground.max[1], apex, bumped, p: body.p.slice() };
    if (body.p[1] < level.killY) return { land: -Infinity, apex, bumped };
  }
  return { land: -Infinity, apex, bumped };
}

let fails = 0;
for (const level of LEVELS) {
  const pads = level.solids.filter((s) => s.bounce);
  pads.forEach((pad, pi) => {
    // Einmal mit geschlossenen, einmal mit offenen Toren (manche Polster gibt erst ein Schalter frei)
    const openAll = Object.fromEntries(level.gates.map((g) => [g.id, true]));
    let best = -Infinity, bumps = Infinity;
    for (const gates of [{}, openAll]) {
      let b = 0;
      for (let a = 0; a < 32; a++) {
        const ang = (a / 32) * Math.PI * 2;
        const r = bounceFrom(level, pad, [Math.cos(ang), Math.sin(ang)], PLAYER.walk, gates);
        if (r.bumped) b++;
        if (r.land > best) best = r.land;
      }
      bumps = Math.min(bumps, b);
    }
    const gain = best - pad.max[1];
    const ok = (pad.fun || gain > 0.9) && bumps === 0;
    if (!ok) fails++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${level.code} Polster#${pi} bei (${((pad.min[0] + pad.max[0]) / 2).toFixed(1)}, ${pad.max[1].toFixed(2)}, ${((pad.min[2] + pad.max[2]) / 2).toFixed(1)}) Kraft ${pad.bounce}: höchste Landung +${gain.toFixed(2)} m, Kopfstöße ${bumps}/32`);
  });
}
console.log(fails ? `${fails} Polster mit Problemen` : 'Alle Sprungpolster ok');
process.exit(fails ? 1 : 0);
