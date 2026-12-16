# Christmas Game Night — Full Build Prompt, Add-Ons, and Resources

Locked Dec 14, 2026. This is the complete package: what to gather before prompting, the one-shot build prompt, the announcer addendum, and the acceptance checklist. Nothing else is needed.

**Updated Dec 15, 2026 (Kevin): the show is now nine games and 90 points.** Games 1 to 4 keep their order; Team Tic Tac Toe, Ball Roll, Chopstick Cup and Wrap a Teammate are Games 5 to 8; Grab the Mic is the finale as Game 9. Those four new games are played for real in the room: the app gives the rules, the turn prompts, a clock where needed and score entry, and never a digital version of the game. Santa Says is played in team heats and a final, and in Grab the Mic the app names the singer from a shuffled bank of twenty words. The rules, the props list and the totals below have been brought up to date in place. The full props list with quantities and the reset between games is in [`materials-and-setup.md`](materials-and-setup.md); what changed and why is in [`milestone-3.md`](milestone-3.md).

---

## V18 update (Dec 15, 2026, late): five games changed. This section wins over anything older on this page.

- **Game 1, Santa Says: head-to-head grab heats.** A heat puts the same number of players from each team, up to four a side, in a ring around small items, one fewer than the players. The app calls the ten commands and ends every burst with a grab; one grab in four is a trap. After a true "Santa says grab" the host taps whoever came up empty and takes one item away; anyone who moves on a trap is tapped out too. Last one in wins the heat. One heat, or two heats won by the same team: that team takes 7, the other 3. Two heats won by different teams: the two winners play a final for it. Heat structure by team size: 2, 3 or 4 a side is one heat; 5 is 3 v 3 and 2 v 2; 6 is 3 v 3 twice; 7 is 4 v 4 and 3 v 3; 8 is 4 v 4 twice. With teams one apart (5 v 4, 6 v 5, 7 v 6) the heats are the same as for the larger team and one player of the smaller team, picked by the app, plays in both heats, so every heat is even and everyone plays.
- **Game 5, Team Tic Tac Toe: winner only.** The teams play the cup-flip relay on the floor board by themselves. The host taps one button when it is over: Santa wins 7-3, Draw 5 each, or Grinch wins 7-3. No flipper prompts, no Next flipper, no board clock, no extra boards.
- **Game 6 is now called Ball Roll.** Same game, same scoring.
- **Game 7 is now Chopstick Cup.** Players use chopsticks to move items from the pile into their team's cup. Fifteen seconds per person, a count after every pair entered by the host, the app keeps the tally and splits the ten by items per player. No cups on hands, no bowls.
- **Game 9, Grab the Mic.** The app picks the singer and shows a word. The word is only a spark and does not have to be sung. The singer gets ten seconds to think, then sings three words of any real song. No song, a repeated song or silence gives the other team one five-second steal. Songs landed split the ten.

## PART 1 — RESOURCES YOU NEED BEFORE PROMPTING

### A. Player photos (send all before building)
For each player, one photo that is:
- Just them, nobody else in frame
- Face clearly visible, looking at the camera
- Head and shoulders, not full-body from far away
- Good light, no sunglasses, no hat covering the face
- Original photo, not a screenshot of a photo
- JPG or PNG preferred, HEIC acceptable
- Everyone pictured has agreed to become a 3D-style character on the TV

### B. Player info (copy, paste, fill in)
```text
Player 1 name:
Say it like: (only if tricky to pronounce)
Photo attached: yes

Player 2 name:
Say it like:
Photo attached: yes

(Repeat for every player. 6–12 players is the sweet spot, 16 max, even number cleanest.)

Keep together: (must be same team, or "none")
Keep apart: (must be opposite teams, or "none")
Anyone need seated versions of the physical games: (names or "none")
Kids playing: yes / no
Are you playing too, or only hosting: playing / hosting
TV connection: AirPlay mirroring / HDMI / not sure
Hosting: private version only I can open / GitHub Pages link
```

### C. Props to have in the room
Full list with quantities, what is reused from game to game, and the reset between games: [`materials-and-setup.md`](materials-and-setup.md). In short:
- 10 identical plastic party cups: 8 are the Match the Cup covers labeled A through H (the screen calls them boxes), then 2 become the flip cups and 4 the hand cups; 2 spare
- Mini candy canes (a box: 2 to hide, the rest for tossing), 2 shatterproof ornaments, 2 small gifts and 2 small cups to hide
- A bucket or stocking
- Painter's tape: throwing line, a 3 by 3 grid on the floor (the real Tic Tac Toe board), three zones on the table
- 5 X markers and 5 O markers
- A table, 2 ping pong balls, 2 bowls
- Small items to collect in Chopstick Cup, the host's choice, for example a bag of marshmallows
- Wrapping paper (2 rolls a team) and tape (1 roll a team), no scissors
- A microphone or mic prop
- Optional: small prize for the winning team

### D. Tech you need
- iPhone (runs the app, plays the announcer voice)
- TV with AirPlay mirroring or HDMI
- Nothing else: no QR codes, no guest phones, no accounts, no downloads, no API keys

