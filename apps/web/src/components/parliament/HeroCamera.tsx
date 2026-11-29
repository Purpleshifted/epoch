/**
 * THE HERO SHOT'S CAMERA (the artist, 2026-11-29: "녹화할 때 돌아가는 뷰 자동으로 넣고 싶으니까 카메라 폴더 하나 만들어봐";
 * of a recording, before: "살짝 돌리거나 여러각도 보여주는 용도라서 3-4초 정도"). A move of the camera, in the 히어로샷
 * group's 카메라 folder:
 *   - 지금 자리에서: from where the camera is, turned round where it looks by 옆으로 도는 각도, raised or lowered by
 *     위아래 각도, brought nearer or further by 다가가기 (%);
 *   - 두 자리 사이 (A → B): from one kept place to another (where the camera stood and where it looked — the buttons
 *     지금 자리를 A로 · B로), turning the short way round;
 * over 걸리는 시간, on 움직임 곡선, standing still 앞뒤 멈춤 before and after (room for the cut). It plays with 미리
 * 돌려보기, or with the recording (HeroRecord.tsx: 녹화 시작 starts it, and at its end the recording stops and saves); then
 * the camera goes back to where it began (처음 자리로 돌아오기). The hand does not steer while it moves.
 *
 * BY THE CLOCK: the recording takes the screen as it is drawn (real time), so the move is as smooth as the screen is —
 * the line on the frame says its time. Never saved, as the whole group.
 */

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { button, folder, useControls } from "leva";
import * as THREE from "three";
import { scenePerf } from "./stillHold";

const GROUP = "히어로샷"; // (never saved — HeroShot.tsx)
const FOLDER = "카메라 (녹화 때 돌아가는 뷰)";
const DEG = Math.PI / 180;

type Mode = "here" | "ab";
type Ease = "inout" | "linear" | "in" | "out";

export interface HeroCameraSettings {
  mode: Mode;
  turn: number;
  tilt: number;
  dolly: number;
  sec: number;
  ease: Ease;
  hold: number;
  withRec: boolean;
  back: boolean;
}

/** The orbit controls as the camera uses them (drei's OrbitControls). */
export interface HeroOrbit {
  target: THREE.Vector3;
  object: THREE.Camera;
  update: () => void;
  enabled?: boolean;
  enableDamping?: boolean;
}

// what the folder's buttons ask of the camera (taken by HeroCameraMove, inside the Canvas, on its next frame)
type Cmd = "play" | "play-rec" | "stop" | "setA" | "setB";
const cmds: Cmd[] = [];

// the line on the frame — outside React's state, so that its change redraws only the line
let line = "";
const listeners = new Set<() => void>();
function say(s: string) {
  if (s === line) return;
  line = s;
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};

