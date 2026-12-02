"use client";
/**
 * usePersonalVisuals — the Leva folder "개인뷰 비주얼" (V2): what the player view adds on top of the ground so the
 * visitor's effect on it lands, and what stands in the frame — switchable, so the artist compares versions
 * (docs/session-logic.md §12).
 *   look        브루털: black, white, one green, hard edges, no fog / glow / grid (2026-11-01); 부드러움: what it was
 *   footprint   the end screen's record card: its footprint map (FootprintMap)
 *   card        the specimen card the record card leads on to (SpecimenCard, lib/parliament/plate.ts — 2026-11-21): its
 *               first paper and the way it first stands (the visitor picks both)
 *   grass       how the grass reacts to the walker at once and how it is drawn (DitherGround, NatureCloud)
 *   marks       the others, the concrete (Marks.tsx, lib/parliament/marks.ts), the seed heads the answers left
 *               (Dandelions.tsx); the paths stay on the ground (PathLines)
 *   street      길거리 (2026-11-22, a trial behind a switch; docs/street-feel.md): the others as walking point silhouettes
 *               (PointPeople.tsx), the eye at a person's height, a depth fog in the brutal look — off = the look as it was
 */

import { useEffect, useMemo, useState } from "react";
import { folder, useControls } from "leva";
import type { PlateOrient, PlateTheme } from "@/lib/parliament";
import type { GrassMode } from "./NatureCloud";
import { DEFAULT_PEOPLE, type PeopleLook } from "./PointPeople";
import { setStreetGround } from "./streetLook";
import type { LogPlace } from "./StreetHud";
import type { InkPaperLook } from "./InkPaper";
import { savable } from "./levaSave";
import { useParliamentVersion } from "./version";
import { detailKnobsListed, newLook } from "./mobileLab";
import { useBaseKnobs } from "./labKnobsBase";
import { useBotPresentKnobs } from "./labKnobsBotPresent";
import { useScanPresentKnobs, type LogLeftStyle } from "./labKnobsScanPresent";
import { futurePhone, phoneLite } from "./futureLayer";
import { diagOn, diagShared } from "./diag";

export type Look = "brutal" | "soft";
export type GrassStyle = "field" | "dither" | "squares" | "dots";
export type ConcreteStyle = "lines" | "outline";

export interface GrassVisual {
  mode: GrassMode;
  /** World radius of the quick stress around each step, and how much it adds per second at the centre. */
  reactRadius: number;
  dose: number;
  /** How often (s) the trail is fed and the near cells laid out, and how far around the walker they reach. */
  nearEvery: number;
  nearRadius: number;
  /** A3: the walker's own folded stress × this. */
  mineGain: number;
  /** The vertical spread of the grass points (1 = the old spread). */
  thick: number;
  /** How it is drawn: a plain field (no pixels), a dithered field, hard square points, or the old soft dots. */
  style: GrassStyle;
  color: string;
  /** Dither: the size of a dot (CSS px), the density ×, and the radius of the lit circle (world). */
  ditherPx: number;
  density: number;
  radius: number;
  /** Square points: their size. */
  squareSize: number;
}

export interface MarksVisual {
  others: { on: boolean; size: number; height: number; bright: number; recentSec: number; halo: number; haloStrength: number; fog: boolean; pulseHz: number; holdSec: number; snap: boolean; square: boolean };
  concrete: { on: boolean; height: number; bright: number; radius: number; style: ConcreteStyle; outlineScale: number };
  burst: { on: boolean; count: number; reach: number; lifeSec: number; dot: number };
  on: boolean;
}

export interface CardVisual {
  /** The paper the card first shows on (the visitor picks; the print is in one ink on that paper). */
  theme: PlateTheme;
  /** Which way the card first stands (54 × 86 or 86 × 54 mm; the visitor picks). */
  orient: PlateOrient;
}