### E. Stack and cost (already decided)
- HTML + CSS + JavaScript single-page web app, no backend, no database
- Web Speech API for the announcer, WebAudio for sound effects
- localStorage for game state, IndexedDB for photos/renders
- Player renders generated before the build and bundled as WebP assets
- $0 to run: free hosting, free device voice, generated sound effects
- Works offline after first load; guests just watch the TV and play

---

## PART 2 — THE ONE-SHOT BUILD PROMPT

Copy everything between BEGIN PROMPT and END PROMPT, attach the player photos and filled-in player info, and send it as one message.

----- BEGIN PROMPT -----

Build a complete Christmas Game Night Host Console as one polished single-page web app in HTML, CSS, and JavaScript. No backend, no database, no API keys, no login, no follow-up questions, no dead ends. I will run it from one iPhone mirrored or HDMI-connected to a TV. It must work offline after first load and start to finish with no setup instructions. Do not deliver a plan, mockup, or partial demo. Choose the defaults below whenever anything is ambiguous and deliver the finished, tested app.

I am attaching one photo per player plus their names before this build. Generate one consistent 3D-style Christmas character render per player during the build, bundle them as local WebP assets keyed by player ID, and show me the full cast for approval before finalizing. No QR code anywhere. Guests never use their own phones.

PRODUCTION IDENTITY
- Original show identity, working title The North Pole Games. Calm, formal, unhurried announcer. Full TV production immersion: title cards, player numbers, rules read aloud, dramatic pauses, persistent point tracker. No copied Squid Game branding, music, costumes, or lines, only the production grammar.
- The announcer narrates EVERY step, not just round titles: setup, positions, rules, penalties, scoring, standings, countdown, live play, result, points, and next step. Every screen change has a spoken line plus a giant matching caption. If the screen changes and nothing speaks, that is a bug. The full Announcer Script Bible is included below and is mandatory.
- Persistent lower-third point tracker during play: Team Holly vs Team Snowflake, current score, points available this round, who is leading. Score changes animate only after the result reveal pause. Player status stamps on character cards: ACTIVE, SITTING OUT, FROZEN, WINNER. MVP standings stay hidden until the finale.

PRODUCT SHAPE
- Support 4 to 16 players. Teams are TEAM HOLLY (red, holly icon, diagonal-stripe trim) and TEAM SNOWFLAKE (green, snowflake icon, dotted trim). Never identify a team by color alone; always pair color with label, icon, and pattern, and keep every screen unambiguous in grayscale.
- Two display states. STAGE MODE is public and TV-safe: current game, prompt, captions, avatars, teams, score, timer, and one obvious primary action. HOST MODE holds setup, corrections, roster changes, skip/reset, and private information. On a mirrored device, Host Mode opens only by press-and-holding a corner control for 800ms and auto-closes after 10 seconds idle. Opening Host Mode must never reveal a secret; any secret peek requires press-and-hold and re-blurs on release.
- Design: deep green, cream, red, and gold game-show look. Clean and premium, not clip-art. At 1920x1080 the main prompt is at least 112px, captions at least 40px, score numerals at least 72px, player names at least 30px. On phones the main prompt is at least 44px and captions at least 18px. Essential text contrast at least 7:1. Keep critical content inside a 4vw/4vh TV safe area. Use 100dvh and safe-area insets. Layouts must work at 320x568, 390x844, 844x390, 768x1024, 1280x720, and 1920x1080. Never force a rotate-your-phone screen.
- One-handed host operation: the primary action on every gameplay screen sits in the bottom 22% of the viewport, is at least 72px tall on phones, and is labeled with its consequence, for example "Award 2 Points to Maya" or "Reveal Answer." Secondary controls at least 56px. Player-award tiles at least 64px and always show avatar plus name plus team label. No drag-only interactions; team swaps are tap-player, tap-destination. Destructive actions never sit beside Next, Play, or Award.

SEAMLESS FLOW
1. Start screen: title, Tap to Start, TV + sound check, mute, Reduce Motion toggle. The Start tap must create/resume the AudioContext inside the gesture, play a confirmation tone, and speak "Sound check. Santa is ready." Show one audio status: Voice ready, Sound effects only, or Captions only. Never block the game because text-to-speech is missing. Warn that Bluetooth audio can lag and the on-screen command is the official timing signal.
2. Cold open: lights-down screen, show title, chime, announcer: "Welcome, players. Nine games. Ninety points. One winning team."
3. Player introductions: each player introduced individually with their 3D render: "Player 01. Kevin." Player setup supports bulk-adding names, add/remove/edit, optional photo, optional "say it like" pronunciation. Duplicate names are allowed and disambiguated visibly.
4. Team draft ceremony: optional keep-together and keep-apart pairs entered before drafting; satisfy them or report impossibility before generating. Renders flip one at a time into Team Holly or Team Snowflake while the announcer names each assignment. Team sizes differ by at most one. Re-roll and tap-to-swap only before Lock Teams. Final rosters are read back before locking. After locking and starting Game 1, nobody changes teams except through the late-join/dropout rules.
5. Game hub: Round X of 10, both teams with all renders, live score, next game, supplies needed, and one big Start button.
6. Each game follows the universal beat sheet in the Script Bible: Title Card, Setup, Positions, Rules, Penalty, Scoring, Standings, Countdown, Live Play, Result, Points, Next Step.
7. Finale: winning team's renders on a podium, confetti unless reduced motion is on, final score spoken, round-by-round summary that reconciles with the score ledger, MVP, and only awards whose criteria were actually tracked. Buttons: Play Again With Same Teams, Reshuffle Teams, Start Over, each explained aloud before the host taps.

