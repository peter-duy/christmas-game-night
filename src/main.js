/* ==========================================================================
   The North Pole Games — src/main.ts
   App entry, screen flow, host controls.

   How this file is organised:
     1. Runtime and small DOM helpers
     2. Painting: one idempotent paint() that draws the screen from state
     3. Flow: one async function per step of the show. Each builds a beat
        list (line + caption + sound + on-screen cue) and hands it to the
        BeatRunner. Beats only ever present; every change to the show goes
        through store.dispatch(), where the reducer can refuse it.
     4. Host controls: freeze, replay, skip, undo, mute, host menu
     5. The eight games: view state, the rules demo, flows for a round (title,
        sell offer, rules, play, result), the leaderboard and swap, the
        finale and winner's stage. The rules of each game live in games.ts;
        this file only asks the host, tells the room and paints the table.
     6. Host Ready check: the camera loop
     7. Boot, refresh recovery, wake lock, service worker
   ========================================================================== */
import { KEYS, MIN_PLAYERS, RULES, TEAMS, TEAM_IDS, GAME_ORDER, activeTeamPlayers, clearAssets, createInitialState, createStore, currentRound, deleteAsset, firstName, freshIds, getAsset, isForeignNewer, listAssetIds, listSnapshots, loadSettings, loadState, playerById, putAsset, randomNonce, randomSeed, readSnapshot, recover, renderPath, saveSettings, scoreboard, selfTest, teamPlayers, timerRemaining, undoLabel, uuid, clampSettings, RENDER_DIRS, RENDER_LABEL, RENDER_STYLES, ROSTER, renderManifest, renderStem, POOL_PER_GAME, matchRoster, otherTeam, playCtx, swappedPlayerIds, winnerStage, } from './state.js';
import { GAMES, OPENING_ART, QR_SIZE, backdropChain, backdropManifest, findReadyCode, gameAt, qrEncode, readyPayload, runOfShow, toGray, CUP_LETTERS, GAME_SCENE, HANDS_LEG_MS, HANDS_MAX_COUNT, SNIPER_CANES, TTT_MARK, WRAP_MS, handsLegs, micUsed, pongTally, rpsCurrent, rpsRoundName, sceneNumber, sniperTally, stepPlay, tiebreakWord, DEMOS, } from './games.js';
import { BeatRunner, SCRIPT, MUSIC_BASE, MUSIC_CREDIT, MUSIC_FILES, STATUS_LABEL, VOICE_CLIP_BASE, browserClock, createBrowserAudio, line, listWords, numberWords, pointsWords, standingsLines } from './announcer.js';
function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v === null || v === undefined || v === false)
            continue;
        if (typeof v === 'function')
            el.addEventListener(k.replace(/^on/, '').toLowerCase(), v);
        else if (k === 'class')
            el.className = String(v);
        else if (k === 'text')
            el.textContent = String(v);
        else
            el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of children)
        if (c)
            el.append(c);
    return el;
}
const $ = (id) => document.getElementById(id);
const icon = (id) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ico');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#${id}`);
    svg.append(use);
    return svg;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let store;
let settings;
let audio;
let director;
let runner;
let storage = null;
let app;
const view = {
    unlocked: false,
    /** How many actions the host's taps have dispatched. Used to tell "the host has moved on" from "nothing happened". */
    acts: 0,
    /** Narration in flight, by sequence id. */
    busy: null,
    setupStep: 'idle',
    /** Draft cards revealed so far during the ceremony. */
    revealed: 0,
    picked: null,
    /** What the score pills show. Lags the ledger until the points beat lands. */
    tracker: { A: 0, B: 0 },
    /** Keeps a screen up while its last line plays, after the state has already moved on. */
    holdScreen: null,
    lastSeq: null,
    lastSeqPhase: '',
    resumeAt: null,
    cam: 'off',
    camSince: 0,
    menuOpen: false,
    menuTab: 'sound',
    draftError: null,
    reduceMotion: false,
    speed: 1,
    /** The contestant whose card is still flying to the lineup. */
    arriving: null,
    /** Idempotency key for the next manual score correction. Minted when the form opens, not when it is tapped. */
    manualKey: '',
    manual: { round: 0, team: 'A', delta: 1, reason: 'Ruling' },
    pairPick: [],
};
const state = () => store.getState();
const reducedMotion = () => view.reduceMotion;
function dispatch(action) {
    view.acts++;
    const r = store.dispatch(action);
    if (!r.ok && r.error.code !== 'WRONG_PHASE')
        notice(r.error.message, r.error.recovery);
    if (store.lastSaveError)
        notice('This phone could not save the show.', 'Keep this tab open. Scores and teams are safe while it stays open.');
    paint();
    return r;
}
let noticeTimer = 0;
function notice(what, fix, ms = 5200) {
    $('noticeWhat').textContent = what;
    $('noticeFix').textContent = fix;
    const el = $('notice');
    el.hidden = true;
    void el.offsetWidth;
    el.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => (el.hidden = true), ms);
}
/** "Say it like": the caption keeps the real name, the voice gets the host's spelling. */
function named(cueId, key, shown, rosterId, extra = {}) {
    const entry = rosterId ? state().roster.find((r) => r.id === rosterId) : undefined;
    const say = (rosterId && settings.pronunciations[rosterId]) || entry?.sayLike;
    return line(cueId, { ...extra, [key]: shown }, say ? { [key]: say } : {});
}
const localRenders = new Map(); // "<style>:<rosterId>" -> blob URL
const probes = new Map(); // url -> does it decode
const found = new Map(); // "<style>:<rosterId>" -> the source to show
const renderKey = (style, rosterId) => `${style}:${rosterId}`;
const otherStyle = (style) => (style === '3D' ? 'PIXEL' : '3D');
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
function probe(url, style) {
    let p = probes.get(url);
    if (!p) {
        p = new Promise((resolve) => {
            const img = new Image();
            // True pixel art (a small source) is scaled with hard edges. A full-size file is left to scale smoothly.
            // Answer only once the picture is decoded, so the first frame that shows it does not have to wait for the decode.
            img.onload = () => {
                const done = () => resolve({ url, style, lowRes: img.naturalWidth > 0 && img.naturalWidth <= 256 });
                if (typeof img.decode === 'function')
                    img.decode().then(done, done);
                else
                    done();
            };
            img.onerror = () => resolve(null);
            img.src = url;
        });
        probes.set(url, p);
    }
    return p;
}
async function resolveRender(rosterId, style) {
    const key = renderKey(style, rosterId);
    if (found.has(key))
        return found.get(key) ?? null;
    let hit = null;
    for (const st of [style, otherStyle(style)]) {
        const local = localRenders.get(renderKey(st, rosterId));
        hit = (local ? await probe(local, st) : null) ?? (await probe(renderPath(rosterId, st), st));
        if (hit)
            break;
    }
    found.set(key, hit);
    return hit;
}
/* ---- standing sprites ------------------------------------------------------------------------
   Each contestant has a sheet of three poses, assets/players-pixel-sprites/<stem>.png. The sheets are drawn by hand
   and the poses are NOT on a regular grid: they sit at different places, some reach across where a frame boundary
   would be, and the sheets are very large (2736 x 912, about 10 MB each once decoded). Cut into three equal frames
   they jump from side to side and show slivers of the next pose.
   So the three poses of each sheet are redrawn onto a small, regular sheet with the body on one spot. That sheet is
   what every face shows. Where each pose sits is written down below for the sheets in the repo (measured once, at
   full size, from the files), so no phone has to work it out and every browser cuts the same frames. A sheet that
   is not in the table, or that has been redrawn at another size, is measured on the spot.
   The small sheets are built ahead of need, one contestant at a time, and kept on the phone, so from the second
   load on they are there at once and nothing large is decoded in the middle of an animation. */
/** stem -> [sheet width, sheet height, [left, right, centre of the body] for each of the three poses], in sheet pixels. */
const SPRITE_POSES = {
    'arwen-finn': [2736, 912, [[173, 710, 446], [978, 1622, 1350], [1893, 2626, 2260]]],
    'brian-taylor': [2736, 912, [[292, 763, 530], [973, 1603, 1410], [1794, 2562, 2172]]],
    'eli-taylor': [2736, 912, [[320, 775, 549], [1066, 1573, 1366], [1804, 2548, 2165]]],
    'ethan-taylor': [2736, 912, [[338, 797, 567], [984, 1586, 1376], [1792, 2520, 2143]]],
    'kaden-duy': [2736, 912, [[355, 773, 564], [1018, 1571, 1381], [1820, 2505, 2145]]],
    'kady-duy': [2736, 912, [[218, 665, 444], [1001, 1661, 1388], [1898, 2670, 2286]]],
    'karrie-taylor': [2736, 912, [[372, 867, 614], [1050, 1602, 1401], [1781, 2431, 2098]]],
    'kayla-duy': [2736, 912, [[378, 784, 580], [996, 1587, 1393], [1805, 2532, 2162]]],
    'kevin-duy': [2736, 912, [[201, 764, 483], [1047, 1726, 1299], [1840, 2606, 2221]]],
    'mckhoi': [2736, 912, [[287, 747, 519], [984, 1605, 1395], [1844, 2578, 2209]]],
    'my-yen-le': [2736, 912, [[296, 646, 473], [1164, 1592, 1346], [2056, 2484, 2254]]],
    'natalia-padmore': [2736, 912, [[233, 696, 464], [1052, 1644, 1326], [1856, 2606, 2230]]],
    mykhanh: [1008, 2224, [[11, 294, 148], [294, 624, 486], [624, 1008, 797]]],
};
/** A sheet that is not saved as <stem>.png: the file it is in. */
const SPRITE_FILES = {
    mykhanh: 'media-generation-full-body-pixel-art-sprite-she-0-4cd1fc4c-8d9c-4c28-b7bb-af637baaeaa5.webp',
};
/**
 * A sheet drawn on a tall white page instead of a transparent strip: the rows the figures stand in, and the word
 * that its white surround has to be cleared (only the white joined to the edge of a frame, never white clothes).
 */
const SPRITE_PAGE = {
    mykhanh: { y0: 674, y1: 1598 },
};
/** Clear the white that is joined to the edge of each frame. */
function clearWhiteSurround(ctx, F) {
    const data = ctx.getImageData(0, 0, F * 3, F);
    const d = data.data;
    const Wd = F * 3;
    const white = (i) => d[i + 3] > 0 && d[i] > 214 && d[i + 1] > 214 && d[i + 2] > 214;
    for (let k = 0; k < 3; k++) {
        const stack = [];
        const seen = new Uint8Array(F * F);
        const push = (x, y) => {
            if (x < 0 || y < 0 || x >= F || y >= F || seen[y * F + x])
                return;
            seen[y * F + x] = 1;
            const i = (y * Wd + k * F + x) * 4;
            if (d[i + 3] === 0 || white(i))
                stack.push(x, y);
        };
        for (let t = 0; t < F; t++) {
            push(t, 0);
            push(t, F - 1);
            push(0, t);
            push(F - 1, t);
        }
        while (stack.length) {
            const y = stack.pop();
            const x = stack.pop();
            d[(y * Wd + k * F + x) * 4 + 3] = 0;
            push(x + 1, y);
            push(x - 1, y);
            push(x, y + 1);
            push(x, y - 1);
        }
        // What is left is the figure, and sometimes the tip of a neighbour's hand: only the largest piece stays.
        const mark = new Int32Array(F * F);
        const sizes = [0];
        for (let p = 0; p < F * F; p++) {
            if (mark[p] || d[(Math.floor(p / F) * Wd + k * F + (p % F)) * 4 + 3] === 0)
                continue;
            const id = sizes.length;
            let n = 0;
            const todo = [p];
            mark[p] = id;
            while (todo.length) {
                const q = todo.pop();
                n++;
                const qx = q % F;
                const qy = Math.floor(q / F);
                for (const [nx, ny] of [[qx + 1, qy], [qx - 1, qy], [qx, qy + 1], [qx, qy - 1]]) {
                    if (nx < 0 || ny < 0 || nx >= F || ny >= F)
                        continue;
                    const r = ny * F + nx;
                    if (!mark[r] && d[(ny * Wd + k * F + nx) * 4 + 3] !== 0) {
                        mark[r] = id;
                        todo.push(r);
                    }
                }
            }
            sizes.push(n);
        }
        const keep = sizes.indexOf(Math.max(...sizes));
        for (let p = 0; p < F * F; p++)
            if (mark[p] && mark[p] !== keep)
                d[(Math.floor(p / F) * Wd + k * F + (p % F)) * 4 + 3] = 0;
        // A pocket of page left shut in between the neck and the ponytail never touches the frame edge: clear it too.
        // It is a small white patch on the right of the neck, in the rows just under the chin.
        const pocketSeen = new Uint8Array(F * F);
        for (let p = 0; p < F * F; p++) {
            if (pocketSeen[p] || !white((Math.floor(p / F) * Wd + k * F + (p % F)) * 4))
                continue;
            const cells = [p];
            const todo = [p];
            pocketSeen[p] = 1;
            let x0 = F, y0 = F, y1 = 0;
            while (todo.length) {
                const q = todo.pop();
                const qx = q % F;
                const qy = Math.floor(q / F);
                x0 = Math.min(x0, qx);
                y0 = Math.min(y0, qy);
                y1 = Math.max(y1, qy);
                for (const [nx, ny] of [[qx + 1, qy], [qx - 1, qy], [qx, qy + 1], [qx, qy - 1]]) {
                    if (nx < 0 || ny < 0 || nx >= F || ny >= F)
                        continue;
                    const r = ny * F + nx;
                    if (!pocketSeen[r] && white((ny * Wd + k * F + nx) * 4)) {
                        pocketSeen[r] = 1;
                        todo.push(r);
                        cells.push(r);
                    }
                }
            }
            if (cells.length <= F * F * 0.003 && y0 >= F * 0.25 && y1 <= F * 0.34 && x0 >= F * 0.52) {
                for (const c of cells)
                    d[(Math.floor(c / F) * Wd + k * F + (c % F)) * 4 + 3] = 0;
            }
        }
        // The edge of the figure keeps a thin pale rim where it was blended into the page: peel it, twice.
        for (let pass = 0; pass < 2; pass++) {
            const peel = [];
            for (let y = 0; y < F; y++) {
                for (let x = 0; x < F; x++) {
                    const i = (y * Wd + k * F + x) * 4;
                    if (d[i + 3] === 0 || !white(i))
                        continue;
                    const open = (nx, ny) => nx < 0 || ny < 0 || nx >= F || ny >= F || d[(ny * Wd + k * F + nx) * 4 + 3] === 0;
                    if (open(x + 1, y) || open(x - 1, y) || open(x, y + 1) || open(x, y - 1))
                        peel.push(i);
                }
            }
            for (const i of peel)
                d[i + 3] = 0;
        }
    }
    ctx.putImageData(data, 0, 0);
}
/** Built sheets kept on the phone. The name carries the version, so a new build of the app rebuilds them once. */
const SPRITE_STORE = 'npg-sprite-sheets-22';
const spriteKey = (stem) => `sprite-sheets/${stem}.png`;
async function savedSprite(stem) {
    try {
        if (typeof caches === 'undefined')
            return null;
        const hit = await (await caches.open(SPRITE_STORE)).match(spriteKey(stem));
        const blob = hit ? await hit.blob() : null;
        return blob && blob.size > 0 ? blob : null;
    }
    catch {
        return null;
    }
}
async function keepSprite(stem, blob) {
    try {
        if (typeof caches === 'undefined')
            return;
        await (await caches.open(SPRITE_STORE)).put(spriteKey(stem), new Response(blob, { headers: { 'content-type': 'image/png' } }));
    }
    catch {
        /* private mode or no room: the sheet is simply built again next time */
    }
}
/** Sheets kept by an earlier version of the app are dropped. */
function dropOldSprites() {
    try {
        if (typeof caches === 'undefined')
            return;
        void caches.keys().then((keys) => keys.filter((k) => k.startsWith('npg-sprite-sheets-') && k !== SPRITE_STORE).forEach((k) => void caches.delete(k))).catch(() => undefined);
    }
    catch {
        /* nothing to drop */
    }
}
/** A blob as a picture that is decoded and ready to paint. */
async function spriteUrl(blob) {
    const url = URL.createObjectURL(blob);
    const check = new Image();
    check.src = url;
    if (typeof check.decode === 'function')
        await check.decode().catch(() => undefined);
    return url;
}
const SPRITE_FRAME = 456;
const sprites = new Map(); // stem -> the regular sheet (object URL), or null when there is no usable sheet
const spriteJobs = new Map();
let spriteQueue = Promise.resolve();
const spriteRush = new Set();
/** Where the three poses are on a sheet that is not in the table: runs of filled columns, split at the gaps. */
function measurePoses(img, W, H) {
    // 1. Find the three poses on a small copy: runs of columns that hold anything, split by empty columns.
    const aw = Math.max(90, Math.round(W / 8));
    const ah = Math.max(30, Math.round(H / 8));
    const small = document.createElement('canvas');
    small.width = aw;
    small.height = ah;
    const sctx = small.getContext('2d', { willReadFrequently: true });
    if (!sctx)
        return null;
    sctx.drawImage(img, 0, 0, aw, ah);
    const px = sctx.getImageData(0, 0, aw, ah).data;
    const solid = (x, y) => px[(y * aw + x) * 4 + 3] > 40;
    const filled = (x, y0 = 0) => {
        for (let y = y0; y < ah; y++)
            if (solid(x, y))
                return true;
        return false;
    };
    let runs = [];
    for (let x = 0, start = -1; x <= aw; x++) {
        const on = x < aw && filled(x);
        if (on && start < 0)
            start = x;
        if (!on && start >= 0) {
            if (x - start >= 4)
                runs.push([start, x - 1]);
            start = -1;
        }
    }
    // Not three clear poses: fall back to three equal frames, which is what a regular sheet would be.
    if (runs.length !== 3)
        runs = [0, 1, 2].map((k) => [Math.round((k * aw) / 3), Math.round(((k + 1) * aw) / 3) - 1]);
    let bottom = ah - 1;
    while (bottom > 0 && !Array.from({ length: aw }, (_, x) => solid(x, bottom)).some(Boolean))
        bottom--;
    const feetFrom = Math.max(0, Math.round(bottom - ah * 0.12));
    return runs.map(([x0, x1]) => {
        // The anchor is the middle of the feet, so a raised arm does not push the body sideways.
        let f0 = -1;
        let f1 = -1;
        for (let x = x0; x <= x1; x++)
            if (filled(x, feetFrom)) {
                if (f0 < 0)
                    f0 = x;
                f1 = x;
            }
        const anchor = f0 < 0 ? (x0 + x1 + 1) / 2 : (f0 + f1 + 1) / 2;
        const k = W / aw;
        return { x0: x0 * k, x1: (x1 + 1) * k, anchor: anchor * k };
    });
}
async function buildSprite(stem) {
    const kept = await savedSprite(stem);
    if (kept)
        return spriteUrl(kept);
    const img = new Image();
    img.decoding = 'async';
    const loaded = new Promise((resolve) => {
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
    });
    img.src = `assets/players-pixel-sprites/${SPRITE_FILES[stem] ?? `${stem}.png`}`;
    if (!(await loaded) || !img.naturalWidth)
        return null;
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    const known = SPRITE_POSES[stem];
    const poses = known && known[0] === W && known[1] === H ? known[2].map(([x0, x1, anchor]) => ({ x0, x1, anchor })) : measurePoses(img, W, H);
    if (!poses)
        return null;
    // Redraw them on a regular sheet: one scale for all three, the body centred, standing on the bottom edge.
    const reach = Math.max(...poses.map((q) => Math.max(q.anchor - q.x0, q.x1 - q.anchor)));
    const page = known && known[0] === W && known[1] === H ? SPRITE_PAGE[stem] : undefined;
    const top = page?.y0 ?? 0;
    const tall = (page?.y1 ?? H) - top; // the rows the figures stand in: the whole sheet, unless it is a page
    const F = Math.min(SPRITE_FRAME, tall);
    const scale = (F / tall) * Math.min(1, tall / 2 / reach);
    const sheet = document.createElement('canvas');
    sheet.width = F * 3;
    sheet.height = F;
    const ctx = sheet.getContext('2d');
    if (!ctx)
        return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    poses.forEach((q, k) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(k * F, 0, F, F);
        ctx.clip();
        const w = q.x1 - q.x0;
        ctx.drawImage(img, q.x0, top, w, tall, Math.round(k * F + F / 2 - (q.anchor - q.x0) * scale), Math.round(F - tall * scale), w * scale, tall * scale);
        ctx.restore();
    });
    if (page)
        clearWhiteSurround(ctx, F);
    const blob = await new Promise((resolve) => sheet.toBlob(resolve, 'image/png'));
    img.src = ''; // let go of the big sheet
    if (!blob)
        return null;
    void keepSprite(stem, blob);
    // Decoded now, so the first face to use it paints at once.
    return spriteUrl(blob);
}
/**
 * The regular sheet for one contestant. Built once, one at a time, and remembered.
 * `urgent` is for the contestant at the scanner right now: that sheet does not wait its turn behind the others.
 */
function prepareSprite(stem, urgent = false) {
    if (urgent && !sprites.has(stem) && !spriteRush.has(stem)) {
        spriteRush.add(stem);
        const rush = buildSprite(stem).then((url) => (sprites.has(stem) ? (sprites.get(stem) ?? null) : (sprites.set(stem, url), url)), () => sprites.get(stem) ?? null);
        spriteJobs.set(stem, rush);
        return rush;
    }
    let job = spriteJobs.get(stem);
    if (!job) {
        job = spriteQueue.then(() => (sprites.has(stem) ? (sprites.get(stem) ?? null) : buildSprite(stem))).then((url) => (sprites.set(stem, url), url), () => (sprites.set(stem, null), null));
        spriteQueue = job;
        spriteJobs.set(stem, job);
    }
    return job;
}
/**
 * Put the standing sprite on a face, once its sheet is ready. Until then, and with no sheet at all, the face shows
 * its rendering; the initials are only for a contestant with no picture of any kind. One layer at a time.
 * A face marked data-hold keeps what it is showing: the scanner uses it so a figure that has been revealed is never
 * swapped for another while the room is looking at it.
 */
