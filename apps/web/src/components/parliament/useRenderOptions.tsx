/**
 * THE RENDER FOLDER (렌더): every setting that costs pixels or GPU time, as live knobs on the wall (the artist,
 * 2026-11-16) — the wall is pixel-bound (fps falls with canvas width; dpr 1 and shadows off helped), so these are what
 * to turn while watching the frame rate.
 *
 * Each knob that the test render (세계 › 테스트 렌더) or the hidden "렌더 · 성능" group already decides has an "자동"
 * value: it then does what it did before (the saved value, capped by the test render / performance mode). Any other
 * value overrides both. With every knob on its default the picture is exactly what it was. Saved like every other
 * group (savable: the save / reload row, the server). V1 (frozen) ignores the folder.
 *
 * The fine sliders of the hidden groups (AO radius / falloff / strength, the sun, the grain amount, the depth of
 * field, LOD) are here too (the artist, the same day: "켬, 끔 이상으로 … 세세한 조정도"): they start from the values
 * those groups hold (saved or default) until 렌더 itself is saved, and from then on 렌더's own saved values win.
 *
 * antialias and preserveDrawingBuffer are fixed when the WebGL context is made: the Canvas is remounted (its key)
 * when they change — the scene inside is rebuilt, the world outside the Canvas goes on.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { folder, levaStore, useControls } from "leva";
import * as THREE from "three";
import { BlendFunction, Effect, ToneMappingMode } from "postprocessing";
import { ToneMapping } from "@react-three/postprocessing";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { savable, savedValue, showNote, writeGroup } from "./levaSave";
import { PRESETS_CHANGED, presetRows, type PresetRow } from "./levaPresets";

type Tri = "auto" | "on" | "off";
export type AoQuality = "performance" | "low" | "medium" | "high" | "ultra";
export type ShadowType = "basic" | "percentage" | "variance";
type TestPerf = "off" | "light" | "min";

const GROUP = "렌더";
const AUTO_LABEL = "자동 (저장값 · 테스트 렌더 따름)";
const tri = (label: string) => ({ options: { [AUTO_LABEL]: "auto", "켬": "on", "끔": "off" } as Record<string, Tri>, value: "auto" as Tri, label });

export interface RenderInputs {
  isV2: boolean;
  testPerf: TestPerf;
  /** 렌더 · 성능 › 성능 모드 (hidden group, saved value). */
  perfMode: boolean;
  /** The exhibition wall (ui=0): the drawing buffer is not kept by default. */
  wall: boolean;
  /** The visual lab (/v2/global/lab): its sun stands still unless 해가 돎 is 켬. */
  lab?: boolean;
  /** THE HERO SHOT (HeroShot.tsx): every knob on 자동 takes its best, whatever the test render or performance mode
   *  says; a knob set to 끔 by hand stays off (it is part of the look). */
  hero?: boolean;
  /** While a hero shot is being saved: the pixel ratio it is drawn at and the composer's MSAA (lower above a size). */
  shot?: { dpr: number; msaa: number } | null;
  /** The values the picture used so far (the hidden groups' saved values). */
  saved: {
    dprMax: number;
    shadows: boolean;
    aoOn: boolean;
    aoQuality: AoQuality;
    aoHalfRes: boolean;
    grain: number;
    dof: boolean;
    transmissionScale: number;
    aoRadius: number;
    distanceFalloff: number;
    aoIntensity: number;
    azimuth: number;
    elevation: number;
    sunIntensity: number;
    softness: number;
    dofRange: number;
    dofBokeh: number;
    lodNear: number;
    lodMid: number;
    /** 전시 카메라 › 해 (자동 운행): minutes for one turn of the sun's azimuth (0 = fixed). */
    sunTurnMin: number;
  };
}

/** The fine values (the sliders of the pre-redesign 렌더 · 성능 / 보기 groups, brought into 렌더). */
export interface RenderDetail {
  aoRadius: number;
  distanceFalloff: number;
  aoIntensity: number;
  azimuth: number;
  elevation: number;
  sunIntensity: number;
  softness: number;
  dofRange: number;
  dofBokeh: number;
  /** Where the focus is: following the click / the view's centre, or at `dofDist` from the camera. */
  dofFocus: "follow" | "dist";
  /** The focus's distance from the camera (world), when `dofFocus` is "dist". */
  dofDist: number;
  lodNear: number;
  lodMid: number;
}

/** The curve the picture's light is pressed into the screen's range by ("none" = cut off at 1, as the wall always was). */
export type ToneCurve = "none" | "aces" | "agx" | "agxVivid" | "agxPunchy" | "neutral" | "reinhard" | "filmic" | "cineon";

/**
 * THE PICTURE'S LIGHT AND TONE (렌더 › 밝기 · 톤; the artist, 2026-11-20: "전시 버전보다 부재랑 화면이 전반적으로 더
 * 어두워보여서, 전체 조명이나 렌더 포스트 프로세싱 추가할만한 거"). The lights beside the sun, and what is done to the
 * finished picture's brightness. Every light is white (the human-made stays achromatic); nothing here tints.
 */
export interface RenderLook {
  /** The ambient light (reaches every face alike). */
  ambient: number;
  /** The fixed fill light from the far side, above. */
  fill: number;
  /** A light from where the picture is looked at from (0 = none): the faces seen are lit wherever the sun stands. */
  camLight: number;
  /** An even light from above / from below (a hemisphere light; 0 and 0 = none). */
  skyFill: number;
  groundFill: number;
  /** An achromatic environment (a grey room with white panels, three.js RoomEnvironment) lighting every PBR surface
   *  softly from all around, reflections too; 0 = none (scene.environment left empty). */
  envLight: number;
  /** The picture's light multiplied by this before it is pressed into the screen's range. */
  exposure: number;
  toneMap: ToneCurve;
  /** Levels on the finished picture (as the screen shows it): the floor of black, the midtones, the contrast. */
  lift: number;
  gamma: number;
  contrast: number;
  /** The colours' strength on the finished picture, around each pixel's own grey (1 = as the curve leaves them; a grey
   *  stays a grey — nothing achromatic takes a colour). */
  saturation: number;
  /** THE AgX CURVES' OWN (agx, agxVivid, agxPunchy): the contrast around the middle grey in AgX's log space, before its
   *  sigmoid (Blender's contrast looks — 1 = AgX as it is), and how many stops above the middle grey it keeps room for
   *  (6.5 = AgX as it is; less = the bright pressed less, white sooner). */
  agxContrast: number;
  agxHead: number;
  /** The darkest the AO makes a place, as a share of its own colour (0 = to black). */
  aoFloor: number;
}

/** The wall as it was before the folder had these knobs. */
export const LOOK_AS_IT_WAS: RenderLook = { ambient: 0.85, fill: 0.35, camLight: 0, skyFill: 0, groundFill: 0, envLight: 0, exposure: 1, toneMap: "none", lift: 0, gamma: 1, contrast: 0, saturation: 1, agxContrast: 1, agxHead: 6.5, aoFloor: 0 };

