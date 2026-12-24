import { add, barAt, barBounds, cmp, rat, sub, type Note, type Rat, type Song } from "@mmlce/core";

/** 다음 음까지 늘이기 범위: 고른 음 / 지금 트랙 전체 / 모든 트랙 / 반복 구간(고른 마디) */
export type LegatoScope = "picked" | "track" | "song" | "bars";
export const LEGATO_SCOPES: readonly LegatoScope[] = ["picked", "track", "song", "bars"];

/** 메울 틈: 16분음표까지 / 8분음표까지 / 모두 (1.1.5-beta.1) */
export type LegatoGap = "16" | "8" | "all";
export const LEGATO_GAPS: readonly LegatoGap[] = ["16", "8", "all"];

export const LEGATO_SCOPE_KEY = "mmlce.legato.scope";
/** 창에서 마지막에 고른 메울 틈. 단축키도 이 값을 쓴다 */
export const LEGATO_GAP_KEY = "mmlce.legato.gap";

/** 저장해 둔 값을 읽는다. 처음 값과 모르는 값은 16분음표까지 */
export const parseLegatoGap = (raw: unknown): LegatoGap => (LEGATO_GAPS.includes(raw as LegatoGap) ? (raw as LegatoGap) : "16");

/** 메울 틈의 한도. "모두"면 undefined */
export const legatoMaxGap = (gap: LegatoGap): Rat | undefined => (gap === "all" ? undefined : rat(1, Number(gap)));

/**
 * 고른 음과 반복 구간은 여러 트랙에 흩어진 한 가락으로 보고, 음 전체에서 다음에 시작하는 음을 넘지 않는다.
 * 트랙 전체와 모든 트랙은 손이 섞이지 않게 트랙마다 따로 센다
 */
export const legatoAcross = (scope: LegatoScope): boolean => scope === "picked" || scope === "bars";

/** 만든 기록(tool "legato")의 options */
export interface LegatoMade {
  readonly gap: LegatoGap;
  readonly scope: LegatoScope;
}

/** 1.1.5-beta.1 전의 기록은 options가 비어 있다: 틈을 모두 메우고 트랙마다 따로 셌다 */
export function parseLegatoMade(raw: unknown): LegatoMade {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    gap: o["gap"] === undefined ? "all" : parseLegatoGap(o["gap"]),
    scope: LEGATO_SCOPES.includes(o["scope"] as LegatoScope) ? (o["scope"] as LegatoScope) : "track",
  };
}

/** 빠른 음이 여러 트랙에 나뉘어 있다고 알릴 최소 곳 수 (보통 곡에서 우연히 몇 곳씩 나온다) */
export const LEGATO_SPLIT_MIN = 8;

/** 들어 보기로 한 번에 들려주는 마디 수 */
export const LEGATO_LISTEN_BARS = 4;

/**
 * 들어 보기 구간. 대상이 네 마디 안이면 전부(앞뒤 한 박 더), 길면 커서 자리부터 처음 바뀌는 음이 든 마디에서 네 마디.
 * 커서 뒤에 바뀌는 음이 없으면 맨 처음 바뀌는 음부터. ids = 늘인 음
 */
export function legatoListenRange(song: Song, picked: readonly Note[], ids: readonly string[], at: Rat): readonly [Rat, Rat] | undefined {
  if (picked.length === 0) return undefined;
  const end = (n: Note) => add(n.start, n.dur);
  const first = picked.reduce<Rat>((m, n) => (cmp(n.start, m) < 0 ? n.start : m), picked[0]!.start);
  const last = picked.reduce<Rat>((m, n) => (cmp(end(n), m) > 0 ? end(n) : m), end(picked[0]!));
  const beat = rat(1, 4);
  if (barAt(song.timeSig, last) - barAt(song.timeSig, first) < LEGATO_LISTEN_BARS) return [cmp(first, beat) > 0 ? sub(first, beat) : rat(0), add(last, beat)];
  const changed = new Set(ids);
  const starts = song.tracks
    .flatMap((tr) => tr.notes.filter((n) => changed.has(n.id)))
    .map((n) => n.start)
    .sort(cmp);
  const from = barAt(song.timeSig, starts.find((s) => cmp(s, at) >= 0) ?? starts[0] ?? first);
  return [barBounds(song.timeSig, from)[0], barBounds(song.timeSig, from + LEGATO_LISTEN_BARS - 1)[1]];
}
