# Publishing Duel Hippo on the App Store

This runbook takes Duel Hippo onto the App Store: the iPhone (and iPad) app,
and the Mac app on the Mac App Store. Both are listed under **Games**, which is
also what puts Duel Hippo in Apple's Games app on iOS 26 and macOS 26. No
further work is needed for that. Game Center isn't used.

You need a paid Apple Developer Program membership (team `2C564TQ2FY`) and a
Mac with Xcode. None of this is required for the DMG, Windows, Linux or web
releases, which `make release` ships as before.

## How the pieces fit

| Store | Built by | Uploaded by | Submitted by |
| --- | --- | --- | --- |
| iPhone and iPad | `make ios-archive` (Capacitor, Xcode) | `make ios-upload` | `make ios-submit`, or the web console |
| Mac App Store | `make mas` (Electron, `build.mas`) | `make mas-upload`, or Transporter | the web console |

There is **one App Store Connect record**, bundle ID `com.duelhippo.app`, with
two platforms, iOS and macOS. Because the bundle ID is shared, getting it on
one platform covers the other ("universal purchase").

The Mac App Store app runs the same code as the DMG. Electron sets
`process.mas` in a store build, and that one flag switches off three things:

- the auto-updater (`app/updater.js`), because the App Store does the updating
- Help ▸ Check for Updates… (`app/main.js`) and the title's Updates button
  (`web/scripts/updates.js`)
- the sponsor link in About (`web/scripts/about.js`). Guideline 3.1.1 bars links
  to payment outside the app, and the iPhone app leaves it off for the same
  reason.

## 1. One-time setup in Apple's portals

