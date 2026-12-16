# The North Pole Games — Announcer Script (ElevenLabs-Ready, nine games)

Full narrator script, start to end, for the nine-game, 90-point show (finalized Dec 15, 2026; recording voice: Elder Rowan). Every spoken line is also the giant caption/subtitle — subtitles run the entire time. Each cue syncs to an animation beat; the announcer never explains into a static screen.

**Voice:** Kevin's taste sample is the north star — warm, playful, mischievous, betrayal-teasing TV host. Short punchy lines, dramatic pauses (ellipses), numbers as words in standings, nicknames after entry. Kevin's sample lines appear verbatim in OPEN-01/03, ENTRY-01, and INTRO-01 to INTRO-04.

**Placeholders:** `{nickname}`, `{entered_name}`, `{count_words}`, `{names}`, `{player_a}`, `{player_b}`, `{game_number_words}`, `{game_title}`, `{supplies}`, `{santa_points_words}`, `{grinch_points_words}`, `{team}`, `{offer_text}`, `{other_team}`, `{santa_game_points_words}`, `{grinch_game_points_words}`, `{command}`, `{letter}`, `{santa_average_words}`, `{grinch_average_words}`, `{leg_words}`, `{santa_count_words}`, `{grinch_count_words}`, `{games_played}`, `{winning_team}`, `{losing_team}`, `{mvp_nickname}`, `{swap_words}`, `{sell_words}`, `{points_words}` are filled by the app at runtime. `{team}` and `{other_team}` are always "Santa" or "Grinch", so every line that uses only those is generated once per team (see the `variants` in `docs/elevenlabs-cues.json`). Lines that carry a name, a number or a title cannot be recorded ahead of the night; the app speaks those with the device voice.

**Audio files:** `assets/audio/<CUE-ID>.mp3`, e.g. `assets/audio/INTRO-05.mp3`, each listed in `assets/audio/manifest.json`. See `docs/elevenlabs-lines.txt` for the paste-ready recording list; it is the single source of the words, and `node docs/build-cues.mjs` copies them into the app.

**Cue ids are stable.** Ids that start with `APP-` are the host prompts and connecting lines the app needs between the scripted beats. They used to live only in the code; they are part of this script now and are recorded like any other line. Removed ids (every Christmas Touchdowns line, the old Santa Says grab lines, the old Grab the Mic lines, and the `APP-` lines those games spoke) are listed at the top of `docs/elevenlabs-lines.txt` and in the `removed` list of `docs/elevenlabs-cues.json`, which is the same script as one record per line for the ElevenLabs API.

**Not spoken today.** Nine lines are in this script but no screen speaks them yet, because the feature they belong to is not built: `OPEN-03`, `SWAP-02`, `FINALE-12`, `FINALE-13`, `SYS-02`, `SYS-03`, `SYS-04`, `SYS-07`, `SYS-08`. Record them last, or skip them. Every other line here is spoken by the app.


## 0. Opening Screen (before Start)

### OPEN-01

- **Trigger:** Opening screen loads, backdrop-01, title + Start button

- **Narrator:** "Hi! Welcome to the North Pole Games."

- **Caption:** "Hi! Welcome to the North Pole Games."

- **Animation:** Title card glows in over opening backdrop, snow falls, Start button pulses

- **Delivery:** Warm, big smile in voice; this is Kevin's sample line verbatim

### OPEN-02

- **Trigger:** Opening screen idle loop, every ~20s until Start

- **Narrator:** "Contestants… your host is waiting. Press start when you're ready to be identified."

- **Caption:** "Contestants… your host is waiting. Press start when you're ready to be identified."

- **Animation:** Start button pulses, spotlights sweep

- **Delivery:** Playful impatience, pause before 'identified'

### OPEN-03

- **Trigger:** Host taps Start

- **Narrator:** "Tonight will be filled with laughter, fun, and most importantly… betrayal."

- **Caption:** "Tonight will be filled with laughter, fun, and most importantly… betrayal."

- **Animation:** Curtain/arch lights flare, red left, green right

- **Delivery:** Kevin's sample verbatim; long pause before 'betrayal', land it mischievous

### APP-SOUND-01

- **Trigger:** Host taps Sound check on the opening screen

- **Narrator:** "Sound check. Santa is ready."

- **Caption:** "Sound check. Santa is ready."

- **Animation:** Sound button pulses once

- **Delivery:** Bright, short; proves the voice works


## 1. Player Entry — Scanning

### ENTRY-01

- **Trigger:** Entry screen appears, empty lineup

- **Narrator:** "We will start the night by identifying all of you contestants."

- **Caption:** "We will start the night by identifying all of you contestants."

- **Animation:** Scanner frame draws itself center screen, empty lineup slots along bottom

- **Delivery:** Kevin's sample verbatim; formal-scanner tone, slight wink

### ENTRY-02

- **Trigger:** Name prompt shown

- **Narrator:** "One at a time. Step up, and give us your name."

- **Caption:** "One at a time. Step up, and give us your name."

- **Animation:** Name field pulses, scanner beam sweeps

- **Delivery:** Clear instruction, inviting

### ENTRY-03

- **Trigger:** Host typing a name

- **Narrator:** "Scanning… scanning…"

- **Caption:** "Scanning… scanning…"

- **Animation:** Typing echoes into scanner, beam sweeps faster

- **Delivery:** Rising anticipation

### ENTRY-04

- **Trigger:** Name matched, rendering scans in

- **Narrator:** "Identity confirmed. Welcome, {nickname}!"

- **Caption:** "Identity confirmed. Welcome, {nickname}!"

- **Animation:** Rendering scans in with light sweep, name plate stamps in

- **Delivery:** Triumphant reveal

### ENTRY-05

- **Trigger:** Nickname suggested (Kev / Tali / My)

- **Narrator:** "Or should we call you… {nickname}?"

- **Caption:** "Or should we call you… {nickname}?"

- **Animation:** Nickname plate flips in under full name

- **Delivery:** Teasing, pause before nickname

### ENTRY-06

- **Trigger:** Nickname accepted

- **Narrator:** "{nickname} it is. Take your place in the lineup."

- **Caption:** "{nickname} it is. Take your place in the lineup."

- **Animation:** Rendering slides to bottom lineup, left to right

- **Delivery:** Warm, brisk

### ENTRY-07

- **Trigger:** Mismatch name entered

- **Narrator:** "You don't look like {entered_name}?"

- **Caption:** "You don't look like {entered_name}?"

- **Animation:** Scanner buzzes, rendering glitches, red X stamp

- **Delivery:** Deadpan suspicion, comedy beat — Kevin's exact mismatch line

### ENTRY-08

- **Trigger:** Mismatch, retry prompt

- **Narrator:** "Nice try. Real name, contestant. Who are you really?"

- **Caption:** "Nice try. Real name, contestant. Who are you really?"

- **Animation:** Scanner resets, beam sweeps

- **Delivery:** Playful interrogation

### ENTRY-09

- **Trigger:** Duplicate name entered

- **Narrator:** "{nickname} is already in the lineup. One of you is lying… and honestly, we love that."

- **Caption:** "{nickname} is already in the lineup. One of you is lying… and honestly, we love that."

- **Animation:** Existing rendering wiggles in lineup, duplicate stamp

- **Delivery:** Mischievous

### ENTRY-10

- **Trigger:** Half the lineup filled

- **Narrator:** "Look at this lineup. Heroes. Villains. And at least one future traitor."

- **Caption:** "Look at this lineup. Heroes. Villains. And at least one future traitor."

- **Animation:** Camera pan across bottom lineup

- **Delivery:** Foreshadowing, grin in voice

### ENTRY-11

- **Trigger:** Entry continues, prompt next player

- **Narrator:** "Next contestant. Step into the scanner."

- **Caption:** "Next contestant. Step into the scanner."

- **Animation:** Scanner frame reopens center

- **Delivery:** Brisk, game-show pace

### ENTRY-12

- **Trigger:** Minimum players reached (8)

- **Narrator:** "We have enough contestants to begin… but the scanner stays open. Who else dares?"

- **Caption:** "We have enough contestants to begin… but the scanner stays open. Who else dares?"

- **Animation:** Ready QR fades in corner, lineup glows

- **Delivery:** Tempting

### ENTRY-13

- **Trigger:** Someone absent / host skips a name

- **Narrator:** "No show? No problem. The Games wait for no one."

- **Caption:** "No show? No problem. The Games wait for no one."

- **Animation:** Empty slot dissolves, lineup closes ranks

- **Delivery:** Light, no guilt

### ENTRY-14

- **Trigger:** All entered, lineup complete

- **Narrator:** "Contestants identified. Every single one of you… accounted for."

- **Caption:** "Contestants identified. Every single one of you… accounted for."

- **Animation:** Full lineup spotlight sweep L-to-R

- **Delivery:** Ominous-warm

### APP-ENTRY-NICK-01

- **Trigger:** Host rejects the suggested nickname

- **Narrator:** "Fine. Tell the scanner what you answer to."

- **Caption:** "Fine. Tell the scanner what you answer to."

- **Animation:** Nickname field opens under the scanner

- **Delivery:** Mock patience

### APP-ENTRY-MIN-01

- **Trigger:** Host tries to close the lineup with too few contestants

- **Narrator:** "Not so fast. The Games need at least {count_words} contestants."

- **Caption:** "Not so fast. The Games need at least {count_words} contestants."

- **Animation:** Lineup shakes, the count flashes

- **Delivery:** Playful refusal

### APP-ENTRY-FULL-01

- **Trigger:** Sixteenth contestant joins

- **Narrator:** "The lineup is full. That is plenty of suspects."

- **Caption:** "The lineup is full. That is plenty of suspects."

- **Animation:** Scanner closes, lineup glows

- **Delivery:** Satisfied


## 2. Host Ready QR + Countdown

### READY-01

- **Trigger:** QR code appears on TV

- **Narrator:** "Host, scan the code when your contestants are ready. No pressure. Everyone is watching."

- **Caption:** "Host, scan the code when your contestants are ready. No pressure. Everyone is watching."

- **Animation:** QR card rises center, lineup below

- **Delivery:** Teasing the host

### READY-02

- **Trigger:** Waiting on host scan

- **Narrator:** "Any moment now. The betrayal isn't going to schedule itself."

- **Caption:** "Any moment now. The betrayal isn't going to schedule itself."

- **Animation:** QR pulses, snow drifts

- **Delivery:** Impatient comedy

### READY-03

- **Trigger:** Host scans / hits Ready

- **Narrator:** "Ready! Then let the North Pole Games… begin!"

- **Caption:** "Ready! Then let the North Pole Games… begin!"

- **Animation:** QR bursts into confetti, lights flare

- **Delivery:** Big energy

### READY-04

- **Trigger:** Countdown timer ticks

- **Narrator:** "Three… two… one…"

- **Caption:** "Three… two… one…"

- **Animation:** Giant countdown numbers, timer ring

- **Delivery:** Slow, dramatic; final number lands with tone

### READY-05

- **Trigger:** Animation into intro speech

- **Narrator:** "Welcome, contestants. To the night you'll be talking about until next Christmas."

- **Caption:** "Welcome, contestants. To the night you'll be talking about until next Christmas."

- **Animation:** Stage doors/arch open, lineup rises to stage

- **Delivery:** Grand

### APP-READY-SCAN-01

- **Trigger:** Host opens the camera on the Ready screen

- **Narrator:** "Scanner armed. Host, point your phone at the TV."

- **Caption:** "Scanner armed. Host, point your phone at the TV."

- **Animation:** QR card lifts, camera frame appears

- **Delivery:** Quick, clear aside to the host

### APP-READY-HOLD-01

- **Trigger:** Camera unavailable or refused

- **Narrator:** "No camera tonight? Fine. Host, hold the button and swear you are ready."

- **Caption:** "No camera tonight? Fine. Host, hold the button and swear you are ready."

- **Animation:** Hold-to-confirm button replaces the camera

- **Delivery:** Quick, clear aside to the host, amused

### APP-READY-BACK-01

- **Trigger:** Host goes back from Ready to add someone

- **Narrator:** "One more contestant? The scanner reopens."

- **Caption:** "One more contestant? The scanner reopens."

- **Animation:** Scanner reopens

- **Delivery:** Easy, welcoming


## 3. Intro Speech + Team Delegation

### INTRO-01

- **Trigger:** Intro speech begins (Kevin sample verbatim)

- **Narrator:** "Hi! Welcome to the North Pole Games. Tonight will be filled with laughter, fun, and most importantly… betrayal."

- **Caption:** "Hi! Welcome to the North Pole Games. Tonight will be filled with laughter, fun, and most importantly… betrayal."

- **Animation:** Title over backdrop-01, red/green edge lighting

- **Delivery:** Kevin's sample verbatim; pause before 'betrayal'

### INTRO-02

- **Trigger:** Intro continues (verbatim)

- **Narrator:** "We will start the night by identifying all of you contestants. You will be delegated to either Team Grinch or Team Santa!"

- **Caption:** "We will start the night by identifying all of you contestants. You will be delegated to either Team Grinch or Team Santa!"

