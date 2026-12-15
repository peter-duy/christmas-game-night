# The North Pole Games — Announcer Script (ElevenLabs-Ready)

Full narrator script, start to end. Every spoken line is also the giant caption/subtitle — subtitles run the entire time. Each cue syncs to an animation beat; the announcer never explains into a static screen.

**Voice:** Kevin's taste sample is the north star — warm, playful, mischievous, betrayal-teasing TV host. Short punchy lines, dramatic pauses (ellipses), numbers as words in standings, nicknames after entry. Kevin's sample lines appear verbatim in OPEN-01/03, ENTRY-01, and INTRO-01 to INTRO-04.

**Placeholders:** `{nickname}`, `{team}`, `{other_team}`, `{entered_name}`, `{player_a}`, `{player_b}`, `{letter}`, `{attempt_number_words}`, `{round_number_words}`, `{distance_words}`, `{santa_points_words}`, `{grinch_points_words}`, `{santa_game_points_words}`, `{grinch_game_points_words}`, `{winning_team}`, `{losing_team}`, `{mvp_nickname}`, `{offer_text}` are filled by the app at runtime. For ElevenLabs, generate template lines with a sample name, or generate per-player variants for name cues; dynamic score lines can fall back to device TTS or pre-generated number variants.

**Audio files:** `audio/<cue-id>.mp3` (lowercase cue ID), e.g. `audio/intro-01.mp3`. See `docs/elevenlabs-lines.txt` for the paste-ready list.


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


## 1. Player Entry — Scanning

### ENTRY-01

- **Trigger:** Entry screen appears, empty lineup

- **Narrator:** "We will start the night by identifying all of you contestants."

- **Caption:** "We will start the night by identifying all of you contestants."

- **Animation:** Scanner frame draws itself center screen, empty lineup slots along bottom

- **Delivery:** Kevin's sample verbatim; formal-scanner tone, slight wink

### ENTRY-02

- **Trigger:** Name prompt shown

- **Narrator:** "One at a time. Step up, and give us your full name."

- **Caption:** "One at a time. Step up, and give us your full name."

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

- **Narrator:** "Nice try. Full name, contestant. Who are you really?"

- **Caption:** "Nice try. Full name, contestant. Who are you really?"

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

- **Narrator:** "Six games. Sixty points. Ten points in every game. Nobody runs away with this night."

- **Caption:** "Six games. Sixty points. Ten points in every game. Nobody runs away with this night."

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


## 4. Leaderboard, Swap & Sell Beats (reusable between games)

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


## 5. Game 1 — Santa Says (10 pts: 5 grabs × 2)

### GAME1-TITLE-01

- **Trigger:** Title card, backdrop-02

- **Narrator:** "Game one. Santa Says."

- **Caption:** "Game one. Santa Says."

- **Animation:** Title over North Pole command room

- **Delivery:** Bright

### GAME1-SETUP-01

- **Trigger:** Setup animation: cup, cane, ornament center

- **Narrator:** "In the center: a cup, a candy cane, and an ornament. Guard them with your dignity."

- **Caption:** "In the center: a cup, a candy cane, and an ornament. Guard them with your dignity."

- **Animation:** Props appear center table

- **Delivery:** Playful

### GAME1-POS-01

- **Trigger:** Positions

- **Narrator:** "Everyone around. Hands on heads. Equal distance. No creeping."

- **Caption:** "Everyone around. Hands on heads. Equal distance. No creeping."

- **Animation:** Figures circle props, hands on heads

- **Delivery:** Instructional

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

- **Trigger:** Grab demo

- **Narrator:** "When you hear 'Santa says grab'… grab that item. First clean hand on it wins."

- **Caption:** "When you hear 'Santa says grab'… grab that item. First clean hand on it wins."

- **Animation:** Figure lunges, grabs candy cane, green check

- **Delivery:** Exciting

### GAME1-PEN-01

- **Trigger:** Penalty demo

- **Narrator:** "Grab early, or grab the wrong thing, and you sit out the next grab. Just the next one. Santa forgives."

- **Caption:** "Grab early, or grab the wrong thing, and you sit out the next grab. Just the next one. Santa forgives."

- **Animation:** Figure stamped SITTING OUT, then returns

- **Delivery:** Firm but kind

### GAME1-SCORE-01

