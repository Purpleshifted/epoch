/**
 * THE SCENE HELD WHILE A STILL IS DRAWN (the artist, 2026-11-29: "렌더할 때 자꾸 움직이는 상태에서 정적샷도 찍으니까 이게
 * 중간에 메모리가 나가버리는 경우가 종종 있는 거 같은데, 렌더 일단 시작하면 그 장면만 따오게 가능한가?"). From the moment a
 * hero still begins (HeroShot's shot) until its PNG is out, the scene is the one of that moment:
 *   - the frame's clock stands (r3f's: every frame's delta is 0 — the plants' wander and flow, the dandelions, the
 *     sun's drift, every easing — StillHold in ParliamentSpace);
 *   - what reads the wall clock for its look reads it here instead (sceneNow / scenePerf: the fossil's growth and
 *     morph, the arrivals, the future layer's life, the fade of a fossil remade, the thread's pulses);
 *   - nothing new comes onto the screen: the space worker's results and the fossil's chunks are kept, not applied, and
 *     no new compute is asked for (SpaceWorld) — new geometry put on the GPU at the still's size, on top of the still's
 *     own buffers, is what ran it out of memory;
 * and when the PNG is out all of it goes on from where the world is by then: what was kept is applied, the clocks read
 * the wall clock again (the time held is not taken out — the world is real time). Only this tab: nothing is shared
 * (not the world clock's rate, which every tab reads).
 */

export const still = { on: false };
let wallAt = 0;
let perfAt = 0;
let heldWorld: number | null = null;

/** Holds the scene (on) or lets it go (off). */
export function setStill(on: boolean): void {
  if (on && !still.on) {
    wallAt = Date.now();
    perfAt = performance.now();
  }
  if (!on) heldWorld = null;
  still.on = on;
}

/** Date.now() as the scene's look reads it: standing while a still is drawn. */
export function sceneNow(): number {
  return still.on ? wallAt : Date.now();
}

/** performance.now() as the scene's look reads it: standing while a still is drawn. */
export function scenePerf(): number {
  return still.on ? perfAt : performance.now();
}

/** A world-clock reading (worldClock.ts) as the scene's look reads it: the one at the hold's start while it stands. */
export function sceneWorld(read: () => number): number {
  if (!still.on) return read();
  if (heldWorld === null) heldWorld = read();
  return heldWorld;
}
