"use client";

/**
 * /v2/global/sound (/rehearsal/sound) — THE ROOM'S SOUND ALONE (the artist, 2026-12-03): the speakers' sound of the
 * global view on the world as it is now, with its Leva folder, and no wall drawn. Its values are the wall's
 * (/v2/global/space). The sound itself is the layout's (GlobalSound.tsx).
 */
import { useEffect } from "react";
import dynamic from "next/dynamic";
import { setLevaPage } from "@/components/parliament/levaSave";

const RoomSoundPage = dynamic(() => import("@/components/parliament/RoomSoundPage"), {
  ssr: false,
  loading: () => <div className="min-h-screen w-full bg-[#0b0c10]" />,
});

const WALL_PAGE = "/v2/global/space";

export default function Page() {
  setLevaPage(WALL_PAGE);
  // (and only while this page is open: see /v2/global/lab)
  useEffect(() => {
    setLevaPage(WALL_PAGE);
    return () => setLevaPage(null);
  }, []);
  return <RoomSoundPage />;
}
