"use client";
/**
 * ParliamentScene — the player view of the "parliament of things".
 * Pick a role in the Leva panel (demo build), walk (WASD + mouse look after a click), and the
 * role's trace appears in the ground. Only the worker has an effect so far.
 *
 * On a phone: no keys, no pointer lock — a finger held on the screen walks, dragging it then turns (and tips the camera),
 * letting go stays; a finger that slides before it has been held looks round in place; stopping living is a button (SessionHud); tap to go on. Tilt walking (useTilt) is an option in Leva.
 *
 * V2: a visitor's SESSION (useLifeSession, lib/parliament/session.ts + intake.ts): the title screen, the notices, a
 * consent with only yes, the headset — then the life begins at once, always as the worker (2026-10-20: no choice of
 * role, no slot, no verdict); the lifespan runs, near its end the cursor blinks fast, the sound goes dull and the
 * controls stop answering; at the end the visitor is removed, the cause of death is written, and the next one starts
 * afresh. The HUD (SessionHud) says it all in dry
 * text (lib/parliament/script.ts, Korean or English: ?lang= first, then the Leva knob).
 */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Leva, folder, useControls } from "leva";
import { PlayerCursor } from "@/components/mobile/scene/PlayerCursor";
import { RoleField, type ParliamentDebug, type Visitor } from "./RoleField";
import { PointPeople } from "./PointPeople";
import { StreetHud, type LogPlace } from "./StreetHud";
import { PAPER, streetGaze } from "./streetLook";
import { lidarActive, lidarBlack } from "./LidarScan";
import { InkPaper } from "./InkPaper";
import { LEVA_THEME, useFoldControls, useNatureControls } from "./useWorld";
import { savable } from "./levaSave";
import { useSound } from "./useSound";
import SoundButton from "./SoundButton";
import NoiseCraftHost from "./NoiseCraftHost";
import AfterglowSound from "@/components/sound/AfterglowSound";
import { usePerfMeter } from "./usePerfMeter";
import { useParliamentVersion } from "./version";
import { useLifeSession, type LifeSignal } from "./useLifeSession";
import { uploadLifeRecording, useLifeRecording, useLifeRecordingState } from "./useLifeRecording";
import { useTilt, type TiltState } from "./useTilt";
import { usePageLock } from "./usePageLock";
import { usePersonalVisuals } from "./usePersonalVisuals";
import { FuturePeekButton, useFuturePresenceControls } from "./FuturePresence";
import { FutureResiduePressButton, residueActive, residueLook } from "./FutureResidue";
import { futureHold } from "./FutureEncounter";
import { SessionHud } from "./SessionHud";
import { newLook, type LabPage } from "./mobileLab";
import { useReloadOnContextLoss } from "./useReloadOnContextLoss";
import {
  DEFAULT_LIFE,
  HINT_AFTER_SEC,
  HINT_PERIOD_SEC,
  HINT_SHOW_SEC,
  HOLD_SEC,
  NOTICE_LINE_SEC,
  SELF_NEAR_FACTOR,
  STOP_LAST_SEC,
  TILT_TURN_RATE,
  IDLE_AFTER_SEC,
  asLang,
  hindrance,
  isCoarsePointer,
  rhythmOf,
  seedParliamentDemoIfRequested,
  ROLE_IMPLEMENTED,
  wrapCoord,
  type Lang,
  type Ledger,
  type Observation,
  type RoleId,
  QUICK_RESTART_SEC,
} from "@/lib/parliament";
import { announcePersonalOpen } from "@/lib/sound/personalOpen";
import { recordingPageUrl } from "@/lib/sound/recordingUpload";
import { CELL_SIZE } from "@/lib/stratum/field";
import { diagOn, startDiag } from "./diag";

const FOG_COLOR = "#01020a";
/** No sound (V1): nothing to record. */
const NO_RECORDING = { on: false, kbps: 64 };
const ORB_Y = 0.45;
/** A phone: a horizontal drag of about 300 px is a half turn; a vertical one of 300 px runs the camera's whole pitch range. */
const TOUCH_TURN_RAD_PER_PX = Math.PI / 300;
const TOUCH_PITCH_RAD_PER_PX = 1.15 / 300;
/** A phone: a finger that slid this far (px) before it was held long enough to walk looks round instead, until it lifts. */
const TOUCH_LOOK_PX = 10;

/** V2, a phone: a finger on the screen walks (default), or the phone's tilt does (useTilt). */
const PHONE_MODE_OPTIONS: Record<string, "touch" | "tilt"> = {
  "누르기 (꾹 누르면 걷기 · 밀면 둘러보기)": "touch",
  "기울임 (센서)": "tilt",
};

/** Where the player is and how fast they move (world units, /s). */
export interface PlayerState {
  x: number;
  z: number;
  vx?: number;
  vz?: number;
}

const ROLE_OPTIONS: Record<string, RoleId> = {
  "회사원 (worker)": "worker",
  "전사 (warrior) — 효과 미구현": "warrior",
  "양치기 (shepherd) — 효과 미구현": "shepherd",
  "늑대 (wolf) — 효과 미구현": "wolf",
  "나무 (tree) — 효과 미구현": "tree",
};

const V2_BOT_OPTIONS: Record<string, RoleId | "mixed"> = {
  "회사원 (worker)": "worker",
  "섞어서 (worker · cat · car · tree 차례로)": "mixed",
  "길고양이 (street cat)": "cat",
  "자동차 (car)": "car",
  "나무 (tree)": "tree",
};

function useKeys() {
  const k = useRef<Set<string>>(new Set());
  useEffect(() => {
    const dn = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      e.preventDefault();
      k.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => k.current.delete(e.code);
    window.addEventListener("keydown", dn);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", dn);
      window.removeEventListener("keyup", up);
    };
  }, []);
  return k;
}