export interface RenderOptions {
  dpr: number | [number, number];
  antialias: boolean;
  preserveDrawingBuffer: boolean;
  /** Changes when the GL context must be made anew (antialias, preserveDrawingBuffer): the Canvas's key. */
  canvasKey: string;
  shadowsOn: boolean;
  shadowType: ShadowType;
  shadowMapSize: number;
  ao: boolean;
  aoQuality: AoQuality;
  aoHalfRes: boolean;
  /** 0 = no grain pass. */
  grain: number;
  /** The grain stands still (the same pattern every frame) instead of changing every frame. */
  grainStill: boolean;
  /** The sun's turn: null = as 전시 카메라 › 해 says; otherwise minutes for one turn (0 = the sun stands). */
  sunTurnMin: number | null;
  dof: boolean;
  /** Any post-processing pass on. */
  composerOn: boolean;
  composerMsaa: number;
  /** false = the resin's transmission (refraction pass) off. */
  refraction: boolean;
  transmissionScale: number;
  /** The vegetation points actually drawn, from the folder's count. */
  vegCount: (n: number) => number;
  detail: RenderDetail;
  look: RenderLook;
  /** The AO's colour: black, or the grey of RenderLook.aoFloor (the same object while the floor stays). */
  aoColor: THREE.Color | string;
  /** The exposure / tone curve pass is in the composer (when the composer is on). */
  tonePass: boolean;
  /** The levels pass is in the composer. */
  levelsPass: boolean;
  /** How many workers make the fossil's pieces side by side (1 = the worker of the mass alone). */
  fuseWorkers: number;
  /** How much new fossil geometry is put on the screen (and uploaded) per frame, MB; 0 = all of a message at once. */
  uploadMB: number;
  /** The share of triangles taken off the fossil's settled chunks (0 = none). */
  fossilSimplify: number;
}

/**
 * THE FOSSIL'S WORKERS BY THE MACHINE (2026-11-20): the artist's laptop (M2, 8 cores, 8 GB — it swaps with the wall
 * open) gets two, the show's Mac mini (M2 Pro, 10–12 cores) three; a machine with fewer cores, the worker of the mass
 * alone.
 */
export function autoFuseWorkers(): number {
  const hc = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  return hc >= 10 ? 3 : hc >= 8 ? 2 : 1;
}

const pick = (t: Tri, auto: boolean) => (t === "auto" ? auto : t === "on");

