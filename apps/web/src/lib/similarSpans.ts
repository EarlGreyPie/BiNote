import { songJoins, add, chainVolumes, cmp, eq, measureStart, meterMap, songProfile, sub, ZERO, type Note, type Rat, type Song } from "@mmlce/core";
import { findSimilarSpans, measureTracks, planCopyToSpans, SIMILAR_SPANS, songSections, spanDiff, spanPlaceProblem, type SpanCopyPlan, type SpanDiff, type SpanSource } from "@mmlce/mml";

/**
 * 비슷한 구간 찾기 패널 (실험실 similarSpans, 설계 "비슷한 구간 찾아 함께 고치기")의 화면 없는 부분: 원본 정하기, 목록, 세 보기에 줄 표시, 워커 계산.
 * 음을 정하는 규칙은 similar-spans.ts 한 곳에 있고 여기서는 그 결과를 화면 모양으로 옮기기만 한다
 */

export const rowKey = (at: Rat) => `${at.n}/${at.d}`;

/** 원본 정하기: 선택한 음의 마디와 트랙 → 반복 구간이 걸친 마디와 지금 트랙 → 커서가 든 마디와 지금 트랙 */
export function sourceFrom(song: Song, now: { readonly picked: readonly Note[]; readonly loop: readonly [Rat, Rat] | undefined; readonly cursor: Rat | undefined; readonly activeTrackId: string | undefined }): SpanSource | undefined {
  const ids = new Set(now.picked.map((n) => n.id));
  const picked = ids.size > 0 ? song.tracks.filter((t) => t.notes.some((n) => ids.has(n.id))) : [];
  const bars = (first: Rat, last: Rat) => ({ from: measureStart(song.timeSig, first), to: barEnd(song, last) });
  if (picked.length > 0) {
    const starts = picked.flatMap((t) => t.notes.filter((n) => ids.has(n.id)).map((n) => n.start)).sort(cmp);
    return { ...bars(starts[0]!, starts.at(-1)!), trackIds: picked.map((t) => t.id) };
  }
  const track = song.tracks.find((t) => t.id === now.activeTrackId) ?? song.tracks[0];
  if (!track) return undefined;
  if (now.loop && cmp(now.loop[1], now.loop[0]) > 0) {
    const end = measureStart(song.timeSig, now.loop[1]);
    // 반복 구간 끝이 마디선이면 그 앞 마디까지
    return { from: measureStart(song.timeSig, now.loop[0]), to: eq(end, now.loop[1]) ? end : barEnd(song, now.loop[1]), trackIds: [track.id] };
  }
  const at = now.cursor ?? ZERO;
  return { ...bars(at, at), trackIds: [track.id] };
}

const barEnd = (song: Song, at: Rat): Rat => meterMap(song.timeSig).barAt(at).end;

/** 곡이 바뀐 뒤에도 쓸 수 있는 원본: 없어진 트랙을 뺀다. 남은 트랙이 없으면 undefined */
export function liveSource(song: Song, source: SpanSource): SpanSource | undefined {
  const trackIds = source.trackIds.filter((id) => song.tracks.some((t) => t.id === id));
  if (trackIds.length === 0) return undefined;
  return trackIds.length === source.trackIds.length ? source : { ...source, trackIds };
}

export interface SpanRow {
  readonly key: string;
  readonly at: Rat;
  readonly end: Rat;
  readonly kind: "same" | "similar" | "manual";
  readonly diff: SpanDiff;
  /** 그 자리가 든 구조 마커 구간의 이름 */
  readonly section: string | undefined;
}

export type SpanList = { readonly rows: readonly SpanRow[]; readonly problem?: undefined } | { readonly rows: readonly []; readonly problem: "bad-range" | "few-notes" };

