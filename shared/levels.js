// 20 Levels in 5 Welten. Jede Level-Funktion baut Geometrie, Verstecke, Aufgaben und PinkBros.
import { makeBox } from './physics.js';

class B {
  constructor() {
    this.solids = []; this.movers = []; this.gates = []; this.switches = [];
    this.hides = []; this.perches = []; this.anchors = []; this.bots = []; this.tips = [];
    this.checkpoints = []; this.deco = []; this.spawn = [0, 0, 0];
  }
  // Plattform mit Oberkante "top"
  plat(x, z, w, d, top, o = {}) {
    const h = o.h ?? 1;
    const b = makeBox(x, top - h / 2, z, w, h, d, { mat: o.mat || 'a' });
    if (o.bounce) b.bounce = o.bounce;
    this.solids.push(b);
    return b;
  }
  // Wand/Block von bottom bis top
  block(x, z, w, d, bottom, top, mat = 'b') {
    const b = makeBox(x, (bottom + top) / 2, z, w, top - bottom, d, { mat });
    this.solids.push(b);
    return b;
  }
  pad(x, z, top, power = 19, o = {}) { const b = this.plat(x, z, 1.8, 1.8, top + 0.25, { h: 0.5, mat: 'pad', bounce: power }); if (o.fun) b.fun = true; return b; } // fun: nur zum Hüpfen, führt nirgends hin
  mover(w, d, path, period, o = {}) {
    const [x, top, z] = path[0];
    const h = o.h ?? 0.6;
    const box = makeBox(x, top - h / 2, z, w, h, d, { mat: o.mat || 'move' });
    this.movers.push({ box, path: path.map((p) => [p[0], p[1] - h / 2, p[2]]), period, phase: o.phase || 0, loop: !!o.loop });
  }
  // invert: Brücke, die erst bei offenem Tor erscheint
  gate(id, x, z, w, d, bottom, top, invert = false) {
    this.gates.push({ id, invert, box: makeBox(x, (bottom + top) / 2, z, w, top - bottom, d, { mat: invert ? 'bridge' : 'gate', gate: id }) });
  }
  // kind: lever (öffnet für dur s, 0 = dauerhaft), dual (alle Schalter der Gruppe gleichzeitig), plate (offen solange jemand drauf steht)
  sw(id, kind, x, y, z, gate, o = {}) { this.switches.push({ id, kind, p: [x, y, z], gate, group: o.group || gate, dur: o.dur ?? 0, label: o.label }); }
  hide(x, y, z, style) { this.hides.push({ p: [x, y, z], style }); return this.hides.length - 1; }
  perch(x, y, z) { this.perches.push([x, y, z]); }
  anchor(x, y, z) { this.anchors.push([x, y, z]); }
  bot(type, x, y, z, o = {}) { this.bots.push({ type, p: [x, y, z], hide: o.hide ?? -1, r: o.r ?? 14 }); }
  tip(x, y, z, r, text, o = {}) { this.tips.push({ p: [x, y, z], r, text, key: o.key }); }
  cp(x, y, z) { this.checkpoints.push([x, y, z]); }
  d(type, x, y, z, s = 1, rot = 0) { this.deco.push([type, x, y, z, s, rot]); }
  // Einfache Hütte mit Türöffnung auf Seite "door" (n,s,e,w)
  hut(x, z, top, w = 5, d = 5, door = 's', mat = 'b') {
    const H = 3.2, t = 0.4;
    const y0 = top, y1 = top + H;
    const walls = { n: [x, z - d / 2, w, t], s: [x, z + d / 2, w, t], w: [x - w / 2, z, t, d], e: [x + w / 2, z, t, d] };
    for (const k of Object.keys(walls)) {
      const [cx, cz, ww, dd] = walls[k];
      if (k === door) {
        if (ww > dd) { this.block(cx - ww / 2 + (ww - 1.8) / 4, cz, (ww - 1.8) / 2, dd, y0, y1, mat); this.block(cx + ww / 2 - (ww - 1.8) / 4, cz, (ww - 1.8) / 2, dd, y0, y1, mat); }
        else { this.block(cx, cz - dd / 2 + (dd - 1.8) / 4, ww, (dd - 1.8) / 2, y0, y1, mat); this.block(cx, cz + dd / 2 - (dd - 1.8) / 4, ww, (dd - 1.8) / 2, y0, y1, mat); }
      } else this.block(cx, cz, ww, dd, y0, y1, mat);
    }
    this.plat(x, z, w + 0.6, d + 0.6, y1 + 0.4, { h: 0.4, mat: 'roof' });
  }
  // Treppe aus n Stufen in Richtung (dx,dz)
  stairs(x, z, top, dx, dz, n, rise = 0.45, run = 1, w = 2.4, mat = 'a') {
    for (let i = 1; i <= n; i++) {
      const cx = x + dx * run * i, cz = z + dz * run * i;
      this.plat(cx, cz, dx ? run : w, dz ? run : w, top + rise * i, { h: 0.5 + rise * i, mat });
    }
  }
  build(meta) {
    const ys = this.solids.map((s) => s.max[1]);
    const killY = Math.min(...ys, ...this.movers.map((m) => m.box.max[1])) - 14;
    return { ...meta, solids: this.solids, movers: this.movers, gates: this.gates, switches: this.switches, hides: this.hides, perches: this.perches, anchors: this.anchors, bots: this.bots, tips: this.tips, checkpoints: [this.spawn, ...this.checkpoints], deco: this.deco, spawn: this.spawn, killY };
  }
}

const defs = [];
const L = (world, name, task, par, fn) => defs.push({ world, name, task, par, fn });