export function useRenderOptions(inp: RenderInputs): RenderOptions {
  const { isV2, wall, saved } = inp;
  const hero = !!inp.hero && isV2;
  // (the hero shot: no test render, no performance mode)
  const testPerf: TestPerf = hero ? "off" : inp.testPerf;
  const perfMode = hero ? false : inp.perfMode;
  // ── 렌더 › 프리셋: THE FOLDER'S NAMED PRESETS, CHOSEN IN THE FOLDER ITSELF (the artist, 2026-11-29: "테스트렌더랑 렌더
  // 프리셋 로직 꼬인 것 같으니깐 렌더 폴더 자체에 저장한 프리셋 불러오는 드롭다운을 넣고 로직도 옮겨"). One rule:
  //  - picked, the preset's values go on the folder's knobs at once (as the 프리셋… panel's 불러오기);
  //  - the choice is a knob of the folder: saved with it (the save row), it is what every wall opens with — the preset's
  //    newest version, from the server, so a preset overwritten later reaches the wall by itself;
  //  - a knob of the folder turned by hand after that sets the choice back to 없음 (the values are no longer the
  //    preset's), so a save then keeps the hand-set values and nothing puts the preset back over them. ──
  const [presets, setPresets] = useState<PresetRow[]>([]);
  useEffect(() => {
    if (!isV2) return;
    let live = true;
    const load = () =>
      void presetRows(GROUP)
        .then((rows) => live && setPresets(rows))
        .catch(() => {
          /* no presets server here: the chooser lists none */
        });
    load();
    const on = (e: Event) => {
      if ((e as CustomEvent<{ group?: string }>).detail?.group === GROUP) load();
    };
    window.addEventListener(PRESETS_CHANGED, on);
    return () => {
      live = false;
      window.removeEventListener(PRESETS_CHANGED, on);
    };
  }, [isV2]);
  // (the choice saved with the folder is offered from the start, before the list has come — or the saved choice would not
  // fit the options and fall back to 없음)
  const savedPick = useMemo(() => {
    const v = savedValue(GROUP, "renderPreset");
    return typeof v === "string" ? v : "";
  }, []);
  const pickOptions = useMemo(() => {
    const o: Record<string, string> = { "없음 (이 폴더에 저장된 값 그대로)": "" };
    for (const r of presets) o[r.name] = r.name;
    if (savedPick && !(savedPick in o)) o[savedPick] = savedPick;
    return o;
  }, [presets, savedPick]);
  const k = useControls(
    GROUP,
    savable(GROUP, {
      renderPreset: {
        options: pickOptions,
        value: savedPick,
        label: "프리셋 (고르면 바로 적용 · save 하면 벽이 이 프리셋으로 뜸 · 손잡이를 손으로 돌리면 '없음'으로)",
      },
      dpr: {
        options: { [AUTO_LABEL]: 0, "0.5×": 0.5, "0.75×": 0.75, "1× (픽셀 하나에 하나)": 1, "1.25×": 1.25, "1.5×": 1.5, "2× (레티나 전부)": 2 } as Record<string, number>,
        value: 0,
        label: "해상도 (화면 픽셀 배율 · 비용이 가장 큼, 배율의 제곱으로 늘어남)",
      },
      antialias: { value: true, label: "안티앨리어싱 MSAA (후처리 없을 때만 보임 · 바꾸면 캔버스를 다시 만듦, 장면이 잠깐 끊김)" },
      keepBuffer: { ...tri("화면 버퍼 보존 (캡처용 · 자동 = 벽에선 끔 · 바꾸면 캔버스를 다시 만듦)") },
      "그림자": folder({
        shadows: tri("그림자 (끄면 해가 장면을 한 번 더 그리지 않음)"),
        shadowType: {
          options: { "PCF (지금까지)": "percentage", "기본 (딱딱한 가장자리 · 가장 쌈)": "basic", "VSM (부드러움 · 블러 패스 추가)": "variance" } as Record<string, ShadowType>,
          value: "percentage" as ShadowType,
          label: "그림자 방식",
        },
        shadowMap: {
          options: { "512": 512, "1024": 1024, "2048 (지금까지)": 2048, "4096": 4096 } as Record<string, number>,
          value: 2048,
          label: "그림자 맵 크기 (픽셀 · 클수록 선명하고 비쌈)",
        },
        "해 · 그림자 세부": folder(
          {
            azimuth: { value: saved.azimuth, min: 0, max: 360, step: 1, label: "해 방위 (°)" },
            elevation: { value: saved.elevation, min: 5, max: 89, step: 1, label: "해 고도 (°)" },
            sunIntensity: { value: saved.sunIntensity, min: 0, max: 4, step: 0.05, label: "해 세기 (그림자 대비)" },
            softness: { value: saved.softness, min: 0, max: 12, step: 0.5, label: "그림자 부드러움 (PCF · VSM에서만)" },
          },
          { collapsed: true },
        ),
      }),
      // THE PICTURE'S LIGHT AND TONE (RenderLook): every default is the wall as it was — nothing changes until a knob moves
      "밝기 · 톤": folder(
        {
          "조명 (해 말고 · 전부 흰빛)": folder({
            ambient: { value: LOOK_AS_IT_WAS.ambient, min: 0, max: 3, step: 0.05, label: "주변광 (그늘까지 고르게 닿는 빛 · 지금까지 0.85)" },
            fillLight: { value: LOOK_AS_IT_WAS.fill, min: 0, max: 3, step: 0.05, label: "보조광 (한쪽 위에서 오는 약한 고정 빛 · 지금까지 0.35)" },
            camLight: { value: 0, min: 0, max: 3, step: 0.05, label: "정면광 (보는 쪽에서 비추는 빛 · 해가 돌아도 보이는 면이 밝음 · 0 = 없음)" },
            skyFill: { value: 0, min: 0, max: 3, step: 0.05, label: "하늘빛 (위에서 고르게 · 윗면과 옆면 · 0 = 없음)" },
            groundFill: { value: 0, min: 0, max: 3, step: 0.05, label: "바닥빛 (아래에서 고르게 · 아랫면과 옆면 · 0 = 없음)" },
            // (the artist, 2026-11-29: "조명에 hdri 추가하면 더 싼가?", then "알아서 한 번 해봐": not cheaper — about the same
            // per pixel as these lights — but a look: soft light from the whole sky and a faint reflection, made in code, grey)
            envLight: { value: 0, min: 0, max: 2, step: 0.05, label: "환경광 (무채색 HDRI · 사방에서 부드럽게 · 은은한 반사 · 0 = 없음)" },
          }),
          "톤 (완성된 화면에 · 후처리)": folder({
            exposure: { value: 1, min: 0.25, max: 4, step: 0.05, label: "노출 (전체 밝기 배율 · 1 = 지금까지)" },
            toneMap: {
              options: {
                "없음 — 1 넘는 밝기는 잘림 (지금까지)": "none",
                "뉴트럴 (색 그대로 · 밝은 곳만 부드럽게 눌림)": "neutral",
                "AgX (부드러움 · 밝은 곳 채도 낮아짐)": "agx",
                "AgX 채도 살림 (AgX 그대로 · 색만 1.4배 · 회색은 그대로)": "agxVivid",
                "AgX 펀치 (Blender Punchy · 채도 1.4배 + 대비 · 전체가 조금 어두워짐)": "agxPunchy",
                "필름 (Hable · 어깨가 부드럽고 채도가 덜 눌림)": "filmic",
                "시네온 (필름 · 어두운 곳 깊고 진함)": "cineon",
                "ACES 필름 (대비 강함)": "aces",
                "라인하르트 (전체가 눌림)": "reinhard",
              } as Record<string, ToneCurve>,
              value: "none" as ToneCurve,
              label: "톤 매핑 (노출을 올려 흰 곳이 날아갈 때)",
            },
            // (the artist, 2026-11-29: "agx 쓰면 화석 텍스처라 해야하나, 윤곽 등이 눌려서 죽어보이는 거 조절할 방법"; then
            // "agx 펀치랑 이런저런 버전들에서 밝은 곳 간격 레바 어디감??" — they were listed only while the chosen curve read
            // as an AgX one, and went missing on her screen: always listed now, saying which curves they act on)
            agxContrast: { value: 1, min: 0.5, max: 2, step: 0.01, label: "AgX 대비 (AgX · 채도 살림 · 펀치에서만 작동 · 1 = 그대로 · 올리면 윤곽 · 질감이 살아남)" },
            agxHead: { value: 6.5, min: 1.5, max: 8, step: 0.1, label: "AgX 밝은 곳 여유 (AgX · 채도 살림 · 펀치에서만 작동 · 6.5 = 그대로 · 내리면 밝은 곳이 덜 눌리고 흰 것이 더 하얗게)" },
            lift: { value: 0, min: 0, max: 0.5, step: 0.01, label: "어두운 곳 들어올리기 (검정의 바닥 · 0 = 지금까지)" },
            gamma: { value: 1, min: 0.5, max: 2.5, step: 0.01, label: "중간 밝기 (감마 · 1 = 지금까지 · 클수록 중간톤이 밝음)" },
            contrast: { value: 0, min: -0.5, max: 1, step: 0.01, label: "대비 (0 = 지금까지)" },
            // (the artist, 2026-11-29: "agx 좋긴 한데 채도가 너무 눌리네...")
            saturation: { value: 1, min: 0, max: 2, step: 0.01, label: "채도 (톤 매핑 뒤 · 1 = 그대로 · 회색은 회색 그대로)" },
          }),
        },
        { collapsed: false },
      ),
      // THE SUN TURNS (the artist, 2026-11-17: "해 돌아가는 거 옵션 추가해 이전버전에 있던 거"): the pre-redesign wall's
      // sun day (전시 카메라 › 해 (자동 운행)), switched and paced here
      "해 돌기": folder(
        {
          // WHAT 자동 DOES, SAID WHERE IT IS CHOSEN (the artist, 2026-11-29: "태양 방위를 내가 직접 바꾸면 확 티가 나는데
          // 자동으로 돌아가게 해두면 그건 하나도 티가 안 나서"): 자동 takes the hidden 전시 카메라 › 해 pace — 90 minutes a
          // turn, 4° a minute, nothing the eye sees — and in the visual lab the sun does not turn on 자동 at all; the pace
          // below was read only on 켬. The option's value is the same ("auto"): what was saved stays.
          sunSpin: {
            options: {
              [inp.lab
                ? "자동 — 랩에서는 해가 멈춤 (돌려 보려면 켬)"
                : saved.sunTurnMin > 0
                  ? `자동 — 전시 카메라 값: ${saved.sunTurnMin}분에 한 바퀴 (1분에 ${Math.round((360 / saved.sunTurnMin) * 10) / 10}° · 거의 안 보임)`
                  : "자동 — 전시 카메라 값: 해 고정"]: "auto",
              "켬 (아래 '한 바퀴' 빠르기로)": "on",
              "끔 (해 고정)": "off",
            } as Record<string, Tri>,
            value: "auto" as Tri,
            label: "해가 돎",
          },
          sunSpinMin: {
            value: saved.sunTurnMin > 0 ? saved.sunTurnMin : 90,
            min: 0.5,
            max: 480,
            step: 0.5,
            label: "해 한 바퀴 (분 · 켬일 때만 씀)",
            render: (get: (path: string) => unknown) => {
              try {
                return get(`${GROUP}.해 돌기.sunSpin`) === "on";
              } catch {
                return true;
              }
            },
          },
        },
        { collapsed: false },
      ),
      "후처리": folder({
        composerMsaa: {
          options: { "0 (끔)": 0, "2": 2, "4": 4, "8 (지금까지)": 8 } as Record<string, number>,
          value: 8,
          label: "후처리 MSAA 샘플 (후처리가 켜져 있으면 계단은 이것이 지움 · 8 = 가장 비쌈)",
        },
        ao: tri("AO (그늘 · 화면 전체에 드는 패스)"),
        aoQuality: {
          options: { [AUTO_LABEL]: "auto", performance: "performance", low: "low", medium: "medium", high: "high", ultra: "ultra" } as Record<string, "auto" | AoQuality>,
          value: "auto" as "auto" | AoQuality,
          label: "AO 품질",
        },
        aoHalfRes: tri("AO 절반 해상도 (켬 = 비용 ¼)"),
        "AO 세부": folder(
          {
            aoRadius: { value: saved.aoRadius, min: 0.1, max: 12, step: 0.1, label: "AO 반경 (월드)" },
            distanceFalloff: { value: saved.distanceFalloff, min: 0.05, max: 4, step: 0.05, label: "AO 거리 감쇠" },
            aoIntensity: { value: saved.aoIntensity, min: 0, max: 12, step: 0.1, label: "AO 세기 (지수 · 클수록 그늘이 급격히 검어짐)" },
            aoFloor: { value: 0, min: 0, max: 1, step: 0.01, label: "AO 그늘의 바닥 밝기 (0 = 검정까지 · 지금까지)" },
          },
          { collapsed: true },
        ),
        grain: tri("그레인"),
        grainAmount: { value: saved.grain > 0 ? saved.grain : 0.18, min: 0.01, max: 1, step: 0.01, label: "그레인 양" },
        // (the artist, 2026-11-17: "그레인 고정시키고")
        grainStill: { value: true, label: "그레인 고정 (끄면 매 프레임 바뀌며 지글거림)" },
        dof: tri("피사계 심도 (흐림 · 비쌈)"),
        // THE FOCUS: WHERE IT IS AND HOW DEEP, APART (the artist, 2026-11-18: "초점 맞는 거리가 아니라 '폭'이랑 '거리'
        // 따로 … 지금 80까지로 걸려서 원하는 곳에 포커스 못 맞추고"): the distance is either followed (the click, the
        // view's centre — 보기 › 초점 · 시야) or set here; the width is how deep the sharp band is around it
        "피사계 심도 세부": folder(
          {
            dofFocus: {
              options: { "따라감 — 클릭한 곳 · 화면 중앙 (보기 › 초점 · 시야)": "follow", "거리로 정함 (아래 '초점 거리')": "dist" } as Record<string, "follow" | "dist">,
              value: "follow" as "follow" | "dist",
              label: "초점의 자리",
            },
            dofDist: { value: 120, min: 1, max: 4000, step: 1, label: "초점 거리 (카메라에서 · 월드 · '거리로 정함'일 때)" },
            dofRange: { value: saved.dofRange, min: 0.5, max: 400, step: 0.5, label: "초점 폭 (초점 앞뒤로 이만큼이 또렷 · 월드 · 작을수록 얕은 심도)" },
            dofBokeh: { value: saved.dofBokeh, min: 0, max: 15, step: 0.5, label: "흐림 정도 (초점 밖이 얼마나 번지나)" },
          },
          { collapsed: true },
        ),
      }),
      "굴절": folder({
        refraction: tri("레진 굴절 (레진이 굴절 모드일 때만 · 장면을 매 프레임 한 번 더 그림)"),
        refractScale: {
          options: { [AUTO_LABEL]: 0, "0.25": 0.25, "0.5": 0.5, "0.75": 0.75, "1": 1 } as Record<string, number>,
          value: 0,
          label: "굴절 패스 해상도",
        },
      }),
      vegShare: {
        options: { [AUTO_LABEL]: 0, "1 (전부)": 1, "2/3": 0.66, "1/2": 0.5, "1/3": 0.33, "1/5": 0.2 } as Record<string, number>,
        value: 0,
        label: "식생 점 비율 (그리는 점 수)",
      },
      // THE CPU'S SHARE (2026-11-20): not the picture — how its work is spread. The fossil is made in pieces; with more
      // workers, side by side (the same mass). Big arrivals of it are put on the screen a few MB a frame, so a frame
      // never waits for all of them.
      "작업 분담 (CPU · 그림은 같음)": folder(
        {
          fuseWorkers: {
            // (labels that are not numbers: a number-like key would be put first by the object's own order)
            options: { [`자동 (코어 수로 · 이 기계 ${autoFuseWorkers()}개)`]: 0, "1개 (화석 워커 하나 · 예전)": 1, "2개": 2, "3개": 3, "4개": 4 } as Record<string, number>,
            value: 0,
            label: "화석 워커 수 (조각을 나란히 만듦 · 바꾸면 만들던 조각은 다시 줄 섬)",
          },
          uploadMB: { value: 6, min: 0, max: 64, step: 1, label: "화석 올리기 (프레임당 MB · 0 = 한 번에 전부, 예전)" },
          // (meshoptimizer in the worker of the mass — fuseUnits simplifyMesh: a chunk none of whose pieces has changed for
          // three minutes is given fewer triangles once; its borders are locked, so no seam opens; the surface moves by
          // at most half a voxel; every per-vertex value the fossil's shader reads stays with its vertex)
          fossilSimplify: { value: 0, min: 0, max: 0.9, step: 0.05, label: "굳은 화석 조각의 삼각형 줄이기 (0 = 안 함 · 0.5 = 절반으로 · 3분 넘게 안 바뀐 조각만 · 조각 경계는 고정 · 표면 오차 ≤ 격자의 반)" },
        },
        { collapsed: true },
      ),
      LOD: folder(
        {
          lodNear: { value: saved.lodNear, min: 5, max: 400, step: 5, label: "이 거리 안쪽: 막대 묶음 · 드립 다 그림 (월드 · 성능 모드면 25까지)" },
          lodMid: { value: saved.lodMid, min: 5, max: 600, step: 5, label: "이 거리까지: 막대 절반 · 드립 없음; 그 너머: 통짜 매스 (월드 · 성능 모드면 50까지)" },
        },
        { collapsed: true },
      ),
    }),
    { order: 0.45, collapsed: true, render: () => isV2 },
    [pickOptions],
  );
  const presetPick = (k as Record<string, unknown>).renderPreset as string;
  /** The preset put on the knobs, and the knobs' values right after (by path): what "turned by hand" is measured from. */
  const applied = useRef<{ name: string; at: number; base: Map<string, string> } | null>(null);
  useEffect(() => {
    if (!presetPick) {
      applied.current = null;
      return;
    }
    const row = presets.find((r) => r.name === presetPick);
    if (!row) return; // (the list has not come yet, or the preset was deleted: the knobs as they are)
    if (applied.current && applied.current.name === row.name && applied.current.at === row.updatedAt) return;
    let raf = 0;
    let tries = 0;
    const put = () => {
      const res = writeGroup(GROUP, row.roots);
      // (the folder's knobs may not be in the store yet on the first frames)
      if (res.applied === 0 && tries++ < 60) {
        raf = requestAnimationFrame(put);
        return;
      }
      const base = new Map<string, string>();
      const data = levaStore.getData() as Record<string, { value?: unknown } | undefined>;
      for (const [path, d] of Object.entries(data)) {
        if (!path.startsWith(`${GROUP}.`) || path.endsWith(".renderPreset") || !d || typeof d.value === "function") continue;
        base.set(path, JSON.stringify(d.value));
      }
      applied.current = { name: row.name, at: row.updatedAt, base };
      const skipped = res.misfit.length + res.gone.length;
      showNote(`렌더 프리셋 '${row.name}' 적용 (손잡이 ${res.applied}개${skipped ? ` · 건너뜀 ${skipped}` : ""}) · save 하면 벽이 이 프리셋으로 뜸`, true);
    };
    put();
    return () => cancelAnimationFrame(raf);
  }, [presetPick, presets]);
  // (a knob turned by hand after the preset went on: the choice back to 없음 — read from the store, not from `k`, which
  // in the render the preset went on still holds the values from before it)
  useEffect(() => {
    const a = applied.current;
    if (!a || !presetPick) return;
    const data = levaStore.getData() as Record<string, { value?: unknown } | undefined>;
    for (const [path, was] of a.base) {
      const d = data[path];
      if (d && JSON.stringify(d.value) !== was) {
        applied.current = null;
        try {
          levaStore.setValueAtPath(`${GROUP}.renderPreset`, "", true);
        } catch {
          /* not rendered */
        }
        return;
      }
    }
  });

  // THE AO'S FLOOR: the pass multiplies a shaded place by its colour — black so far; a grey leaves that share of the
  // place's own colour in the deepest shade. (The pass reads the colour's numbers as the screen's levels: the floor is
  // a level as seen, not a share of light.)
  const aoFloor = isV2 ? (k.aoFloor as number) : 0;
  const aoColor = useMemo<THREE.Color | string>(() => (aoFloor > 0 ? new THREE.Color().setScalar(Math.min(1, aoFloor)) : "black"), [aoFloor]);

  const perf = perfMode || testPerf !== "off";
  const post = testPerf === "off";
  const autoDpr: number | [number, number] = testPerf === "min" ? 0.6 : testPerf === "light" ? 1 : [1, perf ? Math.min(1.25, saved.dprMax) : saved.dprMax];
  const autoTransScale = perf ? Math.min(0.25, saved.transmissionScale) : saved.transmissionScale;
  const autoVeg = (n: number) => (testPerf === "min" ? Math.max(5000, Math.round(n / 3)) : n);

  const savedDetail: RenderDetail = {
    aoRadius: saved.aoRadius,
    distanceFalloff: saved.distanceFalloff,
    aoIntensity: saved.aoIntensity,
    azimuth: saved.azimuth,
    elevation: saved.elevation,
    sunIntensity: saved.sunIntensity,
    softness: saved.softness,
    dofRange: saved.dofRange,
    dofBokeh: saved.dofBokeh,
    dofFocus: "follow",
    dofDist: 120,
    lodNear: perf ? Math.min(saved.lodNear, 25) : saved.lodNear,
    lodMid: perf ? Math.min(saved.lodMid, 50) : saved.lodMid,
  };

  if (!isV2) {
    // V1 is frozen: the picture as it was, whatever the folder holds
    const ao = saved.aoOn && post;
    const grain = post ? saved.grain : 0;
    const dof = saved.dof && post;
    return {
      dpr: autoDpr,
      antialias: true,
      preserveDrawingBuffer: !wall,
      canvasKey: "gl",
      shadowsOn: saved.shadows && !perf,
      shadowType: "percentage",
      shadowMapSize: 2048,
      ao,
      aoQuality: perf ? "performance" : saved.aoQuality,
      aoHalfRes: perf || saved.aoHalfRes,
      grain,
      grainStill: false,
      sunTurnMin: null,
      dof,
      composerOn: ao || grain > 0 || dof,
      composerMsaa: 8,
      refraction: !perf,
      transmissionScale: autoTransScale,
      vegCount: autoVeg,
      detail: savedDetail,
      look: LOOK_AS_IT_WAS,
      aoColor,
      tonePass: false,
      levelsPass: false,
      fuseWorkers: autoFuseWorkers(),
      uploadMB: 0,
      fossilSimplify: 0,
    };
  }

  const dprPick = k.dpr as number;
  // an explicit ratio is an upper bound (a screen with fewer device pixels gets its own); below 1 it is exact
  // (the hero shot: 2 while composing — every screen pixel drawn four times over — and the shot's own while saving)
  const dpr: number | [number, number] = hero ? (inp.shot ? inp.shot.dpr : 2) : dprPick > 0 ? (dprPick < 1 ? dprPick : [1, dprPick]) : autoDpr;
  // (the hero shot too: the same context as the wall's — see the hero branch below)
  const antialias = k.antialias as boolean;
  const preserveDrawingBuffer = pick(k.keepBuffer as Tri, !wall);
  const ao = pick(k.ao as Tri, (saved.aoOn || hero) && post);
  const grainOn = pick(k.grain as Tri, saved.grain > 0 && post);
  const grain = grainOn ? (k.grainAmount as number) : 0;
  const dof = pick(k.dof as Tri, saved.dof && post);
  const q = k.aoQuality as "auto" | AoQuality;
  const share = k.vegShare as number;
  const ts = k.refractScale as number;
  const look: RenderLook = {
    ambient: k.ambient as number,
    fill: k.fillLight as number,
    camLight: k.camLight as number,
    skyFill: k.skyFill as number,
    groundFill: k.groundFill as number,
    envLight: k.envLight as number,
    exposure: k.exposure as number,
    toneMap: k.toneMap as ToneCurve,
    lift: k.lift as number,
    gamma: k.gamma as number,
    contrast: k.contrast as number,
    saturation: k.saturation as number,
    agxContrast: k.agxContrast as number,
    agxHead: k.agxHead as number,
    aoFloor: k.aoFloor as number,
  };
  // (with no curve the exposure still needs a pass of its own while the composer draws the picture — the renderer's own
  // tone mapping is off then; with no composer at all the renderer's exposure does it: RenderTuning)
  const curveOn = post && look.toneMap !== "none";
  const tonePass = post && (look.toneMap !== "none" || look.exposure !== 1);
  const levelsPass = post && (look.lift !== 0 || look.gamma !== 1 || look.contrast !== 0 || look.saturation !== 1);
  if (hero) {
    // THE HERO SHOT: the best of every knob left on 자동 — shadows, a large shadow map, AO at full resolution and its
    // highest quality, the refraction at full size, every vegetation point, the full detail at any distance
    const shadowsOn = pick(k.shadows as Tri, true);
    // THE SAME CANVAS AS THE WALL'S (the artist, 2026-11-28: "해상도 줄인 상태로 화석화되는 거 받아서 히어로샷 켰더니 장면을
    // 다시 그리니까 화석이 바로 안 나오고"): the mode used to turn the context's own MSAA off while the composer draws the
    // picture (there it only costs memory) — but a context attribute is fixed when the context is made, so the Canvas's
    // key changed and everything inside it was made anew, on the way in and again on the way out: the space worker, the
    // worker of the mass and its helpers stopped, the world worked out again from the log, the whole fossil made again
    // piece by piece (and put on the screen a few MB a frame, slower at the mode's size). Now the context is left as the wall has it: the
    // world, the fossil's chunks and the workers go on through the switch. (The MSAA buffer costs memory at the shot's
    // size; 렌더 › 안티앨리어싱 off spares it, for the wall and the shot alike — with the composer on it shows only on what is
    // drawn after it, the markers.)
    return {
      dpr,
      antialias,
      preserveDrawingBuffer,
      canvasKey: `gl:${antialias ? "aa" : "noaa"}:${preserveDrawingBuffer ? "keep" : "nokeep"}`,
      shadowsOn,
      shadowType: k.shadowType as ShadowType,
      shadowMapSize: Math.max(4096, k.shadowMap as number),
      ao,
      aoQuality: q === "auto" ? "ultra" : q,
      aoHalfRes: pick(k.aoHalfRes as Tri, false),
      grain,
      grainStill: k.grainStill as boolean,
      sunTurnMin: k.sunSpin === "on" ? (k.sunSpinMin as number) : k.sunSpin === "off" ? 0 : null,
      dof,
      composerOn: ao || grain > 0 || dof || curveOn || levelsPass,
      // (one value for the whole mode, the shot included: a change makes the composer anew — all its buffers again, the
      // old ones still held — and that peak, at the shot's size, lost the WebGL context on the test, 2026-11-18)
      composerMsaa: 4,
      refraction: pick(k.refraction as Tri, true),
      transmissionScale: ts > 0 ? ts : 1,
      vegCount: share > 0 ? (n: number) => Math.max(1, Math.round(n * share)) : (n: number) => n,
      detail: {
        aoRadius: k.aoRadius as number,
        distanceFalloff: k.distanceFalloff as number,
        aoIntensity: k.aoIntensity as number,
        azimuth: k.azimuth as number,
        elevation: k.elevation as number,
        sunIntensity: k.sunIntensity as number,
        softness: k.softness as number,
        dofRange: k.dofRange as number,
        dofBokeh: k.dofBokeh as number,
        dofFocus: k.dofFocus as "follow" | "dist",
        dofDist: k.dofDist as number,
        lodNear: Math.max(400, k.lodNear as number),
        lodMid: Math.max(600, k.lodMid as number),
      },
      look,
      aoColor,
      tonePass,
      levelsPass,
      fuseWorkers: (k.fuseWorkers as number) || autoFuseWorkers(),
      uploadMB: k.uploadMB as number,
      fossilSimplify: k.fossilSimplify as number,
    };
  }
  return {
    dpr,
    antialias,
    preserveDrawingBuffer,
    canvasKey: `gl:${antialias ? "aa" : "noaa"}:${preserveDrawingBuffer ? "keep" : "nokeep"}`,
    shadowsOn: pick(k.shadows as Tri, saved.shadows && !perf),
    shadowType: k.shadowType as ShadowType,
    shadowMapSize: k.shadowMap as number,
    ao,
    aoQuality: q === "auto" ? (perf ? "performance" : saved.aoQuality) : q,
    aoHalfRes: pick(k.aoHalfRes as Tri, perf || saved.aoHalfRes),
    grain,
    grainStill: k.grainStill as boolean,
    sunTurnMin: k.sunSpin === "on" ? (k.sunSpinMin as number) : k.sunSpin === "off" ? 0 : null,
    dof,
    composerOn: ao || grain > 0 || dof || curveOn || levelsPass,
    composerMsaa: k.composerMsaa as number,
    refraction: pick(k.refraction as Tri, !perf),
    transmissionScale: ts > 0 ? ts : autoTransScale,
    vegCount: share > 0 ? (n: number) => Math.max(1, Math.round(n * share)) : autoVeg,
    detail: {
      aoRadius: k.aoRadius as number,
      distanceFalloff: k.distanceFalloff as number,
      aoIntensity: k.aoIntensity as number,
      azimuth: k.azimuth as number,
      elevation: k.elevation as number,
      sunIntensity: k.sunIntensity as number,
      softness: k.softness as number,
      dofRange: k.dofRange as number,
      dofBokeh: k.dofBokeh as number,
      dofFocus: k.dofFocus as "follow" | "dist",
      dofDist: k.dofDist as number,
      lodNear: perf ? Math.min(k.lodNear as number, 25) : (k.lodNear as number),
      lodMid: perf ? Math.min(k.lodMid as number, 50) : (k.lodMid as number),
    },
    look,
    aoColor,
    tonePass,
    levelsPass,
    fuseWorkers: (k.fuseWorkers as number) || autoFuseWorkers(),
    uploadMB: k.uploadMB as number,
    fossilSimplify: k.fossilSimplify as number,
  };
}