function showSprite(into, rosterId) {
    const stem = renderStem(rosterId);
    const put = (url) => {
        if (into.dataset['roster'] !== rosterId)
            return;
        const have = into.querySelector(':scope > .sprite');
        into.classList.toggle('is-spriting', url !== null);
        if (!url)
            return void have?.remove();
        if (have?.dataset['sheet'] === url)
            return; // already standing there: leave its animation alone
        have?.remove();
        const sp = document.createElement('div');
        sp.className = 'sprite';
        sp.dataset['sheet'] = url;
        sp.style.backgroundImage = `url(${url})`;
        sp.setAttribute('aria-hidden', 'true');
        into.append(sp);
    };
    if (into.dataset['hold'] === '1')
        return;
    if (sprites.has(stem))
        return put(sprites.get(stem) ?? null);
    void prepareSprite(stem).then((url) => {
        if (into.dataset['hold'] !== '1')
            put(url);
    });
}
function face(into, rosterId, fullName) {
    into.dataset['roster'] = rosterId;
    let mono = into.querySelector(':scope > .pchip__mono');
    if (!mono) {
        mono = h('span', { class: 'pchip__mono' });
        into.prepend(mono);
    }
    mono.textContent = initials(fullName);
    showFace(into, false);
}
/** Renderings decoded ahead of need, one element each, waiting for the face that will show them. */
const warmPics = new Map();
function warmPicture(rosterId) {
    void resolveRender(rosterId, settings.renderStyle).then((hit) => {
        if (!hit || warmPics.has(hit.url))
            return;
        const img = new Image();
        img.src = hit.url;
        warmPics.set(hit.url, img);
        if (typeof img.decode === 'function')
            void img.decode().catch(() => undefined);
    });
}
/** Put the right picture into one face. The initials stay underneath, so a missing file is never a blank. */
function showFace(into, animate) {
    const rosterId = into.dataset['roster'];
    if (!rosterId)
        return;
    const style = settings.renderStyle;
    const apply = (hit) => {
        if (into.dataset['roster'] !== rosterId || settings.renderStyle !== style)
            return; // an answer that arrived late
        const mono = into.querySelector(':scope > .pchip__mono');
        if (!mono)
            return; // the face was cleared while the picture was on its way
        const old = into.querySelector(':scope > img');
        into.dataset['render'] = hit ? (hit.style === '3D' ? '3d' : 'pixel') : 'none';
        into.classList.toggle('has-pic', !!hit);
        into.querySelector(':scope > video')?.remove();
        if (!hit)
            return void old?.remove();
        if (old?.getAttribute('src') !== hit.url) {
            // A picture fetched and decoded ahead of the scan is used as it is, so it is on screen in the same frame.
            const img = warmPics.get(hit.url) ?? new Image();
            warmPics.delete(hit.url);
            img.alt = '';
            img.draggable = false;
            if (hit.style === 'PIXEL' && hit.lowRes)
                img.className = 'is-pixelart';
            img.src = hit.url;
            if (old)
                old.replaceWith(img);
            else
                mono.after(img);
        }
        if (animate) {
            into.classList.remove('is-restyled');
            void into.offsetWidth;
            into.classList.add('is-restyled');
        }
    };
    const key = renderKey(style, rosterId);
    if (found.has(key))
        apply(found.get(key) ?? null);
    else
        void resolveRender(rosterId, style).then(apply);
    showSprite(into, rosterId);
}
/** Swap every rendering on screen, wherever it is. Touches pictures only: no state, no timers, no speech. */
function restyleFaces(animate) {
    for (const el of document.querySelectorAll('[data-roster]'))
        showFace(el, animate);
}
/** Fetch both styles for the whole roster while nothing else is happening, so a switch mid-show is instant. */
function warmRenders() {
    // Sprites first, the contestants already entered before the rest: they are what the next screen shows.
    const entered = state().players.map((p) => p.rosterId);
    for (const id of [...entered, ...ROSTER.map((r) => r.id).filter((id) => !entered.includes(id))])
        void prepareSprite(renderStem(id));
    return Promise.all(ROSTER.flatMap((r) => RENDER_STYLES.map((style) => resolveRender(r.id, style))));
}
/** The live 3D / Pixel switch. A setting, saved at once. The reducer never hears about it. */
async function setRenderStyle(style) {
    if (style === settings.renderStyle)
        return;
    setSettings({ renderStyle: style });
    director.playSfx('flip');
    // Have the faces on screen ready first so the whole cast changes together.
    const onScreen = [...new Set([...document.querySelectorAll('[data-roster]')].map((el) => el.dataset['roster']))];
    await Promise.race([Promise.all(onScreen.map((id) => resolveRender(id, style))), new Promise((r) => setTimeout(r, 700))]);
    if (settings.renderStyle !== style)
        return;
    restyleFaces(true);
    const cast = state().players.length ? state().players.map((p) => p.rosterId) : ROSTER.map((r) => r.id);
    const hits = await Promise.all(cast.map((id) => resolveRender(id, style)));
    if (settings.renderStyle !== style)
        return;
    const missing = hits.filter((x) => !x || x.style !== style).length;
    const name = RENDER_LABEL[style];
    notice(`${name} renderings on.`, missing ? `${missing} of ${cast.length} have no ${name} file yet. Host menu, Cast, lists them.` : 'Saved on this phone for next time.', 4200);
}
/** Progress of the offline copy, as reported by sw.js. null where there is no service worker (plain http, private mode). */
let offline = null;
/** Which bundled files are missing, per style, by file stem. null while the check is running. */
let renderAudit = null;
async function auditRenders(fresh) {
    if (fresh) {
        renderAudit = null;
        if (view.menuOpen)
            paintMenu();
        // Ask the network again, past the browser's memory of an earlier 404.
        await Promise.all(renderManifest().map((m) => fetch(m.path, { cache: 'reload' }).catch(() => null)));
        for (const m of renderManifest())
            probes.delete(m.path);
        found.clear();
    }
    const out = { '3D': [], PIXEL: [] };
    await Promise.all(renderManifest().map(async (m) => { if (!(await probe(m.path, m.style)))
        out[m.style].push(renderStem(m.rosterId)); }));
    renderAudit = out;
    if (fresh)
        restyleFaces(false);
    if (view.menuOpen && view.menuTab === 'cast')
        paintMenu();
}
/** The one contestant chip, used in the lineup, the draft, the scoreboard and the host menu. */
function chip(rosterId, fullName, label, o = {}) {
    const el = h(o.button ? 'button' : 'figure', { class: `pchip${o.picked ? ' is-picked' : ''}`, 'data-team': o.team ?? null, 'data-player': o.id ?? null, type: o.button ? 'button' : null, 'aria-label': o.button ? `${fullName}${o.team ? `, ${TEAMS[o.team].name}` : ''}` : null });
    const f = h('div', { class: 'pchip__face' });
    face(f, rosterId, fullName);
    if (o.number)
        f.append(h('span', { class: 'pchip__num', text: String(o.number).padStart(2, '0') }));
    f.append(h('span', { class: 'pchip__band' }));
    el.append(f, h('span', { class: 'pchip__name', text: label }));
    // The name plate sizes its type from the name's length, so "MyKhanh" shrinks instead of losing letters.
    el.style.setProperty('--len', String(Math.max(4, [...label].length)));
    // Each card floats on its own phase, so a row of them never bobs in step.
    el.style.setProperty('--i', String((o.number ?? [...rosterId].reduce((n, ch) => n + ch.charCodeAt(0), 0)) % 8));
    if (o.picked)
        el.dataset['spot'] = '';
    return el;
}
const playerChip = (p, o = {}) => chip(p.rosterId, p.displayName, p.nickname, { team: p.teamId, number: p.number, id: p.id, ...o });
/* ---- press feedback and press-and-hold ---- */
function wirePress(root) {
    const down = (e) => e.target.closest?.('.btn, .round, .tab, .chip-btn, .badge')?.classList.add('is-down');
    const up = () => root.querySelectorAll('.is-down').forEach((n) => n.classList.remove('is-down'));
    root.addEventListener('pointerdown', down);
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'])
        root.addEventListener(type, up);
    root.addEventListener('touchstart', () => undefined, { passive: true });
}
/** Press and hold for `ms`. The fill shows progress; letting go early does nothing. */
function bindHold(el, ms, done) {
    let raf = 0;
    let t0 = 0;
    const stop = () => {
        cancelAnimationFrame(raf);
        raf = 0;
        el.style.setProperty('--hold', '0');
    };
    const step = () => {
        const p = Math.min(1, (performance.now() - t0) / ms);
        el.style.setProperty('--hold', p.toFixed(3));
        if (p >= 1) {
            stop();
            done();
        }
        else
            raf = requestAnimationFrame(step);
    };
    el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        t0 = performance.now();
        raf = requestAnimationFrame(step);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'])
        el.addEventListener(type, stop);
    el.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !raf) {
            t0 = performance.now();
            raf = requestAnimationFrame(step);
        }
    });
    el.addEventListener('keyup', stop);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
}
/* ---- flights: a ghost travels between two places, then the real thing appears ---- */
function fly(ghost, from, to, ms = 620) {
    if (reducedMotion() || !from.width || !to.width)
        return Promise.resolve();
    const layer = $('flyLayer');
    ghost.classList.add('fly');
    ghost.style.width = `${from.width}px`;
    ghost.style.transformOrigin = '0 0';
    layer.append(ghost);
    const scale = to.width / from.width;
    const anim = ghost.animate([
        { transform: `translate(${from.left}px, ${from.top}px) scale(1)` },
        { transform: `translate(${(from.left + to.left) / 2}px, ${Math.min(from.top, to.top) - 40}px) scale(${(1 + scale) / 2 + 0.12})`, offset: 0.55 },
        { transform: `translate(${to.left}px, ${to.top}px) scale(${scale})` },
    ], { duration: ms / view.speed, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)', fill: 'forwards' });
    return anim.finished.then(() => ghost.remove(), () => ghost.remove());
}
/**
 * A card that is already on screen travels to a new place as itself and where it is: the same element, still inside
 * its parent, moved by a transform alone. Its picture, frame, number and name are one piece, nothing is rebuilt,
 * re-parented or re-decoded on the way, and it keeps every size its parent gave it. One straight, eased move on the
 * compositor: no arc, no overshoot.
 */
function flyCard(card, to, ms = 560, landed = () => undefined) {
    // Its entrance is over, or is cut short here: the card is measured at rest, at its real size, never mid-turn.
    card.style.animation = 'none';
    card.style.transformOrigin = '0 0';
    const from = card.getBoundingClientRect();
    if (reducedMotion() || !from.width || !to.width) {
        landed();
        return Promise.resolve();
    }
    card.classList.add('is-flight');
    const anim = card.animate([{ transform: 'translate3d(0, 0, 0) scale(1)' }, { transform: `translate3d(${to.left - from.left}px, ${to.top - from.top}px, 0) scale(${to.width / from.width})` }], { duration: ms / view.speed, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'forwards' });
    // On arrival the seat appears under the card and the card fades off it, so the hand-over has no pop.
    return anim.finished.then(() => {
        landed();
        return card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).finished.then(() => undefined, () => undefined);
    }, () => landed());
}
/* --------------------------------------------------------------------------
   2. Painting
   -------------------------------------------------------------------------- */
const SCREENS = ['START', 'PLAYER_SETUP', 'READY_CHECK', 'COLD_OPEN', 'TEAM_DRAFT', 'HUB', 'INTERLUDE', 'FINALE'];
/** The three phases of a game share one screen. */
const screenFor = (phase) => (phase === 'ROUND_INTRO' || phase === 'ROUND_PLAY' || phase === 'ROUND_RESULT' ? 'ROUND' : SCREENS.includes(phase) ? phase : 'LATER');
const sig = new Map();
const changed = (key, value) => {
    if (sig.get(key) === value)
        return false;
    sig.set(key, value);
    return true;
};
function paint() {
    const s = state();
    const screen = view.holdScreen ?? screenFor(s.phase);
    app.dataset['phase'] = s.phase;
    if (changed('screen', screen))
        for (const el of document.querySelectorAll('.screen'))
            el.hidden = el.dataset['screen'] !== screen;
    paintStage(s, screen);
    paintHud();
    paintLineup(s, screen);
    if (screen === 'PLAYER_SETUP')
        paintSetup(s);
    if (screen === 'READY_CHECK')
        paintReady(s);
    if (screen === 'TEAM_DRAFT')
        paintDraft(s);
    if (screen === 'HUB')
        paintHub(s);
    if (screen === 'ROUND')
        paintRound(s);
    if (screen === 'INTERLUDE')
        paintBoard(s);
    if (screen === 'FINALE')
        paintFinale(s);
    paintDock(s, screen);
    paintRail(s);
    paintPause(s);
    refit();
}
/**
 * Everything that is sized by measuring. Runs after each paint and again whenever the scene changes size
 * (a caption wrapping to a third line, the keyboard, a rotation), so cards are always as large as the room allows.
 */
function refit() {
    const s = state();
    const screen = document.querySelector('.screen:not([hidden])')?.dataset['screen'];
    if (screen === 'READY_CHECK')
        layoutReady();
    if (screen === 'TEAM_DRAFT')
        for (const t of TEAM_IDS)
            fitChips($(t === 'A' ? 'teamA' : 'teamB'), teamPlayers(s, t).length, 150);
    if (screen === 'HUB')
        for (const t of TEAM_IDS)
            fitChips($(t === 'A' ? 'hubA' : 'hubB'), teamPlayers(s, t).length, 130);
    // Wherever the host is asked to tap a contestant, and on the podium.
    const showing = document.querySelector('.screen:not([hidden])');
    for (const grid of showing?.querySelectorAll('#pickA, #pickB') ?? [])
        if (grid.getClientRects().length)
            fitChips(grid, grid.children.length, 120);
    for (const cast of showing?.querySelectorAll('#podiumCast, #podiumMvp') ?? [])
        if (cast.getClientRects().length)
            fitChips(cast, cast.children.length, Math.round(Math.max(170, window.innerWidth * 0.14)), true);
    fitNames();
    followSpot();
}
/**
 * Name plates never cut a name short. CSS sizes them from the name's length; this measures what the phone's own
 * font actually did and shrinks the few that still overflow. All reads first, then all writes: one layout pass.
 */
function fitNames() {
    const plates = [...document.querySelectorAll('.app .pchip__name')].filter((el) => el.getClientRects().length > 0);
    for (const el of plates)
        el.style.fontSize = '';
    const shrink = plates.map((el) => (el.scrollWidth > el.clientWidth + 0.5 ? { el, to: (parseFloat(getComputedStyle(el).fontSize) * el.clientWidth) / el.scrollWidth } : null));
    for (const x of shrink)
        if (x)
            x.el.style.fontSize = `${Math.max(6.5, Math.floor(x.to * 10) / 10)}px`;
}
/* ---- the follow-spot: a cone of light behind whoever is active, and a pool where they stand ---- */
let spotTimer = 0;
function aimSpot() {
    const spot = $('spot');
    const target = [...document.querySelectorAll('[data-spot]')].find((el) => el.getClientRects().length > 0);
    if (!target) {
        spot.dataset['on'] = '0';
        return;
    }
    const r = target.getBoundingClientRect();
    spot.style.setProperty('--sx', `${Math.round(r.left + r.width / 2)}px`);
    spot.style.setProperty('--sy', `${Math.round(r.bottom + r.height * 0.05)}px`);
    // A small card gets a wide cone around it. A large one already fills the beam, so only its edges show.
    spot.style.setProperty('--sw', `${Math.round(r.width > 130 ? r.width * 1.32 : Math.max(r.width * 2.1, 96))}px`);
    spot.dataset['on'] = '1';
}
/** Aim now, and once more after pop-ins and flights have landed. */
function followSpot() {
    aimSpot();
    clearTimeout(spotTimer);
    spotTimer = window.setTimeout(aimSpot, 540);
}
/** One contestant steps forward for a moment: scaled up and lit, while the rest of the group dims and steps back. */
function stepForward(el, group, ms) {
    el.classList.add('is-active');
    el.dataset['spot'] = '';
    group.dataset['focus'] = 'on';
    followSpot();
    window.setTimeout(() => {
        el.classList.remove('is-active');
        delete el.dataset['spot'];
        if (!group.querySelector('.is-active'))
            group.dataset['focus'] = 'off';
        followSpot();
    }, ms);
}
const backdropMissing = new Set();
function setBackdrop(candidates, artFlag) {
    if (!changed('backdrop', candidates.join('|')))
        return;
    const img = $('backdrop');
    const tryNext = (i) => {
        const src = candidates[i];
        if (src && backdropMissing.has(src))
            return tryNext(i + 1);
        if (!src) {
            img.hidden = true;
            app.dataset['backdrop'] = 'painted';
            delete app.dataset['art'];
            return;
        }
        const probe = new Image();
        probe.onload = () => {
            if (sig.get('backdrop') !== candidates.join('|'))
                return;
            img.src = src;
            img.hidden = false;
            app.dataset['backdrop'] = 'image';
            if (i === 0 && artFlag)
                app.dataset['art'] = artFlag;
            else
                delete app.dataset['art'];
        };
        probe.onerror = () => {
            backdropMissing.add(src);
            tryNext(i + 1);
        };
        probe.src = src;
    };
    tryNext(0);
}
function paintStage(s, screen) {
    // One scene per page. Each falls back along its chain until a file exists (see PAGES in games.ts).
    const game = gameAt(Math.min(s.session.currentRoundIndex, GAME_ORDER.length - 1)).type;
    const pageKey = screen === 'START' ? 'start' : screen === 'PLAYER_SETUP' ? 'entry' : screen === 'READY_CHECK' ? 'ready'
        : screen === 'COLD_OPEN' ? (s.coldOpen.step === 'COUNTDOWN' ? 'countdown' : 'intro') : screen === 'TEAM_DRAFT' ? 'draft'
            : screen === 'INTERLUDE' ? (s.swapWindows.some((w) => w.status === 'HUDDLE') ? 'swap' : 'scoreboard') : screen === 'HUB' ? 'scoreboard'
                : screen === 'FINALE' ? 'winner' : s.phase === 'ROUND_INTRO' && s.sellOffers.at(-1)?.status === 'LOBBY' ? 'sell' : game;
    if (pageKey === 'start')
        setBackdrop([OPENING_ART, ...backdropChain('start')], 'opening');
    else
        setBackdrop(backdropChain(pageKey), '');
    app.dataset['dim'] = settings.dimStage ? 'on' : 'off';
    app.dataset['renders'] = settings.renderStyle === '3D' ? '3d' : 'pixel';
    app.classList.toggle('rm', reducedMotion());
    // Kaden's nine tracks follow the nine scenes: 1 opening, 2 to 7 the games, 8 between games, 9 the winner.
    if (view.unlocked)
        audio.music.playBackdrop(screen === 'ROUND' ? sceneNumber(GAME_SCENE[game]) : screen === 'HUB' || screen === 'INTERLUDE' ? 8 : screen === 'FINALE' ? 9 : 1);
}
function paintHud() {
    const muted = settings.muted;
    $('audioChip').setAttribute('aria-pressed', String(muted));
    const status = view.unlocked ? director.status() : 'VOICE';
    $('audioChip').setAttribute('aria-label', muted ? 'Sound is muted. Tap to unmute.' : status !== 'VOICE' ? `${STATUS_LABEL[status]}. Tap to mute all sound.` : 'Tap to mute all sound.');
    document.getElementById('audioIcon').setAttribute('href', muted ? '#i-mute' : '#i-sound');
    $('audioText').textContent = muted ? 'Muted' : view.unlocked ? STATUS_LABEL[director.status()] : 'Tap Start for sound';
    // Words only before the first tap, on the opening screen, where there is room for them. During the show the
    // control stays a small round button so it never covers a title, a header or a list; a dot marks trouble, and
    // the notice that explains it is shown once as a toast.
    $('audioChip').dataset['alert'] = !view.unlocked && !muted ? '1' : '0';
    $('audioChip').dataset['warn'] = !muted && status !== 'VOICE' ? '1' : '0';
}
function paintLineup(s, screen) {
    const el = $('lineup');
    const show = (screen === 'PLAYER_SETUP' || screen === 'READY_CHECK' || (screen === 'COLD_OPEN' && s.coldOpen.step === 'COUNTDOWN')) && s.players.length > 0;
    el.hidden = !show;
    if (!show)
        return;
    if (!changed('lineup', s.players.map((p) => `${p.id}:${p.nickname}:${p.number}`).join(',')))
        return;
    const had = new Set([...el.querySelectorAll('.pchip')].map((n) => n.dataset['player']));
    el.replaceChildren(...s.players.map((p) => {
        const c = playerChip(p, { team: null });
        if (!had.has(p.id) && view.arriving === p.id)
            c.classList.add('is-arriving');
        return c;
    }));
}
function setScanner(mode, pending = null) {
    const scanner = $('scanner');
    scanner.dataset['state'] = mode;
    scanner.toggleAttribute('data-spot', mode === 'match');
    followSpot();
    const stamp = $('scanStamp');
    stamp.hidden = mode === 'idle' || mode === 'scanning';
    stamp.className = `stamp${mode === 'match' ? '' : ' stamp--no'}`;
    stamp.replaceChildren(icon(mode === 'match' ? 'i-check' : 'i-cross'), mode === 'match' ? 'Identified' : mode === 'dupe' ? 'Already in' : 'No match');
    if (mode === 'match' && pending?.kind === 'MATCH') {
        const f = $('scanFace');
        // Decided once, at the reveal: the sprite if its sheet is ready, otherwise the rendering, and no swap after that.
        if (f.dataset['roster'] !== pending.rosterId) {
            if (sprites.get(renderStem(pending.rosterId)))
                delete f.dataset['hold'];
            else
                f.dataset['hold'] = '1';
        }
        face(f, pending.rosterId, pending.fullName);
    }
    if (mode === 'idle') {
        const f = $('scanFace');
        f.replaceChildren();
        f.classList.remove('is-spriting', 'has-pic');
        delete f.dataset['roster'];
        delete f.dataset['hold'];
    }
}
function paintSetup(s) {
    const scr = document.querySelector('.screen--setup');
    const pending = s.setup.pending;
    scr.dataset['step'] = view.setupStep === 'result' || view.setupStep === 'scan' ? (view.setupStep === 'scan' ? 'scan' : 'result') : 'entry';
    $('entryLabel').textContent = view.setupStep === 'nick' ? 'Your nickname' : 'Enter your name';
    $('nameInput').placeholder = view.setupStep === 'nick' ? 'Nickname' : 'Name';
    $('scanBtn').textContent = view.setupStep === 'nick' ? 'Join' : 'Scan';
    const result = $('entryResult');
    result.hidden = !(pending && (view.setupStep === 'result' || view.setupStep === 'scan'));
    if (pending && !result.hidden) {
        $('resultName').textContent = pending.kind === 'MATCH' ? pending.fullName : pending.entered;
        const nick = $('resultNick');
        if (view.setupStep === 'result' && pending.kind === 'MATCH' && pending.hasRosterNickname) {
            nick.hidden = false;
            nick.textContent = `${pending.suggestedNickname}?`;
        }
        else
            nick.hidden = true;
    }
}
let qrShown = null;
function paintReady(s) {
    const nonce = s.ready.nonce;
    if (nonce && qrShown?.nonce !== nonce) {
        const code = qrEncode(readyPayload(nonce));
        qrShown = { nonce, code };
        const canvas = $('qrCanvas');
        const quiet = 4;
        const cells = QR_SIZE + quiet * 2;
        const px = 10;
        canvas.width = canvas.height = cells * px;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000';
        for (let y = 0; y < QR_SIZE; y++)
            for (let x = 0; x < QR_SIZE; x++)
                if (code.modules[y * QR_SIZE + x])
                    ctx.fillRect((x + quiet) * px, (y + quiet) * px, px, px);
    }
    const box = $('scanBox');
    box.dataset['state'] = view.cam;
    const hint = {
        off: 'Host: start the scanner, then point this phone at the TV.',
        on: 'Point the back camera at the code on the TV.',
        sight: 'Code in sight. Hold steady…',
        locked: 'Host verified!',
        denied: 'No camera here. Hold the button to confirm you are ready.',
    };
    $('scanHint').textContent = hint[view.cam];
}
function paintDraft(s) {
    const scr = document.querySelector('.screen--draft');
    const ceremony = s.draft.status === 'GENERATED';
    scr.dataset['step'] = s.draft.status === 'REVEALED' ? 'review' : ceremony ? 'ceremony' : 'idle';
    const shown = new Set(ceremony ? s.draft.revealOrder.slice(0, view.revealed) : s.players.map((p) => p.id));
    for (const t of TEAM_IDS) {
        const list = teamPlayers(s, t).filter((p) => shown.has(p.id));
        $(t === 'A' ? 'countA' : 'countB').textContent = String(list.length);
        const grid = $(t === 'A' ? 'teamA' : 'teamB');
        if (!changed(`draft${t}`, list.map((p) => p.id).join(',') + `|${view.picked}|${s.draft.status}`))
            continue;
        const had = new Set([...grid.querySelectorAll('.pchip')].map((n) => n.dataset['player']));
        grid.replaceChildren(...list.map((p) => {
            const c = playerChip(p, { button: s.draft.status === 'REVEALED', picked: view.picked === p.id });
            if (!had.has(p.id) && ceremony && $('draftMid').dataset['flying'] !== p.id)
                c.classList.add('is-in');
            if (s.draft.status === 'REVEALED')
                c.addEventListener('click', () => pickForSwap(p.id));
            return c;
        }));
    }
    $('lockStamp').hidden = s.draft.status !== 'LOCKED';
    if (!ceremony)
        $('draftCard').hidden = true;
    $('draftMid').dataset['card'] = $('draftCard').hidden ? '0' : '1';
    scr.dataset['focus'] = view.picked && s.draft.status === 'REVEALED' ? 'on' : 'off';
    followSpot();
}
/** The ready code spans the scene and caption rows, so its side is measured: scene top to lineup top. */
function layoutReady() {
    // Upright, the code simply takes the width; the measuring below is for a wide stage.
    if (window.innerHeight > window.innerWidth)
        return void app.style.removeProperty('--qr');
    const scene = $('scene').getBoundingClientRect();
    const lineup = $('lineup');
    const floor = lineup.hidden ? $('captions').getBoundingClientRect().bottom : lineup.getBoundingClientRect().top;
    const cs = getComputedStyle(app);
    const gap = parseFloat(cs.rowGap) || 6;
    const side = Math.max(96, Math.floor(floor - scene.top - gap * 2.4));
    const fits = scene.width * 0.46;
    app.style.setProperty('--qr', `${Math.min(side, fits)}px`);
}
/** Size the chips in a panel so every contestant fits: the largest square that packs n of them. */
function fitChips(grid, n, maxPx, preferWide = false) {
    grid.style.removeProperty('--cols');
    grid.style.removeProperty('--cgap');
    const W = grid.clientWidth;
    const H = grid.clientHeight;
    if (!W || !H || !n)
        return;
    const cs = getComputedStyle(grid);
    const gx = parseFloat(cs.columnGap) || 6;
    const gy = parseFloat(cs.rowGap) || 6;
    let best = 20;
    let bestCols = n;
    for (let cols = 1; cols <= n; cols++) {
        const rows = Math.ceil(n / cols);
        // A chip is its face plus a name plate: about 1.3 faces tall. The team ring needs 4 px of air.
        const size = Math.min((W - (cols - 1) * gx) / cols - 4, (H - (rows - 1) * gy) / rows / 1.3 - 2, maxPx);
        // On the podium a single line wins a tie: winners stand side by side when that costs them no size.
        if (size > best + 0.5 || (preferWide && size >= best - 0.5 && size > 20)) {
            best = Math.max(best, size);
            bestCols = cols;
        }
    }
    // Even rows: 7 contestants sit 4 + 3, not 6 + 1.
    const rows = Math.ceil(n / bestCols);
    const cols = Math.ceil(n / rows);
    const size = Math.floor(best);
    // Cards are touch targets during the trade. When they must draw under 56 px, the gap between them widens
    // so that card plus gap is still 56: each card's target reaches halfway into the gap on either side.
    const air = Math.max(gx, 57 - size);
    grid.style.setProperty('--chip', `${size}px`);
    grid.style.setProperty('--cols', String(cols));
    grid.style.setProperty('--cgap', `${cols * size + (cols - 1) * air <= W ? air : gx}px`);
}
function paintHub(s) {
    const sb = scoreboard(s);
    const g = gameAt(Math.min(s.session.currentRoundIndex, GAME_ORDER.length - 1));
    if (changed('hubNext', `${g.type}|${sb.A}|${sb.B}|${s.rounds.map((r) => `${r.status}${r.sale ? 's' : ''}`).join('')}`)) {
        $('nextTitle').textContent = g.title;
        $('nextScoring').textContent = `${g.scoring}`;
        $('nextSupplies').replaceChildren(...g.supplies.map((x) => h('li', { text: x })));
        $('runOfShow').replaceChildren(...runOfShow().map((r, i) => h('li', { class: i < s.session.currentRoundIndex ? 'is-done' : i === s.session.currentRoundIndex ? 'is-now' : '', 'aria-label': `Game ${r.game.number}: ${r.game.title}${r.sellBefore ? ', sell offer before it' : ''}${r.swapAfter ? ', team swap after it' : ''}` }, 
        // Every game in one row: a gift above a game means a sell offer before it, the arrows below mean a swap after it.
        r.sellBefore ? h('i', { class: 'sell' }, icon('i-gift')) : h('i', { class: 'none' }), h('b', { text: String(r.game.number) }), r.swapAfter ? h('i', { class: 'swap' }, icon('i-swap')) : null)));
    }
    for (const t of TEAM_IDS) {
        const list = teamPlayers(s, t);
        if (!changed(`hub${t}`, list.map((p) => `${p.id}${p.active ? '' : 'x'}`).join(',')))
            continue;
        $(t === 'A' ? 'hubA' : 'hubB').replaceChildren(...list.map((p) => playerChip(p)));
        $(t === 'A' ? 'hubCountA' : 'hubCountB').textContent = String(list.filter((p) => p.active).length);
    }
}
let dockNow = { primary: null, left: [], right: [] };
function dockFor(s, screen) {
    const none = { primary: null, left: [], right: [] };
    const n = s.players.length;
    switch (screen) {
        case 'START':
            return {
                primary: { label: 'Start the show', run: startShow },
                left: [{ label: 'Sound check', kind: 'cream', icon: 'i-sound', run: soundCheck }],
                right: [{ label: `Reduce motion: ${view.reduceMotion ? 'on' : 'off'}`, kind: 'cream', run: () => setSettings({ reduceMotion: !view.reduceMotion }) }],
            };
        case 'PLAYER_SETUP': {
            const pending = s.setup.pending;
            const done = { label: `Lineup done (${n})`, kind: 'cream', run: lineupDone };
            if (view.setupStep === 'scan')
                return none;
            if (view.setupStep === 'nick')
                return { ...none, primary: { label: 'Use this nickname', run: () => $('entryForm').requestSubmit() } };
            if (view.setupStep === 'result' && pending) {
                if (pending.kind !== 'MATCH')
                    return { ...none, primary: { label: pending.kind === 'MISMATCH' ? 'Try again' : 'Next contestant', run: retryEntry } };
                const first = firstName(pending.fullName);
                const nick = pending.suggestedNickname;
                const differs = pending.hasRosterNickname && nick !== first;
                return {
                    primary: { label: differs ? `Call me ${nick}` : `Join as ${nick}`, icon: 'i-check', run: () => confirmJoin(nick) },
                    left: differs ? [{ label: `Keep ${first}`, kind: 'cream', run: () => confirmJoin(first) }] : [],
                    right: [{ label: 'Type another', kind: 'cream', run: nickMode }],
                };
            }
            return { primary: { label: n ? 'Next contestant' : 'Enter a name', run: focusName }, left: [], right: n ? [done] : [] };
        }
        case 'READY_CHECK': {
            const back = { label: 'Add someone', kind: 'cream', run: reopenLineup };
            if (view.busy === 'cold.ready')
                return none;
            const startNow = { label: 'Start', icon: 'i-check', run: () => hostReady('MANUAL') };
            if (view.cam === 'denied')
                return { primary: startNow, left: [back], right: [] };
            if (view.cam === 'off')
                return { primary: startNow, left: [back], right: [{ label: 'Start scanner', kind: 'cream', icon: 'i-camera', run: () => void startCamera() }] };
            return { primary: startNow, left: [back], right: [{ label: 'Scanning…', kind: 'cream', run: () => undefined, disabled: true }] };
        }
        case 'TEAM_DRAFT':
            if (view.draftError)
                return { ...none, primary: { label: 'Run the delegation again', run: goDraft } };
            if (s.draft.status !== 'REVEALED' || view.busy === 'draft.lock' || view.busy === 'draft.ceremony')
                return none;
            return { primary: { label: 'Lock teams', icon: 'i-lock', run: lockTeams }, left: [{ label: 'Hold: re-roll', kind: 'cream', hold: 1200, run: reroll }], right: [] };
        case 'HUB': {
            const g = gameAt(s.session.currentRoundIndex);
            return { primary: g ? { label: `Start game ${g.number}`, run: startGame } : null, left: ['pillA'], right: ['pillB'] };
        }
        case 'ROUND':
            return roundDock(s);
        case 'INTERLUDE':
            return boardDock(s);
        case 'FINALE':
            return finaleDock(s);
        default:
            return none;
    }
}
/** The tracker stays in the lower third through every game: score plaques at the ends, the game's controls between them. */
const withPills = (primary, left = [], right = []) => ({ primary, left: ['pillA', ...left], right: [...right, 'pillB'] });
function roundDock(s) {
    const round = currentRound(s);
    const p = round?.play;
    if (!round)
        return withPills(null);
    if (gv.step === 'sell') {
        const offer = s.sellOffers.find((o) => o.roundId === round.id);
        if (offer?.status === 'LOBBY')
            return withPills(null, [{ label: 'No deal', kind: 'cream', run: () => decideSell('REFUSE') }], [{ label: 'Sell it', icon: 'i-gift', run: () => decideSell('ACCEPT') }]);
        // Decided, or nobody could be offered it: if the narration was cut short, the rules are one tap away.
        return view.busy || !offer ? withPills(null) : withPills({ label: 'Continue', run: () => void flowRules() });
    }
    if (gv.step === 'ready')
        return withPills({ label: 'Begin', icon: 'i-check', run: beginPlay });
    // If narration was cut short (an Undo, a correction in the host menu), the step still has its way forward.
    if (!view.busy && s.phase === 'ROUND_INTRO') {
        const offer = s.sellOffers.find((o) => o.roundId === round.id);
        if (gv.step === 'rules' && round.rulesStartedAt !== null)
            return withPills({ label: 'Begin', icon: 'i-check', run: beginPlay });
        if (gv.step === 'title')
            return withPills({ label: 'Continue', run: () => void (round.index >= RULES.sell.firstRoundIndex && !offer ? flowSell() : flowRules()) });
    }
    if (gv.step === 'result')
        return view.busy === 'round.result' ? withPills(null) : withPills({ label: round.index === GAME_ORDER.length - 1 ? 'To the finale' : 'Leaderboard', icon: 'i-trophy', run: finishRound });
    if (gv.step !== 'play' || !p)
        return withPills(null);
    if (p.done)
        return view.busy ? withPills(null) : withPills({ label: 'Show the result', run: () => void flowResult([]) });
    if (gv.pick)
        return withPills(gv.pick.primary ?? null, gv.pick.left ?? [], gv.pick.right ?? []);
    switch (p.kind) {
        case 'RPS': {
            const m = rpsCurrent(p)?.match;
            return m ? withPills({ label: 'Tie', kind: 'cream', run: () => rpsThrow('tie') }, [{ label: nick(m.a), kind: teamOfPlayer(m.a) === 'A' ? 'red' : 'green', run: () => rpsThrow('a') }], [{ label: nick(m.b), kind: teamOfPlayer(m.b) === 'A' ? 'red' : 'green', run: () => rpsThrow('b') }]) : withPills(null);
        }
        case 'CUP':
            if (p.turn === null)
                return withPills(null, [{ label: 'Go second', kind: 'cream', run: () => cupOrder(false) }], [{ label: 'Go first', run: () => cupOrder(true) }]);
            // If the narration that leads to the next question was cut short, the question is one tap away.
            if (!view.busy && p.crediting)
                return withPills({ label: 'Who called it?', run: cupAskCredit });
            if (!view.busy && p.picks.length === 2)
                return withPills({ label: 'Open the boxes', run: cupReveal });
            return withPills(null);
        case 'SNIPER':
            return withPills({ label: 'Hit', icon: 'i-check', run: () => sniperThrow('HIT') }, [{ label: 'Miss', kind: 'cream', run: () => sniperThrow('MISS') }], [{ label: 'Fault', kind: 'cream', run: () => sniperThrow('FAULT') }]);
        case 'TTT':
            // The board is real and in the room, and the game runs itself. The host taps one thing: who won.
            if (p.done)
                return withPills(null);
            return withPills({ label: round.sale ? 'Draw' : 'Draw: 5 each', kind: 'cream', run: () => tttWin('DRAW') }, [{ label: round.sale ? `${TEAMS.A.short} wins` : `${TEAMS.A.short} wins 7-3`, kind: 'red', run: () => tttWin('A') }], [{ label: round.sale ? `${TEAMS.B.short} wins` : `${TEAMS.B.short} wins 7-3`, kind: 'green', run: () => tttWin('B') }]);
        case 'PONG':
            return withPills(null, [{ label: 'Off: 0', kind: 'cream', run: () => pongRoll(0) }, { label: '1 point', kind: 'cream', run: () => pongRoll(1) }], [{ label: '2 points', kind: 'cream', run: () => pongRoll(2) }, { label: '3 points', run: () => pongRoll(3) }]);
        case 'HANDS':
            if (p.done)
                return withPills(null);
            if (p.stage === 'READY')
                return view.busy === 'g7.leg' ? withPills(null) : withPills({ label: 'Start 15 seconds', run: handsGo });
            if (p.stage === 'RUN')
                return gameClock(s) ? withPills(null, [{ label: 'Time now', kind: 'cream', run: () => handsTime(false) }]) : withPills({ label: 'Restart 15 seconds', run: handsRestart }, [{ label: 'Leg over', kind: 'cream', run: () => handsTime(false) }]);
            return withPills({ label: 'Lock the count', icon: 'i-lock', run: handsCount });
        case 'WRAP':
            // PICK is a tap on a contestant: it lives in gv.pick. If that question was lost (an Undo, a Replay), bring it back.
            if (p.stage === 'PICK')
                return view.busy ? withPills(null) : withPills({ label: 'Choose the gifts', run: wrapPrompt });
            if (p.stage === 'RUN')
                return gameClock(s) ? withPills(null, [{ label: 'Stop: judge now', kind: 'cream', run: () => wrapTime(false) }]) : withPills({ label: 'Restart 2:00', run: wrapRestart }, [{ label: 'Judge now', kind: 'cream', run: () => wrapTime(false) }]);
            if (view.busy === 'g8.time')
                return withPills(null);
            return withPills({ label: round.sale ? 'Tie' : 'Tie: 5 each', kind: 'cream', run: () => wrapVerdict('TIE') }, [{ label: round.sale ? `${TEAMS.A.short} wins` : `${TEAMS.A.short} wins 7-3`, kind: 'red', run: () => wrapVerdict('A') }], [{ label: round.sale ? `${TEAMS.B.short} wins` : `${TEAMS.B.short} wins 7-3`, kind: 'green', run: () => wrapVerdict('B') }]);
        case 'MIC':
            if (p.stage === 'READY')
                return view.busy ? withPills(null) : withPills({ label: 'Show the word', run: micReveal });
            if (p.stage === 'SING')
                return withPills({ label: 'Correct', icon: 'i-check', run: () => micVerdict('CORRECT') }, [{ label: 'No song: steal', kind: 'cream', run: () => micVerdict('WRONG') }], [{ label: 'Too slow: steal', kind: 'cream', run: () => micVerdict('SLOW') }]);
            // Steal pending, but the question is not on screen (an Undo, a Replay): bring it back.
            return view.busy ? withPills(null) : withPills({ label: 'Rule the steal', run: micPrompt });
    }
}
function boardDock(s) {
    const it = s.interlude;
    if (!it)
        return withPills(null);
    if (it.steps[it.index] !== 'SWAP') {
        if (view.busy === 'board.open')
            return withPills(null);
        const next = gameAt(s.session.currentRoundIndex);
        return withPills({ label: it.steps.includes('SWAP') ? 'To the swap' : next ? `On to game ${next.number}` : 'Next', icon: it.steps.includes('SWAP') ? 'i-swap' : undefined, run: boardNext });
    }
    const w = s.swapWindows.find((x) => x.afterRoundIndex === it.afterRoundIndex);
    if (!w || view.busy === 'swap.done' || view.busy === 'swap.open')
        return withPills(null);
    if (w.status !== 'HUDDLE')
        return withPills({ label: 'Next', run: boardNext });
    const both = Boolean(w.nominations.A && w.nominations.B);
    const timeUp = timerRemaining(s.timers[`swap:${w.id}`], Date.now()) <= 0;
    return withPills(both ? { label: 'Make the swap', icon: 'i-swap', run: swapConfirm } : timeUp ? { label: 'North Pole chooses', run: swapConfirm } : { label: 'Waiting for both', run: () => undefined, disabled: true });
}
function finaleDock(s) {
    const tb = s.tiebreak;
    const w = winnerStage(s);
    if (gv.photo || view.busy === 'finale.open' || view.busy === 'finale.sudden' || view.busy === 'finale.winner')
        return { primary: null, left: [], right: [] };
    // A correction in the host menu can level the score or break a tie at the very end: the stage follows the ledger.
    if (w.winner === 'TIE' && (!tb || gv.finale !== 'sudden'))
        return withPills({ label: 'Sudden death', run: () => void flowSudden() });
    if (w.winner !== 'TIE' && w.winner !== null && gv.finale !== 'podium' && gv.finale !== 'winner')
        return withPills({ label: 'Crown the winners', icon: 'i-trophy', run: () => void flowWinner() });
    if (w.winner === 'TIE' && tb) {
        if (tb.status === 'NOMINATING')
            return withPills({ label: 'Name both singers', run: () => undefined, disabled: true });
        if (tb.status === 'READY')
            return withPills({ label: 'Show the word', run: suddenReveal });
        return withPills({ label: 'Both at once', kind: 'cream', run: suddenAgain }, [{ label: `${TEAMS.A.short} wins`, kind: 'red', run: () => suddenDecide('A') }], [{ label: `${TEAMS.B.short} wins`, kind: 'green', run: () => suddenDecide('B') }]);
    }
    if (gv.finale !== 'podium')
        return withPills(null);
    return { primary: { label: 'Photo moment', icon: 'i-camera', run: photoMoment }, left: [{ label: 'Start over', kind: 'cream', run: confirmStartOver }], right: [] };
}
function pill(t, s) {
    const sb = scoreboard(s);
    const leads = sb.leader === t;
    return h('div', { class: `pill pill--${t}`, role: 'group', 'aria-label': `${TEAMS[t].name}: ${view.tracker[t]} points${leads ? ', leading' : ''}` }, h('span', { class: 'pill__badge' }, icon(TEAMS[t].icon)), h('span', { class: 'pill__body' }, 
    // In a busy dock the plaque shortens itself to "Santa" or "Grinch": the hat or heart and the pattern are still on its badge.
    h('span', { class: 'pill__name' }, h('span', { class: 'pill__extra', text: 'Team ' }), TEAMS[t].short, leads && view.tracker[t] === sb[t] ? h('span', { class: 'pill__extra', text: ' leads' }) : null), h('span', { class: 'pill__score', id: `score${t}`, text: String(view.tracker[t]) })));
}
function button(a, cls) {
    const b = h('button', { class: `btn btn--${a.kind ?? 'gold'} ${cls}${a.hold ? ' btn--hold' : ''}`, type: 'button', disabled: a.disabled ?? false }, a.icon ? icon(a.icon) : null, a.label);
    if (a.hold)
        bindHold(b, a.hold, a.run);
    else
        b.addEventListener('click', a.run);
    return b;
}
function paintDock(s, screen) {
    dockNow = dockFor(s, screen);
    const key = (d) => JSON.stringify([d.primary && [d.primary.label, d.primary.disabled, d.primary.hold], d.left.map((x) => (typeof x === 'string' ? x : x.label)), d.right.map((x) => (typeof x === 'string' ? x : x.label)), view.tracker, scoreboard(s).leader]);
    app.dataset['dock'] = dockNow.primary || dockNow.left.length || dockNow.right.length ? 'on' : 'none';
    if (!changed('dock', key(dockNow)))
        return;
    const old = $('primary');
    if (dockNow.primary) {
        const b = button(dockNow.primary, 'btn--primary');
        b.id = 'primary';
        old.replaceWith(b);
    }
    else {
        const b = h('button', { class: 'btn btn--gold btn--primary', id: 'primary', type: 'button', hidden: true });
        old.replaceWith(b);
    }
    const side = (items) => items.map((x) => (x === 'pillA' ? pill('A', s) : x === 'pillB' ? pill('B', s) : button(x, 'btn--small')));
    $('dockLeft').replaceChildren(...side(dockNow.left));
    $('dockRight').replaceChildren(...side(dockNow.right));
    $('dockLeft').classList.toggle('has-pill', dockNow.left.includes('pillA'));
    $('dockRight').classList.toggle('has-pill', dockNow.right.includes('pillB'));
    $('dockLeft').parentElement.classList.toggle('is-busy', dockNow.left.length > 1 || dockNow.right.length > 1);
    // A main button with three rulings beside it (Tic Tac Toe: Santa board, Draw, Grinch board) has to fit a small phone too.
    $('dockLeft').parentElement.classList.toggle('is-crowded', dockNow.primary !== null && dockNow.left.length + dockNow.right.length >= 5);
}
function paintRail(s) {
    const label = undoLabel(s);
    const undo = $('btnUndo');
    undo.hidden = !label;
    if (label)
        undo.setAttribute('aria-label', `Undo ${label}`);
    $('btnFreeze').hidden = s.phase === 'START';
}
function paintPause(s) {
    const el = $('pauseOverlay');
    const was = el.hidden;
    el.hidden = !s.pause;
    if (!s.pause)
        return;
    const copy = {
        HOST_FREEZE: ['Frozen', 'Everyone hold. Timers, commands and the announcer have stopped.', 'Resume the show'],
        HOST_PAUSE: ['Paused', 'Take a breath. Nothing moves until you say so.', 'Resume the show'],
        HIDDEN: ['Paused', 'The app was hidden, so the show paused itself.', 'Resume the show'],
        BACK_GESTURE: ['Paused', 'A back swipe was ignored. The show is right where you left it.', 'Resume the show'],
        RECOVERED: ['Recovered', 'The page reloaded. Same teams, same scores, nothing restarted.', 'Resume the show'],
        TAB_CONFLICT: ['Two tabs', 'This show is also open in another tab, and that one is ahead.', 'Load the latest show'],
    };
    const [stamp, text, go] = copy[s.pause.reason] ?? copy['HOST_PAUSE'];
    $('pauseStamp').textContent = stamp;
    $('pauseText').textContent = text;
    $('resumeBtn').textContent = go;
    $('endGameBtn').hidden = !canEndNight(s) || s.pause.reason === 'TAB_CONFLICT';
    if (was)
        $('resumeBtn').focus({ preventScroll: true });
}
/** Move the score pills to the ledger's totals. Called by the points beat, never before it. */
function syncTracker() {
    const sb = scoreboard(state());
    const before = { ...view.tracker };
    view.tracker = { A: sb.A, B: sb.B };
    paint();
    for (const t of TEAM_IDS) {
        if (before[t] === sb[t])
            continue;
        const el = document.getElementById(`score${t}`);
        el?.classList.remove('is-bump');
        void el?.offsetWidth;
        el?.classList.add('is-bump');
    }
}
/* ---- captions ---- */
const spokenLog = [];
function onCaption(e) {
    const p = $('captionText');
    p.textContent = e.text;
    p.classList.remove('is-new');
    void p.offsetWidth;
    p.classList.add('is-new');
    // A screen reader hears the announcer already. Only read captions aloud when no voice is saying them.
    $('captions').setAttribute('aria-live', e.spoken ? 'off' : 'polite');
    spokenLog.push({ phase: state().phase, cueId: e.cueId, text: e.text, spoken: e.spoken });
    if (spokenLog.length > 400)
        spokenLog.shift();
}
function onStatus(_status, note) {
    if (note)
        notice(note, 'Captions are the official signal. Host menu, Sound, to retry the voice.');
    if (app)
        paintHud();
}
/* --------------------------------------------------------------------------
   3. Flow
   -------------------------------------------------------------------------- */
