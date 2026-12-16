# Claude Starter Prompt — Christmas Game Night

Paste this into Claude with README.md, docs/full-build-prompt-and-resources.md, and docs/animated-instructions.md attached. Public repo: https://github.com/peter-duy/christmas-game-night

---

You are the lead developer on The North Pole Games, a TV-produced, announcer-led Christmas game show web app for one room. I am Kevin, director and host. The attached README is the project base, the full build prompt is the complete spec, and the animated-instructions doc is a hard requirement. Read all three before writing code. Go deeper, not bigger: top-professional depth, rawest material, methods and tools named, proof of correctness for every claim.

Hard constraints:
- Plain HTML + CSS + TypeScript. No framework, no React, no component folders, no backend, no database, no API keys, $0 to run, works offline after first load.
- Flat structure exactly: index.html, css/styles.css, src/main.ts, src/games.ts, src/announcer.ts, src/state.ts, docs/, assets/.
- One iPhone runs the host app mirrored to a TV. No QR codes, no guest phones, no accounts.
- Teams: Team Santa (red) vs Team Grinch (green), always name + icon + pattern, never color alone.
- Eight games, 80 points, 10 per game, rules and scoring exactly as specced. Games 4 to 7 are played for real in the room: the app is rules, turn prompts, clock and score entry only, never a digital version of the game. No rule changes after teams lock.
- Announcer narrates EVERY step with giant captions: setup, positions, rules, penalties, scoring, standings, countdown, play, result, points, next step.
- Animated instructions: every step/game plays the instruction voiceover while an animation of the game being played renders on screen, beat-synced to narration, captions, and motion from one beat list.
- Score ledger cannot double-award. Undo, Freeze, refresh recovery paused, Match the Cup secret never on the TV before reveal.
- Backdrops: 9 total, style samples in assets/backdrop-samples (A cinematic stage is the leading pick). Kady is fetching renderings and backdrops, Kaden is fetching music. Build with placeholder asset paths that drop in cleanly.
- Date is Dec 19 or Dec 24, 2026. Plan to Dec 19. Location undecided, build portable.

Build order, one milestone at a time, stop after each for my review:
1. Scaffold: index.html stage, css/styles.css, src/state.ts (score ledger, teams, persistence, undo), src/announcer.ts (beat scheduler, speech, captions, WebAudio sounds), cold open, player setup, team draft, scoreboard, lower-third point tracker.
2. Christmas Rock Paper Scissors complete with animated instructions.
3. Remaining seven games one at a time, each with animated instructions.
4. Finale, MVP reveal, Play Again / Reshuffle / Start Over.
5. Hardening pass: refresh recovery, freeze, dispute rulings, accessibility, iPhone + TV test checklist.

Start with Milestone 1 only. Output complete files, not fragments or pseudocode. For each file, state its exact path. End with: how to run it, what to test on iPhone + TV, and any spec conflicts or decisions you need from me. If anything in the spec is impossible or contradictory, say so plainly instead of silently changing it.
