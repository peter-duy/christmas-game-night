# Grandfather Joe audio: file names the app understands (v19)

For peet, who generates the clips. The app reads one file, `assets/audio/manifest.json`, and works everything out from the file names in it. There are no other fields to fill in.

```json
{ "clips": ["OPEN-01.mp3", "OPEN-01~2.mp3", "ENTRY-04__kev.mp3", "ENTRY-04.s1.mp3", "VAL__name__arwen.mp3"] }
```

Rules that apply to every file:

- Every file sits in `assets/audio/` and is listed in `clips`. A file that is not listed is never played.
- The cue id part is written exactly as in `docs/elevenlabs-lines.txt` (upper case). Everything after it is lower case. File names are case-sensitive on the live site.
- Values are written as a slug: lower case, letters and digits, everything else becomes one hyphen. `Twenty-six` is `twenty-six`, `Hands on knees` is `hands-on-knees`, `Arwen` is `arwen`.
- A missing or broken clip is never an error. The app moves down the list below and ends at the device voice.

## What the app plays for a line, best first

1. **The whole line, recorded for these exact values.** `<CUE-ID>.mp3` for a fixed line, `<CUE-ID>__<value>_<value>.mp3` for a line with placeholders, the values in the order they appear in the line and joined by `_`.
2. **The line in pieces**, when the whole line is not there but every piece is (see below).
3. **The device voice.**

The app never mixes: if one piece is missing, the device voice says the whole line.

## 1. Whole lines with values

| Line | Values | File |
|------|--------|------|
| `ENTRY-04` Identity confirmed. Welcome, {nickname}! | Kev | `ENTRY-04__kev.mp3` |
| `ENTRY-04` | Arwen | `ENTRY-04__arwen.mp3` |
| `GAME5-RESULT-01` Three in a row! Team {team} takes the board! | Santa | `GAME5-RESULT-01__santa.mp3` |
| `BOARD-02` Team Santa, {santa_points_words}. Team Grinch, {grinch_points_words}. | twenty-six, twenty-one | `BOARD-02__twenty-six_twenty-one.mp3` |
| `GAME9-LIVE-01` {nickname}, the mic is yours. Singing for Team {team}. | Arwen, Grinch | `GAME9-LIVE-01__arwen_grinch.mp3` |

This is the best-sounding form and the one to use wherever the number of combinations is small: names (one clip per contestant per name line) and team lines. The value clips already on main use it.

**Names are nicknames.** The value is the nickname shown on the chip: `kev`, `tali`, `my`, `arwen`, and so on. Arwen is `arwen` everywhere; there is no file with a second name for her and the app will never ask for one.

## 2. More than one take of the same line

Add `~2`, `~3` … up to `~9` before `.mp3`. The plain file is take 1.

```
OPEN-01.mp3      OPEN-01~2.mp3      OPEN-01~3.mp3
GAME5-RESULT-01__santa.mp3      GAME5-RESULT-01__santa~2.mp3
```

- Number them without gaps. `~3` without `~2` is not used.
- The app plays the takes in a fixed shuffled order, uses every take once before any comes round again, and never plays the same take twice running. The order is the same every night, so a rehearsal sounds like the show.
- Takes work on whole lines, on value lines and on pieces.

## 3. A line in pieces (for lines with too many combinations to record whole)

A line with placeholders can be cut where the placeholders are.

- Each stretch of fixed words is a numbered piece of that cue: `<CUE-ID>.s1.mp3`, `<CUE-ID>.s2.mp3`, counted from the left. A stretch that is only punctuation is not a piece and gets no file.
- Each placeholder is a **value clip** shared by every cue:
  - a contestant's name: `VAL__name__<nickname>.mp3`
  - anything else (a team, a number in words, a count): `VAL__say__<value>.mp3`

