/**
 * 사운드팩 크기 권장 한도 (실험실 듣기 소리, 1.1.0-beta.10, 설계_가상악기_추가_검토.md 4-5-7).
 * 사용자 팩은 통째로 메모리에 올리므로 큰 일반 사운드폰트(수십에서 수백 MB)는 기기에 따라 버거울 수 있다. 올리는 것은 막지 않고 넘으면 알리기만 한다.
 * 모두 실기 확인 전 값이다 (pending: EarlGreyPie 기기별 실기 시험 뒤 이 파일 한 곳만 고친다). 기기 벌은 원곡 다듬기 한도와 같이 PC / 그 밖으로 나눈다
 */
import { pcEnvironmentNow } from "./basicScriptor";

const MB = 1024 * 1024;

export interface SoundPackLimit {
  /** 이보다 크면 올릴 때 알린다 (바이트) */
  readonly warnBytes: number;
  /** 실기로 확인한 값인지. false면 실측 전 */
  readonly measured: boolean;
}

/** PC (pending: 실기 전) */
export const PC_PACK_LIMIT: SoundPackLimit = { warnBytes: 512 * MB, measured: false };
/** iPad·폰·안드로이드 태블릿·판별 불가 (pending: iPad 실기 전. iPad는 메모리와 저장소 지워짐이 문제) */
export const MOBILE_PACK_LIMIT: SoundPackLimit = { warnBytes: 128 * MB, measured: false };

export function soundPackLimitNow(): SoundPackLimit {
  return pcEnvironmentNow() ? PC_PACK_LIMIT : MOBILE_PACK_LIMIT;
}

/** 이 크기의 팩을 올릴 때 알릴지 */
export function packTooBig(bytes: number, limit: SoundPackLimit): boolean {
  return bytes > limit.warnBytes;
}

/** 화면 글: 300 MB */
export const megabytes = (bytes: number) => `${Math.round(bytes / MB)} MB`;
