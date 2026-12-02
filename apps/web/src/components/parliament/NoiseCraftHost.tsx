"use client";
/**
 * NoiseCraftHost — the player tab's NoiseCraft instrument (sound wiring; docs/sound-logic.md §8b, v4 A2).
 *
 * The artist's patch (nc_noise_patch) in a hidden iframe, playing through its own output: a static machine that
 * receives the engine's MUSIC CLOCK and, every bar, the harmonic sequences of the bar's plan (noisecraftDriver.ts).
 * It plays while the session is LIVE and the headset is on (not muted); the Web Audio engine keeps the motif, the
 * others, the vegetation and the rooms, on the grid whose phase the patch's clock carries (setGridAnchor). A few of
 * the patch's knobs follow the interaction (v4 A5a, noisecraftKnobs.ts) — here only, never on the bench.
 */

import { useEffect, useRef } from "react";
import { NoiseCraftDriver } from "@/lib/sound/noisecraftDriver";
import { PULSES_PER_BAR, PULSES_PER_STEP } from "@/lib/sound/noisecraftMap";
import { DEFAULT_PATCH, loadPatchChoice } from "@/lib/sound/patchChoice";
import { shareNoiseCraftContext } from "@/lib/sound/playbackSession";
import type { SoundSetup } from "./useSound";
import { diagOn, diagShared } from "./diag";

/** The default patch; the bench's choice (patchChoice.ts) overrides it. */
export const NC_PATCH = DEFAULT_PATCH;

export default function NoiseCraftHost({ sound, live }: { sound: SoundSetup; live: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const { engine } = sound;
  const liveRef = useRef(live);
  const mutedRef = useRef(sound.muted);
  useEffect(() => {
    liveRef.current = live;
    mutedRef.current = sound.muted;
  }, [live, sound.muted]);

  useEffect(() => {
    if (!host.current) return;
    const driver = new NoiseCraftDriver({
      planFor: (bar) => engine.planFor(bar),
      running: () => engine.running && (liveRef.current || engine.inAfterlife) && !mutedRef.current,
      barSec: () => engine.musicBarSec(),
      onBar: (bar, wallMs) => engine.setGridAnchor(bar, wallMs),
      knobSources: () => engine.knobSources(),
      knobDepth: () => engine.currentParams.ncMapDepth,
    });
    // the patch plays into the engine (building dullness by ncDull, master, the lifespan's dulling) — inside the
    // engine's own context when it can: offered to the iframe here (audioview.js sharedCtx; 2026-12-01: one context,
    // no MediaStream between two — the phone's crackle)
    // (iOS only — playbackSession.ts shareNoiseCraftContext says why)
    const offer = () => engine.audioContext;
    if (shareNoiseCraftContext()) (window as unknown as { __ncHostContext?: () => AudioContext | null }).__ncHostContext = offer;
    driver.bridge.onStream = (s) => engine.attachNoiseCraft(s);
    driver.mount(host.current, loadPatchChoice(), false, true);
    const id = setInterval(() => {
      const s = driver.status;
      const clock = s.clocked ? `${(s.pulseHz / PULSES_PER_STEP).toFixed(1)} steps/s · bar ${s.pulseHz > 0 ? (PULSES_PER_BAR / s.pulseHz).toFixed(2) : "–"} s (sent ${s.barSecSent.toFixed(2)})` : "no ClockOut: wall-clock bars";
      engine.ncStatus = `nc ${s.audio} (${s.patch.replace(/\.ncft$/, "")}) · ${clock} · bar ${s.bar} · ${s.mode}${s.knobs ? ` · 노브 ${s.knobs}` : ""}`;
      if (diagOn()) diagShared.ncDriver = { pulseHz: s.pulseHz, barSecSent: s.barSecSent, audio: String(s.audio), clocked: s.clocked };
    }, 500);
    return () => {
      clearInterval(id);
      engine.ncStatus = "";
      driver.bridge.onStream = undefined;
      engine.attachNoiseCraft(null);
      const w = window as unknown as { __ncHostContext?: () => AudioContext | null };
      if (w.__ncHostContext === offer) delete w.__ncHostContext;
      driver.dispose();
    };
  }, [engine]);

  return <div ref={host} />;
}
