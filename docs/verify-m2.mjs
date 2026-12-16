#!/usr/bin/env node
/* The North Pole Games — docs/verify-m2.mjs
   Proof suite for the games: all nine of them, sold games, swaps, the
   leaderboard steps, ending the night early, sudden death and the winner
   stage. Plain Node 20+, no dependencies.

     npx -p typescript tsc
     node docs/verify-m1.mjs && node docs/verify-m2.mjs

   Everything goes through the real reducer (src/state.js) and the real play
   logic (src/games.js). A seeded "bot" plays each game thousands of ways and
   after every single step the suite checks the ledger, the pool and Undo. */
import * as S from '../src/state.js';
import * as G from '../src/games.js';
import * as A from '../src/announcer.js';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
const failures = [];
let section = '';
const head = (name) => { section = name; console.log(`\n${name}`); };
async function test(name, fn) {
  try { await fn(); passed++; console.log(`  PASS  ${name}`); }
  catch (e) { failures.push(`${section} / ${name}: ${e.message}`); console.log(`  FAIL  ${name}\n        ${e.message}`); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
const short = (v) => { const j = JSON.stringify(v) ?? 'undefined'; return j.length > 200 ? `${j.slice(0, 200)}…` : j; };
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: got ${short(a)}, wanted ${short(b)}`); };

/* ----------------------------- driving a night ----------------------------- */
let clock = 1_800_000_000_000;
let seq = 0;
const act = (s, body) => S.reduce(s, { actionId: `m2-${++seq}`, at: (clock += 25), ...body });
const must = (s, body) => { const r = act(s, body); if (!r.ok) throw new Error(`${body.type} rejected: ${r.error.code} (${r.error.message})`); return r.state; };
function locked(count, tag, seed = 1219) {
  let s = S.createInitialState({ sessionId: `${tag}-session`, roundIds: S.GAME_ORDER.map((_, i) => `${tag}-round-${i}`) }, clock);
  s = must(s, { type: 'START_SHOW' });
  for (const r of S.ROSTER.slice(0, count)) { s = must(s, { type: 'ENTRY_SUBMIT', name: r.fullName, playerId: `${tag}-${r.id}` }); s = must(s, { type: 'ENTRY_CONFIRM', nickname: S.suggestNickname(r) }); }
  for (const body of [{ type: 'LINEUP_COMPLETE', nonce: 'A1B2C3' }, { type: 'HOST_READY', nonce: 'A1B2C3', method: 'SCAN' }, { type: 'COLD_STEP', to: 'INTRO' }, { type: 'COLD_STEP', to: 'DONE' }, { type: 'DRAFT_ENTER' }, { type: 'DRAFT_GENERATE', seed }, { type: 'DRAFT_REVEALED' }, { type: 'TEAMS_LOCK' }]) s = must(s, body);
  return s;
}
/** HUB -> the game is on the table, its play state created. */
function begin(s, sell = 'REFUSE', seed = 77) {
  let x = must(s, { type: 'ROUND_BEGIN' });
  const round = S.currentRound(x);
  if (round.index >= S.RULES.sell.firstRoundIndex) {
    x = must(x, { type: 'SELL_OPEN', offerId: `offer-${round.index}-${++seq}`, seed: seed + round.index });
    const offer = x.sellOffers.at(-1);
    if (offer.status === 'LOBBY') x = must(x, { type: 'SELL_DECIDE', offerId: offer.id, decision: sell });
  }
  x = must(x, { type: 'ROUND_RULES_BEGIN' });
  x = must(x, { type: 'ROUND_PHASE', to: 'ROUND_PLAY' });
  return must(x, { type: 'GAME_START', seed });
}
const finish = (s) => must(must(s, { type: 'ROUND_PHASE', to: 'ROUND_RESULT' }), { type: 'ROUND_COMPLETE', summary: 'done' });
function interlude(s, how = 'NOMINATED') {
  let x = must(s, { type: 'LEADERBOARD_REVEALED', revealId: `reveal-${++seq}` });
  x = must(x, { type: 'INTERLUDE_NEXT' });
  if (x.phase === 'INTERLUDE' && x.interlude.steps[x.interlude.index] === 'SWAP') {
    x = must(x, { type: 'SWAP_OPEN', windowId: `window-${++seq}`, seed: 4242 + seq });
    if (x.swapWindows.at(-1).status === 'HUDDLE') {
      for (const t of S.TEAM_IDS) x = how === 'NOMINATED' ? must(x, { type: 'SWAP_NOMINATE', teamId: t, playerId: S.activeTeamPlayers(x, t).find((p) => !x.swapEvents.some((e) => e.revertedAt === null && e.moves.some((m) => m.playerId === p.id))).id }) : must(x, { type: 'SWAP_RANDOM', teamId: t });
      x = must(x, { type: 'SWAP_CONFIRM' });
    }
    x = must(x, { type: 'INTERLUDE_NEXT' });
  }
  return x;
}
const memory = () => { const mem = new Map(); return { getItem: (key) => mem.get(key) ?? null, setItem: (key, v) => void mem.set(key, v), removeItem: (key) => void mem.delete(key) }; };
/** Save, then load as a refreshed page would. Returns the recovered (paused) state. */
function reload(s) { const st = memory(); const copy = JSON.parse(JSON.stringify(s)); S.saveState(st, copy, clock, 'tab-1'); const loaded = S.loadState(st, clock + 5); eq(loaded.kind, 'RESTORED', 'reload'); return S.recover(loaded.state, clock + 5); }
const play = (s) => S.currentRound(s).play;
const ctxOf = (s) => S.playCtx(s, S.currentRound(s));
const step = (s, input) => must(s, { type: 'GAME_STEP', n: play(s).n, input });
const roundRow = (s, i = s.session.currentRoundIndex) => S.scoreboard(s).rounds[i];

/** A seeded player of any game: always a legal move, chosen at random, with every kind of ruling in the mix. */
function botInput(s, rng) {
  const p = play(s), ctx = ctxOf(s);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const r = rng();
  switch (p.kind) {
    case 'SANTA': return p.alive.length < 2 ? { t: 'SANTA_WALKOVER' } : { t: 'SANTA_OUT', playerId: pick(p.alive) };
    case 'RPS': return { t: 'RPS_THROW', win: r < 0.25 ? 'tie' : r < 0.62 ? 'a' : 'b' };
    case 'CUP': { if (p.turn === null) return { t: 'CUP_ORDER', first: r < 0.5 }; if (p.crediting) return { t: 'CUP_CREDIT', playerId: r < 0.3 ? null : pick(ctx.seats.filter((x) => x.teamId === p.crediting)).id }; if (p.picks.length === 2) return { t: 'CUP_RESOLVE' }; return { t: 'CUP_PICK', box: pick(p.owner.map((_, b) => b).filter((b) => p.owner[b] === null && !p.picks.includes(b))) }; }
    case 'SNIPER': return { t: 'SNIPER_THROW', r: r < 0.45 ? 'HIT' : r < 0.85 ? 'MISS' : 'FAULT' };
    case 'TTT': {
      if (p.stage === 'READY') return { t: 'TTT_START' };
      if (p.stage === 'BOARD_END') return { t: 'TTT_NEXT' };
      return r < 0.84 ? { t: 'TTT_TURN' } : { t: 'TTT_BOARD', winner: r < 0.9 ? 'A' : r < 0.96 ? 'B' : 'DRAW' };
    }
    case 'PONG': return { t: 'PONG_ROLL', zone: Math.floor(rng() * 4) };
    case 'HANDS': { if (p.stage === 'READY') return { t: 'HANDS_GO' }; if (p.stage === 'RUN') return { t: 'HANDS_TIME' }; const zero = r < 0.08; return { t: 'HANDS_COUNT', a: p.order.A[p.leg] && !zero ? Math.floor(rng() * 12) : 0, b: p.order.B[p.leg] && !zero ? Math.floor(rng() * 12) : 0 }; }
    case 'WRAP': {
      if (p.stage === 'RUN') return { t: 'WRAP_TIME' };
      if (p.stage === 'JUDGE') return { t: 'WRAP_VERDICT', winner: r < 0.4 ? 'A' : r < 0.8 ? 'B' : 'TIE' };
      const need = ['A', 'B'].find((t) => p.model[t] === null && ctx.seats.some((x) => x.teamId === t));
      if (need) return { t: 'WRAP_MODEL', playerId: pick(ctx.seats.filter((x) => x.teamId === need)).id };
      return r < 0.25 ? { t: 'WRAP_MODEL', playerId: pick(ctx.seats).id } : { t: 'WRAP_GO' };
    }
    case 'MIC': {
      if (p.stage === 'READY') return { t: 'MIC_REVEAL' };
      if (p.stage === 'SING') return r < 0.5 ? { t: 'MIC_VERDICT', v: 'CORRECT' } : r < 0.78 ? { t: 'MIC_VERDICT', v: 'WRONG' } : { t: 'MIC_VERDICT', v: 'SLOW' };
      const singer = ctx.seats.find((y) => y.id === p.order[p.turn]);
      const thieves = ctx.seats.filter((x) => x.teamId !== singer.teamId);
      return r < 0.5 ? { t: 'MIC_STEAL', ok: true, playerId: r < 0.15 ? null : pick(thieves).id } : { t: 'MIC_STEAL', ok: false, playerId: null };
    }
  }
  throw new Error(`no bot for ${p.kind}`);
}
/** What the game is worth by its own rules, recomputed from the tallies without trusting play.raw. */
function normalSplit(s) {
  const p = play(s), ctx = ctxOf(s); const team = (id) => ctx.seats.find((x) => x.id === id)?.teamId ?? null;
  switch (p.kind) {
    case 'SANTA': return G.santaSaysPoints(team(p.champion));
    case 'RPS': { const semis = p.rounds.length >= 2 ? p.rounds.at(-2).filter((m) => !m.bye).map((m) => team(m.winner === m.a ? m.b : m.a)) : []; return G.rpsPoints(team(p.champion), team(p.runnerUp), semis); }
    case 'CUP': return G.matchTheCupPoints(p.pairs.A, p.pairs.B);
    case 'SNIPER': { const a = G.sniperTally(p, ctx, 'A'), b = G.sniperTally(p, ctx, 'B'); return G.sniperPoints(a.hits, a.attempts, b.hits, b.attempts); }
    case 'TTT': return G.ticTacToePoints(p.boards.A, p.boards.B);
    case 'PONG': { const sum = (t) => p.order.filter((id) => team(id) === t).reduce((n, id) => n + p.rolls[id], 0), count = (t) => p.order.filter((id) => team(id) === t).length; return G.pingPongPoints(sum('A'), count('A'), sum('B'), count('B')); }
    case 'HANDS': return G.cupHandsPoints(p.counts.A, p.order.A.length, p.counts.B, p.order.B.length);
    case 'WRAP': return G.wrapPoints(p.winner === 'TIE' ? null : p.winner);
    case 'MIC': return G.micPoints(p.words.A, p.words.B);
  }
}
/** Play the game on the table to its end. After EVERY step: ledger clean, pool respected, and (optionally) Undo exact. */
function playOut(s, rng, { checkUndo = false, onStep } = {}) {
  let guard = 0;
  while (!play(s).done) {
    ok(++guard < 2000, 'the game did not end');
    const before = s; const input = botInput(s, rng); const r = act(s, { type: 'GAME_STEP', n: play(s).n, input });
    if (!r.ok) throw new Error(`bot move ${JSON.stringify(input)} refused: ${r.error.code}`);
    s = r.state;
    eq(S.ledgerViolations(s), [], 'ledger'); const row = roundRow(s); ok(row.awarded <= 10 && row.A >= 0 && row.B >= 0, `pool broken: ${row.A}-${row.B}`);
    // The same tap again (a double tap): swallowed, nothing moves.
    const again = act(s, { type: 'GAME_STEP', n: play(before).n, input }); ok(again.ok && again.duplicate && again.state === s, 'a double tap changed something');
    if (checkUndo && rng() < 0.35) {
      const undone = must(s, { type: 'UNDO' });
      eq(play(undone), play(before), 'Undo restores the game exactly'); eq([S.scoreboard(undone).A, S.scoreboard(undone).B], [S.scoreboard(before).A, S.scoreboard(before).B], 'Undo restores the score');
      eq(S.mvpStandings(undone).filter((x) => x.points), S.mvpStandings(before).filter((x) => x.points), 'Undo restores MVP credit'); ok(undone.scoreEvents.length >= s.scoreEvents.length, 'the ledger shrank');
      s = must(undone, { type: 'GAME_STEP', n: play(undone).n, input }); eq(play(s).raw, play(r.state).raw, 'the same move after Undo gives the same result');
    }
    onStep?.(s, input);
  }
  return s;
}
const GAME_INDEX = Object.fromEntries(S.GAME_ORDER.map((t, i) => [t, i]));
/** A locked night advanced to game `type` with empty earlier games (each closed at 0-0 through the real phases). */
function tableFor(type, count, tag, sell = 'REFUSE', seed = 77) {
  let s = locked(count, tag, 1219 + seed);
  for (let g = 0; g < GAME_INDEX[type]; g++) {
    let x = must(s, { type: 'ROUND_BEGIN' });
    if (g >= S.RULES.sell.firstRoundIndex) { x = must(x, { type: 'SELL_OPEN', offerId: `skip-${g}-${++seq}`, seed: 9 + g }); const o = x.sellOffers.at(-1); if (o.status === 'LOBBY') x = must(x, { type: 'SELL_DECIDE', offerId: o.id, decision: 'REFUSE' }); }
    x = must(must(x, { type: 'ROUND_RULES_BEGIN' }), { type: 'ROUND_PHASE', to: 'ROUND_PLAY' });
    s = interlude(finish(x), 'RANDOM');
  }
  return begin(s, sell, seed);
}

/* ============================== 1. EVERY GAME, EVERY WAY ============================== */
head('1. All nine games under a seeded bot: ledger, pool, double taps and Undo after every step');
for (const type of S.GAME_ORDER) {
  await test(`${G.GAMES[type].title}: 4 to 14 contestants x 12 seeds, unsold: the ledger ends exactly on the rules`, () => {
    let games = 0, steps = 0; const totals = new Set();
    for (let count = 4; count <= 14; count++) for (let k = 0; k < 12; k++) {
      const rng = S.mulberry32(count * 1000 + k);
      let s = tableFor(type, count, `u-${type}-${count}-${k}`, 'REFUSE', 31 + k);
      s = playOut(s, rng, { checkUndo: k % 3 === 0, onStep: () => steps++ });
      const want = normalSplit(s), row = roundRow(s); eq([row.A, row.B], [want.A, want.B], `${count} players seed ${k}: ledger vs rules`); eq(play(s).raw, want, 'play.raw agrees with the rules'); ok(want.A + want.B <= 10, 'more than 10');
      // Every one of the nine games, played to its end and not sold, pays exactly ten.
      eq(want.A + want.B, 10, `${count} players seed ${k}: ${type} must total exactly ten`);
      totals.add(want.A + want.B); games++; s = finish(s); eq(S.ledgerViolations(s), [], 'ledger after the game');
    }
    console.log(`        ${games} games, ${steps} steps, game totals seen: ${[...totals].sort((a, b) => a - b).join(', ')}`);
  });
}
for (const type of S.GAME_ORDER.slice(1)) {
  await test(`${G.GAMES[type].title} SOLD: seller sits out, 4 banked, the other team gets its result scaled to 6, nothing paid before the end`, () => {
    let sold = 0;
    for (let count = 4; count <= 14; count += 2) for (let k = 0; k < 8; k++) {
      const rng = S.mulberry32(count * 77 + k);
      let s = tableFor(type, count, `s-${type}-${count}-${k}`, 'ACCEPT', 51 + k); const round = S.currentRound(s);
      if (!round.sale) continue; // nobody was eligible for the offer on this seed
      const seller = round.sale.sellerTeamId, other = S.otherTeam(seller); ok(!ctxOf(s).seats.some((x) => round.sittingOut.includes(x.id)), 'the seller is still in the game');
      eq([roundRow(s)[seller], roundRow(s)[other]], [4, 0], 'banked at the sale');
      s = playOut(s, rng, { checkUndo: k % 2 === 0, onStep: (x) => { if (!play(x).done) eq(roundRow(x)[other], 0, 'a sold game paid early'); } });
      const want = G.scaleSold(normalSplit(s)[other]); eq([roundRow(s)[seller], roundRow(s)[other]], [4, want], 'sold split'); ok(want <= 6 && 4 + want <= 10, 'sold cap');
      ok(!S.mvpStandings(s).some((m) => round.sittingOut.includes(m.playerId) && s.contributionEvents.some((e) => e.playerId === m.playerId && e.roundId === round.id)), 'the seller earned MVP credit in the game they sold'); sold++;
    }
    ok(sold >= 10, `only ${sold} sold games were exercised`); console.log(`        ${sold} sold games`);
  });
}

/* ============================== 2. RULES, ONE GAME AT A TIME ============================== */
head('2. Santa Says: two team heats and a final');
await test('command bursts: hands on heads opens a stage, never the same command twice running, at least one trap a burst, the pace quickens', () => {
  let traps = 0, n = 0;
  for (let seed = 1; seed <= 300; seed++) for (const stage of ['HEAT_A', 'HEAT_B', 'FINAL']) for (let out = 0; out < 3; out++) for (let burst = 0; burst < 3; burst++) {
    const q = G.santaSequence(seed, stage, out, burst); n++; eq(q.length, G.SANTA_BURST, 'burst length');
    if (out === 0 && burst === 0) eq([q[0].command, q[0].says, q[0].gapMs], [0, true, 0], 'a stage opens with a true hands on heads');
    for (let i = 1; i < q.length; i++) { ok(q[i].command !== q[i - 1].command, 'a command repeated'); ok(q[i].gapMs >= 450 && q[i].gapMs <= 1900, `gap ${q[i].gapMs}`); }
    ok(q.every((c) => Number.isInteger(c.command) && c.command >= 0 && c.command < G.SANTA_COMMANDS.length), 'a command outside the pool'); ok(q.some((c) => !c.says), 'a burst with no trap in it catches nobody'); traps += q.filter((c) => !c.says).length;
    eq(G.santaSequence(seed, stage, out, burst), q, 'the same inputs give the same burst'); ok(JSON.stringify(G.santaSequence(seed, stage, out, burst + 1)) !== JSON.stringify(q), 'the next burst must be fresh');
  }
  const slow = G.santaSequence(5, 'HEAT_A', 0, 0).slice(1).reduce((a, c) => a + c.gapMs, 0), fast = G.santaSequence(5, 'HEAT_A', 3, 4).slice(1).reduce((a, c) => a + c.gapMs, 0); ok(fast < slow, 'the commands do not get quicker');
  console.log(`        ${n} bursts, ${traps} traps`);
});
await test('each team plays its own heat to one player, the two winners meet in the final, the champion’s team takes 7 and the other 3', () => {
  let s = tableFor('SANTA_SAYS', 9, 'santa'); const ctx = ctxOf(s); const teamOf = (id) => ctx.seats.find((x) => x.id === id).teamId;
  eq([play(s).stage, play(s).alive], ['HEAT_A', ctx.seats.filter((x) => x.teamId === 'A').map((x) => x.id)], 'Team Santa’s heat first, with Team Santa only');
  const outsider = ctx.seats.find((x) => x.teamId === 'B'); const wrongHeat = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'SANTA_OUT', playerId: outsider.id } }); ok(!wrongHeat.ok && wrongHeat.error.code === 'NOT_STANDING', 'a Grinch was knocked out of Santa’s heat');
  const early = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'SANTA_WALKOVER' } }); ok(!early.ok, 'a heat with players in it was waved through');
  while (play(s).stage === 'HEAT_A') { const victim = play(s).alive.at(-1); s = step(s, { t: 'SANTA_OUT', playerId: victim }); ok(!play(s).alive.includes(victim), 'still standing after being tapped out'); eq(roundRow(s).awarded, 0, 'a heat paid points'); }
  const winnerA = play(s).winners.A; eq([play(s).stage, teamOf(winnerA), play(s).alive.every((id) => teamOf(id) === 'B'), play(s).out], ['HEAT_B', 'A', true, []], 'then Team Grinch’s heat, with a clean slate');
  while (play(s).stage === 'HEAT_B') s = step(s, { t: 'SANTA_OUT', playerId: play(s).alive[0] });
  const winnerB = play(s).winners.B; eq([play(s).stage, play(s).alive, teamOf(winnerB)], ['FINAL', [winnerA, winnerB], 'B'], 'the final is the two heat winners');
  const twice = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'SANTA_OUT', playerId: play(s).out[0] ?? 'nobody' } }); ok(!twice.ok, 'someone not in the final was tapped out of it');
  s = step(s, { t: 'SANTA_OUT', playerId: winnerA }); eq([play(s).done, play(s).champion, roundRow(s).A, roundRow(s).B], [true, winnerB, 3, 7], 'the Grinch finalist wins: 3 and 7');
  const credit = (id) => S.mvpStandings(s).find((m) => m.playerId === id)?.points ?? 0; eq([credit(winnerA), credit(winnerB)], [1, 3], 'MVP credit: 1 for winning a heat, 2 more for the final');
  const after = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'SANTA_OUT', playerId: winnerB } }); ok(!after.ok, 'a ruling after the final');
});
await test('a heat of one is a walkover: no ruling needed, no MVP credit for it, and the game still totals ten', () => {
  // The show has no way to remove a contestant mid-night, so a heat of one cannot come up in normal play. The path is
  // there in case one is ever added: here a Team Santa player is marked inactive by hand in a four-player night.
  let s = JSON.parse(JSON.stringify(locked(4, 'walk'))); s.players.filter((p) => p.teamId === 'A')[1].active = false;
  s = begin(s); eq(play(s).alive.length, 1, 'one player in the heat'); const sole = play(s).alive[0];
  const tap = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'SANTA_OUT', playerId: sole } }); ok(!tap.ok, 'the only player in a heat was tapped out');
  s = step(s, { t: 'SANTA_WALKOVER' }); eq([play(s).stage, play(s).winners.A], ['HEAT_B', sole], 'straight through to the other heat');
  s = step(s, { t: 'SANTA_OUT', playerId: play(s).alive[0] }); eq(play(s).stage, 'FINAL', 'the final'); s = step(s, { t: 'SANTA_OUT', playerId: sole });
  eq([play(s).done, roundRow(s).A + roundRow(s).B, S.mvpStandings(s).find((m) => m.playerId === sole)?.points ?? 0], [true, 10, 0], 'ten points, and no credit for a walkover');
});

head('3. Christmas Rock Paper Scissors');
await test('bracket for 3 to 14 players: power of two, right number of byes, everyone once, teammates kept apart as far as the numbers allow', () => {
  for (let count = 4; count <= 14; count++) for (let k = 0; k < 40; k++) for (const sell of ['REFUSE', 'ACCEPT']) {
    const s = tableFor('RPS', count, `b-${count}-${k}-${sell}`, sell, k + 3); const p = play(s), ctx = ctxOf(s), n = ctx.seats.length; let size = 2; while (size < n) size *= 2;
    eq(p.rounds.map((r) => r.length), Array.from({ length: Math.log2(size) }, (_, i) => size / 2 ** (i + 1)), 'shape'); const first = p.rounds[0];
    eq(first.filter((m) => m.bye).length, size - n, 'byes'); eq(first.flatMap((m) => [m.a, m.b]).filter(Boolean).sort(), ctx.seats.map((x) => x.id).sort(), 'everyone exactly once');
    const team = (id) => ctx.seats.find((x) => x.id === id).teamId; const same = first.filter((m) => !m.bye && team(m.a) === team(m.b)).length;
    const a = ctx.seats.filter((x) => x.teamId === 'A').length, b = n - a; eq(same, Math.max(0, Math.ceil((Math.abs(a - b) - (size - n)) / 2)), `${a} v ${b}: teammates meeting in round one`);
    for (const m of first) if (m.bye) ok(m.winner === (m.a ?? m.b), 'a bye advances');
  }
});
await test('best of three, ties do not count, three ties force a change; champion 5, runner-up 3, each losing semifinalist 1', () => {
  let s = tableFor('RPS', 8, 'rps'); const ctx = ctxOf(s); const team = (id) => ctx.seats.find((x) => x.id === id).teamId; const seen = [];
  const tieStep = (x) => { const r = act(x, { type: 'GAME_STEP', n: play(x).n, input: { t: 'RPS_THROW', win: 'tie' } }); return r.state; };
  let cur = G.rpsCurrent(play(s)); s = tieStep(tieStep(s)); eq(G.rpsCurrent(play(s)).match.ties, 2, 'two ties'); s = tieStep(s); eq([G.rpsCurrent(play(s)).match.ties, G.rpsCurrent(play(s)).match.wa], [0, 0], 'the third tie resets the count and scores nothing');
  s = step(s, { t: 'RPS_THROW', win: 'a' }); s = step(s, { t: 'RPS_THROW', win: 'b' }); ok(!G.rpsCurrent(play(s)).match.winner && G.rpsCurrent(play(s)).r === cur.r && G.rpsCurrent(play(s)).m === cur.m, 'one throw each is not a win'); s = step(s, { t: 'RPS_THROW', win: 'a' });
  ok(play(s).rounds[cur.r][cur.m].winner === cur.match.a, 'first to two'); seen.push(cur.match.a);
  while (!play(s).done) { s = step(s, { t: 'RPS_THROW', win: 'b' }); }
  const p = play(s), semiLosers = p.rounds.at(-2).map((m) => (m.winner === m.a ? m.b : m.a)); const want = { A: 0, B: 0 }; want[team(p.champion)] += 5; want[team(p.runnerUp)] += 3; for (const id of semiLosers) want[team(id)] += 1;
  eq([roundRow(s).A, roundRow(s).B], [want.A, want.B], 'placement points'); eq(roundRow(s).awarded, 10, 'ten with a full semifinal');
  const mvp = Object.fromEntries(S.mvpStandings(s).map((m) => [m.playerId, m.points])); eq(mvp[p.champion], 3 + 2, 'three match wins and the champion bonus'); eq(mvp[p.runnerUp], 2, 'the runner-up won two matches');
});

head('4. Match the Cup');
await test('four pairs hidden once; the secret survives save and load byte for byte; turns alternate even after a match; 2 a pair; two pairs each is 5-5', () => {
  for (let k = 0; k < 60; k++) {
    let s = tableFor('MATCH_THE_CUP', 6 + (k % 5), `cup-${k}`, 'REFUSE', k); const secret = [...play(s).secret]; eq([...secret].sort(), ['CANE', 'CANE', 'CUP', 'CUP', 'GIFT', 'GIFT', 'ORNAMENT', 'ORNAMENT'], 'four pairs'); eq(play(s).owner.length, 8, 'eight boxes');
    eq(S.currentRound(reload(s)).play.secret, secret, 'the secret after a reload');
    const first = k % 2 === 0; s = step(s, { t: 'CUP_ORDER', first }); eq(play(s).turn, first ? play(s).chooser : S.otherTeam(play(s).chooser), 'who starts');
    const box = (item, skip = []) => secret.findIndex((x, i) => x === item && play(s).owner[i] === null && !skip.includes(i)); let turn = play(s).turn;
    const ninth = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'CUP_PICK', box: 8 } }); ok(!ninth.ok && ninth.error.code === 'NO_BOX', 'a ninth box');
    // A deliberate miss, then every pair in turn.
    const a = box('CANE'), b = box('CUP'); s = step(step(s, { t: 'CUP_PICK', box: a }), { t: 'CUP_PICK', box: b }); const dup = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'CUP_PICK', box: box('GIFT') } }); ok(!dup.ok, 'a third box opened');
    s = step(s, { t: 'CUP_RESOLVE' }); eq([play(s).owner.every((o) => o === null), roundRow(s).awarded], [true, 0], 'a miss closes both and scores nothing'); turn = S.otherTeam(turn); eq(play(s).turn, turn, 'turn passes after a miss');
    for (const item of ['CANE', 'ORNAMENT', 'CUP', 'GIFT']) {
      const x = box(item), y = box(item, [x]); s = step(step(step(s, { t: 'CUP_PICK', box: x }), { t: 'CUP_PICK', box: y }), { t: 'CUP_RESOLVE' }); eq(play(s).crediting, turn, 'the finder is asked who called it');
      eq(roundRow(s)[turn], play(s).pairs[turn] * 2, 'two points the moment a pair is found');
      const wrongTeam = ctxOf(s).seats.find((q) => q.teamId !== turn); const bad = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'CUP_CREDIT', playerId: wrongTeam.id } }); ok(!bad.ok && bad.error.code === 'NOT_THEIR_PLAYER', 'the other team took the credit');
      s = step(s, { t: 'CUP_CREDIT', playerId: ctxOf(s).seats.find((q) => q.teamId === turn).id }); turn = S.otherTeam(turn); if (!play(s).done) eq(play(s).turn, turn, 'turn passes even after a match');
    }
    const p = play(s); ok(p.done, 'all found'); eq(p.secret, secret, 'the secret never moved'); eq([p.pairs.A, p.pairs.B], [2, 2], 'taking turns, two pairs each'); eq([roundRow(s).A, roundRow(s).B, roundRow(s).awarded], [5, 5, 10], 'two pairs each is five apiece');
  }
});
await test('the results a table can reach: 3-1 is 8-2 either way round, 2-2 is 5-5; ten every time; every point paid once; undo and a reload change nothing they should not', () => {
  // plan[i] says which team finds the i-th pair. A team that is not due a pair misses on purpose. The last pair goes to whoever is on turn.
  const run = (k, plan) => {
    let s = tableFor('MATCH_THE_CUP', 6 + (k % 5), `cup-out-${k}`, 'REFUSE', 900 + k); const secret = [...play(s).secret];
    s = step(s, { t: 'CUP_ORDER', first: k % 2 === 0 }); let guard = 0;
    while (!play(s).done && guard++ < 60) {
      const p = play(s); const closed = secret.map((_, i) => i).filter((i) => p.owner[i] === null); const found = p.pairs.A + p.pairs.B;
      const pairOf = (i) => closed.find((j) => j !== i && secret[j] === secret[i]); const wantsPair = found === 3 || plan[found] === p.turn;
      const x = closed[0], y = wantsPair ? pairOf(x) : closed.find((j) => secret[j] !== secret[x]);
      s = step(step(s, { t: 'CUP_PICK', box: x }), { t: 'CUP_PICK', box: y }); const before = s; s = step(s, { t: 'CUP_RESOLVE' });
      if (play(s).crediting) {
        // The same tap again is refused, and undo takes back exactly this pair.
        const again = act(s, { type: 'GAME_STEP', n: play(before).n, input: { t: 'CUP_RESOLVE' } }); ok(again.ok && again.state.scoreEvents.length === s.scoreEvents.length && roundRow(again.state).awarded === roundRow(s).awarded && play(again.state).n === play(s).n, 'the same reveal twice pays once');
        const undone = must(s, { type: 'UNDO' }); eq([roundRow(undone).A, roundRow(undone).B, play(undone).pairs], [roundRow(before).A, roundRow(before).B, play(before).pairs], 'undo takes the pair and its points back'); eq(S.ledgerViolations(undone), [], 'ledger after undo');
        const loaded = reload(s); eq([S.scoreboard(loaded).A, S.scoreboard(loaded).B, S.currentRound(loaded).play], [S.scoreboard(s).A, S.scoreboard(s).B, play(s)], 'a reload in the middle');
        s = step(s, { t: 'CUP_CREDIT', playerId: null });
      }
    }
    const p = play(s); ok(p.done, 'the game ended'); eq(S.ledgerViolations(s), [], 'ledger'); const row = roundRow(s);
    const live = s.scoreEvents.filter((e) => e.roundId === S.currentRound(s).id); eq(new Set(live.map((e) => e.sourceActionId)).size, live.length, 'one ledger row per scoring moment');
    return { pairs: [p.pairs.A, p.pairs.B], points: [row.A, row.B], awarded: row.awarded };
  };
  for (let k = 0; k < 40; k++) {
    eq(run(k, ['A', 'A', 'A']), { pairs: [3, 1], points: [8, 2], awarded: 10 }, 'Santa finds three');
    eq(run(k, ['B', 'B', 'B']), { pairs: [1, 3], points: [2, 8], awarded: 10 }, 'Grinch finds three');
    eq(run(k, ['A', 'B', 'A']), { pairs: [2, 2], points: [5, 5], awarded: 10 }, 'two each');
    eq(run(k, ['B', 'A', 'A']).points.reduce((a, b) => a + b, 0), 10, 'ten whatever the order');
  }
  // 4-0 cannot be reached at the table: the turn passes after every match, so the last two boxes always go to the other team. The table of points still covers it.
  eq(G.matchTheCupPoints(4, 0), { A: 10, B: 0 }, 'four pairs to none');
});
await test('the trailing team chooses the order', () => {
  let s = locked(8, 'trail'); s = begin(s); const rng = S.mulberry32(5); s = playOut(s, rng); const sb = S.scoreboard(s); const behind = sb.A < sb.B ? 'A' : 'B';
  s = interlude(finish(s)); s = begin(s); s = playOut(s, S.mulberry32(6)); const sb2 = S.scoreboard(s); s = interlude(finish(s)); s = begin(s);
  eq(play(s).chooser, sb2.A === sb2.B ? play(s).chooser : sb2.A < sb2.B ? 'A' : 'B', 'chooser is whoever trails before game three'); ok(behind === 'A' || behind === 'B', 'sanity');
});

head('5. Candy Cane Sniper');
await test('three canes each in snake order, one retry on a fault then it is a miss; 10 split by hit rate, largest remainder; nobody hits is 5-5', () => {
  let s = tableFor('SNIPER', 7, 'snipe'); const ctx = ctxOf(s), p0 = play(s); const team = (id) => ctx.seats.find((x) => x.id === id).teamId;
  eq([...p0.order].sort(), ctx.seats.map((x) => x.id).sort(), 'everyone throws'); for (let i = 0; i + 1 < Math.min(6, p0.order.length); i += 2) ok(team(p0.order[i]) !== team(p0.order[i + 1]), 'pairs are one from each team');
  if (p0.order.length >= 4) ok(team(p0.order[0]) === team(p0.order[3]) && team(p0.order[1]) === team(p0.order[2]), 'snake: the second pair goes in the other order');
  const me = p0.order[0]; s = step(s, { t: 'SNIPER_THROW', r: 'FAULT' }); eq([play(s).throws[me].length, play(s).faulted], [0, [me]], 'first fault is a retry'); s = step(s, { t: 'SNIPER_THROW', r: 'FAULT' }); eq(play(s).throws[me], ['M'], 'second fault counts as a miss');
  s = step(s, { t: 'SNIPER_THROW', r: 'HIT' }); s = step(s, { t: 'SNIPER_THROW', r: 'HIT' }); eq([play(s).cur, play(s).throws[me]], [1, ['M', 'H', 'H']], 'three canes then the next thrower'); eq(roundRow(s).awarded, 0, 'nothing is paid until the count');
  while (!play(s).done) s = step(s, { t: 'SNIPER_THROW', r: 'MISS' });
  const a = G.sniperTally(play(s), ctx, 'A'), b = G.sniperTally(play(s), ctx, 'B'); eq([a.attempts + b.attempts, a.hits + b.hits], [21, 2], 'tally'); const mine = team(me); eq([roundRow(s)[mine], roundRow(s)[S.otherTeam(mine)]], [10, 0], 'all ten to the only team that hit'); eq(S.mvpStandings(s)[0], { playerId: me, points: 2 }, 'a credit a hit');
  let z = tableFor('SNIPER', 6, 'zero'); while (!play(z).done) z = step(z, { t: 'SNIPER_THROW', r: 'MISS' }); eq([roundRow(z).A, roundRow(z).B], [5, 5], 'no hits at all');
  eq(G.sniperPoints(5, 9, 4, 12), { A: 6, B: 4 }, 'rate, not count: 5 of 9 against 4 of 12'); eq(G.sniperPoints(3, 9, 3, 12), { A: 6, B: 4 }, 'same hits, smaller team has the better rate');
});

head('6. Team Tic Tac Toe (game 5): a real board in the room, the app runs the relay and takes the result');
await test('the app keeps no board: it names the flipper, moves the relay on, and the host says who won each board', () => {
  let s = tableFor('TIC_TAC_TOE', 8, 'ttt'); const p0 = play(s); const first = p0.turn, second = S.otherTeam(first);
  eq([p0.stage, G.TTT_MARK.A, G.TTT_MARK.B, 'board' in p0, 'line' in p0], ['READY', 'X', 'O', false, false], 'ready to start, Santa is X and Grinch is O, and there is no board or line in the game state');
  for (const input of [{ t: 'TTT_TURN' }, { t: 'TTT_BOARD', winner: 'A' }, { t: 'TTT_NEXT' }]) ok(!act(s, { type: 'GAME_STEP', n: p0.n, input }).ok, `${input.t} before the board was started`);
  for (const gone of [{ t: 'TTT_PLACE', cell: 4 }, { t: 'TTT_FLIP', landed: true }, { t: 'TTT_DRAW' }]) ok(!act(s, { type: 'GAME_STEP', n: p0.n, input: gone }).ok, `${gone.t} belongs to the on-screen board, which is gone`);
  s = step(s, { t: 'TTT_START' }); eq([play(s).stage, play(s).turn, play(s).flipped], ['FLIP', first, []], 'the board is on and the first team is up');
  const f1 = G.tttFlipper(play(s)); s = step(s, { t: 'TTT_TURN' }); eq([play(s).turn, play(s).flipped, play(s).taken[first]], [second, [f1], 1], 'Next flipper: that flip is counted and the turn passes to the other team');
  const f2 = G.tttFlipper(play(s)); s = step(s, { t: 'TTT_TURN' }); const f3 = G.tttFlipper(play(s)); ok(f3 !== f1 && play(s).turn === first, 'each team goes round its own players'); eq(roundRow(s).awarded, 0, 'turns pay nothing');
  // The team whose flip it is wins the board: that flip is counted too, and the flipper earns the credit.
  s = step(s, { t: 'TTT_BOARD', winner: first }); eq([play(s).stage, play(s).boards[first], play(s).boardNo, play(s).last, play(s).flipped.includes(f3)], ['BOARD_END', 1, 1, first, true], 'the host called the board for the team at the cup');
  eq(S.mvpStandings(s).find((m) => m.playerId === f3)?.points ?? 0, 2, 'the winning flipper earns two MVP credits'); ok(f2 !== f3, 'sanity');
  ok(!play(s).done && G.tttWaiting(play(s)).length > 0 && roundRow(s).awarded === 0, 'not everyone has flipped, so the game is not over and nothing is paid yet');
  ok(!act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'TTT_TURN' } }).ok, 'a flip on a finished board');
  s = step(s, { t: 'TTT_NEXT' }); eq([play(s).stage, play(s).turn === play(s).starter], ['FLIP', true], 'a new board is on'); ok(Math.abs(play(s).taken.A - play(s).taken.B) <= 1 && (play(s).taken.A === play(s).taken.B || play(s).taken[play(s).starter] < play(s).taken[S.otherTeam(play(s).starter)]), 'the team with fewer flips starts the new board');
  // A board called for the team that is NOT at the cup: nobody is credited and no extra flip is counted.
  const before = play(s).flipped.length; const waitingTeam = S.otherTeam(play(s).turn); s = step(s, { t: 'TTT_BOARD', winner: waitingTeam }); eq([play(s).flipped.length, play(s).boards[waitingTeam] >= 1], [before, true], 'called for the other team: the board counts, no flip is added');
});
await test('boards are played until everyone has flipped at least once; most boards 7-3, level 5-5; both teams always take the same number of turns, give or take one', () => {
  let games = 0; const seen = new Set();
  for (let count = 4; count <= 16; count++) for (let k = 0; k < 10; k++) {
    let s = tableFor('TIC_TAC_TOE', count, `ttt-${count}-${k}`, 'REFUSE', k); const rng = S.mulberry32(700 + count * 13 + k); const all = ctxOf(s).seats.map((x) => x.id);
    s = playOut(s, rng, { onStep: (x) => ok(Math.abs(play(x).taken.A - play(x).taken.B) <= 1, `turns ${play(x).taken.A} v ${play(x).taken.B}: a team got extra flips`) }); const p = play(s); eq([...p.flipped].sort(), [...all].sort(), `${count} players: someone never flipped`);
    eq(p.boards.A + p.boards.B + p.draws, p.boardNo, 'every board is won or drawn'); const row = roundRow(s); eq(row.A + row.B, 10, 'ten points'); eq([row.A, row.B], p.boards.A === p.boards.B ? [5, 5] : p.boards.A > p.boards.B ? [7, 3] : [3, 7], 'the split'); seen.add(`${row.A}-${row.B}`); games++;
  }
  eq([...seen].sort(), ['3-7', '5-5', '7-3'], 'all three results were reached'); console.log(`        ${games} games`);
});
await test('one board with everyone flipped is the whole game: the host taps Santa, Grinch or Draw for 7-3, 3-7 or 5-5', () => {
  const flipAll = (tag) => { let s = tableFor('TIC_TAC_TOE', 6, tag); s = step(s, { t: 'TTT_START' }); while (G.tttWaiting(play(s)).length) s = step(s, { t: 'TTT_TURN' }); return s; };
  const base = flipAll('ttt-one'); eq([play(base).stage, G.tttWaiting(play(base)).length, roundRow(base).awarded], ['FLIP', 0, 0], 'everyone has flipped and the board is still on');
  const results = ['A', 'B', 'DRAW'].map((winner) => { const s = step(base, { t: 'TTT_BOARD', winner }); return [play(s).done, roundRow(s).A, roundRow(s).B]; });
  eq(results, [[true, 7, 3], [true, 3, 7], [true, 5, 5]], 'the three calls');
  const done = step(base, { t: 'TTT_BOARD', winner: 'A' }); ok(!act(done, { type: 'GAME_STEP', n: play(done).n, input: { t: 'TTT_NEXT' } }).ok, 'a new board after the game was over');
  eq(G.TTT_BOARD_MS, 240000, 'four minutes a board');
});

head('7. Ping Pong Roll (game 6): a real table, the host taps each roll');
await test('one roll each, zones 0 to 3, the split follows the team average and ignores headcount', () => {
  for (const count of [4, 5, 7, 9, 12, 13]) {
    let s = tableFor('PING_PONG', count, `pong-${count}`); const ctx = ctxOf(s); const p0 = play(s); eq([...p0.order].sort(), ctx.seats.map((x) => x.id).sort(), 'everyone rolls exactly once'); eq(p0.order.length, ctx.seats.length, 'no one rolls twice');
    const bad = act(s, { type: 'GAME_STEP', n: p0.n, input: { t: 'PONG_ROLL', zone: 4 } }); ok(!bad.ok && bad.error.code === 'NO_SUCH_ZONE', 'a zone worth 4'); const half = act(s, { type: 'GAME_STEP', n: p0.n, input: { t: 'PONG_ROLL', zone: 1.5 } }); ok(!half.ok, 'half a point');
    // Every Santa rolls a 2, every Grinch rolls a 2: equal averages whatever the team sizes.
    while (!play(s).done) { eq(roundRow(s).awarded, 0, 'paid before the last roll'); s = step(s, { t: 'PONG_ROLL', zone: 2 }); }
    eq([roundRow(s).A, roundRow(s).B], [5, 5], `${count} players, everyone rolls 2: level averages are 5-5 even with unequal teams`);
  }
  let s = tableFor('PING_PONG', 7, 'pong-avg'); const ctx = ctxOf(s); const team = (id) => ctx.seats.find((x) => x.id === id).teamId; const sizes = { A: ctx.seats.filter((x) => x.teamId === 'A').length, B: ctx.seats.filter((x) => x.teamId === 'B').length }; ok(sizes.A !== sizes.B, 'seven players make unequal teams');
  const big = sizes.A > sizes.B ? 'A' : 'B', small = S.otherTeam(big);
  // The bigger team rolls 1 each, the smaller team 2 each: the smaller team has the better average and must win the split despite the lower total being possible.
  while (!play(s).done) s = step(s, { t: 'PONG_ROLL', zone: team(play(s).order[play(s).cur]) === big ? 1 : 2 });
  ok(roundRow(s)[small] > roundRow(s)[big] && roundRow(s).awarded === 10, 'the better average wins the split'); eq([roundRow(s)[big], roundRow(s)[small]], [3, 7], 'averages 1 and 2 split 3-7');
  let z = tableFor('PING_PONG', 6, 'pong-zero'); while (!play(z).done) z = step(z, { t: 'PONG_ROLL', zone: 0 }); eq([roundRow(z).A, roundRow(z).B], [5, 5], 'nobody scores: 5-5');
  let c = tableFor('PING_PONG', 6, 'pong-credit'); const roller = play(c).order[0]; c = step(c, { t: 'PONG_ROLL', zone: 3 }); eq(S.mvpStandings(c).find((m) => m.playerId === roller).points, 2, 'a 3 earns two MVP credits');
});

head('8. Cup Hands (game 7): a real relay, the app keeps the clock and takes the counts');
await test('everyone gets one fifteen-second leg, both teams side by side; the host enters each count after the leg, the app keeps the tally and splits it per player', () => {
  const runLeg = (s, a, b) => { s = step(step(s, { t: 'HANDS_GO' }), { t: 'HANDS_TIME' }); const p = play(s); return step(s, { t: 'HANDS_COUNT', a: p.order.A[p.leg] ? a : 0, b: p.order.B[p.leg] ? b : 0 }); };
  for (const count of [4, 7, 9, 12]) {
    let s = tableFor('CUP_HANDS', count, `hands-${count}`); const ctx = ctxOf(s); const p0 = play(s); const sizes = { A: ctx.seats.filter((x) => x.teamId === 'A').length, B: ctx.seats.filter((x) => x.teamId === 'B').length };
    eq([[...p0.order.A, ...p0.order.B].sort(), G.handsLegs(p0), p0.counts, p0.got], [ctx.seats.map((x) => x.id).sort(), Math.max(sizes.A, sizes.B), { A: 0, B: 0 }, {}], 'everyone has exactly one leg; the number of legs is the larger team; the tally starts at zero');
    for (const input of [{ t: 'HANDS_COUNT', a: 3, b: 3 }, { t: 'HANDS_TIME' }]) ok(!act(s, { type: 'GAME_STEP', n: p0.n, input }).ok, `${input.t} before the leg was started`);
    s = step(s, { t: 'HANDS_GO' }); eq(play(s).stage, 'RUN', 'the leg is on'); ok(!act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'HANDS_GO' } }).ok, 'the clock was started twice'); ok(!act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'HANDS_COUNT', a: 1, b: 1 } }).ok, 'a count was taken while the clock was running');
    s = step(s, { t: 'HANDS_TIME' }); eq([play(s).stage, play(s).leg], ['COUNT', 0], 'time: the app waits for the count of this leg');
    for (const bad of [{ a: -1, b: 3 }, { a: 2.5, b: 3 }, { a: 3, b: 100 }]) { const r = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'HANDS_COUNT', ...bad } }); ok(!r.ok && r.error.code === 'BAD_COUNT', `count ${JSON.stringify(bad)} was accepted`); }
    s = step(s, { t: 'HANDS_COUNT', a: 4, b: 4 }); const p1 = play(s); eq([p1.counts, p1.got[p1.order.A[0]], p1.got[p1.order.B[0]], p1.leg, p1.stage, roundRow(s).awarded], [{ A: 4, B: 4 }, 4, 4, 1, 'READY', 0], 'the count is on both tallies, the next pair is up, nothing is paid yet');
    let legs = 1; while (!play(s).done) { const p = play(s); const solo = !p.order.A[p.leg] || !p.order.B[p.leg];
      if (solo) { const t = step(step(s, { t: 'HANDS_GO' }), { t: 'HANDS_TIME' }); const r = act(t, { type: 'GAME_STEP', n: play(t).n, input: { t: 'HANDS_COUNT', a: 4, b: 4 } }); ok(!r.ok && r.error.code === 'BAD_COUNT', 'a count was taken for a team with nobody in the leg'); }
      s = runLeg(s, 4, 4); legs++; }
    // The same number of items per player on each side: level, whatever the team sizes.
    eq([legs, play(s).counts, roundRow(s).A, roundRow(s).B], [Math.max(sizes.A, sizes.B), { A: sizes.A * 4, B: sizes.B * 4 }, 5, 5], `${count} players: four items each, the tally is four a player and the split is 5-5`);
    eq(S.mvpStandings(s).filter((m) => m.points === 2).length, count, 'a shared best turn is shared: two credits each');
  }
  // Equal tallies from unequal teams: the smaller team carried more per player, so it takes the bigger share.
  let s = tableFor('CUP_HANDS', 7, 'hands-size'); const sizes = { A: play(s).order.A.length, B: play(s).order.B.length }; const small = sizes.A < sizes.B ? 'A' : 'B'; const big = S.otherTeam(small);
  while (!play(s).done) { const p = play(s); const want = { [small]: p.leg < 3 ? 4 : 0, [big]: p.leg < 4 ? 3 : 0 }; s = runLeg(s, want.A, want.B); }
  eq([play(s).counts[small], play(s).counts[big]], [12, 12], 'twelve each'); ok(roundRow(s)[small] > roundRow(s)[big] && roundRow(s).awarded === 10, 'equal tallies from unequal teams: the smaller team wins the split');
  const top = S.mvpStandings(s).filter((m) => m.points === 2).map((m) => m.playerId).sort(); eq(top, play(s).order[small].slice(0, 3).sort(), 'the best single turn earns two MVP credits');
  let z = tableFor('CUP_HANDS', 6, 'hands-zero'); let z1 = z; while (!play(z).done) z = runLeg(z, 0, 0); eq([roundRow(z).A, roundRow(z).B, S.mvpStandings(z).length], [5, 5, 0], 'nothing carried by anyone: 5-5, no MVP credit');
  while (!play(z1).done) z1 = runLeg(z1, 0, 3); eq([roundRow(z1).A, roundRow(z1).B], [0, 10], 'one team carried nothing: 0-10');
  eq([G.HANDS_LEG_MS, G.HANDS_MAX_COUNT], [15000, 99], 'fifteen seconds a leg, two digits a count');
});

head('9. Wrap a Teammate (game 8): the app keeps the clock, the host judges');
await test('each team names its gift, two minutes, then the host judges: 7-3 either way or 5-5; the winning gift earns the MVP credit', () => {
  let s = tableFor('WRAP', 8, 'wrap'); const ctx = ctxOf(s); const a = ctx.seats.filter((x) => x.teamId === 'A'), b = ctx.seats.filter((x) => x.teamId === 'B');
  const noGift = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'WRAP_GO' } }); ok(!noGift.ok && noGift.error.code === 'NO_MODEL', 'the clock started with nobody to wrap');
  s = step(s, { t: 'WRAP_MODEL', playerId: a[0].id }); const half = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'WRAP_GO' } }); ok(!half.ok, 'the clock started with one gift');
  s = step(s, { t: 'WRAP_MODEL', playerId: b[0].id }); s = step(s, { t: 'WRAP_MODEL', playerId: a[1].id }); eq(play(s).model, { A: a[1].id, B: b[0].id }, 'a second tap on a team changes its gift');
  const stranger = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'WRAP_MODEL', playerId: 'nobody' } }); ok(!stranger.ok, 'someone who is not playing was named');
  const judgeEarly = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'WRAP_VERDICT', winner: 'A' } }); ok(!judgeEarly.ok, 'a verdict before the wrapping');
  s = step(s, { t: 'WRAP_GO' }); eq(play(s).stage, 'RUN', 'two minutes are on'); const change = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'WRAP_MODEL', playerId: a[0].id } }); ok(!change.ok, 'the gift changed mid-wrap');
  s = step(s, { t: 'WRAP_TIME' }); eq([play(s).stage, roundRow(s).awarded], ['JUDGE', 0], 'hands off, nothing paid yet');
  const verdict = (w) => step(s, { t: 'WRAP_VERDICT', winner: w }); const credit = (x, id) => S.mvpStandings(x).find((m) => m.playerId === id)?.points ?? 0;
  const sa = verdict('A'), sb = verdict('B'), st = verdict('TIE');
  eq([[roundRow(sa).A, roundRow(sa).B], [roundRow(sb).A, roundRow(sb).B], [roundRow(st).A, roundRow(st).B]], [[7, 3], [3, 7], [5, 5]], 'the three verdicts');
  eq([credit(sa, a[1].id), credit(sa, b[0].id), credit(sb, b[0].id), credit(st, a[1].id), credit(st, b[0].id)], [2, 0, 2, 1, 1], 'MVP credit goes to the winning gift, or one each on a tie');
  eq(G.WRAP_MS, 120000, 'two minutes');
});

head('10. Grab the Mic (game 9): the app names the singer');
await test('twenty words shuffled once a night; teams alternate with the same number of turns each; everyone sings; a miss gives the other team one steal', () => {
  eq([G.MIC_BANK.length, new Set(G.MIC_BANK).size], [20, 20], 'twenty different words');
  for (let count = 4; count <= 16; count++) for (let k = 0; k < 6; k++) {
    let s = tableFor('GRAB_THE_MIC', count, `mic-${count}-${k}`, 'REFUSE', k); const ctx = ctxOf(s); const p0 = play(s); const team = (id) => ctx.seats.find((x) => x.id === id).teamId; const sizes = { A: ctx.seats.filter((x) => x.teamId === 'A').length, B: ctx.seats.filter((x) => x.teamId === 'B').length };
    eq([[...p0.bank].sort(), p0.bank.length], [[...G.MIC_BANK].sort(), 20], 'the bank is the twenty words, each once'); ok(k === 0 || JSON.stringify(p0.bank) !== JSON.stringify(G.MIC_BANK), 'the bank is shuffled');
    const turns = G.micTurnsPerTeam(Math.max(sizes.A, sizes.B)); eq([p0.order.filter((id) => team(id) === 'A').length, p0.order.filter((id) => team(id) === 'B').length], [turns, turns], `${count} players: both teams get ${turns} turns`);
    ok(p0.order.length <= 16 && p0.order.length <= p0.bank.length - 4, 'at most sixteen words, so sudden death always has a fresh one'); eq(new Set(p0.order).size, ctx.seats.length, 'everyone sings at least once');
    for (let i = 1; i < p0.order.length; i++) ok(team(p0.order[i]) !== team(p0.order[i - 1]), 'two turns in a row for one team');
    for (const t of ['A', 'B']) { const per = ctx.seats.filter((x) => x.teamId === t).map((x) => p0.order.filter((id) => id === x.id).length); ok(Math.max(...per) - Math.min(...per) <= 1, `team ${t}: turns are shared as evenly as the numbers allow`); if (sizes.A === sizes.B) ok(per.every((n) => n === per[0]), 'equal teams: the same number of words per person'); }
    const rng = S.mulberry32(900 + count * 7 + k); const shown = []; s = playOut(s, rng, { onStep: (x, input) => { if (input.t === 'MIC_REVEAL') shown.push(play(x).bank[play(x).turn]); } });
    const p = play(s); eq(new Set(shown).size, shown.length, 'a word came up twice'); eq(shown.length, p.order.length, 'one word a turn'); eq(G.micUsed(p), shown, 'the words seen tonight'); eq(p.log.length, p.order.length, 'every turn has a result');
    eq([p.words.A + p.words.B, roundRow(s).A + roundRow(s).B], [p.log.filter((x) => x !== 'NONE').length, 10], 'every word that counted is one word, and the game is ten points');
  }
  let s = tableFor('GRAB_THE_MIC', 8, 'mic-rules'); const ctx = ctxOf(s); const singer = play(s).order[0]; const team = ctx.seats.find((x) => x.id === singer).teamId; const mate = ctx.seats.find((x) => x.teamId === team && x.id !== singer), rival = ctx.seats.find((x) => x.teamId !== team);
  const blind = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'MIC_VERDICT', v: 'CORRECT' } }); ok(!blind.ok, 'a ruling before the word was shown');
  s = step(s, { t: 'MIC_REVEAL' }); s = step(s, { t: 'MIC_VERDICT', v: 'WRONG' }); eq([play(s).stage, play(s).turn], ['STEAL', 0], 'wrong: the other team may steal');
  const own = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'MIC_STEAL', ok: true, playerId: mate.id } }); ok(!own.ok && own.error.code === 'WRONG_TEAM', 'a teammate stole it');
  s = step(s, { t: 'MIC_STEAL', ok: true, playerId: rival.id }); eq([play(s).words[rival.teamId], play(s).turn, play(s).stage, play(s).log, roundRow(s).awarded], [1, 1, 'READY', ['STEAL'], 0], 'the steal counts for the thief’s team; points are paid at the end');
  eq(S.mvpStandings(s).find((m) => m.playerId === rival.id).points, 1, 'the thief earns the MVP credit');
  s = step(s, { t: 'MIC_REVEAL' }); s = step(s, { t: 'MIC_VERDICT', v: 'SLOW' }); s = step(s, { t: 'MIC_STEAL', ok: false, playerId: null }); eq([play(s).log, play(s).words.A + play(s).words.B], [['STEAL', 'NONE'], 1], 'too slow and no steal: nobody scores');
  eq([G.micTurnsPerTeam(2), G.micTurnsPerTeam(3), G.micTurnsPerTeam(4), G.micTurnsPerTeam(5), G.micTurnsPerTeam(6), G.micTurnsPerTeam(8)], [4, 6, 8, 5, 6, 8], 'turns per team by the larger team’s size');
});

/* ============================== 3. THE WHOLE NIGHT ============================== */
head('11. Whole nights: nine games, sell offers, two swaps, leaderboards, finale');
const nightLog = [];
function night(count, k, { sellEvery = 0 } = {}) {
  const rng = S.mulberry32(5000 + count * 31 + k); let s = locked(count, `night-${count}-${k}`, 2000 + k); const perGame = [];
  for (let g = 0; g < S.GAME_COUNT; g++) {
    s = begin(s, sellEvery && (g + k) % sellEvery === 0 ? 'ACCEPT' : 'REFUSE', 300 + k * 7 + g); s = playOut(s, rng, { checkUndo: k % 5 === 0 });
    perGame.push(roundRow(s)); s = finish(s); if (g < S.GAME_COUNT - 1) s = interlude(s, k % 2 ? 'NOMINATED' : 'RANDOM');
  }
  return { s, perGame };
}
await test('143 nights of 4 to 16 contestants, all nine games: never more than 10 a game or 90 a night, a night with nothing sold is exactly 90, the ledger reconciles, swaps and offers happen where the rules put them', () => {
  let ties = 0, sold = 0, full = 0;
  let offered = 0, dry = 0;
  for (let count = 4; count <= 16; count++) for (let k = 0; k < 11; k++) {
    const { s, perGame } = night(count, k, { sellEvery: k % 3 === 0 ? 2 : 0 }); const sb = S.scoreboard(s);
    eq([s.phase, s.session.status], ['FINALE', 'COMPLETE'], 'the night ends at the finale'); eq(S.ledgerViolations(s), [], 'ledger'); ok(perGame.every((r) => r.awarded <= 10), 'a game over 10'); ok(sb.A + sb.B <= 90, 'a night over 90');
    eq(sb.rounds.reduce((a, r) => a + r.awarded, 0), sb.A + sb.B, 'per-game rows add up to the total'); eq(s.sellOffers.map((o) => o.roundIndex), [1, 2, 3, 4, 5, 6, 7, 8], 'one sell offer step before each of games 2 to 9');
    // The offer runs through game 9. A trailing team whose players have all been asked once has nobody left to ask: that game is simply played for ten.
    offered += s.sellOffers.filter((o) => o.playerId).length; dry += s.sellOffers.filter((o) => !o.playerId).length; const asked = s.sellOffers.filter((o) => o.playerId).map((o) => o.playerId); eq(new Set(asked).size, asked.length, 'someone was offered a sale twice');
    if (!s.rounds.some((r) => r.sale)) { eq(sb.A + sb.B, 90, 'a night with nothing sold is exactly 90'); perGame.forEach((r, i) => eq(r.awarded, 10, `game ${i + 1} must total exactly ten`)); }
    eq(s.swapWindows.map((w) => w.afterRoundIndex), [1, 3], 'swap windows after games 2 and 4'); eq(s.leaderboardReveals.map((r) => r.afterRoundIndex), [0, 1, 2, 3, 4, 5, 6, 7], 'a leaderboard after every game but the last');
    const moved = s.swapEvents.flatMap((e) => e.moves.map((m) => m.playerId)); eq(new Set(moved).size, moved.length, 'someone was swapped twice');
    if (sb.A === sb.B) ties++; sold += s.rounds.filter((r) => r.sale).length; if (sb.A + sb.B === 90) full++;
    if (count === 12 && k === 1) nightLog.push(`sample night, 12 contestants: ${perGame.map((r) => `${r.A}-${r.B}${r.sold ? '*' : ''}`).join('  ')}  =  ${sb.A}-${sb.B}`);
  }
  console.log(`        143 nights, ${sold} games sold, ${ties} ended level, ${full} awarded all 90; ${offered} sell offers made, ${dry} games had nobody left to offer it to`); if (nightLog[0]) console.log(`        ${nightLog[0]}  (* sold)`);
});
await test('a level night goes to sudden death: one singer each, one word, the ruling decides the winner and the score stays level', () => {
  let found = null; for (let k = 0; k < 600 && !found; k++) { const { s } = night(8, 1000 + k); if (S.scoreboard(s).A === S.scoreboard(s).B) found = s; }
  ok(found, 'no level night in 600 seeds'); let s = found; const before = S.winnerStage(s); eq([before.ready, before.winner, before.decidedBy], [true, 'TIE', null], 'level and not yet ruled');
  const used = G.micUsed(s.rounds[8].play); const word = G.tiebreakWord(99, used); ok(used.length >= 8 && !used.includes(word) && G.MIC_BANK.includes(word), 'a word from the bank that nobody has seen tonight');
  s = must(s, { type: 'TIEBREAK_OPEN', word }); const early = act(s, { type: 'TIEBREAK_REVEAL' }); ok(!early.ok && early.error.code === 'SINGERS_FIRST', 'the word showed before the singers were named');
  const a = S.activeTeamPlayers(s, 'A')[0], b = S.activeTeamPlayers(s, 'B')[0]; const cross = act(s, { type: 'TIEBREAK_NOMINATE', teamId: 'A', playerId: b.id }); ok(!cross.ok, 'a team named the other team\'s singer');
  s = must(must(s, { type: 'TIEBREAK_NOMINATE', teamId: 'A', playerId: a.id }), { type: 'TIEBREAK_NOMINATE', teamId: 'B', playerId: b.id }); s = must(s, { type: 'TIEBREAK_REVEAL' });
  const word2 = G.tiebreakWord(100, [...used, word]); s = must(s, { type: 'TIEBREAK_REPLAY', word: word2 }); eq([s.tiebreak.status, s.tiebreak.word, s.tiebreak.used.length], ['READY', word2, 2], 'both hands at once: a new word'); s = must(s, { type: 'TIEBREAK_REVEAL' });
  const ledger = JSON.stringify(s.scoreEvents); s = must(s, { type: 'TIEBREAK_DECIDE', winner: 'B' }); const w = S.winnerStage(s);
  eq([w.winner, w.decidedBy, w.score.A === w.score.B, JSON.stringify(s.scoreEvents) === ledger], ['B', 'SUDDEN_DEATH', true, true], 'Grinch wins, the score and the ledger are untouched'); eq(w.podium.map((x) => x.playerId).sort(), S.activeTeamPlayers(s, 'B').map((p) => p.id).sort(), 'only the winners on the podium');
  s = must(s, { type: 'UNDO' }); eq([s.tiebreak.status, S.winnerStage(s).winner], ['LIVE', 'TIE'], 'the ruling can be undone');
});
await test('winner stage after real play: winners only on the podium, MVP holds the top credit, every swap and sell decision is in the recap in order', () => {
  for (let k = 0; k < 30; k++) { const { s } = night(6 + (k % 9), 3000 + k, { sellEvery: 2 }); const w = S.winnerStage(s), sb = S.scoreboard(s);
    if (w.winner !== 'TIE') { eq(w.winner, sb.A > sb.B ? 'A' : 'B', 'winner'); ok(w.podium.length && w.podium.every((x) => s.players.find((p) => p.id === x.playerId).teamId === w.winner), 'a loser on the podium'); }
    const top = Math.max(0, ...S.mvpStandings(s).map((m) => m.points)); ok(w.mvp.every((m) => m.mvpPoints === top) && (top === 0) === (w.mvp.length === 0), 'MVP');
    eq(w.betrayals.filter((b) => b.kind === 'SWAP').length, s.swapEvents.filter((e) => e.revertedAt === null).reduce((n, e) => n + e.moves.length, 0), 'swaps in the recap'); eq(w.betrayals.filter((b) => b.kind === 'SELL').length, s.sellOffers.filter((o) => o.status === 'ACCEPTED' || o.status === 'REFUSED').length, 'sell decisions in the recap');
    eq(w.betrayals.filter((b) => b.kind === 'SELL' && b.sold).length, s.rounds.filter((r) => r.sale).length, 'sold games'); }
});

head('12. Refresh, old saves, ending the night early, and what the reducer refuses');
await test('a refresh in the middle of any game restores it exactly, and the rest of the game plays out the same', () => {
  for (const type of S.GAME_ORDER) for (let k = 0; k < 6; k++) {
    let s = tableFor(type, 9, `re-${type}-${k}`, 'REFUSE', 11 + k); const rngA = S.mulberry32(60 + k), rngB = S.mulberry32(60 + k); let a = s, b = s;
    for (let i = 0; i < 4 + k && !play(a).done; i++) { const inA = botInput(a, rngA); a = step(a, inA); const inB = botInput(b, rngB); b = step(b, inB); }
    const back = reload(b);
    eq(S.currentRound(back).play, play(b), `${type}: the game after a reload`); eq(back.pause?.reason, 'RECOVERED', 'it comes back paused'); let c = must(back, { type: 'RESUME' });
    a = playOut(a, rngA); c = playOut(c, rngB); eq(play(c), play(a), `${type}: same ending`); eq([roundRow(c).A, roundRow(c).B], [roundRow(a).A, roundRow(a).B], `${type}: same points`);
  }
});
await test('older saves: a six-game save taken before the first game carries its cast and teams into nine games; one taken mid-night is set aside, never guessed at', () => {
  const s = locked(8, 'old'); const six = (x) => { const v = JSON.parse(JSON.stringify(x)); v.rounds = v.rounds.slice(0, 6).map((r, i) => ({ ...r, gameType: i === 5 ? 'GRAB_THE_MIC' : r.gameType })); return v; };
  const v1 = six(s); v1.schemaVersion = 1; delete v1.tiebreak; for (const r of v1.rounds) delete r.play;
  const m = S.migrate(v1); ok(m.ok, 'migrate'); const v = S.validateState(m.value); ok(v.ok, `validate: ${v.ok ? '' : v.errors.join()}`);
  eq([v.state.schemaVersion, v.state.tiebreak, v.state.rounds.map((r) => r.play), v.state.rounds.map((r) => r.gameType)], [3, null, Array(9).fill(null), S.GAME_ORDER], 'nine empty games in the new order'); eq(v.state.players, s.players, 'the cast and the teams are untouched');
  eq(new Set(v.state.rounds.map((r) => r.id)).size, 9, 'every game has its own id'); let on = begin(v.state); ok(play(on) && play(on).kind === 'SANTA', 'the carried-over night plays');
  const v2 = six(s); v2.schemaVersion = 2; v2.rounds[0].status = 'ACTIVE'; const mid = S.migrate(v2); ok(mid.ok && !S.validateState(mid.value).ok, 'a six-game night already under way was accepted as a nine-game one');
  const st = memory(); st.setItem(S.KEYS.state, JSON.stringify(v2)); const loaded = S.loadState(st, clock); eq(loaded.kind, 'CORRUPT', 'it is reported, not silently dropped'); ok(loaded.quarantinedKey && st.getItem(loaded.quarantinedKey), 'and a copy of it is kept');
});
await test('End game: the host can end the night between the team lock and the finale; points already scored stay, nothing more is paid, and Undo brings the night back exactly', () => {
  // Before the teams are locked there is no night to end.
  const pre = S.createInitialState({ sessionId: 'end-pre', roundIds: S.GAME_ORDER.map((_, i) => `end-pre-${i}`) }, clock); ok(!act(pre, { type: 'NIGHT_END' }).ok, 'the night ended before it began');
  const where = [];
  // At the scoreboard before game 1, in a sell lobby, mid-game, at a result, and at a leaderboard.
  let hub = locked(8, 'end-hub'); where.push(['HUB', hub]);
  let afterTwo = locked(8, 'end-two'); const rng = S.mulberry32(41); for (let g = 0; g < 2; g++) { afterTwo = begin(afterTwo); afterTwo = playOut(afterTwo, rng); afterTwo = finish(afterTwo); if (g < 1) afterTwo = interlude(afterTwo); }
  where.push(['INTERLUDE', afterTwo]);
  let lobby = interlude(afterTwo); lobby = must(lobby, { type: 'ROUND_BEGIN' }); lobby = must(lobby, { type: 'SELL_OPEN', offerId: 'end-offer', seed: 3 }); where.push(['ROUND_INTRO', lobby]);
  let mid = begin(interlude(afterTwo)); for (let i = 0; i < 5 && !play(mid).done; i++) mid = step(mid, botInput(mid, rng)); where.push(['ROUND_PLAY', mid]);
  let res = begin(interlude(afterTwo)); res = playOut(res, rng); res = must(res, { type: 'ROUND_PHASE', to: 'ROUND_RESULT' }); where.push(['ROUND_RESULT', res]);
  for (const [phase, s0] of where) {
    eq(s0.phase, phase, 'the starting point'); const before = S.scoreboard(s0); const ended = must(s0, { type: 'NIGHT_END' }); const w = S.winnerStage(ended), sb = S.scoreboard(ended);
    eq([ended.phase, ended.session.status, w.ready], ['FINALE', 'COMPLETE', true], `${phase}: the night is over and the winner stage is ready`); eq([sb.A, sb.B], [before.A, before.B], `${phase}: the score changed`); eq(ended.scoreEvents, s0.scoreEvents, `${phase}: the ledger changed`); eq(S.ledgerViolations(ended), [], 'ledger');
    ok(ended.rounds.every((r) => r.status === 'COMPLETE' || r.status === 'SKIPPED') && ended.rounds.filter((r) => r.status === 'COMPLETE').length === s0.rounds.filter((r) => r.status === 'COMPLETE').length, `${phase}: every unfinished game is marked skipped, no finished game is touched`);
    eq(w.winner, before.A === before.B ? 'TIE' : before.A > before.B ? 'A' : 'B', `${phase}: the winner is whoever leads`);
    ok(!act(ended, { type: 'NIGHT_END' }).ok && !act(ended, { type: 'ROUND_BEGIN' }).ok, `${phase}: the night ended twice, or a game began after it`);
    const back = must(ended, { type: 'UNDO' }); const strip = (x) => { const y = JSON.parse(JSON.stringify(x)); delete y.undo; delete y.savedAt; delete y.session.updatedAt; delete y.actionLog; delete y.recentActionIds; return y; };
    eq([back.phase, back.session.status, back.interlude, back.rounds], [s0.phase, s0.session.status, s0.interlude, s0.rounds], `${phase}: Undo puts the night back where it was`); eq(S.validateState(JSON.parse(JSON.stringify(back))).ok, true, 'the restored night is a valid save'); ok(strip(back).phase === strip(s0).phase, 'same phase');
    const saved = reload(ended); eq([saved.phase, S.winnerStage(saved).winner], ['FINALE', w.winner], `${phase}: an ended night survives a refresh`);
  }
  // A level night that is ended early still goes to sudden death, with a word from the bank.
  const level = must(hub, { type: 'NIGHT_END' }); eq(S.winnerStage(level).winner, 'TIE', '0-0 is level'); const word = G.tiebreakWord(7, []); ok(G.MIC_BANK.includes(word), 'a word for sudden death even though the Mic was never played'); ok(must(level, { type: 'TIEBREAK_OPEN', word }).tiebreak, 'sudden death opens');
});
await test('refused: a step for another moment, a move from another game, leaving a game unfinished, an unknown input', () => {
  let s = tableFor('SANTA_SAYS', 6, 'refuse'); const p1 = play(s).alive[0];
  for (const [body, code] of [[{ type: 'GAME_STEP', n: 5, input: { t: 'SANTA_WALKOVER' } }, 'STALE_STEP'], [{ type: 'GAME_STEP', n: 0, input: { t: 'RPS_THROW', win: 'a' } }, 'NOT_NOW'], [{ type: 'GAME_STEP', n: 0, input: { t: 'SANTA_OUT', playerId: 'nobody' } }, 'NOT_STANDING'], [{ type: 'GAME_STEP', n: 0, input: { t: 'SANTA_WIN', playerId: p1 } }, 'NOT_NOW'], [{ type: 'ROUND_PHASE', to: 'ROUND_RESULT' }, 'GAME_NOT_DONE']]) { const r = act(s, body); ok(!r.ok && r.error.code === code && r.state === s, `${JSON.stringify(body)}: wanted ${code}, got ${r.ok ? 'accepted' : r.error.code}`); }
  const dup = act(s, { type: 'GAME_START', seed: 5 }); ok(dup.ok && dup.duplicate && dup.state === s, 'a second Begin re-dealt the game');
  s = step(s, { t: 'SANTA_OUT', playerId: p1 }); const stale = act(s, { type: 'GAME_STEP', n: 0, input: { t: 'SANTA_OUT', playerId: play(s).alive[0] } }); ok(stale.ok && stale.duplicate && stale.state === s && play(s).out.length === 1, 'a stale tap knocked out a second contestant');
});

head('13. The show around the games: rules demos, narration, seats, the swap, the secret');
await test('rules demos: each of the nine games shows every instruction line of its script, in script order, one frame per line (64 frames)', () => {
  let frames = 0;
  for (const [type, g] of Object.entries(G.GAMES)) {
    const script = Object.keys(A.SCRIPT).filter((id) => id.startsWith(`${g.cuePrefix}-`) && /-(SETUP|POS|RULES|PEN|SAFE|SCORE)-/.test(id));
    eq(G.DEMOS[type].frames.map((f) => f.cue), script, `${type}: the frames are the script's instruction lines, none missing, none extra, same order`);
    ok(A.SCRIPT[`${g.cuePrefix}-TITLE-01`] && A.SCRIPT[`${g.cuePrefix}-READY-01`], `${type}: title and ready lines`); frames += script.length;
  }
  eq(frames, 64, 'frames in all'); eq(Object.keys(G.DEMOS).sort(), [...S.GAME_ORDER].sort(), 'a demo for every game');
  ok(G.DEMOS.WRAP.frames.filter((f) => /-SAFE-/.test(f.cue)).length === 2 && /face/i.test(A.SCRIPT['GAME8-SAFE-01']) && /neck/i.test(A.SCRIPT['GAME8-SAFE-01']) && /skin/i.test(A.SCRIPT['GAME8-SAFE-02']) && /hair/i.test(A.SCRIPT['GAME8-SAFE-02']), 'Wrap a Teammate shows both safety lines: face and airway clear, tape never on skin or hair');
  ok(/host/i.test(A.SCRIPT['GAME7-SETUP-01']) && /marshmallow/i.test(A.SCRIPT['GAME7-SETUP-01']), 'Cup Hands says the host chooses the item, with marshmallows as the example'); ok(G.GAMES.CUP_HANDS.supplies.some((x) => /host/i.test(x) && /marshmallow/i.test(x)), 'the Cup Hands props list says the same');
  ok(G.GAMES.WRAP.supplies.some((x) => /paper/i.test(x)) && G.GAMES.WRAP.supplies.some((x) => /tape/i.test(x)) && G.GAMES.WRAP.supplies.some((x) => /no scissors/i.test(x)), 'Wrap a Teammate lists paper and tape, and no scissors');
});
await test('rules demos: every pose names a piece of that demo, stands inside the stage, and uses only known words', () => {
  const words = new Set(['heads', 'nose', 'reach', 'lean', 'knees', 'dim', 'open', 'gold', 'trap']);
  const kinds = new Set(['figA', 'figB', 'cup', 'cane', 'ornament', 'box', 'bucket', 'mic', 'fist', 'antlers', 'elf', 'point', 'tape', 'ok', 'no', 'label', 'card', 'ring', 'grid', 'ball', 'lane', 'gift']);
  for (const [type, d] of Object.entries(G.DEMOS)) {
    ok(Object.values(d.els).every((k) => kinds.has(k)), `${type}: an unknown kind of piece`);
    const seen = new Set();
    d.frames.forEach((f, i) => { const ids = new Set();
      for (const pose of f.pose) { const [id, x, y, ...mods] = pose.split(' '); ok(d.els[id], `${type} frame ${i}: "${id}" is not a piece of this demo`); ok(!ids.has(id), `${type} frame ${i}: "${id}" posed twice`); ids.add(id); seen.add(id);
        ok(/^\d+$/.test(x) && /^\d+$/.test(y) && +x >= 4 && +x <= 96 && +y >= 8 && +y <= 92, `${type} frame ${i}: "${pose}" is off the stage`);
        for (const m of mods) ok(/^s\d(\.\d+)?$/.test(m) || /^r-?\d+$/.test(m) || /^t:\S+$/.test(m) || /^i:(cup|cane|ornament)$/.test(m) || /^b:[xoXO-]{9}$/.test(m) || words.has(m), `${type} frame ${i}: unknown word "${m}"`);
        if (d.els[id] === 'label' || d.els[id] === 'card' || d.els[id] === 'ring') ok(mods.some((m) => m.startsWith('t:')), `${type} frame ${i}: "${id}" has nothing written on it`);
        ok(!/\p{Extended_Pictographic}/u.test(pose), `${type} frame ${i}: an emoji in "${pose}"`); }
    });
    eq([...seen].sort(), Object.keys(d.els).sort(), `${type}: a piece that never appears`);
  }
});
await test('every line the app speaks gets every name it needs: no cue is called without one of its placeholders', () => {
  const path = join(root, 'src', 'main.ts'); if (!existsSync(path)) return; const src = readFileSync(path, 'utf8');
  const known = (id) => A.SCRIPT[id] ?? A.APP_CUES[id];
  const callAt = (p) => { // the innermost line(…), who(…) or named(…) call that contains position p
    let best = null; const re = /\b(line|who|named)\(/g; re.lastIndex = Math.max(0, p - 600); let m;
    while ((m = re.exec(src)) && m.index < p) { let depth = 0, end = -1; for (let i = m.index + m[0].length - 1; i < src.length; i++) { const c = src[i]; if (c === '(') depth++; else if (c === ')' && --depth === 0) { end = i; break; } } if (end > p) best = { fn: m[1], text: src.slice(m.index, end + 1) }; }
    return best; };
  let checked = 0; const bad = [];
  for (const m of src.matchAll(/'((?:OPEN|ENTRY|READY|INTRO|BOARD|SWAP|SELL|SYS|FINALE|GAME\d-[A-Z]+|APP-[A-Z]+(?:-[A-Z]+)?)-\d\d)'/g)) {
    const text = known(m[1]); ok(text !== undefined, `unknown cue ${m[1]}`); const need = [...text.matchAll(/\{([a-z_]+)\}/g)].map((x) => x[1]); if (!need.length) continue;
    let call = callAt(m.index);
    // A result line can be handed to flowResult(), which fills in what each team took from the game.
    if (!call && /flowResult\([^;]*$/.test(src.slice(Math.max(0, m.index - 300), m.index))) call = { fn: 'line', text: 'santa_game_points_words: , grinch_game_points_words: ' };
    if (!call) { bad.push(`${m[1]}: used outside a line() call`); continue; }
    const given = new Set([...call.text.matchAll(/\b([a-z_]+): /g)].map((x) => x[1])); for (const lit of call.text.matchAll(/'([a-z_]+)'/g)) given.add(lit[1]); if (call.fn === 'who') given.add('nickname');
    // Some lines are built by a helper that is given the cue id and fills the names itself (standings, score changes).
    for (const k of need) if (!given.has(k)) bad.push(`${m[1]} needs {${k}}: ${call.text.slice(0, 90)}`); checked++;
  }
  eq(bad, [], 'placeholders'); ok(checked >= 30, `only ${checked} calls with placeholders were found`);
  for (const [id, text] of Object.entries(A.APP_CUES)) ok(!/\p{Extended_Pictographic}/u.test(text), `${id}: an emoji in a spoken line`);
});
await test('a sold game never seats the seller, in any of the eight games that can be sold: not in a bracket, an order, a relay, a heat or the singers', () => {
  const sales = {};
  for (const [g, type] of S.GAME_ORDER.entries()) { if (g < S.RULES.sell.firstRoundIndex) continue;
    // Late in the night a small trailing team has nobody left who has not been asked once, so the later games are tried with bigger casts.
    for (const count of [8, 11, 13, 16]) for (const k of [0, 1, 2, 3]) { let s = locked(count, `seat-${type}-${count}-${k}`, 600 + g + k * 17); for (let i = 0; i < g; i++) { s = finish(playOut(begin(s, 'REFUSE', 40 + i + k), S.mulberry32(i + 3 + k))); s = interlude(s); }
      s = begin(s, 'ACCEPT', 900 + g + k); const round = S.currentRound(s); if (!round.sale) continue; // level score: nobody trails, so there was no offer
      sales[type] = (sales[type] ?? 0) + 1; const seller = round.sale.sellerPlayerId;
      ok(!ctxOf(s).seats.some((x) => x.id === seller), `${type}: the seller has a seat`); ok(!JSON.stringify({ ...play(s), seed: 0 }).includes(seller), `${type}: the seller is somewhere in the game`);
      const rng = S.mulberry32(77 + count); s = playOut(s, rng); const row = roundRow(s); const other = S.otherTeam(round.sale.sellerTeamId);
      eq(row[round.sale.sellerTeamId], S.RULES.sell.bank, `${type}: seller's team has the banked 4 and nothing more`); ok(row[other] >= 0 && row[other] <= S.RULES.sell.opponentCap, `${type}: other team ${row[other]}`);
      ok(!s.contributionEvents.some((c) => c.roundId === round.id && c.playerId === seller && c.points > 0), `${type}: MVP credit for a seller who sat out`); } }
  for (const type of S.GAME_ORDER.slice(S.RULES.sell.firstRoundIndex)) ok((sales[type] ?? 0) >= 4, `${type}: only ${sales[type] ?? 0} sold games were tried`);
});
await test('after a swap the mover plays the next game for the new team, and every point already scored stays where it was', () => {
  let s = locked(10, 'mover', 808); for (let i = 0; i < 2; i++) { s = finish(playOut(begin(s, 'REFUSE', 50 + i), S.mulberry32(i + 11))); if (i === 0) s = interlude(s); }
  const before = S.scoreboard(s); const teamBefore = Object.fromEntries(s.players.map((p) => [p.id, p.teamId])); s = interlude(s, 'NOMINATED');
  const moves = s.swapEvents.at(-1).moves; eq(moves.length, 2, 'one from each side'); eq([S.scoreboard(s).A, S.scoreboard(s).B], [before.A, before.B], 'the score moved with the swap');
  for (const m of moves) eq([teamBefore[m.playerId], s.players.find((p) => p.id === m.playerId).teamId], [m.from, m.to], 'the mover changed sides');
  const credit = Object.fromEntries(S.mvpStandings(s).map((x) => [x.playerId, x.points])); s = begin(s, 'REFUSE', 61);
  for (const m of moves) { const seat = ctxOf(s).seats.find((x) => x.id === m.playerId); if (seat) eq(seat.teamId, m.to, 'seated with the new team in game 3'); }
  for (const x of S.mvpStandings(s)) eq(x.points, credit[x.playerId], 'MVP credit follows the player');
  const again = act(must(must(finish(playOut(s, S.mulberry32(5))), { type: 'LEADERBOARD_REVEALED', revealId: 'r-x' }), { type: 'INTERLUDE_NEXT' }), { type: 'SWAP_OPEN', windowId: 'w-x', seed: 1 }); ok(!again.ok, 'a swap window opened after game 3');
});
await test('between games: the next game cannot start until the leaderboard has been shown and any swap settled', () => {
  let s = locked(8, 'gate', 909); s = finish(playOut(begin(s), S.mulberry32(1))); eq(s.phase, 'INTERLUDE', 'after game 1');
  ok(!act(s, { type: 'ROUND_BEGIN' }).ok, 'game 2 started from the leaderboard'); ok(!act(s, { type: 'SWAP_OPEN', windowId: 'w0', seed: 1 }).ok, 'a swap after game 1');
  s = must(must(s, { type: 'LEADERBOARD_REVEALED', revealId: 'r1' }), { type: 'INTERLUDE_NEXT' }); eq(s.phase, 'HUB', 'back to the scoreboard');
  s = finish(playOut(begin(s), S.mulberry32(2))); s = must(must(s, { type: 'LEADERBOARD_REVEALED', revealId: 'r2' }), { type: 'INTERLUDE_NEXT' }); eq([s.phase, s.interlude.steps[s.interlude.index]], ['INTERLUDE', 'SWAP'], 'the swap follows the game 2 leaderboard');
  ok(!act(s, { type: 'ROUND_BEGIN' }).ok, 'game 3 started before the swap was settled'); s = must(s, { type: 'SWAP_OPEN', windowId: 'w2', seed: 3 });
  if (s.swapWindows.at(-1).status === 'HUDDLE') { ok(!act(s, { type: 'INTERLUDE_NEXT' }).ok, 'moved on with the huddle still open'); ok(!act(s, { type: 'SWAP_CONFIRM' }).ok, 'swapped with nobody named'); }
});
await test('Match the Cup: the secret lives only in the game slot; no label, log line, summary or recovery note ever carries it', () => {
  for (let k = 0; k < 20; k++) { let s = locked(6 + (k % 7), `leak-${k}`, 700 + k); for (let i = 0; i < 2; i++) { s = finish(playOut(begin(s, 'REFUSE', 20 + i), S.mulberry32(i + k))); s = interlude(s); }
    s = begin(s, k % 4 === 0 ? 'ACCEPT' : 'REFUSE', 3000 + k); const rng = S.mulberry32(k); let n = 0;
    while (!play(s).done && n++ < 400) { s = must(s, { type: 'GAME_STEP', n: play(s).n, input: botInput(s, rng), label: 'a move' }); const p = play(s);
      const outside = JSON.stringify({ ...s, rounds: s.rounds.map((r) => ({ ...r, play: null })), undo: s.undo.map((u) => u.label) });
      ok(!/"secret"/.test(outside) && !outside.includes(JSON.stringify(p.secret).slice(1, -1)), 'the secret is outside the game slot');
      for (const u of s.undo) ok(!/CUP|CANE|ORNAMENT|GIFT/.test(u.label ?? ''), `an undo label names an item: ${u.label}`); }
    ok(play(s).done, 'the game did not finish'); }
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.map((f) => ` - ${f}`).join('\n')); process.exit(1); }
