# The North Pole Games: Milestone 1 handoff

> **Historical record.** This is the handoff note for the build as it stood on the date below, when the show had six games and 60 points. It is kept as written. The show is now eight games and 80 points. Two of the six games this note covered have since been removed: Christmas Touchdowns, which this note still describes, and the opening game, whose lines were taken out of this note on Dec 16, 2026: see [`milestone-3.md`](milestone-3.md) for the current state, [`materials-and-setup.md`](materials-and-setup.md) for the props, and [`announcer-script.md`](announcer-script.md) for the script.

Built Dec 14, 2026 for review. Milestone 1 only: opening, contestant entry, host Ready code, countdown, opening speech, team delegation, scoreboard, point tracker, host controls. No game is playable yet.

## Files

| Path | What it is |
|---|---|
| `index.html` | The one page: layered stage, HUD, screens, host menu, icon sprite |
| `css/styles.css` | Design tokens, stage depth, materials, every screen, portrait, reduce motion |
| `src/state.ts` | State machine, reducer, score ledger, swap and sell rules, roster matching, render mapping, winner-stage selector, storage, self-test |
| `src/games.ts` | Game definitions, scoring economy, backdrop mapping, Host Ready code (encoder and camera verifier) |
| `src/announcer.ts` | 197 scripted cues plus app cues, audio director, beat runner, sound effects, clips, music |
| `src/main.ts` | Painters, flows, host controls, render-style switch, camera loop, boot |
| `src/*.js` | Compiled output, committed next to the sources. This is what the phone runs |
| `sw.js` | Offline copy (service worker). Must sit at the site root |
| `tsconfig.json` | Compiler settings |
| `docs/verify-m1.mjs` | Proof suite, plain Node, no dependencies |
| `docs/build-cues.mjs` | Regenerates the cue table in `src/announcer.ts` from `docs/elevenlabs-lines.txt` |
| `docs/qr-reference.json` | Reference code matrices from two independent encoders, used by the proof suite |

Not in this delivery, because they are yours: everything under `assets/`, `docs/elevenlabs-lines.txt`, `music.js`.

## Run it

```
npx -p typescript tsc          # compile src/*.ts to src/*.js (built and checked with TypeScript 7.0.2)
node docs/verify-m1.mjs        # 58 proofs, exit code 1 on any failure
node docs/build-cues.mjs       # only after the script lines change; --check to compare
npx serve .                    # or any static server; open the address it prints
```

On the iPhone it must be the **https** address (GitHub Pages is fine). The camera scan and the offline copy do not work over plain http. A phone cannot run `.ts`, and GitHub Pages serves `.ts` as video, so the compiled `.js` files are committed.

Test switches: add `?speed=4` to the address to run narration faster. Hold the hat (top left) for the host menu.

## Drop-in assets

Nothing below needs a code change. Put the file at the path; it appears on the next load. Host menu, Cast, lists every rendering that is missing, by name.

### Contestant renderings, two styles, one mapping

```
assets/players-3d/<stem>.webp      3D set, the default
assets/players-pixel/<stem>.webp   Pixel set, the alternate
```

Art direction. 3D set: stylized game-skin characters in the Fortnite manner. Sharp proportions, cel-shaded game lighting, vibrant colour, confident pose, holiday-skin outfits. Pixel set: the same character as pixel 2D. Both sets: square WebP, the same pixel size in both folders (1024 x 1024 suggested), head and shoulders clear of the bottom 16% (the team band sits there).

| Contestant | Stem |  | Contestant | Stem |
|---|---|---|---|---|
| Kevin Duy | `kevin-duy` | | Ethan Taylor | `ethan-taylor` |
| Arwen | `arwen-finn` | | Brian Taylor | `brian-taylor` |
| Kayla Duy | `kayla-duy` | | Karrie Taylor | `karrie-taylor` |
| Natalia Padmore | `natalia-padmore` | | McKhoi | `mckhoi` |
| Kaden Duy | `kaden-duy` | | My Yen Le | `my-yen-le` |
| Kady Duy | `kady-duy` | | MyKhanh | `mykhanh` |
| Eli Taylor | `eli-taylor` | | Shirley Finn | `shirley-finn` |

The stem is the roster id. To use another name for someone, add `file: 'other-name'` to their line in `ROSTER` (`src/state.ts`). Lower case, digits and hyphens only: GitHub Pages is case-sensitive.

What shows, in order: a picture loaded on the phone for that style (host menu, Cast), the file for the style on screen, the same contestant in the other style, drawn initials.

