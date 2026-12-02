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

// quick-chat.test.js — quick chat in a match: the button and Q open a row
// of eight lines, one picked goes to everyone as its number alone, and the
// others' show by their planes. QUICK_CHAT=0 leaves it out of a build.

import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPort } from "./harness.js";
import { PROTO } from "../net/protocol.js";
import { fakeServer, tick, hash, state } from "./fake-server.js";

const game = await loadPort(13);
const { w, duel } = game;
const $ = (id) => w.document.getElementById(id);
const hidden = (id) => $(id).classList.contains("hidden");
const net = fakeServer(w, { seat: 0 });
const { QUICK_CHAT } = await import("../constants.js");
const { chatOn } = await import("../net/config.js");

test("the build switch: on unless QUICK_CHAT is 0, false or off", () => {
  for (const v of [undefined, "", "1", "true", "on", " yes "])
    assert.ok(chatOn(v), String(v));
  for (const v of ["0", "false", "off", " OFF "]) assert.ok(!chatOn(v), v);
});

test("one player: no chat button, and Q does nothing", () => {
  game.start("free");
  game.run(100);
  assert.ok(hidden("bChatK") && hidden("bChat"));
  game.press("KeyQ");
  assert.ok(hidden("qcRow"));
});

test("in a match: the button, and a row of eight lines", async () => {
  $("bOnline").click();
  $("onHost").disabled = $("onJoin").disabled = false;
  $("onHost").click();
  await tick(10);
  net.server({ t: "peer", seat: 1 });
  net.from(1, { t: "hi", v: PROTO, h: hash("b"), n: "Bo" });
  $("onStart").click();
  await tick(3200);
  assert.equal(duel.state, "play");
  game.run(100);
  assert.ok(!hidden("bChatK"), "for the keyboard");
  assert.ok(!hidden("bChat"), "for a touch screen (its controls show there)");
  $("bChatK").click();
  assert.ok(!hidden("qcRow"));
  const lines = [...$("qcRow").querySelectorAll("button")];
  assert.equal(lines.length, 8);
  assert.deepEqual(
    lines.map((b) => b.lastChild.textContent),
    QUICK_CHAT,
  );
  assert.equal(QUICK_CHAT[0], "Bandit on your six!");
  game.press("Escape");
  assert.ok(hidden("qcRow"), "Esc closes it");
  assert.equal(duel.state, "play");
  assert.ok(hidden("pause"), "and does not pause");
});

test("a line goes to everyone as its number, and shows here", () => {
  net.clear();
  game.press("KeyQ");
  assert.ok(!hidden("qcRow"));
  game.press("Digit3");
  assert.ok(hidden("qcRow"), "picked, it closes");
  const sent = net.sent("qc", true);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].m, { t: "qc", i: 2 }, "no text, only its number");
  assert.equal(sent[0].to, undefined, "to everyone");
  assert.equal($("msg").textContent, "You: Nice shot!");
  // Not a stream of them.
  game.press("KeyQ");
  game.press("Digit1");
  assert.equal(net.sent("qc").length, 1, "a second apart at least");
  game.run(1100);
  $("bChatK").click();
  $("qcRow").querySelectorAll("button")[7].click();
  assert.deepEqual(net.sent("qc").at(-1), { t: "qc", i: 7 });
  assert.equal(net.sent("qc").length, 2);
});

test("another's line shows by their plane, then goes", () => {
  // Bo, ahead of us where the camera looks.
  const look = duel.camera.getWorldDirection(duel.camera.position.clone());
  const ahead = duel.camera.position
    .clone()
    .addScaledVector(look, 80)
    .toArray();
  net.from(1, state(ahead, { v: 0, g: 1 }));
  game.run(200);
  net.from(1, { t: "qc", i: 0 });
  const b = duel.bubbleOf(1);
  assert.equal(b.textContent, "Bo: Bandit on your six!");
  assert.equal(b.style.display, "block", "over the plane");
  game.run(3200);
  assert.equal(duel.bubbleOf(1), null, "gone after a moment");
  // Nothing but a line's number is shown.
  net.from(1, { t: "qc", i: 8 });
  net.from(1, { t: "qc", i: "Hello" });
  net.from(1, { t: "qc", i: -1 });
  assert.equal(duel.bubbleOf(1), null);
});

test("a line from a plane out of sight is said in the banner", () => {
  net.from(1, state([0, 50, 4000], { v: 0 }));
  game.run(200);
  net.from(1, { t: "qc", i: 7 });
  assert.equal($("msg").textContent, "Bo: Good game");
});
