"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { folder, useControls } from "leva";
import { savable } from "./levaSave";
import { markSpan } from "./usePerfMeter";
import { useParliamentVersion } from "./version";
import {
  DEFAULT_COLLAGE,
  DEFAULT_FLOW,
  DEFAULT_FOLD,
  DEFAULT_NATURE,
  DEFAULT_SHARDS,
  EventLog,
  FoldState,
  LS_EVENTS_KEY,
  StressState,
  currentEpochKey,
  eventsWrittenHere,
  keepFromS,
  keepWindowSec,
  latestS,
  loadEvents,
  setKeepFrom,
  setKeepWindowSec,
  type CollageConfig,
  type FoldConfig,
  type FoldStateOptions,
  type FoldStateStats,
  type SnapshotOptions,
  type NatureConfig,
  type Region,
  type ShardConfig,
  type Snapshot,
  EPOCH_WRITTEN_EVENT,
} from "@/lib/parliament";
import type { ArchStyle } from "./Architecture";

/** A wider Leva panel for every parliament view: the Korean labels are long. */
export const LEVA_THEME = { sizes: { rootWidth: "460px", controlWidth: "150px" } };

/**
 * The shared event log of this tab, kept in sync with localStorage (poll + storage events).
 * When the epoch changes (clear world here or in another tab, or older code resetting the shared epoch key), the
 * world this tab holds has ended: the log is emptied and `onCleared` lets a player tab join the new epoch.
 */
export function useWorld(onCleared?: () => void, pollMs = 3000, shared = true): EventLog {
  const log = useMemo(() => new EventLog(), []);
  useEffect(() => {
    if (!shared) return; // a world of this tab only (the lab): nothing read from or written to the shared storage
    let epoch = currentEpochKey();
    const sync = () => {
      const now = currentEpochKey();
      // null → an epoch is only the first player tab creating one: there was no world to end
      if (now !== epoch && epoch !== null) {
        log.clear();
        onCleared?.();
      }
      epoch = now;
      // the history window moved on (a new player session): forget what is now too old
      const tLoad = performance.now();
      log.dropBefore(keepFromS());
      // nothing to read when the stored log is just what this tab wrote (the player tab, alone): log.ts
      if (!eventsWrittenHere()) log.addMany(loadEvents());
      markSpan("load", performance.now() - tLoad);
    };
    sync();
    const poll = setInterval(sync, pollMs);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LS_EVENTS_KEY) return;
      if (e.newValue === null) {
        log.clear();
        onCleared?.();
        epoch = currentEpochKey();
      } else sync();
    };
    window.addEventListener("storage", onStorage);
    // this tab wrote the epoch itself (log.ts EPOCH_WRITTEN_EVENT): look now, so no epoch goes by unseen
    window.addEventListener(EPOCH_WRITTEN_EVENT, sync);
    return () => {
      clearInterval(poll);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(EPOCH_WRITTEN_EVENT, sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log]);
  return log;
}

/**
 * The global views' knob for the HISTORY WINDOW (log.ts): how many minutes of events the whole browser keeps. A
 * shared setting — every player tab applies it within 30 s; this view applies it at once (the cutoff is set from the
 * latest event, and this log forgets). Short while working on something else, so little data gathers.
 */
export function useKeepWindowControl(log: EventLog, order = -2, enabled = true, hidden = false): void {
  useControls(
    "세계 (모든 창 공유)",
    {
      keepMin: {
        render: () => enabled,
        value: Math.max(1, Math.round(keepWindowSec() / 60)),
        min: 1,
        max: 120,
        step: 1,
        label: "시간 범위 — 최근 이만큼만 모음 (분)",
        onChange: (v: number, _path: string, ctx: { initial: boolean }) => {
          if (ctx.initial) return;
          setKeepWindowSec(v * 60);
          const all = log.all();
          if (all.length) {
            setKeepFrom(latestS(all));
            log.dropBefore(keepFromS());
          }
        },
      },
    },
    { order, collapsed: false, ...(hidden ? { render: () => false } : {}) },
  );
}

