/// <reference lib="webworker" />
/**
 * THE FUTURE'S READING, BESIDE THE PAGE (FutureResidue.tsx; 2026-12-02, the show's day — the artist's laptop and phone
 * stalled "when the future comes / leaves"). Every reading of the scan's residue asked the density field what is left
 * of the future near the walker (futurePresence) on the page's own thread: measured as a visitor on production at
 * laptop size, a 65–110 ms task every 7.5 s (her 미래를 다시 읽는 간격), growing with the world to 170–414 ms after three
 * minutes. The same field, the same question, here: the page feeds it the log and asks; the answer's arrays come back
 * transferred (no copy).
 *
 * In:  init {cfg} · add {events} · read {id, me, kMe, readLatest, at, pcfg, box}
 * Out: read {id, K, r, mine, ms}
 */

import { DensityField, type DensityConfig } from "@/lib/parliament/density";
import { futurePresence, type PresenceConfig } from "@/lib/parliament/futurePresence";
import type { BoxConfig } from "@/lib/parliament/seeds";
import type { PEvent } from "@/lib/parliament/types";

export type PresenceWorkerIn =
  | { t: "init"; cfg: DensityConfig }
  | { t: "add"; events: PEvent[] }
  | { t: "read"; id: number; me: string; kMe: number; readLatest: boolean; at: { x: number; z: number }; pcfg: PresenceConfig; box: BoxConfig };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let field: DensityField | null = null;

scope.onmessage = (e: MessageEvent<PresenceWorkerIn>) => {
  const m = e.data;
  if (m.t === "init") field = new DensityField(m.cfg);
  else if (!field) return;
  else if (m.t === "add") for (const ev of m.events) field.add(ev);
  else if (m.t === "read") {
    const t0 = performance.now();
    // (the latest slot the future reached, as FutureResidue's own reading took it — cfg.readLatest)
    let K = m.kMe;
    if (m.readLatest) {
      let kk = -Infinity;
      for (const sd of field.seeds()) if (sd.levels) for (const [k, lv] of sd.levels) if (lv >= 1 && k > kk && k <= K) kk = k;
      if (kk !== -Infinity) K = kk;
    }
    const r = futurePresence(field, m.me, K, m.kMe, m.at, m.pcfg, m.box);
    // (the cells the visitor's life built in: FutureResidue's `mine`, as numeric keys)
    const mineList: number[] = [];
    for (const c of field.cellsOf(m.me)) if (c.level >= 1) mineList.push((c.cx + 32768) * 65536 + (c.cz + 32768));
    const mine = Float64Array.from(mineList);
    const buffers = new Set<ArrayBuffer>([mine.buffer]);
    for (const v of Object.values(r)) if (ArrayBuffer.isView(v) && v.buffer instanceof ArrayBuffer) buffers.add(v.buffer);
    scope.postMessage({ t: "read", id: m.id, K, r, mine, ms: performance.now() - t0 }, [...buffers]);
  }
};
