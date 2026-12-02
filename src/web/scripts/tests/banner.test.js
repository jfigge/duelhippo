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

// banner.test.js — Capture the Flag's banners as drawn: the main one behind
// the plane, the minis half its length and fanned out side by side, and the
// test for a plane flying through one. Port only.

import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPort } from "./harness.js";

await loadPort(5);
const { V } = await import("../util.js");
const { tow, touches, segSeg2, bannerOf, clearBanners, MAIN, MINI } =
  await import("../banner.js");
const { ctf, resetCtf, creditFor, noteHit } = await import("../net/ctf.js");
const { net } = await import("../net/bus.js");

// A plane flying along −x at 60 m/s, 200 m up, for `s` seconds.
function flyAlong(seat, s, ghost = false) {
  const pos = new V(0, 200, 0);
  for (let t = 0; t <= s; t += 1 / 60) {
    pos.x = -60 * t;
    tow(seat, pos, true, ghost, t);
  }
  return pos;
}
// The ends of a ribbon's middle line, near and far.
function ends(mesh) {
  const a = mesh.geometry.attributes.position;
  const mid = (i) =>
    new V(
      a.getX(i * 2),
      (a.getY(i * 2) + a.getY(i * 2 + 1)) / 2,
      a.getZ(i * 2),
    );
  return [mid(0), mid(a.count / 2 - 1)];
}

test("segment distances", () => {
  const d = (a, b, c, e) =>
    Math.sqrt(segSeg2(new V(...a), new V(...b), new V(...c), new V(...e)));
  assert.equal(d([0, 0, 0], [10, 0, 0], [5, 3, -5], [5, 3, 5]), 3, "crossing");
  assert.equal(d([0, 0, 0], [10, 0, 0], [12, 0, 0], [20, 0, 0]), 2, "in line");
  assert.equal(d([0, 0, 0], [0, 0, 0], [0, 4, 0], [0, 4, 0]), 4, "points");
  assert.equal(d([0, 0, 0], [10, 0, 0], [0, 1, 0], [10, 1, 0]), 1, "parallel");
});

test("the main banner trails behind, its length, hung below the path", () => {
  resetCtf();
  clearBanners();
  const pos = flyAlong(0, 2);
  const b = bannerOf(0);
  assert.ok(b.main.visible);
  const [near, far] = ends(b.main);
  assert.ok(Math.abs(near.x - (pos.x + MAIN.gap)) < 1, "a gap behind the tail");
  assert.ok(Math.abs(far.x - near.x - MAIN.len) < 1.5, "its full length");
  assert.ok(near.y < pos.y, "below the path");
});

test("minis: half the length, side by side, never chained", () => {
  resetCtf();
  clearBanners();
  ctf.caps.set(4, [1, 2, 3, 5]);
  flyAlong(4, 2);
  const b = bannerOf(4);
  assert.equal(b.minis.length, 4);
  const far = [];
  for (const m of b.minis) {
    assert.ok(m.visible);
    const [n, f] = ends(m);
    assert.ok(Math.abs(Math.hypot(f.x - n.x, f.z - n.z) - MINI.len) < 1.5);
    assert.ok(
      Math.abs(n.x - b.main.geometry.attributes.position.getX(0)) < 3,
      "each starts by the plane, not at another's end",
    );
    far.push(f.z);
  }
  assert.equal(MINI.len, MAIN.len / 2);
  // Fanned: two each side of the main banner, all apart.
  far.sort((a, b) => a - b);
  assert.equal(far.filter((z) => z < 0).length, 2);
  assert.equal(far.filter((z) => z > 0).length, 2);
  for (let i = 1; i < far.length; i++) assert.ok(far[i] - far[i - 1] > 2);
  // In the colours of the banners captured: their owners' teams.
  net.roster.set(1, { seat: 1, team: 1 });
  net.roster.set(2, { seat: 2, team: 2 });
  try {
    flyAlong(4, 0.1);
    assert.equal(b.minis[0].material.color.getHex(), 0xff7a2a, "orange");
    assert.equal(b.minis[1].material.color.getHex(), 0x7aff7a, "green");
  } finally {
    net.roster.clear();
  }
});

test("a ghost tows no banner, and its minis are see-through", () => {
  resetCtf();
  clearBanners();
  ctf.caps.set(2, [0]);
  flyAlong(2, 1, true);
  const b = bannerOf(2);
  assert.ok(!b.main?.visible);
  assert.ok(b.minis[0].visible);
  assert.equal(b.minis[0].material.opacity, 0.35);
});

test("flying through the banner touches it; passing well clear does not", () => {
  resetCtf();
  clearBanners();
  flyAlong(0, 2);
  const mid = bannerOf(0).line[6];
  const at = (dy) => [
    new V(mid.x, mid.y + dy, mid.z - 20),
    new V(mid.x, mid.y + dy, mid.z + 20),
  ];
  assert.ok(touches(0, ...at(0)));
  assert.ok(touches(0, ...at(4)), "the top edge");
  assert.ok(!touches(0, ...at(12)), "over it");
  assert.ok(!touches(1, ...at(0)), "a seat with no banner");
});

test("damage credit: the most, then the first to hit; none, nobody", () => {
  net.on = true;
  net.mode = "ctf";
  try {
    resetCtf();
    assert.equal(creditFor(), null);
    noteHit(2, 6);
    noteHit(5, 6);
    assert.equal(creditFor(), 2, "a tie: the first");
    noteHit(5, 1);
    assert.equal(creditFor(), 5);
    noteHit("e", 50);
    assert.equal(creditFor(), 5, "flak is nobody");
  } finally {
    net.on = false;
    net.mode = null;
    resetCtf();
  }
});