interface Growing {
  add(e: Parameters<EventLog["add"]>[0]): boolean;
  dropBefore(cut: number): number;
  clear(): void;
}

interface Fed<S extends Growing> {
  state: S;
  /** How many of log.all() (insertion order) the state has been given. */
  fed: number;
  drops: number;
}

/** Gives the state what arrived in the log since the last call; follows the log's forgetting (dropBefore / clear). */
function feed<S extends Growing>(log: EventLog, h: Fed<S>): void {
  if (h.drops !== log.drops) {
    h.drops = log.drops;
    if (log.droppedBefore === Infinity) h.state.clear();
    else h.state.dropBefore(log.droppedBefore);
    h.fed = 0; // the array shrank: give it everything again (ids it knows are ignored)
  }
  const all = log.all();
  for (let i = h.fed; i < all.length; i++) h.state.add(all[i]);
  h.fed = all.length;
}

/**
 * The fold of this tab's log as a state that grows with it (lib/parliament/foldState.ts): the same ground as
 * foldWorld, but a snapshot costs only what arrived since the last one. A new config = a new state (one full fold).
 */
export interface GrowingFold {
  /** `{ tail: false }`: the settled state only (foldState.ts SnapshotOptions) — cheap, seconds behind. */
  at(sView: number, region?: Region, opts?: SnapshotOptions): Snapshot;
  /** The state's bookkeeping (null before the first reading). */
  stats(): FoldStateStats | null;
}

export function useFoldState(log: EventLog, cfg: FoldConfig, opts?: FoldStateOptions): GrowingFold {
  const ref = useRef<(Fed<FoldState> & { cfg: FoldConfig }) | null>(null);
  return useMemo(
    () => ({
      at(sView: number, region?: Region, snapOpts?: SnapshotOptions) {
        let h = ref.current;
        if (!h || h.cfg !== cfg) h = ref.current = { cfg, state: new FoldState(cfg, opts), fed: 0, drops: log.drops };
        feed(log, h);
        return h.state.snapshot(sView, region, snapOpts);
      },
      stats: () => ref.current?.state.stats ?? null,
    }),
    [log, cfg, opts],
  );
}

/** A GrowingFold whose folding runs in a worker (fold.worker.ts): `at` asks for a snapshot and returns the latest one
 *  that has come back (empty before the first); `onSnapshot` hears each as it arrives. */
export interface WorkerFold extends GrowingFold {
  onSnapshot(fn: ((key: string, snap: Snapshot) => void) | null): void;
  /** The worker's last fold (ms) — for the caller's pacing, as its own pass time was. */
  lastMs(): number;
}

const EMPTY_SNAPSHOT: Snapshot = { slabs: [], paths: [] };

/**
 * THE SAME FOLD, OFF THE PAGE'S THREAD (fold.worker.ts says why: in the shared world a snapshot replays thousands of
 * samples, 10 → 55 ms on an M2 over a life, every second or two — the frame and the sound stalled with it). The log is
 * fed as useFoldState feeds it (what arrived since, the log's forgetting followed); a snapshot is asked for and the one
 * that came back is used — one fold late, a fraction of a second. Each kind of reading (`key`: a region or the whole
 * world, with the tail or settled only) has one request in flight at most. Without a worker (or if it fails) it is
 * useFoldState itself.
 */
