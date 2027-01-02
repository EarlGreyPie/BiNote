import { add, cmp, sub, type Rat } from "./rat.js";
import type { Note, TrackClef } from "./model.js";
import { baseInstrument, clefOf, medianPitch, shareAccidentals, staffTrack, trackDynamics, voiceGroups, type StaffBar, type StaffJoins, type StaffTrack } from "./staff.js";
import type { NoteName } from "./staff-name.js";
import type { StaffOttava } from "./staff-ottava.js";

/**
 * 현악기 파트 모으기: 한 악보에서 같은 현악기를 쓰는 트랙들을 한 단(많이 겹치면 두 단)에 두 성부로 모은다. 곡은 바꾸지 않는다.
 * 성부 둘에 다 담기지 않는 겹침은 앞 음을 뒤 음 자리까지만 그리고 표시(StaffItem.rings)를 남긴다. 음이 사라지지는 않는다
 */

/** 한 단에 모으는 악기 (축제·튜닝 악기는 바탕 악기와 같다). 거문고와 가야금은 트랙마다 한 단 그대로 둔다 */
const STRINGS: ReadonlySet<string> = new Set(["violin", "lute", "mandolin", "folk-guitar", "ukulele", "electric-guitar", "bass-guitar", "cello"]);

export const mergesOnStaff = (canonical: string): boolean => STRINGS.has(baseInstrument(canonical));

export interface MergedStave {
  /** 이 단에 든 트랙 (받은 목록 안 자리, 받은 순서) */
  readonly tracks: readonly number[];
  readonly voices: readonly { readonly notes: readonly Note[]; readonly chords: ReadonlyMap<string, readonly Note[]> }[];
  /** 실제보다 짧게 그리는 음 */
  readonly cuts: ReadonlySet<string>;
}

/** 짧게 그리는 음이 이 몫을 넘으면 가장 낮은 트랙을 아래 단으로 내려 본다 */
const CUT_SHARE = 1 / 10;

const endOf = (n: Note) => add(n.start, n.dur);
const least = (a: Rat, b: Rat) => (cmp(a, b) <= 0 ? a : b);

interface Slot {
  readonly start: Rat;
  notes: Note[];
  end: Rat;
}

function mergeVoices(tracks: readonly (readonly Note[])[], order: readonly number[], bars: readonly StaffBar[], joins: StaffJoins): MergedStave {
  const lanes: Slot[][] = [[], []];
  const pitchOf = new Map<string, number>();
  for (const i of order) for (const n of tracks[i]!) pitchOf.set(n.id, n.pitch);
  for (const g of voiceGroups(order.map((i) => tracks[i]!), bars, true)) {
    const { start, dur } = g.notes[0]!;
    const end = add(start, dur);
    /** 이 성부에 넣으면 짧게 그리게 될 음의 수 */
    const cost = (v: number) => {
      const last = lanes[v]!.at(-1);
      if (!last) return 0;
      if (cmp(last.start, start) < 0) return last.notes.filter((n) => cmp(endOf(n), start) > 0).length;
      const drawn = least(last.end, end);
      const twice = g.notes.filter((n) => last.notes.some((m) => m.pitch === n.pitch)).length;
      return [...last.notes, ...g.notes].filter((n) => cmp(endOf(n), drawn) > 0).length - last.notes.filter((n) => cmp(endOf(n), last.end) > 0).length + twice;
    };
    const v = cost(1 - g.v) < cost(g.v) ? 1 - g.v : g.v;
    const lane = lanes[v]!;
    const last = lane.at(-1);
    if (last && cmp(last.start, start) === 0) {
      last.notes.push(...g.notes);
      last.end = least(last.end, end);
    } else {
      if (last) last.end = least(last.end, start);
      lane.push({ start, notes: [...g.notes], end });
    }
  }
  const cuts = new Set<string>();
  const voices = lanes.filter((lane) => lane.length > 0).map((lane) => {
    const chords = new Map<string, readonly Note[]>();
    const notes = lane.map((slot) => {
      for (const n of slot.notes) if (cmp(endOf(n), slot.end) > 0) cuts.add(n.id);
      const sorted = [...slot.notes].sort((a, b) => b.pitch - a.pitch);
      // 같은 높이로 &를 잇는 음이 있으면 그 음이 대표라야 붙임줄이 이어진다
      const head = sorted.find((n) => cmp(endOf(n), slot.end) === 0 && pitchOf.get(joins.next.get(n.id) ?? "") === n.pitch) ?? sorted[0]!;
      const rest = sorted.filter((n) => n !== head);
      if (rest.length > 0) chords.set(head.id, rest);
      return { ...head, dur: sub(slot.end, slot.start) };
    });
    return { notes, chords };
  });
  return { tracks: [...order].sort((a, b) => a - b), voices, cuts };
}

