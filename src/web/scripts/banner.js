/*
 * Copyright 2026 Jason Figge
 *
 * This file is part of Duel Hippo.
 *
 * Duel Hippo is free software: you can redistribute it and/or modify it under
 * the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option)
 * any later version.
 *
 * Duel Hippo is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with Duel Hippo. If not, see <https://www.gnu.org/licenses/>.
 */

// banner.js — Capture the Flag's banners (net/ctf.js has the rules).
//
// Every plane flying with a banner tows one in its player's colour, and the
// banners it has captured as minis: half the length, all alike, fanned out
// side by side behind it like streamers rather than chained into one tail.
//
// Nothing about a banner travels: each is drawn from the path its plane has
// flown, which every machine already has (this player's own plane, and the
// others' from their state updates, remote.js). The path is a list of points
// a SAMPLE apart, newest first; a banner hangs below it, upright, a little
// behind the tail.
//
// Only the owner's machine says when its banner has been flown into, so the
// one test that matters is of this player's own banner against the other
// planes' paths (net/match.js).

import * as THREE from "three";
import { V } from "./util.js";
import { scene } from "./scene.js";
import { groundY } from "./world.js";
import { TEAM } from "./net/teams.js";
import { teamOf } from "./net/bus.js";
import { ctf } from "./net/ctf.js";

// Metres. A plane is about eight long; COLLIDE (net/match.js) is 6.5.
export const MAIN = { gap: 8, len: 36, h: 4.5 };
export const MINI = { gap: 6, len: 18, h: 2.2, step: 2.8, max: 12 };
const SAMPLE = 1.5; // between the path's points
const SEGS = 12; // a banner's lengths
const REACH = 2.5; // how near a plane's middle must pass to touch one
const KEEP = MAIN.gap + MAIN.len + SAMPLE * 2; // path worth keeping

const trails = new Map(); // seat → trail

function trailFor(seat) {
  let t = trails.get(seat);
  if (!t) {
    t = {
      path: [], // V, newest first
      live: false,
      prev: new V(), // where the plane was last frame, and is now:
      cur: new V(), // the sweep tested against a banner
      main: null, // a mesh, made the first time it is towed
      minis: [],
      line: [], // the main banner's middle, last drawn
      towing: false,
    };
    trails.set(seat, t);
  }
  return t;
}

// ── The path ────────────────────────────────────────────────────────────────
// The point `s` metres back along the path from `head`, and the way the path
// runs there (backwards, level). Past the end of a short path, its end.
const at = new V(),
  dir = new V();
function along(head, path, s) {
  let a = head,
    left = s;
  for (const b of path) {
    const d = a.distanceTo(b);
    if (d > 1e-6 && left <= d) {
      at.lerpVectors(a, b, left / d);
      dir.subVectors(b, a);
      dir.y = 0;
      if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0);
      dir.normalize();
      return at;
    }
    left -= d;
    if (d > 1e-6) {
      dir.subVectors(b, a);
      dir.y = 0;
      if (dir.lengthSq() > 1e-9) dir.normalize();
    }
    a = b;
  }
  at.copy(a);
  if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0);
  return at;
}

function record(t, pos) {
  if (!t.live) {
    t.path.length = 0;
    t.path.push(pos.clone());
    t.prev.copy(pos);
    t.cur.copy(pos);
    t.live = true;
    return;
  }
  t.prev.copy(t.cur);
  t.cur.copy(pos);
  if (pos.distanceTo(t.path[0]) < SAMPLE) return;
  // Reuse the oldest point once the path is long enough.
  let total = 0;
  for (let i = 1; i < t.path.length; i++)
    total += t.path[i - 1].distanceTo(t.path[i]);
  const p = total > KEEP ? t.path.pop() : new V();
  t.path.unshift(p.copy(pos));
}

// ── Drawing ─────────────────────────────────────────────────────────────────
function ribbon(color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array((SEGS + 1) * 2 * 3), 3),
  );
  const idx = [];
  for (let i = 0; i < SEGS; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  g.setIndex(idx);
  const m = new THREE.Mesh(
    g,
    new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }),
  );
  // Its bounds move every frame: never culled.
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

const colourOf = (seat) =>
  TEAM[Math.max(0, teamOf(seat)) % TEAM.length].plane[2];

const c = new V(),
  side = new V();