- **Animation:** Lineup center, Santa red left, Grinch green right

- **Delivery:** Kevin's sample verbatim; 'delegated' with mock-formality

### INTRO-03

- **Trigger:** Intro continues (verbatim)

- **Narrator:** "Throughout the games, you will be swapping between teammates creating challenges for yourself."

- **Caption:** "Throughout the games, you will be swapping between teammates creating challenges for yourself."

- **Animation:** Renderings shuffle between red/green sides in animation

- **Delivery:** Kevin's sample verbatim; knowing tone

### INTRO-04

- **Trigger:** Intro continues (verbatim)

- **Narrator:** "Leaderboards will be shown and contestants can choose to sell their games for the betterment of their teams or try to win it all."

- **Caption:** "Leaderboards will be shown and contestants can choose to sell their games for the betterment of their teams or try to win it all."

- **Animation:** Leaderboard frame rises, gold 'sell' glow vs trophy glow

- **Delivery:** Kevin's sample verbatim; tempt them on 'sell'

### INTRO-05

- **Trigger:** Stakes explained

- **Narrator:** "Nine games. Ninety points. Ten points in every game. Nobody runs away with this night."

- **Caption:** "Nine games. Ninety points. Ten points in every game. Nobody runs away with this night."

- **Animation:** Six game icons light up, 60-point tracker appears

- **Delivery:** Clear, punchy

### INTRO-06

- **Trigger:** MVP tease

- **Narrator:** "And one of you will be named Most Valuable Player. Yes, we're keeping receipts."

- **Caption:** "And one of you will be named Most Valuable Player. Yes, we're keeping receipts."

- **Animation:** Hidden MVP ledger icon, question mark

- **Delivery:** Sly

### INTRO-07

- **Trigger:** Delegation begins

- **Narrator:** "Now… the delegation. When your name is called, your team is chosen. No appeals. Santa has spoken."

- **Caption:** "Now… the delegation. When your name is called, your team is chosen. No appeals. Santa has spoken."

- **Animation:** Renderings shuffle, spotlight roams lineup

- **Delivery:** Ceremonial

### INTRO-08

- **Trigger:** Player delegated to Team Santa

- **Narrator:** "{nickname}… Team Santa!"

- **Caption:** "{nickname}… Team Santa!"

- **Animation:** Rendering flips to red side, Santa icon stamps

- **Delivery:** Reveal energy

### INTRO-09

- **Trigger:** Player delegated to Team Grinch

- **Narrator:** "{nickname}… Team Grinch!"

- **Caption:** "{nickname}… Team Grinch!"

- **Animation:** Rendering flips to green side, Grinch icon stamps

- **Delivery:** Reveal energy, slight villain relish

### INTRO-10

- **Trigger:** Delegation complete, rosters shown

- **Narrator:** "Team Santa. Team Grinch. Look around. These are your people… for now."

- **Caption:** "Team Santa. Team Grinch. Look around. These are your people… for now."

- **Animation:** Both rosters side by side, tracker 0-0

- **Delivery:** Pause before 'for now' — swap foreshadow

### INTRO-11

- **Trigger:** Teams locked

- **Narrator:** "Teams are locked. Points are real. Friendships are… negotiable."

- **Caption:** "Teams are locked. Points are real. Friendships are… negotiable."

- **Animation:** Lock stamp over rosters

- **Delivery:** Mischievous

### APP-DRAFT-ERR-01

- **Trigger:** Keep-together and keep-apart pairs cannot all be met

- **Narrator:** "Those pairs cannot all be honored. Host, fix the list and we go again."

- **Caption:** "Those pairs cannot all be honored. Host, fix the list and we go again."

- **Animation:** Pairs list flashes

- **Delivery:** Dry, not alarmed

### APP-DRAFT-ROSTER-01

- **Trigger:** All cards dealt; Team Santa read out

- **Narrator:** "Team Santa: {names}."

- **Caption:** "Team Santa: {names}."

- **Animation:** Team Santa plaque lights, names tick across

- **Delivery:** Roll-call rhythm

### APP-DRAFT-ROSTER-02

- **Trigger:** Then Team Grinch read out

- **Narrator:** "Team Grinch: {names}."

- **Caption:** "Team Grinch: {names}."

- **Animation:** Team Grinch plaque lights, names tick across

- **Delivery:** Roll-call rhythm, a touch darker

### APP-DRAFT-REVIEW-01

- **Trigger:** Teams revealed, before the lock

- **Narrator:** "Host, last chance to meddle. Trade two, re-roll, or lock them in."

- **Caption:** "Host, last chance to meddle. Trade two, re-roll, or lock them in."

- **Animation:** Trade, Re-roll and Lock buttons rise

- **Delivery:** Quick, clear aside to the host, conspiratorial

### APP-DRAFT-SWAP-01

- **Trigger:** Host trades two contestants before the lock

- **Narrator:** "{player_a} and {player_b} trade places. Already? Bold."

- **Caption:** "{player_a} and {player_b} trade places. Already? Bold."

- **Animation:** The two chips cross the stage

- **Delivery:** Raised eyebrow

### APP-DRAFT-REROLL-01

- **Trigger:** Host holds Re-roll

- **Narrator:** "A re-roll! Santa shuffles the list again."

- **Caption:** "A re-roll! Santa shuffles the list again."

- **Animation:** All chips flip back and deal again

- **Delivery:** Showman

### APP-DRAFT-UNLOCK-01

- **Trigger:** Host undoes the team lock

- **Narrator:** "Teams unlocked. Somebody had second thoughts."

- **Caption:** "Teams unlocked. Somebody had second thoughts."

- **Animation:** Lock stamp lifts off

- **Delivery:** Teasing


## 4. Scoreboard, Swap & Sell Beats (reusable between games)

### APP-HUB-NEXT-01

- **Trigger:** Scoreboard between games: the next game is named

- **Narrator:** "Up next, game {game_number_words}: {game_title}. Ten points on the table."

- **Caption:** "Up next, game {game_number_words}: {game_title}. Ten points on the table."

- **Animation:** Next-game card slides in

- **Delivery:** Announcer build-up

### APP-HUB-SUPPLIES-01

- **Trigger:** Right after the next game is named

- **Narrator:** "You will need {supplies}."

- **Caption:** "You will need {supplies}."

- **Animation:** Props tags pop in on the card

- **Delivery:** Practical, brisk

### APP-HUB-PLAN-01

- **Trigger:** First scoreboard of the night

- **Narrator:** "Remember: a sell offer before every game from two to nine, and a swap after games two and four."

- **Caption:** "Remember: a sell offer before every game from two to nine, and a swap after games two and four."

- **Animation:** Run-of-show strip lights: gift before games 2 to 9, swap arrows after 2 and 4

- **Delivery:** Sly reminder

### BOARD-01

- **Trigger:** Leaderboard reveal after a game

- **Narrator:** "To the leaderboard. Let's see who's thriving… and who's plotting."

- **Caption:** "To the leaderboard. Let's see who's thriving… and who's plotting."

- **Animation:** Backdrop-08 scoreboard, standings slide in

- **Delivery:** Anticipation

### BOARD-02

- **Trigger:** Standings read (template)

- **Narrator:** "Team Santa, {santa_points_words}. Team Grinch, {grinch_points_words}."

- **Caption:** "Team Santa, {santa_points_words}. Team Grinch, {grinch_points_words}."

- **Animation:** Scores count up in tracker

- **Delivery:** Numbers as words; clear

### BOARD-03

- **Trigger:** Santa leading

- **Narrator:** "Team Santa leads. Enjoy it. The Grinch is patient."

- **Caption:** "Team Santa leads. Enjoy it. The Grinch is patient."

- **Animation:** Santa side glows red

- **Delivery:** Teasing leaders

### BOARD-04

- **Trigger:** Grinch leading

- **Narrator:** "Team Grinch leads. Santa is checking his list… twice."

- **Caption:** "Team Grinch leads. Santa is checking his list… twice."

- **Animation:** Grinch side glows green

- **Delivery:** Teasing leaders

### BOARD-05

- **Trigger:** Scores tied

- **Narrator:** "Dead even. Nobody blink."

- **Caption:** "Dead even. Nobody blink."

- **Animation:** Both sides pulse equal

- **Delivery:** Tension

### BOARD-06

- **Trigger:** Close game (within 3)

- **Narrator:** "It's close. One game changes everything. One betrayal changes more."

- **Caption:** "It's close. One game changes everything. One betrayal changes more."

- **Animation:** Gap highlighted on tracker

- **Delivery:** Ominous

### BOARD-07

- **Trigger:** Big lead

- **Narrator:** "A commanding lead. Which, in these Games, is exactly when it gets interesting."

- **Caption:** "A commanding lead. Which, in these Games, is exactly when it gets interesting."

- **Animation:** Leader spotlight, trailer in shadow

- **Delivery:** Foreshadow comeback

### APP-ROUND-BOARD-01

- **Trigger:** Result shown, host has not moved on yet (also after a refresh on a result)

- **Narrator:** "To the leaderboard."

- **Caption:** "To the leaderboard."

- **Animation:** Leaderboard button pulses

- **Delivery:** Short hand-off

### SWAP-01

- **Trigger:** Swap beat offered (placeholder mechanic)

- **Narrator:** "But wait. Before the next game… a swap is on the table."

- **Caption:** "But wait. Before the next game… a swap is on the table."

- **Animation:** Swap arrows animate between teams

- **Delivery:** Dramatic pause; mechanic TBD

### SWAP-02

- **Trigger:** Swap explained (placeholder)

- **Narrator:** "Teammates can change. Loyalties can move. Choose carefully, {nickname}."

- **Caption:** "Teammates can change. Loyalties can move. Choose carefully, {nickname}."

- **Animation:** Two renderings hover between sides

- **Delivery:** Tempting; placeholder wording

### SWAP-03

- **Trigger:** Swap accepted

- **Narrator:** "It's official. {nickname} changes sides! Yesterday's teammate, today's problem."

- **Caption:** "It's official. {nickname} changes sides! Yesterday's teammate, today's problem."

- **Animation:** Rendering crosses to other team, colors flip

- **Delivery:** Shock energy

### SWAP-04

- **Trigger:** Swap declined

- **Narrator:** "No swap. Loyalty holds… this time."

- **Caption:** "No swap. Loyalty holds… this time."

- **Animation:** Arrows fade, rosters settle

- **Delivery:** Respectful, hint of later

### SWAP-05

- **Trigger:** Swap window closes

- **Narrator:** "The window closes. Teams stand as they are."

- **Caption:** "The window closes. Teams stand as they are."

- **Animation:** Lock stamp

- **Delivery:** Finality

### APP-SWAP-HOW-01

- **Trigger:** Swap window opens

- **Narrator:** "Each team sends one of its own across. Thirty seconds to choose."

- **Caption:** "Each team sends one of its own across. Thirty seconds to choose."

- **Animation:** Both team plaques open for a tap, 30-second ring starts

- **Delivery:** Clear instruction, relishing it

### APP-SWAP-SENDS-01

- **Trigger:** A team nominates its player

- **Narrator:** "Team {team} sends {nickname}."

- **Caption:** "Team {team} sends {nickname}."

- **Animation:** Chip lifts with a gold flag

- **Delivery:** Clipped, official

### APP-SWAP-LOT-01

- **Trigger:** Huddle clock ran out with no choice from a team

- **Narrator:** "No decision from Team {team}. The North Pole chooses… {nickname}."

- **Caption:** "No decision from Team {team}. The North Pole chooses… {nickname}."

- **Animation:** A random chip is picked with a drum-roll flicker

- **Delivery:** Mock gravity, pause before the name

### APP-SWAP-NONE-01

- **Trigger:** Nobody on a side is still eligible to cross

- **Narrator:** "Everyone who could cross has crossed once already."

- **Caption:** "Everyone who could cross has crossed once already."

- **Animation:** Swap card closes

- **Delivery:** Shrug

### SELL-01

- **Trigger:** Sell offer introduced (placeholder mechanic)

- **Narrator:** "Now, a choice. You can sell this game… for the betterment of your team."

- **Caption:** "Now, a choice. You can sell this game… for the betterment of your team."

- **Animation:** Gold glow on sell option vs trophy on win-it-all

- **Delivery:** Salesman-smooth; mechanic TBD

### SELL-02

- **Trigger:** Sell explained (placeholder)

- **Narrator:** "Sell, and your team gains. Or refuse, and try to win it all yourself. {offer_text}"

- **Caption:** "Sell, and your team gains. Or refuse, and try to win it all yourself. {offer_text}"

- **Animation:** Two paths animate: team points vs solo glory

- **Delivery:** Clear stakes; {offer_text} filled once mechanic defined

### SELL-03

- **Trigger:** Contestant sells

- **Narrator:** "Sold! {nickname} takes the deal. Smart? Selfless? Suspicious? All three."

- **Caption:** "Sold! {nickname} takes the deal. Smart? Selfless? Suspicious? All three."

- **Animation:** Gold burst, points fly to team tracker

- **Delivery:** Auctioneer energy

### SELL-04

