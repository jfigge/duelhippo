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

// store-shots.mjs — the App Store screenshots, drawn by the game itself.
// `make store-shots` runs it under Electron:
//
//   electron tools/store-shots.mjs [--only mac,01-dogfight] [--out dir]
//     → store/screenshots/<set>/NN-name.png
//
// The page is the real one, served by Vite, which serves the modules
// unbundled: a scene imports the game's own instances of them, starts a game
// and puts the planes where the picture wants them, so nothing in the game
// knows about screenshots. Each set stands in for a device: its screen, its
// safe areas, touch or keyboard, and its shell (web/scripts/platform.js).
//
// Time and chance are the tool's. Math.random is seeded and frames run only
// when a scene steps them, so a picture is the same every time. Nothing
// leaves the machine: WebSocket and fetch are stand-ins, and the players in
// the team-game scenes are scripted, as in web/scripts/tests/fake-server.js.

// The scenes below run in the page.
/* global window, document */

import { app, BrowserWindow } from "electron";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.SHOTS_PORT) || 5199;
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
};
const ONLY = arg("--only")?.split(",") ?? [];
const OUT = path.resolve(
  arg("--out") ?? path.join(SRC, "../store/screenshots"),
);

// The sizes App Store Connect asks for, as each device has them: CSS pixels,
// scale, and the safe areas in landscape (measured in the iOS 26 simulator).
const SETS = {
  "iphone-6.9": {
    w: 956,
    h: 440,
    scale: 3,
    touch: true,
    safe: { top: 0, left: 62, right: 62, bottom: 20 },
  },
  "iphone-6.3": {
    w: 874,
    h: 402,
    scale: 3,
    touch: true,
    safe: { top: 0, left: 62, right: 62, bottom: 20 },
  },
  "ipad-13": {
    w: 1376,
    h: 1032,
    scale: 2,
    touch: true,
    safe: { top: 0, left: 0, right: 0, bottom: 25 },
  },
  mac: {
    w: 1440,
    h: 900,
    scale: 2,
    touch: false,
    safe: { top: 0, left: 0, right: 0, bottom: 0 },
  },
};

// ── Before the page's own scripts ───────────────────────────────────────────
function prelude(touch) {
  let seed = 1984;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let clock = 0,
    raf = [];
  window.requestAnimationFrame = (cb) => raf.push(cb);
  window.performance.now = () => clock;
  window.__step = (n = 1, each = null) => {
    for (let i = 0; i < n; i++) {
      if (each) each(i);
      clock += 1000 / 60;
      const due = raf;
      raf = [];
      for (const cb of due) cb(clock);
    }
  };
  if (touch)
    window.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => "ios",
    };
  else
    window.duelhippo = {
      platform: "electron",
      store: true,
      versions: {},
      onAbout() {},
    };
  // A best score that has earned every map.
  window.localStorage.setItem("duelhippo.best", "12450");
  // Always the same player, so the lobby's board lists the same way round.
  window.localStorage.setItem(
    "duelhippo.player",
    JSON.stringify({ id: "00000000-0000-4000-8000-000000000001" }),
  );
  const realFetch = window.fetch;
  window.fetch = (u, o) =>
    new URL(u, window.location.href).origin === window.location.origin
      ? realFetch(u, o)
      : Promise.reject(new TypeError("offline"));
  // The match server and the other players (tests/fake-server.js).
  window.RTCPeerConnection = class {
    createDataChannel(label) {
      const ch = { label, readyState: "open", send() {} };
      setTimeout(() => ch.onopen?.(), 0);
      return ch;
    }
    createOffer() {
      return Promise.resolve({});
    }
    setLocalDescription(d) {
      this.localDescription = { toJSON: () => d };
      return Promise.resolve();
    }
    close() {}
  };
  const net = (window.__net = { ws: null });
  window.WebSocket = class {
    constructor() {
      this.readyState = 1;
      this.bufferedAmount = 0;
      net.ws = this;
      setTimeout(
        () => this.recv({ t: "room", code: "KWBZ", seat: 0, peers: [] }),
        0,
      );
    }
    send() {}
    close() {}
    recv(m) {
      this.onmessage?.({ data: JSON.stringify(m) });
    }
  };
  net.server = (m) => net.ws.recv(m);
  net.from = (from, m) => net.ws.recv({ t: "g", m, from });
}

