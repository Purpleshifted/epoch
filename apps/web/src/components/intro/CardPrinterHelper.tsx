"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * /rehearsal/management › PRINTER (the artist, 2026-11-30: "크롬창에 '도우미 내려받아서 돌리기'는 버튼으로 추가 못하나" →
 * "관리 페이지에"): the card printer's helper (apps/web/public/card-printer/server.mjs — 출력하기 prints through it at
 * 50 × 90 mm, 95 %, no margins, no dialog) for another machine, the gallery's laptop.
 *
 * A page cannot start a program, so it hands one over:
 *   - 받기: a zip with one double-click file (card-printer.command, kept executable — a file downloaded bare loses
 *     that) which writes the helper next to the user's other app data and runs it with Node. macOS asks once, the
 *     first time it is opened (System Settings › Privacy & Security › Open Anyway): it is not signed.
 *   - 터미널 명령 복사: one line that fetches the helper from this site and runs it — no such question.
 * And it says whether a helper is answering on this machine now (the end card asks the same: SpecimenCard printCard).
 */

/** The helper's address on the machine itself (SpecimenCard PRINT_HELPER). */
const HELPER = "http://127.0.0.1:7313";
/** Where the site serves the helper's code. */
const SOURCE = "/card-printer/server.mjs";
const EOF_MARK = "CARD_PRINTER_EOF";

/** The double-click file: finds Node (or opens its download page), writes the helper, runs it in that window. */
function commandFile(source: string): string {
  return [
    "#!/bin/bash",
    "# 출력 도우미 - the specimen card's print helper (anthropocene). Double-click to start; closing this window stops it.",
    "# It prints 출력하기's cards on the NIIMBOT B2 Pro (printer queue NIIMBOT_B2_Pro): 50 x 90 mm, 95 %, no margins.",
    'export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"',
    'if ! command -v node >/dev/null 2>&1; then for d in "$HOME"/.nvm/versions/node/*/bin; do [ -x "$d/node" ] && export PATH="$d:$PATH"; done; fi',
    "if ! command -v node >/dev/null 2>&1; then",
    '  echo "Node.js가 없어요. 설치 페이지를 엽니다 - 설치한 뒤 이 파일을 다시 열어 주세요."',
    '  open "https://nodejs.org/"',
    '  read -r -p "Enter를 누르면 닫혀요 " _',
    "  exit 1",
    "fi",
    'DIR="$HOME/Library/Application Support/anthropocene/card-printer"',
    'mkdir -p "$DIR"',
    `cat > "$DIR/server.mjs" <<'${EOF_MARK}'`,
    source.replace(/\n+$/, ""),
    EOF_MARK,
    'exec node "$DIR/server.mjs"',
    "",
  ].join("\n");
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip of one file, stored (no compression), its mode 0755 and made on Unix so macOS's Archive Utility keeps it
 *  executable when it unpacks it. */
function zipOne(name: string, data: Uint8Array<ArrayBuffer>): Blob {
  const fname = new TextEncoder().encode(name);
  const crc = crc32(data);
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(4, 20, true);
  local.setUint16(10, time, true);
  local.setUint16(12, date, true);
  local.setUint32(14, crc, true);
  local.setUint32(18, data.length, true);
  local.setUint32(22, data.length, true);
  local.setUint16(26, fname.length, true);
  const central = new DataView(new ArrayBuffer(46));
  central.setUint32(0, 0x02014b50, true);
  central.setUint16(4, (3 << 8) | 20, true);
  central.setUint16(6, 20, true);
  central.setUint16(12, time, true);
  central.setUint16(14, date, true);
  central.setUint32(16, crc, true);
  central.setUint32(20, data.length, true);
  central.setUint32(24, data.length, true);
  central.setUint16(28, fname.length, true);
  central.setUint32(38, (0o100755 << 16) >>> 0, true);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, 1, true);
  end.setUint16(10, 1, true);
  end.setUint32(12, 46 + fname.length, true);
  end.setUint32(16, 30 + fname.length + data.length, true);
  return new Blob([local, fname, data, central, fname, end], { type: "application/zip" });
}

