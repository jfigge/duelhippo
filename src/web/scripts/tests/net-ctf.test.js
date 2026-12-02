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

// net-ctf.test.js — Capture the Flag from the organiser's machine (seat 0)
// against three scripted players: the lobby's timer, banners and minis,
// captures by contact and by damage, the forced banner flights and the
// ghost, and the timer's end with the rankings.

import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPort } from "./harness.js";
import { PROTO } from "../net/protocol.js";
import { fakeServer, tick, hash, state } from "./fake-server.js";

const game = await loadPort(17);
const { w, duel } = game;
const $ = (id) => w.document.getElementById(id);
const S = duel.S,
  P = duel.P;
const net = fakeServer(w, { seat: 0 });
const lastSetup = () => net.sent("setup").at(-1);

// Airborne, level, at a good speed, a long way up.
const fly = () => {
  Object.assign(P, { grounded: false, speed: 60, thr: 0.8, dmg: 0 });
  P.q.set(0, 0, 0, 1);
  P.pos.y = 300;
};
// Shot down (or crashed with nothing left), then back on the runway.
const goDown = () => {
  Object.assign(P, { grounded: false, speed: 60, dmg: 100 });
  P.pos.y = 150;
  for (let i = 0; i < 400 && P.alive; i++) game.run(50);
  assert.ok(!P.alive, "down");
  game.run(3500);
  assert.ok(P.alive, "a new plane");
};
// A round from `seat`, from just behind this plane, straight at it (on its
// runway: a plane in flight would have moved on).
const shoot = (seat) => {
  net.from(seat, {
    t: "f",
    o: [P.pos.x - 40, P.pos.y, P.pos.z],
    d: [1, 0, 0],
    s: 500,
  });
  game.run(150);
};

test("Capture the Flag in the lobby: every player alone, and a timer", async () => {
  $("bOnline").click();
  $("onHost").disabled = $("onJoin").disabled = false;
  $("onName").value = "Ace";
  $("onName").dispatchEvent(new w.Event("input"));
  $("onHost").click();
  await tick(10);
  for (const [seat, c, n] of [
    [1, "b", "Bo"],
    [2, "c", "Cy"],
    [3, "d", "Di"],
  ]) {
    net.server({ t: "peer", seat });
    net.from(seat, { t: "hi", v: PROTO, h: hash(c), n });
  }
  assert.ok($("onTimer").classList.contains("hidden"), "only for this mode");
  w.document.querySelector('[data-gmode="ctf"]').click();
  const s = lastSetup();
  assert.equal(s.mode, "ctf");
  assert.equal(s.layout, "9x1", "a team of one each");
  assert.equal(new Set(s.roster.map(([, t]) => t)).size, 4);
  assert.equal(s.minutes, 5, "five minutes to start with");
  assert.ok(!$("onTimer").classList.contains("hidden"));
  assert.ok($("onLayout").disabled, "no teams to choose");
  assert.ok($("onFF").disabled, "nobody is a teammate");
  assert.equal($("onTimer").options[0].value, "3");
  const opts = $("onTimer").options;
  assert.equal(opts[opts.length - 1].value, "30");
  $("onTimer").value = "12";
  $("onTimer").dispatchEvent(new w.Event("change"));
  assert.equal(lastSetup().minutes, 12);
  assert.match($("onDesc").textContent, /Capture the Flag.*12 min/);
  $("onTimer").value = "5";
  $("onTimer").dispatchEvent(new w.Event("change"));
});

test("the match: a field each, planes without end, the clock in the HUD", async () => {
  $("onStart").click();
  await tick(3200);
  assert.equal(duel.state, "play");
  assert.equal(duel.net.mode, "ctf");
  assert.equal(duel.fields.length, 9);
  assert.equal(duel.targets.length, 0, "nothing to bomb");
  assert.equal(duel.ctf.flights, 1);
  game.run(200);
  assert.equal($("hLives").textContent, "∞");
  assert.ok(!$("hClockRow").classList.contains("hidden"));
  assert.match($("hClock").textContent, /^[45]:\d\d$/);
  assert.match($("hTeams").textContent, /ACE/);
});

test("the banner is towed behind the plane, in its colour", () => {
  fly();
  game.run(1200);
  const b = duel.bannerOf(0);
  assert.ok(b.main.visible);
  assert.equal(b.main.material.color.getHex(), 0x55ffff, "cyan: team 0");
  // Behind the plane, and upright below the path.
  const mid = b.line[6];
  assert.ok(mid.distanceTo(P.pos) > 15, "well behind");
  assert.ok(mid.y < P.pos.y);
});

test("a plane that flies into our banner captures it; we are knocked out", () => {
  net.clear();
  const spot = duel.bannerOf(0).line[2].toArray();
  for (let i = 0; i < 4; i++) {
    net.from(1, state(spot, { v: 0 }));
    game.run(50);
  }
  assert.ok(!P.alive, "our plane is lost");
  const [down] = net.sent("down");
  assert.equal(down.cap, 1, "Bo takes our banner");
  assert.deepEqual(duel.ctf.caps.get(1), [0]);
  game.run(3500);
  assert.equal(duel.ctf.flights, 2);
  // Bo's capture is drawn behind Bo's plane, half the length, in our colour.
  net.from(1, state([P.pos.x + 400, 200, P.pos.z], { v: 0 }));
  for (let i = 0; i < 20; i++) {
    net.from(1, state([P.pos.x + 400 + i * 3, 200, P.pos.z], { v: 60 }));
    game.run(50);
  }
  const bo = duel.bannerOf(1);
  assert.ok(bo.minis[0].visible);
  assert.equal(bo.minis[0].material.color.getHex(), 0x55ffff);
  net.from(1, state([P.pos.x + 400, 200, P.pos.z], { a: 0 }));
});