// ── What every scene works with: window.__g ─────────────────────────────────
async function kit() {
  const names = {
    flight: "flight",
    ai: "ai",
    weapons: "weapons",
    effects: "effects",
    world: "world",
    state: "state",
    util: "util",
    input: "input",
    msg: "msg",
    maps: "maps",
    cam: "camera",
    protocol: "net/protocol",
  };
  const g = (window.__g = {});
  for (const k in names)
    Object.assign(g, await import(`/scripts/${names[k]}.js`));
  const { V, Q, P, S } = g;
  const E = new V();
  g.V3 = (...a) => new V(...a);
  // A heading (0 = +x, the way to the enemy; + is left), a climb and a bank
  // to the right, in degrees.
  g.att = (head, climb = 0, bank = 0) => {
    const r = Math.PI / 180,
      q = new Q().setFromAxisAngle(g.AY, (head - 90) * r);
    g.rotLocal(q, g.AX, climb * r);
    g.rotLocal(q, g.AZ, -bank * r);
    return q;
  };
  g.fly = (o) => {
    const { q, pos, ...rest } = o;
    Object.assign(P, { grounded: false, speed: 64, thr: 0.85, ...rest });
    if (q) P.q.copy(q);
    if (pos) P.pos.set(...pos);
    P.vel.set(0, 0, -1).applyQuaternion(P.q).multiplyScalar(P.speed);
    P.obj.position.copy(P.pos);
    P.obj.quaternion.copy(P.q);
  };
  // `f` m ahead of the player, `r` right, `u` up.
  g.ahead = (f, r, u) => {
    const b = g.basis(P.q);
    return P.pos
      .clone()
      .addScaledVector(b.f, f)
      .addScaledVector(b.r, r)
      .addScaledVector(b.u, u);
  };
  g.foe = (i, pos, q, hp = 3) => {
    const e = g.enemies[i];
    Object.assign(e, {
      alive: true,
      hp,
      speed: 58,
      cd: 9,
      burst: 0,
      turn: 0.75,
    });
    e.pos.copy(pos);
    e.q.copy(q);
    e.up.set(0, 1, 0).applyQuaternion(q);
    e.obj.visible = true;
    return e;
  };
  // A flyer's smoke, as ai.js puffs it, along the way it came.
  g.smoke = (pos, q, n = 26, gap = 2.6) => {
    const back = E.set(0, 0, 1).applyQuaternion(q).clone();
    for (let k = n; k > 0; k--) {
      g.puff(
        pos.clone().addScaledVector(back, k * gap),
        0x555555,
        1,
        2,
        1,
        1.2,
        3,
      );
      g.parts.filter((p) => p.on).at(-1).t = k * 0.02;
    }
  };
  g.quiet = () => {
    g.tickMsg(99);
    S.spawnT = 1e9;
  };
  // Rounds from the player's guns, in the air on the way to `at`.
  g.burst = (at, n = 5, near = 7) => {
    const b = g.basis(P.q);
    for (let k = 0; k < n; k++)
      for (const side of [-1, 1]) {
        const from = P.pos.clone().addScaledVector(b.r, side * 1.2);
        const dir = at.clone().sub(from);
        const d = dir.length();
        dir.divideScalar(d);
        g.fire(
          from.addScaledVector(dir, near + (k * (d - near) * 0.85) / n),
          dir,
          1,
          "p",
        );
      }
  };
  // The last frame: no passing message. The radar and the cockpit's dials
  // are drawn ten times a second, so `place` puts the others where they
  // belong, a moment passes for the dials, it puts them back, and `last`
  // adds what would have moved on: rounds in the air, smoke.
  g.still = (place = () => {}, last = () => {}) => {
    place();
    g.settle(8);
    place();
    last();
    g.quiet();
    g.settle(1);
  };
  g.names = ["Ace", "Juno", "Pip", "Baron", "Mabel", "Otto"];
  // The organiser of a room with the rest of `names` in it.
  g.room = async (mode) => {
    const $ = (id) => document.getElementById(id);
    const tick = () => new Promise((r) => setTimeout(r, 30));
    $("bOnline").click();
    $("onHost").disabled = false;
    $("onName").value = g.names[0];
    $("onName").dispatchEvent(new Event("input"));
    $("onHost").click();
    await tick();
    const { PROTO } = await import("/scripts/net/protocol.js");
    g.names.slice(1).forEach((name, i) => {
      window.__net.server({ t: "peer", seat: i + 1 });
      window.__net.from(i + 1, {
        t: "hi",
        v: PROTO,
        h: "bcdef"[i].repeat(64),
        n: name,
      });
    });
    document.querySelector(`[data-gmode="${mode}"]`).click();
    await tick();
  };
  g.begin = (mode, map = "field") => {
    g.opt.map = map;
    window.__duel.startGame(mode);
    S.spawnT = 1e9;
    g.game.level = 4;
  };
  g.settle = (n = 45, each = null) => window.__step(n, each);
}

