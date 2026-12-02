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

// chat.js — quick chat in a match: a row of preset lines along the top of
// the screen (the chat button, or Q), one picked (a tap, or 1–8) goes to
// everyone, and shows for a moment over the sender's plane.
//
// No open text or voice chat: only a line's number travels ("qc", net/
// protocol.js), and each machine shows its own copy of the line, so nobody
// can send anything else. A build-time switch (net/config.js quickChat,
// from QUICK_CHAT) leaves it out altogether: no button, no key, and lines
// that arrive are ignored.

import { $, tv } from "./util.js";
import { QUICK_CHAT } from "./constants.js";
import { camera } from "./scene.js";
import { game } from "./state.js";
import { say } from "./msg.js";
import { remotes } from "./remote.js";
import { net, send } from "./net/bus.js";
import { quickChat } from "./net/config.js";

const SHOW = 3; // seconds a line stays over its plane
const GAP_MS = 1000; // between lines from this player
const ABOVE = 6; // metres over the plane

let open = false;
let lastSent = -Infinity;
const bubbles = new Map(); // seat → {el, t}

// May this player chat now: a match on, flying, and the build has it.
export const canChat = () => quickChat && net.on && game.state === "play";

export const chatOpen = () => open;

export function initChat() {
  const row = $("qcRow");
  row.replaceChildren(
    ...QUICK_CHAT.map((line, i) => {
      const b = document.createElement("button");
      b.innerHTML = "<kbd></kbd><span></span>";
      b.firstChild.textContent = i + 1;
      b.lastChild.textContent = line;
      b.addEventListener("click", () => sendChat(i));
      return b;
    }),
  );
}

// Open or close the row (`want` undefined: the other way).
export function toggleChat(want = !open) {
  open = want && canChat();
  $("qcRow").classList.toggle("hidden", !open);
  document.body.classList.toggle("qcOpen", open);
}

export function sendChat(i) {
  if (!canChat() || !QUICK_CHAT[i]) return;
  toggleChat(false);
  const now = window.performance.now();
  if (now - lastSent < GAP_MS) return;
  lastSent = now;
  send({ t: "qc", i });
  say("You: " + QUICK_CHAT[i], SHOW);
}

// Another player's line (net/match.js), by number.
export function heardChat(seat, i) {
  if (!quickChat || !Number.isInteger(i) || !QUICK_CHAT[i]) return;
  const who = net.roster.get(seat)?.n || "Pilot";
  let b = bubbles.get(seat);
  if (!b) {
    const el = document.createElement("div");
    el.className = "qcBubble";
    $("qcBubbles").append(el);
    b = { el, t: 0 };
    bubbles.set(seat, b);
  }
  b.el.textContent = who + ": " + QUICK_CHAT[i];
  b.t = SHOW;
  // Shown on the plane when it is in view; said in the banner when not.
  if (!place(seat, b)) say(b.el.textContent, SHOW);
}

// Pins a line over its plane; false when the plane is not in view.
function place(seat, b) {
  const r = remotes.get(seat);
  if (!r || !r.alive || !r.obj.visible) {
    b.el.style.display = "none";
    return false;
  }
  // Drawing brings the camera's matrices up to date; headless, nothing draws.
  camera.updateMatrixWorld();
  tv.copy(r.pos)
    .setY(r.pos.y + ABOVE)
    .project(camera);
  if (tv.z >= 1 || Math.abs(tv.x) > 1 || Math.abs(tv.y) > 1) {
    b.el.style.display = "none";
    return false;
  }
  b.el.style.display = "block";
  b.el.style.transform = `translate(-50%,-100%) translate(${(tv.x * 0.5 + 0.5) * window.innerWidth}px,${(-tv.y * 0.5 + 0.5) * window.innerHeight}px)`;
  return true;
}

// Every frame (hud.js): the lines follow their planes, then fade.
export function updChat(dt) {
  const show = quickChat && net.on;
  $("bChat").classList.toggle("hidden", !show);
  $("bChatK").classList.toggle("hidden", !show);
  if (open && !canChat()) toggleChat(false);
  for (const [seat, b] of bubbles) {
    if ((b.t -= dt) <= 0 || !net.on) {
      b.el.remove();
      bubbles.delete(seat);
    } else place(seat, b);
  }
}

// What is on screen, for the tests.
export const bubbleOf = (seat) => bubbles.get(seat)?.el ?? null;