3D CHARACTER RENDERS
- Primary path: photos are attached before the build, so generate one 3D-style character per player during the build and bundle them as local assets keyed by player ID. If a player is added live at the party, place their uploaded photo immediately in a polished 3D-tilt Christmas character card with depth, shine, frame, shadow, and team lighting, and do not label it a generated 3D render. Illustrated initial avatars are the final fallback. Never pretend a static page can generate 3D likenesses at runtime without a real image-generation endpoint.
- Avatar creation is never blocking. The host can draft teams and start within 10 seconds of adding the last player. If generation is pending, failed, or exceeds 20 seconds, use the photo card or illustrated fallback and continue.
- Visual spec: one person, head-and-shoulders, centered, facing camera, eyes in upper third, cheerful expression, soft studio lighting, consistent stylized 3D animated-film rendering, team-neutral deep-green background, red/cream/gold Christmas sweater or scarf. Preserve hairstyle, hair color, skin tone, facial hair, glasses, and approximate age. No text, logos, extra people, props covering the face, or baked-in team color. Square 1:1 asset; the app adds team ring, name plate, glow, and podium treatment. Host approves each render with Use, Regenerate (maximum two), or Use Photo Instead.
- Before the first live photo upload, require one unchecked attestation: "I have permission from each person pictured, or their parent/guardian, to use their photo in this game." Process photos locally: orientation-correct, square crop editor with pan/zoom and face-safe preview, resize to maximum 768x768, re-encode WebP with JPEG fallback, target at most 180KB per avatar, strip EXIF/GPS. Never upload a photo to a third party without a separate explicit host action. No face recognition. Do not persist raw uploads after processing. If a format such as HEIC cannot be decoded, show a specific recovery message, never a blank avatar.
- One reusable PlayerAvatar component with roster, draft, VS, spotlight, scoreboard, and podium variants referencing the same stored asset. Preload and decode avatars before the draft and finale. Animate only transform and opacity. Respect prefers-reduced-motion. Faces are never cropped. Every avatar always displays the player's full name.

AUDIO HOST
- One central AudioDirector state machine owns all speech and sound effects. No game module calls speechSynthesis or WebAudio directly. It exposes speak(text, priority, interrupt), playSfx(name), cancelAll(reason), and replayLastInstruction(). Every utterance gets a monotonically increasing token; new instruction, mute, pause, skip, freeze, replay, or leaving a screen increments the token, cancels pending speech and timers, and stale callbacks are ignored. Audio never overlaps itself.
- Choose voices dynamically, never hard-code a required voice. Prefer a local en-US voice, then any local English voice, then default. Voice picker from actually available voices, test button, rate 0.85x to 1.10x defaulting to 0.97x, pitch 0.9 to 1.05. Intelligibility beats a fake Santa voice. Sentence-sized chunks of about 140 characters maximum; caption shows the chunk being spoken. Numbers spoken as words in standings. Player names use the "say it like" pronunciation when provided.
- Captions are authoritative: every instruction, command, countdown state, word reveal, and winner announcement appears simultaneously in large high-contrast text and stays until replaced. If audio and captions disagree, captions win.
- All sound effects generated locally with WebAudio: entrance chime, transition whoosh, countdown pulse, success sting, fail tone, buzzer, confetti pop. No external audio files. Master gain with limiter. Duck non-essential effects at least 12dB under speech. Only the final countdown tone, buzzer, and host mute/skip may interrupt speech. Separate Voice and Effects toggles plus master Mute. Master Mute cancels current and pending speech immediately; unmuting never replays stale commands.
- Countdown "Begin" is a WebAudio tone plus visual flash, never TTS. Replay repeats only the current step's explanation and never restarts a live timer, regenerates a word, reshuffles a secret, or creates a second scoring chance. Skip jumps past narration already heard. Short-rules mode on repeat nights.
- If TTS is unavailable or stalls over 1200ms, switch to captions-plus-beep mode with an on-screen notice and keep playing. Never block the game on voice.

SCORING ECONOMY
- Fixed 90-point night: each of the nine games has a maximum 10-point pool and may never award outside it. Display the pool before each game and exact points on Score Confirm. No comeback multipliers or rule changes after teams lock. Before Grab the Mic, if the championship is already clinched, announce it and keep scoring unchanged; finale stakes become MVP and pride.
- Separate MVP ledger that never changes team score: Santa Says heat win 1 and the final 2 more; RPS match win 1 and championship bonus 2; Match the Cup pair 1 to the host-selected decision-maker; Sniper hit 1; Tic Tac Toe 2 to the flipper whose turn it was when their team won a board; Ball Roll 1 for a two and 2 for a three; Chopstick Cup 2 for the best single turn; Wrap a Teammate 2 to the winning gift, or 1 each on a tie; Mic correct 1 and steal 1. MVP ties are shared. If team scores tie after Grab the Mic, sudden-death Mic word: each team nominates one singer, first clean grab plus correct line wins, wrong or late loses immediately, simultaneous grab replays with a new word.

