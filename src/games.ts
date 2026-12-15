/* ==========================================================================
   The North Pole Games — src/games.ts
   Everything here is pure (no DOM, no clock):
     1. The game catalogue: order, titles, props, script cue ids, and the
        nine backdrops mapped to the pages of the show.
     2. The scoring economy: how each game turns results into its 10 points,
        including a sold game (4 banked, up to 6 for the other team).
     3. The pre-show Host Ready check: a QR Code encoder and the camera-frame
        verifier that recognises that exact code on the TV.
     3b. The rules demos: for each game, the frames of its animated
        instructions, one per scripted line.
     4. The six games: play state and one pure step function per move,
        registered with the reducer in state.ts.
   ========================================================================== */

import { GAME_ORDER, POOL_PER_GAME, RULES, mulberry32, otherTeam, registerPlayEngine, shuffle } from './state.js';
import type { GameType, TeamId } from './state.js';

/* --------------------------------------------------------------------------
   1. Catalogue. Asset files drop in at their paths: a missing file falls
      back to the painted CSS stage, never a broken screen.
   -------------------------------------------------------------------------- */

export const OPENING_ART = 'assets/opening.png';

/**
 * Backdrops: nine distinct scenes, final names backdrop-01 to backdrop-09 (Kevin, Dec 14). One scene per page:
 *   01 start, contestant entry, host ready, countdown, opening speech, team draft
 *   02 to 07 games 1 to 6
 *   08 scoreboard, sell offer, team swap
 *   09 winner podium
 * BACKDROPS is the whole mapping. Put a file at its path and the scene picks it up on the next load.
 * The longer names from docs/backdrop-list.md are accepted too, so files delivered under either name work.
 */
const scene = (n: number, long: string): { file: string; alt: string } => ({ file: `assets/backdrops/backdrop-0${n}.webp`, alt: `assets/backdrops/backdrop-0${n}-${long}.webp` });
const SCENES = {
  opening: scene(1, 'opening-selection'),
  SANTA_SAYS: scene(2, 'santa-says'),
  RPS: scene(3, 'rps'),
  MATCH_THE_CUP: scene(4, 'match-the-cup'),
  SNIPER: scene(5, 'candy-cane-sniper'),
  TOUCHDOWNS: scene(6, 'touchdowns'),
  GRAB_THE_MIC: scene(7, 'grab-the-mic'),
  scoreboard: scene(8, 'scoreboard'),
  finale: scene(9, 'final-winner'),
} as const;
export type BackdropKey = keyof typeof SCENES;
export const BACKDROPS = Object.fromEntries(Object.entries(SCENES).map(([k, v]) => [k, v.file])) as Record<BackdropKey, string>;

/** Which of the nine scenes each page of the show uses. */
export const PAGES = {
  start: 'opening',
  entry: 'opening',
  ready: 'opening',
  countdown: 'opening',
  intro: 'opening',
  draft: 'opening',
  scoreboard: 'scoreboard',
  sell: 'scoreboard',
  swap: 'scoreboard',
  SANTA_SAYS: 'SANTA_SAYS',
  RPS: 'RPS',
  MATCH_THE_CUP: 'MATCH_THE_CUP',
  SNIPER: 'SNIPER',
  TOUCHDOWNS: 'TOUCHDOWNS',
  GRAB_THE_MIC: 'GRAB_THE_MIC',
  winner: 'finale',
} as const satisfies Record<string, BackdropKey>;
export type PageKey = keyof typeof PAGES;

/**
 * What to try for a page, best first, with no file listed twice: its scene under the final name, the same scene
 * under the long name, then the opening scene. If none exists the app paints its own stage.
 */
export function backdropChain(key: PageKey): string[] {
  const s = SCENES[PAGES[key]];
  return [...new Set([s.file, s.alt, SCENES.opening.file, SCENES.opening.alt])];
}

/** Every backdrop the app can ask for: the drop-in list, and what the offline copy warms. */
export const backdropManifest = (): string[] => [...new Set([OPENING_ART, ...Object.values(SCENES).flatMap((s) => [s.file, s.alt])])];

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

/* ==========================================================================
   3b. Rules demos: the frames of each game's animated instructions
   One list per game. Each frame names the scripted line it belongs to and the
   pose of the toy stage while that line is spoken. main.ts turns the list into
   beats, so narration, caption and motion can never drift apart: they are the
   same list. Pure data, so the proof suite can check every frame.
   ========================================================================== */

/**
 * A demo frame is a list of "id x y mods". x and y are percentages of the demo stage. Anything not listed is
 * off stage. Mods: s1.4 scale, r20 rotate, t:Text (underscores are spaces), i:icon (what an open box holds),
 * and pose or state words that become classes (heads, nose, reach, lean, knees, dim, open, gold, trap).
 */