export function useFoldWorker(log: EventLog, cfg: FoldConfig, opts?: FoldStateOptions): WorkerFold {
  const sync = useFoldState(log, cfg, opts);
  const ref = useRef<{
    worker: Worker;
    cfg: FoldConfig;
    fed: number;
    drops: number;
    seq: number;
    latest: Map<string, Snapshot>;
    pending: Set<string>;
    stats: FoldStateStats | null;
    ms: number;
  } | null>(null);
  const failed = useRef(typeof Worker === "undefined");
  const listener = useRef<((key: string, snap: Snapshot) => void) | null>(null);
  useEffect(
    () => () => {
      ref.current?.worker.terminate();
      ref.current = null;
    },
    [],
  );
  return useMemo(() => {
    const fail = () => {
      failed.current = true;
      ref.current?.worker.terminate();
      ref.current = null;
    };
    const ensure = () => {
      let h = ref.current;
      if (h && h.cfg === cfg) return h;
      h?.worker.terminate();
      const worker = new Worker(new URL("./fold.worker.ts", import.meta.url), { type: "module" });
      // (a knob of the fold moved: a new state, folded from the whole log — the ground already shown stays meanwhile)
      h = ref.current = { worker, cfg, fed: 0, drops: log.drops, seq: 0, latest: h?.latest ?? new Map(), pending: new Set(), stats: h?.stats ?? null, ms: h?.ms ?? 0 };
      const mine = h;
      worker.onmessage = (e: MessageEvent<{ t: "snap"; key: string; snap: Snapshot; stats: FoldStateStats; ms: number }>) => {
        // ("fold-apply": what taking an answer costs this thread — the snapshot read out of the message, and handed on)
        const tA = performance.now();
        const d = e.data;
        if (ref.current !== mine || d.t !== "snap") return;
        mine.pending.delete(d.key);
        mine.latest.set(d.key, d.snap);
        mine.stats = d.stats;
        mine.ms = d.ms;
        markSpan("fold-worker", d.ms);
        listener.current?.(d.key, d.snap);
        markSpan("fold-apply", performance.now() - tA);
      };
      worker.onerror = fail;
      worker.postMessage({ t: "init", cfg, opts });
      return h;
    };
    return {
      at(sView: number, region?: Region, snapOpts?: SnapshotOptions) {
        if (failed.current) return sync.at(sView, region, snapOpts);
        try {
          const h = ensure();
          if (h.drops !== log.drops) {
            h.drops = log.drops;
            h.worker.postMessage(log.droppedBefore === Infinity ? { t: "clear" } : { t: "drop", cut: log.droppedBefore });
            h.fed = 0; // (the array shrank: everything again — ids the state knows are ignored)
          }
          const all = log.all();
          if (all.length > h.fed) {
            h.worker.postMessage({ t: "add", events: all.slice(h.fed) });
            h.fed = all.length;
          }
          const key = `${region ? "region" : "world"}:${snapOpts?.tail === false ? "settled" : "tail"}`;
          if (!h.pending.has(key)) {
            h.pending.add(key);
            h.worker.postMessage({ t: "snap", id: ++h.seq, key, sView, region: region ? { ...region } : undefined, opts: snapOpts });
          }
          return h.latest.get(key) ?? EMPTY_SNAPSHOT;
        } catch {
          // (a value that cannot be sent to a worker: the fold on this thread, as before)
          fail();
          return sync.at(sView, region, snapOpts);
        }
      },
      stats: () => (failed.current ? sync.stats() : (ref.current?.stats ?? null)),
      onSnapshot(fn) {
        listener.current = fn;
      },
      lastMs: () => ref.current?.ms ?? 0,
    };
  }, [log, cfg, opts, sync]);
}

/** The vegetation stress of this tab's log as a growing state (foldState.ts StressState); same as stressMap. */
export function useStressState(log: EventLog, cfg: NatureConfig): (sView: number, region?: Region) => Map<string, number> {
  const ref = useRef<(Fed<StressState> & { cfg: NatureConfig }) | null>(null);
  return useCallback(
    (sView: number, region?: Region) => {
      let h = ref.current;
      if (!h || h.cfg !== cfg) h = ref.current = { cfg, state: new StressState(cfg), fed: 0, drops: log.drops };
      feed(log, h);
      return h.state.at(sView, region);
    },
    [log, cfg],
  );
}

/**
 * Leva knobs of the worker rule. Defaults are DEFAULT_FOLD (the player and Top views), overridable per view — the 3D
 * timespace has its own (SPACE_FOLD in ParliamentSpace).
 */
const NO_OVERRIDES: Partial<FoldConfig> = {};

