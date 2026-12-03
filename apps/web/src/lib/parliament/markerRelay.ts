/**
 * markerRelay.ts — A VISITOR'S PLACE ON ITS WAY TO THE WALLS IN A FRACTION OF A SECOND (the artist, 2026-12-02, at the
 * show: "전처럼 자주 보내도록 고쳐. 릴레이 연결 안 되어있어?" → "중계 당장 받아와"). The redesign's personal view
 * reached the walls only through the bot server's record, one sample a second, and a wall dropped a light column when
 * it heard nothing for a few seconds. Before the redesign a marker relay carried each phone's place 8 times a second
 * (relay/marker on feature/sync-server, the Cloudflare worker anthropocene-marker-relay, still live). This brings it
 * back, small: the phone sends a line while it walks (every RELAY_SEND_MS, standing still every KEEP_SENDING_MS), the
 * walls listening in the same room hear it at once. Nothing here enters the world's record — the samples go on through
 * the bot server as before — so what is built is unchanged; the relay only keeps the wall's marker where the person is.
 *
 * Room: "dev-redesign" (the relay's rooms are rehearsal | exhibition | dev-… | test-…; the old show's rooms are left
 * alone). A line carries its epoch, and a wall takes only its own world's. Off: `?relay=0`, or the relay unreachable
 * (the walls then go on with the samples, as before).
 */

import { watchExhibition } from "@/components/parliament/useBotServer";

const RELAY = "wss://anthropocene-marker-relay.anthropocene-hesse.workers.dev";
const ROOM = "dev-redesign";
/** Walking: a line this often. Standing still: KEEP_SENDING_MS, so the wall knows they are still there. */
const RELAY_SEND_MS = 125;
const KEEP_SENDING_MS = 1000;
const MOVED = 0.01;
/** Not sent while this much waits in the socket: a place that arrives late is of no use. */
const MAX_BUFFERED = 1024;
const RETRY_MS = [1000, 2000, 5000];
const VISITOR_ID = /^v_[a-z0-9]{1,12}$/;

export function relayOn(): boolean {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("relay") !== "0";
  } catch {
    return true;
  }
}

/**
 * WHETHER THIS PAGE MAY SEND (2026-12-02). A preview and a ?watch=1 page join the exhibition's world to look only
 * (useBotServer READ_ONLY_PREVIEW / watchExhibition) and have its epoch, so the walls took what they sent here: the
 * relay as first brought back (b3fdc1e, bce8b89) let a test page put a light column and seed heads on the show's wall.
 * They may listen; they never send.
 */
function relaySends(): boolean {
  return relayOn() && !watchExhibition();
}

/** A socket still opening after this is given up for a new one. */
const OPEN_WITHIN_MS = 4000;
/** The relay answers "ping" with "pong" by itself: asked this often, and a link whose answer is this late is dead. */
const PING_MS = 4000;
const PONG_WITHIN_MS = 5000;

interface Link {
  sock: () => WebSocket | null;
  /** Open, and the relay has answered on it. */
  ready: () => boolean;
  /** Wanted now: whatever the wait before the next try, try (at most once a second). */
  ensure: () => void;
}

/**
 * A LINK THAT KNOWS WHETHER IT IS THERE (the artist, 2026-12-02: "가끔씩 마커가 안 뜨고 … 마커릴레이 연결됐는지 확인하고").
 * A phone's socket can say OPEN minutes after its network went (Wi-Fi ↔ mobile), or hang while opening: nothing reached
 * the walls and nothing was retried. Asked every few seconds; no answer, and it is made again.
 */
