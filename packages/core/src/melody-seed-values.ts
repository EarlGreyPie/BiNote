import type { PitchRange } from "./profile.js";

/**
 * 멜로디 후보의 점수와 표 (화음으로 시작). 멜로디가 이상하게 들리면 이 파일의 숫자만 고친다. 셈은 melody-seed.ts에 있다.
 *
 * 고치는 법
 * - SEED_SCORE의 값은 거의 다 벌점이다. 크게 하면 그런 음이 덜 나오고, 작게 하면 더 나온다. 0이면 상관하지 않는다.
 *   예: 너무 많이 뛰면 leap의 뒤쪽 숫자를 크게, 같은 음이 너무 이어지면 leap의 첫 숫자와 threeSame을 크게.
 * - SEED_RHYTHMS의 한 마디는 8분음표 수로 적는다. 음수는 쉼표이고, 더하면(쉼표는 절댓값) 8이어야 한다.
 * - SEED_CONTOURS는 네 마디 동안의 높낮이 모양이다. 줄을 더하거나 빼면 후보의 차례가 달라진다.
 * - 고친 뒤 pnpm check를 돌린다. 1박과 3박의 화음 음, 마지막 으뜸음 같은 약속은 숫자를 바꿔도 지켜진다.
 *
 * 값이 달라지면 같은 후보 번호의 멜로디도 달라진다. 이미 넣은 곡의 음은 그대로다
 */

/** 촘촘함: 잔잔하게 / 보통 / 촘촘하게 */
export type SeedDensity = "calm" | "normal" | "dense";
export const SEED_DENSITIES: readonly SeedDensity[] = ["calm", "normal", "dense"];

export const SEED_SCORE = {
  /** 멜로디 음역 (o4e부터 o5a까지, 음 번호) */
  range: { low: 64, high: 81 } as PitchRange,
  /** 높낮이 모양의 가운데 높이 (o4b). 나 악구는 centerLift만큼 높게 */
  center: 71,
  centerLift: 2,
  /** 볼륨. 박 사이의 8분음표는 offVol */
  vol: 12,
  offVol: 11,

  // ── 화음 밖 음 ──
  /** 2박과 4박 */
  weakNonChord: 0.6,
  /** 박 사이 */
  offNonChord: 0.1,
  /** 점4분음표 이상 이어질 때 */
  longNonChord: 4,
  /** 화음 음보다 반음 위에서 한 박 이상 머물 때 */
  avoidNote: 4,
  /** 화음 밖 음에 온음보다 넓게 뛰어 들어오거나 나갈 때 */
  nonChordLeap: 3,
  /** 셋잇단 안에서 완전4도보다 넓게 뛸 때 */
  tripletLeap: 1.5,

  // ── 움직임 ──
  /** 음 사이 거리. 차례대로 0반음(같은 음), 1반음, 2반음 … 12반음 이상 */
  leap: [0.9, 0.1, 0, 0.1, 0.15, 0.6, 1.8, 1.3, 3, 3, 6, 6, 5] as readonly number[],
  /** 악구가 바뀌는 자리의 음 사이 거리는 이만큼만 센다 */
  phraseLeap: 0.5,
  /** 같은 음 세 번 */
  threeSame: 1.5,
  /** 두 음 사이를 오감 (가 나 가) */
  backAndForth: 0.45,
  /** 완전4도 이상 뛴 뒤 반대쪽으로 한 걸음 가지 않음 */
  noRecover: 0.6,

  // ── 짜임 ──
  /** 높낮이 모양에서 벗어남 (반음마다) */
  contour: 0.16,
  /** 되풀이 악구가 본보기에서 벗어남 (반음마다) */
  repeat: 1.2,
  /** 가운데 악구가 으뜸음으로 끝남 */
  midTonic: 2,
  /** 마지막 음에 온음보다 넓게 뛰어 들어감 */
  finalStep: 0.5,
} as const;

/** 한 마디 리듬 (8분음표 수, 음수는 쉼표) */
export type SeedBar = readonly number[];
/** body 악구의 첫 세 마디 / rest 악구 끝 / end 곡 끝 */
export const SEED_RHYTHMS: Readonly<Record<SeedDensity, { readonly body: readonly SeedBar[]; readonly rest: readonly SeedBar[]; readonly end: readonly SeedBar[] }>> = {
  calm: {
    body: [[4, 4], [6, 2], [2, 2, 4], [4, 2, 2], [3, 1, 4]],
    rest: [[6, -2], [8]],
    end: [[8], [6, -2]],
  },
  normal: {
    body: [[3, 1, 2, 2], [2, 2, 2, 2], [2, 2, 4], [3, 1, 4], [2, 1, 1, 2, 2], [4, 2, 2], [2, 2, 3, 1]],
    rest: [[6, -2], [4, -4], [2, 2, 4]],
    end: [[6, -2], [8]],
  },
  dense: {
    body: [[1, 1, 2, 1, 1, 2], [2, 1, 1, 2, 2], [3, 1, 1, 1, 2], [1, 1, 1, 1, 2, 2], [2, 2, 1, 1, 2], [2, 1, 1, 1, 1, 2], [3, 1, 2, 1, 1]],
    rest: [[2, 2, 4], [4, -4], [3, 1, 4]],
    end: [[6, -2], [4, -4]],
  },
};

/** 악구의 첫 세 마디에 고른 리듬 셋을 놓는 차례 (가 나 가, 가 가 나, 가 나 나, 가 나 다) */
export const SEED_FORMS: readonly (readonly [number, number, number])[] = [
  [0, 1, 0],
  [0, 0, 1],
  [0, 1, 1],
  [0, 1, 2],
];

/** 셋잇단 넣기를 켰을 때 악구(네 마디)마다 셋잇단으로 바꾸는 박의 수 */
export const SEED_TRIPLETS: Readonly<Record<SeedDensity, number>> = { calm: 0, normal: 1, dense: 2 };

/** 높낮이 모양: 악구 안 자리(0 처음, 1 끝) → 가운데 높이에서 몇 반음 */
export const SEED_CONTOURS: readonly ((t: number) => number)[] = [
  // 올라갔다 내려오기
  (t) => 7 * Math.sin(Math.PI * t) - 2,
  // 내려갔다 올라오기
  (t) => 3 - 7 * Math.sin(Math.PI * t),
  // 올라가기
  (t) => -4 + 9 * t,
  // 내려가기
  (t) => 5 - 9 * t,
  // 물결
  (t) => 4 * Math.sin(2 * Math.PI * t),
];
