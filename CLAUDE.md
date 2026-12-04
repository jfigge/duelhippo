# Duel Hippo: notes for Claude

## What this is
A three.js biplane game. One web codebase (`src/web`) is bundled by Vite into
`src/www`, and three shells run that bundle:

- Electron (`src/app`)
- the browser
- iOS through Capacitor (`src/ios`)

Every entry point is in the Makefile:

- `make debug`, `make web` and `make ios` run the game.
- `make test`, `make lint` and `make fmt-check` are the checks.

## features/ belongs to the user
`features/` holds the requirements and `features/prototype/`, the playable
prototype this game was ported from. Never edit anything there.

The prototype is the reference implementation. `src/web/scripts/tests/harness.js`
loads it (three.js r128 as a global), with the deliberate fixes listed in
its `PROTO_FIXES` applied to the source text, and runs it next to the port.

## The invariant: gameplay matches the prototype
Until the requirements say otherwise, behaviour and numbers stay identical to
`features/prototype/src/game.js`. The equivalence suites
(`src/web/scripts/tests/equivalence-*.test.js`) enforce this frame by frame
with a seeded `Math.random`. If you change gameplay deliberately, the suite
will fail. Say so, and agree with the user how to re-baseline it. Do not
loosen the tolerance to make it pass.

The port adds these things the prototype lacks. Apart from the enemy-turn
fix, which the suites' copy of the prototype gets too, and the difficulty
(whose level 4 is the prototype's, and which the suites fly), none of them
changes keyboard gameplay at full speed, which is what the equivalence
suites run:

- **Game speed.** `opt.speed` scales `dt` in `frame()`, after the 50 ms cap.
  The HUD and title screen keep real time. It is tested in
  `speed-and-pause.test.js`.
- **Pause on hide.** A full-screen transition hides the page for about
  half a second on macOS. If the game started the transition (`toggleFull`),
  the hide is ignored. If something else started it, the pause is taken back
  when the page is visible again within `FULLSCREEN_BLINK_MS`.
- **Auto-level.** Once the touch stick has been steering (`touch.flying`)
  and is let go, `updPlayer` eases the plane back to straight and level
  flight at the `LEVEL` rates in `constants.js`. Any steering key hands
  control back to the keyboard and turns it off. It is never on in keyboard
  play: `isTouch` is no guide, since touch-screen laptops and jsdom both
  report it. It is tested in `auto-level.test.js`.
- **Team games** (`scripts/net/`, `remote.js`, `src/server/`): up to nine
  players, hostless, all Free flight. Every hook in the simulation modules is
  guarded by `net.on` from `net/bus.js`. When it is false, which is every
  one-player game, the code paths and the order of `Math.random` calls are
  the prototype's. Keep it that way: a new hook goes behind the guard, and
  must not add or reorder random draws on the one-player path.
  - **Mesh.** Every pair connects directly (`net/link.js`), with a per-pair
    server relay as the fallback. The lobby's organiser is whoever has been
    in the room longest (the server lists peers in arrival order); it owns
    the setup (layout, mode, map, friendly fire, roster) and nothing else.
    "Sure" messages carry a running number and are resent over the relay if
    a direct channel dies; fast ones older than the last are dropped.
  - **Authority.** Each machine flies its own plane and decides when that
    plane is hit or has crashed (the victim names the shooter's seat). The
    bomber's machine decides building hits, sent as damage amounts so they
    add up. In Endless enemies each machine flies the flyer at its seat.
  - **Ending.** Every machine sees the end coming from the same events
    (outs, leaves, flags), then settles the result from everyone's `fin`
    (score, out, flags seen fall), so two machines can't name different
    winners. Losing your own connection ends the match with no result.
  - **What travels.** Other machines re-fire shots and bombs only for show.
    The message list is in `net/protocol.js`.
  - **Capture the Flag** (`net/ctf.js`, `banner.js`): every player alone
    (the `9x1` layout, a ninth `TEAM` colour), planes without end. The
    victim's machine decides captures, by banner contact or by its per-flight
    damage tally, and names the taker as `cap` in its `down`. Banners are
    drawn from each plane's flown path; nothing about them travels. The
    timer is real time from the "go"; a fin from anyone ends it everywhere.
  - **Quick chat** (`chat.js`, `QUICK_CHAT` in `constants.js`): in a match
    only, Q or the chat button opens a row of eight preset lines; only a
    line's number travels (`qc`), never text, so there is no user content
    to moderate. A build-time switch, `QUICK_CHAT` (Makefile, and the repo's
    Actions variable in `ci.yml`/`release.yml`, read by `net/config.js`
    `quickChat`), leaves it out when 0; unset, it is in. Not a user setting.
  - **Tests.** `net-dogfight`, `net-raid`, `net-ctf` and `net-endless` play
    matches against scripted players (`tests/fake-server.js`), `banner`
    covers the banners, and `server/tests` covers the room rules.
- **Plane types** (`PLANES` in `constants.js`, `missiles.js`): four planes,
  picked with 1–4 while stopped on the home runway (`pickPlane`). The Kite,
  index 0 and the default, is the prototype's plane, its numbers the
  prototype's literals. The others' traits (torque, snap stalls and spins,
  tighter landings, homing missiles) run only behind a field the Kite has as
  zero or null. Keep it that way: a Kite game must stay the prototype's.
  Tested in `planes`, `spin` and `missiles`.
- **Maps** (`maps.js`, `maps/*.js`). The Countryside is the prototype's
  world and the default; Classic and the obstacle course always use it.
  The other nine are built on first use from their own seeded generator,
  never `Math.random`, and plug into `land` in `world.js`: towers, decks,
  mountains and floating islands count as ground in `groundY(x, z, y)` (y
  is the height asked about, for overhangs), so everything that meets the
  ground meets them. `land.tick` (weather, flak, moving targets) runs last
  in `update()`; `land.power` scales thrust. Storm and Night raid reuse the
  Countryside's own world (`country: true`). While the
  Countryside is up every `land` hook is null (or 1, or the prototype's
  value), so `HOME`, `EB` and the scene are the prototype's. A team game's
  map is the organiser's (`setup.map`). Maps are earned by the best
  one-player score (`UNLOCK` in `constants.js`, `mapOpen` in `state.js`),
  on the title and for an organiser alike, in `MAPS` key order (the Sea,
  Storm, Night raid and Canyon last); reordering `MAPS` means bumping
  `PROTO`. Tested in `maps.test.js` and `maps-unlock.test.js`.
- **Weather** (`weather.js`, `WEATHERS` in `constants.js`): T steps
  sunny, foggy, stormy, snowy, remembered in `opt.weather`. `look()` in
  `maps.js` passes each map's sky through `weathered()`; stormy brings the
  Storm's own rain, gusts and lightning (`storm()` in `maps/storm.js`, no
  gusts in Classic), snowy `maps/snow.js`. Sunny changes nothing and plugs
  nothing into `land.tick`. The Storm and the Sea keep their own
  (`FIXED_WEATHER`). In a team game the organiser picks (`setup.weather`)
  and T does nothing. Tested in `weather.test.js`.
- **Cockpit view** (`cockpit.js`): C's third view in Free flight
  (`stepCam` in `camera.js`). The eye sits at each plane's seat
  (`LAYOUTS`), the plane visible, and a dashboard per plane type (radar,
  fuel, rounds, the throttle, an arrow to `nearestFoe()`) is drawn by
  `game.js` in a second pass after `clearDepth()`. Tested in
  `cockpit.test.js`.
- **Repair in flight** (`repair.js`, `REPAIR` in `constants.js`): F, once
  a flight, on a plane hurt short of 100: a quick countdown, then number
  keys, 1.75 s each. Meanwhile no plane's fire hurts it and the flyers
  hold theirs (`repairing()` in `ai.js`, `weapons.js`, `missiles.js`);
  ground flak still does. On a touch screen the FIX button (shown only
  while `canRepair()`) starts a run of moves of the phone instead, 3 s
  each: shakes up and down, back and forth, side to side, or a turn
  (`motion.js` reads `devicemotion`; iOS asks permission from the tap). Its
  numbers and moves come from `crypto`, never `Math.random`. Fullscreen
  moved from F to G. Tested in `repair.test.js`, `repair-phone.test.js`
  and `motion.test.js`.
- **Tilt steering** (`opt.tilt`, `TILT` in `constants.js`; `makeTilt` in
  `motion.js`): on a touch screen, Settings or the pause menu swaps the
  stick for tilting the phone, held landscape. It reads `deviceorientation`
  (its angles agree across iOS and Android) and writes the stick's own
  `touch.pitch`/`roll`, so inverting and auto-level work as for the stick.
  Level pitch is the angle held as the flight goes live (start, resume);
  roll is the screen's tilt from level. A repair by phone zeroes it. iOS
  asks permission from the switch's tap, and from the first tap of a
  session that starts with it on. Off by default, so keyboard play is
  untouched. Tested in `tilt.test.js` and `tilt-steer.test.js`.
- **Night raid nav lights** (`NAV`, `navOn` in `world.js`): red to port,
  green to starboard on every plane, sharing two materials that only the
  Night raid shows. Shared, so `dispose` and `ghostly` leave them be.
- **Canyon flak** does 0.4 of a round's damage (`hurt` through `flakAt`
  and `fire`; 1 everywhere else).