- **Trigger:** Contestant refuses to sell

- **Narrator:** "No deal! {nickname} wants it all. Greedy. Glorious. Very Christmas."

- **Caption:** "No deal! {nickname} wants it all. Greedy. Glorious. Very Christmas."

- **Animation:** Trophy glow flares

- **Delivery:** Admiring tease

### SELL-05

- **Trigger:** Sell decision pending, timer

- **Narrator:** "The clock is ticking, {nickname}. Sell… or swing?"

- **Caption:** "The clock is ticking, {nickname}. Sell… or swing?"

- **Animation:** Timer ring shrinks

- **Delivery:** Pressure

### SELL-06

- **Trigger:** Teammates react / lobbying moment

- **Narrator:** "Teammates, you may plead your case. Briefly. And with feeling."

- **Caption:** "Teammates, you may plead your case. Briefly. And with feeling."

- **Animation:** Team renderings bounce, speech bubbles

- **Delivery:** Comedy

### APP-SELL-TERMS-01

- **Trigger:** Sell lobby opens, after SELL-02

- **Narrator:** "Sell: your team banks four points now, you sit this one out, and the other team can win six at most. Refuse: play for all ten."

- **Caption:** "Sell: your team banks four points now, you sit this one out, and the other team can win six at most. Refuse: play for all ten."

- **Animation:** Two term cards: Sell, No deal

- **Delivery:** Lay out the deal plainly

### APP-SELL-NONE-01

- **Trigger:** Nobody on the trailing team is left to offer the sale to, or the score is level

- **Narrator:** "No one left to tempt. This game is played for all ten."

- **Caption:** "No one left to tempt. This game is played for all ten."

- **Animation:** "No offer this game" plate

- **Delivery:** Light, move along

### APP-SELL-WAIT-01

- **Trigger:** Sell clock reaches zero with no decision

- **Narrator:** "Time is up. Host, we need an answer."

- **Caption:** "Time is up. Host, we need an answer."

- **Animation:** Ring turns red, shakes

- **Delivery:** Quick, clear aside to the host, a nudge

### APP-ROUND-SOLD-01

- **Trigger:** A sold game is about to start

- **Narrator:** "{nickname} watches from the side. Team {team} holds four. Team {other_team} plays for six."

- **Caption:** "{nickname} watches from the side. Team {team} holds four. Team {other_team} plays for six."

- **Animation:** Seller chip steps to the side with a Sold flag

- **Delivery:** Matter of fact, a little wicked

### APP-RULES-READY-01

- **Trigger:** Rules demo finished

- **Narrator:** "Host, tap Begin when the room is ready."

- **Caption:** "Host, tap Begin when the room is ready."

- **Animation:** Begin button rises, demo loops silently

- **Delivery:** Quick, clear aside to the host

### APP-ROUND-POINTS-01

- **Trigger:** End of any game: the points for that game

- **Narrator:** "Team Santa takes {santa_game_points_words}. Team Grinch takes {grinch_game_points_words}."

- **Caption:** "Team Santa takes {santa_game_points_words}. Team Grinch takes {grinch_game_points_words}."

- **Animation:** Result cards count up, points fly to the tracker

- **Delivery:** Scores read cleanly


## 5. Game 1 — Santa Says (10 pts: two team heats and a final; winner 7, other team 3)

Santa Says is played in three stages: Team Santa's heat, Team Grinch's heat, then the two heat winners in a final. The app calls the commands by itself; the host only taps whoever is out. `GAME1-LIVE-01` to `-04` are the four commands with a recorded line of their own; every other command is `APP-SANTA-SAYS-01` or, for a trap, `APP-SANTA-TRAP-01`.

### GAME1-TITLE-01

- **Trigger:** Title card, backdrop-02

- **Narrator:** "Game one. Santa Says."

- **Caption:** "Game one. Santa Says."

- **Animation:** Title over North Pole command room

- **Delivery:** Bright

### GAME1-SETUP-01

- **Trigger:** Rules demo, frame 1

- **Narrator:** "No props. Just you, an open floor, and your ability to follow simple instructions."

- **Caption:** "No props. Just you, an open floor, and your ability to follow simple instructions."

- **Animation:** Four figures on an empty floor

- **Delivery:** Dry, amused

### GAME1-POS-01

- **Trigger:** Rules demo, frame 2

- **Narrator:** "One team at a time. Team Santa takes the floor first. Team Grinch, you watch… and you judge."

- **Caption:** "One team at a time. Team Santa takes the floor first. Team Grinch, you watch… and you judge."

- **Animation:** Team Santa figures step forward, hands on heads; Team Grinch dim at the sides

- **Delivery:** Stage manager, with a wink on "judge"

### GAME1-RULES-01

- **Trigger:** Rules demo starts

- **Narrator:** "Santa will give commands. Move only when Santa says."

- **Caption:** "Santa will give commands. Move only when Santa says."

- **Animation:** Figure obeys 'Santa says touch your nose'

- **Delivery:** Clear

### GAME1-RULES-02

- **Trigger:** Fake-out demo

- **Narrator:** "But if Santa doesn't say it… freeze. That was a trap. There will be many."

- **Caption:** "But if Santa doesn't say it… freeze. That was a trap. There will be many."

- **Animation:** Fake-out grab, red X stamp

- **Delivery:** Warning, grin

### GAME1-RULES-03

- **Trigger:** Rules demo, frame 5

- **Narrator:** "Move on a trap, or obey too slowly, and the host taps you out. Last one standing wins the heat."

- **Caption:** "Move on a trap, or obey too slowly, and the host taps you out. Last one standing wins the heat."

- **Animation:** Two figures dim and step aside; one remains with a gold label

- **Delivery:** Stakes rising

### GAME1-RULES-04

- **Trigger:** Rules demo, frame 6

- **Narrator:** "Then Team Grinch plays its own heat. Two heat winners. One final. Head to head."

- **Caption:** "Then Team Grinch plays its own heat. Two heat winners. One final. Head to head."

- **Animation:** One figure of each team face to face, VS label

- **Delivery:** Fight-night announcer

### GAME1-SCORE-01

- **Trigger:** Rules demo, frame 7

- **Narrator:** "The champion's team takes seven points. The other team takes three. Ten points on the table."

- **Caption:** "The champion's team takes seven points. The other team takes three. Ten points on the table."

- **Animation:** Score label: winner 7, other team 3

- **Delivery:** Clear numbers

### GAME1-READY-01

- **Trigger:** Ready screen, demo loops

- **Narrator:** "Hands on heads. Eyes on Santa. Trust no one."

- **Caption:** "Hands on heads. Eyes on Santa. Trust no one."

- **Animation:** Demo loops silently, Ready button

- **Delivery:** Tense

### GAME1-COUNT-01

- **Trigger:** Countdown to live

- **Narrator:** "Ready… begin!"

- **Caption:** "Ready… begin!"

- **Animation:** Countdown flash + tone

- **Delivery:** Sharp

### GAME1-HEAT-01

- **Trigger:** A heat begins (Team Santa first, then Team Grinch)

- **Narrator:** "Team {team}, this is your heat. On your feet. Spread out."

- **Caption:** "Team {team}, this is your heat. On your feet. Spread out."

- **Animation:** That team's contestants line up as tappable chips

- **Delivery:** Ringmaster calling a team to the floor

### GAME1-HEAT-02

- **Trigger:** A heat has only one player in it

- **Narrator:** "{nickname} stands alone for Team {team}, and goes straight through."

- **Caption:** "{nickname} stands alone for Team {team}, and goes straight through."

- **Animation:** Single chip, "Straight through" tag

- **Delivery:** Wry

### APP-SANTA-HOST-01

- **Trigger:** Before the commands start in a heat or the final

- **Narrator:** "Host, tap anyone who is out. The commands will not wait."

- **Caption:** "Host, tap anyone who is out. The commands will not wait."

- **Animation:** Chips pulse once to show they are buttons

- **Delivery:** Quick, clear aside to the host

### GAME1-LIVE-01

- **Trigger:** Live command pool (generate each)

- **Narrator:** "Santa says… hands on heads."

- **Caption:** "Santa says… hands on heads."

- **Animation:** Command text giant, figure demo

- **Delivery:** Crisp command voice

### GAME1-LIVE-02

- **Trigger:** Live command

- **Narrator:** "Santa says… touch your nose."

- **Caption:** "Santa says… touch your nose."

- **Animation:** Command text + icon

- **Delivery:** Crisp

### GAME1-LIVE-03

- **Trigger:** Live command

- **Narrator:** "Santa says… hands in the air."

- **Caption:** "Santa says… hands in the air."

- **Animation:** Command text + icon

- **Delivery:** Crisp

### GAME1-LIVE-04

- **Trigger:** Live command

- **Narrator:** "Santa says… clap twice."

- **Caption:** "Santa says… clap twice."

- **Animation:** Command text + icon

- **Delivery:** Crisp

### APP-SANTA-SAYS-01

- **Trigger:** A true command that has no recorded line of its own

- **Narrator:** "Santa says… {command}."

- **Caption:** "Santa says… {command}."

- **Animation:** Command plate snaps in

- **Delivery:** Commanding; pause after "says"

### APP-SANTA-TRAP-01

- **Trigger:** A trap: the command without "Santa says"

- **Narrator:** "{command}."

- **Caption:** "{command}."

- **Animation:** Command plate snaps in, identical styling

- **Delivery:** Exactly the same tone as a true command; the trap is in the words only

### GAME1-OUT-01

- **Trigger:** Host taps a contestant out and at least two remain

- **Narrator:** "{nickname} is out! {count_words} still standing."

- **Caption:** "{nickname} is out! {count_words} still standing."

- **Animation:** Chip greys with an Out flag, buzzer

- **Delivery:** Gleeful, quick

### GAME1-HEAT-03

- **Trigger:** A heat is down to one

- **Narrator:** "{nickname} wins the heat for Team {team}! Take a bow. Then stay warm."

- **Caption:** "{nickname} wins the heat for Team {team}! Take a bow. Then stay warm."

- **Animation:** Winner chip spotlit, tag "is through"

- **Delivery:** Celebrate, then tease

### GAME1-FINAL-01

- **Trigger:** Both heats decided

- **Narrator:** "The final. {player_a} against {player_b}. One of you is about to disappoint an entire team."

- **Caption:** "The final. {player_a} against {player_b}. One of you is about to disappoint an entire team."

- **Animation:** The two heat winners side by side

- **Delivery:** Big-fight introduction

### GAME1-FINAL-02

- **Trigger:** Host taps the loser of the final out

- **Narrator:** "{nickname} wins Santa Says! Seven points to Team {team}!"

- **Caption:** "{nickname} wins Santa Says! Seven points to Team {team}!"

- **Animation:** Champion spotlit, 7 and 3 fly to the tracker

- **Delivery:** Biggest line of the game

### APP-SANTA-PAUSE-01

- **Trigger:** Commands held, or the game came back after a refresh or an Undo

- **Narrator:** "The floor holds. Host, run the commands when everyone is set."

- **Caption:** "The floor holds. Host, run the commands when everyone is set."

- **Animation:** Plate goes quiet, Run the commands button

- **Delivery:** Quick, clear aside to the host

### GAME1-END-01

- **Trigger:** Game complete

- **Narrator:** "That's Santa Says. Obedience tested. Reflexes exposed."

- **Caption:** "That's Santa Says. Obedience tested. Reflexes exposed."

- **Animation:** Final grab icons fill, standings tease

- **Delivery:** Wrap-up

### GAME1-END-02

- **Trigger:** Points summary (template)

- **Narrator:** "Team Santa takes {santa_game_points_words}. Team Grinch takes {grinch_game_points_words}."

- **Caption:** "Team Santa takes {santa_game_points_words}. Team Grinch takes {grinch_game_points_words}."

- **Animation:** Points fly to tracker

- **Delivery:** Clear


## 6. Game 2 — Christmas Rock Paper Scissors (10 pts)

### GAME2-TITLE-01

- **Trigger:** Title card, backdrop-03

- **Narrator:** "Game two. Christmas Rock Paper Scissors."

- **Caption:** "Game two. Christmas Rock Paper Scissors."

- **Animation:** Versus arena, two spotlights

- **Delivery:** Bright

### GAME2-SETUP-01

- **Trigger:** Bracket appears

- **Narrator:** "A single-elimination bracket. Win, and advance. Lose, and judge everyone else."

- **Caption:** "A single-elimination bracket. Win, and advance. Lose, and judge everyone else."

- **Animation:** Bracket draws itself

- **Delivery:** Playful

### GAME2-RULES-01

- **Trigger:** Gesture demo: Santa

- **Narrator:** "Santa is a fist. Jolly. Immovable."

- **Caption:** "Santa is a fist. Jolly. Immovable."

- **Animation:** Fist icon animates

- **Delivery:** Clear

### GAME2-RULES-02

- **Trigger:** Gesture demo: Reindeer

- **Narrator:** "Reindeer is an open hand, fingers spread. Antlers up."

- **Caption:** "Reindeer is an open hand, fingers spread. Antlers up."

