/* ==========================================================================
   The North Pole Games — src/state.ts
   Score ledger, teams, roster matching, show state machine, timers,
   persistence, undo.

   Methods used here, by name:
   - Finite-state machine with an explicit transition table (TRANSITIONS) and
     guards inside one pure reducer (reduce). Illegal moves are rejected in
     the reducer, never just hidden in the UI.
   - Event sourcing for points: an append-only ScoreEvent ledger. Totals are
     always derived (scoreboard), never stored.
   - Idempotency keys: every scoring opportunity carries one sourceActionId.
     A second tap, a replayed action or a refresh cannot award twice.
   - Compensating events for undo: a REVERSAL row, never a deleted row.
   - Deadline timers: deadlineEpochMs + remainingMsWhenPaused, never a
     decrementing counter.
   - Seeded randomness (mulberry32 + Fisher-Yates): every consequential
     random choice comes from a seed that is generated once and persisted,
     so a refresh can never become a re-roll.

   This module is pure logic. It never touches the DOM. Storage and
   IndexedDB are only reached from the functions at the bottom, which the
   browser calls with real objects and the tests call with fakes.
   ========================================================================== */
export const SCHEMA_VERSION = 3;
export const KEYS = {
    state: 'christmas-game-night:state',
    backup: 'christmas-game-night:state:backup',
    settings: 'christmas-game-night:settings',
    snapshots: 'christmas-game-night:snapshots',
    quarantine: 'christmas-game-night:quarantine:',
};
export const IDB = { name: 'christmas-game-night', store: 'assets' };
export const POOL_PER_GAME = 10;
export const GAME_COUNT = 9;
export const NIGHT_TOTAL = POOL_PER_GAME * GAME_COUNT;
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 16;
export const NAME_MAX = 24;
/** Locked Dec 14, 2026 in docs/swap-sell-mechanics.md. Do not tune here without that doc changing. */
export const RULES = {
    swap: {
        /** Zero-based round indexes whose leaderboard is followed by a swap: after Game 2 and Game 4. */
        afterRoundIndexes: [1, 3],
        huddleMs: 30_000,
    },
    sell: {
        /** Games 2 through 9: every game after the opener. No sell in Game 1 and none in sudden death. */
        firstRoundIndex: 1,
        lobbyMs: 20_000,
        bank: 4,
        opponentCap: 6,
        refuseBonusMvp: 2,
    },
    /** READY-04 counts "Three… two… one…". */
    countdownMs: 3_000,
};
export const TEAM_IDS = ['A', 'B'];
export const TEAMS = {
    A: { id: 'A', name: 'Team Santa', short: 'Santa', icon: 'i-hat', pattern: 'stripes', hue: 'red' },
    B: { id: 'B', name: 'Team Grinch', short: 'Grinch', icon: 'i-heart', pattern: 'dots', hue: 'green' },
};
export const otherTeam = (t) => (t === 'A' ? 'B' : 'A');
/**
 * Nine games, ten points each. Games 1 to 4 are the original order. Games 5 to 8 are played for real in the
 * room and the app only hosts them: 5 to 7 share one table (the roll zones are taped once, the flip cups become
 * the hand cups), Game 8 is the big messy one, and Grab the Mic closes the night needing nothing but the microphone.
 */
export const GAME_ORDER = [
    'SANTA_SAYS',
    'RPS',
    'MATCH_THE_CUP',
    'SNIPER',
    'TIC_TAC_TOE',
    'PING_PONG',
    'CUP_HANDS',
    'WRAP',
    'GRAB_THE_MIC',
];
export const ROSTER = [
    { id: 'kevin-duy', fullName: 'Kevin Duy', nickname: 'Kev' },
    // Arwen goes by one name. It is all the app shows, speaks or asks for. The id is only the key of her rendering
    // files and of saved shows; it is never displayed and never typed.
    { id: 'arwen-finn', fullName: 'Arwen' },
    { id: 'kayla-duy', fullName: 'Kayla Duy' },
    { id: 'natalia-padmore', fullName: 'Natalia Padmore', nickname: 'Tali' },
    { id: 'kaden-duy', fullName: 'Kaden Duy' },
    { id: 'kady-duy', fullName: 'Kady Duy' },
    { id: 'eli-taylor', fullName: 'Eli Taylor' },
    { id: 'ethan-taylor', fullName: 'Ethan Taylor' },
    { id: 'brian-taylor', fullName: 'Brian Taylor' },
    { id: 'karrie-taylor', fullName: 'Karrie Taylor' },
    { id: 'mckhoi', fullName: 'McKhoi' },
    { id: 'my-yen-le', fullName: 'My Yen Le', nickname: 'My' },
    { id: 'mykhanh', fullName: 'MyKhanh', maybe: true },
    { id: 'shirley-finn', fullName: 'Shirley Finn', maybe: true },
];
export const RENDER_STYLES = ['3D', 'PIXEL'];
export const DEFAULT_RENDER_STYLE = '3D';
export const RENDER_DIRS = { '3D': 'assets/players-3d/', PIXEL: 'assets/players-pixel/' };
export const RENDER_LABEL = { '3D': '3D', PIXEL: 'Pixel' };
export const RENDER_EXT = '.webp';
/** The file stem for a roster id. Unknown ids map to themselves, so a late roster addition needs one line. */
export const renderStem = (rosterId, roster = ROSTER) => roster.find((r) => r.id === rosterId)?.file ?? rosterId;
/** Where a contestant's rendering lives for one style. */
export const renderPath = (rosterId, style = DEFAULT_RENDER_STYLE, roster = ROSTER) => `${RENDER_DIRS[style]}${renderStem(rosterId, roster)}${RENDER_EXT}`;
/** Every rendering the app can ask for: the drop-in list, and what the offline cache warms. */
export const renderManifest = (roster = ROSTER) => RENDER_STYLES.flatMap((style) => roster.map((r) => ({ rosterId: r.id, fullName: r.fullName, style, path: renderPath(r.id, style, roster) })));
/** NFKD fold, strip marks, lower-case, keep letters and digits, single spaces. */
export function normalizeName(raw) {
    return raw
        .replace(/[đĐ]/g, 'd')
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ');
}
const compact = (normalized) => normalized.replace(/ /g, '');
/** Collapse whitespace and drop control characters. What the host typed, made safe to show and speak. */
export function tidyTyped(raw) {
    return raw
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
/** "bob smith" -> "Bob Smith". Leaves inner capitals alone ("McKhoi"). */
export function displayCase(typed) {
    return tidyTyped(typed)
        .split(' ')
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
        .join(' ');
}
export function firstName(fullName) {
    return tidyTyped(fullName).split(' ')[0] ?? fullName;
}
/**
 * Optimal string alignment distance (Damerau-Levenshtein with adjacent
 * transposition), cut off early once every cell in a row exceeds `max`.
 */
export function editDistance(a, b, max) {
    if (a === b)
        return 0;
    if (Math.abs(a.length - b.length) > max)
        return max + 1;
    const w = b.length + 1;
    let prev2 = new Array(w).fill(0);
    let prev = new Array(w);
    let cur = new Array(w);
    for (let j = 0; j < w; j++)
        prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
        cur[0] = i;
        let rowMin = cur[0];
        for (let j = 1; j <= b.length; j++) {
            const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
            let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
            if (i > 1 &&
                j > 1 &&
                a.charCodeAt(i - 1) === b.charCodeAt(j - 2) &&
                a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) {
                v = Math.min(v, prev2[j - 2] + 1);
            }
            cur[j] = v;
            if (v < rowMin)
                rowMin = v;
        }
        if (rowMin > max)
            return max + 1;
        const t = prev2;
        prev2 = prev;
        prev = cur;
        cur = t;
    }
    return prev[b.length];
}
/** True for a contestant the roster lists under a single name. */
export const oneName = (r) => !normalizeName(r.fullName).includes(' ');
/**
 * Roster names follow this build. A saved show keeps its own copy of the roster and of each contestant's name;
 * when a name on the built-in roster has been corrected since (Arwen is listed under one name), the saved copies
 * are brought into line, so an older save never shows the old spelling. Ids, nicknames and everything else stay.
 */
export function refreshRosterNames(s, roster = ROSTER) {
    for (const now of roster) {
        const saved = s.roster.find((r) => r.id === now.id);
        if (!saved || saved.fullName === now.fullName)
            continue;
        const old = saved.fullName;
        saved.fullName = now.fullName;
        for (const p of s.players) {
            if (p.rosterId !== now.id)
                continue;
            if (p.displayName === old) {
                p.displayName = now.fullName;
                p.normalizedName = normalizeName(now.fullName);
            }
            if (p.nickname === old)
                p.nickname = suggestNickname(now);
        }
        const pending = s.setup.pending;
        if (pending && pending.rosterId === now.id) {
            if (pending.fullName !== undefined)
                pending.fullName = now.fullName;
            if (pending.entered !== undefined)
                pending.entered = now.fullName;
        }
    }
    return s;
}
/** Typo budget by length of the typed name with spaces removed. */
export const fuzzBudget = (len) => (len < 5 ? 0 : len < 10 ? 1 : 2);
/**
 * Roster matching, in tiers. A tier only answers when exactly one entry fits.
 *   1. FULL   the whole name, ignoring case, accents, punctuation and spacing
 *   2. ALIAS  the roster nickname, or the first name
 *   3. FUZZY  a small typo in the whole name (edit distance within fuzzBudget)
 * A contestant listed under one name ("Arwen") is also found when more is typed after that name; what is
 * shown is always the roster's name, never the extra words.
 * Anything else is a mismatch, which is what earns "You don't look like …?"
 */
export function matchRoster(typed, roster) {
    const key = compact(normalizeName(typed));
    if (!key)
        return { kind: 'MISMATCH', reason: 'NO_MATCH' };
    const full = roster.filter((r) => compact(normalizeName(r.fullName)) === key);
    if (full.length === 1)
        return { kind: 'MATCH', rosterId: full[0].id, via: 'FULL', distance: 0 };
    if (full.length > 1)
        return { kind: 'MISMATCH', reason: 'AMBIGUOUS' };
    const nick = roster.filter((r) => r.nickname !== undefined && compact(normalizeName(r.nickname)) === key);
    if (nick.length === 1)
        return { kind: 'MATCH', rosterId: nick[0].id, via: 'ALIAS', distance: 0 };
    if (nick.length > 1)
        return { kind: 'MISMATCH', reason: 'AMBIGUOUS' };
    const first = roster.filter((r) => compact(normalizeName(firstName(r.fullName))) === key);
    if (first.length === 1)
        return { kind: 'MATCH', rosterId: first[0].id, via: 'ALIAS', distance: 0 };
    if (first.length > 1)
        return { kind: 'MISMATCH', reason: 'AMBIGUOUS' };
    const words = normalizeName(typed).split(' ');
    if (words.length > 1) {
        const solo = roster.filter((r) => oneName(r) && normalizeName(r.fullName) === words[0]);
        if (solo.length === 1)
            return { kind: 'MATCH', rosterId: solo[0].id, via: 'ALIAS', distance: 0 };
    }
    const budget = fuzzBudget(key.length);
    if (budget === 0)
        return { kind: 'MISMATCH', reason: 'NO_MATCH' };
    const near = [];
    for (const r of roster) {
        const d = editDistance(key, compact(normalizeName(r.fullName)), budget);
        if (d <= budget)
            near.push({ id: r.id, d });
    }
    if (near.length === 1)
        return { kind: 'MATCH', rosterId: near[0].id, via: 'FUZZY', distance: near[0].d };
    return { kind: 'MISMATCH', reason: near.length > 1 ? 'AMBIGUOUS' : 'NO_MATCH' };
}
/** The roster nickname where one exists, otherwise the first name. */
export const suggestNickname = (r) => r.nickname ?? firstName(r.fullName);
/* --------------------------------------------------------------------------
   Randomness: mulberry32 (32-bit state, passes gjrand/PractRand small sets,
   plenty for shuffling 16 people) and Fisher-Yates.
   -------------------------------------------------------------------------- */