function open(as: "phone" | "wall", onLine?: (text: string) => void): Link {
  let ws: WebSocket | null = null;
  let tries = 0;
  let retry = 0;
  let triedAt = 0;
  let pingAt = 0;
  let pongAt = 0;
  let lookedAt = performance.now();
  const later = () => {
    window.clearTimeout(retry);
    retry = window.setTimeout(connect, RETRY_MS[Math.min(RETRY_MS.length - 1, tries++)]);
  };
  const drop = () => {
    const s = ws;
    ws = null;
    if (!s) return;
    s.onopen = s.onmessage = s.onclose = s.onerror = null;
    try {
      s.close();
    } catch {
      /* closing */
    }
  };
  const ping = (s: WebSocket) => {
    pingAt = performance.now();
    try {
      s.send("ping");
    } catch {
      /* its close comes */
    }
  };
  function connect() {
    window.clearTimeout(retry);
    drop();
    triedAt = performance.now();
    pingAt = pongAt = 0;
    try {
      const s = new WebSocket(`${RELAY}/${ROOM}?as=${as}`);
      ws = s;
      s.onopen = () => ping(s);
      s.onmessage = (m) => {
        if (typeof m.data !== "string") return;
        if (m.data === "pong") {
          pongAt = performance.now();
          tries = 0;
          return;
        }
        onLine?.(m.data);
      };
      s.onclose = () => {
        if (ws === s) ws = null;
        later();
      };
      s.onerror = () => {
        try {
          s.close();
        } catch {
          /* closing */
        }
      };
    } catch {
      later();
    }
  }
  const look = () => {
    const now = performance.now();
    const hung = now - lookedAt > 3000;
    lookedAt = now;
    if (!ws) return;
    if (ws.readyState === WebSocket.CONNECTING) {
      if (!hung && now - triedAt > OPEN_WITHIN_MS) connect();
    } else if (ws.readyState === WebSocket.OPEN) {
      const waiting = pingAt > pongAt;
      // (the page itself hung: an answer may be lying unread — asked again before it is judged)
      if (hung) ping(ws);
      else if (waiting && now - pingAt > PONG_WITHIN_MS) connect();
      else if (!waiting && now - pingAt > PING_MS) ping(ws);
    }
  };
  const ensure = () => {
    if (!ws && performance.now() - triedAt > 1000) connect();
  };
  connect();
  window.setInterval(look, 1000);
  window.addEventListener("online", ensure);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) ensure();
  });
  return { sock: () => ws, ready: () => !!ws && ws.readyState === WebSocket.OPEN && pongAt > 0, ensure };
}

// ── the phone ──
let phone: Link | null = null;
let lastSent = 0;
let lastX = NaN;
let lastZ = NaN;
/** Before the life (the personal view, from the notices on): the link made, or made again, until it answers. */
export function relayEnsure(): void {
  if (!phone) {
    if (!relaySends()) return;
    phone = open("phone");
  }
  if (!phone.ready()) phone.ensure();
}
/** The relay has answered this phone (or is switched off: nothing to wait for). */
export function relayReady(): boolean {
  return !relaySends() || (!!phone && phone.ready());
}

/** Seed heads waiting for an open socket (a few at most; sent on the next tick). */
const seedQueue: string[] = [];
const EVENT_ID = /^v_[a-z0-9]{1,12}:[a-z0-9]{1,12}:\d{1,12}$/;

function flushSeeds(w: WebSocket): void {
  while (seedQueue.length && w.readyState === WebSocket.OPEN && w.bufferedAmount <= MAX_BUFFERED) {
    try {
      w.send(seedQueue.shift()!);
    } catch {
      return;
    }
  }
}

/**
 * AN ANSWER'S SEED HEAD TO THE WALLS (the artist, 2026-12-02, at the show: "홀씨 안 터지잖아!!!!!!!!"). A seed head
 * stays in the answering browser's own log — the bot server keeps no words — so a wall on another machine never saw
 * one. Before the redesign the relay carried them; now it does again: the walls add it to their log and Dandelions
 * bursts it.
 */
export function relaySeed(e: { id: string; o: string; r: string; x: number; z: number; s: number; w?: number; to?: string; seed?: number }, epochMs: number): void {
  if (!EVENT_ID.test(e.id) || !VISITOR_ID.test(e.o) || !(epochMs > 0)) return;
  if (!phone) {
    if (!relaySends()) return;
    phone = open("phone");
  }
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const line = (to: string | undefined) => JSON.stringify({ t: "s", id: e.id, o: e.o, r: e.r, x: r2(e.x), z: r2(e.z), s: Math.round(e.s * 100) / 100, ...(e.w !== undefined ? { w: e.w } : {}), ...(to ? { to } : {}), ...(e.seed !== undefined ? { seed: e.seed } : {}), e: epochMs });
  let text = line(e.to);
  if (text.length > 200) text = line(undefined);
  if (text.length > 200) return;
  seedQueue.push(text);
  if (seedQueue.length > 8) seedQueue.shift();
  const w = phone.sock();
  if (w) flushSeeds(w);
}

/** Called from the personal view's tick: where I stand now (`s` my session seconds, `epochMs` my world). */
export function relaySend(o: string, x: number, z: number, s: number, epochMs: number): void {
  if (!VISITOR_ID.test(o) || !(epochMs > 0) || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(s)) return;
  if (!phone) {
    if (!relaySends()) return;
    phone = open("phone");
  }
  const now = performance.now();
  const moved = !(Math.abs(x - lastX) < MOVED && Math.abs(z - lastZ) < MOVED);
  if (now - lastSent < (moved ? RELAY_SEND_MS : KEEP_SENDING_MS)) return;
  const w = phone.sock();
  if (!w || w.readyState !== WebSocket.OPEN || w.bufferedAmount > MAX_BUFFERED) return;
  if (seedQueue.length) flushSeeds(w);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  try {
    w.send(JSON.stringify({ o, x: r2(x), z: r2(z), s: Math.round(s * 10) / 10, e: epochMs, t: Date.now() }));
    lastSent = now;
    lastX = x;
    lastZ = z;
  } catch {
    /* closing: the next tick tries again */
  }
}

