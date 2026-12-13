// Menüs, Lobby, Levelwahl und Verbindungssteuerung.
import { Game } from './game.js';
import { Hud } from './hud.js';
import { WsLink, LocalLink, serverUrl, httpFromWs, savedSession, clearSession } from './net.js';
import { LEVELS } from '../shared/levels.js';
import { WORLDS, VARIANTS, CHARACTERS, ROLES, GADGETS } from '../shared/constants.js';
import { mergeProgress, isUnlocked } from '../shared/room.js';
import { spriteIcon } from './voxel.js';
import { initAudio, sfx, playMusic, audioSettings, setVolume, stopMusic } from './audio.js';
import { fmtTime } from './hud.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const hud = new Hud();
let link = null;
let room = null;
let myPid = 0;
let selected = 0;
let lastLvClick = { id: -1, at: 0 };
let inGame = false;

const netProxy = { send: (m) => link && link.send(m) };
const game = new Game($('#game'), hud, netProxy);
window.__game = game; // für Tests im Browser

// ───────── Fortschritt (lokal + im Raum) ─────────
function localProgress() { try { return JSON.parse(localStorage.getItem('pbf_progress') || '{"done":{}}'); } catch { return { done: {} }; } }
function saveProgress(p) { localStorage.setItem('pbf_progress', JSON.stringify(mergeProgress(localProgress(), p))); }

// ───────── Titel ─────────
$('#logoBro').src = spriteIcon('pinkbro', 4);
$('#nameIn').value = localStorage.getItem('pbf_name') || '';
$('#nameIn').addEventListener('change', () => localStorage.setItem('pbf_name', $('#nameIn').value.trim()));
const params = new URLSearchParams(location.search);
const invitedCode = (params.get('raum') || params.get('room') || '').toUpperCase().slice(0, 5);
if (invitedCode) {
  $('#codeIn').value = invitedCode;
  $('#invited').classList.remove('hidden');
  $('#invited').innerHTML = `Du wurdest in Raum <b class="code" style="font-size:18px">${esc(invitedCode)}</b> eingeladen!<br><button id="btnJoinInv" class="primary">Jetzt beitreten</button>`;
  $('#btnJoinInv').onclick = () => join(invitedCode);
}
const sess = savedSession();
if (sess && sess.code && !invitedCode) {
  $('#resume').classList.remove('hidden');
  $('#resume').innerHTML = `Laufender Raum <b>${esc(sess.code)}</b> gefunden.<br><button id="btnResume" class="primary">Wieder einsteigen</button> <button id="btnForget" class="ghost small">Vergessen</button>`;
  $('#btnResume').onclick = () => startLink('join', { code: sess.code, token: sess.token });
  $('#btnForget').onclick = () => { clearSession(); $('#resume').classList.add('hidden'); };
}

function playerName() {
  const n = $('#nameIn').value.trim() || localStorage.getItem('pbf_name') || '';
  if (n) localStorage.setItem('pbf_name', n);
  return n;
}

$('#btnCreate').onclick = () => startLink('create');
$('#btnJoin').onclick = () => join($('#codeIn').value);
$('#codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') join($('#codeIn').value); });
$('#btnSolo').onclick = () => startLink('solo');
$('#creditsLink').onclick = (e) => { e.preventDefault(); $('#credits').classList.remove('hidden'); };
$('#credClose').onclick = () => $('#credits').classList.add('hidden');
document.addEventListener('pointerdown', () => { initAudio(); if (!inGame) playMusic(5); }, { once: true });

function join(code) {
  code = String(code || '').toUpperCase().trim();
  if (code.length !== 5) { sfx.error(); $('#codeIn').focus(); flash('Bitte einen 5-stelligen Raumcode eingeben.'); return; }
  const prev = savedSession(true);
  startLink('join', prev && prev.code === code ? { code, token: prev.token } : { code });
}

