/**
 * parliament/density.ts — BUILDINGS FROM THE DENSITY OF SPACETIME (the artist, 2026-11-12: "건물 생성도 이제 공간이니
 * 시공간 밀도로", "바로바로 생기고, 변화 threshold 를 정해서 그 사이 구간 동안은 변화 안 하도록").
 *
 * The block is a grid of CELL-SLOTS: a ground cell (world.ts) × a slot of the time axis. Every presence sample adds a
 * little weight to the cell-slots around it — sideways within `radius`, and up and down in time within `timeSec` — and
 * that is all that happens: a sum, in no order. So a sample written deep in the block costs what a sample at the present
 * costs (≈ 150 additions), nothing is folded again, and nothing has to settle first.
 *
 * WHAT CHANGES A BUILDING is one number per cell-slot, its LEVEL:
 *
 *   0   nothing — fewer than `minVisitors` different people have stood here (a visitor counts from `visitorMin`), or
 *       their weights (each capped at `visitorCap`) do not yet add up to `step`
 *   1   the sum reached `step`           2   step × ratio           3   step × ratio²   …   up to `maxLevel`
 *
 * Between two thresholds nothing about the cell changes; `seeds()` hands the wall the same Seed for it (seeds.ts), so
 * its parts are not regenerated. One herd standing a few seconds reaches level 1; a visitor's weight is capped, so the
 * higher levels mean that OTHERS were here at this time too.
 *
 * The parts themselves are still made by seeds.ts boxesOfSeed (the look is the grammar's, unchanged): a ground cell is
 * one Seed whose spans are its runs of slots at level ≥ 1 and whose mass is its highest level's. Its id is the cell's,
 * whatever is written above or below later, so its parts keep their shapes.
 *
 * Pure: no clocks, no storage. Coordinates are canonical and cells wrap (world.ts).
 */

import { CELL_SIZE } from "@/lib/stratum/field";
import { seedId, type Seed } from "./seeds";
import { legSimilarity } from "./trails";
import type { Contributor, PEvent } from "./types";
import { WORLD_CELLS, wrapCell, wrapCoord, wrapDist } from "./world";

export interface DensityConfig {
  /** Sideways reach of a presence (world units). */
  radius: number;
  /** Reach in time (s): a presence weighs on the slots within this of its own time. */
  timeSec: number;
  /** How much of that reach goes DOWN (to earlier slots): 0 = only its own time and later, 1 = as far down as up. */
  down: number;
  /** Seconds of one slot of the time axis. */
  slotSec: number;
  /** Weight one sample puts into the cell-slot it stands in (1 s of standing ≈ 0.8, as the old rule). */
  rate: number;
  /** Different visitors a cell-slot needs before it is anything, and the weight from which one counts as a visitor. */
  minVisitors: number;
  visitorMin: number;
  /** The most one visitor can put into one cell-slot. */
  visitorCap: number;
  /** The first threshold of the sum, and the factor from one threshold to the next. */
  step: number;
  ratio: number;
  maxLevel: number;
  /** EMPTY TIME: a building stands through a pause up to this long (s); after a longer one what is built is a new
   *  building — its plinth and basement laid again, its order of building from the beginning (seeds.ts buildKeep). */
  gapSec: number;
  /** A Seed's mass at level 1, and its factor per level (the parts' size follows the mass: seeds.ts recipe). */
  mass: number;
  massRatio: number;
  /**
   * READ AGAINST ITS PEAK, IN STEPS (the artist, 2026-11-12: "이미 지어진 데에 더 산다 해서 건물이 더 커질 이유가
   * 있나?" → "밀도 수치 자체에 단계별 배율화를 하도록 해서 새 최대치가 생기면 조정을 하면 되나?"). A cell-slot is
   * building when what was put into it is at least this share of the PEAK round it (the most in any cell-slot within
   * `radius` at that time) — and at least `step`, as before. The peak is read in steps (× `ratio`), so nothing is
   * adjusted while it grows within a step; when it reaches a new step, the cells round it are read again. More living
   * in a building raises its peak and its threshold with it: the building keeps to the middle of where people were,
   * it does not spread. It is still a function of the sums alone — the order of writing does not matter.
   * 0 / absent = the threshold is `step` everywhere (a building widens as more is put in).
   */
  peakShare?: number;
  /**
   * BUILT BUT NOT LIVED IN (the artist, 2026-11-12, accepted: "건물에 모이는 식생 = 지어졌지만 살지 않는 곳"). What is
   * in a cell-slot came from somebody standing right there at that time (DIRECT) or reached it from the cells round it
   * and the times before and after (a building is a little wider than where people stood, and lasts a little longer
   * than they stayed). Vegetation gathers where the direct share is small: gather = 1 − (direct ÷ all) ÷ liveAt,
   * between 0 and 1 — none where at least `liveAt` of it was lived, all of it where nobody ever stood. Read in
   * quarters (a Seed is made again only when a quarter is crossed). Absent / 0 = no gathering is worked out.
   */
  liveAt?: number;
  /**
   * A BUDGET OF WHAT IS BUILT: at most this many cell-slots are building at once; when one more is built, the one
   * built FIRST is forgotten (what was put into it is gone: it can be built again). 0 / absent = no limit. This — not
   * the forgetting of samples — is what makes a building go.
   */
  maxBuilt?: number;
  /**
   * NEAR BUILDINGS ARE ONE (the artist, 2026-11-15: "건물 자체가 좀 산발적으로 지어지다 보니 … 건물이 특정 거리 미만
   * 가까이 있으면 병합되도록"). In a slot, the ground between built cells no more than this many cells apart is built
   * too: the gap is closed (a morphological closing of the slot's built cells by a square `mergeGap` cells wide — a gap
   * is filled as wide as the two sides face each other, so are notches and small courts). The filled cell-slots are
   * JOINED, not built by anybody: level 1, nobody's, never lived in (their gathering is whole). They are a function of
   * what is built in their slot alone — nothing is kept, the order of writing does not matter. 0 / absent = none.
   */
  mergeGap?: number;
  /**
   * …AND NOT IN ONE LAYER (the artist, 2026-11-15: "한 겹으로 생기는 건물 덩어리"). Two buildings that stand side by
   * side for one slot only would be joined by a sheet one slot thick. A joined cell-slot counts only where the cell
   * is built or joined through at least this many slots running (itself among them). 1 / absent = every one counts.
   */
  mergeThick?: number;
  /** PATHS from the density of MOVEMENT, in the same grid (absent = none: every sample is a presence, as before). */
  path?: PathConfig;
  /**
   * PEOPLE WEIGH FAR MORE THAN BOTS (the artist, 2026-11-29: "봇보다 무게 훨씬 더 줘야지, '전시'(리디자인 이전)처럼 건물
   * 부재도 남기고 다니고, 거기 따라서"). A PERSON is an owner that is not a bot (the bot server refuses people whose
   * owner begins "bot", so a person cannot pass for one). A person's sample puts `humanWeight` × a bot's weight into the
   * cell-slots round it, and one person may put in up to `humanWeight` × the cap; a person counts as `humanHeads`
   * different visitors towards `minVisitors` — at `minVisitors` or more ONE PERSON BUILDS ALONE, where they stand, as
   * the old exhibition's fold did; and a person's WALKING samples are presences too, at `humanWalk` of their weight
   * (where walking leaves nothing for a bot: the walkways are the paths), so they leave parts along where they went —
   * more than 1 makes up for a walk spreading a person over more cells than standing does (at the street's 2.5 u/s a
   * cell is under a walker for about two samples).
   * The bots' rule is as before. Absent / 1 / 1 / 0 = a person weighs as a bot (the old copies of this rule).
   */
  humanWeight?: number;
  humanHeads?: number;
  humanWalk?: number;
}

/** A person, not a bot (DensityConfig.humanWeight): the bot server keeps the "bot" owners for its own. */
export const isPerson = (owner: string): boolean => !owner.startsWith("bot");