// ───────────────────────── Welt 1: Rooftops ─────────────────────────
L(0, 'Erste Schritte', 'Tutorial: Laufen, Kamera, Netz – und der erste gemeinsame Fang am Schuppen.', 150, (b) => {
  b.spawn = [0, 0, 6];
  b.plat(0, 0, 22, 22, 0, { h: 30, mat: 'roof' });
  b.tip(0, 0, 6, 5, 'WASD laufen · Maus bewegt die Kamera (Klick ins Bild) · Shift sprinten', { key: 'move' });
  b.stairs(-6, 6, 0, 0, -1, 3, 0.45, 1.2);
  b.plat(-6, 0, 3, 3, 1.6, { h: 1.6, mat: 'b' });
  b.plat(-6, -4, 3, 3, 3.0, { h: 3, mat: 'b' });
  b.tip(-6, 0, 4, 4, 'Leertaste springt. Kleine Kanten steigst du automatisch hoch.', { key: 'jump' });
  // Gehege mit erstem PinkBro
  b.block(6, -3, 8, 0.4, 0, 1.0, 'fence'); b.block(6, -9, 8, 0.4, 0, 1.0, 'fence'); b.block(10, -6, 0.4, 6, 0, 1.0, 'fence');
  b.block(2, -7.6, 0.4, 2.8, 0, 1.0, 'fence');
  b.bot('pinkbro', 7, 0, -6, { r: 3 });
  b.tip(4, 0, -2, 4, 'Ein PinkBro! Wähle das Fangnetz (1) und fange ihn mit Linksklick, wenn er nah ist.', { key: 'net' });
  b.cp(0, 0, -6);
  // Sprung zum zweiten Dach
  b.plat(0, -16, 4, 10, 0, { h: 1, mat: 'plank' });
  b.plat(0, -30, 20, 18, 0.5, { h: 30, mat: 'roof' });
  b.tip(0, 0, -12, 4, 'Über das Brett zum Nachbardach. Q oder Mausrad-Klick setzt einen Ping für dein Team.', { key: 'ping' });
  b.cp(0, 0.5, -24);
  b.hut(4, -32, 0.5, 6, 5, 'w');
  const h = b.hide(5, 0.5, -32, 'crate');
  b.bot('pinkbro', 5, 0.5, -32, { hide: h, r: 9 });
  b.tip(0, 0.5, -28, 6, 'Im Schuppen versteckt sich einer! Treiber: F scheucht ihn heraus. Fänger: am Ausgang warten. T tauscht die Rollen.', { key: 'coop' });
  b.hide(-7, 0.5, -36, 'chimney');
  b.block(-7, -36, 1.6, 1.6, 0.5, 3, 'brick');
  b.d('antenna', 8, 0.5, -24); b.d('tank', -6, 0.5, -24);
  // Drittes Dach, freier Flitzer
  b.plat(-13, -30, 4, 2, 0.5, { h: 0.6, mat: 'plank' });
  b.plat(-24, -30, 16, 16, 1, { h: 30, mat: 'roof' });
  b.bot('pinkbro', -24, 1, -30, { r: 7 });
  b.d('tank', -29, 1, -35); b.d('vent', -20, 1, -25);
});

L(0, 'Schornsteinjagd', 'Scanner einsetzen: BlueBros verstecken sich in Schornsteinen. Beide Schalter öffnen die Dachluke.', 170, (b) => {
  b.spawn = [0, 0, 0];
  b.plat(0, 0, 14, 14, 0, { h: 30, mat: 'roof' });
  b.tip(0, 0, 0, 5, 'Neues Gadget: Scanner (2). Er zeigt euch beiden versteckte PinkBros durch Wände.', { key: 'scan' });
  b.plat(0, -12, 3, 10, 0, { h: 0.8, mat: 'plank' });
  b.plat(0, -26, 22, 18, 1, { h: 30, mat: 'roof' });
  const cs = [[-7, -22], [-2, -31], [6, -24], [8, -32]];
  for (const [x, z] of cs) { b.block(x, z, 1.8, 1.8, 1, 3.6, 'brick'); b.hide(x, 1, z + 1.4, 'chimney'); }
  b.bot('blau', -7, 1, -20.6, { hide: 0, r: 12 });
  b.bot('blau', 8, 1, -30.6, { hide: 3, r: 12 });
  b.bot('pinkbro', 2, 1, -26, { r: 9 });
  // Fensterputzer-Lift zur oberen Terrasse
  b.mover(2.4, 3, [[11.8, 1, -20], [11.8, 6, -20]], 6);
  b.plat(16.5, -26, 6, 14, 6, { h: 1, mat: 'b' });
  b.cp(16, 6, -22);
  // Doppelschalter: einer oben auf der Terrasse, einer unten
  b.sw('s1', 'dual', 16, 6, -30, 'luke', { label: 'Schalter A' });
  b.sw('s2', 'dual', -9, 1, -33, 'luke', { label: 'Schalter B' });
  b.tip(-6, 1, -30, 4, 'Doppelschalter: Beide müssen fast gleichzeitig gedrückt werden (E). Pingt euch ab!');
  b.plat(0, -40, 4, 5, 1, { h: 0.8, mat: 'plank' });
  b.gate('luke', 0, -37.8, 4, 0.5, 1, 4);
  b.plat(0, -50, 14, 14, 2, { h: 30, mat: 'roof' });
  b.block(-3, -50, 1.8, 1.8, 2, 4.6, 'brick');
  b.hide(-3, 2, -48.6, 'chimney');
  b.bot('blau', -3, 2, -48.6, { hide: 4, r: 8 });
  b.bot('pinkbro', 3, 2, -52, { r: 6 });
  b.d('antenna', 5, 2, -46); b.d('tank', 18, 6, -21);
});