- **Obstacle course** (`course.js`). Thirty rings over the Countryside, laid
  out from a seeded generator, flown in order against the clock, at three
  levels (each its own course, the rings closer and the turns tighter),
  each opened by finishing the one before. A level's time limit is twice a
  perfect run (straight ring to ring at the Kite's top speed). No enemies, no
  town, fuel kept full. Its scores go to its own table in localStorage,
  never to the best score that opens maps. Tested in `course.test.js`.
- **Enemy turns** (Free flight). In the prototype the flyers never turned:
  `des` in `updEnemy` aliased `tv`, which the turn overwrote with the
  flyer's own heading. The port gives `des` its own vector, and the
  harness makes the same one-line fix to the prototype's source as it
  loads it (`PROTO_FIXES` in `tests/harness.js`; `features/` is never
  edited), so the equivalence suites still compare frame by frame. A
  second fix there turns a flyer level towards a target behind it: the
  shortest turn passed near straight down, and the ±0.7 pitch clamp held
  it in a steep dive. Any future deliberate fix to the prototype's
  behaviour goes there too.
- **Difficulty** (`DIFFICULTY` in `constants.js`, `level()` in
  `state.js`): 1 to 5, how hard the enemy flies and shoots. Level 4 is
  the prototype's literals exactly (each factor 1, so the arithmetic is
  unchanged); below it the flyers turn slower, fire nearer and wilder,
  rest longer, lead less and are fewer, and flak scatters wider and rests
  longer (`flakPace` in the maps kit); 5 is harder. A new player starts on
  `DEFAULT_LEVEL` (2), chosen on Settings or the pause menu and kept in
  `opt.difficulty`; in a team game the organiser's (`setup.difficulty`)
  sets `game.level`. `loadPort` boots every port test on level 4 unless
  asked otherwise, so the equivalence suites compare against the
  prototype. Tested in `difficulty.test.js`.