export type DemoKind = 'figA' | 'figB' | 'cup' | 'cane' | 'ornament' | 'box' | 'bucket' | 'mic' | 'fist' | 'antlers' | 'elf' | 'point' | 'tape' | 'ok' | 'no' | 'label' | 'card' | 'ring';
export interface Demo {
  els: Record<string, DemoKind>;
  frames: { cue: string; pose: string[] }[];
}
const boxes = (open: Record<number, 'cup' | 'cane' | 'ornament'> = {}, found: number[] = []): string[] => [0, 1, 2, 3, 4, 5].map((i) => `x${i} ${15 + i * 14} 58 t:${'ABCDEF'[i]}${open[i] ? ` open i:${open[i]}` : ''}${found.includes(i) ? ' gold' : ''}`);
const ITEMS3 = ['cup 40 78', 'cane 50 78', 'orn 60 78'];
const LANE = ['tape 32 68', 'bucket 80 72 s1.6'];
export const DEMOS: Record<GameType, Demo> = {
  SANTA_SAYS: {
    els: { a: 'figA', b: 'figB', cup: 'cup', cane: 'cane', orn: 'ornament', lab: 'label', ok: 'ok', no: 'no' },
    frames: [
      { cue: 'GAME1-SETUP-01', pose: [...ITEMS3] },
      { cue: 'GAME1-POS-01', pose: [...ITEMS3, 'a 18 59 heads', 'b 82 59 heads'] },
      { cue: 'GAME1-RULES-01', pose: [...ITEMS3, 'a 18 59 nose', 'b 82 59 nose', 'lab 50 13 t:Santa_says…_touch_your_nose'] },
      { cue: 'GAME1-RULES-02', pose: [...ITEMS3, 'a 29 59 reach', 'b 82 59 heads', 'lab 50 13 trap t:Grab_the_cup!', 'no 22 26'] },
      { cue: 'GAME1-RULES-03', pose: ['cup 40 78', 'cane 51 74 s1.3', 'orn 60 78', 'a 18 59 heads', 'b 64 59 reach', 'lab 50 13 t:Santa_says_grab…_the_candy_cane!', 'ok 72 30'] },
      { cue: 'GAME1-PEN-01', pose: [...ITEMS3, 'a 14 59 dim', 'b 82 59 heads', 'lab 26 13 trap t:Sits_out_one_grab'] },
      { cue: 'GAME1-SCORE-01', pose: [...ITEMS3, 'a 18 59 heads', 'b 82 59 heads', 'lab 50 14 gold s1.3 t:5_grabs_×_2_points'] },
    ],
  },
  RPS: {
    els: { a: 'figA', b: 'figB', f: 'fist', f2: 'fist', n: 'antlers', e: 'elf', lab: 'label', ok: 'ok', no: 'no' },
    frames: [
      { cue: 'GAME2-SETUP-01', pose: ['a 24 59', 'b 76 59', 'lab 50 13 gold t:Win_and_advance'] },
      { cue: 'GAME2-RULES-01', pose: ['a 12 59 dim', 'b 88 59 dim', 'f 50 60 s2.4', 'lab 50 13 t:Santa:_a_fist'] },
      { cue: 'GAME2-RULES-02', pose: ['a 12 59 dim', 'b 88 59 dim', 'n 50 60 s2.4', 'lab 50 13 t:Reindeer:_open_hand,_fingers_spread'] },
      { cue: 'GAME2-RULES-03', pose: ['a 12 59 dim', 'b 88 59 dim', 'e 50 60 s2.4', 'lab 50 13 t:Elf:_two_fingers_up'] },
      { cue: 'GAME2-RULES-04', pose: ['f 28 62 s1.7', 'e 50 62 s1.7', 'n 72 62 s1.7', 'lab 50 13 t:Santa_beats_Elf_beats_Reindeer_beats_Santa'] },
      { cue: 'GAME2-RULES-05', pose: ['a 22 59 reach', 'b 78 59 reach', 'f 40 50 s1.2', 'e 60 50 dim', 'ok 40 26', 'lab 62 13 gold t:Best_of_three'] },
      { cue: 'GAME2-PEN-01', pose: ['a 22 59 reach', 'b 78 59', 'f 40 50 s1.2', 'no 70 28', 'lab 50 13 trap t:Late_loses_the_throw'] },
      { cue: 'GAME2-RULES-06', pose: ['a 22 59 reach', 'b 78 59 reach', 'f 40 50 s1.2', 'f2 60 50 s1.2', 'lab 50 13 trap t:3_ties:_both_change'] },
      { cue: 'GAME2-SCORE-01', pose: ['a 24 59', 'b 76 59', 'lab 50 14 gold t:Champion_5,_runner-up_3,_semis_1_each'] },
    ],
  },
  MATCH_THE_CUP: {
    els: { x0: 'box', x1: 'box', x2: 'box', x3: 'box', x4: 'box', x5: 'box', hand: 'point', lab: 'label', ok: 'ok', no: 'no' },
    frames: [
      { cue: 'GAME3-SETUP-01', pose: [...boxes()] },
      { cue: 'GAME3-RULES-01', pose: [...boxes({ 0: 'cane', 3: 'cane' }), 'hand 57 86', 'ok 36 27', 'lab 62 12 gold t:A_pair:_3_points'] },
      { cue: 'GAME3-RULES-02', pose: [...boxes({ 1: 'cup', 4: 'ornament' }), 'hand 71 86', 'no 50 27', 'lab 50 87 trap t:No_match:_they_close'] },
      { cue: 'GAME3-RULES-03', pose: [...boxes(), 'lab 50 12 t:Santa,_Grinch,_Santa,_Grinch…'] },
      { cue: 'GAME3-PEN-01', pose: [...boxes(), 'no 50 27', 'lab 50 87 trap t:No_peeking'] },
      { cue: 'GAME3-SCORE-01', pose: [...boxes({ 0: 'cane', 3: 'cane', 2: 'cup', 5: 'cup' }, [0, 3, 2, 5]), 'lab 50 87 gold t:3_a_pair,_+1_for_most_pairs'] },
    ],
  },
  SNIPER: {
    els: { a: 'figA', b: 'figB', tape: 'tape', bucket: 'bucket', c1: 'cane', lab: 'label', ok: 'ok', no: 'no' },
    frames: [
      { cue: 'GAME4-SETUP-01', pose: [...LANE, 'lab 56 52 t:←_6_feet_→'] },
      { cue: 'GAME4-POS-01', pose: [...LANE, 'a 20 59', 'b 7 61 s0.8 dim', 'c1 29 52 s0.8', 'lab 30 13 t:3_canes_each'] },
      { cue: 'GAME4-RULES-01', pose: [...LANE, 'a 20 59 reach', 'c1 80 50 r150', 'ok 90 30', 'lab 54 13 gold t:In,_and_stays_in'] },
      { cue: 'GAME4-RULES-02', pose: [...LANE, 'a 20 59 reach', 'c1 93 80 r200', 'no 93 52', 'lab 54 13 trap t:Rim_out_is_a_miss'] },
      { cue: 'GAME4-PEN-01', pose: [...LANE, 'a 37 59 reach', 'no 46 28', 'lab 62 13 trap t:Foot_over_the_line'] },
      { cue: 'GAME4-RULES-03', pose: [...LANE, 'a 20 59', 'b 8 60 s0.85', 'c1 80 50 r150', 'lab 54 13 t:Nobody_fetches_until_both_finish'] },
      { cue: 'GAME4-SCORE-01', pose: [...LANE, 'a 20 59', 'b 8 60 s0.85', 'lab 54 14 gold s1.15 t:10_points_split_by_hit_rate'] },
    ],
  },
  TOUCHDOWNS: {
    els: { a: 'figA', b: 'figB', tape: 'tape', orn: 'ornament', lab: 'label', ok: 'ok', no: 'no', ring: 'ring' },
    frames: [
      { cue: 'GAME5-SETUP-01', pose: ['tape 30 68', 'orn 16 78'] },
      { cue: 'GAME5-POS-01', pose: ['tape 30 68', 'a 20 59', 'b 7 61 s0.8 dim', 'orn 28 54 s0.8', 'lab 56 13 t:Both_feet_behind_the_line'] },
      { cue: 'GAME5-RULES-01', pose: ['tape 30 68', 'a 24 58 lean', 'b 7 61 s0.8 dim', 'orn 62 78', 'lab 60 13 t:Place_it._Never_drop_it'] },
      { cue: 'GAME5-RULES-02', pose: ['tape 30 68', 'a 24 58 lean', 'b 7 61 s0.8 dim', 'orn 62 78', 'ring 62 48 t:3', 'lab 60 13 t:Still_for_three_seconds'] },
      { cue: 'GAME5-PEN-01', pose: ['tape 30 68', 'a 37 56 lean', 'orn 68 78', 'no 50 34', 'lab 62 13 trap t:Hand_on_the_floor:_no_count'] },
      { cue: 'GAME5-RULES-03', pose: ['tape 30 68', 'a 20 59', 'orn 62 78', 'ok 72 56', 'lab 44 86 gold t:←_14.5_inches_→'] },
      { cue: 'GAME5-SCORE-01', pose: ['tape 30 68', 'a 20 59', 'b 8 60 s0.85', 'orn 62 78', 'lab 58 14 gold s1.15 t:Best_average_7,_other_3'] },
    ],
  },
  GRAB_THE_MIC: {
    els: { a: 'figA', b: 'figB', mic: 'mic', card: 'card', lab: 'label', ok: 'ok', no: 'no', ring: 'ring' },
    frames: [
      { cue: 'GAME6-SETUP-01', pose: ['mic 50 72 s1.6'] },
      { cue: 'GAME6-POS-01', pose: ['mic 50 72 s1.6', 'a 22 61 knees', 'b 78 61 knees', 'card 50 18 t:?'] },
      { cue: 'GAME6-RULES-01', pose: ['mic 41 66 s1.6', 'a 30 59 reach', 'b 78 61 knees', 'card 50 18 open t:LOVE', 'ok 22 26'] },
      { cue: 'GAME6-RULES-02', pose: ['mic 41 66 s1.6', 'a 30 59 reach', 'b 78 61 knees', 'card 50 18 open t:LOVE', 'ring 60 60 t:5', 'lab 80 13 t:4_words_in_5_seconds'] },
      { cue: 'GAME6-RULES-03', pose: ['mic 50 72 s1.6', 'a 22 61 knees', 'b 78 61 knees', 'card 50 18 open t:LOVE', 'lab 80 13 trap t:No_song_twice_tonight'] },
      { cue: 'GAME6-PEN-01', pose: ['mic 59 66 s1.6', 'a 22 59 dim', 'b 70 59 reach', 'card 50 18 open t:LOVE', 'no 11 40', 'lab 21 13 trap t:Wrong:_frozen,_and_a_steal'] },
      { cue: 'GAME6-PEN-02', pose: ['mic 50 72 s1.6', 'a 22 61 knees', 'b 63 59 reach', 'card 50 18 t:?', 'no 72 30', 'lab 80 13 trap t:Too_early:_sit_out'] },
      { cue: 'GAME6-SCORE-01', pose: ['mic 50 72 s1.6', 'a 22 61 knees', 'b 78 61 knees', 'card 50 18 open gold t:×2', 'lab 21 13 gold t:8_words_×_1,_final_word_2'] },
    ],
  },
};

