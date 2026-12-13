// Spiel-Client: Rendering, Steuerung, Kamera, Gadgets, Interpolation und Effekte.
import * as THREE from 'three';
import { LEVELS } from '../shared/levels.js';
import { stepBody, solidsAt, rayBoxes } from '../shared/physics.js';
import { PLAYER, GADGETS, VARIANTS, CHARACTERS, NET } from '../shared/constants.js';
import { BOT_TYPES, BOT_STATE } from '../shared/sim.js';
import { LevelView } from './world.js';
import { makeCharacter } from './voxel.js';
import { sfx, playMusic } from './audio.js';

const ST = Object.fromEntries(BOT_STATE.map((s, i) => [s, i]));
const tmpV = new THREE.Vector3();
const SLOT_COLORS = ['#2ec4c0', '#a6e22e'];

function textSprite(text, color = '#ffffff', bg = 'rgba(25,10,35,.72)', scale = 1) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 30px system-ui, sans-serif';
  const w = Math.min(248, g.measureText(text).width + 30);
  g.fillStyle = bg; g.beginPath(); g.roundRect(128 - w / 2, 10, w, 46, 18); g.fill();
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(2.2 * scale, 0.55 * scale, 1);
  s.renderOrder = 5;
  return s;
}

export class Game {
  constructor(canvas, hud, net) {
    this.hud = hud;
    this.net = net; // {send}
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
    this.keys = new Set();
    this.mouse = { dx: 0, dy: 0, locked: false };
    this.cam = { yaw: 0, pitch: 0.35, dist: 7, curDist: 7 };
    this.levelId = -1;
    this.view = null;
    this.particles = [];
    this.pings = [];
    this.effects = [];
    this.snaps = [];
    this.timeOffset = null;
    this.remote = new Map();
    this.botViews = new Map();
    this.baitViews = new Map();
    this.roles = {};
    this.players = [];
    this.myPid = 0;
    this.mySlot = 0;
    this.paused = false;
    this.inputEnabled = false;
    this.sendAcc = 0;
    this.clock = new THREE.Clock();
    this.settings = JSON.parse(localStorage.getItem('pbf_settings') || '{"sens":1,"invertY":false}');
    this.setupInput(canvas);
    this.menuScene();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  saveSettings() { localStorage.setItem('pbf_settings', JSON.stringify(this.settings)); }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ───────── Menü-Hintergrund ─────────
  menuScene() {
    this.clearLevel();
    const g = new THREE.Group();
    this.menuGroup = g;
    this.scene.add(g);
    this.scene.background = new THREE.Color('#ffb3d9');
    this.scene.fog = new THREE.Fog('#ffb3d9', 20, 60);
    g.add(new THREE.HemisphereLight('#fff0fa', '#7a3d6b', 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 2); sun.position.set(5, 10, 8); sun.castShadow = true; g.add(sun);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.5, 1, 40), new THREE.MeshLambertMaterial({ color: '#ff7cc0' }));
    floor.position.y = -0.5; floor.receiveShadow = true; g.add(floor);
    const names = ['pinkbro', 'volty', 'shroomy', 'frosty', 'astro', 'blau', 'gelb', 'gruen'];
    this.menuBros = names.map((n, i) => {
      const c = makeCharacter(n, n === 'pinkbro' ? 2.2 : 1.4);
      const a = (i / names.length) * Math.PI * 2;
      c.position.set(Math.sin(a) * (i === 0 ? 0 : 5.5), 0, Math.cos(a) * (i === 0 ? 0 : 5.5));
      if (i === 0) c.position.set(0, 0, 1.5);
      c.userData.phase = i * 0.7;
      g.add(c);
      return c;
    });
    for (const n of ['bucko', 'mintzy']) {
      const c = makeCharacter(n, 1.7);
      c.position.set(n === 'bucko' ? -2.6 : 2.6, 0, 3.2);
      c.rotation.y = n === 'bucko' ? 0.5 : -0.5;
      c.userData.phase = n === 'bucko' ? 0.3 : 1.2;
      g.add(c);
      this.menuBros.push(c);
    }
    this.camera.position.set(0, 3.2, 12);
    this.camera.lookAt(0, 1.2, 0);
  }

  clearLevel() {
    if (this.menuGroup) { this.scene.remove(this.menuGroup); this.menuGroup = null; }
    if (this.view) { this.view.dispose(); this.view = null; }
    for (const r of this.remote.values()) this.scene.remove(r.mesh);
    for (const b of this.botViews.values()) { this.scene.remove(b.mesh); this.scene.remove(b.ghost); }
    for (const b of this.baitViews.values()) this.scene.remove(b);
    for (const p of this.particles) this.scene.remove(p.mesh);
    for (const p of this.pings) { this.scene.remove(p.mesh); p.el.remove(); }
    for (const e of this.effects) this.scene.remove(e.obj);
    if (this.meMesh) this.scene.remove(this.meMesh);
    if (this.rope) { this.scene.remove(this.rope); this.rope = null; }
    this.remote.clear(); this.botViews.clear(); this.baitViews.clear();
    this.particles = []; this.pings = []; this.effects = []; this.snaps = [];
    this.levelId = -1;
  }