/** The 카메라 folder in the 히어로샷 group (its inputs join it: Leva merges a group's inputs from several hooks). */
export function useHeroCamera(enabled: boolean): HeroCameraSettings {
  const k = useControls(
    GROUP,
    {
      [FOLDER]: folder(
        {
          camMode: { options: { "지금 자리에서": "here", "두 자리 사이 (A → B)": "ab" }, value: "here", label: "움직임" },
          camTurn: { value: 30, min: -180, max: 180, step: 1, label: "옆으로 도는 각도 (° · − = 반대쪽으로)", render: (get: (p: string) => unknown) => get(`${GROUP}.${FOLDER}.camMode`) === "here" },
          camTilt: { value: 0, min: -60, max: 60, step: 1, label: "위아래 각도 (° · + = 더 위에서 내려다봄)", render: (get: (p: string) => unknown) => get(`${GROUP}.${FOLDER}.camMode`) === "here" },
          camDolly: { value: 0, min: -60, max: 60, step: 1, label: "다가가기 (% · + = 가까이 · − = 멀리)", render: (get: (p: string) => unknown) => get(`${GROUP}.${FOLDER}.camMode`) === "here" },
          "지금 자리를 A로 (두 자리 사이)": button(() => cmds.push("setA")),
          "지금 자리를 B로 (두 자리 사이)": button(() => cmds.push("setB")),
          camSec: { value: 4, min: 1, max: 30, step: 0.5, label: "걸리는 시간 (초)" },
          camEase: { options: { "천천히 시작·끝": "inout", "일정하게": "linear", "천천히 시작": "in", "천천히 끝": "out" }, value: "inout", label: "움직임 곡선" },
          camHold: { value: 0.5, min: 0, max: 3, step: 0.1, label: "앞뒤 멈춤 (초 · 녹화에서 자를 여유)" },
          camWithRec: { value: true, label: "녹화 시작하면 같이 움직이기 (끝나면 녹화 멈추고 저장)" },
          camBack: { value: true, label: "끝나면 처음 자리로 돌아오기" },
          "미리 돌려보기 (녹화 없이)": button(() => cmds.push("play")),
          "멈추기 (처음 자리로)": button(() => cmds.push("stop")),
        },
        { collapsed: false, render: (get: (p: string) => unknown) => get(`${GROUP}.on`) === true },
      ),
    },
    { order: 0.4, collapsed: false, render: () => enabled },
  ) as unknown as {
    camMode: Mode;
    camTurn: number;
    camTilt: number;
    camDolly: number;
    camSec: number;
    camEase: Ease;
    camHold: number;
    camWithRec: boolean;
    camBack: boolean;
  };
  return { mode: k.camMode, turn: k.camTurn, tilt: k.camTilt, dolly: k.camDolly, sec: k.camSec, ease: k.camEase, hold: k.camHold, withRec: k.camWithRec, back: k.camBack };
}

/** The camera's line on the frame (HeroFrame's children). */
export function HeroCameraLine() {
  const s = useSyncExternalStore(subscribe, () => line, () => "");
  return s ? <div>{s}</div> : null;
}

