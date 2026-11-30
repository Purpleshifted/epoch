#!/usr/bin/env node
/**
 * The card printer's helper, run from the repository as before (`node tools/card-printer/server.mjs`). Its code lives
 * in the app's public folder — apps/web/public/card-printer/server.mjs — so the management page can hand it to another
 * machine (/rehearsal/management › 출력 도우미 받기, the artist 2026-11-30: "크롬창에 '도우미 내려받아서 돌리기'는 버튼으로
 * 추가 못하나"). Same env: PRINTER, PORT, VOFF, MEDIA, SCALE.
 */
import "../../apps/web/public/card-printer/server.mjs";