- **Trigger:** Scoring

- **Narrator:** "Five grabs. Two points each. Ten points on the table."

- **Caption:** "Five grabs. Two points each. Ten points on the table."

- **Animation:** Five grab icons, +2 stamps

- **Delivery:** Clear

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

### GAME1-LIVE-05

- **Trigger:** Live fake-out (no Santa says)

- **Narrator:** "Grab the cup!"

- **Caption:** "Grab the cup!"

- **Animation:** Command flashes, no Santa icon

- **Delivery:** Sudden, tempting

### GAME1-LIVE-06

- **Trigger:** Live grab command

- **Narrator:** "Santa says grab… the candy cane!"

- **Caption:** "Santa says grab… the candy cane!"

- **Animation:** Item glows, grab flash

- **Delivery:** Explosive

### GAME1-LIVE-07

- **Trigger:** Live grab command

- **Narrator:** "Santa says grab… the cup!"

- **Caption:** "Santa says grab… the cup!"

- **Animation:** Item glows

- **Delivery:** Explosive

### GAME1-LIVE-08

- **Trigger:** Live grab command

- **Narrator:** "Santa says grab… the ornament!"

- **Caption:** "Santa says grab… the ornament!"

- **Animation:** Item glows

- **Delivery:** Explosive

### GAME1-RESULT-01

- **Trigger:** Grab winner confirmed

- **Narrator:** "{nickname} got it! Two points to Team {team}!"

- **Caption:** "{nickname} got it! Two points to Team {team}!"

- **Animation:** Winner rendering spotlight, +2 flies to tracker

- **Delivery:** Celebratory

### GAME1-RESULT-02

- **Trigger:** Fake-out victim

- **Narrator:** "Ohh, {nickname} grabbed early. Santa saw that. Sit out the next grab."

- **Caption:** "Ohh, {nickname} grabbed early. Santa saw that. Sit out the next grab."

- **Animation:** SITTING OUT stamp

- **Delivery:** Sympathetic tease

### GAME1-RESULT-03

- **Trigger:** Wrong item grabbed

- **Narrator:** "Wrong item, {nickname}! So close. Next grab, you watch."

- **Caption:** "Wrong item, {nickname}! So close. Next grab, you watch."

- **Animation:** Red X on wrong prop

- **Delivery:** Teasing

### GAME1-RESULT-04

- **Trigger:** Too close to call

- **Narrator:** "Too close to call. No points. We replay that grab. Hands on heads."

- **Caption:** "Too close to call. No points. We replay that grab. Hands on heads."

- **Animation:** Replay icon, props reset

- **Delivery:** Fair, firm

### GAME1-RESULT-05

- **Trigger:** Between grabs reset

- **Narrator:** "Items back to the center. Hands on heads. Again."

- **Caption:** "Items back to the center. Hands on heads. Again."

- **Animation:** Props reset animation

- **Delivery:** Brisk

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


## 9. Game 5 — Christmas Touchdowns (10 pts)

### GAME5-TITLE-01

- **Trigger:** Title card, backdrop-06

- **Narrator:** "Game five. Christmas Touchdowns."

- **Caption:** "Game five. Christmas Touchdowns."

- **Animation:** Snowy field, glowing tape line

- **Delivery:** Bright

### GAME5-SETUP-01

- **Trigger:** Setup: tape line + ornament

- **Narrator:** "One tape line. One ornament. How far can you reach… without falling for it?"

- **Caption:** "One tape line. One ornament. How far can you reach… without falling for it?"

- **Animation:** Tape line glows, ornament center

- **Delivery:** Playful

### GAME5-POS-01

- **Trigger:** Positions

- **Narrator:** "Both feet planted behind the line. Spotter behind you. Trust fall rules apply."

- **Caption:** "Both feet planted behind the line. Spotter behind you. Trust fall rules apply."

- **Animation:** Figure + spotter demo

- **Delivery:** Clear

### GAME5-RULES-01

- **Trigger:** Rules demo

- **Narrator:** "Lean. Place the ornament as far as you can. Place it, don't drop it, don't throw it."

- **Caption:** "Lean. Place the ornament as far as you can. Place it, don't drop it, don't throw it."

- **Animation:** Lean-place animation, measurement line

- **Delivery:** Clear

### GAME5-RULES-02

- **Trigger:** Hold rule