/* ==========================================================================
   4. The six games (Milestone 2). Pure play logic, no DOM, no clock.

   Each game is a small state value (PlayState) and one function:
       stepPlay(play, input, ctx) -> the next state, the points and MVP credit
                                     that step earned, and what happened (for
                                     the announcer), or a refusal.
   The reducer in state.ts stores the state on the round, pays the points
   through the ledger and keeps the previous state for Undo. Nothing here can
   write a score by itself.

   Points. `raw` is what the game is worth by its normal rules so far; `paid`
   is what has already been handed to the ledger. A normal game pays as it
   goes where the rules do (2 a grab, 3 a pair, 1 a word). A SOLD game pays
   nothing until it ends: the seller's team has its 4 banked, and the other
   team then receives its normal result scaled to 6 (scaleSold).

   Every step carries `n`, the step number it was made for. A second tap of
   the same button arrives with a stale `n` and is swallowed.
   ========================================================================== */

export interface Seat {
  id: string;
  teamId: TeamId;
  nickname: string;
}
/** Who is playing this game (the seller of a sold game is not in `seats`) and how it is being scored. */
export interface PlayCtx {
  seats: readonly Seat[];
  sellerTeam: TeamId | null;
  /** The team behind before this game, for choices the rules give to the trailing team. */
  trailing: TeamId | 'TIED';
}
export interface Award {
  teamId: TeamId;
  points: number;
  playerId: string | null;
  reasonCode: string;
}
export interface Credit {
  playerId: string;
  points: number;
  reasonCode: string;
}
/** What a step did, in words the announcer and the screen can act on. Never stored. */
export type PlayEvent = { e: string } & Record<string, string | number | boolean | null>;

interface PlayBase {
  /** Steps taken. A step must name the number it was made for. */
  n: number;
  done: boolean;
  raw: Split;
  paid: Split;
  seed: number;
}

export type SantaItem = 'CUP' | 'CANE' | 'ORNAMENT';
export const SANTA_ITEMS: readonly SantaItem[] = ['CUP', 'CANE', 'ORNAMENT'];
export const ITEM_WORDS: Readonly<Record<SantaItem, string>> = { CUP: 'cup', CANE: 'candy cane', ORNAMENT: 'ornament' };
export const SANTA_GRABS = 5;
/** The command pool from the rules. Index 0 (hands on heads) opens every sequence. */
export const SANTA_COMMANDS: readonly string[] = ['hands on heads', 'hands on knees', 'touch your nose', 'touch your shoulders', 'hands in the air', 'touch the floor', 'spin around', 'clap twice', 'point at Santa', 'freeze'];

export interface SantaPlay extends PlayBase {
  kind: 'SANTA';
  /** Scoring grabs completed, 0 to 5. */
  grab: number;
  /** Replays of the current grab (too close to call). Each replay runs a fresh sequence. */
  attempt: number;
  /** The item of each of the five scoring grabs, balanced 2-2-1. */
  items: SantaItem[];
  /** Sitting out the scoring grab that is coming. */
  benchedNow: string[];
  /** Sitting out the one after that. */
  benchedNext: string[];
  wins: { playerId: string; teamId: TeamId; item: SantaItem }[];
}

export interface SantaCommand {
  kind: 'MOVE' | 'TRAP_GRAB' | 'GRAB';
  /** Index into SANTA_COMMANDS for a MOVE. */
  command: number;
  item: SantaItem | null;
  /** False is a trap: Santa did not say it. */
  says: boolean;
  /** Silence before this command, 700 to 1800 ms. */
  gapMs: number;
}