/**
 * Inside the Canvas: the shadow map's size on every shadow-casting light (the Sun declares 2048 in its JSX, which
 * React does not apply again while it stays 2048), and a recompile of the materials when the shadow type changes
 * (three.js keys programs by it but does not notice the change on its own). The type itself is the Canvas's
 * `shadows` prop.
 */
export function RenderTuning({ shadowType, shadowMapSize, shadowsOn, exposure = 1 }: { shadowType: ShadowType; shadowMapSize: number; shadowsOn: boolean; exposure?: number }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  // THE EXPOSURE (렌더 › 밝기 · 톤 › 노출): the renderer's own — what its tone mapping multiplies by when no composer
  // draws the picture, and what the composer's tone pass (TonePass) reads, three.js handing it to every program
  useEffect(() => {
    gl.toneMappingExposure = exposure;
    return () => {
      gl.toneMappingExposure = 1;
    };
  }, [gl, exposure]);
  const lights = useRef<THREE.Light[]>([]);
  const frame = useRef(0);

  const collect = () => {
    const out: THREE.Light[] = [];
    scene.traverse((o) => {
      const l = o as THREE.Light & { shadow?: THREE.LightShadow };
      if (l.isLight && l.shadow) out.push(l);
    });
    lights.current = out;
  };
  const sizeShadows = () => {
    for (const l of lights.current) {
      const s = (l as THREE.Light & { shadow?: THREE.LightShadow }).shadow;
      if (!s || (s.mapSize.x === shadowMapSize && s.mapSize.y === shadowMapSize)) continue;
      s.mapSize.set(shadowMapSize, shadowMapSize);
      // the render target is made at the old size: let three.js make it again
      s.map?.dispose();
      s.map = null;
      s.needsUpdate = true;
    }
  };

  useEffect(() => {
    collect();
    sizeShadows();
  }, [scene, shadowMapSize, shadowsOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const firstType = useRef(true);
  useEffect(() => {
    if (firstType.current) {
      firstType.current = false;
      return;
    }
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      if (Array.isArray(m)) for (const x of m) x.needsUpdate = true;
      else m.needsUpdate = true;
    });
  }, [scene, shadowType]);

  // a light mounted later (or remounted) gets the size too: looked for again now and then
  useFrame(() => {
    if (++frame.current % 120 !== 0) return;
    collect();
    sizeShadows();
  });
  return null;
}

