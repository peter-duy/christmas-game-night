/* ==========================================================================
   The North Pole Games — src/games.ts
   Milestone 1 holds three things here, all pure (no DOM):
     1. The game catalogue: order, titles, props, backdrops, script cue ids.
     2. The scoring economy: how each game turns results into its 10 points,
        including a sold game (4 banked, up to 6 for the other team).
     3. The pre-show Host Ready check: a QR Code encoder and the camera-frame
        verifier that recognises that exact code on the TV.
   The six playable modules arrive from Milestone 2 and implement GameModule.
   ========================================================================== */

import { GAME_ORDER, POOL_PER_GAME, RULES, otherTeam } from './state.js';
import type { GameType, TeamId } from './state.js';

/* --------------------------------------------------------------------------
   1. Catalogue. Asset paths are placeholders that drop in cleanly: a missing
      file falls back to the painted CSS stage, never a broken screen.
   -------------------------------------------------------------------------- */

export const OPENING_ART = 'assets/opening.png';

export const BACKDROPS = {
  opening: 'assets/backdrops/backdrop-01-opening-selection.webp',
  SANTA_SAYS: 'assets/backdrops/backdrop-02-santa-says.webp',
  RPS: 'assets/backdrops/backdrop-03-rps.webp',
  MATCH_THE_CUP: 'assets/backdrops/backdrop-04-match-the-cup.webp',
  SNIPER: 'assets/backdrops/backdrop-05-candy-cane-sniper.webp',
  TOUCHDOWNS: 'assets/backdrops/backdrop-06-touchdowns.webp',
  GRAB_THE_MIC: 'assets/backdrops/backdrop-07-grab-the-mic.webp',
  scoreboard: 'assets/backdrops/backdrop-08-scoreboard.webp',
  finale: 'assets/backdrops/backdrop-09-final-winner.webp',
} as const;
export type BackdropKey = keyof typeof BACKDROPS;

/**
 * Backdrops, version 2: every page of the show has its own scene. This one table is the whole mapping.
 *
 *   own     the page's own scene. PLACEHOLDER NAMES until docs/backdrop-art-direction-v2.md fixes them:
 *           change the name here and nowhere else.
 *   shares  the scene from the first set of nine (docs/backdrop-list.md) that the page used before, if any.
 *
 * A page shows the first file that exists: own, then shares, then the opening scene, then the stage the app
 * paints itself. So every file drops in by name alone, in any order, and nothing breaks while some are missing.
 */
const page = (own: string, shares?: BackdropKey): { own: string; shares: BackdropKey | null } => ({ own: `assets/backdrops/${own}.webp`, shares: shares ?? null });
export const PAGES = {
  start: page('page-01-start', 'opening'),
  entry: page('page-02-player-entry', 'opening'),
  ready: page('page-03-host-ready', 'opening'),
  countdown: page('page-04-countdown', 'opening'),
  intro: page('page-05-intro-speech', 'opening'),
  draft: page('page-06-team-draft', 'opening'),
  scoreboard: page('page-07-scoreboard', 'scoreboard'),
  sell: page('page-08-sell-offer', 'scoreboard'),
  swap: page('page-09-team-swap', 'scoreboard'),
  SANTA_SAYS: page('page-10-santa-says', 'SANTA_SAYS'),
  RPS: page('page-11-rock-paper-scissors', 'RPS'),
  MATCH_THE_CUP: page('page-12-match-the-cup', 'MATCH_THE_CUP'),
  SNIPER: page('page-13-candy-cane-sniper', 'SNIPER'),
  TOUCHDOWNS: page('page-14-touchdowns', 'TOUCHDOWNS'),
  GRAB_THE_MIC: page('page-15-grab-the-mic', 'GRAB_THE_MIC'),
  winner: page('page-16-winner-podium', 'finale'),
} as const;
export type PageKey = keyof typeof PAGES;

/** What to try for a page, best first, with no file listed twice. */
export function backdropChain(key: PageKey): string[] {
  const p = PAGES[key];
  return [...new Set([p.own, ...(p.shares ? [BACKDROPS[p.shares]] : []), BACKDROPS.opening])];
}

/** Every backdrop the app can ask for: the drop-in list, and what the offline copy warms. */
export const backdropManifest = (): string[] => [...new Set([OPENING_ART, ...Object.values(PAGES).map((p) => p.own), ...Object.values(BACKDROPS)])];

