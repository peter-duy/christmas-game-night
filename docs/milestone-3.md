# The North Pole Games: Milestone 3 handoff (nine games, 90 points)

Built Dec 15, 2026 on Kevin's "finish everything at once" brief and his three corrections of the same evening: the four new games are played for real in the room, Christmas Touchdowns is out, and the script is listed ready for the ElevenLabs API. One push. This note is the record of what changed, what was decided, how it was checked, and what to check on the live site after the push. Cache version: 17.

## v18 update (Dec 15, 2026, late): five games changed. This section wins over anything older on this page.

- **Game 1, Santa Says: head-to-head grab heats.** A heat puts the same number of players from each team, up to four a side, in a ring around small items, one fewer than the players. The app calls the ten commands and ends every burst with a grab; one grab in four is a trap. After a true "Santa says grab" the host taps whoever came up empty and takes one item away; anyone who moves on a trap is tapped out too. Last one in wins the heat. One heat, or two heats won by the same team: that team takes 7, the other 3. Two heats won by different teams: the two winners play a final for it. Heat structure by team size: 2, 3 or 4 a side is one heat; 5 is 3 v 3 and 2 v 2; 6 is 3 v 3 twice; 7 is 4 v 4 and 3 v 3; 8 is 4 v 4 twice. With teams one apart (5 v 4, 6 v 5, 7 v 6) the heats are the same as for the larger team and one player of the smaller team, picked by the app, plays in both heats, so every heat is even and everyone plays.
- **Game 5, Team Tic Tac Toe: winner only.** The teams play the cup-flip relay on the floor board by themselves. The host taps one button when it is over: Santa wins 7-3, Draw 5 each, or Grinch wins 7-3. No flipper prompts, no Next flipper, no board clock, no extra boards.
- **Game 6 is now called Ball Roll.** Same game, same scoring.
- **Game 7 is now Chopstick Cup.** Players use chopsticks to move items from the pile into their team's cup. Fifteen seconds per person, a count after every pair entered by the host, the app keeps the tally and splits the ten by items per player. No cups on hands, no bowls.
- **Game 9, Grab the Mic.** The app picks the singer and shows a word. The word is only a spark and does not have to be sung. The singer gets ten seconds to think, then sings three words of any real song. No song, a repeated song or silence gives the other team one five-second steal. Songs landed split the ten.

## What the night is now

