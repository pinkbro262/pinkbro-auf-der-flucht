import { LEVELS } from '../shared/levels.js';
import { Sim } from '../shared/sim.js';
import { solidsAt, groundBelow } from '../shared/physics.js';
let problems = 0;
for (const L of LEVELS) {
  const solids = solidsAt(L, 0, {});
  const allOpen = solidsAt(L, 0, Object.fromEntries(L.gates.map(g => [g.id, true])));
  const chk = (what, p, s = solids) => {
    const g = groundBelow(s, p[0], p[2], p[1] + 0.6, 0.1);
    if (!(g > p[1] - 0.7)) { console.log(`  L${L.id + 1} ${L.name}: ${what} at ${p} ground=${g}`); problems++; }
  };
  chk('spawn', L.spawn);
  L.bots.forEach((b, i) => chk('bot ' + b.type, b.p, allOpen));
  L.switches.forEach(s => chk('switch ' + s.id, s.p));
  L.hides.forEach((h, i) => chk('hide ' + i, h.p, allOpen));
  L.checkpoints.forEach((c, i) => chk('cp ' + i, c, allOpen));
  // Simulation mit einem Spieler, der zum ersten Bot läuft
  const sim = new Sim(L, { solo: true });
  sim.addPlayer(1, { slot: 0, role: 'treiber' });
  let resp = 0;
  for (let i = 0; i < 20 * 40; i++) {
    const b = sim.bots.find(b => b.state !== 7);
    const pl = sim.players.get(1);
    if (b) { const d = [b.p[0] - pl.p[0], b.p[2] - pl.p[2]]; const l = Math.hypot(...d) || 1; pl.p = [pl.p[0] + d[0] / l * 0.3, b.p[1], pl.p[2] + d[1] / l * 0.3]; }
    sim.step(0.05);
    resp += sim.events.filter(e => e.e === 'respawn').length;
    sim.events = [];
  }
  console.log(`L${L.id + 1} ${L.code} ${L.name}: bots ${sim.total}, hides ${L.hides.length}, switches ${L.switches.length}, respawns in 40s: ${resp}`);
}
console.log('problems', problems);
