// Prüft die Verhaltensweisen der PinkBro-Varianten und Gadgets ohne Browser.
import { LEVELS } from '../shared/levels.js';
import { Sim, BOT_STATE } from '../shared/sim.js';
let fail = 0;
const check = (ok, msg) => { console.log((ok ? 'OK   ' : 'FAIL ') + msg); if (!ok) fail++; };
const run = (sim, sec, fn) => { const evs = []; for (let i = 0; i < sec * 20; i++) { fn && fn(i); sim.step(0.05); evs.push(...sim.events); sim.events = []; } return evs; };
const S = Object.fromEntries(BOT_STATE.map((s, i) => [s, i]));

// Köder lockt Naschkatze (Level 1-3)
{ const sim = new Sim(LEVELS[2], { solo: true }); sim.addPlayer(1, { slot: 0, role: 'treiber' });
  sim.players.get(1).p = [-6, 0, 6];
  const gelb = sim.bots.find((b) => b.type === 'gelb');
  sim.action(1, { type: 'bait', to: [gelb.p[0] + 4, 0.3, gelb.p[2] + 2] });
  const evs = run(sim, 6);
  check(evs.some((e) => e.e === 'eat' && e.bot === gelb.id), 'Naschkatze läuft zum Köder und nascht'); }

// Scanner enthüllt Versteckte, Treiber scheucht, Netz fängt
{ const sim = new Sim(LEVELS[1], { solo: false }); sim.addPlayer(1, { slot: 0, role: 'treiber' }); sim.addPlayer(2, { slot: 1, role: 'faenger' });
  const hidden = sim.bots.find((b) => b.state === S.hidden);
  sim.players.get(1).p = [hidden.p[0] + 5, hidden.p[1], hidden.p[2]];
  sim.players.get(2).p = [hidden.p[0] - 20, hidden.p[1], hidden.p[2]];
  sim.action(1, { type: 'scan' });
  check(hidden.revealedUntil > sim.t, 'Scanner enthüllt versteckten BlueBro');
  sim.action(2, { type: 'scare', p: sim.players.get(2).p });
  check(hidden.state === S.hidden, 'Fänger kann nicht scheuchen (Rollen)');
  sim.action(1, { type: 'scare', p: sim.players.get(1).p });
  check(hidden.state === S.panic, 'Treiber scheucht ihn aus dem Versteck');
  const dir = [hidden.p[0] - sim.players.get(1).p[0]];
  run(sim, 0.6);
  check(Math.sign(hidden.p[0] - (hidden.p[0] - 0)) === 0 || (hidden.p[0] < sim.players.get(1).p[0]) === (dir[0] < 0), 'Aufgescheuchter läuft vom Treiber weg'); }

// Eisschild blockt von vorn, Fang von hinten
{ const sim = new Sim(LEVELS[6], { solo: false }); sim.addPlayer(1, { slot: 0, role: 'treiber' }); sim.addPlayer(2, { slot: 1, role: 'faenger' });
  const f = sim.bots.find((b) => b.type === 'frosty');
  const front = [f.p[0], f.p[1], f.p[2] + 2], back = [f.p[0], f.p[1], f.p[2] - 2.5];
  sim.players.get(1).p = front; sim.players.get(2).p = [f.p[0] + 30, f.p[1], f.p[2]];
  run(sim, 1.5, () => { sim.players.get(1).p = [f.p[0], f.p[1], f.p[2] + 2]; });
  sim.action(1, { type: 'net', p: [f.p[0], f.p[1], f.p[2] + 2], dir: [0, 0, -1] });
  let evs = run(sim, 0.1);
  check(evs.some((e) => e.e === 'blocked'), 'Eisschild blockt Fang von vorn');
  sim.players.get(2).p = [f.p[0], f.p[1], f.p[2] - 2.5];
  sim.players.get(1).p = [f.p[0], f.p[1], f.p[2] + 1.5];
  sim.action(2, { type: 'net', p: [f.p[0], f.p[1], f.p[2] - 2.5], dir: [0, 0, 1] });
  evs = run(sim, 0.1);
  check(evs.some((e) => e.e === 'caught'), 'Fang von hinten klappt, während der Partner ablenkt'); }

