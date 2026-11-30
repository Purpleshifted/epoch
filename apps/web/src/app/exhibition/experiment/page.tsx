import { redirectKeepingQuery } from "@/lib/routeRedirect";

/**
 * /exhibition/experiment — the redesigned personal view (the mobile view lab's look: /rehearsal/experiment) as the
 * visitor gets it: no panel, in Korean (the artist, 2026-11-30: "experiment 버전도 전시버전/전시 갤러리 버전 만들어줘").
 * The same page as /exhibition/personal (/v2/mobile, its Leva values the ones saved while rehearsing there); only
 * ?experiment=1 differs (components/parliament/mobileLab.ts newLook). ?venue=gallery: the gallery machine — the end card
 * prints (출력하기), and the gallery comes back to this address.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await redirectKeepingQuery("/v2/mobile?experiment=1&ui=0&lang=ko", searchParams);
}