- **Animation:** Antlers icon animates

- **Delivery:** Clear

### GAME2-RULES-03

- **Trigger:** Gesture demo: Elf

- **Narrator:** "Elf is two fingers. Pointed ears. Sneaky."

- **Caption:** "Elf is two fingers. Pointed ears. Sneaky."

- **Animation:** Elf ears icon animates

- **Delivery:** Clear

### GAME2-RULES-04

- **Trigger:** Matchup demo

- **Narrator:** "Santa beats Elf. Elf beats Reindeer. Reindeer beats Santa. Yes, really."

- **Caption:** "Santa beats Elf. Elf beats Reindeer. Reindeer beats Santa. Yes, really."

- **Animation:** Three matchup stamps cycle

- **Delivery:** Rhythmic

### GAME2-RULES-05

- **Trigger:** Match format

- **Narrator:** "Best of three throws. First to two. Ties don't count."

- **Caption:** "Best of three throws. First to two. Ties don't count."

- **Animation:** Best-of-three pips appear

- **Delivery:** Clear

### GAME2-PEN-01

- **Trigger:** Penalty demo

- **Narrator:** "Throw late, and you lose that throw. Santa rewards the bold, not the copycats."

- **Caption:** "Throw late, and you lose that throw. Santa rewards the bold, not the copycats."

- **Animation:** Late throw stamped

- **Delivery:** Warning

### GAME2-RULES-06

- **Trigger:** Tie rule

- **Narrator:** "Three ties in a row? Both of you must change gestures. No hiding."

- **Caption:** "Three ties in a row? Both of you must change gestures. No hiding."

- **Animation:** Gesture icons shuffle

- **Delivery:** Firm

### GAME2-SCORE-01

- **Trigger:** Scoring

- **Narrator:** "Champion's team, five points. Runner-up, three. Semifinalists, one each."

- **Caption:** "Champion's team, five points. Runner-up, three. Semifinalists, one each."

- **Animation:** Placement points animate

- **Delivery:** Clear

### GAME2-READY-01

- **Trigger:** Ready

- **Narrator:** "Find your opponent. Shake out those hands. Betrayal is a hand gesture now."

- **Caption:** "Find your opponent. Shake out those hands. Betrayal is a hand gesture now."

- **Animation:** VS screens cycle

- **Delivery:** Teasing

### GAME2-LIVE-01

- **Trigger:** Match intro (template)

- **Narrator:** "{player_a} versus {player_b}. Step up."

- **Caption:** "{player_a} versus {player_b}. Step up."

- **Animation:** VS renderings face off

- **Delivery:** Dramatic

### GAME2-LIVE-02

- **Trigger:** Throw countdown

- **Narrator:** "Rock… paper… scissors… shoot!"

- **Caption:** "Rock… paper… scissors… shoot!"

- **Animation:** Countdown pips, Shoot flash

- **Delivery:** Rhythmic, sharp on shoot

### GAME2-RESULT-01

- **Trigger:** Throw winner

- **Narrator:** "{nickname} takes the throw!"

- **Caption:** "{nickname} takes the throw!"

- **Animation:** Winner icon stamps, pip fills

- **Delivery:** Exciting

### GAME2-RESULT-02

- **Trigger:** Tie throw

- **Narrator:** "Tie! Throw again."

- **Caption:** "Tie! Throw again."

- **Animation:** Tie stamp, reset

- **Delivery:** Brisk

### GAME2-RESULT-03

- **Trigger:** Match winner advances

- **Narrator:** "{nickname} advances! The bracket trembles."

- **Caption:** "{nickname} advances! The bracket trembles."

- **Animation:** Winner moves up bracket

- **Delivery:** Celebratory

### GAME2-RESULT-04

- **Trigger:** Player eliminated

- **Narrator:** "{nickname} is out. Your judging era begins."

- **Caption:** "{nickname} is out. Your judging era begins."

- **Animation:** Rendering grays, judge stamp

- **Delivery:** Sympathetic tease

### GAME2-RESULT-05

- **Trigger:** Bye announced

- **Narrator:** "{nickname} gets a bye. Lucky. Suspiciously lucky."

- **Caption:** "{nickname} gets a bye. Lucky. Suspiciously lucky."

- **Animation:** Bye label on bracket

- **Delivery:** Teasing

### GAME2-LIVE-03

- **Trigger:** Semifinal intro

- **Narrator:** "Semifinal. One win from the final. No pressure."

- **Caption:** "Semifinal. One win from the final. No pressure."

- **Animation:** Bracket zooms semifinal

- **Delivery:** Tense

### GAME2-LIVE-04

- **Trigger:** Final intro

- **Narrator:** "The final. Two contestants. One champion. Hands ready."

- **Caption:** "The final. Two contestants. One champion. Hands ready."

- **Animation:** Final VS, gold frame

- **Delivery:** Grand

### GAME2-END-01

- **Trigger:** Champion crowned

- **Narrator:** "Champion! {nickname} rules the bracket!"

- **Caption:** "Champion! {nickname} rules the bracket!"

- **Animation:** Champion spotlight, confetti

- **Delivery:** Triumphant

### GAME2-END-02

- **Trigger:** Points summary (template)

- **Narrator:** "Five to the champion's team, three to the runner-up, one to each semifinalist. Leaderboard, please."

- **Caption:** "Five to the champion's team, three to the runner-up, one to each semifinalist. Leaderboard, please."

- **Animation:** Points fly to tracker

- **Delivery:** Clear


## 7. Game 3 — Match the Cup (10 pts)

### GAME3-TITLE-01

- **Trigger:** Title card, backdrop-04

- **Narrator:** "Game three. Match the Cup."

- **Caption:** "Game three. Match the Cup."

- **Animation:** Gift vault, boxes A-F glow

- **Delivery:** Mysterious

### GAME3-SETUP-01

- **Trigger:** Eight boxes appear

- **Narrator:** "Eight boxes. A through H. Inside: two candy canes, two ornaments, two cups, two gifts. In pairs. Hidden."

- **Caption:** "Eight boxes. A through H. Inside: two candy canes, two ornaments, two cups, two gifts. In pairs. Hidden."

- **Animation:** Boxes line up, pair icons tease then hide

- **Delivery:** Intriguing

### GAME3-RULES-01

- **Trigger:** Rules demo

- **Narrator:** "Teams take turns. Pick two boxes. Find a matching pair, and score."

- **Caption:** "Teams take turns. Pick two boxes. Find a matching pair, and score."

- **Animation:** Cursor picks two, flip, match confetti

- **Delivery:** Clear

### GAME3-RULES-02

- **Trigger:** Miss demo

- **Narrator:** "No match? The boxes close. And everyone pretends they'll remember."

- **Caption:** "No match? The boxes close. And everyone pretends they'll remember."

- **Animation:** Boxes flip back

- **Delivery:** Comedy

### GAME3-RULES-03

- **Trigger:** Turn order

- **Narrator:** "Teams alternate every turn, even after a match. No hogging the vault."

- **Caption:** "Teams alternate every turn, even after a match. No hogging the vault."

- **Animation:** Turn arrow swaps red/green

- **Delivery:** Firm

### GAME3-PEN-01

- **Trigger:** Penalty / fairness

- **Narrator:** "No peeking. No hints. The vault keeps its secrets, and so will you."

- **Caption:** "No peeking. No hints. The vault keeps its secrets, and so will you."

- **Animation:** Lock icon over boxes

- **Delivery:** Mock-serious

### GAME3-SCORE-01

- **Trigger:** Scoring

- **Narrator:** "Two points per pair. Most pairs earns two bonus points. A tie splits them. Ten total."

- **Caption:** "Two points per pair. Most pairs earns two bonus points. A tie splits them. Ten total."

- **Animation:** Pair icons + bonus star

- **Delivery:** Clear

### GAME3-READY-01

- **Trigger:** Ready

- **Narrator:** "Memories ready? Friendships ready to be tested by cardboard?"

- **Caption:** "Memories ready? Friendships ready to be tested by cardboard?"

- **Animation:** Boxes shuffle glow

- **Delivery:** Teasing

### GAME3-LIVE-01

- **Trigger:** Turn call (template)

- **Narrator:** "Team {team}, your turn. Pick two boxes."

- **Caption:** "Team {team}, your turn. Pick two boxes."

- **Animation:** Team color frame, boxes pulse

- **Delivery:** Clear

### GAME3-LIVE-02

- **Trigger:** First box picked

- **Narrator:** "Box {letter}. Locked in. And the second?"

- **Caption:** "Box {letter}. Locked in. And the second?"

- **Animation:** Box highlights

- **Delivery:** Suspense

### GAME3-LIVE-03

- **Trigger:** Second box picked, pre-reveal

- **Narrator:** "Two boxes chosen. Let's see what the vault gives you…"

- **Caption:** "Two boxes chosen. Let's see what the vault gives you…"

- **Animation:** Boxes tremble, pause

- **Delivery:** Long pause

### GAME3-RESULT-01

- **Trigger:** Match found

- **Narrator:** "It's a match! Two points to Team {team}!"

- **Caption:** "It's a match! Two points to Team {team}!"

- **Animation:** Pair flips, confetti, +3 to tracker

- **Delivery:** Celebratory

### GAME3-RESULT-02

- **Trigger:** Miss

- **Narrator:** "No match. The vault laughs quietly."

- **Caption:** "No match. The vault laughs quietly."

- **Animation:** Boxes close

- **Delivery:** Teasing

### GAME3-RESULT-03

- **Trigger:** Last pair remaining

- **Narrator:** "One pair left. Everyone knows. Nobody say it."

- **Caption:** "One pair left. Everyone knows. Nobody say it."

- **Animation:** Final boxes glow

- **Delivery:** Tense comedy

### GAME3-END-01

- **Trigger:** Game complete

- **Narrator:** "All pairs found. The vault is empty, the secrets are out."

- **Caption:** "All pairs found. The vault is empty, the secrets are out."

- **Animation:** All pairs displayed

- **Delivery:** Wrap-up

### GAME3-END-02

- **Trigger:** Bonus + points (template)

- **Narrator:** "Most pairs bonus goes to Team {team}. Leaderboard, reveal yourselves."

- **Caption:** "Most pairs bonus goes to Team {team}. Leaderboard, reveal yourselves."

- **Animation:** Bonus star flies to tracker

- **Delivery:** Clear

### APP-CUP-ORDER-01

- **Trigger:** Match the Cup begins and one team trails

- **Narrator:** "Team {team}, you are behind, so you choose. First, or second?"

- **Caption:** "Team {team}, you are behind, so you choose. First, or second?"

- **Animation:** Order buttons: Go first, Go second

- **Delivery:** Offer of a small mercy

### APP-CUP-COIN-01

- **Trigger:** Match the Cup begins with the score level

- **Narrator:** "Dead even, so the vault flips a coin. Team {team}, first or second?"

- **Caption:** "Dead even, so the vault flips a coin. Team {team}, first or second?"

- **Animation:** Coin flicker, then the order buttons

- **Delivery:** Playful fairness

### APP-CUP-CALL-01

- **Trigger:** A pair is found

- **Narrator:** "Who called that pair? Host, tap the mastermind."

- **Caption:** "Who called that pair? Host, tap the mastermind."

- **Animation:** Team plaque opens for a tap

- **Delivery:** Quick, clear aside to the host

### APP-CUP-PAIR-01

- **Trigger:** A pair is found in a sold game (no points named)

- **Narrator:** "It is a match! A pair for Team {team}."

- **Caption:** "It is a match! A pair for Team {team}."

- **Animation:** Boxes glow gold

- **Delivery:** Celebratory

### APP-CUP-TIE-01

- **Trigger:** All four pairs found, two each

- **Narrator:** "Two pairs each, so the bonus is split. Five points apiece. Leaderboard, reveal yourselves."

- **Caption:** "Two pairs each, so the bonus is split. Five points apiece. Leaderboard, reveal yourselves."

- **Animation:** Bonus splits, 5 and 5

- **Delivery:** Even-handed, amused


## 8. Game 4 — Candy Cane Sniper (10 pts)

### GAME4-TITLE-01

- **Trigger:** Title card, backdrop-05

- **Narrator:** "Game four. Candy Cane Sniper."

- **Caption:** "Game four. Candy Cane Sniper."

- **Animation:** Snowy target range, glowing bucket

- **Delivery:** Bright

### GAME4-SETUP-01

- **Trigger:** Setup: line + target

- **Narrator:** "One throwing line. One bucket. Mini candy canes. Six feet of destiny."

- **Caption:** "One throwing line. One bucket. Mini candy canes. Six feet of destiny."

- **Animation:** Lane lines draw to target

- **Delivery:** Playful

### GAME4-POS-01

- **Trigger:** Positions / order

- **Narrator:** "Everyone throws. Three canes each. Teams alternate, snake order."

- **Caption:** "Everyone throws. Three canes each. Teams alternate, snake order."

- **Animation:** Throw order list animates

- **Delivery:** Clear

### GAME4-RULES-01

- **Trigger:** Rules demo: hit

- **Narrator:** "Underhand toss. It has to land in, and stay in. Bounce-ins count."

