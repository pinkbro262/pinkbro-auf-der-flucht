// HUD und Rückmeldungen im Spiel (DOM-Overlay über dem 3D-Bild).
import { GADGETS, VARIANTS, WORLDS, ROLES } from '../shared/constants.js';
import { spriteIcon } from './voxel.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Hud {
  constructor() {
    this.root = $('#hud');
    this.timerStart = 0;
    this.timerOn = false;
    this.cds = {};
    setInterval(() => this.tickTimer(), 200);
  }
  show(on) { this.root.classList.toggle('hidden', !on); }

  setLevel(level) {
    $('#lvlCode').textContent = `${level.code} · ${WORLDS[level.world].name}`;
    $('#lvlName').textContent = level.name;
    $('#lvlTask').textContent = level.task;
    this.timerStart = performance.now();
    this.simT = 0;
    this.timerOn = true;
    $('#tip').classList.add('hidden');
    $('#hint').classList.add('hidden');
    $('#big').classList.remove('show');
  }
  setSimTime(t) { this.simT = t; }
  tickTimer() {
    if (!this.timerOn) return;
    const s = this.simT ?? (performance.now() - this.timerStart) / 1000;
    $('#timer').textContent = fmtTime(s);
  }
  stopTimer() { this.timerOn = false; }

  setCatch(n, total) {
    const el = $('#catchN');
    if (el.textContent !== `${n}/${total}`) { el.textContent = `${n}/${total}`; el.parentElement.classList.remove('pulse'); void el.offsetWidth; el.parentElement.classList.add('pulse'); }
  }
  setRoster(types, caughtTypes) {
    const key = types.join() + '|' + caughtTypes.join();
    if (key === this.rosterKey) return;
    this.rosterKey = key;
    const left = [...caughtTypes];
    $('#roster').innerHTML = types.map((t) => {
      const i = left.indexOf(t);
      const got = i >= 0; if (got) left.splice(i, 1);
      return `<img class="${got ? 'got' : ''}" src="${spriteIcon(VARIANTS[t].sprite, 2)}" title="${esc(VARIANTS[t].name + ' – ' + VARIANTS[t].title)}">`;
    }).join('');
  }

  setGadgets(unlocked, sel) {
    $('#gadgets').innerHTML = GADGETS.map((g, i) => `<div class="gad ${i === sel ? 'sel' : ''} ${unlocked[i] ? '' : 'locked'}" data-i="${i}"><span class="k">${g.key}</span><span class="ic">${unlocked[i] ? g.icon : '🔒'}</span><span class="nm">${g.name}</span><div class="cd"></div></div>`).join('');
  }
  cooldown(i, dur) {
    const el = document.querySelector(`.gad[data-i="${i}"] .cd`);
    if (!el || dur < 0.3) return;
    el.style.transition = 'none'; el.style.transform = 'scaleY(1)';
    void el.offsetWidth;
    el.style.transition = `transform ${dur}s linear`; el.style.transform = 'scaleY(0)';
  }

  setTeam(players, myPid, solo) {
    const me = players.find((p) => p.pid === myPid);
    const other = players.find((p) => p.pid !== myPid);
    const role = me ? me.role : 'treiber';
    $('#roleBadge').innerHTML = `<b>${ROLES[role].name}</b><small>${solo ? 'Übungsmodus: alle Fähigkeiten aktiv' : ROLES[role].desc}</small>`;
    $('#roleBadge').className = 'role ' + role;
    $('#partner').innerHTML = solo ? '<span class="dot off"></span>Allein unterwegs' : other ? `<span class="dot ${other.connected ? 'on' : 'off'}"></span>${esc(other.name)} · ${ROLES[other.role].name}${other.connected ? '' : ' · <em>getrennt – wartet auf Wiedereinstieg</em>'}` : '<span class="dot off"></span>Warte auf Mitspieler…';
  }

  toast(msg, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = msg;
    $('#toasts').prepend(el);
    while ($('#toasts').children.length > 5) $('#toasts').lastChild.remove();
    setTimeout(() => el.classList.add('out'), 3800);
    setTimeout(() => el.remove(), 4400);
  }
  big(title, sub = '', kind = '') {
    const el = $('#big');
    el.className = 'big ' + kind;
    el.innerHTML = `<div class="t">${esc(title)}</div><div class="s">${esc(sub)}</div>`;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this.bigT);
    this.bigT = setTimeout(() => el.classList.remove('show'), 2200);
  }
  tip(text) {
    const el = $('#tip');
    el.innerHTML = `<b>Tipp</b> ${esc(text)}`;
    el.classList.remove('hidden');
    clearTimeout(this.tipT);
    this.tipT = setTimeout(() => el.classList.add('hidden'), 9000);
  }
  hint(title, text, type) {
    const el = $('#hint');
    el.innerHTML = `<img src="${spriteIcon(VARIANTS[type].sprite, 3)}"><div><b>${esc(title)}</b><p>${esc(text)}</p></div>`;
    el.classList.remove('hidden');
    clearTimeout(this.hintT);
    this.hintT = setTimeout(() => el.classList.add('hidden'), 9000);
  }
  prompt(text) {
    const el = $('#prompt');
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('hidden', !text);
  }
  setLockHint(on) { $('#lockHint').classList.toggle('hidden', !on); }
  showHelp(on) { $('#help').classList.toggle('hidden', !on); }

  pingLabel(text, who, color) {
    const el = document.createElement('div');
    el.className = 'pingLabel';
    el.style.setProperty('--c', color);
    el.innerHTML = `<b>${esc(text)}</b><small>${esc(who)}</small><i></i>`;
    $('#labels').appendChild(el);
    return el;
  }
  placeLabel(el, s, dist, alpha) {
    el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
    el.style.opacity = alpha;
    el.classList.toggle('edge', s.off);
    el.querySelector('i').textContent = dist;
  }
  partnerArrow(s, name, dist, color) {
    const el = $('#partnerArrow');
    if (!s) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.style.setProperty('--c', color);
    el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%)`;
    el.querySelector('.arr').style.transform = `rotate(${s.ang}rad)`;
    el.querySelector('.n').textContent = `${name} · ${dist} m`;
  }

  conn(state, info = {}) {
    const el = $('#conn');
    if (state === 'online' || state === 'closed') { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    if (state === 'replaced') { el.innerHTML = '<b>In einem anderen Fenster weitergespielt</b><small>Dein Platz im Raum wird gerade von einem anderen Tab oder Gerät genutzt.</small><button id="connRetry">Hier weiterspielen</button> <button id="connMenu" class="ghost">Zum Hauptmenü</button>'; return; }
    if (state === 'connecting') el.innerHTML = '<b>Verbinde mit dem Koop-Server…</b><small>Der kostenlose Server schläft manchmal und braucht bis zu einer Minute zum Aufwachen.</small>';
    else el.innerHTML = `<b>Verbindung verloren</b><small>Neuer Versuch ${info.attempt ? '#' + info.attempt : ''} in ${Math.ceil((info.delay || 1000) / 1000)} s – dein Platz im Raum bleibt reserviert.</small><button id="connRetry">Jetzt erneut verbinden</button> <button id="connMenu" class="ghost">Zum Hauptmenü</button>`;
  }

  showComplete(e, level) {
    $('#complete').classList.remove('hidden');
    $('#cStars').innerHTML = [1, 2, 3].map((i) => `<span class="${i <= e.stars ? 'on' : ''}">★</span>`).join('');
    $('#cTitle').textContent = `${level.code} ${level.name} geschafft!`;
    $('#cTime').textContent = `Zeit: ${fmtTime(e.time)} · Bestzeit für 3 Sterne: ${fmtTime(level.par)}`;
    const next = level.id + 1;
    const unlocks = [];
    if (next < 20) unlocks.push(`Level ${Math.floor(next / 4) + 1}-${(next % 4) + 1} freigeschaltet`);
    if (next < 20 && next % 4 === 0) unlocks.push(`Neue Welt: ${WORLDS[next / 4].name}!`);
    const g = GADGETS.find((x) => x.unlock === next);
    if (g) unlocks.push(`Neues Gadget: ${g.icon} ${g.name}`);
    if (next >= 20) unlocks.push('Alle Level geschafft – ihr seid die besten PinkBro-Fänger!');
    $('#cUnlocks').innerHTML = unlocks.map((u) => `<li>${esc(u)}</li>`).join('');
    $('#cNext').classList.toggle('hidden', next >= 20);
    this.stopTimer();
  }
  hideComplete() { $('#complete').classList.add('hidden'); }
}

export function fmtTime(s) {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}
