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
     5. Host Ready check: the camera loop
     6. Boot, refresh recovery, wake lock, service worker
   ========================================================================== */

import {
  KEYS, MIN_PLAYERS, RULES, TEAMS, TEAM_IDS, GAME_ORDER,
  activeTeamPlayers, clearAssets, createInitialState, createStore, currentRound, deleteAsset, firstName, freshIds, getAsset,
  isForeignNewer, listAssetIds, listSnapshots, loadSettings, loadState, playerById, putAsset, randomNonce, randomSeed, readSnapshot,
  recover, renderPath, saveSettings, scoreboard, selfTest, teamPlayers, timerRemaining, undoLabel, uuid, clampSettings,
  RENDER_DIRS, RENDER_LABEL, RENDER_STYLES, ROSTER, renderManifest, renderStem,
} from './state.js';
import type { ActionInput, AppState, EntryOutcome, Player, ReduceResult, Rejection, RenderStyle, Settings, StorageLike, Store, TeamId } from './state.js';
import { GAMES, OPENING_ART, QR_SIZE, backdropChain, backdropManifest, findReadyCode, gameAt, qrEncode, readyPayload, runOfShow, toGray } from './games.js';
import type { PageKey, QrCode } from './games.js';
import { BeatRunner, MUSIC_BASE, MUSIC_CREDIT, MUSIC_FILES, STATUS_LABEL, VOICE_CLIP_BASE, browserClock, createBrowserAudio, line, listWords, numberWords, pointsWords, standingsLines } from './announcer.js';
import type { AudioDirector, AudioStatus, Beat, BrowserAudio, Line, Sequence, SfxName } from './announcer.js';

/* --------------------------------------------------------------------------
   1. Runtime and helpers
   -------------------------------------------------------------------------- */

type Child = Node | string | null | undefined | false;
type Props = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, '').toLowerCase(), v);
    else if (k === 'class') el.className = String(v);
    else if (k === 'text') el.textContent = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const icon = (id: string): SVGSVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ico');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
};
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

let store: Store;
let settings: Settings;
let audio: BrowserAudio;
let director: AudioDirector;
let runner: BeatRunner;
let storage: StorageLike | null = null;
let app: HTMLElement;

type SetupStep = 'idle' | 'scan' | 'result' | 'nick';
type CamState = 'off' | 'on' | 'sight' | 'locked' | 'denied';

const view = {
  unlocked: false,
  /** Narration in flight, by sequence id. */
  busy: null as string | null,
  setupStep: 'idle' as SetupStep,
  /** Draft cards revealed so far during the ceremony. */
  revealed: 0,
  picked: null as string | null,
  /** What the score pills show. Lags the ledger until the points beat lands. */
  tracker: { A: 0, B: 0 } as Record<TeamId, number>,
  /** Keeps a screen up while its last line plays, after the state has already moved on. */
  holdScreen: null as string | null,
  lastSeq: null as Sequence | null,
  lastSeqPhase: '',
  resumeAt: null as { segment: string; beat: number } | null,
  cam: 'off' as CamState,
  camSince: 0,
  menuOpen: false,
  menuTab: 'sound',
  draftError: null as Rejection | null,
  reduceMotion: false,
  speed: 1,
  /** The contestant whose card is still flying to the lineup. */
  arriving: null as string | null,
  /** Idempotency key for the next manual score correction. Minted when the form opens, not when it is tapped. */
  manualKey: '',
  manual: { round: 0, team: 'A' as TeamId, delta: 1, reason: 'Ruling' },
  pairPick: [] as string[],
};

const state = (): AppState => store.getState();
const reducedMotion = (): boolean => view.reduceMotion;

function dispatch(action: ActionInput): ReduceResult {
  const r = store.dispatch(action);
  if (!r.ok && r.error.code !== 'WRONG_PHASE') notice(r.error.message, r.error.recovery);
  if (store.lastSaveError) notice('This phone could not save the show.', 'Keep this tab open. Scores and teams are safe while it stays open.');
  paint();
  return r;
}

let noticeTimer = 0;
function notice(what: string, fix: string, ms = 5200): void {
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
function named(cueId: string, key: string, shown: string, rosterId: string | null, extra: Record<string, string> = {}): Line {
  const entry = rosterId ? state().roster.find((r) => r.id === rosterId) : undefined;
  const say = (rosterId && settings.pronunciations[rosterId]) || entry?.sayLike;
  return line(cueId, { ...extra, [key]: shown }, say ? { [key]: say } : {});
}

/* ---- faces: every contestant has one rendering per style ------------------------------------
   For the style on screen, best source first:
     1. a picture the host loaded on this phone for that style (IndexedDB, never uploaded)
     2. the bundled file: assets/players-3d/<stem>.webp or assets/players-pixel/<stem>.webp
     3. the same two sources in the other style, so a half-finished set never leaves a hole
     4. drawn initials
   Each lookup is remembered, so a repaint or a style switch neither flickers nor refetches.
   Every element that shows a face carries data-roster, which is all a style switch needs to find it. */

type Found = { url: string; style: RenderStyle; lowRes: boolean } | null;
const localRenders = new Map<string, string>(); // "<style>:<rosterId>" -> blob URL
const probes = new Map<string, Promise<Found>>(); // url -> does it decode
const found = new Map<string, Found>(); // "<style>:<rosterId>" -> the source to show
const renderKey = (style: RenderStyle, rosterId: string): string => `${style}:${rosterId}`;
const otherStyle = (style: RenderStyle): RenderStyle => (style === '3D' ? 'PIXEL' : '3D');
const initials = (name: string): string =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

function probe(url: string, style: RenderStyle): Promise<Found> {
  let p = probes.get(url);
  if (!p) {
    p = new Promise<Found>((resolve) => {
      const img = new Image();
      // True pixel art (a small source) is scaled with hard edges. A full-size file is left to scale smoothly.
      img.onload = () => resolve({ url, style, lowRes: img.naturalWidth > 0 && img.naturalWidth <= 256 });
      img.onerror = () => resolve(null);
      img.src = url;
    });
    probes.set(url, p);
  }
  return p;
}

async function resolveRender(rosterId: string, style: RenderStyle): Promise<Found> {
  const key = renderKey(style, rosterId);
  if (found.has(key)) return found.get(key) ?? null;
  let hit: Found = null;
  for (const st of [style, otherStyle(style)]) {
    const local = localRenders.get(renderKey(st, rosterId));
    hit = (local ? await probe(local, st) : null) ?? (await probe(renderPath(rosterId, st), st));
    if (hit) break;
  }
  found.set(key, hit);
  return hit;
}

function face(into: HTMLElement, rosterId: string, fullName: string): void {
  into.dataset['roster'] = rosterId;
  let mono = into.querySelector<HTMLElement>(':scope > .pchip__mono');
  if (!mono) {
    mono = h('span', { class: 'pchip__mono' });
    into.prepend(mono);
  }
  mono.textContent = initials(fullName);
  showFace(into, false);
}

/** Put the right picture into one face. The initials stay underneath, so a missing file is never a blank. */
function showFace(into: HTMLElement, animate: boolean): void {
  const rosterId = into.dataset['roster'];
  if (!rosterId) return;
  const style = settings.renderStyle;
  const apply = (hit: Found): void => {
    if (into.dataset['roster'] !== rosterId || settings.renderStyle !== style) return; // an answer that arrived late
    const mono = into.querySelector(':scope > .pchip__mono');
    if (!mono) return; // the face was cleared while the picture was on its way
    const old = into.querySelector<HTMLImageElement>(':scope > img');
    into.dataset['render'] = hit ? (hit.style === '3D' ? '3d' : 'pixel') : 'none';
    if (!hit) return void old?.remove();
    if (old?.getAttribute('src') !== hit.url) {
      const img = new Image();
      img.alt = '';
      img.draggable = false;
      if (hit.style === 'PIXEL' && hit.lowRes) img.className = 'is-pixelart';
      img.src = hit.url;
      if (old) old.replaceWith(img);
      else mono.after(img);
    }
    if (animate) {
      into.classList.remove('is-restyled');
      void into.offsetWidth;
      into.classList.add('is-restyled');
    }
  };
  const key = renderKey(style, rosterId);
  if (found.has(key)) apply(found.get(key) ?? null);
  else void resolveRender(rosterId, style).then(apply);
}

/** Swap every rendering on screen, wherever it is. Touches pictures only: no state, no timers, no speech. */
function restyleFaces(animate: boolean): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-roster]')) showFace(el, animate);
}

/** Fetch both styles for the whole roster while nothing else is happening, so a switch mid-show is instant. */
function warmRenders(): Promise<unknown> {
  return Promise.all(ROSTER.flatMap((r) => RENDER_STYLES.map((style) => resolveRender(r.id, style))));
}

/** The live 3D / Pixel switch. A setting, saved at once. The reducer never hears about it. */
async function setRenderStyle(style: RenderStyle): Promise<void> {
  if (style === settings.renderStyle) return;
  setSettings({ renderStyle: style });
  director.playSfx('flip');
  // Have the faces on screen ready first so the whole cast changes together.
  const onScreen = [...new Set([...document.querySelectorAll<HTMLElement>('[data-roster]')].map((el) => el.dataset['roster']!))];
  await Promise.race([Promise.all(onScreen.map((id) => resolveRender(id, style))), new Promise((r) => setTimeout(r, 700))]);
  if (settings.renderStyle !== style) return;
  restyleFaces(true);
  const cast = state().players.length ? state().players.map((p) => p.rosterId) : ROSTER.map((r) => r.id);
  const hits = await Promise.all(cast.map((id) => resolveRender(id, style)));
  if (settings.renderStyle !== style) return;
  const missing = hits.filter((x) => !x || x.style !== style).length;
  const name = RENDER_LABEL[style];
  notice(`${name} renderings on.`, missing ? `${missing} of ${cast.length} have no ${name} file yet. Host menu, Cast, lists them.` : 'Saved on this phone for next time.', 4200);
}

/** Progress of the offline copy, as reported by sw.js. null where there is no service worker (plain http, private mode). */
let offline: { done: number; total: number; stored: number } | null = null;

/** Which bundled files are missing, per style, by file stem. null while the check is running. */
let renderAudit: Record<RenderStyle, string[]> | null = null;
async function auditRenders(fresh: boolean): Promise<void> {
  if (fresh) {
    renderAudit = null;
    if (view.menuOpen) paintMenu();
    // Ask the network again, past the browser's memory of an earlier 404.
    await Promise.all(renderManifest().map((m) => fetch(m.path, { cache: 'reload' }).catch(() => null)));
    for (const m of renderManifest()) probes.delete(m.path);
    found.clear();
  }
  const out: Record<RenderStyle, string[]> = { '3D': [], PIXEL: [] };
  await Promise.all(renderManifest().map(async (m) => { if (!(await probe(m.path, m.style))) out[m.style].push(renderStem(m.rosterId)); }));
  renderAudit = out;
  if (fresh) restyleFaces(false);
  if (view.menuOpen && view.menuTab === 'cast') paintMenu();
}

interface ChipOpts {
  team?: TeamId | null;
  number?: number;
  button?: boolean;
  picked?: boolean;
  id?: string;
}