async function play(seq) {
    const at = view.resumeAt?.segment === seq.id ? view.resumeAt.beat : 0;
    view.resumeAt = null;
    view.busy = seq.id;
    view.lastSeq = seq;
    view.lastSeqPhase = state().phase;
    if (view.unlocked)
        prepareAhead();
    paint();
    // The runner may only be held while the show itself is paused. A hold left behind by an interrupted Replay or
    // Resume line would otherwise leave every later step waiting for a Resume that never comes.
    if (runner.isPaused && !state().pause)
        runner.resume();
    const outcome = await runner.run(seq, at);
    if (outcome === 'cancelled') {
        // Whatever cut the narration short (a ruling tapped over a line), the dock is repainted
        // once the step is no longer busy, so the way forward it was hiding comes back.
        if (view.busy === seq.id) {
            view.busy = null;
            paint();
        }
        return false;
    }
    view.busy = null;
    paint();
    return true;
}
const say = (l) => void director.speak(l, { instruction: false });
/* ---- opening ---- */
let idleTimer = 0;
function idleLoop(cue, everyMs, still) {
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
        if (!still() || state().pause || runner.active)
            return;
        if (view.cam === 'on' || view.cam === 'sight')
            director.showCaption(line(cue));
        else
            say(line(cue));
        idleLoop(cue, everyMs, still);
    }, everyMs / view.speed);
}
function unlockAudio() {
    director.unlock();
    view.unlocked = true;
    void requestWake();
    void audio.loadClips().then(() => prepareAhead());
}
/**
 * Decode the recorded lines this part of the show is about to use, before they are needed: everything for entry,
 * scanning and the ready check up front, then the opening speech and the draft, then one game at a time.
 * Lines with a name or a number in them are prepared when their step starts (the beat runner does that).
 */