/**
 * 트랙들을 한 단이나 두 단에 나눈다. 한 단에서 짧게 그리는 음이 열에 하나를 넘고, 가장 낮은 트랙을 아래 단으로 내리면 그 수가 반 이하로 줄 때만 두 단이다.
 * 이음은 원래 트랙 기준으로 받는다 (staffJoins)
 */
export function mergeStaves(tracks: readonly (readonly Note[])[], bars: readonly StaffBar[], joins: StaffJoins): MergedStave[] {
  const sounding = tracks.map((notes) => notes.filter((n) => n.dur.n > 0));
  const order = sounding.map((_, i) => i).filter((i) => sounding[i]!.length > 0).sort((a, b) => medianPitch(sounding[b]!) - medianPitch(sounding[a]!) || a - b);
  const silent = sounding.map((_, i) => i).filter((i) => sounding[i]!.length === 0);
  const withSilent = (s: MergedStave): MergedStave => (silent.length > 0 ? { ...s, tracks: [...s.tracks, ...silent].sort((a, b) => a - b) } : s);
  const one = mergeVoices(sounding, order, bars, joins);
  const count = sounding.reduce((s, l) => s + l.length, 0);
  if (order.length > 1 && one.cuts.size > count * CUT_SHARE) {
    const two = [order.slice(0, -1), order.slice(-1)].map((o) => mergeVoices(sounding, o, bars, joins));
    if (two[0]!.cuts.size + two[1]!.cuts.size <= one.cuts.size / 2) return [withSilent(two[0]!), two[1]!];
  }
  return [withSilent(one)];
}

/** 모은 단 하나를 그릴 성부로. shift만큼 올려 적고, clef가 없으면 적은 높이로 고른다 */
export function mergedStaff(
  stave: MergedStave,
  tracks: readonly (readonly Note[])[],
  bars: readonly StaffBar[],
  volume: { readonly min: number; readonly max: number },
  joins: StaffJoins,
  options: { readonly shift: number; readonly clef?: TrackClef | undefined; readonly names?: ReadonlyMap<string, NoteName> | undefined; readonly ottava?: StaffOttava | undefined },
): { readonly clef: TrackClef; readonly voices: StaffTrack[] } {
  const sounding = (n: Note): Note => (options.shift === 0 ? n : { ...n, pitch: n.pitch + options.shift });
  // 음자리표는 구간 8va·8vb로 옮기기 전 높이로 고른다 (트랙마다 한 단일 때와 같다)
  const up = (n: Note): Note => {
    const by = options.shift + (options.ottava?.shift.get(n.id) ?? 0);
    return by === 0 ? n : { ...n, pitch: n.pitch + by };
  };
  const noteOf = new Map<string, Note>();
  const trackOf = new Map<string, number>();
  for (const i of stave.tracks) for (const n of tracks[i]!) {
    noteOf.set(n.id, n);
    trackOf.set(n.id, i);
  }
  const clef = options.clef ?? clefOf([...noteOf.values()].map(sounding));
  const made = (stave.voices.length > 0 ? stave.voices : [{ notes: [], chords: new Map() }]).map((v) =>
    staffTrack(v.notes.map(up), bars, volume, {
      clef,
      chords: new Map([...v.chords].map(([id, list]) => [id, list.map(up)])),
      dynamics: false,
      joins,
      cuts: stave.cuts,
      ...(options.names ? { names: options.names } : {}),
    }),
  );
  return { clef, voices: trackDynamics(made.length > 1 ? shareAccidentals(made, bars) : made, noteOf, trackOf, volume) };
}