- **Aim down the sights** (`ADS` in `constants.js`; `aiming()` in
  `flight.js`): Shift or Caps Lock in Free flight. Off, its factors are 1
  and the view is untouched. Tested in `sights.test.js`.
- **Flight assist** (`opt.assist`, `ASSIST` in `constants.js`; `assist()` in
  `flight.js`): a player setting, never the room's. In Free flight the
  arrow keys move a virtual stick that asks for a bank angle, built up while
  held and eased back to wings level when let go, at one rate. Never while
  aiming, on the touch stick, spinning or shot down. Off by default, and
  off the code path is skipped, so keyboard play stays the prototype's.
  Tested in `assist.test.js`.
- **Enemy rounds.** These are drawn pointing the way they fly. In the
  prototype, `fire()` aliased `tv` and aimed the mesh wrongly; only the
  drawing changed.

Rules that follow from this:

- **Shared scratch objects.** `tv`, `tv2`, `tq` and `tm` in `util.js` are one
  shared set, as they were in the prototype. Some call sites rely on the
  aliasing.
- **Statement order.** The order of steps in `update()` and `frame()` in
  `game.js` is the prototype's. Keep it.
- **Import order.** World construction draws on `Math.random` in a fixed
  order. Keep `world.js` free of top-level imports from the game modules so it
  still evaluates first.
