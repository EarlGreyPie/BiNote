import { soundedNotes, add, barAt, cmp, songJoins, songProfile, tempoClock, toFloat, type Note, type Rat, type Song } from "@mmlce/core";
import type { FileDiagnostic } from "./common.js";

/**
 * 저장한 글을 다시 읽어 곡과 견준다. .mml·.mmi·MML@는 쓰는 코드가 저마다 달라(템포를 넣는 자리, 끝을 채우는 법)
 * 어느 하나가 틀려도 저장할 때는 알 수 없었다. 쓰는 법과 상관없이 결과만 보므로 어떤 형식이든 같은 함수로 살핀다.
 * 저장을 막지는 않고, 다르면 몇 음이 어디부터 다른지 한 줄로 알린다
 */

export interface ReadBackOptions {
  /** 자리가 이만큼(온음표)까지 다른 것은 형식의 한계로 본다 (.mmi의 틱 맞춤). 기본 0 */
  readonly slack?: number;
  /** 템포를 다음 음 경계로 옮겨 적었다고 이미 알렸으면 울리는 때는 견주지 않는다 (자리만 본다) */
  readonly tempoMoved?: boolean;
}

export interface ReadBackResult {
  /** 다시 읽은 글에서 빠졌거나 달라진 음 수 (&로 이은 음은 하나) */
  readonly count: number;
  /** 가장 앞의 다른 음 */
  readonly first?: { readonly trackId: string; readonly at: Rat };
}

/**
 * 울리는 때가 이만큼(초)까지 다른 것은 같다고 본다. 템포 자리는 저장할 때 조금 움직인다: .mmi는 틱으로 맞추고,
 * 음 가운데의 템포는 쓸 수 있는 가장 가까운 길이 자리로 간다 (무작위 곡에서 0.03초 안). 템포가 사라지면 이보다 훨씬 크게 어긋난다
 */
const SECONDS_SLACK = 0.05;

interface Sound {
  readonly start: Rat;
  end: Rat;
  readonly pitch: number;
  readonly vol: number;
}

/** 높이마다 이어 울리는 소리 하나. &로 이은 음은 높이가 바뀌어도 다시 치지 않아 첫 음 볼륨 그대로다 (게임은 & 뒤 v를 읽지 않는다) */
function sounds(notes: readonly Note[]): Sound[] {
  const out: Sound[] = [];
  let tied = false;
  for (const n of [...notes].sort((a, b) => cmp(a.start, b.start))) {
    const last = out.at(-1);
    const held = last && tied && cmp(last.end, n.start) === 0 ? last : undefined;
    if (held && held.pitch === n.pitch) held.end = add(n.start, n.dur);
    else out.push({ start: n.start, end: add(n.start, n.dur), pitch: n.pitch, vol: held?.vol ?? n.vol });
    tied = n.tie === "next";
  }
  return out;
}

/** 쓴 곡(song, 트랙은 적은 순서대로)과 그 글을 다시 읽은 곡(back)의 소리가 같은지 */
export function readBack(song: Song, back: Song, options: ReadBackOptions = {}): ReadBackResult {
  const { octave } = songProfile(song);
  const joins = songJoins(song);
  const slack = (options.slack ?? 0) + 1e-9;
  const wantAt = tempoClock(song.tempo);
  const gotAt = tempoClock(back.tempo);
  const samePlace = (want: Rat, got: Rat) =>
    (cmp(want, got) === 0 || Math.abs(toFloat(want) - toFloat(got)) <= slack) && (options.tempoMoved || Math.abs(wantAt(want) - gotAt(got)) <= SECONDS_SLACK);
  // 게임 옥타브 범위 밖 음은 옥타브째 옮겨 적는다 (출력기가 따로 알린다)
  const samePitch = (want: number, got: number) => want === got || ((want < 12 * (octave.min + 1) || want >= 12 * (octave.max + 2)) && (want - got) % 12 === 0);
  let count = 0;
  let first: ReadBackResult["first"];
  const wrong = (trackId: string, at: Rat) => {
    count++;
    if (!first || cmp(at, first.at) < 0) first = { trackId, at };
  };
  const read = back.tracks.filter((t) => t.notes.length > 0);
  song.tracks.filter((t) => t.notes.length > 0).forEach((track, k) => {
    const want = sounds(soundedNotes(track.notes, joins));
    const got = sounds(soundedNotes(read[k]?.notes ?? [], joins));
    // 자리 순서로 짝짓는다. 하나가 빠지면 뒤가 모두 밀리지 않게, 자리가 다르면 앞선 쪽만 넘긴다
    let j = 0;
    for (const w of want) {
      while (j < got.length && toFloat(got[j]!.start) < toFloat(w.start) - slack) {
        wrong(track.id, got[j]!.start);
        j++;
      }
      const g = got[j];
      if (!g || toFloat(g.start) > toFloat(w.start) + slack) {
        wrong(track.id, w.start);
        continue;
      }
      j++;
      if (!samePitch(w.pitch, g.pitch) || w.vol !== g.vol || !samePlace(w.start, g.start) || !samePlace(w.end, g.end)) wrong(track.id, w.start);
    }
    for (; j < got.length; j++) wrong(track.id, got[j]!.start);
  });
  return first ? { count, first } : { count };
}

/** 다시 읽은 결과가 곡과 다르면 저장 알림 한 줄 */
export function readBackNotice(song: Song, back: Song, options: ReadBackOptions = {}): FileDiagnostic[] {
  const { count, first } = readBack(song, back, options);
  if (!first) return [];
  return [{ level: "warning", code: "file-read-back", params: { count, bar: barAt(song.timeSig, first.at) }, span: [0, 0], where: song.tracks.find((t) => t.id === first.trackId)?.name ?? "" }];
}
