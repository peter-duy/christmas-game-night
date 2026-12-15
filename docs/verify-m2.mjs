#!/usr/bin/env node
/* The North Pole Games — docs/verify-m2.mjs
   Milestone 2 proof suite: the six games, sold games, swaps, the leaderboard
   steps, sudden death and the winner stage. Plain Node 20+, no dependencies.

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
    case 'SANTA': { const free = ctx.seats.filter((x) => !p.benchedNow.includes(x.id)); if (r < 0.12) return { t: 'SANTA_EARLY', playerId: pick(ctx.seats).id }; if (r < 0.2) return { t: 'SANTA_WRONG', playerId: pick(ctx.seats).id }; if (r < 0.27) return { t: 'SANTA_REPLAY' }; return { t: 'SANTA_WIN', playerId: pick(free).id }; }
    case 'RPS': return { t: 'RPS_THROW', win: r < 0.25 ? 'tie' : r < 0.62 ? 'a' : 'b' };
    case 'CUP': { if (p.turn === null) return { t: 'CUP_ORDER', first: r < 0.5 }; if (p.crediting) return { t: 'CUP_CREDIT', playerId: r < 0.3 ? null : pick(ctx.seats.filter((x) => x.teamId === p.crediting)).id }; if (p.picks.length === 2) return { t: 'CUP_RESOLVE' }; return { t: 'CUP_PICK', box: pick(p.owner.map((_, b) => b).filter((b) => p.owner[b] === null && !p.picks.includes(b))) }; }
    case 'SNIPER': return { t: 'SNIPER_THROW', r: r < 0.45 ? 'HIT' : r < 0.85 ? 'MISS' : 'FAULT' };
    case 'TD': return G.tdCurrent(p) ? { t: 'TD_MARK', tenths: r < 0.2 ? null : 40 + Math.floor(rng() * 360), confirmFar: true } : { t: 'TD_REVEAL' };
    case 'MIC': {
      const free = ctx.seats.filter((x) => !p.frozenNow.includes(x.id));
      if (p.stage === 'READY') return r < 0.15 ? { t: 'MIC_EARLY', playerId: pick(ctx.seats).id } : { t: 'MIC_REVEAL' };
      if (p.stage === 'LIVE') return r < 0.1 || !free.length ? { t: 'MIC_TIMEOUT' } : r < 0.18 ? { t: 'MIC_SIMUL' } : { t: 'MIC_GRAB', playerId: pick(free).id };
      if (p.stage === 'SING') return r < 0.55 ? { t: 'MIC_VERDICT', v: 'CORRECT' } : r < 0.75 ? { t: 'MIC_VERDICT', v: 'WRONG' } : r < 0.9 ? { t: 'MIC_VERDICT', v: 'SLOW' } : { t: 'MIC_SIMUL' };
      const thieves = ctx.seats.filter((x) => x.teamId !== ctx.seats.find((y) => y.id === p.grabber).teamId);
      return r < 0.5 ? { t: 'MIC_STEAL', ok: true, playerId: r < 0.15 ? null : pick(thieves).id } : { t: 'MIC_STEAL', ok: false, playerId: null };
    }
  }
}
/** What the game is worth by its own rules, recomputed from the tallies without trusting play.raw. */
function normalSplit(s) {
  const p = play(s), ctx = ctxOf(s); const team = (id) => ctx.seats.find((x) => x.id === id)?.teamId ?? null;
  switch (p.kind) {
    case 'SANTA': return G.santaSaysPoints(p.wins.filter((w) => w.teamId === 'A').length, p.wins.filter((w) => w.teamId === 'B').length);
    case 'RPS': { const semis = p.rounds.length >= 2 ? p.rounds.at(-2).filter((m) => !m.bye).map((m) => team(m.winner === m.a ? m.b : m.a)) : []; return G.rpsPoints(team(p.champion), team(p.runnerUp), semis); }
    case 'CUP': return G.matchTheCupPoints(p.pairs.A, p.pairs.B);
    case 'SNIPER': { const a = G.sniperTally(p, ctx, 'A'), b = G.sniperTally(p, ctx, 'B'); return G.sniperPoints(a.hits, a.attempts, b.hits, b.attempts); }
    case 'TD': return G.touchdownsPoints(G.tdAverage(p, ctx, 'A'), G.tdAverage(p, ctx, 'B'));
    case 'MIC': return G.micPoints(p.words.A, p.words.B, p.finalWord);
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
head('1. All six games under a seeded bot: ledger, pool, double taps and Undo after every step');
for (const type of S.GAME_ORDER) {
  await test(`${G.GAMES[type].title}: 4 to 14 contestants x 12 seeds, unsold: the ledger ends exactly on the rules`, () => {
    let games = 0, steps = 0; const totals = new Set();
    for (let count = 4; count <= 14; count++) for (let k = 0; k < 12; k++) {
      const rng = S.mulberry32(count * 1000 + k);
      let s = tableFor(type, count, `u-${type}-${count}-${k}`, 'REFUSE', 31 + k);
      s = playOut(s, rng, { checkUndo: k % 3 === 0, onStep: () => steps++ });
      const want = normalSplit(s), row = roundRow(s); eq([row.A, row.B], [want.A, want.B], `${count} players seed ${k}: ledger vs rules`); eq(play(s).raw, want, 'play.raw agrees with the rules'); ok(want.A + want.B <= 10, 'more than 10');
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
head('2. Santa Says');
await test('sequences: hands on heads first, 4 to 7 more commands, never the same twice running, gaps 700-1800 ms, then the real grab', () => {
  let traps = 0, trapGrabs = 0, n = 0;
  for (let seed = 1; seed <= 400; seed++) for (let grab = 0; grab < 5; grab++) {
    const item = G.SANTA_ITEMS[(seed + grab) % 3]; const q = G.santaSequence(seed, grab, seed % 3, item); n++;
    eq([q[0].kind, q[0].command, q[0].says], ['MOVE', 0, true], 'opens with hands on heads'); ok(q.length >= 6 && q.length <= 9, `length ${q.length}`);
    const last = q.at(-1); eq([last.kind, last.item, last.says], ['GRAB', item, true], 'ends on the real grab'); ok(q.filter((c) => c.kind === 'GRAB').length === 1, 'one real grab');
    for (let i = 1; i < q.length; i++) { ok(q[i].gapMs >= 700 && q[i].gapMs <= 1800, `gap ${q[i].gapMs}`); if (q[i].kind === 'MOVE' && q[i - 1].kind === 'MOVE') ok(q[i].command !== q[i - 1].command, 'a command repeated'); if (!q[i].says) traps++; if (q[i].kind === 'TRAP_GRAB') trapGrabs++; }
    eq(G.santaSequence(seed, grab, seed % 3, item), q, 'the same inputs give the same sequence'); ok(JSON.stringify(G.santaSequence(seed, grab, (seed % 3) + 1, item)) !== JSON.stringify(q), 'a replay must be a fresh sequence');
  }
  ok(traps > n && trapGrabs > n / 4, 'too few traps to be a game'); console.log(`        ${n} sequences, ${traps} traps, ${trapGrabs} of them fake grabs`);
});
await test('five grabs, two points each; items balanced 2-2-1; a false start sits out this grab, a wrong item the next one only', () => {
  let s = tableFor('SANTA_SAYS', 8, 'santa'); const ctx = ctxOf(s); const [p1, p2, p3] = ctx.seats;
  eq([...play(s).items].sort().join(), [...new Set(play(s).items)].length === 3 ? [...play(s).items].sort().join() : 'unbalanced', 'all three items appear'); ok(Math.max(...G.SANTA_ITEMS.map((i) => play(s).items.filter((x) => x === i).length)) === 2, 'no item more than twice');
  s = step(s, { t: 'SANTA_EARLY', playerId: p1.id }); const r = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'SANTA_WIN', playerId: p1.id } }); ok(!r.ok && r.error.code === 'BENCHED', 'a benched contestant took the grab');
  s = step(s, { t: 'SANTA_REPLAY' }); eq([play(s).grab, play(s).attempt, roundRow(s).awarded], [0, 1, 0], 'a replay scores nothing'); ok(play(s).benchedNow.includes(p1.id), 'the bench survives a replay');
  s = step(s, { t: 'SANTA_WRONG', playerId: p2.id }); s = step(s, { t: 'SANTA_WIN', playerId: p3.id }); eq([play(s).benchedNow, roundRow(s)[p3.teamId]], [[p2.id], 2], 'p1 is back, p2 sits out grab two');
  s = step(s, { t: 'SANTA_WIN', playerId: p1.id }); eq(play(s).benchedNow, [], 'p2 is back for grab three'); for (let i = 0; i < 3; i++) s = step(s, { t: 'SANTA_WIN', playerId: p2.id });
  ok(play(s).done && roundRow(s).awarded === 10, 'ten points'); eq(S.mvpStandings(s).find((m) => m.playerId === p2.id).points, 3, 'one MVP credit a grab');
  let t = tableFor('SANTA_SAYS', 4, 'amnesty'); for (const x of ctxOf(t).seats) t = step(t, { t: 'SANTA_EARLY', playerId: x.id }); eq(play(t).benchedNow, [], 'with everyone benched, Santa forgives');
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
  let s = locked(8, 'trail'); s = begin(s); s = step(s, { t: 'SANTA_WIN', playerId: ctxOf(s).seats.find((x) => x.teamId === 'B').id }); const rng = S.mulberry32(5); s = playOut(s, rng); const sb = S.scoreboard(s); const behind = sb.A < sb.B ? 'A' : 'B';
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

head('6. Christmas Touchdowns');
await test('two attempts, second in reverse order, best counts; distances validated; averages decide 7-3 or 5-5 within an inch; placement credit 3-2-1', () => {
  let s = tableFor('TOUCHDOWNS', 6, 'td'); const ctx = ctxOf(s), p0 = play(s), n = p0.order.length; const team = (id) => ctx.seats.find((x) => x.id === id).teamId;
  for (const [bad, code] of [[0, 'BAD_DISTANCE'], [-5, 'BAD_DISTANCE'], [14.5, 'BAD_DISTANCE'], [1801, 'BAD_DISTANCE']]) { const r = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'TD_MARK', tenths: bad } }); ok(!r.ok && r.error.code === code && r.state === s, `${bad} was accepted`); }
  const dist = Object.fromEntries(p0.order.map((id, i) => [id, 200 + i * 10])); const turns = [];
  for (let i = 0; i < n; i++) { turns.push(G.tdCurrent(play(s))); s = step(s, { t: 'TD_MARK', tenths: i === 0 ? null : dist[p0.order[i]] }); }
  eq(turns.map((t) => t.playerId), p0.order, 'first attempts in order'); const far = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'TD_MARK', tenths: 600 } }); ok(!far.ok && far.error.code === 'FAR', 'a distance two feet past the best needs a second look');
  const second = []; for (let i = 0; i < n; i++) { const cur = G.tdCurrent(play(s)); second.push(cur.playerId); eq(cur.attempt, 2, 'second attempt'); s = step(s, { t: 'TD_MARK', tenths: cur.playerId === p0.order[0] ? dist[cur.playerId] : cur.playerId === p0.order[1] ? 100 : null }); }
  eq(second, [...p0.order].reverse(), 'second attempts in reverse'); eq(G.tdBest(play(s), p0.order[1]), dist[p0.order[1]], 'the best of two counts'); eq(roundRow(s).awarded, 0, 'hidden until the reveal');
  const shown = []; while (!play(s).done) { s = step(s, { t: 'TD_REVEAL' }); shown.push(G.tdRanking(play(s))[play(s).revealed - 1]); } eq(shown.map((id) => G.tdBest(play(s), id)), [...shown.map((id) => G.tdBest(play(s), id))].sort((x, y) => x - y), 'revealed shortest first');
  const avg = (t) => { const ids = p0.order.filter((id) => team(id) === t); return ids.reduce((a, id) => a + dist[id], 0) / ids.length / 10; }; const want = G.touchdownsPoints(avg('A'), avg('B')); eq([roundRow(s).A, roundRow(s).B], [want.A, want.B], 'team averages');
  const mvp = Object.fromEntries(S.mvpStandings(s).map((m) => [m.playerId, m.points])); const top = [...p0.order].sort((x, y) => dist[y] - dist[x]); eq([mvp[top[0]], mvp[top[1]], mvp[top[2]], mvp[top[3]] ?? 0], [3, 2, 1, 0], 'placement credit');
  eq([G.touchdownsPoints(20, 19.2), G.touchdownsPoints(20, 18.9), G.touchdownsPoints(12, 30)], [{ A: 5, B: 5 }, { A: 7, B: 3 }, { A: 3, B: 7 }], 'within an inch is level');
});