export interface GameDef {
  type: GameType;
  /** 1-based, as the audience counts. */
  number: number;
  title: string;
  /** Props to have in hand before the game starts. */
  supplies: string[];
  backdrop: string;
  /** How the 10 points are earned, in one line for the scoreboard. */
  scoring: string;
  /** Prefix of this game's cues in docs/announcer-script.md, e.g. GAME1. */
  cuePrefix: string;
}

const def = (type: GameType, title: string, supplies: string[], scoring: string): GameDef => {
  const number = GAME_ORDER.indexOf(type) + 1;
  return { type, number, title, supplies, scoring, backdrop: BACKDROPS[type], cuePrefix: `GAME${number}` };
};

export const GAMES: Readonly<Record<GameType, GameDef>> = {
  SANTA_SAYS: def('SANTA_SAYS', 'Santa Says', ['one cup', 'one candy cane', 'one ornament'], '5 grabs, 2 points each'),
  RPS: def('RPS', 'Christmas Rock Paper Scissors', ['just your hands'], 'Champion 5, runner-up 3, semifinalists 1 each'),
  MATCH_THE_CUP: def('MATCH_THE_CUP', 'Match the Cup', ['six boxes labeled A to F'], '3 points a pair, 1 bonus for most pairs'),
  SNIPER: def('SNIPER', 'Candy Cane Sniper', ['mini candy canes', 'a bucket or stocking', 'tape for the throwing line'], '10 points split by team hit rate'),
  TOUCHDOWNS: def('TOUCHDOWNS', 'Christmas Touchdowns', ['tape for the line', 'one ornament', 'a tape measure'], 'Best average 7, other team 3, within an inch 5 each'),
  GRAB_THE_MIC: def('GRAB_THE_MIC', 'Grab the Mic', ['one microphone'], '8 words at 1 point, final word worth 2'),
};

export const gameAt = (roundIndex: number): GameDef | undefined => {
  const type = GAME_ORDER[roundIndex];
  return type ? GAMES[type] : undefined;
};

/** Which games carry a sell offer beforehand and a swap afterwards. Drives the run-of-show strip. */
export const runOfShow = (): { game: GameDef; sellBefore: boolean; swapAfter: boolean }[] =>
  GAME_ORDER.map((type, i) => ({
    game: GAMES[type],
    sellBefore: i >= RULES.sell.firstRoundIndex,
    swapAfter: RULES.swap.afterRoundIndexes.includes(i),
  }));

/**
 * Contract every playable game implements from Milestone 2. One beat list
 * drives narration, captions and animation, so they cannot drift apart.
 */
export interface GameModule<Phase extends string = string> {
  type: GameType;
  phases: readonly Phase[];
  /** Phase changes this game allows. Anything else is rejected in its reducer. */
  transitions: Readonly<Record<Phase, readonly Phase[]>>;
}

/* --------------------------------------------------------------------------
   2. Scoring economy. Every function returns whole points for both teams and
      never more than 10 in total.
   -------------------------------------------------------------------------- */

export type Split = Record<TeamId, number>;

const whole = (n: number): boolean => Number.isInteger(n) && n >= 0;

/**
 * Largest-remainder apportionment (Hamilton's method) of `total` between two
 * weights. A dead-even remainder goes to the larger weight.
 */
export function largestRemainder(weightA: number, weightB: number, total: number): [number, number] {
  const sum = weightA + weightB;
  if (!(sum > 0)) return [total / 2, total / 2];
  const exactA = (total * weightA) / sum;
  const exactB = total - exactA;
  let a = Math.floor(exactA + 1e-9);
  let b = Math.floor(exactB + 1e-9);
  const left = total - a - b;
  if (left > 0) {
    const fracA = exactA - a;
    const fracB = exactB - b;
    if (Math.abs(fracA - fracB) < 1e-9 ? weightA >= weightB : fracA > fracB) a += left;
    else b += left;
  }
  return [a, b];
}

/** Game 1. Five scoring grabs, 2 points each. */
export function santaSaysPoints(grabsA: number, grabsB: number): Split {
  if (!whole(grabsA) || !whole(grabsB) || grabsA + grabsB > 5) throw new RangeError('Santa Says has exactly five scoring grabs');
  return { A: grabsA * 2, B: grabsB * 2 };
}

