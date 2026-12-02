/**
 * THE FUTURE ON A LAYER OF ITS OWN (the artist, 2026-11-27: "미래랑 현재는 거리 따라 lod/흐림/뭉침 적용하는 정도 따로
 * 조절 가능하게"): the scan's residue (FutureResidue.tsx) is drawn on FUTURE_LAYER. Under the photograph (InkPaper.tsx)
 * that layer is left out of the scene the photograph softens by depth and drawn over the composed frame instead — its
 * thinning, growing and softening by distance are its own, in its shader — hidden where the present stands nearer (the
 * scene's depth, handed over in `presentDepth` for that pass only). Without the photograph the camera sees the layer
 * with the rest, in one pass, and the depth test does the hiding.
 */

import * as THREE from "three";
import { isCoarsePointer } from "@/lib/parliament/tilt";

/** (2 is InkPaper's EXPOSURE_LAYER, 5 the pictograms' PICTO_LAYER) */
export const FUTURE_LAYER = 6;

/** While InkPaper draws FUTURE_LAYER: the present's depth (the scene's, as the photograph saw it), the drawing buffer's
 *  size, and uOcclude 1 — the residue's shaders drop what lies behind it. 0 at every other time. Shared by reference
 *  with the residue's materials. */
export const presentDepth = {
  uPresentDepth: { value: null as THREE.Texture | null },
  uPresentRes: { value: new THREE.Vector2(1, 1) },
  uOcclude: { value: 0 },
};

/** THE FUTURE SOFTENED AS THE PRESENT IS (the artist, 2026-11-27: "'현재' 점의 거리 효과랑은 너무 다르게 적용되는 것
 *  같아서", "이것봐, 너무 또렷하잖아"): InkPaper draws the layer into a frame of its own and softens it by its own depth
 *  with the photograph's rule — a narrow blur everywhere, a wide one by distance — at the future's own radii (px; 0 and
 *  0 = drawn straight over the frame, sharp). Set each frame by FutureResidue while it runs (`active`). */
/** THE FUTURE ON A PHONE, LIGHTER (the artist, 2026-12-02, the show's day: "3번으로 하는 게 나을 것 같음, 전시 중인
 *  랩탑이랑 글로벌담당 맥미니 화면만 안 건드리면"): the share of the scan's residue points a reading keeps
 *  (FutureResidue buildPoolSteps). Set by usePersonalVisuals from 바탕 › 성능 · 상한 › 폰 미래 점 수 on a touch device;
 *  1 everywhere else, which is the path as it was. */
export const futurePhone = { dots: 1 };

/** Whether this page is treated as a phone — its frame ceiling (바탕 › 성능 · 상한 › 폰 …) and its lighter future
 *  (폰 미래 점 수): a touch device (isCoarsePointer), or `?phonelite=1` on any device to see it on a laptop, and
 *  `?phonelite=0` to see a phone without it. Decided once per page. (The audio path keeps its own: ?ncshare.) */
let liteDecided: boolean | null = null;
export function phoneLite(): boolean {
  if (liteDecided !== null) return liteDecided;
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search).get("phonelite");
  liteDecided = q === "1" ? true : q === "0" ? false : isCoarsePointer();
  return liteDecided;
}

export const futureInk = {
  active: false,
  narrow: 1.2,
  wide: 6,
  /** One pass made with nothing in it, to have its frame, programs and buffers ready before the future first comes (a
   *  phone — FutureResidue sets it when it is made; InkPaper clears it). The artist's iPhone, 2026-12-02: the page froze
   *  ~13 s the moment the future first showed. */
  warm: false,
};

/** The GLSL half of it (a fragment shader's): the uniforms, and the test, first thing in main(). */
export const PRESENT_DEPTH_GLSL = /* glsl */ `
uniform sampler2D uPresentDepth;
uniform vec2 uPresentRes;
uniform float uOcclude;
bool behindPresent() {
  return uOcclude > 0.5 && texture2D(uPresentDepth, gl_FragCoord.xy / uPresentRes).r < gl_FragCoord.z - 0.000002;
}`;