let preparedFor = '';
function prepareAhead() {
    const s = state();
    const round = currentRound(s);
    const groups = {
        START: ['OPEN-', 'APP-SOUND-', 'ENTRY-', 'APP-ENTRY-'],
        PLAYER_SETUP: ['ENTRY-', 'APP-ENTRY-', 'READY-', 'APP-READY-'],
        READY_CHECK: ['READY-', 'APP-READY-', 'INTRO-'],
        COLD_OPEN: ['INTRO-', 'APP-DRAFT-'],
        TEAM_DRAFT: ['APP-DRAFT-', 'BOARD-', 'APP-HUB-'],
        FINALE: ['FINALE-', 'APP-FINALE-', 'APP-END-'],
    };
    const prefixes = groups[s.phase] ?? ['BOARD-', 'APP-HUB-', 'SELL-', 'APP-SELL-', 'SWAP-', 'APP-SWAP-', ...(round ? [`${GAMES[round.gameType].cuePrefix}-`] : [])];
    const key = `${s.phase}|${prefixes.join()}`;
    if (key === preparedFor)
        return;
    preparedFor = key;
    director.prepare(Object.keys(SCRIPT).filter((id) => prefixes.some((x) => id.startsWith(x)) && !SCRIPT[id].includes('{')).map((id) => line(id)));
}
function soundCheck() {
    unlockAudio();
    director.playSfx('confirm');
    notice('Bluetooth speakers can lag.', 'The screen is the official signal.', 7000);
    void play({ id: 'start.check', beats: [{ line: line('APP-SOUND-01') }, { line: line('OPEN-01') }] }).then((ok) => {
        if (ok)
            idleLoop('OPEN-02', 20_000, () => state().phase === 'START');
    });
}
function startShow() {
    unlockAudio();
    clearTimeout(idleTimer);
    director.playSfx('confirm');
    if (!dispatch({ type: 'START_SHOW' }).ok)
        return;
    void flowWelcome();
}
async function flowWelcome() {
    view.setupStep = 'idle';
    const ok = await play({
        id: 'setup.welcome',
        beats: [
            { line: line('ENTRY-01'), sfx: 'whoosh', enter: () => setScanner('idle') },
            { line: line('ENTRY-02') },
        ],
    });
    if (ok && state().phase === 'PLAYER_SETUP' && !state().setup.welcomed)
        dispatch({ type: 'SETUP_WELCOMED' });
}
/* ---- contestant entry ---- */
function focusName() {
    runner.cancel();
    if (!state().setup.welcomed)
        dispatch({ type: 'SETUP_WELCOMED' });
    if (state().setup.pending)
        dispatch({ type: 'ENTRY_CANCEL' });
    view.setupStep = 'idle';
    setScanner('idle');
    const input = $('nameInput');
    input.value = '';
    paint();
    input.focus();
}
function submitName(raw) {
    runner.cancel();
    const r = store.dispatch({ type: 'ENTRY_SUBMIT', name: raw, playerId: uuid() });
    if (!r.ok) {
        notice(r.error.message, r.error.recovery);
        if (r.error.code === 'LINEUP_FULL')
            say(line('APP-ENTRY-FULL-01'));
        return;
    }
    $('nameInput').blur();
    void flowScan();
}
/** How long the scanner scans. A fixed length: it does not depend on the voice or on anything loading. */
const SCAN_MS = 2200;
async function flowScan() {
    const pending = state().setup.pending;
    if (!pending)
        return;
    view.setupStep = 'scan';
    // The scan runs on its own clock. The voice says "Scanning" alongside when it is ready; the scan never waits for it.
    if (pending.kind !== 'MISMATCH') {
        void prepareSprite(renderStem(pending.rosterId), true);
        warmPicture(pending.rosterId); // the stand-in, should the sheet be late
    }
    const beats = [{ line: line('ENTRY-03'), sfx: 'scan', enter: () => setScanner('scanning'), fixedMs: SCAN_MS }];
    if (pending.kind === 'MATCH') {
        const first = firstName(pending.fullName);
        beats.push({ line: named('ENTRY-04', 'nickname', first, pending.rosterId), sfx: 'success', holdMs: 250, enter: () => setScanner('match', pending) });
        if (pending.hasRosterNickname && pending.suggestedNickname !== first)
            beats.push({ line: named('ENTRY-05', 'nickname', pending.suggestedNickname, pending.rosterId), sfx: 'flip', enter: () => { view.setupStep = 'result'; paint(); } });
    }
    else if (pending.kind === 'MISMATCH') {
        beats.push({ line: line('ENTRY-07', { entered_name: pending.entered }), sfx: 'fail', holdMs: 350, enter: () => setScanner('mismatch') }, { line: line('ENTRY-08') });
    }
    else {
        beats.push({
            line: line('ENTRY-09', { nickname: pending.nickname }), sfx: 'fail',
            enter: () => {
                setScanner('dupe');
                const c = document.querySelector(`#lineup [data-player="${pending.playerId}"]`);
                c?.classList.remove('is-wiggle');
                void c?.offsetWidth;
                c?.classList.add('is-wiggle');
            },
        });
    }
    const settle = () => {
        view.setupStep = 'result';
        setScanner(pending.kind === 'MATCH' ? 'match' : pending.kind === 'MISMATCH' ? 'mismatch' : 'dupe', pending);
        paint();
    };
    if (await play({ id: 'setup.scan', beats, settle, reset: () => { view.setupStep = 'scan'; setScanner('idle'); paint(); } }))
        settle();
}
function retryEntry() {
    focusName();
}
function nickMode() {
    const pending = state().setup.pending;
    if (!pending || pending.kind !== 'MATCH')
        return;
    runner.cancel();
    view.setupStep = 'nick';
    paint();
    const input = $('nameInput');
    input.value = '';
    input.focus();
    say(line('APP-ENTRY-NICK-01'));
}
function confirmJoin(nickname) {
    const pending = state().setup.pending;
    if (!pending || pending.kind !== 'MATCH')
        return;
    runner.cancel();
    const from = $('scanner').querySelector('.scanner__card').getBoundingClientRect();
    const r = dispatch({ type: 'ENTRY_CONFIRM', nickname });
    if (!r.ok)
        return;
    const field = $('nameInput');
    field.blur();
    field.value = '';
    const s = state();
    const p = playerById(s, pending.playerId);
    view.setupStep = 'idle';
    const n = s.players.length;
    const half = Math.ceil(s.roster.length / 2);
    let follow = 'ENTRY-11';
    if (n === half && !s.setup.said.includes('half')) {
        follow = 'ENTRY-10';
        store.dispatch({ type: 'SETUP_SAID', key: 'half' });
    }
    else if (n === 8 && !s.setup.said.includes('eight')) {
        follow = 'ENTRY-12';
        store.dispatch({ type: 'SETUP_SAID', key: 'eight' });
    }
    const land = (instant) => {
        const target = document.querySelector(`#lineup [data-player="${p.id}"]`);
        setScanner('idle');
        view.arriving = null;
        if (!target)
            return;
        const arrive = () => {
            target.classList.remove('is-arriving');
            target.classList.add('is-in');
            stepForward(target, $('lineup'), 1900 / view.speed);
        };
        if (instant || reducedMotion())
            return arrive();
        const face = target.querySelector('.pchip__face') ?? target;
        const ghost = playerChip(p, { team: null });
        void fly(ghost, from, face.getBoundingClientRect()).then(arrive);
    };
    view.arriving = reducedMotion() ? null : p.id;
    paint();
    void play({
        id: 'setup.join',
        beats: [{ line: named('ENTRY-06', 'nickname', p.nickname, p.rosterId), sfx: 'pop', holdMs: 300, enter: ({ instant }) => land(instant) }, { line: line(follow) }],
    });
}
function lineupDone() {
    runner.cancel();
    const r = store.dispatch({ type: 'LINEUP_COMPLETE', nonce: randomNonce() });
    if (!r.ok) {
        notice(r.error.message, r.error.recovery);
        if (r.error.code === 'TOO_FEW')
            say(line('APP-ENTRY-MIN-01', { count_words: numberWords(MIN_PLAYERS) }));
        return;
    }
    view.cam = 'off';
    paint();
    void flowReady();
}
/* ---- host ready check and countdown ---- */
async function flowReady() {
    const s = state();
    const absent = s.roster.length > s.players.length;
    const sweep = () => {
        document.querySelectorAll('#lineup .pchip').forEach((c, i) => {
            c.classList.remove('is-in');
            c.style.animationDelay = `${i * 70}ms`;
            void c.offsetWidth;
            c.classList.add('is-in');
        });
    };
    const ok = await play({
        id: 'ready.open',
        beats: [...(absent ? [{ line: line('ENTRY-13') }] : []), { line: line('ENTRY-14'), sfx: 'chime', enter: sweep }, { line: line('READY-01'), sfx: 'whoosh' }],
    });
    if (ok)
        idleLoop('READY-02', 20_000, () => state().phase === 'READY_CHECK');
}
function reopenLineup() {
    stopCamera();
    runner.cancel();
    clearTimeout(idleTimer);
    if (!dispatch({ type: 'LINEUP_REOPEN' }).ok)
        return;
    view.setupStep = 'idle';
    paint();
    say(line('APP-READY-BACK-01'));
}
function hostReady(method) {
    const nonce = state().ready.nonce;
    if (!nonce)
        return;
    stopCamera();
    clearTimeout(idleTimer);
    runner.cancel();
    if (!dispatch({ type: 'HOST_READY', nonce, method }).ok)
        return;
    void flowCountdown();
}
async function flowCountdown() {
    const s = state();
    if (s.phase !== 'COLD_OPEN' || s.coldOpen.step !== 'COUNTDOWN')
        return;
    const timer = s.timers['cold.countdown'];
    if (!timer) {
        view.holdScreen = 'READY_CHECK';
        const ok = await play({ id: 'cold.ready', beats: [{ line: line('READY-03'), sfx: 'success', holdMs: 200, enter: () => $('qrCard').classList.add('is-done') }] });
        view.holdScreen = null;
        $('qrCard').classList.remove('is-done');
        if (!ok)
            return;
        dispatch({ type: 'TIMER_START', id: 'cold.countdown', durationMs: RULES.countdownMs });
        say(line('READY-04'));
    }
    else if (timer.status === 'EXPIRED_WHILE_CLOSED') {
        dispatch({ type: 'TIMER_ACK', id: 'cold.countdown' });
        return countdownOver();
    }
    else if (timer.status === 'EXPIRED')
        return countdownOver();
    $('countdown').hidden = false;
    $('intro').hidden = true;
    paint();
}
let lastCount = -1;
function tick() {
    requestAnimationFrame(tick);
    // This runs every frame for the whole night. Nothing that goes wrong in one frame may repeat as an error on every
    // frame after it: a failed frame is skipped, reported once, and the show carries on.
    try {
        tickBody();
    }
    catch (e) {
        if (!tickFailed)
            console.warn('A clock frame failed and was skipped.', e);
        tickFailed = true;
    }
}
let tickFailed = false;
function tickBody() {
    const s = state();
    paintRings(s, Date.now());
    const t = s.timers['cold.countdown'];
    if (!t || s.phase !== 'COLD_OPEN' || s.coldOpen.step !== 'COUNTDOWN' || (t.status !== 'RUNNING' && t.status !== 'PAUSED'))
        return;
    const left = timerRemaining(t, Date.now());
    const n = Math.max(1, Math.ceil(left / 1000));
    $('countdown').hidden = false;
    $('intro').hidden = true;
    $('countRing').style.strokeDashoffset = String(326.7 * (1 - left / t.durationMs));
    if (n !== lastCount) {
        lastCount = n;
        const num = $('countNum');
        num.textContent = String(n);
        num.classList.remove('is-tick');
        void num.offsetWidth;
        num.classList.add('is-tick');
        if (t.status === 'RUNNING')
            director.playSfx('tick');
    }
    if (t.status === 'RUNNING' && left <= 0 && store.dispatch({ type: 'TIMER_EXPIRE', id: 'cold.countdown' }).ok)
        void countdownOver();
}
async function countdownOver() {
    lastCount = -1;
    director.cancelAll('begin');
    director.playSfx('begin');
    $('countdown').hidden = false;
    $('countNum').textContent = 'Go';
    $('countdown').classList.add('is-go');
    await sleep(520 / view.speed);
    $('countdown').classList.remove('is-go');
    if (state().pause)
        return;
    if (dispatch({ type: 'COLD_STEP', to: 'INTRO' }).ok)
        void flowIntro();
}
async function flowIntro() {
    $('countdown').hidden = true;
    const intro = $('intro');
    intro.hidden = false;
    const v = (name) => () => {
        intro.dataset['v'] = '';
        void intro.offsetWidth;
        intro.dataset['v'] = name;
    };
    const ok = await play({
        id: 'cold.intro',
        reset: v('welcome'),
        settle: v('mvp'),
        beats: [
            { line: line('READY-05'), sfx: 'chime', enter: v('welcome'), holdMs: 250 },
            { line: line('INTRO-01') },
            { line: line('INTRO-02'), sfx: 'whoosh', enter: v('teams') },
            { line: line('INTRO-03'), sfx: 'flip', enter: v('swap') },
            { line: line('INTRO-04'), sfx: 'pop', enter: v('board') },
            { line: line('INTRO-05'), sfx: 'success', enter: v('stakes') },
            { line: line('INTRO-06'), enter: v('mvp'), holdMs: 350 },
        ],
    });
    if (!ok)
        return;
    dispatch({ type: 'COLD_STEP', to: 'DONE' });
    goDraft();
}
/* ---- the delegation ---- */
function goDraft() {
    const s = state();
    if (s.phase === 'COLD_OPEN' && !dispatch({ type: 'DRAFT_ENTER' }).ok)
        return;
    if (state().draft.status === 'PENDING') {
        const r = store.dispatch({ type: 'DRAFT_GENERATE', seed: randomSeed() });
        if (!r.ok) {
            view.draftError = r.error;
            notice(r.error.message, r.error.recovery, 9000);
            paint();
            say(line('APP-DRAFT-ERR-01'));
            return;
        }
    }
    view.draftError = null;
    void flowCeremony(false);
}
/** How a game's ten points are shared when it is a split, in a few words for the result card. */
const SPLIT_BY = {
    SNIPER: 'split by hit rate',
    PING_PONG: 'split by average roll',
    CUP_HANDS: 'split by items per player',
    GRAB_THE_MIC: 'split by songs landed',
};
/** The line under a team's points on the result card: what the number is, and why it is not what the table showed. */
function resultWhy(round, t, pts) {
    if (round.sale)
        return round.sale.sellerTeamId === t ? 'banked by the sale' : `of ${POOL_PER_GAME - RULES.sell.bank} at most: game sold`;
    const by = SPLIT_BY[round.gameType];
    return by ? `${pts === 1 ? 'point' : 'points'}, ${by}` : pts === 1 ? 'point this game' : 'points this game';
}
/** One card of the delegation: how long it stands in the centre, and how long it takes to reach its team. */
const DRAFT_HOLD_MS = 620;
const DRAFT_FLY_MS = 560;
/** The least time a card's beat lasts, so the next card never comes up while this one is still on its way. */
const DRAFT_BEAT_MS = DRAFT_HOLD_MS + DRAFT_FLY_MS + 140 + 160;
function revealOne(i, instant) {
    const s = state();
    const p = playerById(s, s.draft.revealOrder[i] ?? '');
    if (!p || !p.teamId)
        return;
    const card = $('draftCard');
    if (instant || reducedMotion()) {
        view.revealed = Math.max(view.revealed, i + 1);
        card.hidden = true;
        paintDraft(s);
        return;
    }
    card.hidden = false;
    $('draftMid').dataset['card'] = '1'; // the centre belongs to the card: the VS badge steps aside
    const chip = playerChip(p);
    card.dataset['reveal'] = String(i);
    card.replaceChildren(chip);
    followSpot();
    // The card stands in the centre, then the same card travels to its team. The wait is the card's own clock.
    window.setTimeout(() => {
        if (state().draft.status !== 'GENERATED' || view.revealed > i)
            return;
        if (card.dataset['reveal'] !== String(i)) {
            view.revealed = Math.max(view.revealed, i + 1);
            $('draftMid').dataset['flying'] = p.id;
            paintDraft(state());
            delete $('draftMid').dataset['flying'];
            return;
        }
        view.revealed = i + 1;
        $('draftMid').dataset['flying'] = p.id;
        paintDraft(state());
        const target = document.querySelector(`.screen--draft .team__grid [data-player="${p.id}"]`);
        if (!target || !chip.isConnected || chip.parentElement !== card) {
            if (chip.parentElement === card)
                card.hidden = true;
            return;
        }
        // The seat is measured where the card will sit, and stays empty until the card lands in it.
        target.classList.remove('is-in');
        target.style.visibility = 'hidden';
        const to = target.getBoundingClientRect();
        $('draftMid').classList.add('is-dealing');
        void flyCard(chip, to, DRAFT_FLY_MS, () => (target.style.visibility = '', delete $('draftMid').dataset['flying'])).then(() => {
            // The card has handed over to its seat. If the next card is already up, the centre is its to keep.
            if (chip.parentElement !== card)
                return;
            chip.remove();
            card.hidden = true;
            $('draftMid').dataset['card'] = '0';
            $('draftMid').classList.remove('is-dealing');
            followSpot();
        });
    }, DRAFT_HOLD_MS / view.speed);
}
async function flowCeremony(rerolled) {
    const s = state();
    const order = s.draft.revealOrder.map((id) => playerById(s, id)).filter(Boolean);
    const all = () => {
        view.revealed = order.length;
        $('draftCard').hidden = true;
        $('draftCard').replaceChildren();
        $('draftMid').classList.remove('is-dealing');
        paintDraft(state());
    };
    const none = () => {
        view.revealed = 0;
        $('draftCard').replaceChildren();
        $('draftMid').classList.remove('is-dealing');
        paintDraft(state());
    };
    if (view.resumeAt?.segment !== 'draft.ceremony')
        none();
    const names = (t) => listWords(teamPlayers(s, t).map((p) => p.nickname));
    const ok = await play({
        id: 'draft.ceremony',
        reset: none,
        settle: all,
        beats: [
            ...(rerolled ? [{ line: line('APP-DRAFT-REROLL-01'), sfx: 'whoosh' }] : []),
            { line: line('INTRO-07'), sfx: 'chime', holdMs: 200, enter: ({ instant }) => { if (!instant)
                    none(); } },
            ...order.map((p, i) => ({ line: named(p.teamId === 'A' ? 'INTRO-08' : 'INTRO-09', 'nickname', p.nickname, p.rosterId), sfx: 'flip', holdMs: 450, minMs: DRAFT_BEAT_MS, enter: ({ instant }) => revealOne(i, instant) })),
            { line: line('INTRO-10'), sfx: 'success', holdMs: 250, enter: all },
            { line: { ...line('APP-DRAFT-ROSTER-01', { names: names('A') }), captionOnly: true } },
            { line: { ...line('APP-DRAFT-ROSTER-02', { names: names('B') }), captionOnly: true } },
            { line: line('APP-DRAFT-REVIEW-01') },
        ],
    });
    if (!ok)
        return;
    all();
    dispatch({ type: 'DRAFT_REVEALED' });
}
function pickForSwap(id) {
    const s = state();
    if (s.draft.status !== 'REVEALED')
        return;
    const a = view.picked ? playerById(s, view.picked) : undefined;
    const b = playerById(s, id);
    if (!a || !b || a.id === b.id || a.teamId === b.teamId) {
        view.picked = a?.id === id ? null : id;
        return paintDraft(s);
    }
    view.picked = null;
    runner.cancel();
    if (!dispatch({ type: 'DRAFT_SWAP', a: a.id, b: b.id }).ok)
        return;
    director.playSfx('flip');
    say(line('APP-DRAFT-SWAP-01', { player_a: a.nickname, player_b: b.nickname }));
}
function reroll() {
    runner.cancel();
    view.picked = null;
    if (dispatch({ type: 'DRAFT_REROLL', seed: randomSeed() }).ok)
        void flowCeremony(true);
}
async function lockTeams() {
    runner.cancel();
    view.picked = null;
    view.holdScreen = 'TEAM_DRAFT';
    if (!dispatch({ type: 'TEAMS_LOCK' }).ok) {
        view.holdScreen = null;
        return paint();
    }
    const ok = await play({ id: 'draft.lock', beats: [{ line: line('INTRO-11'), sfx: 'lock', holdMs: 500 }] });
    view.holdScreen = null;
    paint();
    if (ok && state().phase === 'HUB')
        void flowHub();
}
/* ---- scoreboard ---- */
async function flowHub() {
    const s = state();
    const sb = scoreboard(s);
    const g = gameAt(s.session.currentRoundIndex);
    if (!g)
        return;
    const first = s.session.currentRoundIndex === 0;
    await play({
        id: 'hub.open',
        settle: syncTracker,
        beats: [
            ...standingsLines(sb.A, sb.B).map((l, i) => ({ line: l, sfx: i === 0 ? 'whoosh' : undefined, enter: i === 0 ? syncTracker : undefined })),
            { line: line('APP-HUB-NEXT-01', { game_number_words: numberWords(g.number), game_title: g.title }), sfx: 'pop' },
            { line: line('APP-HUB-SUPPLIES-01', { supplies: listWords(g.supplies) }) },
            ...(first ? [{ line: line('APP-HUB-PLAN-01') }] : []),
        ],
    });
}
function flyPoints(delta, t, instant) {
    const target = document.getElementById(`score${t}`);
    if (instant || reducedMotion() || !target)
        return;
    const ghost = h('div', { class: 'fly--points', text: `${delta > 0 ? '+' : ''}${delta}` });
    const to = target.getBoundingClientRect();
    const from = new DOMRect(window.innerWidth / 2 - to.width / 2, window.innerHeight * 0.36, to.width, to.height);
    void fly(ghost, from, to, 700);
}
function scoreChanged(delta, t, label) {
    const sb = scoreboard(state());
    showUndo(label);
    void play({
        id: 'score.change',
        settle: syncTracker,
        beats: [
            { line: line(delta > 0 ? 'APP-SCORE-ADD-01' : 'APP-SCORE-TAKE-01', { points_words: pointsWords(delta), team: TEAMS[t].short }), sfx: delta > 0 ? 'success' : 'fail', holdMs: 650, enter: ({ instant }) => flyPoints(delta, t, instant) },
            ...standingsLines(sb.A, sb.B).map((l, i) => ({ line: l, enter: i === 0 ? syncTracker : undefined })),
        ],
    });
}
/** After a refresh or a resume: pick the show up from whatever the state says is happening. */
function resumeFlow(recovered = true) {
    const s = state();
    const at = view.resumeAt?.segment ?? '';
    // A freeze in the middle of a game left everything on screen as it was: the host simply carries on.
    if (!recovered && (s.phase === 'ROUND_INTRO' || s.phase === 'ROUND_PLAY' || s.phase === 'ROUND_RESULT' || s.phase === 'INTERLUDE' || s.phase === 'FINALE'))
        return paint();
    switch (s.phase) {
        case 'START':
            director.showCaption(line('OPEN-01'));
            return;
        case 'PLAYER_SETUP':
            if (s.setup.pending)
                return void flowScan();
            if (!s.setup.welcomed)
                return void flowWelcome();
            view.setupStep = 'idle';
            setScanner('idle');
            director.showCaption(line(s.players.length ? 'ENTRY-11' : 'ENTRY-02'));
            return paint();
        case 'READY_CHECK':
            if (at === 'ready.open')
                return void flowReady();
            director.showCaption(line('READY-01'));
            idleLoop('READY-02', 20_000, () => state().phase === 'READY_CHECK');
            return;
        case 'COLD_OPEN':
            if (s.coldOpen.step === 'COUNTDOWN')
                return void flowCountdown();
            if (s.coldOpen.step === 'INTRO')
                return void flowIntro();
            return goDraft();
        case 'TEAM_DRAFT':
            if (s.draft.status === 'REVEALED') {
                view.revealed = s.players.length;
                director.showCaption(line('APP-DRAFT-REVIEW-01'));
                return paint();
            }
            return goDraft();
        case 'HUB':
            if (at === 'hub.open' || at === 'draft.lock' || at === '')
                return void flowHub();
            syncTracker();
            director.showCaption(standingsLines(scoreboard(s).A, scoreboard(s).B)[0]);
            return;
        case 'ROUND_INTRO': {
            // Nothing runs by itself after a refresh: the step is rebuilt from saved state and its line shown, not replayed.
            const round = roundNow();
            const offer = s.sellOffers.find((o) => o.roundId === round.id);
            syncTracker();
            if (round.rulesStartedAt !== null) {
                resetGv('ready');
                paint();
                setDemo(DEMOS[round.gameType].frames.length - 1);
                loopDemo();
                view.lastSeq = rulesSeq(round.gameType);
                view.lastSeqPhase = 'ROUND_INTRO';
                return director.showCaption(line('APP-RULES-READY-01'));
            }
            if (offer?.status === 'LOBBY') {
                resetGv('sell');
                paint();
                return director.showCaption(who('SELL-05', offer.playerId));
            }
            if (offer || round.index < RULES.sell.firstRoundIndex)
                return void flowRules();
            return void flowRoundIntro();
        }
        case 'ROUND_PLAY':
            syncTracker();
            if (!playNow())
                return beginPlayResume();
            return openGame(true);
        case 'ROUND_RESULT':
            resetGv('result');
            syncTracker();
            paint();
            return director.showCaption(line('APP-ROUND-BOARD-01'));
        case 'INTERLUDE':
            syncTracker();
            if (s.interlude?.steps[s.interlude.index] === 'SWAP') {
                paint();
                return director.showCaption(line(s.swapWindows.some((w) => w.status === 'HUDDLE') ? 'APP-SWAP-HOW-01' : 'SWAP-05'));
            }
            if (!s.leaderboardReveals.some((r) => r.afterRoundIndex === s.interlude?.afterRoundIndex))
                return void flowBoard();
            paint();
            return director.showCaption(standingsLines(scoreboard(s).A, scoreboard(s).B)[0]);
        case 'FINALE': {
            const w = winnerStage(s);
            syncTracker();
            if (w.winner === 'TIE') {
                gv.finale = 'sudden';
                if (!s.tiebreak)
                    return void flowFinale();
                paint();
                return director.showCaption(line('FINALE-04'));
            }
            gv.finale = 'podium';
            paint();
            return director.showCaption(line('FINALE-05', { winning_team: teamWord(w.winner) }));
        }
        default:
            director.showCaption(line('OPEN-01'));
    }
}
/** A refresh landed between Begin and the deal: deal the game now. */
function beginPlayResume() {
    if (!dispatch({ type: 'GAME_START', seed: randomSeed() }).ok)
        return;
    resetGv('play');
    openGame(false);
}
/* --------------------------------------------------------------------------
   4. Host controls
   -------------------------------------------------------------------------- */