/** Game 2. Champion's team 5, runner-up's team 3, each losing semifinalist's team 1. */
export function rpsPoints(champion: TeamId, runnerUp: TeamId | null, losingSemifinalists: readonly TeamId[]): Split {
  if (losingSemifinalists.length > 2) throw new RangeError('at most two losing semifinalists');
  const out: Split = { A: 0, B: 0 };
  out[champion] += 5;
  if (runnerUp) out[runnerUp] += 3;
  for (const t of losingSemifinalists) out[t] += 1;
  return out;
}

/** Game 3. 3 points a pair, plus 1 to the team with the most pairs once all three are found. */
export function matchTheCupPoints(pairsA: number, pairsB: number): Split {
  if (!whole(pairsA) || !whole(pairsB) || pairsA + pairsB > 3) throw new RangeError('there are three pairs');
  const out: Split = { A: pairsA * 3, B: pairsB * 3 };
  if (pairsA + pairsB === 3) out[pairsA > pairsB ? 'A' : 'B'] += 1;
  return out;
}

/** Game 4. 10 points in proportion to team hit rate; nobody hitting anything is 5 each. */
export function sniperPoints(hitsA: number, attemptsA: number, hitsB: number, attemptsB: number): Split {
  if (![hitsA, attemptsA, hitsB, attemptsB].every(whole) || hitsA > attemptsA || hitsB > attemptsB)
    throw new RangeError('hits cannot exceed attempts');
  const rateA = attemptsA ? hitsA / attemptsA : 0;
  const rateB = attemptsB ? hitsB / attemptsB : 0;
  const [a, b] = largestRemainder(rateA, rateB, POOL_PER_GAME);
  return { A: a, B: b };
}

/** Game 5. Better team average 7, the other 3; averages within 1 inch are 5 each. */
export function touchdownsPoints(averageA: number, averageB: number): Split {
  if (!(averageA >= 0) || !(averageB >= 0)) throw new RangeError('averages are zero or more inches');
  if (Math.abs(averageA - averageB) <= 1) return { A: 5, B: 5 };
  return averageA > averageB ? { A: 7, B: 3 } : { A: 3, B: 7 };
}

/** Game 6. Eight words at 1 point, then a final word worth 2. */
export function micPoints(wordsA: number, wordsB: number, finalWord: TeamId | null): Split {
  if (!whole(wordsA) || !whole(wordsB) || wordsA + wordsB > 8) throw new RangeError('there are eight regular words');
  const out: Split = { A: wordsA, B: wordsB };
  if (finalWord) out[finalWord] += 2;
  return out;
}

/**
 * A sold game. The seller's team holds its 4 banked points whatever happens;
 * the other team's normal result is scaled from a 10-point game to a 6-point
 * one. PROVISIONAL: docs/swap-sell-mechanics.md says "scaled scoring" without
 * a rounding rule. This rounds halves up (so 5 of 10 becomes 3 of 6).
 */
export function scaleSold(normalPoints: number): number {
  if (!whole(normalPoints) || normalPoints > POOL_PER_GAME) throw new RangeError('normal points are 0 to 10');
  return Math.floor((normalPoints * RULES.sell.opponentCap) / POOL_PER_GAME + 0.5);
}

export function soldGamePoints(normal: Split, sellerTeam: TeamId): Split {
  const out: Split = { A: 0, B: 0 };
  out[sellerTeam] = RULES.sell.bank;
  out[otherTeam(sellerTeam)] = scaleSold(normal[otherTeam(sellerTeam)]);
  return out;
}

/* --------------------------------------------------------------------------
   3. Host Ready check — the night's one QR code.

   Encoder: ISO/IEC 18004 Model 2, Version 1 (21x21), error correction level
   Q, alphanumeric mode. One Reed-Solomon block over GF(256) with field
   polynomial 0x11D: 13 data codewords + 13 error-correction codewords.
   The payload is NPG-READY-<6 character nonce>, exactly 16 characters, the
   most Version 1-Q holds. Any phone camera can read it; it is plain text,
   not a link, so a guest who scans it opens nothing.

   Verifier: Safari on iOS has no BarcodeDetector, so the phone checks camera
   frames itself. Because the app already knows the exact code it is showing,
   it does not decode. It finds the three finder patterns (ZXing's 1:1:3:1:1
   run-length scan with vertical and horizontal cross-checks), fits a
   homography, samples all 441 modules and counts how many differ from the
   code on screen. Two different valid codes always differ in at least 14
   data modules (Reed-Solomon minimum distance, 26 - 13 + 1 codewords), and
   the verifier accepts at most 12, so no other valid code can pass.
   -------------------------------------------------------------------------- */

