# Christmas Game Night — Backdrop List (9 total)

For Kady (Design & Media). Nine backdrops cover the whole show, all eight games included (see the table at the end for which room each game uses). The app puts title text, captions, avatars, and the point tracker on top, so every backdrop needs a calm, darker center and detail pushed to the edges.

## Specs for every backdrop
- Size: 1920 x 1080 minimum, 16:9
- Format: PNG or WebP, sRGB
- No text, no logos, no player faces baked in (the app adds those)
- Darker, low-detail center so white captions and avatars stay readable
- Detail and bright elements at the edges and corners
- Consistent style across all 9: deep green, cream, red, gold, premium TV game show, not clip-art
- Team-neutral unless noted: Team Santa red and Team Grinch green both need to read on top

## The 9 backdrops

### 1. Opening + Player Selection
File: `backdrop-01-opening-selection.webp`
Grand Christmas stage, deep green curtain or arched proscenium, gold trim, spotlight beams, gentle falling snow, empty center stage. Used for the cold open, player introductions, and the team draft. Split red Santa / green Grinch lighting at the left and right edges so the draft moment reads without needing a separate backdrop. No copyrighted character art, colors and props only.

### 2. Game 7 — Wrap a Teammate (the lodge)
File: `backdrop-02.webp`
Cozy North Pole lodge room, big red armchair at the edge, warm fireplace glow on one side, props at the bottom corners. Center stays clear for the two gifts and the clock.

### 3. Game 1 — Christmas Rock Paper Scissors (also Game 4 — Team Tic Tac Toe)
File: `backdrop-03-rps.webp`
Versus arena: two facing spotlights left and right, snowy tournament stage, Santa fist, reindeer antlers, and elf ears as subtle icons in the corners. Center divide clear for the VS moment.

### 4. Game 2 — Match the Cup (also Game 6 — Chopstick Cup)
File: `backdrop-04-match-the-cup.webp`
Mysterious gift vault or Santa's workshop shelves with wrapped boxes and cups along the edges, moody teal-green light, sparkle accents. Eight boxes appear in the center in the app, so keep the middle empty and darker.

### 5. Game 3 — Candy Cane Sniper
File: `backdrop-05-candy-cane-sniper.webp`
Snowy target range at dusk, candy cane striped poles, bucket or stocking target glowing at the far end, string lights overhead, lane lines leading to center. Aim and precision energy, no weapons, candy canes only.

### 6. Game 5 — Ball Roll
File: `backdrop-06.webp`
Snowy stadium field at night, stadium lights, falling snow, a wide open floor. It was painted for a game that is no longer in the show and is now the Ball Roll arena: sporty, wide, center open. If Kady repaints it, a long table under the floodlights would suit the game better; the app only needs the file name `backdrop-06.webp`.

### 7. Game 8 — Grab the Mic (the finale game)
File: `backdrop-07-grab-the-mic.webp`
Concert stage, vintage microphone silhouette at one edge, music notes and stage lights, crowd bokeh at the bottom, most energetic backdrop of the set. The word appears huge in the center, so center must stay dark and clean.

### 8. In Between Matches + Scoreboard
File: `backdrop-08-scoreboard.webp`
Scoreboard wall in a cozy snowy lodge or North Pole control room: framed leaderboard panels at the edges, fireplace or string-light glow, calm center where standings, points, and next-game info appear. Used after every game and during breaks, so it should feel like a breather, not another game stage.

### 9. Final Winner Page
File: `backdrop-09-final-winner.webp`
Winner's stage, three-tier podium silhouette at bottom center, confetti in the air, gold fireworks or light bursts in the corners, deep green and gold. Winning team's renders stand on the podium in the app.

## Delivery checklist for Kady
- [ ] All 9 backdrops at 1920 x 1080, WebP or PNG
- [ ] Consistent style, colors, and lighting across the set
- [ ] No text or faces baked in
- [ ] Center of each image dark and calm enough for white captions
- [ ] Files named exactly as listed above, in one shared folder

## Which room each of the eight games uses

Two games borrow the room of an earlier game, and its music with it, chosen so that no two games in a row are played in the same room. The mapping lives in one place in the code: `GAME_SCENE` in `src/games.ts`.

| Game | Backdrop |
|------|----------|
| 1 Christmas Rock Paper Scissors | 03 |
| 2 Match the Cup | 04 |
| 3 Candy Cane Sniper | 05 |
| 4 Team Tic Tac Toe | 03 (the versus arena) |
| 5 Ball Roll | 06 (the stadium) |
| 6 Chopstick Cup | 04 (the workshop shelves) |
| 7 Wrap a Teammate | 02 (the lodge) |
| 8 Grab the Mic | 07 |

If Kady later paints rooms for Games 4 and 6, add them as `backdrop-10` and `backdrop-11` and point `GAME_SCENE` at them; nothing else needs to change.
