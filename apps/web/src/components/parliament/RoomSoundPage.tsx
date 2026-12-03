"use client";
/**
 * RoomSoundPage — what /v2/global/sound holds besides the sound (GlobalSound.tsx, in the layout): the world it plays,
 * heard from the bot server and never written to (hearOnly), and the Leva panel. Nothing is drawn, so it opens at once
 * on any machine and can stay open beside the wall.
 */

import { useRef } from "react";
import Link from "next/link";
import { Leva } from "leva";
import type { BotKind } from "@/lib/parliament/botWorld";
import { LEVA_THEME, useWorld } from "./useWorld";
import { botServerOn, useBotServer } from "./useBotServer";

const NO_SETUP = () => null;

export default function RoomSoundPage() {
  const log = useWorld();
  const kinds = useRef(new Map<string, BotKind>());
  useBotServer(log, botServerOn(), NO_SETUP, kinds.current, true);
  return (
    <div className="min-h-screen w-full bg-[#0b0c10] px-6 py-6 font-mono text-[12px] leading-relaxed text-white/70">
      <Leva theme={LEVA_THEME} />
      <div className="flex items-center gap-4">
        <Link href="/" className="text-white/40 hover:text-white/80">
          ← home
        </Link>
        <span className="text-white">글로벌 소리 (전시 스피커)</span>
        <Link href="/v2/sound/output" className="border border-white/30 px-2 py-0.5">
          출력 장치…
        </Link>
      </div>
      <div className="mt-4 max-w-[46ch] text-white/50">
        <p>화면을 한 번 클릭하면 이 창에서도 들려요. ESC는 이 창만 음소거해요.</p>
        <p className="mt-2">save를 누르면 전시 벽이 새로고침 없이 이 값으로 바뀌어요. 누르기 전까지는 이 창에서만 들려요.</p>
      </div>
    </div>
  );
}
