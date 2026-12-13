// Gemeinsame, deterministische Mini-Physik für Spieler (Client) und PinkBros (Server).
// Welt = achsenparallele Boxen. Bewegliche Plattformen sind Funktionen der Simulationszeit.

export const GRAVITY = 28;

// Box: {min:[x,y,z], max:[x,y,z], kind, ...}
export function makeBox(cx, cy, cz, w, h, d, extra = {}) {
  return { min: [cx - w / 2, cy - h / 2, cz - d / 2], max: [cx + w / 2, cy + h / 2, cz + d / 2], ...extra };
}

// Position einer beweglichen Plattform zur Zeit t (Ping-Pong über Wegpunkte, sanft)
export function moverOffset(m, t) {
  const n = m.path.length;
  if (n < 2) return [0, 0, 0];
  const total = m.period;
  let u = (((t + (m.phase || 0) * total) % total) + total) % total / total; // 0..1
  if (!m.loop) u = u < 0.5 ? u * 2 : 2 - u * 2; // Ping-Pong
  const segF = u * (n - 1);
  const i = Math.min(n - 2, Math.floor(segF));
  let f = segF - i;
  f = f * f * (3 - 2 * f);
  const a = m.path[i], b = m.path[i + 1];
  return [a[0] + (b[0] - a[0]) * f - m.path[0][0], a[1] + (b[1] - a[1]) * f - m.path[0][1], a[2] + (b[2] - a[2]) * f - m.path[0][2]];
}

export function moverBox(m, t) {
  const o = moverOffset(m, t);
  return { min: [m.box.min[0] + o[0], m.box.min[1] + o[1], m.box.min[2] + o[2]], max: [m.box.max[0] + o[0], m.box.max[1] + o[1], m.box.max[2] + o[2]], mover: m };
}

// Alle festen Boxen zur Zeit t (statisch + Plattformen + geschlossene Tore)
export function solidsAt(world, t, gates) {
  const out = world.solids.slice();
  for (const m of world.movers) out.push(moverBox(m, t));
  for (const g of world.gates) {
    const open = !!(gates && gates[g.id]);
    if (open === !!g.invert) out.push(g.box);
  }
  return out;
}

function overlaps(p, hw, h, b) {
  return p[0] + hw > b.min[0] && p[0] - hw < b.max[0] && p[1] + h > b.min[1] && p[1] < b.max[1] && p[2] + hw > b.min[2] && p[2] - hw < b.max[2];
}

// body: {p:[x,y,z] Fußpunkt, v:[...], hw, h, onGround, ground}
export function stepBody(body, dt, world, t, gates, solidsCache) {
  const solids = solidsCache || solidsAt(world, t, gates);
  // Mitfahren auf beweglicher Plattform
  // Mitfahren: um genau die Strecke, die die Plattform seit dem letzten Schritt
  // zurückgelegt hat (nicht t-dt: dt kann gekappt sein, die Uhr nachgeführt werden).
  if (body.onGround && body.ground && body.ground.mover) {
    const m = body.ground.mover;
    const last = body.rideT !== undefined && body.rideM === m && Math.abs(t - body.rideT) < 2 ? body.rideT : t - dt;
    const a = moverOffset(m, last), b = moverOffset(m, t);
    body.p[0] += b[0] - a[0];
    body.p[1] += b[1] - a[1];
    body.p[2] += b[2] - a[2];
  }
  body.v[1] -= GRAVITY * dt;
  if (body.v[1] < -40) body.v[1] = -40;
  const wasGround = body.onGround;
  body.onGround = false;
  body.ground = null;
  body.hitWall = false;
  const sub = Math.max(1, Math.ceil((Math.abs(body.v[0]) + Math.abs(body.v[1]) + Math.abs(body.v[2])) * dt / 0.3));
  const sdt = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (let axis = 0; axis < 3; axis++) {
      const ax = axis === 0 ? 0 : axis === 1 ? 2 : 1; // x, z, dann y
      const delta = body.v[ax] * sdt;
      if (delta === 0) continue;
      body.p[ax] += delta;
      for (const b of solids) {
        if (!overlaps(body.p, body.hw, body.h, b)) continue;
        if (ax === 1) {
          if (delta < 0) {
            body.p[1] = b.max[1];
            if (b.bounce) body.v[1] = b.bounce;
            else body.v[1] = 0;
            body.onGround = !b.bounce;
            body.ground = b;
            if (b.bounce) body.bounced = true;
          } else {
            body.p[1] = b.min[1] - body.h;
            body.v[1] = Math.min(0, body.v[1]);
          }
        } else {
          // Bewegliche Plattform ist in die Figur hineingefahren (oder man landet knapp
          // daneben): oben draufsetzen statt seitlich wegschieben bzw. durchfallen.
          if (b.mover && body.v[1] <= 0.5 && b.max[1] - body.p[1] <= 0.9 && b.max[1] - body.p[1] > 0) {
            const old = body.p[1];
            body.p[1] = b.max[1];
            let free = true;
            for (const c of solids) if (c !== b && overlaps(body.p, body.hw, body.h, c)) { free = false; break; }
            if (free) { body.v[1] = Math.max(0, body.v[1]); body.onGround = true; body.ground = b; continue; }
            body.p[1] = old;
          }
          // Stufenhilfe: kleine Kanten (<= 0.45) automatisch hochsteigen
          const stepUp = b.max[1] - body.p[1];
          if ((wasGround || body.onGround) && stepUp > 0 && stepUp <= 0.45 && (!b.bounce || body.padStep)) { // Spieler laufen auch auf Sprungpolster (federt im nächsten Schritt)
            const old = body.p[1];
            body.p[1] = b.max[1] + 0.001;
            let free = true;
            for (const c of solids) if (overlaps(body.p, body.hw, body.h, c)) { free = false; break; }
            if (free) continue;
            body.p[1] = old;
          }
          if (delta > 0) body.p[ax] = (ax === 0 ? b.min[0] : b.min[2]) - body.hw - 0.0001;
          else body.p[ax] = (ax === 0 ? b.max[0] : b.max[2]) + body.hw + 0.0001;
          body.v[ax] = 0;
          body.hitWall = true;
        }
      }
    }
  }
  if (body.onGround && body.ground && body.ground.mover) { body.rideT = t; body.rideM = body.ground.mover; }
  else { body.rideT = undefined; body.rideM = null; }
  return solids;
}

// Senkrechter Strahl nach unten: Höhe des höchsten Bodens unter (x,z) unterhalb von y
export function groundBelow(solids, x, z, y, r = 0.3) {
  let best = -Infinity;
  for (const b of solids) {
    if (x + r > b.min[0] && x - r < b.max[0] && z + r > b.min[2] && z - r < b.max[2] && b.max[1] <= y + 0.05) {
      if (b.max[1] > best) best = b.max[1];
    }
  }
  return best;
}

// Strahl gegen Boxen (Slab-Methode). Gibt Distanz oder Infinity
export function rayBoxes(solids, o, d, maxDist) {
  let best = maxDist;
  let hit = null;
  for (const b of solids) {
    let tmin = 0, tmax = best;
    let ok = true;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) {
        if (o[i] < b.min[i] || o[i] > b.max[i]) { ok = false; break; }
      } else {
        let t1 = (b.min[i] - o[i]) / d[i], t2 = (b.max[i] - o[i]) / d[i];
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) { ok = false; break; }
      }
    }
    if (ok && tmin < best) { best = tmin; hit = b; }
  }
  return { dist: best, box: hit };
}