/**
 * PATHS, THE SAME WAY (the artist, 2026-11-12: "오히려 시공간 덩어리니까 한 번에 density 처럼 해결할 방법이 있나?").
 * A sample that is a STEP (at least `minStep` from the walker's last sample, no more than `maxGapSec` after it) is not
 * a presence: it treads the cell-slots along the step — sideways within `radius`, and in time from a little before
 * (`downSec`) to long after (`upSec`: a way once trodden stays a while). A cell-slot is PATH when at least
 * `minWalkers` different walkers trod it (one counts from `walkerMin`, and for no more than `walkerCap`) and their
 * treads add up to `step`. One crossing by one herd is under the threshold (it stays a thread, trails.ts); the same
 * way taken again, or there and back, is over it.
 *
 * THE CONTEST: a cell-slot is a building's or a path's, never both — whichever is further over its own threshold.
 *
 * RAMPS need no rule: an old way and a newer branch of it overlap where they run together (the path there reaches
 * from the old time up to the new), while the branch alone begins at the new time; pathPlates() lets a path's surface
 * rise no faster than `rise` slots per cell from the lower surfaces it touches, so the branch climbs from the old way.
 */
export interface PathConfig {
  minStep: number;
  maxGapSec: number;
  radius: number;
  upSec: number;
  downSec: number;
  minWalkers: number;
  walkerMin: number;
  walkerCap: number;
  step: number;
  /**
   * A WAY IS ONE THING, END TO END (the artist, 2026-11-12: "길이면 쭉 이어져야 하는 거 아냐?"). A walk is not trodden
   * step by step where each walker happened to go — side by side, the cells under them came out uneven and the path in
   * pieces. A walk is a LEG (from setting off to stopping; shorter than `minLeg` it is no way anywhere), and a leg
   * belongs to a ROUTE: the most similar one there is (trails.ts legSimilarity ≥ `joinThreshold`, ends within
   * `joinRadius`, either direction), or a new one, whose line is this first walker's own track. Every leg of a route
   * treads THE ROUTE'S LINE. So along a route every cell gets the same, and the route is path from end to end or not
   * at all (but where a building has the cell).
   */
  minLeg: number;
  joinRadius: number;
  joinThreshold: number;
}
/** A path threshold at or above this: no cell can ever be path (the sum of walkers' shares never gets there). */
export const NO_PATHS = 1e8;

export const DEFAULT_PATH: PathConfig = { minStep: 0.6, maxGapSec: 3, radius: 1.5, upSec: 120, downSec: 20, minWalkers: 4, walkerMin: 0.5, walkerCap: 2, step: 6.5, minLeg: 3, joinRadius: 4, joinThreshold: 0.4 };

export const DEFAULT_DENSITY: DensityConfig = {
  radius: 2.75,
  timeSec: 60,
  down: 0.5,
  slotSec: 20,
  rate: 0.8,
  minVisitors: 4,
  visitorMin: 2,
  visitorCap: 20,
  step: 40,
  ratio: 2,
  maxLevel: 5,
  gapSec: 20,
  mass: 1,
  massRatio: 1.6,
};

interface CellSlot {
  /** Per visitor (index): the weight put in, uncapped. */
  by: Map<number, number>;
  level: number;
  /** What somebody standing in this very cell at this very time put in (uncapped), and the gathering's quarter. */
  direct?: number;
  gq?: number;
  /** Its own sum's step (−1 = under `step`), and the highest step of any cell-slot within `radius` at its time. */
  q?: number;
  pq?: number;
  /** Per walker (index): what it trod in here; and whether the cell-slot is path (never with level ≥ 1). */
  mv?: Map<number, number>;
  path?: boolean;
  /** THE CLOCK'S ORIGIN (2026-11-20; PEvent.w): the time of the sample that built this cell-slot or last stood in it at
   *  its own time (`w0`), and of the sample that last raised its level — its own, or its building's below it (`wRise`).
   *  Undefined where the events carry no time. */
  w0?: number;
  wRise?: number;
}

/** A way: its line (x, z pairs — the first walker's track, its corners cut), from its one end to its other. */
interface PathRoute {
  pts: number[];
  ax: number;
  az: number;
  bx: number;
  bz: number;
  legs: number;
}

interface PathRun {
  cx: number;
  cz: number;
  k0: number;
  k1: number;
  /** Its surface's height (slots), and how trodden it is at its most. */
  h: number;
  w: number;
}

interface Column {
  cx: number;
  cz: number;
  /** slot → cell-slot. */
  slots: Map<number, CellSlot>;
  /** The Seed as last made (null = none, undefined = to be made). */
  seed?: Seed | null;
  /** The slots in which this cell is JOINED (DensityConfig.mergeGap): between near buildings, not built itself. */
  joined?: Set<number>;
  /** The latest time (PEvent.w) of a sample that touched this column since its levels were last read (noteRises). */
  wSince?: number;
  /** Its slots' grown levels as last read (grownOf): a slot whose level rose since has its clock begin again. */
  grown?: Map<number, number>;
}

/** How much a person weighs against a bot (≥ 1), and how many visitors they count as (DensityConfig.humanWeight). */
const personWeight = (cfg: DensityConfig) => Math.max(1, cfg.humanWeight ?? 1);
const personHeads = (cfg: DensityConfig) => Math.max(1, Math.round(cfg.humanHeads ?? 1));

/** The level of a cell-slot from what its visitors put in (`person(o)`: whether visitor o is a person — absent = none is). */
export function levelOf(by: ReadonlyMap<number, number>, cfg: DensityConfig, person?: (o: number) => boolean): number {
  let n = 0, sum = 0;
  const pw = personWeight(cfg), ph = personHeads(cfg);
  for (const [o, a] of by) {
    const p = !!person?.(o);
    if (a >= cfg.visitorMin) n += p ? ph : 1;
    sum += Math.min(a, p ? cfg.visitorCap * pw : cfg.visitorCap);
  }
  if (n < cfg.minVisitors || sum < cfg.step) return 0;
  const r = Math.max(1.01, cfg.ratio);
  return Math.max(1, Math.min(Math.round(cfg.maxLevel), 1 + Math.floor(Math.log(sum / cfg.step) / Math.log(r) + 1e-9)));
}

/** The most a Seed's mass can be (the old fold's maxHeight on the exhibition wall). */
const MASS_MAX = 15;

const colKey = (cx: number, cz: number) => (cx + 32768) * 65536 + (cz + 32768);

export class DensityField {
  readonly key: string;
  private cols = new Map<number, Column>();
  private owners = new Map<string, number>();
  private names: string[] = [];
  /** Columns whose Seed must be made again (a level changed in them). */
  private dirty = new Set<number>();
  private list: Seed[] = [];
  private listDirty = true;
  /** Counts for the readout: samples added, cell-slots held, level changes so far. */
  readonly stats = { samples: 0, cellSlots: 0, changes: 0 };
  /** Every level change bumps this: the seeds are the same list while it stands. */
  version = 0;
  /** Every change of what is path bumps this (pathPlates is the same while it stands). */
  pathVersion = 0;
  /** Each walker's last sample (canonical), to tell a step from a presence. */
  private last = new Map<number, { x: number; z: number; s: number }>();
  /** Each walker's walk under way (x, z, s triples), and the routes so far. */
  private open = new Map<number, number[]>();
  private routes: PathRoute[] = [];
  /** The cell-slots in the order they were built (a queue from `builtAt`), and how many are standing. */
  private ringOf: [number, number][] | null = null;
  private built: [Column, number, CellSlot, number][] = [];
  private builtAt = 0;
  private nBuilt = 0;
  private plates: { key: string; out: Float32Array } | null = null;
  private lines: { key: string; out: Float32Array } | null = null;
  /** MERGING: the built cells of every slot, the joined cells of every slot, and the slots to be closed again. */
  private builtIn = new Map<number, Set<number>>();
  private joinedIn = new Map<number, Set<number>>();
  private mergeDirty = new Set<number>();
  /** The cell-slots somebody stood in or right beside, at their own time, since takeLived was last asked. */
  private lived = new Map<number, Set<number>>();
  /** The columns a sample has touched since their levels were last read (settleLevels): those with a `wSince`. */
  private touched = new Set<number>();
  private mergeBuf: [Uint8Array, Uint8Array, Uint8Array] | null = null;
  /** Per visitor (index): a person, not a bot (DensityConfig.humanWeight) — and so read by `levelOf`. */
  private person: boolean[] = [];
  private readonly isPerson = (o: number) => this.person[o] === true;

