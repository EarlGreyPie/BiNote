/**
 * 원곡 다듬기 창(실험실 referenceCut)의 한도. 모두 실기 확인 전 값이다 (pending: EarlGreyPie iPad 실기 시험 뒤 이 파일 한 곳만 고친다).
 * 기기는 두 벌로 나눈다 (EarlGreyPie 확정 2026-11-30): PC는 탭 메모리가 넉넉해 30분, iPad·폰·안드로이드 태블릿과 판별할 수 없는 기기는 10분.
 * iPad에서 10분 굽기가 죽으면 MOBILE 벌을 6분으로 내린다
 */
import { pcEnvironmentNow } from "./basicScriptor";

export interface ReferenceCutLimits {
  /** 원본 파일 하나의 길이(초). 푼 소리가 48kHz 스테레오 1분에 약 23MB */
  readonly sourceSeconds: number;
  /** 원본 파일 하나의 크기(바이트). 풀 때 파일 전체를 메모리로 읽는다 */
  readonly sourceBytes: number;
  /** 구운 결과 길이(초). 16비트 결과가 1분에 약 11.5MB */
  readonly resultSeconds: number;
  /** PC 벌인지 (거절 문구에 "PC에서는 30분까지" 한 줄을 붙일지 고른다) */
  readonly pc: boolean;
}

const MB = 1024 * 1024;

/** iPad·폰·안드로이드 태블릿·판별 불가 (pending: iPad 실기 전) */
export const MOBILE_CUT_LIMITS: ReferenceCutLimits = { sourceSeconds: 10 * 60, sourceBytes: 300 * MB, resultSeconds: 10 * 60, pc: false };
/** PC (pending: 실기 전) */
export const PC_CUT_LIMITS: ReferenceCutLimits = { sourceSeconds: 30 * 60, sourceBytes: 1024 * MB, resultSeconds: 30 * 60, pc: true };

/** 원본 파일 수 (풀어 두지 않으니 메모리와 무관, 목록이 읽히는 정도) */
export const MAX_CUT_SOURCES = 6;
/** 조각 줄 수 (쉬는 구간 포함) */
export const MAX_CUT_ROWS = 24;
/** 조각 하나의 가장 짧은 길이(초): 앞뒤 페이드 두 개(20ms)가 들어갈 자리 */
export const MIN_CUT_PIECE = 0.1;
/** 쉬는 구간 길이(초) */
export const MIN_CUT_GAP = 0.1;
export const MAX_CUT_GAP = 60;
/**
 * 겹쳐 놓는 줄 수 (1.1.0-beta.6, 설계_DAW기능_보강.md 9-4). 구울 때 원본은 지금처럼 하나씩 풀어 결과에 더하므로
 * 줄이 늘어도 한 번에 든 푼 소리는 하나다 (결과 16비트 칸 + 원본 하나)
 */
export const MAX_CUT_LANES = 3;
/** 줄·조각 음량(dB): 낮추기만 한다. 겹친 소리는 줄 수만큼 여유를 두고 더한 뒤 크기를 맞춰 넘치지 않는다 */
export const MIN_CUT_GAIN = -30;
export const MAX_CUT_GAIN = 0;
/** 크기 맞추기: 결과의 가장 큰 소리를 이 크기(-1 dBFS)로 */
export const CUT_NORMALIZE_PEAK = 0.891;
/** 이음매 페이드(초). 조각마다 앞뒤에 넣는다 */
export const CUT_FADE = 0.01;

/** 이 기기의 한도 (PC 판별은 Basic Scriptor와 같은 isPcEnvironment, 알 수 없으면 모바일 벌) */
export function referenceCutLimits(pc = pcEnvironmentNow()): ReferenceCutLimits {
  return pc ? PC_CUT_LIMITS : MOBILE_CUT_LIMITS;
}
