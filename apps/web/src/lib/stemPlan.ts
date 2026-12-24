import type { Song } from "@mmlce/core";
import type { StemTrackInfo } from "./engine";
import { safeNamePart, uniqueNames } from "./entryNames";
import type { ScoreGroup } from "./scores";

/** 트랙별 WAV: 무엇을 어떤 이름의 파일로 구울지 정하는 순수 셈 (실험실 stemWav, 설계_트랙별_WAV_저장.md) */

/** 파일 하나 */
export interface StemUnit {
  readonly name: string;
  readonly trackIds: readonly string[];
}

export interface StemChoice {
  readonly picked: ReadonlySet<string>;
  readonly by: "track" | "score";
  /** 고른 트랙을 모두 섞은 파일도 (파일이 둘 이상일 때만) */
  readonly mix: boolean;
}

export interface StemLabels {
  /** 저장 이름 (확장자 앞) */
  readonly base: string;
  readonly instrument: (trackId: string) => string;
  readonly score: (number: number) => string;
  readonly mix: string;
}

/** 구울 수 있는 트랙인지: 음이 있고, 사운드팩에 그 악기가 있다 */
export function canStem(song: Song, trackId: string, info: ReadonlyMap<string, StemTrackInfo>): boolean {
  const track = song.tracks.find((t) => t.id === trackId);
  return !!track && track.notes.length > 0 && !!info.get(trackId)?.hasPatch;
}

/** 이 트랙 파일의 이름 (확장자까지). 차례는 곡 안의 트랙 차례라 이름순으로 놓으면 곡과 같은 차례가 된다 */
function trackFileName(song: Song, trackId: string, labels: StemLabels): string {
  const at = song.tracks.findIndex((t) => t.id === trackId);
  const number = String(at + 1).padStart(Math.max(2, String(song.tracks.length).length), "0");
  return fileName([safeNamePart(labels.base, 36), number, safeNamePart(song.tracks[at]?.name ?? "", 24), safeNamePart(labels.instrument(trackId), 12)]);
}

function fileName(parts: readonly string[]): string {
  return `${parts.filter((p) => p !== "").join("-")}.wav`;
}

/** 고른 대로 파일 목록을 만든다. 곡의 트랙 차례(악보마다는 악보 차례)이고 섞은 파일은 맨 끝 */
export function planStems(song: Song, groups: readonly ScoreGroup[], choice: StemChoice, labels: StemLabels): StemUnit[] {
  const base = safeNamePart(labels.base, 36);
  const units: StemUnit[] = [];
  if (choice.by === "track") {
    for (const t of song.tracks) if (choice.picked.has(t.id)) units.push({ name: trackFileName(song, t.id, labels), trackIds: [t.id] });
  } else {
    for (const g of groups) {
      const ids = g.trackIds.filter((id) => choice.picked.has(id));
      if (ids.length === 0) continue;
      const instruments = [...new Set(ids.map((id) => safeNamePart(labels.instrument(id), 12)))].slice(0, 2).join("+");
      units.push({ name: fileName([base, safeNamePart(labels.score(g.number), 12), instruments]), trackIds: ids });
    }
  }
  if (choice.mix && units.length > 1) units.push({ name: fileName([base, safeNamePart(labels.mix, 12)]), trackIds: units.flatMap((u) => u.trackIds) });
  const names = uniqueNames(units.map((u) => u.name));
  return units.map((u, i) => ({ ...u, name: names[i]! }));
}

/** 이 파일들의 길이(초): 고른 트랙 가운데 가장 늦게 끝나는 때 */
export function stemSeconds(picked: ReadonlySet<string>, info: ReadonlyMap<string, StemTrackInfo>): number {
  return Math.max(0, ...[...picked].map((id) => info.get(id)?.seconds ?? 0));
}
