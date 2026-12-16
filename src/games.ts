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
     4. The nine games: play state and one pure step function per move,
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
 *   02 to 05 games 1 to 4, 06 Ping Pong Roll (game 6), 07 Grab the Mic (game 9)
 *   08 scoreboard, sell offer, team swap
 *   09 winner podium
 * Games 5, 7 and 8 were added without new art: each borrows the scene (and its music) of an earlier game, chosen
 * so that no two games in a row share a room. GAME_SCENE is that mapping.
 * BACKDROPS is the whole mapping. Put a file at its path and the scene picks it up on the next load.
 * The longer names from docs/backdrop-list.md are accepted too, so files delivered under either name work.
 */
const scene = (n: number, long?: string): { file: string; alt: string } => ({ file: `assets/backdrops/backdrop-0${n}.webp`, alt: `assets/backdrops/backdrop-0${n}${long ? `-${long}` : ''}.webp` });
const SCENES = {
  opening: scene(1, 'opening-selection'),
  SANTA_SAYS: scene(2, 'santa-says'),
  RPS: scene(3, 'rps'),
  MATCH_THE_CUP: scene(4, 'match-the-cup'),
  SNIPER: scene(5, 'candy-cane-sniper'),
  // Scene 06, the snowy field with the glowing line. It has no long name: backdrop-06.webp is the file.
  PING_PONG: scene(6),
  GRAB_THE_MIC: scene(7, 'grab-the-mic'),
  scoreboard: scene(8, 'scoreboard'),
  finale: scene(9, 'final-winner'),
} as const;
export type BackdropKey = keyof typeof SCENES;
export const BACKDROPS = Object.fromEntries(Object.entries(SCENES).map(([k, v]) => [k, v.file])) as Record<BackdropKey, string>;

/** The room each game is played in. Three of the nine games reuse a room; none of them follows its twin. */
export const GAME_SCENE = {
  SANTA_SAYS: 'SANTA_SAYS',
  RPS: 'RPS',
  MATCH_THE_CUP: 'MATCH_THE_CUP',
  SNIPER: 'SNIPER',
  TIC_TAC_TOE: 'RPS',
  PING_PONG: 'PING_PONG',
  CUP_HANDS: 'MATCH_THE_CUP',
  WRAP: 'SANTA_SAYS',
  GRAB_THE_MIC: 'GRAB_THE_MIC',
} as const satisfies Record<GameType, BackdropKey>;
/** 1 to 9: the number in a scene's file name, which is also the number of its music track. */
export const sceneNumber = (key: BackdropKey): number => Number(/backdrop-0(\d)/.exec(SCENES[key].file)?.[1] ?? 1);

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
  ...GAME_SCENE,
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
  return { type, number, title, supplies, scoring, backdrop: BACKDROPS[GAME_SCENE[type]], cuePrefix: `GAME${number}` };
};