L(0, 'Antennenpark', 'Köder-Gadget: Locke GoldBros an. Einer hält die Druckplatte, der andere läuft durchs Tor.', 180, (b) => {
  b.spawn = [0, 0, 0];
  b.plat(0, 0, 16, 16, 0, { h: 30, mat: 'roof' });
  b.tip(0, 0, 0, 5, 'Neues Gadget: Köder (3). Wirf einen Donut – Naschkatzen rennen sofort hin.', { key: 'bait' });
  for (let i = 0; i < 4; i++) b.d('antenna', -6 + i * 4, 0, -6);
  b.bot('gelb', 4, 0, -4, { r: 7 });
  // Brücke links mit Sprungpolster
  b.plat(-11, 0, 6, 3, 0, { h: 0.6, mat: 'plank' });
  b.plat(-20, 0, 10, 10, 1.2, { h: 30, mat: 'roof' });
  b.pad(-20, 3.5, 1.2);
  b.plat(-20, 10, 6, 6, 7.5, { h: 1, mat: 'b' });
  b.perch(-20, 7.5, 10);
  b.bot('pinkbro', -21, 1.2, -2, { r: 8 });
  b.hide(-23, 1.2, -3, 'vent');
  b.bot('blau', -23, 1.2, -3, { hide: 0, r: 8 });
  // Druckplatte + Tor zum Dachgarten
  b.sw('p1', 'plate', 6, 0, 6, 'garten', { label: 'Druckplatte' });
  b.tip(6, 0, 6, 3, 'Druckplatte: Wer darauf steht, hält das Tor offen.');
  b.block(-4.75, -9, 6.5, 1, 0, 3, 'b'); b.block(4.75, -9, 6.5, 1, 0, 3, 'b');
  b.gate('garten', 0, -9, 3, 1.2, 0, 3);
  b.plat(0, -17.5, 18, 17, 0, { h: 30, mat: 'grass' });
  b.cp(0, 0, -14);
  b.d('tree', -5, 0, -20); b.d('tree', 6, 0, -22); b.d('bench', 0, 0, -24);
  b.hide(-6, 0, -16, 'bush'); b.hide(5, 0, -15, 'bush');
  b.bot('gelb', 0, 0, -22, { r: 8 });
  b.bot('blau', 5, 0, -15, { hide: 3, r: 8 });
});

L(0, 'Wasserturm', 'Greifhaken: Zieh dich an den Haken zum Wasserturm. Der Hebel fährt die Brücke kurz aus.', 210, (b) => {
  b.spawn = [0, 0, 0];
  b.plat(0, 0, 14, 14, 0, { h: 30, mat: 'roof' });
  b.tip(0, 0, 0, 5, 'Neues Gadget: Greifhaken (4). Ziele auf einen leuchtenden Haken und drücke Linksklick.', { key: 'hook' });
  b.plat(0, -14, 8, 8, 4.5, { h: 30, mat: 'roof' });
  b.anchor(0, 9, -9.5);
  b.cp(0, 4.5, -14);
  // Wasserturm
  b.block(0, -26, 1, 1, 4.5, 12, 'metal');
  b.plat(0, -26, 7, 7, 13, { h: 1, mat: 'metal' });
  b.d('tank', 0, 13, -26, 1.6);
  b.anchor(0, 17, -21.5);
  b.perch(2, 13, -26); b.perch(-2, 13, -27);
  b.bot('astro', 2, 13, -26, { r: 12 });
  // Hebelbrücke zu Dach 3
  b.sw('l1', 'lever', 3, 4.5, -16, 'bruecke', { dur: 9, label: 'Hebel (9 s)' });
  b.plat(12, -14, 8, 3, 4.5, { h: 0.4, mat: 'plank' });
  b.gate('bruecke', 6, -14, 4.2, 3, 4.1, 4.5, true);
  b.plat(24, -14, 16, 16, 4.5, { h: 30, mat: 'roof' });
  b.cp(24, 4.5, -14);
  b.bot('gelb', 26, 4.5, -10, { r: 9 });
  b.hide(28, 4.5, -18, 'vent'); b.hide(20, 4.5, -8, 'crate');
  b.bot('blau', 28, 4.5, -18, { hide: 1, r: 9 });
  b.bot('pinkbro', 22, 4.5, -17, { r: 9 });
  // Abkürzung: Haken zurück
  b.anchor(18, 10, -6);
  b.d('antenna', 30, 4.5, -8); b.d('vent', 20, 4.5, -20);
});

// ───────────────────────── Welt 2: Strandpromenade ─────────────────────────
L(1, 'Sonnenstege', 'HopBros springen zwischen den Stegen. Beide Schalter heben den Rettungsturm.', 190, (b) => {
  b.spawn = [0, 0.5, 8];
  b.plat(0, 8, 20, 10, 0.5, { h: 2, mat: 'sand' });
  b.d('palm', -7, 0.5, 10); b.d('palm', 7, 0.5, 11); b.d('umbrella', 2, 0.5, 6);
  for (const x of [-10, 0, 10]) { b.plat(x, -5, 3, 16, 1, { h: 0.5, mat: 'plank' }); b.plat(x, -16.5, 7, 7, 1, { h: 0.5, mat: 'plank' }); }
  b.plat(-5, -20, 6, 2, 1, { h: 0.4, mat: 'plank' });
  b.mover(3, 3, [[5, 1, -16], [5, 1, -27]], 7, { mat: 'raft' });
  b.bot('gruen', -10, 1, -17, { r: 14 }); b.bot('gruen', 10, 1, -17, { r: 14 });
  b.hide(0, 1, -18.5, 'barrel'); b.hide(-12, 1, -18, 'barrel');
  b.bot('blau', 0, 1, -18.5, { hide: 0, r: 10 });
  b.sw('a', 'dual', -10, 1, -19, 'turm', { label: 'Schalter A' });
  b.sw('b', 'dual', 10, 1, -19, 'turm', { label: 'Schalter B' });
  // Rettungsturm: Tor = Sperre auf der Leiterplattform
  b.plat(0, -32, 8, 6, 1, { h: 0.5, mat: 'plank' });
  b.plat(0, -38, 5, 5, 5, { h: 0.6, mat: 'plank' });
  b.pad(-3, -32, 1);
  b.gate('turm', -3, -32, 2.2, 2.2, 1.3, 4);
  b.bot('pinkbro', 0, 5, -38, { r: 3 });
  b.d('lifeguard', 0, 5, -38);
});