/** Where and how a view shows a shared Leva group. */
export interface ControlPlacement {
  /** Folder name (default: the group's own). */
  folder?: string;
  collapsed?: boolean;
  /** Order among the top-level folders (lower first). */
  order?: number;
  /** The folder is not shown (its saved values still apply): the redesign's wall keeps only what it has brought over. */
  hidden?: boolean;
}

/** Where the V2 path (flow) rules go: a folder path ("group.folder") of their own; default: inside the fold group. */
export interface FlowPlacement {
  path: string;
  order?: number;
  /** Groups whose saved values the flow rules were in before. */
  legacy?: string[];
  /** Shown even when the fold's own folder is hidden (the redesign's wall brings the paths' ground back). */
  shown?: boolean;
  /** Only these inputs are shown (the others keep their saved values, unseen), and these labels replace theirs:
   *  the redesign's wall shows what does something now, in today's words. */
  keep?: readonly string[];
  labels?: Readonly<Record<string, string>>;
}

export function useFoldControls(defaults: Partial<FoldConfig> = NO_OVERRIDES, place: ControlPlacement & { flow?: FlowPlacement } = {}): FoldConfig {
  // V2 only: paths as sustained flow (flow.ts); V1 neither shows nor uses it
  const isV2 = useParliamentVersion() === "v2";
  const v2 = () => isV2;
  // pass a constant: a new object every render would rebuild the config every render
  const D = useMemo(() => ({ ...DEFAULT_FOLD, ...defaults }), [defaults]);
  const schema = {
    radius: { value: D.radius, min: 1, max: 8, step: 0.25, label: "공간 반경 (월드 단위)" },
    windowSec: { value: D.windowSec, min: 10, max: 3600, step: 10, label: "시간 반경 (s)" },
    threshold: { value: D.threshold, min: 1, max: 400, step: 1, label: "생성 임계 (worker·s, 1인당 상한 적용)" },
    pourUnit: { value: D.pourUnit, min: 1, max: 200, step: 1, label: "한 단 올리는 양 (worker·s)" },
    minVisitors: { value: D.minVisitors, min: 1, max: 12, step: 1, label: "생성에 필요한 서로 다른 방문자 수" },
    visitorCap: { value: D.visitorCap, min: 1, max: 120, step: 1, label: "방문자 1명이 한 칸에 낼 수 있는 최대 (worker·s)" },
    maxHeight: { value: D.maxHeight, min: 1, max: 20, step: 1, label: "최대 높이 (단)" },
    tauSlabYears: { value: D.tauSlabYears, min: 10, max: 30000, step: 10, label: "슬래브 마모 시간 (년)" },
    tauFootprintYears: { value: D.tauFootprintYears, min: 100, max: 300000, step: 100, label: "기초 윤곽 마모 시간 (년)" },
    pathVisits: { value: D.pathVisits, min: 1, max: 50, step: 1, label: "길이 되는 통과 횟수 (63 %)", render: () => !isV2 },
    tauPathYears: { value: D.tauPathYears, min: 100, max: 100000, step: 100, label: "길 마모 시간 (년)", render: () => !isV2 },
  };
  // the V2 path rules: trodden ground (flow.ts) — a folder of their own (with its own save / reload)
  const flowSchema = {
    flowOn: { value: DEFAULT_FLOW.enabled, label: "켜기 (끄면 V1과 같음)", render: v2 },
    stayRadius: { value: DEFAULT_FLOW.stayRadius, min: 0.1, max: 3, step: 0.05, label: "머묾: 이 반경 안에 있으면 (월드)", render: v2 },
    staySec: { value: DEFAULT_FLOW.staySec, min: 1, max: 20, step: 0.5, label: "머묾: 앞뒤 이만큼 동안 (s)", render: v2 },
    moveShare: { value: DEFAULT_FLOW.moveShare, min: 0, max: 1, step: 0.05, label: "이동이 건물에 남기는 비율", render: v2 },
    tauSec: { value: DEFAULT_FLOW.tauSec, min: 10, max: 1800, step: 10, label: "안 다니면 식생이 덮는 시간 (s)", render: v2 },
    flowUnit: { value: DEFAULT_FLOW.unit, min: 0.2, max: 30, step: 0.1, label: "길이 되는 밟힘 (63 %)", render: v2 },
    blockAt: { value: DEFAULT_FLOW.blockAt, min: 0.05, max: 1.01, step: 0.01, label: "이만큼 길이면 건물이 피함 (>1 = 안 피함)", render: v2 },
    pull: { value: DEFAULT_FLOW.pull, min: 0, max: 3, step: 0.05, label: "봇이 길에 끌리는 정도 (월드)", render: v2 },
    gridShare: { value: DEFAULT_FLOW.gridShare ?? 0.3, min: 0, max: 1, step: 0.05, label: "길의 격자 비율 (0 = 곡선, 1 = 격자 0°/45°/90°)", render: v2 },
  };
  if (place.flow?.keep || place.flow?.labels) {
    for (const [k, item] of Object.entries(flowSchema) as [string, { label: string; render?: () => boolean }][]) {
      if (place.flow.keep && !place.flow.keep.includes(k)) item.render = () => false;
      if (place.flow.labels?.[k]) item.label = place.flow.labels[k];
    }
  }
  const root = place.folder ?? "회사원 규칙 (시공간 밀집)";
  const c = useControls(root, savable(root, schema), { collapsed: place.collapsed, order: place.order, ...(place.hidden ? { render: () => false } : {}) }) as unknown as Record<string, number>;
  const flowPath = place.flow?.path ?? `${root}.길 (V2 · 유지되는 유통량)`;
  const f = useControls(flowPath, savable(flowPath, flowSchema, place.flow?.legacy ?? [root]), { collapsed: !place.flow?.shown, order: place.flow?.order, render: place.hidden && !place.flow?.shown ? () => false : v2 }) as unknown as Record<string, number>;
  const { radius, windowSec, threshold, pourUnit, minVisitors, visitorCap, maxHeight, tauSlabYears, tauFootprintYears, pathVisits, tauPathYears } = c;
  const { flowOn, stayRadius, staySec, moveShare, tauSec, flowUnit, blockAt, pull, gridShare } = f as unknown as Record<string, number> & { flowOn: boolean };
  return useMemo(
    () => ({
      ...D,
      radius,
      windowSec,
      threshold,
      pourUnit,
      minVisitors,
      visitorCap,
      maxHeight,
      tauSlabYears,
      tauFootprintYears,
      pathVisits,
      tauPathYears,
      flow: isV2 && flowOn ? { enabled: true, stayRadius, staySec, moveShare, tauSec, unit: flowUnit, blockAt, pull, gridShare } : undefined,
    }),
    [D, radius, windowSec, threshold, pourUnit, minVisitors, visitorCap, maxHeight, tauSlabYears, tauFootprintYears, pathVisits, tauPathYears, isV2, flowOn, stayRadius, staySec, moveShare, tauSec, flowUnit, blockAt, pull, gridShare],
  );
}

