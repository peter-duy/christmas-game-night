# Animated Instructions — Requirement

Kevin, Dec 14, 2026: **each step/game plays the instruction voiceover while an animation of the game being played renders on screen.**

The announcer never explains into a static screen. Every instruction beat has a matching animated demo, so guests learn by watching and listening at the same time.

## How it works

- Each game intro is a short animated demo loop (roughly 10–20 seconds) built with CSS/SVG/canvas animation in the page. No video files, no downloads, works offline.
- The animation is beat-synced to the narration: when the announcer says a rule, the animation shows that exact action. Captions show the same line in giant text.
- Animation uses simple stylized figures/props in Team Santa red and Team Grinch green, or the players' own 3D renders where practical. Props match the real props in the room.
- The demo plays once through with narration, then can loop silently on the Ready screen until Kevin taps Begin.
- Replay button restarts narration + animation together from the top. Skip jumps both to Ready.
- Reduced-motion mode swaps animation for static step frames that still advance with each spoken line.
- Animation never blocks play: if anything stalls, captions + voice continue and Kevin can tap through.

## Eight-game update (Dec 16, 2026). This section wins over anything older on this page.

The show is eight games and 80 points. The games count 1 to 8 in the order below.

- **Game 4, Team Tic Tac Toe: winner only.** The teams play the cup-flip relay on the floor board by themselves. The host taps one button when it is over: Santa wins 7-3, Draw 5 each, or Grinch wins 7-3. No flipper prompts, no Next flipper, no board clock, no extra boards.
- **Game 5 is called Ball Roll.**
- **Game 6 is Chopstick Cup.** Players use chopsticks to move items from the pile into their team's cup. Fifteen seconds per person, a count after every pair entered by the host, the app keeps the tally and splits the ten by items per player. No cups on hands, no bowls.
- **Game 8, Grab the Mic.** The app picks the singer and shows a word. The word is only a spark and does not have to be sung. The singer gets ten seconds to think, then sings three words of any real song. No song, a repeated song or silence gives the other team one five-second steal. Songs landed split the ten.

The demos follow these rules: Tic Tac Toe has no clock frame; Chopstick Cup shows two cups, the pile and the label "Chopsticks only"; Grab the Mic shows a ten-second think ring and "Then 3 words of any song". 56 frames in all.

## Per-game animation beats

### 1. Christmas Rock Paper Scissors
Two figures face off. Three gesture icons animate in sequence: Santa fist, Reindeer antlers, Elf ears. Matchup demos play: Santa crushes Elf, Elf outsmarts Reindeer, Reindeer stops Santa, each with the winning icon stamped. Then a best-of-three mini bracket animates to a champion.

### 2. Match the Cup
Eight boxes A–H on screen. A hand cursor picks two boxes, they flip: no match, flip back. Picks two again: matching candy canes, confetti, +2 stamp. Majority bonus line: 2 a pair, +2 for most pairs.

### 3. Candy Cane Sniper
Side view: figure tosses a mini candy cane in a dotted arc into the bucket, it stays in, Hit stamp. Second toss bounces off the rim and out, Miss stamp. Foot crossing the tape line shows a fault stamp. Hit-rate scoring bar fills for both teams.

### 4. Team Tic Tac Toe (played on a real grid; the demo shows how)
A cream 3 by 3 grid in the middle, an X and an O already on it: a real grid on the floor, Santa is X, Grinch is O. A figure of each team either side, a cup on the table edge. The cup flips and lands upside down, green tick, an X goes down in the centre square. The other figure flips, the cup falls on its side, red X, no marker, the turn passes. Three X in a diagonal light up gold: three in a row wins the board. A ring with a 4: four minutes a board, no line is a draw. Score card: most boards 7, other team 3. This grid appears in the rules only. During the game the screen shows who flips next and the clock; the board is the one on the floor.

### 5. Ball Roll (played on a real table)
A table seen from above with three bands at the far end labeled 1, 2 and 3, the 3 in gold at the very edge. A figure at the near end rolls the ball: it stops in the 2, green tick. Second roll goes off the far edge, red X, zero. Third shot is in the air above the table, red X: a roll, not a throw. Score card: team average splits the ten.

### 6. Chopstick Cup (a real relay)
A cup for each team at the ends of the table, a pile of items in the middle (label: the host picks the items, marshmallows for example). A figure of each team with chopsticks, label "Chopsticks only". A ring shows 15 while each carries items from the pile to their own cup. Time: both figures dim, the host counts each cup and enters it, next teammate. An item on the floor carries a red X: dropped items do not count. Score card: items per player split the ten.

### 7. Wrap a Teammate
A gift coaster for each team: paper and tape. One figure of each team stands in the middle as the gift, two teammates either side reach in to wrap, label 2:00. Two safety frames, each on its own spoken line and each with a red X and a red label: face, mouth, nose and neck never covered; tape on paper only, never skin or hair. Then hands off, the host judges, green tick over one side. Score card: winner 7, other team 3, tie 5 each.

### 8. Grab the Mic (the app names the singer)
Mic centre stage, a word card face down. One figure steps up to the mic while the other team's figure waits dimmed: the app picks the singer. The card flips to the word. A ring shows 10 beside it: ten seconds to think, then three words of any real song. Miss demo: the singer dims, the other figure reaches for the mic with its own five-second ring, one steal. Score card: songs landed split the ten.

## Universal beats (every game)

1. Title card animates in over the game's backdrop.
2. Setup animation: props appear where they go in the room.
3. Positions animation: figures move to starting spots.
4. Rules demo: the per-game animation above, synced to narration.
5. Penalty demo: the invalid move, stamped, while announcer explains it.
6. Scoring animation: points fly into the lower-third tracker.
7. Standings reveal, countdown, Begin.

## Implementation notes

- One animation timeline per game, driven by the same beat list that drives narration and captions, so voice, text, and motion cannot drift apart.
- Beats advance on speech-end (or watchdog timeout), on the same scheduler as every other spoken beat.
- Keep animations lightweight: transform/opacity only, 60fps on iPhone, no layout thrash, assets reused from backdrops and renders.
- Every animated cue has a caption equivalent; nothing is communicated by motion alone.

## How the demos are built

- Every one of the eight games has a demo, and every demo frame is one spoken line: 56 frames in all. `docs/verify-m2.mjs` fails if a game's frames and its instruction lines ever stop matching one for one, in order.
- The frames live in `DEMOS` in `src/games.ts` as short pose strings ("who, where, doing what"), so a line can be reworded in `docs/elevenlabs-lines.txt` without touching the animation, and a frame can be re-posed without touching the script.
- Four small pieces were added for the room games, all drawn in CSS or with an icon the page already had, so there are no new image files: a tic-tac-toe grid, a ping pong ball (also used as a marshmallow), the table with its three zones, and a gift.
- **Those pieces are for the rules demo only.** Games 4 to 7 are played in the room. Once a game starts, the screen shows the host's view (who is up, the clock, the tally, the buttons) and nothing that could be mistaken for a board to play on.
- Wrap a Teammate's two safety lines (`GAME8-SAFE-01`, `GAME8-SAFE-02`) are frames of their own, and the same rule stays on the table for the whole two minutes.