L(1, 'Schirmparade', 'VoltyBro rast über die Promenade. Druckplatte öffnet den Kiosk.', 200, (b) => {
  b.spawn = [0, 0.5, 0];
  b.plat(0, -18, 12, 48, 0.5, { h: 2, mat: 'plank' });
  b.plat(-14, -18, 16, 48, 0, { h: 2, mat: 'sand' });
  for (let i = 0; i < 5; i++) { if (i !== 3) b.d('umbrella', -15, 0, -2 - i * 8); b.pad(-9, -4 - i * 8, 0, 20, { fun: i < 2 }); }
  b.plat(-14, -30, 5, 5, 5.5, { h: 0.5, mat: 'cloth' });
  b.perch(-14, 5.5, -30);
  b.bot('volty', 2, 0.5, -20, { r: 20 });
  b.bot('pinkbro', -12, 0, -10, { r: 12 });
  b.bot('gelb', -15, 5.5, -30, { r: 14 });
  // Kiosk
  b.plat(9, -30, 6, 8, 0.5, { h: 2, mat: 'plank' });
  b.hut(8.5, -30, 0.5, 5, 6, 'w', 'kiosk');
  b.gate('kiosk', 6, -30, 0.5, 2, 0.5, 3.7);
  b.hide(9, 0.5, -30, 'crate');
  b.bot('blau', 9, 0.5, -30, { hide: 0, r: 8 });
  b.sw('p', 'plate', 3, 0.5, -36, 'kiosk', { label: 'Druckplatte' });
  b.hide(-18, 0, -38, 'bush');
  b.d('palm', 6, 0.5, -4); b.d('palm', 6, 0.5, -40); b.d('icecream', 4, 0.5, -10);
  b.cp(0, 0.5, -26);
});

L(1, 'Pier der Wellen', 'FrostyBro blockt von vorn! Lenkt ihn ab und greift von hinten. Doppelschalter öffnet das Bootshaus.', 210, (b) => {
  b.spawn = [0, 0.5, 6];
  b.plat(0, 4, 20, 12, 0.5, { h: 2, mat: 'sand' });
  b.plat(0, -14, 5, 32, 1.5, { h: 0.6, mat: 'plank' });
  b.tip(0, 1.5, -6, 5, 'FrostyBro dreht sich zum Nächsten. Einer stellt sich vor ihn, der andere fängt ihn von hinten.');
  b.bot('frosty', 0, 1.5, -18, { r: 12 });
  // Unterweg (alternative Route) auf Flößen
  b.mover(3, 3, [[-6, 0.4, -4], [-6, 0.4, -27]], 9, { mat: 'raft' });
  b.mover(3, 3, [[6, 0.4, -27], [6, 0.4, -4]], 9, { mat: 'raft' });
  b.plat(0, -34, 18, 10, 1.5, { h: 0.6, mat: 'plank' });
  b.cp(0, 1.5, -32);
  b.bot('gruen', -6, 1.5, -34, { r: 14 });
  b.sw('a', 'dual', -8, 1.5, -38, 'boot', { label: 'Schalter A' });
  b.sw('b', 'dual', 8, 1.5, -38, 'boot', { label: 'Schalter B' });
  b.plat(0, -44, 8, 7, 1.5, { h: 0.6, mat: 'plank' });
  b.hut(0, -44, 1.5, 7, 6, 's', 'plank');
  b.gate('boot', 0, -41, 2, 0.5, 1.5, 4.7);
  b.hide(1.5, 1.5, -45, 'barrel');
  b.bot('gelb', 1.5, 1.5, -45, { hide: 0, r: 6 });
  b.hide(-8, 1.5, -32, 'barrel');
  b.bot('frosty', 6, 1.5, -32, { r: 8 });
});

L(1, 'Leuchtturm', 'Spiralweg nach oben. Der Hebel schaltet die Lampe – und öffnet die Plattform des AstroBro.', 240, (b) => {
  b.spawn = [0, 0.5, 14];
  b.plat(0, 10, 24, 14, 0.5, { h: 2, mat: 'sand' });
  b.block(0, 0, 6, 6, 0.5, 22, 'lighthouse');
  // Spirale
  let y = 0.5;
  for (let i = 0; i < 14; i++) {
    const a = i * 0.62 + Math.PI / 2;
    y += 1.55;
    b.plat(Math.cos(a) * 6, Math.sin(a) * 6, 2.6, 2.6, y, { h: 0.5, mat: 'plank' });
    if (i === 6) b.cp(Math.cos(a) * 6, y, Math.sin(a) * 6);
  }
  b.plat(0, 0, 8, 8, 22.5, { h: 0.6, mat: 'metal' });
  b.sw('l', 'lever', 3, 22.5, 3, 'lampe', { dur: 0, label: 'Lampenhebel' });
  b.gate('lampe', 2.4, 0, 1.6, 1.6, 22.5, 24, true);
  b.perch(0, 25.5, 0);
  b.plat(0, 0, 2.6, 2.6, 25.5, { h: 3, mat: 'metal' });
  b.bot('astro', 0, 26, 0, { r: 18 });
  b.perch(3, 22.5, -3); b.perch(-3, 22.5, 3);
  b.anchor(-9, 12, 6); b.anchor(-6, 26, -6);
  b.bot('volty', 6, 0.5, 12, { r: 14 });
  b.hide(-9, 0.5, 13, 'barrel'); b.hide(9, 0.5, 8, 'bush');
  b.bot('blau', -9, 0.5, 13, { hide: 0, r: 10 });
  b.bot('frosty', -4, 0.5, 8, { r: 10 });
  b.d('palm', 10, 0.5, 15); b.d('palm', -11, 0.5, 6);
});

