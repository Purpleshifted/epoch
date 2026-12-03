import { redirectKeepingQuery } from "@/lib/routeRedirect";

/**
 * /rehearsal/sound — the room's sound (the speakers under the wall) with its knobs and nothing drawn. The values are the
 * wall's own (/v2/global/space): what is saved here is what the exhibition plays.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await redirectKeepingQuery("/v2/global/sound", searchParams);
}