/**
 * The commands leading to one scoring grab. A pure function of (seed, grab, attempt), so a refresh or a replay
 * of the narration shows the same sequence and nothing needs storing. Hands on heads first, then 4 to 7 more
 * commands with no command twice running, some of them traps, then "Santa says grab" for the grab's item.
 */
export function santaSequence(seed: number, grab: number, attempt: number, item: SantaItem): SantaCommand[] {
  const rng = mulberry32((seed ^ Math.imul(grab + 1, 0x9e3779b1) ^ Math.imul(attempt + 1, 0x85ebca6b)) >>> 0);
  const gap = (): number => 700 + Math.floor(rng() * 1101);
  const out: SantaCommand[] = [{ kind: 'MOVE', command: 0, item: null, says: true, gapMs: 0 }];
  const count = 4 + Math.floor(rng() * 4);
  const trapGrabAt = rng() < 0.55 ? 1 + Math.floor(rng() * (count - 1)) : -1;
  let last = 0;
  for (let i = 0; i < count; i++) {
    if (i === trapGrabAt) {
      out.push({ kind: 'TRAP_GRAB', command: -1, item: SANTA_ITEMS[Math.floor(rng() * 3)]!, says: false, gapMs: gap() });
      continue;
    }
    let c = 1 + Math.floor(rng() * (SANTA_COMMANDS.length - 1));
    if (c === last) c = (c % (SANTA_COMMANDS.length - 1)) + 1;
    last = c;
    out.push({ kind: 'MOVE', command: c, item: null, says: rng() < 0.72, gapMs: gap() });
  }
  out.push({ kind: 'GRAB', command: -1, item, says: true, gapMs: gap() });
  return out;
}

export interface RpsMatch {
  a: string | null;
  b: string | null;
  wa: number;
  wb: number;
  /** Ties in a row. At three, both must change gesture. */
  ties: number;
  winner: string | null;
  bye: boolean;
}
export interface RpsPlay extends PlayBase {
  kind: 'RPS';
  /** rounds[0] is round one. The last round has one match: the final. */
  rounds: RpsMatch[][];
  champion: string | null;
  runnerUp: string | null;
}

export type CupItem = 'CANE' | 'ORNAMENT' | 'CUP';
export const CUP_LETTERS = 'ABCDEF';
export interface CupPlay extends PlayBase {
  kind: 'CUP';
  /** What boxes A to F hide. THE SECRET: only ever read for a box that is open or found. */
  secret: CupItem[];
  /** The team that gets to choose whether to go first. */
  chooser: TeamId;
  turn: TeamId | null;
  /** Boxes opened this turn, none, one or two. */
  picks: number[];
  /** Who found each box's pair. null while the box is still closed. */
  owner: (TeamId | null)[];
  pairs: Split;
  /** A pair was just found by this team and the host has yet to say who called it. */
  crediting: TeamId | null;
  turns: number;
}

export interface SniperPlay extends PlayBase {
  kind: 'SNIPER';
  order: string[];
  cur: number;
  throws: Record<string, ('H' | 'M')[]>;
  /** Contestants who have used their one retry. */
  faulted: string[];
}
export const SNIPER_CANES = 3;

export interface TdPlay extends PlayBase {
  kind: 'TD';
  /** First-attempt order. The second attempts run in reverse. */
  order: string[];
  /** 0 .. 2 x players. Then the reveal. */
  cur: number;
  /** Distances in tenths of an inch, so 14.5 in is 145. null is an attempt that did not count. */
  tries: Record<string, (number | null)[]>;
  /** How many contestants the ascending reveal has shown. */
  revealed: number;
}
export const TD_MAX_TENTHS = 1800;
export const TD_FAR_TENTHS = 240;

export const MIC_WORDS = {
  easy: ['love', 'night', 'home', 'star', 'dance', 'heart', 'light', 'baby', 'dream', 'fire', 'blue', 'gold', 'free', 'run', 'sing', 'happy', 'world', 'girl', 'boy', 'day', 'rain', 'sun', 'moon', 'kiss', 'hold', 'stay', 'fall', 'shine', 'sweet', 'true'],
  medium: ['forever', 'magic', 'winter', 'wonder', 'electric', 'gravity', 'memory', 'midnight', 'golden', 'falling', 'chasing', 'broken', 'lonely', 'beautiful', 'tonight', 'tomorrow', 'together', 'believe', 'remember', 'dancing', 'burning', 'higher', 'closer', 'secret', 'summer', 'thunder', 'wildfire', 'halo', 'angel', 'hero'],
  hard: ['avalanche', 'kaleidoscope', 'serendipity', 'labyrinth', 'constellation', 'velvet', 'mercury', 'porcelain', 'hurricane', 'carousel', 'moonlight', 'evergreen', 'firefly', 'horizon', 'symphony', 'parachute', 'silhouette', 'ultraviolet', 'wanderlust', 'reverie', 'crimson', 'sapphire', 'twilight', 'echo', 'ember', 'willow', 'harbor', 'compass', 'lantern', 'jubilee'],
} as const;
export type MicTier = keyof typeof MIC_WORDS;
export const MIC_ROUNDS = 9;
export const micTier = (round: number): MicTier => (round < 4 ? 'easy' : round < 8 ? 'medium' : 'hard');
export const micWorth = (round: number): number => (round === MIC_ROUNDS - 1 ? 2 : 1);

export interface MicPlay extends PlayBase {
  kind: 'MIC';
  /** 0 to 8. Rounds 0-3 easy, 4-7 medium, 8 is the hard final worth 2. */
  round: number;
  word: string;
  /** Every word shown tonight. No word comes up twice. */
  used: string[];
  stage: 'READY' | 'LIVE' | 'SING' | 'STEAL';
  grabber: string | null;
  frozenNow: string[];
  frozenNext: string[];
  /** Words to each team: [Santa, Grinch] regular words, and who took the final. */
  words: Split;
  finalWord: TeamId | null;
}

export type PlayState = SantaPlay | RpsPlay | CupPlay | SniperPlay | TdPlay | MicPlay;