test("shot down: the banner goes to whoever did the most damage", () => {
  net.clear();
  P.thr = 0.15; // not idle
  shoot(2);
  shoot(3);
  shoot(3);
  assert.equal(duel.ctf.dmgBy.get(3), 2 * duel.ctf.dmgBy.get(2));
  goDown();
  assert.equal(net.sent("down")[0].cap, 3);
  assert.equal(duel.ctf.flights, 3);
});

test("a tie in damage goes to whoever hit first", () => {
  net.clear();
  P.thr = 0.15;
  shoot(2);
  shoot(3);
  goDown();
  assert.equal(net.sent("down")[0].cap, 2);
});

test("our captures score; capturing takes only the owner's banner", () => {
  const s = S.score;
  net.from(2, { t: "down", p: [0, 50, 0], by: 0, cap: 0 });
  assert.equal(S.score, s + 1);
  assert.deepEqual(duel.ctf.caps.get(0), [2]);
  // Bo flies into Cy's banner: Cy's own minis (ours, and one more) stay Cy's.
  net.from(3, { t: "down", p: [0, 50, 0], by: null, cap: 2 });
  const cy = [...duel.ctf.caps.get(2)];
  net.from(2, { t: "down", p: [0, 50, 0], by: null, cap: 1 });
  assert.deepEqual(duel.ctf.caps.get(2), cy, "Cy keeps theirs");
  assert.deepEqual(duel.ctf.caps.get(1), [0, 2], "Bo has Cy's banner alone");
  // Nonsense is no capture: your own banner, or a seat nobody has.
  net.from(3, { t: "down", p: [0, 50, 0], cap: 3 });
  net.from(3, { t: "down", p: [0, 50, 0], cap: 7 });
  assert.deepEqual(duel.ctf.caps.get(3), [0], "only ours, from before");
  assert.equal(duel.ctf.caps.get(7), undefined);
});

test("three flights with a banner, then a banner or a ghost on the runway", () => {
  // Flight 4 is on the runway now; the first three had to tow a banner.
  assert.equal(duel.ctf.flights, 4);
  assert.ok(!P.ghost);
  game.run(300);
  assert.ok(!$("flightPick").classList.contains("hidden"));
  game.press("KeyV");
  assert.ok(P.ghost, "a ghost");
  net.clear();
  game.run(200);
  assert.equal(net.sent("s").at(-1).gh, 1, "the others see a ghost");
  assert.ok($("fpGhost").classList.contains("on"));
  // A ghost tows no banner, but brings its minis, see-through.
  fly();
  game.run(600);
  const b = duel.bannerOf(0);
  assert.ok(!b.main.visible);
  assert.ok(b.minis[0].visible);
  assert.ok(b.minis[0].material.transparent);
  // It can't bomb or shoot.
  const bombs = P.bombs;
  game.press("KeyB");
  assert.equal(P.bombs, bombs);
  // Diving in brings it back to the runway, choosing again; nobody scores.
  net.clear();
  goDown();
  assert.equal(net.sent("down")[0].cap, undefined, "a ghost has no banner");
  assert.ok(!P.ghost, "a banner again, unless chosen");
  assert.equal(duel.ctf.flights, 5);
  assert.deepEqual(duel.ctf.caps.get(0), [2], "minis kept");
});

test("the clock runs out: most captures wins, and the places are shown", () => {
  net.clear();
  duel.ctf.endAt = w.performance.now() + 100;
  game.run(300);
  assert.equal(duel.state, "over");
  const [fin] = net.sent("fin");
  assert.equal(fin.sc, 1, "our captures");
  const id = duel.net.match;
  net.from(1, { t: "fin", id, sc: 2, o: 0 });
  net.from(2, { t: "fin", id, sc: 0, o: 0 });
  net.from(3, { t: "fin", id, sc: 1, o: 0 });
  assert.equal($("oTitle").textContent, "Bo wins");
  assert.equal($("oBest").textContent, "2", "we came second (with Di)");
  const rows = [...$("oPlaces").querySelectorAll("li")].map((li) =>
    li.textContent.replace(/\s+/g, " "),
  );
  assert.equal(rows.length, 4);
  assert.match(rows[0], /^1Bo.*2 captures$/);
  assert.match(rows[1], /^2Ace.*1 capture$/);
  assert.match(rows[2], /^2Di.*1 capture$/);
  assert.match(rows[3], /^4Cy.*0 captures$/);
  const [board] = Object.values(
    JSON.parse(w.localStorage.getItem("duelhippo.groups")),
  );
  assert.equal(board.ctf[0].w, 1, "Bo's team of one won");
});

test("a fin from a player whose clock ran out first ends ours too", async () => {
  net.clear();
  $("oAgain").click();
  await tick(3200);
  assert.equal(duel.state, "play");
  assert.equal(duel.ctf.flights, 1, "a fresh match");
  assert.equal(duel.ctf.caps.size, 0);
  net.from(1, { t: "fin", id: duel.net.match, sc: 0, o: 0 });
  assert.equal(duel.state, "over");
});
