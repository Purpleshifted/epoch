/**
 * THE PERSONAL VIEW'S STAND-IN: A REAL SESSION, RUN HEADLESS FROM THE WALL'S TAB (the artist, 2026-11-29: "'개인'에
 * 해당하는 봇 30초 돌렸다 끄는 스위치 만들어줘, 개인화면이랑 랩탑에서 같이 열면 랙이 심해서" → "매커니즘상 이건 '진짜
 * 세션이 어디선가 돌아서' 생긴 대역이어야 함"). A button on the wall (마커 › 시험 — not on the exhibition wall, which has
 * no knobs) starts a visitor as a phone starts one, without its drawing, its fold or its sound (what made the laptop lag):
 *
 *   - its own socket to the bot server as a phone's (`?as=visitor`, useVisitorLink): told the world's epoch, clock and
 *     block, it is SEATED in the block's time as a phone's life is (rise.ts blockSeatOffset), and a few seconds in,
 *     once it has heard the bots near, beside one of them (herdSeatOffset — as RoleField does);
 *   - it begins where a phone's walker begins (0, 0) and walks and stands as a visitor does (a walk of a few seconds,
 *     a stop of a few more), and sends its samples — a presence a second, the personal view's sampleSec — as a phone
 *     sends them ({ t: "people" }, every 250 ms);
 *   - the wall gets it back THROUGH THE SERVER, as it gets any visitor: its markers draw it as THIS BROWSER'S "me"
 *     while it runs (meId: the me marker, the light column, the thread), and the buildings weigh it as a person
 *     (density.ts humanWeight).
 *
 * It sends nothing else: no setup, no rate, no clear, never as the owner; and it puts nothing into this tab's log or
 * storage itself — what comes back from the server is taken by the wall's link as any visitor's is.
 * What it sends stays in the world it went to, as any visitor's samples do: on production the exhibition's world
 * ("redesign"), elsewhere "rehearsal" (useBotServer BOT_WORLD). A preview and a `?watch=1` wall only read, and a
 * `?botserver=0` wall has no server: there it does not start (the readout says why). After 30 s it ends by itself, its
 * socket closed; pressed again while it runs, 30 s more; pressed after, a new visitor (a phone's next life).
 *
 * ITS WORDS (the artist, 2026-11-30: "응답의 홀씨 테스트 유저 돌려서 좀 남게 해야지 내가 레바로 뭘 조절을 해볼듯"): a phone's
 * answer leaves a seed head (k = "s", RoleField's emit) in THAT PHONE'S OWN BROWSER — its log and its storage; the bot
 * server is never sent one (useVisitorLink sends presence samples only, and the server keeps no word). This visitor's
 * browser is this one, so its answers go where a personal view open in this browser would put them: this browser's
 * storage (saveMerged), where the wall reads a personal-view tab's words — and, since a tab does not read back what it
 * wrote itself (useWorld: eventsWrittenHere), handed to this tab's log as that read would have. Each time it stops
 * (the walker's stand) with a bot near, it answers the nearest one, as a visitor answers the one who asked: the head
 * stands where it stands, at its time, and carries the word (whom to, its seed) as a phone's does when its answer is
 * heard as counterpoint. With no bot near when it stops, it says nothing (no one asked).
 * Its presence still goes only through the server (above); only the words stay in this browser, as a phone's do.
 */

import { DEFAULT_LIFE, currentEpochKey, saveMerged, sessionSeconds, wrapCoord, type EventLog, type PEvent } from "@/lib/parliament";
import { LS_PARLIAMENT_ME_KEY } from "@/lib/parliament/log";
import { wrapDist } from "@/lib/parliament/world";
import { blockSeatOffset, herdSeatOffset, type BlockFrame } from "@/lib/parliament/rise";
import { BOT_SERVER, BOT_WORLD, READ_ONLY_PREVIEW, botServerOn, watchExhibition } from "./useBotServer";

/** How long one press runs (s). */
export const STAND_IN_SEC = 30;
/** A sample every this many ms (the personal view's sampleSec: 1 s). */
const SAMPLE_MS = 1000;
/** What is gathered is sent this often (useVisitorLink: 250 ms). */
const SEND_MS = 250;
/** The bots near count as living when their sample came this recently, and the herd's seat waits this long past the
 *  first message (RoleField: 3000, 4500 — giving up at 8000). */
const NEAR_LIVING_MS = 3000;
const HERD_AFTER_MS = 4500;
const HERD_GIVE_UP_MS = 8000;

type Clock = { r: number; v: number; rate: number };

