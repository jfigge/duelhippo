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

// assist.test.js — Flight assist: the arrow keys as a virtual stick that
// banks further the longer it is held and levels the wings when let go.
// Off, keyboard flight is untouched (the equivalence suites fly it off);
// down the sights it is as ever. Port only.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { loadPort } from "./harness.js";

// Level, at cruise, high over the middle of the map, in Free flight.
function airborne(game) {
  game.start("free");
  game.run(100);
  game.poke((P) => {
    P.grounded = false;
    P.pos.set(1400, 600, 0);
    P.speed = 60;
    P.thr = 0.8;
    P.q.set(0, 0, 0, 1);
  });
}
// The bank, in radians: positive with the left wing down.
const bank = (P) => {
  const r = new Vector3(1, 0, 0).applyQuaternion(P.q),
    u = new Vector3(0, 1, 0).applyQuaternion(P.q);
  return Math.atan2(r.y, u.y);
};
// Hold `code` for `ms`, and the bank after.
function hold(game, code, ms) {
  game.down(code);
  game.run(ms);
  game.up(code);
  return bank(game.duel.P);
}

const a = await loadPort(3);
const $ = (id) => a.w.document.getElementById(id);

test("off to start with; Settings and the pause menu switch it, and it is kept", () => {
  assert.equal($("bAssist").textContent.trim(), "Flight assist off");
  $("bAssist").click();
  assert.equal($("bAssist").textContent.trim(), "Flight assist on");
  assert.equal($("bAssistPause").textContent.trim(), "Flight assist on");
  assert.equal(a.w.localStorage.getItem("duelhippo.assist"), "1");
  $("bAssistPause").click();
  assert.equal($("bAssist").textContent.trim(), "Flight assist off");
  assert.equal(a.w.localStorage.getItem("duelhippo.assist"), "0");
  $("bAssist").click();
});

test("held, the bank builds from gentle to tight", () => {
  airborne(a);
  const tap = hold(a, "ArrowLeft", 300);
  airborne(a);
  const short = hold(a, "ArrowLeft", 800);
  airborne(a);
  const long = hold(a, "ArrowLeft", 2500);
  assert.ok(tap > 0, "left wing down");
  assert.ok(tap < 0.3, `a tap is gentle (${tap})`);
  assert.ok(short > tap && long > short, `${tap} < ${short} < ${long}`);
  assert.ok(long > 0.9 && long < 1.35, `tight, but held (${long})`);
  // And it stays there while held: no roll right over.
  a.down("ArrowRight");
  a.run(4500);
  const held = bank(a.duel.P);
  a.up("ArrowRight");
  assert.ok(held < -0.9 && held > -1.35, `the other way, held (${held})`);
});

test("let go, it eases back to wings level", () => {
  airborne(a);
  hold(a, "ArrowLeft", 2500);
  a.run(400);
  const easing = bank(a.duel.P);
  assert.ok(easing > 0.5, `not at once (${easing})`);
  a.run(3000);
  const level = bank(a.duel.P);
  assert.ok(Math.abs(level) < 0.05, `wings level (${level})`);
});

test("down the sights, and switched off, the keys roll as they always have", () => {
  // The same start each time, with the assist on and then off. The sights'
  // stick picks up from the last flight's keys, so each pair of rolls
  // compared follows the same ones.
  const roll = (aim) => {
    airborne(a);
    if (aim) a.down("ShiftLeft");
    const out = hold(a, "ArrowLeft", 700);
    if (aim) a.up("ShiftLeft");
    return out;
  };
  const onPlain = roll(false);
  const onAim = roll(true);
  $("bAssist").click();
  assert.equal($("bAssist").textContent.trim(), "Flight assist off");
  const offPlain = roll(false);
  const offAim = roll(true);
  assert.ok(Math.abs(offAim - onAim) < 1e-9, `aiming: as without (${offAim})`);
  assert.ok(offPlain > onPlain + 0.3, "off: a roll rate, far quicker");
});
