# Changelog

One line per change, newest first: add it under Unreleased in the
commit that makes the change. `make release VERSION=x.y.z` turns Unreleased
into that version's section, and hippoherd.com shows every version from 1.0.0.

## Unreleased

- `make release` moves the Unreleased lines into the version's own section
- App Store screenshots for the 6.3" iPhone

## 1.0.1 — 2026-12-02

- App Store screenshots, and `make store-shots` to retake them
- On a phone, the team scores and the Classic strip map no longer sit under the buttons
- `make ios-upload` uses the herd's App Store Connect key when release.env names none

## 1.0.0 — 2026-12-01

- Store listing: Capture the Flag, quick chat and Flight assist
- Add quick chat
- Add Flight assist keyboard setting
- Add Capture the flag free-for-all mode
- Rename flag mode to Base Raid
- App Store listing, this changelog; store builds always find the match server and the herd's API key
- 55fcc86 Mac App Store build: a sandboxed universal .pkg, with no updater or sponsor link
- 78c3009 Added a privacy policy linked from the About card and a rude-initials blocklist for the one-player scoreboard.
- 33afdb6 Steer by tilting the phone, as an option to the touch stick

## 0.9.6 — 2026-11-27

- 60bc4b1 Added computer levels
- 06724d6 Added touch weather and FIX buttons; phone repairs by shaking and turning the phone
- be58b7d Night raid nav lights, Canyon flak at 40%, and the hardest maps unlock last
- ee41085 Added in-flight repair on F, safe from other planes meanwhile; fullscreen moves to G
- f68656c Added weather on T: sunny, foggy, stormy, snowy; the Sea always foggy
- 61c0039 Added a cockpit view with a dashboard for each plane

## 0.9.4 — 2026-11-25

- ab4e66e Four alike game options; Free flight is now Solo-player
- 38df465 App icon on the title card and in the dev Dock
- 67dcaf3 Redesigned the title screen; greyed locked maps
- 5a65fd7 Code quality review: five rounds of fixes
- cbf1c0c Added About card and desktop auto-updater
- 2e3aebd Added wind gusts to the Storm map and course time limits
- 83de9d5 Added debug unlock flag
- 43154d2 Added more maps and obstacle course
- 61a2772 Added multiple maps
- 20511e6 Added new plans and ADS
- ae0a4e1 Team games: hostless mesh for up to nine players, three game modes
- f0e11b1 Add high-score boards: a global one-player board and private group boards

## 0.9.0 — 2026-11-24

- 0f3293b Add make release VERSION=x.y.z

## 0.1.0 — 2026-11-24

- 9e4226f Release desktop and web only
- ac6c28f Run the server tests with a glob Node 22 accepts
- 0be50a2 Removed the iphone option
- c71e6e9 Added support for two player
- 68fcece Add web page
- 48c3dbc Duel Hippo: three.js port of the prototype in Electron, web and iOS
- 4b4e6bc Initial commit
