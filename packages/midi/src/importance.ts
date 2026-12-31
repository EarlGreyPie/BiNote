import { beatPlace, noteWeight, toFloat, type TimeSigEvent } from "@mmlce/core";
import type { GridNote } from "./quantize.js";

/**
 * MIDI 가져오기에서 쓰는 음 점수. 점수 자체는 화음 병합·한 장으로 줄이기와 같은 것(@mmlce/core noteWeight)이고,
 * 여기서는 "그 순간 함께 울리는 음"을 곡 전체 악기에서 찾아 넘긴다. 다른 악기가 같은 높이를 내고 있으면 겹친 음으로 보고 싸게 매기므로,
 * 화음 자리가 모자란 곳에서만 겹친 음이 먼저 빠진다 (자리가 넉넉하면 그대로 남는다).
 */

/** 칸에 맞추며 옆 칸으로 갈린 같은 음까지 함께 친 것으로 본다 (온음표 단위) */
const NEAR = 1 / 32;
const EPS = 1e-9;

interface Placed {
  readonly note: GridNote;
  readonly player: number;
  readonly start: number;
  readonly end: number;
}

export interface SongImportance {
  /** 곡 전체에서 본 음 점수: 곡의 맨위음(선율)·맨아래음(베이스)이 크고, 다른 음과 같은 높이면 작다. 뺀 연주자의 음은 0. 악기를 견주는 데도 쓴다 */
  of(note: GridNote): number;
  /**
   * 한 연주자 안에서 뺄 음을 고르는 점수: 그 연주자 안에서 본 점수 + 곡 전체에서 본 점수. 연주자 안에서만 보면 화음 하나짜리 악기가
   * 맨위음을 고르느라 곡의 베이스 음을 버린다. sounding = 그 자리에서 함께 남을 수 있는 이 연주자의 다른 음 높이
   */
  within(note: GridNote, player: number, sounding: readonly number[]): number;
  /** 그 순간 곡 전체에서 가장 높은(낮은) 음을 치는지. 다른 악기와 같은 높이로 함께 맡아도 친 것으로 본다 */
  edge(note: GridNote): { readonly top: boolean; readonly bottom: boolean };
  /** 압축에서 통째로 뺀 음: 이제 다른 악기의 같은 음을 대신해 주지 못한다 (겹친 두 음이 서로를 믿고 함께 빠지지 않게) */
  drop(notes: readonly GridNote[]): void;
}

/**
 * players[k] = 연주자 k가 칠 음 (타악기와 뺀 연주자는 빈 목록으로 넘긴다).
 * drums = 타악기가 칠 음. 높이에 뜻이 없어 다른 음과 견주지 않고, 화음 가운데 음과 같은 점수만 받는다
 */
export function songImportance(players: readonly (readonly GridNote[])[], drums: readonly GridNote[], timeSig: readonly TimeSigEvent[]): SongImportance {
  const all: Placed[] = players.flatMap((notes, player) =>
    notes.map((note) => {
      const start = toFloat(note.start);
      return { note, player, start, end: start + toFloat(note.dur) };
    }),
  );
  all.sort((a, b) => a.start - b.start);
  const velocities = all.map((x) => x.note.velocity).sort((a, b) => a - b);
  const refVol = velocities[velocities.length >> 1] ?? 1;
  const byPitch = new Map<number, Placed[]>();
  for (const x of all) {
    const list = byPitch.get(x.note.pitch);
    if (list) list.push(x);
    else byPitch.set(x.note.pitch, [x]);
  }
  const places = new Map<string, ReturnType<typeof beatPlace>>();
  const placeOf = (note: GridNote) => {
    const key = `${note.start.n}/${note.start.d}`;
    let place = places.get(key);
    if (!place) places.set(key, (place = beatPlace(timeSig, note.start)));
    return place;
  };
  const weigh = (note: GridNote, others: readonly number[]) =>
    noteWeight({ pitch: note.pitch, length: toFloat(note.dur), vol: note.velocity }, { others, place: placeOf(note), refVol, alone: true });

  let whole: Map<GridNote, number> | undefined;
  const edges = new Map<GridNote, { top: boolean; bottom: boolean }>();
  /** 시작 순서로 훑으며 그 순간 울리는 음을 모은다 */
  const weighAll = () => {
    const out = new Map<GridNote, number>();
    let sounding: Placed[] = [];
    for (let i = 0; i < all.length; ) {
      const at = all[i]!.start;
      const from = i;
      while (i < all.length && all[i]!.start - at < EPS) i++;
      const fresh = all.slice(from, i);
      sounding = [...sounding.filter((x) => x.end > at + EPS), ...fresh];
      const highest = sounding.reduce((m, x) => Math.max(m, x.note.pitch), -Infinity);
      const lowest = sounding.reduce((m, x) => Math.min(m, x.note.pitch), Infinity);
      for (const x of fresh) edges.set(x.note, { top: x.note.pitch === highest, bottom: x.note.pitch === lowest });
      for (const x of fresh) out.set(x.note, weigh(x.note, sounding.filter((y) => y !== x).map((y) => y.note.pitch)));
    }
    for (const note of drums) out.set(note, weigh(note, [note.pitch - 1, note.pitch + 1]));
    return out;
  };

  const gone = new Set<GridNote>();
  const elsewhere = (note: GridNote, player: number) => {
    const at = toFloat(note.start);
    // 같은 높이만 시작 순서로: at 근처에서 시작해 지나면 멈춘다. 곡 처음부터 보면 음 수의 제곱만큼 걸려 큰 곡의 가져오기 창이 멈췄다
    const list = byPitch.get(note.pitch) ?? [];
    let lo = 0;
    for (let hi = list.length; lo < hi; ) {
      const mid = (lo + hi) >> 1;
      if (list[mid]!.start < at - NEAR - EPS) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < list.length; i++) {
      const x = list[i]!;
      if (x.start > at + NEAR + EPS) break;
      if (x.player !== player && Math.abs(x.start - at) <= NEAR + EPS && !gone.has(x.note)) return true;
    }
    return false;
  };

  const of = (note: GridNote) => (whole ??= weighAll()).get(note) ?? 0;
  return {
    of,
    edge: (note) => {
      whole ??= weighAll();
      return edges.get(note) ?? { top: false, bottom: false };
    },
    within: (note, player, sounding) => weigh(note, elsewhere(note, player) ? [...sounding, note.pitch] : sounding) + of(note),
    drop: (notes) => {
      for (const n of notes) gone.add(n);
    },
  };
}
