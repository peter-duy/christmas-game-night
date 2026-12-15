# The North Pole Games — Christmas Game Night

A TV-produced, announcer-led Christmas game show for one room. Kevin's iPhone runs the host app and mirrors to the TV. The TV is the game board, a calm formal announcer narrates every step, giant captions show every line, and a point tracker stays on screen all night. Guests play physical games in the room. No downloads, no accounts. One QR code only: the host phone scans it to hit Ready.

## Status

- **Phase:** Plan work & split
- **Game night:** Dec 19 or Dec 24, 2026 (undecided — planning backwards from Dec 19, Dec 24 is buffer)
- **Location:** Kevin's house or Kaden/Ethan's house (undecided — build portable, one props box, HDMI + AirPlay)
- **Players:** 8–14, placeholder roster with pre-made renderings; nobody required, game starts with whoever is entered
- **Cost to run:** $0

## Teams

- **Team Santa** (red)
- **Team Grinch** (green)

Teams are always labeled with name, icon, and pattern — never color alone.

## The six games (60 points, 10 per game)

| # | Game | Points |
|---|------|--------|
| 1 | Santa Says | 2 per grab, 5 grabs, 10 total |
| 2 | Christmas Rock Paper Scissors | Champion 5, runner-up 3, semifinalists 1 each |
| 3 | Match the Cup | 3 per pair + 1 majority bonus |
| 4 | Candy Cane Sniper | 10 split by team hit rate |
| 5 | Christmas Touchdowns | Winning average 7, losing 3, tie 5–5 |
| 6 | Grab the Mic | 1 per word, final word worth 2 |

Tie after Grab the Mic: one sudden-death Mic word. MVP is tracked separately from team score and revealed at the finale.

## Team

| Person | Role | Owns |
|--------|------|------|
| Kevin | Everything | Codebase, GitHub, final approval, host |
| Kady | Design & Media | Renderings and backdrops |
| Kaden | Planner & Product Management | Music, game instructions, rules, execution |
| Eli | Developer | TypeScript files |
| Arwen | Admin Assistant & Developer | Photo intake, doc, QA support (role still open) |

## Stack

- **App:** HTML + CSS + TypeScript, one page, runs in iPhone Safari, mirrors to TV, works offline after load
- **Announcer:** Web Speech API (device voice), free, no API key
- **Sound effects:** WebAudio, generated in code, no audio files
- **Game state:** localStorage (scores and round survive a refresh)
- **Photos/renders:** IndexedDB + bundled WebP assets
- **Backend:** None. No server, no sync failures, no join codes.

## Non-negotiables

- Announcer + captions on every step. No silent screen changes.
- Animated instructions: every step/game plays the instruction voiceover while an animation of the game being played renders on screen, beat-synced to the narration. Guests learn by watching and listening at the same time. Spec: [`docs/animated-instructions.md`](docs/animated-instructions.md).
- Score ledger that cannot double-award: double-taps, refresh, and undo can never corrupt the score.
- Freeze button stops timers, commands, and voice instantly for disputes.
- Secrets stay secret: the Match the Cup answer never shows on the TV before reveal.
- Refresh recovery: the game restores paused, never auto-restarts a countdown.
- One-handed host controls: big bottom buttons labeled with their consequence.
- No guest phones, no accounts, no downloads. Single exception: host-phone QR to hit Ready after player entry.
- Subtitles the entire time, start to end, seamless transitions.
- Betrayal mechanics (locked): team swaps after Games 2 and 4, sell-your-game offer Games 2-6. Full rules: [`docs/swap-sell-mechanics.md`](docs/swap-sell-mechanics.md). Announcer script: [`docs/announcer-script.md`](docs/announcer-script.md), ElevenLabs lines: [`docs/elevenlabs-lines.txt`](docs/elevenlabs-lines.txt).
- Player entry looks like a scanning process: host types a full name, the pre-made rendering scans in, nickname suggested from the roster, characters line up along the bottom left to right. Mismatched names get "You don't look like [name]?" Full flow: [`docs/player-flow.md`](docs/player-flow.md).
- Player photos are never committed or posted publicly. This repo is public (Kevin's call, Dec 14, 2026), so 3D renders only get committed with every pictured player's permission — otherwise they stay local and out of git.

## Backdrops (9 total)

One set, consistent style, 1920×1080, no text or faces baked in, dark calm center for captions and avatars:

1. Opening + player selection
2. Santa Says
3. Christmas Rock Paper Scissors
4. Match the Cup
5. Candy Cane Sniper
6. Christmas Touchdowns
7. Grab the Mic
8. In between matches + scoreboard
9. Final winner page

Full brief: [`docs/backdrop-list.md`](docs/backdrop-list.md). Style samples for backdrop #1 are in [`assets/backdrop-samples/`](assets/backdrop-samples/) — A cinematic stage, B North Pole lodge, C modern arena. Kevin/Kady pick one, the other 8 get made in that style.

## Repo layout

Plain HTML/CSS/TypeScript, no framework, no component folders. Eli's "components" are just organized sections of the page and small TypeScript modules, not React.

```
index.html                The whole stage: screens, captions, point tracker
css/styles.css            All styling
src/main.ts               App entry, screen flow, host controls
src/games.ts              Six game modules
src/announcer.ts          Script lines, speech, captions, sound effects
src/state.ts              Score ledger, teams, persistence, undo
docs/                     Backdrop brief, full build prompt + resources
assets/backdrops/         Final 9 backdrops land here
assets/backdrop-samples/  Style samples awaiting a pick
```

## Schedule (plan to Dec 19)

- **Dec 15:** Guest list locked, all player photos in, repo up, Kady asset folder + style sample, Kaden game guide draft
- **Dec 16:** Cast renders approved, prototype playable (start, draft, scoreboard, Santa Says), TV + voice test
- **Dec 17:** All six games playable end to end, announcer wired, props ready
- **Dec 18:** Full playtest with real people, fix list only, no new features
- **Dec 19:** Game night — or buffer day one if the date moves to Dec 24

## Build prompt

The complete one-shot build prompt, announcer script addendum, photo specs, and pre-send checklist live in [`docs/full-build-prompt-and-resources.md`](docs/full-build-prompt-and-resources.md). Player photos get collected and cast renders approved before the build starts.