- **Camera.** The camera is always perspective. DESIGN.md rules out
  orthographic.
- **r128 look.** Colour management is off, output is linear, and light
  intensities are multiplied by π. `scene.js` explains why.

## Layout and modules
`src/web/scripts/` contains these modules:

- `world`: terrain, airfields, town, hippos
- `maps`: switching between maps, the City and the Sea, and the kit the
  others (`maps/*.js`, one module each) are built with
- `course`: the obstacle course
- `flight`: the player
- `ai`: the enemies
- `weapons`: guns and bombs
- `missiles`: the missile lock, launch and flight
- `audio`
- `hud`
- `msg`: message banner
- `input`
- `camera`
- `effects`
- `scene`
- `state`
- `constants`
- `util`
- `remote`: the other players' planes, drawn from their updates
- `banner`: Capture the Flag's towed banners and minis, and flying into one
- `chat`: quick chat's row of lines, and the others' over their planes
- `scores`: the player's id, initials and match name; the one-player board's
  client; the team-game group boards and their merge
- `scoreboard`: the scoreboards on screen
- `sha256`: a synchronous SHA-256 (Web Crypto's is async, and missing
  outside secure contexts)
- `net/`: team games — `bus` (shared state, imports nothing), `link` (the
  mesh), `lobby`, `match`, `protocol`, `teams` (layouts, colours, airfield
  ring; pure), `ctf` (Capture the Flag's rules and tally; pure), `config`
- `game`: flow, update and boot
- `main`: the browser entry point
- `cockpit`: the cockpit view's dashboards
- `weather`: what each weather does to a map
- `repair`: fixing the plane in flight
- `motion`: the phone's shakes and turns, for a repair by phone
- `about`: the About card, after Rest Hippo's and Chip Hippo's; the title's
  About button and the desktop menu open it, and it pauses a game under it.
  The sponsor link is left off on iOS and in the Mac App Store build
  (App Store Guideline 3.1.1)
- `updates`: the desktop app's update notes and its Updates button; bound
  from `main.js`, never `game.js`, and inert without the preload's bridge
  or in a store build (`duelhippo.store`)
- `platform`: shell detection

The simulation modules post messages through `msg.js`, not `hud.js`. This
keeps the import graph shallow. `input.js` drives the game through handlers
passed to `bindInput()`, so it imports nothing it controls.

- Only `game.js` (`boot`) and `main.js` touch the renderer. Everything else
  runs headless under Node with jsdom.
- Shell differences belong in `platform.js`, `src/app/` and `src/ios/`, never
  in game code.
- `src/app/main.js` serves `www/` over `app://duelhippo/`, not `file://`.
- The preload exposes `window.duelhippo` and nothing else.

## Icons, releases and the website
- **Icons.** `src/icons/duelhippo.svg` is the drawing of record. Every icon is
  rasterised from it by `make icons`: Mac, Windows, Linux, the iOS app icon,
  the launch screen and the favicons. Never hand-edit the PNGs.
  - hippoherd's `scripts/make-marks.mjs` copies the motif character for
    character, so a change here has to be copied there too.
  - The colour `#279B2B` also appears in hippoherd's `content/hippos.mjs`.
- **Releases.** Pushing a tag `v<version>` that matches `src/package.json`
  runs `.github/workflows/release.yml`. It builds the desktop installers,
  publishes the GitHub Release, and pushes the web build to hippoherd. Each
  of those is gated on its own secrets and variables.
  - `make release VERSION=x.y.z` is how a release is cut: it checks, asks,
    tests, bumps, tags, pushes and watches. Tag by hand only to retry one.
  - `CHANGELOG.md` is one line per change, nothing more: add the line under
    `## Unreleased` in the commit's own PR. `make release` turns Unreleased
    into the version's section (`scripts/changelog.sh`, copied from
    hippoherd), and hippoherd.com's Duel Hippo page shows it.
  - The released products are the desktop apps (macOS, Windows, Linux), the
    web version, and on the App Store the iPhone app and the Mac app.
  - The App Store builds are made by hand after the tag, as
    `STORE-PUBLISHING.md` sets out: `ios-upload` and `ios-submit`
    (`tools/asc-submit.mjs`) for the iPhone, `mas` and `mas-upload` for the
    Mac. One App Store Connect record, `com.duelhippo.app`, holds both;
    `store/listing.md` has its text. Store builds bake in `STORE_NET_URL`
    when `NET_URL` is empty.
    Mention either on the website only once it is live in the store.
  - **Mac App Store build** (`build.mas`, `src/packaging/`). The same
    Electron app, sandboxed: `network.client` is its only entitlement beyond
    the sandbox and the JIT, kept so by `app/tests/packaging.test.js`. It
    differs only at run time, through `process.mas`: no updater, no Check for
    Updates…, no sponsor link (`duelhippo.store` from the preload). The
    provisioning profiles are git-ignored; without them `make mas` skips.
  - Keep the installer names in a form hippoherd's `classify()` understands.
    That is why the NSIS installer's name contains "Setup": without it,
    hippoherd reads the `.exe` as a portable build.
  - A workflow-dispatch run must never publish anything.
  - Run `actionlint` on workflow changes. A YAML parser alone missed a
    duplicated `on:` once, and GitHub rejected the whole file.