| # | Game | How the 10 points are shared | What is new |
|---|------|------------------------------|-------------|
| 1 | Santa Says | Champion's team 7, other team 3 | Team heats and a final. No props. |
| 2 | Christmas Rock Paper Scissors | Champion 5, runner-up 3, semifinalists 1 each | unchanged |
| 3 | Match the Cup | 2 a pair, 2 bonus for most pairs, 2-2 is 5-5 | 8 boxes, 4 pairs (Kevin's approved rule) |
| 4 | Candy Cane Sniper | Split by team hit rate | unchanged |
| 5 | Team Tic Tac Toe | Most boards 7-3, level 5-5 | new, played on a real grid |
| 6 | Ball Roll | Split by each team's average roll | new, played on a real table |
| 7 | Chopstick Cup | Split by items per player | new, a real relay |
| 8 | Wrap a Teammate | Host judges: 7-3, or 5-5 | new |
| 9 | Grab the Mic | Split by words sung | The app names the singer; 20 shuffled words |

Nine games, ten points each, 90 in all. Christmas Touchdowns is removed from the code, the flow, the scoreboard, the script and the props. Sudden death, the swaps after Games 2 and 4, MVP and the winner's stage are as they were.

### The four room games: the app is the host's clipboard, not the game

Team Tic Tac Toe, Ball Roll, Chopstick Cup and Wrap a Teammate are physical. For each one the app does only this: the animated rules, who is up, a clock where the game has one, and score entry or a tap for the winner. It then splits the ten points. There is no board, table, lane or bowl to play on the screen. The small pictures in the rules demo show how the game is played in the room; they are instructions, not a game.

### Why Games 5 to 8 are in this order

1. **One table, set once.** Tic Tac Toe (flip cups on its edge), Ball Roll (the taped zones) and Chopstick Cup (the pile and bowls) all happen at the same table, back to back. The zones are taped before the show and nothing has to be moved but cups, a ball and two bowls.
2. **The cups carry through.** The eight Match the Cup cups come back as the two flip cups in Game 5 and the four hand cups in Game 7. Ten identical cups cover the night.
3. **The room builds.** A thinking game (5), a quiet skill game (6), a frantic relay (7), then the loud messy one (8).
4. **The mess comes last, the finale needs nothing.** Wrap a Teammate leaves paper everywhere, so it is eighth. Grab the Mic needs a microphone and nothing else, so the clean-up happens behind it.

## The new and changed games

### Game 1, Santa Says: heats and a final
- Team Santa's heat first: only Team Santa stands. Then Team Grinch's heat. Then the two heat winners in a final.
- The app calls the commands by itself, in bursts of six that get quicker. About one in three is a trap. The host does one thing: tap whoever is out. The commands stop for the announcement and carry on by themselves.
- "Hold commands" stops them; "Run the commands" starts them again. After a refresh or an Undo nothing runs until the host says so.
- 7 to the champion's team, 3 to the other. MVP: 1 for winning a heat, 2 more for winning the final.

### Game 5, Team Tic Tac Toe (real grid, real markers)
- Players flip a real cup and place real X and O markers on the grid in the room. The app shows no board and does not know where a marker went.
- **Start the board** starts a four-minute board clock. The app names the flipper. The host taps **Next flipper** after every flip, landed or not, and the app names the next one. Turns alternate teams and each team goes round its own players, so both teams always get the same number of flips, to within one, whatever their sizes.
- The host ends a board with **Santa board**, **Grinch board** or **Draw**. If the clock runs out the buzzer sounds and the announcer says a board with no line is a draw; the host still makes the call, so a line placed on the buzzer can stand.
- Boards are played until everyone has flipped at least once; the game ends with the first board finished after that. The team with fewer flips starts a new board.
- **Scoring (Kevin's split):** most boards won 7, other team 3; boards level (which includes every board drawn) 5 each. With one board that is exactly "host taps the winner: 7-3, or draw 5-5". Paid once, at the end.
- MVP: 2 to the flipper whose turn it was when their team won the board. The app cannot credit single markers because it does not see them.

### Game 6, Ball Roll (real table)
- Everyone rolls once, teams alternating. The app names the roller. The host taps what the roll scored: Off: 0, 1 point, 2 points or 3 points. The screen shows the last roll and the running tally, nothing else.
- **Scoring:** each team's points are divided by its number of rollers, and the ten points are split in proportion to those two averages (largest remainder, so it is always exactly ten). Level averages are 5-5. Nobody scoring is 5-5.
- MVP: 1 for a two, 2 for a three.

### Game 7, Chopstick Cup (real relay)
- One player from each team at a time, side by side, fifteen seconds each on the app's clock. With unequal teams the larger team's last players go alone.
- The item is the host's choice. The announcer says so and gives marshmallows as the example.
- After every pair the host counts what each of the two players carried and enters both numbers (0 to 99). The app reads them out, adds them to the two team tallies, which stay on screen, and calls the next pair. The app does the adding; the host never totals anything.
- **Scoring:** each team's tally is divided by its number of players, and the ten points are split in proportion (largest remainder). Level is 5-5, nothing carried by anyone is 5-5, one team carrying nothing is 0-10.
- MVP: 2 credits for the best single turn of the game; a shared best is shared.

### Game 8, Wrap a Teammate
- The host taps the teammate each team is wrapping (a second tap changes the choice), then starts the two-minute clock.
- **Safety** is spoken as two lines of the rules, each with its own demo frame; spoken again in the line that starts the clock; and written on the table for the whole two minutes: the face, mouth, nose and neck are never covered; tape on paper only, never skin or hair; nothing tight; if the gift says stop, the team stops. No scissors are on the props list.
- At zero the game moves to judging by itself. Three buttons say what they pay: Santa wins 7-3, Tie: 5 each, Grinch wins 7-3.
- MVP: 2 to the winning gift, or 1 each on a tie.

### Game 9, Grab the Mic
- The app names the singer. Teams alternate; each team goes round its own shuffled order.
- Both teams get the same number of turns: a team of five or more goes round once, a smaller team twice. So everyone sings at least once, and with equal teams everyone gets the same number of words. Sixteen words at most.
- Twenty words are stored and shuffled once a night, with no repeats. At least four are always left for sudden death.
- Wrong, too slow or a repeated song gives the other team one five-second steal.
- **Scoring:** the ten points are split in proportion to words landed, steals included (largest remainder). Level, or no word at all, is 5-5. Paid once, at the end.

## Item 5

- **End game.** On the freeze screen and in the host menu (Show tab), once teams are locked. A hold-to-confirm panel says exactly what happens. The score stands as it is, the game on the table and the games not played score nothing more, and the winners are crowned. A game whose result was already in counts in full. Undo brings the whole night back. A level score still goes to sudden death.
- **Start-over panel.** The confirmation panel is now a wide landscape card: the question and what it costs on the left, the two answers on the right. The freeze screen's buttons are one row.
- **Opener.** The opening art hangs from its top edge, so the painted title is never cropped on a phone wider than 16:9; the extra height comes off the bottom. Same file, no new art.
- Also fixed, because it was in the way: the "Replay intro" pill sat on Team Santa's score and on the dock on every screen after the first. It now shows on the opening screen only, clear of Sound check and the host button.

## Arwen has one name

Kevin's correction of Dec 15: Arwen is "Arwen" everywhere, with no last name shown, spoken or asked for.

- **Roster:** her entry is listed as `Arwen`. Draft, scoreboard, MVP, captions and the winner's stage all read the name from there, so they all show "Arwen".
- **Entry:** typing `Arwen` finds her. Nobody is asked for a last name: the box says "Name", and the two entry lines that said "full name" now say "name" (`ENTRY-02`, `ENTRY-08`). If someone types a second word after "Arwen" out of habit, she is still found and the screen still shows only "Arwen".
- **Older saves:** a show saved before this correction is brought into line when it opens. The saved roster and the saved contestant both become "Arwen"; nothing else in the save changes.
- **Script and cues:** no line contains her name. Names reach the script through `{nickname}` and are spoken by the device voice, so there is nothing to re-record for this.
- **What still carries the old spelling:** only the internal id `arwen-finn`. It is the file name of her four rendering files under `assets/` (3D, pixel, sprite sheet, animation) and the key inside saved shows. It is never displayed and never typed. Removing it means renaming those four files, which are in the team's folder, and changing the id in the roster line to match; that is Kevin's call and a five-minute change.
- The suite checks all of this, including that no shipped file spells a second name for her.

## Betrayal mechanics, audited

- Swaps: still after the Game 2 and Game 4 leaderboards only.
- Sell offer: before every game from 2 to 9. The rule itself is untouched (a random player on the trailing team who has not been asked yet tonight), so **late in the night a team can run out of players to ask**: a team that trails all night has had every player asked once after as many offers as it has players. The app then says "No one left to tempt. This game is played for all ten." Nothing breaks, and the verify suite plays 143 whole nights through it; there are simply fewer than eight offers on some nights. If Kevin wants an offer before every game regardless, the rule to change is "one offer per player per night", and that is his call.
- Sold games: the seller sits out of every new game. "Everyone plays" means everyone seated for that game.
- One more consequence worth knowing: **End game in the middle of a sold game** leaves the seller's 4 banked and pays the other team nothing for that game, because the other team is paid when the game ends. Ending at a leaderboard avoids it.

## The script, and the list for the ElevenLabs API

- `docs/elevenlabs-lines.txt` is the complete recording list for Elder Rowan: 305 lines, 223 of them fixed and 82 with placeholders. Every line the show speaks is in it, including the host prompts (`APP-` ids) that used to live only in the code.
- `docs/elevenlabs-cues.json` is the same list as one record per line for the API: id, exact text, status (`new`, `re-record` or `unchanged`, measured against the 197-line list on main), whether to generate it, and the exact text and target file name of every clip. It lists 293 clips: the fixed lines the app speaks, plus every variant of the lines whose placeholders only take fixed values (the two team names, the Santa Says commands, the nine game titles and their supplies, the eight box letters). Lines with a contestant's name or a number stay with the device voice. It also lists every removed line, Touchdowns included, so none of them is generated. There is no key in the file and none is needed to read it.
- `docs/announcer-script.md` has the same 305 lines with trigger, caption, animation and delivery notes.
- No audio was generated here. The device voice speaks everything until clips are added to `assets/audio/` and listed in `assets/audio/manifest.json`.
- Cue ids follow the game number. `GAME5-` is Team Tic Tac Toe, `GAME6-` Ball Roll, `GAME7-` Chopstick Cup, `GAME8-` Wrap a Teammate, `GAME9-` Grab the Mic. On main `GAME5-` was Touchdowns and `GAME6-` was Grab the Mic, so any take made under those ids from the old list is for a different line; the JSON marks each of them `re-record` and shows the old words.
- Two ids were renamed so the script file can hold them: `APP-DRAFT-ROSTER-A` and `-B` are now `APP-DRAFT-ROSTER-01` and `-02`.

## Files in this push

| Path | What changed |
|------|--------------|
| `index.html` | Stylesheet v17; the name box says "Name"; "Nine games. Ninety points."; the intro's stakes graphic is 90 and nine squares; End game button and the one-row freeze screen |
| `sw.js` | Cache names `npg-shell-m2-17`, `npg-assets-17` |
| `css/styles.css` | Host tables for Games 5 to 8 and the heats; the demo pieces for the new rules; wide confirmation panel; freeze row; opening art fit; replay pill; Touchdowns styles removed |
| `src/state.ts` `.js` | Nine games in `GAME_ORDER`; `NIGHT_END` and its Undo; schema 3 with a migration; Arwen under one name, at entry and in older saves; self-tests updated |
| `src/games.ts` `.js` | Catalogue, scoring and play logic for the nine games; Santa heats; the new Mic; the four room games as host-only state; rules demos; room mapping; Touchdowns removed |
| `src/main.ts` `.js` | Host flows and tables for the new and changed games; the saved game clock; End game; the dock comes back after a cut-short line |
| `src/announcer.ts` `.js` | The generated script table (305 lines) |
| `docs/elevenlabs-lines.txt` | Final nine-game recording list |
| `docs/elevenlabs-cues.json` | New: the API-ready list |
| `docs/announcer-script.md` | Rebuilt for nine games |
| `docs/materials-and-setup.md` | New: props, quantities, reuse, what the host taps, reset between games |
| `docs/milestone-3.md` | New: this note |
| `docs/animated-instructions.md`, `backdrop-list.md`, `backdrop-art-direction-v2.md`, `swap-sell-mechanics.md`, `full-build-prompt-and-resources.md`, `claude-starter-prompt.md`, `winner-screen-plan.md`, `README.md` | Brought up to nine games and 90 points |
| `docs/milestone-1.md`, `milestone-2.md`, `morning-report-dec15.md` | A one-paragraph banner marking them as the historical six-game record; otherwise left as written |
| `docs/player-flow.md` | Arwen listed under one name; entry asks for a name, not a full name |
| `docs/verify-m1.mjs`, `verify-m2.mjs` | Extended for nine games, the room games, the API list and the name correction |
| `music.js` | Comments only: which game uses which track (the app does not load this file) |
| `assets/music/README-music-links-and-credits.md` | The "use it for" column only: track 06 is Ball Roll, track 07 is Game 9 |

No image, audio or video file changed, and none was added. The music credits table is the only file under `assets/` in this push, and only its game labels changed.

## How to run and check

```
npx -p typescript tsc -p tsconfig.json
node docs/build-cues.mjs --check
node docs/verify-m1.mjs && node docs/verify-m2.mjs
```

Results on the delivered files are in the handoff message that came with this push.

A save from the six-game version: if no game had started, the cast and teams carry over into nine games; if a night was under way, the save is set aside (kept under a quarantine key, reported, never guessed at) and the app starts clean.

## Not done, on purpose

- No ElevenLabs audio. peet generates it from `docs/elevenlabs-cues.json` with his own key.
- No new backdrops or music. Tic Tac Toe, Chopstick Cup and Wrap a Teammate borrow rooms 03, 04 and 02; Ball Roll uses room 06, which the removed game left free. The spare copy `assets/backdrops/backdrop-06-touchdowns.webp` still carries the old name on disk; the app does not load it and it is the team's file to rename or delete.
- No way to remove a contestant mid-night was added (there was none before either).
