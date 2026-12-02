/**
 * REMOTE DIAGNOSTICS FROM A VISITOR'S OWN PHONE (?diag=1 only — the artist, 2026-12-02, the show's day: "음 그래도
 * 멈추는 거 발생하는데, 내 폰 인식해서 뭐가 문제인지 알아볼 수 있나?"). Her iPhone stalls where no test browser does, so
 * the phone itself reports, every 10 s, to /api/diag (one log line a batch, read in Vercel's runtime logs by "[diag]"):
 *
 *   per second   the frames' p50 / p95 / max (ms), the longest gap, how many frames
 *   stalls       every frame gap over 150 ms, when, and the spans of the 5 s before it
 *   spans        markSpan's (fold, fold-worker, residue, lidar, …) over the batch: count, sum, max
 *   noisecraft   messages to and from the patch by type (count, bytes out), its path (one context / stream), its
 *                context's state
 *   audio        the engine's context: state, latencies, rate, its clock against the wall (drift; seconds that
 *                advanced under 0.9 s), bars missed and bars scheduled late, the patch's clock against the bar sent
 *   future       the residue on or off, its points, arrivals and leavings
 *   page         visibility changes, WebGL contexts lost and restored
 *   device       (first batch) UA, pixel ratio, screen, the phone decisions (phoneLite, ncshare), the canvas's real size
 *                and the frame ceiling in force
 *
 * Without ?diag=1 nothing of this runs: the taps it sets stay null. A small tag on the screen says "diag · <id>".
 */

import { setSpanTap } from "./usePerfMeter";
import { setNcTap } from "@/lib/sound/NoiseCraftBridge";
import { shareNoiseCraftContext } from "@/lib/sound/playbackSession";
import { futureInk, phoneLite } from "./futureLayer";

let on: boolean | null = null;
/** Whether this page reports (?diag=1), decided once. */
export function diagOn(): boolean {
  if (on !== null) return on;
  on = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("diag") === "1";
  return on;
}

/** What other parts of the page hand the diagnostics (set only while it runs). */
export const diagShared: {
  frame: { maxDpr: number; maxFps: number } | null;
  ncDriver: { pulseHz: number; barSecSent: number; audio: string; clocked: boolean } | null;
} = { frame: null, ncDriver: null };

const MAX_BYTES = 20_000;
const STALL_MS = 150;
const SPAN_KEEP_MS = 5000;

