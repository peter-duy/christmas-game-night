# Design Direction — Kevin, Dec 14, 2026

**It must look like a modern-day iPhone game.** Not a "Claude game," not a liquid-glass game, nothing like that.

## What that means

- Native iOS game polish: bold rounded typography, chunky tactile buttons with real press states, springy animations, satisfying haptic-style visual feedback (scale, bounce, confetti, stamps).
- Game HUD energy: score pills, player chips with renderings, progress bars, countdown rings, VS cards, leaderboard rows that animate when positions change.
- Rich, saturated Christmas palette: deep green stage, Santa red, Grinch green, cream, gold accents. Backdrops carry the atmosphere; UI sits on top crisp and readable.
- Big type hierarchy readable across a living room on TV and tappable one-handed on iPhone. Minimum 56px touch targets, primary action always bottom-center, thumb-reachable.
- Player renderings are the stars: large, in rounded cards with team rings, name plates, status stamps (ACTIVE, SOLD, FROZEN, WINNER).
- Motion everywhere it helps: scanning reveal, lineup slide-in, draft flips, points flying to the tracker, leaderboard shuffles, sell-offer drama pause.

## Explicitly not this

- No liquid glass / glassmorphism: no frosted translucent panels, no blur-heavy floating cards.
- No generic AI look: no purple gradients, no neon glow soup, no default Tailwind dashboard, no thin gray text on white.
- No web-app chrome: no nav bars, sidebars, tables, or form-looking screens. Every screen is a game screen.
- No clip-art Christmas: no cartoon Santa stickers, no comic fonts, no stock-photo collages in the UI layer.

## Reference feel

Top-grossing casual iPhone game meets TV game show: clean, bold, juicy, confident. If a screen could be mistaken for a website, redesign it. If it could sit next to a modern App Store game screenshot, it is right.

## Depth requirement (Kevin, Dec 14 evening)

Screenshots look like an iPhone app but too flat for 3D renderings to make sense. Fix with real stage depth, not glass:
- Layered scene: backdrop (far) -> falling snow + light beams (mid) -> character cards with cast shadows and floor reflection (near) -> HUD pills and captions (front).
- Characters stand ON a stage: elliptical floor shadow under each card, subtle reflection, spotlight cone behind the active player, rim light in team color.
- Cards have physicality: thick beveled edge, inner top highlight, deep drop shadow, slight idle float/breathing scale, pop-in with overshoot spring on reveal.
- Buttons are chunky physical game buttons: raised, beveled, shadow that compresses on press.
- Parallax: backdrop and snow drift at different speeds; active player scales up and forward while others dim and recede.
- Score tracker and leaderboard rows are raised plaques, not flat bars; points animate flying from game area into the tracker.
- 3D renders get the full stage treatment; pixel style gets the same stage but crisper shadows, toggle swaps art only, depth stays.

## Render style (Kevin, Dec 14 evening)

Fortnite animation, NOT Pixar. Player renders are stylized game-skin characters: sharp proportions, clean cel-shaded game lighting, vibrant colors, confident expressions, holiday-skin outfits. No soft animated-film/Pixar look. Pixel toggle remains the alternate style.

## Backdrop style (Kevin, Dec 14 evening)

Backdrops match the renders: Fortnite game-environment art, cel-shaded, vibrant, clean sharp shapes, distinct Christmassy scene per page. Not photorealistic, not Pixar.

## Render accuracy (Kevin, Dec 14 evening)

As accurate as possible to the photo: hair length/style/color, facial features, skin tone, glasses/sunglasses placement, facial hair, signature accessories. No defaulting to generic looks. Every render shown to Kevin for approval before entering code; regenerate until it looks like them.