/** A place: where the camera looks, and where it stands round that (radius, polar from straight up, azimuth). */
interface Pose {
  target: THREE.Vector3;
  sph: THREE.Spherical;
}
const poseOf = (o: HeroOrbit): Pose => ({
  target: o.target.clone(),
  sph: new THREE.Spherical().setFromVector3(o.object.position.clone().sub(o.target)),
});
const tmp = new THREE.Vector3();
function put(o: HeroOrbit, target: THREE.Vector3, r: number, phi: number, theta: number): void {
  o.target.copy(target);
  tmp.setFromSphericalCoords(r, phi, theta);
  o.object.position.copy(target).add(tmp);
  o.update();
}
function ease(t: number, e: Ease): number {
  if (e === "linear") return t;
  if (e === "in") return t * t * t;
  if (e === "out") return 1 - (1 - t) ** 3;
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Inside the Canvas while the hero mode is on: the move, every frame by the clock. `recording` (HeroRecord) starts it
 * when 녹화 시작하면 같이 움직이기 is on, and `onEnd` stops the recording at its end.
 */
export function HeroCameraMove({
  controls,
  set,
  recording,
  onEnd,
}: {
  controls: React.MutableRefObject<unknown>;
  set: HeroCameraSettings;
  recording: boolean;
  onEnd: () => void;
}) {
  const live = useRef({ set, onEnd });
  live.current = { set, onEnd };
  /** The kept places (A, B) — for this mode's life. */
  const ab = useRef<{ a: Pose | null; b: Pose | null }>({ a: null, b: null });
  /** The move under way: its start, its two ends, when it began, whether the recording started it. */
  const run = useRef<{ from: Pose; to: Pose; dTheta: number; at: number; rec: boolean; endedAt: number } | null>(null);
  const orbit = () => controls.current as HeroOrbit | null;

  const start = (rec: boolean): void => {
    const o = orbit();
    if (!o) return;
    const s = live.current.set;
    let from: Pose, to: Pose, dTheta: number;
    if (s.mode === "ab") {
      const { a, b } = ab.current;
      if (!a || !b) {
        say(`카메라: ${!a && !b ? "A와 B" : !a ? "A" : "B"}를 먼저 정하기 (지금 자리를 A로 · B로)`);
        return;
      }
      from = a;
      to = b;
      dTheta = wrap(b.sph.theta - a.sph.theta);
    } else {
      from = poseOf(o);
      const r = from.sph.radius * Math.max(0.05, 1 - s.dolly / 100);
      const phi = THREE.MathUtils.clamp(from.sph.phi - s.tilt * DEG, 0.01, Math.PI - 0.01);
      to = { target: from.target.clone(), sph: new THREE.Spherical(r, phi, from.sph.theta + s.turn * DEG) };
      dTheta = s.turn * DEG;
    }
    // (the hand does not steer while it moves; no glide left over from a drag carries it off its path)
    o.enabled = false;
    o.enableDamping = false;
    put(o, from.target, from.sph.radius, from.sph.phi, from.sph.theta);
    run.current = { from, to, dTheta, at: scenePerf(), rec, endedAt: -1 };
  };
  const finish = (snapBack: boolean): void => {
    const o = orbit();
    const r = run.current;
    run.current = null;
    if (o) {
      if (snapBack && r) put(o, r.from.target, r.from.sph.radius, r.from.sph.phi, r.from.sph.theta);
      o.enabled = true;
      o.enableDamping = true;
    }
  };

  // the recording started: the move with it (when asked)
  const wasRec = useRef(recording);
  useEffect(() => {
    if (recording && !wasRec.current && live.current.set.withRec) cmds.push("play-rec");
    wasRec.current = recording;
  }, [recording]);
  // the mode left: the hand back, the camera where it began
  useEffect(
    () => () => {
      if (run.current) finish(true);
      cmds.length = 0;
      say("");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame(() => {
    const o = orbit();
    // the buttons' asks
    while (cmds.length) {
      const c = cmds.shift() as Cmd;
      if (!o) continue;
      if (c === "setA" || c === "setB") {
        ab.current[c === "setA" ? "a" : "b"] = poseOf(o);
        const { a, b } = ab.current;
        say(`카메라: ${c === "setA" ? "A" : "B"} 정함${a && b ? " · A와 B 둘 다 있음" : ""}`);
      } else if (c === "stop") {
        if (run.current) finish(true);
        say("카메라: 멈춤");
      } else if (c === "play" || c === "play-rec") {
        if (run.current) finish(false);
        start(c === "play-rec");
      }
    }
    const r = run.current;
    if (!r || !o) return;
    const s = live.current.set;
    // (the scene's clock: a hero still drawn in the middle holds the move — stillHold.ts)
    const now = scenePerf();
    const hold = Math.max(0, s.hold) * 1000;
    const dur = Math.max(0.1, s.sec) * 1000;
    const t = Math.max(0, Math.min(1, (now - r.at - hold) / dur));
    const e = ease(t, s.ease);
    // the place at e: where it looks between the two, the distance on a log scale, round the short way (A → B) or by
    // the turn asked (지금 자리에서), up and down between
    const target = tmp.copy(r.from.target).lerp(r.to.target, e).clone();
    const rad = r.from.sph.radius * Math.pow(r.to.sph.radius / Math.max(1e-6, r.from.sph.radius), e);
    const phi = r.from.sph.phi + (r.to.sph.phi - r.from.sph.phi) * e;
    const theta = r.from.sph.theta + r.dTheta * e;
    put(o, target, rad, phi, theta);
    const total = (2 * hold + dur) / 1000;
    const el = (now - r.at) / 1000;
    say(`카메라: ${s.mode === "ab" ? "A → B" : "돌기"} ${Math.min(el, total).toFixed(1)} / ${total.toFixed(1)}초${r.rec ? " · 녹화와 함께" : ""}`);
    if (now - r.at < 2 * hold + dur) return;
    // the end: the recording stops (it started it), and the camera goes back a moment later — not in the last frames
    // the recording takes
    if (r.endedAt < 0) {
      r.endedAt = now;
      if (r.rec) live.current.onEnd();
      if (!s.back) {
        finish(false);
        say("카메라: 끝");
      }
      return;
    }
    if (now - r.endedAt > 400) {
      finish(true);
      say("카메라: 끝 · 처음 자리로");
    }
  });
  return null;
}