- **Narrator:** "It must stand upright, perfectly still, for three seconds."

- **Caption:** "It must stand upright, perfectly still, for three seconds."

- **Animation:** 3-second ring counts down

- **Delivery:** Tense

### GAME5-PEN-01

- **Trigger:** Penalty demo

- **Narrator:** "Jump, slide, kneel, or touch the floor with your hand, and the attempt doesn't count."

- **Caption:** "Jump, slide, kneel, or touch the floor with your hand, and the attempt doesn't count."

- **Animation:** Hand-touch invalid stamp

- **Delivery:** Firm

### GAME5-RULES-03

- **Trigger:** Attempts

- **Narrator:** "Two attempts each. Your best distance counts. Second round, order reverses."

- **Caption:** "Two attempts each. Your best distance counts. Second round, order reverses."

- **Animation:** Two attempt pips, order flips

- **Delivery:** Clear

### GAME5-SCORE-01

- **Trigger:** Scoring

- **Narrator:** "Team average decides. Winning average, seven points. Losing, three. Within an inch? Five each."

- **Caption:** "Team average decides. Winning average, seven points. Losing, three. Within an inch? Five each."

- **Animation:** Average bars compare

- **Delivery:** Clear

### GAME5-READY-01

- **Trigger:** Ready

- **Narrator:** "Stretch those hamstrings. Dignity is optional, balance is not."

- **Caption:** "Stretch those hamstrings. Dignity is optional, balance is not."

- **Animation:** Figures stretch demo

- **Delivery:** Teasing

### GAME5-LIVE-01

- **Trigger:** Player called (template)

- **Narrator:** "{nickname}, to the line. Attempt {attempt_number_words}."

- **Caption:** "{nickname}, to the line. Attempt {attempt_number_words}."

- **Animation:** Player spotlight at tape line

- **Delivery:** Encouraging

### GAME5-LIVE-02

- **Trigger:** During lean / hold

- **Narrator:** "Steady… steady… hold it…"

- **Caption:** "Steady… steady… hold it…"

- **Animation:** Hold ring animates

- **Delivery:** Whispered tension

### GAME5-RESULT-01

- **Trigger:** Valid placement (distance hidden)

- **Narrator:** "Placed! And it stands. Distance locked away until the reveal."

- **Caption:** "Placed! And it stands. Distance locked away until the reveal."

- **Animation:** Ornament glows, distance sealed icon

- **Delivery:** Mysterious

### GAME5-RESULT-02

- **Trigger:** Invalid attempt

- **Narrator:** "Invalid! The floor claimed another one."

- **Caption:** "Invalid! The floor claimed another one."

- **Animation:** Invalid stamp

- **Delivery:** Sympathetic

### GAME5-RESULT-03

- **Trigger:** Ornament falls / rolls

- **Narrator:** "It fell! Three seconds is a long time in this economy."

- **Caption:** "It fell! Three seconds is a long time in this economy."

- **Animation:** Ornament topples animation

- **Delivery:** Teasing

### GAME5-END-01

- **Trigger:** All attempts done, reveal begins

- **Narrator:** "Everyone has reached. Now, the distances. From shortest… to legend."

- **Caption:** "Everyone has reached. Now, the distances. From shortest… to legend."

- **Animation:** Reveal ladder builds ascending

- **Delivery:** Dramatic

### GAME5-RESULT-04

- **Trigger:** Distance reveal (template)

- **Narrator:** "{nickname}… {distance_words} inches."

- **Caption:** "{nickname}… {distance_words} inches."

- **Animation:** Measurement line draws out

- **Delivery:** Suspense then land number

### GAME5-END-02

- **Trigger:** Averages + points (template)

- **Narrator:** "Team averages are in. Seven points to Team {winning_team}, three to Team {losing_team}."

- **Caption:** "Team averages are in. Seven points to Team {winning_team}, three to Team {losing_team}."

- **Animation:** Average bars, points to tracker

- **Delivery:** Clear

### GAME5-END-03

- **Trigger:** Tie averages variant

- **Narrator:** "Averages within an inch. Five points each. Inseparable. For now."

- **Caption:** "Averages within an inch. Five points each. Inseparable. For now."

- **Animation:** 5-5 stamp

- **Delivery:** Tense


## 10. Game 6 — Grab the Mic (10 pts, finale game)