  // ───────── Level laden ─────────
  loadLevel(levelId, roomInfo) {
    this.clearLevel();
    this.level = LEVELS[levelId];
    this.levelId = levelId;
    this.view = new LevelView(this.scene, this.level);
    const sp = this.level.spawn;
    const off = this.mySlot === 1 ? 1.4 : -1.4;
    this.me = { body: { p: [sp[0] + off, sp[1] + 0.1, sp[2]], v: [0, 0, 0], hw: PLAYER.hw, h: PLAYER.h, onGround: false, padStep: true }, yaw: Math.PI, anim: 0, coyote: 0, jumpBuf: 0, hook: null, cp: 0, lastGround: true, netSwing: 0, gadgetCd: {} };
    this.cam.yaw = 0; this.cam.pitch = 0.32;
    this.meMesh = makeCharacter(CHARACTERS[this.mySlot].sprite, 1.7);
    this.scene.add(this.meMesh);
    this.netMesh = this.makeNet();
    this.meMesh.add(this.netMesh);
    this.gadget = 0;
    this.tipsSeen = new Set();
    this.hintsSeen = new Set();
    this.caughtTypes = [];
    this.startedAt = performance.now();
    this.timeOffset = null;
    this.lastSnap = null;
    this.complete = null;
    this.hud.setLevel(this.level);
    this.hud.setGadgets(this.unlockedGadgets(), this.gadget);
    this.hud.setRoster(this.level.bots.map((b) => b.type), []);
    playMusic(this.level.world);
    const newG = GADGETS.find((g) => g.unlock === levelId && levelId > 0);
    if (newG) setTimeout(() => { this.hud.big(`Neues Gadget: ${newG.icon} ${newG.name}`, newG.desc); sfx.unlock(); }, 900);
  }

  unlockedGadgets() { return GADGETS.map((g) => this.levelId >= g.unlock); }

