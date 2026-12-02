/**
 * A LIFE'S PLACE, FIXED BEFORE IT BEGINS (the artist, 2026-12-02, at the show: "멜로디 배정되는 순간 내 플레이 위치도
 * 확정되게 해주고, 그 시점에 마커릴레이 연결됐는지 확인하고 살아가기 시작하기 전까지 연결 안되어있으면 확보"). RoleField
 * seats the life while the name is up and says so here; 살아가기 (SessionHud) begins once the seat is fixed and the
 * marker relay has answered — or after BIRTH_WAIT_MS, so a dead network never keeps a visitor out.
 */
import { relayReady } from "@/lib/parliament/markerRelay";
import { botServerOn } from "./useBotServer";

export const BIRTH_WAIT_MS = 7000;
/** Whose life (the session's number) has its seat. */
export const birth = { no: -1, seated: false };

export function birthReady(sessionNo: number): boolean {
  return !botServerOn() || (birth.no === sessionNo && birth.seated && relayReady());
}