/** Leva knobs of the vegetation point cloud (placeholder formulas, see lib/parliament/nature.ts). */
export function useNatureControls(place: ControlPlacement & { rulesOnly?: boolean } = {}): { cfg: NatureConfig; pointSize: number; pathDots: number; pathLine: number } {
  const rules = {
    lingerRadius: { value: DEFAULT_NATURE.lingerRadius, min: 1, max: 10, step: 0.25, label: "머문 회사원의 영향 반경" },
    dose: { value: DEFAULT_NATURE.dose, min: 0.01, max: 1, step: 0.01, label: "초당 훼손량 (중심)" },
    recoverSec: { value: DEFAULT_NATURE.recoverSec, min: 5, max: 600, step: 5, label: "떠난 뒤 회복 시간 (s)" },
    pathBite: { value: DEFAULT_NATURE.pathBite, min: 0, max: 1, step: 0.05, label: "길이 초목을 지우는 정도" },
    sealedLeft: { value: DEFAULT_NATURE.sealedLeft, min: 0, max: 1, step: 0.05, label: "콘크리트 아래 남는 초목" },
  };
  // how the player view draws its point cloud (meaningless elsewhere)
  const drawing = {
    pointsPerCell: { value: DEFAULT_NATURE.pointsPerCell, min: 4, max: 80, step: 1, label: "셀당 최대 점 수" },
    pointSize: { value: 0.11, min: 0.03, max: 0.4, step: 0.01, label: "점 크기" },
    pathLine: { value: 1, min: 0, max: 1, step: 0.05, label: "길의 선 밝기 (흰 선; 0 = 선 없음)" },
    pathDots: { value: 0, min: 0, max: 8, step: 0.5, label: "길의 점 (배율; 선 대신·함께)" },
  };
  const natureRoot = place.folder ?? "자연 (초목 point cloud)";
  const c = useControls(natureRoot, savable(natureRoot, place.rulesOnly ? rules : { ...rules, ...drawing }), {
    collapsed: place.collapsed,
    order: place.order,
    ...(place.hidden ? { render: () => false } : {}),
  }) as Record<string, number>;
  const { lingerRadius, dose, recoverSec, pathBite, sealedLeft } = c;
  const pointsPerCell = c.pointsPerCell ?? DEFAULT_NATURE.pointsPerCell;
  const pointSize = c.pointSize ?? 0.11;
  const pathDots = c.pathDots ?? 0;
  const pathLine = c.pathLine ?? 1;
  const cfg = useMemo(
    () => ({ lingerRadius, dose, recoverSec, pathBite, sealedLeft, pointsPerCell }),
    [lingerRadius, dose, recoverSec, pathBite, sealedLeft, pointsPerCell],
  );
  return { cfg, pointSize, pathDots, pathLine };
}