export const QR_SIZE = 21;
const QR_ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const QR_DATA_CODEWORDS = 13;
const QR_EC_CODEWORDS = 13;
/** Format bits for level Q. */
const QR_ECL_Q = 3;

export const readyPayload = (nonce: string): string => `NPG-READY-${nonce}`;

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j]!, root);
      if (j + 1 < degree) result[j]! ^= result[j + 1]!;
    }
    root = gfMul(root, 2);
  }
  return result;
}

function rsRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const result = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, i) => (result[i]! ^= gfMul(coef, factor)));
  }
  return result;
}

const fnMaskCache: { mask: Uint8Array | null } = { mask: null };

function drawFunctionPatterns(modules: Uint8Array, fn: Uint8Array): void {
  const n = QR_SIZE;
  const set = (x: number, y: number, dark: boolean): void => {
    modules[y * n + x] = dark ? 1 : 0;
    fn[y * n + x] = 1;
  };
  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [n - 4, 3],
    [3, n - 4],
  ] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, ring !== 2 && ring !== 4);
      }
    }
  }
}

function drawFormat(modules: Uint8Array, fn: Uint8Array, mask: number): void {
  const n = QR_SIZE;
  const data = (QR_ECL_Q << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (i: number): boolean => ((bits >>> i) & 1) !== 0;
  const set = (x: number, y: number, dark: boolean): void => {
    modules[y * n + x] = dark ? 1 : 0;
    fn[y * n + x] = 1;
  };
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
  set(8, n - 8, true);
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function applyMask(modules: Uint8Array, fn: Uint8Array, mask: number): void {
  const n = QR_SIZE;
  const test = MASKS[mask]!;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y * n + x] && test(x, y)) modules[y * n + x]! ^= 1;
}

/** The four penalty rules of ISO/IEC 18004 section 7.8.3, used only to pick the most scannable mask. */
function maskPenalty(m: Uint8Array): number {
  const n = QR_SIZE;
  let p = 0;
  const lines: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    const col: number[] = [];
    for (let j = 0; j < n; j++) {
      row.push(m[i * n + j]!);
      col.push(m[j * n + i]!);
    }
    lines.push(row, col);
  }
  const finderLike = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) p += run - 2;
        run = 1;
      }
    }
    for (let i = 0; i + 11 <= n; i++) {
      let fwd = true;
      let back = true;
      for (let k = 0; k < 11; k++) {
        if (line[i + k] !== finderLike[k]) fwd = false;
        if (line[i + k] !== finderLike[10 - k]) back = false;
      }
      if (fwd) p += 40;
      if (back) p += 40;
    }
  }
  for (let y = 0; y + 1 < n; y++)
    for (let x = 0; x + 1 < n; x++) {
      const c = m[y * n + x];
      if (c === m[y * n + x + 1] && c === m[(y + 1) * n + x] && c === m[(y + 1) * n + x + 1]) p += 3;
    }
  let dark = 0;
  for (let i = 0; i < n * n; i++) dark += m[i]!;
  p += (Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1) * 10;
  return p;
}

export interface QrCode {
  size: number;
  /** Row-major, 1 = dark. */
  modules: Uint8Array;
  mask: number;
}

/** Encode up to 16 characters of 0-9 A-Z space $ % * + - . / : as a Version 1-Q QR Code. */
export function qrEncode(text: string): QrCode {
  if (text.length < 1 || text.length > 16) throw new RangeError('Version 1-Q holds 1 to 16 alphanumeric characters');
  const values = [...text].map((ch) => QR_ALNUM.indexOf(ch));
  if (values.some((v) => v < 0)) throw new RangeError('only QR alphanumeric characters are allowed');

  const bits: number[] = [];
  const push = (value: number, length: number): void => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0010, 4);
  push(values.length, 9);
  for (let i = 0; i + 1 < values.length; i += 2) push(values[i]! * 45 + values[i + 1]!, 11);
  if (values.length % 2) push(values[values.length - 1]!, 6);
  const capacity = QR_DATA_CODEWORDS * 8;
  push(0, Math.min(4, capacity - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k]!;
    data.push(b);
  }
  for (let pad = 0xec; data.length < QR_DATA_CODEWORDS; pad ^= 0xec ^ 0x11) data.push(pad);
  const codewords = [...data, ...rsRemainder(data, rsDivisor(QR_EC_CODEWORDS))];

  const n = QR_SIZE;
  const modules = new Uint8Array(n * n);
  const fn = new Uint8Array(n * n);
  drawFunctionPatterns(modules, fn);
  drawFormat(modules, fn, 0);

  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? n - 1 - vert : vert;
        if (!fn[y * n + x] && i < codewords.length * 8) {
          modules[y * n + x] = (codewords[i >>> 3]! >>> (7 - (i & 7))) & 1;
          i++;
        }
      }
    }
  }

  let best = 0;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    applyMask(modules, fn, mask);
    drawFormat(modules, fn, mask);
    const penalty = maskPenalty(modules);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      best = mask;
    }
    applyMask(modules, fn, mask);
  }
  applyMask(modules, fn, best);
  drawFormat(modules, fn, best);
  fnMaskCache.mask = fn;
  return { size: n, modules, mask: best };
}

