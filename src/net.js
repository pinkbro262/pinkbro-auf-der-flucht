// Verbindung zum Koop-Server (WSS) mit automatischem Wiedereinstieg – oder lokal für den Übungsmodus.
import { Room, TICK_DT } from '../shared/room.js';

export function serverUrl() {
  const q = new URLSearchParams(location.search).get('server');
  if (q) return q;
  if (import.meta.env.VITE_SERVER_URL) return import.meta.env.VITE_SERVER_URL;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.hostname || 'localhost'}:8787`;
}

export function httpFromWs(url) { return url.replace(/^ws/, 'http'); }

const SESSION_KEY = 'pbf_session';
export function savedSession(tabOnly = false) { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || (tabOnly ? 'null' : localStorage.getItem(SESSION_KEY)) || 'null'); } catch { return null; } }
function saveSession(s) { const v = JSON.stringify(s); sessionStorage.setItem(SESSION_KEY, v); localStorage.setItem(SESSION_KEY, v); }
export function clearSession() { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); }

export class WsLink {
  // handlers: onMessage(msg), onStatus(status, info)
  constructor(handlers) {
    this.h = handlers;
    this.ws = null;
    this.session = null; // {code, token}
    this.pending = null; // erste Anfrage (create/join)
    this.retries = 0;
    this.closedByUser = false;
    this.queue = [];
    this.online = true;
  }

  open(first) {
    this.pending = first;
    this.closedByUser = false;
    this.connect();
  }

  connect() {
    clearTimeout(this.retryTimer);
    const url = serverUrl();
    this.h.onStatus(this.retries ? 'reconnecting' : 'connecting', { attempt: this.retries });
    let ws;
    try { ws = new WebSocket(url); } catch (e) { return this.scheduleRetry(); }
    this.ws = ws;
    const openTimeout = setTimeout(() => { if (ws.readyState !== 1) ws.close(); }, 9000);
    ws.onopen = () => {
      clearTimeout(openTimeout);
      this.h.onStatus('online');
      if (this.session) ws.send(JSON.stringify({ t: 'join', code: this.session.code, token: this.session.token, name: this.pending?.name, progress: this.pending?.progress }));
      else if (this.pending) ws.send(JSON.stringify(this.pending));
      this.retries = 0;
    };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'welcome') { this.session = { code: m.code, token: m.token }; saveSession(this.session); }
      if (m.t === 'error' && m.code === 'noroom' && this.session) { this.session = null; clearSession(); this.closedByUser = true; ws.close(); }
      this.h.onMessage(m);
    };
    ws.onclose = (ev) => {
      clearTimeout(openTimeout);
      if (this.ws !== ws) return;
      if (ev.code === 4001) { this.h.onStatus('replaced'); return; } // Platz wurde in anderem Tab übernommen
      if (this.closedByUser) { this.h.onStatus('closed'); return; }
      this.scheduleRetry();
    };
    ws.onerror = () => {};
  }

  scheduleRetry() {
    this.retries++;
    const delay = Math.min(8000, 600 * Math.pow(1.6, this.retries));
    this.h.onStatus('lost', { attempt: this.retries, delay });
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  retryNow() { if (!this.closedByUser) this.connect(); }

  send(obj) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }

  close() {
    this.closedByUser = true;
    clearTimeout(this.retryTimer);
    clearSession();
    if (this.ws) this.ws.close();
  }
}

// Übungsmodus: gleicher Raum-Code, aber im Browser
export class LocalLink {
  constructor(handlers) {
    this.h = handlers;
    this.room = new Room('SOLO', (pid, msg) => queueMicrotask(() => this.h.onMessage(structuredClone(msg))), { solo: true });
  }
  open(first) {
    this.h.onStatus('online');
    const r = this.room.join({ name: first.name, progress: first.progress });
    this.pid = r.pid;
    let last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      this.room.tick(dt);
    }, TICK_DT * 1000);
  }
  send(obj) { this.room.handle(this.pid, obj); }
  retryNow() {}
  close() { clearInterval(this.timer); this.h.onStatus('closed'); }
}
