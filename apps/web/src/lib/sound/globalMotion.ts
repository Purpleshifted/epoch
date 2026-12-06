/**
 * sound/globalMotion.ts — THE ROOM'S SOUND MOVES (the artist, 2026-12-03, at the show: "글로벌 사운드도 화성변화나 변주, 폭넓은
 * 옥타브 폭 등 지금보다 동적이었으면 좋겠음"). The room played every present person's motif the same way every bar, each in
 * their own key and all in one low register. Four things now move it, each with its own knob, each 0 = as it was:
 *
 *   HARMONY    a progression under the whole room: a chord every few bars, eight to a section, the last the dominant, so a
 *              section comes home; odd sections may leave for a related key and the next returns. The key is the one
 *              nearest the people present (tonality.ts bestKey). `harmony` is how many of the voices follow it, and how
 *              firmly — the rest stay in their own key, as before.
 *   VARIATION  a person's motif comes back changed from phrase to phrase: carried to another degree, turned upside down,
 *              backwards, shifted in the bar, thinned, or with a passing note — and sometimes it rests. It starts from the
 *              motif itself, so it is still that person's.
 *   RANGE      the voices spread over octaves: the heaviest stay at the bottom, the lighter go up, and who is where moves
 *              slowly. What is above the low register has a filter and a softer tone of its own (global.ts highs).
 *   SWELL      three groups of people rise and fall in turn.
 *
 * Pure and deterministic in the bar, the epoch and the people, so every wall plays the same.
 */

import { diatonicChord, worldKey, type PlaceChord, type WorldKey } from "./harmony";
import { hashString, rng, type Motif } from "./motif";

export interface MotionParams {
  /** 0..1: how many voices follow the room's progression, and how firmly. 0 = everyone in their own key. */
  harmony: number;
  /** Bars a chord lasts. */
  harmonyBars: number;
  /** 0..1: how often a section leaves for another key. */
  modulate: number;
  /** 0..1: how much a motif is changed from phrase to phrase. */
  vary: number;
  /** Bars a variation lasts. */
  varyBars: number;
  /** Octaves the voices spread upwards over. */
  octaveSpan: number;
  /** The level of what is above the low register, and its low-pass (Hz). */
  highLevel: number;
  highCut: number;
  /** 0..1: how deep the groups rise and fall, and over how many bars. */
  swell: number;
  swellBars: number;
}

export const NO_MOTION: MotionParams = { harmony: 0, harmonyBars: 4, modulate: 0, vary: 0, varyBars: 4, octaveSpan: 0, highLevel: 0.5, highCut: 1800, swell: 0, swellBars: 16 };
/** A place to start listening from (the sound page's button). */
export const MOTION_START: MotionParams = { harmony: 0.75, harmonyBars: 3, modulate: 0.5, vary: 0.6, varyBars: 4, octaveSpan: 4, highLevel: 0.45, highCut: 1800, swell: 0.6, swellBars: 14 };

const CHORDS_PER_SECTION = 8;
/** Where an away section goes: a fifth up, a fifth down, a whole tone, a minor third up or down, a major third down. */
const AWAY = [7, 5, 2, 3, 9, 8] as const;
const mod = (n: number, m: number) => ((n % m) + m) % m;
const unit = (s: string) => rng(hashString(s))();

export interface RoomChord {
  key: WorldKey;
  chord: PlaceChord;
  /** Which chord of its section (0 … 7), and the section. */
  at: number;
  section: number;
}

/** The room's key and chord at a bar. `home` is the key nearest the people present. */
export function roomChord(epochMs: number, bar: number, home: WorldKey, p: Pick<MotionParams, "harmonyBars" | "modulate">): RoomChord {
  const n = Math.floor(bar / Math.max(1, Math.round(p.harmonyBars)));
  const section = Math.floor(n / CHORDS_PER_SECTION);
  const at = mod(n, CHORDS_PER_SECTION);
  // (an even section is at home: what leaves comes back)
  const r = rng(hashString(`room:${epochMs}:${section}`));
  const leaves = section % 2 !== 0 && r() < p.modulate;
  const root = leaves ? mod(home.root + AWAY[Math.floor(r() * AWAY.length)], 12) : home.root;
  const key: WorldKey = { root, mode: home.mode, degrees: [0] };
  const line = worldKey(`room:${epochMs}:${section}`).degrees;
  const degree = at === 0 ? 0 : at === CHORDS_PER_SECTION - 1 ? 4 : line[at];
  const classes = diatonicChord(key.mode, degree, 4).map((t) => mod(key.root + t, 12));
  return { key, chord: { band: -1, degree, classes, rootClass: mod(key.root + key.mode.intervals[degree], 12) }, at, section };
}

