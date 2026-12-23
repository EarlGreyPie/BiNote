/**
 * 이 브라우저에서 바이노트를 처음 여는지 (새로 설치한 사람). 앱의 어느 모듈보다 먼저 읽어야 하므로 main.ts가 맨 먼저 불러온다
 * (다른 모듈이 저장을 시작하기 전에 mmlce.* 칸이 하나도 없는지 본다).
 * 1.1.0에 "새로 설치한 사람만" 바뀌는 처음 값(단축키 v2)이 이 값을 본다. 기존 사용자의 저장값은 건드리지 않는다
 */
export function isFreshStorage(keys: readonly string[]): boolean {
  return !keys.some((k) => k.startsWith("mmlce."));
}

function storageKeys(): string[] {
  try {
    const out: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k !== null) out.push(k);
    }
    return out;
  } catch {
    // 저장소가 막힌 문맥(사생활 보호 창 등)은 늘 처음처럼 시작한다
    return [];
  }
}

// 막힌 저장소는 localStorage를 읽기만 해도(typeof도) 예외를 던진다. 있는지 보는 것까지 storageKeys의 try 안에서 한다
export const freshInstall: boolean = isFreshStorage(storageKeys());
