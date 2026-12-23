import type { BsClip } from "@mmlce/midi";
import type { ReferenceFit } from "./projectEditor";

/** 원곡 소리 크기 처음 값 (원곡을 처음 불러올 때와 같음) */
const DEFAULT_VOLUME = 0.8;

/** 구간 마커의 시작을 원곡 어긋남(ms, 원곡이 늦으면 +)으로. MIDI 0 = 원본의 start초라 그만큼 원곡이 늦다 */
export function clipOffsetMs(clip: BsClip): number {
  return Math.round(clip.start * 1000);
}

/** 마커 시각을 사람에게 보일 글로 (소수 3자리까지, 끝의 0은 뺀다) */
export function clipSeconds(seconds: number): string {
  return String(Number(seconds.toFixed(3)));
}

/**
 * BS 구간 마커가 든 MIDI를 가져온 뒤 원곡 맞춤을 어떻게 할지.
 * - apply: 열린 원곡이 그 구간의 원본이라 어긋남을 바로 맞춘다 (이름이 같거나, 열린 원곡을 받아 적은 곡)
 * - wait: 원곡이 없거나 이름이 달라 곡의 원곡 맞춤값으로 적어 둔다. 그 이름의 원곡을 불러오면 자동으로 쓰이고,
 *   다른 이름으로 불러오면 원곡 줄의 "맞춤값 쓰기" 단추로 묻는다
 */
export function planClipFit(
  clip: BsClip,
  open: { readonly name: string; readonly volume: number } | undefined,
  sameSource: boolean,
): { readonly kind: "apply"; readonly offsetMs: number } | { readonly kind: "wait"; readonly fit: ReferenceFit } {
  const offsetMs = clipOffsetMs(clip);
  if (open && (sameSource || (clip.src !== "" && open.name === clip.src))) return { kind: "apply", offsetMs };
  return { kind: "wait", fit: { name: clip.src, offsetMs, volume: open?.volume ?? DEFAULT_VOLUME } };
}

/**
 * 구간 마커의 원본이 지금 열린 원곡이면 그 이름 (MIDI를 따로 가져와도 새 곡을 열 때 그 원곡을 닫지 않고 어긋남을 바로 맞춘다).
 * 아니면 undefined
 */
export function clipKeepsReference(clip: BsClip | undefined, open: string | undefined): string | undefined {
  return clip && clip.src !== "" && open === clip.src ? open : undefined;
}
