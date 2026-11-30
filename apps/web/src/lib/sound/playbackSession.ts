import { isCoarsePointer } from "@/lib/parliament/tilt";

/**
 * THE PIECE PLAYS THROUGH THE SILENT SWITCH (the artist, 2026-12-01, on her phone: "사일런트 모드에서 소리 안 나기
 * 시작"). On an iPhone, Web Audio alone is an "ambient" sound: the ringer switch set to silent mutes it. A page that
 * plays media is in the "playback" category instead, as a music or video app is, and is heard with the switch on silent.
 * Nothing in the personal view asked for that: it has no media element, only AudioContexts (the engine's and the
 * NoiseCraft patch's, whose stream the engine takes in).
 *
 * `claimPlayback()` is called from every gesture that (re)starts the sound:
 *   - where the Audio Session API exists (Safari 17+ on iOS and macOS), `navigator.audioSession.type = "playback"` —
 *     on the page and on the NoiseCraft iframe's (same origin), whichever document holds its own session — and the
 *     iframe's AudioContext resumed, as a context made without a tap stays suspended on an iPhone;
 *   - on an older iPhone without it, a silent looping <audio playsinline> started in that same gesture puts the page in
 *     the playback category (paused while the page is hidden, so a locked phone is not kept playing by it).
 * Anywhere else (Chrome, Android, a desktop) only the wake-up applies. A second call is cheap.
 */

type SessionNavigator = Navigator & { audioSession?: { type: string } };

let fallback: HTMLAudioElement | null = null;

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function setPlayback(nav: SessionNavigator | undefined): boolean {
  const s = nav?.audioSession;
  if (!s) return false;
  try {
    if (s.type !== "playback") s.type = "playback";
    return true;
  } catch {
    return false;
  }
}

/** A short silent WAV (8 kHz, 16-bit mono, 0.5 s) as a blob URL: the fallback element's source. */
function silentWav(): string {
  const n = 4000;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 16000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

/** Call from the user gesture that starts the sound (see above). */
export function claimPlayback(): void {
  if (typeof window === "undefined") return;
  const top = setPlayback(navigator as SessionNavigator);
  // (the NoiseCraft patch plays in its own iframe's AudioContext — same origin, so its document is reachable)
  for (const f of Array.from(document.querySelectorAll("iframe"))) {
    try {
      const w = f.contentWindow as (Window & { noiseCraftAudioContext?: AudioContext }) | null;
      setPlayback(w?.navigator as SessionNavigator | undefined);
      // …and its context woken in this gesture: one made again without a tap (the patch's iframe loads anew with a new
      // life) stays suspended on an iPhone, and the patch would be silent until the page is opened again
      const nc = w?.noiseCraftAudioContext;
      if (nc && nc.state !== "running" && nc.state !== "closed") void nc.resume().catch(() => {});
    } catch {
      /* another origin: not ours */
    }
  }
  if (top || !isIOS()) return;
  if (!fallback) {
    const a = document.createElement("audio");
    a.setAttribute("playsinline", "");
    a.setAttribute("aria-hidden", "true");
    a.loop = true;
    a.preload = "auto";
    a.src = silentWav();
    fallback = a;
    document.addEventListener("visibilitychange", () => {
      if (!fallback) return;
      if (document.hidden) fallback.pause();
      else void fallback.play().catch(() => {});
    });
  }
  if (fallback.paused) void fallback.play().catch(() => {});
}

/**
 * WHERE THE NOISECRAFT PATCH PLAYS INSIDE THE ENGINE'S OWN CONTEXT (NoiseCraftHost offers it, audioview.js sharedCtx).
 * On a phone the patch's stream between two contexts crackled (the artist, 2026-12-01). On a laptop's Chrome one
 * context with the patch's AudioWorkletNode renders the engine's whole graph on that worklet thread, beside the patch's
 * JavaScript DSP — and the laptop began to stutter when the future left ("원래 랩탑에서는 미래가 사라질 때 버퍼링 있었던
 * 적 한 번도 없었는데 갑자기 생겼네?"). Her decision, the laptop being the show's machine from 12/03: "랩탑은 … 안전하게
 * 예전으로 되돌리고 폰은 다르게 적용되게". So one context on a touch device only (isCoarsePointer, the same test as the
 * phone's frame ceiling), and everywhere else two, exactly as before (the engine at the device's own rate). Decided
 * once, the first time it is asked (the engine's context is made by it), so a context never changes within a page.
 * `?ncshare=1` / `?ncshare=0` forces either, for comparing.
 */
let shareDecided: boolean | null = null;
export function shareNoiseCraftContext(): boolean {
  if (shareDecided !== null) return shareDecided;
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search).get("ncshare");
  shareDecided = q === "1" ? true : q === "0" ? false : isCoarsePointer();
  return shareDecided;
}