- **Caption:** "Underhand toss. It has to land in, and stay in. Bounce-ins count."

- **Animation:** Arc toss into bucket, Hit stamp

- **Delivery:** Clear

### GAME4-RULES-02

- **Trigger:** Rules demo: miss

- **Narrator:** "Rim out? That's a miss. The bucket has standards."

- **Caption:** "Rim out? That's a miss. The bucket has standards."

- **Animation:** Rim bounce out, Miss stamp

- **Delivery:** Teasing

### GAME4-PEN-01

- **Trigger:** Penalty demo: foot fault

- **Narrator:** "Foot over the line before you release? Fault. One retry per player. Then it counts as a miss."

- **Caption:** "Foot over the line before you release? Fault. One retry per player. Then it counts as a miss."

- **Animation:** Foot crosses line, fault stamp

- **Delivery:** Firm

### GAME4-RULES-03

- **Trigger:** Safety / retrieval

- **Narrator:** "Nobody retrieves until both throwers finish. Underhand only. Never toward a person."

- **Caption:** "Nobody retrieves until both throwers finish. Underhand only. Never toward a person."

- **Animation:** Lane-clear icon

- **Delivery:** Serious, brief

### GAME4-SCORE-01

- **Trigger:** Scoring

- **Narrator:** "Ten points split by team hit rate. Bigger team, no free lunch."

- **Caption:** "Ten points split by team hit rate. Bigger team, no free lunch."

- **Animation:** Hit-rate bars fill red/green

- **Delivery:** Clear

### GAME4-READY-01

- **Trigger:** Ready

- **Narrator:** "Snipers, to the line. Candy canes are not a contact sport."

- **Caption:** "Snipers, to the line. Candy canes are not a contact sport."

- **Animation:** First throwers spotlight

- **Delivery:** Teasing

### GAME4-LIVE-01

- **Trigger:** Thrower called (template)

- **Narrator:** "{nickname}, your three canes. Make them count."

- **Caption:** "{nickname}, your three canes. Make them count."

- **Animation:** Thrower rendering + cane icons

- **Delivery:** Encouraging

### GAME4-RESULT-01

- **Trigger:** Hit

- **Narrator:** "In! It stays! Hit for {nickname}!"

- **Caption:** "In! It stays! Hit for {nickname}!"

- **Animation:** Hit stamp, cane icon fills

- **Delivery:** Exciting

### GAME4-RESULT-02

- **Trigger:** Miss

- **Narrator:** "Out. The bucket remains unmoved."

- **Caption:** "Out. The bucket remains unmoved."

- **Animation:** Miss stamp

- **Delivery:** Dry

### GAME4-RESULT-03

- **Trigger:** Foot fault

- **Narrator:** "Fault! Foot over the line. One retry, {nickname}."

- **Caption:** "Fault! Foot over the line. One retry, {nickname}."

- **Animation:** Fault stamp

- **Delivery:** Firm

### GAME4-RESULT-04

- **Trigger:** Perfect round (3 hits)

- **Narrator:** "Three for three! {nickname} is a menace with a candy cane."

- **Caption:** "Three for three! {nickname} is a menace with a candy cane."

- **Animation:** Triple hit flare

- **Delivery:** Triumphant

### GAME4-RESULT-05

- **Trigger:** Zero hits

- **Narrator:** "Zero. Bold strategy. The bucket sends its regards."

- **Caption:** "Zero. Bold strategy. The bucket sends its regards."

- **Animation:** Empty cane icons

- **Delivery:** Gentle roast

### GAME4-END-01

- **Trigger:** Game complete

- **Narrator:** "Sniping complete. Let's count what stayed in."

- **Caption:** "Sniping complete. Let's count what stayed in."

- **Animation:** Hit-rate bars finalize

- **Delivery:** Wrap-up

### GAME4-END-02

- **Trigger:** Points summary (template)

- **Narrator:** "By hit rate: Team Santa {santa_game_points_words}, Team Grinch {grinch_game_points_words}."

- **Caption:** "By hit rate: Team Santa {santa_game_points_words}, Team Grinch {grinch_game_points_words}."

- **Animation:** Points fly to tracker

- **Delivery:** Clear

### GAME4-END-03

- **Trigger:** 0-0 tie variant

- **Narrator:** "Nobody hit a thing. Five points each. Santa is stunned."

- **Caption:** "Nobody hit a thing. Five points each. Santa is stunned."

- **Animation:** 5-5 stamp

- **Delivery:** Comedy

### APP-SNIPE-AGAIN-01

- **Trigger:** Second foot fault by the same thrower

- **Narrator:** "Foot over the line again, {nickname}. That one is a miss."

- **Caption:** "Foot over the line again, {nickname}. That one is a miss."

- **Animation:** Miss token

- **Delivery:** Mock stern


## 9. Game 5 — Team Tic Tac Toe (10 pts: most boards 7, other team 3, level 5 each)

**Played for real in the room.** The app does not simulate this game. It shows the rules, names whose turn it is, keeps the clock, and takes the score or the winner from the host. A cup-flip relay on a real 3 by 3 grid with real X and O markers. The app names each flipper (the host taps Next flipper after every flip), runs a four-minute clock for each board, and the host taps Santa board, Grinch board or Draw. Boards are played until everyone has flipped at least once. There is no board on the screen.

### GAME5-TITLE-01

- **Trigger:** Game 5 title card

- **Narrator:** "Game five. Team Tic Tac Toe."

- **Caption:** "Game five. Team Tic Tac Toe."

- **Animation:** Title card over the arena backdrop

- **Delivery:** Announcer voice

### GAME5-SETUP-01

- **Trigger:** Rules demo, frame 1

- **Narrator:** "A real grid, taped on the floor. Three by three. Team Santa plays X. Team Grinch plays O."

- **Caption:** "A real grid, taped on the floor. Three by three. Team Santa plays X. Team Grinch plays O."

- **Animation:** A grid with one X and one O; label: a real grid on the floor

- **Delivery:** Clear; land "real grid", X and O

### GAME5-POS-01

- **Trigger:** Rules demo, frame 2

- **Narrator:** "Each team lines up at the table. One cup, standing on the edge."

- **Caption:** "Each team lines up at the table. One cup, standing on the edge."

- **Animation:** A figure of each team either side, cup on the table edge

- **Delivery:** Setting the scene

### GAME5-RULES-01

- **Trigger:** Rules demo, frame 3

- **Narrator:** "On your turn, flip the cup. One try. It has to land upside down."

- **Caption:** "On your turn, flip the cup. One try. It has to land upside down."

- **Animation:** Cup flips in the air

- **Delivery:** Each short sentence its own beat

### GAME5-RULES-02

- **Trigger:** Rules demo, frame 4

- **Narrator:** "Land it, and you carry your team's mark to the grid and set it down."

- **Caption:** "Land it, and you carry your team's mark to the grid and set it down."

- **Animation:** Cup lands, green tick, an X appears in the centre of the demo grid

- **Delivery:** Reward in the voice

### GAME5-RULES-03

- **Trigger:** Rules demo, frame 5

- **Narrator:** "Miss, and you place nothing. Either way the turn passes, and your next teammate steps up."

- **Caption:** "Miss, and you place nothing. Either way the turn passes, and your next teammate steps up."

- **Animation:** Cup on its side, red X, the other figure steps up

- **Delivery:** Shrug, move on

### GAME5-RULES-04

- **Trigger:** Rules demo, frame 6

- **Narrator:** "Three in a row wins the board. A full grid with no line is a draw. We play boards until everyone has flipped."

- **Caption:** "Three in a row wins the board. A full grid with no line is a draw. We play boards until everyone has flipped."

- **Animation:** Three X in a diagonal glow gold

- **Delivery:** Build to "wins the board"

### GAME5-RULES-05

- **Trigger:** Rules demo, frame 7

- **Narrator:** "Every board is on a four-minute clock. If time runs out with no line, that board is a draw."

- **Caption:** "Every board is on a four-minute clock. If time runs out with no line, that board is a draw."

- **Animation:** A ring with a 4 beside the grid

- **Delivery:** Brisk; the clock is a fact, not a threat

### GAME5-SCORE-01

- **Trigger:** Rules demo, frame 8

- **Narrator:** "Most boards won takes seven points. The other team takes three. Level is five each. Ten total."

- **Caption:** "Most boards won takes seven points. The other team takes three. Level is five each. Ten total."

- **Animation:** Score label: most boards 7, other team 3

- **Delivery:** Clear numbers

### GAME5-READY-01

- **Trigger:** Ready screen

- **Narrator:** "Cups on the edge. Markers in hand. Strategy optional."

- **Caption:** "Cups on the edge. Markers in hand. Strategy optional."

- **Animation:** Demo loops silently

- **Delivery:** Dry

### APP-TTT-HOST-01

- **Trigger:** Game begins, before the first board (shown again as the caption after a refresh)

- **Narrator:** "Host, tap Next flipper after every flip, and tap the winner when a board is won."

- **Caption:** "Host, tap Next flipper after every flip, and tap the winner when a board is won."

- **Animation:** Start the board button

- **Delivery:** Quick, clear aside to the host

### GAME5-LIVE-02

- **Trigger:** Host taps Start the board, or New board

- **Narrator:** "Four minutes on the board clock. Go!"

- **Caption:** "Four minutes on the board clock. Go!"

- **Animation:** 4:00 clock ring starts beside the flipper

- **Delivery:** Starter's call

### GAME5-LIVE-01

- **Trigger:** Each turn: the app names the next flipper (host taps Next flipper after every flip)

- **Narrator:** "{nickname}, flip for Team {team}!"

- **Caption:** "{nickname}, flip for Team {team}!"

- **Animation:** Flipper chip on the left, "flips for X" or "flips for O"

- **Delivery:** Quick call, name first

### GAME5-LIVE-03

- **Trigger:** Board clock reaches one minute

- **Narrator:** "One minute left on this board."

- **Caption:** "One minute left on this board."

- **Animation:** Ring a quarter full

- **Delivery:** Calm time check

### GAME5-RESULT-01

- **Trigger:** Host taps Santa board or Grinch board

- **Narrator:** "Three in a row! Team {team} takes the board!"

- **Caption:** "Three in a row! Team {team} takes the board!"

- **Animation:** Board count for that team ticks up

- **Delivery:** Big

### GAME5-RESULT-02

- **Trigger:** Host taps Draw

- **Narrator:** "No line. That board is a draw."

- **Caption:** "No line. That board is a draw."

- **Animation:** Plate reads "Board drawn"

- **Delivery:** Deflated, amused

### GAME5-RESULT-03

- **Trigger:** Board clock reaches zero

- **Narrator:** "Time! No three in a row means this board is a draw. Host, call it."

- **Caption:** "Time! No three in a row means this board is a draw. Host, call it."

- **Animation:** Ring turns red, buzzer; the host still makes the call

- **Delivery:** Whistle-blow, then hand it to the host

### GAME5-LIVE-04

- **Trigger:** A board is called and someone has still not flipped

- **Narrator:** "Not everyone has flipped yet. Clear the grid. New board."

- **Caption:** "Not everyone has flipped yet. Clear the grid. New board."

- **Animation:** New board button

- **Delivery:** Brisk reset

### GAME5-END-01

- **Trigger:** Game over

- **Narrator:** "That's Team Tic Tac Toe. Three in a row has never been this stressful."

- **Caption:** "That's Team Tic Tac Toe. Three in a row has never been this stressful."

- **Animation:** Result cards

- **Delivery:** Wry sign-off

### GAME5-END-02

- **Trigger:** One team won more boards

- **Narrator:** "Team {team} wins it on boards."

- **Caption:** "Team {team} wins it on boards."

- **Animation:** Winning team card lifts

- **Delivery:** Declarative

### GAME5-END-03

- **Trigger:** Boards level

- **Narrator:** "Boards are level. Nothing between them."

- **Caption:** "Boards are level. Nothing between them."

- **Animation:** Both cards level

- **Delivery:** Even


## 10. Game 6 — Ping Pong Roll (10 pts split by each team's average roll)

**Played for real in the room.** The app does not simulate this game. It shows the rules, names whose turn it is, keeps the clock, and takes the score or the winner from the host. One roll each on a real table with three taped zones. The host taps what each roll scored (Off: 0, 1 point, 2 points, 3 points); the app keeps the tally and splits the ten.

### GAME6-TITLE-01

- **Trigger:** Game 6 title card

- **Narrator:** "Game six. Ping Pong Roll."

- **Caption:** "Game six. Ping Pong Roll."

- **Animation:** Title card over the range backdrop

- **Delivery:** Announcer voice

### GAME6-SETUP-01

- **Trigger:** Rules demo, frame 1

- **Narrator:** "One table. Three zones taped at the far end. One point, two points, and at the very edge, three."

- **Caption:** "One table. Three zones taped at the far end. One point, two points, and at the very edge, three."

- **Animation:** Table from above, zones 1, 2, 3 lit in turn

- **Delivery:** Count the zones up; relish "three"

### GAME6-POS-01

- **Trigger:** Rules demo, frame 2