The switch: hold the hat, tap 3D or Pixel. The menu closes and every rendering on screen swaps. It is a saved setting, not game state: the reducer has no action for it.

### Backdrops, one scene per page

`PAGES` in `src/games.ts` is the whole mapping. Each page tries its own file, then the scene it shared in the first set of nine, then the opening scene, then the stage the app paints itself.

| Page | Own file (placeholder name) | Then falls back to |
|---|---|---|
| Start | `page-01-start.webp` (after `assets/opening.png`) | `backdrop-01-opening-selection.webp` |
| Contestant entry | `page-02-player-entry.webp` | `backdrop-01-…` |
| Host ready | `page-03-host-ready.webp` | `backdrop-01-…` |
| Countdown | `page-04-countdown.webp` | `backdrop-01-…` |
| Opening speech | `page-05-intro-speech.webp` | `backdrop-01-…` |
| Team delegation | `page-06-team-draft.webp` | `backdrop-01-…` |
| Scoreboard | `page-07-scoreboard.webp` | `backdrop-08-scoreboard.webp` |
| Sell offer | `page-08-sell-offer.webp` | `backdrop-08-…` |
| Team swap | `page-09-team-swap.webp` | `backdrop-08-…` |
| Games 1 to 6 | `page-10-….webp` to `page-15-grab-the-mic.webp` | `backdrop-02-…` to `backdrop-07-…` |
| Winner podium | `page-16-winner-podium.webp` | `backdrop-09-final-winner.webp` |

All under `assets/backdrops/`. The `page-NN-…` names are placeholders of mine. `docs/backdrop-art-direction-v2.md` was not in the public repo when this was built; when it is, change the names in that one table.

### Audio

- Recorded announcer clips: `assets/audio/<cue-id>.mp3`, or `<cue-id>__<values>.mp3` for a line with a name in it, listed in `assets/audio/manifest.json` as `{ "clips": ["OPEN-01", …] }`. A cue with no clip uses the phone's voice; with no voice, captions and beeps.
- Music: `assets/music/backdrop-01.mp3` to `backdrop-09.mp3` and `intermission-5-seconds.mp3`, as committed.

## Winner screen hook

`winnerStage(state)` in `src/state.ts` returns everything the podium needs from the final state: `winner` (or `'TIE'`), `score`, `margin`, `teams` as they ended after every swap, `podium` (winners only), `mvp`, and `betrayals` (each swap move and each sell decision, in order). It never writes. Photo Moment is a view of that screen (controls hidden), so it is planned as UI state in the finale milestone, not as saved state. `docs/winner-screen-plan.md` was not in the public repo when this was built.

## What was checked, and how

| Check | Tool | Result |
|---|---|---|
| Types | `tsc`, strict, TypeScript 7.0.2 | Clean |
| Logic | `node docs/verify-m1.mjs` | 58 passed, 0 failed |
| On-device self-test (host menu, Show) | same code under Node | 16 of 16 |
| Script drift | `node docs/build-cues.mjs --check` | 197 cues, up to date |
| Ready code encoder | compared with python-qrcode and segno, decoded by OpenCV and zxing-cpp | Bit-for-bit equal; 7 of 7 decoded by each |
| Full walk in a browser | Chrome 158 headless, Playwright, fake speech | No page or console errors |
| Layout audit at every stop of the walk | script: touch targets by hit-testing, covered or off-screen controls, clipped text, collisions between regions, caption present | 852x393 with 14 contestants, 667x375, 1280x720, 1920x1080, 390x844: clean except one 2 px overflow during the score bump animation |
| Render switch mid-delegation | script | All 8 reveals spoken once, in order; teams unchanged |
| Render switch at rest | script | Saved state byte-identical, no speech, timers untouched |
| Render choice after reload | script | Kept |
| Freeze | script | Speech cancelled in under 1 ms, no timer left running |
| Refresh mid-delegation | script | Came back paused, same teams and seed, nothing spoken before Resume |
| Double tap on a score correction | script | One ledger row |

Not checked: a real iPhone, a real TV, AirPlay, the iPhone voice, the camera scan against a real screen. Only a person in the room can do those. The list below is for that.

## Known limits

- 320x568 and 568x320 are below the floor. With 56 px controls, captions and eight cards, the screens collide there. The floor is 667x375 (iPhone SE 2 and 3).
- 768x1024 held upright has two overlaps on the scan screen. Landscape is the show orientation.
- With 12 to 14 contestants on a 393 px-high phone, trade cards draw at 50 px. Their touch target is still 56 px.
