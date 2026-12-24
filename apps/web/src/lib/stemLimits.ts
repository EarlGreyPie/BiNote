/**
 * 트랙별 WAV 저장(실험실 stemWav)의 숫자. 기기 한도는 실기 확인 전 값이라 원곡 다듬기와 같은 값을 쓴다
 * (pending: EarlGreyPie 아이패드·폰 실기 시험 뒤 이 파일 한 곳만 고친다)
 */
import { referenceCutLimits, type ReferenceCutLimits } from "./referenceCutLimits";

/**
 * 모든 파일에 똑같이 곱하는 배율. 기본 소리(BINOTE BASIC)로 v15 한 음은 0.24까지, 6화음 악보는 대개 0.7까지
 * (가장 큰 큰북 1.21, 오르골 0.93)라서, 절반이면 트랙마다·악보마다 구울 때 잘리지 않는다 (2026-12-24에 잼).
 * 다른 사운드팩이나 전체를 섞은 파일은 넘칠 수 있고, 그때는 "함께 줄여 다시 저장"을 보인다 (pending: 게임 사운드팩으로 재기)
 */
export const STEM_GAIN = 0.5;
/** 함께 줄여 다시 저장할 때 가장 큰 소리를 맞출 크기 (한도 바로 아래) */
export const STEM_SAFE_PEAK = 0.99;
/** 곡 끝 뒤에 남기는 꼬리(초). renderPatched의 처음 값과 같다 */
const TAIL_SECONDS = 1.5;
const BYTES_PER_SECOND = 44100 * 2 * 2;

/** 파일 하나의 어림 크기 (바이트) */
export function stemFileBytes(seconds: number): number {
  return Math.ceil((seconds + TAIL_SECONDS) * BYTES_PER_SECOND) + 44;
}

export type StemTooBig = "seconds" | "bytes";

/** 이 기기에서 굽기에 너무 큰지. folder: 하나씩 폴더에 쓰면 묶음 크기는 보지 않는다 */
export function stemTooBig(seconds: number, files: number, folder: boolean, limits: ReferenceCutLimits = referenceCutLimits()): StemTooBig | undefined {
  if (seconds > limits.resultSeconds) return "seconds";
  if (!folder && stemFileBytes(seconds) * files > limits.sourceBytes) return "bytes";
  return undefined;
}