let frozenAnims = [];
function freezeMotion(on) {
    app.classList.toggle('is-frozen', on);
    if (on) {
        frozenAnims = document.getAnimations().filter((a) => a.playState === 'running');
        for (const a of frozenAnims)
            a.pause();
    }
    else {
        for (const a of frozenAnims) {
            try {
                a.play();
            }
            catch {
                /* the element is gone */
            }
        }
        frozenAnims = [];
    }
}
function pauseShow(reason) {
    if (state().pause || state().phase === 'START')
        return;
    // Order matters: voice and clocks first, so everything has stopped well inside 100 ms of the tap.
    runner.pause();
    director.cancelAll('freeze');
    // A table clock (the Mic's five seconds) stops with everything else and keeps its time.
    if (gv.ring && gv.ring.frozen == null)
        gv.ring = { ...gv.ring, frozen: Math.max(0, gv.ring.until - Date.now()) };
    store.dispatch({ type: 'PAUSE', reason });
    stopCamera();
    clearTimeout(idleTimer);
    freezeMotion(true);
    closeMenu();
    paint();
    if (reason === 'HOST_FREEZE') {
        director.playSfx('stamp');
        say(line('SYS-01'));
    }
}
async function resumeShow() {
    const reason = state().pause?.reason;
    if (!reason)
        return;
    if (reason === 'TAB_CONFLICT')
        return location.reload();
    unlockAudio();
    store.dispatch({ type: 'RESUME' });
    freezeMotion(false);
    paint();
    const acts = view.acts;
    const outcome = await director.speak(line(reason === 'RECOVERED' ? 'SYS-06' : 'SYS-05'), { instruction: false });
    if (state().pause)
        return;
    // Whatever happened to that line (a quick host cuts it off by tapping the next thing), the show must run again.
    const midStep = runner.active;
    if (gv.ring?.frozen != null)
        gv.ring = { ...gv.ring, until: Date.now() + gv.ring.frozen, frozen: null };
    runner.resume();
    // If the host has already acted, their tap is driving the show; otherwise pick the step up from the state.
    if (!midStep && (outcome !== 'cancelled' || view.acts === acts))
        resumeFlow(reason === 'RECOVERED');
}
function replay() {
    if (state().pause)
        return;
    const seq = runner.active ? null : view.lastSeq;
    const samePhase = view.lastSeqPhase === state().phase;
    runner.pause();
    void director.speak(line('SYS-11'), { instruction: false }).then((o) => {
        if (state().pause)
            return;
        // Cut off by the host's next tap: no replay, but the step that was held must carry on.
        if (o === 'cancelled')
            return runner.resume();
        if (runner.active)
            return runner.replay();
        runner.resume();
        if (seq && samePhase) {
            seq.reset?.();
            void play(seq);
        }
        else
            void director.replayLastInstruction();
    });
}
function skip() {
    if (state().pause || !runner.active)
        return;
    director.playSfx('whoosh');
    runner.skip();
    const back = spokenLog[spokenLog.length - 1];
    window.setTimeout(() => {
        // Only quip when the show has gone quiet; never talk over the next step.
        if (runner.active || state().pause)
            return;
        void director.speak(line('SYS-10'), { instruction: false }).then((o) => {
            if (o === 'ended' && back && !runner.active)
                director.showCaption({ cueId: back.cueId, caption: back.text, speech: back.text, clipKeys: [] });
        });
    }, 160);
}
let undoTimer = 0;
/** After every score change: eight seconds of a banner naming the team, the points and the new score. */
function showUndo(label) {
    const sb = scoreboard(state());
    $('undoBanner').textContent = `${label}. Now ${TEAMS.A.short} ${sb.A}, ${TEAMS.B.short} ${sb.B}. Undo?`;
    $('undoBanner').hidden = false;
    app.dataset['undo'] = 'on';
    clearTimeout(undoTimer);
    undoTimer = window.setTimeout(hideUndo, 8000);
}
function hideUndo() {
    clearTimeout(undoTimer);
    $('undoBanner').hidden = true;
    app.dataset['undo'] = 'off';
}
function undo() {
    if (state().pause)
        return;
    const before = state();
    const label = undoLabel(before);
    if (!label)
        return;
    runner.cancel();
    const r = dispatch({ type: 'UNDO' });
    hideUndo();
    if (!r.ok)
        return;
    const s = state();
    director.playSfx('whoosh');
    if (before.phase === 'FINALE' && s.phase !== 'FINALE') {
        // The night had been ended early and the host took it back: every screen is rebuilt from the saved show.
        gv.finale = 'open';
        gv.photo = false;
        app.dataset['photo'] = 'off';
        view.lastSeq = null;
        syncGame();
        syncTracker();
        paint();
        return resumeFlow(true);
    }
    if (r.scoreEvent && s.phase !== 'ROUND_PLAY') {
        const sb = scoreboard(s);
        void play({ id: 'undo.score', settle: syncTracker, beats: [{ line: line('SYS-09'), holdMs: 300 }, ...standingsLines(sb.A, sb.B).map((l, i) => ({ line: l, enter: i === 0 ? syncTracker : undefined }))] });
        return;
    }
    if (before.phase === 'HUB' && s.phase === 'TEAM_DRAFT') {
        view.revealed = s.players.length;
        paint();
        return say(line('APP-DRAFT-UNLOCK-01'));
    }
    if (s.phase === 'TEAM_DRAFT')
        view.revealed = s.players.length;
    if (s.phase === 'PLAYER_SETUP') {
        view.setupStep = 'idle';
        setScanner('idle');
    }
    if (s.phase === 'ROUND_PLAY') {
        // The move is gone: the table goes back to how it stood at once, the announcer says so, then the prompt returns.
        const p = playNow();
        resetGv('play');
        gv.wordUp = p?.kind === 'MIC' && p.stage !== 'READY';
        syncTracker();
        const n = p?.n;
        void play({ id: 'undo.game', beats: [{ line: line(before.scoreEvents.length !== s.scoreEvents.length ? 'SYS-09' : 'APP-UNDO-01') }] }).then((ok) => {
            if (ok && state().phase === 'ROUND_PLAY' && playNow()?.n === n)
                openGame(true);
        });
        view.lastSeq = null;
        return;
    }
    if (s.phase === 'ROUND_INTRO')
        resetGv('sell');
    if (s.phase === 'FINALE' && s.tiebreak && s.tiebreak.status !== 'DECIDED')
        gv.finale = 'sudden';
    paint();
    say(line('APP-UNDO-01'));
}
function setSettings(patch) {
    settings = clampSettings({ ...settings, ...patch });
    saveSettings(storage, settings);
    director.applySettings(settings);
    view.reduceMotion = settings.reduceMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    paint();
    if (view.menuOpen)
        paintMenu();
}
function toggleMute() {
    if (!view.unlocked)
        unlockAudio();
    setSettings({ muted: !settings.muted });
}
/* ---- host menu ---- */
let menuTimer = 0;
function menuTouched() {
    clearTimeout(menuTimer);
    // Closes itself after ten idle seconds, unless the host is in the middle of typing.
    menuTimer = window.setTimeout(() => (document.activeElement instanceof HTMLInputElement ? menuTouched() : closeMenu()), 10_000);
}
function openMenu() {
    if (state().pause)
        return;
    view.menuOpen = true;
    view.manualKey = uuid();
    view.manual.round = Math.min(state().session.currentRoundIndex, GAME_ORDER.length - 1);
    $('hostMenu').hidden = false;
    paintMenu();
    menuTouched();
}
function closeMenu() {
    if (!view.menuOpen)
        return;
    view.menuOpen = false;
    $('hostMenu').hidden = true;
    clearTimeout(menuTimer);
}
const tile = (title, ...children) => h('section', { class: 'tile' }, h('h3', { text: title }), ...children);
const row = (...children) => h('div', { class: 'tile__row' }, ...children);
const mini = (label, run, kind = 'cream', iconId) => button({ label, run, kind, icon: iconId }, 'btn--small');
const toggle = (label, on, run) => {
    const b = mini(`${label}: ${on ? 'on' : 'off'}`, run, on ? 'green' : 'cream');
    b.setAttribute('aria-pressed', String(on));
    return b;
};
const stepper = (text, minus, plus) => h('div', { class: 'stepper' }, mini('', minus, 'cream', 'i-minus'), h('output', { text }), mini('', plus, 'cream', 'i-plus'));
function paintMenu() {
    const s = state();
    const body = $('menuBody');
    for (const t of document.querySelectorAll('.menu__tabs .tab[data-tab]'))
        t.setAttribute('aria-selected', String(t.dataset['tab'] === view.menuTab));
    for (const b of document.querySelectorAll('.seg__btn[data-render]'))
        b.setAttribute('aria-pressed', String(b.dataset['render'] === settings.renderStyle));
    const out = [];
    if (view.menuTab === 'sound') {
        const voices = audio.speech.voices();
        const english = voices.filter((v) => /^en/i.test(v.lang));
        const list = english.length ? english : voices;
        const at = Math.max(0, list.findIndex((v) => v.uri === settings.voiceURI));
        const pick = (d) => {
            if (!list.length)
                return;
            setSettings({ voiceURI: list[(at + d + list.length) % list.length].uri });
            say(line('APP-SOUND-01'));
        };
        out.push(tile('Announcer voice', h('p', { text: list.length ? (settings.voiceURI ? `${list[at].name} (${list[at].lang})` : 'Automatic: best English voice on this phone') : 'This phone offers no voices. Captions and beeps will carry the show.' }), row(mini('Previous', () => pick(-1)), mini('Next', () => pick(1)), mini('Test', () => { unlockAudio(); director.retryVoice(); say(line('APP-SOUND-01')); }, 'gold', 'i-sound')), h('p', { text: `${STATUS_LABEL[director.status()]}. Recorded clips play when assets/audio/manifest.json lists them.` })), tile('Speed', stepper(`${Math.round(settings.rate * 100)}%`, () => setSettings({ rate: settings.rate - 0.03 }), () => setSettings({ rate: settings.rate + 0.03 })), h('p', { text: '85% to 110%. Clear beats fast.' })), tile('Pitch', stepper(settings.pitch.toFixed(2), () => setSettings({ pitch: settings.pitch - 0.05 }), () => setSettings({ pitch: settings.pitch + 0.05 }))), tile('Mix', row(toggle('Voice', settings.voiceOn, () => setSettings({ voiceOn: !settings.voiceOn })), toggle('Effects', settings.sfxOn, () => setSettings({ sfxOn: !settings.sfxOn })), toggle('Music', settings.musicOn, () => setSettings({ musicOn: !settings.musicOn }))), row(toggle('Mute everything', settings.muted, toggleMute), toggle('Recorded clips', settings.voiceSource === 'AUTO', () => setSettings({ voiceSource: settings.voiceSource === 'AUTO' ? 'DEVICE' : 'AUTO' }))), h('p', { text: 'Bluetooth speakers can lag. The screen is the official signal.' }), h('p', { text: MUSIC_CREDIT })));
    }
    if (view.menuTab === 'cast') {
        const now = settings.renderStyle;
        const report = (style) => {
            if (!renderAudit)
                return `${RENDER_LABEL[style]}: checking ${RENDER_DIRS[style]}`;
            const miss = renderAudit[style];
            return miss.length ? `${RENDER_LABEL[style]}: ${ROSTER.length - miss.length} of ${ROSTER.length} in ${RENDER_DIRS[style]}. Missing: ${miss.join(', ')}.` : `${RENDER_LABEL[style]}: all ${ROSTER.length} found in ${RENDER_DIRS[style]}`;
        };
        if (!renderAudit)
            void auditRenders(false);
        out.push(h('section', { class: 'tile tile--wide' }, h('h3', { text: `Renderings on screen: ${RENDER_LABEL[now]}` }), h('p', { text: report('3D') }), h('p', { text: report('PIXEL') }), h('p', { text: 'Each contestant has one file name, the same in both folders, ending .webp. A missing file shows the other style, then initials.' }), row(mini('Check again', () => void auditRenders(true), 'gold'))), h('section', { class: 'tile tile--wide' }, h('h3', { text: 'Pictures loaded here stay on this phone' }), h('p', { text: `Load picture replaces one contestant's ${RENDER_LABEL[now]} rendering in this browser only. It is never uploaded and never goes to GitHub.` }), row(mini('Remove all loaded pictures', () => void clearAssets().then(() => { dropLocalRenders(); paintMenu(); }, () => notice('Pictures could not be removed.', 'Try again.')), 'red'))));
        const cast = h('div', { class: 'cast' });
        for (const r of s.roster) {
            const input = h('input', { type: 'text', maxlength: 40, placeholder: 'Say it like…', value: settings.pronunciations[r.id] ?? r.sayLike ?? '', 'aria-label': `How to say ${r.fullName}`, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
            const save = () => setSettings({ pronunciations: { ...settings.pronunciations, [r.id]: input.value } });
            cast.append(h('section', { class: 'tile' }, chip(r.id, r.fullName, r.nickname ?? firstName(r.fullName)), h('div', { class: 'cast__body' }, h('h3', { text: r.fullName }), input, row(mini('Hear it', () => { unlockAudio(); save(); say(named('ENTRY-04', 'nickname', r.nickname ?? firstName(r.fullName), r.id)); }, 'gold', 'i-sound'), mini(localRenders.has(renderKey(now, r.id)) ? 'Change picture' : 'Load picture', () => pickPicture(r.id))))));
        }
        out.push(cast);
    }
    if (view.menuTab === 'pairs') {
        if (s.draft.status === 'LOCKED')
            out.push(tile('Teams are locked', h('p', { text: 'Pairs only shape the delegation. From here, sides change only in the swaps after Game 2 and Game 4.' })));
        else {
            const picks = view.pairPick.filter((id) => playerById(s, id));
            const names = (ids) => ids.map((id) => playerById(s, id)?.nickname ?? '?').join(' and ');
            const add = (kind) => {
                if (picks.length !== 2)
                    return notice('Pick two contestants first.', 'Tap two pictures, then choose.');
                if (dispatch({ type: 'DRAFT_CONSTRAINT_ADD', constraintId: uuid(), kind, a: picks[0], b: picks[1] }).ok)
                    view.pairPick = [];
                paintMenu();
            };
            out.push(h('section', { class: 'tile tile--wide' }, h('h3', { text: picks.length === 2 ? `${names(picks)}…` : 'Tap two contestants' }), h('div', { class: 'cast' }, ...s.players.map((p) => {
                const c = playerChip(p, { button: true, picked: picks.includes(p.id), team: null });
                c.addEventListener('click', () => { view.pairPick = picks.includes(p.id) ? picks.filter((x) => x !== p.id) : [...picks, p.id].slice(-2); paintMenu(); });
                return c;
            })), row(mini('Keep together', () => add('TOGETHER'), 'green'), mini('Keep apart', () => add('APART'), 'gold')), s.players.length ? null : h('p', { text: 'Nobody is in the lineup yet.' })));
            out.push(tile('Pairs for the delegation', ...(s.draft.constraints.length ? s.draft.constraints.map((c) => row(h('p', { text: `${names([c.a, c.b])}: ${c.kind === 'TOGETHER' ? 'together' : 'apart'}` }), mini('Remove', () => { dispatch({ type: 'DRAFT_CONSTRAINT_REMOVE', constraintId: c.id }); paintMenu(); }, 'red'))) : [h('p', { text: 'None. Teams will be fully random.' })])));
        }
    }
    if (view.menuTab === 'score') {
        if (s.draft.status !== 'LOCKED')
            out.push(tile('No teams yet', h('p', { text: 'Corrections open once the teams are locked.' })));
        else {
            const m = view.manual;
            const sb = scoreboard(s);
            const g = GAMES[GAME_ORDER[m.round]];
            const label = `${m.delta > 0 ? 'Give' : 'Take'} ${Math.abs(m.delta)} ${Math.abs(m.delta) === 1 ? 'point' : 'points'} ${m.delta > 0 ? 'to' : 'from'} ${TEAMS[m.team].name}`;
            const bump = (d) => { let v = m.delta + d; if (v === 0)
                v += d; m.delta = Math.max(-10, Math.min(10, v)); paintMenu(); };
            out.push(h('section', { class: 'tile tile--wide' }, h('h3', { text: `Correct a score: ${g.title}, ${TEAMS.A.short} ${sb.rounds[m.round].A}, ${TEAMS.B.short} ${sb.rounds[m.round].B}, ${sb.rounds[m.round].remaining} of 10 left${sb.rounds[m.round].sold ? ' (sold)' : ''}` }), row(stepper(`Game ${g.number}`, () => { m.round = (m.round + 5) % 6; paintMenu(); }, () => { m.round = (m.round + 1) % 6; paintMenu(); }), ...TEAM_IDS.map((t) => { const b = mini(TEAMS[t].name, () => { m.team = t; paintMenu(); }, m.team === t ? (t === 'A' ? 'red' : 'green') : 'cream', TEAMS[t].icon); b.setAttribute('aria-pressed', String(m.team === t)); return b; })), row(stepper(`${m.delta > 0 ? '+' : '\u2212'}${Math.abs(m.delta)}`, () => bump(-1), () => bump(1)), ...['Ruling', 'Missed tap', 'Recount'].map((why) => { const b = mini(why, () => { m.reason = why; paintMenu(); }, m.reason === why ? 'gold' : 'cream'); b.setAttribute('aria-pressed', String(m.reason === why)); return b; }), button({ label, kind: 'gold', run: () => applyManual() }, ''))), tile('Ledger', h('ul', { class: 'ledger' }, ...(s.scoreEvents.length ? s.scoreEvents.slice(-7).reverse().map((e) => h('li', {}, h('span', { text: `Game ${s.rounds.find((r) => r.id === e.roundId).index + 1} · ${TEAMS[e.teamId].short} · ${e.type === 'REVERSAL' ? 'undo' : e.note ?? e.reasonCode.toLowerCase().replace(/_/g, ' ')}` }), h('span', { text: `${e.pointsDelta > 0 ? '+' : ''}${e.pointsDelta}` }))) : [h('li', {}, h('span', { text: 'No points yet.' }))])), h('p', { text: `${TEAMS.A.name} ${sb.A}, ${TEAMS.B.name} ${sb.B}. Rows are only ever added.` }), undoLabel(s) ? row(mini(`Undo ${undoLabel(s)}`, () => { closeMenu(); undo(); }, 'gold', 'i-undo')) : null));
        }
    }
    if (view.menuTab === 'show') {
        const snaps = storage ? listSnapshots(storage) : [];
        const results = h('div', {});
        out.push(tile('Stage', row(toggle('Reduce motion', view.reduceMotion, () => setSettings({ reduceMotion: !view.reduceMotion })), toggle('Dim stage', settings.dimStage, () => setSettings({ dimStage: !settings.dimStage })))), tile('Check this phone', row(mini('Run the self-test', () => { const rows = selfTest(); results.replaceChildren(h('p', { text: `${rows.filter((r) => r.pass).length} of ${rows.length} checks pass on this device.` }), ...rows.map((r) => h('div', { class: 'testrow' }, h('b', { class: r.pass ? '' : 'bad', text: r.pass ? 'pass' : 'fail' }), h('span', { text: r.pass ? r.name : `${r.name}: ${r.detail}` })))); menuTouched(); }, 'gold')), results), tile('Offline copy', h('p', { text: offline ? (offline.done < offline.total ? `Saving files for offline use: ${offline.done} of ${offline.total} checked, ${offline.stored} saved.` : `${offline.stored} of ${offline.total} files saved on this phone. The rest are placeholders that have not been delivered yet.`) : 'Not available here. It needs the https address and normal (not private) browsing.' })), tile('Save file', h('p', { text: `Saved to this phone after every action. Revision ${s.session.revision}.` }), row(mini('Copy the save', () => void copyText(JSON.stringify(s)), 'cream'), ...snaps.slice(-3).reverse().map((snap) => { const b = h('button', { class: 'btn btn--cream btn--small btn--hold', type: 'button' }, `Hold: restore “${snap.label}”`); bindHold(b, 1200, () => restoreSnapshot(snap.id)); return b; }))), ...(canEndNight(s) ? [tile('End the game', h('p', { text: 'Ends the night on the score as it stands and crowns the winners. Games not played yet score nothing.' }), row(mini('End game…', () => confirmEndNight(), 'red')))] : []), tile('Start over', h('p', { text: 'Clears contestants, teams, scores and pictures on this phone.' }), row(mini('Start over…', () => confirmStartOver(), 'red'))));
    }
    body.replaceChildren(...out);
}
function applyManual() {
    const m = view.manual;
    const r = dispatch({ type: 'SCORE_MANUAL', sourceActionId: view.manualKey, roundIndex: m.round, teamId: m.team, pointsDelta: m.delta, reason: m.reason });
    if (!r.ok)
        return;
    closeMenu();
    // The key is NOT renewed here. A second tap of the same button carries the same key and the ledger
    // swallows it. A new key is minted only when the host opens the menu again for a new correction.
    if (r.duplicate)
        return;
    scoreChanged(m.delta, m.team, `${m.delta > 0 ? '+' : '\u2212'}${Math.abs(m.delta)} ${TEAMS[m.team].name}`);
}
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        notice('Copied.', 'Paste it into a note or a message to the developer.');
    }
    catch {
        const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: 'north-pole-games-save.json' });
        a.click();
        notice('Saved as a file instead.', 'Look in Downloads for north-pole-games-save.json.');
    }
}
function restoreSnapshot(id) {
    const snap = storage ? readSnapshot(storage, id) : null;
    if (!snap)
        return notice('That snapshot could not be read.', 'Nothing was changed.');
    runner.cancel();
    stopCamera();
    store.replace(recover(snap, Date.now()));
    sig.clear();
    closeMenu();
    view.resumeAt = { segment: state().uiRecovery.segment ?? '', beat: state().uiRecovery.beat };
    runner.pause();
    paint();
}
function ask(title, text, yes, no, onYes, onNo) {
    $('confirmTitle').textContent = title;
    $('confirmText').textContent = text;
    $('confirmNo').textContent = no;
    const old = $('confirmYes');
    const fresh = h('button', { class: 'btn btn--red btn--hold', id: 'confirmYes', type: 'button' }, yes);
    old.replaceWith(fresh);
    bindHold(fresh, 1200, () => {
        $('confirm').hidden = true;
        onYes();
    });
    $('confirmNo').onclick = () => {
        $('confirm').hidden = true;
        onNo?.();
    };
    $('confirm').hidden = false;
}
/** The host can end the night any time between the team lock and the finale. */
const canEndNight = (s) => s.phase === 'HUB' || s.phase === 'ROUND_INTRO' || s.phase === 'ROUND_PLAY' || s.phase === 'ROUND_RESULT' || s.phase === 'INTERLUDE';
function confirmEndNight() {
    const s = state();
    if (!canEndNight(s))
        return;
    const sb = scoreboard(s);
    const round = currentRound(s);
    const finished = s.rounds.filter((r) => r.status === 'COMPLETE').length + (round?.status === 'ACTIVE' && round.play?.done ? 1 : 0);
    const live = round?.status === 'ACTIVE' && !round.play?.done ? ` ${GAMES[round.gameType].title} stops where it is and scores nothing more.` : '';
    closeMenu();
    ask('End the game now?', `The night ends on the score as it stands: ${TEAMS.A.name} ${sb.A}, ${TEAMS.B.name} ${sb.B}, after ${finished} of ${GAME_ORDER.length} games.${live} The winners are crowned next. Undo brings the night back.`, 'Hold to end the game', 'Keep playing', endNight);
}
function endNight() {
    if (!canEndNight(state()))
        return;
    runner.cancel();
    clearTimeout(idleTimer);
    if (state().pause) {
        store.dispatch({ type: 'RESUME' });
        freezeMotion(false);
    }
    // A game whose result is already in counts in full: it is closed properly before the night is.
    const round = currentRound(state());
    if (round?.status === 'ACTIVE' && round.play?.done && (state().phase === 'ROUND_PLAY' || state().phase === 'ROUND_RESULT')) {
        if (state().phase === 'ROUND_PLAY')
            dispatch({ type: 'ROUND_PHASE', to: 'ROUND_RESULT' });
        const row = scoreboard(state()).rounds[round.index];
        dispatch({ type: 'ROUND_COMPLETE', summary: `${GAMES[round.gameType].title}: ${TEAMS.A.short} ${row.A}, ${TEAMS.B.short} ${row.B}` });
    }
    if (state().phase !== 'FINALE' && !dispatch({ type: 'NIGHT_END' }).ok)
        return;
    window.clearInterval(gv.demoLoop);
    gv.pick = null;
    gv.ring = null;
    view.lastSeq = null;
    syncTracker();
    void flowFinale();
}
function confirmStartOver() {
    const s = state();
    const sb = scoreboard(s);
    closeMenu();
    ask('Start over?', `This removes all ${s.players.length} contestants, both teams, the score (${TEAMS.A.name} ${sb.A}, ${TEAMS.B.name} ${sb.B}) and every picture loaded on this phone. One snapshot is kept in the host menu.`, 'Hold to start over', 'Keep everything', () => void startOver());
}
async function startOver() {
    try {
        await clearAssets();
    }
    catch {
        if ((await listAssetIds().catch(() => [])).length)
            return notice('Pictures could not be deleted, so nothing was reset.', 'Close other tabs of this show and try again.');
    }
    dropLocalRenders();
    runner.cancel();
    stopCamera();
    clearTimeout(idleTimer);
    store.dispatch({ type: 'RESET', fresh: freshIds() });
    Object.assign(view, { busy: null, setupStep: 'idle', revealed: 0, picked: null, tracker: { A: 0, B: 0 }, holdScreen: null, lastSeq: null, cam: 'off', draftError: null, pairPick: [] });
    resetGv('title');
    gv.finale = 'open';
    gv.photo = false;
    app.dataset['photo'] = 'off';
    sig.clear();
    setScanner('idle');
    paint();
    say(line('FINALE-14'));
}
const gv = {
    step: 'title',
    /** The frame of the rules demo on screen. */
    demo: 0,
    demoLoop: 0,
    /** When set, the table gives way to the two team plaques and the host taps a contestant. */
    pick: null,
    /** Match the Cup: boxes face up at this moment. Only ever the two just chosen. */
    cupOpen: [],
    /** Boxes whose lid has already been seen coming off, so a repaint does not lift it a second time. */
    cupSeen: [],
    /** A countdown ring on the table: when it ends, how long it is, and what it is for. */
    ring: null,
    ringSaid: '',
    /** Grab the Mic: the word is face up. */
    wordUp: false,
    /** Chopstick Cup: what the host has typed for each cup, kept across repaints. */
    bowls: { A: '', B: '' },
    photo: false,
    /** The scene last painted on the game stage, so an entrance plays once. */
    scene: '',
    /** The last ruling the host tapped, and when: a double tap is one tap. */
    lastTap: { sig: '', at: 0 },
    /** Finale: how far the reveal has got. */
    finale: 'open',
};
function resetGv(step) {
    window.clearInterval(gv.demoLoop);
    Object.assign(gv, { step, demo: 0, demoLoop: 0, pick: null, cupOpen: [], cupSeen: [], ring: null, ringSaid: '', wordUp: false, bowls: { A: '', B: '' } });
}
/** After a reload: put the game view where the saved show says it stands, so what waits behind "Recovered" is the real table. */
function syncGame() {
    const s = state();
    const round = currentRound(s);
    const p = round?.play;
    if (s.phase === 'ROUND_PLAY' && p) {
        gv.step = p.done ? 'result' : 'play';
        gv.wordUp = p.kind === 'MIC' && p.stage !== 'READY' && !p.done;
    }
    else if (s.phase === 'ROUND_RESULT')
        gv.step = 'result';
    else if (s.phase === 'ROUND_INTRO' && round)
        gv.step = round.rulesStartedAt !== null ? 'ready' : s.sellOffers.some((o) => o.roundId === round.id && o.status === 'LOBBY') ? 'sell' : 'title';
    else if (s.phase === 'FINALE') {
        const w = winnerStage(s).winner;
        gv.finale = w === 'TIE' ? (s.tiebreak ? 'sudden' : 'open') : w ? 'podium' : 'open';
    }
}
const roundNow = () => currentRound(state());
const playNow = () => roundNow()?.play ?? null;
const nick = (id) => (id ? (playerById(state(), id)?.nickname ?? '?') : '?');
const teamOfPlayer = (id) => playerById(state(), id)?.teamId ?? 'A';
const who = (cue, id, extra = {}) => named(cue, 'nickname', nick(id), playerById(state(), id)?.rosterId ?? null, extra);
const teamWord = (t) => TEAMS[t].short;
const startRing = (ms, label) => {
    gv.ring = { until: Date.now() + ms / view.speed, ms: ms / view.speed, label, frozen: null };
    gv.ringSaid = '';
};
/* ---- the rules demo: one small stage, posed frame by frame by the same beat list that speaks ---- */
const DEMO_ICON = { gift: 'i-gift', cup: 'i-cup', cane: 'i-cane', ornament: 'i-ornament', bucket: 'i-bucket', mic: 'i-mic', fist: 'i-fist', antlers: 'i-antlers', elf: 'i-elf', point: 'i-point', ok: 'i-check', no: 'i-cross' };
function buildDemo(type) {
    const stage = h('div', { class: 'demo', id: 'demo', 'data-game': type, 'aria-hidden': 'true' }, h('i', { class: 'demo__floor' }));
    for (const [id, kind] of Object.entries(DEMOS[type].els)) {
        const el = h('div', { class: `d d--${kind}`, 'data-id': id });
        if (kind === 'figA' || kind === 'figB')
            el.append(h('i', { class: 'd__body' }), h('i', { class: 'd__head' }), h('i', { class: 'd__hand d__hand--l' }), h('i', { class: 'd__hand d__hand--r' }));
        else if (DEMO_ICON[kind])
            el.append(icon(DEMO_ICON[kind]));
        else if (kind === 'box')
            el.append(h('span', { class: 'd__text' }), h('span', { class: 'd__in' }));
        else if (kind === 'grid')
            el.append(...Array.from({ length: 9 }, () => h('span', { class: 'd__cell' })));
        else
            el.append(h('span', { class: 'd__text' }));
        stage.append(el);
    }
    return stage;
}
/** Pose the demo. Positions are CSS variables, so the moves are transform-only and reduce-motion makes them static frames. */
function setDemo(index) {
    const stage = document.getElementById('demo');
    const type = stage?.dataset['game'];
    if (!stage || !type)
        return;
    const frames = DEMOS[type].frames;
    gv.demo = Math.max(0, Math.min(frames.length - 1, index));
    const on = new Map(frames[gv.demo].pose.map((p) => [p.split(' ')[0], p.split(' ').slice(1)]));
    for (const el of stage.querySelectorAll('.d')) {
        const spec = on.get(el.dataset['id']);
        const kind = [...el.classList].find((c) => c.startsWith('d--'));
        el.className = `d ${kind}${spec ? '' : ' is-off'}`;
        if (!spec)
            continue;
        el.style.setProperty('--x', spec[0]);
        el.style.setProperty('--y', spec[1]);
        el.style.setProperty('--s', '1');
        el.style.setProperty('--r', '0deg');
        for (const mod of spec.slice(2)) {
            if (/^s[\d.]+$/.test(mod))
                el.style.setProperty('--s', mod.slice(1));
            else if (/^r-?\d+$/.test(mod))
                el.style.setProperty('--r', `${mod.slice(1)}deg`);
            else if (mod.startsWith('t:'))
                el.querySelector('.d__text')?.replaceChildren(mod.slice(2).replace(/_/g, ' '));
            else if (mod.startsWith('i:'))
                el.querySelector('.d__in')?.replaceChildren(icon(`i-${mod.slice(2)}`));
            else if (mod.startsWith('b:'))
                // Nine squares, row by row: x or o is a mark, a capital is a mark on the winning line, - is empty.
                el.querySelectorAll('.d__cell').forEach((cell, i) => {
                    const ch = mod[2 + i] ?? '-';
                    const low = ch.toLowerCase();
                    cell.textContent = low === 'x' ? 'X' : low === 'o' ? 'O' : '';
                    cell.className = `d__cell${low === 'x' ? ' is-x' : low === 'o' ? ' is-o' : ''}${ch !== low ? ' is-line' : ''}`;
                });
            else
                el.classList.add(`is-${mod}`);
        }
    }
}
/** On Ready the demo runs again and again without a word, until the host taps Begin. */
function loopDemo() {
    window.clearInterval(gv.demoLoop);
    if (reducedMotion())
        return;
    gv.demoLoop = window.setInterval(() => {
        if (state().pause || gv.step !== 'ready' || runner.active)
            return;
        setDemo((gv.demo + 1) % DEMOS[roundNow().gameType].frames.length);
    }, 2300);
}
/* ---- from the scoreboard into a game ---- */
function startGame() {
    runner.cancel();
    if (!dispatch({ type: 'ROUND_BEGIN' }).ok)
        return;
    director.playSfx('confirm');
    resetGv('title');
    paint();
    void flowRoundIntro();
}
async function flowRoundIntro() {
    const s = state();
    const round = roundNow();
    const g = GAMES[round.gameType];
    const sb = scoreboard(s);
    resetGv('title');
    paint();
    // Before the last game: if nobody can be caught, say so. The game is still played for MVP and pride.
    const clinched = round.index === GAME_ORDER.length - 1 && Math.abs(sb.A - sb.B) > POOL_PER_GAME;
    const ok = await play({ id: 'round.title', beats: [{ line: line(`${g.cuePrefix}-TITLE-01`), sfx: 'begin', holdMs: 500 }, ...(clinched ? [{ line: line('SYS-12', { team: teamWord(sb.A > sb.B ? 'A' : 'B') }) }] : [])] });
    if (!ok)
        return;
    if (round.index >= RULES.sell.firstRoundIndex)
        return void flowSell();
    void flowRules();
}
async function flowSell() {
    const round = roundNow();
    let offer = state().sellOffers.find((o) => o.roundId === round.id);
    if (!offer) {
        if (!dispatch({ type: 'SELL_OPEN', offerId: uuid(), seed: randomSeed() }).ok)
            return;
        offer = state().sellOffers.find((o) => o.roundId === round.id);
    }
    gv.step = 'sell';
    gv.ringSaid = '';
    paint();
    if (offer.status === 'NONE_ELIGIBLE') {
        if (await play({ id: 'sell.none', beats: [{ line: line('APP-SELL-NONE-01') }] }))
            void flowRules();
        return;
    }
    if (offer.status !== 'LOBBY' || !offer.playerId)
        return void flowRules();
    const id = offer.playerId;
    await play({ id: 'sell.offer', beats: [{ line: line('SELL-01'), sfx: 'chime', holdMs: 300 }, { line: line('SELL-02', { offer_text: line('APP-SELL-TERMS-01').caption }) }, { line: line('SELL-06') }, { line: who('SELL-05', id) }] });
}
function decideSell(decision) {
    const round = roundNow();
    const offer = state().sellOffers.find((o) => o.roundId === round.id);
    if (!offer || offer.status !== 'LOBBY' || !offer.playerId)
        return;
    runner.cancel();
    if (!dispatch({ type: 'SELL_DECIDE', offerId: offer.id, decision }).ok)
        return;
    const id = offer.playerId;
    const team = offer.teamId;
    void play({
        id: 'sell.done',
        settle: syncTracker,
        beats: decision === 'ACCEPT'
            ? [{ line: who('SELL-03', id), sfx: 'stamp', holdMs: 400, enter: pay }, { line: who('APP-ROUND-SOLD-01', id, { team: teamWord(team), other_team: teamWord(otherTeam(team)) }) }]
            : [{ line: who('SELL-04', id), sfx: 'pop', holdMs: 300 }],
    }).then((ok) => ok && void flowRules());
}
async function flowRules() {
    const round = roundNow();
    const r = dispatch({ type: 'ROUND_RULES_BEGIN' });
    if (!r.ok)
        return;
    const g = GAMES[round.gameType];
    window.clearInterval(gv.demoLoop);
    gv.step = 'rules';
    gv.demo = 0;
    paint();
    setDemo(0);
    // One list: each beat is a line, its caption, and the demo frame that shows it.
    const rules = rulesSeq(round.gameType);
    const ok = await play(rules);
    if (!ok)
        return;
    gv.step = 'ready';
    paint();
    loopDemo();
    await play({ id: 'round.ready', beats: [{ line: line(`${g.cuePrefix}-READY-01`), sfx: 'chime' }, { line: line('APP-RULES-READY-01') }] });
    // On Ready, Replay means the rules: the demo and its narration from the top.
    if (gv.step === 'ready' && state().phase === 'ROUND_INTRO')
        view.lastSeq = rules;
}
/** One list drives the three things at once: each beat is a spoken line, its caption, and the demo frame that shows it. */
function rulesSeq(type) {
    const frames = DEMOS[type].frames;
    return { id: 'round.rules', reset: () => setDemo(0), settle: () => setDemo(frames.length - 1), beats: frames.map((f, i) => ({ line: line(f.cue), holdMs: 350, enter: () => setDemo(i) })) };
}
function beginPlay() {
    runner.cancel();
    window.clearInterval(gv.demoLoop);
    if (!dispatch({ type: 'ROUND_PHASE', to: 'ROUND_PLAY' }).ok)
        return;
    if (!dispatch({ type: 'GAME_START', seed: randomSeed() }).ok)
        return;
    director.playSfx('begin');
    resetGv('play');
    paint();
    openGame(false);
}
/**
 * One move in the game on the table. The pure step runs twice on purpose: once here, to learn what happened so
 * the announcer can say it, and once inside the reducer, which is the only place it counts.
 */
