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

## Per-game animation beats

### 1. Santa Says
Figure with hands on head. Command text pops: "Santa says... touch your nose" — figure touches nose. Fake-out: "Grab the cup" without "Santa says" — figure starts to move, freezes, red X stamp, announcer explains the sit-out penalty. Then "Santa says grab the candy cane" — figure lunges and grabs the candy cane, green check, +2 points stamp.

### 2. Christmas Rock Paper Scissors
Two figures face off. Three gesture icons animate in sequence: Santa fist, Reindeer antlers, Elf ears. Matchup demos play: Santa crushes Elf, Elf outsmarts Reindeer, Reindeer stops Santa, each with the winning icon stamped. Then a best-of-three mini bracket animates to a champion.

### 3. Match the Cup
Six boxes A–F on screen. A hand cursor picks two boxes, they flip: no match, flip back. Picks two again: matching candy canes, confetti, +3 stamp. Majority bonus line animates a third pair lighting up.

### 4. Candy Cane Sniper
Side view: figure tosses a mini candy cane in a dotted arc into the bucket, it stays in, Hit stamp. Second toss bounces off the rim and out, Miss stamp. Foot crossing the tape line shows a fault stamp. Hit-rate scoring bar fills for both teams.

### 5. Christmas Touchdowns
Figure behind a glowing tape line leans far forward, places an ornament, holds still while a 3-second ring counts down, distance measurement line draws out in inches. Second demo: hand touches floor, invalid stamp. Team average bars compare.

### 6. Grab the Mic
Word card flips in huge, timer ring starts, figure lunges and grabs the mic, music notes burst, Correct stamp. Wrong-answer demo: freeze stamp on the singer, other team steals. Final round card glows gold for double points.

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
- Beats advance on speech-end (or watchdog timeout), same scheduler as Santa Says commands.
- Keep animations lightweight: transform/opacity only, 60fps on iPhone, no layout thrash, assets reused from backdrops and renders.
- Every animated cue has a caption equivalent; nothing is communicated by motion alone.
