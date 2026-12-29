import { loadStored, parseJson, saveStored } from "./persist";

/** 드라이브 맞추기 기록: 언제 올리고 받고 백업했는지 (진단 정보에 담는다). 곡 내용·이름과 계정 정보는 적지 않는다 */
const KEY = "mmlce.driveLog";
export const DRIVE_LOG_MAX = 200;

export function driveLog(): readonly string[] {
  return loadStored(KEY, (raw) => {
    const list = parseJson(raw);
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  });
}
export function addDriveLog(line: string, now = new Date()): void {
  saveStored(KEY, JSON.stringify([...driveLog(), `${now.toISOString().slice(0, 19)}Z ${line}`].slice(-DRIVE_LOG_MAX)));
}