export type PlayInput =
  | { t: 'SANTA_WIN'; playerId: string }
  | { t: 'SANTA_EARLY'; playerId: string }
  | { t: 'SANTA_WRONG'; playerId: string }
  | { t: 'SANTA_REPLAY' }
  | { t: 'RPS_THROW'; win: 'a' | 'b' | 'tie' }
  | { t: 'CUP_ORDER'; first: boolean }
  | { t: 'CUP_PICK'; box: number }
  | { t: 'CUP_RESOLVE' }
  | { t: 'CUP_CREDIT'; playerId: string | null }
  | { t: 'SNIPER_THROW'; r: 'HIT' | 'MISS' | 'FAULT' }
  | { t: 'TD_MARK'; tenths: number | null; confirmFar?: boolean }
  | { t: 'TD_REVEAL' }
  | { t: 'MIC_REVEAL' }
  | { t: 'MIC_EARLY'; playerId: string }
  | { t: 'MIC_GRAB'; playerId: string }
  | { t: 'MIC_SIMUL' }
  | { t: 'MIC_TIMEOUT' }
  | { t: 'MIC_VERDICT'; v: 'CORRECT' | 'WRONG' | 'SLOW' }
  | { t: 'MIC_STEAL'; ok: boolean; playerId: string | null };

export type StepResult =
  | { ok: true; play: PlayState; awards: Award[]; credits: Credit[]; events: PlayEvent[] }
  | { ok: false; code: string; message: string; recovery: string };

const refuse = (code: string, message: string, recovery: string): StepResult => ({ ok: false, code, message, recovery });
const seatOf = (ctx: PlayCtx, id: string): Seat | undefined => ctx.seats.find((x) => x.id === id);
const teamSeats = (ctx: PlayCtx, t: TeamId): Seat[] => ctx.seats.filter((x) => x.teamId === t);
const base = (seed: number): PlayBase => ({ n: 0, done: false, raw: { A: 0, B: 0 }, paid: { A: 0, B: 0 }, seed });

/** Teams take turns, Santa first or Grinch first by the seed, each team in a shuffled order. Leftovers of the larger team go last. */
function alternating(ctx: PlayCtx, rng: () => number, snake: boolean): string[] {
  const a = shuffle(teamSeats(ctx, 'A'), rng).map((x) => x.id);
  const b = shuffle(teamSeats(ctx, 'B'), rng).map((x) => x.id);
  const lead: TeamId = rng() < 0.5 ? 'A' : 'B';
  const [first, second] = lead === 'A' ? [a, b] : [b, a];
  const out: string[] = [];
  for (let i = 0; i < Math.max(first.length, second.length); i++) {
    const pair = [first[i], second[i]].filter((x): x is string => x !== undefined);
    out.push(...(snake && i % 2 === 1 ? pair.reverse() : pair));
  }
  return out;
}

function rpsBracket(ctx: PlayCtx, rng: () => number): RpsMatch[][] {
  const match = (a: string | null, b: string | null): RpsMatch => ({ a, b, wa: 0, wb: 0, ties: 0, winner: a && b ? null : (a ?? b), bye: !(a && b) });
  const n = ctx.seats.length;
  let size = 2;
  while (size < n) size *= 2;
  let byes = size - n;
  const pool: Record<TeamId, string[]> = { A: shuffle(teamSeats(ctx, 'A'), rng).map((x) => x.id), B: shuffle(teamSeats(ctx, 'B'), rng).map((x) => x.id) };
  // Byes go to the larger side first, so as many round-one matches as possible set teammates against the other team.
  const free: string[] = [];
  while (byes-- > 0) {
    const from: TeamId = pool.A.length === pool.B.length ? (rng() < 0.5 ? 'A' : 'B') : pool.A.length > pool.B.length ? 'A' : 'B';
    free.push(pool[from].pop()!);
  }
  const first: RpsMatch[] = free.map((id) => match(id, null));
  while (pool.A.length && pool.B.length) first.push(rng() < 0.5 ? match(pool.A.pop()!, pool.B.pop()!) : match(pool.B.pop()!, pool.A.pop()!));
  const rest = [...pool.A, ...pool.B];
  while (rest.length >= 2) first.push(match(rest.pop()!, rest.pop()!));
  const rounds: RpsMatch[][] = [shuffle(first, rng)];
  for (let len = size / 4; len >= 1; len /= 2) rounds.push(Array.from({ length: len }, () => match(null, null)).map((m) => ({ ...m, winner: null, bye: false })));
  feed(rounds);
  return rounds;
}
/** Move every decided winner into the next round's slot. */
function feed(rounds: RpsMatch[][]): void {
  for (let r = 0; r + 1 < rounds.length; r++)
    rounds[r]!.forEach((m, i) => {
      if (!m.winner) return;
      const next = rounds[r + 1]![i >> 1]!;
      if (i % 2 === 0) next.a = m.winner;
      else next.b = m.winner;
    });
}
/** The match on the table: the first undecided one, earliest round first. */
export function rpsCurrent(play: RpsPlay): { r: number; m: number; match: RpsMatch } | null {
  for (let r = 0; r < play.rounds.length; r++) for (let m = 0; m < play.rounds[r]!.length; m++) if (!play.rounds[r]![m]!.winner) return { r, m, match: play.rounds[r]![m]! };
  return null;
}
export const rpsRoundName = (play: RpsPlay, r: number): 'FINAL' | 'SEMI' | 'EARLY' => (r === play.rounds.length - 1 ? 'FINAL' : r === play.rounds.length - 2 ? 'SEMI' : 'EARLY');

function drawMicWord(tier: MicTier, used: readonly string[], rng: () => number): string {
  const left = MIC_WORDS[tier].filter((w) => !used.includes(w));
  const from = left.length ? left : [...MIC_WORDS.easy, ...MIC_WORDS.medium, ...MIC_WORDS.hard].filter((w) => !used.includes(w));
  return from[Math.floor(rng() * from.length)] ?? 'encore';
}

export function startPlay(type: GameType, seed: number, ctx: PlayCtx): PlayState {
  const rng = mulberry32(seed);
  switch (type) {
    case 'SANTA_SAYS': {
      const extra = shuffle(SANTA_ITEMS, rng).slice(0, 2);
      return { ...base(seed), kind: 'SANTA', grab: 0, attempt: 0, items: shuffle([...SANTA_ITEMS, ...extra], rng), benchedNow: [], benchedNext: [], wins: [] };
    }
    case 'RPS':
      return { ...base(seed), kind: 'RPS', rounds: rpsBracket(ctx, rng), champion: null, runnerUp: null };
    case 'MATCH_THE_CUP': {
      const chooser: TeamId = ctx.trailing === 'TIED' ? (rng() < 0.5 ? 'A' : 'B') : ctx.trailing;
      return { ...base(seed), kind: 'CUP', secret: shuffle<CupItem>(['CANE', 'CANE', 'ORNAMENT', 'ORNAMENT', 'CUP', 'CUP'], rng), chooser, turn: null, picks: [], owner: [null, null, null, null, null, null], pairs: { A: 0, B: 0 }, crediting: null, turns: 0 };
    }
    case 'SNIPER': {
      const order = alternating(ctx, rng, true);
      return { ...base(seed), kind: 'SNIPER', order, cur: 0, throws: Object.fromEntries(order.map((id) => [id, []])), faulted: [] };
    }
    case 'TOUCHDOWNS': {
      const order = alternating(ctx, rng, false);
      return { ...base(seed), kind: 'TD', order, cur: 0, tries: Object.fromEntries(order.map((id) => [id, []])), revealed: 0 };
    }
    case 'GRAB_THE_MIC': {
      const word = drawMicWord('easy', [], rng);
      return { ...base(seed), kind: 'MIC', round: 0, word, used: [word], stage: 'READY', grabber: null, frozenNow: [], frozenNext: [], words: { A: 0, B: 0 }, finalWord: null };
    }
  }
}

