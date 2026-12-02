DuelHippo – Capture the Flag mode and Base Raid rename
Feature spec for implementation in the jfigge/duelhippo repo (~/src/js/projects/duelhippo). Put it in the features/ folder alongside the other requirements.
Commits
• Implement this spec one numbered section at a time, and commit each section on its own once it works.
• Give each commit a clear one-line message that says what that section did, for example Rename flag mode to Base Raid, Remove ad and monetization work, Add Capture the flag free-for-all mode, Add Flight assist keyboard setting.
1. Rename the existing flag mode
• The current team mode where you bomb another team's base while their flag stands (unlimited respawns while your flag stands) is renamed Base Raid.
• Rename it everywhere: mode selection UI, room setup, code identifiers, match server messages, docs.
• Gameplay rules are unchanged.
2. Monetization
• Remove or shelve any planned ad, banner-advert or pay-to-unlock work. The game stays ad-free for now.
3. New mode: Capture the Flag (free-for-all)
Overview
• Multiplayer, Free flight only, every player for themselves (no teams).
• Uses the existing hostless P2P multiplayer (up to 9 players).
• Each player has their own airfield spawn point on a runway.
Banners
• Every plane flying in banner mode tows a long banner in that player's colour.
• Flying into another player's banner captures it. The owner of that banner is knocked out of that flight (their plane is lost) and goes back to respawn.
• Each captured banner is shown as a mini banner (about half the length of a main banner) attached to the capturer's plane.
• Mini banners stream side by side behind the plane, all the same length, like a fan of streamers. They do not chain end to end, so there is no single long tail.
• When you capture someone's banner you take only their own banner. You never take the mini banners they've already captured: those stay on their tally.
Scoring and win condition
• Score = number of banners captured.
• The match runs on a timer. Whoever has the most captures when time runs out wins.
• Timer: default 5 minutes. The room creator can set it from 3 to 30 minutes.
• Show each player's capture count in the HUD, plus the remaining time.
Damage, crashing and capture credit
• Track damage dealt to each banner plane, per attacker, for the current flight.
• If a banner plane that has been hit at least once crashes (including deliberately diving into the ground) or is shot down, its banner goes to the player who did the most damage on that flight.
• Ties in damage go to the player who hit first.
• A plane that takes no damage and crashes gives nobody a capture.
• This stops players crashing on purpose to deny someone a capture.
Lives, respawning and Ghost flight
• Lives are unlimited.
• A player's first three flights must be with a banner.
• From the fourth respawn onwards, while stopped on the runway, the player picks either:
    ◦ Banner: a normal flight towing their banner, or
    ◦ Ghost flight: they fly around semi-transparent, using the same look as players who are out in team games. Ghosts tow no banner, can't be captured, and can't capture or score. This lets a player who keeps losing sit out and watch without feeding the leader more captures.
• A ghost who wants back in dives into the ground. They respawn on the runway and get the same Banner or Ghost choice again.
• Collected mini banners are kept across respawns and while ghosting.
4. Flight assist setting (keyboard)
• Add a Flight assist on/off setting to the player's own preferences. It is not room-controlled, because it's just a different control style, not an advantage.
• Off: keyboard controls behave exactly as they do today.
• On, normal flight: the turn keys act like a virtual joystick. The longer you hold a turn key, the further the bank builds, from a gentle turn to a tight one. Releasing the key eases the plane back to neutral, wings-level flight at the same rate it built up.
• On, while aiming: Shift (aim) and Caps Lock (aim lock) keep their current behaviour, and the controls are left as they are now while aiming.
• Don't use Shift as a hard-turn modifier, since it's already taken for aim.
• The phone thumb joystick already turns by any amount and returns to neutral on release, so it doesn't change.
5. Quick chat
• No open voice or text chat (to avoid user-generated content and the moderation that comes with it). Use quick chat instead, in multiplayer games only.
• A chat button opens a row of eight preset messages along the top of the screen. Pick one to send it to the room. It shows briefly by the sender's name or plane.
• Starter set (easy to change later): Bandit on your six!, Cover me!, Nice shot!, Missed me!, Going in for the flag!, Oops!, Well flown, Good game.
• Messages are sent as a message number only, not as text.
• Put quick chat behind a hidden build-time flag read from an environment variable such as QUICK_CHAT. It defaults to on, and can be turned off by setting it in the GitHub repo's Actions variables, which the CI build reads to decide whether quick chat is included. It's not a user setting.
6. Acceptance checklist
[ ] Old flag mode shows as Base Raid everywhere, with gameplay unchanged
[ ] Capture the Flag can be picked as a Free flight multiplayer mode
[ ] Room setup has a timer from 3 to 30 minutes, defaulting to 5
[ ] Banners are drawn in each player's colour, and captured minis fan out side by side at half length
[ ] Capturing takes only the owner's banner, never their minis
[ ] Damage credit gives the banner to whoever did most damage, with ties going to whoever hit first
[ ] Three forced banner flights, then a Banner or Ghost choice on the runway
[ ] Ghosts are semi-transparent, can't interact, and can crash to rejoin
[ ] Most captures at the end of the timer wins, and the result screen shows the rankings
[ ] The chat button shows eight preset messages, and choosing one sends it to everyone in the game