type HelperState = { text: string; ok: boolean | null };

export default function CardPrinterHelper() {
  const [state, setState] = useState<HelperState>({ text: "확인 중…", ok: null });
  const [note, setNote] = useState("");
  const check = useCallback(async () => {
    setState({ text: "확인 중…", ok: null });
    const r = await fetch(`${HELPER}/status`, { signal: AbortSignal.timeout(1500) }).then(
      (x) => x.json() as Promise<{ ok?: boolean; printer?: string; state?: string }>,
      () => null,
    );
    if (!r) setState({ text: "이 컴퓨터에서 꺼져 있음 — 출력하기가 인쇄 창으로 넘어감", ok: false });
    else if (r.ok) setState({ text: `켜져 있음 → ${r.printer} (50×90 · 95% · 여백 없음)`, ok: true });
    else setState({ text: `켜져 있지만 프린터 ${r.printer ?? ""}가 안 보임 — 프린터를 추가하거나 다시 꽂기`, ok: false });
  }, []);
  useEffect(() => {
    void check();
  }, [check]);

  const download = async () => {
    try {
      const res = await fetch(SOURCE, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const source = await res.text();
      if (source.includes(EOF_MARK)) throw new Error("marker");
      const blob = zipOne("card-printer.command", new TextEncoder().encode(commandFile(source)));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "card-printer.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      setNote("card-printer.zip 받음 — 풀어서 card-printer.command 더블클릭");
    } catch {
      setNote("도우미를 받지 못함 — 인터넷 연결을 확인하고 다시");
    }
  };
  const copyLine = () => {
    const line = `mkdir -p ~/card-printer && curl -fsSL ${window.location.origin}${SOURCE} -o ~/card-printer/server.mjs && node ~/card-printer/server.mjs`;
    navigator.clipboard
      ?.writeText(line)
      .then(() => setNote("명령 복사됨 — 터미널에 붙여 넣고 Enter (창을 닫으면 꺼짐)"))
      .catch(() => setNote(line));
  };

  return (
    <div className="flex flex-col items-center gap-3 text-left">
      <div className="text-center">
        <div className="font-mono text-[11px] tracking-[0.3em] text-white/50">PRINTER</div>
        <div className="mt-1 font-mono text-[10px] text-white/30">카드 출력 도우미 — 출력하기가 인쇄 창 없이 바로 찍히게</div>
      </div>
      <button type="button" onClick={() => void check()} className={`font-mono text-[10px] ${state.ok ? "text-emerald-300/80" : state.ok === false ? "text-amber-300/80" : "text-white/50"} hover:text-white/80`}>
        {state.text} ↻
      </button>
      <div className="flex gap-2">
        <button type="button" onClick={() => void download()} className="rounded border border-white/20 px-3 py-1 font-mono text-[11px] text-white/80 hover:border-white/50">
          출력 도우미 받기 (.command)
        </button>
        <button type="button" onClick={copyLine} className="rounded border border-white/20 px-3 py-1 font-mono text-[11px] text-white/80 hover:border-white/50">
          터미널 명령 복사
        </button>
      </div>
      <ol className="list-decimal space-y-1 pl-4 font-mono text-[10px] leading-4 text-white/45">
        <li>프린터: NIIMBOT B2 Pro 드라이버를 깔고, 프린터를 이름 NIIMBOT_B2_Pro로 추가</li>
        <li>Node.js가 있어야 함 (없으면 받은 파일이 설치 페이지를 엶)</li>
        <li>받은 zip을 풀고 card-printer.command 더블클릭 — 처음 한 번 &quot;확인할 수 없음&quot;이 뜨면 시스템 설정 › 개인정보 보호 및 보안 › 그래도 열기</li>
        <li>또는 터미널 명령 복사 → 터미널에 붙여 넣기 (이 경고 없음)</li>
        <li>열린 터미널 창을 닫거나 맥을 다시 켜면 꺼짐 — 다시 열기</li>
      </ol>
      {note && <div className="font-mono text-[10px] text-white/60">{note}</div>}
    </div>
  );
}
