#!/usr/bin/env node
/* The North Pole Games — docs/verify-m1.mjs
   Milestone 1 proof suite. Plain Node 20+, no dependencies.

     npx -p typescript tsc        (compile first)
     node docs/verify-m1.mjs      (exit code 1 if anything fails)

   It drives the same compiled modules the phone runs: the reducer and ledger
   (src/state.js), the scoring economy and Host Ready code (src/games.js) and
   the announcer engine (src/announcer.js) with fake speech on a virtual clock. */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as S from '../src/state.js';
import * as G from '../src/games.js';
import * as A from '../src/announcer.js';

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
const short = (v) => { const j = JSON.stringify(v) ?? 'undefined'; return j.length > 220 ? `${j.slice(0, 220)}… (${j.length} chars)` : j; };
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: got ${short(a)}, wanted ${short(b)}`); };

/* ----------------------------- helpers: state ----------------------------- */
let clock = 1_800_000_000_000;
let seq = 0;
const act = (s, body) => S.reduce(s, { actionId: `t-${++seq}`, at: (clock += 25), ...body });
const must = (s, body) => { const r = act(s, body); if (!r.ok) throw new Error(`${body.type} rejected: ${r.error.code} (${r.error.message})`); return r.state; };
const refuse = (s, body, code) => { const r = act(s, body); ok(!r.ok, `${body.type} should be refused`); if (code) ok(r.error.code === code, `${body.type}: wanted ${code}, got ${r.error.code}`); ok(r.state === s, 'a refused action must not change state'); return r.error; };
const ids = (tag = 'n') => ({ sessionId: `${tag}-session`, roundIds: S.GAME_ORDER.map((_, i) => `${tag}-round-${i}`) });
const fresh = (tag) => S.createInitialState(ids(tag), clock);
function lineup(count, tag = 'n') {
  let s = must(fresh(tag), { type: 'START_SHOW' });
  for (const r of S.ROSTER.slice(0, count)) {
    s = must(s, { type: 'ENTRY_SUBMIT', name: r.fullName, playerId: `${tag}-${r.id}` });
    s = must(s, { type: 'ENTRY_CONFIRM', nickname: S.suggestNickname(r) });
  }
  return s;
}
function toDraft(count, tag = 'n', seed = 1219) {
  let s = lineup(count, tag);
  s = must(s, { type: 'LINEUP_COMPLETE', nonce: 'A1B2C3' });
  s = must(s, { type: 'HOST_READY', nonce: 'A1B2C3', method: 'SCAN' });
  s = must(s, { type: 'COLD_STEP', to: 'INTRO' });
  s = must(s, { type: 'COLD_STEP', to: 'DONE' });
  s = must(s, { type: 'DRAFT_ENTER' });
  s = must(s, { type: 'DRAFT_GENERATE', seed });
  return must(s, { type: 'DRAFT_REVEALED' });
}
const locked = (count, tag, seed) => must(toDraft(count, tag, seed), { type: 'TEAMS_LOCK' });
/** HUB -> ROUND_PLAY for the current game, settling the sell offer on the way. */
function intoPlay(s, sell = 'REFUSE') {
  let x = must(s, { type: 'ROUND_BEGIN' });
  const round = S.currentRound(x);
  if (round.index >= S.RULES.sell.firstRoundIndex) {
    x = must(x, { type: 'SELL_OPEN', offerId: `offer-${round.index}-${seq}`, seed: 100 + round.index });
    const offer = x.sellOffers.at(-1);
    if (offer.status === 'LOBBY') x = must(x, { type: 'SELL_DECIDE', offerId: offer.id, decision: sell });
  }
  x = must(x, { type: 'ROUND_RULES_BEGIN' });
  return must(x, { type: 'ROUND_PHASE', to: 'ROUND_PLAY' });
}
const finish = (s) => must(must(s, { type: 'ROUND_PHASE', to: 'ROUND_RESULT' }), { type: 'ROUND_COMPLETE', summary: 'done' });
const award = (s, teamId, points, key) => must(s, { type: 'SCORE_AWARD', sourceActionId: key ?? `a-${++seq}`, teamId, playerId: null, points, reasonCode: 'TEST' });
/** Leaderboard, then the swap if this is one of its two nights of the year. */
function interlude(s, how = 'RANDOM') {
  let x = s;
  ok(x.phase === 'INTERLUDE', 'expected the interlude');
  x = must(x, { type: 'LEADERBOARD_REVEALED', revealId: `lb-${seq}` });
  x = must(x, { type: 'INTERLUDE_NEXT' });
  if (x.phase === 'INTERLUDE') {
    x = must(x, { type: 'SWAP_OPEN', windowId: `w-${seq}`, seed: 55 + seq });
    const w = x.swapWindows.at(-1);
    if (w.status === 'HUDDLE') {
      if (how === 'RANDOM') { x = must(x, { type: 'SWAP_RANDOM', teamId: 'A' }); x = must(x, { type: 'SWAP_RANDOM', teamId: 'B' }); }
      else { x = must(x, { type: 'SWAP_NOMINATE', teamId: 'A', playerId: S.swapEligible(x, 'A')[0].id }); x = must(x, { type: 'SWAP_NOMINATE', teamId: 'B', playerId: S.swapEligible(x, 'B')[0].id }); }
      x = must(x, { type: 'SWAP_CONFIRM' });
    }
    x = must(x, { type: 'INTERLUDE_NEXT' });
  }
  return x;
}
const memory = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };

/* ============================== 1. STATE ============================== */
head('1. State machine, roster and entry');
await test('the on-device self-test passes here too (18 checks)', () => { const rows = S.selfTest(); const bad = rows.filter((r) => !r.pass); ok(!bad.length, bad.map((r) => `${r.name}: ${r.detail}`).join('; ')); eq(rows.length, 18, 'row count'); });
await test('roster matching table: 34 typed names', () => {
  const table = [
    ['Kevin Duy', 'kevin-duy'], ['kevin duy', 'kevin-duy'], ['KEVIN  DUY', 'kevin-duy'], ['Kevin-Duy', 'kevin-duy'], ['Kev', 'kevin-duy'], ['kevin', 'kevin-duy'], ['Kevin Dyu', 'kevin-duy'], ['Kevin Du', 'kevin-duy'],
    ['Natalia Padmore', 'natalia-padmore'], ['Tali', 'natalia-padmore'], ['natalia', 'natalia-padmore'], ['Natalia Padmor', 'natalia-padmore'], ['Natalya Padmore', 'natalia-padmore'],
    ['My Yen Le', 'my-yen-le'], ['My', 'my-yen-le'], ['Mỹ Yến Lê', 'my-yen-le'], ['MyKhanh', 'mykhanh'], ['My Khanh', 'mykhanh'], ['mykhanh', 'mykhanh'], ['McKhoi', 'mckhoi'], ['Mc Khoi', 'mckhoi'], ['mckhoi', 'mckhoi'],
    ['Eli Taylor', 'eli-taylor'], ['Eli', 'eli-taylor'], ['Ethan Taylor', 'ethan-taylor'], ['Brian Tailor', 'brian-taylor'], ['Karrie', 'karrie-taylor'], ['Shirley Finn', 'shirley-finn'], ['Arwen Finn', 'arwen-finn'],
    ['Bob Smith', null], ['Kadn Duy', null], ['Duy', null], ['Taylor', null], ['', null],
  ];
  for (const [typed, want] of table) { const m = S.matchRoster(typed, S.ROSTER); eq(m.kind === 'MATCH' ? m.rosterId : null, want, `"${typed}"`); }
});
await test('a mismatch keeps the name exactly as it should be spoken back', () => {
  let s = must(fresh(), { type: 'START_SHOW' });
  s = must(s, { type: 'ENTRY_SUBMIT', name: '  bob   smith ', playerId: 'x' });
  eq(s.setup.pending, { kind: 'MISMATCH', entered: 'Bob Smith', reason: 'NO_MATCH' }, 'pending');
  eq(s.players.length, 0, 'nobody joined');
  refuse(s, { type: 'ENTRY_CONFIRM', nickname: 'Bob' }, 'NO_PENDING');
});
await test('lineup fills left to right, numbers stay 1..n after a removal, nicknames are validated', () => {
  let s = lineup(6);
  eq(s.players.map((p) => p.number), [1, 2, 3, 4, 5, 6], 'numbers');
  eq(s.players.map((p) => p.nickname), ['Kev', 'Arwen', 'Kayla', 'Tali', 'Kaden', 'Kady'], 'nicknames from the roster');
  s = must(s, { type: 'LINEUP_REMOVE', playerId: s.players[2].id });
  eq(s.players.map((p) => p.number), [1, 2, 3, 4, 5], 'renumbered');
  s = must(s, { type: 'ENTRY_SUBMIT', name: 'Eli Taylor', playerId: 'e' });
  refuse(s, { type: 'ENTRY_CONFIRM', nickname: '   ' }, 'BAD_NICKNAME');
  refuse(s, { type: 'ENTRY_CONFIRM', nickname: 'x'.repeat(25) }, 'BAD_NICKNAME');
  refuse(s, { type: 'LINEUP_COMPLETE', nonce: 'A1B2C3' }, 'ENTRY_BUSY');
});
await test(`fewer than ${S.MIN_PLAYERS} cannot start; the ready code must be the one on screen`, () => {
  refuse(lineup(S.MIN_PLAYERS - 1), { type: 'LINEUP_COMPLETE', nonce: 'A1B2C3' }, 'TOO_FEW');
  const s = must(lineup(S.MIN_PLAYERS), { type: 'LINEUP_COMPLETE', nonce: 'A1B2C3' });
  refuse(s, { type: 'HOST_READY', nonce: 'ZZZZZZ', method: 'SCAN' }, 'NONCE_MISMATCH');
  eq(must(s, { type: 'HOST_READY', nonce: 'A1B2C3', method: 'SCAN' }).phase, 'COLD_OPEN', 'phase');
});
await test('every phase change the reducer makes is in TRANSITIONS (4,000 random actions)', () => {
  const rng = S.mulberry32(77);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  for (let run = 0; run < 8; run++) {
    let s = fresh(`fz${run}`);
    for (let step = 0; step < 500; step++) {
      const p = s.players;
      const anyPlayer = p.length ? pick(p).id : 'nobody';
      const body = pick([
        { type: 'START_SHOW' }, { type: 'ENTRY_SUBMIT', name: pick(S.ROSTER).fullName, playerId: `fz${run}-${step}` }, { type: 'ENTRY_SUBMIT', name: 'Bob Smith', playerId: 'b' },
        { type: 'ENTRY_CONFIRM', nickname: 'Nick' }, { type: 'ENTRY_CANCEL' }, { type: 'LINEUP_COMPLETE', nonce: 'A1B2C3' }, { type: 'LINEUP_REOPEN' },
        { type: 'HOST_READY', nonce: 'A1B2C3', method: 'MANUAL' }, { type: 'COLD_STEP', to: pick(['COUNTDOWN', 'INTRO', 'DONE']) }, { type: 'DRAFT_ENTER' },
        { type: 'DRAFT_GENERATE', seed: step }, { type: 'DRAFT_REROLL', seed: step }, { type: 'DRAFT_REVEALED' }, { type: 'DRAFT_SWAP', a: anyPlayer, b: p.length ? pick(p).id : 'x' },
        { type: 'DRAFT_MOVE', playerId: anyPlayer, to: pick(['A', 'B']) }, { type: 'TEAMS_LOCK' }, { type: 'ROUND_BEGIN' }, { type: 'SELL_OPEN', offerId: `o${run}-${step}`, seed: step },
        { type: 'SELL_DECIDE', offerId: s.sellOffers.at(-1)?.id ?? 'none', decision: pick(['ACCEPT', 'REFUSE']) }, { type: 'ROUND_RULES_BEGIN' }, { type: 'ROUND_PHASE', to: pick(['ROUND_PLAY', 'ROUND_RESULT']) },
        { type: 'ROUND_COMPLETE', summary: 'x' }, { type: 'SCORE_AWARD', sourceActionId: `s${run}-${step}`, teamId: pick(['A', 'B']), playerId: null, points: 1 + Math.floor(rng() * 5), reasonCode: 'FUZZ' },
        { type: 'SCORE_MANUAL', sourceActionId: `m${run}-${step}`, roundIndex: Math.floor(rng() * 6), teamId: pick(['A', 'B']), pointsDelta: Math.floor(rng() * 9) - 4, reason: 'fuzz' },
        { type: 'UNDO' }, { type: 'LEADERBOARD_REVEALED', revealId: `l${step}` }, { type: 'SWAP_OPEN', windowId: `w${run}-${step}`, seed: step }, { type: 'SWAP_RANDOM', teamId: pick(['A', 'B']) },
        { type: 'SWAP_NOMINATE', teamId: pick(['A', 'B']), playerId: anyPlayer }, { type: 'SWAP_CONFIRM' }, { type: 'INTERLUDE_NEXT' }, { type: 'PAUSE', reason: 'HOST_FREEZE' }, { type: 'RESUME' },
      ]);
      const r = act(s, body);
      if (!r.ok) { ok(r.state === s, 'refusal changed state'); continue; }
      const next = r.state;
      if (next.phase !== s.phase) ok(S.TRANSITIONS[s.phase].includes(next.phase), `illegal ${s.phase} -> ${next.phase} via ${body.type}`);
      eq(S.ledgerViolations(next), [], `ledger after ${body.type}`);
      const sb = S.scoreboard(next);
      ok(sb.A + sb.B <= S.NIGHT_TOTAL && sb.rounds.every((x) => x.awarded <= 10 && x.A >= 0 && x.B >= 0), 'pool bounds');
      if (next.draft.status !== 'PENDING') { const a = next.players.filter((x) => x.teamId === 'A').length; ok(Math.abs(2 * a - next.players.length) <= 1, 'team sizes within one'); }
      ok(new Set(next.players.map((x) => x.rosterId)).size === next.players.length, 'a contestant appears once');
      for (const round of next.rounds) if (round.sale) ok(sb.rounds[round.index][round.sale.sellerTeamId] <= S.RULES.sell.bank, 'sold team above its bank');
      s = next;
    }
  }
});

head('2. The delegation (team draft)');
await test('4 to 16 contestants, 300 seeds each: always within one, same seed gives the same teams', () => {
  for (let n = 4; n <= 16; n++) for (let seed = 0; seed < 300; seed++) {
    const list = Array.from({ length: n }, (_, i) => `p${i}`);
    const a = S.solveDraft(list, [], S.mulberry32(seed));
    ok(a.ok, 'solvable');
    const size = list.filter((id) => a.assignment[id] === 'A').length;
    ok(Math.abs(2 * size - n) <= 1, `n=${n} seed=${seed} sizes`);
    eq(a.revealOrder.slice().sort(), list.slice().sort(), 'reveal order is a permutation');
    if (seed < 20) eq(S.solveDraft(list, [], S.mulberry32(seed)), a, 'deterministic');
  }
});
await test('6 contestants, 40,000 seeds: all 20 possible splits turn up evenly (within 12%)', () => {
  const list = ['a', 'b', 'c', 'd', 'e', 'f']; const seen = new Map();
  for (let seed = 0; seed < 40000; seed++) { const r = S.solveDraft(list, [], S.mulberry32(seed * 2654435761)); const k = list.filter((id) => r.assignment[id] === 'A').join(''); seen.set(k, (seen.get(k) ?? 0) + 1); }
  eq(seen.size, 20, 'distinct splits');
  const counts = [...seen.values()]; ok(Math.min(...counts) > 2000 * 0.88 && Math.max(...counts) < 2000 * 1.12, `spread ${Math.min(...counts)}..${Math.max(...counts)}`);
});
await test('keep-together and keep-apart pairs are honoured or the impossibility is named', () => {
  const list = Array.from({ length: 10 }, (_, i) => `p${i}`);
  const cons = [{ id: '1', kind: 'TOGETHER', a: 'p0', b: 'p1' }, { id: '2', kind: 'TOGETHER', a: 'p1', b: 'p2' }, { id: '3', kind: 'APART', a: 'p0', b: 'p3' }, { id: '4', kind: 'APART', a: 'p4', b: 'p5' }];
  for (let seed = 0; seed < 500; seed++) { const r = S.solveDraft(list, cons, S.mulberry32(seed)); ok(r.ok, 'solvable'); eq(S.brokenConstraints(r.assignment, cons), [], 'pairs'); ok(list.filter((id) => r.assignment[id] === 'A').length === 5, 'balanced'); }
  const odd = S.solveDraft(['a', 'b', 'c', 'd'], [{ id: '1', kind: 'APART', a: 'a', b: 'b' }, { id: '2', kind: 'APART', a: 'b', b: 'c' }, { id: '3', kind: 'APART', a: 'a', b: 'c' }], S.mulberry32(1));
  ok(!odd.ok && odd.code === 'CONTRADICTION', 'three people cannot all be apart on two teams');
  const heavy = S.solveDraft(['a', 'b', 'c', 'd'], [{ id: '1', kind: 'TOGETHER', a: 'a', b: 'b' }, { id: '2', kind: 'TOGETHER', a: 'b', b: 'c' }], S.mulberry32(1));
  ok(!heavy.ok && heavy.code === 'UNBALANCED', 'three together out of four cannot balance');
});
await test('re-roll and swaps only before the lock; after it the reducer refuses', () => {
  let s = toDraft(8);
  const a = S.teamPlayers(s, 'A')[0]; const b = S.teamPlayers(s, 'B')[0];
  s = must(s, { type: 'DRAFT_SWAP', a: a.id, b: b.id });
  eq(S.playerById(s, a.id).teamId, 'B', 'swapped');
  refuse(s, { type: 'DRAFT_SWAP', a: a.id, b: S.teamPlayers(s, 'B').find((p) => p.id !== a.id).id }, 'SAME_TEAM');
  refuse(s, { type: 'DRAFT_MOVE', playerId: a.id, to: 'A' }, 'UNBALANCED');
  s = must(s, { type: 'DRAFT_REROLL', seed: 9 });
  eq(s.draft.status, 'GENERATED', 'ceremony replays after a re-roll');
  s = must(must(s, { type: 'DRAFT_REVEALED' }), { type: 'TEAMS_LOCK' });
  refuse(s, { type: 'DRAFT_REROLL', seed: 10 }, 'NO_REROLL');
  refuse(s, { type: 'DRAFT_SWAP', a: a.id, b: b.id }, 'NO_SWAP');
  refuse(s, { type: 'DRAFT_CONSTRAINT_ADD', constraintId: 'c', kind: 'APART', a: a.id, b: b.id }, 'TEAMS_LOCKED');
});

head('3. Score ledger');
await test('double-tapping every scoring control awards once', () => {
  let s = intoPlay(locked(8));
  const tap = { type: 'SCORE_AWARD', sourceActionId: 'tap-1', teamId: 'A', playerId: null, points: 2, reasonCode: 'SANTA_GRAB' };
  s = must(s, tap);
  for (let i = 0; i < 5; i++) { const r = act(s, tap); ok(r.ok && r.duplicate && r.state === s, 'duplicate tap changed something'); }
  const manual = { type: 'SCORE_MANUAL', sourceActionId: 'fix-1', roundIndex: 0, teamId: 'B', pointsDelta: 1, reason: 'missed grab' };
  s = must(s, manual); ok(act(s, manual).duplicate, 'manual twice');
  const same = { actionId: 'same-action', at: clock, type: 'SCORE_AWARD', sourceActionId: 'tap-2', teamId: 'B', playerId: null, points: 2, reasonCode: 'SANTA_GRAB' };
  const first = S.reduce(s, same); ok(first.ok && !first.duplicate, 'first'); ok(S.reduce(first.state, same).duplicate, 'the same action replayed');
  eq([S.scoreboard(first.state).A, S.scoreboard(first.state).B, first.state.scoreEvents.length], [2, 3, 3], 'totals');
});
await test('each game pays at most 10 and the night at most 60, whatever is tapped (20,000 random awards)', () => {
  const rng = S.mulberry32(5); let s = locked(10);
  for (let g = 0; g < 6; g++) {
    s = intoPlay(s);
    for (let i = 0; i < 3300; i++) { const r = act(s, { type: i % 7 ? 'SCORE_AWARD' : 'SCORE_MANUAL', sourceActionId: `r${g}-${i}`, roundIndex: g, teamId: rng() < 0.5 ? 'A' : 'B', playerId: null, points: 1 + Math.floor(rng() * 4), pointsDelta: Math.floor(rng() * 7) - 3, reason: 'random', reasonCode: 'R' }); if (r.ok) s = r.state; }
    const row = S.scoreboard(s).rounds[g]; ok(row.awarded <= 10 && row.A >= 0 && row.B >= 0, `game ${g + 1} pool`);
    s = finish(s); if (g < 5) s = interlude(s);
  }
  const sb = S.scoreboard(s); ok(sb.A + sb.B <= 60, 'night total'); eq(S.ledgerViolations(s), [], 'ledger'); eq(s.phase, 'FINALE', 'phase');
});
await test('totals are derived: they always equal the sum of the ledger rows', () => {
  let s = intoPlay(locked(8)); s = award(s, 'A', 4); s = award(s, 'B', 2); s = must(s, { type: 'SCORE_MANUAL', sourceActionId: 'm', roundIndex: 0, teamId: 'A', pointsDelta: -1, reason: 'recount' });
  const sum = (t) => s.scoreEvents.filter((e) => e.teamId === t).reduce((n, e) => n + e.pointsDelta, 0);
  eq([S.scoreboard(s).A, S.scoreboard(s).B], [sum('A'), sum('B')], 'derived'); ok(!('score' in s) && !('totals' in s), 'no stored totals');
});
await test('undo is a reversal row; it cannot run twice, break a pool, or go below zero', () => {
  let s = locked(8);
  s = must(s, { type: 'SCORE_MANUAL', sourceActionId: 'plus', roundIndex: 0, teamId: 'A', pointsDelta: 3, reason: 'test add' });
  s = must(s, { type: 'SCORE_MANUAL', sourceActionId: 'minus', roundIndex: 0, teamId: 'A', pointsDelta: -3, reason: 'test take' });
  s = must(s, { type: 'UNDO' });
  eq(S.scoreboard(s).A, 3, 'the take was undone'); eq(s.scoreEvents.map((e) => e.type), ['MANUAL_ADJUSTMENT', 'MANUAL_ADJUSTMENT', 'REVERSAL'], 'rows are only ever added');
  s = must(s, { type: 'UNDO' }); eq(S.scoreboard(s).A, 0, 'the add was undone'); eq(s.scoreEvents.length, 4, 'four rows');
  s = must(s, { type: 'SCORE_MANUAL', sourceActionId: 'p2', roundIndex: 0, teamId: 'B', pointsDelta: 2, reason: 'again' });
  s = must(s, { type: 'SCORE_MANUAL', sourceActionId: 'p3', roundIndex: 0, teamId: 'B', pointsDelta: -2, reason: 'and back' });
  const stale = { ...s, undo: [{ id: 'u', at: 1, label: 'x', kind: 'SCORE', eventId: s.scoreEvents.find((e) => e.sourceActionId === 'p2').id }] };
  refuse(stale, { type: 'UNDO' }, 'WOULD_GO_NEGATIVE');
  refuse(s, { type: 'SCORE_MANUAL', sourceActionId: 'big', roundIndex: 0, teamId: 'A', pointsDelta: 11, reason: 'too many' }, 'BAD_POINTS');
  refuse(s, { type: 'SCORE_MANUAL', sourceActionId: 'why', roundIndex: 0, teamId: 'A', pointsDelta: 1, reason: ' ' }, 'NO_REASON');
});
await test('every undoable action restores exactly what was there before', () => {
  const strip = (s) => JSON.stringify({ ...s, undo: 0, appliedActionIds: 0, session: 0, savedAt: 0, timers: 0 });
  let s = lineup(5); let before = strip(s);
  s = must(must(s, { type: 'ENTRY_SUBMIT', name: 'Eli Taylor', playerId: 'e' }), { type: 'ENTRY_CONFIRM', nickname: 'Eli' }); eq(strip(must(s, { type: 'UNDO' })), before, 'joining the lineup');
  s = toDraft(8); before = strip(s);
  eq(strip(must(must(s, { type: 'DRAFT_SWAP', a: S.teamPlayers(s, 'A')[0].id, b: S.teamPlayers(s, 'B')[0].id }), { type: 'UNDO' })), before, 'a draft swap');
  eq(strip(must(must(s, { type: 'DRAFT_REROLL', seed: 4242 }), { type: 'UNDO' })), before, 're-roll');
  eq(strip(must(must(s, { type: 'TEAMS_LOCK' }), { type: 'UNDO' })), before, 'lock');
  let g = must(finish(intoPlay(locked(8, 'u'))), { type: 'INTERLUDE_NEXT' }); g = must(g, { type: 'ROUND_BEGIN' }); g = must(g, { type: 'SELL_OPEN', offerId: 'o', seed: 3 });
  for (const decision of ['ACCEPT', 'REFUSE']) {
    const decided = must(g, { type: 'SELL_DECIDE', offerId: 'o', decision }); const back = must(decided, { type: 'UNDO' });
    eq([S.scoreboard(back).A + S.scoreboard(back).B, back.rounds[1].sale, back.rounds[1].sittingOut, back.sellOffers[0].status], [0, null, [], 'LOBBY'], `undo ${decision}`);
    const again = must(back, { type: 'SELL_DECIDE', offerId: 'o', decision: 'ACCEPT' }); eq(S.scoreboard(again).rounds[1].awarded, 4, 'accept after an undo banks 4 once');
  }
});

head('4. Sell your game (locked rules, docs/swap-sell-mechanics.md)');
await test('no sell in Game 1; Games 2-6 cannot reach the rules before the offer is settled', () => {
  let s = must(locked(8), { type: 'ROUND_BEGIN' });
  refuse(s, { type: 'SELL_OPEN', offerId: 'o', seed: 1 }, 'NO_SELL_GAME_ONE');
  s = must(finish(must(must(s, { type: 'ROUND_RULES_BEGIN' }), { type: 'ROUND_PHASE', to: 'ROUND_PLAY' })), { type: 'INTERLUDE_NEXT' });
  s = must(s, { type: 'ROUND_BEGIN' });
  refuse(s, { type: 'ROUND_RULES_BEGIN' }, 'SELL_FIRST');
  s = must(s, { type: 'SELL_OPEN', offerId: 'o', seed: 1 });
  refuse(s, { type: 'ROUND_RULES_BEGIN' }, 'SELL_PENDING');
  ok(act(s, { type: 'SELL_OPEN', offerId: 'second', seed: 2 }).duplicate, 'one offer a game');
  eq(S.timerRemaining(s.timers['sell:o'], clock) > 19_000, true, 'a 20 second lobby clock is running');
});
await test('the offer goes to the trailing team; a tie picks either side; nobody is asked twice all night', () => {
  let s = intoPlay(locked(10)); s = finish(award(s, 'B', 6)); s = must(s, { type: 'INTERLUDE_NEXT' });
  for (let seed = 0; seed < 200; seed++) { const x = must(must(s, { type: 'ROUND_BEGIN' }), { type: 'SELL_OPEN', offerId: 'o', seed }); eq([x.sellOffers[0].trailing, x.sellOffers[0].teamId], ['A', 'A'], 'trailing team'); }
  const tied = must(must(finish(intoPlay(locked(10, 't'))), { type: 'INTERLUDE_NEXT' }), { type: 'ROUND_BEGIN' }); const sides = new Set();
  for (let seed = 0; seed < 200; seed++) sides.add(must(tied, { type: 'SELL_OPEN', offerId: 'o', seed }).sellOffers[0].teamId);
  eq([...sides].sort(), ['A', 'B'], 'a tie reaches both teams');
  const asked = []; let night = locked(8, 'q');
  for (let g = 0; g < 6; g++) { night = intoPlay(night); const o = night.sellOffers.find((x) => x.roundIndex === g); if (o) asked.push(o.playerId); night = award(night, 'A', 1); night = finish(night); if (g < 5) night = interlude(night); }
  eq(asked.length, 5, 'five offers'); eq(new Set(asked).size, 5, 'five different contestants');
});
await test('accept: 4 banked at once, seller sits out with no MVP credit, other team capped at 6, game total stays 10', () => {
  let s = must(finish(award(intoPlay(locked(8)), 'A', 6)), { type: 'INTERLUDE_NEXT' });
  s = must(must(s, { type: 'ROUND_BEGIN' }), { type: 'SELL_OPEN', offerId: 'o', seed: 9 }); const offer = s.sellOffers[0];
  s = must(s, { type: 'SELL_DECIDE', offerId: 'o', decision: 'ACCEPT' });
  eq([S.scoreboard(s).rounds[1].B, s.rounds[1].sale.banked, s.rounds[1].sittingOut], [4, 4, [offer.playerId]], 'banked');
  s = must(must(s, { type: 'ROUND_RULES_BEGIN' }), { type: 'ROUND_PHASE', to: 'ROUND_PLAY' });
  refuse(s, { type: 'MVP_CREDIT', sourceActionId: 'mvp', playerId: offer.playerId, points: 1, reasonCode: 'X' }, 'SOLD_NO_MVP');
  refuse(s, { type: 'SCORE_AWARD', sourceActionId: 'x', teamId: 'B', playerId: offer.playerId, points: 1, reasonCode: 'X' }, 'SITTING_OUT');
  refuse(s, { type: 'SCORE_AWARD', sourceActionId: 'y', teamId: 'B', playerId: null, points: 1, reasonCode: 'X' }, 'SOLD_CAP');
  s = award(s, 'A', 6); refuse(s, { type: 'SCORE_AWARD', sourceActionId: 'z', teamId: 'A', playerId: null, points: 1, reasonCode: 'X' }, 'SOLD_CAP');
  eq(S.scoreboard(s).rounds[1].awarded, 10, 'sold game total'); eq(S.scoreboard(finish(s)).A + S.scoreboard(finish(s)).B, 16, 'night so far');
});
await test('refuse: a normal 10-point game, and +2 MVP only if the refuser’s team wins it', () => {
  const base = must(must(finish(award(intoPlay(locked(8)), 'A', 6)), { type: 'INTERLUDE_NEXT' }), { type: 'ROUND_BEGIN' });
  for (const [mine, theirs, bonus] of [[6, 4, 2], [5, 5, 0], [3, 7, 0]]) {
    let s = must(base, { type: 'SELL_OPEN', offerId: 'o', seed: 9 }); const who = s.sellOffers[0].playerId;
    s = must(must(must(s, { type: 'SELL_DECIDE', offerId: 'o', decision: 'REFUSE' }), { type: 'ROUND_RULES_BEGIN' }), { type: 'ROUND_PHASE', to: 'ROUND_PLAY' });
    s = finish(award(award(s, 'B', mine), 'A', theirs));
    eq(S.mvpStandings(s).find((r) => r.playerId === who)?.points ?? 0, bonus, `${mine}-${theirs}`); eq(S.scoreboard(s).rounds[1].awarded, 10, 'full pool');
  }
});

head('5. Team swaps (locked rules)');
await test('a swap follows the Game 2 and Game 4 leaderboards and no others', () => {
  let s = locked(8); const seen = [];
  for (let g = 0; g < 5; g++) { s = finish(intoPlay(s)); seen.push(s.interlude.steps.join('+')); s = interlude(s); }
  eq(seen, ['LEADERBOARD', 'LEADERBOARD+SWAP', 'LEADERBOARD', 'LEADERBOARD+SWAP', 'LEADERBOARD'], 'interludes'); eq(s.swapEvents.length, 2, 'two swaps a night');
});
await test('each team sends one of its own; points stay with the team, MVP credit travels with the player', () => {
  let s = intoPlay(locked(8)); const star = S.teamPlayers(s, 'A')[0];
  s = must(s, { type: 'SCORE_AWARD', sourceActionId: 'g', teamId: 'A', playerId: star.id, points: 2, reasonCode: 'SANTA_GRAB' });
  s = must(s, { type: 'MVP_CREDIT', sourceActionId: 'c', playerId: star.id, points: 1, reasonCode: 'SANTA_GRAB' });
  s = must(finish(s), { type: 'INTERLUDE_NEXT' }); s = finish(intoPlay(s)); s = must(s, { type: 'INTERLUDE_NEXT' });
  refuse(s, { type: 'INTERLUDE_NEXT' }, 'SWAP_PENDING');
  s = must(s, { type: 'SWAP_OPEN', windowId: 'w', seed: 1 });
  refuse(s, { type: 'SWAP_NOMINATE', teamId: 'B', playerId: star.id }, 'NOT_THEIR_PLAYER');
  refuse(s, { type: 'SWAP_CONFIRM' }, 'NOMINATIONS_MISSING');
  const other = S.teamPlayers(s, 'B')[0]; const before = S.scoreboard(s);
  s = must(must(must(s, { type: 'SWAP_NOMINATE', teamId: 'A', playerId: star.id }), { type: 'SWAP_NOMINATE', teamId: 'B', playerId: other.id }), { type: 'SWAP_CONFIRM' });
  eq([S.playerById(s, star.id).teamId, S.playerById(s, other.id).teamId], ['B', 'A'], 'sides traded');
  eq([S.scoreboard(s).A, S.scoreboard(s).B], [before.A, before.B], 'team scores never move'); eq(S.mvpStandings(s)[0], { playerId: star.id, points: 1 }, 'MVP credit moved with the player');
  ok(act(s, { type: 'SWAP_CONFIRM' }).duplicate, 'confirm twice');
  s = must(s, { type: 'INTERLUDE_NEXT' }); s = intoPlay(s);
  eq(must(s, { type: 'SCORE_AWARD', sourceActionId: 'n', teamId: 'B', playerId: star.id, points: 1, reasonCode: 'X' }).scoreEvents.at(-1).teamId, 'B', 'eligible at once for the new team');
  refuse(s, { type: 'SCORE_AWARD', sourceActionId: 'o', teamId: 'A', playerId: star.id, points: 1, reasonCode: 'X' }, 'TEAM_MISMATCH');
});
await test('no decision in 30 seconds: the app picks, the same way after a refresh, and never a repeat victim', () => {
  let s = must(finish(intoPlay(must(finish(intoPlay(locked(8))), { type: 'INTERLUDE_NEXT' }))), { type: 'INTERLUDE_NEXT' });
  s = must(s, { type: 'SWAP_OPEN', windowId: 'w', seed: 31337 });
  eq(S.timerRemaining(s.timers['swap:w'], clock) > 29_000, true, 'a 30 second huddle clock is running');
  refuse(s, { type: 'TIMER_EXPIRE', id: 'swap:w' }, 'TIMER_NOT_DUE');
  clock += 30_000; const a = must(s, { type: 'TIMER_EXPIRE', id: 'swap:w' }); const b = must(JSON.parse(JSON.stringify(s)), { type: 'TIMER_EXPIRE', id: 'swap:w' });
  eq(a.swapWindows[0].nominations, b.swapWindows[0].nominations, 'same picks from the same seed'); eq(a.swapWindows[0].nominations.A.method, 'RANDOM', 'method recorded');
  let x = must(must(a, { type: 'SWAP_CONFIRM' }), { type: 'INTERLUDE_NEXT' }); const victims = x.swapEvents[0].moves.map((m) => m.playerId);
  x = finish(intoPlay(x)); x = must(x, { type: 'INTERLUDE_NEXT' }); x = finish(intoPlay(x)); x = must(must(x, { type: 'INTERLUDE_NEXT' }), { type: 'SWAP_OPEN', windowId: 'w2', seed: 4 });
  for (const v of victims) refuse(x, { type: 'SWAP_NOMINATE', teamId: S.playerById(x, v).teamId, playerId: v }, 'REPEAT_VICTIM');
  for (let seed = 0; seed < 300; seed++) { const y = must(must({ ...x, swapWindows: [x.swapWindows[0], { ...x.swapWindows[1], seed }] }, { type: 'SWAP_RANDOM', teamId: 'A' }), { type: 'SWAP_RANDOM', teamId: 'B' }); ok(!victims.includes(y.swapWindows[1].nominations.A.playerId) && !victims.includes(y.swapWindows[1].nominations.B.playerId), 'random pick was a repeat'); }
});

head('6. A whole night, start to finale');
await test('six full games with real scoring, one sold, two swaps: finale totals reconcile with the ledger', () => {
  let s = locked(12, 'night'); const push = (x, split) => { let y = x; for (const t of ['A', 'B']) if (split[t] > 0) y = award(y, t, split[t]); return y; };
  const results = [G.santaSaysPoints(3, 2), G.rpsPoints('B', 'A', ['A', 'B']), G.matchTheCupPoints(3, 1), G.sniperPoints(7, 18, 11, 18), G.touchdownsPoints(31.5, 27), G.micPoints(4, 4, 'B')];
  let expected = { A: 0, B: 0 };
  for (let g = 0; g < 6; g++) {
    s = intoPlay(s, g === 2 ? 'ACCEPT' : 'REFUSE');
    const sale = s.rounds[g].sale; const split = sale ? { A: 0, B: 0, [S.otherTeam(sale.sellerTeamId)]: G.scaleSold(results[g][S.otherTeam(sale.sellerTeamId)]) } : results[g];
    s = push(s, split); expected.A += split.A + (sale?.sellerTeamId === 'A' ? 4 : 0); expected.B += split.B + (sale?.sellerTeamId === 'B' ? 4 : 0);
    ok(S.scoreboard(s).rounds[g].awarded <= 10, `game ${g + 1} within 10`);
    s = finish(s); if (g < 5) s = interlude(s, g === 1 ? 'NOMINATED' : 'RANDOM');
  }
  const sb = S.scoreboard(s); eq([sb.A, sb.B], [expected.A, expected.B], 'finale totals');
  eq(sb.rounds.map((r) => r.awarded).reduce((a, b) => a + b, 0), sb.A + sb.B, 'per-game rows add up'); ok(sb.A + sb.B <= 60, 'night cap');
  eq([s.phase, s.session.status, s.swapEvents.length, s.sellOffers.length], ['FINALE', 'COMPLETE', 2, 5], 'shape of the night'); eq(S.ledgerViolations(s), [], 'ledger');
  console.log(`        ledger rows ${s.scoreEvents.length}, final ${S.TEAMS.A.name} ${sb.A} - ${S.TEAMS.B.name} ${sb.B}, per game ${sb.rounds.map((r) => `${r.A}-${r.B}${r.sold ? ' (sold)' : ''}`).join(', ')}`);
});
await test('with nothing sold and every point claimed the night is exactly 60', () => {
  let s = locked(8, 'full'); const full = [G.santaSaysPoints(5, 0), G.rpsPoints('A', 'B', ['A', 'B']), G.matchTheCupPoints(1, 3), G.sniperPoints(1, 12, 9, 12), G.touchdownsPoints(20, 30), G.micPoints(8, 0, 'B')];
  for (let g = 0; g < 6; g++) { s = intoPlay(s); for (const t of ['A', 'B']) if (full[g][t]) s = award(s, t, full[g][t]); s = finish(s); if (g < 5) s = interlude(s); }
  eq(S.scoreboard(s).A + S.scoreboard(s).B, 60, 'sixty');
});

await test('winner stage (finale hook): final teams after swaps, winners only on the podium, MVP, betrayal recap in order', () => {
  let s = locked(12, 'podium'); const before = S.winnerStage(s);
  eq([before.ready, before.winner, before.podium.length, before.betrayals.length], [false, null, 0, 0], 'nothing is decided before the night is played');
  const draftSide = Object.fromEntries(s.players.map((p) => [p.id, p.teamId]));
  const results = [G.santaSaysPoints(3, 2), G.rpsPoints('B', 'A', ['A', 'B']), G.matchTheCupPoints(3, 1), G.sniperPoints(7, 18, 11, 18), G.touchdownsPoints(31.5, 27), G.micPoints(4, 4, 'B')];
  for (let g = 0; g < 6; g++) {
    s = intoPlay(s, g === 2 ? 'ACCEPT' : 'REFUSE'); const sale = s.rounds[g].sale;
    const split = sale ? { A: 0, B: 0, [S.otherTeam(sale.sellerTeamId)]: G.scaleSold(results[g][S.otherTeam(sale.sellerTeamId)]) } : results[g];
    for (const t of ['A', 'B']) if (split[t] > 0) s = award(s, t, split[t]);
    s = finish(s); if (g < 5) s = interlude(s, g === 1 ? 'NOMINATED' : 'RANDOM');
  }
  const frozen = JSON.stringify(s); const w = S.winnerStage(s); eq(JSON.stringify(s), frozen, 'the selector never writes');
  const sb = S.scoreboard(s); eq([w.ready, w.score.A, w.score.B, w.margin], [true, sb.A, sb.B, Math.abs(sb.A - sb.B)], 'final score');
  eq(w.winner, sb.A === sb.B ? 'TIE' : sb.A > sb.B ? 'A' : 'B', 'winner');
  for (const t of ['A', 'B']) eq(w.teams[t].map((x) => x.playerId).sort(), s.players.filter((p) => p.teamId === t).map((p) => p.id).sort(), `final roster of team ${t}, after every swap`);
  if (w.winner === 'TIE') eq(w.podium.length, 12, 'a tie puts everyone up'); else { eq(w.podium.map((x) => x.playerId).sort(), w.teams[w.winner].map((x) => x.playerId).sort(), 'only winners stand on the podium'); ok(!w.podium.some((x) => s.players.find((p) => p.id === x.playerId).teamId !== w.winner), 'a loser is on the podium'); }
  const swaps = w.betrayals.filter((b) => b.kind === 'SWAP'), sells = w.betrayals.filter((b) => b.kind === 'SELL');
  eq([swaps.length, swaps.map((b) => b.afterGame).join(), sells.length, sells.filter((b) => b.sold).length, sells.find((b) => b.sold).game, sells.find((b) => b.sold).banked], [4, '2,2,4,4', 5, 1, 3, 4], 'two swaps of two people, five offers, one accepted before game 3 for 4 points');
  for (const b of swaps) { eq(draftSide[b.playerId] === b.from || swaps.some((x) => x.playerId === b.playerId && x.to === b.from), true, 'a swap leaves from where the player stood'); eq(w.teams[b.to].concat(w.teams[b.from]).find((x) => x.playerId === b.playerId).startedOn, draftSide[b.playerId], 'the podium remembers the side the delegation gave them'); }
  const top = Math.max(0, ...S.mvpStandings(s).map((r) => r.points)); eq(w.mvp.map((x) => x.mvpPoints), w.mvp.map(() => top), 'MVP holds the top credit'); ok(top === 0 ? w.mvp.length === 0 : w.mvp.length >= 1, 'MVP list');
  console.log(`        winner ${w.winner}, ${w.score.A}-${w.score.B}, podium of ${w.podium.length}, ${w.mvp.length} MVP at ${top} credit, recap: ${w.betrayals.map((b) => (b.kind === 'SWAP' ? `swap after game ${b.afterGame}` : `${b.sold ? 'SOLD' : 'refused'} game ${b.game}`)).join(' | ')}`);
});

head('7. Timers, pause, refresh recovery, storage');
await test('clocks are deadlines: frozen time does not pass, early or double expiry is refused', () => {
  let s = must(locked(8), { type: 'TIMER_START', id: 'x', durationMs: 10_000 }); clock += 4_000;
  s = must(s, { type: 'PAUSE', reason: 'HOST_FREEZE' }); const left = S.timerRemaining(s.timers.x, clock); ok(left > 5_900 && left <= 6_000, `left ${left}`);
  clock += 3_600_000; eq(S.timerRemaining(s.timers.x, clock), left, 'an hour frozen');
  refuse(s, { type: 'TIMER_EXPIRE', id: 'x' }, 'TIMER_NOT_RUNNING'); ok(act(s, { type: 'PAUSE', reason: 'HIDDEN' }).duplicate, 'pause twice');
  s = must(s, { type: 'RESUME' }); refuse(s, { type: 'TIMER_EXPIRE', id: 'x' }, 'TIMER_NOT_DUE');
  clock += left; s = must(s, { type: 'TIMER_EXPIRE', id: 'x' }); ok(act(s, { type: 'TIMER_EXPIRE', id: 'x' }).duplicate, 'expire twice');
  const late = must(must(locked(8), { type: 'PAUSE', reason: 'HOST_FREEZE' }), { type: 'TIMER_START', id: 'y', durationMs: 5_000 }); eq(late.timers.y.status, 'PAUSED', 'a clock started while frozen waits');
});
await test('refresh at every stage restores the same show, paused, with nothing re-rolled', () => {
  const stages = [lineup(5), must(lineup(6), { type: 'LINEUP_COMPLETE', nonce: 'A1B2C3' }), toDraft(9), locked(9), must(must(locked(9), { type: 'ROUND_BEGIN' }), { type: 'ROUND_RULES_BEGIN' }), finish(intoPlay(locked(9)))];
  for (const s of stages) {
    const st = memory(); S.saveState(st, s, clock, 'tab-1'); const loaded = S.loadState(st, clock + 5); eq(loaded.kind, 'RESTORED', s.phase);
    const back = S.recover(loaded.state, clock + 5);
    eq(back.pause?.reason, 'RECOVERED', `${s.phase} comes back paused`);
    eq([back.phase, back.players.map((p) => [p.id, p.teamId]), back.draft.seed, back.ready.nonce, S.scoreboard(back).A, back.session.currentRoundIndex], [s.phase, s.players.map((p) => [p.id, p.teamId]), s.draft.seed, s.ready.nonce, S.scoreboard(s).A, s.session.currentRoundIndex], `${s.phase} identical`);
  }
  eq(S.recover(fresh(), clock).pause, null, 'the opening screen needs no resume');
});
await test('a countdown interrupted by a refresh never restarts or fires by itself', () => {
  let s = must(must(lineup(6), { type: 'LINEUP_COMPLETE', nonce: 'A1B2C3' }), { type: 'HOST_READY', nonce: 'A1B2C3', method: 'SCAN' });
  s = must(s, { type: 'TIMER_START', id: 'cold.countdown', durationMs: S.RULES.countdownMs });
  const soon = S.recover(JSON.parse(JSON.stringify(s)), clock + 1_000); eq(soon.timers['cold.countdown'].status, 'PAUSED', 'paused'); ok(soon.timers['cold.countdown'].remainingMsWhenPaused <= 2_000, 'remaining kept');
  const late = S.recover(JSON.parse(JSON.stringify(s)), clock + 60_000); eq(late.timers['cold.countdown'].status, 'EXPIRED_WHILE_CLOSED', 'waits for the host');
  eq(late.coldOpen.step, 'COUNTDOWN', 'nothing advanced'); eq(must(must(late, { type: 'RESUME' }), { type: 'TIMER_ACK', id: 'cold.countdown' }).timers['cold.countdown'].status, 'EXPIRED', 'host acknowledges');
});
await test('corrupt save: quarantined, backup restored; both bad: reported, never silently discarded', () => {
  const st = memory(); const s = locked(8); S.saveState(st, s, clock, 't'); S.saveState(st, s, clock, 't');
  st.setItem(S.KEYS.state, st.getItem(S.KEYS.state).slice(0, 400));
  const a = S.loadState(st, 111); eq([a.kind, a.from, a.quarantinedKey], ['RESTORED', 'BACKUP', `${S.KEYS.quarantine}111`], 'backup'); ok(st.m.get(a.quarantinedKey).length === 400, 'raw save kept');
  st.setItem(S.KEYS.state, '{"schemaVersion":1}'); st.setItem(S.KEYS.backup, 'nope');
  const b = S.loadState(st, 222); eq(b.kind, 'CORRUPT', 'corrupt'); ok(st.m.has(`${S.KEYS.quarantine}222`), 'quarantined for export');
  const tampered = JSON.parse(JSON.stringify(must(s, { type: 'SCORE_MANUAL', sourceActionId: 'm', roundIndex: 0, teamId: 'A', pointsDelta: 5, reason: 'seed' }))); tampered.scoreEvents.push({ ...tampered.scoreEvents[0], id: 'forged' });
  st.setItem(S.KEYS.state, JSON.stringify(tampered)); st.removeItem(S.KEYS.backup); eq(S.loadState(st, 333).kind, 'CORRUPT', 'a save with a duplicated award is refused');
  eq(S.loadState(memory(), 1).kind, 'FRESH', 'first run');
});
await test('storage full: the show carries on in memory and says so; two tabs are detected', () => {
  const full = { getItem: () => null, setItem: () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }, removeItem: () => {} };
  const store = S.createStore({ initial: fresh(), storage: full, now: () => (clock += 10), writerId: 'tab-a' });
  ok(store.dispatch({ type: 'START_SHOW' }).ok, 'dispatch still works'); eq([store.getState().phase, store.lastSaveError], ['PLAYER_SETUP', 'QUOTA'], 'in memory');
  const st = memory(); const one = S.createStore({ initial: fresh('tabs'), storage: st, now: () => (clock += 10), writerId: 'tab-a' }); one.dispatch({ type: 'START_SHOW' });
  const mine = st.getItem(S.KEYS.state); ok(!S.isForeignNewer(mine, 'tab-a', one.getState().session.revision, one.getState().session.id), 'own write');
  ok(S.isForeignNewer(mine, 'tab-b', one.getState().session.revision, one.getState().session.id), 'another tab wrote the same or a newer revision');
  ok(!S.isForeignNewer(mine, 'tab-b', one.getState().session.revision + 5, one.getState().session.id), 'an older write from another tab is ignored');
});
await test('snapshots before destructive actions (last 10 kept); migrations are pure and versioned', () => {
  const st = memory(); const store = S.createStore({ initial: toDraft(8, 'snap'), storage: st, now: () => (clock += 10) });
  for (let i = 0; i < 13; i++) store.dispatch({ type: 'DRAFT_REROLL', seed: i });
  const snaps = S.listSnapshots(st); eq(snaps.length, 10, 'kept'); ok(S.readSnapshot(st, snaps[0].id).draft.status !== 'PENDING', 'a snapshot restores');
  store.dispatch({ type: 'RESET', fresh: S.freshIds() }); eq([store.getState().phase, store.getState().players.length, S.listSnapshots(st).at(-1).label], ['START', 0, 'Before Start Over'], 'start over');
  const up = S.migrate({ schemaVersion: 0, old: true }, { 0: (o) => ({ ...o, schemaVersion: 1, added: 1 }) }, 1); eq(up, { ok: true, value: { schemaVersion: 1, old: true, added: 1 } }, 'migrated');
  ok(!S.migrate({ schemaVersion: 0 }, {}, 1).ok && !S.migrate({ schemaVersion: 99 }).ok, 'unknown versions are refused, not guessed');
});

/* ============================== 2. GAMES ============================== */
head('8. Scoring economy (10 points a game, 60 a night)');
await test('every game’s scoring, checked exhaustively: never above 10, exactly 10 where the rules promise it', () => {
  for (let a = 0; a <= 5; a++) for (let b = 0; a + b <= 5; b++) { const p = G.santaSaysPoints(a, b); ok(p.A + p.B === 2 * (a + b) && p.A + p.B <= 10, 'santa'); }
  for (const c of ['A', 'B']) for (const r of ['A', 'B']) for (const s1 of ['A', 'B']) for (const s2 of ['A', 'B']) { const p = G.rpsPoints(c, r, [s1, s2]); eq(p.A + p.B, 10, 'rps'); }
  eq([G.rpsPoints('A', 'B', []), G.rpsPoints('A', null, [])], [{ A: 5, B: 3 }, { A: 5, B: 0 }], 'small brackets');
  eq([G.matchTheCupPoints(4, 0), G.matchTheCupPoints(3, 1), G.matchTheCupPoints(2, 2), G.matchTheCupPoints(1, 3), G.matchTheCupPoints(0, 4), G.matchTheCupPoints(1, 1)], [{ A: 10, B: 0 }, { A: 8, B: 2 }, { A: 5, B: 5 }, { A: 2, B: 8 }, { A: 0, B: 10 }, { A: 2, B: 2 }], 'cup');
  let cases = 0;
  for (let aa = 1; aa <= 24; aa += 1) for (let ha = 0; ha <= aa; ha++) for (let ab = 1; ab <= 24; ab += 3) for (let hb = 0; hb <= ab; hb++) {
    const p = G.sniperPoints(ha, aa, hb, ab); cases++; eq(p.A + p.B, 10, `sniper ${ha}/${aa} v ${hb}/${ab}`); ok(Number.isInteger(p.A) && p.A >= 0 && p.B >= 0, 'whole');
    const ra = ha / aa, rb = hb / ab; if (ra > rb) ok(p.A >= p.B, 'the better rate never gets fewer'); if (ra === rb) eq(p.A, 5, 'equal rates split evenly'); ok(Math.abs(p.A - (ra + rb ? (10 * ra) / (ra + rb) : 5)) < 1, 'within a point of exact');
  }
  eq([G.sniperPoints(0, 9, 0, 9), G.sniperPoints(3, 9, 9, 9), G.sniperPoints(9, 9, 0, 9)], [{ A: 5, B: 5 }, { A: 2, B: 8 }, { A: 10, B: 0 }], 'sniper spot checks');
  eq([G.touchdownsPoints(30, 28.9), G.touchdownsPoints(30, 29), G.touchdownsPoints(20, 31), G.touchdownsPoints(0, 0)], [{ A: 7, B: 3 }, { A: 5, B: 5 }, { A: 3, B: 7 }, { A: 5, B: 5 }], 'touchdowns');
  for (let a = 0; a <= 8; a++) for (let b = 0; a + b <= 8; b++) for (const f of ['A', 'B', null]) { const p = G.micPoints(a, b, f); ok(p.A + p.B === a + b + (f ? 2 : 0) && p.A + p.B <= 10, 'mic'); }
  console.log(`        ${cases} sniper splits checked`);
});
await test('a sold game: seller’s team 4, other team 0-6, total never above 10', () => {
  eq(Array.from({ length: 11 }, (_, n) => G.scaleSold(n)), [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6], 'scale');
  for (let n = 0; n <= 10; n++) { const p = G.soldGamePoints({ A: n, B: 10 - n }, 'B'); eq(p.B, 4, 'bank'); ok(p.A <= 6 && p.A + p.B <= 10, 'cap'); }
  eq(G.runOfShow().map((r) => `${r.sellBefore ? 's' : '-'}${r.swapAfter ? 'w' : '-'}`), ['--', 'sw', 's-', 'sw', 's-', 's-'], 'run of show');
});

head('9. Host Ready code');
/* A reference Version 1-Q matrix for NPG-READY-7F3K2Q with mask 6, produced by two independent encoders
   (python-qrcode 8 and segno 1.6, which agree with each other). See docs/milestone-1.md, "Proof". */
const REFERENCE_7F3K2Q_MASK6 = existsSync(join(root, 'docs', 'qr-reference.json')) ? JSON.parse(readFileSync(join(root, 'docs', 'qr-reference.json'), 'utf8')) : null;
await test('encoder: Version 1 structure (21x21, 233 function + 208 data modules, finders, timing, dark module)', () => {
  const q = G.qrEncode(G.readyPayload('7F3K2Q')); const at = (x, y) => q.modules[y * 21 + x];
  eq([q.size, q.modules.length], [21, 441], 'size'); const fn = G.qrFunctionMask(); eq([fn.reduce((a, b) => a + b, 0), 441 - fn.reduce((a, b) => a + b, 0)], [233, 208], 'module census');
  for (const [cx, cy] of [[3, 3], [17, 3], [3, 17]]) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const ring = Math.max(Math.abs(dx), Math.abs(dy)); eq(at(cx + dx, cy + dy), ring === 2 ? 0 : 1, 'finder'); }
  for (let i = 8; i <= 12; i++) { eq(at(i, 6), i % 2 === 0 ? 1 : 0, 'timing row'); eq(at(6, i), i % 2 === 0 ? 1 : 0, 'timing column'); }
  eq(at(8, 13), 1, 'dark module');
  for (const bad of ['', 'lowercase', 'NPG-READY-1234567', 'TILDE~']) { let threw = false; try { G.qrEncode(bad); } catch { threw = true; } ok(threw, `"${bad}" should be refused`); }
});
await test('encoder: bit-for-bit equal to the reference encoders, for every mask and five payloads', () => {
  ok(REFERENCE_7F3K2Q_MASK6, 'docs/qr-reference.json is missing');
  let compared = 0;
  for (const ref of REFERENCE_7F3K2Q_MASK6.cases) { const q = G.qrEncode(ref.text); const want = ref.byMask[q.mask]; eq(Array.from({ length: 21 }, (_, y) => Array.from(q.modules.slice(y * 21, y * 21 + 21)).join('')), want, `${ref.text} mask ${q.mask}`); compared++; }
  ok(compared >= 5, 'cases');
});
function scene({ w, h, modules, geo = {}, dark = 18, light = 238, bg = 34, blur = 1, noise = 6, gradient = 0, stripes = 0, seed = 1 }) {
  const { cx = 0.5, cy = 0.5, widthFrac = 0.12, yawDeg = 0, pitchDeg = 0, rollDeg = 0 } = geo; const side = widthFrac * w, f = 1.2 * w, R = Math.PI / 180;
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([px, py]) => { let X = (px * side) / 2, Y = (py * side) / 2, Z = 0; let x1 = X * Math.cos(rollDeg * R) - Y * Math.sin(rollDeg * R), y1 = X * Math.sin(rollDeg * R) + Y * Math.cos(rollDeg * R); X = x1; Y = y1; x1 = X * Math.cos(yawDeg * R); let z1 = -X * Math.sin(yawDeg * R); X = x1; Z = z1; y1 = Y * Math.cos(pitchDeg * R) - Z * Math.sin(pitchDeg * R); z1 = Y * Math.sin(pitchDeg * R) + Z * Math.cos(pitchDeg * R); const k = f / (f + z1); return [cx * w + X * k, cy * h + y1 * k]; });
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q; const dx3 = x0 - x1 + x2 - x3, dy3 = y0 - y1 + y2 - y3; let m;
  if (dx3 === 0 && dy3 === 0) m = [x1 - x0, x2 - x1, x0, y1 - y0, y2 - y1, y0, 0, 0, 1];
  else { const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, den = dx1 * dy2 - dx2 * dy1, a13 = (dx3 * dy2 - dx2 * dy3) / den, a23 = (dx1 * dy3 - dx3 * dy1) / den; m = [x1 - x0 + a13 * x1, x3 - x0 + a23 * x3, x0, y1 - y0 + a13 * y1, y3 - y0 + a23 * y3, y0, a13, a23, 1]; }
  const [a, b, c, d, e, ff, g, hh, i] = m; const A_ = e * i - ff * hh, B_ = -(d * i - ff * g), C_ = d * hh - e * g, det = a * A_ + b * B_ + c * C_;
  const inv = [A_ / det, (c * hh - b * i) / det, (b * ff - c * e) / det, B_ / det, (a * i - c * g) / det, (c * d - a * ff) / det, C_ / det, (b * g - a * hh) / det, (a * e - b * d) / det];
  const rng = S.mulberry32(seed); let img = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const den = inv[6] * x + inv[7] * y + inv[8], u = (inv[0] * x + inv[1] * y + inv[2]) / den, v = (inv[3] * x + inv[4] * y + inv[5]) / den; let val = bg + 14 * Math.sin(x * 0.011) * Math.cos(y * 0.017); if (u >= 0 && u < 1 && v >= 0 && v < 1) { const mx = Math.floor(u * 29) - 4, my = Math.floor(v * 29) - 4; val = mx >= 0 && my >= 0 && mx < 21 && my < 21 && modules[my * 21 + mx] ? dark : light; } img[y * w + x] = val; }
  for (let pass = 0; pass < (blur > 0 ? 2 : 0); pass++) { const r = blur, tmp = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let acc = 0; for (let x = -r; x <= r; x++) acc += img[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { tmp[y * w + x] = acc / (2 * r + 1); acc += img[y * w + Math.min(w - 1, x + r + 1)] - img[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { img[y * w + x] = acc / (2 * r + 1); acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } } }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = img[y * w + x]; if (gradient) v *= 1 - gradient * (x / w); if (stripes) v *= 1 - stripes * (0.5 + 0.5 * Math.sin(y * 0.9)); if (noise) v += (rng() + rng() + rng() - 1.5) * 2 * noise; out[y * w + x] = v < 0 ? 0 : v > 255 ? 255 : v; }
  return out;
}
const CODE = G.qrEncode(G.readyPayload('7F3K2Q'));
await test('verifier: locks on across distance, angle, rotation, dim light, banding and soft focus (14 synthetic TV frames)', () => {
  const W = 1920, H = 1080; const rows = [];
  const frames = [
    ['frontal, 8 px per module', { widthFrac: 0.12 }, {}], ['far, 4 px per module', { widthFrac: 0.06 }, {}], ['35 degrees to the side, tilted 8', { widthFrac: 0.1, yawDeg: 35, rollDeg: 8 }, {}],
    ['40 degrees the other way, looking down 15', { widthFrac: 0.1, yawDeg: -40, pitchDeg: 15 }, {}], ['phone upside down', { widthFrac: 0.1, rollDeg: 180 }, {}], ['phone held upright (90)', { widthFrac: 0.1, rollDeg: 90 }, {}],
    ['tilted 37', { widthFrac: 0.1, rollDeg: 37 }, {}], ['dim, low contrast', { widthFrac: 0.1 }, { dark: 70, light: 170, noise: 8 }], ['half the screen dimmer, banding', { widthFrac: 0.1, yawDeg: 20 }, { gradient: 0.5, stripes: 0.25, noise: 8 }],
    ['soft focus', { widthFrac: 0.12 }, { blur: 3 }], ['code in a corner of the frame', { widthFrac: 0.09, cx: 0.82, cy: 0.2, yawDeg: 25 }, {}], ['very close, code fills half the frame', { widthFrac: 0.55 }, { blur: 2 }],
    ['720p camera, 5 px per module', { widthFrac: 0.12, w: 1280, h: 720 }, {}], ['heavy sensor noise', { widthFrac: 0.11 }, { noise: 14 }],
  ];
  for (const [name, geo, opt] of frames) { const w = geo.w ?? W, h = geo.h ?? H; const frame = scene({ w, h, modules: CODE.modules, geo, ...opt }); const t0 = performance.now(); const r = G.findReadyCode(frame, w, h, CODE.modules); rows.push(`${name}: ${r.mismatches} wrong modules, ${(performance.now() - t0).toFixed(0)} ms`); ok(r.found && r.mismatches <= G.READY_MAX_MISMATCH && r.quad?.length === 8, `${name}: not found (${r.mismatches} mismatches, ${r.finders} finders)`); }
  console.log(rows.map((r) => `        ${r}`).join('\n'));
});
await test('verifier: refuses every other code and every codeless frame', () => {
  const W = 1280, H = 720; const rng = S.mulberry32(99); let closest = 208;
  for (let i = 0; i < 40; i++) { const nonce = S.randomNonce(i + 1000); if (nonce === '7F3K2Q') continue; const r = G.findReadyCode(scene({ w: W, h: H, modules: G.qrEncode(G.readyPayload(nonce)).modules, geo: { widthFrac: 0.16 }, seed: i }), W, H, CODE.modules); ok(!r.found, `accepted the code for ${nonce}`); closest = Math.min(closest, r.mismatches); }
  let minDiff = 208; const fn = G.qrFunctionMask();
  for (let i = 0; i < 3000; i++) { const other = G.qrEncode(G.readyPayload(S.randomNonce(Math.floor(rng() * 2 ** 31)))); if (other.mask !== CODE.mask) continue; let d = 0; for (let k = 0; k < 441; k++) if (!fn[k] && other.modules[k] !== CODE.modules[k]) d++; if (d) minDiff = Math.min(minDiff, d); }
  ok(minDiff >= 14, `two valid codes differed in only ${minDiff} data modules`); ok(G.READY_MAX_MISMATCH < 14, 'the acceptance limit must stay under the Reed-Solomon distance of 14');
  ok(!G.findReadyCode(scene({ w: W, h: H, modules: new Uint8Array(441), noise: 30 }), W, H, CODE.modules).found, 'blank wall');
  const snow = new Uint8Array(W * H); for (let i = 0; i < snow.length; i++) snow[i] = Math.floor(rng() * 256); ok(!G.findReadyCode(snow, W, H, CODE.modules).found, 'pure noise');
  ok(!G.findReadyCode(new Uint8Array(W * H).fill(255), W, H, CODE.modules).found && !G.findReadyCode(new Uint8Array(10), 4, 4, CODE.modules).found, 'white frame, tiny frame');
  console.log(`        closest wrong code seen on camera: ${closest} of 208 modules off (limit ${G.READY_MAX_MISMATCH}); closest of 3,000 other valid codes on paper: ${minDiff}`);
});

/* ============================== 3. ANNOUNCER ============================== */
head('10. Script, captions, cue ids');
await test('197 scripted cues, read from docs/elevenlabs-lines.txt with no drift; app-only cues never collide', () => {
  eq(Object.keys(A.SCRIPT).length, 197, 'cue count');
  const path = join(root, 'docs', 'elevenlabs-lines.txt');
  if (existsSync(path)) { const rows = readFileSync(path, 'utf8').split(/\r?\n/); let n = 0; for (let i = 0; i < rows.length; i++) if (A.SCRIPT[rows[i].trim()] !== undefined) { eq(A.SCRIPT[rows[i].trim()], rows[i + 1].trim(), rows[i].trim()); n++; } eq(n, 197, 'all cues compared'); }
  for (const id of Object.keys(A.APP_CUES)) ok(id.startsWith('APP-') && A.SCRIPT[id] === undefined, id);
  eq(A.line('ENTRY-07', { entered_name: 'Bob Smith' }).caption, 'You don’t look like Bob Smith?'.replace('’', "'"), 'the mismatch line, word for word');
});
await test('every cue id used by src/main.ts exists', () => {
  const path = join(root, 'src', 'main.ts'); if (!existsSync(path)) return;
  const used = new Set([...readFileSync(path, 'utf8').matchAll(/'((?:OPEN|ENTRY|READY|INTRO|BOARD|SWAP|SELL|SYS|FINALE|GAME\d-[A-Z]+|APP-[A-Z]+(?:-[A-Z]+)?)-(?:\d\d|[AB]))'/g)].map((m) => m[1]));
  ok(used.size >= 30, `only ${used.size} cue ids found`); for (const id of used) ok(A.cueText(id) !== undefined, `unknown cue ${id}`);
  console.log(`        ${used.size} cue ids in use`);
});
await test('placeholders, "say it like", clip names', () => {
  const l = A.line('ENTRY-04', { nickname: 'Duy' }, { nickname: 'Zwee' }); eq([l.caption, l.speech, l.clipKeys], ['Identity confirmed. Welcome, Duy!', 'Identity confirmed. Welcome, Zwee!', ['entry-04__duy']], 'line');
  eq(A.line('OPEN-03').clipKeys, ['open-03'], 'fixed cue'); eq(A.line('BOARD-02', { santa_points_words: 'twelve', grinch_points_words: 'nine' }).clipKeys, ['board-02__twelve_nine'], 'two placeholders');
  eq(A.line('ENTRY-04').clipKeys, [], 'an unfilled line has no clip'); eq(A.line('NOPE-01').caption, 'NOPE-01', 'unknown cue still shows something');
});
await test('numbers as words; standings at 0-0, tied, close, ahead, far ahead', () => {
  eq([0, 1, 9, 10, 13, 20, 21, 26, 40, 60, 99, 100, 115].map(A.numberWords), ['zero', 'one', 'nine', 'ten', 'thirteen', 'twenty', 'twenty-one', 'twenty-six', 'forty', 'sixty', 'ninety-nine', 'one hundred', 'one hundred fifteen'], 'words');
  const said = (a, b) => A.standingsLines(a, b).map((l) => l.cueId).join(' ');
  eq([said(0, 0), said(21, 21), said(26, 24), said(18, 23), said(30, 20), said(14, 20)], ['BOARD-02 BOARD-05', 'BOARD-02 BOARD-05', 'BOARD-02 BOARD-03 BOARD-06', 'BOARD-02 BOARD-04', 'BOARD-02 BOARD-03 BOARD-07', 'BOARD-02 BOARD-04'], 'cue choice');
  eq(A.standingsLines(26, 21)[0].caption, 'Team Santa, twenty-six. Team Grinch, twenty-one.', 'caption'); eq([A.pointsWords(1), A.pointsWords(2), A.listWords(['Kev', 'Arwen', 'Tali'])], ['One point', 'Two points', 'Kev, Arwen and Tali'], 'helpers');
});
await test('captions are cut into sentence-sized pieces of at most 140 characters, losing nothing', () => {
  for (const [id, text] of [...Object.entries(A.SCRIPT), ...Object.entries(A.APP_CUES)]) { const filled = text.replace(/\{[a-z_]+\}/g, 'Natalia Padmore-Montgomery'); const parts = A.chunkText(filled); ok(parts.length >= 1 && parts.every((p) => p.length <= 140), `${id} piece too long`); eq(parts.join(' '), filled.replace(/\s+/g, ' ').trim(), id); }
  eq(A.chunkText('One. Two. Three.', 8), ['One.', 'Two.', 'Three.'], 'sentence split'); ok(A.chunkText('word '.repeat(80)).every((p) => p.length <= 140), 'no punctuation');
});

/* fakes on a virtual clock */
class VClock { t = 0; q = []; n = 0; now = () => this.t; setTimeout = (fn, ms) => { const id = ++this.n; this.q.push({ id, at: this.t + Math.max(0, ms), fn }); return id; }; clearTimeout = (id) => { this.q = this.q.filter((x) => x.id !== id); };
  async settle() { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); }
  async advance(ms) { const end = this.t + ms; for (;;) { await this.settle(); const due = this.q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!due) break; this.t = due.at; this.q = this.q.filter((x) => x !== due); due.fn(); } this.t = end; await this.settle(); } }
function rig(over = {}) {
  const clk = new VClock(); const log = []; let live = 0; let maxLive = 0; const settings = { ...S.DEFAULT_SETTINGS, ...over.settings };
  const speech = { mode: over.mode ?? 'normal', ok: true, available() { return this.ok; }, voices: () => [], cancel() { if (this.cur) { clk.clearTimeout(this.cur.a); clk.clearTimeout(this.cur.b); live = 0; log.push(`cancel@${clk.t}`); this.cur = null; } },
    speak(text, _o, cb) { live++; maxLive = Math.max(maxLive, live); log.push(`speak@${clk.t}:${text}`); const cur = { a: 0, b: 0 }; this.cur = cur; if (this.mode === 'stall') return; if (this.mode === 'error') { cur.a = clk.setTimeout(() => { live = 0; cb.onError('synthesis-failed'); }, 20); return; }
      cur.a = clk.setTimeout(() => { log.push(`start@${clk.t}`); cb.onStart(); }, 40); if (this.mode !== 'noend') cur.b = clk.setTimeout(() => { live = 0; this.cur = null; log.push(`end@${clk.t}`); cb.onEnd(); }, 40 + text.length * 60); } };
  const clipSet = new Set(over.clips ?? []); const clips = { fail: over.clipFail ?? false, has: (k) => clipSet.has(k), stop() {}, play(k, cb) { log.push(`clip@${clk.t}:${k}`); if (this.fail) { clk.setTimeout(() => cb.onError('clip'), 10); return; } clk.setTimeout(() => cb.onStart(), 5); clk.setTimeout(() => cb.onEnd(), 900); } };
  const sfx = { unlock: () => true, ready: () => true, play: (n) => log.push(`sfx@${clk.t}:${n}`), duck: (on) => log.push(`duck:${on}`), freeze() {}, setMix() {} };
  const captions = []; const statuses = [];
  const director = new A.AudioDirector({ clock: clk, speech, clips, sfx, hooks: { onCaption: (e) => { captions.push(e); log.push(`caption@${clk.t}:${e.text}`); }, onStatus: (s, n) => statuses.push([s, n]) } }, settings);
  return { clk, log, speech, clips, director, captions, statuses, settings, maxLive: () => maxLive, runner: new A.BeatRunner(director, clk) };
}
const L = (text, cueId = 'T-01') => ({ cueId, caption: text, speech: text, clipKeys: [cueId.toLowerCase()] });

head('11. AudioDirector (fake speech, virtual clock)');
await test('caption appears with the line, before the voice starts; a new line interrupts, speech never overlaps', async () => {
  const r = rig(); const first = r.director.speak(L('First line of the show.')); await r.clk.advance(100);
  const second = r.director.speak(L('Second line.')); eq(await first, 'cancelled', 'first'); await r.clk.advance(5000); eq(await second, 'ended', 'second');
  ok(r.log.indexOf('caption@0:First line of the show.') < r.log.indexOf('speak@0:First line of the show.'), 'caption first'); eq(r.maxLive(), 1, 'utterances alive at once'); eq(r.captions.every((c) => c.spoken), true, 'spoken flag');
});
await test(`a voice that has not started after ${A.STALL_MS} ms: captions plus a beep, a notice, and the show moves on`, async () => {
  const r = rig({ mode: 'stall' }); let done = null; r.director.speak(L('Stalled line one.')).then((o) => (done = o)); await r.clk.advance(A.STALL_MS - 1); eq(done, null, 'still waiting');
  await r.clk.advance(2); ok(r.log.includes(`sfx@${A.STALL_MS}:beep`), 'beep at the stall mark'); eq(r.statuses.at(-1), ['VOICE', 'The voice stalled. Captions and beeps carry on.'], 'notice');
  await r.clk.advance(4000); eq(done, 'ended', 'line completed as a caption'); await Promise.all([r.director.speak(L('Stalled line two.')), r.clk.advance(8000)]);
  eq(r.director.status(), 'SFX_ONLY', 'after two stalls the device voice is no longer asked'); const asked = r.log.filter((x) => x.startsWith('speak@')).length; await Promise.all([r.director.speak(L('Third.')), r.clk.advance(4000)]); eq(r.log.filter((x) => x.startsWith('speak@')).length, asked, 'no third attempt');
  r.speech.mode = 'normal'; r.director.retryVoice(); await Promise.all([r.director.speak(L('Back.')), r.clk.advance(4000)]); eq(r.director.status(), 'VOICE', 'retry brings it back');
});
await test('a voice that starts but never reports an end is ended by the watchdog', async () => {
  const r = rig({ mode: 'noend' }); let done = null; r.director.speak(L('This never ends by itself.')).then((o) => (done = o)); await r.clk.advance(3000); eq(done, null, 'not yet'); await r.clk.advance(4000); eq(done, 'ended', 'watchdog');
});
await test('no speech engine at all: captions only with beeps, never blocked', async () => {
  const r = rig(); r.speech.ok = false; eq(r.director.status(), 'SFX_ONLY', 'status'); let done = null; r.director.speak(L('Silent night.')).then((o) => (done = o)); await r.clk.advance(1400); eq(done, 'ended', 'done'); eq([r.captions[0].spoken, r.log.filter((x) => x.includes('speak@')).length, r.log.filter((x) => x.includes(':beep')).length], [false, 0, 1], 'caption + beep');
});
await test('mute: speech stops at once, the caption stays, nothing replays on unmute', async () => {
  const r = rig(); let done = null; r.director.speak(L('A long line that will be muted halfway through.')).then((o) => (done = o)); await r.clk.advance(500);
  r.director.applySettings({ ...r.settings, muted: true }); ok(r.log.includes('cancel@500'), 'cancelled in the same tick'); eq(r.director.status(), 'CAPTIONS_ONLY', 'status'); await r.clk.advance(3000); eq(done, 'ended', 'the line ends as a caption');
  const before = r.log.length; r.director.applySettings({ ...r.settings, muted: false }); await r.clk.advance(5000); eq(r.log.slice(before).filter((x) => x.startsWith('speak@')), [], 'nothing stale replays');
  r.director.playSfx('chime'); ok(r.log.at(-1).endsWith(':chime'), 'effects are back');
});
await test('recorded clip by cue id when listed, device voice when it is not or when the clip fails', async () => {
  const a = rig({ clips: ['open-03'] }); await Promise.all([a.director.speak(A.line('OPEN-03')), a.clk.advance(2000)]); eq([a.log.some((x) => x.includes('clip@0:open-03')), a.log.some((x) => x.startsWith('speak@'))], [true, false], 'clip played');
  const b = rig({ clips: ['open-03'], clipFail: true }); await Promise.all([b.director.speak(A.line('OPEN-03')), b.clk.advance(9000)]); ok(b.log.some((x) => x.startsWith('speak@10:Tonight will be filled')), 'fell back to the device voice');
  const c = rig({ clips: ['open-03'], settings: { voiceSource: 'DEVICE' } }); await Promise.all([c.director.speak(A.line('OPEN-03')), c.clk.advance(9000)]); ok(!c.log.some((x) => x.startsWith('clip@')), 'device voice forced');
  const d = rig({ clips: ['entry-04__kev'] }); await Promise.all([d.director.speak(A.line('ENTRY-04', { nickname: 'Kev' })), d.clk.advance(2000)]); ok(d.log.some((x) => x.includes('clip@0:entry-04__kev')), 'per-name variant');
});
await test('voice choice: saved voice, else local en-US, else local English, else default; novelty voices never auto-picked', () => {
  const v = (name, lang, local = true, isDefault = false) => ({ uri: name, name, lang, local, isDefault });
  const list = [v('Zarvox', 'en-US'), v('Thomas', 'fr-FR', true, true), v('Daniel', 'en-GB'), v('Samantha', 'en-US'), v('Google US English', 'en-US', false), v('Ava (Premium)', 'en-US')];
  eq([A.pickVoice(list, null).name, A.pickVoice(list, 'Daniel').name, A.pickVoice(list.slice(0, 3), null).name, A.pickVoice([list[1]], null).name, A.pickVoice([], null)], ['Ava (Premium)', 'Daniel', 'Daniel', 'Thomas', null], 'choices');
});

head('12. BeatRunner (one beat list drives voice, caption and screen)');
const beats = (r, trace) => ({ id: 'demo', reset: () => trace.push('reset'), settle: () => trace.push('settle'), beats: [
  { line: L('Beat zero.'), enter: (c) => trace.push(`enter0:${c.instant}`), sfx: 'whoosh' }, { line: L('Beat one, a longer line to speak.'), enter: (c) => trace.push(`enter1:${c.instant}`), holdMs: 1000 },
  { waitMs: 500, enter: (c) => trace.push(`enter2:${c.instant}`) }, { line: L('Beat three, the last.'), enter: (c) => trace.push(`enter3:${c.instant}`) }] });
await test('beats run in order; the cue, the caption and the voice of a beat start together', async () => {
  const r = rig(); const trace = []; const order = []; r.runner.onBeat = (id, i) => order.push(`${id}:${i}`); let out = null; r.runner.run(beats(r, trace)).then((o) => (out = o)); await r.clk.advance(20000);
  eq([out, trace, order], ['done', ['enter0:false', 'enter1:false', 'enter2:false', 'enter3:false'], ['demo:0', 'demo:1', 'demo:2', 'demo:3']], 'order');
  const at = (kind, text) => Number(r.log.find((x) => x.startsWith(`${kind}@`) && x.includes(text)).split('@')[1].split(':')[0]);
  for (const text of ['Beat zero', 'Beat one', 'Beat three']) eq(at('caption', text), at('speak', text), `${text}: caption and voice at the same instant`);
  eq(at('sfx', 'whoosh'), at('caption', 'Beat zero'), 'sound with its beat'); const ends = r.log.filter((x) => x.startsWith('end@')).map((x) => Number(x.slice(4)));
  ok(at('caption', 'Beat three') - ends[1] >= 1500, `hold (1000) and wait (500) honoured: ${at('caption', 'Beat three') - ends[1]}`);
});
await test('freeze mid-line: speech is cancelled in the same tick; resume says that line again without replaying its cue', async () => {
  const r = rig(); const trace = []; let out = null; r.runner.run(beats(r, trace)).then((o) => (out = o)); await r.clk.advance(900);
  const t = r.clk.t; r.runner.pause(); ok(r.log.includes(`cancel@${t}`), 'cancel at the freeze instant'); await r.clk.advance(60000); eq([out, trace], [null, ['enter0:false', 'enter1:false']], 'nothing moves while frozen');
  r.runner.resume(); await r.clk.advance(20000); eq([out, trace.filter((x) => x.startsWith('enter1')).length, r.log.filter((x) => x.includes('speak@') && x.includes('Beat one')).length], ['done', 1, 2], 'line repeated, cue not');
});
await test('freeze during a dramatic pause keeps the time still owed', async () => {
  const r = rig(); const trace = []; r.runner.run(beats(r, trace)); await r.clk.advance(40 + 10 * 60 + 40 + 32 * 60 + 300); r.runner.pause(); await r.clk.advance(30000); eq(trace.length, 2, 'still in the hold'); r.runner.resume(); await r.clk.advance(600); eq(trace.length, 2, '700 ms of the hold remain'); await r.clk.advance(200); eq(trace.at(-1), 'enter2:false', 'then it moves on');
});
await test('skip: remaining cues land instantly, the last caption stays up; replay: resets and starts over', async () => {
  const r = rig(); const trace = []; let out = null; r.runner.run(beats(r, trace)).then((o) => (out = o)); await r.clk.advance(300); r.runner.skip(); await r.clk.settle();
  eq([out, trace, r.captions.at(-1).text, r.captions.at(-1).spoken], ['skipped', ['enter0:false', 'enter1:true', 'enter2:true', 'enter3:true', 'settle'], 'Beat three, the last.', false], 'skip');
  const r2 = rig(); const t2 = []; let out2 = null; r2.runner.run(beats(r2, t2)).then((o) => (out2 = o)); await r2.clk.advance(1500); r2.runner.replay(); await r2.clk.advance(20000);
  eq([out2, t2.slice(0, 4)], ['done', ['enter0:false', 'enter1:false', 'reset', 'enter0:false']], 'replay');
});
await test('resume after a refresh starts on the saved beat with earlier cues applied instantly; a new step cancels the old', async () => {
  const r = rig(); const trace = []; let out = null; r.runner.run(beats(r, trace), 2).then((o) => (out = o)); await r.clk.advance(10000); eq([out, trace], ['done', ['enter0:true', 'enter1:true', 'enter2:false', 'enter3:false']], 'from beat 2');
  const r2 = rig(); let a = null; r2.runner.run(beats(r2, [])).then((o) => (a = o)); await r2.clk.advance(200); const b = r2.runner.run({ id: 'next', beats: [{ line: L('Next step.') }] }); await r2.clk.advance(3000); eq([a, await b], ['cancelled', 'done'], 'handover');
});

/* ============================== 3b. ASSET MAPPING ============================== */
head('13. Renderings in two styles, backdrops per page');
await test('one file name per contestant, the same in both folders; 3D is the default and the choice survives a save', () => {
  const list = S.renderManifest(); eq(list.length, S.ROSTER.length * 2, 'two files per contestant'); eq(new Set(list.map((x) => x.path)).size, list.length, 'no two contestants share a file');
  for (const r of S.ROSTER) { const a = S.renderPath(r.id, '3D'), b = S.renderPath(r.id, 'PIXEL'); ok(a.startsWith('assets/players-3d/') && b.startsWith('assets/players-pixel/'), `${r.id}: folders`); eq(a.slice(18), b.slice(21), `${r.id}: same name in both folders`); ok(/^[a-z0-9-]+\.webp$/.test(a.slice(18)), `${r.id}: a name any web server will serve`); }
  eq(S.renderPath('kevin-duy'), 'assets/players-3d/kevin-duy.webp', 'default style is 3D'); eq(S.renderPath('kevin-duy', 'PIXEL'), 'assets/players-pixel/kevin-duy.webp', 'pixel path');
  eq(S.renderPath('x', '3D', [{ id: 'x', fullName: 'X', file: 'custom-name' }]), 'assets/players-3d/custom-name.webp', 'the file column overrides the id'); eq(S.renderPath('late-guest', 'PIXEL'), 'assets/players-pixel/late-guest.webp', 'an unknown id maps to itself');
  const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
  eq(S.loadSettings(store).renderStyle, '3D', 'first run'); S.saveSettings(store, { ...S.loadSettings(store), renderStyle: 'PIXEL' }); eq(S.loadSettings(store).renderStyle, 'PIXEL', 'saved'); mem.set(S.KEYS.settings, JSON.stringify({ renderStyle: 'sepia' })); eq(S.loadSettings(store).renderStyle, '3D', 'a damaged value falls back');
});
await test('the style is a setting, not game state: no reducer action can carry it and the saved show never mentions it', () => {
  const s = locked(8, 'style'); ok(!JSON.stringify(s).includes('renderStyle') && !JSON.stringify(s).includes('players-pixel'), 'the saved show mentions a render style');
  const r = S.reduce(s, { type: 'SET_RENDER_STYLE', style: 'PIXEL', actionId: 'x', at: 1 }); ok(!r.ok && r.state === s && r.error.code === 'UNKNOWN_ACTION', 'the reducer accepted a render-style action');
});
await test('nine final backdrops, backdrop-01 to backdrop-09, mapped to the sixteen pages as approved; each falls back to the opening scene', () => {
  eq(Object.values(G.BACKDROPS), Array.from({ length: 9 }, (_, i) => `assets/backdrops/backdrop-0${i + 1}.webp`), 'the nine file names');
  const scene = (page) => Number(G.backdropChain(page)[0].match(/backdrop-0(\d)\.webp$/)[1]);
  eq(['start', 'entry', 'ready', 'countdown', 'intro', 'draft'].map(scene), [1, 1, 1, 1, 1, 1], 'scene 01'); eq(S.GAME_ORDER.map(scene), [2, 3, 4, 5, 6, 7], 'scenes 02 to 07 are games 1 to 6');
  eq(['scoreboard', 'sell', 'swap'].map(scene), [8, 8, 8], 'scene 08'); eq(scene('winner'), 9, 'scene 09'); eq(Object.keys(G.PAGES).length, 16, 'sixteen pages');
  for (const key of Object.keys(G.PAGES)) { const chain = G.backdropChain(key); eq(new Set(chain).size, chain.length, `${key}: a file is listed twice`); ok(chain.includes(G.BACKDROPS.opening), `${key}: ends at the opening scene`); ok(chain.every((f) => /^assets\/backdrops\/backdrop-0\d(-[a-z-]+)?\.webp$/.test(f)), `${key}: ${chain}`); }
  eq(G.backdropChain('SNIPER')[1], 'assets/backdrops/backdrop-05-candy-cane-sniper.webp', 'the long name from docs/backdrop-list.md is accepted too'); ok(G.backdropManifest().length === new Set(G.backdropManifest()).size && G.backdropManifest().includes(G.OPENING_ART) && G.backdropManifest().length === 19, 'manifest');
});

/* ============================== 4. DESIGN TOKENS ============================== */
head('14. Contrast (WCAG 2 relative luminance), from css/styles.css');
await test('essential text pairs are at least 7:1', () => {
  const cssPath = join(root, 'css', 'styles.css'); if (!existsSync(cssPath)) return;
  const css = readFileSync(cssPath, 'utf8'); const token = (name) => { const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`)); ok(m, `token --${name} not found`); return m[1]; };
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const pairs = [['cream', 'ink', 'captions, on the caption plate'], ['ink', 'cream', 'names and scores on cards'], ['ink', 'gold', 'primary button label'], ['cream', 'pine', 'titles on the stage'], ['cream', 'santa-deep', 'label on Team Santa red'], ['ink', 'grinch', 'label on Team Grinch green'], ['gold', 'pine', 'gold accents on the stage'], ['cream', 'pine-deep', 'host menu text'], ['ink', 'gold-lo', 'button label on the shaded band of gold'], ['ink', 'grinch-lo', 'label on the shaded band of green'], ['ink', 'cream-lo', 'label on the shaded band of cream'], ['ink', 'ice-lo', 'label on the shaded band of ice'], ['cream', 'santa-lo', 'label on the shaded band of red'], ['cream', 'board-hi', 'captions on the lit band of the caption plate']];
  const lines = []; for (const [fg, bg, where] of pairs) { const r = ratio(token(fg), token(bg)); lines.push(`${r.toFixed(1)}:1 ${where}`); ok(r >= 7, `${where}: ${fg} on ${bg} is ${r.toFixed(2)}:1`); }
  console.log(`        ${lines.join(' | ')}`);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.map((f) => ` - ${f}`).join('\n')); process.exit(1); }
