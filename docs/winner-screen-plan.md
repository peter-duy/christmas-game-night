# Winner Screen — Full Plan (Kevin, Dec 14 evening)

Question: how to build a custom screen that only shows the winners.

## Core idea

Do NOT pre-make winner images for every possible outcome. Build ONE dynamic winner stage in code. The backdrop (backdrop-09 podium celebration) is fixed art. Everything on it — which team, which players, MVP, final score — is filled in live from game state at the finale. Any outcome works, including swaps and sells, because the screen reads the final roster, not the starting one.

## What the screen shows, in reveal order

1. Lights down, drumroll, announcer: "And the winners of the North Pole Games are..."
2. Final score plaques flip in: Team Santa X — Team Grinch Y.
3. Winning team name explodes in with team color, icon, pattern. Confetti burst, fireworks layer over backdrop.
4. ONLY the winning team's players appear: their renders (3D or pixel per toggle) rise onto the podium steps, center player largest, staggered pop-in with spring, name plates under each, gold rim light, floor shadows and reflections.
5. MVP spotlight: top MVP credit player scales forward center with a crown/trophy badge and "MVP" stamp, announcer names them. Shared MVP: both spotlighted.
6. Losing team gets one gracious beat: small "Great game" plaque, no renders on podium. Betrayal recap line if swaps/sells happened: who swapped, who sold, narrator teases.
7. Final buttons: Play Again (same teams), Reshuffle Teams, Photo Moment (freeze frame, hide buttons for screenshots), End Night.

## How it is built

- State: score ledger derives final team totals; roster state holds each player's FINAL team (after swaps), MVP credits, swap/sell history. Winner screen is a pure function of that state.
- Layout: CSS grid podium, player count flexible 4-7 per team, renders scale to fit, center-out ordering by MVP credit.
- Animation: CSS transforms/opacity only — staggered rise, confetti canvas burst, snow foreground, spotlight sweep, plaque flips. Reduced-motion mode: static podium, no confetti motion.
- Announcer: script cues FINALE section, dynamic name/score lines via device voice or pre-generated variants, captions always.
- Toggle: 3D/pixel art swap applies here too, same layout.
- Tie after Grab the Mic (Game 8), or when the host ends the night early on a level score: sudden-death Mic word resolves first; winner screen never shows a tie.
- Photo Moment: one tap hides HUD/buttons, perfect TV screenshot of the winning team on the podium.

## Build steps

1. Claude Milestone 1: stage, state, ledger, draft, scoreboard (running).
2. Games 1-6 with animated instructions, swap/sell beats.
3. Winner screen component reading final state, podium layout for 4-7 renders, MVP spotlight, confetti, announcer cues.
4. Test with fake outcomes: Santa wins, Grinch wins, swapped player on winning team, seller on winning team, shared MVP, 8-player and 14-player rosters.
5. Playtest Dec 18, freeze.
