/**
 * THE LOOK IN ONE KIND OF PIXEL (the artist, 2026-11-29: "왜 화면 픽셀 배율 따라서 화면이 이렇게 많이 바뀌어? 렌더 옵션
 * 그대로면 해상도만 바뀌어야 하는 거 아니야????"). Whatever is drawn at a size in pixels — the floor of a point (a GPU
 * draws none under one pixel), the depth of field's blur, the AO's denoising, the far greenery's blur, the bloom's
 * reach — was drawn in DEVICE pixels, so at a pixel ratio of 2 each covered a quarter of what it did at 1:
 * the finest plant dots a quarter as much green, the blur half as wide. Now each is sized in
 * LOOK pixels — one CSS pixel, the exhibition wall's own (ui=0 draws at a ratio of 1, so the wall is as it was) — and drawn
 * k = (device pixels per look pixel) wide: the renderer's pixel ratio. A hero still, drawn at its own ratio, gets its own
 * k the same way (this was hero.fx, a ratio over the hero mode's 2 — now one rule for the screen and the still).
 * Lines (three's LineSegments2) and three's own points without size attenuation are sized in CSS pixels already. NOT
 * the grain: its cell stays one device pixel, the finest, at any ratio and in a hero still — more grains, never larger
 * (the artist, 2026-11-29: "그레인 알갱이 두 배 되는 건 별로다", "히어로샷에서도 … 커지는 건 의도랑 다른듯" — StillNoise).
 */

import type * as THREE from "three";

/** The pixel ratio the look is set at: one device pixel per CSS pixel (the exhibition wall's). */
export const LOOK_DPR = 1;

/** Device pixels per look pixel for a renderer (its pixel ratio over LOOK_DPR). */
export function lookPx(gl: Pick<THREE.WebGLRenderer, "getPixelRatio">): number {
  return Math.max(0.25, gl.getPixelRatio() / LOOK_DPR);
}

/** The ratio r3f gives a Canvas for its `dpr` prop (react-three-fiber calculateDpr), over LOOK_DPR — for what is set as a
 *  prop at render (the bloom's levels), before the renderer has it. */
export function lookPxOf(dpr: number | [number, number]): number {
  const device = typeof window !== "undefined" ? (window.devicePixelRatio ?? 2) : 1;
  const r = Array.isArray(dpr) ? Math.min(Math.max(dpr[0], device), dpr[1]) : dpr;
  return Math.max(0.25, r / LOOK_DPR);
}