### GAME6-TITLE-01

- **Trigger:** Title card, backdrop-07

- **Narrator:** "Final game. Grab the Mic."

- **Caption:** "Final game. Grab the Mic."

- **Animation:** Concert stage, mic silhouette, crowd bokeh

- **Delivery:** Biggest energy

### GAME6-SETUP-01

- **Trigger:** Setup: mic center

- **Narrator:** "One microphone. Center stage. Equal distance. Maximum drama."

- **Caption:** "One microphone. Center stage. Equal distance. Maximum drama."

- **Animation:** Mic glows center

- **Delivery:** Dramatic

### GAME6-POS-01

- **Trigger:** Positions

- **Narrator:** "Hands on knees. Eyes on the screen. The word is coming."

- **Caption:** "Hands on knees. Eyes on the screen. The word is coming."

- **Animation:** Figures hands on knees

- **Delivery:** Tense

### GAME6-RULES-01

- **Trigger:** Rules demo

- **Narrator:** "A word will appear. First to grab the mic must sing a real song line with that exact word."

- **Caption:** "A word will appear. First to grab the mic must sing a real song line with that exact word."

- **Animation:** Word flips, figure lunges, notes burst

- **Delivery:** Clear, exciting

### GAME6-RULES-02

- **Trigger:** Singing rule

- **Narrator:** "At least four words of the song. Start within five seconds. No humming your way out."

- **Caption:** "At least four words of the song. Start within five seconds. No humming your way out."

- **Animation:** Timer ring + lyric line demo

- **Delivery:** Firm, funny

### GAME6-RULES-03

- **Trigger:** No repeats

- **Narrator:** "No song repeats tonight. Your shower playlist has limits."

- **Caption:** "No song repeats tonight. Your shower playlist has limits."

- **Animation:** Used-song list stamps

- **Delivery:** Teasing

### GAME6-PEN-01

- **Trigger:** Penalty demo: wrong/too slow

- **Narrator:** "Wrong song, reused song, or too slow, and you're frozen next round. And the other team gets a steal."

- **Caption:** "Wrong song, reused song, or too slow, and you're frozen next round. And the other team gets a steal."

- **Animation:** Freeze stamp, steal arrow

- **Delivery:** Warning

### GAME6-PEN-02

- **Trigger:** Penalty: early grab

- **Narrator:** "Grab before the word appears, and you sit this round out. Patience, diva."

- **Caption:** "Grab before the word appears, and you sit this round out. Patience, diva."

- **Animation:** Early grab freeze stamp

- **Delivery:** Teasing

### GAME6-SCORE-01

- **Trigger:** Scoring

- **Narrator:** "Eight words, one point each. Final word is hard, and worth two. Ten points. Everything can change."

- **Caption:** "Eight words, one point each. Final word is hard, and worth two. Ten points. Everything can change."

- **Animation:** Word cards stack, final gold

- **Delivery:** Stakes high

### GAME6-READY-01

- **Trigger:** Ready

- **Narrator:** "Voices warmed? Friendships warmed? Hands on knees."

- **Caption:** "Voices warmed? Friendships warmed? Hands on knees."

- **Animation:** Demo loops, mic pulses

- **Delivery:** Teasing

### GAME6-LIVE-01

- **Trigger:** Round intro (template)

- **Narrator:** "Word {round_number_words}. Hands on knees. Ready…"

- **Caption:** "Word {round_number_words}. Hands on knees. Ready…"

- **Animation:** Countdown ring

- **Delivery:** Tense

### GAME6-LIVE-02

- **Trigger:** Word reveal (word on screen, never spoken first)

- **Narrator:** "Go!"

- **Caption:** "Go!"

- **Animation:** Word card flips huge, 10s timer starts

- **Delivery:** Explosive; word itself is visual only

### GAME6-RESULT-01

- **Trigger:** Claimant grabbed mic

- **Narrator:** "{nickname} has the mic! Sing! Five seconds!"

- **Caption:** "{nickname} has the mic! Sing! Five seconds!"

- **Animation:** Claimant spotlight, sing timer

- **Delivery:** Urgent

### GAME6-RESULT-02

- **Trigger:** Correct

- **Narrator:** "That's correct! Point to Team {team}!"

- **Caption:** "That's correct! Point to Team {team}!"