/**
 * THE GRAIN STANDS STILL (the artist, 2026-11-17: "그레인 고정시키고"): postprocessing's NoiseEffect draws a new pattern
 * every frame (its random is seeded by the time); this one is seeded by the pixel alone — the same grain every frame.
 * Premultiplied and screened as the wall's Noise was.
 */
class StillNoiseEffect extends Effect {
  constructor() {
    super(
      "StillNoiseEffect",
      // (uCell: the grain's grain in device pixels — 1, the finest, at any pixel ratio and in a hero still alike: more
      // grains in more pixels, never larger ones (the artist, 2026-11-29: "그레인 알갱이 두 배 되는 건 별로다", "히어로샷에서도
      // 그레인 알갱이가 늘어나는 건 몰라도 커지는 건 의도랑 다른듯"; before, a still set its ratio over the mode's 2))
      "uniform float uCell;\nvoid mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){vec2 q=uCell>1.001?(floor(uv*resolution/uCell)+0.5)*uCell/resolution:uv;vec3 noise=vec3(rand(q*1.618+0.137));outputColor=vec4(min(inputColor.rgb*noise,vec3(1.0)),inputColor.a);}",
      { blendFunction: BlendFunction.SCREEN, uniforms: new Map([["uCell", new THREE.Uniform(1)]]) },
    );
  }
}