// ───────────────────────── Welt 3: Geisterjahrmarkt ─────────────────────────
L(2, 'Zeltgassen', 'ShroomyBro trickst mit Kopien. Scanner zeigt den echten. Doppelschalter öffnet das große Zelt.', 210, (b) => {
  b.spawn = [0, 0, 10];
  b.plat(0, -10, 40, 44, 0, { h: 2, mat: 'dirt' });
  const tents = [[-12, 2], [12, 2], [-12, -14], [12, -14]];
  tents.forEach(([x, z], i) => { b.d('tent', x, 0, z, 1, i); b.hide(x, 0, z, 'tent'); });
  b.bot('shroomy', 0, 0, -6, { r: 14 });
  b.bot('blau', -12, 0, 2, { hide: 0, r: 12 });
  b.bot('blau', 12, 0, -14, { hide: 3, r: 12 });
  b.bot('pinkbro', 6, 0, -8, { r: 12 });
  b.sw('a', 'dual', -16, 0, -6, 'zelt', { label: 'Schalter A' });
  b.sw('b', 'dual', 16, 0, -6, 'zelt', { label: 'Schalter B' });
  b.block(-4.25, -22, 5.5, 1, 0, 5, 'tentwall'); b.block(4.25, -22, 5.5, 1, 0, 5, 'tentwall'); b.block(-7, -26, 1, 8, 0, 5, 'tentwall'); b.block(7, -26, 1, 8, 0, 5, 'tentwall'); b.block(0, -30, 14, 1, 0, 5, 'tentwall');
  b.plat(0, -26, 14, 8, 5.4, { h: 0.4, mat: 'tentroof' });
  b.gate('zelt', 0, -22, 3, 1.2, 0, 5);
  b.bot('shroomy', 0, 0, -26, { r: 4 });
  b.stairs(-17, 6, 0, 1, 0, 3, 0.6);
  b.plat(-12, 6, 2, 2, 2.2, { h: 0.4, mat: 'plank' });
  for (let i = 0; i < 6; i++) b.d('lantern', -18 + i * 7, 0, 8 - (i % 2) * 20);
});

L(2, 'Riesenrad', 'Gondeln fahren im Kreis. AstroBro sitzt ganz oben – Köder oder Greifhaken!', 230, (b) => {
  b.spawn = [0, 0, 16];
  b.plat(0, 4, 36, 30, 0, { h: 2, mat: 'dirt' });
  const R = 10, cy = 11.5;
  for (let i = 0; i < 6; i++) {
    const path = [];
    for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2 + (i / 6) * Math.PI * 2; path.push([Math.cos(a) * R, cy + Math.sin(a) * R, -6]); }
    b.mover(3, 2.4, path, 44, { mat: 'gondola', loop: true });
  }
  b.d('wheel', 0, cy, -6, R);
  b.plat(0, -6, 4, 4, 24.5, { h: 0.6, mat: 'metal' });
  b.perch(0, 24.5, -6);
  b.bot('astro', 0, 24.5, -6, { r: 20 });
  b.anchor(0, 28, -3.5);
  b.plat(14, -6, 6, 6, 8, { h: 8, mat: 'tentwall' });
  b.anchor(14, 12, -2);
  b.perch(14, 8, -6);
  b.sw('p', 'plate', -14, 0, 10, 'kasse', { label: 'Druckplatte' });
  b.hut(-14, -4, 0, 6, 6, 'e', 'tentwall');
  b.gate('kasse', -11, -4, 0.5, 2, 0, 3.2);
  b.hide(-15, 0, -4, 'crate');
  b.bot('shroomy', -15, 0, -4, { hide: 0, r: 10 });
  b.bot('gelb', 8, 0, 10, { r: 14 });
  b.hide(12, 0, 12, 'tent'); b.d('tent', 12, 0, 12);
  b.d('lantern', -6, 0, 14); b.d('lantern', 6, 0, 14);
});

L(2, 'Spiegelkabinett', 'Ein Labyrinth voller Ecken. Hebeltüren und ein Blitz auf der Flucht.', 230, (b) => {
  b.spawn = [0, 0, 18];
  b.plat(0, 0, 44, 44, 0, { h: 2, mat: 'dirt' });
  const W = (x, z, w, d) => b.block(x, z, w, d, 0, 3.2, 'mirror');
  W(-8.25, 10, 13.5, 0.6); W(8.25, 10, 13.5, 0.6); W(-15, 0, 0.6, 20); W(15, 0, 0.6, 20); W(-8.25, -10, 13.5, 0.6); W(8.25, -10, 13.5, 0.6);
  W(-6, 4, 0.6, 8); W(6, -4, 0.6, 8); W(-2, -2, 8, 0.6); W(9, 4, 6, 0.6); W(-10, -5, 6, 0.6);
  b.gate('eingang', 0, 10, 3, 0.8, 0, 3.2);
  b.sw('l1', 'lever', 4, 0, 13, 'eingang', { dur: 0, label: 'Eingangshebel' });
  b.gate('hinten', 0, -10, 3, 0.8, 0, 3.2);
  b.sw('l2', 'lever', 12, 0, -7, 'hinten', { dur: 10, label: 'Hebel (10 s)' });
  b.bot('volty', 0, 0, 4, { r: 10 });
  b.bot('shroomy', -10, 0, 4, { r: 8 });
  b.hide(11, 0, -7, 'crate'); b.hide(-11, 0, -8, 'crate');
  b.bot('blau', -11, 0, -8, { hide: 1, r: 8 });
  b.plat(0, -17, 14, 12, 0.5, { h: 1, mat: 'plank' });
  b.bot('frosty', 0, 0.5, -18, { r: 6 });
  b.cp(0, 0, 0);
  b.stairs(-18, 12, 0, 0, -1, 4, 0.5); b.plat(-18, 4, 3, 6, 2, { h: 2, mat: 'plank' });
  b.d('lantern', -18, 0, 18); b.d('lantern', 18, 0, 18);
});