/** Whether this person follows the room's progression in this section (a share of them, not always the same ones). */
export function followsRoom(o: string, section: number, harmony: number): boolean {
  return harmony > 0 && unit(`follow:${o}:${section}`) < harmony;
}

/** A person's motif as it comes back in this phrase; null = it rests this bar. `len`: how long its notes are held. */
export function varied(m: Motif, bar: number, p: Pick<MotionParams, "vary" | "varyBars">): { m: Motif; len: number } | null {
  const v = Math.max(0, Math.min(1, p.vary));
  if (v <= 0) return { m, len: 1 };
  const phrase = Math.floor(bar / Math.max(1, Math.round(p.varyBars)));
  const r = rng(hashString(`vary:${m.id}:${phrase}`));
  // (a rest is of one bar, so it is drawn per bar — never the first of a phrase)
  if (mod(bar, Math.max(1, Math.round(p.varyBars))) !== 0 && unit(`rest:${m.id}:${bar}`) < v * 0.22) return null;
  let degrees = m.degrees.slice();
  let onsets = m.onsets.slice();
  if (r() < v * 0.75) {
    const by = [-3, -2, -1, 1, 2, 3, 4][Math.floor(r() * 7)];
    degrees = degrees.map((d) => d + by);
  } else r();
  if (r() < v * 0.45) degrees = degrees.map((d) => 2 * degrees[0] - d);
  if (r() < v * 0.4) degrees.reverse();
  if (r() < v * 0.5) {
    const by = 1 + Math.floor(r() * (m.steps - 1));
    onsets = onsets.map((x) => mod(x + by, m.steps)).sort((a, b) => a - b);
  } else r();
  const pick = r();
  if (pick < v * 0.3 && degrees.length > 2) {
    // thinned: the first and the last
    degrees = [degrees[0], degrees[degrees.length - 1]];
    onsets = [onsets[0], onsets[onsets.length - 1]];
  } else if (pick > 1 - v * 0.35) {
    // a passing note in the widest gap
    let gi = 0, gap = 0;
    for (let i = 0; i < onsets.length; i++) {
      const g = (i + 1 < onsets.length ? onsets[i + 1] : m.steps) - onsets[i];
      if (g > gap) [gi, gap] = [i, g];
    }
    if (gap >= 2) {
      const next = degrees[gi + 1] ?? degrees[0];
      onsets.splice(gi + 1, 0, onsets[gi] + Math.floor(gap / 2));
      degrees.splice(gi + 1, 0, Math.round((degrees[gi] + next) / 2) + (degrees[gi] === next ? 1 : 0));
    }
  }
  const lens = [0.55, 1, 1, 1.5];
  const len = 1 + (lens[Math.floor(r() * lens.length)] - 1) * v;
  return { m: { ...m, degrees, onsets }, len };
}

/** How many octaves up this person sings now. `rank`: 0 = the heaviest present … 1 = the lightest. */
export function octaveUp(o: string, rank: number, bar: number, p: Pick<MotionParams, "octaveSpan" | "varyBars">): number {
  const span = Math.max(0, p.octaveSpan);
  if (span <= 0) return 0;
  // (who is where moves slowly: every fourth phrase, half of it their weight's and half of it drawn)
  const turn = Math.floor(bar / (4 * Math.max(1, Math.round(p.varyBars))));
  const u = 0.5 * Math.max(0, Math.min(1, rank)) + 0.5 * unit(`oct:${o}:${turn}`);
  // (the heaviest keeps the ground; the rest lean to the low side, so the mass stays a mass with voices above it)
  return rank <= 0 ? 0 : Math.min(Math.round(span), Math.floor(Math.pow(u, 1.8) * (span + 0.999)));
}

/** 0..1: where the group this person is in stands in its rise and fall. */
export function swellOf(o: string | null, bar: number, p: Pick<MotionParams, "swellBars">): number {
  const group = o === null ? 0 : hashString(`swell:${o}`) % 3;
  const bars = Math.max(2, p.swellBars);
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * (bar / bars + group / 3));
}
