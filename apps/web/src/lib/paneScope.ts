import { splitPackProgram, trackInstrument, type InstrumentRef, type Song } from "@mmlce/core";
import type { ScoreGroup } from "./scores";

/**
 * 왼쪽 목록에서 고른 것 (1.1.5, 설계_악보정보_볼륨_한번에): 곡 전체나 악보 하나. 없으면 고른 트랙이다.
 * 화면 상태일 뿐이라 곡·.mme·MML에 들어가지 않고, 가운데 편집기와 고른 음도 그대로 둔다.
 * 악보는 연주자와 그 연주자의 몇 번째 악보인지로 적는다 (앞 악보가 늘거나 줄어 번호가 바뀌어도 같은 악보를 가리키게)
 */
export type PaneScope = { readonly kind: "song" } | { readonly kind: "score"; readonly playerId: string; readonly part: number };

export const SONG_SCOPE: PaneScope = { kind: "song" };

export function scoreScope(groups: readonly ScoreGroup[], number: number): PaneScope | undefined {
  const g = groups.find((x) => x.number === number);
  if (!g) return undefined;
  return { kind: "score", playerId: g.playerId, part: groups.filter((x) => x.playerId === g.playerId).indexOf(g) };
}

/** 고른 악보. 지웠거나 줄어들어 없으면 undefined */
export function scopeGroup(groups: readonly ScoreGroup[], scope: PaneScope | undefined): ScoreGroup | undefined {
  return scope?.kind === "score" ? groups.filter((g) => g.playerId === scope.playerId)[scope.part] : undefined;
}

/**
 * MML 볼륨(v)을 함께 바꿀 같은 악기인지 견주는 글. 화면 이름(instrumentLabel)이 갈리는 만큼만 가른다: 하프와 하프(24.2)는 다르다.
 * 고른 사운드팩은 보지 않는다. 앱에서 듣는 소리만 다르고 게임에서는 같은 악기다
 */
export function instrumentKey(ref: InstrumentRef): string {
  const numbered = ref.program !== undefined && !ref.canonical.startsWith("mabi:") && splitPackProgram(ref.program).pack > 0;
  return numbered ? `${ref.canonical}|${ref.program}` : ref.canonical;
}

/** 트랙과 같은 악기를 내는 곡의 모든 트랙 id (악보가 달라도) */
export function sameInstrumentIds(song: Song, trackId: string): string[] {
  const track = song.tracks.find((tr) => tr.id === trackId);
  if (!track) return [];
  const key = instrumentKey(trackInstrument(song, track));
  return song.tracks.filter((tr) => instrumentKey(trackInstrument(song, tr)) === key).map((tr) => tr.id);
}

export interface InstrumentRow {
  readonly key: string;
  readonly ref: InstrumentRef;
  /** 이 악기가 든 악보 번호 (차례대로) */
  readonly scores: readonly number[];
  readonly trackIds: readonly string[];
}

/** "악기마다" 줄: 트랙이 실제로 내는 악기로 묶고, 악보·트랙 차례로 처음 나온 악기부터 */
export function instrumentRows(song: Song, groups: readonly ScoreGroup[]): InstrumentRow[] {
  const byId = new Map(song.tracks.map((tr) => [tr.id, tr]));
  const rows = new Map<string, { key: string; ref: InstrumentRef; scores: number[]; trackIds: string[] }>();
  for (const g of groups)
    for (const id of g.trackIds) {
      const track = byId.get(id);
      if (!track) continue;
      const ref = trackInstrument(song, track);
      const key = instrumentKey(ref);
      let row = rows.get(key);
      if (!row) rows.set(key, (row = { key, ref, scores: [], trackIds: [] }));
      if (!row.scores.includes(g.number)) row.scores.push(g.number);
      row.trackIds.push(id);
    }
  return [...rows.values()];
}
