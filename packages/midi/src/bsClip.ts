/**
 * Basic Scriptor 구간 마커 `BS:clip` (계약 1.0, 2026-12-19).
 * BS가 원본 소리의 한 구간만 잘라 받아 적으면 0번 트랙 tick 0에 마커 하나를 적는다:
 * `BS:clip src=<원본 파일 이름> start=83.250 end=165.000` (초). MIDI 0틱 = 자른 구간의 시작.
 * BiNote는 이 마커를 곡 마커로 옮기지 않고, 원곡 어긋남을 start초로 맞추는 데 쓴다
 */
export const CLIP_MARKER = "BS:clip";

export interface BsClip {
  /** 원본 소리 파일 이름 (폴더 없음, 빈칸이 들어 있을 수 있다) */
  readonly src: string;
  /** 자른 구간의 시작·끝 (원본 소리의 초) */
  readonly start: number;
  readonly end: number;
}

/** 이 마커 글이 구간 마커인가 (뜻이 맞든 틀리든). 그런 글은 곡 마커에 넣지 않는다 */
export function isClipLabel(label: string): boolean {
  const text = label.trim();
  return text === CLIP_MARKER || text.startsWith(`${CLIP_MARKER} `);
}

const NUMBER = /^\d+(?:\.\d+)?$/;

/**
 * 구간 마커 글을 읽는다. src는 `src=` 뒤부터 마지막 ` start=` 앞까지 (이름에 빈칸이 있어도 된다).
 * start·end가 숫자가 아니거나 start ≥ end면 undefined (계약: 마커를 버리고 보통 MIDI로 연다)
 */
export function parseClip(label: string): BsClip | undefined {
  if (!isClipLabel(label)) return undefined;
  const body = label.trim().slice(CLIP_MARKER.length).trim();
  if (!body.startsWith("src=")) return undefined;
  const at = body.lastIndexOf(" start=");
  if (at < 0) return undefined;
  const src = body.slice("src=".length, at);
  const rest = /^ start=(\S+) end=(\S+)$/.exec(body.slice(at).trimEnd());
  if (!rest || !NUMBER.test(rest[1]!) || !NUMBER.test(rest[2]!)) return undefined;
  const start = Number(rest[1]);
  const end = Number(rest[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return undefined;
  return { src, start, end };
}
