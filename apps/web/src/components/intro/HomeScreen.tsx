"use client";

import { EntryGroup } from "./EntryGroup";

/**
 * Entry page (the artist, 2026-10-29): buttons only. EXHIBITION = the wall and the visitor's screen with no panel (the
 * wall opens in a window of its own, for the second display); REHEARSAL = the same two with Leva, and MANAGEMENT for
 * the tools around the work (the sound bench, the lab, the database later). Exhibition and rehearsal land on the same
 * pages, so the Leva values saved while rehearsing are the ones the exhibition loads. "Global" is the 3D timespace.
 * "Personal · gallery" is the same screen on the gallery machine (?venue=gallery): the end card prints (출력하기) instead
 * of saving, and the gallery comes back to it (the artist, 2026-11-22: "베뉴 갤러리가 설정된 버튼을 홈화면에 추가해줘").
 * LAB (the artist, 2026-11-23): what is not a run-through of the real screens leaves REHEARSAL — the wall's visual lab,
 * the mobile view lab (the personal view's assets one page each, then an action preview) and management.
 * EXPERIMENT (2026-11-27): the redesigned personal view — the mobile view lab's look — as a run-through of its own in
 * REHEARSAL, in the same world as Personal, so the two can be compared (mobileLab.ts newLook) — and in EXHIBITION with
 * no panel, and on the gallery machine (2026-11-30: "experiment 버전도 전시버전/전시 갤러리 버전 만들어줘").
 * SOUND (2026-12-03: "글로벌 사운드 조절할 수 있도록 사운드만 조절하는 페이지 버튼 홈/리허설에 추가하고 레바 옮겨"): the
 * room's sound alone, with the knobs that were in the wall's panel (RoomSoundPage.tsx).
 */
export default function HomeScreen() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-10 text-center text-white">
      <h1 className="vintage-serif text-4xl font-bold leading-tight tracking-wide sm:text-5xl md:text-6xl">Stratum of the Anthropocene</h1>
      <div className="flex w-[300px] flex-col gap-8">
        <EntryGroup
          title="EXHIBITION"
          note="no panel"
          entries={[
            { href: "/exhibition/global", name: "Global", sub: "the wall · opens in its own window", main: true, window: true },
            { href: "/exhibition/personal", name: "Personal", sub: "the visitor's screen", main: true },
            { href: "/exhibition/personal?venue=gallery", name: "Personal · gallery", sub: "the gallery machine · 출력하기 prints the card", main: true },
            { href: "/exhibition/experiment", name: "Experiment", sub: "the redesigned personal view · no panel", main: true },
            { href: "/exhibition/experiment?venue=gallery", name: "Experiment · gallery", sub: "the redesigned view on the gallery machine · 출력하기", main: true },
          ]}
        />
        <EntryGroup
          title="REHEARSAL"
          note="with Leva"
          entries={[
            { href: "/rehearsal/global", name: "Global", sub: "the wall, for tuning" },
            { href: "/rehearsal/sound", name: "Sound", sub: "the room's speakers only · a save reaches the exhibition at once" },
            { href: "/rehearsal/future", name: "Future", sub: "the layer above only, live · light to draw" },
            { href: "/rehearsal/personal", name: "Personal", sub: "the visitor's screen, for tuning" },
            { href: "/rehearsal/personal?venue=gallery", name: "Personal · gallery", sub: "the gallery machine's screen (출력하기), for tuning" },
            { href: "/rehearsal/experiment", name: "Experiment", sub: "the redesigned personal view · same world, to compare" },
          ]}
        />
        <EntryGroup
          title="LAB"
          note="not a run-through"
          entries={[
            { href: "/rehearsal/lab", name: "Visual lab", sub: "the wall's world taken once · no bots · for tuning the look" },
            { href: "/lab/mobile", name: "Mobile view lab", sub: "scan · bot, present · future · action preview" },
            { href: "/rehearsal/management", name: "Management", sub: "sound bench · lab · other views" },
          ]}
        />
      </div>
    </div>
  );
}