// ── The scenes ──────────────────────────────────────────────────────────────
const SCENES = {
  "01-dogfight": () => {
    const g = window.__g,
      { P, S } = g;
    g.begin("free");
    Object.assign(S, { score: 1150, kills: 7 });
    g.fly({
      // Westward: the sun is in the east, and lights what the camera sees.
      pos: [1980, 95, -150],
      q: g.att(172, -2),
      fuel: 71,
      ammo: 214,
      bombs: 4,
      dmg: 12,
    });
    g.settle(40);
    P.q.copy(g.att(172, -4, 24));
    const q = g.att(194, 10, -38);
    let p;
    g.still(
      () => {
        p = g.ahead(46, 9, 5);
        g.foe(0, p, q, 2);
        g.foe(1, g.ahead(105, -44, 17), g.att(15, -8, -30));
        g.foe(2, g.ahead(170, 62, 26), g.att(-20, -4, 20));
      },
      () => {
        g.smoke(p, q);
        g.burst(p);
      },
    );
  },

  // Over the blacked-out town: searchlights, flak, navigation lights.
  "02-night-raid": () => {
    const g = window.__g,
      { P, S } = g;
    g.begin("free", "night");
    Object.assign(S, { score: 900, kills: 4 });
    const at = {
      // Where the second searchlight's beam comes round to.
      pos: [1230, 105, -120],
      q: g.att(6, -2),
      fuel: 63,
      ammo: 176,
      bombs: 3,
    };
    // Long enough for a light to find the plane and the flak to open up.
    g.settle(500, () => g.fly({ ...at, dmg: 18 }));
    P.q.copy(g.att(6, -4, -14));
    g.settle(6);
    const q = g.att(30, 4, -25);
    let p;
    g.still(
      () => {
        p = g.ahead(52, 14, 7);
        g.foe(0, p, q);
        g.foe(1, g.ahead(120, -40, 30), g.att(190, -6, -20));
        P.dmg = 22;
      },
      () => g.burst(p),
    );
  },

  // Everyone for themselves, towing banners.
  "03-capture-the-flag": async () => {
    const g = window.__g,
      { P } = g;
    await g.room("ctf");
    document.getElementById("onStart").click();
    await new Promise((r) => setTimeout(r, 3600));
    g.settle(70 * 60);
    const base = { pos: [1650, 130, 0], q: g.att(180) };
    // Who tows what, how far from the player they end up, and their heading.
    const others = [
      { s: 1, f: 52, r: -1, u: 7, h: 38, b: -34, sc: 2, pl: 1 },
      { s: 2, f: 118, r: 52, u: 24, h: 98, b: -22, sc: 1, pl: 0 },
      { s: 3, f: 132, r: -72, u: 34, h: -62, b: 28, sc: 3, pl: 2 },
      { s: 4, f: 225, r: -48, u: 44, h: 74, b: -12, sc: 0, pl: 3 },
      { s: 5, f: 250, r: -110, u: 20, h: -100, b: 14, sc: 1, pl: 0 },
    ];
    window.__net.from(2, { t: "down", p: [0, -400, 0], by: 0, cap: 0 });
    window.__net.from(5, { t: "down", p: [0, -400, 0], by: 0, cap: 0 });
    window.__net.from(4, { t: "down", p: [0, -400, 0], by: 3, cap: 3 });
    window.__net.from(1, { t: "down", p: [0, -400, 0], by: 3, cap: 3 });
    window.__net.from(2, { t: "down", p: [0, -400, 0], by: 3, cap: 3 });
    window.__net.from(5, { t: "down", p: [0, -400, 0], by: 1, cap: 1 });
    window.__net.from(4, { t: "down", p: [0, -400, 0], by: 1, cap: 1 });
    window.__net.from(3, { t: "down", p: [0, -400, 0], by: 2, cap: 2 });
    window.__net.from(1, { t: "down", p: [0, -400, 0], by: 5, cap: 5 });
    // Everyone flies on rails for two seconds, so that the banners trail.
    const N = 120,
      speed = 60;
    g.settle(N, (i) => {
      const left = (N - 1 - i) / 60;
      g.fly({
        pos: [base.pos[0] + left * speed, base.pos[1], base.pos[2]],
        q: base.q,
        speed,
        fuel: 82,
        ammo: 187,
        dmg: 8,
      });
      for (const o of others) {
        const q = g.att(180 + o.h, 0, o.b),
          p = g
            .V3(base.pos[0] - o.f, base.pos[1] + o.u, base.pos[2] - o.r)
            // Drawn DELAY_MS in the past, so sent that much ahead.
            .addScaledVector(
              g.V3(0, 0, -1).applyQuaternion(q),
              speed * (0.11 - left),
            );
        window.__net.from(
          o.s,
          g.packState(
            {
              pos: p,
              q,
              speed,
              thr: 0.8,
              alive: true,
              grounded: false,
              dmg: 0,
              kind: o.pl,
              ghost: false,
            },
            { score: o.sc, kills: o.sc, lives: 99 },
          ),
        );
      }
    });
    P.q.copy(g.att(180, -2, -10));
    g.still();
  },

  // Side on, low over the town.
  "04-classic": (touch) => {
    const g = window.__g,
      { P, S } = g,
      // On a touch screen, further along: the building clear of the buttons.
      x = touch ? 1176 : 1160;
    g.begin("classic");
    Object.assign(S, { score: 650, kills: 3 });
    const pose = (th, x, y) => {
      Object.assign(P, { th, ph: 0, phT: 0 });
      g.fly({ pos: [x, y, 0], q: g.qSide(new g.Q(), th, 0) });
    };
    Object.assign(P, { fuel: 58, ammo: 166, bombs: 4, dmg: 15 });
    const hit = g.targets.find((t) => t.x === 1200);
    g.settle(60, () => pose(-0.32, x, 31));
    g.hurtTarget(hit, 99, g.V3(hit.x, 8, 0));
    Object.assign(S, { score: 850 });
    g.settle(20, () => pose(-0.32, x, 31));
    g.boom(g.V3(1206, 8, 0), true);
    g.settle(6, () => pose(-0.32, x, 31));
    P.bombCd = 0;
    g.dropBomb();
    const th = g.PI + 0.22;
    g.still(
      () => {
        pose(-0.32, x, 31);
        const e = g.foe(0, g.V3(x + 48, 49, 0), g.qSide(new g.Q(), th, g.PI));
        Object.assign(e, { th, ph: g.PI, phT: g.PI });
      },
      () => g.burst(g.V3(1200, 17, 0), touch ? 2 : 4),
    );
  },

  "05-cockpit": () => {
    const g = window.__g,
      { P, S } = g;
    g.begin("free");
    Object.assign(S, { score: 1350, kills: 9 });
    g.fly({
      pos: [2080, 120, 140],
      q: g.att(174, -2),
      fuel: 66,
      ammo: 198,
      bombs: 5,
      dmg: 6,
    });
    g.game.camZoom = 2;
    g.settle(30);
    P.q.copy(g.att(174, -3, 15));
    const q = g.att(202, 4, -38);
    let p;
    g.still(
      () => {
        p = g.ahead(40, 1.5, 2.6);
        g.foe(0, p, q, 2);
        g.foe(1, g.ahead(80, -22, 8), g.att(-10, -6, 26));
      },
      () => {
        g.smoke(p, q, 20);
        g.burst(p, 3, 18);
      },
    );
  },

  "06-sky-islands": () => {
    const g = window.__g,
      { P, S } = g;
    g.begin("free", "sky");
    Object.assign(S, { score: 500, kills: 3 });
    g.fly({
      pos: [600, 178, 150],
      q: g.att(12, 1),
      fuel: 77,
      ammo: 243,
      bombs: 6,
      dmg: 4,
    });
    g.settle(45);
    P.q.copy(g.att(14, 1, -18));
    let p;
    g.still(
      () => {
        p = g.ahead(58, 12, 9);
        g.foe(0, p, g.att(-30, 3, 30));
        g.foe(1, g.ahead(120, -50, 22), g.att(200, -5, -24));
      },
      () => g.burst(p),
    );
  },

  "07-lobby": async (touch) => {
    const g = window.__g;
    const { mergeGroup, groupId, playerHash } =
      await import("/scripts/scores.js");
    // The group's board: a match they have played before.
    const ids = [playerHash(), ..."bcdef"].map((h, i) =>
      i ? h.repeat(64) : h,
    );
    const match = (id, w, scores) => ({
      id,
      at: 1,
      m: "free",
      w,
      p: ids.map((h, i) => [h, g.names[i], scores[i], i % 3]),
    });
    mergeGroup(groupId(ids), ids, {
      dogfight: [match("m1", 0, [400, 200, 100, 300, 100, 0])],
    });
    await g.room("dogfight");
    const layout = document.getElementById("onLayout");
    layout.value = "3x2";
    layout.dispatchEvent(new Event("change"));
    document.querySelector('[data-lmap="canyon"]').click();
    document.activeElement?.blur?.();
    g.settle(120);
    // A phone shows part of the card: the code, the maps and the teams. The
    // 6.3" screen only just has room for them.
    if (touch && window.innerHeight < 520)
      document.getElementById("online").scrollTop =
        window.innerHeight < 420 ? 60 : 51;
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const vite = await createServer({
    configFile: path.join(SRC, "vite.config.mjs"),
    logLevel: "warn",
    server: { port: PORT, strictPort: true, host: "localhost", hmr: false },
  });
  await vite.listen();
  const url = `http://localhost:${PORT}/`;
  const wanted = (set, scene) =>
    ONLY.every((o) => !(o in SETS) && !(o in SCENES)) ||
    [Object.keys(SETS), Object.keys(SCENES)].every((all, i) => {
      const named = ONLY.filter((o) => all.includes(o));
      return !named.length || named.includes(i ? scene : set);
    });
  let made = 0;

  for (const [set, d] of Object.entries(SETS))
    for (const [scene, stage] of Object.entries(SCENES)) {
      if (!wanted(set, scene)) continue;
      const win = new BrowserWindow({
        show: false,
        width: d.w,
        height: d.h,
        webPreferences: {
          partition: `shots-${set}-${scene}`, // in memory: a fresh player
          backgroundThrottling: false,
          sandbox: true,
        },
      });
      // A window with no page yet has nothing for the debugger to talk to.
      await win.loadURL("about:blank");
      const errors = [];
      const dbg = win.webContents.debugger;
      dbg.attach("1.3");
      dbg.on("message", (_e, method, p) => {
        if (method === "Runtime.exceptionThrown")
          errors.push(
            p.exceptionDetails.exception?.description ??
              p.exceptionDetails.text,
          );
      });
      const send = (m, p = {}) => dbg.sendCommand(m, p);
      await send("Page.enable");
      await send("Runtime.enable");
      await send("Emulation.setDeviceMetricsOverride", {
        width: d.w,
        height: d.h,
        deviceScaleFactor: d.scale,
        mobile: d.touch,
      });
      await send("Emulation.setTouchEmulationEnabled", {
        enabled: d.touch,
        maxTouchPoints: d.touch ? 5 : 1,
      });
      await send("Emulation.setSafeAreaInsetsOverride", { insets: d.safe });
      await send("Emulation.setScrollbarsHidden", { hidden: true });
      await send("Page.addScriptToEvaluateOnNewDocument", {
        source: `(${prelude})(${d.touch})`,
      });
      const run = (fn, ...a) =>
        win.webContents.executeJavaScript(
          `(${fn})(${a.map((x) => JSON.stringify(x)).join(",")})`,
        );
      await win.loadURL(url);
      for (let i = 0; i < 100 && !(await run(() => !!window.__duel)); i++)
        await sleep(100);
      await run(kit);
      await run(stage, d.touch);
      // CSS transitions run on the real clock.
      await sleep(700);
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      const file = path.join(OUT, set, `${scene}.png`);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(data, "base64"));
      finish(file, d.w * d.scale, d.h * d.scale);
      win.destroy();
      if (errors.length)
        throw new Error(`${set}/${scene}: ${errors.join("\n  ")}`);
      console.log(`  ${path.relative(process.cwd(), file)}`);
      made++;
    }
  await vite.close();
  console.log(`${made} screenshots in ${OUT}`);
}

// App Store Connect refuses an alpha channel, and any size but its own.
function finish(file, w, h) {
  const info = () =>
    execFileSync(
      "sips",
      ["-g", "pixelWidth", "-g", "pixelHeight", "-g", "hasAlpha", file],
      { encoding: "utf8" },
    );
  if (/hasAlpha: yes/.test(info())) {
    const bmp = file.replace(/\.png$/, ".tmp.bmp");
    execFileSync("sips", ["-s", "format", "bmp", file, "--out", bmp]);
    execFileSync("sips", ["-s", "format", "png", bmp, "--out", file]);
    rmSync(bmp);
  }
  const text = info(),
    num = (re) => Number(text.match(re)[1]);
  if (/hasAlpha: yes/.test(text)) throw new Error(`${file} still has alpha`);
  if (num(/pixelWidth: (\d+)/) !== w || num(/pixelHeight: (\d+)/) !== h)
    throw new Error(`${file} is not ${w}×${h}:\n${text}`);
}

// Each shot closes its window; that is no reason to quit.
app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  try {
    await main();
    app.exit(0);
  } catch (err) {
    console.error("store-shots failed:", err);
    app.exit(1);
  }
});
