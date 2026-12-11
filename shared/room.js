// Ein privater Koop-Raum für bis zu zwei Spieler. Unabhängig vom Transport (WebSocket oder lokal).
import { Sim } from './sim.js';
import { LEVELS } from './levels.js';
import { TICK_HZ } from './constants.js';

const RECONNECT_GRACE = 10 * 60; // Sekunden, die ein Platz nach Verbindungsabbruch reserviert bleibt

export function mergeProgress(a = {}, b = {}) {
  const out = { done: { ...(a.done || {}) } };
  for (const [k, v] of Object.entries((b && b.done) || {})) {
    const id = +k;
    if (!(id >= 0 && id < LEVELS.length) || !v) continue;
    const cur = out.done[id];
    const stars = Math.max(1, Math.min(3, v.stars | 0));
    const time = Number.isFinite(v.time) ? v.time : 9999;
    out.done[id] = cur ? { stars: Math.max(cur.stars, stars), time: Math.min(cur.time, time) } : { stars, time };
  }
  return out;
}

export function isUnlocked(progress, id) {
  return id === 0 || !!(progress.done && progress.done[id - 1]);
}

let tokenCounter = 0;
function newToken() {
  tokenCounter++;
  return Math.random().toString(36).slice(2) + Date.now().toString(36) + tokenCounter;
}

export class Room {
  constructor(code, send, opts = {}) {
    this.code = code;
    this.send = send; // (pid, msg) => void
    this.solo = !!opts.solo;
    this.players = []; // {pid, token, name, slot, role, connected, lastSeen}
    this.progress = { done: {} };
    this.levelId = 0;
    this.state = 'lobby';
    this.sim = null;
    this.created = Date.now();
    this.lastActive = Date.now();
    this.nextPid = 1;
    this.snapAcc = 0;
  }

  connectedCount() { return this.players.filter((p) => p.connected).length; }

  // Neuer Spieler oder Wiedereinstieg per Token
  join({ name, token, progress, bind }) {
    let pl = token && this.players.find((p) => p.token === token);
    if (pl) {
      pl.connected = true;
      if (name) pl.name = cleanName(name);
    } else {
      if (this.players.length >= 2) {
        // freien, abgelaufenen Platz übernehmen
        const stale = this.players.find((p) => !p.connected && (Date.now() - p.lastSeen) / 1000 > RECONNECT_GRACE);
        if (!stale) return { error: 'Der Raum ist voll (2 Spieler).' };
        this.players = this.players.filter((p) => p !== stale);
        if (this.sim) this.sim.removePlayer(stale.pid);
      }
      const used = new Set(this.players.map((p) => p.slot));
      const slot = used.has(0) ? 1 : 0;
      const otherRole = this.players[0] && this.players[0].role;
      pl = { pid: this.nextPid++, token: newToken(), name: cleanName(name) || (slot ? 'Spieler 2' : 'Spieler 1'), slot, role: otherRole === 'treiber' ? 'faenger' : otherRole === 'faenger' ? 'treiber' : slot === 0 ? 'treiber' : 'faenger', connected: true, lastSeen: Date.now() };
      this.players.push(pl);
    }
    this.progress = mergeProgress(this.progress, progress);
    this.lastActive = Date.now();
    if (bind) bind(pl.pid);
    this.send(pl.pid, { t: 'welcome', pid: pl.pid, token: pl.token, code: this.code, slot: pl.slot });
    if (this.sim && !this.sim.players.has(pl.pid)) this.sim.addPlayer(pl.pid, pl);
    this.broadcastRoom();
    if (this.state === 'play') {
      this.send(pl.pid, { t: 'start', levelId: this.levelId, resume: true });
      this.send(pl.pid, { t: 'snap', ...this.sim.snapshot() });
    }
    this.broadcast({ t: 'ev', list: [{ e: 'joined', pid: pl.pid, name: pl.name }] }, pl.pid);
    return { pid: pl.pid };
  }