/** `cell`: the grain's cell in device pixels (1 = the finest — the wall's, the screen's and a hero still's). */
export function StillNoise({ opacity, cell = 1 }: { opacity: number; cell?: number }) {
  const effect = useMemo(() => new StillNoiseEffect(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  effect.blendMode.opacity.value = opacity;
  (effect.uniforms.get("uCell") as THREE.Uniform<number>).value = cell;
  return <primitive object={effect} dispose={null} />;
}

/**
 * THE LIGHTS BESIDE THE SUN'S (RenderLook): a light from where the picture is looked at from — the faces seen are lit
 * wherever the turning sun stands — and an even light from above and from below. Each is in the scene only while its
 * knob is above 0: with them at 0 the materials' programs are the ones the wall always had.
 */
export function RenderLights({ look }: { look: RenderLook }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const l = light.current;
    if (!l) return;
    l.position.copy(camera.position);
    l.target.position.copy(camera.position).add(camera.getWorldDirection(fwd));
    l.target.updateMatrixWorld();
  });
  const hemi = Math.max(look.skyFill, look.groundFill);
  // (white, by its share: linear values, no colour of their own)
  const [sky, ground] = useMemo(() => {
    const m = Math.max(look.skyFill, look.groundFill, 1e-6);
    return [new THREE.Color().setScalar(look.skyFill / m), new THREE.Color().setScalar(look.groundFill / m)];
  }, [look.skyFill, look.groundFill]);
  return (
    <>
      {look.camLight > 0 && <directionalLight ref={light} intensity={look.camLight} />}
      {hemi > 0 && <hemisphereLight color={sky} groundColor={ground} intensity={hemi} />}
      {look.envLight > 0 && <EnvLight intensity={look.envLight} />}
    </>
  );
}