/** 1 where a module belongs to a finder, separator, timing or format pattern. The other 208 carry the codewords. */
export function qrFunctionMask(): Uint8Array {
  if (!fnMaskCache.mask) {
    const fn = new Uint8Array(QR_SIZE * QR_SIZE);
    const scratch = new Uint8Array(QR_SIZE * QR_SIZE);
    drawFunctionPatterns(scratch, fn);
    drawFormat(scratch, fn, 0);
    fnMaskCache.mask = fn;
  }
  return fnMaskCache.mask;
}

/* ---- camera-frame verifier ---- */

export interface FrameCheck {
  found: boolean;
  /** Data modules that differ from the code on screen, for the best fit found (208 = nothing found). */
  mismatches: number;
  /** Finder-pattern candidates seen in this frame. Drives the "code in sight" hint. */
  finders: number;
  /** Corners of the located code in frame pixels: TL, TR, BR, BL. */
  quad: number[] | null;
}

/** At most this many of the 208 data modules may differ. See the proof in the header above. */
export const READY_MAX_MISMATCH = 12;
const FUNCTION_MIN_MATCH = 0.85;
/** Fourth-corner search, in modules: a coarse 5x5 sweep, then a fine 5x5 sweep around its best point. */
const COARSE = [-2.5, -1.25, 0, 1.25, 2.5];
const FINE = [-0.625, -0.3125, 0, 0.3125, 0.625];

const buffers: { key: string; points: Int16Array; bin: Uint8Array } = { key: '', points: new Int16Array(0), bin: new Uint8Array(0) };
const BLOCK = 8;
/** A block whose darkest and lightest pixel are closer than this is treated as one flat colour. */
const MIN_RANGE = 40;

/**
 * Local-threshold binarizer after ZXing's HybridBinarizer. The frame is cut
 * into 8x8 blocks; each block gets a black point (its mean, or for a flat
 * block a value borrowed from its neighbours); a pixel is dark when it is at
 * or below the mean black point of the 5x5 blocks around it. Unlike one
 * global or large-window threshold, this keeps thin modules their true
 * width, which is what the 1:1:3:1:1 finder test depends on.
 */