L(2, 'Achterbahn', 'Die Bahn windet sich hoch. Sprungpolster, Gondeln und fünf flinke Bros.', 260, (b) => {
  b.spawn = [0, 0, 14];
  b.plat(0, 0, 40, 40, 0, { h: 2, mat: 'dirt' });
  // Schienenstrecke als Plattformkette
  const pts = [];
  for (let i = 0; i < 18; i++) { const a = i * 0.42; pts.push([Math.cos(a) * 14, 0.8 + i * 0.75, Math.sin(a) * 14]); }
  pts.forEach(([x, y, z], i) => { b.plat(x, z, 3.2, 3.2, y, { h: 0.4, mat: 'rail' }); if (i === 9) b.cp(x, y, z); });
  const top = pts[pts.length - 1];
  b.plat(top[0] - 4, top[2] - 2, 6, 6, top[1], { h: 0.6, mat: 'metal' });
  b.perch(top[0] - 4, top[1], top[2] - 2);
  b.bot('astro', top[0] - 4, top[1], top[2] - 2, { r: 16 });
  b.pad(-6, 6, 0, 21); b.pad(6, -6, 0, 21);
  b.plat(0, 0, 6, 6, 7, { h: 1, mat: 'metal' });
  b.sw('a', 'dual', 0, 7, 0, 'tunnel', { label: 'Schalter A' });
  b.sw('b', 'dual', top[0] - 5, top[1], top[2] - 3, 'tunnel', { label: 'Schalter B' });
  b.hut(-15, -15, 0, 7, 7, 'e', 'tentwall');
  b.gate('tunnel', -11.5, -15, 0.5, 2, 0, 3.2);
  b.hide(-16, 0, -16, 'crate');
  b.bot('shroomy', -16, 0, -16, { hide: 0, r: 6 });
  b.hide(16, 0, -12, 'crate'); b.hide(-14, 0, 15, 'barrel'); b.d('crate', 16, 0, -13.5);
  b.bot('gruen', 8, 0, 8, { r: 16 });
  b.bot('volty', -8, 0, 8, { r: 16 });
  b.bot('frosty', 0, 7, 1, { r: 3 });
  b.d('lantern', 16, 0, 16); b.d('lantern', -16, 0, 16);
});

// ───────────────────────── Welt 4: Neonfabrik ─────────────────────────
L(3, 'Fließband', 'Fließbänder tragen Kisten – und PinkBros. Der Hebel stoppt die Presse kurz.', 220, (b) => {
  b.spawn = [0, 0, 14];
  b.plat(0, 0, 36, 36, 0, { h: 2, mat: 'steel' });
  for (let i = 0; i < 3; i++) b.mover(4, 4, [[-14, 0.4, -8 + i * 6], [14, 0.4, -8 + i * 6]], 12, { phase: i / 3, h: 0.4, mat: 'belt' });
  for (let i = 0; i < 4; i++) { b.d('crate', -16 + i * 3, 0, 12); b.hide(-16 + i * 3, 0, 13.5, 'crate'); }
  b.bot('blau', -13, 0, 13.5, { hide: 1, r: 12 });
  b.bot('frosty', 6, 0, -12, { r: 12 });
  b.bot('pinkbro', 0, 0, 4, { r: 14 });
  b.block(-9.8, -16, 16.4, 1, 0, 6, 'steel'); b.block(9.8, -16, 16.4, 1, 0, 6, 'steel');
  b.gate('presse', 0, -16, 3.2, 1.2, 0, 6);
  b.sw('l', 'lever', 6, 0, -14, 'presse', { dur: 8, label: 'Pressenhebel (8 s)' });
  b.plat(0, -26, 18, 18, 0, { h: 2, mat: 'steel' });
  b.bot('volty', 0, 0, -26, { r: 9 });
  b.cp(0, 0, -22);
  b.d('pipe', -18, 0, 0); b.d('pipe', 18, 0, -4); b.d('neon', 0, 6, -16);
});

L(3, 'Presswerk', 'Stempel stampfen auf und ab. Doppelschalter fährt die Laufkatze.', 230, (b) => {
  b.spawn = [0, 0, 16];
  b.plat(0, 0, 18, 44, 0, { h: 2, mat: 'steel' });
  for (let i = 0; i < 4; i++) b.mover(4, 4, [[0, 6.8, 8 - i * 7], [0, 2.6, 8 - i * 7]], 3.2, { phase: i * 0.25, h: 2, mat: 'piston' });
  b.plat(-12, -4, 6, 30, 3, { h: 3, mat: 'steel' });
  b.pad(-7.5, 12, 0, 15);
  b.plat(12, -4, 6, 30, 3, { h: 3, mat: 'steel' });
  b.pad(7.5, 12, 0, 15);
  b.bot('volty', 0, 0, -4, { r: 16 });
  b.bot('gelb', -12, 3, -10, { r: 14 });
  b.hide(12, 3, -16, 'crate'); b.hide(-12, 3, 8, 'crate');
  b.bot('blau', 12, 3, -16, { hide: 0, r: 10 });
  b.sw('a', 'dual', -12, 3, -18, 'katze', { label: 'Schalter A' });
  b.sw('b', 'dual', 12, 3, -18, 'katze', { label: 'Schalter B' });
  b.gate('katze', 0, -23, 4, 2.4, -0.5, 0, true);
  b.plat(0, -30, 12, 12, 0, { h: 2, mat: 'steel' });
  b.bot('shroomy', 0, 0, -31, { r: 6 });
  b.d('neon', -9, 6, -22); b.d('neon', 9, 6, -22);
});

L(3, 'Kühlhalle', 'Zwei FrostyBros im Kühlhaus. Haltet abwechselnd die Platten, um die Kammern zu öffnen.', 240, (b) => {
  b.spawn = [0, 0, 14];
  b.plat(0, -4, 40, 40, 0, { h: 2, mat: 'ice' });
  b.bot('frosty', -8, 0, 0, { r: 10 }); b.bot('frosty', 8, 0, 0, { r: 10 });
  for (const s of [-1, 1]) {
    const x = s * 12;
    b.block(x, -14, 10, 0.6, 0, 4, 'steel'); b.block(x, -24, 10, 0.6, 0, 4, 'steel'); b.block(x + s * 5, -19, 0.6, 10, 0, 4, 'steel');
    b.block(x - s * 5, -16, 0.6, 4, 0, 4, 'steel'); b.block(x - s * 5, -22.5, 0.6, 3, 0, 4, 'steel');
    b.gate(s < 0 ? 'k1' : 'k2', x - s * 5, -19.5, 0.8, 3, 0, 4);
    b.sw(s < 0 ? 'p1' : 'p2', 'plate', -x * 0.25, 0, -8, s < 0 ? 'k1' : 'k2', { label: 'Druckplatte' });
    b.hide(x, 0, -19, 'crate');
  }
  b.bot('blau', -12, 0, -19, { hide: 0, r: 7 });
  b.bot('gelb', 12, 0, -19, { r: 4 });
  b.plat(0, -30, 6, 6, 4, { h: 4, mat: 'steel' });
  b.anchor(0, 9, -27);
  b.perch(0, 4, -30);
  b.bot('astro', 0, 4, -30, { r: 18 });
  b.d('pipe', -18, 0, 10); b.d('neon', 0, 5, -14);
});

