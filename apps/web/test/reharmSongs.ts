import { accompRecordCells, chordUnits, emptySong, maxChordsOf, MOBILE_PROFILE, rat, ratKey, songChordNames, type AccompChord, type ChordUnit, type Rat, type Song } from "@mmlce/core";
import { addAccompTracks, canWriteExactly, madeCommand, parseTrackText, scoreEnd, type AccompTrackSpec } from "@mmlce/mml";
import { accompMadeOptions, parseAccompChoice, type AccompChoice } from "../src/lib/accompOptions";
import { accompInputs, accompNamed, accompPlan, accompSetting, accompSuggestion } from "../src/lib/accompPlan";
import { reharmKey, reharmList, reharmMelody, reharmTracks, reharmWork, type ReharmContext, type ReharmWork } from "../src/lib/reharmEdit";

// 화음 바꾸기 시험의 곡: 참고 문서의 다장조 여덟 마디 (새로 지은 멜로디) CM7 Am7 Dm7 G7 CM7 FM7 G7 C6
export const MELODY = "t104>v12e2g2a.g8e2f.e8d2<b.a8g2g2>edc2dcd2c-2c1";
export const BROKEN = ["l2.v10cv9g4v10<av9>e4v10dv9a4v10<gv9>d4v10cv9g4v10<fv9>c4v10<gv9>d4v10cv9g4", "l8gb>e<bgb>e<bg>cec<g>cec<a>cfc<a>cfc<b>dfd<b>dfd<gb>e<bgb>e<ba>cec<a>cec<b>dfd<b>dfd<a>ege<a>ege"];
export const REF: readonly AccompChord[] = [{ root: 0, kind: "M7" }, { root: 9, kind: "m7" }, { root: 2, kind: "m7" }, { root: 7, kind: "7" }, { root: 0, kind: "M7" }, { root: 5, kind: "M7" }, { root: 7, kind: "7" }, { root: 0, kind: "6" }];

export function songOf(...texts: readonly string[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
    tempo: [{ at: rat(0), bpm: 104 }],
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
    tracks: texts.map((text, i) => ({ id: `t${i + 1}`, playerId: "p1", name: `트랙 ${i + 1}`, color: "#000", role: i === 0 ? ("melody" as const) : ("free" as const), mute: false, solo: false, notes: parseTrackText(`t${i + 1}`, { text }).notes, spelling: {} })),
  };
}
export const room = (s: Song) => maxChordsOf(MOBILE_PROFILE, "piano") - s.tracks.length;
export const canWrite = (d: Rat) => canWriteExactly(d, MOBILE_PROFILE.length);
export const context = (song: Song): ReharmContext => ({ song, profile: MOBILE_PROFILE, canWrite, room, label: "화음 바꾸기" });

/** 화음 반주 넣기 창과 같은 길로 반주를 넣은 곡 */
export function withAccomp(song: Song, chords: readonly AccompChord[] | undefined, set: Partial<AccompChoice> = {}): Song {
  const choice: AccompChoice = { ...parseAccompChoice({}), source: "melody", ...set };
  const range = [rat(0), scoreEnd(song.tracks, undefined, MOBILE_PROFILE.length)] as const;
  const perBar = choice.span === "half" ? 2 : 1;
  const pinned = new Map((chords ?? []).flatMap((c, i) => Array.from({ length: perBar }, (_, k) => [ratKey(rat(i * perBar + k, perBar)), c] as const)));
  const setting = accompSetting(song, MOBILE_PROFILE, choice, "t1", room(song));
  const { cells } = accompSuggestion(song, choice, "t1", range, pinned, new Set(), accompNamed(song, choice));
  const plan = accompPlan(song, MOBILE_PROFILE, choice, "t1", setting, accompInputs(cells), canWrite);
  if (!plan.ok) throw new Error(plan.reason);
  const specs: AccompTrackSpec[] = plan.tracks.flatMap((notes, i) => (notes.length > 0 ? [{ name: `반주 ${i}`, role: plan.roles[i]!, notes }] : []));
  const options = accompMadeOptions({ choice, trackId: "t1", range, pinned: [...pinned], cells: accompRecordCells(plan.cells, () => false) });
  return madeCommand(addAccompTracks({ playerId: "p1" }, specs, "화음 반주 넣기"), { tool: "accomp", options, trackId: "t1", picked: [] }).apply(song);
}

export const unitsOf = (song: Song): ChordUnit[] => chordUnits(songChordNames(song), song.timeSig, scoreEnd(song.tracks, undefined, MOBILE_PROFILE.length));
/** 창이 하는 것처럼 한 칸을 연다 */
export function open(song: Song, bar: number, chord?: AccompChord): { unit: ChordUnit; work: ReharmWork; list: ReturnType<typeof reharmList>; from: AccompChord } {
  const units = unitsOf(song);
  const i = units.findIndex((u) => u.bar === bar);
  const unit = units[i]!;
  const from = unit.changed ? { chord: unit.changed.before, flat: unit.changed.beforeFlat } : { chord: chord ?? unit.now[0]!.chord, flat: unit.now[0]?.flat ?? false };
  const melody = reharmMelody(song, unit);
  const work = reharmWork(context(song), unit, from, melody, reharmTracks(song, melody));
  const { key, flat } = reharmKey(song, song.tracks.find((t) => t.id === melody)?.notes ?? [], unit.start);
  return { unit, work, list: reharmList(song, unit, from, units[i + 1]?.now[0]?.chord, melody, key, flat, work.canSplit), from: from.chord };
}