export function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export function shuffle(items, rng) {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
    return a;
}
const cryptoRef = () => globalThis.crypto;
/** RFC 4122 v4. crypto.randomUUID needs a secure context, so fall back to getRandomValues on plain http. */
export function uuid() {
    const c = cryptoRef();
    if (c && typeof c.randomUUID === 'function')
        return c.randomUUID();
    const b = new Uint8Array(16);
    if (c && typeof c.getRandomValues === 'function')
        c.getRandomValues(b);
    else
        for (let i = 0; i < 16; i++)
            b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export function randomSeed() {
    const c = cryptoRef();
    if (c && typeof c.getRandomValues === 'function') {
        const u = new Uint32Array(1);
        c.getRandomValues(u);
        return u[0];
    }
    return Math.floor(Math.random() * 4294967296) >>> 0;
}
const NONCE_ALPHABET = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** Six characters from the QR alphanumeric set (no I or O, so it reads cleanly if ever shown). */
export function randomNonce(seed = randomSeed()) {
    const rng = mulberry32(seed);
    let out = '';
    for (let i = 0; i < 6; i++)
        out += NONCE_ALPHABET[Math.floor(rng() * NONCE_ALPHABET.length)];
    return out;
}
export const PHASES = [
    'START',
    'PLAYER_SETUP',
    'READY_CHECK',
    'COLD_OPEN',
    'TEAM_DRAFT',
    'HUB',
    'ROUND_INTRO',
    'ROUND_PLAY',
    'ROUND_RESULT',
    'INTERLUDE',
    'FINALE',
];
/** The only phase changes the reducer will ever make. */
export const TRANSITIONS = {
    START: ['PLAYER_SETUP'],
    PLAYER_SETUP: ['READY_CHECK'],
    READY_CHECK: ['PLAYER_SETUP', 'COLD_OPEN'],
    COLD_OPEN: ['TEAM_DRAFT'],
    TEAM_DRAFT: ['HUB'],
    // FINALE from anywhere after the draft is the host ending the night early (NIGHT_END).
    HUB: ['TEAM_DRAFT', 'ROUND_INTRO', 'FINALE'],
    ROUND_INTRO: ['ROUND_PLAY', 'FINALE'],
    ROUND_PLAY: ['ROUND_RESULT', 'FINALE'],
    ROUND_RESULT: ['INTERLUDE', 'FINALE'],
    INTERLUDE: ['HUB', 'FINALE'],
    FINALE: [],
};
let engine = null;
export function registerPlayEngine(e) {
    engine = e;
}
export const freshIds = () => ({ sessionId: uuid(), roundIds: GAME_ORDER.map(() => uuid()) });
export function createInitialState(ids, now, roster = ROSTER) {
    return {
        schemaVersion: SCHEMA_VERSION,
        savedAt: now,
        writerId: '',
        session: {
            id: ids.sessionId,
            schemaVersion: SCHEMA_VERSION,
            status: 'SETUP',
            currentRoundIndex: 0,
            createdAt: now,
            updatedAt: now,
            revision: 0,
        },
        phase: 'START',
        roster: roster.map((r) => ({ ...r })),
        players: [],
        rounds: GAME_ORDER.map((gameType, index) => ({
            id: ids.roundIds[index],
            index,
            gameType,
            status: 'PENDING',
            startedAt: null,
            rulesStartedAt: null,
            completedAt: null,
            resultSummary: null,
            sale: null,
            sittingOut: [],
            play: null,
        })),
        setup: { welcomed: false, pending: null, said: [] },
        ready: { nonce: null, issuedAt: null, verifiedAt: null, method: null },
        coldOpen: { step: 'COUNTDOWN' },
        draft: { status: 'PENDING', seed: null, revealOrder: [], constraints: [], rerolls: 0, lockedAt: null },
        interlude: null,
        scoreEvents: [],
        contributionEvents: [],
        swapWindows: [],
        swapEvents: [],
        sellOffers: [],
        leaderboardReveals: [],
        tiebreak: null,
        decks: {},
        secrets: {},
        timers: {},
        undo: [],
        appliedActionIds: [],
        pause: null,
        uiRecovery: { segment: null, beat: 0 },
    };
}
/* --------------------------------------------------------------------------
   Selectors
   -------------------------------------------------------------------------- */
export const playerById = (s, id) => s.players.find((p) => p.id === id);
export const teamPlayers = (s, t) => s.players.filter((p) => p.teamId === t).sort((a, b) => a.number - b.number);
export const activeTeamPlayers = (s, t) => teamPlayers(s, t).filter((p) => p.active);
export const currentRound = (s) => s.rounds[s.session.currentRoundIndex];
/** Who is playing a round and how it is scored: what the play logic in games.ts needs to know, and nothing more. */
export function playCtx(s, round) {
    const before = { A: 0, B: 0 };
    for (const e of s.scoreEvents)
        if (s.rounds.find((r) => r.id === e.roundId).index < round.index)
            before[e.teamId] += e.pointsDelta;
    return {
        seats: s.players.filter((p) => p.active && p.teamId !== null && !round.sittingOut.includes(p.id)).map((p) => ({ id: p.id, teamId: p.teamId, nickname: p.nickname })),
        sellerTeam: round.sale ? round.sale.sellerTeamId : null,
        trailing: before.A === before.B ? 'TIED' : before.A < before.B ? 'A' : 'B',
    };
}
export const rosterEntry = (s, rosterId) => s.roster.find((r) => r.id === rosterId);
/** Players who have crossed sides in a swap that still stands. They can never be nominated again. */
export function swappedPlayerIds(s) {
    const out = new Set();
    for (const e of s.swapEvents)
        if (e.revertedAt === null)
            for (const m of e.moves)
                out.add(m.playerId);
    return out;
}
export function swapEligible(s, t) {
    const gone = swappedPlayerIds(s);
    return activeTeamPlayers(s, t)
        .filter((p) => !gone.has(p.id))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
}
/** Players who have never been handed a sell offer tonight. */
export function sellEligible(s, t) {
    const had = new Set(s.sellOffers.map((o) => o.playerId));
    return activeTeamPlayers(s, t)
        .filter((p) => !had.has(p.id))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
}
export const interludeStepsAfter = (roundIndex) => RULES.swap.afterRoundIndexes.includes(roundIndex) ? ['LEADERBOARD', 'SWAP'] : ['LEADERBOARD'];
/** Per-team ceilings for one round. A sold game is 4 banked for the seller's team and up to 6 for the other. */
export function roundCaps(round) {
    if (!round.sale)
        return { A: POOL_PER_GAME, B: POOL_PER_GAME };
    const caps = { A: 0, B: 0 };
    caps[round.sale.sellerTeamId] = round.sale.banked;
    caps[otherTeam(round.sale.sellerTeamId)] = round.sale.opponentCap;
    return caps;
}
export function scoreboard(s) {
    const rounds = s.rounds.map((r) => {
        const caps = roundCaps(r);
        return {
            roundId: r.id,
            index: r.index,
            gameType: r.gameType,
            status: r.status,
            A: 0,
            B: 0,
            awarded: 0,
            remaining: POOL_PER_GAME,
            capA: caps.A,
            capB: caps.B,
            sold: r.sale !== null,
        };
    });
    const byId = new Map(rounds.map((r) => [r.roundId, r]));
    let A = 0;
    let B = 0;
    for (const e of s.scoreEvents) {
        const r = byId.get(e.roundId);
        if (r)
            r[e.teamId] += e.pointsDelta;
        if (e.teamId === 'A')
            A += e.pointsDelta;
        else
            B += e.pointsDelta;
    }
    for (const r of rounds) {
        r.awarded = r.A + r.B;
        r.remaining = POOL_PER_GAME - r.awarded;
    }
    return { A, B, leader: A === B ? null : A > B ? 'A' : 'B', rounds };
}
/** Every rule the ledger must obey. An empty list means the ledger is sound. */
export function ledgerViolations(s) {
    const out = [];
    const ids = new Set();
    const sources = new Set();
    const byId = new Map();
    const reversed = new Set();
    const roundIds = new Map(s.rounds.map((r) => [r.id, r]));
    for (const e of s.scoreEvents) {
        if (ids.has(e.id))
            out.push(`duplicate event id ${e.id}`);
        ids.add(e.id);
        if (sources.has(e.sourceActionId))
            out.push(`duplicate sourceActionId ${e.sourceActionId}`);
        sources.add(e.sourceActionId);
        if (!Number.isInteger(e.pointsDelta) || e.pointsDelta === 0)
            out.push(`event ${e.id} has a non-integer or zero delta`);
        const round = roundIds.get(e.roundId);
        if (!round)
            out.push(`event ${e.id} points at a missing round`);
        else if (round.gameType !== e.gameType)
            out.push(`event ${e.id} has the wrong game type`);
        if (e.sessionId !== s.session.id)
            out.push(`event ${e.id} belongs to another session`);
        if (e.type === 'REVERSAL') {
            const target = e.reversesEventId ? byId.get(e.reversesEventId) : undefined;
            if (!target)
                out.push(`reversal ${e.id} has no earlier target`);
            else {
                if (target.type === 'REVERSAL')
                    out.push(`reversal ${e.id} targets another reversal`);
                if (reversed.has(target.id))
                    out.push(`event ${target.id} reversed twice`);
                if (target.pointsDelta !== -e.pointsDelta || target.teamId !== e.teamId || target.roundId !== e.roundId)
                    out.push(`reversal ${e.id} does not mirror its target`);
                reversed.add(target.id);
            }
        }
        else if (e.reversesEventId !== null)
            out.push(`event ${e.id} is not a reversal but names a target`);
        byId.set(e.id, e);
    }
    const sb = scoreboard(s);
    for (const r of sb.rounds) {
        if (r.A < 0 || r.B < 0)
            out.push(`round ${r.index + 1} has a negative team total`);
        if (r.A > r.capA || r.B > r.capB)
            out.push(`round ${r.index + 1} is over a team cap`);
        if (r.awarded > POOL_PER_GAME)
            out.push(`round ${r.index + 1} is over the ${POOL_PER_GAME}-point pool`);
    }
    if (sb.A + sb.B > NIGHT_TOTAL)
        out.push(`the night is over ${NIGHT_TOTAL} points`);
    return out;
}
/** Hidden until the finale. Computed from recorded credit only. */
export function mvpStandings(s) {
    const totals = new Map();
    for (const e of s.contributionEvents)
        totals.set(e.playerId, (totals.get(e.playerId) ?? 0) + e.points);
    return [...totals.entries()]
        .map(([playerId, points]) => ({ playerId, points }))
        .sort((a, b) => b.points - a.points || (a.playerId < b.playerId ? -1 : 1));
}
export function winnerStage(s) {
    const sb = scoreboard(s);
    const ready = s.phase === 'FINALE' || s.session.status === 'COMPLETE';
    const credit = new Map(mvpStandings(s).map((r) => [r.playerId, r.points]));
    const top = Math.max(0, ...credit.values());
    const live = s.swapEvents.filter((e) => e.revertedAt === null).sort((a, b) => a.createdAt - b.createdAt);
    const firstSide = new Map();
    for (const e of live)
        for (const m of e.moves)
            if (!firstSide.has(m.playerId))
                firstSide.set(m.playerId, m.from);
    const spot = (p) => {
        const mvpPoints = credit.get(p.id) ?? 0;
        return { playerId: p.id, rosterId: p.rosterId, nickname: p.nickname, mvpPoints, isMvp: top > 0 && mvpPoints === top, startedOn: firstSide.get(p.id) ?? p.teamId };
    };
    const byCredit = (a, b) => b.mvpPoints - a.mvpPoints || (a.playerId < b.playerId ? -1 : 1);
    const teams = {
        A: s.players.filter((p) => p.teamId === 'A').map(spot).sort(byCredit),
        B: s.players.filter((p) => p.teamId === 'B').map(spot).sort(byCredit),
    };
    const level = sb.A === sb.B;
    const winner = !ready ? null : level ? (s.tiebreak?.winner ?? 'TIE') : sb.A > sb.B ? 'A' : 'B';
    const nick = (id) => s.players.find((p) => p.id === id)?.nickname ?? '?';
    const betrayals = [];
    for (const e of live)
        for (const m of e.moves)
            betrayals.push({ kind: 'SWAP', afterGame: e.afterRoundIndex + 1, playerId: m.playerId, nickname: nick(m.playerId), from: m.from, to: m.to, method: m.method, at: e.createdAt });
    for (const o of s.sellOffers) {
        if ((o.status !== 'ACCEPTED' && o.status !== 'REFUSED') || !o.playerId || !o.teamId)
            continue;
        betrayals.push({ kind: 'SELL', game: o.roundIndex + 1, playerId: o.playerId, nickname: nick(o.playerId), teamId: o.teamId, sold: o.status === 'ACCEPTED', banked: o.status === 'ACCEPTED' ? RULES.sell.bank : 0, at: o.decidedAt ?? o.openedAt });
    }
    betrayals.sort((a, b) => a.at - b.at);
    return {
        ready,
        winner,
        decidedBy: winner === null || winner === 'TIE' ? null : level ? 'SUDDEN_DEATH' : 'SCORE',
        tiebreak: s.tiebreak,
        score: { A: sb.A, B: sb.B },
        margin: Math.abs(sb.A - sb.B),
        teams,
        podium: winner === null ? [] : winner === 'TIE' ? [...teams.A, ...teams.B].sort(byCredit) : teams[winner],
        mvp: [...teams.A, ...teams.B].filter((x) => x.isMvp).sort(byCredit),
        betrayals: betrayals.map(({ at: _at, ...rest }) => rest),
    };
}
export function solveDraft(ids, constraints, rng) {
    const n = ids.length;
    const at = new Map(ids.map((id, i) => [id, i]));
    const parent = ids.map((_, i) => i);
    const find = (x) => {
        while (parent[x] !== x) {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        return x;
    };
    const live = constraints.filter((c) => at.has(c.a) && at.has(c.b) && c.a !== c.b);
    for (const c of live)
        if (c.kind === 'TOGETHER')
            parent[find(at.get(c.a))] = find(at.get(c.b));
    const roots = [...new Set(ids.map((_, i) => find(i)))];
    const groupAt = new Map(roots.map((r, g) => [r, g]));
    const groupOf = ids.map((_, i) => groupAt.get(find(i)));
    const size = new Array(roots.length).fill(0);
    for (const g of groupOf)
        size[g]++;
    const adj = roots.map(() => []);
    for (const c of live) {
        if (c.kind !== 'APART')
            continue;
        const ga = groupOf[at.get(c.a)];
        const gb = groupOf[at.get(c.b)];
        if (ga === gb)
            return { ok: false, code: 'CONTRADICTION', involved: [c.a, c.b] };
        adj[ga].push(gb);
        adj[gb].push(ga);
    }
    const colour = new Array(roots.length).fill(-1);
    const comps = [];
    for (let g = 0; g < roots.length; g++) {
        if (colour[g] !== -1)
            continue;
        const comp = { groups: [], size: [0, 0] };
        colour[g] = 0;
        const queue = [g];
        while (queue.length) {
            const cur = queue.shift();
            comp.groups.push(cur);
            comp.size[colour[cur]] += size[cur];
            for (const nb of adj[cur]) {
                if (colour[nb] === -1) {
                    colour[nb] = 1 - colour[cur];
                    queue.push(nb);
                }
                else if (colour[nb] === colour[cur]) {
                    const involved = ids.filter((_, i) => groupOf[i] === cur || groupOf[i] === nb);
                    return { ok: false, code: 'CONTRADICTION', involved };
                }
            }
        }
        comps.push(comp);
    }
    // ways[i][t] = number of ways to orient components i.. so Team A receives exactly t players.
    const C = comps.length;
    const ways = Array.from({ length: C + 1 }, () => new Array(n + 1).fill(0));
    ways[C][0] = 1;
    for (let i = C - 1; i >= 0; i--) {
        const [s0, s1] = comps[i].size;
        for (let t = 0; t <= n; t++) {
            ways[i][t] = (t >= s0 ? ways[i + 1][t - s0] : 0) + (t >= s1 ? ways[i + 1][t - s1] : 0);
        }
    }
    const targets = n % 2 === 0 ? [n / 2] : [(n - 1) / 2, (n + 1) / 2];
    const total = targets.reduce((sum, t) => sum + ways[0][t], 0);
    if (total === 0)
        return { ok: false, code: 'UNBALANCED', involved: live.flatMap((c) => [c.a, c.b]) };
    let pick = rng() * total;
    let target = targets[targets.length - 1];
    for (const t of targets) {
        if (pick < ways[0][t]) {
            target = t;
            break;
        }
        pick -= ways[0][t];
    }
    const aColour = new Array(C).fill(0);
    let left = target;
    for (let i = 0; i < C; i++) {
        const [s0, s1] = comps[i].size;
        const w0 = left >= s0 ? ways[i + 1][left - s0] : 0;
        const w1 = left >= s1 ? ways[i + 1][left - s1] : 0;
        const takeZero = rng() * (w0 + w1) < w0;
        aColour[i] = takeZero ? 0 : 1;
        left -= takeZero ? s0 : s1;
    }
    const compOfGroup = new Array(roots.length).fill(0);
    comps.forEach((c, i) => c.groups.forEach((g) => (compOfGroup[g] = i)));
    const assignment = {};
    ids.forEach((id, i) => {
        const g = groupOf[i];
        assignment[id] = colour[g] === aColour[compOfGroup[g]] ? 'A' : 'B';
    });
    // Reveal order alternates sides for as long as both have someone left.
    const sideA = shuffle(ids.filter((id) => assignment[id] === 'A'), rng);
    const sideB = shuffle(ids.filter((id) => assignment[id] === 'B'), rng);
    const lead = rng() < 0.5 ? [sideA, sideB] : [sideB, sideA];
    const revealOrder = [];
    for (let i = 0; i < Math.max(sideA.length, sideB.length); i++) {
        if (lead[0][i] !== undefined)
            revealOrder.push(lead[0][i]);
        if (lead[1][i] !== undefined)
            revealOrder.push(lead[1][i]);
    }
    return { ok: true, assignment, revealOrder };
}
/** Pairs an assignment breaks. Empty means every pair is honoured. */
export function brokenConstraints(assignment, constraints) {
    return constraints.filter((c) => {
        const a = assignment[c.a];
        const b = assignment[c.b];
        if (!a || !b)
            return false;
        return c.kind === 'TOGETHER' ? a !== b : a === b;
    });
}
/* --------------------------------------------------------------------------
   Timers
   -------------------------------------------------------------------------- */
export function timerRemaining(t, now) {
    if (!t)
        return 0;
    if (t.status === 'RUNNING')
        return Math.max(0, (t.deadlineEpochMs ?? now) - now);
    if (t.status === 'PAUSED')
        return Math.max(0, t.remainingMsWhenPaused ?? 0);
    return 0;
}
const startTimer = (s, id, durationMs, now) => {
    const paused = s.pause !== null;
    s.timers[id] = {
        id,
        durationMs,
        status: paused ? 'PAUSED' : 'RUNNING',
        deadlineEpochMs: paused ? null : now + durationMs,
        remainingMsWhenPaused: paused ? durationMs : null,
        startedAt: now,
    };
};
const pauseTimers = (s, now) => {
    for (const t of Object.values(s.timers)) {
        if (t.status !== 'RUNNING')
            continue;
        t.remainingMsWhenPaused = Math.max(0, (t.deadlineEpochMs ?? now) - now);
        t.deadlineEpochMs = null;
        t.status = 'PAUSED';
    }
};
const resumeTimers = (s, now) => {
    for (const t of Object.values(s.timers)) {
        if (t.status !== 'PAUSED')
            continue;
        t.deadlineEpochMs = now + (t.remainingMsWhenPaused ?? 0);
        t.remainingMsWhenPaused = null;
        t.status = 'RUNNING';
    }
};
const reject = (code, message, recovery) => ({ code, message, recovery });
const isRejection = (x) => typeof x.code === 'string';
const clone = (x) => typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x));
const go = (s, to) => {
    if (!TRANSITIONS[s.phase].includes(to))
        return reject('ILLEGAL_TRANSITION', `The show cannot go from ${s.phase} to ${to}.`, 'Carry on from the current screen.');
    s.phase = to;
    return null;
};
const wrongPhase = (s, what) => reject('WRONG_PHASE', `${what} is not available right now (${s.phase}).`, 'Carry on from the current screen.');
const UNDO_MAX = 20;
const pushUndo = (s, entry) => {
    s.undo.push(entry);
    if (s.undo.length > UNDO_MAX)
        s.undo.splice(0, s.undo.length - UNDO_MAX);
};
const dropUndo = (s, kinds) => {
    s.undo = s.undo.filter((u) => !kinds.includes(u.kind));
};
const renumber = (s) => {
    s.players
        .slice()
        .sort((a, b) => a.joinedAt - b.joinedAt || a.number - b.number)
        .forEach((p, i) => (p.number = i + 1));
    s.players.sort((a, b) => a.number - b.number);
};
const teamSizes = (s) => ({
    A: s.players.filter((p) => p.active && p.teamId === 'A').length,
    B: s.players.filter((p) => p.active && p.teamId === 'B').length,
});
const assignmentOf = (s) => {
    const out = {};
    for (const p of s.players)
        if (p.teamId)
            out[p.id] = p.teamId;
    return out;
};
const namesOf = (s, ids) => ids
    .map((id) => playerById(s, id)?.nickname ?? 'someone')
    .filter((v, i, a) => a.indexOf(v) === i)
    .join(' and ');
