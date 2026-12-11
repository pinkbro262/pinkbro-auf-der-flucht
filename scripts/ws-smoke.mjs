// Rauchtest: zwei WebSocket-Clients treten einem Raum bei, starten Level 1, greifen gleichzeitig zu
// und prüfen Verbindungsabbruch + Wiedereinstieg. Aufruf: node scripts/ws-smoke.mjs [ws(s)://server]
import WebSocket from 'ws';

const url = process.argv[2] || 'ws://localhost:8787';
const open = () => new Promise((res, rej) => {
  const ws = new WebSocket(url);
  ws.msgs = [];
  ws.on('message', (d) => ws.msgs.push(JSON.parse(d)));
  ws.on('open', () => res(ws));
  ws.on('error', rej);
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const send = (ws, m) => ws.send(JSON.stringify(m));
let fail = 0;
const check = (ok, msg) => { console.log((ok ? 'OK   ' : 'FAIL ') + msg); if (!ok) fail++; };

const a = await open();
send(a, { t: 'create', name: 'Anna', progress: {} });
await wait(500);
const welcomeA = a.msgs.find((m) => m.t === 'welcome');
check(!!welcomeA, 'Raum erstellt: ' + welcomeA?.code);
const code = welcomeA.code;
const b = await open();
send(b, { t: 'join', code, name: 'Ben', progress: {} });
await wait(500);
const roomA = a.msgs.filter((m) => m.t === 'room').at(-1);
check(roomA.players.length === 2, 'Beide Spieler im Raum: ' + roomA.players.map((p) => `${p.name}/${p.role}`).join(', '));
send(a, { t: 'start', levelId: 0 });
await wait(800);
const snapsA = a.msgs.filter((m) => m.t === 'snap'), snapsB = b.msgs.filter((m) => m.t === 'snap');
check(snapsA.length > 5 && snapsB.length > 5, `Snapshots kommen bei beiden an (${snapsA.length}/${snapsB.length})`);
const s = snapsA.at(-1);
const bot = s.bots.find((x) => x[6] !== 2);
// Beide stehen am Bot und greifen gleichzeitig zu
const pa = [bot[2] - 1, bot[3], bot[4]], pb = [bot[2] + 1, bot[3], bot[4]];
send(a, { t: 'state', p: pa, yaw: 0, anim: 0, gadget: 0 });
send(b, { t: 'state', p: pb, yaw: 0, anim: 0, gadget: 0 });
send(a, { t: 'act', type: 'net', p: pa, dir: [1, 0, 0] });
send(b, { t: 'act', type: 'net', p: pb, dir: [-1, 0, 0] });
await wait(500);
const evs = a.msgs.filter((m) => m.t === 'ev').flatMap((m) => m.list);
const caughtEvs = evs.filter((e) => e.e === 'caught');
check(caughtEvs.length === 1, `Gleichzeitiger Griff zählt einmal (caught=${caughtEvs.length}, dup=${evs.filter((e) => e.e === 'dup').length})`);
const last = a.msgs.filter((m) => m.t === 'snap').at(-1);
check(last.caught === 1, `Zähler ${last.caught}/${last.total}`);
// Verbindungsabbruch + Wiedereinstieg
const welcomeB = b.msgs.find((m) => m.t === 'welcome');
b.terminate();
await wait(500);
const seen = a.msgs.filter((m) => m.t === 'room').at(-1).players.find((p) => p.pid === welcomeB.pid);
check(seen && !seen.connected, 'Partner wird als getrennt angezeigt');
const b2 = await open();
send(b2, { t: 'join', code, token: welcomeB.token, name: 'Ben' });
await wait(600);
const w2 = b2.msgs.find((m) => m.t === 'welcome');
check(w2 && w2.pid === welcomeB.pid, 'Wiedereinstieg mit gleichem Platz');
check(b2.msgs.some((m) => m.t === 'start' && m.resume), 'Laufendes Level wird fortgesetzt');
const back = a.msgs.filter((m) => m.t === 'room').at(-1).players.find((p) => p.pid === welcomeB.pid);
check(back.connected, 'Partner wieder verbunden');
a.close(); b2.close();
console.log(fail ? `${fail} Prüfungen fehlgeschlagen` : 'Alle Prüfungen bestanden');
process.exit(fail ? 1 : 0);