  makeNet() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 18), new THREE.MeshLambertMaterial({ color: '#ffd23f' }));
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 10, 1, true), new THREE.MeshLambertMaterial({ color: '#ffffff', wireframe: true }));
    mesh.rotation.x = Math.PI; mesh.position.y = -0.35;
    const net = new THREE.Group(); net.add(ring); ring.rotation.x = Math.PI / 2; net.add(mesh);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1), new THREE.MeshLambertMaterial({ color: '#8a5a33' }));
    stick.position.y = -0.55;
    net.position.y = 1.1;
    g.add(stick); g.add(net);
    g.position.set(0.55, 0.9, 0.1);
    g.rotation.x = 0.4;
    return g;
  }

  // ───────── Eingabe ─────────
  setupInput(canvas) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (!this.inputEnabled) return;
      const k = e.code;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(k)) e.preventDefault();
      if (this.keys.has(k)) return;
      this.keys.add(k);
      this.onKey(k);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.me && this.me.body.v[1] > 0 && !this.me.hook && !this.me.bounced) this.me.body.v[1] *= 0.55;
      if (e.code === 'Tab') this.hud.showHelp(false);
    });
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('click', () => {
      if (this.inputEnabled && !this.mouse.locked && this.levelId >= 0) canvas.requestPointerLock?.();
    });
    document.addEventListener('pointerlockchange', () => {
      this.mouse.locked = document.pointerLockElement === canvas;
      this.hud.setLockHint(!this.mouse.locked && this.inputEnabled && this.levelId >= 0);
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.mouse.locked) return;
      this.mouse.dx += e.movementX; this.mouse.dy += e.movementY;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.mouse.locked || !this.inputEnabled) return;
      if (e.button === 0) this.useGadget();
      if (e.button === 1) { e.preventDefault(); this.ping(); }
      if (e.button === 2) this.useGadget(0);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      if (!this.inputEnabled) return;
      this.cam.dist = Math.max(3.5, Math.min(13, this.cam.dist + Math.sign(e.deltaY) * 0.8));
    }, { passive: true });
  }

  onKey(k) {
    if (!this.me || this.levelId < 0) return;
    if (k === 'Space') this.me.jumpBuf = 0.14;
    if (k.startsWith('Digit')) {
      const i = +k.slice(5) - 1;
      if (i >= 0 && i < GADGETS.length) {
        if (this.unlockedGadgets()[i]) { this.gadget = i; sfx.click(); this.hud.setGadgets(this.unlockedGadgets(), i); }
        else this.hud.toast(`${GADGETS[i].name} wird in Level ${LEVELS[GADGETS[i].unlock].code} freigeschaltet.`);
      }
    }
    if (k === 'KeyE') this.interact();
    if (k === 'KeyF') this.scare();
    if (k === 'KeyQ') this.ping();
    if (k === 'KeyT') this.net.send({ t: 'swap' });
    if (k === 'Tab') this.hud.showHelp(true);
  }

  // ───────── Zeit ─────────
  simNow() {
    const now = performance.now() / 1000;
    return this.timeOffset === null ? 0 : now + this.timeOffset;
  }

  onSnap(s) {
    const now = performance.now() / 1000;
    const target = s.time - now;
    if (this.timeOffset === null || Math.abs(target - this.timeOffset) > 1) this.timeOffset = target;
    else this.timeOffset += (target - this.timeOffset) * 0.08;
    this.lastSnap = s;
    this.snaps.push(s);
    if (this.snaps.length > 30) this.snaps.shift();
    this.hud.setCatch(s.caught, s.total);
    const types = [];
    for (const b of s.bots) if (b[6] === ST.caught) types.push(BOT_TYPES[b[1]]);
    this.hud.setRoster(this.level.bots.map((b) => b.type), types);
  }

  // Interpolierter Zustand zur Zeit rt
  sampled(rt) {
    const sn = this.snaps;
    if (!sn.length) return null;
    let a = sn[0], b = sn[sn.length - 1];
    for (let i = sn.length - 1; i > 0; i--) if (sn[i - 1].time <= rt) { a = sn[i - 1]; b = sn[i]; break; }
    const f = b.time > a.time ? Math.max(0, Math.min(1.2, (rt - a.time) / (b.time - a.time))) : 1;
    return { a, b, f };
  }

  // ───────── Ereignisse vom Server ─────────
  onEvents(list) {
    for (const e of list) {
      const mine = e.by === this.myPid;
      const who = this.players.find((p) => p.pid === e.by);
      const whoName = who ? who.name : '';
      const bv = e.bot !== undefined ? this.botViews.get(e.bot) : null;
      switch (e.e) {
        case 'caught': {
          sfx.catch();
          const v = VARIANTS[e.type];
          this.hud.big(mine ? 'GEFANGEN!' : `${whoName} hat gefangen!`, `${v.name} (${v.title}) · ${e.n}/${e.total}`, 'catch');
          if (bv) { bv.catchAnim = 0; this.burst(bv.mesh.position, '#ffd23f', 26, 6); this.burst(bv.mesh.position, '#ff4fa3', 14, 4); }
          break;
        }
        case 'dup': this.hud.toast('Doppelgriff! Ihr wart gleichzeitig dran – der Fang zählt einmal.', 'info'); sfx.dup(); break;
        case 'blocked': sfx.blocked(); if (bv) this.burst(bv.mesh.position, '#bfefff', 14, 4); if (mine) { this.hud.toast('Abgeblockt! Der Eisschild schützt von vorn.', 'warn'); this.showHint(e.type); } break;
        case 'decoy': sfx.decoy(); if (bv) { this.burst(bv.mesh.position, '#d9b3ff', 20, 3, 'smoke'); bv.poofed = true; } if (mine) { this.hud.toast('Nur eine Sporen-Kopie! Der echte ShroomyBro ist woanders.', 'warn'); this.showHint('shroomy'); } break;
        case 'miss': if (mine) { sfx.miss(); this.hud.toast('Daneben! Näher ran oder genauer zielen.', 'warn'); this.showHint(e.type); } break;
        case 'swing': if (!mine) { const r = this.remote.get(e.by); if (r) r.swing = 0.3; } break;
        case 'flush': sfx.flush(); if (bv) this.burst(bv.mesh.position, '#ffffff', 16, 3, 'smoke'); this.hud.toast(mine ? 'Aufgescheucht! Schnell hinterher!' : `${whoName} hat einen PinkBro aufgescheucht!`, 'info'); break;
        case 'empty': if (mine) this.hud.toast('Hier ist niemand versteckt.'); break;
        case 'scare': sfx.scare(); this.effectRing(e.p, '#ff9f3f', 10, 0.6); break;
        case 'norole': if (mine) { sfx.error(); this.hud.toast('Scheuchen (F) kann nur der Treiber. Mit T tauscht ihr die Rollen.', 'warn'); } break;
        case 'scan': sfx.scan(); this.effectRing(e.p, '#4fd6ff', 40, 1.4); if (!mine) this.hud.toast(`${whoName} scannt die Umgebung.`); break;
        case 'bait': sfx.bait(); break;
        case 'eat': if (bv) this.hud.toast(`${VARIANTS[BOT_TYPES[bv.ti]].name} nascht am Köder – jetzt zugreifen!`, 'info'); break;
        case 'ping': sfx.ping(); this.addPing(e); break;
        case 'hook': if (!mine) this.effectLine(e.by, e.to); break;
        case 'switch': sfx.switch(); if (e.kind === 'dual') this.hud.toast(mine ? 'Schalter gedrückt – jetzt muss der zweite gleich folgen!' : `${whoName} hat einen Doppelschalter gedrückt – drück deinen jetzt!`, 'info'); else this.hud.toast(e.dur ? `Hebel umgelegt – ${e.dur} Sekunden Zeit!` : 'Hebel umgelegt!', 'info'); break;
        case 'dualok': sfx.unlock(); this.hud.big('Teamwork!', 'Beide Schalter aktiv – der Weg ist frei.'); break;
        case 'gate': sfx.gate(); break;
        case 'plate': if (e.on) sfx.switch(); break;
        case 'trick': sfx.trick(); if (bv) this.burst(bv.mesh.position, '#c77dff', 24, 4, 'smoke'); break;
        case 'dash': sfx.dash(); break;
        case 'tired': break;
        case 'fly': break;
        case 'respawn': if (bv) this.burst(bv.mesh.position, '#ffffff', 14, 3, 'smoke'); break;
        case 'poof': if (bv) { this.burst(bv.mesh.position, '#d9b3ff', 12, 3, 'smoke'); bv.poofed = true; } break;
        case 'roles': {
          for (const [pid, role] of Object.entries(e.roles)) this.roles[pid] = role;
          sfx.switch();
          this.hud.toast(`Rollen getauscht! Du bist jetzt ${this.roles[this.myPid] === 'treiber' ? 'Treiber' : 'Fänger'}.`, 'info');
          break;
        }
        case 'complete': this.onComplete(e); break;
        case 'joined': sfx.join(); this.hud.toast(`${e.name} ist dabei!`, 'info'); break;
        case 'left': this.hud.toast(`${e.name} hat die Verbindung verloren – der Platz bleibt frei für den Wiedereinstieg.`, 'warn'); break;
      }
    }
  }

  showHint(type) {
    if (!type || this.hintsSeen.has(type)) return;
    this.hintsSeen.add(type);
    const v = VARIANTS[type];
    this.hud.hint(`${v.name} – ${v.title}`, v.hint, type);
  }

  onComplete(e) {
    this.complete = e;
    sfx.complete();
    this.inputEnabled = false;
    document.exitPointerLock?.();
    setTimeout(() => this.hud.showComplete(e, this.level), 900);
  }

  // ───────── Aktionen ─────────
  camForward() {
    const cy = this.cam.yaw, cp = this.cam.pitch;
    return new THREE.Vector3(-Math.sin(cy) * Math.cos(cp), -Math.sin(cp), -Math.cos(cy) * Math.cos(cp));
  }

  aimPoint(maxDist = 60) {
    const o = this.camera.position.clone();
    const d = new THREE.Vector3(); this.camera.getWorldDirection(d);
    const solids = solidsAt(this.level, this.simNow(), this.gateState());
    const hit = rayBoxes(solids, [o.x, o.y, o.z], [d.x, d.y, d.z], maxDist);
    return { point: o.clone().addScaledVector(d, Math.min(hit.dist, maxDist)), hit: hit.dist < maxDist, dir: d, origin: o };
  }

  gateState() {
    const g = {};
    if (this.lastSnap) for (const id of this.lastSnap.gates) g[id] = true;
    return g;
  }

  useGadget(force) {
    if (!this.me || this.complete) return;
    const idx = force ?? this.gadget;
    const gad = GADGETS[idx];
    if (!this.unlockedGadgets()[idx]) return;
    const now = performance.now() / 1000;
    const role = this.roles[this.myPid];
    const solo = this.players.length < 2;
    const cdMap = { net: role === 'faenger' || solo ? NET.cooldownFaenger : NET.cooldown, scan: 4, bait: 5, hook: 0.6 };
    if ((this.me.gadgetCd[gad.id] || 0) > now) return;
    const p = this.me.body.p;
    if (gad.id === 'net') {
      const f = this.camForward();
      this.me.yaw = Math.atan2(f.x, f.z);
      this.me.netSwing = 0.3;
      sfx.net();
      this.net.send({ t: 'act', type: 'net', p: [...p], dir: [f.x, 0, f.z] });
    } else if (gad.id === 'scan') {
      this.net.send({ t: 'act', type: 'scan', p: [...p] });
    } else if (gad.id === 'bait') {
      const a = this.aimPoint(16);
      const to = a.hit ? a.point : new THREE.Vector3(p[0], p[1], p[2]).addScaledVector(new THREE.Vector3(a.dir.x, 0, a.dir.z).normalize(), 9);
      this.throwVisual(new THREE.Vector3(p[0], p[1] + 1.4, p[2]), to);
      this.net.send({ t: 'act', type: 'bait', to: [to.x, to.y + 0.3, to.z] });
    } else if (gad.id === 'hook') {
      const a = this.hookTarget;
      if (!a) { sfx.error(); this.hud.toast('Kein Haken im Visier. Ziele auf einen leuchtenden Ring.', 'warn'); return; }
      this.me.hook = { to: a.p.clone(), t: 0 };
      sfx.hook();
      this.net.send({ t: 'act', type: 'hook', to: [a.p.x, a.p.y, a.p.z] });
    }
    this.me.gadgetCd[gad.id] = now + cdMap[gad.id];
    this.hud.cooldown(idx, cdMap[gad.id]);
  }

  interact() {
    if (!this.me) return;
    this.net.send({ t: 'act', type: 'interact', p: [...this.me.body.p] });
  }
  scare() {
    if (!this.me) return;
    this.net.send({ t: 'act', type: 'scare', p: [...this.me.body.p] });
  }
  ping() {
    if (!this.me || !this.level) return;
    const a = this.aimPoint(90);
    let to = a.point, kind = 0;
    // PinkBro im Visier?
    for (const bv of this.botViews.values()) {
      if (!bv.mesh.visible) continue;
      const bp = bv.mesh.position.clone(); bp.y += 0.7;
      const rel = bp.clone().sub(a.origin);
      const along = rel.dot(a.dir);
      if (along < 0 || along > 90) continue;
      const perp = rel.clone().addScaledVector(a.dir, -along).length();
      if (perp < 1.6 + along * 0.02) { to = bp; kind = 1; break; }
    }
    this.net.send({ t: 'act', type: 'ping', to: [to.x, to.y, to.z], kind });
  }

  // ───────── Effekte ─────────
  burst(pos, color, n = 20, speed = 4, kind = 'star') {
    const geo = this._pGeo || (this._pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.copy(pos); m.position.y += 0.7;
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + (kind === 'smoke' ? 0.1 : 0.4), Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      if (kind === 'smoke') m.scale.setScalar(2 + Math.random() * 2);
      this.scene.add(m);
      this.particles.push({ mesh: m, v, life: kind === 'smoke' ? 0.9 : 1.1, max: 1.1, grav: kind === 'smoke' ? -1 : 9 });
    }
  }
  effectRing(p, color, radius, dur) {
    if (!p) return;
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 40), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    m.rotation.x = Math.PI / 2; m.position.set(p[0], p[1] + 0.5, p[2]);
    this.scene.add(m);
    this.effects.push({ obj: m, t: 0, dur, update: (u) => { m.scale.setScalar(1 + u * radius); m.material.opacity = 1 - u; } });
  }
  throwVisual(from, to) {
    const m = this.donutMesh();
    this.scene.add(m);
    this.effects.push({ obj: m, t: 0, dur: 0.5, update: (u) => { m.position.lerpVectors(from, to, u); m.position.y += Math.sin(u * Math.PI) * 2.5; m.rotation.y += 0.3; } });
  }
  effectLine(pid, to) {
    const r = this.remote.get(pid);
    if (!r || !to) return;
    const geo = new THREE.BufferGeometry().setFromPoints([r.mesh.position.clone().add(new THREE.Vector3(0, 1.2, 0)), new THREE.Vector3(...to)]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#4fd6ff' }));
    this.scene.add(line);
    this.effects.push({ obj: line, t: 0, dur: 0.8, update: () => { geo.attributes.position.setXYZ(0, r.mesh.position.x, r.mesh.position.y + 1.2, r.mesh.position.z); geo.attributes.position.needsUpdate = true; } });
  }
  donutMesh() {
    const g = new THREE.Group();
    const d = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.12, 8, 16), new THREE.MeshLambertMaterial({ color: '#ff8fc5', emissive: '#ff4fa3', emissiveIntensity: 0.3 }));
    d.rotation.x = Math.PI / 2;
    const base = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.13, 8, 16, Math.PI * 2), new THREE.MeshLambertMaterial({ color: '#d99a52' }));
    base.rotation.x = Math.PI / 2; base.position.y = -0.05;
    g.add(base); g.add(d);
    return g;
  }
  addPing(e) {
    const slot = (this.players.find((p) => p.pid === e.by) || {}).slot ?? 0;
    const color = SLOT_COLORS[slot];
    const g = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false }));
    beam.position.y = 3; g.add(beam);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }));
    gem.position.y = 6.4; gem.renderOrder = 10; g.add(gem);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.9, 24), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
    g.position.set(...e.p);
    if (e.kind === 1) g.position.y -= 0.7;
    this.scene.add(g);
    const who = this.players.find((p) => p.pid === e.by);
    const el = this.hud.pingLabel(e.kind === 1 ? 'PinkBro!' : 'Hier!', who ? who.name : '', color);
    this.pings.push({ mesh: g, gem, ring, el, life: 6, pos: g.position.clone().add(new THREE.Vector3(0, 6.4, 0)) });
  }

  // ───────── Hauptschleife ─────────
  frame() {
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.1, rawDt);
    this.adaptQuality(rawDt);
    if (this.menuGroup) {
      const t = performance.now() / 1000;
      for (const c of this.menuBros) {
        const ph = t * 3 + c.userData.phase;
        c.userData.body.position.y = Math.abs(Math.sin(ph)) * 0.35;
        c.userData.body.rotation.z = Math.sin(ph) * 0.12;
        if (c.position.z < 3) c.rotation.y = Math.sin(t * 0.5 + c.userData.phase) * 0.6;
      }
      this.menuGroup.rotation.y = Math.sin(t * 0.15) * 0.3;
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.levelId < 0 || !this.me) { this.renderer.render(this.scene, this.camera); return; }
    const simT = this.simNow();
    this.updateMe(dt, simT);
    this.updateCamera(dt);
    this.updateRemote(simT, dt);
    this.view.update(simT, dt, this.lastSnap || {}, this.meMesh.position);
    this.updateFx(dt);
    this.updateHudWorld();
    this.renderer.render(this.scene, this.camera);
  }

  // Schwache Grafik? Schatten und Auflösung automatisch reduzieren
  adaptQuality(dt) {
    if (this.levelId < 0) return;
    this.fpsAcc = (this.fpsAcc || 0) + dt; this.fpsN = (this.fpsN || 0) + 1;
    if (this.fpsAcc < 3) return;
    const fps = this.fpsN / this.fpsAcc;
    this.fpsAcc = 0; this.fpsN = 0;
    if (fps < 32 && !this.lowQ) {
      this.lowQ = true;
      this.renderer.shadowMap.enabled = false;
      this.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => (m.needsUpdate = true)); } });
      this.renderer.setPixelRatio(Math.min(1, window.devicePixelRatio) * 0.75);
      this.resize();
    }
  }

  updateMe(dt, simT) {
    const me = this.me, b = me.body;
    const solids = solidsAt(this.level, simT, this.gateState());
    // Kamera-Maus
    const sens = 0.0024 * (this.settings.sens || 1);
    this.cam.yaw -= this.mouse.dx * sens;
    this.cam.pitch += this.mouse.dy * sens * (this.settings.invertY ? -1 : 1);
    this.cam.pitch = Math.max(-0.5, Math.min(1.25, this.cam.pitch));
    this.mouse.dx = this.mouse.dy = 0;
    if (this.keys.has('ArrowLeft')) this.cam.yaw += dt * 2.4;
    if (this.keys.has('ArrowRight')) this.cam.yaw -= dt * 2.4;
    if (this.keys.has('ArrowUp')) this.cam.pitch = Math.max(-0.5, this.cam.pitch - dt * 1.5);
    if (this.keys.has('ArrowDown')) this.cam.pitch = Math.min(1.25, this.cam.pitch + dt * 1.5);

    const input = this.inputEnabled && !this.complete;
    let f = 0, r = 0;
    if (input) {
      if (this.keys.has('KeyW')) f += 1;
      if (this.keys.has('KeyS')) f -= 1;
      if (this.keys.has('KeyD')) r += 1;
      if (this.keys.has('KeyA')) r -= 1;
    }
    const cy = this.cam.yaw;
    let mx = -Math.sin(cy) * f + Math.cos(cy) * r, mz = -Math.cos(cy) * f - Math.sin(cy) * r;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const sprint = input && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    const speed = sprint ? PLAYER.sprint : PLAYER.walk;
    if (me.hook) {
      me.hook.t += dt;
      const d = new THREE.Vector3(me.hook.to.x - b.p[0], me.hook.to.y - 0.8 - b.p[1], me.hook.to.z - b.p[2]);
      const dist = d.length();
      if (dist < 1.3 || me.hook.t > 1.8) {
        me.hook = null;
        b.v[1] = 7;
        b.v[0] *= 0.4; b.v[2] *= 0.4;
      } else {
        d.normalize().multiplyScalar(24);
        b.v = [d.x, d.y + PLAYER.jump * 0 + 28 * dt, d.z];
      }
    } else {
      const k = b.onGround ? 16 : 4.5;
      b.v[0] += (mx * speed - b.v[0]) * Math.min(1, k * dt);
      b.v[2] += (mz * speed - b.v[2]) * Math.min(1, k * dt);
    }
    me.jumpBuf -= dt;
    me.coyote = b.onGround ? 0.12 : me.coyote - dt;
    if (me.jumpBuf > 0 && me.coyote > 0 && !me.hook) {
      b.v[1] = PLAYER.jump; me.jumpBuf = 0; me.coyote = 0; me.bounced = false; sfx.jump();
    }
    const wasGround = b.onGround;
    const vyBefore = b.v[1];
    b.bounced = false;
    stepBody(b, dt, this.level, simT, this.gateState(), solids);
    if (b.bounced) { sfx.bounce(); me.bounced = true; }
    if (b.onGround) me.bounced = false;
    if (!wasGround && b.onGround && vyBefore < -8) { sfx.land(); this.burst(new THREE.Vector3(b.p[0], b.p[1] - 0.6, b.p[2]), '#ffffff', 5, 1.5, 'smoke'); }
    // Absturz
    if (b.p[1] < this.level.killY) {
      const cp = this.level.checkpoints[me.cp] || this.level.spawn;
      b.p = [cp[0], cp[1] + 0.5, cp[2]]; b.v = [0, 0, 0]; me.hook = null;
      this.hud.toast('Huch! Zurück zum letzten Checkpoint.', 'warn');
    }
    // Checkpoints
    this.level.checkpoints.forEach((c, i) => {
      if (i > 0 && i !== me.cp && Math.hypot(c[0] - b.p[0], c[2] - b.p[2]) < 3 && Math.abs(c[1] - b.p[1]) < 2) {
        me.cp = i;
        this.hud.toast('Checkpoint erreicht!', 'info');
        sfx.switch();
        const vcp = this.view.checkpoints[i - 1];
        if (vcp) { vcp.flag.material = new THREE.MeshLambertMaterial({ color: SLOT_COLORS[this.mySlot], emissive: SLOT_COLORS[this.mySlot], emissiveIntensity: 0.5 }); }
      }
    });
    // Blickrichtung
    if (Math.hypot(b.v[0], b.v[2]) > 0.5 && me.netSwing <= 0) me.yaw = lerpAngle(me.yaw, Math.atan2(b.v[0], b.v[2]), Math.min(1, dt * 12));
    const hs = Math.hypot(b.v[0], b.v[2]);
    me.anim = !b.onGround ? 2 : hs > 8 ? 3 : hs > 0.6 ? 1 : 0;
    this.applyPose(this.meMesh, b.p, me.yaw, me.anim, performance.now() / 1000, hs);
    // Netz-Animation
    me.netSwing -= dt;
    if (me.netSwing > 0) { const u = 1 - me.netSwing / 0.3; this.netMesh.rotation.x = 0.4 - Math.sin(u * Math.PI) * 2.2; this.netMesh.rotation.y = -0.8 + u * 1.6; }
    else { this.netMesh.rotation.x = 0.4; this.netMesh.rotation.y = 0; }
    this.netMesh.visible = this.gadget === 0 || me.netSwing > 0;
    // Seil des Greifhakens
    if (me.hook) {
      if (!this.rope) { this.rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#4fd6ff' })); this.scene.add(this.rope); }
      const pa = this.rope.geometry.attributes.position;
      pa.setXYZ(0, b.p[0], b.p[1] + 1.2, b.p[2]); pa.setXYZ(1, me.hook.to.x, me.hook.to.y, me.hook.to.z); pa.needsUpdate = true;
    } else if (this.rope) { this.scene.remove(this.rope); this.rope = null; }
    // Status senden (15 Hz)
    this.sendAcc += dt;
    if (this.sendAcc > 1 / 15) {
      this.sendAcc = 0;
      this.net.send({ t: 'state', p: b.p.map((x) => Math.round(x * 100) / 100), yaw: Math.round(me.yaw * 100) / 100, anim: me.anim, gadget: this.gadget });
    }
    // Tipps
    for (const tip of this.level.tips) {
      const k = tip.text;
      if (this.tipsSeen.has(k)) continue;
      if (Math.hypot(tip.p[0] - b.p[0], tip.p[2] - b.p[2]) < tip.r && Math.abs(tip.p[1] - b.p[1]) < 3) { this.tipsSeen.add(k); this.hud.tip(tip.text); }
    }
    // Hakenziel
    this.hookTarget = null;
    if (this.gadget === 3 && this.unlockedGadgets()[3]) {
      const d = new THREE.Vector3(); this.camera.getWorldDirection(d);
      let best = 0.94;
      for (const a of this.view.anchors) {
        const rel = a.p.clone().sub(this.camera.position);
        const distP = a.p.distanceTo(new THREE.Vector3(...b.p));
        if (distP > 24) continue;
        const dot = rel.normalize().dot(d);
        if (dot > best) { best = dot; this.hookTarget = a; }
      }
    }
    for (const a of this.view.anchors) a.ring.material.color.set(a === this.hookTarget ? '#ffffff' : '#4fd6ff');
    // Interaktions-Hinweis
    this.updatePrompt(b.p);
  }

  updatePrompt(p) {
    let text = '';
    for (const s of this.level.switches) {
      const d = Math.hypot(s.p[0] - p[0], s.p[2] - p[2]);
      if (d < 2.3 && Math.abs(s.p[1] - p[1]) < 2) {
        text = s.kind === 'plate' ? 'Druckplatte: stehen bleiben hält das Tor offen' : s.kind === 'lever' ? 'E – Hebel umlegen' : 'E – Doppelschalter drücken (zusammen mit dem Partner!)';
      }
    }
    if (!text) for (const h of this.level.hides) {
      const d = Math.hypot(h.p[0] - p[0], h.p[2] - p[2]);
      if (d < 2.6 && Math.abs(h.p[1] - p[1]) < 2.5) text = 'E – Versteck durchsuchen';
      else if (d < 7.5 && this.roles[this.myPid] === 'treiber' && Math.abs(h.p[1] - p[1]) < 4) text = text || 'F – Versteck aufscheuchen (Treiber)';
    }
    if (!text && this.hookTarget) text = 'Linksklick – Greifhaken abfeuern';
    this.hud.prompt(text);
  }

  applyPose(mesh, p, yaw, anim, t, speed = 0, phase = 0) {
    mesh.position.set(p[0], p[1], p[2]);
    mesh.rotation.y = yaw;
    const body = mesh.userData.body;
    const ph = t * (anim === 3 ? 16 : 11) + phase;
    if (anim === 1 || anim === 3) { body.position.y = Math.abs(Math.sin(ph)) * 0.16; body.rotation.z = Math.sin(ph) * 0.14; body.rotation.x = 0.1 + (anim === 3 ? 0.12 : 0); }
    else if (anim === 2) { body.position.y = 0; body.rotation.z = 0; body.rotation.x = -0.15; }
    else { body.position.y = Math.sin(t * 2.5 + phase) * 0.03; body.rotation.z = Math.sin(t * 1.3 + phase) * 0.03; body.rotation.x = 0; }
  }

  updateCamera(dt) {
    const b = this.me.body;
    const target = new THREE.Vector3(b.p[0], b.p[1] + 1.5, b.p[2]);
    const cy = this.cam.yaw, cp = this.cam.pitch;
    const dir = new THREE.Vector3(Math.sin(cy) * Math.cos(cp), Math.sin(cp), Math.cos(cy) * Math.cos(cp));
    const solids = solidsAt(this.level, this.simNow(), this.gateState());
    const hit = rayBoxes(solids, [target.x, target.y, target.z], [dir.x, dir.y, dir.z], this.cam.dist);
    const want = Math.max(1.2, Math.min(this.cam.dist, hit.dist - 0.35));
    this.cam.curDist = want < this.cam.curDist ? want : this.cam.curDist + (want - this.cam.curDist) * Math.min(1, dt * 4);
    this.camera.position.copy(target).addScaledVector(dir, this.cam.curDist);
    // Blick leicht über die Figur (Fadenkreuz-Ziel)
    this.camera.lookAt(target.x, target.y + 0.3, target.z);
    this.meMesh.visible = this.cam.curDist > 1.5;
  }

  updateRemote(simT, dt) {
    const rt = simT - 0.12;
    const s = this.sampled(rt);
    if (!s) return;
    const { a, b, f } = s;
    const t = performance.now() / 1000;
    // Mitspieler
    const amap = new Map(a.players.map((p) => [p[0], p]));
    for (const pb of b.players) {
      const pid = pb[0];
      if (pid === this.myPid) continue;
      const pa = amap.get(pid) || pb;
      let r = this.remote.get(pid);
      const info = this.players.find((p) => p.pid === pid);
      if (!r) {
        const slot = info ? info.slot : 1;
        const mesh = makeCharacter(CHARACTERS[slot].sprite, 1.7);
        const tag = textSprite(info ? info.name : 'Partner', SLOT_COLORS[slot]);
        tag.position.y = 2.35; mesh.add(tag);
        const net = this.makeNet(); mesh.add(net);
        this.scene.add(mesh);
        r = { mesh, tag, net, swing: 0, name: info?.name };
        this.remote.set(pid, r);
      }
      if (info && info.name !== r.name) { r.mesh.remove(r.tag); r.tag = textSprite(info.name, SLOT_COLORS[info.slot]); r.tag.position.y = 2.35; r.mesh.add(r.tag); r.name = info.name; }
      const p = [lerp(pa[1], pb[1], f), lerp(pa[2], pb[2], f), lerp(pa[3], pb[3], f)];
      this.applyPose(r.mesh, p, lerpAngle(pa[4], pb[4], f), pb[5], t, 0, 1.3);
      r.swing -= dt;
      r.net.visible = pb[6] === 0 || r.swing > 0;
      r.net.rotation.x = r.swing > 0 ? 0.4 - Math.sin((1 - r.swing / 0.3) * Math.PI) * 2.2 : 0.4;
      r.mesh.visible = !(info && !info.connected);
      r.pos = p;
    }
    for (const [pid, r] of this.remote) if (!b.players.find((p) => p[0] === pid)) { this.scene.remove(r.mesh); this.remote.delete(pid); }
    // PinkBros
    const abots = new Map(a.bots.map((x) => [x[0], x]));
    const seen = new Set();
    for (const xb of b.bots) {
      const id = xb[0];
      seen.add(id);
      const xa = abots.get(id) || xb;
      let v = this.botViews.get(id);
      const type = BOT_TYPES[xb[1]];
      if (!v) {
        const mesh = makeCharacter(VARIANTS[type].sprite, 1.3);
        const tag = textSprite(VARIANTS[type].title, '#ffe0f0', 'rgba(60,10,40,.7)', 0.8);
        tag.position.y = 1.85; mesh.add(tag);
        const ghost = new THREE.Mesh(mesh.userData.mesh.geometry, new THREE.MeshBasicMaterial({ color: '#ff4fa3', transparent: true, opacity: 0.45, depthTest: false }));
        ghost.renderOrder = 8;
        this.scene.add(mesh); this.scene.add(ghost);
        const extra = new THREE.Group(); mesh.add(extra);
        v = { mesh, ghost, tag, ti: xb[1], extra, catchAnim: -1, phase: Math.random() * 6 };
        if (type === 'volty') { const sp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), new THREE.MeshBasicMaterial({ color: '#ffe94f', wireframe: true, transparent: true, opacity: 0.8 })); sp.position.y = 0.7; extra.add(sp); v.spark = sp; }
        if (type === 'astro') { const fl = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 8), new THREE.MeshBasicMaterial({ color: '#ff9f3f' })); fl.rotation.x = Math.PI; fl.position.set(0, 0.1, -0.35); extra.add(fl); v.flame = fl; }
        if (type === 'frosty') { const sh = new THREE.Mesh(new THREE.CircleGeometry(0.75, 6), new THREE.MeshLambertMaterial({ color: '#bfefff', emissive: '#4fd6ff', emissiveIntensity: 0.4, transparent: true, opacity: 0.6, side: THREE.DoubleSide })); sh.position.set(0, 0.7, 0.55); extra.add(sh); v.shield = sh; }
        this.botViews.set(id, v);
      }
      const state = xb[6], flags = xb[7];
      v.state = state;
      const p = [lerp(xa[2], xb[2], f), lerp(xa[3], xb[3], f), lerp(xa[4], xb[4], f)];
      const yaw = lerpAngle(xa[5], xb[5], f);
      const moving = Math.hypot(xb[2] - xa[2], xb[4] - xa[4]) > 0.02;
      const revealed = !!(flags & 2), decoy = !!(flags & 1);
      const anim = state === ST.fly ? 2 : moving ? (state === ST.dash || state === ST.panic ? 3 : 1) : 0;
      this.applyPose(v.mesh, p, yaw, anim, t, 0, v.phase);
      const hidden = state === ST.hidden;
      v.mesh.visible = !hidden;
      v.ghost.visible = (hidden || state !== ST.caught) && revealed && !(decoy && revealed) && state !== ST.caught;
      v.ghost.position.set(p[0], p[1] + v.mesh.userData.body.position.y, p[2]); v.ghost.rotation.y = yaw;
      v.ghost.material.color.set(hidden ? '#ff4fa3' : '#ffd23f');
      v.ghost.material.opacity = 0.35 + Math.sin(t * 6) * 0.12;
      // Kopie entlarvt
      if (decoy && revealed) { v.mesh.userData.body.scale.set(1, 1, 1); v.tag.material.color.set('#c77dff'); if (!v.decoyTag) { v.decoyTag = textSprite('Kopie!', '#ffffff', 'rgba(120,40,180,.85)', 0.8); v.decoyTag.position.y = 2.4; v.mesh.add(v.decoyTag); } v.mesh.userData.body.rotation.y = Math.sin(t * 20) * 0.2; }
      if (hidden && Math.random() < dt * 0.35) { const h = nearestHide(this.view.hides, p); if (h) h.wiggle = 0.7; }
      // Zusatzeffekte
      if (v.spark) { v.spark.visible = !!(flags & 4) && state !== ST.caught; v.spark.rotation.y += dt * 6; v.spark.rotation.x += dt * 3; }
      if (v.spark && state === ST.charge) { if (!v.chargeTag) { v.chargeTag = textSprite('lädt auf…', '#ffe94f', 'rgba(0,0,0,.7)', 0.7); v.chargeTag.position.y = 2.3; v.mesh.add(v.chargeTag); } v.chargeTag.visible = true; v.mesh.userData.body.rotation.x = 0.35; }
      else if (v.chargeTag) v.chargeTag.visible = false;
      if (v.flame) { v.flame.visible = state === ST.fly; v.flame.scale.y = 1 + Math.random() * 0.6; }
      if (state === ST.eat) { v.mesh.userData.body.position.y = Math.abs(Math.sin(t * 9)) * 0.1; v.mesh.userData.body.rotation.x = 0.3; }
      const dist = this.meMesh.position.distanceTo(v.mesh.position);
      v.tag.visible = dist < 20 && state !== ST.caught;
      // Fang-Animation
      if (state === ST.caught) {
        if (v.catchAnim < 0) v.catchAnim = 0;
        v.catchAnim += dt;
        const u = Math.min(1, v.catchAnim / 0.9);
        v.mesh.position.y = p[1] + u * 2.5;
        v.mesh.rotation.y = yaw + u * 12;
        v.mesh.scale.setScalar(Math.max(0.001, 1 - u));
        v.mesh.visible = u < 1;
        v.ghost.visible = false;
      } else { v.mesh.scale.setScalar(1); v.catchAnim = -1; }
    }
    for (const [id, v] of this.botViews) if (!seen.has(id)) { this.scene.remove(v.mesh); this.scene.remove(v.ghost); this.botViews.delete(id); }
    // Köder
    const bset = new Set();
    for (const k of b.baits) {
      bset.add(k[0]);
      let m = this.baitViews.get(k[0]);
      if (!m) { m = this.donutMesh(); this.scene.add(m); this.baitViews.set(k[0], m); }
      m.position.set(k[1], k[2] + 0.25 + Math.sin(t * 3) * 0.05, k[3]);
      m.rotation.y += dt * 1.5;
    }
    for (const [id, m] of this.baitViews) if (!bset.has(id)) { this.scene.remove(m); this.baitViews.delete(id); }
  }

  updateFx(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.v.y -= p.grav * dt;
      p.mesh.position.addScaledVector(p.v, dt);
      p.mesh.material.opacity = Math.max(0, p.life / p.max);
      p.mesh.rotation.x += dt * 5;
    }
    this.particles = this.particles.filter((p) => { if (p.life > 0) return true; this.scene.remove(p.mesh); p.mesh.material.dispose(); return false; });
    for (const e of this.effects) { e.t += dt; e.update(Math.min(1, e.t / e.dur)); }
    this.effects = this.effects.filter((e) => { if (e.t < e.dur) return true; this.scene.remove(e.obj); return false; });
    for (const p of this.pings) { p.life -= dt; p.gem.rotation.y += dt * 3; p.ring.scale.setScalar(1 + (6 - p.life) % 1); }
    this.pings = this.pings.filter((p) => { if (p.life > 0) return true; this.scene.remove(p.mesh); p.el.remove(); return false; });
  }

  // Bildschirm-Projektion für DOM-Overlays (Ping-Labels, Partner-Pfeil)
  updateHudWorld() {
    const w = window.innerWidth, h = window.innerHeight;
    const project = (pos) => {
      tmpV.copy(pos).project(this.camera);
      const behind = tmpV.z > 1;
      let x = (tmpV.x * 0.5 + 0.5) * w, y = (-tmpV.y * 0.5 + 0.5) * h;
      if (behind) { x = w - x; y = h - y; }
      const off = behind || x < 30 || y < 30 || x > w - 30 || y > h - 30;
      if (off) {
        const cx = w / 2, cy = h / 2;
        let dx = x - cx, dy = y - cy;
        if (behind) { dx = -dx; dy = -dy; dx = -dx; dy = -dy; }
        const s = Math.min((w / 2 - 40) / Math.abs(dx || 1), (h / 2 - 40) / Math.abs(dy || 1));
        x = cx + dx * s; y = cy + dy * s;
      }
      return { x, y, off, ang: Math.atan2(y - h / 2, x - w / 2) };
    };
    const mePos = this.meMesh.position;
    for (const p of this.pings) {
      const s = project(p.pos);
      const d = Math.round(p.pos.distanceTo(mePos));
      this.hud.placeLabel(p.el, s, `${d} m`, Math.min(1, p.life));
    }
    const partner = [...this.remote.values()][0];
    if (partner && partner.pos) {
      const pos = new THREE.Vector3(partner.pos[0], partner.pos[1] + 1.8, partner.pos[2]);
      const s = project(pos);
      const info = this.players.find((p) => p.pid !== this.myPid);
      this.hud.partnerArrow(s.off ? s : null, info ? info.name : '', Math.round(pos.distanceTo(mePos)), SLOT_COLORS[info ? info.slot : 1]);
    } else this.hud.partnerArrow(null);
  }

  setRoom(room, myPid) {
    this.players = room.players;
    this.myPid = myPid;
    const me = room.players.find((p) => p.pid === myPid);
    if (me) this.mySlot = me.slot;
    for (const p of room.players) this.roles[p.pid] = p.role;
  }
}

function lerp(a, b, f) { return a + (b - a) * f; }
function lerpAngle(a, b, f) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * f; }
function nearestHide(hides, p) {
  let best = null, bd = 2.5;
  for (const h of hides) { const d = Math.hypot(h.h.p[0] - p[0], h.h.p[2] - p[2]); if (d < bd) { bd = d; best = h; } }
  return best;
}