/** 길거리 (2026-11-22): what the street trial switches on; `on` false = nothing of it runs. */
export interface StreetVisual {
  on: boolean;
  /** The others as walking point silhouettes (PointPeople) in place of the squares. */
  people: boolean;
  look: PeopleLook;
  /** THE OLD VIEW'S PART OF IT (2026-11-27): the others as pictograms with their interaction, in the old black view and
   *  under its own camera — its own switch (개인뷰 비주얼 › 봇: 픽토그램 + 인터랙션), never on where `on` is. */
  partial: boolean;
  partialLook: PeopleLook;
  /** The eye at a person's height just behind the walker, looking level. */
  eye: { on: boolean; height: number; back: number; look: number };
  /** A black depth fog in the brutal look (the 화면 folder's near / far). */
  fog: boolean;
  /** The walker's speed (world/s; 7 as it was — a person walks 1.4, a bot 2.2). */
  walkSpeed: number;
  /** 시야 반경 (2026-11-22 evening): the fog pulled in to this radius (world) — beyond it nothing shows, like a night street. */
  view: { on: boolean; radius: number };
  /** 방향 말: a line of words for the nearest one between the eye's reach and this radius (world), every so often. */
  hints: { on: boolean; radius: number; everySec: number };
  /** Where the log stands: "auto" = with the eye at a person's height, a left column on a laptop and a top strip on a phone. */
  logPlace: LogPlace | "auto";
  /** The record's look (scan (present) › 기록): on the left a floating box or the long panel; width (screen %, 0 = the
   *  shape's own), the box's lines and its top's fade. */
  log: { leftStyle: LogLeftStyle; widthPct: number; lines: number; fade: number };
  /** 흰 바탕 (오가닉): the personal view on paper (streetLook.ts). */
  paper: boolean;
  /** 먹과 종이: the finish pass (InkPaper). */
  ink: InkPaperLook;
}



export interface PersonalVisuals {
  look: Look;
  footprint: boolean;
  card: CardVisual;
  grass: GrassVisual;
  marks: MarksVisual;
  street: StreetVisual;
  /** The frame's ceiling (바탕 › 성능 · 상한): read by the lab's look only (ParliamentScene, behind newLook()). */
  frame: FrameCeiling;
}

/** The most the drawing may cost: its resolution (device pixel ratio) and its frames a second (60 = no ceiling). */
export interface FrameCeiling {
  maxDpr: number;
  maxFps: number;
}

const ROOT = "개인뷰 비주얼";

const LOOK_OPTIONS: Record<string, Look> = {
  "브루털 — 검정·흰색·초록, 안개·빛번짐·격자 없음": "brutal",
  "부드러움 — 11/1 이전 (안개, 빛점, 격자)": "soft",
};


const GRASS_STYLES: Record<string, GrassStyle> = {
  "면 — 픽셀 없이 밀도만큼 밝은 초록": "field",
  "디더 면 — 땅 전체가 초록·검정 두 값": "dither",
  "네모 점 — 점구름, 단색, 각진 점": "squares",
};

const CARD_THEMES: Record<string, PlateTheme> = {
  "흰 바탕 — 인쇄(열전사)와 같음": "paper",
  "검은 바탕": "screen",
};

const CARD_ORIENTS: Record<string, PlateOrient> = {
  "세로 — 54 × 86 mm": "portrait",
  "가로 — 86 × 54 mm": "landscape",
};

const CONCRETE_STYLES: Record<string, ConcreteStyle> = {
  "외곽선 — 건물의 테두리와 칸의 줄눈만, 속은 비침": "outline",
  "세로선 — 칸마다 1 px 선이 화면 위로": "lines",
};