/** A contestant's best valid distance in tenths of an inch. No valid attempt is 0. */
export const tdBest = (play: TdPlay, id: string): number => Math.max(0, ...(play.tries[id] ?? []).map((x) => x ?? 0));
/** Whose attempt it is. Second attempts run in reverse order. */
export function tdCurrent(play: TdPlay): { playerId: string; attempt: 1 | 2 } | null {
  const n = play.order.length;
  if (play.cur >= 2 * n) return null;
  return play.cur < n ? { playerId: play.order[play.cur]!, attempt: 1 } : { playerId: play.order[2 * n - 1 - play.cur]!, attempt: 2 };
}
/** Everyone, shortest best distance first: the order of the reveal. */
export const tdRanking = (play: TdPlay): string[] => [...play.order].sort((x, y) => tdBest(play, x) - tdBest(play, y) || play.order.indexOf(x) - play.order.indexOf(y));
/** A team's average best distance in inches. */
export function tdAverage(play: TdPlay, ctx: PlayCtx, t: TeamId): number {
  const ids = play.order.filter((id) => seatOf(ctx, id)?.teamId === t);
  return ids.length ? ids.reduce((sum, id) => sum + tdBest(play, id), 0) / ids.length / 10 : 0;
}
export const sniperTally = (play: SniperPlay, ctx: PlayCtx, t: TeamId): { hits: number; attempts: number } => {
  const all = play.order.filter((id) => seatOf(ctx, id)?.teamId === t).flatMap((id) => play.throws[id] ?? []);
  return { hits: all.filter((x) => x === 'H').length, attempts: all.length };
};

/** Hand the ledger whatever the game now owes. See the note on points at the top of this section. */
function settle(play: PlayState, ctx: PlayCtx, reasonCode: string, playerId: string | null): Award[] {
  const seller = ctx.sellerTeam;
  const target: Split = seller === null ? play.raw : play.done ? { A: 0, B: 0, [otherTeam(seller)]: scaleSold(play.raw[otherTeam(seller)]) } as Split : { A: 0, B: 0 };
  const out: Award[] = [];
  for (const t of ['A', 'B'] as const) {
    const due = target[t] - play.paid[t];
    if (due > 0) {
      out.push({ teamId: t, points: due, playerId: playerId && seatOf(ctx, playerId)?.teamId === t ? playerId : null, reasonCode: seller ? `${reasonCode}_SOLD` : reasonCode });
      play.paid[t] = target[t];
    }
  }
  return out;
}