  constructor(readonly cfg: DensityConfig) {
    this.key = JSON.stringify(cfg);
  }

  /** The most visitor `o` can put into one cell-slot: a person × their weight (DensityConfig.humanWeight). */
  private capOf(o: number): number {
    return this.person[o] ? this.cfg.visitorCap * personWeight(this.cfg) : this.cfg.visitorCap;
  }

  /** What a cell-slot's visitors put in, each capped. */
  private cappedSum(by: ReadonlyMap<number, number>): number {
    let sum = 0;
    for (const [o, a] of by) sum += Math.min(a, this.capOf(o));
    return sum;
  }

  /** Adds one presence sample (any order, any time of the block). */
  add(e: Pick<PEvent, "o" | "x" | "z" | "s" | "k" | "w">): void {
    if (e.k !== undefined && e.k !== "p") return;
    const c = this.cfg;
    let o = this.owners.get(e.o);
    if (o === undefined) {
      o = this.names.length;
      this.owners.set(e.o, o);
      this.names.push(e.o);
      this.person[o] = personWeight(c) > 1 || personHeads(c) > 1 || (c.humanWalk ?? 0) > 0 ? isPerson(e.o) : false;
    }
    this.stats.samples++;
    const x = wrapCoord(e.x), z = wrapCoord(e.z);
    const pc = c.path;
    // (a person's walking leaves its share too: DensityConfig.humanWalk — × a presence's weight)
    const walkShare = this.person[o] ? Math.max(0, Math.min(4, c.humanWalk ?? 0)) : 0;
    let walking = 1;
    if (pc) {
      const prev = this.last.get(o);
      this.last.set(o, { x, z, s: e.s });
      if (prev) {
        const dt = e.s - prev.s, d = Math.hypot(x - prev.x, z - prev.z);
        const step = dt > 0 && dt <= pc.maxGapSec && d >= pc.minStep;
        // (a step over the world's edge is short round the torus but long on the map: the walk ends before it)
        if (step && d <= wrapDist(prev.x, prev.z, x, z) + 1e-6) {
          // PATHS NEVER ASKED FOR (step ≥ NO_PATHS: the wall and the bots' copy, where the walkways are the paths): a
          // way can never become path then, so its walk is not kept — the routes it would join grew without end, and
          // every walk was matched against all of them (the bot server measured it, 2026-11-17)
          if (pc.step < NO_PATHS) {
            const leg = this.open.get(o) ?? [prev.x, prev.z, prev.s];
            leg.push(x, z, e.s);
            this.open.set(o, leg);
          }
          // (a bot's step, or a person's with no share for walking, leaves nothing here; a person's leaves its share)
          if (walkShare <= 0) return;
          walking = walkShare;
        } else {
          // it stopped (or paused, or went over the edge): the walk it was on is a leg now
          this.closeLeg(o, pc);
          if (step) return;
        }
      }
    }
    // (a person weighs more than a bot: DensityConfig.humanWeight)
    const weigh = (this.person[o] ? personWeight(c) : 1) * walking;
    const R = Math.max(0.01, c.radius);
    // a cell's index is floor(x / CELL), its middle (index + 0.5) × CELL — as the fold's (fold.ts)
    const ci = Math.floor(x / CELL_SIZE), cj = Math.floor(z / CELL_SIZE);
    const reach = Math.ceil(R / CELL_SIZE);
    const up = Math.max(0, c.timeSec), dn = up * Math.max(0, Math.min(1, c.down));
    const k0 = Math.max(0, Math.floor((e.s - dn) / c.slotSec)), k1 = Math.floor((e.s + up) / c.slotSec);
    const kOwn = Math.floor(e.s / c.slotSec);
    for (let a = -reach; a <= reach; a++) {
      for (let b = -reach; b <= reach; b++) {
        const dx = (ci + a + 0.5) * CELL_SIZE - x, dz = (cj + b + 0.5) * CELL_SIZE - z;
        const d2 = (dx * dx + dz * dz) / (R * R);
        if (d2 >= 1) continue;
        const g = (1 - d2) * c.rate * weigh;
        const cx = wrapCell(ci + a), cz = wrapCell(cj + b);
        const ck = colKey(cx, cz);
        let col = this.cols.get(ck);
        if (!col) this.cols.set(ck, (col = { cx, cz, slots: new Map() }));
        if (e.w !== undefined) {
          if (!(col.wSince! >= e.w)) col.wSince = e.w;
          this.touched.add(ck);
        }
        for (let k = k0; k <= k1; k++) {
          // the slot it stands in gets the whole weight; the others less the further their middle is from its time
          let t = 1;
          if (k !== kOwn) {
            const dt = (k + 0.5) * c.slotSec - e.s;
            const span = dt > 0 ? up : dn;
            if (span <= 0) continue;
            const q = Math.abs(dt) / span;
            if (q >= 1) continue;
            t = 1 - q * q;
          }
          let cs = col.slots.get(k);
          if (!cs) {
            col.slots.set(k, (cs = { by: new Map(), level: 0 }));
            this.stats.cellSlots++;
          }
          cs.by.set(o, (cs.by.get(o) ?? 0) + g * t);
          if (!a && !b && k === kOwn) cs.direct = (cs.direct ?? 0) + g * t;
          // (somebody is here now: this cell-slot is being lived in — takeLived)
          if (k === kOwn) {
            let lv = this.lived.get(ck);
            if (!lv) this.lived.set(ck, (lv = new Set()));
            lv.add(k);
          }
          this.settle(col, ck, cs, k, true, e.w);
          // (…and the clock of a built place somebody stands in begins again: what is lived in does not fossilise —
          // the latest such sample, whatever order the samples come in)
          if (k === kOwn && cs.level >= 1 && e.w !== undefined && !(cs.w0! >= e.w)) {
            cs.w0 = e.w;
            // (the Seed carries the origin: made again — cheap, and the parts' cache is keyed by its content)
            col.seed = undefined;
            this.dirty.add(ck);
            this.listDirty = true;
          }
          // the gathering's quarter: a Seed is made again when it changes (not at every sample)
          if (cs.level >= 1 && (c.liveAt ?? 0) > 0) {
            const gq = Math.round(this.gatherOf(cs) * 4);
            if (gq !== cs.gq) {
              cs.gq = gq;
              col.seed = undefined;
              this.dirty.add(ck);
              this.listDirty = true;
              this.version++;
            }
          }
        }
      }
    }
  }