/** 목록: 찾은 곳과 직접 더한 곳을 마디 순서로. 곡이 바뀌어 더는 맞지 않는 직접 더한 곳은 뺀다 */
export function spanRows(song: Song, source: SpanSource, o: { readonly far: boolean; readonly manual: readonly Rat[]; readonly volumes: boolean }): SpanList {
  const found = findSimilarSpans(song, source, o.far ? SIMILAR_SPANS.far : SIMILAR_SPANS.near);
  if (!found.ok) return { rows: [], problem: found.problem };
  const length = sub(source.to, source.from);
  const manual: Rat[] = [];
  for (const at of o.manual) {
    if (found.spans.some((s) => eq(s.at, at)) || spanPlaceProblem(song, source, at, manual)) continue;
    manual.push(at);
  }
  const over = (a: Rat, b: Rat) => cmp(a, add(b, length)) < 0 && cmp(b, add(a, length)) < 0;
  const places = [
    // 직접 더한 곳과 겹치는 찾은 곳은 뺀다 (더한 뒤에 "덜 비슷한 곳도 보기"를 켰을 때)
    ...found.spans.filter((s) => !manual.some((m) => over(m, s.at))).map((s) => ({ at: s.at, manual: false })),
    ...manual.map((at) => ({ at, manual: true })),
  ].sort((a, b) => cmp(a.at, b.at));
  const sections = songSections(song);
  return {
    rows: places.map(({ at, manual: own }) => {
      const diff = spanDiff(song, source, at, o.volumes);
      const s = sections.find((x) => cmp(x.from, at) <= 0 && cmp(at, x.to) < 0);
      return { key: rowKey(at), at, end: diff.end, kind: own ? "manual" : diff.notesSame ? "same" : "similar", diff, section: s?.label ?? s?.inside };
    }),
  };
}

/** 원본으로 고를 수 있는 구조 마커 구간 (이름이 있는 것만) */
export function namedSections(song: Song): { readonly from: Rat; readonly to: Rat; readonly label: string }[] {
  return songSections(song).flatMap((s) => (s.label ? [{ from: s.from, to: s.to, label: s.label }] : []));
}

/** 들어올 음 */
export interface SpanIncoming {
  readonly trackId: string;
  readonly start: Rat;
  readonly dur: Rat;
  readonly pitch: number;
  readonly tabString?: number | undefined;
  /** 원본 음 (타브가 원본과 같은 줄에 그린다) */
  readonly sourceId?: string | undefined;
}

/** 세 보기가 함께 쓰는 표시. 피아노롤·타브·오선보는 이것만 보고 그린다 */
export interface SpanMarks {
  readonly from: Rat;
  readonly to: Rat;
  readonly incoming: readonly SpanIncoming[];
  /** 없어질 음 id */
  readonly removed: ReadonlySet<string>;
  /** 길이가 바뀔 음 id → 옮긴 뒤 길이 */
  readonly lengths: ReadonlyMap<string, Rat>;
  /** 볼륨이 바뀔 음 id → 새 볼륨 ("볼륨도 옮기기"일 때만) */
  readonly volumes: ReadonlyMap<string, number>;
  /** "옮긴 모습"에서 바뀐 음 id */
  readonly changed: ReadonlySet<string>;
}

const NONE: ReadonlySet<string> = new Set();
const NO_MAP: ReadonlyMap<string, never> = new Map<string, never>();

/** "지금" 화면의 표시 */
export function marksOfRow(song: Song, source: SpanSource, row: SpanRow, volumes: boolean): SpanMarks {
  const incoming = row.diff.tracks.flatMap((t) => {
    const notes = song.tracks.find((x) => x.id === t.trackId)?.notes ?? [];
    return t.incoming.map((n): SpanIncoming => {
      const at = add(sub(n.start, row.at), source.from);
      const from = notes.find((x) => x.pitch === n.pitch && eq(x.start, at));
      return { trackId: t.trackId, start: n.start, dur: n.dur, pitch: n.pitch, tabString: n.tabString, sourceId: from?.id };
    });
  });
  return {
    from: row.at,
    to: row.end,
    incoming,
    removed: new Set(row.diff.tracks.flatMap((t) => t.removed.map((n) => n.id))),
    lengths: new Map(row.diff.tracks.flatMap((t) => t.lengths.map((l) => [l.note.id, l.dur] as const))),
    volumes: volumes ? new Map(row.diff.tracks.flatMap((t) => t.volumes.map((x) => [x.note.id, x.vol] as const))) : NO_MAP,
    changed: NONE,
  };
}