function flash(msg) {
  const el = $('#srvStatus');
  el.textContent = msg; el.className = 'srv off';
  setTimeout(checkServer, 3500);
}

function startLink(kind, extra = {}) {
  initAudio();
  if (link) link.close();
  const handlers = { onMessage, onStatus };
  const name = playerName();
  const progress = localProgress();
  if (kind === 'solo') {
    link = new LocalLink(handlers);
    link.open({ name: name || 'Du', progress });
  } else {
    link = new WsLink(handlers);
    if (extra.token) link.session = { code: extra.code, token: extra.token };
    link.open(kind === 'create' ? { t: 'create', name, progress } : { t: 'join', code: extra.code, name, progress });
  }
}

function onStatus(state, info) {
  hud.conn(state, info);
  const r = $('#connRetry'); if (r) r.onclick = () => link && link.retryNow();
  const m = $('#connMenu'); if (m) m.onclick = () => leave();
}

function onMessage(m) {
  switch (m.t) {
    case 'welcome': myPid = m.pid; break;
    case 'error':
      sfx.error();
      if (!room) { showScreen('title'); flash(m.msg); if (link) { link.close(); link = null; } }
      else hud.toast(m.msg, 'warn');
      hud.conn('online');
      break;
    case 'room': onRoom(m); break;
    case 'start': if (m.resume && inGame && game.levelId === m.levelId) break; startLevel(m.levelId); break;
    case 'lobby': toLobby(); break;
    case 'snap': if (inGame) { game.onSnap(m); hud.setSimTime(m.time); } break;
    case 'ev':
      if (inGame) game.onEvents(m.list);
      else for (const e of m.list) { if (e.e === 'joined') { sfx.join(); } }
      for (const e of m.list) if (e.e === 'complete' && e.progress) saveProgress(e.progress);
      break;
  }
}

function onRoom(m) {
  const first = !room;
  room = m;
  saveProgress(m.progress);
  // eigenen Fortschritt in den Raum geben (falls lokal mehr freigeschaltet ist)
  if (first) link.send({ t: 'progress', progress: localProgress() });
  game.setRoom(m, myPid);
  hud.setTeam(m.players, myPid, m.solo || m.players.length < 2);
  if (first && m.state === 'lobby') showLobby();
  if (!inGame && m.state === 'lobby') renderLobby();
  if (!inGame && (m.state === 'play') && first) { /* start-Nachricht folgt */ }
  if (inGame && m.state === 'done') hud.stopTimer();
}

// ───────── Lobby ─────────
function showScreen(name) {
  for (const id of ['title', 'lobby']) $('#' + id).classList.toggle('hidden', id !== name);
  hud.show(name === 'game');
}

function showLobby() {
  showScreen('lobby');
  selected = room.levelId;
  renderLobby();
}