  /** A walk has ended: it joins the most similar route (or begins one) and treads that route's line, at its own time. */
  private closeLeg(o: number, pc: PathConfig): void {
    const leg = this.open.get(o);
    if (!leg) return;
    this.open.delete(o);
    const n = leg.length / 3;
    const ax = leg[0], az = leg[1], bx = leg[(n - 1) * 3], bz = leg[(n - 1) * 3 + 1];
    if (n < 2 || Math.hypot(bx - ax, bz - az) < pc.minLeg) return;
    let route: PathRoute | null = null, best = Math.max(1e-9, pc.joinThreshold);
    for (const r of this.routes) {
      const sim = Math.max(legSimilarity(ax, az, bx, bz, r, pc.joinRadius), legSimilarity(bx, bz, ax, az, r, pc.joinRadius));
      if (sim >= best) [route, best] = [r, sim];
    }
    if (!route) {
      // a new way: this walker's own track, its corners cut twice (the ends stay)
      let pts: number[] = [];
      for (let i = 0; i < n; i++) pts.push(leg[i * 3], leg[i * 3 + 1]);
      for (let it = 0; it < 2 && pts.length > 4; it++) {
        const q = [pts[0], pts[1]];
        for (let i = 0; i + 3 < pts.length; i += 2) {
          q.push(0.75 * pts[i] + 0.25 * pts[i + 2], 0.75 * pts[i + 1] + 0.25 * pts[i + 3]);
          q.push(0.25 * pts[i] + 0.75 * pts[i + 2], 0.25 * pts[i + 1] + 0.75 * pts[i + 3]);
        }
        q.push(pts[pts.length - 2], pts[pts.length - 1]);
        pts = q;
      }
      route = { pts, ax, az, bx, bz, legs: 0 };
      this.routes.push(route);
      this.lines = null;
    }
    route.legs++;
    const s = (leg[2] + leg[(n - 1) * 3 + 2]) / 2;
    const p = route.pts;
    for (let i = 0; i + 3 < p.length; i += 2) if (p[i] !== p[i + 2] || p[i + 1] !== p[i + 3]) this.tread(o, p[i], p[i + 1], p[i + 2], p[i + 3], s, pc);
  }

  /** A step from (ax, az) to (bx, bz) arriving at `s`: its treads into the cell-slots along it. */
  private tread(o: number, ax: number, az: number, bx: number, bz: number, s: number, pc: PathConfig): void {
    const c = this.cfg;
    const R = Math.max(0.01, pc.radius);
    // the cells within R of the step, each with the share of its crossing this step is: the length of the step that
    // lies within R of the cell's middle, over 2R — so one whole crossing over a cell's middle adds up to exactly 1,
    // however the walk is cut into steps
    const cells = new Map<number, [number, number, number]>();
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const i0 = Math.floor((Math.min(ax, bx) - R) / CELL_SIZE), i1 = Math.floor((Math.max(ax, bx) + R) / CELL_SIZE);
    const j0 = Math.floor((Math.min(az, bz) - R) / CELL_SIZE), j1 = Math.floor((Math.max(az, bz) + R) / CELL_SIZE);
    for (let ci = i0; ci <= i1; ci++) {
      for (let cj = j0; cj <= j1; cj++) {
        const px = (ci + 0.5) * CELL_SIZE - ax, pz = (cj + 0.5) * CELL_SIZE - az;
        const along = px * ux + pz * uz, off = Math.abs(px * uz - pz * ux);
        if (off >= R) continue;
        const half = Math.sqrt(R * R - off * off);
        const len = Math.min(L, along + half) - Math.max(0, along - half);
        if (len <= 0) continue;
        const cx = wrapCell(ci), cz = wrapCell(cj);
        cells.set(colKey(cx, cz), [cx, cz, len / (2 * R)]);
      }
    }
    const up = Math.max(0, pc.upSec), dn = Math.max(0, pc.downSec);
    const k0 = Math.max(0, Math.floor((s - dn) / c.slotSec)), k1 = Math.floor((s + up) / c.slotSec), kOwn = Math.floor(s / c.slotSec);
    for (const [ck, [cx, cz, g]] of cells) {
      let col = this.cols.get(ck);
      if (!col) this.cols.set(ck, (col = { cx, cz, slots: new Map() }));
      for (let k = k0; k <= k1; k++) {
        let t = 1;
        if (k !== kOwn) {
          const dt = (k + 0.5) * c.slotSec - s;
          const span = dt > 0 ? up : dn;
          if (span <= 0) continue;
          const q = Math.abs(dt) / span;
          if (q >= 1) continue;
          t = 1 - q * q;
        }
        let cs = col.slots.get(k);
        if (!cs) {
          col.slots.set(k, (cs = { by: new Map(), level: 0 }));
          this.stats.cellSlots++;
        }
        if (!cs.mv) cs.mv = new Map();
        cs.mv.set(o, (cs.mv.get(o) ?? 0) + g * t);
        this.settle(col, ck, cs, k);
      }
    }
  }

  /** How much vegetation gathers on a built cell-slot (0..1): built but not lived in (DensityConfig.liveAt). */
  private gatherOf(cs: CellSlot): number {
    const c = this.cfg, at = c.liveAt ?? 0;
    if (at <= 0) return 0;
    let sum = 0;
    for (const a of cs.by.values()) sum += a;
    if (sum <= 0) return 1;
    return Math.max(0, Math.min(1, 1 - (cs.direct ?? 0) / sum / at));
  }

