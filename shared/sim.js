// Autoritative Spielsimulation eines Levels: PinkBro-KI, Fänge, Schalter, Gadgets.
// Läuft auf dem Koop-Server (und lokal im Übungsmodus). Spielerbewegung kommt von den Clients.
import { stepBody, solidsAt, groundBelow, rayBoxes } from './physics.js';
import { VARIANTS, NET } from './constants.js';

export const BOT_TYPES = Object.keys(VARIANTS);
export const BOT_STATE = ['idle', 'flee', 'hidden', 'dash', 'charge', 'eat', 'fly', 'caught', 'poof', 'tohide', 'panic'];
const S = Object.fromEntries(BOT_STATE.map((s, i) => [s, i]));

const len2 = (x, z) => Math.hypot(x, z);
const rand = (a, b) => a + Math.random() * (b - a);

export class Sim {
  constructor(level, opts = {}) {
    this.level = level;
    this.solo = !!opts.solo;
    this.t = 0;
    this.players = new Map();
    this.gates = {};
    this.switchState = {};
    for (const s of level.switches) this.switchState[s.id] = { armedUntil: -1, leverUntil: -1, permanent: false, holdUntil: -1, active: false };
    this.baits = [];
    this.baitId = 1;
    this.events = [];
    this.done = false;
    this.bots = [];
    this.nextBot = 1;
    this.hideTaken = new Set();
    for (const b of level.bots) this.spawnBot(b.type, b.p, { hide: b.hide, r: b.r });
    this.total = this.bots.filter((b) => !b.decoy).length;
    this.caught = 0;
    this.solids = solidsAt(level, 0, this.gates);
  }

  spawnBot(type, p, o = {}) {
    const v = VARIANTS[type];
    const bot = {
      id: this.nextBot++, type, ti: BOT_TYPES.indexOf(type), v,
      p: [...p], vel: [0, 0, 0], hw: 0.36, h: 1.3, onGround: false,
      home: [...(o.home || p)], r: o.r ?? 14,
      state: S.idle, face: Math.random() * 6.28, timer: rand(0, 2), energy: 1, cool: 0,
      hide: -1, decoy: !!o.decoy, life: o.life ?? 0, revealedUntil: -1, panicFrom: null, wander: null,
      caughtAt: -1, fly: null,
    };
    if (o.hide !== undefined && o.hide >= 0) this.enterHide(bot, o.hide, true);
    this.bots.push(bot);
    return bot;
  }

  enterHide(bot, idx, instant) {
    const h = this.level.hides[idx];
    if (!h) return;
    bot.hide = idx;
    this.hideTaken.add(idx);
    bot.state = S.hidden;
    if (instant) bot.p = [...h.p];
    bot.vel = [0, 0, 0];
  }

  ev(e) { this.events.push(e); }

  addPlayer(pid, info) {
    const sp = this.level.spawn;
    const off = info.slot === 1 ? 1.4 : -1.4;
    this.players.set(pid, { id: pid, slot: info.slot, role: info.role, p: [sp[0] + off, sp[1], sp[2]], yaw: 0, anim: 0, gadget: 0, cd: {}, connected: true, onPlate: null });
  }
  removePlayer(pid) { this.players.delete(pid); }
  setRole(pid, role) { const p = this.players.get(pid); if (p) p.role = role; }

  setState(pid, m) {
    const pl = this.players.get(pid);
    if (!pl || !Array.isArray(m.p) || m.p.length !== 3 || !m.p.every(Number.isFinite)) return;
    pl.p = m.p.map((x) => Math.max(-500, Math.min(500, x)));
    pl.yaw = +m.yaw || 0;
    pl.anim = m.anim | 0;
    pl.gadget = m.gadget | 0;
  }

  cooldown(pl, key, dur) {
    if ((pl.cd[key] || -1) > this.t) return false;
    pl.cd[key] = this.t + dur;
    return true;
  }