GAME RULES
1. SANTA SAYS, 10 points: two team heats and a final. No props, an open floor. Team Santa's heat first with only Team Santa standing, then Team Grinch's heat. The app calls the commands by itself in bursts that get quicker; each command is scheduled only after the current utterance ends or a watchdog expires. Command pool: hands on heads, hands on knees, touch your nose, touch your shoulders, hands in the air, touch the floor, spin around, clap twice, point at Santa, freeze. About one command in three is a trap (no "Santa says"), no command repeats consecutively, and a stage always opens with a true "hands on heads". A player who moves on a trap, or obeys too slowly, is out: the host taps that player on screen. Last one standing wins the heat. The two heat winners meet in the final under the same rules. The champion's team takes 7 points and the other team 3. Host can hold the commands and start them again; nothing restarts by itself after a refresh.
2. CHRISTMAS ROCK PAPER SCISSORS, 10 points: Santa is a closed fist, Reindeer is an open hand with fingers spread as antlers, Elf is two raised fingers as pointed ears. Santa beats Elf, Elf beats Reindeer, Reindeer beats Santa. Single-elimination bracket, seeds shuffled, teammates separated in round one as much as mathematically possible, byes random and visibly labeled. Best of three, first to two throw wins; ties do not count. Throw simultaneously on "Shoot"; a visibly late throw loses that throw. After three consecutive ties, both players must change gestures. Host taps throw winner or Tie; app tracks throw score, advances winners, shows VS screens with both renders, records MVP credit. Team points by placement: champion's team 5, runner-up's team 3, each losing semifinalist's team 1. Eliminated players get a visible judge or consolation role that never affects score.
3. MATCH THE CUP, 10 points: eight boxes labeled A through H hide four pairs: two candy canes, two ornaments, two cups, two gifts, shown as icons. No real drinks. The app is the single source of truth and secretly randomizes pairs once. Physical boxes are empty labeled props unless Physical Mode is chosen before the game; in Physical Mode the app privately shows a placement map to one designated placer, requires "Hidden - Hide Map," and that placer cannot vote or communicate guesses. Teams alternate turns even after a match. The trailing team chooses first or second; if tied, the team that did not start the previous turn-based game chooses. On a turn the active team selects exactly two boxes; the app reveals both, removes and scores a matched pair for 2 points, or closes both after a miss. Game ends when all four pairs are found. Team with the most pairs gets 2 bonus points; two pairs each is 5-5. The secret is never rendered visibly in Stage Mode before reveal and survives refresh unchanged.
4. CANDY CANE SNIPER, 10 points: underhand toss into a bucket or stocking. Host sets and locks one throwing line and target before play; default distance 6 feet, shortened for the whole field before the first throw if needed. Every active player gets exactly three mini candy canes in alternating-team snake order. A hit counts only if the cane lands in the target and remains there at rest; bounce-ins count, rim-outs do not. Foot crossing before release is a fault: one retry per player, then it counts as a miss. Nobody retrieves until both players in the throwing pair finish. Lane clear, underhand only, never throw toward a person. Record Hit or Miss per attempt, never free-form totals. Distribute the 10 points in proportion to team hit rate, rounded by largest remainder; a 0-0 tie awards 5 each.
5. TEAM TIC TAC TOE, 10 points, PLAYED IN THE ROOM: a real 3 by 3 grid taped on the floor and real markers, Team Santa is X and Team Grinch is O. The app shows no board and never records where a marker went. A cup-flip relay: on a turn one player gets one flip of a cup standing on the table edge; it must land upside down. Only after a landed flip does that player place one of the team's markers on any empty square. A miss places nothing. Either way the turn passes to the other team and each team goes round its own players, so both teams always take the same number of flips whatever their sizes. The app names each flipper; the host taps Next flipper after every flip. Every board has a four-minute clock on the app. Three in a row wins the board; a full grid, or time running out with no line, is a draw. The host taps the result of each board: Santa, Grinch or Draw. Boards are played until everyone has flipped at least once: the game ends with the first board finished after that. The team with fewer flips starts a new board; level, the start changes hands. Most boards won takes 7 points and the other team 3; level is 5 each. Points are paid once, at the end.
6. PING PONG ROLL, 10 points, PLAYED IN THE ROOM: one table, three zones taped across the far end worth 1, 2 and 3, the 3 at the very edge. Everyone gets exactly one roll in alternating-team order. The ball must roll along the table from the near end: a throw or a bounce is zero. Where it stops is the score; short of the tape is zero, off the table is zero. The app names each roller and the host taps what the roll scored: 0, 1, 2 or 3. The app only keeps the tally; it shows no table. The ten points are split in proportion to each team's average roll (points divided by rollers), largest remainder, so a bigger team gains nothing; level averages, or nobody scoring, is 5 each.
7. CUP HANDS, 10 points, PLAYED IN THE ROOM: two bowls, one pile of small items in the middle of the table. The item is the host's choice; marshmallows are the example. One player from each team at a time, a cup over each hand, 15 seconds on the app's clock to carry items from the pile to their team's bowl using only the cups. Dropped items stay dropped; only what is in the bowl counts. Everyone gets exactly one leg; with unequal teams the larger team's last players go alone. The app names the players and keeps the clock; it simulates nothing. After every leg the host counts what each of the two players carried and enters both numbers; the app adds them to the team tallies, shown on screen, and the bowls are tipped back onto the pile. The ten points are split in proportion to items per player (team tally divided by team size), largest remainder; level, or nothing carried at all, is 5 each; one team carrying nothing is 0 to 10.
8. WRAP A TEAMMATE, 10 points, PLAYED IN THE ROOM: each team picks one teammate to be the gift; the host taps that player. Two rolls of wrapping paper and one roll of tape a team, no scissors. Two minutes on the app's clock, the whole team wrapping at once. SAFETY, spoken and shown before the clock and kept on screen during it: the face, mouth, nose and neck are never covered; tape goes on paper only, never on skin or hair; nothing tight; if the gift says stop, the team stops. At time, hands off. The host judges the better wrapping: winner 7 points, other team 3; too close to call is 5 each.
9. GRAB THE MIC, 10 points, the finale: the app names the singer. Teams alternate and each team goes round its own shuffled order, with the same number of turns for both teams whatever their sizes (a team of five or more goes round once, a smaller team twice), so everyone sings at least once and equal teams get the same number of words per person. Twenty words are stored and shuffled once a night: love, night, heart, baby, dance, fire, dream, rain, star, home, light, world, girl, boy, time, eyes, snow, christmas, money, tonight. A game uses at most sixteen, so sudden death always has an unseen word. The singer is named first, then the word is shown and a five-second clock starts in the same frame; the word is never spoken before it is visible. The singer must begin at least four consecutive words from a real song including the exact displayed word. No song may repeat all night. Correct counts one word for the singer's team. Wrong, too slow, or a reused song gives the other team one five-second steal, anyone on that team; a steal counts one word for the thief's team; if it fails nobody scores. Host must tap Correct, Wrong or Too Slow, then rule the steal, before advancing. The ten points are split in proportion to words landed, largest remainder; level, or no word at all, is 5 each. Points are paid once, at the end.

