/**
 * THE PERSONAL VIEW'S STAND-IN, FOR 30 SECONDS, IN THIS TAB ONLY (the artist, 2026-11-29: "'개인'에 해당하는 봇 30초
 * 돌렸다 끄는 스위치 만들어줘, 개인화면이랑 랩탑에서 같이 열면 랙이 심해서"). A button on the wall (마커 › 시험 —
 * not on the exhibition wall, which has no knobs) starts a visitor of this tab's own: it walks and stands as a personal
 * view's bots do (bots.ts botPlan — its wander only, from where it began), says a word now and then to the nearest bot
 * (a k "s" event: a seed head where it stands), and is drawn as THIS BROWSER'S "me" — the me marker, its light column,
 * the thread to the future — and weighs on the buildings as any visitor's samples do (density.ts counts them). After
 * 30 s it stops by itself; pressed again, 30 s more.
 *
 * Its samples go into this tab's log only: never into the browser's storage (the wall saves only what the bot server
 * sends), never to the bot server (useBotServer leaves the STAND_IN prefix out of the people it sends) — the exhibition's
 * world is not touched. While it runs it is "me" before the personal view's id in storage (meId) and so the markers'
 * trial (MeLook.trialMid) gives its stand-in bot up, as it does for a real me sending.
 */

import { ONE_FLOCK, botPlan, currentEpochKey, worldNow, type EventLog, type PEvent } from "@/lib/parliament";
import { LS_PARLIAMENT_ME_KEY } from "@/lib/parliament/log";
import { wrapCoord } from "@/lib/parliament/world";

/** Owner ids of the stand-in begin so: the bot server's people and the markers tell it by this. */
export const STAND_IN_PREFIX = "stand_";
/** How long one press runs (s). */
export const STAND_IN_SEC = 30;
/** A sample every this many ms (the personal view's visitor: a few a second). */
const SAMPLE_MS = 500;

type Walker = {
  id: string;
  /** the bot plan's number (its character: how far it wanders, how long it walks and stands) */
  i: number;
  /** where it began: a living bot's place and time (its s), at world-clock ms t0 */
  x0: number;
  z0: number;
  s0: number;
  t0: number;
  ox0: number;
  oz0: number;
  /** performance.now() it runs until */
  until: number;
  seq: number;
  lastSample: number;
  nextWord: number;
};

let walker: Walker | null = null;

/** The stand-in's id while it runs, else null. */
export function standInId(): string | null {
  return walker && performance.now() < walker.until ? walker.id : null;
}

/** Seconds left of the stand-in's run (0 = not running). */
export function standInLeft(): number {
  return walker ? Math.max(0, Math.ceil((walker.until - performance.now()) / 1000)) : 0;
}

/** THIS BROWSER'S "ME" on the wall: the stand-in while it runs, else the personal view's id in storage. */
export function meId(): string | null {
  const s = standInId();
  if (s) return s;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LS_PARLIAMENT_ME_KEY);
  } catch {
    return null;
  }
}

/** The button: 30 s from now (the same walker on, if it still runs; a new one beside a living bot, if not). */
export function startStandIn(): void {
  const now = performance.now();
  if (walker && now < walker.until) walker.until = now + STAND_IN_SEC * 1000;
  else walker = null;
  pressed = now;
}
let pressed = 0;

// (a readout and the button's own call, for a check without the knobs — as __pointLod: nothing else reads it)
if (typeof window !== "undefined") (window as unknown as { __standIn?: unknown }).__standIn = { start: startStandIn, left: standInLeft, id: standInId };

/** The latest sample of each bot in the log. */
function latestBots(log: EventLog): PEvent[] {
  const latest = new Map<string, PEvent>();
  for (const e of log.all()) {
    if (e.k !== "p" || !e.o.startsWith("bot")) continue;
    const p = latest.get(e.o);
    if (!p || e.s >= p.s) latest.set(e.o, e);
  }
  return [...latest.values()];
}

/**
 * Called every few hundred ms by the wall (ParliamentSpace): makes the walker on a press, beside the living bot in the
 * middle of their times (as the markers' trial picks its stand-in), and adds its samples to `log` while it runs.
 */
export function tickStandIn(log: EventLog): void {
  const now = performance.now();
  if (pressed && !walker) {
    const bots = latestBots(log);
    if (!bots.length) return; // (no bot yet: the press waits for one)
    // (the living ones: the newest written, by the world's clock when the events carry it, else by their time)
    const live = bots.filter((b) => b.w !== undefined).sort((a, b) => (b.w ?? 0) - (a.w ?? 0));
    const pool = (live.length ? live.slice(0, Math.max(1, Math.ceil(live.length / 2))) : bots).sort((a, b) => a.s - b.s);
    const b = pool[pool.length >> 1];
    const i = 1000 + Math.floor(Math.random() * 9000);
    const t0 = worldNow();
    const plan = botPlan(i, t0, t0, 0, 0, ONE_FLOCK);
    walker = { id: `${STAND_IN_PREFIX}${Math.random().toString(36).slice(2, 7)}`, i, x0: b.x, z0: b.z, s0: b.s, t0, ox0: plan.ox, oz0: plan.oz, until: pressed + STAND_IN_SEC * 1000, seq: 0, lastSample: 0, nextWord: now + 4000 + Math.random() * 6000 };
  }
  pressed = 0;
  const w = walker;
  if (!w || now >= w.until) return;
  if (now - w.lastSample < SAMPLE_MS) return;
  w.lastSample = now;
  const t = worldNow();
  // (its wander from where it began: walking and standing in turn, the personal view's bots' own rhythm)
  const plan = botPlan(w.i, t, w.t0, 0, 0, ONE_FLOCK);
  const x = wrapCoord(w.x0 + plan.ox - w.ox0), z = wrapCoord(w.z0 + plan.oz - w.oz0);
  const s = w.s0 + (t - w.t0) / 1000;
  const epoch = Number(currentEpochKey());
  const at = Number.isFinite(epoch) && epoch > 0 ? { w: (t - epoch) / 1000 } : {};
  log.add({ id: `${w.id}:${w.seq++}`, o: w.id, r: "worker", k: "p", x, z, s, ...at });
  // A WORD NOW AND THEN (asking, answering): to the nearest bot, a seed head where it stands
  if (now >= w.nextWord) {
    w.nextWord = now + 8000 + Math.random() * 8000;
    let to: string | null = null, best = Infinity;
    for (const b of latestBots(log)) {
      const d = (b.x - x) ** 2 + (b.z - z) ** 2 + ((b.s - s) * 0.1) ** 2;
      if (d < best) {
        best = d;
        to = b.o;
      }
    }
    if (to) log.add({ id: `${w.id}:${w.seq++}`, o: w.id, r: "worker", k: "s", x, z, s, to, seed: Math.floor(Math.random() * 1e9), ...at });
  }
}
