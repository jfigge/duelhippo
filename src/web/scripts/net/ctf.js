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

// ctf.js — Capture the Flag's bookkeeping: every player for themselves, each
// towing a banner in their colour. Who has captured whose banner, how many
// flights this player has flown, and who has hurt this flight's plane.
//
// The rules (features/new-game.md):
// - Flying into another player's banner captures it; its owner's plane is
//   lost. Only the owner's own banner moves: banners they have captured
//   stay theirs.
// - A banner plane that has been hit and then crashes, or is shot down,
//   gives its banner to whoever did it the most damage this flight; a tie
//   goes to whoever hit first. One that was never hit gives nobody
//   anything, so crashing on purpose denies nobody a capture.
// - The first FORCED flights tow a banner. After that, stopped on the
//   runway, a player may fly as a ghost instead: no banner, nothing to
//   capture or be captured by, and a dive into the ground to come back.
// - Most captures when the timer runs out wins.
//
// The machine whose plane it is decides (as for every hit in a team game)
// and says so in its "down": `cap` is the seat that takes the banner.
// Pure: no three.js and no game modules, so the simulation modules can
// import it without changing the order modules evaluate in (world.js).

import { net } from "./bus.js";

export const FORCED = 3; // flights that must tow a banner
export const MINUTES = { min: 3, max: 30, start: 5 }; // the match timer

export const ctf = {
  // seat → the seats whose banners it has captured, in order (its minis).
  caps: new Map(),
  flights: 0, // this player's, this match: the first is 1
  // This flight's damage, by the seat that dealt it, in the order each
  // first hit (a Map keeps insertion order: ties go to the first).
  dmgBy: new Map(),
  endAt: 0, // performance.now() when the timer runs out
};

export const isCtf = () => net.on && net.mode === "ctf";

export function resetCtf() {
  ctf.caps.clear();
  ctf.flights = 0;
  ctf.dmgBy.clear();
  ctf.endAt = 0;
}

// A new plane on the runway.
export function newFlight() {
  ctf.flights++;
  ctf.dmgBy.clear();
}

// Another player's round or missile hurt this plane by `amount` (what it
// actually took: none once it is already at 100). A hit counts even then.
export function noteHit(seat, amount) {
  if (!isCtf() || !Number.isInteger(seat)) return;
  ctf.dmgBy.set(seat, (ctf.dmgBy.get(seat) ?? 0) + Math.max(0, amount));
}

// Who takes this flight's banner when it comes down without being flown
// into: the most damage, the first hit on a tie; null if nobody hit it.
export function creditFor() {
  let best = null,
    most = -1;
  for (const [seat, d] of ctf.dmgBy)
    if (d > most) {
      most = d;
      best = seat;
    }
  return best;
}

// `by` captured `owner`'s banner.
export function capture(by, owner) {
  if (!ctf.caps.has(by)) ctf.caps.set(by, []);
  ctf.caps.get(by).push(owner);
}

export const captures = (seat) => ctf.caps.get(seat)?.length ?? 0;

// May this player fly as a ghost on the plane now on the runway?
export const mayGhost = () => isCtf() && ctf.flights > FORCED;

// The timer's minutes, as the organiser sent them.
export const cleanMinutes = (m) =>
  Number.isInteger(m) && m >= MINUTES.min && m <= MINUTES.max
    ? m
    : MINUTES.start;