HOST CONTROLS AND DISPUTES
- Every gameplay screen shows Round X of 9, game name, current phase, whose turn or matchup it is, current score, Pause/Menu, Freeze/Challenge, Replay, Skip Narration, Mute, and Undo labeled with the action it reverses.
- Freeze/Challenge stops timers, commands, animations, and speech within 100ms and opens a ruling sheet: Award Player A, Award Player B, Award Both, Award Neither, Replay Round, Resume, plus Mic-specific Song Counts, Song Does Not Count, and Steal Opportunity. Every ruling is logged and undoable. The host can correct any score, hit, count, or result from this sheet without leaving the game.
- Host Is Playing mode: Santa timing and Mic words are automated and cannot be previewed, the host cannot peek at the cup secret while guessing, and the host's own turn shows a neutral pass-control screen for another player to record the result. Overrides remain available and are labeled in the log.
- Roster changes work mid-night from Pause/Menu. A late joiner gets a placeholder avatar immediately, joins the smaller team or the trailing team if equal, and is eligible from the next game, never inserted into a running bracket or turn order. Mark dropouts inactive instead of deleting; preserve points, history, and MVP credit, remove them from future turns, and advance cleanly if they were active. If active team sizes differ by more than one, pause and require the host to rebalance inactive status, add a substitute, or explicitly continue with normalized scoring. Never move a player automatically after play starts.
- Any pass-the-phone moment uses a handoff screen: "Pass to [Name]" with their render, one large "I'm Ready" button, and no visible answers, admin controls, or prior guesses.