L(3, 'Reaktorkern', 'Der Kern der Fabrik: Ringplattformen, Hebel und Doppelschalter. Fangt alle sechs!', 280, (b) => {
  b.spawn = [0, 0, 20];
  b.plat(0, 0, 48, 48, 0, { h: 2, mat: 'steel' });
  b.block(0, 0, 6, 6, 0, 18, 'reactor');
  for (let r = 0; r < 3; r++) {
    const y = 4 + r * 5;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + r * 0.4; b.plat(Math.cos(a) * 11, Math.sin(a) * 11, 4, 4, y + (i % 2) * 0.8, { h: 0.6, mat: 'grate' }); }
  }
  b.pad(11, 4, 0, 16);
  b.mover(4, 4, [[-16, 0.3, -16], [-16, 15, -16]], 10, { mat: 'lift' });
  b.plat(-12, -16, 6, 4, 15, { h: 0.6, mat: 'grate' });
  b.anchor(-6, 22, 0); b.anchor(6, 22, 0);
  b.plat(0, 0, 10, 10, 19, { h: 1, mat: 'grate' });
  b.perch(3, 19, 3);
  b.bot('astro', 3, 19, 3, { r: 20 });
  b.sw('l', 'lever', 0, 19, -3, 'kern', { dur: 0, label: 'Kernhebel' });
  b.hut(18, 0, 0, 7, 9, 'w', 'steel');
  b.gate('kern', 14.5, 0, 0.5, 2, 0, 3.2);
  b.hide(19, 0, 0, 'crate');
  b.bot('shroomy', 19, 0, 0, { hide: 0, r: 6 });
  b.hide(-20, 0, 20, 'crate'); b.hide(20, 0, -20, 'crate'); b.d('crate', -20, 0, 21.5); b.d('crate', 20, 0, -21.5);
  b.bot('blau', -20, 0, 20, { hide: 1, r: 14 });
  b.bot('volty', -10, 0, 12, { r: 18 }); b.bot('frosty', 10, 0, 14, { r: 12 });
  b.bot('gruen', -14, 0, -6, { r: 16 }); b.bot('gelb', 4.1, 9.8, 10.2, { r: 16 });
  b.cp(-12, 15, -16);
});

// ───────────────────────── Welt 5: Wolkenstation ─────────────────────────
L(4, 'Ballonhafen', 'Wolkeninseln und Ballonfähren. Haken bringen euch zu den höheren Docks.', 230, (b) => {
  b.spawn = [0, 4, 10];
  b.plat(0, 10, 12, 12, 4, { h: 3, mat: 'cloudp' });
  b.mover(4, 4, [[0, 4, 2], [0, 4, -16]], 8, { mat: 'basket' });
  b.plat(0, -24, 12, 12, 4, { h: 3, mat: 'cloudp' });
  b.cp(0, 4, -24);
  b.mover(4, 4, [[8, 4, -24], [22, 9, -24]], 9, { mat: 'basket' });
  b.plat(28, -24, 10, 10, 9, { h: 3, mat: 'cloudp' });
  b.anchor(-6, 14, -28);
  b.plat(-14, -30, 8, 8, 12, { h: 2, mat: 'gold' });
  b.perch(-14, 12, -30);
  b.bot('astro', -14, 12, -30, { r: 22 });
  b.bot('gruen', 0, 4, -24, { r: 12 });
  b.bot('volty', 28, 9, -24, { r: 8 });
  b.hide(30, 9, -27, 'cloud'); b.hide(-3, 4, -27, 'cloud');
  b.bot('blau', 30, 9, -27, { hide: 0, r: 8 });
  b.sw('l', 'lever', 26, 9, -20, 'dock', { dur: 0, label: 'Dockhebel' });
  b.gate('dock', 0, -30.5, 6.4, 1, 4, 7);
  b.plat(0, -36, 6, 10, 4, { h: 2, mat: 'gold' });
  b.bot('pinkbro', 0, 4, -38, { r: 3 });
  b.d('balloon', 6, 8, 6); b.d('balloon', -8, 10, -20); b.d('balloon', 20, 14, -30);
});

L(4, 'Wetterturm', 'Ein Turm aus Wolken und Windrädern. Sprungpolster tragen euch hoch – das letzte gibt erst der Doppelschalter frei.', 240, (b) => {
  b.spawn = [0, 2, 8];
  b.plat(0, 4, 16, 16, 2, { h: 3, mat: 'cloudp' });
  // Stufen [x, top, z] – jede 6×6 groß. Polster sitzt am Rand Richtung nächster Stufe,
  // seine Kraft reicht sicher für den Höhenunterschied (+1,6 m Reserve).
  const steps = [[8, 7, -2], [12, 11, -10], [4, 15, -16], [-6, 18, -12], [-10, 21, -2], [-2, 24, 4]];
  const top = [0, 28, -6];
  const padToward = (fx, fy, fz, tx, ty, tz, reach = 1.6) => {
    const dx = tx - fx, dz = tz - fz, l = Math.hypot(dx, dz) || 1;
    const px = fx + (dx / l) * reach, pz = fz + (dz / l) * reach;
    const power = Math.ceil(Math.sqrt(2 * 28 * (ty - fy + 1.6)));
    b.pad(px, pz, fy, power);
    return [px, pz];
  };
  // Vom Boden: Polster neben (nicht unter) der ersten Stufe
  b.pad(3, 3.5, 2, Math.ceil(Math.sqrt(2 * 28 * (7 - 2 + 1.6))));
  steps.forEach(([x, y, z], i) => {
    b.plat(x, z, 6, 6, y, { h: 1.2, mat: i % 2 ? 'gold' : 'cloudp' });
    const next = steps[i + 1] || top;
    const [px, pz] = padToward(x, y, z, next[0], next[1], next[2]);
    if (i === steps.length - 1) b.gate('wetter', px, pz, 2.2, 2.2, y + 0.3, y + 3); // Deckel über dem letzten Polster
  });
  b.cp(-6, 18, -12);
  b.plat(top[0], top[2], 10, 10, top[1], { h: 1, mat: 'gold' });
  b.d('windmill', 0, 28, -8);
  b.perch(3, 28, -8);
  b.bot('astro', 3, 28, -8, { r: 20 });
  b.bot('gruen', 8, 7, -2, { r: 14 }); b.bot('gruen', -10, 21, -2, { r: 14 });
  b.hide(4, 15, -17.5, 'cloud'); b.hide(-2, 2, 0, 'cloud');
  b.bot('shroomy', 4, 15, -16, { r: 8 });
  b.bot('blau', -2, 2, 0, { hide: 1, r: 8 });
  b.sw('a', 'dual', -11.5, 21, -3.5, 'wetter', { label: 'Schalter A' });
  b.sw('b', 'dual', -3.5, 24, 5.5, 'wetter', { label: 'Schalter B' });
  b.anchor(-4, 30, -2);
});

