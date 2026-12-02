/**
 * /api/diag — the personal view's remote diagnostics (?diag=1, components/parliament/diag.ts; the artist, 2026-12-02:
 * "내 폰 인식해서 뭐가 문제인지 알아볼 수 있나?"). POST a compact JSON batch (text, at most ~20 KB): it is written as one
 * log line, "[diag] <id> <json>" (a batch over 3500 characters as parts, "[diag] <id> k/n <part>"), read in Vercel's
 * runtime logs. Nothing is stored; nothing is sent back.
 */
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX = 20_480;

export async function POST(req: Request) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX) return new NextResponse(null, { status: 413 });
  let text = "";
  try {
    text = await req.text();
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!text || text.length > MAX) return new NextResponse(null, { status: 413 });
  let id = "?";
  try {
    const j = JSON.parse(text) as { id?: unknown };
    if (typeof j.id === "string" && /^[a-z0-9]{1,12}$/.test(j.id)) id = j.id;
    else return new NextResponse(null, { status: 400 });
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  // (one line a batch, its newlines kept out — and a long one in parts of 3500 characters, "k/n" after the id, so no log
  // line is cut short)
  const one = text.replace(/\s*\n\s*/g, " ");
  const PART = 3500;
  if (one.length <= PART) console.log(`[diag] ${id} ${one}`);
  else {
    const n = Math.ceil(one.length / PART);
    for (let k = 0; k < n; k++) console.log(`[diag] ${id} ${k + 1}/${n} ${one.slice(k * PART, (k + 1) * PART)}`);
  }
  return new NextResponse(null, { status: 204 });
}