function Controller({
  playerPosRef,
  playerYawRef,
  setLocked,
  camDist,
  camLerp,
  viscosity,
  lifeRef,
  tiltRef,
  coarse = false,
  holdSec = 0.3,
  getRhythm,
  eye,
  walkSpeed = 7,
  hideCursor = false,
}: {
  playerPosRef: React.MutableRefObject<PlayerState>;
  playerYawRef: React.MutableRefObject<number>;
  setLocked: (v: boolean) => void;
  camDist: number;
  camLerp: number;
  viscosity: number;
  /** V2: the session — the controls only work while it is live (not while the role is drawn, not after the end);
   *  near the end they answer worse and drop out; while X is held to stop living they are dead. */
  lifeRef?: { readonly current: LifeSignal };
  /** A phone in tilt mode: its tilt (useTilt) walks and turns (inactive otherwise). */
  tiltRef?: React.MutableRefObject<TiltState>;
  /** A phone-like device: no pointer lock, no keys — a finger on the screen walks, dragging turns. */
  coarse?: boolean;
  /** A phone: how long a finger is held still before it walks (s); sliding before then looks round in place. */
  holdSec?: number;
  /** The visitor's square blinks their melody (lib/parliament/glyph.ts). */
  getRhythm?: () => boolean[] | null;
  /** 길거리 (2026-11-22, a trial): the eye at a person's height just behind the walker, looking level; off = as it was. */
  eye?: { on: boolean; height: number; back: number; look: number };
  /** Forward speed (world/s; 7 as it was — 길거리 has a knob); sideways is 4.5/7 of it. */
  walkSpeed?: number;
  /** 길거리: the visitor's own body (PointPeople) stands in for the square. */
  hideCursor?: boolean;
}) {
  const { camera, gl } = useThree();
  const keys = useKeys();
  const player = useRef({ x: 0, z: 0, vx: 0, vz: 0 });
  const yaw = useRef(Math.PI);
  const pitch = useRef(0.45);
  const camPos = useRef(new THREE.Vector3(0, 4.5, 7));
  const lookAt = useRef(new THREE.Vector3());
  const group = useRef<THREE.Group>(null);
  /** A phone: a finger is on the screen (= walking). */
  const pressing = useRef(false);
  const holdRef = useRef(holdSec);
  useEffect(() => {
    holdRef.current = holdSec;
  }, [holdSec]);
  /** When the visitor last turned the look themself (ms): the gaze's turn to an asker yields to it. */
  const lastLook = useRef(0);

  useEffect(() => {
    const c = gl.domElement;
    const onMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== c) return;
      const L = lifeRef?.current;
      if (L && L.phase !== "live") return;
      if (L && L.attempt > 0) return;
      const h = L ? hindrance(L.warn, performance.now() / 1000) : null;
      if (h?.dropped) return;
      const look = h?.look ?? 1;
      lastLook.current = performance.now();
      yaw.current -= e.movementX * 0.0025 * look;
      pitch.current = Math.max(0.05, Math.min(1.2, pitch.current + e.movementY * 0.002 * look));
    };
    const onChange = () => setLocked(document.pointerLockElement === c);
    const onClick = () => {
      if (coarse || typeof c.requestPointerLock !== "function") return;
      if (lifeRef && lifeRef.current.phase !== "live") return;
      c.requestPointerLock();
    };
    // a phone: a finger held still on the screen for holdSec walks (pressing.current) until it lets go, and dragging it
    // then turns — about 300 px for a half turn — and tips the camera; a finger that slides before that looks round in
    // place, however long it stays (the artist, 2026-12-03: "그냥 제자리에서 둘러보는 터치 인풋은 따로"). (Stopping
    // living is the HUD's button.)
    // (null = no finger: a touch's identifier is an opaque integer — on iOS large and arbitrary, so no value of it can mean "none")
    const touch: { id: number | null; x: number; y: number; x0: number; y0: number; hold: ReturnType<typeof setTimeout> | null } = { id: null, x: 0, y: 0, x0: 0, y0: 0, hold: null };
    const dropHold = () => {
      if (touch.hold !== null) clearTimeout(touch.hold);
      touch.hold = null;
    };
    const onTouchStart = (e: TouchEvent) => {
      if (!coarse) return;
      // iOS: no text selection, callout or loupe on a long press (pointer events still fire, so the taps that go on
      // through the frame are not lost)
      if (e.cancelable) e.preventDefault();
      dropHold();
      if (e.touches.length !== 1) {
        touch.id = null;
        pressing.current = false;
        return;
      }
      const t = e.touches[0];
      touch.id = t.identifier;
      touch.x = touch.x0 = t.clientX;
      touch.y = touch.y0 = t.clientY;
      if (holdRef.current <= 0) pressing.current = true;
      else
        touch.hold = setTimeout(() => {
          touch.hold = null;
          pressing.current = true;
        }, holdRef.current * 1000);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!coarse || touch.id === null) return;
      let t: Touch | null = null;
      for (let i = 0; i < e.touches.length; i++) if (e.touches[i].identifier === touch.id) t = e.touches[i];
      if (!t) return;
      const dx = t.clientX - touch.x;
      const dy = t.clientY - touch.y;
      touch.x = t.clientX;
      touch.y = t.clientY;
      if (touch.hold !== null && Math.hypot(t.clientX - touch.x0, t.clientY - touch.y0) > TOUCH_LOOK_PX) dropHold();
      const L = lifeRef?.current;
      if (L && (L.phase !== "live" || L.attempt > 0)) return;
      const h = L ? hindrance(L.warn, performance.now() / 1000) : null;
      if (h?.dropped) return;
      const look = h?.look ?? 1;
      if (Math.abs(dx) > 2) lastLook.current = performance.now();
      yaw.current -= dx * TOUCH_TURN_RAD_PER_PX * look;
      pitch.current = Math.max(0.05, Math.min(1.2, pitch.current + dy * TOUCH_PITCH_RAD_PER_PX * look));
    };
    const onTouchEnd = () => {
      dropHold();
      touch.id = null;
      pressing.current = false;
    };
    c.addEventListener("click", onClick);
    c.addEventListener("touchstart", onTouchStart, { passive: false });
    c.addEventListener("touchmove", onTouchMove, { passive: true });
    c.addEventListener("touchend", onTouchEnd);
    c.addEventListener("touchcancel", onTouchEnd);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("pointerlockchange", onChange);
    return () => {
      c.removeEventListener("click", onClick);
      c.removeEventListener("touchstart", onTouchStart);
      c.removeEventListener("touchmove", onTouchMove);
      c.removeEventListener("touchend", onTouchEnd);
      c.removeEventListener("touchcancel", onTouchEnd);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("pointerlockchange", onChange);
      dropHold();
      pressing.current = false;
    };
  }, [gl, setLocked, lifeRef, coarse]);

  useFrame((state, delta) => {
    const p = player.current;
    const k = keys.current;
    const dt = Math.min(delta, 0.05);
    // V2: the input is dead unless the session is live; near the end of the lifespan it answers worse and drops out
    const L = lifeRef?.current;
    const h = L ? hindrance(L.warn, performance.now() / 1000) : null;
    // V2: and on a desktop nothing moves until the visitor has clicked the screen (pointer lock) — the banner says so
    const dead = (!!L && L.phase !== "live") || !!h?.dropped || (L?.attempt ?? 0) > 0 || (!!L && !coarse && document.pointerLockElement !== gl.domElement);
    const gain = h?.gain ?? 1;
    // a phone: the sideways tilt turns, the front-back tilt walks (lib/parliament/tilt.ts)
    const tl = tiltRef?.current;
    const tilt = !dead && coarse && tl?.active ? tl : null;
    if (tilt && tilt.turn !== 0) yaw.current -= tilt.turn * TILT_TURN_RATE * (h?.look ?? 1) * dt;
    // 길거리: whoever asked me something draws the eye — a soft turn their way for a moment, unless I am turning myself
    const gz = streetGaze;
    if (gz.on && state.clock.elapsedTime < gz.until && performance.now() - lastLook.current > 400) {
      let diff = Math.atan2(gz.x - p.x, gz.z - p.z) - yaw.current;
      diff = ((((diff + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
      yaw.current += diff * Math.min(1, dt * 2.5);
    }
    const y = yaw.current;
    const tiltFwd = tilt ? (tilt.fwd >= 0 ? tilt.fwd : tilt.fwd * 0.4) : 0;
    const pressFwd = !dead && coarse && pressing.current ? 1 : 0;
    const fwd = !dead && (k.has("KeyW") || k.has("ArrowUp")) ? 1 : 0;
    const bwd = !dead && (k.has("KeyS") || k.has("ArrowDown")) ? 1 : 0;
    const left = !dead && (k.has("KeyA") || k.has("ArrowLeft")) ? 1 : 0;
    const rgt = !dead && (k.has("KeyD") || k.has("ArrowRight")) ? 1 : 0;
    const tgtFwd = Math.max(-1, Math.min(1, fwd - bwd * 0.4 + tiltFwd + pressFwd)) * walkSpeed * gain;
    const tgtStrafe = (rgt - left) * walkSpeed * (4.5 / 7) * gain;
    const tvx = Math.sin(y) * tgtFwd + -Math.cos(y) * tgtStrafe;
    const tvz = Math.cos(y) * tgtFwd + Math.sin(y) * tgtStrafe;
    const drag = (2.0 + (1 - viscosity) * 13.0) * (h?.response ?? 1);
    const damp = 1.0 - Math.exp(-drag * dt);
    p.vx += (tvx - p.vx) * damp;
    p.vz += (tvz - p.vz) * damp;
    // (the future's scan holds the visitor where they stand: their walking makes the future flow to them instead —
    // FutureEncounter.tsx futureHold; the artist, 2026-11-22: "나는 가만히 있고 풍경이 닥쳐오듯")
    const held = futureHold.on;
    futureHold.vx = held ? p.vx : 0;
    futureHold.vz = held ? p.vz : 0;
    if (!held) {
      p.x += p.vx * dt;
      p.z += p.vz * dt;
    }
    // the world is finite and wraps (world.ts): over the edge, in from the other side — the camera and the look-at
    // move by the same jump, so nothing is seen to happen (the ground is laid out around the player)
    const wx = wrapCoord(p.x);
    const wz = wrapCoord(p.z);
    if (wx !== p.x || wz !== p.z) {
      camPos.current.x += wx - p.x;
      camPos.current.z += wz - p.z;
      lookAt.current.x += wx - p.x;
      lookAt.current.z += wz - p.z;
      p.x = wx;
      p.z = wz;
    }
    playerPosRef.current = { x: p.x, z: p.z, vx: held ? 0 : p.vx, vz: held ? 0 : p.vz };
    playerYawRef.current = y;
    group.current?.position.set(p.x, ORB_Y, p.z);

    if (eye?.on) {
      // 길거리: the eye at a person's height, just behind the walker; the pitch the look gives tilts a level gaze
      const tilt = pitch.current - 0.45;
      const desired = new THREE.Vector3(p.x - Math.sin(y) * eye.back, eye.height, p.z - Math.cos(y) * eye.back);
      camPos.current.lerp(desired, camLerp);
      camera.position.copy(camPos.current);
      const ahead = eye.look * Math.cos(tilt);
      lookAt.current.lerp(new THREE.Vector3(p.x + Math.sin(y) * ahead, eye.height - eye.look * Math.sin(tilt), p.z + Math.cos(y) * ahead), camLerp * 2);
      camera.lookAt(lookAt.current);
    } else {
      const hd = camDist * Math.cos(pitch.current);
      const vd = camDist * Math.sin(pitch.current);
      const desired = new THREE.Vector3(p.x - Math.sin(y) * hd, ORB_Y + vd + 0.4, p.z - Math.cos(y) * hd);
      camPos.current.lerp(desired, camLerp);
      camera.position.copy(camPos.current);
      lookAt.current.lerp(new THREE.Vector3(p.x, ORB_Y + 0.2, p.z), camLerp * 2);
      camera.lookAt(lookAt.current);
    }
  });

  return (
    <group ref={group}>
      {!hideCursor && <PlayerCursor position={[0, -0.25, 0]} getWarn={lifeRef ? () => lifeRef.current.warn : undefined} getRhythm={getRhythm} />}
    </group>
  );
}

/**
 * The faint cell grid, carried along under the player and snapped to whole cells (its lines stay the cells' lines):
 * the world wraps (world.ts), so a grid fixed at the origin would end somewhere.
 */
function FollowGrid({ playerPosRef, size }: { playerPosRef: React.MutableRefObject<PlayerState>; size: number }) {
  const ref = useRef<THREE.GridHelper>(null);
  useFrame(() => {
    const p = playerPosRef.current;
    ref.current?.position.set(Math.round(p.x / CELL_SIZE) * CELL_SIZE, 0.001, Math.round(p.z / CELL_SIZE) * CELL_SIZE);
  });
  return <gridHelper ref={ref} args={[size, 100, "#1a1d33", "#0d0f1c"]} />;
}

/**
 * THE FRAME CEILING's clock (바탕 › 성능 · 상한, the artist 2026-11-27): with the canvas on demand, a frame is asked for
 * at most `fps` times a second (on the display's own beat, so none is torn or doubled). Every useFrame then runs at that
 * rate with its real delta — the long exposure counts frames by delta (InkPaper dtFrames), so its trails keep their length.
 */
function FrameCap({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const step = 1000 / fps;
    let raf = 0;
    let last = -Infinity;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      // (a couple of ms early is still this frame: a 60 Hz beat lands 16.7 ms apart, a 30 fps cap every second one)
      if (t - last >= step - 2) {
        last = t;
        invalidate();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fps, invalidate]);
  return null;
}

/**
 * THE CORNER'S READOUT (the role line, ♪, ●, ⏱) — a component of its own with its own two half-second clocks (the lab's
 * performance pass, 2026-11-28, docs/mobile-view-lab.md § 성능). They lived in ParliamentScene, so the whole scene was
 * drawn again four times a second for them, and each time every one of the view's knob groups was built and read again
 * (Leva's schemas, levaSave inject) — most of the main thread's work outside the frame itself. The same lines in the
 * same place.
 */
function SceneReadout({ withSession, phase, locked }: { withSession: boolean; phase: string; locked: boolean }) {
  const [debug, setDebug] = useState<ParliamentDebug | null>(null);
  // (the recording's running line — its seconds and bytes tick here, not in the scene: useLifeRecording readSettled)
  const recording = useLifeRecordingState();
  useEffect(() => {
    const id = setInterval(() => {
      const d = (window as unknown as { __parliament?: ParliamentDebug }).__parliament;
      if (d) setDebug({ ...d });
    }, 500);
    return () => clearInterval(id);
  }, []);
  // the frame rate on the screen (sound wiring: the lag the artist feels, measured where it happens)
  const perf = usePerfMeter(true);
  return (
    <div className={`pointer-events-none absolute ${withSession ? "left-4 top-4" : "bottom-4 left-4"} select-none space-y-0.5 font-mono text-[9px] text-white/25`}>
      {locked && <div>WASD · mouse · ESC</div>}
      {debug && (
        <div>
          {debug.role}
          {ROLE_IMPLEMENTED[debug.role] ? "" : " (no effect yet)"}
          {withSession ? ` · ${phase}` : ""} · s={debug.s} (offset {debug.offset}) · ({debug.x}, {debug.z}) · events {debug.events} · slabs {debug.slabs} · paths {debug.paths}
          {debug.fold ? ` · ${debug.fold}` : ""}
          {debug.ledger ? ` · ${debug.ledger}` : ""}
        </div>
      )}
      {debug?.sound && <div>♪ {debug.sound}</div>}
      {recording.phase !== "idle" && <div>● {recording.line}</div>}
      {perf && (
        <div>
          ⏱ {perf.fps} fps · 가장 느린 프레임 {perf.p95Ms} ms · 50 ms 넘는 프레임 {perf.slowPerMin}/분{perf.heapMb ? ` · heap ${perf.heapMb} MB` : ""}
          {perf.spans.length ? ` · 최대(ms/분) ${perf.spans.map((s) => `${s.name} ${s.maxMs}`).join(" · ")}` : ""}
        </div>
      )}
    </div>
  );
}

/** The mobile view lab's life: long enough never to end while an asset is tuned (an hour). */
const LAB_LIFE_SEC = 3600;

/**
 * @param lab  THE MOBILE VIEW LAB (mobileLab.ts, 2026-11-23): the life begins at once (no screens before it) and lasts an
 *   hour; an asset page shows its asset alone over the shared ground — bot (present) the people, scan (present) the
 *   place without them, scan (future) the future's place, bot (future) its observers; "preview" runs everything as the
 *   rehearsal does, on the lab's values.
 */
export default function ParliamentScene({ lab }: { lab?: LabPage } = {}) {
  const [demo] = useState(() => seedParliamentDemoIfRequested());
  const hideChrome = demo || (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("ui") === "0");
  useReloadOnContextLoss(hideChrome && !demo);
  // the language the apparatus speaks: ?lang=ko|en on the exhibition URL wins over the Leva knob
  const [langParam] = useState(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("lang") : null));
  // where the visitor is: ?venue=gallery is the exhibition's own machine (the card's QR, no save); any venue is printed
  // on the card ("세지갤러리 · … 출토"); none (a remote visitor) prints the date and time only
  const [venueParam] = useState(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("venue") : null));
  const [locked, setLocked] = useState(false);
  const playerPosRef = useRef<PlayerState>({ x: 0, z: 0, vx: 0, vz: 0 });
  const playerYawRef = useRef(Math.PI);
  // a kick for the Canvas's first measurement: in some embedded browser panes the ResizeObserver does not fire on the
  // first layout and the scene's children never mount until a resize (seen in the desktop app's built-in browser) —
  // once a second until the field reports its first fold, ten times at most
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if ((window as unknown as { __parliament?: unknown }).__parliament || ++n > 10) {
        clearInterval(id);
        return;
      }
      window.dispatchEvent(new Event("resize"));
    }, 1000);
    return () => clearInterval(id);
  }, []);
  const isV2 = useParliamentVersion() === "v2";
  useEffect(() => (isV2 ? announcePersonalOpen() : undefined), [isV2]);
  // an answer (SessionHud) leaves a seed head where the visitor stands (RoleField)
  const answers = useRef(0);
  // …and the word it made (whom to, its seed): the seed head carries it (sound-logic §13d)
  const answerWord = useRef<{ to: string; seed: number } | null>(null);
  const onAnswer = useCallback((to?: string, seed?: number) => {
    answerWord.current = to && seed !== undefined ? { to, seed } : null;
    answers.current++;
  }, []);
  const v2 = () => isV2;
  // V2: while the player view is up the page answers only to the piece (no selection, zoom, scroll, menus)
  usePageLock(isV2);
  // (?diag=1 only: the page reports its frames, spans, sound and future to /api/diag — diag.ts; nothing otherwise)
  useEffect(() => (diagOn() ? startDiag() : undefined), []);
  const witnessRef = useRef<Observation | null>(null);
  // who this life's visitor is, as soon as they exist (the name screen comes before any reading of the world)
  const visitorRef = useRef<Visitor | null>(null);
  // V2: the ledger of this life (lib/parliament/ledger.ts) — written by RoleField, read by the HUD
  const ledgerRef = useRef<Ledger | null>(null);

  const { session: sessionOn, role: roleChoice, lang: levaLang, phoneMode, phoneHoldSec, helpLine, noticeLineSec, logWidth, lifeSec: levaLifeSec, warnSec, endHoldSec, quickRestartSec, lifeRate, selfP, selfNearFactor, holdSec, hintAfterSec, hintPeriodSec, hintShowSec, stopLastSec, offsetWindow, botEnabled, botCount, botRole, botGroups, botSpread, botTimeSpread, pixelDpr, camDist, camLerp, viscosity, fogNear, fogFar } =
    useControls({
      // save / reload row (levaSave.ts): the saved values come back as the defaults on the next load
      "역할 (Role)": folder(
        savable("역할 (Role)", {
        session: { value: true, label: "세션 (슬롯 · 수명 · 퇴장)", render: v2 },
        // V1 only: V2 visitors are always the worker (2026-10-20)
        role: { options: ROLE_OPTIONS, value: "worker" as RoleId, label: "내 역할", render: () => !isV2 },
        lang: { options: { 한국어: "ko", English: "en" } as Record<string, Lang>, value: "ko" as Lang, label: "안내 언어 (?lang= 이 우선)", render: v2 },
        phoneMode: { options: PHONE_MODE_OPTIONS, value: "touch" as "touch" | "tilt", label: "폰 조작", render: v2 },
        phoneHoldSec: { value: 0.3, min: 0, max: 1, step: 0.05, label: "폰: 걷기까지 누르는 시간 (s · 0 = 누르자마자)", render: v2 },
        helpLine: { value: false, label: "자살일 때 상담전화 한 줄", render: v2 },
        noticeLineSec: { value: NOTICE_LINE_SEC, min: 0.2, max: 3, step: 0.1, label: "안내 줄 간격 (s)", render: v2 },
        // the record's width (the artist, 2026-11-27: "대화 콘솔창 길이 때문에 문장이 잘려 보일 때가 있는데 … 콘솔창 크기를
        // 바꾸는 레바"): 0 = as it was (left: 24vw up to 22rem; below / on top: up to 36rem); a long line wraps to two
        logWidth: { value: 0, min: 0, max: 60, step: 1, label: "기록창 폭 (rem, 0 = 기본) — 긴 문장은 두 줄로", render: v2 },
        lifeSec: { value: DEFAULT_LIFE.lifeSec, min: 20, max: 900, step: 5, label: "수명 (s, 실제 시간)", render: v2 },
        warnSec: { value: DEFAULT_LIFE.warnSec, min: 0, max: 120, step: 1, label: "끝이 느껴지는 마지막 (s)", render: v2 },
        endHoldSec: { value: DEFAULT_LIFE.endHoldSec, min: 2, max: 60, step: 1, label: "퇴장 화면 최소 (s) → 그 뒤 스페이스로 다음 세션", render: v2 },
        quickRestartSec: { value: QUICK_RESTART_SEC, min: 0, max: 60, step: 1, label: "끝난 뒤 이 안에 다시 시작하면 안내 생략 (s; 이름은 언제나 나옴)", render: v2 },
        lifeRate: { value: 1, min: 1, max: 30, step: 0.5, label: "수명 시계 배율 (테스트용, 1 = 실제)", render: v2 },
        "그만 살기 (회사원)": folder({
          selfP: { value: DEFAULT_LIFE.selfP ?? 0.35, min: 0, max: 1, step: 0.05, label: "성공 확률 (혼자일 때)", render: v2 },
          selfNearFactor: { value: SELF_NEAR_FACTOR, min: 0, max: 1, step: 0.05, label: "가까운 존재 1명당 ×", render: v2 },
          holdSec: { value: HOLD_SEC, min: 0.5, max: 5, step: 0.5, label: "X 누르는 시간 (s)", render: v2 },
          hintAfterSec: { value: HINT_AFTER_SEC, min: 0, max: 150, step: 5, label: "첫 안내 (s, 삶 시작 뒤)", render: v2 },
          hintPeriodSec: { value: HINT_PERIOD_SEC, min: 5, max: 120, step: 5, label: "안내 간격 (s)", render: v2 },
          hintShowSec: { value: HINT_SHOW_SEC, min: 1, max: 30, step: 1, label: "안내 표시 (s)", render: v2 },
          stopLastSec: { value: STOP_LAST_SEC, min: 0, max: 60, step: 5, label: "죽기 전 불가 (s)", render: v2 },
        }),
        offsetWindow: { value: 120, min: 0, max: 600, step: 5, label: "시각 배정 창 (s) — 새로고침 시 적용" },
        }),
      ),
      "Debug / 봇": folder({
        botEnabled: { value: false, label: "봇 활성화" },
        botCount: { value: 12, min: 1, max: 30, step: 1, label: "봇 수" },
        botRole: { options: isV2 ? V2_BOT_OPTIONS : ROLE_OPTIONS, value: "worker" as RoleId | "mixed", label: "봇 역할" },
        botGroups: { value: 4, min: 1, max: 10, step: 1, label: "봇 무리 수 (무리당 3명 이상이어야 콘크리트)" },
        botSpread: { value: 14, min: 0, max: 60, step: 1, label: "무리 간 거리 (월드)" },
        botTimeSpread: { value: 60, min: 0, max: 600, step: 5, label: "봇 시각 폭 (s, 나 기준 ±절반에서 랜덤)" },
      }),
      "화면": folder({
        pixelDpr: { value: 1, min: 0.15, max: 2, step: 0.05, label: "해상도 (1 = 1x · 2 = 레티나 · 1 미만은 거칠게)" },
        camDist: { value: 7, min: 2, max: 20, step: 0.5 },
        camLerp: { value: 0.07, min: 0.01, max: 0.3, step: 0.01, label: "카메라 부드러움" },
        viscosity: { value: 0.72, min: 0, max: 1, step: 0.01, label: "점성" },
        fogNear: { value: 18, min: 5, max: 80, step: 1 },
        fogFar: { value: 80, min: 20, max: 200, step: 5 },
      }, { collapsed: true }),
    });
  const botFlock = useMemo(() => ({ groups: botGroups, spread: botSpread, timeSpread: botTimeSpread }), [botGroups, botSpread, botTimeSpread]);
  const lifeSec = lab ? LAB_LIFE_SEC : levaLifeSec;
  const lifeCfg = useMemo(
    () => ({ lifeSec, warnSec, endHoldSec, quickRestartSec, rate: lab ? 1 : lifeRate, noticeLineSec, selfP, selfNearFactor, holdSec, hintAfterSec, hintPeriodSec, hintShowSec, stopLastSec }),
    [lifeSec, warnSec, endHoldSec, quickRestartSec, lab, lifeRate, noticeLineSec, selfP, selfNearFactor, holdSec, hintAfterSec, hintPeriodSec, hintShowSec, stopLastSec],
  );
  const withSession = isV2 && sessionOn;
  // …and the visitor's own pick, on the screens before the life (the artist, 2026-12-03), wins over both
  const [pickedLang, setPickedLang] = useState<Lang | null>(null);
  const lang: Lang = pickedLang ?? asLang(langParam, levaLang);
  const cfg = useFoldControls();
  // how many others are near right now (the record's NEAR radius = the fold's presence radius): company makes
  // stopping living less likely (intake.ts selfChance)
  const nearRadius = cfg.radius;
  const getNear = useCallback(() => witnessRef.current?.others.filter((o) => o.dist <= nearRadius).length ?? 0, [nearRadius]);
  const session = useLifeSession(withSession, lifeCfg, lang, getNear, !!lab);
  // THE PICK IS ONE VISITOR'S: on a machine people share it goes back to the address's language with the next one — the
  // title screen come back, a new visitor's notice (a quick restart, straight to the name, is the same one), or a pick
  // left on the title screen. A phone is its owner's and keeps it.
  const sharedMachine = typeof window !== "undefined" && !isCoarsePointer();
  useEffect(() => {
    if (sharedMachine && session.phase === "idle") setPickedLang(null);
  }, [sharedMachine, session.phase]);
  const pickedIn = useRef(session.sessionNo);
  useEffect(() => {
    if (pickedIn.current === session.sessionNo) return;
    pickedIn.current = session.sessionNo;
    if (sharedMachine && session.phase === "notice") setPickedLang(null);
  }, [sharedMachine, session.sessionNo, session.phase]);
  useEffect(() => {
    if (!sharedMachine || !pickedLang || session.phase !== "idle") return;
    const t = window.setTimeout(() => setPickedLang(null), IDLE_AFTER_SEC * 1000);
    return () => window.clearTimeout(t);
  }, [sharedMachine, pickedLang, session.phase]);
  // a phone: a finger walks by default; its tilt walks instead in tilt mode (useTilt; nothing on the iMac)
  const { tiltRef, coarse } = useTilt(withSession, withSession ? session.lifeRef : undefined, phoneMode);
  // the role the visitor leaves traces as: in V2 always the worker (before the life — IDLE — they leave nothing, see
  // RoleField); V1 takes the Leva knob
  const role: RoleId = isV2 ? "worker" : roleChoice;
  // V2: the headset sound (null in V1); with a session ESC releases the look, so it is not the mute key then
  const sound = useSound({ escMute: !withSession });
  // a word another left, found (SessionHud's record): the headset plays the leaver's melody once
  const soundEngine = sound?.engine;
  const onFound = useCallback((o: string) => soundEngine?.found(o), [soundEngine]);
  // V2: the life's sound recorded from the name to the end of the reverb (useLifeRecording.ts; the card's QR)
  const recording = useLifeRecording(withSession ? session : null, sound, visitorRef, sound?.record ?? NO_RECORDING);
  // the card's QR from the moment the card is up: the life's own page (/rec/<id>), which waits for the recording — it
  // goes up by itself once the reverb has rung out (the artist, 2026-11-22); none when nothing is being recorded
  const recordingQr = recording.url ?? (recording.id && recording.phase !== "failed" && recording.phase !== "idle" ? recordingPageUrl(recording.id) : undefined);
  // (the frame rate on the screen and the role line: SceneReadout's own, so the scene is not drawn again for them)
  // a mute never carries over to the next visitor (sound wiring)
  useEffect(() => {
    if (sound?.muted) sound.toggleMute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.sessionNo]);
  const { cfg: natureCfg, pointSize, pathDots, pathLine } = useNatureControls();
  // V2: what the player view adds so the visitor's effect on the ground lands (Leva 개인뷰 비주얼)
  const visuals = usePersonalVisuals();
  const brutal = isV2 && visuals.look === "brutal";
  // THE FUTURE UNDER THE VISITOR'S FEET (FuturePresence.tsx, a trial of 2026-11-22; Leva 미래 (개인뷰 · 시험), ?future=)
  const futureKnobs = useFuturePresenceControls(isV2);
  // the lab's asset pages: the future's place on scan (future), its observers on bot (future), nothing of it elsewhere
  // — and nothing of the future while the lidar scan reads the place, wherever it runs: neither its lines nor its
  // observers (the artist, 2026-11-24: "레이더 돌릴 때는 가려줘", the future's lines). (usePersonalVisuals above has set
  // the lidar's look for this render, so this reads the switch as it is now.)
  const lidarOn = lidarActive();
  // THE EXHIBITION'S PERSONAL VIEW STAYS AS IT WAS (the artist, 2026-11-27: "예전버전은 온전히 남아야 하는데 예전버전에서
  // (갤러리/리허설 등) 미래 관찰자가 보여"): outside the lab's look (mobileLab.ts newLook — the lab's pages and the
  // experiment address) no future is drawn, neither its observers nor its place — unless the address asks for it
  // (?future=, the old trial switch).
  const [futureAsked] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("future"));
  const lookOn = newLook();
  const future = useMemo(() => {
    if (lidarOn || (!lookOn && !futureAsked)) return { ...futureKnobs, on: false, overlayOn: false, encounterOn: false };
    // THE OBSERVERS ON HOLD (the artist, 2026-11-27: "일단 해당 랩 말고는 걍 다 안 보이게 해놔 … 보류 차원에서"): they
    // walk only on bot (future)'s own lab page — not on the action preview, the experiment address or a ?future= one
    // (the future's place stays as it was there). Lift the hold by returning futureKnobs here again.
    if (!lab || lab === "preview") return { ...futureKnobs, on: futureKnobs.overlayOn, encounterOn: false };
    // THE BODY-SHAPED WINDOWS RETIRED (the artist, 2026-11-28: "몸 모양 창은 이제 안 쓸 거잖아, 잔류를 왜 따로 계산하고
    // 있지?"): the future's crossing is the scan residue's alone (FutureResidue.tsx) — no encounter of its own on any lab
    // page (bot (future)'s own page taken down 2026-11-28: mobileLab RETIRED_PAGES)
    const overlayOn = lab === "scan-future";
    return { ...futureKnobs, on: overlayOn, overlayOn, encounterOn: false };
  }, [futureKnobs, lab, lidarOn, lookOn, futureAsked]);
  // …and the people only where they are the asset (or everything is)
  const labPeople = !lab || lab === "preview" || lab === "bot-present";
  const getRhythm = useCallback(() => (witnessRef.current ? rhythmOf(witnessRef.current.me) : null), []);

  const grid = useMemo(() => 100 * CELL_SIZE, []);
  // 길거리: the fog pulled in to the view radius; the log's place by the eye and the device
  const street = visuals.street;
  const viewOn = isV2 && street.view.on;
  // 흰 바탕 (오가닉): the brutal look on paper — a white ground, a white fog (things pale to nothing)
  const paper = isV2 && brutal && street.paper;
  // (the lidar scan on the photo's black ground — LidarScan.tsx, scan (present) only for now: no paper, the log not inverted)
  // (the scan's black whatever the paper switch says: with 흰 바탕 off the old black mode's fog colour showed instead)
  const scanBlack = lidarBlack();
  const ground = scanBlack ? "#000000" : brutal ? (paper ? PAPER : "#000000") : FOG_COLOR;
  const paperFog = isV2 && brutal && street.paper && !viewOn;
  const fogN = viewOn ? street.view.radius * 0.45 : paperFog ? 12 : fogNear;
  const fogF = viewOn ? street.view.radius : paperFog ? 44 : fogFar;
  const logPlace: LogPlace = !isV2 || street.logPlace === "bottom" ? "bottom" : street.logPlace === "auto" ? (street.eye.on ? (coarse ? "top" : "left") : "bottom") : street.logPlace;
  // THE RECORD AS A LONG PANEL ON THE LEFT (the artist, 2026-11-28: "언어정보 주는 콘솔창이 왼쪽에 아예 긴 패널로 존재하도록 해야
  // 사람들이 그나마 읽을 것 같음"): with the lab's look, while a life is lived, the left place is a solid column the
  // screen's full height and the view begins beside it (its width in --log-panel, read by SessionHud and StreetHud) —
  // ~370 px on the show's portrait 1080 pt; the 기록창 폭 knob, when set, gives it
  // (since the artist's "예전이 더 나은 것 같긴 함 비주얼적으로": a choice — 기록 › 왼쪽 모양, the floating box by default)
  const logPanel = lookOn && logPlace === "left" && street.log.leftStyle === "panel" && session.phase === "live";
  const logPct = lookOn ? street.log.widthPct : 0;
  const logPanelW = logPct > 0 ? `max(16rem, ${logPct}vw)` : logWidth > 0 ? `min(92vw, ${logWidth}rem)` : "clamp(min(20rem, 60vw), 34vw, 38rem)";
  // what SessionHud draws: the panel, or (with the lab's look) the box at this width, these many lines, this much fade
  const logLook = lookOn ? { panel: logPanel, width: logPct > 0 ? `max(14rem, ${logPct}vw)` : null, lines: street.log.lines, fade: street.log.fade } : null;
  const getFar = useCallback(() => witnessRef.current?.far, []);
  // the drawing's density: the paper look at the device's own (at least 1.5, at most 2) — and under the lab's look, no
  // more than the frame ceiling's (바탕 › 성능 · 상한); the old view's as it was
  const dprWant = paper ? Math.min(2, Math.max(pixelDpr, typeof window !== "undefined" ? window.devicePixelRatio : 1, 1.5)) : pixelDpr;
  const dpr = lookOn ? Math.min(Math.max(0.5, visuals.frame.maxDpr), dprWant) : dprWant;
  const fpsCap = lookOn && visuals.frame.maxFps < 59.5 ? Math.max(5, visuals.frame.maxFps) : 0;
  // THE CANVAS'S OWN BUFFER (the lab's performance pass, 2026-11-28, docs/mobile-view-lab.md § 성능): on paper the frame
  // reaches the screen as one full-screen picture (InkPaper's compose) — the scene itself is drawn into InkPaper's own
  // targets, which never had samples — so the screen's 4× multisampling smoothed nothing but cost its resolve every frame
  // (2–3 ms of a phone-size frame; at 2160×3840, 22–26 → 36 fps without it); it stays for the old view, which draws
  // straight to the screen. Read
  // once, as the context is made (a context cannot change it): the page's saved look decides. And nothing reads the
  // canvas back here (no capture of this view), so its picture need not be kept after it is shown.
  const [canvasAA] = useState(() => !paper);

  return (
    <div
      className="h-full w-full"
      style={{ touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", WebkitTapHighlightColor: "transparent", ["--log-panel" as string]: logPanel ? logPanelW : "0px" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Leva hidden={hideChrome} theme={LEVA_THEME} />
      <Canvas
        camera={{ position: [0, 4.5, 7], fov: 60 }}
        // 흰 바탕: the personal view is not pixel-bound — the paper is drawn at the device's own density (up to 2), edges soft
        dpr={dpr}
        frameloop={fpsCap ? "demand" : "always"}
        gl={{ antialias: canvasAA, alpha: false, preserveDrawingBuffer: false }}
        // the pixel feel lives in the text (2026-10-28): the 3D is smooth unless the resolution knob is turned down
        style={{ background: ground, imageRendering: pixelDpr < 1 ? "pixelated" : "auto", ...(logPanel ? { marginLeft: "var(--log-panel)", width: "calc(100% - var(--log-panel))" } : null) }}
      >
        <color attach="background" args={[ground]} />
        {fpsCap > 0 && <FrameCap fps={fpsCap} />}
        {(!brutal || (isV2 && (visuals.street.fog || viewOn || paper))) && <fog attach="fog" args={[ground, fogN, fogF]} />}
        <ambientLight intensity={0.35} />
        <directionalLight position={[8, 15, 6]} intensity={0.9} color="#c8d8f0" />
        {/* the ground: faint cell lines (one cell = CELL_SIZE), carried along under the player */}
        {!brutal && <FollowGrid playerPosRef={playerPosRef} size={grid} />}
        <Controller
          key={`controller-${session.sessionNo}`}
          playerPosRef={playerPosRef}
          playerYawRef={playerYawRef}
          setLocked={setLocked}
          camDist={camDist}
          camLerp={camLerp}
          viscosity={viscosity}
          lifeRef={withSession ? session.lifeRef : undefined}
          tiltRef={tiltRef}
          coarse={coarse}
          holdSec={phoneHoldSec}
          getRhythm={withSession ? getRhythm : undefined}
          eye={isV2 ? visuals.street.eye : undefined}
          walkSpeed={isV2 ? visuals.street.walkSpeed : 7}
          hideCursor={(isV2 && withSession && visuals.street.people && visuals.street.look.meBody) || paper}
        />
        <RoleField
          key={`field-${session.sessionNo}`}
          sessionNo={session.sessionNo}
          visitorRef={visitorRef}
          playerPosRef={playerPosRef}
          role={role}
          cfg={cfg}
          natureCfg={natureCfg}
          pointSize={pointSize}
          pathDots={pathDots}
          pathLine={pathLine}
          offsetWindow={offsetWindow}
          lifeSec={lifeSec / Math.max(1, lifeRate)}
          botCount={botEnabled ? botCount : 0}
          botRole={botRole}
          botFlock={botFlock}
          sound={sound}
          playerYawRef={playerYawRef}
          lifeRef={withSession ? session.lifeRef : undefined}
          witnessRef={withSession ? witnessRef : undefined}
          ledgerRef={withSession ? ledgerRef : undefined}
          grass={isV2 ? visuals.grass : undefined}
          marks={isV2 ? visuals.marks : undefined}
          answers={answers}
          answerWord={answerWord}
          future={isV2 ? future : undefined}
        />
        {/* 길거리 (2026-11-22, a trial): the others as walking point silhouettes, read from the record's far list */}
        {/* 먹과 종이: the finish pass over the whole frame while the paper look is on (InkPaper) */}
        {paper && <InkPaper look={street.ink} fogFar={fogF} />}
        {isV2 && withSession && ((visuals.street.people && labPeople) || visuals.street.partial) && (
          <PointPeople
            getOthers={() => witnessRef.current?.far ?? null}
            playerPosRef={playerPosRef}
            look={visuals.street.partial ? visuals.street.partialLook : visuals.street.look}
            phone={coarse}
            me={{ get: () => ({ ...playerPosRef.current, heading: playerYawRef.current }), rhythm: getRhythm }}
            viewFog={viewOn}
          />
        )}
      </Canvas>
      {/* the peek into the future (FuturePresence.tsx mode "peek"): the phone's button, the desktop's key, while live */}
      {isV2 && future.on && future.overlayOn && future.mode === "peek" && (!withSession || session.phase === "live") && <FuturePeekButton coarse={coarse} />}
      {/* the scan's residue, "F 누를 때": a tap counts as an observer crossing me (FutureResidue.tsx) */}
      {isV2 && residueActive() && residueLook.showWhen === "press" && (!withSession || session.phase === "live") && <FutureResiduePressButton coarse={coarse} />}

      {/* 흰 바탕: the log keeps its shape and place, its colours turned for paper while the life runs (the dark screens
          before and after stay as they are) */}
      <div className="pointer-events-none absolute inset-0" style={paper && !scanBlack && session.phase === "live" ? { filter: "invert(1)" } : undefined}>
      {withSession && !demo && (
        <SessionHud key={session.sessionNo} session={session} witnessRef={witnessRef} visitorRef={visitorRef} ledgerRef={ledgerRef} locked={locked} lifeSec={lifeSec} lang={lang} onLang={lab ? undefined : setPickedLang} helpLine={helpLine} holdSec={holdSec} noticeLineSec={noticeLineSec} coarse={coarse} footprint={visuals.footprint} card={visuals.card} venue={venueParam} recordingUrl={recordingQr} uploadRecording={uploadLifeRecording} onAnswer={onAnswer} onFound={onFound} logPlace={logPlace} logWidth={logWidth} logLook={logLook} />
      )}
      {/* 길거리 › 방향 말: the nearest one beyond the eye's reach, as a line beside the log (StreetHud) */}
      {withSession && !demo && isV2 && street.hints.on && session.phase === "live" && (
        <StreetHud getFar={getFar} playerPosRef={playerPosRef} playerYawRef={playerYawRef} place={logPlace} lang={lang} coarse={coarse} nearRadius={viewOn ? street.view.radius : 8} farRadius={street.hints.radius} everySec={street.hints.everySec} />
      )}
      </div>
      {/* sound wiring (v4 A2): the artist's NoiseCraft patch as a hidden instrument, playing while LIVE */}
      {sound && sound.params.instrument !== "webaudio" && <NoiseCraftHost sound={sound} live={!withSession || session.phase === "live"} />}
      {sound && withSession && <AfterglowSound sound={sound} />}
      {/* sound wiring: this window's ♪ switch — while LIVE only (the HUD owns the dark screens), top-right beside the HUD */}
      {sound && !hideChrome && (!withSession || session.phase === "live") && <SoundButton sound={sound} corner={withSession ? "top-right" : "bottom"} />}
      {!locked && !hideChrome && !withSession && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="font-mono text-[11px] tracking-[0.35em] text-white/15">click to enter</p>
        </div>
      )}
      {!hideChrome && <SceneReadout withSession={withSession} phase={session.phase} locked={locked} />}
    </div>
  );
}