type Engine = {
  audioContext: AudioContext | null;
  missedBars: number;
  lateBars: number;
  recoveries: number;
  recoverLog: string[];
  needsTap: boolean;
  ncPath: string;
};

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Starts reporting; returns the stop. */
export function startDiag(): () => void {
  if (!diagOn() || typeof window === "undefined") return () => {};
  const id = Math.random().toString(36).slice(2, 8);
  const t0 = performance.now();
  const sinceS = (t: number) => r1((t - t0) / 1000);
  let seq = 0;

  // ── the tag ──
  const tag = document.createElement("div");
  tag.textContent = `diag · ${id}`;
  tag.style.cssText = "position:fixed;right:6px;top:6px;z-index:2147483646;font:10px ui-monospace,Menlo,monospace;color:#9f9;background:rgba(0,0,0,.55);padding:2px 5px;border-radius:3px;pointer-events:none";
  document.body.appendChild(tag);

  // ── spans (and the last 5 s kept for a stall) ──
  const recent: { at: number; name: string; ms: number }[] = [];
  let spanAgg = new Map<string, [number, number, number]>();
  setSpanTap((name, ms) => {
    const at = performance.now();
    recent.push({ at, name, ms });
    if (recent.length > 4000) recent.splice(0, 1000);
    const a = spanAgg.get(name) ?? [0, 0, 0];
    a[0]++;
    a[1] += ms;
    if (ms > a[2]) a[2] = ms;
    spanAgg.set(name, a);
  });
  const spansBefore = (at: number) => {
    const out: Record<string, [number, number, number]> = {};
    for (const s of recent) {
      if (s.at < at - SPAN_KEEP_MS || s.at > at) continue;
      const a = (out[s.name] ??= [0, 0, 0]);
      a[0]++;
      a[1] = r1(a[1] + s.ms);
      a[2] = Math.max(a[2], r1(s.ms));
    }
    return out;
  };

  // ── NoiseCraft's messages ──
  let ncOut = new Map<string, [number, number]>();
  let ncIn = new Map<string, number>();
  setNcTap((dir, type, message) => {
    if (dir === "out") {
      const a = ncOut.get(type) ?? [0, 0];
      a[0]++;
      try {
        a[1] += message ? JSON.stringify(message).length : 0;
      } catch {
        /* not measurable */
      }
      ncOut.set(type, a);
    } else ncIn.set(type, (ncIn.get(type) ?? 0) + 1);
  });

  // ── frames ──
  let frames: number[] = [];
  const perSec: number[][] = [];
  const stalls: { t: number; ms: number; spans: Record<string, [number, number, number]> }[] = [];
  let last = 0;
  let raf = 0;
  const loop = (ts: number) => {
    raf = requestAnimationFrame(loop);
    if (last) {
      const d = ts - last;
      frames.push(d);
      if (d > STALL_MS && document.visibilityState === "visible" && stalls.length < 12) stalls.push({ t: sinceS(ts), ms: Math.round(d), spans: spansBefore(ts) });
    }
    last = ts;
  };
  raf = requestAnimationFrame(loop);

  // ── events ──
  const events: [number, string][] = [];
  const ev = (what: string) => {
    if (events.length < 60) events.push([sinceS(performance.now()), what]);
  };
  const onVis = () => {
    ev(`page ${document.visibilityState}`);
    last = 0; // (a hidden page's gap is no stall)
  };
  document.addEventListener("visibilitychange", onVis);
  const glWatched = new WeakSet<HTMLCanvasElement>();
  const watchGl = () => {
    for (const c of Array.from(document.querySelectorAll("canvas"))) {
      if (glWatched.has(c)) continue;
      glWatched.add(c);
      c.addEventListener("webglcontextlost", () => ev(`webgl lost ${c.width}x${c.height}`));
      c.addEventListener("webglcontextrestored", () => ev(`webgl restored ${c.width}x${c.height}`));
    }
  };

  // ── audio and the future, once a second ──
  let audioPrev: { a: number; w: number } | null = null;
  let drift = 0;
  const slowAudio: [number, number][] = [];
  let barsPrev: { m: number; l: number; r: number } | null = null;
  let futPrev: { present: boolean | null; meet: string | null; on: boolean | null } = { present: null, meet: null, on: null };
  const second = () => {
    const now = performance.now();
    // frames of the last second
    if (frames.length) {
      const s = frames.slice().sort((a, b) => a - b);
      const q = (f: number) => r1(s[Math.min(s.length - 1, Math.floor(s.length * f))]);
      perSec.push([sinceS(now), q(0.5), q(0.95), r1(s[s.length - 1]), s.length]);
    } else perSec.push([sinceS(now), 0, 0, 0, 0]);
    frames = [];
    // the engine's clock against the wall
    const e = (window as unknown as { __soundEngine?: Engine | null }).__soundEngine;
    const ctx = e?.audioContext;
    if (ctx && ctx.state === "running") {
      if (audioPrev) {
        const da = ctx.currentTime - audioPrev.a, dw = (now - audioPrev.w) / 1000;
        drift += (da - dw) * 1000;
        if (dw > 0.5 && da / dw < 0.9 && slowAudio.length < 30) slowAudio.push([sinceS(now), r1(da / dw)]);
      }
      audioPrev = { a: ctx.currentTime, w: now };
    } else audioPrev = null;
    // the future's arrivals and leavings
    const res = (window as unknown as { __residue?: { present?: boolean } }).__residue;
    const meet = (window as unknown as { __residueMeet?: { kind?: string; at?: number } }).__residueMeet;
    const present = res ? !!res.present : null;
    if (present !== futPrev.present) ev(`future ${present ? "present" : "away"}`);
    const m = meet ? `${meet.kind}@${meet.at}` : null;
    if (m && m !== futPrev.meet) ev(`future ${meet?.kind}`);
    if (futureInk.active !== futPrev.on) ev(`future frame ${futureInk.active ? "on" : "off"}`);
    futPrev = { present, meet: m, on: futureInk.active };
    watchGl();
  };
  const secId = setInterval(second, 1000);

  // ── the batch ──
  const batch = (final: boolean) => {
    const e = (window as unknown as { __soundEngine?: Engine | null }).__soundEngine;
    const ctx = e?.audioContext ?? null;
    const ifr = document.querySelector("iframe") as HTMLIFrameElement | null;
    let ifrState: string | null = null;
    try {
      ifrState = (ifr?.contentWindow as (Window & { noiseCraftAudioContext?: AudioContext }) | null)?.noiseCraftAudioContext?.state ?? null;
    } catch {
      ifrState = "?";
    }
    const bars = e ? { m: e.missedBars, l: e.lateBars, r: e.recoveries } : null;
    const nc = diagShared.ncDriver;
    const res = (window as unknown as { __residue?: { points?: number } }).__residue;
    const canv = Array.from(document.querySelectorAll("canvas")).map((c) => [c.width, c.height, c.clientWidth, c.clientHeight]);
    const body: Record<string, unknown> = {
      id,
      seq: seq++,
      final,
      up: sinceS(performance.now()),
      sec: perSec.splice(0),
      stalls: stalls.splice(0),
      spans: Object.fromEntries([...spanAgg].map(([k, v]) => [k, [v[0], r1(v[1]), r1(v[2])]])),
      nc: {
        path: e?.ncPath ?? null,
        ifr: ifrState,
        out: Object.fromEntries(ncOut),
        in: Object.fromEntries(ncIn),
        clock: nc ? { hz: r1(nc.pulseHz), barSent: nc.barSecSent, audio: nc.audio, clocked: nc.clocked } : null,
      },
      audio: ctx
        ? {
            state: ctx.state,
            rate: ctx.sampleRate,
            base: r1(ctx.baseLatency * 1000),
            out: r1(((ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0) * 1000),
            drift: Math.round(drift),
            slow: slowAudio.splice(0),
            missed: bars && barsPrev ? bars.m - barsPrev.m : 0,
            late: bars && barsPrev ? bars.l - barsPrev.l : 0,
            recovered: bars && barsPrev ? bars.r - barsPrev.r : 0,
            // (each wake: why · state before → after · "tap" when it waits for one — SoundEngine.recoverOutput / wakeOnTap)
            wakes: e?.recoverLog.splice(0) ?? [],
            needsTap: e?.needsTap ?? false,
          }
        : null,
      fut: { frame: futureInk.active, pts: res?.points ?? null },
      ev: events.splice(0),
    };
    if (bars) barsPrev = bars;
    spanAgg = new Map();
    ncOut = new Map();
    ncIn = new Map();
    drift = 0;
    if (seq === 1) {
      body.dev = {
        ua: navigator.userAgent.slice(0, 160),
        dpr: window.devicePixelRatio,
        scr: [screen.width, screen.height],
        win: [window.innerWidth, window.innerHeight],
        phone: phoneLite(),
        ncshare: shareNoiseCraftContext(),
        frame: diagShared.frame,
        canvas: canv,
      };
    } else body.canvas = canv[0] ?? null;
    let text = JSON.stringify(body);
    // (too big: the stalls' spans go first, then the per-second rows; past that the batch is not sent)
    if (text.length > MAX_BYTES) {
      for (const s of body.stalls as { spans: unknown }[]) s.spans = {};
      text = JSON.stringify(body);
    }
    if (text.length > MAX_BYTES) {
      body.sec = [];
      text = JSON.stringify(body);
    }
    if (text.length > MAX_BYTES) return;
    try {
      if (final && navigator.sendBeacon) navigator.sendBeacon("/api/diag", new Blob([text], { type: "text/plain" }));
      else void fetch("/api/diag", { method: "POST", body: text, keepalive: true, headers: { "content-type": "text/plain" } }).catch(() => {});
    } catch {
      /* the next one */
    }
  };
  const batchId = setInterval(() => batch(false), 10_000);
  const onHide = () => batch(true);
  window.addEventListener("pagehide", onHide);

  return () => {
    clearInterval(secId);
    clearInterval(batchId);
    cancelAnimationFrame(raf);
    window.removeEventListener("pagehide", onHide);
    document.removeEventListener("visibilitychange", onVis);
    setSpanTap(null);
    setNcTap(null);
    tag.remove();
  };
}