/** The one contestant chip, used in the lineup, the draft, the scoreboard and the host menu. */
function chip(rosterId: string, fullName: string, label: string, o: ChipOpts = {}): HTMLElement {
  const el = h(o.button ? 'button' : 'figure', { class: `pchip${o.picked ? ' is-picked' : ''}`, 'data-team': o.team ?? null, 'data-player': o.id ?? null, type: o.button ? 'button' : null, 'aria-label': o.button ? `${fullName}${o.team ? `, ${TEAMS[o.team].name}` : ''}` : null });
  const f = h('div', { class: 'pchip__face' });
  face(f, rosterId, fullName);
  if (o.number) f.append(h('span', { class: 'pchip__num', text: String(o.number).padStart(2, '0') }));
  f.append(h('span', { class: 'pchip__band' }));
  el.append(f, h('span', { class: 'pchip__name', text: label }));
  // The name plate sizes its type from the name's length, so "MyKhanh" shrinks instead of losing letters.
  el.style.setProperty('--len', String(Math.max(4, [...label].length)));
  // Each card floats on its own phase, so a row of them never bobs in step.
  el.style.setProperty('--i', String((o.number ?? [...rosterId].reduce((n, ch) => n + ch.charCodeAt(0), 0)) % 8));
  if (o.picked) el.dataset['spot'] = '';
  return el;
}
const playerChip = (p: Player, o: ChipOpts = {}): HTMLElement => chip(p.rosterId, p.displayName, p.nickname, { team: p.teamId, number: p.number, id: p.id, ...o });

/* ---- press feedback and press-and-hold ---- */

function wirePress(root: HTMLElement): void {
  const down = (e: Event): void => (e.target as HTMLElement).closest?.('.btn, .round, .tab, .chip-btn, .badge')?.classList.add('is-down');
  const up = (): void => root.querySelectorAll('.is-down').forEach((n) => n.classList.remove('is-down'));
  root.addEventListener('pointerdown', down);
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) root.addEventListener(type, up);
  root.addEventListener('touchstart', () => undefined, { passive: true });
}