1. **Agreements.** In [App Store Connect](https://appstoreconnect.apple.com) ▸
   Business, accept the current agreements. For a free app that's enough. To
   charge, you also need the Paid Apps agreement, tax forms and banking.
2. **App ID.** In [developer.apple.com](https://developer.apple.com/account) ▸
   Certificates, Identifiers & Profiles ▸ Identifiers, check that
   `com.duelhippo.app` is listed. Xcode's automatic signing will have made it
   if you've run `make ios` on a phone. If it's missing, add it as an App ID
   with that explicit bundle ID. One App ID serves iOS and macOS.
3. **API key**, for the `make` targets:
   - In App Store Connect ▸ Users and Access ▸ Integrations ▸ App Store Connect
     API, create a team key with the **App Manager** role.
   - Download `AuthKey_<KEYID>.p8`. Apple lets you download it only once, so
     keep it safe and never commit it. `*.p8` is git-ignored.
   - Put these in `release.env` (or the shared one that `RELEASE_ENV` points
     at):

     ```sh
     APPLE_API_KEY=/path/to/AuthKey_<KEYID>.p8
     APPLE_API_KEY_ID=<KEYID>
     APPLE_API_ISSUER=<the issuer id shown above the keys>
     ```

     Keep the file's name as Apple gave it: `make mas-upload` finds the key by
     that name.

   The herd already has one: Chip Hippo's and ViewHippo's key,
   `~/.appstoreconnect/private_keys/AuthKey_X3M2YK7357.p8`. With no
   `release.env`, `make mas-upload` and `make ios-submit` use it
   (`ASC_KEY_ID`, `ASC_ISSUER_ID` in the Makefile), so this step is done.
4. **The app record.** In App Store Connect ▸ Apps ▸ **+** ▸ New App, choose:
   - Platforms **iOS** and **macOS**
   - Name **Duel Hippo**. The name must be free in the store; if it's taken,
     add a subtitle-style suffix.
   - Primary language English, bundle ID `com.duelhippo.app`, and any SKU (for
     example `duelhippo`)

   If an iOS record already exists, open it and add macOS from the **+** next to
   the platform list in the sidebar.
5. **App Information** (shared by both platforms):
   - **Category:** primary **Games**, with game subcategories **Action** and
     **Simulation**.
   - **Age rating:** answer the questionnaire as the game really is. Planes shoot
     each other down, so answer the cartoon or fantasy violence question to
     match. Players see each other's three-letter initials and match names on
     scoreboards and in team games, so answer the user-generated content
     questions with that in mind. Team games have quick chat, but only eight
     preset lines built into the app: no typed text, no voice. There's no web
     browsing.
   - **Privacy Policy URL:** `https://hippoherd.com/duelhippo/privacy.html`.
   - **Content rights:** the game contains no third-party content.
6. **App Privacy.** Answer from
   [privacy.html](https://hippoherd.com/duelhippo/privacy.html), which is the
   policy of record:
   - **Identifiers ▸ User ID.** The random player id, used for App
     Functionality. It isn't linked to the player's identity and isn't used for
     tracking.
   - **User Content ▸ Gameplay Content.** The initials, match names and scores
     the scoreboards keep, used for App Functionality. Not linked to identity
     and not used for tracking.
   - Nothing else: no accounts, ads, analytics or tracking.
7. **Pricing and Availability:** Free (or your price), in all territories.

Export compliance is already answered: both builds carry
`ITSAppUsesNonExemptEncryption = false`. The game uses only HTTPS, WSS and
WebRTC's standard encryption, which is exempt.

## 2. The iPhone app

1. **Store listing.** On the iOS version page (`1.0.0`). Every field's text,
   checked against its length limit, is in
   [`store/listing.md`](store/listing.md): copy it from there.
   - **Screenshots.** Landscape, since the game is landscape only. Each slot
     refuses any size but its own. Drag them in, in order:
     - iPhone 6.9": `store/screenshots/iphone-6.9/` (2868×1320)
     - iPhone 6.1" or 6.3": `store/screenshots/iphone-6.3/` (2622×1206)
     - iPad 13": `store/screenshots/ipad-13/` (2752×2064), required because
       the app runs on iPad too (`TARGETED_DEVICE_FAMILY = 1,2`)

     To retake them after the game's look changes:

     ```sh
     make store-shots                  # or SHOTS="--only ipad-13,04-classic"
     ```

     `src/tools/store-shots.mjs` stages each scene in the real game, at the
     device's screen size and safe areas, so they come out the same each time.

   - **Promotional text, description and keywords**, from the listing.
   - **Support URL** (`https://hippoherd.com/duelhippo/about/`) and copyright
     (`2026 Jason Figge`).
   - **App Review Information.** Your contact details, **Sign-in required:
     No**, and the listing's iOS note for the reviewer.
2. **Upload a build:**

   ```sh
   make ios-upload
   ```

   This syncs the web bundle, archives with automatic signing, and uploads. It
   prints the version and build number, for example `1.0.0 (263311402)`.
   Like every store build, it bakes in the match server: `NET_URL`, or
   `STORE_NET_URL` (the deployed server) when `NET_URL` is empty, so a store
   build never ships with team games switched off.
   Signing comes from your Xcode account, or from the API key in
   `release.env`.
3. **Wait for processing.** Apple processes the build, usually in 5 to 30
   minutes, and emails when it's done. Optionally, install it from TestFlight
   (internal testers need no review) and play a flight on a real phone.
4. **Submit:**

   ```sh
   make ios-submit BUILD_NUMBER_SUBMIT=263311402
   ```

   `tools/asc-submit.mjs` waits for processing, attaches the build to the iOS
   version and submits it. If something in the listing is missing, it prints
   Apple's own list. Fill those in and run it again. In the web console,
   choosing the build and **Add for Review** does the same.

## 3. The Mac app

### Certificates, once

The Mac App Store needs two certificates that the DMG's **Developer ID
Application** certificate can't stand in for. All three can live in the same
keychain.

The easiest route is Xcode ▸ Settings ▸ Accounts ▸ (your team) ▸ Manage
Certificates ▸ **+**. Make:

- **Apple Distribution**, which signs the `.app`.
- **Mac Installer Distribution**, which signs the `.pkg`. In the keychain it
  shows as *3rd Party Mac Developer Installer: Jason Figge (2C564TQ2FY)*.
- **Apple Development**, which `make mas-dev` uses.

Check that they're there:

```sh
security find-identity -v | grep -E "Apple Distribution|3rd Party Mac Developer Installer|Apple Development"
```

### Provisioning profiles, once (and again whenever a certificate changes)

A profile embeds the certificate it authorises. Re-issue a certificate and
the old profile names a dead one: the build still succeeds, then fails App
Store validation (or, for mas-dev, is killed at launch). So regenerate the
profiles whenever a certificate changes.

1. In developer.apple.com ▸ Profiles ▸ **+** ▸ Distribution ▸ **Mac App Store
   Connect**, pick App ID `com.duelhippo.app` and the Apple Distribution
   certificate. Download it and save it as
   **`src/packaging/embedded.provisionprofile`**.
2. Register this Mac for development:
   - Find its Provisioning UDID in System Information ▸ Hardware ▸ Provisioning
     UDID.
   - Add it in developer.apple.com ▸ Devices ▸ **+**, platform macOS.
3. In Profiles ▸ **+** ▸ Development ▸ **macOS App Development**, pick
   `com.duelhippo.app`, the Apple Development certificate and this Mac. Save the
   profile as **`src/packaging/development.provisionprofile`**.

Both files are git-ignored (`*.provisionprofile`). Without them, `make mas`
and `make mas-dev` print a message and do nothing.

### Test the sandbox first

```sh
make mas-dev
open "dist/mas-dev-arm64/Duel Hippo.app"     # the folder's name follows this Mac's arch
```

The sandbox is the one real difference from the DMG, and this build is the
only place to see what it refuses. Check each of these:

- A solo game takes off and plays, with sound, and fullscreen (G) works.
- The one-player scoreboard loads on the title screen. This proves the
  `network.client` entitlement.
- A team game against a browser on hippoherd.com joins and flies.
  - If the lobby works but the players never connect directly, WebRTC needs
    `com.apple.security.network.server` too. Add it to
    `src/packaging/entitlements.mas.plist` and to
    `src/app/tests/packaging.test.js`. Until then, play falls back to the
    server relay.
- Quit and relaunch: the best score and settings are still there.
- About shows no sponsor link. The title shows no Updates button, and the Help
  menu has no Check for Updates….

### Build, check and upload

```sh
make mas
```

This writes `dist/mas-universal/Duel Hippo-<version>-universal.pkg`, signed,
with build number `BUILD_NUMBER` (yyDDDHHMM, as the iPhone build uses). Check
it before uploading:

```sh
APP="dist/mas-universal/Duel Hippo.app"
codesign -dvvv "$APP" 2>&1 | grep -E "Authority=Apple Distribution|TeamIdentifier=2C564TQ2FY"
codesign -d --entitlements - --xml "$APP"     # see below
lipo -archs "$APP/Contents/MacOS/Duel Hippo"  # x86_64 arm64
pkgutil --check-signature dist/mas-universal/*.pkg
```

The entitlements are ours (`app-sandbox`, `cs.allow-jit`, `network.client`)
plus three that the signing step adds from the profile:
`com.apple.application-identifier`, `com.apple.developer.team-identifier`
and an `application-groups` entry, `2C564TQ2FY.com.duelhippo.app`. Electron
needs that last one under the sandbox. All three are expected.

`pkgutil` may describe the installer certificate as "issued by Apple
(Development)". That's a quirk of the Mac Installer Distribution certificate,
not a wrong certificate.

Then upload:

```sh
make mas-upload
```

You can also drag the `.pkg` into Apple's **Transporter** app, which is free on
the Mac App Store.

### Store listing and submit

On the **macOS** version page (the same version number as `src/package.json`):

1. **Screenshots** at 16:10: the seven in `store/screenshots/mac/`
   (2880×1800), in order. `make store-shots` retakes them.
2. **Description, keywords and the reviewer note.** The same as the iOS page's,
   from [`store/listing.md`](store/listing.md), with its macOS reviewer note,
   which gives the keyboard controls.
3. Once processing is done, choose the build under **Build**, then **Add for
   Review** ▸ **Submit**.

## 4. After approval

- Choose **Manually release** or **Automatically release** on each version
  page. Once a version is live, Duel Hippo appears in the Games app.
- Only once each app is live, add its App Store badge to hippoherd.com's
  Duel Hippo page. CLAUDE.md asks for that order.
- **Every later release:**
  1. `make release VERSION=x.y.z`, which handles the desktop and web as before.
  2. Create version `x.y.z` on the iOS and macOS pages. `make ios-submit`
     creates the iOS one itself.
  3. `make ios-upload`, then `make ios-submit BUILD_NUMBER_SUBMIT=…`.
  4. `make mas`, then `make mas-upload`, then submit the macOS version.

  A store version's number must match `src/package.json`. Build numbers take
  care of themselves.

## Things to know

- **GPL and the App Store.** The App Store's terms are widely held to conflict
  with the GPL's. As the sole copyright holder you can publish your own work
  there anyway. Outside contributions to the code would need their authors'
  permission for store distribution.
- **Progress doesn't carry over to the Mac App Store app.** The sandboxed app
  keeps its data in its own container, so best scores, unlocked maps and
  settings from the DMG don't move across. The two can be installed side by
  side, since they share a bundle ID but not a container.
- **Review guideline 4.2 (minimum functionality)** sometimes catches apps built
  on web views. Duel Hippo is a full game with offline play, so it should pass.
  If a reviewer raises it, point out the native controls (touch stick, tilt
  steering, shake-to-repair) and the offline modes.
- **CI.** The store builds are made by hand for now. To automate them, model
  Chip Hippo's `store-mas` and `store-submit` jobs (`../chiphippo`, its
  `release.yml` and `APP_STORE_TODO.md`).