function binarize(gray: Uint8Array | Uint8ClampedArray, w: number, h: number): Uint8Array {
  const sw = Math.ceil(w / BLOCK);
  const sh = Math.ceil(h / BLOCK);
  const key = `${w}x${h}`;
  if (buffers.key !== key) {
    buffers.key = key;
    buffers.points = new Int16Array(sw * sh);
    buffers.bin = new Uint8Array(w * h);
  }
  const { points, bin } = buffers;
  for (let by = 0; by < sh; by++) {
    const y0 = Math.min(by * BLOCK, h - BLOCK);
    for (let bx = 0; bx < sw; bx++) {
      const x0 = Math.min(bx * BLOCK, w - BLOCK);
      let sum = 0;
      let min = 255;
      let max = 0;
      for (let yy = 0; yy < BLOCK; yy++) {
        const row = (y0 + yy) * w + x0;
        for (let xx = 0; xx < BLOCK; xx++) {
          const v = gray[row + xx]!;
          sum += v;
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
      let point = sum >> 6;
      if (max - min <= MIN_RANGE) {
        // Flat block: assume light paper, unless the neighbours say this is the inside of something dark.
        point = min >> 1;
        if (by > 0 && bx > 0) {
          const near = (points[(by - 1) * sw + bx]! + 2 * points[by * sw + bx - 1]! + points[(by - 1) * sw + bx - 1]!) >> 2;
          if (min < near) point = near;
        }
      }
      points[by * sw + bx] = point;
    }
  }
  for (let by = 0; by < sh; by++) {
    const y0 = Math.min(by * BLOCK, h - BLOCK);
    const top = Math.min(Math.max(by, 2), sh - 3);
    for (let bx = 0; bx < sw; bx++) {
      const x0 = Math.min(bx * BLOCK, w - BLOCK);
      const left = Math.min(Math.max(bx, 2), sw - 3);
      let sum = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const row = (top + dy) * sw + left;
        sum += points[row - 2]! + points[row - 1]! + points[row]! + points[row + 1]! + points[row + 2]!;
      }
      const threshold = sum / 25;
      for (let yy = 0; yy < BLOCK; yy++) {
        const row = (y0 + yy) * w + x0;
        for (let xx = 0; xx < BLOCK; xx++) bin[row + xx] = gray[row + xx]! <= threshold ? 1 : 0;
      }
    }
  }
  return bin;
}

interface Finder {
  x: number;
  y: number;
  ms: number;
  count: number;
}

const ratioOk = (c: ArrayLike<number>): boolean => {
  const total = c[0]! + c[1]! + c[2]! + c[3]! + c[4]!;
  if (total < 7 || !c[0] || !c[1] || !c[2] || !c[3] || !c[4]) return false;
  const ms = total / 7;
  const v = ms / 2;
  return (
    Math.abs(ms - c[0]!) < v &&
    Math.abs(ms - c[1]!) < v &&
    Math.abs(3 * ms - c[2]!) < 3 * v &&
    Math.abs(ms - c[3]!) < v &&
    Math.abs(ms - c[4]!) < v
  );
};

/** Walk out from a suspected centre along one axis and confirm the 1:1:3:1:1 pattern there too. */
function crossCheck(bin: Uint8Array, w: number, h: number, cx: number, cy: number, horizontal: boolean, maxCount: number, total: number): number {
  const c = [0, 0, 0, 0, 0];
  const limit = horizontal ? w : h;
  const at = (i: number): number => (horizontal ? bin[cy * w + i]! : bin[i * w + cx]!);
  const start = horizontal ? cx : cy;
  let i = start;
  while (i >= 0 && at(i)) {
    c[2]!++;
    i--;
  }
  if (i < 0) return NaN;
  while (i >= 0 && !at(i) && c[1]! <= maxCount) {
    c[1]!++;
    i--;
  }
  if (i < 0 || c[1]! > maxCount) return NaN;
  while (i >= 0 && at(i) && c[0]! <= maxCount) {
    c[0]!++;
    i--;
  }
  if (c[0]! > maxCount) return NaN;
  i = start + 1;
  while (i < limit && at(i)) {
    c[2]!++;
    i++;
  }
  if (i === limit) return NaN;
  while (i < limit && !at(i) && c[3]! < maxCount) {
    c[3]!++;
    i++;
  }
  if (i === limit || c[3]! >= maxCount) return NaN;
  while (i < limit && at(i) && c[4]! < maxCount) {
    c[4]!++;
    i++;
  }
  if (c[4]! >= maxCount) return NaN;
  const sum = c[0]! + c[1]! + c[2]! + c[3]! + c[4]!;
  if (5 * Math.abs(sum - total) >= 2 * total) return NaN;
  return ratioOk(c) ? i - c[4]! - c[3]! - c[2]! / 2 : NaN;
}

function findFinders(bin: Uint8Array, w: number, h: number): Finder[] {
  const found: Finder[] = [];
  const step = Math.max(1, Math.floor(h / 400));
  const c = [0, 0, 0, 0, 0];
  const consider = (endX: number, y: number): boolean => {
    const total = c[0]! + c[1]! + c[2]! + c[3]! + c[4]!;
    const cx0 = Math.round(endX - c[4]! - c[3]! - c[2]! / 2);
    if (cx0 < 0 || cx0 >= w) return false;
    const cy = crossCheck(bin, w, h, cx0, y, false, c[2]!, total);
    if (Number.isNaN(cy)) return false;
    const cyi = Math.min(h - 1, Math.max(0, Math.round(cy)));
    const cx = crossCheck(bin, w, h, cx0, cyi, true, c[2]!, total);
    if (Number.isNaN(cx)) return false;
    const ms = total / 7;
    for (const f of found) {
      if (Math.abs(f.x - cx) <= f.ms && Math.abs(f.y - cy) <= f.ms && Math.abs(f.ms - ms) <= Math.max(1, f.ms)) {
        f.x = (f.x * f.count + cx) / (f.count + 1);
        f.y = (f.y * f.count + cy) / (f.count + 1);
        f.ms = (f.ms * f.count + ms) / (f.count + 1);
        f.count++;
        return true;
      }
    }
    found.push({ x: cx, y: cy, ms, count: 1 });
    return true;
  };
  for (let y = step >> 1; y < h; y += step) {
    c[0] = c[1] = c[2] = c[3] = c[4] = 0;
    let state = 0;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (bin[row + x]) {
        if (state & 1) state++;
        c[state]!++;
      } else if (state & 1) {
        c[state]!++;
      } else if (state === 4) {
        if (ratioOk(c) && consider(x, y)) {
          c[0] = c[1] = c[2] = c[3] = c[4] = 0;
          state = 0;
        } else {
          c[0] = c[2]!;
          c[1] = c[3]!;
          c[2] = c[4]!;
          c[3] = 1;
          c[4] = 0;
          state = 3;
        }
      } else {
        state++;
        c[state]!++;
      }
    }
    if (state === 4 && ratioOk(c)) consider(w, y);
  }
  return found;
}