- **Narrator:** "Roller at the near end. One ball. One roll. Everyone gets a turn."

- **Caption:** "Roller at the near end. One ball. One roll. Everyone gets a turn."

- **Animation:** Figure at the near end with the ball

- **Delivery:** Three short beats

### GAME6-RULES-01

- **Trigger:** Rules demo, frame 3

- **Narrator:** "Roll the ball along the table. Where it stops is what you score."

- **Caption:** "Roll the ball along the table. Where it stops is what you score."

- **Animation:** Ball rolls and stops in the 2, green tick

- **Delivery:** Simple, clear

### GAME6-RULES-02

- **Trigger:** Rules demo, frame 4

- **Narrator:** "Stop short of the tape, and it's zero. Roll off the table, and it's zero. Greed has a price."

- **Caption:** "Stop short of the tape, and it's zero. Roll off the table, and it's zero. Greed has a price."

- **Animation:** Ball runs off the far edge, red X

- **Delivery:** Schadenfreude on "greed has a price"

### GAME6-PEN-01

- **Trigger:** Rules demo, frame 5

- **Narrator:** "It's a roll, not a throw. The ball stays on the table from the moment you let go."

- **Caption:** "It's a roll, not a throw. The ball stays on the table from the moment you let go."

- **Animation:** Ball in the air above the table, red X

- **Delivery:** Firm

### GAME6-SCORE-01

- **Trigger:** Rules demo, frame 6

- **Narrator:** "Each team's average roll splits the ten points. A bigger team gets no bigger share."

- **Caption:** "Each team's average roll splits the ten points. A bigger team gets no bigger share."

- **Animation:** Score label: team average splits 10

- **Delivery:** Fairness, plainly

### GAME6-READY-01

- **Trigger:** Ready screen

- **Narrator:** "Soft hands. Steady nerves. Nobody sneeze."

- **Caption:** "Soft hands. Steady nerves. Nobody sneeze."

- **Animation:** Demo loops silently

- **Delivery:** Whispered tension

### GAME6-LIVE-01

- **Trigger:** Each roll: the next roller is named

- **Narrator:** "{nickname}, you're up. One roll."

- **Caption:** "{nickname}, you're up. One roll."

- **Animation:** Roller chip on the left, the tally in the middle

- **Delivery:** Quick call

### APP-PONG-HOST-01

- **Trigger:** After the first roller is named

- **Narrator:** "Host, tap the zone where the ball stopped."

- **Caption:** "Host, tap the zone where the ball stopped."

- **Animation:** Four score buttons in the dock: Off: 0, 1 point, 2 points, 3 points

- **Delivery:** Quick, clear aside to the host

### GAME6-RESULT-01

- **Trigger:** Host taps 3 points

- **Narrator:** "Three points! Right on the edge. Outrageous."

- **Caption:** "Three points! Right on the edge. Outrageous."

- **Animation:** Plate reads "Last roll: 3 points", tally ticks up

- **Delivery:** Astonished

### GAME6-RESULT-02

- **Trigger:** Host taps 2 points

- **Narrator:** "Two points. Very tidy."

- **Caption:** "Two points. Very tidy."

- **Animation:** Plate reads "Last roll: 2 points", tally ticks up

- **Delivery:** Approving

### GAME6-RESULT-03

- **Trigger:** Host taps 1 point

- **Narrator:** "One point. It counts."

- **Caption:** "One point. It counts."

- **Animation:** Plate reads "Last roll: 1 point", tally ticks up

- **Delivery:** Faint praise

### GAME6-RESULT-04

- **Trigger:** Host taps Off: 0

- **Narrator:** "Zero. The table giveth, and the table taketh away."

- **Caption:** "Zero. The table giveth, and the table taketh away."

- **Animation:** Plate reads "Last roll: off, 0"

- **Delivery:** Mock solemn

### GAME6-END-01

- **Trigger:** Last roll taken

- **Narrator:** "That's Ping Pong Roll. Physics remains undefeated."

- **Caption:** "That's Ping Pong Roll. Physics remains undefeated."

- **Animation:** Result cards

- **Delivery:** Wry sign-off

### GAME6-END-02

- **Trigger:** After the sign-off

- **Narrator:** "Team Santa averages {santa_average_words} a roll. Team Grinch, {grinch_average_words}."

- **Caption:** "Team Santa averages {santa_average_words} a roll. Team Grinch, {grinch_average_words}."

- **Animation:** Team tallies

- **Delivery:** Read the averages cleanly

### GAME6-END-03

- **Trigger:** Nobody scored a point (unsold game)

- **Narrator:** "Nobody scored a single point. Five each, and we never speak of this again."

- **Caption:** "Nobody scored a single point. Five each, and we never speak of this again."

- **Animation:** Both cards show 5

- **Delivery:** Disbelief


## 11. Game 7 — Cup Hands (10 pts split by items in the bowl per player)

**Played for real in the room.** The app does not simulate this game. It shows the rules, names whose turn it is, keeps the clock, and takes the score or the winner from the host. The item the players carry is the host's choice; the script names marshmallows only as the example. The app keeps the fifteen seconds for each pair. After every pair the host counts what each player carried and enters it; the app adds it to the team tallies and splits the ten at the end.

### GAME7-TITLE-01

- **Trigger:** Game 7 title card

- **Narrator:** "Game seven. Cup Hands."

- **Caption:** "Game seven. Cup Hands."

- **Animation:** Title card over the workshop backdrop

- **Delivery:** Announcer voice

### GAME7-SETUP-01

- **Trigger:** Rules demo, frame 1

- **Narrator:** "Two bowls. One pile of small items in the middle. Host's choice. Marshmallows are traditional."

- **Caption:** "Two bowls. One pile of small items in the middle. Host's choice. Marshmallows are traditional."

- **Animation:** Two bowls, a pile in the middle

- **Delivery:** Land "host's choice"; marshmallows as the example

### GAME7-POS-01

- **Trigger:** Rules demo, frame 2

- **Narrator:** "One player from each team at the table. A cup over each hand. No fingers. No thumbs."

- **Caption:** "One player from each team at the table. A cup over each hand. No fingers. No thumbs."

- **Animation:** A figure of each team, cup over the hand

- **Delivery:** Deadpan on "no thumbs"

### GAME7-RULES-01

- **Trigger:** Rules demo, frame 3

- **Narrator:** "You have fifteen seconds. Carry items from the pile to your team's bowl, using only your cup hands."

- **Caption:** "You have fifteen seconds. Carry items from the pile to your team's bowl, using only your cup hands."

- **Animation:** Figures carry items to their bowls, ring shows 15

- **Delivery:** Urgent

### GAME7-RULES-02

- **Trigger:** Rules demo, frame 4

- **Narrator:** "When time is called, cups off. The host counts what you carried, and the next teammate steps in. Everyone gets one turn."

- **Caption:** "When time is called, cups off. The host counts what you carried, and the next teammate steps in. Everyone gets one turn."

- **Animation:** Figures dim, next teammate

- **Delivery:** Orderly

### GAME7-PEN-01

- **Trigger:** Rules demo, frame 5

- **Narrator:** "Drop it on the way, and it stays dropped. Only what is in the bowl counts."

- **Caption:** "Drop it on the way, and it stays dropped. Only what is in the bowl counts."

- **Animation:** An item on the floor with a red X

- **Delivery:** Firm, simple

### GAME7-SCORE-01

- **Trigger:** Rules demo, frame 6

- **Narrator:** "Every count goes on your team's tally. Items per player split the ten points, so a bigger team gets no bigger share."

- **Caption:** "Every count goes on your team's tally. Items per player split the ten points, so a bigger team gets no bigger share."

- **Animation:** Both bowls up, score label: items per player

- **Delivery:** Fairness, plainly

### GAME7-READY-01

- **Trigger:** Ready screen

- **Narrator:** "Cups on. Dignity off."

- **Caption:** "Cups on. Dignity off."

- **Animation:** Demo loops silently

- **Delivery:** Deadpan

### GAME7-LIVE-01

- **Trigger:** A leg with a player from each team

- **Narrator:** "Leg {leg_words}. {player_a} for Team Santa. {player_b} for Team Grinch. Cups on."

- **Caption:** "Leg {leg_words}. {player_a} for Team Santa. {player_b} for Team Grinch. Cups on."

- **Animation:** The two players either side of the clock

- **Delivery:** Ring announcer, two names

### GAME7-LIVE-02

- **Trigger:** A leg where only the larger team has a player left

- **Narrator:** "Leg {leg_words}. {nickname} goes alone for Team {team}. Cups on."

- **Caption:** "Leg {leg_words}. {nickname} goes alone for Team {team}. Cups on."

- **Animation:** One player, the other side reads "all done"

- **Delivery:** Same energy, one name

### GAME7-LIVE-03

- **Trigger:** Host taps Start 15 seconds

- **Narrator:** "Fifteen seconds. Go!"

- **Caption:** "Fifteen seconds. Go!"

- **Animation:** Clock ring starts

- **Delivery:** Starter's call

### GAME7-LIVE-04

- **Trigger:** Clock reaches five seconds

- **Narrator:** "Five seconds!"

- **Caption:** "Five seconds!"

- **Animation:** Ring nearly empty

- **Delivery:** Shouted warning

### GAME7-RESULT-01

- **Trigger:** Clock reaches zero (or host taps Time now)

- **Narrator:** "Time! Cups off. Step away from the bowl."

- **Caption:** "Time! Cups off. Step away from the bowl."

- **Animation:** Ring turns red, buzzer

- **Delivery:** Whistle-blow

### GAME7-LIVE-05

- **Trigger:** The last count is locked

- **Narrator:** "That's everyone. Here comes the tally."

- **Caption:** "That's everyone. Here comes the tally."

- **Animation:** Both tallies pulse

- **Delivery:** Drum-roll in the voice

### APP-HANDS-COUNT-01

- **Trigger:** Time is up on a leg

- **Narrator:** "Host, count them out loud, then lock it in."

- **Caption:** "Host, count them out loud, then lock it in."

- **Animation:** Two count boxes, one under each player, with each team tally

- **Delivery:** Quick, clear aside to the host

### APP-HANDS-BAD-01

- **Trigger:** A count is missing or is not a whole number

- **Narrator:** "That count does not add up. Whole numbers only, host."

- **Caption:** "That count does not add up. Whole numbers only, host."

- **Animation:** Fields shake

- **Delivery:** Quick, clear aside to the host, teasing

### GAME7-RESULT-03

- **Trigger:** Host locks the count for a pair

- **Narrator:** "{player_a}, {santa_count_words}. {player_b}, {grinch_count_words}."

- **Caption:** "{player_a}, {santa_count_words}. {player_b}, {grinch_count_words}."

- **Animation:** Both counts land on the two team tallies

- **Delivery:** Scorekeeper, quick; names first

### GAME7-RESULT-04

- **Trigger:** Host locks the count for a player who went alone

- **Narrator:** "{nickname}, {count_words}."

- **Caption:** "{nickname}, {count_words}."

- **Animation:** The count lands on that team tally

- **Delivery:** Scorekeeper, quick

### GAME7-RESULT-02

- **Trigger:** After the last count

- **Narrator:** "Team Santa, {santa_count_words} in all. Team Grinch, {grinch_count_words}."

- **Caption:** "Team Santa, {santa_count_words} in all. Team Grinch, {grinch_count_words}."

- **Animation:** Team tallies, then the result cards

- **Delivery:** Clear numbers

### GAME7-END-01

- **Trigger:** After the counts

- **Narrator:** "That's Cup Hands. Opposable thumbs: deeply underrated."

- **Caption:** "That's Cup Hands. Opposable thumbs: deeply underrated."

- **Animation:** Result cards

- **Delivery:** Wry sign-off

### GAME7-END-02

- **Trigger:** Both bowls empty (unsold game)

- **Narrator:** "Nothing in either bowl. Remarkable. Five points each."

- **Caption:** "Nothing in either bowl. Remarkable. Five points each."

- **Animation:** Both cards show 5

- **Delivery:** Awed disbelief


## 12. Game 8 — Wrap a Teammate (10 pts: host judges, winner 7, other team 3, tie 5 each)

**Played for real in the room.** The app does not simulate this game. It shows the rules, names whose turn it is, keeps the clock, and takes the score or the winner from the host. The app keeps the two minutes and takes the host's verdict. `GAME8-SAFE-01` and `GAME8-SAFE-02` are safety lines. They are spoken in the rules, each over its own demo frame. If the host skips the rules, the rule is still spoken when the clock starts (`GAME8-LIVE-03`: "Faces clear. Tape on paper only.") and it stays written on the table for the whole two minutes.

### GAME8-TITLE-01

- **Trigger:** Game 8 title card

- **Narrator:** "Game eight. Wrap a Teammate."

- **Caption:** "Game eight. Wrap a Teammate."

- **Animation:** Title card over the lodge backdrop

- **Delivery:** Announcer voice

### GAME8-SETUP-01

- **Trigger:** Rules demo, frame 1

- **Narrator:** "Each team gets wrapping paper and tape. And one teammate brave enough to become a gift."