export function stepPlay(before: PlayState, n: number, input: PlayInput, ctx: PlayCtx): StepResult {
  if (n !== before.n) return refuse('STALE_STEP', 'That tap was for a moment that has already passed.', 'Look at the screen and tap again if it is still needed.');
  if (before.done) return refuse('GAME_OVER', 'This game is finished.', 'Go on to the result.');
  const play = JSON.parse(JSON.stringify(before)) as PlayState;
  play.n += 1;
  const events: PlayEvent[] = [];
  const credits: Credit[] = [];
  let reason = 'GAME';
  let scorer: string | null = null;
  const wrong = (): StepResult => refuse('NOT_NOW', 'That does not fit this moment of the game.', 'Follow the prompt on screen.');

  if (play.kind === 'SANTA') {
    reason = 'SANTA_GRAB';
    if (input.t === 'SANTA_REPLAY') {
      play.attempt += 1;
      events.push({ e: 'SANTA_REPLAY' });
    } else if (input.t === 'SANTA_WIN' || input.t === 'SANTA_EARLY' || input.t === 'SANTA_WRONG') {
      const seat = seatOf(ctx, input.playerId);
      if (!seat) return refuse('NOT_PLAYING', 'That contestant is not playing this game.', 'Tap a contestant who is.');
      if (input.t === 'SANTA_EARLY') {
        if (!play.benchedNow.includes(seat.id)) play.benchedNow.push(seat.id);
        events.push({ e: 'SANTA_EARLY', playerId: seat.id });
        // A grab with nobody left to take it cannot be played. Santa forgives the lot.
        if (ctx.seats.every((x) => play.benchedNow.includes(x.id))) {
          play.benchedNow = [];
          events.push({ e: 'SANTA_AMNESTY' });
        }
      } else if (input.t === 'SANTA_WRONG') {
        if (!play.benchedNext.includes(seat.id)) play.benchedNext.push(seat.id);
        events.push({ e: 'SANTA_WRONG', playerId: seat.id });
      } else {
        if (play.benchedNow.includes(seat.id)) return refuse('BENCHED', `${seat.nickname} is sitting this grab out.`, 'Tap the first eligible hand, or replay the grab.');
        play.wins.push({ playerId: seat.id, teamId: seat.teamId, item: play.items[play.grab]! });
        play.raw[seat.teamId] += 2;
        play.grab += 1;
        play.attempt = 0;
        play.benchedNow = ctx.seats.every((x) => play.benchedNext.includes(x.id)) ? [] : play.benchedNext;
        play.benchedNext = [];
        play.done = play.grab >= SANTA_GRABS;
        credits.push({ playerId: seat.id, points: 1, reasonCode: 'SANTA_GRAB' });
        scorer = seat.id;
        events.push({ e: 'SANTA_WIN', playerId: seat.id, teamId: seat.teamId });
      }
    } else return wrong();
  } else if (play.kind === 'RPS') {
    reason = 'RPS_PLACE';
    if (input.t !== 'RPS_THROW') return wrong();
    const cur = rpsCurrent(play);
    if (!cur || !cur.match.a || !cur.match.b) return wrong();
    const m = cur.match;
    const [idA, idB] = [cur.match.a, cur.match.b];
    if (input.win === 'tie') {
      m.ties += 1;
      events.push({ e: m.ties >= 3 ? 'RPS_CHANGE' : 'RPS_TIE' });
      if (m.ties >= 3) m.ties = 0;
    } else {
      m.ties = 0;
      if (input.win === 'a') m.wa += 1;
      else m.wb += 1;
      const thrower = input.win === 'a' ? m.a : m.b;
      events.push({ e: 'RPS_THROW', playerId: thrower });
      if (m.wa >= 2 || m.wb >= 2) {
        const winner = m.wa >= 2 ? idA : idB;
        const loser = m.wa >= 2 ? idB : idA;
        m.winner = winner;
        credits.push({ playerId: winner, points: 1, reasonCode: 'RPS_MATCH' });
        feed(play.rounds);
        const name = rpsRoundName(play, cur.r);
        events.push({ e: 'RPS_MATCH', winner, loser, round: name });
        if (name === 'FINAL') {
          play.champion = winner;
          play.runnerUp = loser;
          play.done = true;
          credits.push({ playerId: winner, points: 2, reasonCode: 'RPS_CHAMPION' });
          const semis = play.rounds.length >= 2 ? play.rounds[play.rounds.length - 2]!.filter((x) => !x.bye).map((x) => (x.winner === x.a ? x.b : x.a)) : [];
          const teamOf = (id: string | null): TeamId | null => (id ? (seatOf(ctx, id)?.teamId ?? null) : null);
          play.raw = rpsPoints(teamOf(winner)!, teamOf(loser), semis.map(teamOf).filter((t): t is TeamId => t !== null));
          events.push({ e: 'RPS_CHAMPION', playerId: winner });
        }
      }
    }
  } else if (play.kind === 'CUP') {
    reason = 'CUP_PAIR';
    if (input.t === 'CUP_ORDER') {
      if (play.turn !== null) return wrong();
      play.turn = input.first ? play.chooser : otherTeam(play.chooser);
      events.push({ e: 'CUP_TURN', teamId: play.turn });
    } else if (input.t === 'CUP_PICK') {
      if (play.turn === null || play.crediting || play.picks.length >= 2) return wrong();
      if (!Number.isInteger(input.box) || input.box < 0 || input.box > 5) return refuse('NO_BOX', 'There are six boxes, A to F.', 'Tap one of them.');
      if (play.owner[input.box] !== null || play.picks.includes(input.box)) return refuse('BOX_TAKEN', `Box ${CUP_LETTERS[input.box]} is already open.`, 'Pick a closed box.');
      play.picks.push(input.box);
      events.push({ e: play.picks.length === 1 ? 'CUP_FIRST' : 'CUP_SECOND', box: input.box });
    } else if (input.t === 'CUP_RESOLVE') {
      if (play.turn === null || play.picks.length !== 2) return wrong();
      const [x, y] = play.picks as [number, number];
      const team = play.turn;
      play.turns += 1;
      if (play.secret[x] === play.secret[y]) {
        play.owner[x] = team;
        play.owner[y] = team;
        play.pairs[team] += 1;
        play.raw[team] += 3;
        play.crediting = team;
        events.push({ e: 'CUP_MATCH', teamId: team });
      } else {
        events.push({ e: 'CUP_MISS', teamId: team });
        play.turn = otherTeam(team);
      }
      play.picks = [];
    } else if (input.t === 'CUP_CREDIT') {
      if (!play.crediting) return wrong();
      if (input.playerId !== null) {
        const seat = seatOf(ctx, input.playerId);
        if (!seat || seat.teamId !== play.crediting) return refuse('NOT_THEIR_PLAYER', 'The call belongs to someone on the team that found the pair.', 'Tap one of them, or Team call.');
        credits.push({ playerId: seat.id, points: 1, reasonCode: 'CUP_PAIR' });
      }
      const team = play.crediting;
      play.crediting = null;
      play.turn = otherTeam(team);
      const found = play.pairs.A + play.pairs.B;
      if (found >= 3) {
        play.done = true;
        play.raw = matchTheCupPoints(play.pairs.A, play.pairs.B);
        events.push({ e: 'CUP_DONE', bonus: play.pairs.A > play.pairs.B ? 'A' : 'B' });
      } else {
        if (found === 2) events.push({ e: 'CUP_ONE_LEFT' });
        events.push({ e: 'CUP_TURN', teamId: play.turn });
      }
    } else return wrong();
  } else if (play.kind === 'SNIPER') {
    reason = 'SNIPER_RATE';
    if (input.t !== 'SNIPER_THROW') return wrong();
    const id = play.order[play.cur];
    if (!id) return wrong();
    const mine = play.throws[id]!;
    if (input.r === 'FAULT' && !play.faulted.includes(id)) {
      play.faulted.push(id);
      events.push({ e: 'SNIPER_RETRY', playerId: id });
    } else {
      const hit = input.r === 'HIT';
      mine.push(hit ? 'H' : 'M');
      if (hit) credits.push({ playerId: id, points: 1, reasonCode: 'SNIPER_HIT' });
      events.push({ e: hit ? 'SNIPER_HIT' : input.r === 'FAULT' ? 'SNIPER_FAULT_MISS' : 'SNIPER_MISS', playerId: id });
      if (mine.length >= SNIPER_CANES) {
        events.push({ e: 'SNIPER_TURN_END', playerId: id, hits: mine.filter((x) => x === 'H').length });
        play.cur += 1;
        if (play.cur >= play.order.length) {
          const a = sniperTally(play, ctx, 'A');
          const b = sniperTally(play, ctx, 'B');
          play.done = true;
          play.raw = sniperPoints(a.hits, a.attempts, b.hits, b.attempts);
          events.push({ e: 'SNIPER_DONE', none: a.hits + b.hits === 0 });
        }
      }
    }
  } else if (play.kind === 'TD') {
    reason = 'TD_AVERAGE';
    if (input.t === 'TD_MARK') {
      const cur = tdCurrent(play);
      if (!cur) return wrong();
      if (input.tenths !== null) {
        if (!Number.isInteger(input.tenths) || input.tenths < 1 || input.tenths > TD_MAX_TENTHS)
          return refuse('BAD_DISTANCE', `A distance is more than 0 and at most ${TD_MAX_TENTHS / 10} inches, to one decimal.`, 'Measure from the tape line to the nearest edge and enter it again.');
        const best = Math.max(0, ...play.order.map((id) => tdBest(play, id)));
        if (best > 0 && input.tenths > best + TD_FAR_TENTHS && !input.confirmFar)
          return refuse('FAR', `That is more than ${TD_FAR_TENTHS / 10} inches past the best so far.`, 'Check the tape. If it is right, confirm it.');
      }
      play.tries[cur.playerId]!.push(input.tenths);
      play.cur += 1;
      events.push({ e: input.tenths === null ? 'TD_INVALID' : 'TD_PLACED', playerId: cur.playerId, attempt: cur.attempt });
      if (!tdCurrent(play)) events.push({ e: 'TD_ALL_IN' });
    } else if (input.t === 'TD_REVEAL') {
      if (tdCurrent(play) || play.revealed >= play.order.length) return wrong();
      const id = tdRanking(play)[play.revealed]!;
      play.revealed += 1;
      events.push({ e: 'TD_SHOW', playerId: id, tenths: tdBest(play, id) });
      if (play.revealed >= play.order.length) {
        const a = tdAverage(play, ctx, 'A');
        const b = tdAverage(play, ctx, 'B');
        play.done = true;
        play.raw = touchdownsPoints(a, b);
        // Placement credit: 3, 2, 1 for the three longest. Equal distances share the higher place.
        const top = [...tdRanking(play)].reverse().filter((x) => tdBest(play, x) > 0);
        let place = 0;
        top.forEach((x, i) => {
          if (i > 0 && tdBest(play, x) !== tdBest(play, top[i - 1]!)) place = i;
          if (place < 3) credits.push({ playerId: x, points: 3 - place, reasonCode: 'TD_PLACE' });
        });
        events.push({ e: 'TD_DONE', level: play.raw.A === play.raw.B });
      }
    } else return wrong();
  } else {
    reason = 'MIC_WORD';
    const worth = micWorth(play.round);
    const rng = mulberry32((play.seed ^ Math.imul(play.n, 0x9e3779b1)) >>> 0);
    const nextRound = (): void => {
      play.round += 1;
      play.grabber = null;
      play.frozenNow = play.frozenNext;
      play.frozenNext = [];
      play.stage = 'READY';
      if (play.round >= MIC_ROUNDS) {
        play.done = true;
        play.raw = micPoints(play.words.A, play.words.B, play.finalWord);
        events.push({ e: 'MIC_DONE' });
      } else {
        play.word = drawMicWord(micTier(play.round), play.used, rng);
        play.used.push(play.word);
        events.push({ e: 'MIC_NEXT', round: play.round });
      }
    };
    const score = (t: TeamId): void => {
      if (worth === 2) play.finalWord = t;
      else play.words[t] += 1;
      play.raw[t] += worth;
    };
    if (input.t === 'MIC_REVEAL') {
      if (play.stage !== 'READY') return wrong();
      play.stage = 'LIVE';
      events.push({ e: 'MIC_LIVE' });
    } else if (input.t === 'MIC_EARLY') {
      const seat = seatOf(ctx, input.playerId);
      if (play.stage !== 'READY' || !seat) return wrong();
      if (!play.frozenNow.includes(seat.id)) play.frozenNow.push(seat.id);
      events.push({ e: 'MIC_EARLY', playerId: seat.id });
    } else if (input.t === 'MIC_GRAB') {
      const seat = seatOf(ctx, input.playerId);
      if (play.stage !== 'LIVE' || !seat) return wrong();
      if (play.frozenNow.includes(seat.id)) return refuse('FROZEN', `${seat.nickname} is frozen this round.`, 'Tap the first contestant who is not frozen.');
      play.grabber = seat.id;
      play.stage = 'SING';
      events.push({ e: 'MIC_GRAB', playerId: seat.id });
    } else if (input.t === 'MIC_SIMUL') {
      if (play.stage !== 'LIVE' && play.stage !== 'SING') return wrong();
      play.grabber = null;
      play.stage = 'READY';
      play.word = drawMicWord(micTier(play.round), play.used, rng);
      play.used.push(play.word);
      events.push({ e: 'MIC_SIMUL' });
    } else if (input.t === 'MIC_TIMEOUT') {
      if (play.stage !== 'LIVE') return wrong();
      events.push({ e: 'MIC_TIMEOUT' });
      nextRound();
    } else if (input.t === 'MIC_VERDICT') {
      const seat = play.grabber ? seatOf(ctx, play.grabber) : undefined;
      if (play.stage !== 'SING' || !seat) return wrong();
      if (input.v === 'CORRECT') {
        score(seat.teamId);
        credits.push({ playerId: seat.id, points: worth, reasonCode: worth === 2 ? 'MIC_FINAL' : 'MIC_WORD' });
        scorer = seat.id;
        events.push({ e: 'MIC_CORRECT', playerId: seat.id, teamId: seat.teamId });
        nextRound();
      } else {
        if (!play.frozenNext.includes(seat.id)) play.frozenNext.push(seat.id);
        play.stage = 'STEAL';
        events.push({ e: 'MIC_WRONG', playerId: seat.id, teamId: otherTeam(seat.teamId), slow: input.v === 'SLOW' });
      }
    } else if (input.t === 'MIC_STEAL') {
      const seat = play.grabber ? seatOf(ctx, play.grabber) : undefined;
      if (play.stage !== 'STEAL' || !seat) return wrong();
      const thief = otherTeam(seat.teamId);
      if (input.ok) {
        if (input.playerId !== null) {
          const who = seatOf(ctx, input.playerId);
          if (!who || who.teamId !== thief) return refuse('NOT_THEIR_PLAYER', 'The steal belongs to the other team.', 'Tap one of them, or Team steal.');
          credits.push({ playerId: who.id, points: worth, reasonCode: 'MIC_STEAL' });
          scorer = who.id;
        }
        score(thief);
        events.push({ e: 'MIC_STOLEN', teamId: thief });
      } else events.push({ e: 'MIC_NO_STEAL' });
      nextRound();
    } else return wrong();
  }
  const awards = settle(play, ctx, reason, scorer);
  return { ok: true, play, awards, credits, events };
}

/** The sudden-death word: a hard word nobody has seen tonight. */
export function tiebreakWord(seed: number, used: readonly string[]): string {
  return drawMicWord('hard', used, mulberry32(seed >>> 0));
}

/** How the game stands by its normal rules, and what the ledger will end up holding for it. */
export function playSplit(play: PlayState, ctx: PlayCtx): { raw: Split; final: Split } {
  return { raw: play.raw, final: ctx.sellerTeam ? soldGamePoints(play.raw, ctx.sellerTeam) : play.raw };
}

registerPlayEngine({ start: startPlay, step: stepPlay });
