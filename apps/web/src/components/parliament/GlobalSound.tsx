"use client";
/**
 * GlobalSound — the room's speakers under every V2 global view (space / top / side): the low noise of everybody
 * present (lib/sound/global.ts; brought back from the warehouse for the November show, docs/sound-logic.md §10b).
 * Mounted by app/v2/global/layout.tsx so the views themselves stay untouched.
 *
 * - Starts on the first click or key on the page (browsers block sound before a gesture). ESC mutes this window —
 *   NOT on the exhibition wall (?ui=0): there ESC only leaves full screen, it must never silence the room unseen.
 * - On by default: the exhibition wall has no panel (?ui=0) — then there is no status line either.
 * - An empty world is silent by default (nobody present = no voices, no bed); `빈 세계의 바닥` keeps a floor of noise.
 * - ?sound=0 turns it off entirely (for checks in a Claude browser: no sound through the artist's speakers);
 *   ?sound=mute runs everything silently (to measure the planning: window.__globalSound.stats).
 * - The buildings come from the growing fold (useFoldState): cheap every few seconds, unlike a full fold.
 * - THE KNOBS ARE ON A PAGE OF THEIR OWN (the artist, 2026-12-03: "글로벌 사운드 조절할 수 있도록 사운드만 조절하는
 *   페이지 버튼 홈/리허설에 추가하고 레바 옮겨. 그 값을 전시에서도 쓰게 하고"): /rehearsal/sound (/v2/global/sound,
 *   RoomSoundPage.tsx) lists them; every other global view keeps their values without showing the folder. One set of
 *   values: the wall's (/v2/global/space). A save there reaches a wall that is already open — the exhibition's too —
 *   without a reload: the relay says there is a new save and the wall takes this one group from the server.
 * - While a personal view is open in this browser the test wall is silent (working with the two side by side: its sound
 *   collides with the headset's; lib/sound/personalOpen.ts). The exhibition wall (?ui=0) plays on: there both belong.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { button, folder, levaStore, useControls } from "leva";
import { onGroupPushed, reloadSaved, savable, savedKeyOf, takeFromServer } from "./levaSave";
import { useFoldState } from "./useWorld";
import { useRoomLog } from "@/components/sound/useRoomLog";
import { DEFAULT_FOLD, currentEpochKey, latestS, withoutWear } from "@/lib/parliament";
import { DEFAULT_GLOBAL, GlobalEngine, globalBuildings, presences, type GlobalParams } from "@/lib/sound/global";
import { MOTION_START, NO_MOTION } from "@/lib/sound/globalMotion";
import { watchPersonalOpen } from "@/lib/sound/personalOpen";
import { relayKnobs, relayListen, relayOnKnobs } from "@/lib/parliament/markerRelay";

const ROOT = "소리 (V2 · 스피커)";
/** The page the knobs are listed on, and the name its saves go by on the relay. */
const SOUND_PAGE = "/v2/global/sound";
const RELAY_NAME = "room-sound";
/** The folder of the motion's knobs (as it is written in the schema below). */
const MOTION = "움직임 — 화성 · 변주 · 음역 · 강약 (모두 0 = 지금까지)";
const onSoundPage = () => typeof window !== "undefined" && window.location.pathname === SOUND_PAGE;