  /** The cells within `radius` of a cell (offsets), itself not among them. */
  private ring(): [number, number][] {
    if (this.ringOf) return this.ringOf;
    const R = Math.max(0.01, this.cfg.radius), reach = Math.ceil(R / CELL_SIZE);
    const out: [number, number][] = [];
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) if ((a || b) && Math.hypot(a, b) * CELL_SIZE <= R) out.push([a, b]);
    return (this.ringOf = out);
  }

  /** The step of a sum: 0 from `step`, one more for every × `ratio` (−1 = under `step`). */
  private stepOf(sum: number): number {
    const c = this.cfg;
    return sum >= c.step ? Math.min(40, Math.floor(Math.log(sum / c.step) / Math.log(Math.max(1.01, c.ratio)) + 1e-9)) : -1;
  }

  /** What a cell-slot is after something was put into it: a building's level, or path, or nothing (THE CONTEST). */
  private settle(col: Column, ck: number, cs: CellSlot, k: number, spread = true, w?: number): void {
    const c = this.cfg, pc = c.path;
    let lv = levelOf(cs.by, c, this.isPerson);
    const share = Math.max(0, Math.min(1, c.peakShare ?? 0));
    if (share > 0) {
      const sum = this.cappedSum(cs.by);
      // A NEW STEP of this cell's own sum is a new peak for the cells round it: they are read again
      const q = this.stepOf(sum);
      if (q !== (cs.q ?? -1)) {
        const rose = q > (cs.q ?? -1);
        cs.q = q;
        if (spread) {
          for (const [a, b] of this.ring()) {
            const nck = colKey(wrapCell(col.cx + a), wrapCell(col.cz + b));
            const ncol = this.cols.get(nck), ncs = ncol?.slots.get(k);
            if (!ncol || !ncs) continue;
            const pq = rose ? Math.max(ncs.pq ?? -1, q) : this.peakOf(ncol, k);
            if (pq === (ncs.pq ?? -1)) continue;
            ncs.pq = pq;
            this.settle(ncol, nck, ncs, k, false, w);
          }
        }
      }
      // against the peak round it (its own step counts too)
      const peak = Math.max(cs.pq ?? -1, q);
      if (lv > 0 && peak >= 0 && sum < share * c.step * Math.pow(Math.max(1.01, c.ratio), peak)) lv = 0;
    }
    let path = false;
    if (pc && cs.mv) {
      let n = 0, sum = 0;
      for (const a of cs.mv.values()) {
        if (a >= pc.walkerMin) n++;
        sum += Math.min(a, pc.walkerCap);
      }
      if (n >= pc.minWalkers && sum >= pc.step) {
        const stay = lv > 0 ? this.cappedSum(cs.by) : 0;
        // whichever is further over its own threshold
        if (!(lv > 0 && stay / c.step >= sum / pc.step)) {
          path = true;
          lv = 0;
        }
      }
    }
    if (path !== !!cs.path) {
      cs.path = path;
      this.pathVersion++;
      this.plates = null;
      this.lines = null;
    }
    if (lv !== cs.level) {
      const born = cs.level < 1 && lv >= 1;
      if (born || (cs.level >= 1 && lv < 1)) this.markBuilt(ck, k, born);
      // THE CLOCK'S ORIGIN (PEvent.w): built now — from this sample; built higher — its level's rise from this sample;
      // gone — no clock (built again later, it is new)
      if (born) cs.w0 = w;
      else if (lv >= 1 && lv > cs.level && w !== undefined && !(cs.wRise! >= w)) cs.wRise = w;
      if (lv < 1) cs.w0 = cs.wRise = undefined;
      cs.level = lv;
      col.seed = undefined;
      this.dirty.add(ck);
      this.listDirty = true;
      this.stats.changes++;
      this.version++;
      // THE BUDGET: this one was just built — beyond the count, the first-built still standing go
      if (born) {
        this.built.push([col, ck, cs, k]);
        this.nBuilt++;
        const max = Math.round(c.maxBuilt ?? 0);
        while (max > 0 && this.nBuilt > max && this.builtAt < this.built.length) {
          const [oc, ock, ocs, ok] = this.built[this.builtAt++];
          if (ocs.level < 1) continue; // (already gone: a path took it, or a higher peak beside it)
          ocs.by.clear();
          ocs.direct = 0;
          ocs.level = 0;
          ocs.w0 = ocs.wRise = undefined;
          this.markBuilt(ock, ok, false);
          oc.seed = undefined;
          this.dirty.add(ock);
          this.nBuilt--;
          // (its step is gone with it: the cells round it are read against what is left)
          if ((ocs.q ?? -1) >= 0) this.settle(oc, ock, ocs, ok);
        }
        if (this.builtAt > 4096) {
          this.built = this.built.slice(this.builtAt);
          this.builtAt = 0;
        }
      } else if (lv < 1) this.nBuilt--;
    }
  }

  /** A cell-slot has become built, or is no longer: its slot's gaps are closed again at the next reading. */
  private markBuilt(ck: number, k: number, built: boolean): void {
    let set = this.builtIn.get(k);
    if (built) {
      if (!set) this.builtIn.set(k, (set = new Set()));
      set.add(ck);
    } else set?.delete(ck);
    if (Math.round(this.cfg.mergeGap ?? 0) > 0) this.mergeDirty.add(k);
  }

  /**
   * NEAR BUILDINGS ARE ONE (DensityConfig.mergeGap): the slots whose built cells changed are closed again — a
   * dilation and an erosion of the slot's ground by a square `mergeGap` cells wide, round the torus. A cell that
   * comes out built without being so is JOINED; where that changed, the cell's Seed is made again.
   */
  private merge(): void {
    if (!this.mergeDirty.size) return;
    const G = Math.round(this.cfg.mergeGap ?? 0);
    const N = WORLD_CELLS, H = N / 2;
    // the square's offsets: −a … +b one way, −b … +a back (a + b = G: a gap of G cells is just closed)
    const a = Math.floor(G / 2), b = G - a;
    const A = (this.mergeBuf ??= [new Uint8Array(N * N), new Uint8Array(N * N), new Uint8Array(N * N)])[0];
    const T = this.mergeBuf[1], D = this.mergeBuf[2];
    const wrap = (v: number) => ((v % N) + N) % N;
    for (const k of this.mergeDirty) {
      const built = this.builtIn.get(k);
      const next = new Set<number>();
      if (G > 0 && built && built.size >= 2) {
        // the slot's built cells on the ground's grid, and their bounds (what is closed lies within them)
        let i0 = N, i1 = -1, j0 = N, j1 = -1;
        const at: number[] = [];
        for (const ck of built) {
          const col = this.cols.get(ck)!;
          const i = col.cx + H, j = col.cz + H;
          A[j * N + i] = 1;
          at.push(j * N + i);
          if (i < i0) i0 = i;
          if (i > i1) i1 = i;
          if (j < j0) j0 = j;
          if (j > j1) j1 = j;
        }
        // worked out two gaps beyond the bounds (the passes read that far) — the whole way round where the bounds
        // come near the world's edge, since a gap may lie across it
        let x0 = i0 - 2 * G, x1 = i1 + 2 * G, z0 = j0 - 2 * G, z1 = j1 + 2 * G;
        if (x0 < 0 || x1 >= N) [x0, x1, i0, i1] = [0, N - 1, 0, N - 1];
        if (z0 < 0 || z1 >= N) [z0, z1, j0, j1] = [0, N - 1, 0, N - 1];
        const pass = (src: Uint8Array, dst: Uint8Array, lo: number, hi: number, alongX: boolean, all: boolean) => {
          // dst = any (a dilation) or all (an erosion) of src over lo … hi along x or z, round the torus
          for (let j = z0; j <= z1; j++) {
            for (let i = x0; i <= x1; i++) {
              let v = all ? 1 : 0;
              for (let d = lo; d <= hi; d++) {
                const c = alongX ? src[j * N + wrap(i + d)] : src[wrap(j + d) * N + i];
                if (all ? !c : c) {
                  v = all ? 0 : 1;
                  break;
                }
              }
              dst[j * N + i] = v;
            }
          }
        };
        pass(A, T, -b, a, true, false);
        pass(T, D, -b, a, false, false);
        pass(D, T, -a, b, true, true);
        pass(T, D, -a, b, false, true);
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            if (!D[j * N + i] || A[j * N + i]) continue;
            const ck = colKey(i - H, j - H);
            // (a cell-slot that is path stays path)
            if (!this.cols.get(ck)?.slots.get(k)?.path) next.add(ck);
          }
        }
        for (const c of at) A[c] = 0;
      }
      const prev = this.joinedIn.get(k);
      const touch = (ck: number, on: boolean) => {
        let col = this.cols.get(ck);
        if (!col) {
          const cx = Math.floor(ck / 65536) - 32768, cz = (ck % 65536) - 32768;
          this.cols.set(ck, (col = { cx, cz, slots: new Map() }));
        }
        if (on) (col.joined ??= new Set()).add(k);
        else col.joined?.delete(k);
        col.seed = undefined;
        this.dirty.add(ck);
        this.listDirty = true;
        this.version++;
      };
      for (const ck of next) if (!prev?.has(ck)) touch(ck, true);
      if (prev) for (const ck of prev) if (!next.has(ck)) touch(ck, false);
      if (next.size) this.joinedIn.set(k, next);
      else this.joinedIn.delete(k);
    }
    this.mergeDirty.clear();
  }

  /** Whether a cell is joined in slot k — not built itself, and the fill thick enough there (mergeThick). */
  private joinedHere(col: Column, k: number): boolean {
    if (!col.joined?.has(k) || (col.slots.get(k)?.level ?? 0) >= 1) return false;
    const thick = Math.round(this.cfg.mergeThick ?? 1);
    if (thick <= 1) return true;
    const has = (q: number) => (col.slots.get(q)?.level ?? 0) >= 1 || !!col.joined?.has(q);
    let n = 1;
    for (let q = k - 1; n < thick && has(q); q--) n++;
    for (let q = k + 1; n < thick && has(q); q++) n++;
    return n >= thick;
  }

  /** The highest step of any cell-slot within `radius` of a cell at slot `k` (its own not counted). */
  private peakOf(col: Column, k: number): number {
    let pq = -1;
    for (const [a, b] of this.ring()) {
      const q = this.cols.get(colKey(wrapCell(col.cx + a), wrapCell(col.cz + b)))?.slots.get(k)?.q ?? -1;
      if (q > pq) pq = q;
    }
    return pq;
  }

  /** Whether a cell-slot is path. */
  pathAt(cx: number, cz: number, k: number): boolean {
    return !!this.cols.get(colKey(wrapCell(cx), wrapCell(cz)))?.slots.get(k)?.path;
  }

  /**
   * THE PATHS' SURFACES: one per cell and run of path slots, at the slot the run begins in, or lower: no surface is
   * more than `rise` slots per cell above a surface it touches (a neighbouring cell's run that lives at the same time),
   * so a branch climbs from the way it leaves instead of hanging over it. `w` = how trodden the run is at its most.
   */
  private pathRuns(rise: number): { runs: PathRun[]; at: Map<number, PathRun[]> } {
    const pc = this.cfg.path;
    const runs: PathRun[] = [];
    const at = new Map<number, PathRun[]>();
    for (const [ck, col] of this.cols) {
      const ks: number[] = [];
      for (const [k, cs] of col.slots) if (cs.path) ks.push(k);
      if (!ks.length) continue;
      ks.sort((p, q) => p - q);
      const mine: PathRun[] = [];
      let from = ks[0], prev = ks[0];
      for (let i = 1; i <= ks.length; i++) {
        if (i < ks.length && ks[i] === prev + 1) {
          prev = ks[i];
          continue;
        }
        let w = 0;
        for (let k = from; k <= prev; k++) {
          let sum = 0;
          for (const a of col.slots.get(k)!.mv?.values() ?? []) sum += Math.min(a, pc?.walkerCap ?? Infinity);
          if (sum > w) w = sum;
        }
        mine.push({ cx: col.cx, cz: col.cz, k0: from, k1: prev, h: from, w });
        if (i < ks.length) from = prev = ks[i];
      }
      at.set(ck, mine);
      for (const r of mine) runs.push(r);
    }
    // lower each surface towards the lower ones it touches, at most `rise` per cell (lowest first, until nothing moves)
    const step = Math.max(0, rise);
    const queue = [...runs].sort((p, q) => p.h - q.h);
    for (let qi = 0; qi < queue.length && qi < runs.length * 64; qi++) {
      const a = queue[qi];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (!dx && !dz) continue;
          const near = at.get(colKey(wrapCell(a.cx + dx), wrapCell(a.cz + dz)));
          if (!near) continue;
          const cand = a.h + step * (dx && dz ? Math.SQRT2 : 1);
          for (const b of near) {
            if (b.k0 > a.k1 + 1 || b.k1 < a.k0 - 1 || cand >= b.h - 1e-9) continue;
            b.h = cand;
            queue.push(b);
          }
        }
      }
    }
    return { runs, at };
  }

  /** The surfaces as plates: [x, height in slots, z] per cell and run. */
  pathPlates(rise: number): Float32Array {
    const key = `${this.pathVersion}:${rise}`;
    if (this.plates && this.plates.key === key) return this.plates.out;
    const { runs } = this.pathRuns(rise);
    const out = new Float32Array(runs.length * 3);
    runs.forEach((r, i) => out.set([(r.cx + 0.5) * CELL_SIZE, r.h, (r.cz + 0.5) * CELL_SIZE], i * 3));
    this.plates = { key, out };
    return out;
  }

  /**
   * THE PATHS AS CURVES (the artist, 2026-11-12: "판 말고 걍 예전처럼 선으로", "선분 말고 곡선", "길이면 쭉 이어져야"):
   * each route's own line, drawn wherever and whenever the cells under it are path — at their surfaces' heights (so
   * where a branch leaves an older way it climbs, pathRuns), the heights evened `smooth` times. A route is trodden
   * evenly from end to end, so its line is unbroken from end to end (it stops only where a building has the cell);
   * the same way taken again much later is the same curve again, higher up. [x, height in slots, z, x, height, z] per
   * short segment.
   */
  pathLines(rise: number, smooth = 4): Float32Array {
    const key = `${this.pathVersion}:${this.routes.length}:${rise}:${smooth}`;
    if (this.lines && this.lines.key === key) return this.lines.out;
    const { at } = this.pathRuns(rise);
    const out: number[] = [];
    const passes = Math.max(0, Math.round(smooth));
    const emit = (ch: number[][]) => {
      if (ch.length < 2) return;
      for (let it = 0; it < passes; it++) {
        const h = ch.map((p) => p[1]);
        for (let i = 1; i < ch.length - 1; i++) ch[i][1] = 0.25 * h[i - 1] + 0.5 * h[i] + 0.25 * h[i + 1];
      }
      for (let i = 1; i < ch.length; i++) out.push(ch[i - 1][0], ch[i - 1][1], ch[i - 1][2], ch[i][0], ch[i][1], ch[i][2]);
    };
    for (const r of this.routes) {
      // the route's line, a point every half cell
      const pts: [number, number][] = [];
      for (let i = 0; i + 3 < r.pts.length; i += 2) {
        const L = Math.hypot(r.pts[i + 2] - r.pts[i], r.pts[i + 3] - r.pts[i + 1]);
        const n = Math.max(1, Math.ceil(L / (CELL_SIZE / 2)));
        for (let j = i === 0 ? 0 : 1; j <= n; j++) pts.push([r.pts[i] + ((r.pts[i + 2] - r.pts[i]) * j) / n, r.pts[i + 1] + ((r.pts[i + 3] - r.pts[i + 1]) * j) / n]);
      }
      // along it, the runs of path under each point; a run goes on into the next point's run that lives at the same
      // time — a chain per time the way was a path
      let live: { run: PathRun; chain: number[][] }[] = [];
      for (const [x, z] of pts) {
        const runs = at.get(colKey(wrapCell(Math.floor(x / CELL_SIZE)), wrapCell(Math.floor(z / CELL_SIZE)))) ?? [];
        const next: { run: PathRun; chain: number[][] }[] = [];
        for (const b of runs) {
          const from = live.find((l) => l.run === b || (b.k0 <= l.run.k1 + 1 && b.k1 >= l.run.k0 - 1 && !next.some((n) => n.chain === l.chain)));
          const chain = from ? from.chain : [];
          chain.push([x, b.h, z]);
          next.push({ run: b, chain });
        }
        for (const l of live) if (!next.some((n) => n.chain === l.chain)) emit(l.chain);
        live = next;
      }
      for (const l of live) emit(l.chain);
    }
    this.lines = { key, out: Float32Array.from(out) };
    return this.lines.out;
  }

  /**
   * Every cell-slot anything was put into: how near it is to being building — the sum over `step`, capped at 1 (1 =
   * building, or as good as). What the vegetation grows AGAINST (ParliamentSpace Vegetation).
   */
  eachShare(cb: (cx: number, cz: number, k: number, share: number) => void): void {
    const c = this.cfg;
    this.merge();
    for (const col of this.cols.values()) {
      // (a joined cell-slot is building as much as a built one; one nothing was ever put into is not among `slots`)
      if (col.joined) for (const k of col.joined) if (!col.slots.has(k) && this.joinedHere(col, k)) cb(col.cx, col.cz, k, 1);
      for (const [k, cs] of col.slots) {
        if (cs.level >= 1 || this.joinedHere(col, k)) {
          cb(col.cx, col.cz, k, 1);
          continue;
        }
        const sum = this.cappedSum(cs.by);
        if (sum > 0) cb(col.cx, col.cz, k, Math.min(1, sum / c.step));
      }
    }
  }

  /** The level of a cell-slot (0 = nothing there; a joined one is 1). */
  levelAt(cx: number, cz: number, k: number): number {
    this.merge();
    const col = this.cols.get(colKey(wrapCell(cx), wrapCell(cz)));
    return (col?.slots.get(k)?.level ?? 0) || (col && this.joinedHere(col, k) ? 1 : 0);
  }

  /** Whether a cell-slot is joined (between near buildings: DensityConfig.mergeGap), not built itself. */
  joinedAt(cx: number, cz: number, k: number): boolean {
    this.merge();
    const col = this.cols.get(colKey(wrapCell(cx), wrapCell(cz)));
    return !!col && this.joinedHere(col, k);
  }

  /**
   * EVERY CELL-SLOT ONE VISITOR PUT ANYTHING INTO (the personal view, futurePresence.ts — the artist, 2026-11-22: how
   * one's own trace and influence read): their weight there (uncapped), the cell-slot's level, and whether it is
   * building BECAUSE OF THEM — `decisive` = it is building and would not be, or would be a level lower, were their
   * share taken out (the levels are a sum: taking one share out is one more call of levelOf). Read-only.
   */
  cellsOf(owner: string): { cx: number; cz: number; k: number; mine: number; level: number; decisive: boolean }[] {
    const out: { cx: number; cz: number; k: number; mine: number; level: number; decisive: boolean }[] = [];
    const o = this.owners.get(owner);
    if (o === undefined) return out;
    this.merge();
    for (const col of this.cols.values()) {
      for (const [k, cs] of col.slots) {
        const mine = cs.by.get(o);
        if (!(mine !== undefined && mine > 0)) continue;
        let decisive = false;
        if (cs.level >= 1) {
          const rest = new Map(cs.by);
          rest.delete(o);
          decisive = levelOf(rest, this.cfg, this.isPerson) < cs.level;
        }
        out.push({ cx: col.cx, cz: col.cz, k, mine, level: cs.level, decisive });
      }
    }
    return out;
  }

  /**
   * WHAT IS BEING LIVED IN: the cell-slots (by their Seed's id, and the slot) that got a sample of their own time since
   * this was last asked — the wall starts their life over (spaceModel: what is lived in does not fossilise, and a
   * place that had gone stands again when people come back to it).
   */
  takeLived(): [number, number][] {
    const out: [number, number][] = [];
    for (const [ck, ks] of this.lived) {
      const col = this.cols.get(ck);
      if (!col) continue;
      const id = seedId(col.cx, col.cz, 0);
      for (const k of ks) out.push([id, k]);
    }
    this.lived.clear();
    return out;
  }

  /**
   * A CELL-SLOT WHOSE LIFE IS OVER IS LET GO (2026-11-20; the artist: "남는 몫 0으로 해. 창 안 올리기로 했잖아. 계속
   * 변화하는 모습이어야 해, 강 바닥의 구성처럼"): with the window standing nothing ever leaves at its foot, so a place leaves
   * when its own life is over (spaceModel: its fossil has rotted away and its last parts have shrunk). Forgotten as the
   * budget forgets (maxBuilt) — what was put in, its level — and then dropped from its column altogether: the place is
   * empty, and whoever stands there later builds it anew, on a new clock. `cells`: [the column's Seed id, slot].
   * Returns how many cell-slots went.
   */
  release(cells: readonly (readonly [number, number])[]): number {
    if (!cells.length) return 0;
    const want = new Map<number, number[]>();
    for (const [id, k] of cells) {
      const l = want.get(id);
      if (l) l.push(k);
      else want.set(id, [k]);
    }
    let n = 0;
    for (const [ck, col] of this.cols) {
      const ks = want.get(seedId(col.cx, col.cz, 0));
      if (!ks) continue;
      let hit = false;
      for (const k of ks) {
        const cs = col.slots.get(k);
        if (!cs || cs.path) continue;
        if (cs.level >= 1) {
          this.markBuilt(ck, k, false);
          this.nBuilt--;
        }
        cs.by.clear();
        cs.direct = 0;
        cs.level = 0;
        // (its step is gone with it: the cells round it are read against what is left)
        if ((cs.q ?? -1) >= 0) this.settle(col, ck, cs, k);
        col.slots.delete(k);
        this.lived.get(ck)?.delete(k);
        hit = true;
        n++;
      }
      if (hit) {
        col.seed = undefined;
        this.dirty.add(ck);
      }
    }
    if (n) {
      this.built = this.built.slice(this.builtAt).filter((b) => b[2].level >= 1);
      this.builtAt = 0;
      this.stats.cellSlots -= n;
      this.stats.changes++;
      this.listDirty = true;
      this.version++;
    }
    return n;
  }

  /**
   * THE RISING WINDOW HAS PASSED (spaceModel: the thick present rises with the clock, and what is below it — and below
   * the record kept under it — is let go): everything below slot `floor` is forgotten — what was put in, what was
   * built, the paths, the joins. A BUILDING THAT STILL STANDS ACROSS THE FLOOR IS KEPT WHOLE (its size is read from
   * all that was stayed in it, from its first slot: cut at the floor it would be rebuilt smaller while people are
   * still in it) — but no further down than `hard`. Returns how many cell-slots went.
   */
  dropBelow(floor: number, hard = floor - 60): number {
    const c = this.cfg;
    let n = 0, paths = false;
    for (const [ck, col] of this.cols) {
      // the first slot of the building that reaches the floor, if one does
      let cut = floor;
      const ks: number[] = [];
      for (const [k, cs] of col.slots) if (cs.level >= 1) ks.push(k);
      if (col.joined) for (const k of col.joined) ks.push(k);
      if (ks.length) {
        ks.sort((p, q) => p - q);
        let from = ks[0], prev = ks[0];
        for (let i = 1; i <= ks.length; i++) {
          if (i < ks.length && (ks[i] - prev - 1) * c.slotSec <= Math.max(0, c.gapSec)) {
            prev = ks[i];
            continue;
          }
          if (from < floor && prev >= floor) cut = Math.max(hard, from);
          if (i < ks.length) from = prev = ks[i];
        }
      }
      let hit = false;
      for (const [k, cs] of col.slots) {
        if (k >= cut) continue;
        if (cs.level >= 1) this.nBuilt--;
        if (cs.path) paths = true;
        cs.level = 0; // (the queue of what was built skips it)
        cs.by.clear();
        col.slots.delete(k);
        this.builtIn.get(k)?.delete(ck);
        hit = true;
        n++;
      }
      if (col.joined) {
        for (const k of col.joined) {
          if (k >= cut) continue;
          col.joined.delete(k);
          this.joinedIn.get(k)?.delete(ck);
          hit = true;
        }
      }
      const lived = this.lived.get(ck);
      if (lived) for (const k of lived) if (k < cut) lived.delete(k);
      if (hit) {
        col.seed = undefined;
        this.dirty.add(ck);
      }
    }
    for (const m of [this.builtIn, this.joinedIn]) for (const [k, set] of m) if (k < floor && !set.size) m.delete(k);
    for (const k of this.mergeDirty) if (k < hard) this.mergeDirty.delete(k);
    // (the queue of what was built keeps only what still stands, and the walkers last seen below the floor are gone:
    // both grew with every slot the window rose through — the bot server measured it, 2026-11-17)
    if (n) {
      this.built = this.built.slice(this.builtAt).filter((b) => b[2].level >= 1);
      this.builtAt = 0;
    }
    const gone = floor * Math.max(1, c.slotSec);
    for (const [o, l] of this.last) if (l.s < gone) this.last.delete(o);
    if (n) {
      this.stats.cellSlots -= n;
      this.listDirty = true;
      this.version++;
      if (paths) {
        this.pathVersion++;
        this.plates = null;
        this.lines = null;
      }
    }
    return n;
  }

  /**
   * A column's living slots and their grown levels (the time stayed adds up along a building: below), its buildings'
   * spans and its highest level; null = nothing. The one place the levels are worked out — seeds() builds the Seed
   * from it, settleLevels() reads it between samples.
   */
  private grownOf(col: Column): { ks: number[]; grown: Map<number, number>; spans: [number, number][]; top: number } | null {
    const c = this.cfg;
      const ks: number[] = [];
      let top = 0;
      for (const [k, cs] of col.slots) {
        if (cs.level < 1) continue;
        ks.push(k);
        if (cs.level > top) top = cs.level;
      }
      // the slots it is joined in (between near buildings): level 1, nobody's
      if (col.joined) {
        for (const k of col.joined) {
          if (!this.joinedHere(col, k)) continue;
          ks.push(k);
          if (top < 1) top = 1;
        }
      }
      if (!ks.length) return null;
      ks.sort((p, q) => p - q);
      // THE TIME STAYED ADDS UP ALONG A BUILDING (the artist, 2026-11-15: "건물이 일정 수준 이상으로 안 커지는 건
      // 어떡함?"). A slot holds what was put into it at its own time — and time moves on: however long people stay,
      // each slot gets about the same, so no slot ever passed the second or third level; staying made a building
      // taller, never larger. Now a slot's level is read from everything put into its building UP TO IT (the run of
      // slots it stands in, from the run's first slot): the longer a building has been stayed in, the larger it is
      // built — up to `maxLevel`. A function of the sums below it, so the order of writing still does not matter.
      const grown = new Map<number, number>();
      const ratio = Math.max(1.01, c.ratio);
      let total = 0;
      const levelUpTo = (k: number): number => {
        const cs = col.slots.get(k);
        if (cs) total += this.cappedSum(cs.by);
        const own = Math.max(1, cs?.level ?? 0);
        const lv = total >= c.step ? Math.min(Math.round(c.maxLevel), 1 + Math.floor(Math.log(total / c.step) / Math.log(ratio) + 1e-9)) : 1;
        return Math.max(own, lv);
      };
      // …AND THE WHOLE BUILDING IS BUILT TO IT (the artist, 2026-11-15, a screenshot: "난데없이 허공에 이딴 게 생김").
      // Read slot by slot, only a building's LATER slots were large — and later is higher: a tower with a head several
      // times its width, which then fused into one block in mid-air. A building has one size: what was stayed in it in
      // all (its run of slots), for every slot of it. It is rebuilt larger, whole, when that passes a level.
      const spans: [number, number][] = [];
      let from = ks[0], prev = ks[0];
      let run: number[] = [ks[0]];
      let runLevel = levelUpTo(ks[0]);
      const close = () => {
        for (const k of run) grown.set(k, runLevel);
      };
      for (let i = 1; i <= ks.length; i++) {
        // the next living slot continues the building when the empty time between is no longer than gapSec
        if (i < ks.length && (ks[i] - prev - 1) * c.slotSec <= Math.max(0, c.gapSec)) {
          prev = ks[i];
          run.push(prev);
          runLevel = Math.max(runLevel, levelUpTo(prev));
          continue;
        }
        spans.push([from * c.slotSec, (prev + 1) * c.slotSec - 0.001]);
        close();
        if (i < ks.length) {
          from = prev = ks[i];
          total = 0; // (a new building: it begins small again)
          run = [prev];
          runLevel = levelUpTo(prev);
        }
      }
      for (const lv of grown.values()) if (lv > top) top = lv;
    return { ks, grown, spans, top };
  }

  /**
   * A SLOT WHOSE LEVEL ROSE HAS ITS CLOCK BEGIN AGAIN (spaceModel bornT: "one built MORE is built anew"): against the
   * levels as last read, the slots risen take the latest time a sample touched this column since (`wSince` — within a
   * tick of the sample itself while the wall runs; on a replay, spaceModel reads the levels every few seconds of the
   * log, so it is as near).
   */
  private noteRises(col: Column, ck: number, grown: Map<number, number>): void {
    const was = col.grown;
    if (was && col.wSince !== undefined) {
      for (const [k, lv] of grown) {
        const old = was.get(k);
        if (old === undefined || lv <= old) continue;
        const cs = col.slots.get(k);
        if (cs && cs.level >= 1 && !(cs.wRise! >= col.wSince)) {
          cs.wRise = col.wSince;
          col.seed = undefined;
          this.dirty.add(ck);
          this.listDirty = true;
        }
      }
    }
    col.grown = grown;
    col.wSince = undefined;
  }

  /**
   * THE LEVELS OF THE COLUMNS TOUCHED SINCE THE LAST READING, READ NOW (noteRises). The same reading whether the wall
   * reads every tick or a load reads the log every few seconds (spaceModel ensureSeeds): what joins is closed first
   * (merge — a building's run may bridge a gap through a joined slot), then each touched column's levels. No Seeds
   * are made.
   */
  settleLevels(): void {
    this.merge();
    for (const ck of this.touched) {
      const col = this.cols.get(ck);
      if (!col) continue;
      const g = this.grownOf(col);
      if (g) this.noteRises(col, ck, g.grown);
      else {
        col.grown = undefined;
        col.wSince = undefined;
      }
    }
    this.touched.clear();
  }

  /**
   * THE ORIGINS OF A COLUMN'S SLOTS (Seed.w0 / wRise): a built slot's own; a joined slot's the latest origin of the built
   * cells it joins (within the merge gap, in its slot) — it is there because of them.
   */
  private originsOf(col: Column, ks: readonly number[]): { w0: Map<number, number>; wRise: Map<number, number> } {
    const w0 = new Map<number, number>(), wRise = new Map<number, number>();
    const G = Math.round(this.cfg.mergeGap ?? 0);
    for (const k of ks) {
      const cs = col.slots.get(k);
      if (cs && cs.level >= 1) {
        if (cs.w0 !== undefined) w0.set(k, cs.w0);
        if (cs.wRise !== undefined) wRise.set(k, cs.wRise);
        continue;
      }
      let best: number | undefined;
      for (let a = -G; a <= G; a++) {
        for (let b = -G; b <= G; b++) {
          if (!a && !b) continue;
          const ncs = this.cols.get(colKey(wrapCell(col.cx + a), wrapCell(col.cz + b)))?.slots.get(k);
          if (ncs && ncs.level >= 1 && ncs.w0 !== undefined && !(best! >= ncs.w0)) best = ncs.w0;
        }
      }
      if (best !== undefined) w0.set(k, best);
    }
    return { w0, wRise };
  }

  /** One Seed per ground cell that has anything: its runs of slots at level ≥ 1, its mass from its highest level. */
  seeds(): Seed[] {
    this.settleLevels();
    if (!this.listDirty) return this.list;
    const c = this.cfg;
    for (const ck of this.dirty) {
      const col = this.cols.get(ck)!;
      const g = this.grownOf(col);
      if (!g) {
        col.seed = null;
        continue;
      }
      const { ks, grown, spans, top } = g;
      const origins = this.originsOf(col, ks);
      // who built it: every visitor of its living slots, first and last slot time, weight (capped per slot)
      const who = new Map<number, Contributor>();
      for (const k of ks) {
        if (!((col.slots.get(k)?.level ?? 0) >= 1)) continue; // (joined: nobody's)
        for (const [o, a] of col.slots.get(k)!.by) {
          const t = k * c.slotSec, amt = Math.min(a, this.capOf(o));
          const w = who.get(o);
          if (w) {
            w.first = Math.min(w.first, t);
            w.last = Math.max(w.last, t + c.slotSec);
            w.amount += amt;
          } else who.set(o, { o: this.names[o], first: t, last: t + c.slotSec, amount: amt });
        }
      }
      col.seed = {
        // the cell's own id, whenever it began: what is written above or below later does not reshuffle its parts
        id: seedId(col.cx, col.cz, 0),
        material: "concrete",
        role: "worker",
        x: (col.cx + 0.5) * CELL_SIZE,
        z: (col.cz + 0.5) * CELL_SIZE,
        t0: spans[0][0],
        t1: spans[spans.length - 1][1],
        spans,
        mass: Math.min(MASS_MAX, c.mass * Math.pow(Math.max(1, c.massRatio), top - 1)),
        who: [...who.values()],
        levels: grown,
        w0: origins.w0,
        wRise: origins.wRise,
        // (the mass of each slot's parts: its own level's — seeds.ts massAt)
        // (never more than MASS_MAX — the old fold's ceiling: the parts' size and number follow it, and a factor per
        // level is an exponent)
        masses: new Map(ks.map((k) => [k, Math.min(MASS_MAX, c.mass * Math.pow(Math.max(1, c.massRatio), (grown.get(k) ?? 1) - 1))] as const)),
        // (a joined cell-slot was never lived in: its gathering is whole)
        ...((c.liveAt ?? 0) > 0 ? { gather: new Map(ks.map((k) => [k, (col.slots.get(k)?.level ?? 0) >= 1 ? Math.round(this.gatherOf(col.slots.get(k)!) * 4) / 4 : 1] as const)) } : {}),
      };
    }
    this.dirty.clear();
    this.list = [];
    for (const col of this.cols.values()) if (col.seed) this.list.push(col.seed);
    this.listDirty = false;
    return this.list;
  }
}
