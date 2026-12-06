import { add, barBounds, cmp, structureMarkers, sub, type Command, type EditPromise, type Rat, type Song } from "@mmlce/core";
import { planPasteAt, restoreSong, type PasteProblem, type PasteTarget } from "@mmlce/mml";

/**
 * 구간 복제 (실험실 sectionCopy, beta.6). 마디 구간을 모든 트랙·템포·박자·조표째 한 번 더(1-8번) 끼워 넣고 뒤를 민다.
 * 엔진은 "다른 곡 이어 붙이기"(planPasteAt, 원본 조각·끝 장부·약속 검사)를 원본 = 지금 곡으로 다시 쓴다. 새 길을 만들지 않는다.
 * - 트랙은 저마다 자기 자리로 (map: 트랙 id → 같은 트랙)
 * - 구간 끝에서 이 곡의 원래 템포·박자·조표를 되돌린다 (엔진이 한다)
 * - 만든 기록(아르페지오 등)은 복제본에 옮기지 않는다 (엔진이 붙인 음은 보통 음). 걸쳐 나뉜 음의 기록은 끊긴다
 * - 작업 메모는 복제하지 않는다. 구조 마커는 고를 때만
 */

export const SECTION_COPY_MAX_TIMES = 8;

export interface SectionCopyOptions {
  /** 복제할 마디 [첫, 끝] (1부터, 둘 다 포함) */
  readonly fromBar: number;
  readonly toBar: number;
  /** after: 구간 바로 뒤. 숫자: 그 마디 앞 */
  readonly place: "after" | number;
  /** 몇 번 더 (1-8) */
  readonly times: number;
  /** 구조 마커도 복제 */
  readonly markers: boolean;
}

export interface SectionCopyStats {
  /** 들어온 음 수 (모든 번 합) */
  readonly incoming: number;
  /** 뒤로 밀린 음 수 (첫 번) */
  readonly pushed: number;
  /** 넣는 자리에 걸쳐 둘로 나뉜 음 수 (첫 번) */
  readonly split: number;
  /** 끊긴 만든 기록 수 (모든 번 합) */
  readonly made: number;
  /** 한 번 넣은 길이 (온음표 단위) */
  readonly length: Rat;
  /** 모두 넣은 길이 (한 번 길이 × 번) */
  readonly total: Rat;
  /** 처음 넣은 자리 */
  readonly at: Rat;
  /** 구간 처음 박자가 넣을 자리 박자와 다르다 */
  readonly meterDiffers: boolean;
}

export type SectionCopyResult =
  | { readonly ok: true; readonly song: Song; readonly stats: SectionCopyStats; readonly promise?: EditPromise }
  | { readonly ok: false; readonly problem: PasteProblem | "bad-bars" | "bad-times" };

/** 사람이 적은 마디 구간 ("12-16", "12", "12~16"). 읽을 수 없으면 undefined */
export function parseSectionBars(text: string): readonly [number, number] | undefined {
  const m = /^\s*(\d+)\s*(?:[-~–〜]\s*(\d+))?\s*$/.exec(text);
  if (!m) return undefined;
  const a = Number(m[1]);
  const b = m[2] !== undefined ? Number(m[2]) : a;
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 1 || b < 1) return undefined;
  return a <= b ? [a, b] : [b, a];
}

export function planSectionCopy(song: Song, o: SectionCopyOptions): SectionCopyResult {
  if (!Number.isInteger(o.times) || o.times < 1 || o.times > SECTION_COPY_MAX_TIMES) return { ok: false, problem: "bad-times" };
  if (o.fromBar < 1 || o.toBar < o.fromBar || (o.place !== "after" && o.place < 1)) return { ok: false, problem: "bad-bars" };
  let from: Rat;
  let to: Rat;
  let at: Rat;
  try {
    from = barBounds(song.timeSig, o.fromBar)[0];
    to = barBounds(song.timeSig, o.toBar)[1];
    at = o.place === "after" ? to : barBounds(song.timeSig, o.place)[0];
  } catch {
    return { ok: false, problem: "bad-bars" };
  }
  // 원본 = 지금 곡. 작업 메모는 빼고, 구조 마커는 고를 때만
  const source: Song = { ...song, markers: o.markers ? structureMarkers(song.markers) : [] };
  const map = new Map<string, PasteTarget>(song.tracks.map((t) => [t.id, { kind: "track", trackId: t.id }]));
  let s = song;
  let incoming = 0;
  let made = 0;
  let first: SectionCopyStats | undefined;
  let promise: EditPromise | undefined;
  let place = at;
  for (let k = 0; k < o.times; k++) {
    const r = planPasteAt(s, source, { at: place, from, to, mode: "insert", map, tempo: true, markers: o.markers });
    if (!r.ok) return { ok: false, problem: r.problem };
    s = r.song;
    incoming += r.stats.incoming;
    made += r.stats.made;
    first ??= { incoming: 0, pushed: r.stats.pushed, split: r.stats.split, made: 0, length: r.stats.length, total: r.stats.length, at: place, meterDiffers: r.stats.meterDiffers };
    // 한 번만 넣을 때는 엔진의 약속을 편집 검사에 넘긴다 (여러 번이면 번마다 엔진이 이미 확인했다)
    promise = o.times === 1 ? r.promise : undefined;
    place = add(place, r.stats.length);
  }
  return { ok: true, song: s, stats: { ...first!, incoming, made, total: sub(place, at) }, ...(promise ? { promise } : {}) };
}

/**
 * 구간 복제 명령. 지금 곡에서 다시 계산하고, 못 하면 곡을 그대로 둔다 (기록에 남지 않는다).
 * shift: 미리 계산한 넣은 자리와 모두 넣은 길이. 주면 곡 위치 옮김(moveTime)으로 주석 자리 등이 따라간다
 */
export function sectionCopyCommand(o: SectionCopyOptions, label: string, promise?: EditPromise, shift?: { readonly at: Rat; readonly total: Rat }): Command {
  return {
    label,
    apply(song) {
      const r = planSectionCopy(song, o);
      return r.ok ? r.song : song;
    },
    invert: (before) => restoreSong(before),
    ...(promise ? { promise } : {}),
    ...(shift ? { moveTime: (p: Rat) => (cmp(p, shift.at) >= 0 ? add(p, shift.total) : p) } : {}),
  };
}