function generateDraft(s, seed) {
    const ids = s.players.filter((p) => p.active).map((p) => p.id);
    const result = solveDraft(ids, s.draft.constraints, mulberry32(seed));
    if (!result.ok) {
        return result.code === 'CONTRADICTION'
            ? reject('DRAFT_CONTRADICTION', `The pairs for ${namesOf(s, result.involved)} contradict each other.`, 'Open Host Mode, remove one of those pairs, then run the delegation again.')
            : reject('DRAFT_UNBALANCED', 'Those pairs cannot be honoured with teams within one player of each other.', 'Open Host Mode, remove a pair, then run the delegation again.');
    }
    for (const p of s.players)
        p.teamId = result.assignment[p.id] ?? null;
    s.draft.seed = seed;
    s.draft.revealOrder = result.revealOrder;
    s.draft.status = 'GENERATED';
    return null;
}
/** The one door into the ledger. Duplicates are swallowed, cap breaches are refused. */
function appendScore(s, d) {
    const existing = s.scoreEvents.find((e) => e.sourceActionId === d.sourceActionId);
    if (existing)
        return { duplicate: true, scoreEvent: existing };
    if (!Number.isInteger(d.pointsDelta) || d.pointsDelta === 0)
        return reject('BAD_POINTS', 'Points must be a whole number other than zero.', 'Enter a whole number.');
    const before = scoreboard(s).rounds[d.round.index];
    const caps = roundCaps(d.round);
    const teamAfter = before[d.teamId] + d.pointsDelta;
    const totalAfter = before.awarded + d.pointsDelta;
    const title = `Game ${d.round.index + 1}`;
    if (teamAfter < 0)
        return reject('WOULD_GO_NEGATIVE', `${TEAMS[d.teamId].name} would drop below zero in ${title}.`, 'Check the amount. A team cannot hold negative points in a game.');
    if (teamAfter > caps[d.teamId])
        return reject(d.round.sale ? 'SOLD_CAP' : 'POOL_EXCEEDED', d.round.sale
            ? `${title} was sold: ${TEAMS[d.round.sale.sellerTeamId].name} holds its ${d.round.sale.banked} banked points and ${TEAMS[otherTeam(d.round.sale.sellerTeamId)].name} plays for up to ${d.round.sale.opponentCap}.`
            : `${title} only has ${POOL_PER_GAME} points and ${before.awarded} are already awarded.`, 'Remove points from this game first, or award fewer.');
    if (totalAfter > POOL_PER_GAME)
        return reject('POOL_EXCEEDED', `${title} only has ${POOL_PER_GAME} points and ${before.awarded} are already awarded.`, 'Remove points from this game first, or award fewer.');
    const event = {
        id: d.id,
        sessionId: s.session.id,
        roundId: d.round.id,
        gameType: d.round.gameType,
        type: d.type,
        teamId: d.teamId,
        playerId: d.playerId,
        pointsDelta: d.pointsDelta,
        reasonCode: d.reasonCode,
        sourceActionId: d.sourceActionId,
        reversesEventId: d.reversesEventId,
        createdAt: d.at,
        note: d.note,
    };
    s.scoreEvents.push(event);
    return { scoreEvent: event };
}
function reverseScore(s, eventId, action) {
    const target = s.scoreEvents.find((e) => e.id === eventId);
    if (!target)
        return reject('UNDO_MISSING', 'That score entry no longer exists.', 'Nothing to undo.');
    if (target.type === 'REVERSAL')
        return reject('UNDO_REVERSAL', 'A reversal cannot be reversed.', 'Enter a manual correction instead.');
    if (s.scoreEvents.some((e) => e.reversesEventId === target.id))
        return { duplicate: true, scoreEvent: s.scoreEvents.find((e) => e.reversesEventId === target.id) };
    const round = s.rounds.find((r) => r.id === target.roundId);
    return appendScore(s, {
        id: action.actionId,
        type: 'REVERSAL',
        round,
        teamId: target.teamId,
        playerId: target.playerId,
        pointsDelta: -target.pointsDelta,
        reasonCode: 'UNDO',
        sourceActionId: `undo:${target.id}`,
        reversesEventId: target.id,
        note: null,
        at: action.at,
    });
}
function appendContribution(s, d) {
    if (s.contributionEvents.some((e) => e.sourceActionId === d.sourceActionId))
        return { duplicate: true };
    if (!Number.isInteger(d.points) || d.points === 0)
        return reject('BAD_POINTS', 'MVP credit must be a whole number other than zero.', 'Enter a whole number.');
    if (!playerById(s, d.playerId))
        return reject('NO_PLAYER', 'That contestant is not in the game.', 'Pick a contestant from the lineup.');
    if (d.round.sittingOut.includes(d.playerId))
        return reject('SOLD_NO_MVP', 'A contestant who sold this game earns no MVP credit in it.', 'Credit another contestant.');
    s.contributionEvents.push({
        id: d.id,
        sessionId: s.session.id,
        roundId: d.round.id,
        gameType: d.round.gameType,
        playerId: d.playerId,
        points: d.points,
        reasonCode: d.reasonCode,
        sourceActionId: d.sourceActionId,
        reversesEventId: null,
        createdAt: d.at,
    });
    return {};
}
/** The app's pick when a team ties or cannot decide. Same seed, same pick, however often it is asked. */
function randomNominee(s, w, t) {
    const pool = swapEligible(s, t);
    if (!pool.length)
        return undefined;
    const rng = mulberry32((w.seed ^ (t === 'A' ? 0x9e3779b9 : 0x85ebca6b)) >>> 0);
    return pool[Math.floor(rng() * pool.length)];
}
const openWindow = (s) => s.interlude ? s.swapWindows.find((w) => w.afterRoundIndex === s.interlude.afterRoundIndex) : undefined;
function apply(s, a) {
    switch (a.type) {
        /* ---------------- opening and contestant entry ---------------- */
        case 'START_SHOW': {
            return go(s, 'PLAYER_SETUP') ?? {};
        }
        case 'SETUP_WELCOMED': {
            if (s.phase !== 'PLAYER_SETUP')
                return wrongPhase(s, 'The welcome');
            s.setup.welcomed = true;
            return {};
        }
        case 'SETUP_SAID': {
            if (!s.setup.said.includes(a.key))
                s.setup.said.push(a.key);
            return {};
        }
        case 'ENTRY_SUBMIT': {
            if (s.phase !== 'PLAYER_SETUP')
                return wrongPhase(s, 'Contestant entry');
            if (s.setup.pending?.kind === 'MATCH')
                return reject('ENTRY_BUSY', 'A contestant is still at the scanner.', 'Finish their nickname first.');
            const typed = tidyTyped(a.name);
            if (!typed)
                return reject('EMPTY_NAME', 'No name was typed.', 'Type a name, then scan.');
            if (typed.length > 40)
                return reject('NAME_TOO_LONG', 'That name is longer than 40 characters.', 'Type just the name.');
            const shown = displayCase(typed).slice(0, NAME_MAX);
            const m = matchRoster(typed, s.roster);
            if (m.kind === 'MISMATCH') {
                s.setup.pending = { kind: 'MISMATCH', entered: shown, reason: m.reason };
                return {};
            }
            const entry = s.roster.find((r) => r.id === m.rosterId);
            // Someone listed under one name is shown under that name, whatever else was typed after it.
            const entered = oneName(entry) ? entry.fullName : shown;
            const existing = s.players.find((p) => p.rosterId === entry.id);
            if (existing) {
                s.setup.pending = {
                    kind: 'ALREADY_IN',
                    entered,
                    rosterId: entry.id,
                    playerId: existing.id,
                    nickname: existing.nickname,
                };
                return {};
            }
            if (s.players.length >= MAX_PLAYERS)
                return reject('LINEUP_FULL', `The lineup is full at ${MAX_PLAYERS}.`, 'Remove someone in Host Mode, or start the show.');
            s.setup.pending = {
                kind: 'MATCH',
                entered,
                rosterId: entry.id,
                fullName: entry.fullName,
                suggestedNickname: suggestNickname(entry),
                hasRosterNickname: entry.nickname !== undefined,
                via: m.via,
                playerId: a.playerId,
            };
            return {};
        }
        case 'ENTRY_CONFIRM': {
            if (s.phase !== 'PLAYER_SETUP')
                return wrongPhase(s, 'Joining the lineup');
            const pending = s.setup.pending;
            if (!pending || pending.kind !== 'MATCH')
                return reject('NO_PENDING', 'Nobody is at the scanner.', 'Type a name and scan first.');
            if (s.players.some((p) => p.id === pending.playerId || p.rosterId === pending.rosterId)) {
                s.setup.pending = null;
                return { duplicate: true };
            }
            const nickname = tidyTyped(a.nickname);
            if (nickname.length < 1 || nickname.length > NAME_MAX)
                return reject('BAD_NICKNAME', `A nickname needs 1 to ${NAME_MAX} characters.`, 'Shorten it, or use the suggestion.');
            s.players.push({
                id: pending.playerId,
                rosterId: pending.rosterId,
                number: s.players.length + 1,
                displayName: pending.fullName,
                nickname,
                normalizedName: normalizeName(pending.fullName),
                teamId: null,
                active: true,
                avatar: { source: 'RENDER', assetId: `render:${pending.rosterId}`, version: 1 },
                joinedAt: a.at,
            });
            renumber(s);
            s.setup.pending = null;
            pushUndo(s, { id: a.actionId, at: a.at, kind: 'LINEUP_ADD', playerId: pending.playerId, label: `${nickname} joining the lineup` });
            return {};
        }
        case 'ENTRY_CANCEL': {
            if (s.phase !== 'PLAYER_SETUP')
                return wrongPhase(s, 'Clearing the scanner');
            s.setup.pending = null;
            return {};
        }
        case 'LINEUP_REMOVE': {
            if (s.phase !== 'PLAYER_SETUP' && s.phase !== 'READY_CHECK')
                return reject('ROSTER_LOCKED', 'Contestants can only be removed before the show starts.', 'After the start, a contestant who leaves is marked inactive (Milestone 5).');
            if (!playerById(s, a.playerId))
                return { duplicate: true };
            s.players = s.players.filter((p) => p.id !== a.playerId);
            s.draft.constraints = s.draft.constraints.filter((c) => c.a !== a.playerId && c.b !== a.playerId);
            s.undo = s.undo.filter((u) => !(u.kind === 'LINEUP_ADD' && u.playerId === a.playerId));
            renumber(s);
            return {};
        }
        case 'LINEUP_COMPLETE': {
            if (s.phase !== 'PLAYER_SETUP')
                return wrongPhase(s, 'Closing the lineup');
            if (s.setup.pending?.kind === 'MATCH')
                return reject('ENTRY_BUSY', 'A contestant is still at the scanner.', 'Finish their nickname first.');
            if (s.players.length < MIN_PLAYERS)
                return reject('TOO_FEW', `The Games need at least ${MIN_PLAYERS} contestants and ${s.players.length} ${s.players.length === 1 ? 'is' : 'are'} in.`, 'Scan more contestants in.');
            if (!/^[0-9A-Z]{6}$/.test(a.nonce))
                return reject('BAD_NONCE', 'The ready code is malformed.', 'Try again.');
            s.setup.pending = null;
            s.ready = { nonce: a.nonce, issuedAt: a.at, verifiedAt: null, method: null };
            return go(s, 'READY_CHECK') ?? {};
        }
        case 'LINEUP_REOPEN': {
            const r = go(s, 'PLAYER_SETUP');
            if (r)
                return r;
            s.ready = { nonce: null, issuedAt: null, verifiedAt: null, method: null };
            return {};
        }
        case 'HOST_READY': {
            if (s.phase !== 'READY_CHECK')
                return wrongPhase(s, 'The ready check');
            if (a.nonce !== s.ready.nonce)
                return reject('NONCE_MISMATCH', 'That is not the code on this screen.', 'Scan the code shown on the TV right now.');
            s.ready.verifiedAt = a.at;
            s.ready.method = a.method;
            s.coldOpen.step = 'COUNTDOWN';
            dropUndo(s, ['LINEUP_ADD']);
            return go(s, 'COLD_OPEN') ?? {};
        }
        case 'COLD_STEP': {
            if (s.phase !== 'COLD_OPEN')
                return wrongPhase(s, 'The cold open');
            const order = ['COUNTDOWN', 'INTRO', 'DONE'];
            if (order.indexOf(a.to) === order.indexOf(s.coldOpen.step))
                return { duplicate: true };
            if (order.indexOf(a.to) !== order.indexOf(s.coldOpen.step) + 1)
                return reject('ILLEGAL_TRANSITION', `The cold open cannot jump from ${s.coldOpen.step} to ${a.to}.`, 'Carry on from the current screen.');
            s.coldOpen.step = a.to;
            return {};
        }
        /* ---------------- the delegation ---------------- */
        case 'DRAFT_ENTER': {
            if (s.phase !== 'COLD_OPEN' || s.coldOpen.step !== 'DONE')
                return wrongPhase(s, 'The delegation');
            return go(s, 'TEAM_DRAFT') ?? {};
        }
        case 'DRAFT_CONSTRAINT_ADD': {
            if (s.draft.status === 'LOCKED')
                return reject('TEAMS_LOCKED', 'Teams are locked, so pairs can no longer change.', 'Pairs only shape the delegation.');
            if (a.a === a.b)
                return reject('BAD_PAIR', 'A pair needs two different contestants.', 'Pick a second contestant.');
            if (!playerById(s, a.a) || !playerById(s, a.b))
                return reject('NO_PLAYER', 'Both contestants must be in the lineup first.', 'Scan them in, then add the pair.');
            if (s.draft.constraints.some((c) => c.id === a.constraintId))
                return { duplicate: true };
            const same = s.draft.constraints.find((c) => (c.a === a.a && c.b === a.b) || (c.a === a.b && c.b === a.a));
            if (same)
                return reject('PAIR_EXISTS', 'Those two already have a pair rule.', 'Remove the old rule first.');
            const next = [...s.draft.constraints, { id: a.constraintId, kind: a.kind, a: a.a, b: a.b }];
            if (s.draft.status !== 'PENDING' && brokenConstraints(assignmentOf(s), next).length)
                return reject('PAIR_BREAKS_TEAMS', 'The teams on screen already break that pair.', 'Re-roll the delegation after adding it, or swap them first.');
            s.draft.constraints = next;
            return {};
        }
        case 'DRAFT_CONSTRAINT_REMOVE': {
            if (s.draft.status === 'LOCKED')
                return reject('TEAMS_LOCKED', 'Teams are locked, so pairs can no longer change.', 'Pairs only shape the delegation.');
            s.draft.constraints = s.draft.constraints.filter((c) => c.id !== a.constraintId);
            return {};
        }
        case 'DRAFT_GENERATE': {
            if (s.phase !== 'TEAM_DRAFT')
                return wrongPhase(s, 'The delegation');
            // A refresh re-sends this. Once teams exist it must never roll again.
            if (s.draft.status !== 'PENDING')
                return { duplicate: true };
            return generateDraft(s, a.seed) ?? {};
        }
        case 'DRAFT_REROLL': {
            if (s.phase !== 'TEAM_DRAFT' || (s.draft.status !== 'GENERATED' && s.draft.status !== 'REVEALED'))
                return reject('NO_REROLL', 'Teams can only be re-rolled before they are locked.', 'Teams are final for tonight.');
            const prev = assignmentOf(s);
            const prevOrder = s.draft.revealOrder.slice();
            const prevSeed = s.draft.seed;
            const prevRerolls = s.draft.rerolls;
            const r = generateDraft(s, a.seed);
            if (r)
                return r;
            s.draft.rerolls += 1;
            pushUndo(s, { id: a.actionId, at: a.at, kind: 'DRAFT_EDIT', prev, prevOrder, prevSeed, prevRerolls, label: 're-rolling the teams' });
            return {};
        }
        case 'DRAFT_REVEALED': {
            if (s.phase !== 'TEAM_DRAFT')
                return wrongPhase(s, 'The delegation');
            if (s.draft.status === 'REVEALED')
                return { duplicate: true };
            if (s.draft.status !== 'GENERATED')
                return wrongPhase(s, 'The reveal');
            s.draft.status = 'REVEALED';
            return {};
        }
        case 'DRAFT_SWAP':
        case 'DRAFT_MOVE': {
            if (s.phase !== 'TEAM_DRAFT' || s.draft.status !== 'REVEALED')
                return reject('NO_SWAP', s.draft.status === 'LOCKED' ? 'Teams are locked.' : 'Contestants can be moved once every name has been called.', s.draft.status === 'LOCKED' ? 'After the lock, sides only change in the swaps after Game 2 and Game 4.' : 'Wait for the delegation to finish.');
            const prev = assignmentOf(s);
            let label;
            if (a.type === 'DRAFT_SWAP') {
                const pa = playerById(s, a.a);
                const pb = playerById(s, a.b);
                if (!pa || !pb || !pa.teamId || !pb.teamId)
                    return reject('NO_PLAYER', 'Both contestants must be on a team.', 'Tap two contestants.');
                if (pa.teamId === pb.teamId)
                    return reject('SAME_TEAM', `${pa.nickname} and ${pb.nickname} are already teammates.`, 'Tap someone on the other team.');
                const t = pa.teamId;
                pa.teamId = pb.teamId;
                pb.teamId = t;
                label = `swapping ${pa.nickname} and ${pb.nickname}`;
            }
            else {
                const p = playerById(s, a.playerId);
                if (!p || !p.teamId)
                    return reject('NO_PLAYER', 'That contestant is not on a team.', 'Tap a contestant.');
                if (p.teamId === a.to)
                    return { duplicate: true };
                p.teamId = a.to;
                label = `moving ${p.nickname} to ${TEAMS[a.to].name}`;
            }
            const sizes = teamSizes(s);
            if (Math.abs(sizes.A - sizes.B) > 1)
                return reject('UNBALANCED', 'That would leave the teams more than one contestant apart.', 'Swap two contestants instead of moving one.');
            const broken = brokenConstraints(assignmentOf(s), s.draft.constraints);
            if (broken.length) {
                const c = broken[0];
                return reject('PAIR_RULE', `${namesOf(s, [c.a, c.b])} must stay ${c.kind === 'TOGETHER' ? 'together' : 'apart'}.`, 'Remove that pair in Host Mode first, or choose a different swap.');
            }
            pushUndo(s, { id: a.actionId, at: a.at, kind: 'DRAFT_EDIT', prev, prevOrder: s.draft.revealOrder.slice(), prevSeed: s.draft.seed, prevRerolls: s.draft.rerolls, label });
            return {};
        }
        case 'TEAMS_LOCK': {
            if (s.phase !== 'TEAM_DRAFT' || s.draft.status !== 'REVEALED')
                return wrongPhase(s, 'Locking teams');
            const sizes = teamSizes(s);
            if (sizes.A < 1 || sizes.B < 1 || Math.abs(sizes.A - sizes.B) > 1)
                return reject('UNBALANCED', 'Teams must be within one contestant of each other.', 'Swap contestants until they are.');
            s.draft.status = 'LOCKED';
            s.draft.lockedAt = a.at;
            s.session.status = 'LIVE';
            dropUndo(s, ['DRAFT_EDIT']);
            pushUndo(s, { id: a.actionId, at: a.at, kind: 'TEAMS_LOCK', label: 'locking the teams' });
            return go(s, 'HUB') ?? {};
        }
        /* ---------------- rounds ---------------- */
        case 'ROUND_BEGIN': {
            const round = currentRound(s);
            if (s.phase !== 'HUB' || !round)
                return wrongPhase(s, 'Starting a game');
            if (round.status !== 'PENDING')
                return reject('ROUND_STATE', `Game ${round.index + 1} has already started.`, 'Carry on from the current screen.');
            round.status = 'ACTIVE';
            round.startedAt = a.at;
            dropUndo(s, ['TEAMS_LOCK']);
            return go(s, 'ROUND_INTRO') ?? {};
        }
        case 'SELL_OPEN': {
            const round = currentRound(s);
            if (s.phase !== 'ROUND_INTRO' || !round)
                return wrongPhase(s, 'The sell offer');
            if (round.index < RULES.sell.firstRoundIndex)
                return reject('NO_SELL_GAME_ONE', 'There is no sell offer in Game 1. Everyone plays the opener.', 'Go straight to the rules.');
            if (round.rulesStartedAt !== null)
                return reject('SELL_TOO_LATE', 'The sell offer comes before the rules demo.', 'This game plays for the full ten.');
            if (s.sellOffers.some((o) => o.roundId === round.id))
                return { duplicate: true };
            const sb = scoreboard(s);
            const rng = mulberry32(a.seed);
            let team;
            let trailing;
            if (sb.A === sb.B) {
                trailing = 'TIED';
                const first = rng() < 0.5 ? 'A' : 'B';
                team = sellEligible(s, first).length ? first : sellEligible(s, otherTeam(first)).length ? otherTeam(first) : null;
            }
            else {
                trailing = sb.A < sb.B ? 'A' : 'B';
                team = sellEligible(s, trailing).length ? trailing : null;
            }
            const pool = team ? sellEligible(s, team) : [];
            const chosen = pool.length ? pool[Math.floor(rng() * pool.length)] : null;
            s.sellOffers.push({
                id: a.offerId,
                sessionId: s.session.id,
                roundId: round.id,
                roundIndex: round.index,
                seed: a.seed,
                trailing,
                playerId: chosen?.id ?? null,
                teamId: chosen ? team : null,
                status: chosen ? 'LOBBY' : 'NONE_ELIGIBLE',
                openedAt: a.at,
                decidedAt: null,
                bankEventId: null,
                bonusContributionId: null,
                attempt: 0,
            });
            if (chosen)
                startTimer(s, `sell:${a.offerId}`, RULES.sell.lobbyMs, a.at);
            return {};
        }
        case 'SELL_DECIDE': {
            const round = currentRound(s);
            const offer = s.sellOffers.find((o) => o.id === a.offerId);
            if (s.phase !== 'ROUND_INTRO' || !round || !offer || offer.roundId !== round.id)
                return wrongPhase(s, 'The sell decision');
            if (offer.status === 'ACCEPTED' || offer.status === 'REFUSED')
                return { duplicate: true };
            if (offer.status !== 'LOBBY' || !offer.playerId || !offer.teamId)
                return reject('NO_OFFER', 'Nobody holds a sell offer for this game.', 'Go on to the rules.');
            const timer = s.timers[`sell:${offer.id}`];
            if (timer)
                timer.status = 'DONE';
            offer.decidedAt = a.at;
            const who = playerById(s, offer.playerId)?.nickname ?? 'The contestant';
            if (a.decision === 'REFUSE') {
                offer.status = 'REFUSED';
                pushUndo(s, { id: a.actionId, at: a.at, kind: 'SELL_DECISION', offerId: offer.id, label: `${who} refusing the sell` });
                return {};
            }
            const sb = scoreboard(s).rounds[round.index];
            if (sb.awarded !== 0)
                return reject('SELL_TOO_LATE', 'Points are already on the board for this game.', 'This game plays for the full ten.');
            round.sale = {
                offerId: offer.id,
                sellerPlayerId: offer.playerId,
                sellerTeamId: offer.teamId,
                banked: RULES.sell.bank,
                opponentCap: RULES.sell.opponentCap,
            };
            const banked = appendScore(s, {
                id: a.actionId,
                type: 'AWARD',
                round,
                teamId: offer.teamId,
                playerId: offer.playerId,
                pointsDelta: RULES.sell.bank,
                reasonCode: 'SELL_BANK',
                sourceActionId: `sell:${offer.id}:${offer.attempt}`,
                reversesEventId: null,
                note: null,
                at: a.at,
            });
            if (isRejection(banked))
                return banked;
            offer.status = 'ACCEPTED';
            offer.bankEventId = banked.scoreEvent.id;
            if (!round.sittingOut.includes(offer.playerId))
                round.sittingOut.push(offer.playerId);
            pushUndo(s, { id: a.actionId, at: a.at, kind: 'SELL_DECISION', offerId: offer.id, label: `${who} selling the game` });
            return { scoreEvent: banked.scoreEvent };
        }
        case 'ROUND_RULES_BEGIN': {
            const round = currentRound(s);
            if (s.phase !== 'ROUND_INTRO' || !round)
                return wrongPhase(s, 'The rules demo');
            if (round.rulesStartedAt !== null)
                return { duplicate: true };
            if (round.index >= RULES.sell.firstRoundIndex) {
                const offer = s.sellOffers.find((o) => o.roundId === round.id);
                if (!offer)
                    return reject('SELL_FIRST', 'The sell offer has not been made for this game.', 'Make the offer before the rules demo.');
                if (offer.status === 'LOBBY')
                    return reject('SELL_PENDING', 'The sell offer is still open.', 'Record Accept Sell or Win It All first.');
            }
            round.rulesStartedAt = a.at;
            dropUndo(s, ['SELL_DECISION']);
            return {};
        }
        case 'ROUND_PHASE': {
            const round = currentRound(s);
            if (!round || round.status !== 'ACTIVE')
                return wrongPhase(s, 'That step');
            if (a.to === 'ROUND_PLAY' && round.rulesStartedAt === null)
                return reject('RULES_FIRST', 'The rules demo has not played.', 'Play the rules first.');
            if (a.to === 'ROUND_RESULT' && round.play && !round.play.done)
                return reject('GAME_NOT_DONE', 'This game is still being played.', 'Finish the game, or use a manual correction in Host Mode.');
            if (a.to === 'ROUND_RESULT')
                dropUndo(s, ['GAME_STEP']);
            return go(s, a.to) ?? {};
        }
        /* ---------------- playing a game ---------------- */
        case 'GAME_START': {
            const round = currentRound(s);
            if (s.phase !== 'ROUND_PLAY' || !round || round.status !== 'ACTIVE')
                return wrongPhase(s, 'Starting play');
            if (round.play)
                return { duplicate: true };
            if (!engine)
                return reject('NO_ENGINE', 'The games have not loaded.', 'Reload the page.');
            const ctx = playCtx(s, round);
            if (TEAM_IDS.some((t) => !ctx.seats.some((x) => x.teamId === t)))
                return reject('EMPTY_TEAM', 'A team has nobody able to play this game.', 'Check the cast in Host Mode.');
            round.play = engine.start(round.gameType, a.seed >>> 0, ctx);
            return {};
        }
        case 'GAME_STEP': {
            const round = currentRound(s);
            if (s.phase !== 'ROUND_PLAY' || !round || round.status !== 'ACTIVE' || !round.play)
                return wrongPhase(s, 'That move');
            if (!engine)
                return reject('NO_ENGINE', 'The games have not loaded.', 'Reload the page.');
            // A second tap of the same button was made for a step that has already happened.
            if (Number.isInteger(a.n) && a.n < round.play.n)
                return { duplicate: true };
            const out = engine.step(round.play, a.n, a.input, playCtx(s, round));
            if (!out.ok)
                return reject(out.code, out.message, out.recovery);
            const prevPlay = JSON.stringify(round.play);
            round.play = out.play;
            const scoreEventIds = [];
            const contributionIds = [];
            let last;
            for (const [i, w] of out.awards.entries()) {
                const made = appendScore(s, { id: `${a.actionId}:s${i}`, type: 'AWARD', round, teamId: w.teamId, playerId: w.playerId, pointsDelta: w.points, reasonCode: w.reasonCode, sourceActionId: `${round.id}:${a.actionId}:${w.teamId}`, reversesEventId: null, note: null, at: a.at });
                if (isRejection(made))
                    return made;
                scoreEventIds.push(`${a.actionId}:s${i}`);
                last = made.scoreEvent ?? last;
            }
            for (const [i, c] of out.credits.entries()) {
                const made = appendContribution(s, { id: `${a.actionId}:c${i}`, round, playerId: c.playerId, points: c.points, reasonCode: c.reasonCode, sourceActionId: `${round.id}:${a.actionId}:c${i}`, at: a.at });
                if (isRejection(made))
                    return made;
                contributionIds.push(`${a.actionId}:c${i}`);
            }
            pushUndo(s, { id: a.actionId, kind: 'GAME_STEP', label: tidyTyped(a.label ?? 'the last move').slice(0, 60), at: a.at, roundId: round.id, prevPlay, scoreEventIds, contributionIds });
            return last ? { scoreEvent: last } : {};
        }
        /* ---------------- sudden death ---------------- */
        case 'TIEBREAK_OPEN': {
            const sb = scoreboard(s);
            if (s.phase !== 'FINALE' || sb.A !== sb.B)
                return wrongPhase(s, 'Sudden death');
            if (s.tiebreak)
                return { duplicate: true };
            const word = tidyTyped(a.word).toLowerCase();
            if (!word)
                return reject('NO_WORD', 'Sudden death needs a word.', 'Try again.');
            s.tiebreak = { status: 'NOMINATING', word, used: [word], singers: { A: null, B: null }, winner: null, decidedAt: null };
            return {};
        }
        case 'TIEBREAK_NOMINATE': {
            const tb = s.tiebreak;
            if (s.phase !== 'FINALE' || !tb || (tb.status !== 'NOMINATING' && tb.status !== 'READY'))
                return wrongPhase(s, 'Naming a singer');
            const p = playerById(s, a.playerId);
            if (!p || !p.active || p.teamId !== a.teamId)
                return reject('NOT_THEIR_PLAYER', `A team sends one of its own. That contestant is not on ${TEAMS[a.teamId].name}.`, `Tap a ${TEAMS[a.teamId].name} contestant.`);
            tb.singers[a.teamId] = p.id;
            tb.status = tb.singers.A && tb.singers.B ? 'READY' : 'NOMINATING';
            return {};
        }
        case 'TIEBREAK_REVEAL': {
            const tb = s.tiebreak;
            if (s.phase !== 'FINALE' || !tb)
                return wrongPhase(s, 'The sudden-death word');
            if (tb.status === 'LIVE')
                return { duplicate: true };
            if (tb.status !== 'READY')
                return reject('SINGERS_FIRST', 'Each team names one singer first.', 'Tap one contestant on each team.');
            tb.status = 'LIVE';
            return {};
        }
        case 'TIEBREAK_REPLAY': {
            const tb = s.tiebreak;
            if (s.phase !== 'FINALE' || !tb || tb.status !== 'LIVE')
                return wrongPhase(s, 'A new sudden-death word');
            const word = tidyTyped(a.word).toLowerCase();
            if (!word || tb.used.includes(word))
                return reject('WORD_USED', 'That word has already been used tonight.', 'Try again for a new word.');
            tb.word = word;
            tb.used.push(word);
            tb.status = 'READY';
            return {};
        }
        case 'TIEBREAK_DECIDE': {
            const tb = s.tiebreak;
            if (s.phase !== 'FINALE' || !tb)
                return wrongPhase(s, 'Deciding sudden death');
            if (tb.status === 'DECIDED')
                return { duplicate: true };
            if (tb.status !== 'LIVE')
                return reject('WORD_FIRST', 'The word has not been shown.', 'Show the word first.');
            tb.status = 'DECIDED';
            tb.winner = a.winner;
            tb.decidedAt = a.at;
            pushUndo(s, { id: a.actionId, kind: 'TIEBREAK', label: 'the sudden-death ruling', at: a.at });
            return {};
        }
        case 'ROUND_COMPLETE': {
            const round = currentRound(s);
            if (s.phase !== 'ROUND_RESULT' || !round || round.status !== 'ACTIVE')
                return wrongPhase(s, 'Finishing a game');
            round.status = 'COMPLETE';
            round.completedAt = a.at;
            round.resultSummary = tidyTyped(a.summary).slice(0, 160) || null;
            const offer = s.sellOffers.find((o) => o.roundId === round.id);
            if (offer && offer.status === 'REFUSED' && offer.playerId && offer.teamId && !offer.bonusContributionId) {
                const sb = scoreboard(s).rounds[round.index];
                if (sb[offer.teamId] > sb[otherTeam(offer.teamId)]) {
                    const made = appendContribution(s, {
                        id: a.actionId,
                        round,
                        playerId: offer.playerId,
                        points: RULES.sell.refuseBonusMvp,
                        reasonCode: 'SELL_REFUSE_BONUS',
                        sourceActionId: `sell-bonus:${offer.id}`,
                        at: a.at,
                    });
                    if (isRejection(made))
                        return made;
                    offer.bonusContributionId = a.actionId;
                }
            }
            if (round.index >= GAME_COUNT - 1) {
                s.session.status = 'COMPLETE';
                return go(s, 'FINALE') ?? {};
            }
            s.session.currentRoundIndex = round.index + 1;
            s.interlude = { id: a.actionId, afterRoundIndex: round.index, steps: interludeStepsAfter(round.index), index: 0 };
            return go(s, 'INTERLUDE') ?? {};
        }
        case 'NIGHT_END': {
            // The host ends the night early. Points already in the ledger stay exactly as they are; the game on the
            // table and every game not yet played are marked skipped and score nothing more. Undo puts it all back.
            if (s.phase !== 'HUB' && s.phase !== 'ROUND_INTRO' && s.phase !== 'ROUND_PLAY' && s.phase !== 'ROUND_RESULT' && s.phase !== 'INTERLUDE')
                return wrongPhase(s, 'Ending the night');
            const prev = JSON.stringify({
                phase: s.phase,
                status: s.session.status,
                interlude: s.interlude,
                rounds: s.rounds.map((r) => ({ status: r.status, completedAt: r.completedAt, resultSummary: r.resultSummary })),
            });
            for (const r of s.rounds) {
                if (r.status === 'COMPLETE')
                    continue;
                if (r.status === 'ACTIVE') {
                    r.completedAt = a.at;
                    r.resultSummary = 'Ended early by the host';
                }
                r.status = 'SKIPPED';
            }
            s.interlude = null;
            s.session.status = 'COMPLETE';
            const moved = go(s, 'FINALE');
            if (moved)
                return moved;
            pushUndo(s, { id: a.actionId, kind: 'NIGHT_END', label: 'ending the night', at: a.at, prev });
            return {};
        }
        /* ---------------- scoring ---------------- */
        case 'SCORE_AWARD': {
            const round = currentRound(s);
            if ((s.phase !== 'ROUND_PLAY' && s.phase !== 'ROUND_RESULT') || !round || round.status !== 'ACTIVE')
                return reject('NO_LIVE_GAME', 'Points are only awarded while a game is being played.', 'For a correction, use the manual adjustment in Host Mode.');
            if (!Number.isInteger(a.points) || a.points < 1 || a.points > POOL_PER_GAME)
                return reject('BAD_POINTS', `An award is a whole number from 1 to ${POOL_PER_GAME}.`, 'Check the amount.');
            if (a.playerId !== null) {
                const p = playerById(s, a.playerId);
                if (!p || !p.active)
                    return reject('NO_PLAYER', 'That contestant is not active.', 'Pick an active contestant.');
                if (p.teamId !== a.teamId)
                    return reject('TEAM_MISMATCH', `${p.nickname} is not on ${TEAMS[a.teamId].name} right now.`, 'Tap the contestant again.');
                if (round.sittingOut.includes(p.id))
                    return reject('SITTING_OUT', `${p.nickname} sold this game and is sitting out.`, 'Pick a contestant who is playing.');
            }
            return appendScore(s, {
                id: a.actionId,
                type: 'AWARD',
                round,
                teamId: a.teamId,
                playerId: a.playerId,
                pointsDelta: a.points,
                reasonCode: a.reasonCode,
                sourceActionId: a.sourceActionId,
                reversesEventId: null,
                note: null,
                at: a.at,
            });
        }
        case 'MVP_CREDIT': {
            const round = currentRound(s);
            if ((s.phase !== 'ROUND_PLAY' && s.phase !== 'ROUND_RESULT') || !round || round.status !== 'ACTIVE')
                return reject('NO_LIVE_GAME', 'MVP credit is only recorded while a game is being played.', 'Carry on.');
            return appendContribution(s, {
                id: a.actionId,
                round,
                playerId: a.playerId,
                points: a.points,
                reasonCode: a.reasonCode,
                sourceActionId: a.sourceActionId,
                at: a.at,
            });
        }
        case 'SCORE_MANUAL': {
            if (s.draft.status !== 'LOCKED')
                return reject('NO_TEAMS', 'There are no locked teams to score yet.', 'Lock the teams first.');
            const round = s.rounds[a.roundIndex];
            if (!round)
                return reject('NO_ROUND', 'That game does not exist.', 'Pick Game 1 to 6.');
            if (!Number.isInteger(a.pointsDelta) || a.pointsDelta === 0 || Math.abs(a.pointsDelta) > POOL_PER_GAME)
                return reject('BAD_POINTS', `A correction is a whole number from -${POOL_PER_GAME} to ${POOL_PER_GAME}, not zero.`, 'Check the amount.');
            const reason = tidyTyped(a.reason);
            if (reason.length < 3 || reason.length > 80)
                return reject('NO_REASON', 'A correction needs a reason of 3 to 80 characters.', 'Say why in a few words.');
            const made = appendScore(s, {
                id: a.actionId,
                type: 'MANUAL_ADJUSTMENT',
                round,
                teamId: a.teamId,
                playerId: null,
                pointsDelta: a.pointsDelta,
                reasonCode: 'MANUAL',
                sourceActionId: a.sourceActionId,
                reversesEventId: null,
                note: reason,
                at: a.at,
            });
            if (isRejection(made) || made.duplicate)
                return made;
            const sign = a.pointsDelta > 0 ? '+' : '';
            pushUndo(s, { id: a.actionId, at: a.at, kind: 'SCORE', eventId: made.scoreEvent.id, label: `${sign}${a.pointsDelta} for ${TEAMS[a.teamId].name}` });
            return made;
        }
        case 'UNDO': {
            const entry = s.undo[s.undo.length - 1];
            if (!entry)
                return reject('NOTHING_TO_UNDO', 'There is nothing to undo.', 'Carry on.');
            const gone = reject('UNDO_UNAVAILABLE', `It is too late to undo ${entry.label}.`, 'Use a manual correction in Host Mode if a score is wrong.');
            switch (entry.kind) {
                case 'SCORE': {
                    const r = reverseScore(s, entry.eventId, a);
                    if (isRejection(r))
                        return r;
                    s.undo.pop();
                    return r;
                }
                case 'LINEUP_ADD': {
                    if (s.phase !== 'PLAYER_SETUP' && s.phase !== 'READY_CHECK')
                        return gone;
                    s.players = s.players.filter((p) => p.id !== entry.playerId);
                    s.draft.constraints = s.draft.constraints.filter((c) => c.a !== entry.playerId && c.b !== entry.playerId);
                    renumber(s);
                    s.undo.pop();
                    return {};
                }
                case 'DRAFT_EDIT': {
                    if (s.phase !== 'TEAM_DRAFT' || s.draft.status === 'LOCKED' || s.draft.status === 'PENDING')
                        return gone;
                    for (const p of s.players)
                        p.teamId = entry.prev[p.id] ?? null;
                    s.draft.revealOrder = entry.prevOrder;
                    s.draft.seed = entry.prevSeed;
                    s.draft.rerolls = entry.prevRerolls;
                    s.draft.status = 'REVEALED';
                    s.undo.pop();
                    return {};
                }
                case 'TEAMS_LOCK': {
                    if (s.phase !== 'HUB' || s.rounds[0]?.status !== 'PENDING')
                        return gone;
                    s.draft.status = 'REVEALED';
                    s.draft.lockedAt = null;
                    s.session.status = 'SETUP';
                    s.undo.pop();
                    return go(s, 'TEAM_DRAFT') ?? {};
                }
                case 'GAME_STEP': {
                    const round = s.rounds.find((r) => r.id === entry.roundId);
                    if (s.phase !== 'ROUND_PLAY' || !round || round !== currentRound(s) || !round.play)
                        return gone;
                    let result = {};
                    for (const [i, id] of entry.scoreEventIds.entries()) {
                        const target = s.scoreEvents.find((e) => e.id === id);
                        if (!target || s.scoreEvents.some((e) => e.reversesEventId === id))
                            continue;
                        const r = appendScore(s, { id: `${a.actionId}:u${i}`, type: 'REVERSAL', round, teamId: target.teamId, playerId: target.playerId, pointsDelta: -target.pointsDelta, reasonCode: 'UNDO', sourceActionId: `undo:${id}`, reversesEventId: id, note: null, at: a.at });
                        if (isRejection(r))
                            return r;
                        result = r;
                    }
                    // MVP credit is removed with a matching negative entry, so that ledger too only ever grows.
                    for (const [i, id] of entry.contributionIds.entries()) {
                        const target = s.contributionEvents.find((e) => e.id === id);
                        if (!target || s.contributionEvents.some((e) => e.reversesEventId === id))
                            continue;
                        s.contributionEvents.push({ ...target, id: `${a.actionId}:uc${i}`, points: -target.points, reasonCode: 'UNDO', sourceActionId: `undo:${id}`, reversesEventId: id, createdAt: a.at });
                    }
                    round.play = JSON.parse(entry.prevPlay);
                    s.undo.pop();
                    return result;
                }
                case 'NIGHT_END': {
                    if (s.phase !== 'FINALE' || s.tiebreak)
                        return gone;
                    const prev = JSON.parse(entry.prev);
                    s.phase = prev.phase;
                    s.session.status = prev.status;
                    s.interlude = prev.interlude;
                    s.rounds.forEach((r, i) => {
                        const was = prev.rounds[i];
                        if (was)
                            Object.assign(r, was);
                    });
                    s.undo.pop();
                    return {};
                }
                case 'TIEBREAK': {
                    const tb = s.tiebreak;
                    if (s.phase !== 'FINALE' || !tb || tb.status !== 'DECIDED')
                        return gone;
                    tb.status = 'LIVE';
                    tb.winner = null;
                    tb.decidedAt = null;
                    s.undo.pop();
                    return {};
                }
                case 'SELL_DECISION': {
                    const round = currentRound(s);
                    const offer = s.sellOffers.find((o) => o.id === entry.offerId);
                    if (s.phase !== 'ROUND_INTRO' || !round || !offer || round.rulesStartedAt !== null)
                        return gone;
                    let result = {};
                    if (offer.status === 'ACCEPTED' && offer.bankEventId) {
                        const r = reverseScore(s, offer.bankEventId, a);
                        if (isRejection(r))
                            return r;
                        result = r;
                        round.sale = null;
                        round.sittingOut = round.sittingOut.filter((id) => id !== offer.playerId);
                    }
                    // The lobby clock is spent. The decision is open again and waits for the host.
                    offer.status = 'LOBBY';
                    offer.decidedAt = null;
                    offer.bankEventId = null;
                    offer.attempt += 1;
                    const timer = s.timers[`sell:${offer.id}`];
                    if (timer)
                        timer.status = 'EXPIRED';
                    s.undo.pop();
                    return result;
                }
                case 'SWAP': {
                    const w = openWindow(s);
                    const ev = s.swapEvents.find((e) => e.id === entry.swapEventId);
                    if (s.phase !== 'INTERLUDE' || !w || !ev || w.swapEventId !== ev.id)
                        return gone;
                    for (const m of ev.moves) {
                        const p = playerById(s, m.playerId);
                        if (p)
                            p.teamId = m.from;
                    }
                    ev.revertedAt = a.at;
                    w.status = 'HUDDLE';
                    w.swapEventId = null;
                    w.resolvedAt = null;
                    w.nominations = { A: null, B: null };
                    s.undo.pop();
                    return {};
                }
            }
            return gone;
        }
        /* ---------------- between games: leaderboard, then the swap after Games 2 and 4 ---------------- */
        case 'LEADERBOARD_REVEALED': {
            if (s.phase !== 'INTERLUDE' || !s.interlude)
                return wrongPhase(s, 'The leaderboard');
            if (s.leaderboardReveals.some((r) => r.afterRoundIndex === s.interlude.afterRoundIndex))
                return { duplicate: true };
            s.leaderboardReveals.push({ id: a.revealId, afterRoundIndex: s.interlude.afterRoundIndex, at: a.at });
            return {};
        }
        case 'SWAP_OPEN': {
            const it = s.interlude;
            if (s.phase !== 'INTERLUDE' || !it || it.steps[it.index] !== 'SWAP')
                return wrongPhase(s, 'The swap');
            if (openWindow(s))
                return { duplicate: true };
            const short = TEAM_IDS.filter((t) => swapEligible(s, t).length === 0);
            const w = {
                id: a.windowId,
                afterRoundIndex: it.afterRoundIndex,
                status: short.length ? 'SKIPPED' : 'HUDDLE',
                seed: a.seed,
                openedAt: a.at,
                nominations: { A: null, B: null },
                swapEventId: null,
                resolvedAt: short.length ? a.at : null,
                skipReason: short.length ? `${short.map((t) => TEAMS[t].name).join(' and ')} has nobody left who has not already swapped` : null,
            };
            s.swapWindows.push(w);
            if (!short.length)
                startTimer(s, `swap:${w.id}`, RULES.swap.huddleMs, a.at);
            return {};
        }
        case 'SWAP_NOMINATE':
        case 'SWAP_RANDOM': {
            const w = openWindow(s);
            if (s.phase !== 'INTERLUDE' || !w || w.status !== 'HUDDLE')
                return wrongPhase(s, 'A swap nomination');
            if (a.type === 'SWAP_RANDOM') {
                const pick = randomNominee(s, w, a.teamId);
                if (!pick)
                    return reject('NO_ELIGIBLE', `${TEAMS[a.teamId].name} has nobody eligible.`, 'Skip this swap.');
                w.nominations[a.teamId] = { playerId: pick.id, method: 'RANDOM' };
                return {};
            }
            const p = playerById(s, a.playerId);
            if (!p || !p.active || p.teamId !== a.teamId)
                return reject('NOT_THEIR_PLAYER', `A team nominates one of its own. That contestant is not on ${TEAMS[a.teamId].name}.`, `Tap a ${TEAMS[a.teamId].name} contestant.`);
            if (swappedPlayerIds(s).has(p.id))
                return reject('REPEAT_VICTIM', `${p.nickname} has already swapped once and cannot be sent again.`, 'Nominate someone who has not swapped.');
            w.nominations[a.teamId] = { playerId: p.id, method: 'NOMINATED' };
            return {};
        }
        case 'SWAP_CONFIRM': {
            const w = openWindow(s);
            if (s.phase !== 'INTERLUDE' || !w)
                return wrongPhase(s, 'The swap');
            if (w.status === 'RESOLVED')
                return { duplicate: true };
            if (w.status !== 'HUDDLE')
                return wrongPhase(s, 'The swap');
            const na = w.nominations.A;
            const nb = w.nominations.B;
            if (!na || !nb)
                return reject('NOMINATIONS_MISSING', 'Both teams need a nominee.', 'Tap each team’s nominee, or let the app pick.');
            const pa = playerById(s, na.playerId);
            const pb = playerById(s, nb.playerId);
            if (!pa || !pb || pa.teamId !== 'A' || pb.teamId !== 'B')
                return reject('STALE_NOMINATION', 'A nominee has changed sides.', 'Nominate again.');
            pa.teamId = 'B';
            pb.teamId = 'A';
            const ev = {
                id: a.actionId,
                sessionId: s.session.id,
                windowId: w.id,
                afterRoundIndex: w.afterRoundIndex,
                moves: [
                    { playerId: pa.id, from: 'A', to: 'B', method: na.method },
                    { playerId: pb.id, from: 'B', to: 'A', method: nb.method },
                ],
                createdAt: a.at,
                revertedAt: null,
            };
            s.swapEvents.push(ev);
            w.status = 'RESOLVED';
            w.swapEventId = ev.id;
            w.resolvedAt = a.at;
            const timer = s.timers[`swap:${w.id}`];
            if (timer)
                timer.status = 'DONE';
            pushUndo(s, { id: a.actionId, at: a.at, kind: 'SWAP', swapEventId: ev.id, label: `swapping ${pa.nickname} and ${pb.nickname}` });
            return {};
        }
        case 'INTERLUDE_NEXT': {
            const it = s.interlude;
            if (s.phase !== 'INTERLUDE' || !it)
                return wrongPhase(s, 'Moving on');
            if (it.steps[it.index] === 'SWAP') {
                const w = openWindow(s);
                if (!w || w.status === 'HUDDLE')
                    return reject('SWAP_PENDING', 'The swap has not been settled.', 'Confirm both nominees first.');
                dropUndo(s, ['SWAP']);
            }
            it.index += 1;
            if (it.index < it.steps.length)
                return {};
            s.interlude = null;
            return go(s, 'HUB') ?? {};
        }
        /* ---------------- timers, pause, recovery ---------------- */
        case 'TIMER_START': {
            if (!(a.durationMs > 0))
                return reject('BAD_TIMER', 'A timer needs a positive length.', 'Report this.');
            if (s.timers[a.id] && s.timers[a.id].status !== 'DONE')
                return { duplicate: true };
            startTimer(s, a.id, a.durationMs, a.at);
            return {};
        }
        case 'TIMER_EXPIRE': {
            const t = s.timers[a.id];
            if (!t)
                return { duplicate: true };
            if (t.status === 'EXPIRED' || t.status === 'DONE')
                return { duplicate: true };
            if (t.status !== 'RUNNING')
                return reject('TIMER_NOT_RUNNING', 'That clock is paused.', 'Resume first.');
            if (a.at < (t.deadlineEpochMs ?? 0) - 30)
                return reject('TIMER_NOT_DUE', 'That clock still has time on it.', 'Wait for it.');
            t.status = 'EXPIRED';
            t.deadlineEpochMs = null;
            if (a.id.startsWith('swap:')) {
                // "Tie or no decision: the app picks at random from that team."
                const w = openWindow(s);
                if (w && w.status === 'HUDDLE') {
                    for (const team of TEAM_IDS) {
                        if (w.nominations[team])
                            continue;
                        const pick = randomNominee(s, w, team);
                        if (pick)
                            w.nominations[team] = { playerId: pick.id, method: 'RANDOM' };
                    }
                }
            }
            return {};
        }
        case 'TIMER_ACK': {
            // A clock that ran out while the app was closed never fires on its own. The host acknowledges it.
            const t = s.timers[a.id];
            if (!t || t.status !== 'EXPIRED_WHILE_CLOSED')
                return { duplicate: true };
            t.status = 'EXPIRED';
            return {};
        }
        case 'TIMER_CLEAR': {
            delete s.timers[a.id];
            return {};
        }
        case 'PAUSE': {
            if (s.pause)
                return { duplicate: true };
            s.pause = { reason: a.reason, at: a.at };
            pauseTimers(s, a.at);
            return {};
        }
        case 'RESUME': {
            if (!s.pause)
                return { duplicate: true };
            s.pause = null;
            resumeTimers(s, a.at);
            return {};
        }
        case 'UI_BEAT': {
            s.uiRecovery = { segment: a.segment, beat: Math.max(0, Math.floor(a.beat)) };
            return {};
        }
        case 'RESET': {
            Object.assign(s, createInitialState(a.fresh, a.at));
            return {};
        }
    }
}
const QUIET_ACTIONS = new Set(['UI_BEAT', 'TIMER_EXPIRE', 'PAUSE', 'RESUME']);
const APPLIED_MAX = 64;
/**
 * The reducer. Pure: same state and action in, same result out. Ids, clock
 * readings and random seeds arrive inside the action, never from here.
 */