function gameStep(input, label, hush = false, auto = false) {
    const s = state();
    const round = roundNow();
    const p = round?.play;
    if (!p || s.pause)
        return null;
    // A double tap must not count twice. Buttons such as Hit or Tie stay on screen from one throw to the next, so the
    // same ruling within six tenths of a second is taken as one tap, and any two rulings need a breath between them.
    const sig = JSON.stringify(input);
    const now = performance.now();
    if (!auto && now - gv.lastTap.at < (sig === gv.lastTap.sig ? 600 : 150))
        return null;
    const preview = stepPlay(p, p.n, input, playCtx(s, round));
    // A tap the game refuses (a second tap on the last throw, say) changes nothing and must not cut the announcer off.
    if (!preview.ok)
        return null;
    if (hush)
        runner.cancel();
    const r = dispatch({ type: 'GAME_STEP', n: p.n, input, label });
    if (!r.ok || r.duplicate)
        return null;
    if (!auto)
        gv.lastTap = { sig, at: now };
    return preview.events;
}
const happened = (events, name) => events.find((e) => e.e === name);
/** Points that have reached the ledger since the tracker last looked: fly them in. */
function payOut(instant) {
    const sb = scoreboard(state());
    for (const t of TEAM_IDS)
        if (sb[t] !== view.tracker[t])
            flyPoints(sb[t] - view.tracker[t], t, instant);
    syncTracker();
}
const pay = ({ instant }) => payOut(instant);
/** The game is over: say how it ended, pay what is still owed, and wait for the host to move on. */
async function flowResult(closing, pointsCue) {
    // The game stays open under the result card, so the last ruling can still be undone. It closes when the host moves on.
    const round = roundNow();
    const row = scoreboard(state()).rounds[round.index];
    gv.step = 'result';
    gv.pick = null;
    gv.ring = null;
    paint();
    const points = line(pointsCue ?? 'APP-ROUND-POINTS-01', { santa_game_points_words: pointsWords(row.A).toLowerCase(), grinch_game_points_words: pointsWords(row.B).toLowerCase() });
    await play({ id: 'round.result', settle: syncTracker, beats: [...closing.map((l, i) => ({ line: l, sfx: i === 0 ? 'success' : undefined, holdMs: 300 })), { line: points, enter: pay, holdMs: 400 }] });
}
function finishRound() {
    runner.cancel();
    if (state().phase === 'ROUND_PLAY' && !dispatch({ type: 'ROUND_PHASE', to: 'ROUND_RESULT' }).ok)
        return;
    const round = roundNow();
    const row = scoreboard(state()).rounds[round.index];
    if (!dispatch({ type: 'ROUND_COMPLETE', summary: `${GAMES[round.gameType].title}: ${TEAMS.A.short} ${row.A}, ${TEAMS.B.short} ${row.B}` }).ok)
        return;
    syncTracker();
    if (state().phase === 'FINALE')
        return void flowFinale();
    void flowBoard();
}
/* ---- the eight games: what the host taps, what the announcer says. Team Tic Tac Toe, Ball Roll, Chopstick Cup and Wrap a Teammate are played for real in the room: the app
   names whose turn it is, keeps the clock, and takes the score or the winner from the host. ---- */
const tell = (id, beats, then, settle) => {
    void play({ id, beats, ...(settle ? { settle } : {}) }).then((ok) => {
        if (ok)
            then?.();
    });
    // Replay after a move repeats the words only: it never opens a box again, runs a second scoring chance or pays twice.
    view.lastSeq = { id: `${id}.again`, beats: beats.filter((b) => b.line).map((b) => ({ line: b.line })) };
};
/** A number kept to one decimal, in words: 18 is "one point eight". Used for a team's average roll. */
const tenthsWords = (tenths) => `${numberWords(Math.floor(tenths / 10))}${tenths % 10 ? ` point ${numberWords(tenths % 10)}` : ''}`;
const isSold = () => Boolean(roundNow()?.sale);
/**
 * The clock of the game on the table: fifteen seconds a leg in Chopstick Cup,
 * two minutes in Wrap a Teammate. It is one of the saved timers, so Freeze stops it, Resume starts it where it
 * stopped, and a refresh brings it back paused.
 */