export const GAMES: Readonly<Record<GameType, GameDef>> = {
  SANTA_SAYS: def('SANTA_SAYS', 'Santa Says', ['an open floor, nothing else'], 'Team heats, then a final: winner 7, other 3'),
  RPS: def('RPS', 'Christmas Rock Paper Scissors', ['just your hands'], 'Champion 5, runner-up 3, semifinalists 1 each'),
  MATCH_THE_CUP: def('MATCH_THE_CUP', 'Match the Cup', ['eight boxes labeled A to H'], '2 points a pair, 2 bonus for most pairs, 5 each on a tie'),
  SNIPER: def('SNIPER', 'Candy Cane Sniper', ['mini candy canes', 'a bucket or stocking', 'tape for the throwing line'], '10 points split by team hit rate'),
  TIC_TAC_TOE: def('TIC_TAC_TOE', 'Team Tic Tac Toe', ['the taped 3 by 3 floor grid', '5 X and 5 O markers', '2 flip cups'], 'Most boards 7, other 3, level 5 each'),
  PING_PONG: def('PING_PONG', 'Ping Pong Roll', ['the table with its 3 taped zones', 'a ping pong ball'], '10 points split by average roll'),
  CUP_HANDS: def('CUP_HANDS', 'Cup Hands', ['4 cups', '2 bowls', "the host's pick of small items, like marshmallows"], '10 points split by items per player'),
  WRAP: def('WRAP', 'Wrap a Teammate', ['2 rolls of paper a team', '1 roll of tape a team', 'no scissors'], 'Host judges: 7 and 3, or 5 each'),
  GRAB_THE_MIC: def('GRAB_THE_MIC', 'Grab the Mic', ['one microphone'], '10 points split by words sung'),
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

/** A game with one winner: 7 to the winning team and 3 to the other, or 5 each when nobody won. */
export function winnerSplit(winner: TeamId | null): Split {
  return winner === null ? { A: 5, B: 5 } : winner === 'A' ? { A: 7, B: 3 } : { A: 3, B: 7 };
}

/**
 * Ten points in proportion to two team totals, after each total is divided by its team's headcount. The division
 * is done by cross-multiplying, so the weights stay whole numbers and equal averages are exactly equal. Level
 * averages, and nothing scored by anyone, are 5 each. A team with nobody playing is treated as scoring nothing.
 */
export function perPlayerSplit(totalA: number, playersA: number, totalB: number, playersB: number): Split {
  if (![totalA, playersA, totalB, playersB].every(whole)) throw new RangeError('totals and headcounts are whole numbers, zero or more');
  const [a, b] = largestRemainder(playersA ? totalA * Math.max(1, playersB) : 0, playersB ? totalB * Math.max(1, playersA) : 0, POOL_PER_GAME);
  return { A: a, B: b };
}

/** Game 1. Each team plays a heat down to one player; the two heat winners meet in a final. Winner's team 7, the other 3. */
export function santaSaysPoints(champion: TeamId | null): Split {
  return winnerSplit(champion);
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

/** Game 3. 2 points a pair. Once all four are found: 2 more to the team with the most pairs, or 1 each at two pairs apiece (5-5). */
export function matchTheCupPoints(pairsA: number, pairsB: number): Split {
  if (!whole(pairsA) || !whole(pairsB) || pairsA + pairsB > 4) throw new RangeError('there are four pairs');
  const out: Split = { A: pairsA * 2, B: pairsB * 2 };
  if (pairsA + pairsB === 4 && pairsA !== pairsB) out[pairsA > pairsB ? 'A' : 'B'] += 2;
  if (pairsA === 2 && pairsB === 2) out.A = out.B = 5;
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

/**
 * Game 5. Boards are played until everyone has flipped. More boards won is 7-3; level (including every board
 * drawn) is 5 each. Both teams take the same number of flips, so headcount does not come into it.
 */
export function ticTacToePoints(boardsA: number, boardsB: number): Split {
  if (!whole(boardsA) || !whole(boardsB)) throw new RangeError('boards won are whole numbers');
  return winnerSplit(boardsA === boardsB ? null : boardsA > boardsB ? 'A' : 'B');
}

/** Game 6. One roll each into a zone worth 0 to 3. Ten points in proportion to each team's average roll. */
export function pingPongPoints(pointsA: number, rollersA: number, pointsB: number, rollersB: number): Split {
  if (pointsA > rollersA * 3 || pointsB > rollersB * 3) throw new RangeError('a roll is worth 3 at most');
  return perPlayerSplit(pointsA, rollersA, pointsB, rollersB);
}

/** Game 7. Fifteen seconds each. Ten points in proportion to items in the bowl per player. */
export function cupHandsPoints(countA: number, playersA: number, countB: number, playersB: number): Split {
  return perPlayerSplit(countA, playersA, countB, playersB);
}

/** Game 8. The host judges the wrapping: the better one 7-3, too close to call 5 each. */
export function wrapPoints(winner: TeamId | null): Split {
  return winnerSplit(winner);
}

/**
 * Game 9. Every word sung in time counts one for the singer's team, a steal counts one for the thief's. Both teams
 * get the same number of turns, so the ten points are split by words alone. Level, or no word sung at all, is 5 each.
 */
export function micPoints(wordsA: number, wordsB: number): Split {
  if (!whole(wordsA) || !whole(wordsB)) throw new RangeError('words sung are whole numbers');
  const [a, b] = largestRemainder(wordsA, wordsB, POOL_PER_GAME);
  return { A: a, B: b };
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
export type DemoKind =
  | 'figA' | 'figB' | 'cup' | 'cane' | 'ornament' | 'box' | 'bucket' | 'mic' | 'fist' | 'antlers' | 'elf' | 'point' | 'tape' | 'ok' | 'no' | 'label' | 'card' | 'ring'
  // Added with games 6 to 9. All four are drawn in CSS or use an icon the page already had: no new art.
  | 'grid' | 'ball' | 'lane' | 'gift';
export interface Demo {
  els: Record<string, DemoKind>;
  frames: { cue: string; pose: string[] }[];
}
const boxes = (open: Record<number, 'cup' | 'cane' | 'ornament'> = {}, found: number[] = []): string[] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `x${i} ${11 + i * 11} 58 s0.8 t:${'ABCDEFGH'[i]}${open[i] ? ` open i:${open[i]}` : ''}${found.includes(i) ? ' gold' : ''}`);
/**
 * A tic-tac-toe grid shows its nine squares with one word, b: and nine letters, row by row:
 * x or o for a mark, a capital for a mark on the winning line, - for an empty square.
 */
/** The roll lane sits at 52,62 and is 70 wide: the three zones are centred on 61, 71 and 82. */
const ROLL = ['lane 52 62', 'z1 61 44 t:1', 'z2 71 44 t:2', 'z3 82 44 gold t:3'];
const LANE = ['tape 32 68', 'bucket 80 72 s1.6'];
export const DEMOS: Record<GameType, Demo> = {
  SANTA_SAYS: {
    els: { a: 'figA', a2: 'figA', a3: 'figA', b: 'figB', b2: 'figB', lab: 'label', lab2: 'label', ok: 'ok', no: 'no' },
    frames: [
      { cue: 'GAME1-SETUP-01', pose: ['a 30 60', 'a2 44 60', 'b 58 60', 'b2 72 60'] },
      { cue: 'GAME1-POS-01', pose: ['a 34 60 heads', 'a2 50 60 heads', 'a3 66 60 heads', 'b 90 62 s0.7 dim', 'b2 10 62 s0.7 dim', 'lab 50 13 gold t:Team_Santa’s_heat'] },
      { cue: 'GAME1-RULES-01', pose: ['a 34 60 nose', 'a2 50 60 nose', 'a3 66 60 nose', 'lab 50 13 t:Santa_says…_touch_your_nose', 'ok 80 30'] },
      { cue: 'GAME1-RULES-02', pose: ['a 34 60 heads', 'a2 50 60 reach', 'a3 66 60 heads', 'lab 50 13 trap t:Hands_in_the_air!', 'no 50 28'] },
      { cue: 'GAME1-RULES-03', pose: ['a 34 60 heads', 'a2 12 64 s0.7 dim', 'a3 88 64 s0.7 dim', 'lab 50 13 gold t:Last_one_standing_wins_the_heat', 'ok 34 28'] },
      { cue: 'GAME1-RULES-04', pose: ['a 36 60 heads', 'b 64 60 heads', 'lab 50 13 gold t:The_final', 'lab2 50 44 t:VS'] },
      { cue: 'GAME1-SCORE-01', pose: ['a 36 60 heads', 'b 64 60 dim', 'lab 50 14 gold s1.3 t:Winner_7,_other_team_3'] },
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
    els: { x0: 'box', x1: 'box', x2: 'box', x3: 'box', x4: 'box', x5: 'box', x6: 'box', x7: 'box', hand: 'point', lab: 'label', ok: 'ok', no: 'no' },
    frames: [
      { cue: 'GAME3-SETUP-01', pose: [...boxes()] },
      { cue: 'GAME3-RULES-01', pose: [...boxes({ 0: 'cane', 3: 'cane' }), 'hand 44 86', 'ok 28 27', 'lab 62 12 gold t:A_pair:_2_points'] },
      { cue: 'GAME3-RULES-02', pose: [...boxes({ 1: 'cup', 6: 'ornament' }), 'hand 77 86', 'no 50 27', 'lab 50 87 trap t:No_match:_they_close'] },
      { cue: 'GAME3-RULES-03', pose: [...boxes(), 'lab 50 12 t:Santa,_Grinch,_Santa,_Grinch…'] },
      { cue: 'GAME3-PEN-01', pose: [...boxes(), 'no 50 27', 'lab 50 87 trap t:No_peeking'] },
      { cue: 'GAME3-SCORE-01', pose: [...boxes({ 0: 'cane', 3: 'cane', 2: 'cup', 5: 'cup' }, [0, 3, 2, 5]), 'lab 50 87 gold t:2_a_pair,_+2_for_most_pairs'] },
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
  TIC_TAC_TOE: {
    els: { a: 'figA', b: 'figB', cup: 'cup', grid: 'grid', lab: 'label', ok: 'ok', no: 'no', ring: 'ring' },
    frames: [
      { cue: 'GAME5-SETUP-01', pose: ['grid 50 54 b:x---o----', 'lab 50 12 t:A_real_grid_on_the_floor:_Santa_X,_Grinch_O'] },
      { cue: 'GAME5-POS-01', pose: ['grid 50 54 b:---------', 'a 16 60', 'b 84 60', 'cup 26 50 s0.8'] },
      { cue: 'GAME5-RULES-01', pose: ['grid 50 54 b:---------', 'a 16 60 reach', 'b 84 60', 'cup 27 32 s0.8 r180', 'lab 50 12 t:One_flip._Land_it_upside_down'] },
      { cue: 'GAME5-RULES-02', pose: ['grid 50 54 b:----x----', 'a 16 60 reach', 'b 84 60', 'cup 28 54 s0.8 r180', 'ok 16 26', 'lab 50 12 gold t:Land_it,_place_your_mark'] },
      { cue: 'GAME5-RULES-03', pose: ['grid 50 54 b:----x----', 'a 16 60', 'b 84 60 reach', 'cup 73 46 s0.8 r90', 'no 84 26', 'lab 50 12 trap t:Miss:_no_mark,_turn_passes'] },
      { cue: 'GAME5-RULES-04', pose: ['grid 50 54 b:X-o-X-o-X', 'a 16 60', 'b 84 60 dim', 'lab 50 12 gold t:Three_in_a_row_wins_the_board'] },
      { cue: 'GAME5-RULES-05', pose: ['grid 50 54 b:xo-ox----', 'a 16 60', 'b 84 60', 'ring 28 30 t:4', 'lab 50 12 t:4_minutes_a_board._No_line:_a_draw'] },
      { cue: 'GAME5-SCORE-01', pose: ['grid 50 54 b:X-o-X-o-X', 'a 16 60', 'b 84 60', 'lab 50 12 gold s1.2 t:Most_boards_7,_other_team_3'] },
    ],
  },
  PING_PONG: {
    els: { a: 'figA', b: 'figB', lane: 'lane', ball: 'ball', z1: 'label', z2: 'label', z3: 'label', lab: 'label', ok: 'ok', no: 'no' },
    frames: [
      { cue: 'GAME6-SETUP-01', pose: [...ROLL] },
      { cue: 'GAME6-POS-01', pose: [...ROLL, 'a 9 56', 'ball 20 62', 'b 92 30 s0.6 dim'] },
      { cue: 'GAME6-RULES-01', pose: [...ROLL, 'a 9 56 reach', 'ball 71 62', 'ok 71 28', 'lab 34 13 gold t:Where_it_stops_is_the_score'] },
      { cue: 'GAME6-RULES-02', pose: [...ROLL, 'a 9 56 reach', 'ball 94 82', 'no 93 60', 'lab 40 13 trap t:Short_or_off_the_table:_zero'] },
      { cue: 'GAME6-PEN-01', pose: [...ROLL, 'a 9 56 reach', 'ball 34 40', 'no 34 22', 'lab 62 13 trap t:A_roll,_not_a_throw'] },
      { cue: 'GAME6-SCORE-01', pose: [...ROLL, 'a 9 56', 'b 92 30 s0.6', 'ball 82 62', 'lab 34 13 gold t:Team_average_splits_10'] },
    ],
  },
  CUP_HANDS: {
    els: { a: 'figA', b: 'figB', ca: 'cup', cb: 'cup', ba: 'bucket', bb: 'bucket', i1: 'ball', i2: 'ball', i3: 'ball', i4: 'ball', ring: 'ring', lab: 'label', no: 'no' },
    frames: [
      { cue: 'GAME7-SETUP-01', pose: ['ba 14 74 s1.3', 'bb 86 74 s1.3', 'i1 46 76', 'i2 52 72', 'i3 54 79', 'i4 48 81', 'lab 50 13 t:Host_picks_the_items,_e.g._marshmallows'] },
      { cue: 'GAME7-POS-01', pose: ['ba 14 74 s1.3', 'bb 86 74 s1.3', 'i1 46 76', 'i2 52 72', 'i3 54 79', 'i4 48 81', 'a 32 58', 'b 68 58', 'ca 40 62 s0.7 r180', 'cb 60 62 s0.7 r180', 'lab 50 13 t:A_cup_over_each_hand'] },
      { cue: 'GAME7-RULES-01', pose: ['ba 14 74 s1.3', 'bb 86 74 s1.3', 'i1 16 62', 'i2 84 62', 'i3 54 79', 'i4 48 81', 'a 30 58 reach', 'b 70 58 reach', 'ca 22 58 s0.7 r180', 'cb 78 58 s0.7 r180', 'ring 50 34 t:15'] },
      { cue: 'GAME7-RULES-02', pose: ['ba 14 74 s1.3', 'bb 86 74 s1.3', 'i1 16 62', 'i2 84 62', 'i3 54 79', 'i4 48 81', 'a 32 58 dim', 'b 68 58 dim', 'lab 50 13 gold t:Time:_cups_off,_the_host_counts'] },
      { cue: 'GAME7-PEN-01', pose: ['ba 14 74 s1.3', 'bb 86 74 s1.3', 'i1 16 62', 'i2 84 62', 'i3 30 86', 'i4 48 81', 'a 32 58', 'b 68 58', 'no 30 70', 'lab 50 13 trap t:Dropped_stays_dropped'] },
      { cue: 'GAME7-SCORE-01', pose: ['ba 26 68 s1.6', 'bb 74 68 s1.6', 'i1 26 52', 'i2 74 52', 'lab 50 13 gold t:Items_per_player_split_10'] },
    ],
  },
  WRAP: {
    els: { a: 'figA', a2: 'figA', a3: 'figA', b: 'figB', b2: 'figB', b3: 'figB', ga: 'gift', gb: 'gift', lab: 'label', no: 'no', ok: 'ok' },
    frames: [
      { cue: 'GAME8-SETUP-01', pose: ['ga 30 74', 'gb 70 74', 'lab 50 13 t:Paper_and_tape_for_each_team'] },
      { cue: 'GAME8-POS-01', pose: ['a 26 58', 'b 74 58', 'a2 10 62 s0.8', 'a3 40 62 s0.8', 'b2 60 62 s0.8', 'b3 90 62 s0.8', 'lab 50 13 gold t:One_teammate_is_the_gift'] },
      { cue: 'GAME8-RULES-01', pose: ['a 26 58', 'b 74 58', 'a2 14 62 s0.8 reach', 'a3 38 62 s0.8', 'b2 62 62 s0.8', 'b3 86 62 s0.8 reach', 'ga 26 70 s1.3', 'gb 74 70 s1.3', 'lab 50 13 gold t:2:00._The_whole_team_wraps'] },
      { cue: 'GAME8-SAFE-01', pose: ['a 24 56 s1.3', 'ga 24 80 s1.1', 'no 37 22', 'lab 67 38 trap s1.1 t:Face_and_neck:_never_covered'] },
      { cue: 'GAME8-SAFE-02', pose: ['a 24 56 s1.3', 'ga 24 80 s1.1', 'no 37 62', 'lab 67 38 trap s1.1 t:Tape_on_paper._Never_skin_or_hair'] },
      { cue: 'GAME8-RULES-02', pose: ['a 26 58', 'b 74 58', 'ga 26 70 s1.3', 'gb 74 70 s1.3', 'a2 8 62 s0.8', 'b3 92 62 s0.8', 'lab 50 13 t:Hands_off._The_host_judges', 'ok 26 30'] },
      { cue: 'GAME8-SCORE-01', pose: ['a 26 58', 'b 74 58 dim', 'ga 26 70 s1.3', 'gb 74 70 s1.3', 'lab 50 14 gold s1.2 t:Winner_7,_other_team_3,_tie_5_each'] },
    ],
  },
  GRAB_THE_MIC: {
    els: { a: 'figA', b: 'figB', mic: 'mic', card: 'card', lab: 'label', ok: 'ok', no: 'no', ring: 'ring' },
    frames: [
      { cue: 'GAME9-SETUP-01', pose: ['mic 50 72 s1.6', 'card 50 18 t:?'] },
      { cue: 'GAME9-POS-01', pose: ['mic 41 66 s1.6', 'a 30 59 reach', 'b 80 62 s0.8 dim', 'card 50 18 t:?', 'lab 22 13 gold t:The_app_picks_the_singer'] },
      { cue: 'GAME9-RULES-01', pose: ['mic 41 66 s1.6', 'a 30 59 reach', 'b 80 62 s0.8 dim', 'card 50 18 open t:LOVE', 'ok 18 30'] },
      { cue: 'GAME9-RULES-02', pose: ['mic 41 66 s1.6', 'a 30 59 reach', 'b 80 62 s0.8 dim', 'card 50 18 open t:LOVE', 'ring 60 60 t:5', 'lab 80 13 t:4_words_in_5_seconds'] },
      { cue: 'GAME9-RULES-03', pose: ['mic 41 66 s1.6', 'a 30 59 reach', 'b 80 62 s0.8 dim', 'card 50 18 open t:LOVE', 'lab 80 13 trap t:No_song_twice_tonight'] },
      { cue: 'GAME9-PEN-01', pose: ['mic 59 66 s1.6', 'a 22 59 dim', 'b 70 59 reach', 'card 50 18 open t:LOVE', 'no 11 40', 'ring 86 60 t:5', 'lab 24 13 trap t:Miss:_the_other_team_can_steal'] },
      { cue: 'GAME9-RULES-04', pose: ['mic 50 72 s1.6', 'a 22 61', 'b 78 61', 'card 50 18 t:?', 'lab 50 44 t:Same_turns_for_both_teams'] },
      { cue: 'GAME9-SCORE-01', pose: ['mic 50 72 s1.6', 'a 22 61', 'b 78 61', 'card 50 18 open gold t:10', 'lab 50 44 gold t:Words_sung_split_the_10'] },
    ],
  },
};

/* ==========================================================================
   4. The nine games. Pure play logic, no DOM, no clock. Games 5 to 8 are played for real in the room: for
      those the logic is turn order, a stage for the clock, and the result the host enters.

   Each game is a small state value (PlayState) and one function:
       stepPlay(play, input, ctx) -> the next state, the points and MVP credit
                                     that step earned, and what happened (for
                                     the announcer), or a refusal.
   The reducer in state.ts stores the state on the round, pays the points
   through the ledger and keeps the previous state for Undo. Nothing here can
   write a score by itself.

   Points. `raw` is what the game is worth by its normal rules so far; `paid`
   is what has already been handed to the ledger. A normal game pays as it
   goes where the rules do (2 a pair, the bracket places). A SOLD game pays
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

/** The command pool from the rules. Index 0 (hands on heads) opens every heat. */
export const SANTA_COMMANDS: readonly string[] = ['hands on heads', 'hands on knees', 'touch your nose', 'touch your shoulders', 'hands in the air', 'touch the floor', 'spin around', 'clap twice', 'point at Santa', 'freeze'];

export type SantaStage = 'HEAT_A' | 'HEAT_B' | 'FINAL';
/**
 * Game 1 in three stages: Team Santa's heat, Team Grinch's heat, then the two heat winners in a final.
 * In a heat only that team stands. The app calls the commands and the host taps whoever is out, until one is left.
 */
export interface SantaPlay extends PlayBase {
  kind: 'SANTA';
  stage: SantaStage;
  /** Still standing in this stage, in lineup order. */
  alive: string[];
  /** Tapped out in this stage, first out first. */
  out: string[];
  /** Each team's heat winner, once its heat is decided. */
  winners: Record<TeamId, string | null>;
  champion: string | null;
}

export interface SantaCommand {
  /** Index into SANTA_COMMANDS. */
  command: number;
  /** False is a trap: Santa did not say it. */
  says: boolean;
  /** Silence before this command. It shrinks as a stage goes on, so nobody survives forever. */
  gapMs: number;
}
export const SANTA_BURST = 6;

/**
 * One burst of commands. A pure function of (seed, stage, how many are out, burst number), so a refresh or a
 * replay of the narration shows the same commands and nothing needs storing. No command twice running, about one
 * in three is a trap, and the very first command of a stage is always a true "hands on heads".
 */
export function santaSequence(seed: number, stage: SantaStage, outCount: number, burst: number): SantaCommand[] {
  const stageNo = stage === 'HEAT_A' ? 1 : stage === 'HEAT_B' ? 2 : 3;
  const rng = mulberry32((seed ^ Math.imul(stageNo, 0x9e3779b1) ^ Math.imul(outCount + 1, 0x85ebca6b) ^ Math.imul(burst + 1, 0xc2b2ae35)) >>> 0);
  const pace = Math.max(450, 1400 - 190 * (burst + outCount));
  const out: SantaCommand[] = [];
  let last = -1;
  for (let i = 0; i < SANTA_BURST; i++) {
    if (i === 0 && burst === 0 && outCount === 0) {
      out.push({ command: 0, says: true, gapMs: 0 });
      last = 0;
      continue;
    }
    let c = Math.floor(rng() * SANTA_COMMANDS.length);
    if (c === last) c = (c + 1) % SANTA_COMMANDS.length;
    last = c;
    out.push({ command: c, says: rng() < 0.64, gapMs: pace + Math.floor(rng() * 500) });
  }
  // A burst of nothing but true commands catches nobody: the last one becomes a trap.
  if (out.every((c) => c.says)) out[out.length - 1]!.says = false;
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

export type CupItem = 'CANE' | 'ORNAMENT' | 'CUP' | 'GIFT';
export const CUP_LETTERS = 'ABCDEFGH';
export interface CupPlay extends PlayBase {
  kind: 'CUP';
  /** What boxes A to H hide. THE SECRET: only ever read for a box that is open or found. */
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

/**
 * Grab the Mic: twenty words, shuffled once a night. Every one is a word most people can find in a song they
 * know. A game uses at most sixteen, so sudden death always has a word nobody has seen.
 */
export const MIC_BANK: readonly string[] = ['love', 'night', 'heart', 'baby', 'dance', 'fire', 'dream', 'rain', 'star', 'home', 'light', 'world', 'girl', 'boy', 'time', 'eyes', 'snow', 'christmas', 'money', 'tonight'];
/** Only if all twenty have somehow been used: words for one more sudden death. */
const MIC_RESERVE: readonly string[] = ['forever', 'midnight', 'angel', 'summer', 'crazy', 'kiss'];
/**
 * Turns each team gets. Every player sings at least once: a team of five or more goes round once, a smaller
 * team goes round twice. Both teams get the same number of turns whatever their sizes, so a shorter team simply
 * comes back round to its first singers.
 */
export const micTurnsPerTeam = (largestTeam: number): number => (largestTeam >= 5 ? largestTeam : largestTeam * 2);

export interface MicPlay extends PlayBase {
  kind: 'MIC';
  /** The twenty words in tonight's order. Turn i sings bank[i]. */
  bank: string[];
  /** Who sings each turn, chosen by the app: teams alternate, each going round its own shuffled order. */
  order: string[];
  turn: number;
  stage: 'READY' | 'SING' | 'STEAL';
  /** Words that counted for each team: its own singers' and its steals. */
  words: Split;
  /** How each finished turn went: the singer scored, the other team stole it, or nobody did. */
  log: ('OWN' | 'STEAL' | 'NONE')[];
}
/** Every word that has been face up tonight. */
export const micUsed = (play: MicPlay): string[] => play.bank.slice(0, Math.min(play.order.length, play.turn + (play.stage === 'READY' ? 0 : 1)));

/** Team Santa plays X, Team Grinch plays O, on the real grid. The app only uses the letters in its prompts. */
export const TTT_MARK: Readonly<Record<TeamId, 'X' | 'O'>> = { A: 'X', B: 'O' };
/** Each board of Team Tic Tac Toe has four minutes on the app's clock. */
export const TTT_BOARD_MS = 240_000;
/**
 * Team Tic Tac Toe is played on a real grid in the room. The app does not see the board: it names whose flip it
 * is, keeps the board's clock, and takes the host's word for who won it.
 */
export interface TttPlay extends PlayBase {
  kind: 'TTT';
  /** Each team's flipping order. A team goes round its own list, so both teams take the same number of flips. */
  order: Record<TeamId, string[]>;
  /** Turns each team has finished tonight: the index into its order. */
  taken: Split;
  turn: TeamId;
  /** READY: the grid is clear and the clock has not started. FLIP: turns are being taken. BOARD_END: the host has called this board. */
  stage: 'READY' | 'FLIP' | 'BOARD_END';
  /** Boards finished so far. */
  boardNo: number;
  starter: TeamId;
  boards: Split;
  draws: number;
  /** Everyone who has had a flip. The game ends with the first board called after that is everybody. */
  flipped: string[];
  /** How the last board ended, for the table. */
  last: TeamId | 'DRAW' | null;
}
/** Whose flip it is. */
export const tttFlipper = (play: TttPlay): string | null => {
  const o = play.order[play.turn];
  return o.length ? o[play.taken[play.turn] % o.length]! : null;
};
/** Players who have not flipped yet. */
export const tttWaiting = (play: TttPlay): string[] => [...play.order.A, ...play.order.B].filter((id) => !play.flipped.includes(id));

export const PONG_MAX_ZONE = 3;
export interface PongPlay extends PlayBase {
  kind: 'PONG';
  order: string[];
  cur: number;
  /** The zone each roll stopped in: 0 (off the table, or short of the tape) to 3. */
  rolls: Record<string, number>;
}
export const pongTally = (play: PongPlay, ctx: PlayCtx, t: TeamId): { points: number; rollers: number; rolled: number } => {
  const ids = play.order.filter((id) => seatOf(ctx, id)?.teamId === t);
  const done = ids.filter((id) => play.rolls[id] !== undefined);
  return { points: done.reduce((sum, id) => sum + play.rolls[id]!, 0), rollers: ids.length, rolled: done.length };
};

export const HANDS_LEG_MS = 15_000;
/** The most one player can be credited with for one fifteen-second turn. */
export const HANDS_MAX_COUNT = 99;
export interface HandsPlay extends PlayBase {
  kind: 'HANDS';
  /** Each team's relay order. Leg k is the k-th player of each team, side by side at their own bowls. */
  order: Record<TeamId, string[]>;
  leg: number;
  /** READY: the next pair is at the table. RUN: their fifteen seconds are on. COUNT: time is up, the host enters what each of them carried. */
  stage: 'READY' | 'RUN' | 'COUNT';
  /** Each team's running tally. The app adds it up from the counts the host enters after every leg. */
  counts: Split;
  /** What each player carried in their own turn, by player id. */
  got: Record<string, number>;
}
export const handsLegs = (play: HandsPlay): number => Math.max(play.order.A.length, play.order.B.length);

export const WRAP_MS = 120_000;
export interface WrapPlay extends PlayBase {
  kind: 'WRAP';
  /** The teammate each team wraps. */
  model: Record<TeamId, string | null>;
  /** PICK: choosing who gets wrapped. RUN: the two minutes are on. JUDGE: hands off, the host decides. */
  stage: 'PICK' | 'RUN' | 'JUDGE';
  winner: TeamId | 'TIE' | null;
}

export type PlayState = SantaPlay | RpsPlay | CupPlay | SniperPlay | TttPlay | PongPlay | HandsPlay | WrapPlay | MicPlay;

export type PlayInput =
  | { t: 'SANTA_OUT'; playerId: string }
  | { t: 'SANTA_WALKOVER' }
  | { t: 'RPS_THROW'; win: 'a' | 'b' | 'tie' }
  | { t: 'CUP_ORDER'; first: boolean }
  | { t: 'CUP_PICK'; box: number }
  | { t: 'CUP_RESOLVE' }
  | { t: 'CUP_CREDIT'; playerId: string | null }
  | { t: 'SNIPER_THROW'; r: 'HIT' | 'MISS' | 'FAULT' }
  | { t: 'TTT_START' }
  | { t: 'TTT_TURN' }
  | { t: 'TTT_BOARD'; winner: TeamId | 'DRAW' }
  | { t: 'TTT_NEXT' }
  | { t: 'PONG_ROLL'; zone: number }
  | { t: 'HANDS_GO' }
  | { t: 'HANDS_TIME' }
  | { t: 'HANDS_COUNT'; a: number; b: number }
  | { t: 'WRAP_MODEL'; playerId: string }
  | { t: 'WRAP_GO' }
  | { t: 'WRAP_TIME' }
  | { t: 'WRAP_VERDICT'; winner: TeamId | 'TIE' }
  | { t: 'MIC_REVEAL' }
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

/** A team's players in a shuffled order. */
const shuffledTeam = (ctx: PlayCtx, t: TeamId, rng: () => number): string[] => shuffle(teamSeats(ctx, t), rng).map((x) => x.id);
/** The team that is behind goes first; level, the seed decides. */
const leadTeam = (ctx: PlayCtx, rng: () => number): TeamId => (ctx.trailing === 'TIED' ? (rng() < 0.5 ? 'A' : 'B') : ctx.trailing);

/**
 * Santa Says moves on by itself whenever a stage is down to one player: the heat winner is recorded, the next
 * heat (or the final) is set, and when the final is down to one the game is over.
 */
function santaAdvance(play: SantaPlay, ctx: PlayCtx, events: PlayEvent[], credits: Credit[]): void {
  for (;;) {
    if (play.alive.length > 1) return;
    if (play.stage === 'FINAL') {
      const champion = play.alive[0] ?? null;
      const team = champion ? (seatOf(ctx, champion)?.teamId ?? null) : null;
      play.champion = champion;
      play.raw = santaSaysPoints(team);
      play.done = true;
      if (champion && play.out.length) credits.push({ playerId: champion, points: 2, reasonCode: 'SANTA_CHAMPION' });
      events.push({ e: 'SANTA_DONE', playerId: champion, teamId: team });
      return;
    }
    const t: TeamId = play.stage === 'HEAT_A' ? 'A' : 'B';
    const winner = play.alive[0] ?? null;
    play.winners[t] = winner;
    if (winner) {
      if (play.out.length) credits.push({ playerId: winner, points: 1, reasonCode: 'SANTA_HEAT' });
      events.push({ e: 'SANTA_HEAT_WON', playerId: winner, teamId: t, walkover: play.out.length === 0 });
    }
    play.out = [];
    if (t === 'A') {
      play.stage = 'HEAT_B';
      play.alive = teamSeats(ctx, 'B').map((x) => x.id);
      events.push({ e: 'SANTA_HEAT', teamId: 'B', count: play.alive.length });
    } else {
      play.stage = 'FINAL';
      play.alive = [play.winners.A, play.winners.B].filter((x): x is string => x !== null);
      events.push({ e: 'SANTA_FINAL', a: play.winners.A, b: play.winners.B });
    }
  }
}

export function startPlay(type: GameType, seed: number, ctx: PlayCtx): PlayState {
  const rng = mulberry32(seed);
  switch (type) {
    case 'SANTA_SAYS':
      return { ...base(seed), kind: 'SANTA', stage: 'HEAT_A', alive: teamSeats(ctx, 'A').map((x) => x.id), out: [], winners: { A: null, B: null }, champion: null };
    case 'RPS':
      return { ...base(seed), kind: 'RPS', rounds: rpsBracket(ctx, rng), champion: null, runnerUp: null };
    case 'MATCH_THE_CUP': {
      const chooser: TeamId = ctx.trailing === 'TIED' ? (rng() < 0.5 ? 'A' : 'B') : ctx.trailing;
      return { ...base(seed), kind: 'CUP', secret: shuffle<CupItem>(['CANE', 'CANE', 'ORNAMENT', 'ORNAMENT', 'CUP', 'CUP', 'GIFT', 'GIFT'], rng), chooser, turn: null, picks: [], owner: [null, null, null, null, null, null, null, null], pairs: { A: 0, B: 0 }, crediting: null, turns: 0 };
    }
    case 'SNIPER': {
      const order = alternating(ctx, rng, true);
      return { ...base(seed), kind: 'SNIPER', order, cur: 0, throws: Object.fromEntries(order.map((id) => [id, []])), faulted: [] };
    }
    case 'TIC_TAC_TOE': {
      const order = { A: shuffledTeam(ctx, 'A', rng), B: shuffledTeam(ctx, 'B', rng) };
      const lead = leadTeam(ctx, rng);
      const starter: TeamId = order[lead].length ? lead : otherTeam(lead);
      return { ...base(seed), kind: 'TTT', order, taken: { A: 0, B: 0 }, turn: starter, stage: 'READY', boardNo: 0, starter, boards: { A: 0, B: 0 }, draws: 0, flipped: [], last: null };
    }
    case 'PING_PONG':
      return { ...base(seed), kind: 'PONG', order: alternating(ctx, rng, false), cur: 0, rolls: {} };
    case 'CUP_HANDS':
      return { ...base(seed), kind: 'HANDS', order: { A: shuffledTeam(ctx, 'A', rng), B: shuffledTeam(ctx, 'B', rng) }, leg: 0, stage: 'READY', counts: { A: 0, B: 0 }, got: {} };
    case 'WRAP':
      return { ...base(seed), kind: 'WRAP', model: { A: null, B: null }, stage: 'PICK', winner: null };
    case 'GRAB_THE_MIC': {
      const teams = { A: shuffledTeam(ctx, 'A', rng), B: shuffledTeam(ctx, 'B', rng) };
      const lead = leadTeam(ctx, rng);
      const turns = micTurnsPerTeam(Math.max(teams.A.length, teams.B.length));
      const order: string[] = [];
      for (let i = 0; i < turns; i++) for (const t of [lead, otherTeam(lead)]) if (teams[t].length) order.push(teams[t][i % teams[t].length]!);
      return { ...base(seed), kind: 'MIC', bank: shuffle(MIC_BANK, rng), order, turn: 0, stage: 'READY', words: { A: 0, B: 0 }, log: [] };
    }
  }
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
    reason = 'SANTA_SAYS';
    if (input.t === 'SANTA_OUT') {
      if (!play.alive.includes(input.playerId)) return refuse('NOT_STANDING', 'That contestant is not standing in this heat.', 'Tap someone who is still in.');
      if (play.alive.length < 2) return wrong();
      play.alive = play.alive.filter((id) => id !== input.playerId);
      play.out.push(input.playerId);
      events.push({ e: 'SANTA_OUT', playerId: input.playerId, left: play.alive.length });
      santaAdvance(play, ctx, events, credits);
    } else if (input.t === 'SANTA_WALKOVER') {
      // A heat with one player in it (or none) has nobody to knock out: the host waves it through.
      if (play.alive.length > 1) return wrong();
      santaAdvance(play, ctx, events, credits);
    } else return wrong();
    scorer = play.champion;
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
      if (!Number.isInteger(input.box) || input.box < 0 || input.box >= play.owner.length) return refuse('NO_BOX', 'There are eight boxes, A to H.', 'Tap one of them.');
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
        play.raw[team] += 2;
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
      if (found >= play.owner.length / 2) {
        play.done = true;
        play.raw = matchTheCupPoints(play.pairs.A, play.pairs.B);
        events.push({ e: 'CUP_DONE', bonus: play.pairs.A === play.pairs.B ? null : play.pairs.A > play.pairs.B ? 'A' : 'B' });
      } else {
        if (found === play.owner.length / 2 - 1) events.push({ e: 'CUP_ONE_LEFT' });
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
  } else if (play.kind === 'TTT') {
    reason = 'TTT_BOARDS';
    const flipper = tttFlipper(play);
    const turnDone = (): void => {
      if (flipper && !play.flipped.includes(flipper)) play.flipped.push(flipper);
      play.taken[play.turn] += 1;
      if (play.order[otherTeam(play.turn)].length) play.turn = otherTeam(play.turn);
    };
    if (input.t === 'TTT_START') {
      if (play.stage !== 'READY') return wrong();
      play.stage = 'FLIP';
      events.push({ e: 'TTT_START', board: play.boardNo + 1 });
      events.push({ e: 'TTT_TURN', playerId: flipper });
    } else if (input.t === 'TTT_TURN') {
      // The flipper has had their go. Landed or not is the room's business: the app only moves the relay on.
      if (play.stage !== 'FLIP' || !flipper) return wrong();
      turnDone();
      events.push({ e: 'TTT_FLIPPED', playerId: flipper });
      events.push({ e: 'TTT_TURN', playerId: tttFlipper(play) });
    } else if (input.t === 'TTT_BOARD') {
      if (play.stage !== 'FLIP') return wrong();
      const winner = input.winner === 'DRAW' ? null : input.winner;
      // A board won by the team whose flip it is was won by that flip: it counts as taken, and earns the credit.
      if (winner !== null && winner === play.turn && flipper) {
        credits.push({ playerId: flipper, points: 2, reasonCode: 'TTT_LINE' });
        scorer = flipper;
        turnDone();
      }
      if (winner) play.boards[winner] += 1;
      else play.draws += 1;
      play.last = input.winner;
      play.boardNo += 1;
      play.stage = 'BOARD_END';
      events.push({ e: 'TTT_BOARD', winner, playerId: scorer });
      const waiting = tttWaiting(play).length;
      if (waiting === 0) {
        play.done = true;
        play.raw = ticTacToePoints(play.boards.A, play.boards.B);
        events.push({ e: 'TTT_DONE', a: play.boards.A, b: play.boards.B, level: play.boards.A === play.boards.B });
      } else events.push({ e: 'TTT_MORE', waiting });
    } else if (input.t === 'TTT_NEXT') {
      if (play.stage !== 'BOARD_END') return wrong();
      // The team that has had fewer flips starts the new board; level, the start changes hands. Either way no team
      // is ever more than one flip ahead of the other.
      const next: TeamId = play.taken.A === play.taken.B ? otherTeam(play.starter) : play.taken.A < play.taken.B ? 'A' : 'B';
      play.starter = play.order[next].length ? next : otherTeam(next);
      play.turn = play.starter;
      play.stage = 'FLIP';
      events.push({ e: 'TTT_START', board: play.boardNo + 1 });
      events.push({ e: 'TTT_TURN', playerId: tttFlipper(play) });
    } else return wrong();
  } else if (play.kind === 'PONG') {
    reason = 'PONG_ROLLS';
    if (input.t !== 'PONG_ROLL') return wrong();
    const id = play.order[play.cur];
    if (!id) return wrong();
    if (!Number.isInteger(input.zone) || input.zone < 0 || input.zone > PONG_MAX_ZONE) return refuse('NO_SUCH_ZONE', 'A roll scores 0, 1, 2 or 3.', 'Tap the zone the ball stopped in.');
    play.rolls[id] = input.zone;
    play.cur += 1;
    if (input.zone >= 2) credits.push({ playerId: id, points: input.zone - 1, reasonCode: input.zone === PONG_MAX_ZONE ? 'PONG_BULLSEYE' : 'PONG_ZONE' });
    events.push({ e: 'PONG_ROLLED', playerId: id, zone: input.zone });
    if (play.cur >= play.order.length) {
      const a = pongTally(play, ctx, 'A');
      const b = pongTally(play, ctx, 'B');
      play.done = true;
      play.raw = pingPongPoints(a.points, a.rollers, b.points, b.rollers);
      events.push({ e: 'PONG_DONE', a: a.points, b: b.points, none: a.points + b.points === 0, level: play.raw.A === play.raw.B });
    } else events.push({ e: 'PONG_TURN', playerId: play.order[play.cur]! });
  } else if (play.kind === 'HANDS') {
    reason = 'HANDS_BOWLS';
    if (input.t === 'HANDS_GO') {
      if (play.stage !== 'READY') return wrong();
      play.stage = 'RUN';
      events.push({ e: 'HANDS_GO', leg: play.leg, a: play.order.A[play.leg] ?? null, b: play.order.B[play.leg] ?? null });
    } else if (input.t === 'HANDS_TIME') {
      if (play.stage !== 'RUN') return wrong();
      play.stage = 'COUNT';
      events.push({ e: 'HANDS_TIME', leg: play.leg, a: play.order.A[play.leg] ?? null, b: play.order.B[play.leg] ?? null });
    } else if (input.t === 'HANDS_COUNT') {
      // The count for the leg just run: what the Team Santa player carried, and what the Team Grinch player carried.
      if (play.stage !== 'COUNT') return wrong();
      const a = play.order.A[play.leg] ?? null;
      const b = play.order.B[play.leg] ?? null;
      if (![input.a, input.b].every((x) => Number.isInteger(x) && x >= 0 && x <= HANDS_MAX_COUNT))
        return refuse('BAD_COUNT', `A count is a whole number of items, 0 to ${HANDS_MAX_COUNT}.`, 'Count again and enter it.');
      if ((a === null && input.a !== 0) || (b === null && input.b !== 0))
        return refuse('BAD_COUNT', 'Nobody from that team carried in this leg.', 'Leave that count at zero.');
      if (a) play.got[a] = input.a;
      if (b) play.got[b] = input.b;
      play.counts = { A: play.counts.A + input.a, B: play.counts.B + input.b };
      events.push({ e: 'HANDS_LEG', leg: play.leg, a: input.a, b: input.b, playerA: a, playerB: b, totalA: play.counts.A, totalB: play.counts.B });
      play.leg += 1;
      if (play.leg >= handsLegs(play)) {
        play.done = true;
        play.raw = cupHandsPoints(play.counts.A, play.order.A.length, play.counts.B, play.order.B.length);
        // MVP: the best single turn of the game. A shared best is shared.
        const best = Math.max(0, ...Object.values(play.got));
        if (best > 0) for (const [id, n] of Object.entries(play.got)) if (n === best) credits.push({ playerId: id, points: 2, reasonCode: 'HANDS_TOP' });
        events.push({ e: 'HANDS_DONE', a: play.counts.A, b: play.counts.B, best, none: play.counts.A + play.counts.B === 0, level: play.raw.A === play.raw.B });
      } else {
        play.stage = 'READY';
        events.push({ e: 'HANDS_NEXT', leg: play.leg, a: play.order.A[play.leg] ?? null, b: play.order.B[play.leg] ?? null });
      }
    } else return wrong();
  } else if (play.kind === 'WRAP') {
    reason = 'WRAP_VERDICT';
    if (input.t === 'WRAP_MODEL') {
      const seat = seatOf(ctx, input.playerId);
      if (play.stage !== 'PICK') return wrong();
      if (!seat) return refuse('NOT_PLAYING', 'That contestant is not playing this game.', 'Tap a contestant who is.');
      play.model[seat.teamId] = seat.id;
      events.push({ e: 'WRAP_MODEL', playerId: seat.id, teamId: seat.teamId });
    } else if (input.t === 'WRAP_GO') {
      if (play.stage !== 'PICK') return wrong();
      const missing = (['A', 'B'] as const).find((t) => teamSeats(ctx, t).length > 0 && play.model[t] === null);
      if (missing) return refuse('NO_MODEL', 'Each team needs someone to wrap.', 'Tap the teammate who is being wrapped.');
      play.stage = 'RUN';
      events.push({ e: 'WRAP_GO' });
    } else if (input.t === 'WRAP_TIME') {
      if (play.stage !== 'RUN') return wrong();
      play.stage = 'JUDGE';
      events.push({ e: 'WRAP_TIME' });
    } else if (input.t === 'WRAP_VERDICT') {
      if (play.stage !== 'JUDGE') return wrong();
      play.winner = input.winner;
      play.done = true;
      play.raw = wrapPoints(input.winner === 'TIE' ? null : input.winner);
      for (const t of ['A', 'B'] as const) {
        const model = play.model[t];
        if (model && (input.winner === 'TIE' || input.winner === t)) credits.push({ playerId: model, points: input.winner === 'TIE' ? 1 : 2, reasonCode: input.winner === 'TIE' ? 'WRAP_TIE' : 'WRAP_WIN' });
      }
      scorer = input.winner === 'TIE' ? null : play.model[input.winner];
      events.push({ e: 'WRAP_DONE', winner: input.winner });
    } else return wrong();
  } else {
    reason = 'MIC_WORDS';
    const singer = play.order[play.turn];
    const team = singer ? seatOf(ctx, singer)?.teamId : undefined;
    if (!singer || !team) return wrong();
    const next = (how: 'OWN' | 'STEAL' | 'NONE'): void => {
      play.log.push(how);
      play.turn += 1;
      play.stage = 'READY';
      if (play.turn >= play.order.length) {
        play.done = true;
        play.raw = micPoints(play.words.A, play.words.B);
        events.push({ e: 'MIC_DONE', a: play.words.A, b: play.words.B, none: play.words.A + play.words.B === 0, level: play.words.A === play.words.B });
      } else events.push({ e: 'MIC_NEXT', turn: play.turn, playerId: play.order[play.turn]! });
    };
    if (input.t === 'MIC_REVEAL') {
      if (play.stage !== 'READY') return wrong();
      play.stage = 'SING';
      events.push({ e: 'MIC_LIVE', playerId: singer, word: play.bank[play.turn] ?? '' });
    } else if (input.t === 'MIC_VERDICT') {
      if (play.stage !== 'SING') return wrong();
      if (input.v === 'CORRECT') {
        play.words[team] += 1;
        credits.push({ playerId: singer, points: 1, reasonCode: 'MIC_WORD' });
        events.push({ e: 'MIC_CORRECT', playerId: singer, teamId: team });
        next('OWN');
      } else {
        events.push({ e: 'MIC_WRONG', playerId: singer, slow: input.v === 'SLOW' });
        // The other team gets one steal, if there is anyone on it to take it.
        if (teamSeats(ctx, otherTeam(team)).length) play.stage = 'STEAL';
        else next('NONE');
      }
    } else if (input.t === 'MIC_STEAL') {
      if (play.stage !== 'STEAL') return wrong();
      if (input.ok) {
        const thief = input.playerId ? seatOf(ctx, input.playerId) : undefined;
        if (input.playerId && (!thief || thief.teamId === team)) return refuse('WRONG_TEAM', 'Only the other team can steal.', 'Tap the singer who stole it.');
        play.words[otherTeam(team)] += 1;
        if (thief) credits.push({ playerId: thief.id, points: 1, reasonCode: 'MIC_STEAL' });
        events.push({ e: 'MIC_STOLEN', playerId: thief?.id ?? null, teamId: otherTeam(team) });
        next('STEAL');
      } else {
        events.push({ e: 'MIC_NO_STEAL' });
        next('NONE');
      }
    } else return wrong();
  }
  const awards = settle(play, ctx, reason, scorer);
  return { ok: true, play, awards, credits, events };
}

/** The sudden-death word: one from the bank that nobody has seen tonight. */
export function tiebreakWord(seed: number, used: readonly string[]): string {
  const rng = mulberry32(seed >>> 0);
  const left = MIC_BANK.filter((w) => !used.includes(w));
  const from = left.length ? left : MIC_RESERVE.filter((w) => !used.includes(w));
  return from[Math.floor(rng() * from.length)] ?? 'encore';
}

/** How the game stands by its normal rules, and what the ledger will end up holding for it. */
export function playSplit(play: PlayState, ctx: PlayCtx): { raw: Split; final: Split } {
  return { raw: play.raw, final: ctx.sellerTeam ? soldGamePoints(play.raw, ctx.sellerTeam) : play.raw };
}

registerPlayEngine({ start: startPlay, step: stepPlay });