- **Caption:** "Each team gets wrapping paper and tape. And one teammate brave enough to become a gift."

- **Animation:** A gift token for each team

- **Delivery:** Warm, then a grin on "become a gift"

### GAME8-POS-01

- **Trigger:** Rules demo, frame 2

- **Narrator:** "Choose who gets wrapped. They stand still. Everyone else on the team wraps."

- **Caption:** "Choose who gets wrapped. They stand still. Everyone else on the team wraps."

- **Animation:** One figure per team in the middle, teammates either side

- **Delivery:** Instruction, unhurried

### GAME8-RULES-01

- **Trigger:** Rules demo, frame 3

- **Narrator:** "You have two minutes. The whole team wraps at once. Neat, festive, and covered from the shoulders down."

- **Caption:** "You have two minutes. The whole team wraps at once. Neat, festive, and covered from the shoulders down."

- **Animation:** Teammates reach in, label 2:00

- **Delivery:** Energy up

### GAME8-SAFE-01

- **Trigger:** Rules demo, frame 4 (safety)

- **Narrator:** "Safety first. The face, the mouth, the nose and the neck stay uncovered. Always."

- **Caption:** "Safety first. The face, the mouth, the nose and the neck stay uncovered. Always."

- **Animation:** One figure large, red X, red label: face, mouth, nose, neck never covered

- **Delivery:** SLOW and plain. No joke in the voice.

### GAME8-SAFE-02

- **Trigger:** Rules demo, frame 5 (safety)

- **Narrator:** "Tape goes on paper only. Never on skin. Never on hair. Nothing tight. If your gift says stop, you stop."

- **Caption:** "Tape goes on paper only. Never on skin. Never on hair. Nothing tight. If your gift says stop, you stop."

- **Animation:** Same figure, red label: tape on paper only

- **Delivery:** SLOW and plain. No joke in the voice.

### GAME8-RULES-02

- **Trigger:** Rules demo, frame 6

- **Narrator:** "When time is up, hands off. The host judges the best wrapped teammate. Bows count. Rips do not."

- **Caption:** "When time is up, hands off. The host judges the best wrapped teammate. Bows count. Rips do not."

- **Animation:** Teammates step back, green tick

- **Delivery:** Back to playful

### GAME8-SCORE-01

- **Trigger:** Rules demo, frame 7

- **Narrator:** "The winning team takes seven points. The other takes three. Too close to call is five each."

- **Caption:** "The winning team takes seven points. The other takes three. Too close to call is five each."

- **Animation:** Score label: winner 7, other team 3, tie 5 each

- **Delivery:** Clear numbers

### GAME8-READY-01

- **Trigger:** Ready screen

- **Narrator:** "Wrappers, ready. Gifts, deep breath. You agreed to this."

- **Caption:** "Wrappers, ready. Gifts, deep breath. You agreed to this."

- **Animation:** Demo loops silently

- **Delivery:** Mock sympathy

### GAME8-LIVE-01

- **Trigger:** Game begins: choosing the gifts

- **Narrator:** "Host, tap the teammate each team is wrapping."

- **Caption:** "Host, tap the teammate each team is wrapping."

- **Animation:** Both team plaques open for a tap

- **Delivery:** Quick, clear aside to the host

### GAME8-LIVE-02

- **Trigger:** Host taps a team's gift

- **Narrator:** "Team {team} will wrap {nickname}. Brave. Possibly foolish."

- **Caption:** "Team {team} will wrap {nickname}. Brave. Possibly foolish."

- **Animation:** Chip gets a gold "The gift" flag

- **Delivery:** Admiring, then doubtful

### APP-WRAP-NEED-01

- **Trigger:** Host tries to start the clock before both gifts are chosen

- **Narrator:** "Each team needs a gift. Host, tap the teammate being wrapped."

- **Caption:** "Each team needs a gift. Host, tap the teammate being wrapped."

- **Animation:** Plaques pulse

- **Delivery:** Quick, clear aside to the host

### GAME8-LIVE-03

- **Trigger:** Host taps Start 2:00

- **Narrator:** "Two minutes on the clock. Faces clear. Tape on paper only. Wrap!"

- **Caption:** "Two minutes on the clock. Faces clear. Tape on paper only. Wrap!"

- **Animation:** 2:00 ring starts, the two gifts either side, safety tag stays on screen

- **Delivery:** Starter's call; the two safety phrases stay clear

### GAME8-LIVE-04

- **Trigger:** Clock reaches one minute

- **Narrator:** "One minute left."

- **Caption:** "One minute left."

- **Animation:** Ring half empty

- **Delivery:** Calm time check

### GAME8-LIVE-05

- **Trigger:** Clock reaches ten seconds

- **Narrator:** "Ten seconds!"

- **Caption:** "Ten seconds!"

- **Animation:** Ring nearly empty

- **Delivery:** Urgent

### GAME8-RESULT-01

- **Trigger:** Clock reaches zero (or host taps Stop: judge now)

- **Narrator:** "Time! Hands off the gifts. Step back and admire what you have done."

- **Caption:** "Time! Hands off the gifts. Step back and admire what you have done."

- **Animation:** Ring turns red, buzzer

- **Delivery:** Whistle-blow, then amused

### GAME8-LIVE-06

- **Trigger:** Judging

- **Narrator:** "Host, inspect the gifts. Then choose your winner."

- **Caption:** "Host, inspect the gifts. Then choose your winner."

- **Animation:** Three verdict buttons

- **Delivery:** Quick, clear aside to the host, ceremonious

### GAME8-RESULT-02

- **Trigger:** Host picks a winner

- **Narrator:** "The better wrapping belongs to… Team {team}!"

- **Caption:** "The better wrapping belongs to… Team {team}!"

- **Animation:** Winning gift spotlit

- **Delivery:** Drum-roll pause before the team

### GAME8-RESULT-03

- **Trigger:** Host picks Tie

- **Narrator:** "Too close to call. The host declares a tie."

- **Caption:** "Too close to call. The host declares a tie."

- **Animation:** Both gifts lit

- **Delivery:** Diplomatic

### GAME8-END-01

- **Trigger:** After the verdict

- **Narrator:** "That's Wrap a Teammate. Please unwrap your friends. Gently."

- **Caption:** "That's Wrap a Teammate. Please unwrap your friends. Gently."

- **Animation:** Result cards

- **Delivery:** Fond; land "gently"


## 13. Game 9 — Grab the Mic (10 pts split by words sung, finale game)

The app names the singer; there is no race for the mic. The word is shown, never spoken. Twenty words are stored and shuffled once a night.

### GAME9-TITLE-01

- **Trigger:** Game 9 title card

- **Narrator:** "Final game. Grab the Mic."

- **Caption:** "Final game. Grab the Mic."

- **Animation:** Title card over the concert stage

- **Delivery:** Biggest title read of the night

### GAME9-SETUP-01

- **Trigger:** Rules demo, frame 1

- **Narrator:** "One microphone. Center stage. Twenty words waiting in the dark. Maximum drama."

- **Caption:** "One microphone. Center stage. Twenty words waiting in the dark. Maximum drama."

- **Animation:** Mic centre stage, word card face down

- **Delivery:** Theatrical

### GAME9-POS-01

- **Trigger:** Rules demo, frame 2

- **Narrator:** "No racing for it. The North Pole picks the singer. When your name is called, the mic is yours."

- **Caption:** "No racing for it. The North Pole picks the singer. When your name is called, the mic is yours."

- **Animation:** One figure steps to the mic, the other waits dimmed

- **Delivery:** Authority on "the North Pole picks"

### GAME9-RULES-01

- **Trigger:** Rules demo, frame 3

- **Narrator:** "A word appears. Sing a real song line with that exact word in it."

- **Caption:** "A word appears. Sing a real song line with that exact word in it."

- **Animation:** Card flips to a word, green tick

- **Delivery:** Clear rule

### GAME9-RULES-02

- **Trigger:** Rules demo, frame 4

- **Narrator:** "At least four words of the song. Start within five seconds. No humming your way out."

- **Caption:** "At least four words of the song. Start within five seconds. No humming your way out."

- **Animation:** Ring shows 5

- **Delivery:** Rapid, teasing on humming

### GAME9-RULES-03

- **Trigger:** Rules demo, frame 5

- **Narrator:** "No song repeats tonight. Your shower playlist has limits."

- **Caption:** "No song repeats tonight. Your shower playlist has limits."

- **Animation:** Red label: no song twice

- **Delivery:** Dry

### GAME9-PEN-01

- **Trigger:** Rules demo, frame 6

- **Narrator:** "Wrong song, repeated song, or too slow, and the other team gets one steal. Five seconds. Anyone on that team may sing."

- **Caption:** "Wrong song, repeated song, or too slow, and the other team gets one steal. Five seconds. Anyone on that team may sing."

- **Animation:** Singer dims, the other figure reaches with its own ring of 5

- **Delivery:** Threat with a smile

### GAME9-RULES-04

- **Trigger:** Rules demo, frame 7

- **Narrator:** "Both teams get the same number of turns, and everyone sings at least once."

- **Caption:** "Both teams get the same number of turns, and everyone sings at least once."

- **Animation:** Both figures level

- **Delivery:** Fairness, plainly

### GAME9-SCORE-01

- **Trigger:** Rules demo, frame 8

- **Narrator:** "Every word you land counts for your team. Words sung split the ten points. Everything can still change."

- **Caption:** "Every word you land counts for your team. Words sung split the ten points. Everything can still change."

- **Animation:** Card turns gold: 10

- **Delivery:** Stakes, building

### GAME9-READY-01

- **Trigger:** Ready screen

- **Narrator:** "Voices warmed? Friendships warmed? Here we go."

- **Caption:** "Voices warmed? Friendships warmed? Here we go."

- **Animation:** Demo loops silently

- **Delivery:** Warm-up patter

### GAME9-LIVE-01

- **Trigger:** Each turn: the app names the singer

- **Narrator:** "{nickname}, the mic is yours. Singing for Team {team}."

- **Caption:** "{nickname}, the mic is yours. Singing for Team {team}."

- **Animation:** Singer chip spotlit beside the face-down card

- **Delivery:** Name first, big

### GAME9-LIVE-02

- **Trigger:** Host taps Show the word

- **Narrator:** "Your word is on the screen. Five seconds. Sing!"

- **Caption:** "Your word is on the screen. Five seconds. Sing!"

- **Animation:** Card flips, 5-second ring starts; the word itself is never spoken

- **Delivery:** Fast, a starter's call

### GAME9-LIVE-03

- **Trigger:** Before the last turn of the game

- **Narrator:** "Last word of the night. Make it count."

- **Caption:** "Last word of the night. Make it count."

- **Animation:** Card edge glows

- **Delivery:** Hushed, then firm

### GAME9-RESULT-01

- **Trigger:** Host taps Correct

- **Narrator:** "That's correct! That one counts for Team {team}!"

- **Caption:** "That's correct! That one counts for Team {team}!"

- **Animation:** Tally for that team ticks up

- **Delivery:** Delighted

### GAME9-RESULT-02

- **Trigger:** Host taps Wrong

- **Narrator:** "No! Team {other_team}, steal chance. Five seconds. Anyone may sing."

- **Caption:** "No! Team {other_team}, steal chance. Five seconds. Anyone may sing."

- **Animation:** Other team's plaque opens, 5-second ring

- **Delivery:** Sharp "No!", then the offer

### GAME9-RESULT-03

- **Trigger:** Host taps Too slow

- **Narrator:** "Too slow! Team {other_team}, steal chance. Five seconds. Anyone may sing."

- **Caption:** "Too slow! Team {other_team}, steal chance. Five seconds. Anyone may sing."

- **Animation:** Other team's plaque opens, 5-second ring

- **Delivery:** Sharp, then the offer

### GAME9-RESULT-04

- **Trigger:** Host records a steal

- **Narrator:** "Stolen! That one counts for Team {team}. Betrayal, but make it musical."

- **Caption:** "Stolen! That one counts for Team {team}. Betrayal, but make it musical."

- **Animation:** Tally for the stealing team ticks up

- **Delivery:** Relish "betrayal"

### GAME9-RESULT-05

- **Trigger:** No steal

- **Narrator:** "No steal. Nobody scores. The word wins this one."

- **Caption:** "No steal. Nobody scores. The word wins this one."

- **Animation:** Card turns face down

- **Delivery:** Mock gravity

### APP-MIC-THIEF-01

- **Trigger:** A steal was waiting when the page reloaded, or came back with an Undo

- **Narrator:** "Who stole it? Host, tap the singer."

- **Caption:** "Who stole it? Host, tap the singer."

- **Animation:** Other team's plaque opens

- **Delivery:** Quick, clear aside to the host

### GAME9-END-01

- **Trigger:** Last word settled

- **Narrator:** "That's Grab the Mic. Voices cracked. Legends made."

- **Caption:** "That's Grab the Mic. Voices cracked. Legends made."

- **Animation:** Result cards

- **Delivery:** Fond sign-off

### GAME9-END-02

- **Trigger:** After the sign-off

