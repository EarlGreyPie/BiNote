import { cmp, doublesPitch, hasFixedPitch, songProfile, trackInstrument, type Note, type Song } from "@mmlce/core";
import { noteChains } from "./merge.js";
import { mainPitchNote, noteAt } from "./note-unit.js";
import type { MergeTracksPlan } from "./merge-tracks.js";

/** 뺀 음 하나가 그 순간 화음에서 맡던 자리 */
export interface DropPlace {
  /** 겹친 음: 병합한 뒤에도 그 순간 같은 음 이름(같은 음·옥타브, 드럼은 같은 소리)이 울린다. 아니면 그 밖의 음이고, 그 순간 음 이름째 사라진다 */
  readonly doubled: boolean;
  /** 병합하기 전에 혼자 가장 높던·낮던 음 (같은 높이가 또 있으면 아니다). 드럼과 타악기에는 없다 */
  readonly highest: boolean;
  readonly lowest: boolean;
  /** 그 순간 함께 울리던 음이 있었는지 */
  readonly together: boolean;
}

/**
 * 뺀 음마다 그 자리. 굴린 화음의 음은 화음 전체와 견준다 (나는 순간에는 나머지 음이 아직 울리지 않는다).
 * 병합 창의 결과 줄과 목록, 두 계획 견주기(planTrackMerge)가 모두 이 셈을 쓴다
 */
export function dropPlaces(song: Song, plan: Pick<MergeTracksPlan, "song" | "dropped" | "techniques">, ids: readonly string[]): ReadonlyMap<Note, DropPlace> {
  const out = new Map<Note, DropPlace>();
  if (plan.dropped.length === 0) return out;
  const profile = songProfile(song);
  const group = new Set(ids);
  const first = song.tracks.find((t) => group.has(t.id));
  const instrument = first ? trackInstrument(song, first).canonical : "";
  const melodic = !hasFixedPitch(profile, instrument);
  const notesOf = (s: Song) => s.tracks.filter((t) => group.has(t.id)).map((t) => [...t.notes].sort((a, b) => cmp(a.start, b.start)));
  const before = notesOf(song);
  const after = notesOf(plan.song);
  for (const { note } of plan.dropped) {
    const mates = plan.techniques?.tags.get(note)?.mates ?? [];
    const pitchesAt = (tracks: readonly (readonly Note[])[]) => [
      ...tracks.flatMap((track) => {
        const n = noteAt(track, note.start);
        return n && n !== note ? [n.pitch] : [];
      }),
      ...mates,
    ];
    const others = pitchesAt(before);
    out.set(note, {
      doubled: pitchesAt(after).some((p) => doublesPitch(profile, instrument, p, note.pitch)),
      highest: melodic && others.length > 0 && others.every((p) => p < note.pitch),
      lowest: melodic && others.length > 0 && others.every((p) => p > note.pitch),
      together: others.length > 0,
    });
  }
  return out;
}

export interface MergeCost {
  /** 아까운 묶음: 음 이름째 사라지거나, 겹친 음이라도 맨 위·맨 아래이던 것 */
  readonly dear: number;
  readonly dropped: number;
  readonly trimmed: number;
}

/** 두 계획을 견줄 때 쓰는 잃는 것의 수. &로 이은 묶음은 하나로 세고, 가장 오래 나는 높이로 본다 */
export function mergeCost(song: Song, plan: Pick<MergeTracksPlan, "song" | "dropped" | "trimmed" | "techniques">, ids: readonly string[]): MergeCost {
  const places = dropPlaces(song, plan, ids);
  const gone = new Set(places.keys());
  const units = song.tracks.filter((t) => ids.includes(t.id)).flatMap((t) => noteChains([...t.notes].sort((a, b) => cmp(a.start, b.start))).filter((u) => gone.has(u[0]!)));
  const dear = units.filter((u) => {
    const p = places.get(mainPitchNote(u))!;
    return !p.doubled || p.highest || p.lowest;
  });
  return { dear: dear.length, dropped: units.length, trimmed: plan.trimmed.length };
}