L(4, 'Windkanal', 'Lange Fähren durch den Wind. VoltyBro und ShroomyBro spielen Fangen.', 250, (b) => {
  b.spawn = [0, 3, 10];
  b.plat(0, 10, 10, 10, 3, { h: 3, mat: 'cloudp' });
  b.mover(3.5, 3.5, [[0, 3, 3], [0, 3, -30]], 14, { mat: 'basket' });
  b.mover(3.5, 3.5, [[-6, 3, -30], [-6, 3, 3]], 14, { mat: 'basket' });
  b.plat(0, -38, 18, 12, 3, { h: 3, mat: 'cloudp' });
  b.cp(0, 3, -36);
  b.plat(-14, -14, 6, 30, 6, { h: 2, mat: 'gold' });
  b.pad(-4, 6.5, 3, 16);
  b.plat(-12, 4, 4, 6, 6, { h: 1, mat: 'gold' });
  b.bot('volty', -14, 6, -14, { r: 18 });
  b.bot('shroomy', 0, 3, -38, { r: 9 });
  b.bot('gelb', 4, 3, -40, { r: 9 });
  b.hide(6, 3, -42, 'cloud'); b.hide(-6, 3, -42, 'cloud');
  b.bot('blau', 6, 3, -42, { hide: 0, r: 8 });
  b.sw('p', 'plate', -14, 6, -26, 'kanal', { label: 'Druckplatte' });
  b.gate('kanal', 0, -45.5, 4, 3.2, 2.6, 3, true);
  b.plat(0, -52, 8, 10, 3, { h: 2, mat: 'gold' });
  b.bot('frosty', 0, 3, -53, { r: 4 });
  b.anchor(6, 9, -44);
  b.d('balloon', 10, 9, -10); b.d('balloon', -20, 12, -40);
});

L(4, 'Gipfelstation', 'Das große Finale: Alle Varianten auf der Flucht. Zeigt, was ihr gelernt habt!', 330, (b) => {
  b.spawn = [0, 4, 22];
  b.plat(0, 22, 14, 10, 4, { h: 3, mat: 'cloudp' });
  b.plat(0, 0, 30, 30, 5, { h: 3, mat: 'gold' });
  b.stairs(0, 17, 4, 0, -1, 1, 0.5);
  b.block(0, 0, 8, 8, 5, 14, 'station');
  b.plat(0, 0, 12, 12, 14.5, { h: 1, mat: 'gold' });
  b.pad(10, 10, 5, 17); b.pad(-10, -10, 5, 17);
  b.anchor(0, 19, 6);
  b.plat(13, 4, 4, 8, 9.5, { h: 0.6, mat: 'cloudp' }); b.plat(-13, -4, 4, 8, 9.5, { h: 0.6, mat: 'cloudp' });
  b.mover(4, 4, [[17, 5, 0], [22, 14, -16]], 10, { mat: 'basket' });
  b.plat(22, -22, 10, 10, 14, { h: 2, mat: 'cloudp' });
  b.cp(22, 14, -22);
  b.perch(0, 14.5, 0); b.perch(22, 14, -22);
  b.bot('astro', 0, 14.5, 0, { r: 30 });
  b.bot('volty', -8, 5, 8, { r: 14 }); b.bot('frosty', 8, 5, -8, { r: 12 });
  b.bot('gruen', 22, 14, -22, { r: 9 }); b.bot('gelb', -8, 5, -8, { r: 14 });
  b.hide(-12, 5, 12, 'cloud'); b.hide(12, 5, -12, 'cloud'); b.hide(25, 14, -25, 'cloud');
  b.bot('blau', -12, 5, 12, { hide: 0, r: 12 });
  b.bot('shroomy', 4, 5, 10, { r: 12 });
  b.sw('a', 'dual', 24, 14, -18, 'gipfel', { label: 'Schalter A' });
  b.sw('b', 'dual', -13, 9.5, -7, 'gipfel', { label: 'Schalter B' });
  b.plat(0, -24, 8, 8, 5, { h: 2, mat: 'gold' });
  b.plat(0, -17.5, 3, 5, 5, { h: 0.5, mat: 'plank' });
  b.hut(0, -24, 5, 7, 7, 's', 'station');
  b.gate('gipfel', 0, -20.5, 2, 0.6, 5, 8.2);
  b.bot('pinkbro', 0, 5, -25, { r: 2.5 });
  b.d('balloon', -16, 12, 16); b.d('windmill', -10, 5, 10);
});

export const LEVELS = defs.map((d, i) => {
  const b = new B();
  d.fn(b);
  // ungültige Platzhalter-Einträge entfernen
  b.movers = b.movers.filter(Boolean);
  return b.build({ id: i, world: d.world, name: d.name, task: d.task, par: d.par, code: `${d.world + 1}-${(i % 4) + 1}` });
});

export function gadgetUnlocked(gadget, levelId) {
  return levelId >= gadget.unlock;
}