ARCHITECTURE
- Explicit finite-state machine, not unrelated booleans. AppPhase is one of BOOT, START, PLAYER_SETUP, AVATAR_REVIEW, TEAM_DRAFT, HUB, ROUND_INTRO, ROUND_PLAY, ROUND_RESULT, FINALE. Each game has typed substates, for example SantaPhase IDLE/CALLING/AWAITING_WINNER/COMPLETE and MicPhase READY/COUNTDOWN/AWAITING_CLAIMANT/COMPLETE, with equivalents for every game. Every game also follows Setup, Intro, Ready, Live, Resolve, Score Confirm, Transition. Define allowed transitions and guards; reject illegal transitions in the reducer, not just by hiding buttons. Next is disabled during Live and Resolve until a valid outcome is recorded or Skip is explicitly confirmed. Browser Back must not silently move the game backward. Every transition that starts audio, timers, randomization, or scoring is idempotent.
- Stable UUIDs for every entity; never use names as identifiers. Minimum model: Player {id, displayName, normalizedName, pronunciation, teamId, active, avatar {source, assetId, version, status}}; Team {id, playerIds[]}; Session {id, schemaVersion, status, currentRoundIndex, createdAt, updatedAt}; Round {id, gameType, status, startedAt, completedAt, resultSummary}; Turn {id, roundId, playerId, teamId, sequence, status}; Attempt {id, turnId, sequence, outcome, numericValue, unit}; ContributionEvent for MVP credit. A player belongs to exactly one team after drafting. Player deletion only during setup; after drafting, name and avatar edits allowed, deletion is not, dropout means inactive.
- Scores derived from an append-only ScoreEvent ledger, never authoritative mutable totals. Each event: {id, sessionId, roundId, gameType, type AWARD/REVERSAL/MANUAL_ADJUSTMENT, teamId, playerId, pointsDelta, reasonCode, sourceActionId, reversesEventId, createdAt}. Every scoring tap generates one stable sourceActionId; the reducer ignores duplicates and the control disables immediately. Undo appends a reversal and reverses the complete last event, including score, bracket position, turn order, elimination status, pair removal, and MVP credit. Undo never rerandomizes secrets, un-reveals a cup, or undoes team drafting after Game 1. Manual corrections require team, signed non-zero integer points, and a reason.
- Undoable action log of the last 20 meaningful actions and restorable snapshots before destructive actions, keeping the last 10 in Host Mode. After every award show an 8-second Undo banner naming recipient, team, points, and new score. Skip Game, Reshuffle, Reset Round, and Start Over require a consequence-specific confirmation stating exactly what will be lost, then press-and-hold 1.2 seconds with a visible progress ring. Skip marks the round SKIPPED, awards nothing unless the host explicitly chooses Keep Points Earned So Far, excludes it from MVP, and a skipped game cannot be replayed after the next game starts.
- Pause is global: freeze countdowns, Santa caller, turn timers, and queued speech; show a paused overlay; require explicit Resume; never reset remaining time. One TimerManager using deadline timestamps, not decrementing counters. On visibility hidden, phone lock, or interruption during a competitive phase, auto-pause and show "Paused - Resume when ready" on return. Request Screen Wake Lock during gameplay where supported.
- All consequential randomization generated once, persisted immediately, and reused after refresh: team draft, RPS seeding and byes, cup secret, Mic deck and current word, Santa command history. Fisher-Yates shuffles. Refresh, pause, undo, or navigation must never become a reroll button or change anything already revealed.
- Persist small JSON state in localStorage under christmas-game-night:state and image Blobs in IndexedDB database christmas-game-night, store assets, keyed by assetId. Saved state includes schemaVersion, savedAt, session, players, teams, rounds, scoreEvents, contributionEvents, decks, secrets, and uiRecovery. Keep christmas-game-night:state:backup as last known-good. Validate on load; if corrupt, quarantine it under a timestamped key, restore backup if available, and show Restore Backup, Export Raw State, and Start Over. Migrations are pure functions per schemaVersion; never silently discard a session. On quota or IndexedDB failure, keep playing in memory, warn "Photos could not be saved on this device; keep this tab open," and never lose scores or teams. Protect against two tabs with a session revision number; if another tab saves a newer revision, pause and show Reload Latest State.
- Refresh recovery restores the exact game, turn, score, active players, bracket, attempts, measurements, current word, and unresolved outcome into a paused recovery state: "Recovered mid-round - tap Resume." Never auto-restart speech, the Santa caller, or a countdown. Persist timer deadlines as deadlineEpochMs plus remainingMsWhenPaused; if a deadline expired while closed, restore to timeout/awaiting-host-decision, never silently award or restart.
- Reset scopes are exact. Play Again With Same Teams creates a new sessionId and clears rounds, score events, MVP credit, decks, secrets, and used songs, keeping players, avatars, and teams. Reshuffle Teams keeps players and avatars, clears teams and all session results, and returns to TEAM_DRAFT. Start Over requires confirmation and clears players, teams, session, and stored assets, including a visible Delete All Players, Photos, and Game Data control. No reset partially clears state if storage deletion fails.
- Validate in the reducer, not only the UI: names trimmed 1-24 characters; a Chopstick Cup count is a whole number from 0 to 99 per player; a Ping Pong roll is 0, 1, 2 or 3; Sniper hits cannot exceed attempts; manual adjustments are non-zero integers in a defined range. Every error states what happened, preserves state, and offers a specific recovery action.
- Accessibility is mandatory: Reduce Motion replaces flying avatars, flips, shakes, parallax, and confetti with fades of 150ms or less; never flash more than three times per second or use a full-screen white flash; every audio cue has a visual equivalent; visible keyboard/TV-remote focus with arrow keys, Enter/Space, Esc for Pause, U for Undo, M for Mute; descriptive accessible labels and a polite live region that does not duplicate TTS. Dim Stage toggle lowers background brightness without dropping essential text below contrast minimums. Seated and adapted equivalents are chosen before a game starts and scored consistently; nobody is eliminated solely for being unable to hear, stand, reach, or sing.