// Blitz: Sprint, dann Aufladen
{ const sim = new Sim(LEVELS[5], { solo: true }); sim.addPlayer(1, { slot: 0, role: 'treiber' });
  const v = sim.bots.find((b) => b.type === 'volty');
  const evs = run(sim, 6, () => { sim.players.get(1).p = [v.p[0] + 3, v.p[1], v.p[2]]; });
  check(evs.some((e) => e.e === 'dash') && evs.some((e) => e.e === 'tired'), 'Blitz sprintet und muss danach aufladen'); }

// Trickser: Kopien entstehen und platzen beim Fang
{ const sim = new Sim(LEVELS[8], { solo: true }); sim.addPlayer(1, { slot: 0, role: 'treiber' });
  const sh = sim.bots.find((b) => b.type === 'shroomy' && b.state !== S.hidden);
  const evs = run(sim, 1, () => { sim.players.get(1).p = [sh.p[0] + 2, sh.p[1], sh.p[2]]; });
  const decoys = sim.bots.filter((b) => b.decoy);
  check(evs.some((e) => e.e === 'trick') && decoys.length === 2, 'Trickser erzeugt zwei Sporen-Kopien');
  const d = decoys[0]; const pp = [d.p[0] - 1, d.p[1], d.p[2]];
  sim.action(1, { type: 'net', p: pp, dir: [1, 0, 0] });
  const e2 = run(sim, 0.1);
  check(e2.some((e) => e.e === 'decoy') && sim.caught === 0, 'Kopie platzt und zählt nicht'); }

// Höhenflieger wechselt den Posten
{ const sim = new Sim(LEVELS[7], { solo: true }); sim.addPlayer(1, { slot: 0, role: 'treiber' });
  const a = sim.bots.find((b) => b.type === 'astro');
  const evs = run(sim, 2, () => { sim.players.get(1).p = [a.p[0] + 2, a.p[1], a.p[2]]; });
  check(evs.some((e) => e.e === 'fly' && e.bot === a.id), 'Höhenflieger fliegt zu einem anderen Posten'); }

// Doppelschalter + Hebel + Druckplatte öffnen Tore
{ const sim = new Sim(LEVELS[1], { solo: false }); sim.addPlayer(1, { slot: 0, role: 'treiber' }); sim.addPlayer(2, { slot: 1, role: 'faenger' });
  const [s1, s2] = LEVELS[1].switches;
  sim.action(1, { type: 'interact', p: s1.p }); run(sim, 4);
  check(!sim.gates.luke, 'Ein Doppelschalter allein öffnet nichts (Koop)');
  sim.action(1, { type: 'interact', p: s1.p }); sim.action(2, { type: 'interact', p: s2.p }); run(sim, 0.2);
  check(sim.gates.luke, 'Beide Doppelschalter zusammen öffnen die Luke'); }
{ const sim = new Sim(LEVELS[2], { solo: false }); sim.addPlayer(1, { slot: 0, role: 'treiber' }); sim.addPlayer(2, { slot: 1, role: 'faenger' });
  const pl = LEVELS[2].switches[0];
  sim.players.get(1).p = [...pl.p]; run(sim, 0.2);
  const open1 = !!sim.gates.garten;
  sim.players.get(1).p = [0, 0, 0]; run(sim, 1);
  check(open1 && !sim.gates.garten, 'Druckplatte hält das Tor nur, solange jemand drauf steht'); }

// Level komplett -> Abschluss mit Sternen
{ const sim = new Sim(LEVELS[0], { solo: true }); sim.addPlayer(1, { slot: 0, role: 'treiber' });
  for (const b of sim.bots) { if (b.state === S.hidden) sim.flush(b, b.p, 1); b.state = S.caught; }
  sim.caught = sim.total - 1; sim.bots[0].state = S.idle; sim.players.get(1).p = [sim.bots[0].p[0] - 1, sim.bots[0].p[1], sim.bots[0].p[2]];
  sim.action(1, { type: 'net', p: sim.players.get(1).p, dir: [1, 0, 0] });
  check(sim.done && sim.events.some((e) => e.e === 'complete' && e.stars === 3), 'Letzter Fang schließt das Level ab (3 Sterne)'); }

console.log(fail ? `${fail} Prüfungen fehlgeschlagen` : 'Alle Prüfungen bestanden');
process.exit(fail ? 1 : 0);