function renderLobby() {
  if (!room) return;
  selected = room.levelId;
  $('#roomCode').textContent = room.solo ? 'SOLO' : room.code;
  $('#btnCopy').classList.toggle('hidden', room.solo);
  $('#btnCopyCode').classList.toggle('hidden', room.solo);
  $('#inviteHelp').textContent = room.solo ? 'Übungsmodus: Du spielst allein. Für Koop erstelle im Hauptmenü einen Raum.' : 'Schick den Link an deine Mitspielerin oder deinen Mitspieler – sie öffnen ihn einfach im eigenen Browser auf ihrem Gerät.';
  $('#btnSwapL').classList.toggle('hidden', room.players.length < 2);
  // Team
  const cards = [0, 1].map((slot) => {
    const p = room.players.find((x) => x.slot === slot);
    const ch = CHARACTERS[slot];
    if (!p) return room.solo ? '' : `<div class="pcard empty"><img src="${spriteIcon(ch.sprite, 2)}" style="filter:grayscale(1)"><div><div class="nm">${ch.name}</div><div class="st">Wartet auf Mitspieler…</div></div></div>`;
    return `<div class="pcard"><img src="${spriteIcon(ch.sprite, 2)}"><div><div class="nm">${esc(p.name)}${p.pid === myPid ? ' (du)' : ''}</div><div class="rl">spielt ${ch.name} · ${ROLES[p.role].name}</div><div class="st"><span class="dot ${p.connected ? 'on' : 'off'}"></span>${p.connected ? 'verbunden' : 'getrennt'}</div></div></div>`;
  });
  $('#team').innerHTML = cards.join('');
  // Levelraster
  const prog = room.progress;
  $('#levelGrid').innerHTML = WORLDS.map((w, wi) => `<div class="world w${wi}"><div class="wn">${w.name}<small>${w.sub}</small></div>${LEVELS.filter((l) => l.world === wi).map((l) => {
    const open = isUnlocked(prog, l.id);
    const d = prog.done[l.id];
    return `<button class="lv ${open ? '' : 'locked'} ${l.id === selected ? 'sel' : ''}" data-id="${l.id}" ${open ? '' : 'disabled'}><b>${l.code}</b>${open ? esc(l.name) : '🔒 gesperrt'}<div class="s">${d ? '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars) : '&nbsp;'}</div></button>`;
  }).join('')}</div>`).join('');
  // Klick wählt, zweiter Klick aufs selbe Level kurz danach startet es (das Raster wird
  // beim Auswählen neu gezeichnet, daher kein natives dblclick).
  for (const b of document.querySelectorAll('.lv')) b.onclick = (e) => {
    if (b.disabled) return;
    const id = +b.dataset.id, now = performance.now();
    sfx.click();
    if (e.detail >= 2 || (lastLvClick.id === id && now - lastLvClick.at < 450)) { lastLvClick.id = -1; link.send({ t: 'start', levelId: id }); return; }
    lastLvClick = { id, at: now };
    link.send({ t: 'select', levelId: id });
  };
  // Info
  const L = LEVELS[selected];
  const counts = {};
  for (const b of L.bots) counts[b.type] = (counts[b.type] || 0) + 1;
  const d = prog.done[selected];
  const newGadget = GADGETS.find((g) => g.unlock === selected);
  $('#levelInfo').innerHTML = `<small>${L.code} · ${WORLDS[L.world].name}</small><h3>${esc(L.name)}</h3><p>${esc(L.task)}</p>
    <div class="vars">${Object.entries(counts).map(([t, n]) => `<div class="var"><img src="${spriteIcon(VARIANTS[t].sprite, 2)}"><div><b>${n}× ${VARIANTS[t].name}</b><br>${VARIANTS[t].title}</div></div>`).join('')}</div>
    ${newGadget && selected > 0 ? `<p>Neu: ${newGadget.icon} <b>${newGadget.name}</b></p>` : ''}
    <p class="small">${d ? `Bestzeit ${fmtTime(d.time)} · ${'★'.repeat(d.stars)}` : 'Noch nicht geschafft'} · 3 Sterne unter ${fmtTime(L.par)}</p>
    <p class="small">Gadgets: ${GADGETS.filter((g) => selected >= g.unlock).map((g) => g.icon + ' ' + g.name).join(', ')}</p>`;
}

$('#btnStart').onclick = () => { sfx.click(); link.send({ t: 'start', levelId: selected }); };
$('#btnSwapL').onclick = () => link.send({ t: 'swap' });
$('#btnLeave').onclick = () => leave();
$('#btnCopy').onclick = () => copy(inviteLink());
$('#btnCopyCode').onclick = () => copy(room.code);
function inviteLink() {
  const u = new URL(location.href);
  u.search = '';
  u.searchParams.set('raum', room.code);
  const srv = new URLSearchParams(location.search).get('server');
  if (srv) u.searchParams.set('server', srv);
  return u.toString();
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { prompt('Zum Kopieren:', text); }
  $('#copyOk').classList.remove('hidden');
  setTimeout(() => $('#copyOk').classList.add('hidden'), 1500);
}

function leave() {
  if (link) link.close();
  link = null; room = null; inGame = false;
  clearSession();
  document.exitPointerLock?.();
  for (const id of ['complete', 'pause']) $('#' + id).classList.add('hidden');
  hud.conn('closed');
  game.inputEnabled = false;
  game.menuScene();
  showScreen('title');
  $('#resume').classList.add('hidden');
  history.replaceState(null, '', location.pathname + (new URLSearchParams(location.search).get('server') ? '?server=' + new URLSearchParams(location.search).get('server') : ''));
  playMusic(5);
  checkServer();
}

// ───────── Spiel ─────────
function startLevel(id) {
  inGame = true;
  $('#complete').classList.add('hidden');
  $('#pause').classList.add('hidden');
  showScreen('game');
  game.setRoom(room, myPid);
  game.loadLevel(id);
  game.inputEnabled = true;
  hud.setTeam(room.players, myPid, room.solo || room.players.length < 2);
  hud.setLockHint(true);
  hud.tip(id === 0 ? 'Klicke ins Bild. Dann: WASD laufen, Maus schaut sich um. Fangt gemeinsam alle PinkBros!' : LEVELS[id].task);
}

function toLobby() {
  inGame = false;
  game.inputEnabled = false;
  document.exitPointerLock?.();
  $('#complete').classList.add('hidden');
  $('#pause').classList.add('hidden');
  game.menuScene();
  playMusic(5);
  showLobby();
}

$('#cMenu').onclick = () => link.send({ t: 'lobby' });
$('#cAgain').onclick = () => link.send({ t: 'start', levelId: game.levelId });
$('#cNext').onclick = () => link.send({ t: 'start', levelId: game.levelId + 1 });

// Pause beim Verlassen der Mauserfassung (Esc)
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && inGame && game.inputEnabled && !game.complete) openPause();
});
function openPause() {
  const s = audioSettings();
  $('#sSens').value = game.settings.sens; $('#sSfx').value = s.sfx; $('#sMusic').value = s.music; $('#sInvert').checked = !!game.settings.invertY;
  $('#pause').classList.remove('hidden');
}
$('#pResume').onclick = () => { $('#pause').classList.add('hidden'); $('#game').requestPointerLock?.(); };
$('#pLobby').onclick = () => link.send({ t: 'lobby' });
$('#pLeave').onclick = () => leave();
$('#sSens').oninput = (e) => { game.settings.sens = +e.target.value; game.saveSettings(); };
$('#sInvert').onchange = (e) => { game.settings.invertY = e.target.checked; game.saveSettings(); };
$('#sSfx').oninput = (e) => setVolume('sfx', +e.target.value);
$('#sMusic').oninput = (e) => setVolume('music', +e.target.value);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !$('#pause').classList.contains('hidden') && !document.pointerLockElement) { /* Esc schließt nicht automatisch */ }
});

// ───────── Serverstatus ─────────
async function checkServer() {
  const el = $('#srvStatus');
  el.className = 'srv wait'; el.textContent = 'Prüfe Koop-Server…';
  const url = httpFromWs(serverUrl()) + '/health';
  const ctrl = new AbortController();
  const slow = setTimeout(() => { el.textContent = 'Koop-Server wacht gerade auf (kann bis zu 1 Minute dauern)…'; }, 3000);
  const t = setTimeout(() => ctrl.abort(), 60000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    const j = await r.json();
    el.className = 'srv on'; el.textContent = `Koop-Server online · ${j.rooms} aktive Räume`;
  } catch {
    el.className = 'srv off'; el.textContent = 'Koop-Server nicht erreichbar – „Allein üben“ geht trotzdem.';
  } finally { clearTimeout(slow); clearTimeout(t); }
}
checkServer();
showScreen('title');

// Beim Schließen der Seite sauber trennen (der Platz bleibt reserviert)
window.addEventListener('beforeunload', () => { if (link && link.ws) link.ws.close(); });
void stopMusic;