export function reduce(state, action) {
    if (state.appliedActionIds.includes(action.actionId))
        return { ok: true, state, duplicate: true, scoreEvent: null };
    const s = clone(state);
    // The switch in apply() covers every action the app can build. Anything else (a damaged save, a stray message)
    // must be refused like any other bad request, not thrown.
    const r = apply(s, action);
    if (r === undefined)
        return { ok: false, state, error: reject('UNKNOWN_ACTION', 'That is not something the show knows how to do.', 'Nothing was changed.') };
    if (isRejection(r))
        return { ok: false, state, error: r };
    if (r.duplicate)
        return { ok: true, state, duplicate: true, scoreEvent: r.scoreEvent ?? null };
    if (!QUIET_ACTIONS.has(action.type) && action.type !== 'RESET') {
        s.appliedActionIds.push(action.actionId);
        if (s.appliedActionIds.length > APPLIED_MAX)
            s.appliedActionIds.splice(0, s.appliedActionIds.length - APPLIED_MAX);
    }
    s.session.updatedAt = action.at;
    const broken = ledgerViolations(s);
    if (broken.length)
        return {
            ok: false,
            state,
            error: reject('LEDGER_INVARIANT', `The score ledger refused that change: ${broken[0]}.`, 'Nothing was changed. Export the state from Host Mode and send it to the developer.'),
        };
    return { ok: true, state: s, duplicate: false, scoreEvent: r.scoreEvent ?? null };
}
/** What the Undo button will reverse, or null when there is nothing. */
export const undoLabel = (s) => s.undo[s.undo.length - 1]?.label ?? null;
/* --------------------------------------------------------------------------
   Refresh recovery. The show always comes back paused.
   -------------------------------------------------------------------------- */