/** Order three finder centres as top-left, top-right, bottom-left, or reject shapes no code could make. */
function orderTriple(a: Finder, b: Finder, c: Finder): [Finder, Finder, Finder] | null {
  const ms = (a.ms + b.ms + c.ms) / 3;
  if (Math.min(a.ms, b.ms, c.ms) / Math.max(a.ms, b.ms, c.ms) < 0.55) return null;
  const d = (p: Finder, q: Finder): number => Math.hypot(p.x - q.x, p.y - q.y);
  const ab = d(a, b);
  const bc = d(b, c);
  const ac = d(a, c);
  let tl: Finder;
  let p: Finder;
  let q: Finder;
  if (bc >= ab && bc >= ac) [tl, p, q] = [a, b, c];
  else if (ac >= ab && ac >= bc) [tl, p, q] = [b, a, c];
  else [tl, p, q] = [c, a, b];
  const l1 = d(tl, p);
  const l2 = d(tl, q);
  const span = QR_SIZE - 7;
  if (l1 / l2 < 0.5 || l1 / l2 > 2) return null;
  if (l1 / ms < span * 0.55 || l1 / ms > span * 1.8 || l2 / ms < span * 0.55 || l2 / ms > span * 1.8) return null;
  const cos = ((p.x - tl.x) * (q.x - tl.x) + (p.y - tl.y) * (q.y - tl.y)) / (l1 * l2);
  if (Math.abs(cos) > 0.5) return null;
  const cross = (p.x - tl.x) * (q.y - tl.y) - (p.y - tl.y) * (q.x - tl.x);
  return cross > 0 ? [tl, p, q] : [tl, q, p];
}

/** Square-to-quadrilateral projective map (Heckbert). Corners in order (0,0) (1,0) (1,1) (0,1). */
function homography(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): (u: number, v: number) => [number, number] {
  const dx3 = x0 - x1 + x2 - x3;
  const dy3 = y0 - y1 + y2 - y3;
  let a13 = 0;
  let a23 = 0;
  let a11: number;
  let a21: number;
  let a12: number;
  let a22: number;
  if (dx3 === 0 && dy3 === 0) {
    a11 = x1 - x0;
    a21 = x2 - x1;
    a12 = y1 - y0;
    a22 = y2 - y1;
  } else {
    const dx1 = x1 - x2;
    const dx2 = x3 - x2;
    const dy1 = y1 - y2;
    const dy2 = y3 - y2;
    const den = dx1 * dy2 - dx2 * dy1;
    a13 = (dx3 * dy2 - dx2 * dy3) / den;
    a23 = (dx1 * dy3 - dx3 * dy1) / den;
    a11 = x1 - x0 + a13 * x1;
    a21 = x3 - x0 + a23 * x3;
    a12 = y1 - y0 + a13 * y1;
    a22 = y3 - y0 + a23 * y3;
  }
  return (u, v) => {
    const den = a13 * u + a23 * v + 1;
    return [(a11 * u + a21 * v + x0) / den, (a12 * u + a22 * v + y0) / den];
  };
}

