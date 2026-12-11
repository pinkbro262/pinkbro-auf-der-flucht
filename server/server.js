// Koop-Server für "PinkBro: Auf der Flucht". Ein HTTP-Server (Health-Check) mit WebSocket-Räumen.
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { Room, TICK_DT } from '../shared/room.js';
import { makeCode, PROTOCOL } from '../shared/constants.js';

const PORT = +process.env.PORT || 8787;
const MAX_ROOMS = 500;
const rooms = new Map();
const started = Date.now();

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, game: 'pinkbro-flucht', protocol: PROTOCOL, rooms: rooms.size, uptime: Math.round((Date.now() - started) / 1000) }));
    return;
  }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  let room = null, pid = null;
  let msgCount = 0, msgWindow = Date.now();
  const send = (obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

  ws.on('message', (data) => {
    // einfache Flutbremse
    const now = Date.now();
    if (now - msgWindow > 1000) { msgWindow = now; msgCount = 0; }
    if (++msgCount > 120) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello') { send({ t: 'hello', protocol: PROTOCOL }); return; }
    if (m.t === 'create' || m.t === 'join') {
      if (room) return;
      let r;
      if (m.t === 'create') {
        if (rooms.size >= MAX_ROOMS) return send({ t: 'error', msg: 'Der Server ist gerade voll. Bitte später erneut versuchen.' });
        let code; do code = makeCode(); while (rooms.has(code));
        r = new Room(code, roomSend(code));
        rooms.set(code, r);
      } else {
        r = rooms.get(String(m.code || '').toUpperCase().trim());
        if (!r) return send({ t: 'error', msg: 'Raum nicht gefunden. Ist der Code richtig? Räume verfallen nach längerer Pause.', code: 'noroom' });
      }
      const res = r.join({ name: m.name, token: m.token, progress: m.progress, bind: (id) => {
        // alte Verbindung desselben Spielers (Wiedereinstieg) schließen
        const old = sockets.get(socketKey(r.code, id));
        if (old && old !== ws) old.close(4001, 'replaced');
        sockets.set(socketKey(r.code, id), ws);
      } });
      if (res.error) { if (m.t === 'create') rooms.delete(r.code); return send({ t: 'error', msg: res.error }); }
      room = r; pid = res.pid;
      return;
    }
    if (room) room.handle(pid, m);
  });

  ws.on('close', () => {
    if (room && sockets.get(socketKey(room.code, pid)) === ws) {
      sockets.delete(socketKey(room.code, pid));
      room.disconnect(pid);
    }
  });
});

const sockets = new Map();
const socketKey = (code, pid) => code + ':' + pid;
function roomSend(code) {
  return (pid, msg) => {
    const ws = sockets.get(socketKey(code, pid));
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  };
}

// Spieltakt
let last = Date.now();
setInterval(() => {
  const now = Date.now();
  let acc = (now - last) / 1000;
  last = now;
  acc = Math.min(acc, 0.25);
  for (const r of rooms.values()) r.tick(Math.max(TICK_DT * 0.5, acc));
}, TICK_DT * 1000);

// Aufräumen & Heartbeat
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
  const now = Date.now();
  for (const [code, r] of rooms) if (r.connectedCount() === 0 && now - r.lastActive > 30 * 60 * 1000) rooms.delete(code);
}, 15000);

server.listen(PORT, () => console.log(`PinkBro-Koopserver läuft auf Port ${PORT}`));