export function recover(loaded, now) {
    const s = clone(loaded);
    for (const t of Object.values(s.timers)) {
        if (t.status !== 'RUNNING')
            continue;
        const left = (t.deadlineEpochMs ?? now) - now;
        if (left <= 0) {
            // It ran out while the app was closed. Nothing fires. The host decides.
            t.status = 'EXPIRED_WHILE_CLOSED';
            t.deadlineEpochMs = null;
            t.remainingMsWhenPaused = 0;
        }
        else {
            t.status = 'PAUSED';
            t.remainingMsWhenPaused = left;
            t.deadlineEpochMs = null;
        }
    }
    s.pause = s.phase === 'START' ? null : { reason: 'RECOVERED', at: now };
    return s;
}
/** One pure function per schema version, keyed by the version it upgrades FROM. */
export const MIGRATIONS = {
    // 1 -> 2 (Milestone 2): each round can hold a game in play, and the night can hold a sudden-death tiebreak.
    1: (v) => ({
        ...v,
        schemaVersion: 2,
        tiebreak: null,
        rounds: Array.isArray(v['rounds']) ? v['rounds'].map((r) => ({ ...r, play: r['play'] ?? null })) : v['rounds'],
    }),
    // 2 -> 3 (nine games): a save from the six-game show. If no game had started, the lineup, the teams and the
    // settings carry over and the night is rebuilt with nine games. A night that was already under way cannot be
    // continued under different games, so its rounds are left alone and validation sets the save aside.
    2: (v) => {
        const rounds = Array.isArray(v['rounds']) ? v['rounds'] : [];
        const untouched = rounds.length > 0 && rounds.every((r) => r['status'] === 'PENDING' && (r['play'] ?? null) === null);
        if (!untouched)
            return { ...v, schemaVersion: 3 };
        const session = v['session'];
        return {
            ...v,
            schemaVersion: 3,
            rounds: GAME_ORDER.map((gameType, index) => ({
                ...rounds[0],
                id: typeof rounds[index]?.['id'] === 'string' ? rounds[index]['id'] : `${String(session?.['id'] ?? 'night')}-game-${index + 1}`,
                index,
                gameType,
            })),
        };
    },
};
export function migrate(raw, table = MIGRATIONS, target = SCHEMA_VERSION) {
    let v = raw;
    let guard = 0;
    while (typeof v['schemaVersion'] === 'number' && v['schemaVersion'] < target) {
        const from = v['schemaVersion'];
        const step = table[from];
        if (!step)
            return { ok: false, error: `no migration from schema ${from}` };
        v = step(v);
        if (++guard > 50)
            return { ok: false, error: 'migration loop' };
    }
    if (v['schemaVersion'] !== target)
        return { ok: false, error: `saved by a newer or unknown schema (${String(v['schemaVersion'])})` };
    return { ok: true, value: v };
}
const isObj = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
export function validateState(x) {
    const errors = [];
    if (!isObj(x))
        return { ok: false, errors: ['not an object'] };
    const need = (cond, msg) => {
        if (!cond)
            errors.push(msg);
    };
    need(x['schemaVersion'] === SCHEMA_VERSION, 'schemaVersion');
    need(typeof x['savedAt'] === 'number', 'savedAt');
    need(PHASES.includes(x['phase']), 'phase');
    const session = x['session'];
    need(isObj(session) && typeof session['id'] === 'string' && Number.isInteger(session['currentRoundIndex']) && Number.isInteger(session['revision']), 'session');
    for (const key of ['roster', 'players', 'rounds', 'scoreEvents', 'contributionEvents', 'swapWindows', 'swapEvents', 'sellOffers', 'leaderboardReveals', 'undo', 'appliedActionIds'])
        need(Array.isArray(x[key]), key);
    for (const key of ['setup', 'ready', 'coldOpen', 'draft', 'decks', 'secrets', 'timers', 'uiRecovery'])
        need(isObj(x[key]), key);
    need(x['interlude'] === null || isObj(x['interlude']), 'interlude');
    need(x['pause'] === null || isObj(x['pause']), 'pause');
    need(x['tiebreak'] === null || isObj(x['tiebreak']), 'tiebreak');
    if (errors.length)
        return { ok: false, errors };
    const s = x;
    need(s.rounds.length === GAME_COUNT && s.rounds.every((r, i) => isObj(r) && r.index === i && r.gameType === GAME_ORDER[i] && typeof r.id === 'string' && Array.isArray(r.sittingOut) && (r.play === null || (isObj(r.play) && typeof r.play.kind === 'string' && Number.isInteger(r.play.n)))), 'rounds shape');
    need(s.session.currentRoundIndex >= 0 && s.session.currentRoundIndex <= GAME_COUNT, 'currentRoundIndex');
    need(s.players.every((p) => isObj(p) && typeof p.id === 'string' && typeof p.rosterId === 'string' && typeof p.nickname === 'string' && (p.teamId === null || p.teamId === 'A' || p.teamId === 'B') && Number.isInteger(p.number)), 'players shape');
    need(new Set(s.players.map((p) => p.id)).size === s.players.length, 'duplicate player id');
    need(s.scoreEvents.every((e) => isObj(e) && typeof e.id === 'string' && typeof e.sourceActionId === 'string' && (e.teamId === 'A' || e.teamId === 'B') && typeof e.pointsDelta === 'number'), 'scoreEvents shape');
    need(Object.values(s.timers).every((t) => isObj(t) && typeof t.id === 'string' && typeof t.durationMs === 'number'), 'timers shape');
    need(['PENDING', 'GENERATED', 'REVEALED', 'LOCKED'].includes(s.draft.status) && Array.isArray(s.draft.constraints), 'draft shape');
    if (errors.length)
        return { ok: false, errors };
    const ledger = ledgerViolations(s);
    if (ledger.length)
        return { ok: false, errors: ledger.map((v) => `ledger: ${v}`) };
    return { ok: true, state: s };
}
function parseSaved(raw) {
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        return { ok: false, errors: ['not JSON'] };
    }
    if (!isObj(parsed))
        return { ok: false, errors: ['not an object'] };
    const moved = migrate(parsed);
    if (!moved.ok)
        return { ok: false, errors: [moved.error] };
    const valid = validateState(moved.value);
    if (valid.ok)
        refreshRosterNames(valid.state);
    return valid;
}
/**
 * Load, validate, and never silently discard. A corrupt save is moved to a
 * timestamped quarantine key, then the backup is tried.
 */