/** Press and hold for `ms`. The fill shows progress; letting go early does nothing. */
function bindHold(el: HTMLElement, ms: number, done: () => void): void {
  let raf = 0;
  let t0 = 0;
  const stop = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
    el.style.setProperty('--hold', '0');
  };
  const step = (): void => {
    const p = Math.min(1, (performance.now() - t0) / ms);
    el.style.setProperty('--hold', p.toFixed(3));
    if (p >= 1) {
      stop();
      done();
    } else raf = requestAnimationFrame(step);
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    t0 = performance.now();
    raf = requestAnimationFrame(step);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(type, stop);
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

function fly(ghost: HTMLElement, from: DOMRect, to: DOMRect, ms = 620): Promise<void> {
  if (reducedMotion() || !from.width || !to.width) return Promise.resolve();
  const layer = $('flyLayer');
  ghost.classList.add('fly');
  ghost.style.width = `${from.width}px`;
  layer.append(ghost);
  const scale = to.width / from.width;
  const anim = ghost.animate(
    [
      { transform: `translate(${from.left}px, ${from.top}px) scale(1)` },
      { transform: `translate(${(from.left + to.left) / 2}px, ${Math.min(from.top, to.top) - 40}px) scale(${(1 + scale) / 2 + 0.12})`, offset: 0.55 },
      { transform: `translate(${to.left}px, ${to.top}px) scale(${scale})` },
    ],
    { duration: ms / view.speed, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)', fill: 'forwards' },
  );
  ghost.style.transformOrigin = '0 0';
  return anim.finished.then(
    () => ghost.remove(),
    () => ghost.remove(),
  );
}

/* --------------------------------------------------------------------------
   2. Painting
   -------------------------------------------------------------------------- */

const SCREENS = ['START', 'PLAYER_SETUP', 'READY_CHECK', 'COLD_OPEN', 'TEAM_DRAFT', 'HUB'];
const sig = new Map<string, string>();
const changed = (key: string, value: string): boolean => {
  if (sig.get(key) === value) return false;
  sig.set(key, value);
  return true;
};

function paint(): void {
  const s = state();
  const screen = view.holdScreen ?? (SCREENS.includes(s.phase) ? s.phase : 'LATER');
  app.dataset['phase'] = s.phase;
  if (changed('screen', screen)) for (const el of document.querySelectorAll<HTMLElement>('.screen')) el.hidden = el.dataset['screen'] !== screen;
  paintStage(s, screen);
  paintHud(s);
  paintLineup(s, screen);
  if (screen === 'PLAYER_SETUP') paintSetup(s);
  if (screen === 'READY_CHECK') paintReady(s);
  if (screen === 'TEAM_DRAFT') paintDraft(s);
  if (screen === 'HUB') paintHub(s);
  paintDock(s, screen);
  paintRail(s);
  paintPause(s);
  refit();
}

/**
 * Everything that is sized by measuring. Runs after each paint and again whenever the scene changes size
 * (a caption wrapping to a third line, the keyboard, a rotation), so cards are always as large as the room allows.
 */
function refit(): void {
  const s = state();
  const screen = document.querySelector<HTMLElement>('.screen:not([hidden])')?.dataset['screen'];
  if (screen === 'READY_CHECK') layoutReady();
  if (screen === 'TEAM_DRAFT') for (const t of TEAM_IDS) fitChips($(t === 'A' ? 'teamA' : 'teamB'), teamPlayers(s, t).length, 150);
  if (screen === 'HUB') for (const t of TEAM_IDS) fitChips($(t === 'A' ? 'hubA' : 'hubB'), teamPlayers(s, t).length, 130);
  fitNames();
  followSpot();
}

/**
 * Name plates never cut a name short. CSS sizes them from the name's length; this measures what the phone's own
 * font actually did and shrinks the few that still overflow. All reads first, then all writes: one layout pass.
 */
function fitNames(): void {
  const plates = [...document.querySelectorAll<HTMLElement>('.app .pchip__name')].filter((el) => el.getClientRects().length > 0);
  for (const el of plates) el.style.fontSize = '';
  const shrink = plates.map((el) => (el.scrollWidth > el.clientWidth + 0.5 ? { el, to: (parseFloat(getComputedStyle(el).fontSize) * el.clientWidth) / el.scrollWidth } : null));
  for (const x of shrink) if (x) x.el.style.fontSize = `${Math.max(6.5, Math.floor(x.to * 10) / 10)}px`;
}

/* ---- the follow-spot: a cone of light behind whoever is active, and a pool where they stand ---- */

let spotTimer = 0;
function aimSpot(): void {
  const spot = $('spot');
  const target = [...document.querySelectorAll<HTMLElement>('[data-spot]')].find((el) => el.getClientRects().length > 0);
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
function followSpot(): void {
  aimSpot();
  clearTimeout(spotTimer);
  spotTimer = window.setTimeout(aimSpot, 540);
}

/** One contestant steps forward for a moment: scaled up and lit, while the rest of the group dims and steps back. */
function stepForward(el: HTMLElement, group: HTMLElement, ms: number): void {
  el.classList.add('is-active');
  el.dataset['spot'] = '';
  group.dataset['focus'] = 'on';
  followSpot();
  window.setTimeout(() => {
    el.classList.remove('is-active');
    delete el.dataset['spot'];
    if (!group.querySelector('.is-active')) group.dataset['focus'] = 'off';
    followSpot();
  }, ms);
}

const backdropMissing = new Set<string>();
function setBackdrop(candidates: readonly string[], artFlag: string): void {
  if (!changed('backdrop', candidates.join('|'))) return;
  const img = $<HTMLImageElement>('backdrop');
  const tryNext = (i: number): void => {
    const src = candidates[i];
    if (src && backdropMissing.has(src)) return tryNext(i + 1);
    if (!src) {
      img.hidden = true;
      app.dataset['backdrop'] = 'painted';
      delete app.dataset['art'];
      return;
    }
    const probe = new Image();
    probe.onload = () => {
      if (sig.get('backdrop') !== candidates.join('|')) return;
      img.src = src;
      img.hidden = false;
      app.dataset['backdrop'] = 'image';
      if (i === 0 && artFlag) app.dataset['art'] = artFlag;
      else delete app.dataset['art'];
    };
    probe.onerror = () => {
      backdropMissing.add(src);
      tryNext(i + 1);
    };
    probe.src = src;
  };
  tryNext(0);
}

function paintStage(s: AppState, screen: string): void {
  // One scene per page. Each falls back along its chain until a file exists (see PAGES in games.ts).
  const game = gameAt(Math.min(s.session.currentRoundIndex, GAME_ORDER.length - 1))!.type;
  const pageKey: PageKey =
    screen === 'START' ? 'start' : screen === 'PLAYER_SETUP' ? 'entry' : screen === 'READY_CHECK' ? 'ready'
    : screen === 'COLD_OPEN' ? (s.coldOpen.step === 'COUNTDOWN' ? 'countdown' : 'intro') : screen === 'TEAM_DRAFT' ? 'draft'
    : s.phase === 'INTERLUDE' ? (s.swapWindows.some((w) => w.status === 'HUDDLE') ? 'swap' : 'scoreboard') : screen === 'HUB' ? 'scoreboard'
    : s.phase === 'FINALE' ? 'winner' : s.phase === 'ROUND_INTRO' && s.sellOffers.at(-1)?.status === 'LOBBY' ? 'sell' : game;
  if (pageKey === 'start') setBackdrop([OPENING_ART, ...backdropChain('start')], 'opening');
  else setBackdrop(backdropChain(pageKey), '');
  app.dataset['dim'] = settings.dimStage ? 'on' : 'off';
  app.dataset['renders'] = settings.renderStyle === '3D' ? '3d' : 'pixel';
  app.classList.toggle('rm', reducedMotion());
  if (view.unlocked) audio.music.playBackdrop(screen === 'HUB' ? 8 : 1);
}

function paintHud(s: AppState): void {
  const live = s.draft.status === 'LOCKED';
  $('progress').hidden = !live;
  if (live && changed('progress', `${s.session.currentRoundIndex}`)) {
    const i = Math.min(s.session.currentRoundIndex, GAME_ORDER.length - 1);
    $('progressText').textContent = `Game ${i + 1} of ${GAME_ORDER.length}`;
    $('progressDots').replaceChildren(...GAME_ORDER.map((_, k) => h('i', { class: k < i ? 'is-done' : k === i ? 'is-now' : '' })));
  }
  const muted = settings.muted;
  $('audioChip').setAttribute('aria-pressed', String(muted));
  $('audioChip').setAttribute('aria-label', muted ? 'Sound is muted. Tap to unmute.' : 'Tap to mute all sound.');
  document.getElementById('audioIcon')!.setAttribute('href', muted ? '#i-mute' : '#i-sound');
  $('audioText').textContent = muted ? 'Muted' : view.unlocked ? STATUS_LABEL[director.status()] : 'Tap Start for sound';
  $('audioChip').dataset['alert'] = muted || (view.unlocked && director.status() !== 'VOICE') ? '1' : '0';
}

function paintLineup(s: AppState, screen: string): void {
  const el = $('lineup');
  const show = (screen === 'PLAYER_SETUP' || screen === 'READY_CHECK' || (screen === 'COLD_OPEN' && s.coldOpen.step === 'COUNTDOWN')) && s.players.length > 0;
  el.hidden = !show;
  if (!show) return;
  if (!changed('lineup', s.players.map((p) => `${p.id}:${p.nickname}:${p.number}`).join(','))) return;
  const had = new Set([...el.querySelectorAll<HTMLElement>('.pchip')].map((n) => n.dataset['player']));
  el.replaceChildren(
    ...s.players.map((p) => {
      const c = playerChip(p, { team: null });
      if (!had.has(p.id) && view.arriving === p.id) c.classList.add('is-arriving');
      return c;
    }),
  );
}

function setScanner(mode: 'idle' | 'scanning' | 'match' | 'mismatch' | 'dupe', pending: EntryOutcome | null = null): void {
  const scanner = $('scanner');
  scanner.dataset['state'] = mode;
  scanner.toggleAttribute('data-spot', mode === 'match');
  followSpot();
  const stamp = $('scanStamp');
  stamp.hidden = mode === 'idle' || mode === 'scanning';
  stamp.className = `stamp${mode === 'match' ? '' : ' stamp--no'}`;
  stamp.replaceChildren(icon(mode === 'match' ? 'i-check' : 'i-cross'), mode === 'match' ? 'Identified' : mode === 'dupe' ? 'Already in' : 'No match');
  if (mode === 'match' && pending?.kind === 'MATCH') face($('scanFace'), pending.rosterId, pending.fullName);
  if (mode === 'idle') {
    $('scanFace').replaceChildren();
    delete $('scanFace').dataset['roster'];
  }
}

function paintSetup(s: AppState): void {
  const scr = document.querySelector<HTMLElement>('.screen--setup')!;
  const pending = s.setup.pending;
  scr.dataset['step'] = view.setupStep === 'result' || view.setupStep === 'scan' ? (view.setupStep === 'scan' ? 'scan' : 'result') : 'entry';
  $('entryLabel').textContent = view.setupStep === 'nick' ? 'Your nickname' : 'Enter your name';
  $<HTMLInputElement>('nameInput').placeholder = view.setupStep === 'nick' ? 'Nickname' : 'Full name';
  $('scanBtn').textContent = view.setupStep === 'nick' ? 'Join' : 'Scan';
  const result = $('entryResult');
  result.hidden = !(pending && (view.setupStep === 'result' || view.setupStep === 'scan'));
  if (pending && !result.hidden) {
    $('resultName').textContent = pending.kind === 'MATCH' ? pending.fullName : pending.entered;
    const nick = $('resultNick');
    if (view.setupStep === 'result' && pending.kind === 'MATCH' && pending.hasRosterNickname) {
      nick.hidden = false;
      nick.textContent = `${pending.suggestedNickname}?`;
    } else if (view.setupStep !== 'scan' || pending.kind !== 'MATCH') nick.hidden = true;
  }
}

let qrShown: { nonce: string; code: QrCode } | null = null;
function paintReady(s: AppState): void {
  const nonce = s.ready.nonce;
  if (nonce && qrShown?.nonce !== nonce) {
    const code = qrEncode(readyPayload(nonce));
    qrShown = { nonce, code };
    const canvas = $<HTMLCanvasElement>('qrCanvas');
    const quiet = 4;
    const cells = QR_SIZE + quiet * 2;
    const px = 10;
    canvas.width = canvas.height = cells * px;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (let y = 0; y < QR_SIZE; y++) for (let x = 0; x < QR_SIZE; x++) if (code.modules[y * QR_SIZE + x]) ctx.fillRect((x + quiet) * px, (y + quiet) * px, px, px);
  }
  const box = $('scanBox');
  box.dataset['state'] = view.cam;
  const hint: Record<CamState, string> = {
    off: 'Host: start the scanner, then point this phone at the TV.',
    on: 'Point the back camera at the code on the TV.',
    sight: 'Code in sight. Hold steady…',
    locked: 'Host verified!',
    denied: 'No camera here. Hold the button to confirm you are ready.',
  };
  $('scanHint').textContent = hint[view.cam];
}

function paintDraft(s: AppState): void {
  const scr = document.querySelector<HTMLElement>('.screen--draft')!;
  const ceremony = s.draft.status === 'GENERATED';
  scr.dataset['step'] = s.draft.status === 'REVEALED' ? 'review' : ceremony ? 'ceremony' : 'idle';
  const shown = new Set(ceremony ? s.draft.revealOrder.slice(0, view.revealed) : s.players.map((p) => p.id));
  for (const t of TEAM_IDS) {
    const list = teamPlayers(s, t).filter((p) => shown.has(p.id));
    $(t === 'A' ? 'countA' : 'countB').textContent = String(list.length);
    const grid = $(t === 'A' ? 'teamA' : 'teamB');
    if (!changed(`draft${t}`, list.map((p) => p.id).join(',') + `|${view.picked}|${s.draft.status}`)) continue;
    const had = new Set([...grid.querySelectorAll<HTMLElement>('.pchip')].map((n) => n.dataset['player']));
    grid.replaceChildren(
      ...list.map((p) => {
        const c = playerChip(p, { button: s.draft.status === 'REVEALED', picked: view.picked === p.id });
        if (!had.has(p.id) && ceremony) c.classList.add('is-in');
        if (s.draft.status === 'REVEALED') c.addEventListener('click', () => pickForSwap(p.id));
        return c;
      }),
    );
  }
  $('lockStamp').hidden = s.draft.status !== 'LOCKED';
  if (!ceremony) $('draftCard').hidden = true;
  $('draftMid').dataset['card'] = $('draftCard').hidden ? '0' : '1';
  scr.dataset['focus'] = view.picked && s.draft.status === 'REVEALED' ? 'on' : 'off';
  followSpot();
}

/** The ready code spans the scene and caption rows, so its side is measured: scene top to lineup top. */
function layoutReady(): void {
  // Upright, the code simply takes the width; the measuring below is for a wide stage.
  if (window.innerHeight > window.innerWidth) return void app.style.removeProperty('--qr');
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
function fitChips(grid: HTMLElement, n: number, maxPx: number): void {
  grid.style.removeProperty('--cols');
  grid.style.removeProperty('--cgap');
  const W = grid.clientWidth;
  const H = grid.clientHeight;
  if (!W || !H || !n) return;
  const cs = getComputedStyle(grid);
  const gx = parseFloat(cs.columnGap) || 6;
  const gy = parseFloat(cs.rowGap) || 6;
  let best = 20;
  let bestCols = n;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    // A chip is its face plus a name plate: about 1.3 faces tall. The team ring needs 4 px of air.
    const size = Math.min((W - (cols - 1) * gx) / cols - 4, (H - (rows - 1) * gy) / rows / 1.3 - 2, maxPx);
    if (size > best + 0.5) { best = size; bestCols = cols; }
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

function paintHub(s: AppState): void {
  const sb = scoreboard(s);
  const g = gameAt(Math.min(s.session.currentRoundIndex, GAME_ORDER.length - 1))!;
  if (changed('hubNext', `${g.type}|${sb.A}|${sb.B}|${s.rounds.map((r) => `${r.status}${r.sale ? 's' : ''}`).join('')}`)) {
    $('nextTitle').textContent = g.title;
    $('nextScoring').textContent = `${g.scoring}`;
    $('nextSupplies').replaceChildren(...g.supplies.map((x) => h('li', { text: x })));
    $('runOfShow').replaceChildren(
      ...runOfShow().map((r, i) =>
        h('li', { class: i < s.session.currentRoundIndex ? 'is-done' : i === s.session.currentRoundIndex ? 'is-now' : '', 'aria-label': `Game ${r.game.number}: ${r.game.title}${r.sellBefore ? ', sell offer before it' : ''}${r.swapAfter ? ', team swap after it' : ''}` },
          r.sellBefore ? h('i', { class: 'sell', text: 'Sell' }) : h('i', { style: 'visibility:hidden', text: '.' }),
          h('b', { text: String(r.game.number) }),
          r.swapAfter ? h('i', { class: 'swap', text: 'Swap' }) : null,
        ),
      ),
    );
  }
  for (const t of TEAM_IDS) {
    const list = teamPlayers(s, t);
    if (!changed(`hub${t}`, list.map((p) => `${p.id}${p.active ? '' : 'x'}`).join(','))) continue;
    $(t === 'A' ? 'hubA' : 'hubB').replaceChildren(...list.map((p) => playerChip(p)));
    $(t === 'A' ? 'hubCountA' : 'hubCountB').textContent = String(list.filter((p) => p.active).length);
  }
}

interface Act {
  label: string;
  run: () => void;
  icon?: string;
  kind?: 'gold' | 'cream' | 'red' | 'green' | 'ice';
  hold?: number;
  disabled?: boolean;
}
type Side = Act | 'pillA' | 'pillB';
interface Dock {
  primary: Act | null;
  left: Side[];
  right: Side[];
}
let dockNow: Dock = { primary: null, left: [], right: [] };

function dockFor(s: AppState, screen: string): Dock {
  const none: Dock = { primary: null, left: [], right: [] };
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
      const done: Act = { label: `Lineup done (${n})`, kind: 'cream', run: lineupDone };
      if (view.setupStep === 'scan') return none;
      if (view.setupStep === 'nick') return { ...none, primary: { label: 'Use this nickname', run: () => $<HTMLFormElement>('entryForm').requestSubmit() } };
      if (view.setupStep === 'result' && pending) {
        if (pending.kind !== 'MATCH') return { ...none, primary: { label: pending.kind === 'MISMATCH' ? 'Try again' : 'Next contestant', run: retryEntry } };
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
      const back: Act = { label: 'Add someone', kind: 'cream', run: reopenLineup };
      const swear: Act = { label: 'Hold: ready', kind: 'cream', hold: 1200, run: () => hostReady('MANUAL') };
      if (view.busy === 'cold.ready') return none;
      if (view.cam === 'denied') return { primary: { ...swear, label: 'Hold: I am ready', kind: 'gold' }, left: [back], right: [] };
      if (view.cam === 'off') return { primary: { label: 'Start scanner', icon: 'i-camera', run: () => void startCamera() }, left: [back], right: [] };
      return { primary: { label: 'Scanning…', run: () => undefined, disabled: true }, left: [back], right: Date.now() - view.camSince > 9000 ? [swear] : [] };
    }
    case 'TEAM_DRAFT':
      if (view.draftError) return { ...none, primary: { label: 'Run the delegation again', run: goDraft } };
      if (s.draft.status !== 'REVEALED' || view.busy === 'draft.lock' || view.busy === 'draft.ceremony') return none;
      return { primary: { label: 'Lock teams', icon: 'i-lock', run: lockTeams }, left: [{ label: 'Hold: re-roll', kind: 'cream', hold: 1200, run: reroll }], right: [] };
    case 'HUB': {
      const g = gameAt(s.session.currentRoundIndex);
      return { primary: g ? { label: `Start game ${g.number}`, run: endOfMilestone } : null, left: ['pillA'], right: ['pillB'] };
    }
    default:
      return none;
  }
}

function pill(t: TeamId, s: AppState): HTMLElement {
  const sb = scoreboard(s);
  const leads = sb.leader === t;
  return h('div', { class: `pill pill--${t}`, role: 'group', 'aria-label': `${TEAMS[t].name}: ${view.tracker[t]} points${leads ? ', leading' : ''}` },
    h('span', { class: 'pill__badge' }, icon(TEAMS[t].icon)),
    h('span', { class: 'pill__body' },
      h('span', { class: 'pill__name', text: `${TEAMS[t].name}${leads && view.tracker[t] === sb[t] ? ' leads' : ''}` }),
      h('span', { class: 'pill__score', id: `score${t}`, text: String(view.tracker[t]) }),
    ),
  );
}

function button(a: Act, cls: string): HTMLButtonElement {
  const b = h('button', { class: `btn btn--${a.kind ?? 'gold'} ${cls}${a.hold ? ' btn--hold' : ''}`, type: 'button', disabled: a.disabled ?? false }, a.icon ? icon(a.icon) : null, a.label);
  if (a.hold) bindHold(b, a.hold, a.run);
  else b.addEventListener('click', a.run);
  return b;
}

function paintDock(s: AppState, screen: string): void {
  dockNow = dockFor(s, screen);
  const key = (d: Dock): string => JSON.stringify([d.primary && [d.primary.label, d.primary.disabled, d.primary.hold], d.left.map((x) => (typeof x === 'string' ? x : x.label)), d.right.map((x) => (typeof x === 'string' ? x : x.label)), view.tracker, scoreboard(s).leader]);
  app.dataset['dock'] = dockNow.primary || dockNow.left.length || dockNow.right.length ? 'on' : 'none';
  if (!changed('dock', key(dockNow))) return;
  const old = $('primary');
  if (dockNow.primary) {
    const b = button(dockNow.primary, 'btn--primary');
    b.id = 'primary';
    old.replaceWith(b);
  } else {
    const b = h('button', { class: 'btn btn--gold btn--primary', id: 'primary', type: 'button', hidden: true });
    old.replaceWith(b);
  }
  const side = (items: Side[]): HTMLElement[] => items.map((x) => (x === 'pillA' ? pill('A', s) : x === 'pillB' ? pill('B', s) : button(x, 'btn--small')));
  $('dockLeft').replaceChildren(...side(dockNow.left));
  $('dockRight').replaceChildren(...side(dockNow.right));
}

function paintRail(s: AppState): void {
  const label = undoLabel(s);
  const undo = $('btnUndo');
  undo.hidden = !label;
  if (label) undo.setAttribute('aria-label', `Undo ${label}`);
  $('btnFreeze').hidden = s.phase === 'START';
}

function paintPause(s: AppState): void {
  const el = $('pauseOverlay');
  const was = el.hidden;
  el.hidden = !s.pause;
  if (!s.pause) return;
  const copy: Record<string, [string, string, string]> = {
    HOST_FREEZE: ['Frozen', 'Everyone hold. Timers, commands and the announcer have stopped.', 'Resume the show'],
    HOST_PAUSE: ['Paused', 'Take a breath. Nothing moves until you say so.', 'Resume the show'],
    HIDDEN: ['Paused', 'The app was hidden, so the show paused itself.', 'Resume the show'],
    BACK_GESTURE: ['Paused', 'A back swipe was ignored. The show is right where you left it.', 'Resume the show'],
    RECOVERED: ['Recovered', 'The page reloaded. Same teams, same scores, nothing restarted.', 'Resume the show'],
    TAB_CONFLICT: ['Two tabs', 'This show is also open in another tab, and that one is ahead.', 'Load the latest show'],
  };
  const [stamp, text, go] = copy[s.pause.reason] ?? copy['HOST_PAUSE']!;
  $('pauseStamp').textContent = stamp;
  $('pauseText').textContent = text;
  $('resumeBtn').textContent = go;
  if (was) $('resumeBtn').focus({ preventScroll: true });
}

/** Move the score pills to the ledger's totals. Called by the points beat, never before it. */
function syncTracker(): void {
  const sb = scoreboard(state());
  const before = { ...view.tracker };
  view.tracker = { A: sb.A, B: sb.B };
  paint();
  for (const t of TEAM_IDS) {
    if (before[t] === sb[t]) continue;
    const el = document.getElementById(`score${t}`);
    el?.classList.remove('is-bump');
    void el?.offsetWidth;
    el?.classList.add('is-bump');
  }
}

/* ---- captions ---- */

const spokenLog: { phase: string; cueId: string; text: string; spoken: boolean }[] = [];
function onCaption(e: { text: string; cueId: string; spoken: boolean }): void {
  const p = $('captionText');
  p.textContent = e.text;
  p.classList.remove('is-new');
  void p.offsetWidth;
  p.classList.add('is-new');
  // A screen reader hears the announcer already. Only read captions aloud when no voice is saying them.
  $('captions').setAttribute('aria-live', e.spoken ? 'off' : 'polite');
  spokenLog.push({ phase: state().phase, cueId: e.cueId, text: e.text, spoken: e.spoken });
  if (spokenLog.length > 400) spokenLog.shift();
}

function onStatus(_status: AudioStatus, note: string | null): void {
  if (note) notice(note, 'Captions are the official signal. Host menu, Sound, to retry the voice.');
  if (app) paintHud(state());
}

/* --------------------------------------------------------------------------
   3. Flow
   -------------------------------------------------------------------------- */

async function play(seq: Sequence): Promise<boolean> {
  const at = view.resumeAt?.segment === seq.id ? view.resumeAt.beat : 0;
  view.resumeAt = null;
  view.busy = seq.id;
  view.lastSeq = seq;
  view.lastSeqPhase = state().phase;
  paint();
  const outcome = await runner.run(seq, at);
  if (outcome === 'cancelled') {
    if (view.busy === seq.id) view.busy = null;
    return false;
  }
  view.busy = null;
  paint();
  return true;
}

const say = (l: Line): void => void director.speak(l, { instruction: false });

/* ---- opening ---- */

let idleTimer = 0;
function idleLoop(cue: string, everyMs: number, still: () => boolean): void {
  clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (!still() || state().pause || runner.active) return;
    if (view.cam === 'on' || view.cam === 'sight') director.showCaption(line(cue));
    else say(line(cue));
    idleLoop(cue, everyMs, still);
  }, everyMs / view.speed);
}

function unlockAudio(): void {
  director.unlock();
  view.unlocked = true;
  void requestWake();
  void audio.loadClips();
}

function soundCheck(): void {
  unlockAudio();
  director.playSfx('confirm');
  notice('Bluetooth speakers can lag.', 'The screen is the official signal.', 7000);
  void play({ id: 'start.check', beats: [{ line: line('APP-SOUND-01') }, { line: line('OPEN-01') }] }).then((ok) => {
    if (ok) idleLoop('OPEN-02', 20_000, () => state().phase === 'START');
  });
}

function startShow(): void {
  unlockAudio();
  clearTimeout(idleTimer);
  director.playSfx('confirm');
  if (!dispatch({ type: 'START_SHOW' }).ok) return;
  void flowWelcome();
}

async function flowWelcome(): Promise<void> {
  view.setupStep = 'idle';
  const ok = await play({
    id: 'setup.welcome',
    beats: [
      { line: line('OPEN-03'), sfx: 'chime', holdMs: 250 },
      { line: line('ENTRY-01'), sfx: 'whoosh', enter: () => setScanner('idle') },
      { line: line('ENTRY-02') },
    ],
  });
  if (ok && state().phase === 'PLAYER_SETUP' && !state().setup.welcomed) dispatch({ type: 'SETUP_WELCOMED' });
}

/* ---- contestant entry ---- */

function focusName(): void {
  runner.cancel();
  if (!state().setup.welcomed) dispatch({ type: 'SETUP_WELCOMED' });
  if (state().setup.pending) dispatch({ type: 'ENTRY_CANCEL' });
  view.setupStep = 'idle';
  setScanner('idle');
  const input = $<HTMLInputElement>('nameInput');
  input.value = '';
  paint();
  input.focus();
}

function submitName(raw: string): void {
  runner.cancel();
  const r = store.dispatch({ type: 'ENTRY_SUBMIT', name: raw, playerId: uuid() });
  if (!r.ok) {
    notice(r.error.message, r.error.recovery);
    if (r.error.code === 'LINEUP_FULL') say(line('APP-ENTRY-FULL-01'));
    return;
  }
  $<HTMLInputElement>('nameInput').blur();
  void flowScan();
}

async function flowScan(): Promise<void> {
  const pending = state().setup.pending;
  if (!pending) return;
  view.setupStep = 'scan';
  const beats: Beat[] = [{ line: line('ENTRY-03'), sfx: 'scan', enter: () => setScanner('scanning'), holdMs: 350 }];
  if (pending.kind === 'MATCH') {
    const first = firstName(pending.fullName);
    beats.push({ line: named('ENTRY-04', 'nickname', first, pending.rosterId), sfx: 'success', holdMs: 250, enter: () => setScanner('match', pending) });
    if (pending.hasRosterNickname && pending.suggestedNickname !== first)
      beats.push({ line: named('ENTRY-05', 'nickname', pending.suggestedNickname, pending.rosterId), sfx: 'flip', enter: () => { view.setupStep = 'result'; paint(); } });
  } else if (pending.kind === 'MISMATCH') {
    beats.push({ line: line('ENTRY-07', { entered_name: pending.entered }), sfx: 'fail', holdMs: 350, enter: () => setScanner('mismatch') }, { line: line('ENTRY-08') });
  } else {
    beats.push({
      line: line('ENTRY-09', { nickname: pending.nickname }), sfx: 'fail',
      enter: () => {
        setScanner('dupe');
        const c = document.querySelector<HTMLElement>(`#lineup [data-player="${pending.playerId}"]`);
        c?.classList.remove('is-wiggle');
        void c?.offsetWidth;
        c?.classList.add('is-wiggle');
      },
    });
  }
  const settle = (): void => {
    view.setupStep = 'result';
    setScanner(pending.kind === 'MATCH' ? 'match' : pending.kind === 'MISMATCH' ? 'mismatch' : 'dupe', pending);
    paint();
  };
  if (await play({ id: 'setup.scan', beats, settle, reset: () => { view.setupStep = 'scan'; setScanner('idle'); paint(); } })) settle();
}

function retryEntry(): void {
  focusName();
}

function nickMode(): void {
  const pending = state().setup.pending;
  if (!pending || pending.kind !== 'MATCH') return;
  runner.cancel();
  view.setupStep = 'nick';
  paint();
  const input = $<HTMLInputElement>('nameInput');
  input.value = '';
  input.focus();
  say(line('APP-ENTRY-NICK-01'));
}

function confirmJoin(nickname: string): void {
  const pending = state().setup.pending;
  if (!pending || pending.kind !== 'MATCH') return;
  runner.cancel();
  const from = $('scanner').querySelector('.scanner__card')!.getBoundingClientRect();
  const r = dispatch({ type: 'ENTRY_CONFIRM', nickname });
  if (!r.ok) return;
  const field = $<HTMLInputElement>('nameInput');
  field.blur();
  field.value = '';
  const s = state();
  const p = playerById(s, pending.playerId)!;
  view.setupStep = 'idle';
  const n = s.players.length;
  const half = Math.ceil(s.roster.length / 2);
  let follow = 'ENTRY-11';
  if (n === half && !s.setup.said.includes('half')) {
    follow = 'ENTRY-10';
    store.dispatch({ type: 'SETUP_SAID', key: 'half' });
  } else if (n === 8 && !s.setup.said.includes('eight')) {
    follow = 'ENTRY-12';
    store.dispatch({ type: 'SETUP_SAID', key: 'eight' });
  }
  const land = (instant: boolean): void => {
    const target = document.querySelector<HTMLElement>(`#lineup [data-player="${p.id}"]`);
    setScanner('idle');
    view.arriving = null;
    if (!target) return;
    const arrive = (): void => {
      target.classList.remove('is-arriving');
      target.classList.add('is-in');
      stepForward(target, $('lineup'), 1900 / view.speed);
    };
    if (instant || reducedMotion()) return arrive();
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

function lineupDone(): void {
  runner.cancel();
  const r = store.dispatch({ type: 'LINEUP_COMPLETE', nonce: randomNonce() });
  if (!r.ok) {
    notice(r.error.message, r.error.recovery);
    if (r.error.code === 'TOO_FEW') say(line('APP-ENTRY-MIN-01', { count_words: numberWords(MIN_PLAYERS) }));
    return;
  }
  view.cam = 'off';
  paint();
  void flowReady();
}

/* ---- host ready check and countdown ---- */

async function flowReady(): Promise<void> {
  const s = state();
  const absent = s.roster.length > s.players.length;
  const sweep = (): void => {
    document.querySelectorAll<HTMLElement>('#lineup .pchip').forEach((c, i) => {
      c.classList.remove('is-in');
      c.style.animationDelay = `${i * 70}ms`;
      void c.offsetWidth;
      c.classList.add('is-in');
    });
  };
  const ok = await play({
    id: 'ready.open',
    beats: [...(absent ? [{ line: line('ENTRY-13') }] : []), { line: line('ENTRY-14'), sfx: 'chime' as SfxName, enter: sweep }, { line: line('READY-01'), sfx: 'whoosh' as SfxName }],
  });
  if (ok) idleLoop('READY-02', 20_000, () => state().phase === 'READY_CHECK');
}

function reopenLineup(): void {
  stopCamera();
  runner.cancel();
  clearTimeout(idleTimer);
  if (!dispatch({ type: 'LINEUP_REOPEN' }).ok) return;
  view.setupStep = 'idle';
  paint();
  say(line('APP-READY-BACK-01'));
}

function hostReady(method: 'SCAN' | 'MANUAL'): void {
  const nonce = state().ready.nonce;
  if (!nonce) return;
  stopCamera();
  clearTimeout(idleTimer);
  runner.cancel();
  if (!dispatch({ type: 'HOST_READY', nonce, method }).ok) return;
  void flowCountdown();
}

async function flowCountdown(): Promise<void> {
  const s = state();
  if (s.phase !== 'COLD_OPEN' || s.coldOpen.step !== 'COUNTDOWN') return;
  const timer = s.timers['cold.countdown'];
  if (!timer) {
    view.holdScreen = 'READY_CHECK';
    const ok = await play({ id: 'cold.ready', beats: [{ line: line('READY-03'), sfx: 'success', holdMs: 200, enter: () => $('qrCard').classList.add('is-done') }] });
    view.holdScreen = null;
    $('qrCard').classList.remove('is-done');
    if (!ok) return;
    dispatch({ type: 'TIMER_START', id: 'cold.countdown', durationMs: RULES.countdownMs });
    say(line('READY-04'));
  } else if (timer.status === 'EXPIRED_WHILE_CLOSED') {
    dispatch({ type: 'TIMER_ACK', id: 'cold.countdown' });
    return countdownOver();
  } else if (timer.status === 'EXPIRED') return countdownOver();
  $('countdown').hidden = false;
  $('intro').hidden = true;
  paint();
}

let lastCount = -1;
function tick(): void {
  requestAnimationFrame(tick);
  const s = state();
  const t = s.timers['cold.countdown'];
  if (!t || s.phase !== 'COLD_OPEN' || s.coldOpen.step !== 'COUNTDOWN' || (t.status !== 'RUNNING' && t.status !== 'PAUSED')) return;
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
    if (t.status === 'RUNNING') director.playSfx('tick');
  }
  if (t.status === 'RUNNING' && left <= 0 && store.dispatch({ type: 'TIMER_EXPIRE', id: 'cold.countdown' }).ok) void countdownOver();
}

async function countdownOver(): Promise<void> {
  lastCount = -1;
  director.cancelAll('begin');
  director.playSfx('begin');
  $('countdown').hidden = false;
  $('countNum').textContent = 'Go';
  $('countdown').classList.add('is-go');
  await sleep(520 / view.speed);
  $('countdown').classList.remove('is-go');
  if (state().pause) return;
  if (dispatch({ type: 'COLD_STEP', to: 'INTRO' }).ok) void flowIntro();
}

async function flowIntro(): Promise<void> {
  $('countdown').hidden = true;
  const intro = $('intro');
  intro.hidden = false;
  const v = (name: string) => (): void => {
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
  if (!ok) return;
  dispatch({ type: 'COLD_STEP', to: 'DONE' });
  goDraft();
}

/* ---- the delegation ---- */

function goDraft(): void {
  const s = state();
  if (s.phase === 'COLD_OPEN' && !dispatch({ type: 'DRAFT_ENTER' }).ok) return;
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

function revealOne(i: number, instant: boolean): void {
  const s = state();
  const p = playerById(s, s.draft.revealOrder[i] ?? '');
  if (!p || !p.teamId) return;
  const card = $('draftCard');
  if (instant || reducedMotion()) {
    view.revealed = Math.max(view.revealed, i + 1);
    card.hidden = true;
    paintDraft(s);
    return;
  }
  card.hidden = false;
  card.replaceChildren(playerChip(p));
  followSpot();
  const from = card.getBoundingClientRect();
  window.setTimeout(() => {
    if (state().draft.status !== 'GENERATED' || view.revealed > i) return;
    view.revealed = i + 1;
    paintDraft(state());
    const target = document.querySelector<HTMLElement>(`.screen--draft .team__grid [data-player="${p.id}"]`);
    if (!target) return;
    // Measure where the card will sit, not the first frame of its pop-in.
    target.classList.remove('is-in');
    target.style.visibility = 'hidden';
    card.hidden = true;
    followSpot();
    void fly(playerChip(p), card.hidden ? from : card.getBoundingClientRect(), target.getBoundingClientRect(), 480).then(() => (target.style.visibility = ''));
  }, 620 / view.speed);
}

async function flowCeremony(rerolled: boolean): Promise<void> {
  const s = state();
  const order = s.draft.revealOrder.map((id) => playerById(s, id)!).filter(Boolean);
  const all = (): void => {
    view.revealed = order.length;
    $('draftCard').hidden = true;
    paintDraft(state());
  };
  const none = (): void => {
    view.revealed = 0;
    paintDraft(state());
  };
  if (view.resumeAt?.segment !== 'draft.ceremony') none();
  const names = (t: TeamId): string => listWords(teamPlayers(s, t).map((p) => p.nickname));
  const ok = await play({
    id: 'draft.ceremony',
    reset: none,
    settle: all,
    beats: [
      ...(rerolled ? [{ line: line('APP-DRAFT-REROLL-01'), sfx: 'whoosh' as SfxName }] : []),
      { line: line('INTRO-07'), sfx: 'chime', holdMs: 200, enter: ({ instant }) => { if (!instant) none(); } },
      ...order.map((p, i): Beat => ({ line: named(p.teamId === 'A' ? 'INTRO-08' : 'INTRO-09', 'nickname', p.nickname, p.rosterId), sfx: 'flip', holdMs: 450, enter: ({ instant }) => revealOne(i, instant) })),
      { line: line('INTRO-10'), sfx: 'success', holdMs: 250, enter: all },
      { line: line('APP-DRAFT-ROSTER-A', { names: names('A') }) },
      { line: line('APP-DRAFT-ROSTER-B', { names: names('B') }) },
      { line: line('APP-DRAFT-REVIEW-01') },
    ],
  });
  if (!ok) return;
  all();
  dispatch({ type: 'DRAFT_REVEALED' });
}

function pickForSwap(id: string): void {
  const s = state();
  if (s.draft.status !== 'REVEALED') return;
  const a = view.picked ? playerById(s, view.picked) : undefined;
  const b = playerById(s, id);
  if (!a || !b || a.id === b.id || a.teamId === b.teamId) {
    view.picked = a?.id === id ? null : id;
    return paintDraft(s);
  }
  view.picked = null;
  runner.cancel();
  if (!dispatch({ type: 'DRAFT_SWAP', a: a.id, b: b.id }).ok) return;
  director.playSfx('flip');
  say(line('APP-DRAFT-SWAP-01', { player_a: a.nickname, player_b: b.nickname }));
}

function reroll(): void {
  runner.cancel();
  view.picked = null;
  if (dispatch({ type: 'DRAFT_REROLL', seed: randomSeed() }).ok) void flowCeremony(true);
}

async function lockTeams(): Promise<void> {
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
  if (ok && state().phase === 'HUB') void flowHub();
}

/* ---- scoreboard ---- */

async function flowHub(): Promise<void> {
  const s = state();
  const sb = scoreboard(s);
  const g = gameAt(s.session.currentRoundIndex);
  if (!g) return;
  const first = s.session.currentRoundIndex === 0;
  await play({
    id: 'hub.open',
    settle: syncTracker,
    beats: [
      ...standingsLines(sb.A, sb.B).map((l, i): Beat => ({ line: l, sfx: i === 0 ? 'whoosh' : undefined, enter: i === 0 ? syncTracker : undefined })),
      { line: line('APP-HUB-NEXT-01', { game_number_words: numberWords(g.number), game_title: g.title }), sfx: 'pop' },
      { line: line('APP-HUB-SUPPLIES-01', { supplies: listWords(g.supplies) }) },
      ...(first ? [{ line: line('APP-HUB-PLAN-01') }] : []),
    ],
  });
}

function endOfMilestone(): void {
  void play({ id: 'hub.m1', beats: [{ line: line('APP-M1-END-01'), sfx: 'chime' }] });
}

function flyPoints(delta: number, t: TeamId, instant: boolean): void {
  const target = document.getElementById(`score${t}`);
  if (instant || reducedMotion() || !target) return;
  const ghost = h('div', { class: 'fly--points', text: `${delta > 0 ? '+' : ''}${delta}` });
  const to = target.getBoundingClientRect();
  const from = new DOMRect(window.innerWidth / 2 - to.width / 2, window.innerHeight * 0.36, to.width, to.height);
  void fly(ghost, from, to, 700);
}

function scoreChanged(delta: number, t: TeamId, label: string): void {
  const sb = scoreboard(state());
  showUndo(label);
  void play({
    id: 'score.change',
    settle: syncTracker,
    beats: [
      { line: line(delta > 0 ? 'APP-SCORE-ADD-01' : 'APP-SCORE-TAKE-01', { points_words: pointsWords(delta), team: TEAMS[t].short }), sfx: delta > 0 ? 'success' : 'fail', holdMs: 650, enter: ({ instant }) => flyPoints(delta, t, instant) },
      ...standingsLines(sb.A, sb.B).map((l, i): Beat => ({ line: l, enter: i === 0 ? syncTracker : undefined })),
    ],
  });
}

/** After a refresh or a resume: pick the show up from whatever the state says is happening. */
function resumeFlow(): void {
  const s = state();
  const at = view.resumeAt?.segment ?? '';
  switch (s.phase) {
    case 'START':
      director.showCaption(line('OPEN-01'));
      return;
    case 'PLAYER_SETUP':
      if (s.setup.pending) return void flowScan();
      if (!s.setup.welcomed) return void flowWelcome();
      view.setupStep = 'idle';
      setScanner('idle');
      director.showCaption(line(s.players.length ? 'ENTRY-11' : 'ENTRY-02'));
      return paint();
    case 'READY_CHECK':
      if (at === 'ready.open') return void flowReady();
      director.showCaption(line('READY-01'));
      idleLoop('READY-02', 20_000, () => state().phase === 'READY_CHECK');
      return;
    case 'COLD_OPEN':
      if (s.coldOpen.step === 'COUNTDOWN') return void flowCountdown();
      if (s.coldOpen.step === 'INTRO') return void flowIntro();
      return goDraft();
    case 'TEAM_DRAFT':
      if (s.draft.status === 'REVEALED') {
        view.revealed = s.players.length;
        director.showCaption(line('APP-DRAFT-REVIEW-01'));
        return paint();
      }
      return goDraft();
    case 'HUB':
      if (at === 'hub.open' || at === 'draft.lock' || at === '') return void flowHub();
      syncTracker();
      director.showCaption(standingsLines(scoreboard(s).A, scoreboard(s).B)[0]!);
      return;
    default:
      director.showCaption(line('APP-M1-END-01'));
  }
}

/* --------------------------------------------------------------------------
   4. Host controls
   -------------------------------------------------------------------------- */

let frozenAnims: Animation[] = [];
function freezeMotion(on: boolean): void {
  app.classList.toggle('is-frozen', on);
  if (on) {
    frozenAnims = document.getAnimations().filter((a) => a.playState === 'running');
    for (const a of frozenAnims) a.pause();
  } else {
    for (const a of frozenAnims) {
      try {
        a.play();
      } catch {
        /* the element is gone */
      }
    }
    frozenAnims = [];
  }
}

function pauseShow(reason: 'HOST_FREEZE' | 'HIDDEN' | 'BACK_GESTURE' | 'TAB_CONFLICT'): void {
  if (state().pause || state().phase === 'START') return;
  // Order matters: voice and clocks first, so everything has stopped well inside 100 ms of the tap.
  runner.pause();
  director.cancelAll('freeze');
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

async function resumeShow(): Promise<void> {
  const reason = state().pause?.reason;
  if (!reason) return;
  if (reason === 'TAB_CONFLICT') return location.reload();
  unlockAudio();
  store.dispatch({ type: 'RESUME' });
  freezeMotion(false);
  paint();
  const outcome = await director.speak(line(reason === 'RECOVERED' ? 'SYS-06' : 'SYS-05'), { instruction: false });
  if (outcome === 'cancelled' || state().pause) return;
  const midStep = runner.active;
  runner.resume();
  if (!midStep) resumeFlow();
}

function replay(): void {
  if (state().pause) return;
  const seq = runner.active ? null : view.lastSeq;
  const samePhase = view.lastSeqPhase === state().phase;
  runner.pause();
  void director.speak(line('SYS-11'), { instruction: false }).then((o) => {
    if (o === 'cancelled' || state().pause) return;
    if (runner.active) return runner.replay();
    runner.resume();
    if (seq && samePhase) {
      seq.reset?.();
      void play(seq);
    } else void director.replayLastInstruction();
  });
}

function skip(): void {
  if (state().pause || !runner.active) return;
  director.playSfx('whoosh');
  runner.skip();
  const back = spokenLog[spokenLog.length - 1];
  window.setTimeout(() => {
    // Only quip when the show has gone quiet; never talk over the next step.
    if (runner.active || state().pause) return;
    void director.speak(line('SYS-10'), { instruction: false }).then((o) => {
      if (o === 'ended' && back && !runner.active) director.showCaption({ cueId: back.cueId, caption: back.text, speech: back.text, clipKeys: [] });
    });
  }, 160);
}

let undoTimer = 0;
/** After every score change: eight seconds of a banner naming the team, the points and the new score. */
function showUndo(label: string): void {
  const sb = scoreboard(state());
  $('undoBanner').textContent = `${label}. Now ${TEAMS.A.short} ${sb.A}, ${TEAMS.B.short} ${sb.B}. Undo?`;
  $('undoBanner').hidden = false;
  app.dataset['undo'] = 'on';
  clearTimeout(undoTimer);
  undoTimer = window.setTimeout(hideUndo, 8000);
}
function hideUndo(): void {
  clearTimeout(undoTimer);
  $('undoBanner').hidden = true;
  app.dataset['undo'] = 'off';
}

function undo(): void {
  if (state().pause) return;
  const before = state();
  const label = undoLabel(before);
  if (!label) return;
  runner.cancel();
  const r = dispatch({ type: 'UNDO' });
  hideUndo();
  if (!r.ok) return;
  const s = state();
  director.playSfx('whoosh');
  if (r.scoreEvent) {
    const sb = scoreboard(s);
    void play({ id: 'undo.score', settle: syncTracker, beats: [{ line: line('SYS-09'), holdMs: 300 }, ...standingsLines(sb.A, sb.B).map((l, i): Beat => ({ line: l, enter: i === 0 ? syncTracker : undefined }))] });
    return;
  }
  if (before.phase === 'HUB' && s.phase === 'TEAM_DRAFT') {
    view.revealed = s.players.length;
    paint();
    return say(line('APP-DRAFT-UNLOCK-01'));
  }
  if (s.phase === 'TEAM_DRAFT') view.revealed = s.players.length;
  if (s.phase === 'PLAYER_SETUP') {
    view.setupStep = 'idle';
    setScanner('idle');
  }
  paint();
  say(line('APP-UNDO-01'));
}

function setSettings(patch: Partial<Settings>): void {
  settings = clampSettings({ ...settings, ...patch });
  saveSettings(storage, settings);
  director.applySettings(settings);
  view.reduceMotion = settings.reduceMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  paint();
  if (view.menuOpen) paintMenu();
}

function toggleMute(): void {
  if (!view.unlocked) unlockAudio();
  setSettings({ muted: !settings.muted });
}

/* ---- host menu ---- */

let menuTimer = 0;
function menuTouched(): void {
  clearTimeout(menuTimer);
  // Closes itself after ten idle seconds, unless the host is in the middle of typing.
  menuTimer = window.setTimeout(() => (document.activeElement instanceof HTMLInputElement ? menuTouched() : closeMenu()), 10_000);
}
function openMenu(): void {
  if (state().pause) return;
  view.menuOpen = true;
  view.manualKey = uuid();
  view.manual.round = Math.min(state().session.currentRoundIndex, GAME_ORDER.length - 1);
  $('hostMenu').hidden = false;
  paintMenu();
  menuTouched();
}
function closeMenu(): void {
  if (!view.menuOpen) return;
  view.menuOpen = false;
  $('hostMenu').hidden = true;
  clearTimeout(menuTimer);
}

const tile = (title: string, ...children: Child[]): HTMLElement => h('section', { class: 'tile' }, h('h3', { text: title }), ...children);
const row = (...children: Child[]): HTMLElement => h('div', { class: 'tile__row' }, ...children);
const mini = (label: string, run: () => void, kind: Act['kind'] = 'cream', iconId?: string): HTMLButtonElement => button({ label, run, kind, icon: iconId }, 'btn--small');
const toggle = (label: string, on: boolean, run: () => void): HTMLButtonElement => {
  const b = mini(`${label}: ${on ? 'on' : 'off'}`, run, on ? 'green' : 'cream');
  b.setAttribute('aria-pressed', String(on));
  return b;
};
const stepper = (text: string, minus: () => void, plus: () => void): HTMLElement =>
  h('div', { class: 'stepper' }, mini('', minus, 'cream', 'i-minus'), h('output', { text }), mini('', plus, 'cream', 'i-plus'));

function paintMenu(): void {
  const s = state();
  const body = $('menuBody');
  for (const t of document.querySelectorAll<HTMLElement>('.menu__tabs .tab[data-tab]')) t.setAttribute('aria-selected', String(t.dataset['tab'] === view.menuTab));
  for (const b of document.querySelectorAll<HTMLElement>('.seg__btn[data-render]')) b.setAttribute('aria-pressed', String(b.dataset['render'] === settings.renderStyle));
  const out: HTMLElement[] = [];

  if (view.menuTab === 'sound') {
    const voices = audio.speech.voices();
    const english = voices.filter((v) => /^en/i.test(v.lang));
    const list = english.length ? english : voices;
    const at = Math.max(0, list.findIndex((v) => v.uri === settings.voiceURI));
    const pick = (d: number): void => {
      if (!list.length) return;
      setSettings({ voiceURI: list[(at + d + list.length) % list.length]!.uri });
      say(line('APP-SOUND-01'));
    };
    out.push(
      tile('Announcer voice',
        h('p', { text: list.length ? (settings.voiceURI ? `${list[at]!.name} (${list[at]!.lang})` : 'Automatic: best English voice on this phone') : 'This phone offers no voices. Captions and beeps will carry the show.' }),
        row(mini('Previous', () => pick(-1)), mini('Next', () => pick(1)), mini('Test', () => { unlockAudio(); director.retryVoice(); say(line('APP-SOUND-01')); }, 'gold', 'i-sound')),
        h('p', { text: `${STATUS_LABEL[director.status()]}. Recorded clips play when assets/audio/manifest.json lists them.` }),
      ),
      tile('Speed', stepper(`${Math.round(settings.rate * 100)}%`, () => setSettings({ rate: settings.rate - 0.03 }), () => setSettings({ rate: settings.rate + 0.03 })), h('p', { text: '85% to 110%. Clear beats fast.' })),
      tile('Pitch', stepper(settings.pitch.toFixed(2), () => setSettings({ pitch: settings.pitch - 0.05 }), () => setSettings({ pitch: settings.pitch + 0.05 }))),
      tile('Mix',
        row(toggle('Voice', settings.voiceOn, () => setSettings({ voiceOn: !settings.voiceOn })), toggle('Effects', settings.sfxOn, () => setSettings({ sfxOn: !settings.sfxOn })), toggle('Music', settings.musicOn, () => setSettings({ musicOn: !settings.musicOn }))),
        row(toggle('Mute everything', settings.muted, toggleMute), toggle('Recorded clips', settings.voiceSource === 'AUTO', () => setSettings({ voiceSource: settings.voiceSource === 'AUTO' ? 'DEVICE' : 'AUTO' }))),
        h('p', { text: 'Bluetooth speakers can lag. The screen is the official signal.' }),
        h('p', { text: MUSIC_CREDIT }),
      ),
    );
  }

  if (view.menuTab === 'cast') {
    const now = settings.renderStyle;
    const report = (style: RenderStyle): string => {
      if (!renderAudit) return `${RENDER_LABEL[style]}: checking ${RENDER_DIRS[style]}`;
      const miss = renderAudit[style];
      return miss.length ? `${RENDER_LABEL[style]}: ${ROSTER.length - miss.length} of ${ROSTER.length} in ${RENDER_DIRS[style]}. Missing: ${miss.join(', ')}.` : `${RENDER_LABEL[style]}: all ${ROSTER.length} found in ${RENDER_DIRS[style]}`;
    };
    if (!renderAudit) void auditRenders(false);
    out.push(
      h('section', { class: 'tile tile--wide' }, h('h3', { text: `Renderings on screen: ${RENDER_LABEL[now]}` }),
        h('p', { text: report('3D') }), h('p', { text: report('PIXEL') }),
        h('p', { text: 'Each contestant has one file name, the same in both folders, ending .webp. A missing file shows the other style, then initials.' }),
        row(mini('Check again', () => void auditRenders(true), 'gold'))),
      h('section', { class: 'tile tile--wide' }, h('h3', { text: 'Pictures loaded here stay on this phone' }),
        h('p', { text: `Load picture replaces one contestant's ${RENDER_LABEL[now]} rendering in this browser only. It is never uploaded and never goes to GitHub.` }),
        row(mini('Remove all loaded pictures', () => void clearAssets().then(() => { dropLocalRenders(); paintMenu(); }, () => notice('Pictures could not be removed.', 'Try again.')), 'red'))),
    );
    const cast = h('div', { class: 'cast' });
    for (const r of s.roster) {
      const input = h('input', { type: 'text', maxlength: 40, placeholder: 'Say it like…', value: settings.pronunciations[r.id] ?? r.sayLike ?? '', 'aria-label': `How to say ${r.fullName}`, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
      const save = (): void => setSettings({ pronunciations: { ...settings.pronunciations, [r.id]: input.value } });
      cast.append(h('section', { class: 'tile' }, chip(r.id, r.fullName, r.nickname ?? firstName(r.fullName)),
        h('div', { class: 'cast__body' }, h('h3', { text: r.fullName }), input,
          row(mini('Hear it', () => { unlockAudio(); save(); say(named('ENTRY-04', 'nickname', r.nickname ?? firstName(r.fullName), r.id)); }, 'gold', 'i-sound'),
            mini(localRenders.has(renderKey(now, r.id)) ? 'Change picture' : 'Load picture', () => pickPicture(r.id))))));
    }
    out.push(cast);
  }

  if (view.menuTab === 'pairs') {
    if (s.draft.status === 'LOCKED') out.push(tile('Teams are locked', h('p', { text: 'Pairs only shape the delegation. From here, sides change only in the swaps after Game 2 and Game 4.' })));
    else {
      const picks = view.pairPick.filter((id) => playerById(s, id));
      const names = (ids: string[]): string => ids.map((id) => playerById(s, id)?.nickname ?? '?').join(' and ');
      const add = (kind: 'TOGETHER' | 'APART'): void => {
        if (picks.length !== 2) return notice('Pick two contestants first.', 'Tap two pictures, then choose.');
        if (dispatch({ type: 'DRAFT_CONSTRAINT_ADD', constraintId: uuid(), kind, a: picks[0]!, b: picks[1]! }).ok) view.pairPick = [];
        paintMenu();
      };
      out.push(h('section', { class: 'tile tile--wide' }, h('h3', { text: picks.length === 2 ? `${names(picks)}…` : 'Tap two contestants' }),
        h('div', { class: 'cast' }, ...s.players.map((p) => {
          const c = playerChip(p, { button: true, picked: picks.includes(p.id), team: null });
          c.addEventListener('click', () => { view.pairPick = picks.includes(p.id) ? picks.filter((x) => x !== p.id) : [...picks, p.id].slice(-2); paintMenu(); });
          return c;
        })),
        row(mini('Keep together', () => add('TOGETHER'), 'green'), mini('Keep apart', () => add('APART'), 'gold')),
        s.players.length ? null : h('p', { text: 'Nobody is in the lineup yet.' })));
      out.push(tile('Pairs for the delegation', ...(s.draft.constraints.length ? s.draft.constraints.map((c) => row(h('p', { text: `${names([c.a, c.b])}: ${c.kind === 'TOGETHER' ? 'together' : 'apart'}` }), mini('Remove', () => { dispatch({ type: 'DRAFT_CONSTRAINT_REMOVE', constraintId: c.id }); paintMenu(); }, 'red'))) : [h('p', { text: 'None. Teams will be fully random.' })])));
    }
  }

  if (view.menuTab === 'score') {
    if (s.draft.status !== 'LOCKED') out.push(tile('No teams yet', h('p', { text: 'Corrections open once the teams are locked.' })));
    else {
      const m = view.manual;
      const sb = scoreboard(s);
      const g = GAMES[GAME_ORDER[m.round]!];
      const label = `${m.delta > 0 ? 'Give' : 'Take'} ${Math.abs(m.delta)} ${Math.abs(m.delta) === 1 ? 'point' : 'points'} ${m.delta > 0 ? 'to' : 'from'} ${TEAMS[m.team].name}`;
      const bump = (d: number): void => { let v = m.delta + d; if (v === 0) v += d; m.delta = Math.max(-10, Math.min(10, v)); paintMenu(); };
      out.push(
        h('section', { class: 'tile tile--wide' },
          h('h3', { text: `Correct a score: ${g.title}, ${TEAMS.A.short} ${sb.rounds[m.round]!.A}, ${TEAMS.B.short} ${sb.rounds[m.round]!.B}, ${sb.rounds[m.round]!.remaining} of 10 left${sb.rounds[m.round]!.sold ? ' (sold)' : ''}` }),
          row(stepper(`Game ${g.number}`, () => { m.round = (m.round + 5) % 6; paintMenu(); }, () => { m.round = (m.round + 1) % 6; paintMenu(); }),
            ...TEAM_IDS.map((t) => { const b = mini(TEAMS[t].name, () => { m.team = t; paintMenu(); }, m.team === t ? (t === 'A' ? 'red' : 'green') : 'cream', TEAMS[t].icon); b.setAttribute('aria-pressed', String(m.team === t)); return b; })),
          row(stepper(`${m.delta > 0 ? '+' : '\u2212'}${Math.abs(m.delta)}`, () => bump(-1), () => bump(1)),
            ...['Ruling', 'Missed tap', 'Recount'].map((why) => { const b = mini(why, () => { m.reason = why; paintMenu(); }, m.reason === why ? 'gold' : 'cream'); b.setAttribute('aria-pressed', String(m.reason === why)); return b; }),
            button({ label, kind: 'gold', run: () => applyManual() }, '')),
        ),
        tile('Ledger', h('ul', { class: 'ledger' }, ...(s.scoreEvents.length ? s.scoreEvents.slice(-7).reverse().map((e) => h('li', {}, h('span', { text: `Game ${s.rounds.find((r) => r.id === e.roundId)!.index + 1} · ${TEAMS[e.teamId].short} · ${e.type === 'REVERSAL' ? 'undo' : e.note ?? e.reasonCode.toLowerCase().replace(/_/g, ' ')}` }), h('span', { text: `${e.pointsDelta > 0 ? '+' : ''}${e.pointsDelta}` }))) : [h('li', {}, h('span', { text: 'No points yet.' }))])),
          h('p', { text: `${TEAMS.A.name} ${sb.A}, ${TEAMS.B.name} ${sb.B}. Rows are only ever added.` }),
          undoLabel(s) ? row(mini(`Undo ${undoLabel(s)!}`, () => { closeMenu(); undo(); }, 'gold', 'i-undo')) : null),
      );
    }
  }

  if (view.menuTab === 'show') {
    const snaps = storage ? listSnapshots(storage) : [];
    const results = h('div', {});
    out.push(
      tile('Stage', row(toggle('Reduce motion', view.reduceMotion, () => setSettings({ reduceMotion: !view.reduceMotion })), toggle('Dim stage', settings.dimStage, () => setSettings({ dimStage: !settings.dimStage })))),
      tile('Check this phone', row(mini('Run the self-test', () => { const rows = selfTest(); results.replaceChildren(h('p', { text: `${rows.filter((r) => r.pass).length} of ${rows.length} checks pass on this device.` }), ...rows.map((r) => h('div', { class: 'testrow' }, h('b', { class: r.pass ? '' : 'bad', text: r.pass ? 'pass' : 'fail' }), h('span', { text: r.pass ? r.name : `${r.name}: ${r.detail}` })))); menuTouched(); }, 'gold')), results),
      tile('Offline copy', h('p', { text: offline ? (offline.done < offline.total ? `Saving files for offline use: ${offline.done} of ${offline.total} checked, ${offline.stored} saved.` : `${offline.stored} of ${offline.total} files saved on this phone. The rest are placeholders that have not been delivered yet.`) : 'Not available here. It needs the https address and normal (not private) browsing.' })),
      tile('Save file', h('p', { text: `Saved to this phone after every action. Revision ${s.session.revision}.` }), row(mini('Copy the save', () => void copyText(JSON.stringify(s)), 'cream'),
        ...snaps.slice(-3).reverse().map((snap) => { const b = h('button', { class: 'btn btn--cream btn--small btn--hold', type: 'button' }, `Hold: restore “${snap.label}”`); bindHold(b, 1200, () => restoreSnapshot(snap.id)); return b; }))),
      tile('Start over', h('p', { text: 'Clears contestants, teams, scores and pictures on this phone.' }), row(mini('Start over…', () => confirmStartOver(), 'red'))),
    );
  }
  body.replaceChildren(...out);
}

function applyManual(): void {
  const m = view.manual;
  const r = dispatch({ type: 'SCORE_MANUAL', sourceActionId: view.manualKey, roundIndex: m.round, teamId: m.team, pointsDelta: m.delta, reason: m.reason });
  if (!r.ok) return;
  closeMenu();
  // The key is NOT renewed here. A second tap of the same button carries the same key and the ledger
  // swallows it. A new key is minted only when the host opens the menu again for a new correction.
  if (r.duplicate) return;
  scoreChanged(m.delta, m.team, `${m.delta > 0 ? '+' : '\u2212'}${Math.abs(m.delta)} ${TEAMS[m.team].name}`);
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    notice('Copied.', 'Paste it into a note or a message to the developer.');
  } catch {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: 'north-pole-games-save.json' });
    a.click();
    notice('Saved as a file instead.', 'Look in Downloads for north-pole-games-save.json.');
  }
}

function restoreSnapshot(id: string): void {
  const snap = storage ? readSnapshot(storage, id) : null;
  if (!snap) return notice('That snapshot could not be read.', 'Nothing was changed.');
  runner.cancel();
  stopCamera();
  store.replace(recover(snap, Date.now()));
  sig.clear();
  closeMenu();
  view.resumeAt = { segment: state().uiRecovery.segment ?? '', beat: state().uiRecovery.beat };
  runner.pause();
  paint();
}

function ask(title: string, text: string, yes: string, no: string, onYes: () => void, onNo?: () => void): void {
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

function confirmStartOver(): void {
  const s = state();
  const sb = scoreboard(s);
  closeMenu();
  ask('Start over?', `This removes all ${s.players.length} contestants, both teams, the score (${TEAMS.A.name} ${sb.A}, ${TEAMS.B.name} ${sb.B}) and every picture loaded on this phone. One snapshot is kept in the host menu.`, 'Hold to start over', 'Keep everything', () => void startOver());
}

async function startOver(): Promise<void> {
  try {
    await clearAssets();
  } catch {
    if ((await listAssetIds().catch(() => [])).length) return notice('Pictures could not be deleted, so nothing was reset.', 'Close other tabs of this show and try again.');
  }
  dropLocalRenders();
  runner.cancel();
  stopCamera();
  clearTimeout(idleTimer);
  store.dispatch({ type: 'RESET', fresh: freshIds() });
  Object.assign(view, { busy: null, setupStep: 'idle', revealed: 0, picked: null, tracker: { A: 0, B: 0 }, holdScreen: null, lastSeq: null, cam: 'off', draftError: null, pairPick: [] });
  sig.clear();
  setScanner('idle');
  paint();
  say(line('FINALE-14'));
}

/* ---- pictures: loaded onto this phone only ---- */

let pictureFor: string | null = null;
function pickPicture(rosterId: string): void {
  pictureFor = rosterId;
  $<HTMLInputElement>('filePick').click();
}

async function storePicture(file: File, rosterId: string): Promise<void> {
  try {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height, 768);
    const canvas = h('canvas', { width: side, height: side });
    const crop = Math.min(bitmap.width, bitmap.height);
    // Square centre crop, at most 768 px. Re-encoding through a canvas also drops EXIF and GPS.
    canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, side, side);
    const encode = (type: string): Promise<Blob | null> => new Promise((res) => canvas.toBlob(res, type, 0.86));
    let blob = await encode('image/webp');
    if (!blob || blob.type !== 'image/webp') blob = await encode('image/jpeg');
    if (!blob) throw new Error('encode');
    // Stored for the style on screen right now: "render:<style>:<rosterId>".
    const style = settings.renderStyle;
    await putAsset(`render:${style}:${rosterId}`, blob).catch(() => notice('This picture could not be saved on this phone.', 'It will show until the tab closes. Keep this tab open.'));
    const key = renderKey(style, rosterId);
    const old = localRenders.get(key);
    if (old) URL.revokeObjectURL(old);
    localRenders.set(key, URL.createObjectURL(blob));
    for (const st of RENDER_STYLES) found.delete(renderKey(st, rosterId));
    restyleFaces(false);
    if (view.menuOpen) paintMenu();
  } catch {
    notice('That picture could not be read.', 'HEIC photos sometimes fail here. Share it as JPG or PNG and try again.');
  }
}

/** Forget every picture loaded on this phone and go back to the bundled files. */
function dropLocalRenders(): void {
  for (const url of localRenders.values()) URL.revokeObjectURL(url);
  localRenders.clear();
  found.clear();
  restyleFaces(false);
}

async function loadLocalRenders(): Promise<void> {
  try {
    for (const key of await listAssetIds()) {
      const m = /^render:(3D|PIXEL):(.+)$/.exec(String(key));
      if (!m) continue;
      const blob = await getAsset(String(key));
      if (blob) localRenders.set(renderKey(m[1] as RenderStyle, m[2]!), URL.createObjectURL(blob));
      else await deleteAsset(String(key));
    }
    if (localRenders.size) {
      found.clear();
      restyleFaces(false);
    }
  } catch {
    /* no IndexedDB here: bundled renderings and initials still work */
  }
}

/* --------------------------------------------------------------------------
   5. Host Ready check: this phone's camera reads the code off the TV
   -------------------------------------------------------------------------- */

const cam = { stream: null as MediaStream | null, timer: 0, canvas: null as HTMLCanvasElement | null, gray: new Uint8Array(0), hits: 0, ticks: 0, native: null as { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> } | null };

async function startCamera(): Promise<void> {
  if (view.cam === 'on' || view.cam === 'sight') return;
  runner.cancel();
  clearTimeout(idleTimer);
  const refuse = (): void => {
    view.cam = 'denied';
    paint();
    say(line('APP-READY-HOLD-01'));
  };
  if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) return refuse();
  director.showCaption(line('APP-READY-SCAN-01'));
  try {
    cam.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch {
    return refuse();
  }
  if (state().phase !== 'READY_CHECK' || state().pause) return stopCamera();
  const video = $<HTMLVideoElement>('cam');
  video.srcObject = cam.stream;
  await video.play().catch(() => undefined);
  view.cam = 'on';
  view.camSince = Date.now();
  cam.hits = 0;
  const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => typeof cam.native }).BarcodeDetector;
  try {
    cam.native = Native ? new Native({ formats: ['qr_code'] }) : null;
  } catch {
    cam.native = null;
  }
  paint();
  cam.timer = window.setInterval(scanTick, 150);
}

function stopCamera(): void {
  clearInterval(cam.timer);
  cam.timer = 0;
  cam.stream?.getTracks().forEach((t) => t.stop());
  cam.stream = null;
  const video = document.getElementById('cam') as HTMLVideoElement | null;
  if (video) video.srcObject = null;
  if (view.cam !== 'denied') view.cam = 'off';
}

function scanTick(): void {
  const s = state();
  const video = $<HTMLVideoElement>('cam');
  if (s.phase !== 'READY_CHECK' || s.pause || !qrShown) return;
  // Speech can pause a playing video in WebKit. Nudge it back.
  if (video.paused) void video.play().catch(() => undefined);
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || video.readyState < 2) return;
  const scale = Math.min(1, 1920 / Math.max(vw, vh));
  const w = Math.round(vw * scale);
  const hgt = Math.round(vh * scale);
  cam.canvas ??= document.createElement('canvas');
  if (cam.canvas.width !== w || cam.canvas.height !== hgt) {
    cam.canvas.width = w;
    cam.canvas.height = hgt;
    cam.gray = new Uint8Array(w * hgt);
  }
  const ctx = cam.canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(video, 0, 0, w, hgt);
  const r = findReadyCode(toGray(ctx.getImageData(0, 0, w, hgt).data, cam.gray), w, hgt, qrShown.code.modules);
  cam.hits = r.found ? cam.hits + 1 : 0;
  const next: CamState = r.found ? 'locked' : r.finders >= 3 ? 'sight' : 'on';
  $('camQuad').querySelector('polygon')!.setAttribute('points', r.quad ? r.quad.map((v, i) => ((v / (i % 2 ? hgt : w)) * 100).toFixed(1)).join(' ') : '');
  if (next !== view.cam || (view.cam !== 'locked' && Date.now() - view.camSince > 9000 && !dockNow.right.length)) {
    view.cam = next;
    paint();
  }
  // Two frames in a row must agree before the host counts as verified.
  if (cam.hits >= 2) return hostReady('SCAN');
  if (cam.native && ++cam.ticks % 4 === 0) {
    const want = readyPayload(qrShown.nonce);
    cam.native.detect(video).then((codes) => { if (codes.some((c) => c.rawValue === want) && state().phase === 'READY_CHECK') hostReady('SCAN'); }, () => (cam.native = null));
  }
}