head('7. Grab the Mic');
await test('nine words: four easy, four medium, one hard worth two; no word twice; wrong or slow freezes the singer and offers a steal', () => {
  for (let k = 0; k < 80; k++) { let s = tableFor('GRAB_THE_MIC', 6 + (k % 6), `mic-${k}`, 'REFUSE', k); const tiers = []; const rng = S.mulberry32(900 + k);
    s = playOut(s, rng, { onStep: (x) => { const p = play(x); if (!p.done && p.stage === 'READY') tiers[p.round] = Object.keys(G.MIC_WORDS).find((t) => G.MIC_WORDS[t].includes(p.word)); } });
    const p = play(s); eq(new Set(p.used).size, p.used.length, 'a word came up twice'); ok(p.used.length >= 9, 'nine words'); tiers.forEach((t, i) => { if (t) eq(t, G.micTier(i), `tier of round ${i + 1}`); }); ok(p.words.A + p.words.B <= 8 && roundRow(s).awarded <= 10, 'pool');
    eq([roundRow(s).A, roundRow(s).B], [p.words.A + (p.finalWord === 'A' ? 2 : 0), p.words.B + (p.finalWord === 'B' ? 2 : 0)], 'a point a word, two for the last'); }
  let s = tableFor('GRAB_THE_MIC', 8, 'mic-rules'); const ctx = ctxOf(s); const a1 = ctx.seats.find((x) => x.teamId === 'A'), b1 = ctx.seats.find((x) => x.teamId === 'B');
  const early = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'MIC_GRAB', playerId: a1.id } }); ok(!early.ok, 'a grab before the word is not a grab');
  s = step(s, { t: 'MIC_EARLY', playerId: b1.id }); s = step(s, { t: 'MIC_REVEAL' }); const frozen = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'MIC_GRAB', playerId: b1.id } }); ok(!frozen.ok && frozen.error.code === 'FROZEN', 'frozen this round');
  s = step(s, { t: 'MIC_GRAB', playerId: a1.id }); s = step(s, { t: 'MIC_VERDICT', v: 'WRONG' }); eq([play(s).stage, play(s).frozenNext], ['STEAL', [a1.id]], 'wrong: steal for the other team, singer frozen next round');
  const own = act(s, { type: 'GAME_STEP', n: play(s).n, input: { t: 'MIC_STEAL', ok: true, playerId: a1.id } }); ok(!own.ok, 'the singer stole from themselves'); s = step(s, { t: 'MIC_STEAL', ok: true, playerId: b1.id });
  eq([roundRow(s).B, play(s).round, play(s).frozenNow], [1, 1, [a1.id]], 'stolen point, next round, a1 frozen now'); s = step(s, { t: 'MIC_REVEAL' }); const w1 = play(s).word; s = step(s, { t: 'MIC_SIMUL' }); ok(play(s).word !== w1 && play(s).stage === 'READY' && play(s).round === 1, 'both hands: same round, new word');
  s = step(s, { t: 'MIC_REVEAL' }); s = step(s, { t: 'MIC_TIMEOUT' }); eq([play(s).round, play(s).frozenNow, roundRow(s).awarded], [2, [], 1], 'nobody moved: next word, the freeze has lifted');
});

