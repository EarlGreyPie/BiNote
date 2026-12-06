import { isBetaVersion } from "./appName";

/**
 * 실험실 스위치를 켠 채 시작할지. 저장된 선택("1"/"0")이 있으면 그대로 따르고, 한 번도 고른 적이 없으면(null)
 * 베타 페이지 판(-beta.N, -rc.N)은 켬, 정식판은 끔이다. 베타는 새 기능을 써 보려고 오는 곳이라 처음부터 켜 둔다.
 * 처음 값은 저장하지 않는다: 그래야 "고른 적 없음"과 "직접 끔"이 구별되어, 베타에서 끈 사람은 판이 올라가도 꺼진 채다
 */
export function labsStart(raw: string | null, beta: boolean): boolean {
  if (raw === "1") return true;
  if (raw === "0") return false;
  return beta;
}

/** 이 빌드가 베타 판인가. 빌드 정보가 없는 곳(테스트 등)은 정식판으로 본다 (currentAppNames와 같은 규칙) */
export function currentIsBeta(): boolean {
  return typeof __MMLCE_BUILD__ !== "undefined" && isBetaVersion(__MMLCE_BUILD__.version);
}