/** "옮긴 모습"의 표시: 지금 곡에 없던 (자리, 높이)이거나 길이나 볼륨이 달라진 음 */
export function marksAfter(before: Song, after: Song, source: SpanSource, row: Pick<SpanRow, "at" | "end">): SpanMarks {
  const changed = new Set<string>();
  const key = (n: Note) => `${n.start.n}/${n.start.d}|${n.pitch}`;
  for (const id of source.trackIds) {
    const was = before.tracks.find((t) => t.id === id)?.notes ?? [];
    const now = after.tracks.find((t) => t.id === id)?.notes ?? [];
    const wasVol = chainVolumes(was, songJoins(before));
    const nowVol = chainVolumes(now, songJoins(after));
    const old = new Map(was.map((n) => [key(n), n]));
    for (const n of now) {
      const o = old.get(key(n));
      if (!o || !eq(o.dur, n.dur) || wasVol.get(o.id) !== nowVol.get(n.id)) changed.add(n.id);
    }
  }
  return { from: row.at, to: row.end, incoming: [], removed: NONE, lengths: NO_MAP, volumes: NO_MAP, changed };
}

/** 원본 트랙만 남긴 곡 ("이 트랙만 듣기") */
export function onlyTracks(song: Song, trackIds: readonly string[]): Song {
  return { ...song, tracks: song.tracks.filter((t) => trackIds.includes(t.id)) };
}

export interface SpansRequest {
  readonly song: Song;
  readonly source: SpanSource;
  /** 체크한 곳 */
  readonly places: readonly Rat[];
  /** 목록에서 보고 있는 곳. 체크하지 않았어도 "옮긴 모습"과 "옮긴 소리 듣기"에 넣는다 */
  readonly focus: Rat | undefined;
  /** 옮길 수 있는지 미리 볼 곳 (달라질 것이 있는 모든 줄) */
  readonly rows: readonly Rat[];
  readonly volumes: boolean;
}
export interface SpanChars {
  readonly id: string;
  readonly before: number;
  readonly after: number;
  readonly limit: number;
}
export interface SpansReply {
  readonly plan: SpanCopyPlan;
  /** 보고 있는 곳까지 옮긴 곡 */
  readonly shown: Song;
  readonly chars: readonly SpanChars[];
  /** 옮길 수 없는 줄 */
  readonly refused: SpanCopyPlan["refused"];
}

/** 체크한 곳에 옮긴 곡과 글자 수 (웹 워커에서) */
export function workSpans(r: SpansRequest): SpansReply {
  const plan = planCopyToSpans(r.song, r.source, r.places, r.volumes);
  const extra = r.focus && !r.places.some((p) => eq(p, r.focus!)) ? [...r.places, r.focus] : undefined;
  const shown = extra ? planCopyToSpans(r.song, r.source, extra, r.volumes).song : plan.song;
  const refused = planCopyToSpans(r.song, r.source, r.rows, r.volumes).refused;
  let chars: SpanChars[] = [];
  if (plan.copied.length > 0) {
    const players = new Set(r.song.tracks.filter((t) => r.source.trackIds.includes(t.id)).map((t) => t.playerId));
    const was = measureTracks(r.song, songProfile(r.song), players);
    const now = measureTracks(plan.song, songProfile(plan.song), players);
    chars = [...now].flatMap(([id, m]) => (r.source.trackIds.includes(id) || was.get(id)?.chars !== m.chars ? [{ id, before: was.get(id)?.chars ?? 0, after: m.chars, limit: m.limit }] : []));
  }
  return { plan, shown, chars, refused };
}