- **Animation:** Confetti notes, +1 tracker

- **Delivery:** Celebratory

### GAME6-RESULT-03

- **Trigger:** Wrong / too slow

- **Narrator:** "No! Frozen next round, {nickname}. Team {other_team}, steal chance. Five seconds, no grabbing."

- **Caption:** "No! Frozen next round, {nickname}. Team {other_team}, steal chance. Five seconds, no grabbing."

- **Animation:** Freeze stamp, steal timer

- **Delivery:** Dramatic

### GAME6-RESULT-04

- **Trigger:** Steal succeeds

- **Narrator:** "Stolen! Team {team} takes the point! Betrayal, but make it musical."

- **Caption:** "Stolen! Team {team} takes the point! Betrayal, but make it musical."

- **Animation:** Steal burst, point flips

- **Delivery:** Shock

### GAME6-RESULT-05

- **Trigger:** Steal fails

- **Narrator:** "No steal. Nobody scores. The word wins this round."

- **Caption:** "No steal. Nobody scores. The word wins this round."

- **Animation:** Word card dims

- **Delivery:** Dry

### GAME6-RESULT-06

- **Trigger:** Simultaneous grab

- **Narrator:** "Both hands, same time! Replay with a new word. Hands on knees."

- **Caption:** "Both hands, same time! Replay with a new word. Hands on knees."

- **Animation:** Replay icon, new card

- **Delivery:** Fair, brisk

### GAME6-RESULT-07

- **Trigger:** Early grab freeze

- **Narrator:** "Too eager, {nickname}! Frozen this round."

- **Caption:** "Too eager, {nickname}! Frozen this round."

- **Animation:** Freeze stamp

- **Delivery:** Teasing

### GAME6-LIVE-03

- **Trigger:** Final hard word intro

- **Narrator:** "The final word. Hard. Worth two points. This is the whole night in one grab."

- **Caption:** "The final word. Hard. Worth two points. This is the whole night in one grab."

- **Animation:** Gold word card, stage darkens

- **Delivery:** Maximum drama

### GAME6-END-01

- **Trigger:** Game complete

- **Narrator:** "That's Grab the Mic. Voices cracked. Legends made."

- **Caption:** "That's Grab the Mic. Voices cracked. Legends made."

- **Animation:** Mic spotlight, standings tease

- **Delivery:** Wrap-up


## 11. Finale — MVP, Winner, Close

### FINALE-01

- **Trigger:** Finale begins, backdrop-09

- **Narrator:** "Contestants. Six games are done. The leaderboard has spoken."

- **Caption:** "Contestants. Six games are done. The leaderboard has spoken."

- **Animation:** Podium backdrop, confetti held

- **Delivery:** Grand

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


## 12. System, Pause, Disputes & Recovery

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


## Mechanics Kevin Still Needs to Define (swap & sell)

The script above weaves in swapping teammates, leaderboard reveals, and selling a game using placeholder beats (SWAP-01..05, SELL-01..06, INTRO-03/04). Exact rules are NOT locked yet. Kevin to define:

1. **Swap timing:** Between which games can swaps happen? Every game, once per night, or host-triggered?
2. **Who swaps:** One player each side, volunteers, lowest scorer, random draw, or team vote?
3. **Swap cost/consent:** Can a player refuse? Does swapping cost points or MVP credit?
4. **Points ownership:** Do points a player earned stay with their old team, move with them, or split?
5. **Sell definition:** What does selling a game mean in points — guaranteed points, points to the other team, sitting out, throwing the game?
6. **Sell offer value:** Fixed offer, escalating offer, or host-set per game? Fill `{offer_text}` once known.
7. **Who decides to sell:** Individual contestant, team vote, or team captain? Can teammates veto?
8. **Sell timing:** Offer before the game starts, mid-game, or after seeing the leaderboard?
9. **Win-it-all payoff:** What extra reward makes refusing the sell worth it (bonus points, MVP credit, prize)?
10. **MVP interaction:** Do swaps/sells affect MVP credit, and can a sold game still earn MVP points?
11. **Finale eligibility:** Can a swapped player win with their new team, and how is the champion roster decided?
12. **Sell/swap limits:** Once per player, once per team, or unlimited chaos?

Until these are locked, treat SWAP/SELL cues as narration placeholders — do not hard-code scoring for them.