  action(pid, a) {
    const pl = this.players.get(pid);
    if (!pl || this.done) return;
    const p = Array.isArray(a.p) && a.p.length === 3 && a.p.every(Number.isFinite) ? a.p : pl.p;
    switch (a.type) {
      case 'net': return this.netSwing(pl, p, a.dir);
      case 'scare': return this.scare(pl, p);
      case 'interact': return this.interact(pl, p);
      case 'scan': if (this.cooldown(pl, 'scan', 4)) return this.scan(pl, p); break;
      case 'bait': if (this.cooldown(pl, 'bait', 5) && Array.isArray(a.to)) return this.throwBait(pl, a.to); break;
      case 'ping': if (this.cooldown(pl, 'ping', 0.6)) this.ev({ e: 'ping', by: pid, p: a.to || p, kind: a.kind | 0 }); break;
      case 'hook': this.ev({ e: 'hook', by: pid, to: a.to }); break;
    }
  }

  netSwing(pl, p, dir) {
    const faenger = pl.role === 'faenger' || this.solo;
    if (!this.cooldown(pl, 'net', faenger ? NET.cooldownFaenger : NET.cooldown)) return;
    const range = faenger ? NET.rangeFaenger : NET.range;
    const dx0 = Array.isArray(dir) ? dir[0] : Math.sin(pl.yaw), dz0 = Array.isArray(dir) ? dir[2] : Math.cos(pl.yaw);
    const dl = len2(dx0, dz0) || 1;
    const dx = dx0 / dl, dz = dz0 / dl;
    this.ev({ e: 'swing', by: pl.id });
    // Versteck getroffen? -> aufscheuchen
    for (const b of this.bots) {
      if (b.state !== S.hidden) continue;
      const h = this.level.hides[b.hide];
      if (len2(h.p[0] - p[0], h.p[2] - p[2]) < range + 0.6 && Math.abs(h.p[1] - p[1]) < 2.5) { this.flush(b, p, pl.id); return; }
    }
    let best = null, bestD = 1e9, near = null;
    for (const b of this.bots) {
      if (b.state === S.caught || b.state === S.poof || b.state === S.hidden) continue;
      const ox = b.p[0] - p[0], oz = b.p[2] - p[2], dy = b.p[1] - p[1];
      const d = len2(ox, oz);
      if (Math.abs(dy) > 2.4) continue;
      const dot = d < 0.6 ? 1 : (ox * dx + oz * dz) / d;
      if (d <= range && dot > 0.42) { if (d < bestD) { bestD = d; best = b; } }
      else if (d <= range * 2 && dot > 0.2 && !b.decoy) near = b;
    }
    // Doppelgriff: gerade eben schon vom Partner gefangen
    if (!best) {
      for (const b of this.bots) if (b.state === S.caught && this.t - b.caughtAt < 0.8 && len2(b.p[0] - p[0], b.p[2] - p[2]) < range + 1.5) { this.ev({ e: 'dup', bot: b.id, by: pl.id }); return; }
      if (near) this.ev({ e: 'miss', by: pl.id, bot: near.id, type: near.type, why: 'far' });
      return;
    }
    const b = best;
    if (b.decoy) { b.state = S.poof; b.timer = 0.6; this.ev({ e: 'decoy', bot: b.id, by: pl.id }); return; }
    if (b.v.shield) {
      const tx = p[0] - b.p[0], tz = p[2] - b.p[2], tl = len2(tx, tz) || 1;
      const facing = (Math.sin(b.face) * tx + Math.cos(b.face) * tz) / tl;
      if (facing > 0.3) {
        b.vel[0] = -tx / tl * 4; b.vel[2] = -tz / tl * 4;
        this.ev({ e: 'blocked', bot: b.id, by: pl.id, type: b.type });
        return;
      }
    }
    b.state = S.caught; b.caughtAt = this.t; b.vel = [0, 0, 0];
    this.caught++;
    this.ev({ e: 'caught', bot: b.id, by: pl.id, type: b.type, n: this.caught, total: this.total });
    if (this.caught >= this.total) this.finish();
  }

  finish() {
    this.done = true;
    const par = this.level.par;
    const stars = this.t <= par ? 3 : this.t <= par * 1.6 ? 2 : 1;
    this.ev({ e: 'complete', time: Math.round(this.t * 10) / 10, stars, level: this.level.id });
  }