export function usePersonalVisuals(): PersonalVisuals {
  const isV2 = useParliamentVersion() === "v2";
  const v2 = () => isV2;
  const detail = () => isV2 && detailKnobsListed();
  // THE PERSONAL VIEW'S OWN GROUP: what the rehearsal and the exhibition list (판, the card, the footprint map); the
  // black look's detail folders are kept (their saves apply) but listed only behind ?knobs=all (the artist, 2026-11-23:
  // "rehearsal 에 속하는 mobile 에서는 이런 세세한 레바까지는 안 뜨게")
  const c0 = useControls(
    ROOT,
    savable(ROOT, {
      look: { options: LOOK_OPTIONS, value: "brutal" as Look, label: "판", render: v2 },
      // (hidden since 2026-11-22: white paper only — the card is always white; its saved value stays)
      cardTheme: { options: CARD_THEMES, value: "paper" as PlateTheme, label: "표본 카드 바탕 (처음; 관객이 바꿀 수 있음)", render: () => false },
      cardOrient: { options: CARD_ORIENTS, value: "portrait" as PlateOrient, label: "표본 카드 방향 (처음; 관객이 바꿀 수 있음)", render: v2 },
      footprint: { value: true, label: "퇴장 화면 발자국 지도", render: v2 },
      // A PART OF THE LAB BROUGHT INTO THE OLD VIEW (the artist, 2026-11-27: "이전버전의 리허설에서 봇을 상자가 아니라
      // 픽토그램+그것과의 인터랙션 되도록 부분도입해봐 (레바로 끄고 켤 수 있게)"): the others as the moving pictograms with
      // what happens between them and me, in place of the squares — nothing else of the lab's look. Off as saved before;
      // listed only where the old view is drawn (not on the lab's pages, which have the pictograms already).
      botPicto: { value: false, label: "봇: 픽토그램 + 인터랙션 (부분 도입)", render: () => isV2 && !newLook() },
      botPictoSize: { value: 1, min: 0.5, max: 4, step: 0.1, label: "봇 픽토그램 크기 ×", render: (get: (path: string) => unknown) => isV2 && !newLook() && get(`${ROOT}.botPicto`) === true },
      "브루털 (검은 바탕)": folder({
        grassStyle: { options: GRASS_STYLES, value: "field" as GrassStyle, label: "풀", render: v2 },
        grassColor: { value: "#2f8f3f", label: "풀 색", render: v2 },
        ditherPx: { value: 2, min: 1, max: 8, step: 1, label: "디더: 점 크기 (px)", render: v2 },
        grassDensity: { value: 1, min: 0.2, max: 2.5, step: 0.05, label: "면·디더: 밀도 ×", render: v2 },
        grassRadius: { value: 22, min: 8, max: 40, step: 1, label: "면·디더: 보이는 원 반경 (월드)", render: v2 },
        squareSize: { value: 0.16, min: 0.04, max: 0.6, step: 0.01, label: "네모 점: 크기", render: v2 },
        concreteStyle: { options: CONCRETE_STYLES, value: "outline" as ConcreteStyle, label: "콘크리트", render: v2 },
        outlineScale: { value: 1, min: 0.25, max: 6, step: 0.25, label: "외곽선: 높이 × 슬래브", render: v2 },
        otherSquare: { value: 0.8, min: 0.2, max: 2, step: 0.05, label: "타인 네모 크기", render: v2 },
      }, { render: detail }),
      "응답의 터짐": folder({
        burstOn: { value: true, label: "켜기", render: v2 },
        burstCount: { value: 70, min: 5, max: 400, step: 5, label: "점 수", render: v2 },
        burstReach: { value: 2.6, min: 0.3, max: 10, step: 0.1, label: "퍼지는 거리 (월드)", render: v2 },
        burstLife: { value: 1.2, min: 0.2, max: 5, step: 0.1, label: "지속 (s)", render: v2 },
        burstDot: { value: 0.07, min: 0.02, max: 0.4, step: 0.01, label: "점 크기 (월드)", render: v2 },
      }, { render: detail }),
      "타인 — 땅 위의 빛점 (검은 바탕)": folder({
        othersOn: { value: true, label: "켜기", render: v2 },
        otherSize: { value: 0.5, min: 0.05, max: 3, step: 0.05, label: "심 크기 (월드, 거리로 줄어듦)", render: v2 },
        otherHalo: { value: 4, min: 0, max: 12, step: 0.5, label: "후광 크기 (심의 배수; 0 = 없음)", render: v2 },
        otherHaloStrength: { value: 0.35, min: 0, max: 1, step: 0.05, label: "후광 세기", render: v2 },
        otherHeight: { value: 0.02, min: 0, max: 6, step: 0.05, label: "높이 (월드; 0 = 격자와 같은 높이)", render: v2 },
        otherBright: { value: 0.8, min: 0.1, max: 1.5, step: 0.05, label: "밝기", render: v2 },
        otherFog: { value: true, label: "안개를 받음 (끄면 멀리서도 희미하게 빛남)", render: v2 },
        otherPulse: { value: 0, min: 0, max: 3, step: 0.1, label: "맥동 (Hz; 0 = 고정)", render: v2 },
        otherHold: { value: 4, min: 0.5, max: 20, step: 0.5, label: "자리 옮기는 간격 (s; 타인마다 ±25 % 어긋남)", render: v2 },
        otherSnap: { value: true, label: "격자 칸 가운데에 맞춤", render: v2 },
        otherRecent: { value: 10, min: 1, max: 60, step: 1, label: "흐려지는 시간 (s, 마지막 표본 뒤)", render: v2 },
      }, { render: detail }),
      "콘크리트 — 세로선 (검은 바탕)": folder({
        concreteOn: { value: true, label: "켜기", render: v2 },
        concreteHeight: { value: 40, min: 1, max: 120, step: 1, label: "선 높이 (월드)", render: v2 },
        concreteBright: { value: 0.6, min: 0.1, max: 1, step: 0.05, label: "밝기", render: v2 },
        concreteRadius: { value: 36, min: 6, max: 80, step: 1, label: "보이는 반경 (월드)", render: v2 },
      }, { render: detail }),
    }),
    { collapsed: false, order: 1 },
  );
  // THE MOBILE VIEW LAB'S GROUPS (mobileLab.ts), one file each — each asset's own session tunes its own file
  const cBase = useBaseKnobs(isV2);
  const cBot = useBotPresentKnobs(isV2);
  const cScan = useScanPresentKnobs(isV2);
  // (the street — paper, long exposure, the eye, the pictograms — only where the lab's look is drawn: the lab's pages
  // and the experiment address; the exhibition's personal view keeps its black look for comparing — mobileLab.ts newLook)
  const c = { ...c0, ...cBase, ...cBot, ...cScan, streetOn: cBase.streetOn && newLook() };
  const brutal = c.look === "brutal";
  // (the pictograms brought into the old view: only there — the lab's look has its own)
  const partial = isV2 && c.botPicto === true && !newLook();
  const grass = useMemo<GrassVisual>(
    () => ({
      mode: c.grassMode,
      reactRadius: c.reactRadius,
      dose: c.reactDose,
      nearEvery: c.nearEvery,
      nearRadius: c.nearRadius,
      mineGain: c.mineGain,
      thick: c.grassThick,
      style: brutal ? c.grassStyle : "dots",
      color: c.grassColor,
      ditherPx: c.ditherPx,
      density: c.grassDensity,
      radius: c.grassRadius,
      squareSize: c.squareSize,
    }),
    [c.grassMode, c.reactRadius, c.reactDose, c.nearEvery, c.nearRadius, c.mineGain, c.grassThick, brutal, c.grassStyle, c.grassColor, c.ditherPx, c.grassDensity, c.grassRadius, c.squareSize],
  );
  const marks = useMemo<MarksVisual>(
    () => ({
      others: {
        // the street trial's silhouettes stand in for the squares
        on: c.othersOn && !(c.streetOn && c.streetPeople) && !partial,
        size: brutal ? c.otherSquare : c.otherSize,
        height: brutal ? 0.2 : c.otherHeight,
        bright: c.otherBright,
        recentSec: c.otherRecent,
        halo: c.otherHalo,
        haloStrength: c.otherHaloStrength,
        fog: c.otherFog,
        pulseHz: brutal ? 0 : c.otherPulse,
        holdSec: c.otherHold,
        snap: c.otherSnap,
        square: brutal,
      },
      concrete: { on: c.concreteOn, height: c.concreteHeight, bright: brutal ? 1 : c.concreteBright, radius: c.concreteRadius, style: brutal ? c.concreteStyle : "lines", outlineScale: c.outlineScale },
      burst: { on: c.burstOn, count: c.burstCount, reach: c.burstReach, lifeSec: c.burstLife, dot: c.burstDot },
      on: c.othersOn || c.concreteOn,
    }),
    [brutal, partial, c.othersOn, c.streetOn, c.streetPeople, c.otherSquare, c.otherSize, c.otherHeight, c.otherBright, c.otherRecent, c.otherHalo, c.otherHaloStrength, c.otherFog, c.otherPulse, c.otherHold, c.otherSnap, c.concreteOn, c.concreteHeight, c.concreteBright, c.concreteRadius, c.concreteStyle, c.outlineScale, c.burstOn, c.burstCount, c.burstReach, c.burstLife, c.burstDot],
  );
  const card = useMemo<CardVisual>(() => ({ theme: "paper", orient: c.cardOrient }), [c.cardOrient]);
  const street = useMemo<StreetVisual>(
    () => ({
      on: c.streetOn,
      people: c.streetOn && c.streetPeople,
      partial,
      // (its own look, none of the lab's saved values: the pictograms, white on the black ground, seen from the old
      // camera; brackets round whoever the record counts as near me — 3 world units, in the pictograms' metres)
      partialLook: { ...DEFAULT_PEOPLE, mode: "frames", paper: false, meBody: false, recentSec: c.otherRecent, frSize: c.botPictoSize, frBlur: 0, frTrack: 2, frTrackRadius: 3 * DEFAULT_PEOPLE.scale, orbit: true },
      look: {
        mode: c.ppMode,
        paper: c.streetOn && c.paperOn,
        ink: c.paperInk,
        blur: c.paperBlur,
        fadeDist: c.paperFade,
        labelDist: c.paperLabel,
        flicker: c.paperFlicker,
        stretchGain: c.paperStretch,
        shake: c.paperShake,
        blotDist: c.viewOn ? c.viewRadius : c.paperBlot,
        bubble: c.paperBubble,
        aspectMin: Math.min(c.paperAspectMin, c.paperAspectMax),
        aspectMax: Math.max(c.paperAspectMin, c.paperAspectMax),
        tailSec: c.paperTail,
        exposure: c.paperExposure,
        frame: c.paperFrame,
        askTurn: c.askTurn,
        ripple: c.askRipple,
        paperVariety: c.paperVariety,
        boxAspect: c.ppBoxAspect,
        boxRest: c.ppBoxRest,
        cue: c.ppCue,
        points: c.ppPoints,
        pointsPhone: c.ppPointsPhone,
        scale: c.ppScale,
        dot: c.ppDot,
        maxPx: c.ppMaxPx,
        grey: c.ppGrey,
        height: c.ppHeight,
        variety: c.ppVariety,
        gait: c.ppGait,
        colour: c.ppColour,
        maxCadence: c.ppMaxCadence,
        plate: c.ppPlate,
        plateAlpha: c.ppPlateAlpha,
        smearSec: c.ppSmearSec,
        smearCopies: c.ppSmearCopies,
        breath: c.ppBreath,
        fog: c.ppFog,
        maxSpeed: c.ppMaxSpeed,
        recentSec: c.otherRecent,
        faceEach: c.ppFaceEach,
        faceRadius: c.ppFaceRadius,
        meBody: c.meBody,
        meRest: c.meRest,
        // (the frames' pictograms when asking me — bot (present)'s 말 걸기 knobs)
        frHop: c.frHop ?? true,
        frAskSolid: c.frAskSolid ?? true,
        frAskScale: c.frAskScale ?? 1.15,
        frSize: c.frSize ?? 0.7, // (the pictograms smaller, 2026-11-24)
        frBlur: c.frBlur ?? 0, // (the pictograms' own blur)
        frTrack: c.frTrack ?? 2, // (the tracking boxes, 2026-11-25)
        frTrackRadius: c.frTrackRadius ?? 4,
        soloSec: c.soloSec ?? 15, // (the daydream's first seconds, mine alone — daydreamSolo.ts)
      },
      // the eye's lengths are metres: divided by the scale into world units
      eye: { on: c.streetOn && c.eyeOn, height: c.eyeHeight / c.ppScale, back: c.eyeBack / c.ppScale, look: c.eyeLook / c.ppScale },
      fog: c.streetOn && c.streetFog,
      walkSpeed: c.streetOn ? c.walkSpeed : 7,
      view: { on: c.streetOn && c.viewOn, radius: c.viewRadius },
      hints: { on: c.streetOn && c.hintsOn, radius: c.hintRadius, everySec: c.hintEvery },
      logPlace: c.streetOn ? c.logPlace : "bottom",
      log: { leftStyle: c.logLeftStyle, widthPct: c.logWidthPct, lines: c.logLines, fade: c.logFade },
      paper: c.streetOn && c.paperOn,
      ink: { narrow: c.inkNarrow, wide: c.inkWide, decay: c.inkDecay, gain: c.paperExposure, density: c.inkDensity, fade: c.inkFade, grain: c.inkGrain, rolloff: c.inkRolloff, shake: c.inkShake, halo: c.inkHalo, burn: c.inkBurn },
    }),
    [partial, c.botPictoSize, c.streetOn, c.streetPeople, c.paperOn, c.paperInk, c.paperBlur, c.paperFade, c.paperLabel, c.paperFlicker, c.paperStretch, c.paperShake, c.paperBlot, c.paperBubble, c.paperAspectMin, c.paperAspectMax, c.paperTail, c.paperVariety, c.paperExposure, c.paperFrame, c.askTurn, c.askRipple, c.inkNarrow, c.inkWide, c.inkDecay, c.inkDensity, c.inkFade, c.inkGrain, c.inkRolloff, c.inkShake, c.inkHalo, c.inkBurn, c.ppMode, c.ppBoxAspect, c.ppBoxRest, c.ppCue, c.ppPoints, c.ppPointsPhone, c.ppScale, c.ppDot, c.ppMaxPx, c.ppGait, c.ppColour, c.viewOn, c.viewRadius, c.hintsOn, c.hintRadius, c.hintEvery, c.logPlace, c.logLeftStyle, c.logWidthPct, c.logLines, c.logFade, c.ppGrey, c.ppHeight, c.ppVariety, c.ppMaxCadence, c.ppPlate, c.ppPlateAlpha, c.ppSmearSec, c.ppSmearCopies, c.ppBreath, c.ppFog, c.ppMaxSpeed, c.otherRecent, c.ppFaceEach, c.ppFaceRadius, c.meBody, c.meRest, c.frHop, c.frAskSolid, c.frAskScale, c.frSize, c.frBlur, c.frTrack, c.frTrackRadius, c.soloSec, c.eyeOn, c.eyeHeight, c.eyeBack, c.eyeLook, c.streetFog, c.walkSpeed],
  );
  // the ground's part of the street look goes to the components RoleField mounts, through the module value
  useEffect(() => {
    setStreetGround({ on: c.streetOn, wear: c.groundOn ? c.groundWear : 0, wearGrey: c.groundGrey, seam: c.groundSeam, grain: c.groundGrain, wind: c.windDepth, windSpeed: c.windSpeed, sway: c.grassSway, viewFog: c.streetOn && c.viewOn, paper: c.streetOn && c.paperOn, groundOnPaper: c.groundOnPaper, ink: c.paperInk, blur: c.paperBlur, fadeDist: c.paperFade, labelDist: c.paperLabel, blotDist: c.viewOn ? c.viewRadius : c.paperBlot });
  }, [c.streetOn, c.groundOn, c.groundWear, c.groundGrey, c.groundSeam, c.groundGrain, c.windDepth, c.windSpeed, c.grassSway, c.viewOn, c.viewRadius, c.paperOn, c.groundOnPaper, c.paperInk, c.paperBlur, c.paperFade, c.paperLabel, c.paperBlot]);
  // (a touch device takes the phone pair — 바탕 › 성능 · 상한, the artist 2026-11-30: "폰만 따로 만들어")
  // (?phonelite=1 / 0 forces it either way — futureLayer.ts phoneLite, decided once per page)
  const [phone] = useState(() => phoneLite());
  // (the future lighter on a phone: a plain module value its readings take — futureLayer.ts futurePhone; 1 elsewhere)
  useEffect(() => {
    futurePhone.dots = phone ? c.phoneFutureDots : 1;
  }, [phone, c.phoneFutureDots]);
  const frame = useMemo<FrameCeiling>(
    () => (phone ? { maxDpr: c.phoneMaxDpr, maxFps: c.phoneMaxFps } : { maxDpr: c.maxDpr, maxFps: c.maxFps }),
    [phone, c.maxDpr, c.maxFps, c.phoneMaxDpr, c.phoneMaxFps],
  );
  useEffect(() => {
    if (diagOn()) diagShared.frame = frame;
  }, [frame]);
  return { look: c.look, footprint: c.footprint, card, grass, marks, street, frame };
}