interface Session {
  id: string;
  tag: string;
  seq: number;
  ws: WebSocket | null;
  /** The world as its hello said it: epoch, clock (r in this browser's ms), block (null = not told). */
  epochMs: number;
  clock: Clock | null;
  frame: BlockFrame | null;
  /** Where in time it is seated (s), and how (null = not yet). */
  offset: number | null;
  seat: "random" | "herd" | null;
  herdEpoch: number;
  rand: number;
  rand2: number;
  /** The walker: where it is, its heading, and until when (performance.now) it walks or stands. */
  x: number;
  z: number;
  heading: number;
  speed: number;
  walking: boolean;
  phaseUntil: number;
  lastMove: number;
  /** performance.now() it runs until. */
  until: number;
  lastSample: number;
  queue: PEvent[];
  /** The bots near, as the server writes them (useVisitorLink's livingBotsNear: their latest time, where, and when it
   *  came), and when its first message came. */
  near: Map<string, { s: number; x: number; z: number; at: number }>;
  nearSince: number;
  sent: number;
  timer: number;
  /** The wall's log in this tab (its words are handed to it), when to answer next (performance.now; 0 = not now — set
   *  as it stops), and how many seed heads it has left. */
  log: EventLog | null;
  answerAt: number;
  answered: number;
}

/** It answers this long after it stops (ms, and a spread on top): a visitor reads the ask, then taps. */
const ANSWER_AFTER_MS = 900;
const ANSWER_SPREAD_MS = 1400;

let session: Session | null = null;
/** Why the last press did not start one (shown in the readout for a while), and until when. */
let note: { text: string; until: number } | null = null;

const worldMs = (c: Clock) => c.v + (Date.now() - c.r) * c.rate;

/** The stand-in's id while it runs, else null. */
export function standInId(): string | null {
  return session && performance.now() < session.until ? session.id : null;
}

/** Seconds left of the stand-in's run (0 = not running). */
export function standInLeft(): number {
  return session ? Math.max(0, Math.ceil((session.until - performance.now()) / 1000)) : 0;
}

/** A line for the wall's readout: the run as it stands (where it sends, how it is seated, what it sent), or why a
 *  press started nothing. Null = nothing to say. */