  flush(b, from, by) {
    if (b.hide >= 0) this.hideTaken.delete(b.hide);
    b.hide = -1;
    b.state = S.panic;
    b.timer = 2.2;
    b.panicFrom = [...from];
    b.vel[1] = 8;
    this.ev({ e: 'flush', bot: b.id, by });
  }

  scare(pl, p) {
    if (pl.role !== 'treiber' && !this.solo) { this.ev({ e: 'norole', by: pl.id, what: 'scare' }); return; }
    if (!this.cooldown(pl, 'scare', 2)) return;
    this.ev({ e: 'scare', by: pl.id, p });
    for (const b of this.bots) {
      if (b.state === S.caught || b.state === S.poof) continue;
      const d = len2(b.p[0] - p[0], b.p[2] - p[2]);
      if (Math.abs(b.p[1] - p[1]) > 4) continue;
      if (b.state === S.hidden && d < 7.5) this.flush(b, p, pl.id);
      else if (d < 10 && b.state !== S.fly && b.state !== S.eat) { b.state = S.panic; b.timer = 1.8; b.panicFrom = [...p]; }
    }
  }

  interact(pl, p) {
    for (const s of this.level.switches) {
      if (s.kind === 'plate') continue;
      if (len2(s.p[0] - p[0], s.p[2] - p[2]) > 2.3 || Math.abs(s.p[1] - p[1]) > 2) continue;
      const st = this.switchState[s.id];
      if (s.kind === 'lever') {
        if (s.dur === 0) st.permanent = true;
        else st.leverUntil = this.t + s.dur;
        this.ev({ e: 'switch', id: s.id, by: pl.id, kind: 'lever', dur: s.dur });
      } else if (s.kind === 'dual') {
        st.armedUntil = this.t + (this.solo ? 12 : 3);
        this.ev({ e: 'switch', id: s.id, by: pl.id, kind: 'dual' });
      }
      return;
    }
    for (const b of this.bots) {
      if (b.state !== S.hidden) continue;
      const h = this.level.hides[b.hide];
      if (len2(h.p[0] - p[0], h.p[2] - p[2]) < 2.6 && Math.abs(h.p[1] - p[1]) < 2.5) { this.flush(b, p, pl.id); return; }
    }
    // leeres Versteck durchsucht
    for (const h of this.level.hides) if (len2(h.p[0] - p[0], h.p[2] - p[2]) < 2.6) { this.ev({ e: 'empty', by: pl.id }); return; }
  }

  scan(pl, p) {
    this.ev({ e: 'scan', by: pl.id, p });
    for (const b of this.bots) if (len2(b.p[0] - p[0], b.p[2] - p[2]) < 40) b.revealedUntil = this.t + 9;
  }

  throwBait(pl, to) {
    if (!to.every(Number.isFinite)) return;
    if (this.baits.length >= 2) this.baits.shift();
    const g = groundBelow(this.solids, to[0], to[2], to[1] + 1.5, 0.2);
    const bait = { id: this.baitId++, p: [to[0], g > -Infinity ? g : to[1], to[2]], until: this.t + 14, by: pl.id };
    this.baits.push(bait);
    this.ev({ e: 'bait', by: pl.id, p: bait.p });
  }

  updateSwitches() {
    const prev = { ...this.gates };
    const open = {};
    const groups = {};
    for (const s of this.level.switches) {
      const st = this.switchState[s.id];
      if (s.kind === 'plate') {
        let on = false;
        for (const pl of this.players.values()) if (len2(pl.p[0] - s.p[0], pl.p[2] - s.p[2]) < 1.4 && Math.abs(pl.p[1] - s.p[1]) < 1.2) on = true;
        if (on && !st.active) this.ev({ e: 'plate', id: s.id, on: true });
        if (!on && st.active) this.ev({ e: 'plate', id: s.id, on: false });
        st.active = on;
        if (on) st.holdUntil = this.t + (this.solo ? 8 : 0.4);
        if (st.holdUntil > this.t) open[s.gate] = true;
      } else if (s.kind === 'lever') {
        st.active = st.permanent || st.leverUntil > this.t;
        if (st.active) open[s.gate] = true;
      } else if (s.kind === 'dual') {
        st.active = st.permanent || st.armedUntil > this.t;
        (groups[s.group] ||= []).push(s);
      }
    }
    for (const [g, list] of Object.entries(groups)) {
      const all = list.every((s) => this.switchState[s.id].active);
      if (all && !list.every((s) => this.switchState[s.id].permanent)) {
        for (const s of list) this.switchState[s.id].permanent = true;
        this.ev({ e: 'dualok', group: g });
      }
      if (all) open[list[0].gate] = true;
    }
    this.gates = open;
    for (const g of this.level.gates) if (!!prev[g.id] !== !!open[g.id]) this.ev({ e: 'gate', id: g.id, open: !!open[g.id] });
  }

