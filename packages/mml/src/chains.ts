import { add, cmp, eq, foldPitch, isSilentPitch, songJoins, soundedNotes, tempoClock, trackInstrument, type Note, type PitchRange, type Song, type Track } from "@mmlce/core";
import type { ValidateSongOptions } from "./validate.js";

/** 곡 검사, 연주 누락음, 곡 교정이 함께 쓰는 "한 소리"와 "실제로 나는 악기" */

const end = (n: Pick<Note, "start" | "dur">) => add(n.start, n.dur);

/** 트랙이 실제로 소리 내는 악기 (재생과 같이 트랙에서 고른 팩의 실제 악기) */
export function instrumentResolver(song: Song, options: Pick<ValidateSongOptions, "canonicalOf">): (track: Track) => string {
  return (track) => {
    const ref = trackInstrument(song, track);
    return options.canonicalOf?.(ref.canonical, ref.program, ref.packId) ?? ref.canonical;
  };
}

export interface Chain {
  readonly first: Note;
  /** 사슬의 마지막 음 */
  readonly last: Note;
  /** 사슬의 모든 음 (시작 순) */
  readonly notes: readonly Note[];
  /** 음마다 시작 시각(초)과 접은 뒤 높이. 같은 음 붙임은 한 음 */
  readonly steps: readonly { readonly at: number; readonly pitch: number }[];
  readonly startAt: number;
  readonly length: number;
  /** 높이가 멀어 새로 치지만 앞뒤 음과 &로 이은 묶음의 일부인지 */
  readonly part: boolean;
}

/** 트랙의 붙임 사슬(첫 음부터 &로 이은 음들). 재생과 같이 높이가 bendLimit(profile.tieBendLimit)보다 멀면 새로 친다 */
export function chainsOf(song: Song, track: Track, range: PitchRange, bendLimit: number): Chain[] {
  const out: Chain[] = [];
  // 소리가 나지 않는 음(PC)은 잘리거나 묻힐 소리가 없다
  const notes = soundedNotes(track.notes, songJoins(song)).filter((n) => !isSilentPitch(n.pitch, range)).sort((a, b) => cmp(a.start, b.start));
  const secondsAt = tempoClock(song.tempo);
  const timeOf = (n: Note) => secondsAt(n.start);
  const tied = (k: number) => notes[k]?.tie === "next" && notes[k + 1] !== undefined && eq(end(notes[k]!), notes[k + 1]!.start);
  for (let i = 0; i < notes.length; ) {
    let j = i;
    while (
      j + 1 < notes.length &&
      notes[j]!.tie === "next" &&
      eq(end(notes[j]!), notes[j + 1]!.start) &&
      Math.abs(foldPitch(notes[j + 1]!.pitch, range) - foldPitch(notes[i]!.pitch, range)) <= bendLimit
    )
      j++;
    const steps: { at: number; pitch: number }[] = [];
    for (let k = i; k <= j; k++) {
      const pitch = foldPitch(notes[k]!.pitch, range);
      if (steps.at(-1)?.pitch !== pitch) steps.push({ at: timeOf(notes[k]!), pitch });
    }
    const startAt = timeOf(notes[i]!);
    out.push({ first: notes[i]!, last: notes[j]!, notes: notes.slice(i, j + 1), steps, startAt, length: secondsAt(end(notes[j]!)) - startAt, part: tied(i - 1) || tied(j) });
    i = j + 1;
  }
  return out;
}