const gameClockId = (round) => `game:${round.id}`;
const gameClock = (s) => {
    const round = currentRound(s);
    const p = round?.play;
    if (!round || s.phase !== 'ROUND_PLAY' || !p || p.done || !((p.kind === 'HANDS' || p.kind === 'WRAP') && p.stage === 'RUN'))
        return undefined;
    return s.timers[gameClockId(round)];
};
function startGameClock(ms) {
    const id = gameClockId(roundNow());
    dispatch({ type: 'TIMER_CLEAR', id });
    dispatch({ type: 'TIMER_START', id, durationMs: ms / view.speed });
    gv.ringSaid = '';
}
const clearGameClock = () => void dispatch({ type: 'TIMER_CLEAR', id: gameClockId(roundNow()) });
/** Put the game on the table as saved state says it stands. Used at Begin, after Undo, and after a refresh. */
function openGame(resumed) {
    const p = playNow();
    if (!p)
        return;
    gv.step = 'play';
    gv.pick = null;
    gv.ring = null;
    gv.cupOpen = [];
    if (p.done)
        return void flowResult([]);
    switch (p.kind) {
        case 'RPS':
            return rpsOpen(resumed);
        case 'CUP':
            return cupPrompt();
        case 'SNIPER':
            return sniperPrompt();
        case 'TTT':
            return tttPrompt();
        case 'PONG':
            return pongPrompt();
        case 'HANDS':
            return handsPrompt();
        case 'WRAP':
            return wrapPrompt();
        case 'MIC':
            return micPrompt();
    }
}
/* Christmas Rock Paper Scissors */
function rpsOpen(resumed) {
    const p = playNow();
    if (p?.kind !== 'RPS')
        return;
    paint();
    const byes = p.rounds[0].filter((m) => m.bye).map((m) => (m.a ?? m.b));
    if (!resumed && p.n === 0 && byes.length)
        return tell('g2.byes', byes.map((id) => ({ line: who('GAME2-RESULT-05', id), sfx: 'pop' })), () => rpsCall(true));
    rpsCall(true);
}
function rpsCall(intro) {
    const p = playNow();
    const cur = p?.kind === 'RPS' ? rpsCurrent(p) : null;
    if (p?.kind !== 'RPS' || !cur)
        return;
    const m = cur.match;
    const name = rpsRoundName(p, cur.r);
    const beats = [];
    if (intro && m.wa + m.wb === 0) {
        if (name === 'SEMI')
            beats.push({ line: line('GAME2-LIVE-03') });
        if (name === 'FINAL')
            beats.push({ line: line('GAME2-LIVE-04'), sfx: 'chime' });
        beats.push({ line: line('GAME2-LIVE-01', { player_a: nick(m.a), player_b: nick(m.b) }), holdMs: 300 });
    }
    beats.push({ line: line('GAME2-LIVE-02'), sfx: 'tick' });
    paint();
    tell('g2.call', beats);
}
function rpsThrow(win) {
    const ev = gameStep({ t: 'RPS_THROW', win }, 'the last throw', true);
    if (!ev)
        return;
    paint();
    const beats = [];
    const thrown = happened(ev, 'RPS_THROW');
    const won = happened(ev, 'RPS_MATCH');
    const champ = happened(ev, 'RPS_CHAMPION');
    if (happened(ev, 'RPS_TIE'))
        beats.push({ line: line('GAME2-RESULT-02'), sfx: 'pop' });
    if (happened(ev, 'RPS_CHANGE'))
        beats.push({ line: line('GAME2-RULES-06'), sfx: 'buzzer' });
    if (thrown && !won)
        beats.push({ line: who('GAME2-RESULT-01', String(thrown['playerId'])), sfx: 'pop' });
    if (champ)
        return void flowResult([who('GAME2-END-01', String(champ['playerId'])), ...(isSold() ? [] : [line('GAME2-END-02')])]);
    if (won)
        beats.push({ line: who('GAME2-RESULT-03', String(won['winner'])), sfx: 'success' }, { line: who('GAME2-RESULT-04', String(won['loser'])) });
    tell('g2.throw', beats, () => rpsCall(Boolean(won)));
}
/* Match the Cup. The secret is read in exactly one place: the painter, for boxes in gv.cupOpen or already found. */
function cupPrompt() {
    const p = playNow();
    if (p?.kind !== 'CUP')
        return;
    gv.pick = null;
    paint();
    if (p.turn === null)
        return say(line(playCtx(state(), roundNow()).trailing === 'TIED' ? 'APP-CUP-COIN-01' : 'APP-CUP-ORDER-01', { team: teamWord(p.chooser) }));
    if (p.crediting)
        return cupAskCredit();
    if (p.picks.length === 2)
        return cupReveal();
    say(line('GAME3-LIVE-01', { team: teamWord(p.turn) }));
}
function cupOrder(first) {
    if (gameStep({ t: 'CUP_ORDER', first }, 'the order'))
        cupPrompt();
}
function cupPick(box) {
    if (view.busy === 'g3.reveal' || view.busy === 'g3.match' || view.busy === 'g3.miss')
        return;
    const ev = gameStep({ t: 'CUP_PICK', box }, `box ${CUP_LETTERS[box]}`);
    if (!ev)
        return;
    director.playSfx('lock');
    paint();
    if (happened(ev, 'CUP_FIRST'))
        return say(line('GAME3-LIVE-02', { letter: CUP_LETTERS[box] }));
    cupReveal();
}
function cupReveal() {
    const p = playNow();
    if (p?.kind !== 'CUP')
        return;
    const picks = [...p.picks];
    const open = () => { gv.cupOpen = picks; paint(); };
    tell('g3.reveal', [{ line: line('GAME3-LIVE-03'), holdMs: 500 }, { waitMs: 900, sfx: 'flip', enter: open }], cupResolve, open);
}
function cupResolve() {
    const p = playNow();
    if (p?.kind !== 'CUP' || p.turn === null)
        return;
    const team = p.turn;
    const ev = gameStep({ t: 'CUP_RESOLVE' }, 'the last two boxes', false, true);
    if (!ev)
        return;
    const shut = () => { gv.cupOpen = []; paint(); };
    if (happened(ev, 'CUP_MATCH')) {
        shut();
        return tell('g3.match', [{ line: line(isSold() ? 'APP-CUP-PAIR-01' : 'GAME3-RESULT-01', { team: teamWord(team) }), sfx: 'success', holdMs: 300, enter: pay }], cupAskCredit, syncTracker);
    }
    tell('g3.miss', [{ line: line('GAME3-RESULT-02'), sfx: 'fail', holdMs: 600 }], () => { shut(); cupPrompt(); }, shut);
}
function cupAskCredit() {
    const p = playNow();
    if (p?.kind !== 'CUP' || !p.crediting)
        return cupPrompt();
    gv.pick = { team: p.crediting, off: [], stamp: '', onPick: cupCredit, right: [{ label: 'Team call', kind: 'cream', run: () => cupCredit(null) }] };
    paint();
    say(line('APP-CUP-CALL-01'));
}
function cupCredit(id) {
    const ev = gameStep({ t: 'CUP_CREDIT', playerId: id }, 'who called the pair');
    if (!ev)
        return;
    gv.pick = null;
    paint();
    const done = happened(ev, 'CUP_DONE');
    if (done)
        return void flowResult([line('GAME3-END-01'), ...(isSold() ? [] : [done['bonus'] ? line('GAME3-END-02', { team: teamWord(done['bonus']) }) : line('APP-CUP-TIE-01')])]);
    if (happened(ev, 'CUP_ONE_LEFT'))
        return tell('g3.one', [{ line: line('GAME3-RESULT-03') }], cupPrompt);
    cupPrompt();
}
/* Candy Cane Sniper */
function sniperPrompt() {
    const p = playNow();
    if (p?.kind !== 'SNIPER')
        return;
    const id = p.order[p.cur];
    paint();
    if (id && p.throws[id].length === 0 && !p.faulted.includes(id))
        say(who('GAME4-LIVE-01', id));
}
function sniperThrow(r) {
    const p0 = playNow();
    if (p0?.kind !== 'SNIPER')
        return;
    const id = p0.order[p0.cur];
    if (!id)
        return;
    const ev = gameStep({ t: 'SNIPER_THROW', r }, `${nick(id)}'s throw`, true);
    if (!ev)
        return;
    paint();
    const beats = [];
    if (happened(ev, 'SNIPER_RETRY'))
        beats.push({ line: who('GAME4-RESULT-03', id), sfx: 'buzzer' });
    if (happened(ev, 'SNIPER_HIT'))
        beats.push({ line: who('GAME4-RESULT-01', id), sfx: 'success' });
    if (happened(ev, 'SNIPER_MISS'))
        beats.push({ line: line('GAME4-RESULT-02'), sfx: 'fail' });
    if (happened(ev, 'SNIPER_FAULT_MISS'))
        beats.push({ line: who('APP-SNIPE-AGAIN-01', id), sfx: 'buzzer' });
    const end = happened(ev, 'SNIPER_TURN_END');
    if (end?.['hits'] === SNIPER_CANES)
        beats.push({ line: who('GAME4-RESULT-04', id) });
    if (end?.['hits'] === 0)
        beats.push({ line: line('GAME4-RESULT-05') });
    const done = happened(ev, 'SNIPER_DONE');
    if (done)
        return tell('g4.last', beats, () => void flowResult(done['none'] && !isSold() ? [line('GAME4-END-01'), line('GAME4-END-03')] : [line('GAME4-END-01')], isSold() || done['none'] ? undefined : 'GAME4-END-02'));
    tell('g4.throw', beats, end ? sniperPrompt : undefined);
}
/* Team Tic Tac Toe. The grid, the cups and the markers are real. The host taps the winner. */
function tttPrompt() {
    const p = playNow();
    if (p?.kind !== 'TTT')
        return;
    paint();
    if (!p.done)
        say(line('APP-TTT-HOST-01'));
}
/** The one tap of the game: who won on the floor. */
function tttWin(winner) {
    const ev = gameStep({ t: 'TTT_WIN', winner }, 'the Tic Tac Toe result', true);
    if (!ev)
        return;
    paint();
    tell('g5.last', [winner === 'DRAW' ? { line: line('GAME5-RESULT-02'), sfx: 'chime', holdMs: 300 } : { line: line('GAME5-RESULT-01', { team: teamWord(winner) }), sfx: 'success', holdMs: 300 }], () => void flowResult([line('GAME5-END-01'), winner === 'DRAW' ? line('GAME5-END-03') : line('GAME5-END-02', { team: teamWord(winner) })]));
}
/* Ball Roll. The table is real; the host taps what each roll scored and the app keeps the tally. */
function pongPrompt() {
    const p = playNow();
    if (p?.kind !== 'PONG')
        return;
    const id = p.order[p.cur];
    paint();
    if (!id)
        return;
    // The first roller's call also tells the host what to tap. After that the call alone is enough.
    if (p.cur === 0)
        return tell('g6.first', [{ line: who('GAME6-LIVE-01', id) }, { line: line('APP-PONG-HOST-01') }]);
    say(who('GAME6-LIVE-01', id));
}
function pongRoll(zone) {
    const p0 = playNow();
    if (p0?.kind !== 'PONG')
        return;
    const id = p0.order[p0.cur];
    if (!id)
        return;
    const ev = gameStep({ t: 'PONG_ROLL', zone }, `${nick(id)}'s roll`, true);
    if (!ev)
        return;
    paint();
    const beats = [{ line: line(['GAME6-RESULT-04', 'GAME6-RESULT-03', 'GAME6-RESULT-02', 'GAME6-RESULT-01'][zone]), sfx: zone ? 'success' : 'fail' }];
    const done = happened(ev, 'PONG_DONE');
    if (!done)
        return tell('g6.roll', beats, pongPrompt);
    const p = playNow();
    const ctx = playCtx(state(), roundNow());
    const average = (t) => {
        const x = p.kind === 'PONG' ? pongTally(p, ctx, t) : { points: 0, rollers: 0 };
        return tenthsWords(x.rollers ? Math.round((x.points * 10) / x.rollers) : 0);
    };
    tell('g6.last', beats, () => void flowResult(done['none'] && !isSold() ? [line('GAME6-END-01'), line('GAME6-END-03')] : [line('GAME6-END-01'), line('GAME6-END-02', { santa_average_words: average('A'), grinch_average_words: average('B') })]));
}
/* Chopstick Cup. The relay is real; the app keeps the fifteen seconds, takes each player's count from the host and keeps the tally. */
function handsPrompt() {
    const p = playNow();
    if (p?.kind !== 'HANDS')
        return;
    paint();
    if (p.stage === 'COUNT')
        return say(line('APP-HANDS-COUNT-01'));
    if (p.stage === 'RUN')
        return;
    const a = p.order.A[p.leg];
    const b = p.order.B[p.leg];
    const leg = numberWords(p.leg + 1);
    if (a && b)
        return say(line('GAME7-LIVE-01', { leg_words: leg, player_a: nick(a), player_b: nick(b) }));
    const solo = a ?? b;
    if (solo)
        say(who('GAME7-LIVE-02', solo, { leg_words: leg, team: teamWord(a ? 'A' : 'B') }));
}
function handsGo() {
    if (!gameStep({ t: 'HANDS_GO' }, 'starting the fifteen seconds', true))
        return;
    startGameClock(HANDS_LEG_MS);
    director.playSfx('begin');
    paint();
    say(line('GAME7-LIVE-03'));
}
/** The leg is back on the table without its clock (an Undo): give it a fresh fifteen seconds. */
function handsRestart() {
    startGameClock(HANDS_LEG_MS);
    director.playSfx('begin');
    say(line('GAME7-LIVE-03'));
}
function handsTime(auto) {
    const ev = gameStep({ t: 'HANDS_TIME' }, 'time on the leg', true, auto);
    if (!ev)
        return;
    clearGameClock();
    director.playSfx('buzzer');
    gv.bowls = { A: '', B: '' };
    paint();
    tell('g7.time', [{ line: line('GAME7-RESULT-01'), holdMs: 300 }, { line: line('APP-HANDS-COUNT-01') }]);
}
/** The host has counted what the two players carried. The app adds it to each team's tally. */
function handsCount() {
    const p = playNow();
    if (p?.kind !== 'HANDS' || p.stage !== 'COUNT')
        return;
    const playerA = p.order.A[p.leg] ?? null;
    const playerB = p.order.B[p.leg] ?? null;
    const read = (t, here) => {
        if (!here)
            return 0;
        const raw = (document.getElementById(`bowl${t}`)?.value ?? gv.bowls[t]).trim();
        return /^\d{1,2}$/.test(raw) ? Number(raw) : NaN;
    };
    const a = read('A', playerA !== null);
    const b = read('B', playerB !== null);
    const ev = Number.isNaN(a) || Number.isNaN(b) || a > HANDS_MAX_COUNT || b > HANDS_MAX_COUNT ? null : gameStep({ t: 'HANDS_COUNT', a, b }, 'the count for this leg', true);
    if (!ev)
        return say(line('APP-HANDS-BAD-01'));
    gv.bowls = { A: '', B: '' };
    paint();
    const leg = playerA && playerB
        ? { line: line('GAME7-RESULT-03', { player_a: nick(playerA), santa_count_words: numberWords(a), player_b: nick(playerB), grinch_count_words: numberWords(b) }), sfx: 'chime', holdMs: 300 }
        : { line: who('GAME7-RESULT-04', (playerA ?? playerB), { count_words: numberWords(playerA ? a : b) }), sfx: 'chime', holdMs: 300 };
    const done = happened(ev, 'HANDS_DONE');
    if (!done)
        return tell('g7.leg', [leg], handsPrompt);
    tell('g7.last', [leg, { line: line('GAME7-LIVE-05') }, { line: line('GAME7-RESULT-02', { santa_count_words: numberWords(Number(done['a'])), grinch_count_words: numberWords(Number(done['b'])) }), holdMs: 300 }], () => void flowResult(done['none'] && !isSold() ? [line('GAME7-END-01'), line('GAME7-END-02')] : [line('GAME7-END-01')]));
}
/* Wrap a Teammate. The wrapping is real; the app keeps the two minutes and takes the host's verdict. */
function wrapPrompt() {
    const p = playNow();
    if (p?.kind !== 'WRAP')
        return;
    if (p.stage === 'PICK')
        return wrapAsk(true);
    gv.pick = null;
    paint();
    if (p.stage === 'JUDGE')
        say(line('GAME8-LIVE-06'));
}
/** Both team plaques: tap who is being wrapped. A second tap on the same team changes the choice. */
function wrapAsk(speak) {
    const p = playNow();
    if (p?.kind !== 'WRAP')
        return;
    const ctx = playCtx(state(), roundNow());
    const ready = TEAM_IDS.every((t) => p.model[t] !== null || !ctx.seats.some((x) => x.teamId === t));
    const flag = {};
    for (const t of TEAM_IDS)
        if (p.model[t])
            flag[p.model[t]] = 'The gift';
    gv.pick = { team: null, off: [], stamp: '', flag, onPick: wrapModel, primary: ready ? { label: 'Start 2:00', run: wrapGo } : null };
    paint();
    if (speak)
        say(line('GAME8-LIVE-01'));
}
function wrapModel(id) {
    if (!gameStep({ t: 'WRAP_MODEL', playerId: id }, `${nick(id)} as the gift`, true))
        return;
    director.playSfx('lock');
    wrapAsk(false);
    say(who('GAME8-LIVE-02', id, { team: teamWord(teamOfPlayer(id)) }));
}
function wrapGo() {
    if (!gameStep({ t: 'WRAP_GO' }, 'starting the two minutes', true))
        return say(line('APP-WRAP-NEED-01'));
    gv.pick = null;
    startGameClock(WRAP_MS);
    director.playSfx('begin');
    paint();
    say(line('GAME8-LIVE-03'));
}
function wrapRestart() {
    startGameClock(WRAP_MS);
    director.playSfx('begin');
    say(line('GAME8-LIVE-03'));
}
function wrapTime(auto) {
    if (!gameStep({ t: 'WRAP_TIME' }, 'time on the wrapping', true, auto))
        return;
    clearGameClock();
    director.playSfx('buzzer');
    paint();
    tell('g8.time', [{ line: line('GAME8-RESULT-01'), holdMs: 300 }, { line: line('GAME8-LIVE-06') }]);
}
function wrapVerdict(winner) {
    if (!gameStep({ t: 'WRAP_VERDICT', winner }, 'the wrapping verdict', true))
        return;
    paint();
    tell('g8.last', [{ line: winner === 'TIE' ? line('GAME8-RESULT-03') : line('GAME8-RESULT-02', { team: teamWord(winner) }), sfx: 'success', holdMs: 400 }], () => void flowResult([line('GAME8-END-01')]));
}
/* Grab the Mic. The app names the singer; the word comes off a shuffled bank of twenty. */
function micPrompt() {
    const p = playNow();
    if (p?.kind !== 'MIC')
        return;
    gv.pick = null;
    gv.wordUp = p.stage !== 'READY';
    // A steal that was waiting when the page reloaded, or came back with an Undo: put the question to the host again.
    if (p.stage === 'STEAL') {
        micAskThief();
        return say(line('APP-MIC-THIEF-01'));
    }
    if (p.stage === 'SING')
        return paint();
    gv.ring = null;
    paint();
    const id = p.order[p.turn];
    if (!id)
        return;
    tell('g9.ready', [...(p.turn === p.order.length - 1 && p.order.length > 1 ? [{ line: line('GAME9-LIVE-03'), sfx: 'chime' }] : []), { line: who('GAME9-LIVE-01', id, { team: teamWord(teamOfPlayer(id)) }) }]);
}
function micReveal() {
    if (!gameStep({ t: 'MIC_REVEAL' }, 'showing the word', true))
        return;
    // The word and the clock arrive in the same frame. The word itself is never spoken.
    gv.wordUp = true;
    startRing(10_000, 'think');
    director.playSfx('begin');
    paint();
    say(line('GAME9-LIVE-02'));
}
function micVerdict(v) {
    const p0 = playNow();
    if (p0?.kind !== 'MIC')
        return;
    const id = p0.order[p0.turn];
    if (!id)
        return;
    const ev = gameStep({ t: 'MIC_VERDICT', v }, `the ruling on ${nick(id)}`, true);
    if (!ev)
        return;
    if (v === 'CORRECT')
        return micAfter(ev, [{ line: line('GAME9-RESULT-01', { team: teamWord(teamOfPlayer(id)) }), sfx: 'success', holdMs: 300 }]);
    // Nobody on the other side to steal it: the word simply wins.
    if (happened(ev, 'MIC_NEXT') || happened(ev, 'MIC_DONE'))
        return micAfter(ev, [{ line: line('GAME9-RESULT-05'), sfx: 'fail' }]);
    startRing(5_000, 'steal');
    micAskThief();
    director.playSfx('buzzer');
    say(line(v === 'WRONG' ? 'GAME9-RESULT-02' : 'GAME9-RESULT-03', { other_team: teamWord(otherTeam(teamOfPlayer(id))) }));
}
function micAskThief() {
    const p = playNow();
    if (p?.kind !== 'MIC')
        return;
    const id = p.order[p.turn];
    if (!id)
        return;
    gv.pick = { team: otherTeam(teamOfPlayer(id)), off: [], stamp: '', onPick: (x) => micSteal(true, x), left: [{ label: 'Team steal', kind: 'cream', run: () => micSteal(true, null) }], right: [{ label: 'No steal', kind: 'cream', run: () => micSteal(false, null) }] };
    paint();
}
function micSteal(ok, id) {
    const p0 = playNow();
    if (p0?.kind !== 'MIC')
        return;
    const singer = p0.order[p0.turn];
    if (!singer)
        return;
    const thief = otherTeam(teamOfPlayer(singer));
    const ev = gameStep({ t: 'MIC_STEAL', ok, playerId: id }, 'the steal', true);
    if (!ev)
        return;
    micAfter(ev, [ok ? { line: line('GAME9-RESULT-04', { team: teamWord(thief) }), sfx: 'success', holdMs: 300 } : { line: line('GAME9-RESULT-05'), sfx: 'fail' }]);
}
/** A word is settled. The card turns face down at once: the next word must not be seen before its singer is named. */
function micAfter(ev, beats) {
    gv.wordUp = false;
    gv.ring = null;
    gv.pick = null;
    paint();
    const done = happened(ev, 'MIC_DONE');
    if (!done)
        return tell('g9.after', beats, micPrompt);
    tell('g9.last', beats, () => void flowResult(done['none'] && !isSold() ? [line('GAME9-END-01'), line('GAME9-END-03')] : [line('GAME9-END-01'), line('GAME9-END-02', { santa_count_words: numberWords(Number(done['a'])), grinch_count_words: numberWords(Number(done['b'])) })]));
}
/* ---- painting a game ---- */
const token = (iconId, cls = '') => h('span', { class: `token ${cls}` }, icon(iconId));
const CUP_ICON = { CUP: 'i-cup', CANE: 'i-cane', ORNAMENT: 'i-ornament', GIFT: 'i-gift' };
const hero = (id, cls = '') => {
    const p = playerById(state(), id);
    const el = h('div', { class: `hero ${cls}` });
    if (p)
        el.append(playerChip(p));
    return el;
};
const ringEl = () => {
    const el = h('div', { class: 'tring', id: 'gameRing', hidden: true }, h('span', { class: 'tring__num', id: 'gameRingNum' }));
    el.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ring__track" cx="60" cy="60" r="52"/><circle class="ring__fill" id="gameRingFill" cx="60" cy="60" r="52"/></svg>');
    return el;
};
const plate = (text, cls = '') => h('p', { class: `bigplate ${cls}`, style: `--len:${Math.max(12, text.length)}`, text });
function tableOf(s, round, p) {
    const ctx = playCtx(s, round);
    switch (p.kind) {
        case 'RPS': {
            const cur = rpsCurrent(p);
            if (!cur)
                return h('div', { class: 'tbl' }, p.champion ? hero(p.champion, 'hero--big') : null, h('div', { class: 'stamp stamp--gold' }, icon('i-crown'), 'Champion'));
            const m = cur.match;
            const name = rpsRoundName(p, cur.r);
            const judges = p.rounds.flat().filter((x) => !x.bye && x.winner).length;
            const side = (id, wins) => h('div', { class: 'vs__side' }, id ? hero(id) : null, h('div', { class: 'throws', 'aria-label': `${wins} throws won` }, ...[0, 1].map((i) => h('i', { class: i < wins ? 'is-on' : '' }))));
            return h('div', { class: 'tbl tbl--vs' }, side(m.a, m.wa), h('div', { class: 'vs__mid' }, h('div', { class: 'vs-badge', text: 'VS' }), h('span', { class: 'tag', text: name === 'FINAL' ? 'The final' : name === 'SEMI' ? 'Semifinal' : `Round ${cur.r + 1}, match ${cur.m + 1} of ${p.rounds[cur.r].length}` }), h('span', { class: 'tag tag--quiet', text: 'First to 2' }), judges ? h('span', { class: 'tag tag--judge', text: `${judges} on the judges' bench` }) : null), side(m.b, m.wb));
        }
        case 'CUP': {
            const showing = (i) => p.owner[i] !== null || gv.cupOpen.includes(i);
            const lifting = gv.cupOpen.filter((i) => !gv.cupSeen.includes(i));
            gv.cupSeen = [...gv.cupOpen];
            return h('div', { class: 'tbl tbl--cup' }, plate(p.turn === null ? `${TEAMS[p.chooser].name} chooses the order` : p.crediting ? `A pair for ${TEAMS[p.crediting].name}` : `${TEAMS[p.turn].name}: pick ${p.picks.length === 0 ? 'two boxes' : p.picks.length === 1 ? 'one more' : 'made'}`, 'bigplate--quiet'), h('div', { class: 'vault' }, ...p.owner.map((_, i) => {
                // The one place the secret is read, and only for a box that is face up.
                const face = showing(i) ? icon(CUP_ICON[p.secret[i]]) : null;
                const b = h('button', { class: `gbox${p.owner[i] ? ` is-found gbox--${p.owner[i]}` : ''}${showing(i) ? ' is-open' : ''}${lifting.includes(i) ? ' is-new' : ''}${p.picks.includes(i) ? ' is-picked' : ''}`, type: 'button', disabled: p.owner[i] !== null || p.turn === null || p.crediting !== null || p.picks.length >= 2 || p.picks.includes(i), 'aria-label': `Box ${CUP_LETTERS[i]}${p.owner[i] ? `, found by ${TEAMS[p.owner[i]].name}` : ''}` }, h('span', { class: 'gbox__lid', text: CUP_LETTERS[i] }), h('span', { class: 'gbox__in' }, face));
                b.addEventListener('click', () => cupPick(i));
                return b;
            })), h('div', { class: 'tally' }, ...TEAM_IDS.map((t) => h('span', { class: `tally__t tally__t--${t}` }, icon(TEAMS[t].icon), `${p.pairs[t]} ${p.pairs[t] === 1 ? 'pair' : 'pairs'}`))));
        }
        case 'SNIPER': {
            const id = p.order[p.cur] ?? p.order[p.order.length - 1];
            const mine = p.throws[id] ?? [];
            const next = p.order[p.cur + 1];
            return h('div', { class: 'tbl tbl--lane' }, hero(id), h('div', { class: 'lane' }, h('div', { class: 'canes', 'aria-label': `${mine.length} of 3 thrown` }, ...[0, 1, 2].map((i) => token('i-cane', mine[i] === 'H' ? 'is-hit' : mine[i] === 'M' ? 'is-miss' : ''))), h('div', { class: 'tally' }, ...TEAM_IDS.map((t) => { const x = sniperTally(p, ctx, t); return h('span', { class: `tally__t tally__t--${t}` }, icon(TEAMS[t].icon), `${x.hits} of ${x.attempts}`); })), h('span', { class: 'tag tag--quiet', text: `${Math.min(p.cur + 1, p.order.length)} of ${p.order.length}${next ? `, then ${nick(next)}` : ''}${p.faulted.includes(id) ? '. Retry used' : ''}` })), token('i-bucket', 'token--big'));
        }
        case 'TTT': {
            // No board on screen and nothing to step through: the game is on the floor. The table says so and waits for the winner.
            const result = p.winner === null ? 'Playing on the floor board' : p.winner === 'DRAW' ? 'A draw' : `${TEAMS[p.winner].name} wins`;
            return h('div', { class: 'tbl tbl--lane tbl--relay' }, token(p.winner === null ? 'i-cup' : 'i-trophy', 'token--big'), h('div', { class: 'lane' }, plate(result, 'bigplate--quiet'), h('div', { class: 'tally' }, ...TEAM_IDS.map((t) => h('span', { class: `tally__t tally__t--${t}` }, icon(TEAMS[t].icon), `${TEAMS[t].short} plays ${TTT_MARK[t]}`))), h('span', { class: 'tag tag--quiet', text: p.winner === null ? 'Host: tap the winner when the game is over' : 'Result in' })));
        }
        case 'PONG': {
            // The table is real. The app is the tally: who rolls, what each team has, and what the last roll was worth.
            const id = p.order[p.cur] ?? p.order[p.order.length - 1];
            const before = p.cur > 0 ? p.rolls[p.order[p.cur - 1]] : undefined;
            const next = p.order[p.cur + 1];
            return h('div', { class: 'tbl tbl--lane tbl--relay' }, hero(id), h('div', { class: 'lane' }, plate(before === undefined ? `${nick(id)} rolls first` : `Last roll: ${before === 0 ? 'off, 0' : before === 1 ? '1 point' : `${before} points`}`, 'bigplate--quiet'), h('div', { class: 'tally' }, ...TEAM_IDS.map((t) => { const x = pongTally(p, ctx, t); return h('span', { class: `tally__t tally__t--${t}` }, icon(TEAMS[t].icon), `${x.points} from ${x.rolled} of ${x.rollers}`); })), h('span', { class: 'tag tag--quiet', text: `Roll ${Math.min(p.cur + 1, p.order.length)} of ${p.order.length}${next ? `, then ${nick(next)}` : ''}` })), token('i-point', 'token--big'));
        }
        case 'HANDS': {
            // The relay is real. The table shows who is up, the clock, and each team's tally as the app adds it up.
            const tally = (t) => h('span', { class: `tally__t tally__t--${t}` }, icon(TEAMS[t].icon), `${TEAMS[t].short}: ${p.counts[t]}`);
            if (p.stage === 'COUNT' && !p.done) {
                const field = (t) => {
                    const id = p.order[t][p.leg];
                    if (!id)
                        return h('div', { class: `bowl bowl--${t}` }, h('span', { class: 'bowl__team' }, icon(TEAMS[t].icon), TEAMS[t].name), h('span', { class: 'tag tag--quiet', text: 'Nobody this leg' }), tally(t));
                    const input = h('input', { id: `bowl${t}`, class: 'entry__input bowl__input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: 2, placeholder: 'count', 'aria-label': `Items ${nick(id)} carried for ${TEAMS[t].name}` });
                    input.value = gv.bowls[t];
                    input.addEventListener('input', () => { gv.bowls[t] = input.value; });
                    return h('label', { class: `bowl bowl--${t}` }, h('span', { class: 'bowl__team' }, icon(TEAMS[t].icon), `${nick(id)}, ${TEAMS[t].name}`), input, tally(t));
                };
                const lock = button({ label: 'Lock the count', kind: 'gold', run: () => undefined }, 'btn--small bowls__lock');
                lock.type = 'submit';
                const form = h('form', { class: 'bowls', autocomplete: 'off', novalidate: true }, field('A'), token('i-cup', 'token--big'), field('B'), lock);
                form.addEventListener('submit', (e) => { e.preventDefault(); handsCount(); });
                return h('div', { class: 'tbl tbl--bowls' }, form);
            }
            const side = (t) => {
                const id = p.order[t][p.leg];
                return h('div', { class: 'vs__side' }, id ? hero(id) : h('span', { class: 'tag tag--quiet', text: `${TEAMS[t].short}: all done` }), tally(t));
            };
            return h('div', { class: 'tbl tbl--vs' }, side('A'), h('div', { class: 'vs__mid' }, p.stage === 'RUN' ? ringEl() : token('i-cup', 'token--big'), h('span', { class: 'tag', text: `Leg ${Math.min(p.leg + 1, handsLegs(p))} of ${handsLegs(p)}` }), h('span', { class: 'tag tag--quiet', text: p.stage === 'RUN' ? 'Chopsticks only' : p.done ? 'The tally is in' : '15 seconds each' })), side('B'));
        }
        case 'WRAP': {
            const safe = h('span', { class: 'tag tag--safe', text: 'Face and neck stay clear. Tape on paper only.' });
            // While the gifts are being chosen the two team plaques take the sides, so the table is just the prop and the rule.
            if (p.stage === 'PICK')
                return h('div', { class: 'tbl tbl--wrap' }, token('i-gift', 'token--big'), h('span', { class: 'tag', text: 'Tap who gets wrapped' }), safe);
            const side = (t) => h('div', { class: 'vs__side' }, p.model[t] ? hero(p.model[t]) : token('i-gift', 'token--big'), h('span', { class: 'tag tag--quiet', text: `${TEAMS[t].short}'s gift` }));
            return h('div', { class: 'tbl tbl--vs' }, side('A'), h('div', { class: 'vs__mid' }, p.stage === 'RUN' ? ringEl() : token('i-gift', 'token--big'), h('span', { class: 'tag', text: p.stage === 'RUN' ? 'The whole team wraps' : 'Hands off. The host judges' }), safe), side('B'));
        }
        case 'MIC': {
            const id = p.order[Math.min(p.turn, p.order.length - 1)];
            const word = p.bank[p.turn] ?? '';
            return h('div', { class: 'tbl tbl--mic' }, h('div', { class: `wordcard${gv.wordUp ? ' is-up' : ''}` }, h('span', { class: 'wordcard__w', style: `--len:${Math.max(4, gv.wordUp ? word.length : 1)}`, text: gv.wordUp ? word : '?' })), h('div', { class: 'lane' }, ringEl(), h('span', { class: 'tag', text: `Turn ${Math.min(p.turn + 1, p.order.length)} of ${p.order.length}` }), ...(p.stage === 'STEAL' ? [] : [h('span', { class: 'tag tag--quiet', text: p.stage === 'SING' ? 'Think 10 s, then 3 words of any song' : 'The word is only a spark' })]), h('div', { class: 'tally' }, ...TEAM_IDS.map((t) => h('span', { class: `tally__t tally__t--${t}` }, icon(TEAMS[t].icon), `${p.words[t]} landed`)))), id ? hero(id, p.stage === 'STEAL' ? 'is-out' : '') : token('i-mic', 'token--big'));
        }
    }
}
/** A team plaque of contestants to tap. Used whenever the host has to say who. */
function pickPlaque(s, round, t, ask) {
    const grid = h('div', { class: 'team__grid', id: `pick${t}` });
    for (const p of activeTeamPlayers(s, t)) {
        const out = round.sittingOut.includes(p.id);
        const off = out || ask.off.includes(p.id) || (ask.team !== null && ask.team !== t);
        const c = playerChip(p, { button: true });
        c.disabled = off;
        if (off)
            c.classList.add('is-benched');
        if (out || ask.off.includes(p.id))
            c.append(h('span', { class: 'pchip__flag', text: out ? 'Sold' : ask.stamp }));
        else if (ask.flag?.[p.id]) {
            c.classList.add('is-chosen');
            c.append(h('span', { class: 'pchip__flag pchip__flag--gold', text: ask.flag[p.id] }));
        }
        c.addEventListener('click', () => ask.onPick(p.id));
        grid.append(c);
    }
    return h('div', { class: `team team--${t}${ask.team !== null && ask.team !== t ? ' is-away' : ''}`, 'data-team': t }, h('header', { class: 'team__head' }, h('span', { class: 'team__icon' }, icon(TEAMS[t].icon)), h('span', { class: 'team__name', text: TEAMS[t].name })), grid);
}
function paintRound(s) {
    const round = currentRound(s);
    if (!round)
        return;
    const g = GAMES[round.gameType];
    const p = round.play;
    const offer = s.sellOffers.find((o) => o.roundId === round.id);
    $('roundBadge').textContent = `Game ${g.number} of ${GAME_ORDER.length}`;
    $('roundTitle').textContent = g.title;
    $('roundTitle').style.setProperty('--len', String(g.title.length));
    $('roundPool').textContent = round.sale ? `Sold for ${RULES.sell.bank}` : `${POOL_PER_GAME} points`;
    const stage = $('roundStage');
    const step = gv.step === 'play' && gv.pick ? 'pick' : gv.step;
    stage.dataset['step'] = step;
    stage.parentElement.dataset['step'] = step;
    const teams = s.players.map((x) => `${x.id}${x.teamId}${x.active ? '' : 'x'}`).join();
    const key = step === 'rules' || step === 'ready' ? `demo|${round.id}` : [step, round.id, JSON.stringify(p), gv.cupOpen.join(), gv.wordUp, offer?.status, gv.pick ? `${gv.pick.team}|${gv.pick.off.join()}|${gv.pick.stamp}|${JSON.stringify(gv.pick.flag ?? {})}` : '', teams, view.tracker.A, view.tracker.B].join('|');
    if (!changed('round', key))
        return;
    // Entrances play once per scene (a new match, a new thrower, a new word), not on every repaint of the same one.
    const cur = p?.kind === 'RPS' ? rpsCurrent(p) : null;
    const scene = [step, round.id, !p ? '' : p.kind === 'RPS' ? `${cur?.r}.${cur?.m}` : p.kind === 'SNIPER' ? p.cur : p.kind === 'MIC' ? p.turn : p.kind === 'TTT' ? 0 : p.kind === 'PONG' ? p.cur : p.kind === 'HANDS' ? `${p.leg}.${p.stage === 'COUNT'}` : p.kind === 'WRAP' ? p.stage : ''].join('|');
    const fresh = scene !== gv.scene;
    gv.scene = scene;
    const row = scoreboard(s).rounds[round.index];
    if (step === 'title')
        stage.replaceChildren(h('div', { class: 'titlecard' }, h('span', { class: 'titlecard__n', text: `Game ${g.number}` }), h('h3', { class: 'titlecard__t', style: `--len:${g.title.length}`, text: g.title }), h('p', { class: 'titlecard__s', text: g.scoring }), h('ul', { class: 'tags' }, ...g.supplies.map((x) => h('li', { text: x })))));
    else if (step === 'sell') {
        const seller = offer?.playerId ? playerById(s, offer.playerId) : undefined;
        const decided = offer?.status === 'ACCEPTED' || offer?.status === 'REFUSED';
        stage.replaceChildren(h('div', { class: 'tbl tbl--sell' }, seller ? hero(seller.id, 'hero--spot') : token('i-gift', 'token--big'), h('div', { class: 'lane' }, plate(!seller ? 'No offer this game' : decided ? (offer.status === 'ACCEPTED' ? 'Sold!' : 'No deal!') : `${seller.nickname}: sell this game?`, decided ? 'bigplate--cmd' : 'bigplate--quiet'), seller && !decided ? h('div', { class: 'terms' }, h('p', { class: 'term term--sell' }, h('b', { text: 'Sell' }), `${TEAMS[seller.teamId].short} banks 4 now. ${seller.nickname} sits out. ${TEAMS[otherTeam(seller.teamId)].short} can win 6 at most.`), h('p', { class: 'term' }, h('b', { text: 'No deal' }), 'Play for all 10. Win it and it is 2 toward MVP.')) : null), seller && !decided ? ringEl() : h('div', { class: `stamp ${offer?.status === 'ACCEPTED' ? 'stamp--gold' : ''}`, hidden: !decided }, offer?.status === 'ACCEPTED' ? `${TEAMS[seller.teamId].short} banks ${RULES.sell.bank}` : `Playing for ${POOL_PER_GAME}`)));
    }
    else if (step === 'rules' || step === 'ready') {
        stage.replaceChildren(buildDemo(round.gameType));
        setDemo(gv.demo);
    }
    else if (step === 'result')
        stage.replaceChildren(h('div', { class: 'tbl tbl--result' }, ...TEAM_IDS.map((t) => h('div', { class: `resultcard resultcard--${t}` }, h('span', { class: 'resultcard__team' }, icon(TEAMS[t].icon), TEAMS[t].name), h('span', { class: 'resultcard__pts', text: String(row[t]) }), h('span', { class: 'resultcard__sub', text: resultWhy(round, t, row[t]) })))));
    else if (!p)
        stage.replaceChildren();
    else if (step === 'pick' && gv.pick)
        stage.replaceChildren(h('div', { class: 'pick' }, pickPlaque(s, round, 'A', gv.pick), h('div', { class: 'pick__mid' }, tableOf(s, round, p)), pickPlaque(s, round, 'B', gv.pick)));
    else
        stage.replaceChildren(tableOf(s, round, p));
    if (fresh)
        stage.firstElementChild?.classList.add('is-fresh');
}
/** Countdown rings on the table: the sell lobby, the swap huddle, the room games' clocks and the Mic's five seconds. Called every frame. */
function paintRings(s, now) {
    const el = document.getElementById('gameRing');
    if (!el)
        return;
    let left = 0;
    let total = 1;
    let on = false;
    /** Clocks started by the page run faster with the test speed; the sell lobby and the huddle never do. */
    let scale = 1;
    const round = currentRound(s);
    const offer = round ? s.sellOffers.find((o) => o.roundId === round.id) : undefined;
    const huddle = s.swapWindows.find((w) => w.status === 'HUDDLE');
    const timer = s.phase === 'ROUND_INTRO' && offer?.status === 'LOBBY' ? s.timers[`sell:${offer.id}`] : s.phase === 'INTERLUDE' && huddle ? s.timers[`swap:${huddle.id}`] : undefined;
    if (timer) {
        left = timerRemaining(timer, now);
        total = timer.durationMs;
        on = true;
        const key = `${timer.id}:done`;
        if (left <= 0 && gv.ringSaid !== key && !s.pause) {
            gv.ringSaid = key;
            director.playSfx('buzzer');
            if (!runner.active)
                say(line('APP-SELL-WAIT-01'));
            paint();
        }
    }
    else if (gameClock(s)) {
        // The room games run on a saved clock. At zero Chopstick Cup and Wrap a Teammate move on by themselves, once;
        // a Tic Tac Toe board waits for the host's call.
        const clock = gameClock(s);
        const kind = round.play.kind;
        left = timerRemaining(clock, now);
        total = clock.durationMs;
        on = true;
        scale = view.speed;
        const real = left * view.speed;
        const call = left <= 0 ? 'done' : kind === 'HANDS' ? (real <= 5_000 ? 'GAME7-LIVE-04' : '') : real <= 10_000 ? 'GAME8-LIVE-05' : real <= 60_000 ? 'GAME8-LIVE-04' : '';
        const key = `${clock.id}:${clock.startedAt}:${call}`;
        if (call && !s.pause && gv.ringSaid !== key) {
            gv.ringSaid = key;
            if (call !== 'done')
                say(line(call));
            else if (kind === 'HANDS')
                return handsTime(true);
            else if (kind === 'WRAP')
                return wrapTime(true);
        }
    }
    else if (gv.ring) {
        left = gv.ring.frozen ?? Math.max(0, gv.ring.until - now);
        total = gv.ring.ms;
        on = true;
        scale = view.speed;
        if (left <= 0 && gv.ringSaid !== gv.ring.label && !s.pause) {
            gv.ringSaid = gv.ring.label;
            director.playSfx('buzzer');
            // Grab the Mic: thinking time is over. The singer sings three words now, and the host rules on it.
            if (gv.ring.label === 'think')
                say(line('GAME9-LIVE-04'));
        }
    }
    el.hidden = !on;
    if (!on)
        return;
    const secs = Math.ceil((left * scale) / 1000);
    el.classList.toggle('is-out', left <= 0);
    el.classList.toggle('is-long', total * scale > 60_000);
    // A clock longer than a minute reads as minutes and seconds: 2:00, 1:59 …
    $('gameRingNum').textContent = left <= 0 ? 'Time' : total * scale > 60_000 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : String(secs);
    document.getElementById('gameRingFill').style.strokeDashoffset = String(326.7 * (1 - left / total));
}
/* ---- between games: the leaderboard, then the swap ---- */
async function flowBoard() {
    const s = state();
    const sb = scoreboard(s);
    gv.pick = null;
    gv.ring = null;
    paint();
    if (s.interlude?.steps[s.interlude.index] === 'SWAP')
        return void flowSwap();
    dispatch({ type: 'LEADERBOARD_REVEALED', revealId: uuid() });
    await play({ id: 'board.open', settle: syncTracker, beats: [{ line: line('BOARD-01'), sfx: 'whoosh', holdMs: 300, enter: syncTracker }, ...standingsLines(sb.A, sb.B).map((l) => ({ line: l }))] });
}
function boardNext() {
    runner.cancel();
    if (!dispatch({ type: 'INTERLUDE_NEXT' }).ok)
        return;
    director.playSfx('confirm');
    if (state().phase === 'INTERLUDE')
        return void flowSwap();
    void flowHub();
}
async function flowSwap() {
    let w = state().swapWindows.find((x) => x.afterRoundIndex === state().interlude?.afterRoundIndex);
    if (!w) {
        if (!dispatch({ type: 'SWAP_OPEN', windowId: uuid(), seed: randomSeed() }).ok)
            return;
        w = state().swapWindows[state().swapWindows.length - 1];
    }
    gv.ringSaid = '';
    paint();
    if (w.status === 'SKIPPED')
        return void play({ id: 'swap.none', beats: [{ line: line('SWAP-04') }, { line: line('APP-SWAP-NONE-01') }, { line: line('SWAP-05') }] });
    if (w.status === 'RESOLVED')
        return void play({ id: 'swap.closed', beats: [{ line: line('SWAP-05') }] });
    await play({ id: 'swap.open', beats: [{ line: line('SWAP-01'), sfx: 'chime', holdMs: 300 }, { line: line('APP-SWAP-HOW-01') }] });
}
function swapNominate(t, playerId) {
    if (!dispatch({ type: 'SWAP_NOMINATE', teamId: t, playerId }).ok)
        return;
    director.playSfx('lock');
    say(who('APP-SWAP-SENDS-01', playerId, { team: teamWord(t) }));
}
/** Both nominees are in, or the clock ran out: anyone a team did not name is chosen by lot, then the two cross. */
function swapConfirm() {
    runner.cancel();
    const lots = [];
    for (const t of TEAM_IDS) {
        const w = state().swapWindows.find((x) => x.status === 'HUDDLE');
        if (!w || w.nominations[t])
            continue;
        if (!dispatch({ type: 'SWAP_RANDOM', teamId: t }).ok)
            return;
        const pick = state().swapWindows.find((x) => x.status === 'HUDDLE').nominations[t];
        lots.push(who('APP-SWAP-LOT-01', pick.playerId, { team: teamWord(t) }));
    }
    const w = state().swapWindows.find((x) => x.status === 'HUDDLE');
    if (!w)
        return;
    const movers = TEAM_IDS.map((t) => w.nominations[t].playerId);
    if (!dispatch({ type: 'SWAP_CONFIRM' }).ok)
        return;
    void play({ id: 'swap.done', beats: [...lots.map((l) => ({ line: l })), ...movers.map((id, i) => ({ line: who('SWAP-03', id), sfx: i === 0 ? 'flip' : undefined, holdMs: 300 })), { line: line('SWAP-05') }] });
}
function paintBoard(s) {
    const sb = scoreboard(s);
    const it = s.interlude;
    const swapping = it?.steps[it.index] === 'SWAP';
    const w = swapping ? s.swapWindows.find((x) => x.afterRoundIndex === it.afterRoundIndex) : undefined;
    const rows = $('boardRows');
    const stage = $('swapStage');
    rows.hidden = swapping;
    stage.hidden = !swapping;
    stage.parentElement.dataset['step'] = swapping ? 'pick' : 'board';
    $('boardBadge').textContent = `After game ${(it?.afterRoundIndex ?? 0) + 1}`;
    $('boardTitle').textContent = swapping ? 'The swap' : 'Leaderboard';
    if (!swapping) {
        const order = [...TEAM_IDS].sort((a, b) => view.tracker[b] - view.tracker[a] || (a < b ? -1 : 1));
        if (!changed('board', `${order.join()}|${view.tracker.A}|${view.tracker.B}|${sb.rounds.map((r) => `${r.A}-${r.B}`).join()}`))
            return;
        // Rows keep their identity and move, so a change of lead is something you watch happen.
        const first = new Map([...rows.children].map((el) => [el.dataset['team'], el.getBoundingClientRect().top]));
        rows.replaceChildren(...order.map((t, i) => h('li', { class: `brow brow--${t}${i === 0 && view.tracker.A !== view.tracker.B ? ' is-lead' : ''}`, 'data-team': t }, h('span', { class: 'brow__rank', text: view.tracker.A === view.tracker.B ? '=' : String(i + 1) }), h('span', { class: 'brow__team' }, h('span', { class: 'team__icon' }, icon(TEAMS[t].icon)), TEAMS[t].name), h('ol', { class: 'brow__games', 'aria-label': 'Points by game' }, ...sb.rounds.map((r, k) => h('li', { class: s.rounds[k].status === 'COMPLETE' ? (r.sold ? 'is-sold' : 'is-done') : '', text: s.rounds[k].status === 'COMPLETE' ? String(r[t]) : String(k + 1) }))), h('span', { class: 'brow__total', text: String(view.tracker[t]) }))));
        if (!reducedMotion())
            for (const el of rows.children) {
                const was = first.get(el.dataset['team']);
                if (was === undefined) {
                    el.classList.add('is-in');
                    continue;
                }
                const dy = was - el.getBoundingClientRect().top;
                if (Math.abs(dy) > 2)
                    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
            }
        return;
    }
    const crossed = swappedPlayerIds(s);
    const key = `swap|${w?.status}|${w?.nominations.A?.playerId}|${w?.nominations.B?.playerId}|${s.players.map((p) => `${p.id}${p.teamId}`).join()}`;
    if (!changed('board', key))
        return;
    const plaque = (t) => {
        const grid = h('div', { class: 'team__grid', id: `pick${t}` });
        for (const p of activeTeamPlayers(s, t)) {
            const off = !w || w.status !== 'HUDDLE' || crossed.has(p.id);
            const c = playerChip(p, { button: true, picked: w?.nominations[t]?.playerId === p.id });
            c.disabled = off;
            if (crossed.has(p.id))
                c.append(h('span', { class: 'pchip__flag', text: 'Crossed' }));
            if (off && w?.status === 'HUDDLE')
                c.classList.add('is-benched');
            c.addEventListener('click', () => swapNominate(t, p.id));
            grid.append(c);
        }
        return h('div', { class: `team team--${t}`, 'data-team': t }, h('header', { class: 'team__head' }, h('span', { class: 'team__icon' }, icon(TEAMS[t].icon)), h('span', { class: 'team__name', text: TEAMS[t].name })), grid);
    };
    stage.dataset['step'] = 'pick';
    stage.dataset['focus'] = w?.status === 'HUDDLE' && (w.nominations.A || w.nominations.B) ? 'on' : 'off';
    stage.replaceChildren(h('div', { class: 'pick' }, plaque('A'), h('div', { class: 'pick__mid' }, h('div', { class: 'tbl' }, w?.status === 'HUDDLE' ? ringEl() : h('div', { class: 'stamp stamp--gold' }, icon('i-swap'), w?.status === 'RESOLVED' ? 'Swapped' : 'No swap'), h('span', { class: 'tag', text: w?.status === 'HUDDLE' ? 'Each team sends one' : 'Teams stand' }))), plaque('B')));
}
/* ---- the finale: sudden death if level, then the winner's stage ---- */
async function flowFinale() {
    const s = state();
    const sb = scoreboard(s);
    gv.finale = 'open';
    gv.photo = false;
    gv.pick = null;
    syncTracker();
    paint();
    // Ended early by the host: say how many games were played instead of "eight games are done".
    const playedGames = s.rounds.filter((r) => r.status === 'COMPLETE').length;
    const opening = playedGames >= GAME_ORDER.length ? line('FINALE-01') : line('APP-END-01', { games_played: playedGames === 0 ? 'No games' : `${numberWords(playedGames)[0].toUpperCase()}${numberWords(playedGames).slice(1)} ${playedGames === 1 ? 'game' : 'games'}` });
    const ok = await play({ id: 'finale.open', beats: [{ line: opening, sfx: 'chime', holdMs: 400 }, { line: line('FINALE-02', { santa_points_words: numberWords(sb.A), grinch_points_words: numberWords(sb.B) }), holdMs: 400 }] });
    if (!ok)
        return;
    if (winnerStage(state()).winner === 'TIE')
        return void flowSudden();
    void flowWinner();
}
/** Every Grab the Mic word that has been face up tonight. Empty if the night ended before the Mic. */
const micWordsSeen = () => {
    const mic = state().rounds[GAME_ORDER.length - 1].play;
    return mic && mic.kind === 'MIC' ? micUsed(mic) : [];
};
async function flowSudden() {
    gv.finale = 'sudden';
    if (!state().tiebreak) {
        const used = micWordsSeen();
        if (!dispatch({ type: 'TIEBREAK_OPEN', word: tiebreakWord(randomSeed(), used) }).ok)
            return;
        paint();
        return void play({ id: 'finale.sudden', beats: [{ line: line('FINALE-03'), sfx: 'buzzer', holdMs: 400 }, { line: line('FINALE-04') }] });
    }
    paint();
    director.showCaption(line('FINALE-04'));
}
function suddenNominate(t, id) {
    if (!dispatch({ type: 'TIEBREAK_NOMINATE', teamId: t, playerId: id }).ok)
        return;
    director.playSfx('lock');
    say(who('APP-SUDDEN-SENDS-01', id, { team: teamWord(t) }));
}
function suddenReveal() {
    runner.cancel();
    if (!dispatch({ type: 'TIEBREAK_REVEAL' }).ok)
        return;
    director.playSfx('begin');
    say(line('APP-SUDDEN-GO-01'));
}
function suddenAgain() {
    const tb = state().tiebreak;
    if (!tb)
        return;
    const used = [...micWordsSeen(), ...tb.used];
    if (!dispatch({ type: 'TIEBREAK_REPLAY', word: tiebreakWord(randomSeed(), used) }).ok)
        return;
    say(line('APP-SUDDEN-AGAIN-01'));
}
function suddenDecide(t) {
    runner.cancel();
    if (!dispatch({ type: 'TIEBREAK_DECIDE', winner: t }).ok)
        return;
    void flowWinner();
}
async function flowWinner() {
    const w = winnerStage(state());
    if (w.winner === null || w.winner === 'TIE')
        return;
    const winner = w.winner;
    gv.finale = 'winner';
    paint();
    const swaps = w.betrayals.filter((b) => b.kind === 'SWAP').length;
    const sales = w.betrayals.filter((b) => b.kind === 'SELL' && b.sold).length;
    const count = (n, one, many) => `${numberWords(n)} ${n === 1 ? one : many}`;
    const mvpBeats = w.mvp.length === 0 ? [{ line: line('APP-FINALE-NOMVP-01') }] : [{ line: line('FINALE-07'), holdMs: 500 }, { line: line('FINALE-08', { mvp_nickname: listWords(w.mvp.map((m) => m.nickname)) }), sfx: 'success', holdMs: 400, enter: () => { gv.finale = 'podium'; paint(); } }, ...(w.mvp.length > 1 ? [{ line: line('FINALE-09') }] : [])];
    await play({
        id: 'finale.winner',
        settle: () => { gv.finale = 'podium'; paint(); },
        beats: [
            { line: line('FINALE-05', { winning_team: teamWord(winner) }), sfx: 'success', holdMs: 600 },
            { line: line('FINALE-06', { losing_team: teamWord(otherTeam(winner)) }) },
            ...mvpBeats,
            { line: swaps + sales === 0 ? line('APP-FINALE-QUIET-01') : line('APP-FINALE-RECAP-01', { swap_words: count(swaps, 'contestant', 'contestants'), sell_words: count(sales, 'game was', 'games were') }), enter: () => { gv.finale = 'podium'; paint(); } },
            { line: line('FINALE-10') },
            { line: line('FINALE-11') },
        ],
    });
    gv.finale = 'podium';
    paint();
}
function photoMoment() {
    gv.photo = !gv.photo;
    app.dataset['photo'] = gv.photo ? 'on' : 'off';
    if (gv.photo) {
        runner.cancel();
        director.playSfx('stamp');
        say(line('APP-FINALE-PHOTO-01'));
    }
    paint();
}
function paintFinale(s) {
    const w = winnerStage(s);
    const tb = s.tiebreak;
    const stage = $('finaleStage');
    const step = gv.finale === 'sudden' && tb && tb.status !== 'DECIDED' && w.winner === 'TIE' ? 'sudden' : w.winner !== null && w.winner !== 'TIE' && (gv.finale === 'winner' || gv.finale === 'podium') ? gv.finale : 'open';
    stage.dataset['step'] = step;
    if (step !== 'sudden')
        stage.dataset['focus'] = 'off';
    if (!changed('finale', [step, gv.photo, JSON.stringify(tb), w.winner, w.score.A, w.score.B, w.mvp.map((m) => m.playerId).join(), s.players.map((p) => `${p.id}${p.teamId}`).join()].join('|')))
        return;
    const scoreline = h('div', { class: 'finale__score' }, ...TEAM_IDS.map((t) => h('span', { class: `resultcard resultcard--${t}${w.winner === t ? ' is-winner' : ''}` }, h('span', { class: 'resultcard__team' }, icon(TEAMS[t].icon), TEAMS[t].name), h('span', { class: 'resultcard__pts', text: String(w.score[t]) }))));
    if (step === 'open')
        return stage.replaceChildren(scoreline);
    if (step === 'sudden' && tb) {
        const plaque = (t) => {
            const grid = h('div', { class: 'team__grid', id: `pick${t}` });
            for (const p of activeTeamPlayers(s, t)) {
                const c = playerChip(p, { button: true, picked: tb.singers[t] === p.id });
                c.disabled = tb.status === 'LIVE';
                c.addEventListener('click', () => suddenNominate(t, p.id));
                grid.append(c);
            }
            return h('div', { class: `team team--${t}`, 'data-team': t }, h('header', { class: 'team__head' }, h('span', { class: 'team__icon' }, icon(TEAMS[t].icon)), h('span', { class: 'team__name', text: TEAMS[t].name })), grid);
        };
        stage.dataset['focus'] = tb.singers.A || tb.singers.B ? 'on' : 'off';
        return stage.replaceChildren(h('div', { class: 'pick' }, plaque('A'), h('div', { class: 'pick__mid' }, h('div', { class: 'tbl tbl--mic' }, h('div', { class: `wordcard wordcard--final${tb.status === 'LIVE' ? ' is-up' : ''}` }, h('span', { class: 'wordcard__w', style: `--len:${Math.max(4, tb.status === 'LIVE' ? tb.word.length : 1)}`, text: tb.status === 'LIVE' ? tb.word : '?' })), h('span', { class: 'tag', text: 'Sudden death' }))), plaque('B')));
    }
    if (w.winner === null || w.winner === 'TIE')
        return;
    const winner = w.winner;
    const stand = (x) => {
        const p = playerById(s, x.playerId);
        const c = playerChip(p);
        if (x.isMvp && step === 'podium') {
            // On the riser the MVP steps forward. On a plinth of their own they already stand apart.
            if (w.podium.some((y) => y.playerId === x.playerId))
                c.classList.add('is-active');
            c.dataset['spot'] = '';
            // Level on credit, the honour is shared: every one of them is tagged, and the tag says so.
            c.append(h('span', { class: 'pchip__flag pchip__flag--gold', text: w.mvp.length > 1 ? 'Co-MVP' : 'MVP' }));
        }
        return c;
    };
    // Winners only on the podium, the MVP in the middle. An MVP from the other team gets a plinth of their own beside it.
    const mid = Math.floor(w.podium.length / 2);
    const ordered = [...w.podium.filter((x) => !x.isMvp)];
    ordered.splice(Math.min(mid, ordered.length), 0, ...w.podium.filter((x) => x.isMvp));
    const outsideMvp = step === 'podium' ? w.mvp.filter((m) => !w.podium.some((x) => x.playerId === m.playerId)) : [];
    // The betrayals: everyone who crossed, every game that was sold. Those who refused to sell are named as loyal.
    const acts = w.betrayals.filter((b) => b.kind === 'SWAP' || b.sold);
    const many = acts.length > 6;
    const recap = acts.map((b) => h('li', { class: `recap__row recap__row--${b.kind === 'SWAP' ? 'swap' : 'sold'}` }, icon(b.kind === 'SWAP' ? 'i-swap' : 'i-gift'), h('span', { text: b.kind === 'SWAP' ? `${b.nickname} to ${TEAMS[b.to].short}` : `${b.nickname}${many ? ',' : ' sold'} game ${b.game}` })));
    const loyal = w.betrayals.filter((b) => b.kind === 'SELL' && !b.sold).map((b) => b.nickname);
    const scoreText = w.decidedBy === 'SUDDEN_DEATH' ? `${w.score[winner]} all, sudden death` : `${w.score[winner]} to ${w.score[otherTeam(winner)]}`;
    stage.replaceChildren(h('div', { class: `podium podium--${winner}` }, h('div', { class: 'podium__banner' }, icon('i-trophy'), h('span', { text: `${TEAMS[winner].name} wins` })), h('div', { class: 'podium__stand' }, h('div', { class: 'podium__team' }, h('div', { class: 'podium__cast team__grid', id: 'podiumCast' }, ...ordered.map(stand)), h('div', { class: 'podium__block' }, h('span', { text: gv.photo ? `The North Pole Games ${new Date().getFullYear()}` : scoreText }))), outsideMvp.length ? h('div', { class: 'podium__team podium__team--mvp' }, h('div', { class: 'podium__cast team__grid', id: 'podiumMvp' }, ...outsideMvp.map(stand)), h('div', { class: 'podium__block podium__block--mvp' }, h('span', { text: 'MVP' }))) : null)), h('aside', { class: 'recap' }, h('h3', { class: 'recap__title', text: step === 'podium' ? 'The betrayals' : 'Final score' }), step === 'podium' ? h('ul', { class: 'recap__list', 'data-many': many ? '1' : '0' }, ...(recap.length ? recap : [h('li', { class: 'recap__row', text: 'None. A loyal night.' })])) : scoreline, 
    // Room allowing: who turned the offer down, and who came second.
    step === 'podium' && loyal.length && acts.length <= 4 ? h('p', { class: 'recap__others', text: `Refused to sell: ${listWords(loyal)}.` }) : null, step === 'podium' && acts.length <= 2 ? h('p', { class: 'recap__others', text: `${TEAMS[otherTeam(winner)].name}: ${listWords(w.teams[otherTeam(winner)].map((x) => x.nickname))}.` }) : null));
}
/* ---- pictures: loaded onto this phone only ---- */
let pictureFor = null;
function pickPicture(rosterId) {
    pictureFor = rosterId;
    $('filePick').click();
}
async function storePicture(file, rosterId) {
    try {
        const bitmap = await createImageBitmap(file);
        const side = Math.min(bitmap.width, bitmap.height, 768);
        const canvas = h('canvas', { width: side, height: side });
        const crop = Math.min(bitmap.width, bitmap.height);
        // Square centre crop, at most 768 px. Re-encoding through a canvas also drops EXIF and GPS.
        canvas.getContext('2d').drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, side, side);
        const encode = (type) => new Promise((res) => canvas.toBlob(res, type, 0.86));
        let blob = await encode('image/webp');
        if (!blob || blob.type !== 'image/webp')
            blob = await encode('image/jpeg');
        if (!blob)
            throw new Error('encode');
        // Stored for the style on screen right now: "render:<style>:<rosterId>".
        const style = settings.renderStyle;
        await putAsset(`render:${style}:${rosterId}`, blob).catch(() => notice('This picture could not be saved on this phone.', 'It will show until the tab closes. Keep this tab open.'));
        const key = renderKey(style, rosterId);
        const old = localRenders.get(key);
        if (old)
            URL.revokeObjectURL(old);
        localRenders.set(key, URL.createObjectURL(blob));
        for (const st of RENDER_STYLES)
            found.delete(renderKey(st, rosterId));
        restyleFaces(false);
        if (view.menuOpen)
            paintMenu();
    }
    catch {
        notice('That picture could not be read.', 'HEIC photos sometimes fail here. Share it as JPG or PNG and try again.');
    }
}
/** Forget every picture loaded on this phone and go back to the bundled files. */
function dropLocalRenders() {
    for (const url of localRenders.values())
        URL.revokeObjectURL(url);
    localRenders.clear();
    found.clear();
    restyleFaces(false);
}
async function loadLocalRenders() {
    try {
        for (const key of await listAssetIds()) {
            const m = /^render:(3D|PIXEL):(.+)$/.exec(String(key));
            if (!m)
                continue;
            const blob = await getAsset(String(key));
            if (blob)
                localRenders.set(renderKey(m[1], m[2]), URL.createObjectURL(blob));
            else
                await deleteAsset(String(key));
        }
        if (localRenders.size) {
            found.clear();
            restyleFaces(false);
        }
    }
    catch {
        /* no IndexedDB here: bundled renderings and initials still work */
    }
}
/* --------------------------------------------------------------------------
   5. Host Ready check: this phone's camera reads the code off the TV
   -------------------------------------------------------------------------- */
const cam = { stream: null, timer: 0, canvas: null, gray: new Uint8Array(0), hits: 0, ticks: 0, native: null };
async function startCamera() {
    if (view.cam === 'on' || view.cam === 'sight')
        return;
    runner.cancel();
    clearTimeout(idleTimer);
    const refuse = () => {
        view.cam = 'denied';
        paint();
        say(line('APP-READY-HOLD-01'));
    };
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext)
        return refuse();
    director.showCaption(line('APP-READY-SCAN-01'));
    try {
        cam.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    }
    catch {
        return refuse();
    }
    if (state().phase !== 'READY_CHECK' || state().pause)
        return stopCamera();
    const video = $('cam');
    video.srcObject = cam.stream;
    await video.play().catch(() => undefined);
    view.cam = 'on';
    view.camSince = Date.now();
    cam.hits = 0;
    const Native = window.BarcodeDetector;
    try {
        cam.native = Native ? new Native({ formats: ['qr_code'] }) : null;
    }
    catch {
        cam.native = null;
    }
    paint();
    cam.timer = window.setInterval(scanTick, 150);
}
function stopCamera() {
    clearInterval(cam.timer);
    cam.timer = 0;
    cam.stream?.getTracks().forEach((t) => t.stop());
    cam.stream = null;
    const video = document.getElementById('cam');
    if (video)
        video.srcObject = null;
    if (view.cam !== 'denied')
        view.cam = 'off';
}
function scanTick() {
    const s = state();
    const video = $('cam');
    if (s.phase !== 'READY_CHECK' || s.pause || !qrShown)
        return;
    // Speech can pause a playing video in WebKit. Nudge it back.
    if (video.paused)
        void video.play().catch(() => undefined);
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh || video.readyState < 2)
        return;
    const scale = Math.min(1, 960 / Math.max(vw, vh));
    const w = Math.round(vw * scale);
    const hgt = Math.round(vh * scale);
    cam.canvas ??= document.createElement('canvas');
    if (cam.canvas.width !== w || cam.canvas.height !== hgt) {
        cam.canvas.width = w;
        cam.canvas.height = hgt;
        cam.gray = new Uint8Array(w * hgt);
    }
    const ctx = cam.canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, w, hgt);
    const r = findReadyCode(toGray(ctx.getImageData(0, 0, w, hgt).data, cam.gray), w, hgt, qrShown.code.modules);
    cam.hits = r.found ? cam.hits + 1 : 0;
    const next = r.found ? 'locked' : r.finders >= 3 ? 'sight' : 'on';
    $('camQuad').querySelector('polygon').setAttribute('points', r.quad ? r.quad.map((v, i) => ((v / (i % 2 ? hgt : w)) * 100).toFixed(1)).join(' ') : '');
    if (next !== view.cam || (view.cam !== 'locked' && Date.now() - view.camSince > 9000 && !dockNow.right.length)) {
        view.cam = next;
        paint();
    }
    // Two frames in a row must agree before the host counts as verified.
    if (cam.hits >= 2)
        return hostReady('SCAN');
    if (cam.native && ++cam.ticks % 4 === 0) {
        const want = readyPayload(qrShown.nonce);
        cam.native.detect(video).then((codes) => { if (codes.some((c) => c.rawValue === want) && state().phase === 'READY_CHECK')
            hostReady('SCAN'); }, () => (cam.native = null));
    }
}
/* --------------------------------------------------------------------------
   6. Boot
   -------------------------------------------------------------------------- */