/**
 * THE ACHROMATIC ENVIRONMENT (RenderLook.envLight): three.js's RoomEnvironment — a grey room lit by white panels —
 * prefiltered once (PMREM) into the scene's environment, while the knob is above 0. Turning it on recompiles the lit
 * materials once (a hitch, then nothing); per pixel it costs about what a few of the lights above do.
 */
function EnvLight({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const target = useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const rt = pm.fromScene(room, 0.04);
    room.dispose();
    pm.dispose();
    return rt;
  }, [gl]);
  useEffect(() => {
    const was = scene.environment;
    scene.environment = target.texture;
    return () => {
      scene.environment = was;
      target.dispose();
    };
  }, [scene, target]);
  useEffect(() => {
    const was = scene.environmentIntensity;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environmentIntensity = was;
    };
  }, [scene, intensity]);
  return null;
}

/** The curves postprocessing draws itself… */
const TONE_MODE: Partial<Record<ToneCurve, ToneMappingMode>> = {
  // (no curve: the light times the exposure, cut off at 1 — what the screen did with it anyway)
  none: ToneMappingMode.LINEAR,
  aces: ToneMappingMode.ACES_FILMIC,
  neutral: ToneMappingMode.NEUTRAL,
  reinhard: ToneMappingMode.REINHARD,
  cineon: ToneMappingMode.OPTIMIZED_CINEON,
};
/** …and the ones drawn here (OwnCurveEffect): the AgX kinds with their look (power, saturation), and Hable's. */
const OWN_CURVE: Partial<Record<ToneCurve, { agx: boolean; power: number; sat: number }>> = {
  agx: { agx: true, power: 1, sat: 1 },
  agxVivid: { agx: true, power: 1, sat: 1.4 },
  agxPunchy: { agx: true, power: 1.35, sat: 1.4 },
  filmic: { agx: false, power: 1, sat: 1 },
};