- **Auto-update** (desktop only). `src/app/updater.js` wraps
  electron-updater, as in Rest Hippo and Volt Hippo. It reads the feed that
  each GitHub Release carries (`latest*.yml`, the `.blockmap`s, and the
  macOS `.zip`, which the updater installs there), so release.yml must keep
  uploading them. A downloaded update installs when the game quits, or when
  the player clicks Restart; it never restarts by itself. The automatic
  check is off until the player turns it on from the title screen, and Help ▸
  Check for Updates… always works. While the version is 0.x, releases are
  pre-releases, so the updater follows pre-releases (`prereleaseAllowed`);
  from 1.0 it takes stable releases only. On macOS, updates need the signed
  build. Tested in `app/tests/updater.test.js` and `updates.test.js`.
- **The website.** `make site` copies `src/www` into
  `../hippoherd/website/duelhippo/`. It leaves `about/` alone, because
  hippoherd generates that page.

## The match server
`src/server/` is a Cloudflare Worker with its own `package.json`, because
wrangler is large and the game builds don't need it.
- `room.js` holds the rules and is tested under Node.
- `board.js` holds the one-player scoreboard's rules and SQL. The `Board`
  Durable Object (one, named "solo") runs it on its SQLite storage; the tests
  run it on `node:sqlite`. It is the only thing the server stores.
- Player ids are secrets of a sort: the server never returns them, and the
  team-game protocol carries only their hashes.
- Rooms seat up to nine. The server reads only a message's envelope: `sig`
  goes to one seat, `g` fans out to the seats named (or all others).
- `worker.js` wires those rules to a Durable Object that uses the WebSocket
  Hibernation API, which keeps it on the free plan.
- The server never reads game messages; it forwards them.
- Keep the protocol version (`PROTO` in `net/protocol.js`) in step. Bump it
  whenever messages change shape, so that mismatched builds refuse to play
  rather than misbehave.

## Scoreboards and the one-player path
`scores.js` must never call `Math.random`: ids and match ids come from
`crypto`, so a one-player game's random draws stay the prototype's. The
one-player hooks (`soloOver` on game over, a quiet `flushSolo` at boot) do
nothing to the simulation.

## Conventions
- **License header.** Every first-party JS, MJS and CSS file under `src/app`,
  `src/web` and `src/tools` starts with the GPL header. `make test` checks it
  and `make license-headers` stamps it.
- **Formatting.** ESLint flat config, plus Prettier at its defaults. Run both
  from `src/`.
- **Comments.** Explain why, not what. Credit numbers to DESIGN.md rather than
  re-deriving them.
- **Tests.** Use `node --test`. Electron tests go in `src/app/tests`
  (CommonJS). Game tests go in `src/web/scripts/tests` (ESM).