/**
 * Look for the expected code in one grayscale camera frame.
 * `expected` is QrCode.modules for the code on screen.
 */
export function findReadyCode(gray: Uint8Array | Uint8ClampedArray, width: number, height: number, expected: Uint8Array): FrameCheck {
  const n = QR_SIZE;
  const fn = qrFunctionMask();
  let dataModules = 0;
  for (let i = 0; i < n * n; i++) if (!fn[i]) dataModules++;
  const miss: FrameCheck = { found: false, mismatches: dataModules, finders: 0, quad: null };
  if (width < 80 || height < 80 || gray.length < width * height) return miss;

  const bin = binarize(gray, width, height);
  // A real finder is crossed by many scan rows; a speck of noise by one. Prefer the solid ones.
  let finders = findFinders(bin, width, height).sort((a, b) => b.count - a.count);
  const solid = finders.filter((f) => f.count >= 2);
  if (solid.length >= 3) finders = solid;
  finders = finders.slice(0, 8);
  miss.finders = finders.length;
  if (finders.length < 3) return miss;

  const span = n - 7;
  let best = miss;
  const tryFit = (tl: Finder, tr: Finder, bl: Finder, ox: number, oy: number): number => {
    const ux = (tr.x - tl.x) / span;
    const uy = (tr.y - tl.y) / span;
    const vx = (bl.x - tl.x) / span;
    const vy = (bl.y - tl.y) / span;
    const brx = tr.x + bl.x - tl.x + ux * ox + vx * oy;
    const bry = tr.y + bl.y - tl.y + uy * ox + vy * oy;
    const map = homography(tl.x, tl.y, tr.x, tr.y, brx, bry, bl.x, bl.y);
    let dataBad = 0;
    let fnGood = 0;
    let fnAll = 0;
    for (let my = 0; my < n; my++) {
      for (let mx = 0; mx < n; mx++) {
        const [px, py] = map((mx - 3) / span, (my - 3) / span);
        const ix = Math.round(px);
        const iy = Math.round(py);
        const seen = ix >= 0 && iy >= 0 && ix < width && iy < height ? bin[iy * width + ix]! : 2;
        const idx = my * n + mx;
        if (fn[idx]) {
          fnAll++;
          if (seen === expected[idx]) fnGood++;
        } else if (seen !== expected[idx]) dataBad++;
      }
    }
    if (fnGood / fnAll >= FUNCTION_MIN_MATCH && dataBad < best.mismatches) {
      const corner = (u: number, v: number): [number, number] => map(u, v);
      const lo = -3.5 / span;
      const hi = (n - 3.5) / span;
      best = {
        found: dataBad <= READY_MAX_MISMATCH,
        mismatches: dataBad,
        finders: finders.length,
        quad: [...corner(lo, lo), ...corner(hi, lo), ...corner(hi, hi), ...corner(lo, hi)],
      };
    }
    return dataBad;
  };

  for (let i = 0; i < finders.length - 2; i++) {
    for (let j = i + 1; j < finders.length - 1; j++) {
      for (let k = j + 1; k < finders.length; k++) {
        const t = orderTriple(finders[i]!, finders[j]!, finders[k]!);
        if (!t) continue;
        // Three points fix an affine fit. The fourth corner is searched so a code seen at an angle still registers.
        let low = tryFit(t[0], t[1], t[2], 0, 0);
        if (low <= 2) return best;
        let bx = 0;
        let by = 0;
        for (const oy of COARSE) {
          for (const ox of COARSE) {
            if (ox === 0 && oy === 0) continue;
            const d = tryFit(t[0], t[1], t[2], ox, oy);
            if (d < low) {
              low = d;
              bx = ox;
              by = oy;
            }
          }
        }
        for (const oy of FINE) {
          for (const ox of FINE) {
            if (ox !== 0 || oy !== 0) tryFit(t[0], t[1], t[2], bx + ox, by + oy);
          }
        }
        if (best.found) return best;
      }
    }
  }
  return best;
}

/** ITU-R BT.601 luma from RGBA pixels, written into a reusable buffer. */
export function toGray(rgba: Uint8ClampedArray, out: Uint8Array): Uint8Array {
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (rgba[i]! * 77 + rgba[i + 1]! * 150 + rgba[i + 2]! * 29) >> 8;
  return out;
}
