import { mul, rat, type GameProfile, type Rat } from "@mmlce/core";
import { lengthPieces } from "@mmlce/mml";

/**
 * `/` 키 (실험실 고른 음 길이 맞추기, 1.1.0-beta.7): 셋잇단으로·풀기. 점 키(dotLength.ts)의 짝.
 * 길이가 점 없는 2의 거듭제곱 한 토막(l8)이면 셋잇단으로(× 2/3 → l12), 숫자가 3×2ⁿ인 한 토막(l3·l6·l12·l24·l48)이면 푼다(× 3/2).
 * 결과도 프로필 길이 범위 안의 한 토막이어야 한다 (모바일에서 l64는 l96이 될 수 없다). 점음표·이어 붙인 길이는 바꾸지 않는다
 */

/** 점 없는 한 토막으로 쓰는 길이면 그 숫자 (출력기와 같은 길이 표) */
function plainNumber(dur: Rat, profile: GameProfile): number | undefined {
  const pieces = lengthPieces(dur, profile.length);
  if (!pieces || pieces.length !== 1) return undefined;
  const m = /^(\d+)$/.exec(pieces[0]!);
  return m ? Number(m[1]) : undefined;
}

const isPow2 = (n: number) => n >= 1 && (n & (n - 1)) === 0;

export const TO_TRIPLET = rat(2, 3);
export const FROM_TRIPLET = rat(3, 2);

/** 이 길이를 셋잇단으로 하거나 풀 배수. 못 하면 undefined */
function factorOf(dur: Rat, profile: GameProfile): Rat | undefined {
  const n = plainNumber(dur, profile);
  if (n === undefined) return undefined;
  const f = isPow2(n) ? TO_TRIPLET : n % 3 === 0 && isPow2(n / 3) ? FROM_TRIPLET : undefined;
  if (!f) return undefined;
  // 결과도 점 없는 한 토막이어야 한다
  return plainNumber(mul(dur, f), profile) !== undefined ? f : undefined;
}

/** 셋잇단으로 하거나 푼 길이. 못 하면 undefined */
export function toggleTriplet(dur: Rat, profile: GameProfile): Rat | undefined {
  const f = factorOf(dur, profile);
  return f ? mul(dur, f) : undefined;
}

/**
 * 여러 음에 한꺼번에: 첫 음으로 셋잇단으로 할지 풀지 정하고, 모든 음이 같은 쪽으로 바뀌어 한 토막이 될 때만 그 배수
 * (scaleNotesIn에 넘겨 첫 음 기준으로 시작 자리도 같이 움직인다: 8분 셋은 붙은 8분 셋잇단 한 묶음). 못 하면 undefined
 */
export function tripletFactor(durs: readonly Rat[], profile: GameProfile): Rat | undefined {
  const first = durs[0];
  const f = first && factorOf(first, profile);
  if (!f) return undefined;
  return durs.every((d) => factorOf(d, profile) === f) ? f : undefined;
}