  disconnect(pid) {
    const pl = this.players.find((p) => p.pid === pid);
    if (!pl) return;
    pl.connected = false;
    pl.lastSeen = Date.now();
    this.broadcastRoom();
    this.broadcast({ t: 'ev', list: [{ e: 'left', pid, name: pl.name }] });
  }

  broadcast(msg, except) {
    for (const p of this.players) if (p.connected && p.pid !== except) this.send(p.pid, msg);
  }

  broadcastRoom() {
    this.broadcast({
      t: 'room', code: this.code, state: this.state, levelId: this.levelId, progress: this.progress, solo: this.solo,
      players: this.players.map((p) => ({ pid: p.pid, name: p.name, slot: p.slot, role: p.role, connected: p.connected })),
    });
  }

  startLevel(id) {
    if (!(id >= 0 && id < LEVELS.length) || !isUnlocked(this.progress, id)) return;
    this.levelId = id;
    this.state = 'play';
    this.sim = new Sim(LEVELS[id], { solo: this.solo || this.players.length < 2 });
    for (const p of this.players) this.sim.addPlayer(p.pid, p);
    this.broadcast({ t: 'start', levelId: id });
    this.broadcastRoom();
  }

  handle(pid, m) {
    const pl = this.players.find((p) => p.pid === pid);
    if (!pl || !m || typeof m.t !== 'string') return;
    this.lastActive = Date.now();
    pl.lastSeen = Date.now();
    switch (m.t) {
      case 'select':
        if (this.state === 'lobby' && isUnlocked(this.progress, m.levelId | 0)) { this.levelId = m.levelId | 0; this.broadcastRoom(); }
        break;
      case 'start':
        this.startLevel(Number.isInteger(m.levelId) ? m.levelId : this.levelId);
        break;
      case 'lobby':
        this.state = 'lobby'; this.sim = null; this.broadcast({ t: 'lobby' }); this.broadcastRoom();
        break;
      case 'name':
        pl.name = cleanName(m.name) || pl.name; this.broadcastRoom();
        break;
      case 'swap': {
        if (this.players.length === 2) for (const p of this.players) p.role = p.role === 'treiber' ? 'faenger' : 'treiber';
        else pl.role = pl.role === 'treiber' ? 'faenger' : 'treiber';
        if (this.sim) for (const p of this.players) this.sim.setRole(p.pid, p.role);
        this.broadcast({ t: 'ev', list: [{ e: 'roles', by: pid, roles: Object.fromEntries(this.players.map((p) => [p.pid, p.role])) }] });
        this.broadcastRoom();
        break;
      }
      case 'state':
        if (this.sim) this.sim.setState(pid, m);
        break;
      case 'act':
        if (this.sim) this.sim.action(pid, m);
        break;
      case 'progress':
        this.progress = mergeProgress(this.progress, m.progress);
        this.broadcastRoom();
        break;
    }
  }

  tick(dt) {
    if (this.state !== 'play' || !this.sim) return;
    const sim = this.sim;
    // Solo-Erleichterungen, wenn nur einer verbunden ist
    sim.solo = this.solo || this.connectedCount() < 2;
    sim.step(dt);
    for (const e of sim.events) {
      if (e.e === 'complete') {
        this.progress = mergeProgress(this.progress, { done: { [e.level]: { stars: e.stars, time: e.time } } });
        e.progress = this.progress;
      }
    }
    if (sim.events.length) { this.broadcast({ t: 'ev', list: sim.events }); sim.events = []; }
    this.broadcast({ t: 'snap', ...sim.snapshot() });
    if (sim.done) { this.state = 'done'; this.broadcastRoom(); }
  }
}

function cleanName(n) {
  return String(n || '').replace(/[<>]/g, '').trim().slice(0, 16);
}

export const TICK_DT = 1 / TICK_HZ;