// ── the wall ──
export interface HeardPlace {
  x: number;
  z: number;
  s: number;
  e: number;
  /** performance.now() when heard. */
  at: number;
}
/** The places heard from the relay, by visitor (the wall's Markers read it). */
export const heardPlaces = new Map<string, HeardPlace>();
let wall: Link | null = null;

/** A seed head heard from the relay, as the wall's log takes it. */
export interface HeardSeed {
  id: string;
  o: string;
  r: string;
  k: "s";
  x: number;
  z: number;
  s: number;
  w?: number;
  to?: string;
  seed?: number;
  /** Its world's epoch. */
  e: number;
}
let onSeed: ((e: HeardSeed) => void) | null = null;
/** The wall's log takes the seed heads heard (one listener; null to stop). */
export function relayOnSeed(fn: ((e: HeardSeed) => void) | null): void {
  onSeed = fn;
}

function heardSeed(d: Record<string, unknown>): void {
  const { id, o, r, x, z, s, w, to, seed, e } = d;
  if (typeof id !== "string" || !EVENT_ID.test(id) || typeof o !== "string" || !VISITOR_ID.test(o) || !id.startsWith(`${o}:`)) return;
  if (typeof x !== "number" || typeof z !== "number" || typeof s !== "number" || typeof e !== "number") return;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(s)) return;
  onSeed?.({
    id,
    o,
    r: typeof r === "string" ? r : "tree",
    k: "s",
    x,
    z,
    s,
    ...(typeof w === "number" && Number.isFinite(w) ? { w } : {}),
    ...(typeof to === "string" && to.length <= 40 ? { to } : {}),
    ...(typeof seed === "number" && Number.isFinite(seed) ? { seed } : {}),
    e,
  });
}

/**
 * "A GROUP OF KNOBS HAS A NEW SAVE" (the artist, 2026-12-03: "글로벌 사운드 조절할 수 있도록 … 그 값을 전시에서도 쓰게
 * 하고"): a name only, no values — the walls that use the group ask the presets server for it, once (GlobalSound.tsx).
 * Sent by the page that saved, after the server has the save; a wall that misses it has it at its next opening.
 */
const KNOBS = /^[a-z-]{1,24}$/;
export function relayKnobs(group: string): void {
  if (!relaySends() || !KNOBS.test(group)) return;
  const link = (phone ??= open("phone"));
  let tries = 0;
  const go = () => {
    const w = link.sock();
    if (w && link.ready()) {
      try {
        w.send(JSON.stringify({ t: "k", g: group }));
        return;
      } catch {
        /* closing: tried again */
      }
    }
    if (tries++ < 40) window.setTimeout(go, 500);
  };
  go();
}
let onKnobs: ((group: string) => void) | null = null;
/** Told of the groups with a new save (one listener; null to stop). */
export function relayOnKnobs(fn: ((group: string) => void) | null): void {
  onKnobs = fn;
}

/** Start listening (once per page; a second call does nothing). */
export function relayListen(): void {
  if (wall || !relayOn()) return;
  wall = open("wall", (text) => {
    if (text.length > 200) return;
    let d: { t?: unknown; g?: unknown; o?: unknown; x?: unknown; z?: unknown; s?: unknown; e?: unknown };
    try {
      d = JSON.parse(text);
    } catch {
      return;
    }
    if (d && d.t === "k") {
      if (typeof d.g === "string" && KNOBS.test(d.g)) onKnobs?.(d.g);
      return;
    }
    if (d && d.t === "s") {
      heardSeed(d as Record<string, unknown>);
      return;
    }
    const { o, x, z, s, e } = d;
    if (typeof o !== "string" || !VISITOR_ID.test(o) || typeof x !== "number" || typeof z !== "number" || typeof s !== "number" || typeof e !== "number") return;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(s)) return;
    heardPlaces.set(o, { x, z, s, e, at: performance.now() });
    if (heardPlaces.size > 128) {
      // (the oldest go first)
      let oldest: string | null = null;
      let at = Infinity;
      for (const [k, v] of heardPlaces) if (v.at < at) (at = v.at), (oldest = k);
      if (oldest) heardPlaces.delete(oldest);
    }
  });
}