export function standInStatus(): string | null {
  const s = session;
  if (s && performance.now() < s.until) {
    const open = s.ws?.readyState === WebSocket.OPEN;
    const seat = s.seat === "herd" ? "봇 곁에 앉음" : s.seat === "random" ? "블록에 앉음 (봇 곁 찾는 중)" : "세계를 듣는 중";
    return `"${BOT_WORLD}" 세계 · ${open ? seat : "봇 서버에 잇는 중"} · 보낸 샘플 ${s.sent} · 남긴 홀씨 ${s.answered}`;
  }
  if (note && performance.now() < note.until) return note.text;
  return null;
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

/** The button: 30 s from now — the same visitor on, while it runs; a new one (a phone's next life), if not. `log`: the
 *  wall's log in this tab, which its words (seed heads) are handed to. */
export function startStandIn(log?: EventLog): void {
  if (typeof window === "undefined") return;
  const now = performance.now();
  if (session && now < session.until) {
    session.until = now + STAND_IN_SEC * 1000;
    if (log) session.log = log;
    return;
  }
  // (only where a phone could send: never a preview — it reads the exhibition's world and writes nothing — nor a
  // watching wall, nor one without the server)
  const why = !botServerOn() ? "개인 대역: 봇 서버가 꺼진 창이라 (?botserver=0) 보낼 곳이 없음" : READ_ONLY_PREVIEW ? "개인 대역: 프리뷰는 전시 세계를 읽기만 함 — 보낼 수 없음 (프로덕션이나 로컬에서)" : watchExhibition() ? "개인 대역: ?watch=1 창은 보지 않고 듣기만 함 — 보낼 수 없음" : null;
  if (why) {
    note = { text: why, until: now + 8000 };
    return;
  }
  end();
  note = null;
  const s: Session = {
    id: "v_" + Math.random().toString(36).slice(2, 7),
    tag: Math.random().toString(36).slice(2, 6),
    seq: 0,
    ws: null,
    epochMs: 0,
    clock: null,
    frame: null,
    offset: null,
    seat: null,
    herdEpoch: 0,
    rand: Math.random(),
    rand2: Math.random(),
    x: 0,
    z: 0,
    heading: Math.random() * Math.PI * 2,
    speed: 0,
    walking: false,
    phaseUntil: now + 1500 + Math.random() * 2500,
    lastMove: now,
    until: now + STAND_IN_SEC * 1000,
    lastSample: 0,
    queue: [],
    near: new Map(),
    nearSince: 0,
    sent: 0,
    timer: 0,
    log: log ?? null,
    answerAt: 0,
    answered: 0,
  };
  session = s;
  connect(s);
  s.timer = window.setInterval(() => tick(s), SEND_MS);
}

/** The run is over (its time is up, or a new one begins): the socket is closed, nothing more is sent. */
function end(): void {
  const s = session;
  if (!s) return;
  window.clearInterval(s.timer);
  s.until = Math.min(s.until, performance.now());
  const ws = s.ws;
  s.ws = null;
  if (ws) {
    // (what was gathered in its last quarter second goes first)
    if (ws.readyState === WebSocket.OPEN) flush(s, ws);
    ws.close();
  }
}

function connect(s: Session): void {
  const ws = new WebSocket(`${BOT_SERVER}/${BOT_WORLD}?as=visitor`);
  s.ws = ws;
  ws.onmessage = (m) => {
    if (session !== s) return;
    let d: { t?: string; epochMs?: number; serverNow?: number; clock?: Clock; events?: PEvent[]; setup?: { lc?: { herd?: { shift?: number; depthSec?: number } } } | null; rise?: { at: number | null; lost: number; epoch: number } | null };
    try {
      d = JSON.parse(String(m.data));
    } catch {
      return;
    }
    if (d.t === "ev") {
      // (the bots near, as they write — useVisitorLink's nearBots: their latest time, where, and when it came)
      const at = Date.now();
      const evs = d.events ?? [];
      if (!s.nearSince && evs.length) s.nearSince = at;
      for (const e of evs) {
        if (e.k !== "p" || !e.o.startsWith("bot")) continue;
        const b = s.near.get(e.o);
        if (!b || e.s >= b.s) s.near.set(e.o, { s: e.s, x: e.x, z: e.z, at });
      }
      return;
    }
    if ((d.t !== "hello" && d.t !== "clock") || !d.clock || typeof d.serverNow !== "number") return;
    // THE WORLD'S CLOCK, ANCHORED HERE — its own copy: the wall's link keeps the browser's (storage is not touched)
    const skew = d.serverNow - Date.now();
    s.clock = { r: d.clock.r - skew, v: d.clock.v, rate: d.clock.rate };
    if (d.t !== "hello" || typeof d.epochMs !== "number") return;
    if (d.epochMs !== s.epochMs) {
      // (a new world — the owner's clear — or the first hello: seated again in it, as a phone's life joins it)
      s.epochMs = d.epochMs;
      s.offset = null;
      s.seat = null;
      s.near.clear();
      s.nearSince = 0;
      s.queue.length = 0;
    }
    const h = d.setup?.lc?.herd;
    const rise = d.rise;
    s.frame = h && Number(h.depthSec) > 0 ? { shift: Number(h.shift) || 0, depthSec: Number(h.depthSec), rise: rise && rise.epoch === d.epochMs ? { at: rise.at, lost: rise.lost } : null } : null;
  };
  ws.onclose = () => {
    if (s.ws === ws) s.ws = null;
    // (dropped while it runs: joined again, as a phone's link does)
    if (session === s && performance.now() < s.until) window.setTimeout(() => session === s && !s.ws && performance.now() < s.until && connect(s), 1000);
  };
}

/** The block's seconds gone since the epoch, by the clock the server sent. */
function gone(s: Session): number {
  return s.clock ? Math.max(0, (worldMs(s.clock) - s.epochMs) / 1000) : 0;
}

/** Every 250 ms while it runs: seated, walked, sampled, sent. */
function tick(s: Session): void {
  const now = performance.now();
  if (session !== s) return;
  if (now >= s.until) {
    end();
    return;
  }
  walk(s, now);
  if (!s.clock || !s.epochMs) return;
  // SEATED IN THE BLOCK (RoleField: once the server has told the block, as a loner bot is)
  if (s.offset === null) {
    if (!s.frame) {
      // (no block told — the bots off: at the clock's top, as a phone with no block is)
      s.offset = 0;
      s.seat = "random";
    } else {
      const off = blockSeatOffset(s.frame, gone(s), DEFAULT_LIFE.lifeSec, s.rand);
      if (off === null) return;
      s.offset = off;
      s.seat = "random";
    }
  }
  // BORN WHERE THE BOTS ARE (RoleField: herdSeatOffset, a few seconds into the life, once the live stream of the bots
  // near has run past its first message)
  if (s.herdEpoch !== s.epochMs && s.frame) {
    const wall = Date.now();
    const listened = s.nearSince > 0 ? wall - s.nearSince : 0;
    if (listened >= HERD_AFTER_MS) {
      const times: number[] = [];
      for (const b of s.near.values()) if (wall - b.at <= NEAR_LIVING_MS) times.push(b.s);
      const off = times.length ? herdSeatOffset(s.frame, gone(s), DEFAULT_LIFE.lifeSec, times, s.rand, s.rand2) : null;
      if (off !== null) {
        s.offset = off;
        s.seat = "herd";
        s.herdEpoch = s.epochMs;
      } else if (listened >= HERD_GIVE_UP_MS) s.herdEpoch = s.epochMs;
    }
  }
  // A PRESENCE A SECOND OF THE WORLD'S CLOCK (RoleField's emit: the visitor where they stand now; missed ones are not
  // made up)
  const w = worldMs(s.clock);
  if (!s.lastSample || w - s.lastSample >= SAMPLE_MS || w < s.lastSample) {
    s.lastSample = w;
    const e: PEvent = { id: `${s.id}:${s.tag}:${s.seq++}`, o: s.id, r: "worker", k: "p", x: wrapCoord(s.x), z: wrapCoord(s.z), s: sessionSeconds(w, s.epochMs, s.offset) };
    s.queue.push(e);
    if (s.queue.length > 400) s.queue.splice(0, s.queue.length - 400);
  }
  // AN ANSWER, A MOMENT INTO A STOP (its words: the header)
  if (s.answerAt && now >= s.answerAt) {
    s.answerAt = 0;
    answer(s, sessionSeconds(w, s.epochMs, s.offset));
  }
  const ws = s.ws;
  if (ws && ws.readyState === WebSocket.OPEN) flush(s, ws);
}

/** It answers the nearest living bot near (none near: no one asked, nothing said): a seed head where it stands, at its
 *  time `sMe`, with the word, into this browser's storage and the wall's log here — never to the server. */
function answer(s: Session, sMe: number): void {
  const wall = Date.now();
  let to: string | null = null;
  let best = Infinity;
  for (const [o, b] of s.near) {
    if (wall - b.at > NEAR_LIVING_MS) continue;
    const d = wrapDist(s.x, s.z, b.x, b.z);
    if (d < best) {
      best = d;
      to = o;
    }
  }
  if (!to) return;
  // (RoleField's emit: role "tree", so the fold, the vegetation and the sound do not count it as presence)
  // (stamped with when it was made, PEvent.w — the wall ages a head from then: Dandelions.tsx)
  const e: PEvent = { id: `${s.id}:${s.tag}:${s.seq++}`, o: s.id, r: "tree", k: "s", x: wrapCoord(s.x), z: wrapCoord(s.z), s: sMe, w: Math.round(gone(s) * 100) / 100, to, seed: Math.floor(sMe) };
  // (only into the world this browser is in: a wall on another world's epoch takes none)
  if (currentEpochKey() !== String(s.epochMs)) return;
  saveMerged([e], s.epochMs);
  s.log?.add(e);
  s.answered++;
}

function flush(s: Session, ws: WebSocket): void {
  if (!s.queue.length) return;
  const events = s.queue.splice(0);
  ws.send(JSON.stringify({ t: "people", events }));
  s.sent += events.length;
}

/** THE WALKER: what a visitor's thumb does — a few seconds of walking, a few of standing, turning as it goes. */
function walk(s: Session, now: number): void {
  const dt = Math.min(1, (now - s.lastMove) / 1000);
  s.lastMove = now;
  if (now >= s.phaseUntil) {
    s.walking = !s.walking;
    if (s.walking) {
      s.heading += (Math.random() - 0.5) * Math.PI * 1.2;
      s.speed = 1.2 + Math.random() * 1.8;
      s.phaseUntil = now + 2000 + Math.random() * 4000;
      s.answerAt = 0;
    } else {
      s.phaseUntil = now + 2500 + Math.random() * 6000;
      // (stopped: it answers in a moment — the stop is longer than the wait)
      s.answerAt = now + ANSWER_AFTER_MS + Math.random() * ANSWER_SPREAD_MS;
    }
  }
  if (!s.walking) return;
  s.heading += (Math.random() - 0.5) * 0.6 * dt;
  s.x = wrapCoord(s.x + Math.sin(s.heading) * s.speed * dt);
  s.z = wrapCoord(s.z + Math.cos(s.heading) * s.speed * dt);
}

// (a readout and the button's own call, for a check without the knobs — as __pointLod: nothing else reads it)
if (typeof window !== "undefined") (window as unknown as { __standIn?: unknown }).__standIn = { start: startStandIn, left: standInLeft, id: standInId, status: standInStatus };