/**
 * MORE CURVES (the artist, 2026-11-29: "톤매핑 종류 늘려줘 — agx 좋긴 한데 채도가 너무 눌리네..."). AgX presses the
 * colours of everything bright toward white; Blender gives it "looks" applied after its sigmoid, in its own space
 * (Filament's agxLook — three.js leaves that line commented out):
 *  - AgX 채도 살림 (agxVivid): the look's saturation alone, 1.4 — a grey stays exactly the grey of plain AgX.
 *  - AgX 펀치 (agxPunchy): Blender's Punchy — power 1.35 and saturation 1.4 (the midtones go darker, as in Blender).
 *  - 필름 (filmic): John Hable's curve (Uncharted 2) with his exposure bias 2 and white 11.2 — postprocessing's own
 *    UNCHARTED2 has neither and comes out at less than half the brightness.
 * The AgX is three.js's (r186 tonemapping_pars_fragment), line for line, with the look put where it says "Apply AgX look".
 *
 * PLAIN AgX TOO, AND ITS CONTRAST AND HEADROOM (the artist, 2026-11-29: "agx 쓰면 화석 텍스처라 해야하나, 윤곽 등이
 * 눌려서 죽어보이는 거 조절할 방법"). The fossil is white: its pores, edges and shading lie high on AgX's curve, where the
 * sigmoid flattens — the texture is pressed together. Every AgX kind is drawn here now (plain AgX at its defaults is
 * three.js's exactly), with two knobs of its own: the contrast in AgX's log space around the middle grey, before the
 * sigmoid (Blender's contrast looks do it there), and the stops it keeps above the middle grey (LOG2_MAX, 6.5) — fewer
 * stops, the bright end less pressed.
 */
class OwnCurveEffect extends Effect {
  constructor() {
    super(
      "OwnCurveEffect",
      `uniform float uCurveMode;
uniform float uCurveExposure;
uniform float uAgxPower;
uniform float uAgxSat;
uniform float uAgxContrast;
uniform float uAgxHead;
const mat3 OC_SRGB_TO_2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
const mat3 OC_2020_TO_SRGB = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
const mat3 OC_INSET = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
const mat3 OC_OUTSET = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
vec3 ocAgxContrast(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 ocAgx(vec3 c, float power, float sat) {
  c = OC_INSET * (OC_SRGB_TO_2020 * c);
  c = log2(max(c, vec3(1e-10)));
  // (the log range: 10 stops below the middle grey, uAgxHead above it; the contrast around the middle grey's place in it)
  float lo = -12.47393, hi = uAgxHead - 2.47393;
  float pivot = (-2.47393 - lo) / (hi - lo);
  c = clamp((c - lo) / (hi - lo), 0.0, 1.0);
  c = clamp((c - pivot) * uAgxContrast + pivot, 0.0, 1.0);
  c = ocAgxContrast(c);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = pow(max(c, vec3(0.0)), vec3(power));
  c = luma + sat * (c - luma);
  c = OC_OUTSET * c;
  c = pow(max(vec3(0.0), c), vec3(2.2));
  return clamp(OC_2020_TO_SRGB * c, 0.0, 1.0);
}
vec3 ocHable(vec3 x) {
  return ((x * (0.15 * x + 0.05) + 0.004) / (x * (0.15 * x + 0.5) + 0.06)) - 0.0666667;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, vec3(0.0)) * uCurveExposure;
  if (uCurveMode < 0.5) c = ocAgx(c, uAgxPower, uAgxSat);
  else c = clamp(ocHable(2.0 * c) / ocHable(vec3(11.2)), 0.0, 1.0);
  outputColor = vec4(c, inputColor.a);
}`,
      {
        uniforms: new Map([
          ["uCurveMode", new THREE.Uniform(0)],
          ["uCurveExposure", new THREE.Uniform(1)],
          ["uAgxPower", new THREE.Uniform(1)],
          ["uAgxSat", new THREE.Uniform(1)],
          ["uAgxContrast", new THREE.Uniform(1)],
          ["uAgxHead", new THREE.Uniform(6.5)],
        ]),
      },
    );
  }
}

function OwnCurvePass({ curve, agxContrast, agxHead }: { curve: { agx: boolean; power: number; sat: number }; agxContrast: number; agxHead: number }) {
  const gl = useThree((s) => s.gl);
  const effect = useMemo(() => new OwnCurveEffect(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  const u = (name: string, v: number) => ((effect.uniforms.get(name) as THREE.Uniform<number>).value = v);
  u("uCurveMode", curve.agx ? 0 : 2);
  u("uAgxPower", curve.power);
  u("uAgxSat", curve.sat);
  u("uAgxContrast", agxContrast);
  u("uAgxHead", agxHead);
  // (the exposure: the renderer's, as postprocessing's own curves read it — RenderTuning sets it)
  useFrame(() => {
    (effect.uniforms.get("uCurveExposure") as THREE.Uniform<number>).value = gl.toneMappingExposure;
  });
  return <primitive object={effect} dispose={null} />;
}

/** In the composer: the exposure (the renderer's, set by RenderTuning) and the curve. */
export function TonePass({ curve, agxContrast = 1, agxHead = 6.5 }: { curve: ToneCurve; agxContrast?: number; agxHead?: number }) {
  const own = OWN_CURVE[curve];
  if (own !== undefined) return <OwnCurvePass curve={own} agxContrast={agxContrast} agxHead={agxHead} />;
  return <ToneMapping mode={TONE_MODE[curve] ?? ToneMappingMode.LINEAR} />;
}

/**
 * LEVELS ON THE FINISHED PICTURE (렌더 › 밝기 · 톤): done on the picture as the screen shows it (the composer's light
 * is linear: taken to the screen's curve and back), so the knobs act as they do in an image editor — the floor of
 * black lifted, the midtones by a gamma, the contrast around the middle grey, and the colours' strength around each
 * pixel's own grey (채도 — a grey stays a grey). No colour is changed but by these.
 */
class LevelsEffect extends Effect {
  constructor() {
    super(
      "LevelsEffect",
      "uniform float uLift;\nuniform float uGamma;\nuniform float uContrast;\nuniform float uSat;\nvoid mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){vec3 c=pow(max(inputColor.rgb,vec3(0.0)),vec3(1.0/2.2));c+=uLift*max(vec3(0.0),1.0-c);c=pow(c,vec3(1.0/max(uGamma,0.01)));c=(c-0.5)*(1.0+uContrast)+0.5;float l=dot(c,vec3(0.2126,0.7152,0.0722));c=l+uSat*(c-l);outputColor=vec4(pow(max(c,vec3(0.0)),vec3(2.2)),inputColor.a);}",
      { uniforms: new Map([["uLift", new THREE.Uniform(0)], ["uGamma", new THREE.Uniform(1)], ["uContrast", new THREE.Uniform(0)], ["uSat", new THREE.Uniform(1)]]) },
    );
  }
}

export function LevelsPass({ lift, gamma, contrast, saturation = 1 }: { lift: number; gamma: number; contrast: number; saturation?: number }) {
  const effect = useMemo(() => new LevelsEffect(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  (effect.uniforms.get("uLift") as THREE.Uniform<number>).value = lift;
  (effect.uniforms.get("uGamma") as THREE.Uniform<number>).value = gamma;
  (effect.uniforms.get("uContrast") as THREE.Uniform<number>).value = contrast;
  (effect.uniforms.get("uSat") as THREE.Uniform<number>).value = saturation;
  return <primitive object={effect} dispose={null} />;
}
