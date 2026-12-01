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

// packaging.test.js — the Mac App Store build's configuration (build.mas in
// package.json, packaging/*.plist). A wrong path here surfaces minutes into
// `make mas` as a codesign error, and a wrong key as an App Store rejection
// or a team game that can't connect; none of it needs a Mac to check.

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "..");
const build = require("../../package.json").build;

// Each <key> and the boolean it maps to.
function plist(rel) {
  const xml = fs.readFileSync(path.join(SRC, rel), "utf8");
  const keys = {};
  const re = /<key>([^<]+)<\/key>\s*<(true|false)\s*\/>/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) keys[m[1]] = m[2] === "true";
  return keys;
}

test("the store build is a universal .pkg, the development one its own type", () => {
  assert.equal(build.mas.type, "distribution");
  assert.equal(build.masDev.type, "development");
  assert.deepEqual(build.mas.target, [{ target: "pkg", arch: ["universal"] }]);
  assert.equal(build.mas.category, "public.app-category.action-games");
  // The same bundle id as the iPhone app: one App Store record, two platforms.
  assert.equal(build.appId, "com.duelhippo.app");
});

test("the sandbox, not the hardened runtime, and no notarizing", () => {
  // The two are exclusive, and the store does its own checking.
  assert.equal(build.mas.hardenedRuntime, false);
  assert.equal(build.mas.notarize, false);
  assert.equal(build.masDev.notarize, false);
});

test("the entitlements files exist; the profiles are skipped until present", () => {
  for (const flavour of ["mas", "masDev"])
    for (const key of [
      "entitlements",
      "entitlementsInherit",
      "provisioningProfile",
    ]) {
      const rel = build[flavour][key];
      assert.ok(rel, `${flavour}.${key} is set`);
      // Profiles are git-ignored Apple material; `make mas` skips without.
      if (key === "provisioningProfile") continue;
      assert.ok(fs.existsSync(path.join(SRC, rel)), `${rel} exists`);
    }
});

test("the app asks for the sandbox, the JIT and the network, and nothing else", () => {
  assert.deepEqual(plist(build.mas.entitlements), {
    "com.apple.security.app-sandbox": true,
    "com.apple.security.cs.allow-jit": true,
    "com.apple.security.network.client": true,
  });
  assert.equal(build.masDev.entitlements, build.mas.entitlements);
});

test("the helpers only inherit the app's sandbox", () => {
  assert.deepEqual(plist(build.mas.entitlementsInherit), {
    "com.apple.security.app-sandbox": true,
    "com.apple.security.inherit": true,
  });
});