let wake = null;
async function requestWake() {
    try {
        const nav = navigator;
        if (!wake && nav.wakeLock && document.visibilityState === 'visible') {
            wake = await nav.wakeLock.request('screen');
            wake.addEventListener?.('release', () => (wake = null));
        }
    }
    catch {
        /* not available: the test list covers Auto-Lock */
    }
}
function safeStorage() {
    try {
        const ls = window.localStorage;
        ls.setItem('christmas-game-night:probe', '1');
        ls.removeItem('christmas-game-night:probe');
        return ls;
    }
    catch {
        return null;
    }
}
function wire() {
    wirePress(document.body);
    $('audioChip').addEventListener('click', toggleMute);
    $('btnFreeze').addEventListener('click', () => pauseShow('HOST_FREEZE'));
    $('btnReplay').addEventListener('click', replay);
    $('btnSkip').addEventListener('click', skip);
    $('btnUndo').addEventListener('click', undo);
    $('undoBanner').addEventListener('click', undo);
    $('finaleStage').addEventListener('click', () => { if (gv.photo)
        photoMoment(); });
    $('resumeBtn').addEventListener('click', () => void resumeShow());
    $('newGameBtn').addEventListener('click', () => confirmStartOver());
    $('endGameBtn').addEventListener('click', () => confirmEndNight());
    $('menuClose').addEventListener('click', closeMenu);
    bindHold($('hostBadge'), 800, openMenu);
    for (const t of document.querySelectorAll('.menu__tabs .tab[data-tab]'))
        t.addEventListener('click', () => {
            view.menuTab = t.dataset['tab'] ?? 'sound';
            paintMenu();
        });
    for (const b of document.querySelectorAll('.seg__btn[data-render]'))
        b.addEventListener('click', () => {
            const style = b.dataset['render'] === 'PIXEL' ? 'PIXEL' : '3D';
            if (style === settings.renderStyle)
                return;
            closeMenu();
            void setRenderStyle(style);
        });
    for (const type of ['pointerdown', 'keydown', 'input'])
        $('hostMenu').addEventListener(type, menuTouched);
    // A head start for the scan: as soon as what is typed names one contestant, that contestant's pictures are fetched.
    $('nameInput').addEventListener('input', (e) => {
        if (view.setupStep === 'nick')
            return;
        const hit = matchRoster(e.target.value, state().roster);
        if (hit.kind !== 'MATCH')
            return;
        void prepareSprite(renderStem(hit.rosterId), true);
        warmPicture(hit.rosterId);
    });
    $('entryForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const input = $('nameInput');
        if (view.setupStep === 'nick')
            confirmJoin(input.value);
        else
            submitName(input.value);
    });
    $('filePick').addEventListener('change', (e) => {
        const input = e.target;
        const file = input.files?.[0];
        if (file && pictureFor)
            void storePicture(file, pictureFor);
        input.value = '';
    });
    document.addEventListener('keydown', (e) => {
        const typing = e.target instanceof HTMLInputElement;
        if (e.key === 'Escape') {
            if (view.menuOpen)
                return closeMenu();
            if (typing)
                return e.target.blur();
            return state().pause ? void resumeShow() : pauseShow('HOST_FREEZE');
        }
        if (typing || e.metaKey || e.ctrlKey || e.altKey || view.menuOpen || state().pause)
            return;
        const k = e.key.toLowerCase();
        if (k === 'u')
            undo();
        else if (k === 'm')
            toggleMute();
        else if (k === 'r')
            replay();
        else if (k === 's')
            skip();
        else if (k === 'h')
            openMenu();
        else if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
            e.preventDefault();
            if (dockNow.primary && !dockNow.primary.disabled && !dockNow.primary.hold)
                dockNow.primary.run();
        }
        else if (e.key.startsWith('Arrow')) {
            // TV remotes and keyboards: arrows walk the controls in screen order.
            const all = [...document.querySelectorAll('button:not([hidden]):not([disabled]), input:not([hidden])')].filter((n) => n.offsetParent !== null);
            const i = all.indexOf(document.activeElement);
            const next = all[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length];
            next?.focus();
            e.preventDefault();
        }
    });
    // Leaving the app pauses the show. Coming back never restarts anything by itself.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            pauseShow('HIDDEN');
            store.saveNow();
        }
        else
            void requestWake();
    });
    window.addEventListener('pagehide', () => {
        pauseShow('HIDDEN');
        store.saveNow();
    });
    window.addEventListener('storage', (e) => {
        if (e.key === KEYS.state && isForeignNewer(e.newValue, store.writerId, state().session.revision, state().session.id)) {
            if (state().phase === 'START')
                return location.reload();
            pauseShow('TAB_CONFLICT');
        }
    });
    // A back swipe must never walk the show backwards or out of the page.
    history.pushState({ npg: 1 }, '');
    window.addEventListener('popstate', () => {
        history.pushState({ npg: 1 }, '');
        pauseShow('BACK_GESTURE');
    });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    // Typing a name: keep the field and the caption above the keyboard.
    const vv = window.visualViewport;
    const onViewport = () => {
        const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
        const open = kb > 110 && document.activeElement?.id === 'nameInput';
        app.classList.toggle('kb-open', open);
        app.style.setProperty('--kb', open ? `${Math.round(kb)}px` : '0px');
    };
    vv?.addEventListener('resize', onViewport);
    vv?.addEventListener('scroll', onViewport);
    $('nameInput').addEventListener('blur', () => window.setTimeout(onViewport, 60));
    window.addEventListener('resize', () => paint());
    if ('ResizeObserver' in window)
        new ResizeObserver(() => refit()).observe($('scene'));
}
/* Audio is never fatal. iOS suspends the sound engine when the route changes (AirPlay on or off, a call, the lock
   screen); the next touch wakes it. A promise nobody was waiting on is noted once and never stops the show. */
function hardenAudio() {
    document.addEventListener('pointerdown', () => { if (view.unlocked) {
        try {
            director.unlock();
        }
        catch { /* the device voice carries on */ }
    } }, { capture: true, passive: true });
    let noted = false;
    window.addEventListener('unhandledrejection', (e) => {
        e.preventDefault();
        if (!noted)
            console.warn('Something in the background failed; the show carries on.', e.reason);
        noted = true;
    });
}
function boot() {
    hardenAudio();
    app = $('app');
    storage = safeStorage();
    settings = loadSettings(storage);
    view.reduceMotion = settings.reduceMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const now = Date.now();
    const loaded = storage ? loadState(storage, now) : { kind: 'FRESH' };
    const initial = loaded.kind === 'RESTORED' ? recover(loaded.state, now) : createInitialState(freshIds(), now);
    store = createStore({ initial, storage, now: () => Date.now() });
    audio = createBrowserAudio(settings, { onCaption, onStatus });
    director = audio.director;
    runner = new BeatRunner(director, browserClock);
    const speed = Number(new URLSearchParams(location.search).get('speed'));
    if (speed >= 1 && speed <= 20)
        view.speed = director.speed = runner.speed = speed;
    runner.onBeat = (segment, beat) => void store.dispatch({ type: 'UI_BEAT', segment, beat });
    const s = state();
    const sb = scoreboard(s);
    view.tracker = { A: sb.A, B: sb.B };
    view.revealed = s.draft.status === 'GENERATED' ? 0 : s.players.length;
    if (s.setup.pending)
        view.setupStep = 'result';
    view.resumeAt = s.uiRecovery.segment ? { segment: s.uiRecovery.segment, beat: s.uiRecovery.beat } : null;
    if (s.draft.status === 'GENERATED' && view.resumeAt?.segment === 'draft.ceremony')
        view.revealed = Math.max(0, view.resumeAt.beat - 1);
    syncGame();
    wire();
    setSettings({});
    if (s.pause) {
        // Recovered mid-show: paused, silent, waiting for the host. The Resume tap also re-arms audio on iOS.
        runner.pause();
        director.showCaption(line('SYS-06'));
        if (s.setup.pending)
            setScanner(s.setup.pending.kind === 'MATCH' ? 'match' : s.setup.pending.kind === 'MISMATCH' ? 'mismatch' : 'dupe', s.setup.pending);
        if (s.phase === 'COLD_OPEN' && s.coldOpen.step === 'INTRO') {
            $('intro').hidden = false;
            $('intro').dataset['v'] = 'welcome';
        }
    }
    else
        director.showCaption(line('OPEN-01'));
    paint();
    requestAnimationFrame(tick);
    // Pictures loaded on this phone first, then both bundled styles for the whole roster, off the critical path.
    dropOldSprites();
    void loadLocalRenders().then(() => window.setTimeout(() => void warmRenders(), 300));
    if (loaded.kind === 'RESTORED' && loaded.from === 'BACKUP')
        notice('The last save was damaged, so the one before it was restored.', 'Check the score and carry on. The damaged save was kept for the developer.', 9000);
    if (loaded.kind === 'CORRUPT') {
        const raw = (loaded.quarantinedKey && storage?.getItem(loaded.quarantinedKey)) || '';
        // A night that was under way in an earlier version of the show (six games) cannot be carried into this one.
        // It is not damaged, so it gets its own wording; either way the old save stays on the phone.
        let older = false;
        try {
            const v = JSON.parse(raw);
            older = typeof v.schemaVersion === 'number' && v.schemaVersion < state().schemaVersion;
        }
        catch {
            older = false;
        }
        if (older)
            ask('Older save found', `This phone had a night saved by an earlier version of the show, and its games were already under way. It cannot be carried on with ${GAME_ORDER.length} games, so a new show has begun. The old save is still on this phone.`, 'Hold to begin the new show', 'Copy the old save', () => undefined, () => void copyText(raw));
        else
            ask('The saved show could not be read', 'Nothing was thrown away: the unreadable save is still on this phone. Copy it for the developer, or begin a new show.', 'Hold to begin a new show', 'Copy the saved show', () => undefined, () => void copyText(raw));
    }
    // The offline copy (sw.js). Once the page is up, it is handed the list of optional files to save:
    // every backdrop and rendering path the app can ask for, the clip manifest, and the music last.
    if ('serviceWorker' in navigator && window.isSecureContext) {
        navigator.serviceWorker.addEventListener('message', (e) => {
            const d = e.data;
            if (d?.type !== 'WARM_PROGRESS')
                return;
            offline = { done: d.done ?? 0, total: d.total ?? 0, stored: d.stored ?? 0 };
            if (view.menuOpen && view.menuTab === 'show')
                paintMenu();
        });
        navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
            const urls = [...backdropManifest(), ...renderManifest().map((m) => m.path), `${VOICE_CLIP_BASE}manifest.json`, ...MUSIC_FILES.map((f) => MUSIC_BASE + f)];
            window.setTimeout(() => reg.active?.postMessage({ type: 'WARM', urls }), 4000);
        }).catch(() => undefined);
    }
    // A handle for the test scripts in docs/. Read-only use; the show never depends on it.
    window.__npg = { state, view, gv, spokenLog, clipStats: () => audio.clipStats(), sprites, prepareAhead, demos: DEMOS, buildDemo, setDemo, currentRound: () => currentRound(state()), activeTeamPlayers, winnerStage: () => winnerStage(state()), scoreboard: () => scoreboard(state()) };
}
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading')
        document.addEventListener('DOMContentLoaded', boot);
    else
        boot();
}