function urlFlag(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

export default function GlobalSound() {
  const [off] = useState(() => urlFlag("sound") === "0");
  const [silent] = useState(() => urlFlag("sound") === "mute");
  const [bare] = useState(() => urlFlag("ui") === "0" || urlFlag("demo") === "1");
  const [tuning] = useState(onSoundPage);
  const c = useControls(
    ROOT,
    savable(ROOT, {
      on: { value: true, label: "켜기 (끄고 저장하면 전시 벽도 꺼짐 · 이 창만 끄려면 ESC)" },
      master: { value: DEFAULT_GLOBAL.master, min: 0, max: 1, step: 0.01, label: "음량" },
      cutoff: { value: DEFAULT_GLOBAL.cutoff, min: 80, max: 8000, step: 10, label: "저역통과 (Hz) — 걷는 사람이 많으면 조금 열림" },
      bedPer: { value: DEFAULT_GLOBAL.bedPer, min: 0, max: 0.05, step: 0.001, label: "노이즈 바닥: 한 사람당" },
      bedMax: { value: DEFAULT_GLOBAL.bedMax, min: 0, max: 0.6, step: 0.01, label: "노이즈 바닥: 최대" },
      bedFloor: { value: DEFAULT_GLOBAL.bedFloor, min: 0, max: 0.2, step: 0.005, label: "빈 세계의 바닥 (아무도 없을 때도 남는 노이즈, 0 = 무음)" },
      perVoice: { value: DEFAULT_GLOBAL.perVoice, min: 0, max: 0.4, step: 0.005, label: "한 사람의 낮은 목소리" },
      octavesDown: { value: DEFAULT_GLOBAL.octavesDown, min: -2, max: 4, step: 1, label: "목소리를 내리는 옥타브 (음수 = 올림)" },
      tickLevel: { value: DEFAULT_GLOBAL.tickLevel, min: 0, max: 2, step: 0.01, label: "리듬 흔적 (틱)" },
      hall: { value: DEFAULT_GLOBAL.hall, min: 0, max: 1, step: 0.01, label: "방 (짧은 합성 잔향, ~1 s)" },
      drive: { value: DEFAULT_GLOBAL.drive, min: 1, max: 8, step: 0.1, label: "포화 (1 = 없음)" },
      barSec: { value: DEFAULT_GLOBAL.barSec, min: 1, max: 4, step: 0.1, label: "한 마디 (s) — 헤드셋과 같은 그리드" },
      windowSec: { value: DEFAULT_GLOBAL.windowSec, min: 60, max: 3600, step: 30, label: "있다고 치는 시간 창 (s)" },
      maxVoices: { value: DEFAULT_GLOBAL.maxVoices, min: 2, max: 40, step: 1, label: "목소리를 내는 사람 수 (무거운 순; 틱은 모두) — 오디오 스레드 예산" },
      // THE MOTION (lib/sound/globalMotion.ts; the artist, 2026-12-03: "글로벌 사운드도 화성변화나 변주, 폭넓은 옥타브 폭 등
      // 지금보다 동적이었으면 좋겠음"): every one at 0 is the room as it was — what is saved keeps sounding as saved
      "움직임 — 화성 · 변주 · 음역 · 강약 (모두 0 = 지금까지)": folder(
        {
          "시작값 넣기 (여기서부터 조절 · save 전엔 이 창만)": button(() => levaStore.set(Object.fromEntries(Object.entries(MOTION_START).map(([k, v]) => [`${ROOT}.${MOTION}.${k}`, v])), true)),
          "모두 0으로": button(() => levaStore.set(Object.fromEntries((["harmony", "modulate", "vary", "octaveSpan", "swell"] as const).map((k) => [`${ROOT}.${MOTION}.${k}`, 0])), true)),
          harmony: { value: NO_MOTION.harmony, min: 0, max: 1, step: 0.01, label: "화성 변화 (0 = 각자 제 조성 · 1 = 모두 방의 화음 진행을 따름)" },
          harmonyBars: { value: NO_MOTION.harmonyBars, min: 1, max: 16, step: 1, label: "화음 하나의 길이 (마디) — 여덟 화음이 한 단락, 마지막은 딸림화음" },
          modulate: { value: NO_MOTION.modulate, min: 0, max: 1, step: 0.01, label: "조옮김 (단락마다 다른 조로 떠났다가 돌아옴)" },
          vary: { value: NO_MOTION.vary, min: 0, max: 1, step: 0.01, label: "변주 (옮김 · 뒤집기 · 거꾸로 · 밀기 · 덜기 · 지나는 음 · 쉼)" },
          varyBars: { value: NO_MOTION.varyBars, min: 1, max: 16, step: 1, label: "변주 하나의 길이 (마디)" },
          octaveSpan: { value: NO_MOTION.octaveSpan, min: 0, max: 6, step: 1, label: "음역 폭 (옥타브 · 무거운 사람은 바닥, 가벼운 사람일수록 위)" },
          highLevel: { value: NO_MOTION.highLevel, min: 0, max: 1.5, step: 0.01, label: "위 음역의 크기" },
          highCut: { value: NO_MOTION.highCut, min: 200, max: 10000, step: 50, label: "위 음역의 저역통과 (Hz)" },
          swell: { value: NO_MOTION.swell, min: 0, max: 1, step: 0.01, label: "강약 물결 (세 무리가 번갈아 커졌다 작아짐)" },
          swellBars: { value: NO_MOTION.swellBars, min: 2, max: 64, step: 1, label: "물결 한 번의 길이 (마디)" },
        },
        { collapsed: false },
      ),
    }),
    { collapsed: false, order: 5, render: onSoundPage },
  ) as unknown as GlobalParams & { on: boolean };
  const { on, master, cutoff, bedPer, bedMax, bedFloor, perVoice, octavesDown, tickLevel, hall, drive, barSec, windowSec, maxVoices, harmony, harmonyBars, modulate, vary, varyBars, octaveSpan, highLevel, highCut, swell, swellBars } = c;
  const params = useMemo<GlobalParams>(
    () => ({ master, cutoff, bedPer, bedMax, bedFloor, perVoice, octavesDown, tickLevel, hall, drive, barSec, windowSec, maxVoices, harmony, harmonyBars, modulate, vary, varyBars, octaveSpan, highLevel, highCut, swell, swellBars }),
    [master, cutoff, bedPer, bedMax, bedFloor, perVoice, octavesDown, tickLevel, hall, drive, barSec, windowSec, maxVoices, harmony, harmonyBars, modulate, vary, varyBars, octaveSpan, highLevel, highCut, swell, swellBars],
  );

  // THE SAVES (see the top): from the sound page to the walls, at once
  useEffect(() => {
    if (tuning) return onGroupPushed(ROOT, (ok) => ok && relayKnobs(RELAY_NAME));
    relayListen();
    let timer = 0;
    // (every open wall hears the same word: they do not ask the server in the same instant)
    const take = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void takeFromServer(ROOT), 200 + Math.random() * 800);
    };
    relayOnKnobs((g) => g === RELAY_NAME && take());
    // (and a wall in the same browser, from what the sound page saved here)
    const key = savedKeyOf(ROOT);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key && e.newValue !== null) reloadSaved(ROOT);
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearTimeout(timer);
      relayOnKnobs(null);
      window.removeEventListener("storage", onStorage);
    };
  }, [tuning]);

  const log = useRoomLog(3000); // everybody, including what this tab wrote (useRoomLog.ts)
  const foldCfg = useMemo(() => withoutWear(DEFAULT_FOLD), []);
  const fold = useFoldState(log, foldCfg);
  const engine = useMemo(() => (!off && typeof window !== "undefined" ? new GlobalEngine({ silent }) : null), [off, silent]);
  const onRef = useRef(on);
  useEffect(() => {
    onRef.current = on;
  }, [on]);

  const muted = useRef(false);
  /** A personal view is open beside this test wall: silent (never on the exhibition wall). */
  const yielding = useRef(false);
  const [status, setStatus] = useState("♪ 스피커 (글로벌 뷰) · 클릭하면 시작");
  useEffect(() => {
    if (!engine) return;
    (window as unknown as { __globalSound?: GlobalEngine }).__globalSound = engine;
    const start = () => {
      if (onRef.current && !muted.current && !yielding.current) engine.start().catch(() => {});
    };
    const onKey = (e: KeyboardEvent) => {
      // the exhibition wall: ESC leaves full screen and nothing else (a mute there would be invisible)
      if (e.key === "Escape" && !bare) {
        muted.current = !muted.current;
        if (muted.current) engine.stop();
        else start();
        return;
      }
      start();
    };
    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", onKey);
    const unwatch = bare || tuning
      ? () => {}
      : watchPersonalOpen((open) => {
          yielding.current = open;
          if (open) engine.stop();
          else start();
        });
    return () => {
      unwatch();
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", onKey);
      engine.dispose();
    };
  }, [engine, bare, tuning]);

  useEffect(() => {
    if (!engine) return;
    if (on && !muted.current && !yielding.current) engine.start().catch(() => {}); // a no-op until a gesture has unlocked the audio
    else engine.stop();
  }, [engine, on]);

  // who is present, every second; the buildings from the growing fold every few seconds
  const buildings = useRef<{ at: number; version: number; list: ReturnType<typeof globalBuildings> }>({ at: 0, version: -1, list: [] });
  useEffect(() => {
    if (!engine) return;
    const id = setInterval(() => {
      const epoch = Number(currentEpochKey() ?? 0);
      if (!epoch) {
        // no world yet (a fresh origin): nobody to hear — only the empty world's floor, if any
        engine.update([], [], 0, params);
        return;
      }
      const events = log.all();
      const now = Date.now();
      if (events.length && now - buildings.current.at > 4000 && buildings.current.version !== log.version) {
        buildings.current = { at: now, version: log.version, list: globalBuildings(fold.at(latestS(events)).slabs) };
      }
      const list = buildings.current.list;
      engine.update(presences(events, params.windowSec, list), list, epoch, params);
      if (bare) return;
      const d = engine.debug;
      const chord = engine.harmonyNow;
      const why = !onRef.current ? "꺼짐 (Leva)" : yielding.current ? "꺼짐 (개인뷰가 열려 있음)" : muted.current ? "음소거 (ESC)" : engine.running ? "재생 중" : "클릭하면 시작";
      setStatus(`♪ 스피커 (글로벌 뷰) · ${why} · ${d.voices}명 (건물에 ${d.atBuildings} · 걷는 중 ${d.moving}) · 건물 ${list.length} · bar ${d.bar}${chord ? ` · ${chord}` : ""}${engine.stats.lateBars ? ` · 빠진 마디 ${engine.stats.lateBars}` : ""}${engine.stats.clockSpeed < 0.95 ? ` · 오디오 클럭 ${engine.stats.clockSpeed.toFixed(2)}× (느림)` : ""}${engine.stats.shed ? ` · 덜어냄 ${engine.stats.shed}` : ""} · → ${engine.output}${silent ? " · 무음 측정" : ""}`);
    }, 1000);
    return () => clearInterval(id);
  }, [engine, log, fold, params, bare, silent]);

  if (!engine || bare) return null;
  if (tuning) return <div className="pointer-events-none fixed bottom-6 left-6 z-50 max-w-[60vw] select-none font-mono text-[12px] leading-relaxed text-white/70">{status}</div>;
  return <div className="pointer-events-none fixed bottom-4 right-4 z-50 select-none font-mono text-[10px] text-black/45 mix-blend-difference">{status}</div>;
}
