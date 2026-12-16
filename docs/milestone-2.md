# The North Pole Games: Milestone 2 handoff

> **Historical record.** This is the handoff note for the build as it stood on the date below, when the show had six games and 60 points. It is kept as written. The show is now nine games and 90 points, and Christmas Touchdowns, which this note still describes, has been removed: see [`milestone-3.md`](milestone-3.md) for the current state, [`materials-and-setup.md`](materials-and-setup.md) for the props, and [`announcer-script.md`](announcer-script.md) for the script.

Built Dec 14 to 15, 2026 for Kevin's review. Milestone 2: all six games playable end to end in the locked order, with the rules demos, sell offers, leaderboards, both swaps, sudden death and the winner's stage. Nothing here was pushed anywhere: peet saves and pushes.

## Files

| Path | Change | What it is |
|---|---|---|
| `index.html` | changed | Three new screens (game, between games, winner's stage), eleven new icons, the HUD progress chip removed |
| `css/styles.css` | changed | Everything for the games, the rules demo stage, leaderboard, swap, podium, Photo moment; portrait and reduce-motion rules for all of it |
| `src/state.ts` | changed | Game slot on each round, `GAME_START` and `GAME_STEP`, sudden death, schema 2 with a migration from Milestone 1 saves |
| `src/games.ts` | changed | The six games as pure play logic, the rules-demo frames, the nine-backdrop mapping |
| `src/announcer.ts` | changed | 38 new app lines for moments the script does not cover |
| `src/main.ts` | changed | Game flows and painters, rules demo, sell, leaderboard, swap, finale, Photo moment, recovery for every new step |
| `src/*.js` | rebuilt | Compiled output. This is what the phone runs |
| `sw.js` | changed | New shell cache name only, so phones drop the Milestone 1 copy |
| `tsconfig.json` | same | |
| `docs/verify-m2.mjs` | new | Proof suite for Milestone 2 |
| `docs/verify-m1.mjs` | changed | Two proofs updated (final backdrop names, self-test count). Still 58 |
| `docs/build-cues.mjs`, `docs/qr-reference.json`, `docs/milestone-1.md` | same | |

Not in this delivery, because they are yours: everything under `assets/`, `docs/elevenlabs-lines.txt`, `music.js`.

## Run it

```
npx -p typescript tsc                              # compile src/*.ts to src/*.js (built with TypeScript 7.0.2)
node docs/verify-m1.mjs && node docs/verify-m2.mjs # 58 + 33 proofs, exit code 1 on any failure
npx serve .                                        # or any static server; open the address it prints
```

On the iPhone it must be the **https** address (GitHub Pages is fine). Add `?speed=4` to the address to run narration faster while testing. Hold the hat (top left) for the host menu.

A phone that still has a Milestone 1 show saved will open it: the save is migrated (schema 1 to 2) and nothing is lost. To start clean, hold the hat, Show, Start over.

## How a night runs

Scoreboard, **Start game N**, title card, sell offer (Games 2 to 6), rules demo, Ready, **Begin**, the game, result card, **Leaderboard**, swap (after Games 2 and 4), back to the scoreboard. After Game 6: final score, sudden death if level, the winner's stage.

| Step | What the host taps |
|---|---|
| Sell offer | **Sell it** or **No deal**. Twenty-second clock. When it runs out the app says so and waits |
| Rules demo | Nothing. **Replay** restarts it, **Skip** jumps to the end. Each line, its caption and its picture are one list, so they cannot drift |
| Ready | **Begin**. The demo loops without sound. **Replay** plays the rules again |
| 1. Santa Says | **Run the commands**. During them: **False start**, then the culprit (sits out this grab). At the grab: tap whoever got it first. **Wrong item**, then the culprit (sits out the next grab). **Too close** replays the grab |
| 2. Rock Paper Scissors | For each throw: the left name, **Tie**, or the right name |
| 3. Match the Cup | **Go first** or **Go second** (the team behind chooses). Tap two boxes. On a pair: tap who called it, or **Team call** |
| 4. Candy Cane Sniper | **Hit**, **Miss** or **Fault** for each cane. One fault is a free retry, the second is a miss |
| 5. Christmas Touchdowns | Type the inches (the field shows dots), **Lock it in**. **No count** for an invalid attempt. **Hold 3** runs a three-second clock for the room. Then **Reveal the shortest**, **Reveal the next** |
| 6. Grab the Mic | **Show the word** (word, Go and the ten-second clock arrive together). Tap the grabber, or **Both at once**, or **Nobody**. Then **Correct**, **Wrong** or **Too slow**. After a miss: tap the stealing singer, **Team steal**, or **No steal**. **Jumped early** before the word |
| Result | **Leaderboard**. Until that tap, **Undo** still takes back the last ruling |
| Swap | Tap one contestant on each plaque, **Make the swap**. If the thirty seconds run out: **North Pole chooses** |
| Sudden death | Tap one singer on each plaque, **Show the word**, then **Santa wins**, **Grinch wins** or **Both at once** (new word) |
| Winner's stage | **Photo moment** hides every control. Tap the stage to bring them back. **Start over** |

Freeze, Replay, Skip and Undo are on the rail the whole time. Undo names what it will take back.

## Drop-in assets

### Backdrops: nine files, final names

```
assets/backdrops/backdrop-01.webp   start, contestant entry, host ready, countdown, opening speech, team delegation
assets/backdrops/backdrop-02.webp   Game 1  Santa Says
assets/backdrops/backdrop-03.webp   Game 2  Christmas Rock Paper Scissors
assets/backdrops/backdrop-04.webp   Game 3  Match the Cup
assets/backdrops/backdrop-05.webp   Game 4  Candy Cane Sniper
assets/backdrops/backdrop-06.webp   Game 5  Christmas Touchdowns
assets/backdrops/backdrop-07.webp   Game 6  Grab the Mic
assets/backdrops/backdrop-08.webp   scoreboard, leaderboard, sell offer, team swap
assets/backdrops/backdrop-09.webp   winner's stage
```

`BACKDROPS` and `PAGES` in `src/games.ts` are the whole mapping. The long names from `docs/backdrop-list.md` (`backdrop-05-candy-cane-sniper.webp` and so on) are accepted too. A missing file falls back to scene 01, then to the stage the app paints itself. The sell offer shows scene 08 while the offer is open; the game's own scene returns for its rules.

### Contestant renderings

Unchanged from Milestone 1: `assets/players-3d/<roster-id>.webp` and `assets/players-pixel/<roster-id>.webp`, same square size in both folders. The 3D or Pixel switch is in the host menu and works in the middle of any game. Every new screen (hero cards, pick plaques, podium) draws through the same card, so both sets appear everywhere with no further mapping.

### Audio

Unchanged. Recorded lines go in `assets/audio/` and are listed in `assets/audio/manifest.json`; a line with no clip uses the phone's voice. The 38 new app lines are at the end of this note for whoever records them.

## What was checked, and how

| Check | Tool | Result |
|---|---|---|
| Types | `tsc`, strict, TypeScript 7.0.2 | Clean |
| Milestone 1 logic | `node docs/verify-m1.mjs` | 58 passed, 0 failed |
| Milestone 2 logic | `node docs/verify-m2.mjs` | 33 passed, 0 failed |
| All six games under a seeded bot | in `verify-m2`: 792 games unsold and 232 sold, 4 to 14 contestants; after every step the ledger, the 10-point pool, a repeated tap and Undo are checked | Pass |
| Whole nights | in `verify-m2`: 121 nights, 103 games sold, 4 ended level | Never over 10 a game or 60 a night; ledger reconciles; sell offers before Games 2 to 6; swaps after Games 2 and 4 only |
| Sudden death, winner's stage | in `verify-m2` | Ruling decides, score and ledger untouched; winners only on the podium; MVP holds the top credit |
| Refresh in the middle of each game | in `verify-m2`, and in the browser | Same game state, ledger and score; comes back paused; nothing spoken until Resume |
| Milestone 1 save | in `verify-m2` | Migrates to schema 2, nothing else changes |
| Rules demos | in `verify-m2` | 44 frames: every instruction line of each game's script, in script order, one frame per line |
| Script drift | `node docs/build-cues.mjs --check` | 197 cues, up to date |
| On-device self-test (host menu, Show) | same code under Node | 18 of 18 (two new checks for the games) |
| A whole night through the real page | Chrome headless, Playwright, a bot that taps the real buttons, fake speech | Played to the winner's stage with no page or console error at 852x393 (4, 12 and 14 contestants), 667x375 (8 and 9), 1280x720 (7), 1920x1080 (14) and 390x844 upright (6). A caption was on screen at every check |
| Layout audit at every stop of those nights | script: touch targets by hit-testing, covered or off-screen controls, clipped text, overlaps with the HUD, rail, captions and dock | 852x393 with 12 contestants, 667x375 and 1920x1080: no findings. 852x393 with 14 and 1280x720: only stops that caught a plaque or card still sliding in, and a 2 px shadow at the edge of the rules-demo stage. Upright: see Known limits |
| Match the Cup secret | browser bot, every frame of every Cup game | No closed box ever had its item in the page. The secret was identical before and after each reload |
| Undo, once in every game and once from a result card | browser bot | Step counter back by one each time; the result card returns to the table |
| Freeze at a "who?" question and during the Mic's five seconds | browser bot | The question is still there after Resume; the clock keeps its time while frozen |
| Double tap on a ruling that stays on screen (Hit) | browser probe: three taps inside 100 ms | One throw. Two different rulings a quarter second apart both count |
| Level score at the end | browser bot from a saved level show | Sudden death: both singers named, word shown, "Both at once" dealt a new word, ruling crowned the winner, score stayed level |
| Reduce Motion | browser probe with the system setting on | Demo pieces change pose without travelling, no looping animation runs, the demo does not loop on Ready |
| 3D / Pixel switch in a game and on the winner's stage | browser probe with test stand-in renders (not in the delivery) | Every card on screen swapped both ways; saved state byte-identical; nothing spoken |
| Sold game, false start, wrong item, jumped early, steal, fault retry | browser bot | Each reached and ruled in the nights above |
| Backdrop per page | browser bot with nine numbered test images (not in the delivery) | 01 before the games; 02 to 07 for Games 1 to 6 from title card to result; 08 for scoreboard, leaderboard, open sell offer and swap; 09 for the finale |

Not checked: a real iPhone, a real TV, AirPlay, the iPhone voice, the camera scan against a real screen, real renders and backdrops. Only a person in the room can do those.

One Milestone 1 defect was found and fixed here: if the host tapped anything while "We're back" was still being spoken after a Resume, or while "Once more" was being spoken after Replay, the announcer never started again and the show could stall. The Resume and Replay lines can now be interrupted safely.

Small changes to Milestone 1 screens: the "Game 1 of 6" chip left the HUD (the game header carries it); a score plaque reads "Santa" or "Grinch" instead of "Team Santa leads" while the dock also holds rulings; dock buttons no longer wrap onto two lines in landscape.

## Decisions made where the documents were silent

These are in the build. Say the word and any of them changes.

1. **Santa Says penalties.** The rule says a false start or a wrong item makes a player "ineligible only for the next scoring grab". A false start happens before this grab, so it sits them out of this one. A wrong item happens at the grab, so it sits them out of the next.
2. **Santa Says, everyone benched.** If every seated contestant is sitting out the same grab, the bench is cleared and the announcer says so. Otherwise the grab could never be won.
3. **Match the Cup, level score.** The rule gives the choice of order to the team "that did not start the previous turn-based game". There is no turn-based game before Game 3, so a coin fixed by the game's seed decides.
4. **Touchdowns.** A contestant with no valid attempt counts as 0 in the team average. Equal distances share the higher MVP place. A distance more than 24 inches past the best so far asks for a second tap.
5. **Sudden death** is recorded beside the ledger, not in it. The score stays level and the podium reads "22 all, sudden death".
6. **Sold games.** The buyer's side is paid at the end of the game: what it would have scored, times six tenths, rounded half up (the approved default). In a sold game the lines that name a points value are replaced by neutral ones, because the values differ.
7. **Result card.** The game stays open under it until the host taps Leaderboard, so the last ruling can still be undone.
8. **Betrayal recap** lists everyone who crossed and every game that was sold. Contestants who refused to sell are named as "Refused to sell" when there is room.
9. **Replay after a move** repeats the words only. It never opens a box again, deals a second scoring chance or pays twice.
10. **Double taps.** Hit, Miss, Tie and the two names stay on screen from one throw to the next, so the same ruling tapped twice within six tenths of a second counts once. Two different rulings need 150 ms between them.
11. **Grab the Mic rulings.** "Too slow" is treated like a wrong answer (frozen next round, steal chance), as the rule says. A reused song has no button of its own: the host taps Wrong. "Nobody" ends a word that no one grabbed in ten seconds, with no points.
12. **MVP credit in Match the Cup** goes to whoever the host taps as the caller of the pair. "Team call" gives the pair no individual credit.

## Not built, or different from the long build prompt

Stated plainly so nothing is assumed.

- **Touchdown distances cannot be truly hidden.** One phone mirrored to the TV has no private host screen. The field shows dots and nothing is spoken until the reveal, but anyone watching the tape measure knows.
- **Match the Cup Physical Mode** (a placement map for real boxes) is not built. The boxes on screen are the game.
- **Freeze** pauses everything. It does not open a ruling sheet (Award A, Award B, Replay round). Rulings are made with the game's own buttons, Undo, and the score correction in the host menu.
- **Skip game, Reset round, Play again, Reshuffle** are not built. The winner's stage offers Start over.
- **Late joiner and dropout in the middle of a night** are not built.
- **Sniper line lock, seated modes, Host Is Playing, pass-the-phone screens** are not built.
- **Touchdowns review row** (Edit and Confirm) is replaced by Undo of the last entry.
- **Grab the Mic**: "no song twice all night" and "accepted variants of the word" are on the host's honour. The app keeps no song list.
- **Recorded announcer voice**: the cue ids and the clip loader are in place, there are no clips. The phone's voice speaks.

## Script notes

- `SWAP-02` addresses one chooser; under the locked rules each team nominates, so it is unused. `SWAP-04` is used only when no swap is possible.
- `SELL-02` ends with `{offer_text}`; the app fills it with the terms line below.
- `FINALE-12` and `FINALE-13` (play again, reshuffle) and `SYS-02`, `SYS-03`, `SYS-04`, `SYS-07`, `SYS-08` are unused because their features are not built.
- Santa Says has scripted lines for four of the ten commands. The other six use one app line with the command inserted.
- `docs/winner-screen-plan.md` and `docs/backdrop-art-direction-v2.md` were never in the public repository. The winner's stage was built from the brief: podium read from the final state, winners only, MVP spotlight, betrayal recap, Photo moment.

## Known limits

- The floor is still 667x375 (iPhone SE 2 and 3) in landscape. Landscape is the show orientation.
- With 13 or 14 contestants on a 393 px-high phone, the cards on a pick plaque draw at about 45 px. Their touch target is still 56 px.
- A phone held upright stacks the stage and a whole night can be played that way, but it was not tuned screen by screen: a few rules-demo labels run off the narrow stage and long captions can touch the rail.
- When a question follows a line of narration ("who called that pair?"), a host who taps something else first gets a button that brings the question back, rather than the question itself.

## New app lines (38), for the script owner

Words in braces are filled in by the app.

| Cue id | Line |
|---|---|
| `APP-SELL-TERMS-01` | Sell: your team banks four points now, you sit this one out, and the other team can win six at most. Refuse: play for all ten. |
| `APP-SELL-NONE-01` | No one left to tempt. This game is played for all ten. |
| `APP-SELL-WAIT-01` | Time is up. Host, we need an answer. |
| `APP-ROUND-SOLD-01` | {nickname} watches from the side. Team {team} holds four. Team {other_team} plays for six. |
| `APP-RULES-READY-01` | Host, tap Begin when the room is ready. |
| `APP-ROUND-POINTS-01` | Team Santa takes {santa_game_points_words}. Team Grinch takes {grinch_game_points_words}. |
| `APP-ROUND-BOARD-01` | To the leaderboard. |
| `APP-SANTA-SAYS-01` | Santa says… {command}. |
| `APP-SANTA-TRAP-01` | {command}. |
| `APP-SANTA-FAKE-01` | Grab the {item}! |
| `APP-SANTA-NEXT-01` | Grab {grab_words} of five. |
| `APP-SANTA-WHO-01` | Who got it? Host, tap the first clean hand. |
| `APP-SANTA-FLAG-01` | Who jumped? Host, tap the culprit. |
| `APP-SANTA-MERCY-01` | Everyone is in trouble, so nobody is. Santa forgives. Back in, all of you. |
| `APP-CUP-ORDER-01` | Team {team}, you are behind, so you choose. First, or second? |
| `APP-CUP-COIN-01` | Dead even, so the vault flips a coin. Team {team}, first or second? |
| `APP-CUP-CALL-01` | Who called that pair? Host, tap the mastermind. |
| `APP-CUP-PAIR-01` | It is a match! A pair for Team {team}. |
| `APP-MIC-RIGHT-01` | That is correct! That one counts for Team {team}. |
| `APP-MIC-STOLEN-01` | Stolen! That one counts for Team {team}. |
| `APP-SNIPE-AGAIN-01` | Foot over the line again, {nickname}. That one is a miss. |
| `APP-TD-ENTER-01` | Host, measure from the tape to the nearest edge and enter it. It stays hidden. |
| `APP-TD-FAR-01` | That is a long way past the best so far. Host, check the tape, then confirm. |
| `APP-TD-ZERO-01` | {nickname}… no valid distance. Zero. |
| `APP-TD-AVERAGE-01` | Team Santa averages {santa_inches_words} inches. Team Grinch, {grinch_inches_words}. |
| `APP-MIC-TIME-01` | Time. Nobody moved. The word wins this round. |
| `APP-MIC-SLOW-01` | Too slow! Frozen next round, {nickname}. Team {other_team}, steal chance. Five seconds, no grabbing. |
| `APP-SWAP-HOW-01` | Each team sends one of its own across. Thirty seconds to choose. |
| `APP-SWAP-SENDS-01` | Team {team} sends {nickname}. |
| `APP-SWAP-LOT-01` | No decision from Team {team}. The North Pole chooses… {nickname}. |
| `APP-SWAP-NONE-01` | Everyone who could cross has crossed once already. |
| `APP-SUDDEN-SENDS-01` | Team {team} sends {nickname}. |
| `APP-SUDDEN-GO-01` | The word is on the screen. Go! |
| `APP-SUDDEN-AGAIN-01` | Both hands, same time. A new word. Hands on knees. |
| `APP-FINALE-RECAP-01` | Tonight: {swap_words} changed sides, and {sell_words} sold. We kept the receipts. |
| `APP-FINALE-QUIET-01` | No swaps, no sales. A suspiciously loyal evening. |
| `APP-FINALE-NOMVP-01` | No MVP tonight. Nobody earned a single receipt. Remarkable. |
| `APP-FINALE-PHOTO-01` | Photo moment. Winners, hold that pose. Everyone else, look happy for them. |