// Lays `mesh` along the path: from `gap` to `gap + len` back, `h` tall,
// `slot` metres to the side at its far end (a quarter of that at its near
// end, so a fan opens out behind the plane), waving a little in the wind.
function lay(mesh, head, path, { gap, len, h }, slot, time, line = null) {
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i <= SEGS; i++) {
    const k = i / SEGS,
      s = gap + len * k;
    c.copy(along(head, path, s));
    side.set(-dir.z, 0, dir.x);
    const wave = Math.sin(s * 0.35 - time * 9) * 0.35 * k;
    c.addScaledVector(side, slot * (0.25 + 0.75 * k) + wave);
    // Hung from the path, but never through the ground.
    const floor = groundY(c.x, c.z, c.y) + 0.3;
    const top = Math.max(c.y, floor + h);
    pos.setXYZ(i * 2, c.x, top, c.z);
    pos.setXYZ(i * 2 + 1, c.x, top - h, c.z);
    if (line) {
      if (!line[i]) line[i] = new V();
      line[i].set(c.x, top - h / 2, c.z);
    }
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.visible = true;
}

function seeThrough(mesh, on) {
  const m = mesh.material;
  m.transparent = on;
  m.opacity = on ? 0.35 : 1;
  m.depthWrite = !on;
}

// One plane's banners this frame. `alive` is whether it is flying (or on its
// runway); a ghost tows no banner, but its minis come along, see-through.
export function tow(seat, pos, alive, ghost, time) {
  const t = trailFor(seat);
  if (!alive) {
    t.live = false;
    t.towing = false;
    hide(t);
    return;
  }
  record(t, pos);
  t.towing = !ghost;
  if (t.towing) {
    if (!t.main) t.main = ribbon(colourOf(seat));
    t.main.material.color.setHex(colourOf(seat));
    lay(t.main, pos, t.path, MAIN, 0, time, t.line);
  } else if (t.main) t.main.visible = false;
  const won = ctf.caps.get(seat) ?? [];
  const shown = won.slice(-MINI.max);
  for (let k = 0; k < shown.length; k++) {
    if (!t.minis[k]) t.minis[k] = ribbon(0xffffff);
    const m = t.minis[k];
    m.material.color.setHex(colourOf(shown[k]));
    seeThrough(m, ghost);
    // Either side in turn, the main banner (or the gap it left) between.
    const slot = (k % 2 ? 1 : -1) * (Math.floor(k / 2) + 1) * MINI.step;
    lay(m, pos, t.path, MINI, slot, time + k * 0.37);
  }
  for (let k = shown.length; k < t.minis.length; k++)
    t.minis[k].visible = false;
}

function hide(t) {
  if (t.main) t.main.visible = false;
  for (const m of t.minis) m.visible = false;
}

export function clearBanners() {
  for (const t of trails.values())
    for (const m of [t.main, ...t.minis]) {
      if (!m) continue;
      scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
  trails.clear();
}

// What the banners show, for the tests.
export const bannerOf = (seat) => trails.get(seat);

// ── Flying into one ─────────────────────────────────────────────────────────
// Did a plane that went from `a` to `b` this frame touch `seat`'s banner?
export function touches(seat, a, b) {
  const t = trails.get(seat);
  if (!t || !t.towing || !t.main?.visible) return false;
  const reach = (MAIN.h / 2 + REACH) ** 2;
  for (let i = 0; i < t.line.length - 1; i++)
    if (segSeg2(a, b, t.line[i], t.line[i + 1]) < reach) return true;
  return false;
}

// The plane in `seat`'s sweep this frame, from its last position to this.
export const sweep = (seat) => {
  const t = trails.get(seat);
  return t?.live ? [t.prev, t.cur] : null;
};

// The squared distance between segments p1–q1 and p2–q2 (Ericson,
// Real-Time Collision Detection 5.1.9). Its own scratch: util.js's tv and
// tv2 are shared with callers that rely on them.
const d1 = new V(),
  d2 = new V(),
  r = new V(),
  c1 = new V(),
  c2 = new V();
export function segSeg2(p1, q1, p2, q2) {
  d1.subVectors(q1, p1);
  d2.subVectors(q2, p2);
  r.subVectors(p1, p2);
  const a = d1.lengthSq(),
    e = d2.lengthSq(),
    f = d2.dot(r);
  let s, t;
  if (a <= 1e-9 && e <= 1e-9) return r.lengthSq();
  if (a <= 1e-9) {
    s = 0;
    t = Math.min(1, Math.max(0, f / e));
  } else {
    const cc = d1.dot(r);
    if (e <= 1e-9) {
      t = 0;
      s = Math.min(1, Math.max(0, -cc / a));
    } else {
      const b = d1.dot(d2),
        den = a * e - b * b;
      s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - cc * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.min(1, Math.max(0, -cc / a));
      } else if (t > 1) {
        t = 1;
        s = Math.min(1, Math.max(0, (b - cc) / a));
      }
    }
  }
  c1.copy(p1).addScaledVector(d1, s);
  c2.copy(p2).addScaledVector(d2, t);
  return c1.distanceToSquared(c2);
}