ACCEPTANCE TESTS
Before delivery, run and report pass/fail evidence for: 4, 5, 7, 8, 12, and 16 players; odd-team balancing; keep-together/keep-apart draft; avatar success, failure, timeout, and photo-card fallback; HEIC/undecodable photo; storage quota failure; illegal team swap after lock; double-tapping every scoring button; undoing a score, attempt, roll, bowl count, bracket advancement, and pair removal; skipping with and without keeping points; pause/resume during Santa Says and Mic countdown; Freeze/Challenge ruling; late joiner and dropout mid-night; refreshing during every game and after the cup secret is generated but before reveal; RPS byes, same-team avoidance, and tied throws; Santa fake-out ineligibility and return; Mic deck exhaustion, steal, and sudden-death tie; corrupt-state recovery; speech unavailable; two-tab conflict; Play Again, Reshuffle, and Start Over; reduced motion; grayscale team identification; every screen has a spoken line plus matching caption with no silent screen changes; and one full nine-game playthrough whose finale totals reconcile exactly with the score ledger. State machine, ledger, migration, scoring-economy, and randomization logic must have automated unit tests. Manually verify phone portrait, phone landscape, and TV widths, including a simulated 10-foot viewing distance. Fix every failure before calling it done.

----- END PROMPT -----

---

## PART 3 — ADD-ON: ANNOUNCER SCRIPT BIBLE

> **Read this first.** This bible is the original Dec 14 brief for the voice. The final wording of every line, for the nine-game show, is [`announcer-script.md`](announcer-script.md); where the two differ, the script wins. The per-game notes below were brought up to the nine-game order on Dec 15, 2026.

Paste this section into the prompt above, right after the AUDIO HOST section. It is the exact narration spec the builder must implement.

# Christmas Game Night — Announcer Script Bible (addendum to the final build prompt)

Locked Dec 14, 2026, per Kevin: full TV production immersion. The announcer narrates **every step**, not just round titles. Paste this section into the final prompt before building. No QR code anywhere; Kevin sends all player photos before the build so 3D-style renders are pre-generated and approved as a cast first.

## Production identity
- Original show identity (working title: **The North Pole Games**). Calm, formal, unhurried announcer. No copied Squid Game branding, music, costumes, or lines — only the production grammar: title cards, player numbers, rules read aloud, dramatic pauses, persistent point tracker.
- Every screen change has a spoken line + giant caption. If the screen changes and nothing speaks, that is a bug.
- Captions are authoritative: exact spoken text on screen, readable across the room, never color-only.

## Announcer system requirements
- One central AudioDirector owns all speech + SFX. No module calls speechSynthesis/WebAudio directly.
- Utterance tokens: new instruction / mute / pause / skip / replay cancels stale speech; stale callbacks ignored. Speech never overlaps itself.
- Sentence-sized chunks (≤ ~140 chars), caption shows the chunk being spoken. Replay restarts the current step's full explanation. Skip jumps past narration already heard. Short-rules mode on repeat nights.
- Numbers spoken as words in standings ("twenty-six to twenty-one"). Player names use the host-supplied "say it like" pronunciation when provided; display name never changes.
- Countdown "Begin" is a WebAudio tone + visual flash, not TTS (TTS latency is unfair). Voice rate 0.85–1.10×, default 0.97×; near-natural pitch, intelligibility over Santa-voice gimmick.
- If TTS is unavailable or stalls >1,200 ms: captions-plus-beep mode, game continues, on-screen notice. Never block play on voice.
- Persistent lower-third point tracker during play: Team Holly vs Team Snowflake, current score, points available this round, who's leading. Score changes animate only after the result reveal pause.

## The universal beat sheet (every game, no exceptions)
1. **Title card** — "Game {n}. {Game name}."
2. **Setup** — exact props and placement, spoken step by step.
3. **Positions** — where players stand/sit, who is active, who sits out this turn.
4. **Rules** — full rules read aloud, one rule per caption chunk.
5. **Penalty / invalid play** — what voids a turn, stated before play starts.
6. **Scoring** — points available and how they are earned.
7. **Standings** — current score and leader before the round begins.
8. **Countdown** — "Ready." [pause] tone + flash "Begin."
9. **During play** — every command, turn call by player number + name, warning, and timer state.
10. **Result** — who won/did what, after a deliberate reveal pause.
11. **Points** — points awarded and new score, spoken in words.
12. **Next step** — reset instructions and what props to grab for what's next.

## Cold open + introductions
- Lights-down screen, show title, chime: "Welcome, players. Nine games. Ninety points. One winning team."
- Each player introduced individually with their 3D render: "Player {01}. {Name}."
- Team draft ceremony: renders flip one at a time into Team Holly / Team Snowflake; announcer names each assignment; final rosters read back before Lock Teams.

## Per-game script triggers (exact lines, {vars} filled live)
### 1. Santa Says (10 pts: 5 grabs × 2)
- Setup: "Place one cup, one candy cane, and one ornament in the center."
- Positions: "Players, stand at your markers. Hands on heads."
- Rules: "Move only when Santa says. Grab only when Santa says grab."
- Penalty: "Grab early, and you will sit out the next grab."
- Scoring: "Five grabs. Two points each. Ten points are available."
- Play: each command spoken + shown at utterance start; ≥2 non-grab commands before first grab, never two grabs back-to-back, grabs ≈1 in 4 commands, 700–1,800 ms gap after each utterance ends.
- Result: "Player {07}, {Kevin}, grabbed the {ornament} first."
- Points: "Two points to Team {Holly}. The score is now {twenty-six} to {twenty-one}."
- Next: "Return the items to the center. Hands on heads. Prepare for grab {two}."

