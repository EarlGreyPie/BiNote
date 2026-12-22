import { add, cmp, sub, ZERO, type LengthLimit, type Note, type Rat, type Song } from "@mmlce/core";
import { mergeTies } from "./compare.js";
import { canWriteExactly } from "./printer.js";

/** 게임 음길이로 정확히 쓸 수 없는 조각 하나: 음(n) 길이나 음 사이 쉼표(r). at은 그 조각이 시작하는 곡 위치 */
export interface UnwritableSpot {
  readonly kind: "n" | "r";
  readonly at: Rat;
  readonly len: Rat;
}

/**
 * 트랙 음 목록에서 게임 음길이(1~64, 점 포함, &로 잇기)로 정확히 쓸 수 없는 조각: 음 길이와 음 사이 쉼표 (시작 순).
 * 출력기는 이런 조각을 게임 범위 밖 숫자(c128)로 적으므로, 편집으로 새로 만들면 안 되고 게임에 넣을 글로 내보낼 수도 없다
 */
export function unwritableSpots(notes: readonly Pick<Note, "start" | "dur">[], limit: LengthLimit): UnwritableSpot[] {
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  const out: UnwritableSpot[] = [];
  let pos: Rat = ZERO;
  for (const n of sorted) {
    if (cmp(n.start, pos) > 0) {
      const gap = sub(n.start, pos);
      if (!canWriteExactly(gap, limit)) out.push({ kind: "r", at: pos, len: gap });
    }
    if (!canWriteExactly(n.dur, limit)) out.push({ kind: "n", at: n.start, len: n.dur });
    const end = add(n.start, n.dur);
    if (cmp(end, pos) > 0) pos = end;
  }
  return out;
}

/** 게임이 못 읽는 길이 때문에 내보낼 수 없는 트랙과 그 자리 */
export interface BlockedTrack {
  readonly trackId: string;
  readonly spots: readonly UnwritableSpot[];
}

/** 이 글의 길이 숫자와 점이 모두 한도 안인지 (게임이 읽을 수 있는 글인지) */
export function lengthsInRange(text: string, limit: LengthLimit): boolean {
  // 글자마다 다시 읽지 않고 길이를 적는 명령(음·쉼표·l)의 숫자와 점만 훑는다. 주석은 뺀다
  for (const m of text.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "").matchAll(/[a-grl][+#-]*(\d*)(\.*)/gi)) {
    if (m[2]!.length > limit.dots) return false;
    if (m[1] !== "" && (Number(m[1]) < limit.min || Number(m[1]) > limit.max)) return false;
  }
  return true;
}

/**
 * ids 가운데 게임 길이로 쓸 수 없는 조각이 든 트랙. 출력기는 &로 이어진 같은 음을 하나로 쓰므로(c64&c128 → c64.) 이은 길이로 본다.
 * inside를 주면 그 구간 [from, to)에 걸친 조각만 (악보책 한 권).
 * 주지 않을 때는 글에 한도 밖 숫자가 있는 트랙만 넘긴다: 이은 길이로는 쓸 수 있는데 화면의 글을 그대로 쓴 트랙이면 이은 조각 하나하나를 돌려준다
 */
export function blockedTracks(song: Song, ids: readonly string[], limit: LengthLimit, inside?: { readonly from: Rat; readonly to: Rat }): BlockedTrack[] {
  return ids.flatMap((trackId) => {
    const track = song.tracks.find((t) => t.id === trackId);
    if (!track) return [];
    const joined = unwritableSpots(mergeTies(track.notes), limit);
    const spots = inside
      ? joined.filter((s) => cmp(s.at, inside.to) < 0 && cmp(add(s.at, s.len), inside.from) > 0)
      : joined.length > 0 ? joined : unwritableSpots(track.notes, limit);
    return spots.length > 0 ? [{ trackId, spots }] : [];
  });
}