export function loadState(storage, now) {
    let raw;
    try {
        raw = storage.getItem(KEYS.state);
    }
    catch {
        return { kind: 'FRESH' };
    }
    if (raw === null)
        return { kind: 'FRESH' };
    const primary = parseSaved(raw);
    if (primary.ok)
        return { kind: 'RESTORED', state: primary.state, from: 'PRIMARY', quarantinedKey: null };
    let quarantinedKey = `${KEYS.quarantine}${now}`;
    try {
        storage.setItem(quarantinedKey, raw);
        storage.removeItem(KEYS.state);
    }
    catch {
        quarantinedKey = null;
    }
    let backupRaw = null;
    try {
        backupRaw = storage.getItem(KEYS.backup);
    }
    catch {
        backupRaw = null;
    }
    if (backupRaw !== null) {
        const backup = parseSaved(backupRaw);
        if (backup.ok)
            return { kind: 'RESTORED', state: backup.state, from: 'BACKUP', quarantinedKey };
    }
    return { kind: 'CORRUPT', quarantinedKey, errors: primary.errors };
}
/** Write-through save. The previous good save becomes the backup before the new one lands. */
export function saveState(storage, state, now, writerId) {
    state.session.revision += 1;
    state.savedAt = now;
    state.writerId = writerId;
    try {
        const previous = storage.getItem(KEYS.state);
        if (previous !== null && previous.charCodeAt(0) === 123 /* { */)
            storage.setItem(KEYS.backup, previous);
        storage.setItem(KEYS.state, JSON.stringify(state));
        return { ok: true, revision: state.session.revision };
    }
    catch (e) {
        const name = e?.name ?? '';
        return { ok: false, error: /quota/i.test(name) ? 'QUOTA' : 'UNAVAILABLE' };
    }
}
/** True when another tab has written this session more recently than we have. */
export function isForeignNewer(newRaw, ourWriterId, ourRevision, ourSessionId) {
    if (!newRaw)
        return false;
    try {
        const v = JSON.parse(newRaw);
        if (v.writerId === ourWriterId)
            return false;
        if (v.session?.id !== ourSessionId)
            return true;
        return typeof v.session?.revision === 'number' && v.session.revision >= ourRevision;
    }
    catch {
        return false;
    }
}
const SNAPSHOT_MAX = 10;
export function listSnapshots(storage) {
    try {
        const v = JSON.parse(storage.getItem(KEYS.snapshots) ?? '[]');
        return Array.isArray(v) ? v : [];
    }
    catch {
        return [];
    }
}
/** Taken before anything destructive. The last ten are kept. */
export function pushSnapshot(storage, label, state, now, id = uuid()) {
    const all = listSnapshots(storage);
    all.push({ id, label, at: now, raw: JSON.stringify(state) });
    try {
        storage.setItem(KEYS.snapshots, JSON.stringify(all.slice(-SNAPSHOT_MAX)));
        return true;
    }
    catch {
        return false;
    }
}
export function readSnapshot(storage, id) {
    const snap = listSnapshots(storage).find((x) => x.id === id);
    if (!snap)
        return null;
    const parsed = parseSaved(snap.raw);
    return parsed.ok ? parsed.state : null;
}
const DESTRUCTIVE = new Set(['DRAFT_REROLL', 'RESET']);
export function createStore(opts) {
    let state = opts.initial;
    const listeners = new Set();
    const store = {
        writerId: opts.writerId ?? uuid(),
        lastSaveError: null,
        getState: () => state,
        saveNow() {
            if (!opts.storage)
                return null;
            const r = saveState(opts.storage, state, opts.now(), store.writerId);
            store.lastSaveError = r.ok ? null : r.error;
            return r;
        },
        dispatch(input) {
            const action = { ...input, actionId: input.actionId ?? uuid(), at: input.at ?? opts.now() };
            if (opts.storage && DESTRUCTIVE.has(action.type) && state.phase !== 'START')
                pushSnapshot(opts.storage, action.type === 'RESET' ? 'Before Start Over' : 'Before re-rolling the teams', state, action.at);
            const result = reduce(state, action);
            if (result.ok && !result.duplicate) {
                state = result.state;
                store.saveNow();
                for (const fn of [...listeners])
                    fn(state, action);
            }
            return result;
        },
        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        replace(next) {
            state = next;
            store.saveNow();
        },
    };
    return store;
}
export const DEFAULT_SETTINGS = {
    voiceURI: null,
    rate: 0.97,
    pitch: 1,
    voiceOn: true,
    sfxOn: true,
    musicOn: true,
    muted: false,
    reduceMotion: null,
    dimStage: false,
    voiceSource: 'AUTO',
    pronunciations: {},
    renderStyle: DEFAULT_RENDER_STYLE,
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export function clampSettings(x) {
    const s = { ...DEFAULT_SETTINGS, ...x };
    const says = {};
    if (isObj(s.pronunciations))
        for (const [k, v] of Object.entries(s.pronunciations))
            if (typeof v === 'string' && tidyTyped(v))
                says[k] = tidyTyped(v).slice(0, 40);
    return {
        voiceURI: typeof s.voiceURI === 'string' ? s.voiceURI : null,
        rate: clamp(Number(s.rate) || DEFAULT_SETTINGS.rate, 0.85, 1.1),
        pitch: clamp(Number(s.pitch) || DEFAULT_SETTINGS.pitch, 0.9, 1.05),
        voiceOn: s.voiceOn !== false,
        sfxOn: s.sfxOn !== false,
        musicOn: s.musicOn !== false,
        muted: s.muted === true,
        reduceMotion: s.reduceMotion === true ? true : s.reduceMotion === false ? false : null,
        dimStage: s.dimStage === true,
        voiceSource: s.voiceSource === 'DEVICE' ? 'DEVICE' : 'AUTO',
        pronunciations: says,
        renderStyle: s.renderStyle === 'PIXEL' ? 'PIXEL' : DEFAULT_RENDER_STYLE,
    };
}
export function loadSettings(storage) {
    if (!storage)
        return { ...DEFAULT_SETTINGS };
    try {
        const raw = storage.getItem(KEYS.settings);
        return clampSettings(raw ? JSON.parse(raw) : {});
    }
    catch {
        return { ...DEFAULT_SETTINGS };
    }
}
export function saveSettings(storage, settings) {
    if (!storage)
        return false;
    try {
        storage.setItem(KEYS.settings, JSON.stringify(settings));
        return true;
    }
    catch {
        return false;
    }
}
/* --------------------------------------------------------------------------
   IndexedDB: renders loaded onto this phone only. Nothing here is ever
   uploaded or committed. Database christmas-game-night, store assets.
   -------------------------------------------------------------------------- */
function openAssets() {
    return new Promise((resolve, reject) => {
        const idb = globalThis.indexedDB;
        if (!idb) {
            reject(new Error('IndexedDB is not available'));
            return;
        }
        const req = idb.open(IDB.name, 1);
        req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains(IDB.store))
                req.result.createObjectStore(IDB.store);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
        req.onblocked = () => reject(new Error('IndexedDB is blocked by another tab'));
    });
}
function assetTx(mode, run) {
    return openAssets().then((db) => new Promise((resolve, reject) => {
        const tx = db.transaction(IDB.store, mode);
        const req = run(tx.objectStore(IDB.store));
        tx.oncomplete = () => {
            db.close();
            resolve(req.result);
        };
        tx.onabort = tx.onerror = () => {
            db.close();
            reject(tx.error ?? new Error('IndexedDB transaction failed'));
        };
    }));
}
export const putAsset = (assetId, blob) => assetTx('readwrite', (st) => st.put(blob, assetId));
export const getAsset = (assetId) => assetTx('readonly', (st) => st.get(assetId));
export const listAssetIds = () => assetTx('readonly', (st) => st.getAllKeys());
export const deleteAsset = (assetId) => assetTx('readwrite', (st) => st.delete(assetId));
export const clearAssets = () => assetTx('readwrite', (st) => st.clear());
export function selfTest() {
    const rows = [];
    const check = (name, fn) => {
        try {
            const r = fn();
            rows.push({ name, pass: r === true, detail: r === true ? 'ok' : r });
        }
        catch (e) {
            rows.push({ name, pass: false, detail: `threw: ${e.message}` });
        }
    };
    let clock = 1_000_000;
    let n = 0;
    const run = (s, body) => reduce(s, { ...body, actionId: `st-${++n}`, at: (clock += 10) });
    const must = (s, body) => {
        const r = run(s, body);
        if (!r.ok)
            throw new Error(`${body.type} rejected: ${r.error.code}`);
        return r.state;
    };
    const lockedNight = (count) => {
        let s = createInitialState({ sessionId: 'st-session', roundIds: GAME_ORDER.map((_, i) => `st-round-${i}`) }, clock);
        s = must(s, { type: 'START_SHOW' });
        for (const r of ROSTER.slice(0, count)) {
            s = must(s, { type: 'ENTRY_SUBMIT', name: r.fullName, playerId: `st-p-${r.id}` });
            s = must(s, { type: 'ENTRY_CONFIRM', nickname: suggestNickname(r) });
        }
        s = must(s, { type: 'LINEUP_COMPLETE', nonce: 'ABC123' });
        s = must(s, { type: 'HOST_READY', nonce: 'ABC123', method: 'MANUAL' });
        s = must(s, { type: 'COLD_STEP', to: 'INTRO' });
        s = must(s, { type: 'COLD_STEP', to: 'DONE' });
        s = must(s, { type: 'DRAFT_ENTER' });
        s = must(s, { type: 'DRAFT_GENERATE', seed: 20261219 });
        s = must(s, { type: 'DRAFT_REVEALED' });
        return must(s, { type: 'TEAMS_LOCK' });
    };
    const playTo = (s) => {
        let x = must(s, { type: 'ROUND_BEGIN' });
        if (currentRound(x).index >= RULES.sell.firstRoundIndex) {
            x = must(x, { type: 'SELL_OPEN', offerId: `st-offer-${currentRound(x).index}`, seed: 7 + currentRound(x).index });
            const offer = x.sellOffers[x.sellOffers.length - 1];
            if (offer.status === 'LOBBY')
                x = must(x, { type: 'SELL_DECIDE', offerId: offer.id, decision: 'REFUSE' });
        }
        x = must(x, { type: 'ROUND_RULES_BEGIN' });
        return must(x, { type: 'ROUND_PHASE', to: 'ROUND_PLAY' });
    };
    check('Roster: full name, nickname and a one-letter typo all find Kevin Duy', () => {
        for (const typed of ['Kevin Duy', '  kevin   DUY ', 'Kev', 'kevin', 'Kevin Dyu']) {
            const m = matchRoster(typed, ROSTER);
            if (m.kind !== 'MATCH' || m.rosterId !== 'kevin-duy')
                return `"${typed}" did not match`;
        }
        return true;
    });
    check('Roster: Arwen is listed, found and shown under one name, whatever is typed after it', () => {
        const entry = ROSTER.find((r) => r.id === 'arwen-finn');
        if (!entry || entry.fullName !== 'Arwen' || !oneName(entry) || suggestNickname(entry) !== 'Arwen')
            return 'the roster does not list her as Arwen';
        for (const typed of ['Arwen', ' arwen ', 'ARWEN', `Arwen ${displayCase(entry.id.split('-')[1])}`, 'Arwen Anything']) {
            const m = matchRoster(typed, ROSTER);
            if (m.kind !== 'MATCH' || m.rosterId !== entry.id)
                return `"${typed}" did not find Arwen`;
        }
        return matchRoster('Kevin Anything', ROSTER).kind === 'MISMATCH' ? true : 'extra words were ignored for someone with two names';
    });
    check('Roster: a stranger and an ambiguous typo are both turned away', () => {
        if (matchRoster('Bob Smith', ROSTER).kind !== 'MISMATCH')
            return 'Bob Smith matched';
        const amb = matchRoster('Kadn Duy', ROSTER);
        return amb.kind === 'MISMATCH' && amb.reason === 'AMBIGUOUS' ? true : 'Kadn Duy should be ambiguous';
    });
    check('Entry: the same person cannot join twice', () => {
        let s = createInitialState({ sessionId: 'x', roundIds: GAME_ORDER.map((_, i) => `r${i}`) }, clock);
        s = must(s, { type: 'START_SHOW' });
        s = must(s, { type: 'ENTRY_SUBMIT', name: 'Kevin Duy', playerId: 'p1' });
        s = must(s, { type: 'ENTRY_CONFIRM', nickname: 'Kev' });
        s = must(s, { type: 'ENTRY_SUBMIT', name: 'kev', playerId: 'p2' });
        return s.setup.pending?.kind === 'ALREADY_IN' && s.players.length === 1 ? true : 'duplicate got in';
    });
    check('Draft: balanced, repeatable from its seed, pairs honoured', () => {
        // Five is the smallest lineup these two pairs can be balanced in.
        for (let size = 5; size <= MAX_PLAYERS; size++) {
            const ids = Array.from({ length: size }, (_, i) => `p${i}`);
            const cons = [
                { id: 'c1', kind: 'TOGETHER', a: 'p0', b: 'p1' },
                { id: 'c2', kind: 'APART', a: 'p2', b: 'p3' },
            ];
            const one = solveDraft(ids, cons, mulberry32(42 + size));
            const two = solveDraft(ids, cons, mulberry32(42 + size));
            if (!one.ok || !two.ok)
                return `size ${size} failed`;
            if (JSON.stringify(one) !== JSON.stringify(two))
                return `size ${size} not repeatable`;
            const a = ids.filter((id) => one.assignment[id] === 'A').length;
            if (Math.abs(a - (size - a)) > 1)
                return `size ${size} unbalanced`;
            if (brokenConstraints(one.assignment, cons).length)
                return `size ${size} broke a pair`;
        }
        return true;
    });
    check('Draft: contradictory pairs are reported, not guessed', () => {
        const r = solveDraft(['a', 'b', 'c', 'd'], [
            { id: '1', kind: 'TOGETHER', a: 'a', b: 'b' },
            { id: '2', kind: 'APART', a: 'a', b: 'b' },
        ], mulberry32(1));
        return !r.ok && r.code === 'CONTRADICTION' ? true : 'no contradiction reported';
    });
    check('Draft: a refresh cannot re-roll teams', () => {
        const s = lockedNight(8);
        const before = JSON.stringify(s.players.map((p) => p.teamId));
        const again = run({ ...s, phase: 'TEAM_DRAFT' }, { type: 'DRAFT_GENERATE', seed: 999 });
        return again.ok && again.duplicate && JSON.stringify(again.state.players.map((p) => p.teamId)) === before ? true : 'teams changed';
    });
    check('Ledger: a double tap awards once', () => {
        let s = playTo(lockedNight(8));
        const award = { type: 'SCORE_AWARD', sourceActionId: 'grab-1', teamId: 'A', playerId: null, points: 2, reasonCode: 'SANTA_GRAB' };
        s = must(s, award);
        const second = run(s, award);
        if (!second.ok || !second.duplicate)
            return 'second tap was not swallowed';
        return scoreboard(second.state).A === 2 && second.state.scoreEvents.length === 1 ? true : 'awarded twice';
    });
    check('Ledger: a game can never pay out more than ten', () => {
        let s = playTo(lockedNight(8));
        for (let i = 0; i < 5; i++)
            s = must(s, { type: 'SCORE_AWARD', sourceActionId: `g${i}`, teamId: i % 2 ? 'B' : 'A', playerId: null, points: 2, reasonCode: 'SANTA_GRAB' });
        const over = run(s, { type: 'SCORE_AWARD', sourceActionId: 'g5', teamId: 'A', playerId: null, points: 1, reasonCode: 'SANTA_GRAB' });
        return !over.ok && over.error.code === 'POOL_EXCEEDED' && scoreboard(s).rounds[0].awarded === 10 ? true : 'pool was exceeded';
    });
    check('Undo: appends a reversal, restores the score, never reverses the same points twice', () => {
        let s = lockedNight(8);
        s = must(s, { type: 'SCORE_MANUAL', sourceActionId: 'm1', roundIndex: 0, teamId: 'B', pointsDelta: 3, reason: 'self-test' });
        if (scoreboard(s).B !== 3)
            return 'manual adjustment missing';
        s = must(s, { type: 'UNDO' });
        if (scoreboard(s).B !== 0 || s.scoreEvents.length !== 2)
            return 'reversal missing';
        // The next Undo reaches back to the action before it. It must never reverse the same points again.
        const next = run(s, { type: 'UNDO' });
        return (next.ok ? next.state : s).scoreEvents.length === 2 ? true : 'the same points were reversed twice';
    });
    check('Sell: accept banks 4, caps the other team at 6, seller sits out', () => {
        let s = playTo(lockedNight(8));
        s = must(s, { type: 'SCORE_AWARD', sourceActionId: 'a', teamId: 'A', playerId: null, points: 6, reasonCode: 'T' });
        s = must(must(s, { type: 'ROUND_PHASE', to: 'ROUND_RESULT' }), { type: 'ROUND_COMPLETE', summary: 'g1' });
        s = must(s, { type: 'INTERLUDE_NEXT' });
        s = must(s, { type: 'ROUND_BEGIN' });
        s = must(s, { type: 'SELL_OPEN', offerId: 'offer', seed: 5 });
        const offer = s.sellOffers[0];
        if (offer.teamId !== 'B' || offer.status !== 'LOBBY')
            return 'offer did not go to the trailing team';
        s = must(s, { type: 'SELL_DECIDE', offerId: 'offer', decision: 'ACCEPT' });
        const twice = run(s, { type: 'SELL_DECIDE', offerId: 'offer', decision: 'ACCEPT' });
        if (!twice.ok || !twice.duplicate)
            return 'second accept was not swallowed';
        const r = scoreboard(s).rounds[1];
        if (r.B !== 4 || r.capA !== 6 || r.capB !== 4)
            return 'bank or caps wrong';
        s = must(must(s, { type: 'ROUND_RULES_BEGIN' }), { type: 'ROUND_PHASE', to: 'ROUND_PLAY' });
        const tooMany = run(s, { type: 'SCORE_AWARD', sourceActionId: 'b', teamId: 'A', playerId: null, points: 7, reasonCode: 'T' });
        const seller = run(s, { type: 'SCORE_AWARD', sourceActionId: 'c', teamId: 'B', playerId: null, points: 1, reasonCode: 'T' });
        return !tooMany.ok && !seller.ok && s.rounds[1].sittingOut.includes(offer.playerId) ? true : 'sold caps not enforced';
    });
    check('Swap: only after Games 2 and 4, one each way, never the same person twice', () => {
        let s = lockedNight(8);
        const finish = (x) => must(must(playTo(x), { type: 'ROUND_PHASE', to: 'ROUND_RESULT' }), { type: 'ROUND_COMPLETE', summary: 'done' });
        s = finish(s);
        if (s.interlude.steps.includes('SWAP'))
            return 'swap offered after Game 1';
        s = finish(must(s, { type: 'INTERLUDE_NEXT' }));
        if (!s.interlude.steps.includes('SWAP'))
            return 'no swap after Game 2';
        s = must(s, { type: 'INTERLUDE_NEXT' });
        s = must(s, { type: 'SWAP_OPEN', windowId: 'w1', seed: 11 });
        const a1 = swapEligible(s, 'A')[0];
        const wrongSide = run(s, { type: 'SWAP_NOMINATE', teamId: 'B', playerId: a1.id });
        if (wrongSide.ok)
            return 'a team nominated the other side’s contestant';
        s = must(s, { type: 'SWAP_NOMINATE', teamId: 'A', playerId: a1.id });
        s = must(s, { type: 'SWAP_RANDOM', teamId: 'B' });
        const sizesBefore = teamSizes(s);
        s = must(s, { type: 'SWAP_CONFIRM' });
        const sizesAfter = teamSizes(s);
        if (sizesBefore.A !== sizesAfter.A || playerById(s, a1.id).teamId !== 'B')
            return 'swap did not trade one for one';
        s = finish(must(s, { type: 'INTERLUDE_NEXT' }));
        s = finish(must(s, { type: 'INTERLUDE_NEXT' }));
        s = must(s, { type: 'INTERLUDE_NEXT' });
        s = must(s, { type: 'SWAP_OPEN', windowId: 'w2', seed: 12 });
        const again = run(s, { type: 'SWAP_NOMINATE', teamId: 'B', playerId: a1.id });
        return !again.ok && again.error.code === 'REPEAT_VICTIM' ? true : 'a swapped contestant was nominated again';
    });
    check('Timers: pause keeps the remaining time, resume moves the deadline', () => {
        let s = lockedNight(8);
        s = must(s, { type: 'TIMER_START', id: 't', durationMs: 30_000 });
        clock += 12_000;
        s = must(s, { type: 'PAUSE', reason: 'HOST_FREEZE' });
        const left = timerRemaining(s.timers['t'], clock);
        clock += 60_000;
        if (timerRemaining(s.timers['t'], clock) !== left)
            return 'time ran while frozen';
        s = must(s, { type: 'RESUME' });
        const after = timerRemaining(s.timers['t'], clock);
        return Math.abs(after - left) <= 20 && left > 17_000 && left < 18_100 ? true : `remaining drifted (${left} -> ${after})`;
    });
    check('Refresh: comes back paused, a clock that ran out waits for the host', () => {
        let s = lockedNight(8);
        s = must(s, { type: 'TIMER_START', id: 'short', durationMs: 3_000 });
        s = must(s, { type: 'TIMER_START', id: 'long', durationMs: 30_000 });
        const back = recover(JSON.parse(JSON.stringify(s)), clock + 10_000);
        if (back.pause?.reason !== 'RECOVERED')
            return 'not paused';
        if (back.timers['short'].status !== 'EXPIRED_WHILE_CLOSED')
            return 'expired clock fired or was lost';
        return back.timers['long'].status === 'PAUSED' ? true : 'running clock was not paused';
    });
    check('Save and load: an exact round trip, and a corrupt save is quarantined', () => {
        const mem = new Map();
        const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
        const s = lockedNight(8);
        saveState(storage, s, clock, 'w');
        saveState(storage, s, clock + 1, 'w');
        const loaded = loadState(storage, clock + 2);
        if (loaded.kind !== 'RESTORED' || JSON.stringify(loaded.state) !== JSON.stringify(s))
            return 'round trip differs';
        mem.set(KEYS.state, '{"schemaVersion":1,"oops":');
        const bad = loadState(storage, clock + 3);
        return bad.kind === 'RESTORED' && bad.from === 'BACKUP' && bad.quarantinedKey !== null && mem.has(bad.quarantinedKey) ? true : 'backup was not restored';
    });
    check('Rules: an illegal jump is refused by the reducer itself', () => {
        const s = createInitialState({ sessionId: 'x', roundIds: GAME_ORDER.map((_, i) => `r${i}`) }, clock);
        const r = run(s, { type: 'TEAMS_LOCK' });
        return !r.ok && r.state === s ? true : 'illegal transition was accepted';
    });
    check('Renderings: one file name per contestant, the same in both style folders, 3D by default', () => {
        const list = renderManifest();
        if (list.length !== ROSTER.length * 2)
            return `expected ${ROSTER.length * 2} paths, got ${list.length}`;
        if (new Set(list.map((x) => x.path)).size !== list.length)
            return 'two contestants share a file';
        for (const r of ROSTER) {
            const a = renderPath(r.id, '3D');
            const b = renderPath(r.id, 'PIXEL');
            if (!a.startsWith('assets/players-3d/') || !b.startsWith('assets/players-pixel/'))
                return `wrong folder for ${r.id}`;
            if (a.slice('assets/players-3d/'.length) !== b.slice('assets/players-pixel/'.length))
                return `${r.id} is named differently in the two folders`;
            if (!/^[a-z0-9-]+\.webp$/.test(a.slice('assets/players-3d/'.length)))
                return `${r.id} has a file name a web server may trip on`;
        }
        if (clampSettings({}).renderStyle !== '3D')
            return 'the default style is not 3D';
        if (clampSettings({ renderStyle: 'PIXEL' }).renderStyle !== 'PIXEL')
            return 'the pixel choice does not survive a save';
        if (clampSettings({ renderStyle: 'nonsense' }).renderStyle !== '3D')
            return 'a damaged setting did not fall back to 3D';
        return true;
    });
    check('Games: Santa Says runs two heats and a final, pays seven and three once, and Undo takes a ruling back exactly', () => {
        if (!engine)
            return 'the games have not loaded';
        let s = must(playTo(lockedNight(6)), { type: 'GAME_START', seed: 11 });
        const heat = (x) => currentRound(x).play;
        const out = (x) => run(x, { type: 'GAME_STEP', n: heat(x).n, input: { t: 'SANTA_OUT', playerId: heat(x).alive[0] ?? '' }, label: 'out' });
        const first = out(s);
        if (!first.ok)
            return `the first ruling was refused: ${first.error.code}`;
        const stale = run(first.state, { type: 'GAME_STEP', n: 0, input: { t: 'SANTA_OUT', playerId: heat(first.state).alive[0] ?? '' }, label: 'a second tap' });
        if (!stale.ok || !stale.duplicate || heat(stale.state).alive.length !== heat(first.state).alive.length)
            return 'a second tap on the same ruling counted';
        const back = must(first.state, { type: 'UNDO' });
        if (heat(back).alive.length !== heat(s).alive.length || heat(back).n !== 0)
            return 'Undo did not put the contestant back';
        s = first.state;
        for (let guard = 0; !heat(s).done && guard < 40; guard++) {
            const r = out(s);
            if (!r.ok)
                return `a ruling was refused: ${r.error.code}`;
            s = r.state;
        }
        const row = scoreboard(s).rounds[0];
        if (!heat(s).done || row.awarded !== POOL_PER_GAME || Math.max(row.A, row.B) !== 7)
            return `Santa Says paid ${row.A} and ${row.B}`;
        if (out(s).ok)
            return 'a ruling was accepted after the final';
        return ledgerViolations(s).length ? `ledger: ${ledgerViolations(s)[0]}` : true;
    });
    check('Games: all nine deal from a seed, the same seed deals the same game, and an older save is carried over or set aside, never guessed at', () => {
        if (!engine)
            return 'the games have not loaded';
        const s = playTo(lockedNight(8));
        const ctx = playCtx(s, currentRound(s));
        for (const type of GAME_ORDER) {
            const a = JSON.stringify(engine.start(type, 99, ctx));
            if (a !== JSON.stringify(engine.start(type, 99, ctx)))
                return `${type} dealt differently from the same seed`;
            if (a === JSON.stringify(engine.start(type, 100, ctx)))
                return `${type} ignores its seed`;
        }
        // A Milestone 1 save of the six-game show, taken before the first game.
        const old = { ...JSON.parse(JSON.stringify(lockedNight(6))), schemaVersion: 1 };
        delete old['tiebreak'];
        old['rounds'] = old['rounds'].slice(0, 6).map((r, i) => {
            const { play: _play, ...rest } = r;
            return { ...rest, gameType: i === 5 ? 'GRAB_THE_MIC' : r['gameType'] };
        });
        const moved = migrate(JSON.parse(JSON.stringify(old)));
        const up = moved.ok ? moved.value : null;
        if (!up || up.schemaVersion !== SCHEMA_VERSION || up.tiebreak !== null || up.rounds.length !== GAME_COUNT || !up.rounds.every((r, i) => r.play === null && r.gameType === GAME_ORDER[i]) || !validateState(up).ok)
            return 'a save from before the first game did not carry over to nine games';
        // The same night once a game had started cannot be continued under nine games.
        const started = JSON.parse(JSON.stringify(old));
        started.rounds[0].status = 'ACTIVE';
        const kept = migrate(started);
        return kept.ok && validateState(kept.value).ok ? 'a six-game night already under way was accepted as a nine-game one' : true;
    });
    return rows;
}
