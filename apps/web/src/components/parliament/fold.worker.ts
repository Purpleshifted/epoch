/// <reference lib="webworker" />
/**
 * THE PERSONAL VIEW'S GROUND, FOLDED BESIDE THE PAGE (useWorld.ts useFoldWorker; the artist, 2026-12-01, on her phone:
 * "갑자기 뚜두두두둑 버퍼링 걸리면서 소리/비주얼 둘 다 밀릴 때가 있어. 뭔가 쌓이나?"). The same FoldState the page
 * folded on its own thread (lib/parliament/foldState.ts — the same rules, the same snapshot), here: in the shared
 * world the visitors and bots live at different times of the block, so the settled frontier stays far behind and every
 * snapshot replays a tail of thousands of samples near the walker — measured as a visitor on production (phone size,
 * 2026-12-01): 10 ms a fold at the start of a life, 46 ms on average and 55 ms at most after four minutes (an M2), the
 * frame and the sound's timing stalled with it every second or two. Here it costs the page nothing.
 *
 * In:  init {cfg, opts} · add {events} · drop {cut} · clear · snap {id, key, sView, region?, opts?}
 * Out: snap {id, key, snap, stats, ms}
 */

import { FoldState, type FoldStateOptions, type SnapshotOptions } from "@/lib/parliament/foldState";
import type { Region } from "@/lib/parliament/fold";
import type { FoldConfig, PEvent } from "@/lib/parliament/types";

export type FoldWorkerIn =
  | { t: "init"; cfg: FoldConfig; opts?: FoldStateOptions }
  | { t: "add"; events: PEvent[] }
  | { t: "drop"; cut: number }
  | { t: "clear" }
  | { t: "snap"; id: number; key: string; sView: number; region?: Region; opts?: SnapshotOptions };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let state: FoldState | null = null;

scope.onmessage = (e: MessageEvent<FoldWorkerIn>) => {
  const m = e.data;
  if (m.t === "init") state = new FoldState(m.cfg, m.opts);
  else if (!state) return;
  else if (m.t === "add") for (const ev of m.events) state.add(ev);
  else if (m.t === "drop") state.dropBefore(m.cut);
  else if (m.t === "clear") state.clear();
  else if (m.t === "snap") {
    const t0 = performance.now();
    const snap = state.snapshot(m.sView, m.region, m.opts);
    scope.postMessage({ t: "snap", id: m.id, key: m.key, snap, stats: { ...state.stats }, ms: performance.now() - t0 });
  }
};
