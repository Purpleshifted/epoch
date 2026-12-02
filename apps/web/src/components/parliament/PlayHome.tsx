"use client";
/**
 * PlayHome — the way back to the experience from the gallery, a life's recording and its 발굴노트 (the artist, 2026-12-02:
 * "남의 거 보는 중이어도 랩탑에서는 플레이 화면으로 돌아갈 수 있도록"). The gallery's 돌아가기 knew the way only while its
 * address carried it: from someone else's card it was lost. The play page leaves its own address in this browser; on a
 * laptop a button on each of these pages goes there. Not on a phone (a QR opens these pages there, with no play page).
 */
import { useSyncExternalStore } from "react";

const KEY = "anthropocene:play-home";

/** The play page's own address, kept for the way back. */
export function rememberPlayHome(): void {
  try {
    localStorage.setItem(KEY, window.location.pathname + window.location.search);
  } catch {
    /* no storage: the default */
  }
}
export function rememberedPlayHome(): string | null {
  try {
    const p = localStorage.getItem(KEY);
    return p && p.startsWith("/") && !p.startsWith("//") ? p : null;
  } catch {
    return null;
  }
}
export function isLaptop(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;
}

const none = () => () => {};
/** The address back to the play screen on a laptop; null on a phone (and while the page is first drawn). */
export function usePlayHome(): string | null {
  return useSyncExternalStore(none, () => (isLaptop() ? (rememberedPlayHome() ?? "/exhibition/experiment") : null), () => null);
}

export function PlayHomeButton({ lang = "ko" }: { lang?: "ko" | "en" }) {
  const home = usePlayHome();
  if (!home) return null;
  return (
    <button
      type="button"
      onClick={() => window.location.replace(home)}
      className="fixed right-5 top-5 z-50 min-h-[44px] border border-[#111111] bg-white px-4 text-[14px] text-[#111111] outline-none hover:bg-[#111111] hover:text-white"
      style={{ fontFamily: "GalmuriMono11, monospace" }}
    >
      {lang === "en" ? "Back to the experience" : "플레이 화면으로"}
    </button>
  );
}
