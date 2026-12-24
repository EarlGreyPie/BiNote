/** 설정 파일과 전체 백업에 적는 기기 종류 */
export type DeviceKind = "pc" | "tablet" | "phone";

/** 기기 종류. pc는 pcEnvironmentNow()로 정한다. 안드로이드는 폰만 Mobile이라 적는다 */
export function deviceKind(pc: boolean, ua: string, shortSide: number): DeviceKind {
  if (pc) return "pc";
  if (/iPhone|iPod/.test(ua)) return "phone";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "phone" : "tablet";
  return shortSide < 600 ? "phone" : "tablet";
}