/* ============================== 3. THE WHOLE NIGHT ============================== */
head('8. Whole nights: six games, sell offers, two swaps, leaderboards, finale');
const nightLog = [];
function night(count, k, { sellEvery = 0 } = {}) {
  const rng = S.mulberry32(5000 + count * 31 + k); let s = locked(count, `night-${count}-${k}`, 2000 + k); const perGame = [];
  for (let g = 0; g < 6; g++) {
    s = begin(s, sellEvery && (g + k) % sellEvery === 0 ? 'ACCEPT' : 'REFUSE', 300 + k * 7 + g); s = playOut(s, rng, { checkUndo: k % 5 === 0 });
    perGame.push(roundRow(s)); s = finish(s); if (g < 5) s = interlude(s, k % 2 ? 'NOMINATED' : 'RANDOM');
  }
  return { s, perGame };
}
await test('120 nights of 4 to 14 contestants: never more than 10 a game or 60 a night, the ledger reconciles, swaps and offers happen where the rules put them', () => {
  let ties = 0, sold = 0, full = 0;
  for (let count = 4; count <= 14; count++) for (let k = 0; k < 11; k++) {
    const { s, perGame } = night(count, k, { sellEvery: k % 3 === 0 ? 2 : 0 }); const sb = S.scoreboard(s);
    eq([s.phase, s.session.status], ['FINALE', 'COMPLETE'], 'the night ends at the finale'); eq(S.ledgerViolations(s), [], 'ledger'); ok(perGame.every((r) => r.awarded <= 10), 'a game over 10'); ok(sb.A + sb.B <= 60, 'a night over 60');
    eq(sb.rounds.reduce((a, r) => a + r.awarded, 0), sb.A + sb.B, 'per-game rows add up to the total'); eq(s.sellOffers.map((o) => o.roundIndex), [1, 2, 3, 4, 5], 'one sell offer before each of games 2 to 6');
    eq(s.swapWindows.map((w) => w.afterRoundIndex), [1, 3], 'swap windows after games 2 and 4'); eq(s.leaderboardReveals.map((r) => r.afterRoundIndex), [0, 1, 2, 3, 4], 'a leaderboard after every game but the last');
    const moved = s.swapEvents.flatMap((e) => e.moves.map((m) => m.playerId)); eq(new Set(moved).size, moved.length, 'someone was swapped twice');
    if (sb.A === sb.B) ties++; sold += s.rounds.filter((r) => r.sale).length; if (sb.A + sb.B === 60) full++;
    if (count === 12 && k === 1) nightLog.push(`sample night, 12 contestants: ${perGame.map((r) => `${r.A}-${r.B}${r.sold ? '*' : ''}`).join('  ')}  =  ${sb.A}-${sb.B}`);
  }
  console.log(`        121 nights, ${sold} games sold, ${ties} ended level, ${full} awarded all 60`); if (nightLog[0]) console.log(`        ${nightLog[0]}  (* sold)`);
});
await test('a level night goes to sudden death: one singer each, one word, the ruling decides the winner and the score stays level', () => {
  let found = null; for (let k = 0; k < 400 && !found; k++) { const { s } = night(8, 1000 + k); if (S.scoreboard(s).A === S.scoreboard(s).B) found = s; }
  ok(found, 'no level night in 400 seeds'); let s = found; const before = S.winnerStage(s); eq([before.ready, before.winner, before.decidedBy], [true, 'TIE', null], 'level and not yet ruled');
  const used = s.rounds[5].play.used; const word = G.tiebreakWord(99, used); ok(!used.includes(word) && G.MIC_WORDS.hard.includes(word), 'a hard word not yet seen tonight');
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

head('9. Refresh, old saves, and what the reducer refuses');
await test('a refresh in the middle of any game restores it exactly, and the rest of the game plays out the same', () => {
  for (const type of S.GAME_ORDER) for (let k = 0; k < 6; k++) {
    let s = tableFor(type, 9, `re-${type}-${k}`, 'REFUSE', 11 + k); const rngA = S.mulberry32(60 + k), rngB = S.mulberry32(60 + k); let a = s, b = s;
    for (let i = 0; i < 4 + k && !play(a).done; i++) { const inA = botInput(a, rngA); a = step(a, inA); const inB = botInput(b, rngB); b = step(b, inB); }
    const back = reload(b);
    eq(S.currentRound(back).play, play(b), `${type}: the game after a reload`); eq(back.pause?.reason, 'RECOVERED', 'it comes back paused'); let c = must(back, { type: 'RESUME' });
    a = playOut(a, rngA); c = playOut(c, rngB); eq(play(c), play(a), `${type}: same ending`); eq([roundRow(c).A, roundRow(c).B], [roundRow(a).A, roundRow(a).B], `${type}: same points`);
  }
});
await test('a save from Milestone 1 (schema 1) migrates: every round gains an empty game slot, nothing else changes', () => {
  const s = locked(8, 'old'); const v1 = JSON.parse(JSON.stringify(s)); v1.schemaVersion = 1; delete v1.tiebreak; for (const r of v1.rounds) delete r.play;
  const m = S.migrate(v1); ok(m.ok, 'migrate'); const v = S.validateState(m.value); ok(v.ok, `validate: ${v.ok ? '' : v.errors.join()}`); eq([v.state.schemaVersion, v.state.tiebreak, v.state.rounds.map((r) => r.play)], [2, null, [null, null, null, null, null, null]], 'new fields'); eq(v.state.players, s.players, 'the cast is untouched');
});
await test('refused: a step for another moment, a move from another game, leaving a game unfinished, an unknown input', () => {
  let s = tableFor('SANTA_SAYS', 6, 'refuse'); const p1 = ctxOf(s).seats[0];
  for (const [body, code] of [[{ type: 'GAME_STEP', n: 5, input: { t: 'SANTA_REPLAY' } }, 'STALE_STEP'], [{ type: 'GAME_STEP', n: 0, input: { t: 'RPS_THROW', win: 'a' } }, 'NOT_NOW'], [{ type: 'GAME_STEP', n: 0, input: { t: 'SANTA_WIN', playerId: 'nobody' } }, 'NOT_PLAYING'], [{ type: 'ROUND_PHASE', to: 'ROUND_RESULT' }, 'GAME_NOT_DONE']]) { const r = act(s, body); ok(!r.ok && r.error.code === code && r.state === s, `${JSON.stringify(body)}: wanted ${code}, got ${r.ok ? 'accepted' : r.error.code}`); }
  const dup = act(s, { type: 'GAME_START', seed: 5 }); ok(dup.ok && dup.duplicate && dup.state === s, 'a second Begin re-dealt the game');
  s = step(s, { t: 'SANTA_WIN', playerId: p1.id }); const stale = act(s, { type: 'GAME_STEP', n: 0, input: { t: 'SANTA_WIN', playerId: p1.id } }); ok(stale.ok && stale.duplicate && stale.state === s && roundRow(s).awarded === 2, 'a stale tap scored again');
});

head('10. The show around the games: rules demos, narration, seats, the swap, the secret');
await test('rules demos: each game shows every instruction line of its script, in script order, one frame per line (44 frames)', () => {
  let frames = 0;
  for (const [type, g] of Object.entries(G.GAMES)) {
    const script = Object.keys(A.SCRIPT).filter((id) => id.startsWith(`${g.cuePrefix}-`) && /-(SETUP|POS|RULES|PEN|SCORE)-/.test(id));
    eq(G.DEMOS[type].frames.map((f) => f.cue), script, `${type}: the frames are the script's instruction lines, none missing, none extra, same order`);
    ok(A.SCRIPT[`${g.cuePrefix}-TITLE-01`] && A.SCRIPT[`${g.cuePrefix}-READY-01`], `${type}: title and ready lines`); frames += script.length;
  }
  eq(frames, 44, 'frames in all');
});
await test('rules demos: every pose names a piece of that demo, stands inside the stage, and uses only known words', () => {
  const words = new Set(['heads', 'nose', 'reach', 'lean', 'knees', 'dim', 'open', 'gold', 'trap']);
  const kinds = new Set(['figA', 'figB', 'cup', 'cane', 'ornament', 'box', 'bucket', 'mic', 'fist', 'antlers', 'elf', 'point', 'tape', 'ok', 'no', 'label', 'card', 'ring']);
  for (const [type, d] of Object.entries(G.DEMOS)) {
    ok(Object.values(d.els).every((k) => kinds.has(k)), `${type}: an unknown kind of piece`);
    const seen = new Set();
    d.frames.forEach((f, i) => { const ids = new Set();
      for (const pose of f.pose) { const [id, x, y, ...mods] = pose.split(' '); ok(d.els[id], `${type} frame ${i}: "${id}" is not a piece of this demo`); ok(!ids.has(id), `${type} frame ${i}: "${id}" posed twice`); ids.add(id); seen.add(id);
        ok(/^\d+$/.test(x) && /^\d+$/.test(y) && +x >= 4 && +x <= 96 && +y >= 8 && +y <= 92, `${type} frame ${i}: "${pose}" is off the stage`);
        for (const m of mods) ok(/^s\d(\.\d+)?$/.test(m) || /^r-?\d+$/.test(m) || /^t:\S+$/.test(m) || /^i:(cup|cane|ornament)$/.test(m) || words.has(m), `${type} frame ${i}: unknown word "${m}"`);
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
await test('a sold game never seats the seller: not in the bracket, the throwing order, the attempts or the grabs', () => {
  const sales = {};
  for (const [g, type] of S.GAME_ORDER.entries()) { if (g < S.RULES.sell.firstRoundIndex) continue;
    for (const count of [5, 8, 11, 13]) for (const k of [0, 1, 2]) { let s = locked(count, `seat-${type}-${count}-${k}`, 600 + g + k * 17); for (let i = 0; i < g; i++) { s = finish(playOut(begin(s, 'REFUSE', 40 + i + k), S.mulberry32(i + 3 + k))); s = interlude(s); }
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