| Line | Pieces, in the order they are played |
|------|--------------------------------------|
| `ENTRY-04` Identity confirmed. Welcome, {nickname}! | `ENTRY-04.s1.mp3` ("Identity confirmed. Welcome,") + `VAL__name__kev.mp3` |
| `BOARD-02` Team Santa, {santa_points_words}. Team Grinch, {grinch_points_words}. | `BOARD-02.s1.mp3` ("Team Santa,") + `VAL__say__twenty-six.mp3` + `BOARD-02.s2.mp3` ("Team Grinch,") + `VAL__say__twenty-one.mp3` |
| `GAME9-LIVE-01` {nickname}, the mic is yours. Singing for Team {team}. | `VAL__name__arwen.mp3` + `GAME9-LIVE-01.s1.mp3` ("the mic is yours. Singing for Team") + `VAL__say__santa.mp3` |

Notes for recording pieces:

- Record each piece so it can be followed by anything: end fixed pieces on the last word with the voice still up, and keep silence at both ends under a tenth of a second. The app plays the pieces back to back with no gap of its own.
- A name clip is used in the middle and at the end of lines. One neutral take per contestant is enough; add `~2` for a livelier one if wanted.
- Numbers are needed as words, `zero` to `eighty` covers every score in an 80-point night. Counts and points use the same clips.
- Placeholders that count as names: `{nickname}`, `{entered_name}`, `{player_a}`, `{player_b}`, `{mvp_nickname}`, `{names}`. A list of names (`{names}`) is one value, so it only works in pieces if that exact list was recorded; leave those lines to the device voice.

## What to generate first, if anything

Nothing new is required: every line already has a clip or the device voice. In order of how much it is heard:

1. `ENTRY-04__<nickname>.mp3` and `ENTRY-06__<nickname>.mp3` for the twelve contestants (the welcome at the scanner).
2. `VAL__name__<nickname>.mp3` for the twelve, plus `.s1`/`.s2` pieces for the turn calls (`GAME4-LIVE-01`, `GAME6-LIVE-01`, `GAME9-LIVE-01`).
3. `VAL__say__zero.mp3` to `VAL__say__eighty.mp3` and the pieces of `BOARD-02` and `FINALE-02` for the scores.

## How the app loads clips (so the timing is understood)

- Clips are decoded ahead of need: everything for entry, scanning and the ready check as soon as sound is unlocked, then the opening speech and the draft, then one game at a time. Every step also prepares all of its own lines when it starts, value clips and pieces included.
- The phone keeps about 200 seconds of decoded audio (roughly 40 MB). The clips used longest ago are dropped first and are simply decoded again if they come back.
- A clip that is still not ready 0.65 seconds after its line starts is skipped for that line and the device voice says it. The clip keeps loading and is used next time.
- Nothing on screen waits for audio. The scan, the draft and the clocks keep their own time.

## What to generate for v19 (eight games)

`docs/elevenlabs-cues.json` has two lists made for this:

- `generate_now`: 18 clips, each with its exact `text` and target `file`. 10 replace a clip whose words changed (seven game titles, which now count one to seven, and the three lines that say how many games and points there are: `INTRO-05`, `FINALE-01`, `APP-HUB-PLAN-01`) and 8 are new file names (the "up next" lines under their new game numbers). A file of the same name is replaced. The clips made for v18 (Tic Tac Toe, Ball Roll, Chopstick Cup, Grab the Mic) are right as they are and are not asked for again.
- `delete_files`: 273 clips on main that no line uses any more: every `GAME1-` and `APP-SANTA-` clip of the game that was removed, and the old variants of other lines (the "up next" lines under the old game numbers among them). Remove them from `assets/audio/` and from the manifest.

**Cue ids did not move.** The eight games count one to eight on screen and in Joe's words, but their cue ids and clip names are the ones already recorded: `GAME2-` is Christmas Rock Paper Scissors through to `GAME9-` for Grab the Mic. Nothing has to be renamed.

**Mark the manifest when they are in.** So that Joe never says an old rule or an old game number, v19 does not play any clip of the 10 reworded lines until the manifest says the new takes are there:

```json
{ "words": "v19", "clips": ["OPEN-01.mp3", "..."] }
```

Without `"words": "v19"` those 10 lines are spoken by the device voice, with the right words. Everything else plays from Joe as before. So the order does not matter: code first or audio first, the show is correct either way; it sounds best once the 18 clips and the `words` field are both in. The manifest on main says `"words": "v18"` today; change it to `"v19"` when the 18 are in. Clips left in `assets/audio/` that are on the delete list are never played; deleting them only saves space.