### 2. Christmas Rock Paper Scissors (10 pts)
- Rules + gestures: "Santa is a fist. Reindeer is spread fingers. Elf is two fingers. Santa beats Elf. Elf beats Reindeer. Reindeer beats Santa. Best of three. Winners advance."
- Each matchup called by number + name with VS renders; count "Santa, Reindeer, Elf, shoot" (tone on shoot).
- Each throw winner, tie replays ("Tie. Throw again."), advancement, and champion announced; champion's team points stated.

### 3. Match the Cup (10 pts)
- Rules: "Eight boxes hide four matching pairs. Teams take turns choosing two boxes. Match a pair to score."
- Turn call by team, each box pick narrated, pause before reveal, match/miss + points announced. Secret assignment never rendered in DOM or spoken before reveal; Host Mode peek is press-and-hold and re-blurs.

### 4. Candy Cane Sniper (10 pts)
- Rules: "Three underhand tosses each. Every hit counts. Team hit rate decides the points."
- Each player called to the line by number + name; tosses counted aloud; hit/miss announced; running hit-rate tracker updated on the lower third.

### 5. Team Tic Tac Toe (10 pts, played in the room)
- Rules: "A real grid on the floor. Flip the cup. Land it, and place your marker. Three in a row wins the board."
- Each flipper called by name and team; a four-minute clock for each board; the host taps who won the board; most boards 7, other team 3, level 5 each.

### 6. Ball Roll (10 pts, played in the room)
- Rules: "One roll each. Zones are worth one, two and three. Off the table is zero."
- Each roller called by name; the host taps the roll's score; each roll and the running tally announced; team averages split the ten.

### 7. Chopstick Cup (10 pts, played in the room)
- Rules: "A cup over each hand. Fifteen seconds. Carry what you can to your team's bowl." The item is the host's choice; marshmallows are the example.
- Each pair called by name; fifteen-second clock; "Time!"; the host enters each player's count after the turn; the app keeps the tally; items per player split the ten.

### 8. Wrap a Teammate (10 pts, played in the room)
- Rules: "Two minutes to wrap one teammate." Safety, spoken before the clock and kept on screen: face, mouth, nose and neck never covered; tape on paper only, never skin or hair.
- Two-minute clock with calls at one minute and ten seconds; hands off; the host judges: winner 7, other team 3, tie 5 each.

### 9. Grab the Mic finale (10 pts)
- Rules: "The app names the singer. A word appears. Sing four words of a real song with that word in it, inside five seconds. Miss, and the other team can steal."
- Singer named first, then the word and a five-second clock; correct, wrong or too slow ruled by the host; steal chance announced; words landed split the ten.
- Tie after finale: "The score is tied. One final word will decide the night." Sudden-death Mic word.

## Finale
- Winning team's renders on podium, confetti (respect reduced-motion), final score spoken, MVP + fun awards computed only from recorded player-level contributions (skip an award rather than invent a winner).
- Closing line + Play Again With Same Teams / Reshuffle Teams / Start Over, each explained aloud before the host taps.

## Host controls (always available, never narrated over)
Replay (current step), Skip narration, Freeze (stops timers + voice instantly; ruling: award one / both / neither / replay), Pause/Resume, Mute (cancels current + pending speech, captions continue; unmute never replays stale commands), Undo last score, manual correction. Destructive controls never sit beside Next/Award.

## Acceptance additions
- Walk every screen: each has a spoken line + matching caption; no silent screen changes.
- Santa Says fairness: command shown at utterance start, no overlap, no back-to-back grabs, refresh mid-round restores paused (no auto-resume of speech/timers).
- TTS missing/stalled, Bluetooth lag warning shown, captions-only full playthrough possible.
- Standings spoken correctly at 0–0, tied, and after every award; ledger totals reconcile with spoken score.


---

## PART 4 — BEFORE YOU HIT SEND, CHECK

- [ ] All player photos attached, one per person, faces clear
- [ ] Player info template filled in, including keep-together / keep-apart
- [ ] Hosting choice picked: private version or GitHub Pages link
- [ ] Props in the house, per `docs/materials-and-setup.md`: 10 party cups (8 labeled A to H), mini candy canes, 2 ornaments, 2 small gifts, 2 small cups, bucket/stocking, painter's tape, 5 X and 5 O markers, table, 2 ping pong balls, 2 bowls, marshmallows or the host's pick, 4 rolls of wrapping paper, 2 rolls of tape, mic prop
- [ ] TV mirroring tested once: phone screen and announcer voice both come through the TV
- [ ] Everyone pictured is cool with becoming a 3D character on the TV

That is everything. Send Part 2 plus Part 3 with the photos, approve the cast renders when they come back, and the build starts from locked requirements.
