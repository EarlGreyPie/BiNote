import { barBeatAt, cmp, sub, tempoClock, usesTicks, type LengthLimit, type Note, type Rat, type Song } from "@mmlce/core";
import { unwritableSpots, type LooseFix, type UnwritableSpot } from "@mmlce/mml";
import type { MessageKey } from "@mmlce/i18n";
import type { ExportResume } from "./output";

/**
 * 게임 밖 길이 (실험실 looseLength): 화면 쪽 도우미. 판정은 @mmlce/mml의 unwritableSpots, 고침은 planLoose 한 곳에 있다.
 */

type Say = (key: MessageKey, params?: Record<string, string | number>) => string;

const cache = new WeakMap<readonly Note[], { readonly limit: LengthLimit; readonly spots: readonly UnwritableSpot[] }>();

/** 트랙의 게임 밖 길이 자리. 음 목록이 그대로면 다시 셈하지 않는다 (롤·타브·오선보·상태 줄이 함께 쓴다) */
export function looseSpots(notes: readonly Note[], limit: LengthLimit): readonly UnwritableSpot[] {
  const hit = cache.get(notes);
  if (hit && hit.limit === limit) return hit.spots;
  const spots = unwritableSpots(notes, limit);
  cache.set(notes, { limit, spots });
  return spots;
}

/** 게임 밖 길이가 있는 트랙과 그 자리 수 */
export function looseCounts(song: Song, limit: LengthLimit): Map<string, number> {
  return new Map(song.tracks.flatMap((t) => {
    const n = looseSpots(t.notes, limit).length;
    return n > 0 ? [[t.id, n] as const] : [];
  }));
}

export const sumOf = (counts: ReadonlyMap<string, number>, ids?: ReadonlySet<string>) => [...counts].reduce((n, [id, c]) => (!ids || ids.has(id) ? n + c : n), 0);

/**
 * 편집 격자·새 음 길이에 쓰는 한도. 허용을 켜면 게임에서 가장 짧은 길이의 반(모바일 1/128)과 그 셋잇단(1/96)까지 고를 수 있다.
 * 틱 셈 게임(PC)은 그대로다
 */
export function editLimit(limit: LengthLimit, loose: boolean): LengthLimit {
  return loose && !usesTicks(limit) ? { ...limit, max: limit.max * 2 } : limit;
}

/** 자리 글: "3마디 2.5박" */
export function spotPlace(song: Song, at: Rat, t: Say): string {
  const { bar, beat } = barBeatAt(song.timeSig, at);
  return t("ui.checkPlace", { bar, beat: Number.isInteger(beat) ? beat : beat.toFixed(2) });
}

export const lengthText = (r: Rat) => `${r.n}/${r.d}`;

/** 조각 글: "음 1/128" · "쉼표 1/128" */
export function spotText(spot: UnwritableSpot, t: Say): string {
  return t(spot.kind === "r" ? "ui.looseSpotRest" : "ui.looseSpotNote", { length: lengthText(spot.len) });
}

/** 풍선 글: 롤·타브·오선보의 표시에 올렸을 때 */
export function spotHint(spot: UnwritableSpot, t: Say): string {
  return t("ui.looseHint", { what: spotText(spot, t) });
}

/** 고침이 무엇을 얼마나 옮기는지. 한 자리면 방향까지, 여러 자리면 수와 가장 큰 거리 (분수와 실제 시간) */
export function fixText(song: Song, fix: LooseFix, t: Say): string {
  const clock = tempoClock(song.tempo);
  const seconds = (a: Rat, b: Rat) => Math.abs(clock(b) - clock(a)).toFixed(3);
  const first = fix.moves[0]!;
  const later = first.to.n * first.from.d > first.from.n * first.to.d;
  if (fix.moves.length === 1) {
    const length = lengthText(later ? sub(first.to, first.from) : sub(first.from, first.to));
    const key = first.what === "end" ? (later ? "ui.looseLonger" : "ui.looseShorter") : later ? "ui.looseLater" : "ui.looseEarlier";
    return t(key, { length, seconds: seconds(first.from, first.to) });
  }
  const most = Math.max(...fix.moves.map((m) => Number(seconds(m.from, m.to)))).toFixed(3);
  return t("ui.looseMost", { n: fix.moves.length, length: lengthText(fix.most), seconds: most });
}

/** 게임 밖 길이 창을 연 까닭. 모두 고치면 하려던 내보내기로 돌아간다 */
export type LooseResume =
  | { readonly kind: "output"; readonly pick: ExportResume }
  | { readonly kind: "split" }
  /** 파일 저장. 고치지 않고 쓴 그대로 저장할 수도 있다 (게임에 바로 넣는 글에는 없다) */
  | { readonly kind: "file"; readonly name: string; readonly save: () => void };

/** 보기에 그릴 표시 하나: 자리와 기댈 음 (음 조각이면 그 음, 빈틈이면 바로 앞 음, 곡 처음 빈틈이면 첫 음) */
export interface LoosePin {
  readonly key: string;
  readonly spot: UnwritableSpot;
  readonly noteId: string;
  readonly pitch: number;
}

const pinCache = new WeakMap<readonly UnwritableSpot[], readonly LoosePin[]>();

/** 자리마다 기댈 음을 찾는다. spots는 looseSpots가 준 목록 (시작 순) */
export function loosePins(notes: readonly Note[], spots: readonly UnwritableSpot[]): readonly LoosePin[] {
  if (spots.length === 0) return [];
  const hit = pinCache.get(spots);
  if (hit) return hit;
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  const pins: LoosePin[] = [];
  let k = 0;
  for (const spot of spots) {
    while (k + 1 < sorted.length && (spot.kind === "n" ? cmp(sorted[k]!.start, spot.at) < 0 : cmp(sorted[k + 1]!.start, spot.at) < 0)) k++;
    const note = sorted[k]!;
    pins.push({ key: `${spot.kind}${note.id}`, spot, noteId: note.id, pitch: note.pitch });
  }
  pinCache.set(spots, pins);
  return pins;
}

/** 화면 자리까지 잡은 표시 (LooseMarks가 그린다) */
export interface PlacedPin extends LoosePin {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** 한 화면에 그리는 표시 수의 끝. 멀리서 보면 세모가 겹치므로 붙은 것은 하나만 남긴다 (테두리는 모두) */
export const PINS_SHOWN = 200;