/* --------------------------------------------------------------------------
   6. Boot
   -------------------------------------------------------------------------- */

let wake: { release(): Promise<void> } | null = null;
async function requestWake(): Promise<void> {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    if (!wake && nav.wakeLock && document.visibilityState === 'visible') {
      wake = await nav.wakeLock.request('screen');
      (wake as unknown as EventTarget).addEventListener?.('release', () => (wake = null));
    }
  } catch {
    /* not available: the test list covers Auto-Lock */
  }
}

function safeStorage(): StorageLike | null {
  try {
    const ls = window.localStorage;
    ls.setItem('christmas-game-night:probe', '1');
    ls.removeItem('christmas-game-night:probe');
    return ls;
  } catch {
    return null;
  }
}

function wire(): void {
  wirePress(document.body);
  $('audioChip').addEventListener('click', toggleMute);
  $('btnFreeze').addEventListener('click', () => pauseShow('HOST_FREEZE'));
  $('btnReplay').addEventListener('click', replay);
  $('btnSkip').addEventListener('click', skip);
  $('btnUndo').addEventListener('click', undo);
  $('undoBanner').addEventListener('click', undo);
  $('resumeBtn').addEventListener('click', () => void resumeShow());
  $('menuClose').addEventListener('click', closeMenu);
  bindHold($('hostBadge'), 800, openMenu);
  for (const t of document.querySelectorAll<HTMLElement>('.menu__tabs .tab[data-tab]'))
    t.addEventListener('click', () => {
      view.menuTab = t.dataset['tab'] ?? 'sound';
      paintMenu();
    });
  for (const b of document.querySelectorAll<HTMLElement>('.seg__btn[data-render]'))
    b.addEventListener('click', () => {
      const style: RenderStyle = b.dataset['render'] === 'PIXEL' ? 'PIXEL' : '3D';
      if (style === settings.renderStyle) return;
      closeMenu();
      void setRenderStyle(style);
    });
  for (const type of ['pointerdown', 'keydown', 'input'] as const) $('hostMenu').addEventListener(type, menuTouched);

  $<HTMLFormElement>('entryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $<HTMLInputElement>('nameInput');
    if (view.setupStep === 'nick') confirmJoin(input.value);
    else submitName(input.value);
  });
  $<HTMLInputElement>('filePick').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file && pictureFor) void storePicture(file, pictureFor);
    input.value = '';
  });

  document.addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLInputElement;
    if (e.key === 'Escape') {
      if (view.menuOpen) return closeMenu();
      if (typing) return (e.target as HTMLInputElement).blur();
      return state().pause ? void resumeShow() : pauseShow('HOST_FREEZE');
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || view.menuOpen || state().pause) return;
    const k = e.key.toLowerCase();
    if (k === 'u') undo();
    else if (k === 'm') toggleMute();
    else if (k === 'r') replay();
    else if (k === 's') skip();
    else if (k === 'h') openMenu();
    else if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (dockNow.primary && !dockNow.primary.disabled && !dockNow.primary.hold) dockNow.primary.run();
    } else if (e.key.startsWith('Arrow')) {
      // TV remotes and keyboards: arrows walk the controls in screen order.
      const all = [...document.querySelectorAll<HTMLElement>('button:not([hidden]):not([disabled]), input:not([hidden])')].filter((n) => n.offsetParent !== null);
      const i = all.indexOf(document.activeElement as HTMLElement);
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
    } else void requestWake();
  });
  window.addEventListener('pagehide', () => {
    pauseShow('HIDDEN');
    store.saveNow();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === KEYS.state && isForeignNewer(e.newValue, store.writerId, state().session.revision, state().session.id)) {
      if (state().phase === 'START') return location.reload();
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
  const onViewport = (): void => {
    const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    const open = kb > 110 && document.activeElement?.id === 'nameInput';
    app.classList.toggle('kb-open', open);
    app.style.setProperty('--kb', open ? `${Math.round(kb)}px` : '0px');
  };
  vv?.addEventListener('resize', onViewport);
  vv?.addEventListener('scroll', onViewport);
  $('nameInput').addEventListener('blur', () => window.setTimeout(onViewport, 60));
  window.addEventListener('resize', () => paint());
  if ('ResizeObserver' in window) new ResizeObserver(() => refit()).observe($('scene'));
}

function boot(): void {
  app = $('app');
  storage = safeStorage();
  settings = loadSettings(storage);
  view.reduceMotion = settings.reduceMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = Date.now();
  const loaded = storage ? loadState(storage, now) : ({ kind: 'FRESH' } as const);
  const initial = loaded.kind === 'RESTORED' ? recover(loaded.state, now) : createInitialState(freshIds(), now);
  store = createStore({ initial, storage, now: () => Date.now() });
  audio = createBrowserAudio(settings, { onCaption, onStatus });
  director = audio.director;
  runner = new BeatRunner(director, browserClock);
  const speed = Number(new URLSearchParams(location.search).get('speed'));
  if (speed >= 1 && speed <= 20) view.speed = director.speed = runner.speed = speed;
  runner.onBeat = (segment, beat) => void store.dispatch({ type: 'UI_BEAT', segment, beat });

  const s = state();
  const sb = scoreboard(s);
  view.tracker = { A: sb.A, B: sb.B };
  view.revealed = s.draft.status === 'GENERATED' ? 0 : s.players.length;
  if (s.setup.pending) view.setupStep = 'result';
  view.resumeAt = s.uiRecovery.segment ? { segment: s.uiRecovery.segment, beat: s.uiRecovery.beat } : null;
  if (s.draft.status === 'GENERATED' && view.resumeAt?.segment === 'draft.ceremony') view.revealed = Math.max(0, view.resumeAt.beat - 1);

  wire();
  setSettings({});
  if (s.pause) {
    // Recovered mid-show: paused, silent, waiting for the host. The Resume tap also re-arms audio on iOS.
    runner.pause();
    director.showCaption(line('SYS-06'));
    if (s.setup.pending) setScanner(s.setup.pending.kind === 'MATCH' ? 'match' : s.setup.pending.kind === 'MISMATCH' ? 'mismatch' : 'dupe', s.setup.pending);
    if (s.phase === 'COLD_OPEN' && s.coldOpen.step === 'INTRO') {
      $('intro').hidden = false;
      $('intro').dataset['v'] = 'welcome';
    }
  } else director.showCaption(line('OPEN-01'));
  paint();
  requestAnimationFrame(tick);
  // Pictures loaded on this phone first, then both bundled styles for the whole roster, off the critical path.
  void loadLocalRenders().then(() => window.setTimeout(() => void warmRenders(), 1200));

  if (loaded.kind === 'RESTORED' && loaded.from === 'BACKUP') notice('The last save was damaged, so the one before it was restored.', 'Check the score and carry on. The damaged save was kept for the developer.', 9000);
  if (loaded.kind === 'CORRUPT') {
    const raw = (loaded.quarantinedKey && storage?.getItem(loaded.quarantinedKey)) || '';
    ask('The saved show could not be read', 'Nothing was thrown away: the unreadable save is still on this phone. Copy it for the developer, or begin a new show.', 'Hold to begin a new show', 'Copy the saved show', () => undefined, () => void copyText(raw));
  }

  // The offline copy (sw.js). Once the page is up, it is handed the list of optional files to save:
  // every backdrop and rendering path the app can ask for, the clip manifest, and the music last.
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
      const d = e.data as { type?: string; done?: number; total?: number; stored?: number } | null;
      if (d?.type !== 'WARM_PROGRESS') return;
      offline = { done: d.done ?? 0, total: d.total ?? 0, stored: d.stored ?? 0 };
      if (view.menuOpen && view.menuTab === 'show') paintMenu();
    });
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
      const urls = [...backdropManifest(), ...renderManifest().map((m) => m.path), `${VOICE_CLIP_BASE}manifest.json`, ...MUSIC_FILES.map((f) => MUSIC_BASE + f)];
      window.setTimeout(() => reg.active?.postMessage({ type: 'WARM', urls }), 4000);
    }).catch(() => undefined);
  }
  // A handle for the test scripts in docs/. Read-only use; the show never depends on it.
  (window as unknown as { __npg: unknown }).__npg = { state, view, spokenLog, currentRound: () => currentRound(state()), activeTeamPlayers };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