- **Narrator:** "Team Santa landed {santa_count_words}. Team Grinch landed {grinch_count_words}."

- **Caption:** "Team Santa landed {santa_count_words}. Team Grinch landed {grinch_count_words}."

- **Animation:** Team tallies

- **Delivery:** Read the counts cleanly

### GAME9-END-03

- **Trigger:** Nobody landed a word (unsold game)

- **Narrator:** "Not one word landed. Five points each. The songs win."

- **Caption:** "Not one word landed. Five points each. The songs win."

- **Animation:** Both cards show 5

- **Delivery:** Mock tragedy


## 14. Finale — Sudden Death, Winner, MVP, Close

`APP-END-01` replaces `FINALE-01` when the host ended the night early with End game.

### FINALE-01

- **Trigger:** Finale begins, backdrop-09

- **Narrator:** "Contestants. Nine games are done. The leaderboard has spoken."

- **Caption:** "Contestants. Nine games are done. The leaderboard has spoken."

- **Animation:** Podium backdrop, confetti held

- **Delivery:** Grand

### APP-END-01

- **Trigger:** The host ended the night early with End game

- **Narrator:** "The host has called time. {games_played} played. The leaderboard has spoken."

- **Caption:** "The host has called time. {games_played} played. The leaderboard has spoken."

- **Animation:** Finale backdrop, score cards

- **Delivery:** Gavel-down; the number of games read clearly

### FINALE-02

- **Trigger:** Final standings (template)

- **Narrator:** "Final score. Team Santa, {santa_points_words}. Team Grinch, {grinch_points_words}."

- **Caption:** "Final score. Team Santa, {santa_points_words}. Team Grinch, {grinch_points_words}."

- **Animation:** Scores count up final

- **Delivery:** Slow, clear

### FINALE-03

- **Trigger:** Tie after Mic — sudden death intro

- **Narrator:** "We are tied. Of course we are. One sudden-death word decides the North Pole Games."

- **Caption:** "We are tied. Of course we are. One sudden-death word decides the North Pole Games."

- **Animation:** Gold sudden-death card

- **Delivery:** Shocked delight

### FINALE-04

- **Trigger:** Sudden death rules

- **Narrator:** "Each team, nominate one singer. First clean grab, correct line, wins it all. Wrong or late loses on the spot."

- **Caption:** "Each team, nominate one singer. First clean grab, correct line, wins it all. Wrong or late loses on the spot."

- **Animation:** Two nominees spotlight

- **Delivery:** Tense, clear

### APP-SUDDEN-SENDS-01

- **Trigger:** Sudden death: a team names its singer

- **Narrator:** "Team {team} sends {nickname}."

- **Caption:** "Team {team} sends {nickname}."

- **Animation:** Chip lifts with a gold flag

- **Delivery:** Clipped, official

### APP-SUDDEN-GO-01

- **Trigger:** Sudden death: host shows the word

- **Narrator:** "The word is on the screen. Go!"

- **Caption:** "The word is on the screen. Go!"

- **Animation:** Card flips

- **Delivery:** One sharp call

### APP-SUDDEN-AGAIN-01

- **Trigger:** Sudden death: both grabbed at once

- **Narrator:** "Both hands, same time. A new word. Hands on knees."

- **Caption:** "Both hands, same time. A new word. Hands on knees."

- **Animation:** New card, face down

- **Delivery:** Brisk reset

### FINALE-05

- **Trigger:** Winner announced (template)

- **Narrator:** "Champions of the North Pole Games… Team {winning_team}!"

- **Caption:** "Champions of the North Pole Games… Team {winning_team}!"

- **Animation:** Winning renders on podium, confetti

- **Delivery:** Triumphant, pause before team name

### FINALE-06

- **Trigger:** Losing team honor

- **Narrator:** "Team {losing_team}, you fought, you swapped, you schemed. Santa respects it."

- **Caption:** "Team {losing_team}, you fought, you swapped, you schemed. Santa respects it."

- **Animation:** Losing roster spotlight

- **Delivery:** Warm

### FINALE-07

- **Trigger:** MVP reveal intro

- **Narrator:** "And now, Most Valuable Player. We kept the receipts all night."

- **Caption:** "And now, Most Valuable Player. We kept the receipts all night."

- **Animation:** MVP envelope/card animation

- **Delivery:** Suspense

### FINALE-08

- **Trigger:** MVP announced (template)

- **Narrator:** "MVP… {mvp_nickname}!"

- **Caption:** "MVP… {mvp_nickname}!"

- **Animation:** MVP rendering rises center, gold frame

- **Delivery:** Triumphant

### FINALE-09

- **Trigger:** MVP tie variant

- **Narrator:** "A shared MVP. Even the receipts couldn't split you two."

- **Caption:** "A shared MVP. Even the receipts couldn't split you two."

- **Animation:** Two renderings rise

- **Delivery:** Warm

### APP-FINALE-RECAP-01

- **Trigger:** Winner stage: the betrayals panel

- **Narrator:** "Tonight: {swap_words} changed sides, and {sell_words} sold. We kept the receipts."

- **Caption:** "Tonight: {swap_words} changed sides, and {sell_words} sold. We kept the receipts."

- **Animation:** Swap and sell rows tick in

- **Delivery:** Prosecutor reading the charges, smiling

### APP-FINALE-QUIET-01

- **Trigger:** Winner stage, no swaps and no sales all night

- **Narrator:** "No swaps, no sales. A suspiciously loyal evening."

- **Caption:** "No swaps, no sales. A suspiciously loyal evening."

- **Animation:** Empty betrayals panel

- **Delivery:** Suspicious

### APP-FINALE-NOMVP-01

- **Trigger:** Nobody earned MVP credit

- **Narrator:** "No MVP tonight. Nobody earned a single receipt. Remarkable."

- **Caption:** "No MVP tonight. Nobody earned a single receipt. Remarkable."

- **Animation:** No MVP badge

- **Delivery:** Deadpan

### APP-FINALE-PHOTO-01

- **Trigger:** Host taps Photo moment

- **Narrator:** "Photo moment. Winners, hold that pose. Everyone else, look happy for them."

- **Caption:** "Photo moment. Winners, hold that pose. Everyone else, look happy for them."

- **Animation:** Controls hide, podium only

- **Delivery:** Photographer's patter

### FINALE-10

- **Trigger:** Betrayal callback

- **Narrator:** "Laughter. Fun. And yes… betrayal. Exactly as promised."

- **Caption:** "Laughter. Fun. And yes… betrayal. Exactly as promised."

- **Animation:** Swap/sell moments montage icons

- **Delivery:** Callback, grin

### FINALE-11

- **Trigger:** Thank you / close

- **Narrator:** "Thank you for playing the North Pole Games. Same time next Christmas? Bring your grudges."

- **Caption:** "Thank you for playing the North Pole Games. Same time next Christmas? Bring your grudges."

- **Animation:** Full lineup wave, snow falls

- **Delivery:** Warm close

### FINALE-12

- **Trigger:** Play again options explained

- **Narrator:** "Play again with the same teams, reshuffle the delegation, or start over. Host, choose our fate."

- **Caption:** "Play again with the same teams, reshuffle the delegation, or start over. Host, choose our fate."

- **Animation:** Three buttons animate in

- **Delivery:** Clear

### FINALE-13

- **Trigger:** Reshuffle chosen

- **Narrator:** "Reshuffle! New teams, new betrayals. The scanner awaits."

- **Caption:** "Reshuffle! New teams, new betrayals. The scanner awaits."

- **Animation:** Rosters shuffle animation

- **Delivery:** Exciting

### FINALE-14

- **Trigger:** Start over chosen

- **Narrator:** "Start over. New contestants, clean slate, same questionable loyalties."

- **Caption:** "Start over. New contestants, clean slate, same questionable loyalties."

- **Animation:** Lineup clears, opening backdrop

- **Delivery:** Playful


## 15. System, Pause, Disputes, Corrections & Recovery

### SYS-01

- **Trigger:** Freeze tapped during dispute

- **Narrator:** "Freeze! Everyone hold. The host will rule, and the host is always right. Allegedly."

- **Caption:** "Freeze! Everyone hold. The host will rule, and the host is always right. Allegedly."

- **Animation:** Freeze frame, ice overlay

- **Delivery:** Sharp, then comedy

### SYS-02

- **Trigger:** Ruling: replay

- **Narrator:** "Ruling: replay it. No points, no grudges. Well, minimal grudges."

- **Caption:** "Ruling: replay it. No points, no grudges. Well, minimal grudges."

- **Animation:** Replay icon

- **Delivery:** Fair

### SYS-03

- **Trigger:** Ruling: point stands

- **Narrator:** "Ruling: the point stands. Moving on, contestants."

- **Caption:** "Ruling: the point stands. Moving on, contestants."

- **Animation:** Point stamp locks

- **Delivery:** Firm

### SYS-04

- **Trigger:** Pause / break

- **Narrator:** "We pause. Hydrate. Plot quietly. The leaderboard will wait."

- **Caption:** "We pause. Hydrate. Plot quietly. The leaderboard will wait."

- **Animation:** Intermission backdrop-08

- **Delivery:** Relaxed

### SYS-05

- **Trigger:** Resume from pause

- **Narrator:** "We're back. Where were we? Ah yes. Betrayal."

- **Caption:** "We're back. Where were we? Ah yes. Betrayal."

- **Animation:** Stage lights return

- **Delivery:** Playful

### SYS-06

- **Trigger:** Refresh / recovery restore

- **Narrator:** "We're back, exactly where we left off. Nobody move, nobody gained a point in the dark."

- **Caption:** "We're back, exactly where we left off. Nobody move, nobody gained a point in the dark."

- **Animation:** Paused state restore card

- **Delivery:** Reassuring

### SYS-07

- **Trigger:** Late joiner added

- **Narrator:** "A late contestant joins the Games! {nickname}, welcome. Your team awaits."

- **Caption:** "A late contestant joins the Games! {nickname}, welcome. Your team awaits."

- **Animation:** New rendering scans in

- **Delivery:** Welcoming

### SYS-08

- **Trigger:** Player drops out

- **Narrator:** "{nickname} steps out. Your points and your legend remain."

- **Caption:** "{nickname} steps out. Your points and your legend remain."

- **Animation:** Rendering dims, inactive stamp

- **Delivery:** Warm

### SYS-09

- **Trigger:** Undo last award

- **Narrator:** "Undo! That point never happened. History is written by the host."

- **Caption:** "Undo! That point never happened. History is written by the host."

- **Animation:** Point reverses animation

- **Delivery:** Comedy

### SYS-10

- **Trigger:** Skip narration

- **Narrator:** "Skipping ahead. You all look very trustworthy."

- **Caption:** "Skipping ahead. You all look very trustworthy."

- **Animation:** Fast-forward icon

- **Delivery:** Teasing

### SYS-11

- **Trigger:** Replay instructions

- **Narrator:** "Once more, for the contestants in the back."

- **Caption:** "Once more, for the contestants in the back."

- **Animation:** Demo replays

- **Delivery:** Patient tease

### SYS-12

- **Trigger:** Championship clinched before Mic

- **Narrator:** "Team {team} cannot be caught. The trophy is decided. Now we play for MVP, pride, and chaos."

- **Caption:** "Team {team} cannot be caught. The trophy is decided. Now we play for MVP, pride, and chaos."

- **Animation:** Clinch stamp, MVP tease

- **Delivery:** Stakes reframed

### APP-SCORE-ADD-01

- **Trigger:** Host adds points in the host menu

- **Narrator:** "Host correction. {points_words} to Team {team}."

- **Caption:** "Host correction. {points_words} to Team {team}."

- **Animation:** Tracker ticks up

- **Delivery:** Neutral, official

### APP-SCORE-TAKE-01

- **Trigger:** Host removes points in the host menu

- **Narrator:** "Host correction. {points_words} off Team {team}."

- **Caption:** "Host correction. {points_words} off Team {team}."

- **Animation:** Tracker ticks down

- **Delivery:** Neutral, official

### APP-UNDO-01

- **Trigger:** Undo of a move that did not change the score

- **Narrator:** "Undone. Like it never happened."

- **Caption:** "Undone. Like it never happened."

- **Animation:** Table returns to how it stood

- **Delivery:** Breezy


## Mechanics (locked): swap and sell

The swap and sell beats above follow the rules Kevin locked on Dec 14, 2026, written out in full in `docs/swap-sell-mechanics.md`. In short:

- **Swap:** after the Game 2 and Game 4 leaderboards. Each team sends one of its own players across; 30 seconds to choose; no choice and the North Pole picks at random; nobody is swapped twice; points already scored stay with the team, MVP credit follows the player.
- **Sell:** before the rules demo of every game from Game 2 to Game 9, the whole night. The offer goes to a random player on the trailing team who has not been asked yet tonight; 20 seconds. Sell: the seller sits out, the team banks 4, the other team can win 6 at most. No deal: the game is played for all 10, and the player earns 2 MVP credits if their team wins it.
- If nobody on the trailing team is left to ask, or the score is level, there is no offer for that game (`APP-SELL-NONE-01`).