/** Leva knobs of how concrete is drawn in Top / Side. */
export function useArchControls(
  defaultUnit: number,
  defaultStyle: ArchStyle = "block",
): { style: ArchStyle; showPaths: boolean; heightUnit: number; shards: ShardConfig; collage: CollageConfig } {
  const c = useControls("건축 재료 (콘크리트)", {
    style: {
      value: defaultStyle,
      options: {
        "사진 파편 (생성 이미지)": "photo",
        "파편 콜라주 (절차 생성)": "shards",
        "블록 (lit)": "block",
        "선화 (wireframe)": "lines",
        "점 껍질 (LiDAR)": "points",
      },
      label: "재료",
    },
    showPaths: { value: true, label: "길(콘크리트 판) 표시" },
    heightUnit: { value: defaultUnit, min: 0.05, max: 3, step: 0.05, label: "한 단 높이 (월드 단위)" },
    photoDensity: { value: DEFAULT_COLLAGE.density, min: 0.2, max: 3, step: 0.1, label: "사진: 셀당 장수" },
    photoScale: { value: DEFAULT_COLLAGE.scale, min: 0.3, max: 2.5, step: 0.05, label: "사진: 크기" },
    shardDensity: { value: DEFAULT_SHARDS.density, min: 0.2, max: 3, step: 0.1, label: "파편: 셀당 밀도" },
    shardPanels: { value: DEFAULT_SHARDS.panels, min: 0, max: 3, step: 0.1, label: "파편: 기울어진 패널" },
    shardStruts: { value: DEFAULT_SHARDS.struts, min: 0, max: 3, step: 0.1, label: "파편: 검은 스트럿" },
  });
  const { shardDensity, shardPanels, shardStruts, photoDensity, photoScale } = c;
  const shards = useMemo(() => ({ density: shardDensity, panels: shardPanels, struts: shardStruts }), [shardDensity, shardPanels, shardStruts]);
  const collage = useMemo(() => ({ density: photoDensity, scale: photoScale }), [photoDensity, photoScale]);
  return { style: c.style as ArchStyle, showPaths: c.showPaths, heightUnit: c.heightUnit, shards, collage };
}
