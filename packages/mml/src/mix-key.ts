import type { Track } from "@mmlce/core";

/** 채널 볼륨·팬을 적지 않은 트랙이 쓰는 값 (3MLE 저장과 같은 값) */
export const DEFAULT_MIX_VOLUME = 100;
export const DEFAULT_MIX_PAN = 64;

/**
 * 같은 소리 묶음 이름에 넣는 채널 볼륨·팬. 적지 않은 값은 기본값(100·64)으로 본다.
 * 3MLE 곡의 트랙은 Volume=100·Panpot=64가 적혀 있고 새로 더한 트랙은 비어 있어도 같은 설정이라,
 * 둘을 다르게 보면 분산·병합이 새 트랙을 "소리가 다름"으로 막는다
 */
export function mixKey(t: Pick<Track, "mix">): string {
  return `${t.mix?.volume ?? DEFAULT_MIX_VOLUME}|${t.mix?.pan ?? DEFAULT_MIX_PAN}`;
}