  step(dt) {
    if (this.done) return;
    this.t += dt;
    this.updateSwitches();
    this.solids = solidsAt(this.level, this.t, this.gates);
    this.baits = this.baits.filter((b) => b.until > this.t);
    const players = [...this.players.values()];
    for (const b of this.bots) this.updateBot(b, dt, players);
    this.bots = this.bots.filter((b) => !(b.decoy && b.state === S.poof && b.timer <= 0));
  }

  nearestPlayer(b, players) {
    let best = null, bd = 1e9;
    for (const pl of players) {
      const d = Math.hypot(pl.p[0] - b.p[0], (pl.p[1] - b.p[1]) * 0.6, pl.p[2] - b.p[2]);
      if (d < bd) { bd = d; best = pl; }
    }
    return [best, bd];
  }

  // Richtung wählen: weg von Bedrohungen, ohne von Kanten zu fallen, an der Leine zum Zuhause
  chooseDir(b, want, speed, players) {
    const solids = this.solids;
    let best = null, bestScore = -1e9;
    const N = 16;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const dx = Math.sin(a), dz = Math.cos(a);
      let score = dx * want[0] + dz * want[1];
      // Boden voraus?
      const ax = b.p[0] + dx * 1.3, az = b.p[2] + dz * 1.3;
      const g = groundBelow(solids, ax, az, b.p[1] + 1.4, 0.15);
      let jump = false;
      if (g < b.p[1] - 1.6) {
        if (b.v.hopper || b.state === S.panic) {
          // Sprung über Lücke möglich?
          let land = -Infinity;
          for (let k = 2; k <= (b.v.hopper ? 4.5 : 2.5); k += 0.5) {
            const lg = groundBelow(solids, b.p[0] + dx * k, b.p[2] + dz * k, b.p[1] + 1.2, 0.2);
            if (lg > b.p[1] - 3 && lg > -Infinity) { land = lg; break; }
          }
          if (land === -Infinity) continue;
          jump = true; score -= 0.15;
        } else continue;
      }
      if (g > b.p[1] + 0.4) {
        if (g > b.p[1] + 1.6) score -= 2; else { jump = true; score -= 0.1; }
      }
      // Wand auf Kopfhöhe?
      const r = rayBoxes(solids, [b.p[0], b.p[1] + 1.0, b.p[2]], [dx, 0, dz], 1.5);
      if (r.box && !jump) score -= 1.2;
      // Leine
      const hx = ax - b.home[0], hz = az - b.home[2];
      const hd = len2(hx, hz);
      if (hd > b.r) score -= (hd - b.r) * 0.35;
      // nicht in Spieler laufen
      for (const pl of players) {
        const pd = len2(pl.p[0] - ax, pl.p[2] - az);
        if (pd < 2.2) score -= (2.2 - pd) * 0.8;
      }
      if (score > bestScore) { bestScore = score; best = { dx, dz, jump }; }
    }
    return best;
  }

  updateBot(b, dt, players) {
    const v = b.v;
    b.timer -= dt;
    if (b.state === S.caught) return;
    if (b.state === S.poof) return;
    if (b.decoy) { b.life -= dt; if (b.life <= 0) { b.state = S.poof; b.timer = 0.6; this.ev({ e: 'poof', bot: b.id }); return; } }
    if (b.state === S.hidden) {
      // Wer direkt daneben steht, scheucht ihn auf
      for (const pl of players) if (len2(pl.p[0] - b.p[0], pl.p[2] - b.p[2]) < 1.3 && Math.abs(pl.p[1] - b.p[1]) < 2) this.flush(b, pl.p, pl.id);
      return;
    }
    if (b.state === S.fly) {
      const f = b.fly;
      f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      b.p = [f.a[0] + (f.b[0] - f.a[0]) * u, f.a[1] + (f.b[1] - f.a[1]) * u + Math.sin(u * Math.PI) * f.arc, f.a[2] + (f.b[2] - f.a[2]) * u];
      b.face = Math.atan2(f.b[0] - f.a[0], f.b[2] - f.a[2]);
      if (u >= 1) { b.state = S.idle; b.timer = 1.5; b.vel = [0, 0, 0]; b.onGround = true; }
      return;
    }
    const [np, nd] = this.nearestPlayer(b, players);
    let want = null, speed = v.speed;

    // Köder?
    if (v.bait && this.baits.length && b.state !== S.panic) {
      let bait = null, bd = 26;
      for (const k of this.baits) { const d = Math.hypot(k.p[0] - b.p[0], k.p[1] - b.p[1], k.p[2] - b.p[2]); if (d < bd) { bd = d; bait = k; } }
      if (bait) {
        if (bd < 1.3) {
          if (b.state !== S.eat) { b.state = S.eat; b.timer = 6; this.ev({ e: 'eat', bot: b.id }); }
        } else if (v.flyer && Math.abs(bait.p[1] - b.p[1]) > 1.5 && b.state !== S.eat) {
          return this.startFly(b, [bait.p[0] + 0.8, bait.p[1], bait.p[2]]);
        } else if (b.state !== S.eat) {
          want = [(bait.p[0] - b.p[0]) / bd, (bait.p[2] - b.p[2]) / bd]; speed = v.speed * 0.9; b.state = S.flee;
        }
        if (b.state === S.eat) {
          b.face += dt * 2;
          if (b.timer <= 0) { this.baits = this.baits.filter((k) => k !== bait); b.state = S.idle; }
          this.physics(b, 0, 0, false, dt);
          return;
        }
      }
    }
    if (b.state === S.eat) { b.state = S.idle; }

    // Schild: immer zum Nächsten drehen
    if (v.shield && np) {
      const target = Math.atan2(np.p[0] - b.p[0], np.p[2] - b.p[2]);
      let d = target - b.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      b.face += Math.max(-dt * 4.2, Math.min(dt * 4.2, d));
    }

    if (!want) {
      if (b.state === S.panic) {
        const f = b.panicFrom || (np && np.p) || b.p;
        const ax = b.p[0] - f[0], az = b.p[2] - f[2], l = len2(ax, az) || 1;
        want = [ax / l, az / l];
        speed = v.speed * 1.35;
        if (b.timer <= 0) b.state = S.flee;
      } else if (v.dasher && (b.state === S.dash || b.state === S.charge)) {
        if (b.state === S.dash) {
          const ax = b.p[0] - (np ? np.p[0] : 0), az = b.p[2] - (np ? np.p[2] : 0), l = len2(ax, az) || 1;
          want = [ax / l, az / l];
          if (b.timer <= 0) { b.state = S.charge; b.timer = 3; this.ev({ e: 'tired', bot: b.id }); }
        } else {
          want = [0, 0]; speed = 0;
          if (b.timer <= 0) { b.state = S.idle; }
        }
      } else if (np && nd < v.fear) {
        // Höhenflieger: zum nächsten Posten springen
        if (v.flyer && this.level.perches.length > 1 && b.cool <= 0) {
          let best = null, bs = -1;
          for (const pc of this.level.perches) {
            const own = len2(pc[0] - b.p[0], pc[2] - b.p[2]) < 2 && Math.abs(pc[1] - b.p[1]) < 1;
            if (own) continue;
            let s = 1e9;
            for (const pl of players) s = Math.min(s, Math.hypot(pl.p[0] - pc[0], pl.p[1] - pc[1], pl.p[2] - pc[2]));
            if (len2(pc[0] - b.home[0], pc[2] - b.home[2]) > b.r + 10) continue;
            if (s > bs) { bs = s; best = pc; }
          }
          if (best) { b.cool = 4; return this.startFly(b, best); }
        }
        if (v.trickster && b.cool <= 0 && nd < 4.8 && !b.decoy) {
          b.cool = 11;
          this.ev({ e: 'trick', bot: b.id, p: [...b.p] });
          for (let k = 0; k < 2; k++) {
            const d = this.spawnBot('shroomy', [b.p[0] + rand(-0.5, 0.5), b.p[1] + 0.2, b.p[2] + rand(-0.5, 0.5)], { decoy: true, life: 14, r: b.r, home: b.home });
            d.state = S.panic; d.timer = 2.5; d.panicFrom = [...np.p]; d.revealedUntil = -1;
            d.panicFrom[0] += rand(-3, 3); d.panicFrom[2] += rand(-3, 3);
          }
          // Original "teleportiert" seitlich
          const ax = b.p[0] - np.p[0], az = b.p[2] - np.p[2], l = len2(ax, az) || 1;
          const side = Math.random() < 0.5 ? 1 : -1;
          const tx = b.p[0] + (-az / l) * 4 * side + (ax / l) * 2, tz = b.p[2] + (ax / l) * 4 * side + (az / l) * 2;
          const g = groundBelow(this.solids, tx, tz, b.p[1] + 1, 0.3);
          if (g > b.p[1] - 2) { b.p = [tx, g, tz]; }
        }
        if (v.dasher && b.energy >= 1) { b.state = S.dash; b.timer = 2.0; b.energy = 0; this.ev({ e: 'dash', bot: b.id }); }
        let ax = 0, az = 0;
        for (const pl of players) {
          const dx = b.p[0] - pl.p[0], dz = b.p[2] - pl.p[2], d = len2(dx, dz) || 0.1;
          if (d > v.fear * 1.4) continue;
          ax += dx / (d * d); az += dz / (d * d);
        }
        const l = len2(ax, az) || 1;
        want = [ax / l, az / l];
        if (b.state !== S.dash) b.state = S.flee;
        if (!v.dasher) speed = v.speed * (nd < 3 ? 1.3 : 1);
        if (v.dasher && b.state !== S.dash) speed = 4;
      } else {
        // Ruhe: herumbummeln, Versteckspieler suchen neues Versteck
        if (v.hider && b.state !== S.tohide && b.timer <= 0) {
          const free = this.level.hides.map((h, i) => i).filter((i) => !this.hideTaken.has(i) && len2(this.level.hides[i].p[0] - b.home[0], this.level.hides[i].p[2] - b.home[2]) < b.r + 14);
          if (free.length) { b.target = free[Math.floor(Math.random() * free.length)]; b.state = S.tohide; this.hideTaken.add(b.target); }
          else b.timer = 3;
        }
        if (b.state === S.tohide) {
          const h = this.level.hides[b.target];
          const dx = h.p[0] - b.p[0], dz = h.p[2] - b.p[2], d = len2(dx, dz);
          if (d < 0.9 && Math.abs(h.p[1] - b.p[1]) < 1.5) { this.hideTaken.delete(b.target); this.enterHide(b, b.target, false); this.ev({ e: 'hid', bot: b.id }); return; }
          want = [dx / (d || 1), dz / (d || 1)]; speed = v.speed * 0.8;
          b.toHideTime = (b.toHideTime || 0) + dt;
          if (b.toHideTime > 12) { this.hideTaken.delete(b.target); b.state = S.idle; b.timer = 4; b.toHideTime = 0; }
        } else {
          if (b.state === S.flee) { b.state = S.idle; b.timer = v.hider ? 3.5 : rand(1, 3); }
          if (!b.wander || b.timer <= 0) {
            const a = Math.random() * 6.28, r = Math.random() * Math.min(b.r, 6);
            b.wander = [b.home[0] + Math.sin(a) * r, b.home[2] + Math.cos(a) * r];
            b.timer = rand(2, 5);
          }
          const dx = b.wander[0] - b.p[0], dz = b.wander[1] - b.p[2], d = len2(dx, dz);
          if (d > 0.8) { want = [dx / d, dz / d]; speed = v.speed * 0.35; } else { want = [0, 0]; speed = 0; }
        }
      }
    }
    b.cool -= dt;
    if (v.dasher && b.state !== S.dash && b.state !== S.charge) b.energy = Math.min(1, b.energy + dt * 0.5);

    let mx = 0, mz = 0, jump = false;
    if (want && speed > 0 && (want[0] || want[1])) {
      const dir = this.chooseDir(b, want, speed, players);
      if (dir) { mx = dir.dx * speed; mz = dir.dz * speed; jump = dir.jump; }
      if (!v.shield && (mx || mz)) b.face = Math.atan2(mx, mz);
    }
    this.physics(b, mx, mz, jump, dt);
  }

  startFly(b, to) {
    b.state = S.fly;
    const d = Math.hypot(to[0] - b.p[0], to[2] - b.p[2]);
    b.fly = { a: [...b.p], b: [...to], t: 0, dur: Math.max(1.2, d / 9), arc: 3 + d * 0.15 };
    this.ev({ e: 'fly', bot: b.id });
  }

  physics(b, mx, mz, jump, dt) {
    const accel = b.onGround ? 14 : 5;
    b.vel[0] += (mx - b.vel[0]) * Math.min(1, accel * dt);
    b.vel[2] += (mz - b.vel[2]) * Math.min(1, accel * dt);
    // Kantenschutz: nicht unabsichtlich von Plattformen rutschen
    if (b.onGround && !jump) {
      const sp = Math.hypot(b.vel[0], b.vel[2]);
      if (sp > 0.3) {
        const safe = (dx, dz) => groundBelow(this.solids, b.p[0] + dx, b.p[2] + dz, b.p[1] + 0.5, 0.1) > b.p[1] - 1.6;
        const L = 0.55 + sp * 0.06;
        if (!safe(b.vel[0] / sp * L, b.vel[2] / sp * L)) {
          const okX = safe(Math.sign(b.vel[0]) * L, 0), okZ = safe(0, Math.sign(b.vel[2]) * L);
          if (!okX) b.vel[0] = 0;
          if (!okZ) b.vel[2] = 0;
          if (okX && okZ) { b.vel[0] = 0; b.vel[2] = 0; }
        }
      }
    }
    if (jump && b.onGround) b.vel[1] = b.v.hopper ? 11 : 10;
    else if (b.v.hopper && b.onGround && (mx || mz) && Math.random() < dt * 1.2) {
      const sp = Math.hypot(mx, mz) || 1;
      if (groundBelow(this.solids, b.p[0] + mx / sp * 2.5, b.p[2] + mz / sp * 2.5, b.p[1] + 0.5, 0.2) > b.p[1] - 1) b.vel[1] = 8;
    }
    // eigener Physik-Körper (b.v ist die Varianten-Definition, nicht die Geschwindigkeit)
    const body = b.body || (b.body = { hw: b.hw, h: b.h, onGround: false, ground: null });
    body.p = b.p; body.v = b.vel; body.onGround = b.onGround;
    stepBody(body, dt, this.level, this.t, this.gates, this.solids);
    b.p = body.p; b.vel = body.v; b.onGround = body.onGround;
    if (b.p[1] < this.level.killY) {
      b.p = [...b.home]; b.vel = [0, 0, 0]; b.state = S.idle;
      this.ev({ e: 'respawn', bot: b.id });
    }
  }

  snapshot() {
    const R = (x) => Math.round(x * 100) / 100;
    return {
      time: R(this.t),
      bots: this.bots.map((b) => [b.id, b.ti, R(b.p[0]), R(b.p[1]), R(b.p[2]), R(b.face), b.state, (b.decoy ? 1 : 0) | (b.revealedUntil > this.t ? 2 : 0) | (b.energy >= 1 ? 4 : 0)]),
      players: [...this.players.values()].map((p) => [p.id, R(p.p[0]), R(p.p[1]), R(p.p[2]), R(p.yaw), p.anim, p.gadget]),
      gates: Object.keys(this.gates),
      sw: Object.entries(this.switchState).filter(([, s]) => s.active).map(([k]) => k),
      baits: this.baits.map((b) => [b.id, R(b.p[0]), R(b.p[1]), R(b.p[2])]),
      caught: this.caught, total: this.total, done: this.done,
    };
  }
}
