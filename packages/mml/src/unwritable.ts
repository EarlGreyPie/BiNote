import { add, cmp, eq, gameNotes, sub, usesTicks, ZERO, type LengthLimit, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { canWriteExactly } from "./printer.js";

/** 게임 음길이로 정확히 쓸 수 없는 조각 하나: 음(n) 길이나 음 사이 쉼표(r). at은 그 조각이 시작하는 곡 위치 */
export interface UnwritableSpot {
  readonly kind: "n" | "r";
  readonly at: Rat;
  readonly len: Rat;
}

type Piece = Pick<Note, "start" | "dur"> & Partial<Pick<Note, "pitch" | "tie">>;

/** 같은 높이로 &로 맞닿아 이은 토막을 한 음으로 (소리로도, 게임에 넣을 글에서도 한 음이다: c64&c128 → c64.) */
export function tiedUnits<T extends Piece>(notes: readonly T[]): T[][] {
  const out: T[][] = [];
  for (const n of [...notes].sort((a, b) => cmp(a.start, b.start))) {
    const unit = out[out.length - 1];
    const prev = unit?.[unit.length - 1];
    if (unit && prev && prev.tie === "next" && prev.pitch === n.pitch && eq(add(prev.start, prev.dur), n.start)) unit.push(n);
    else out.push([n]);
  }
  return out;
}

/**
 * 트랙 음 목록에서 게임 음길이(1~64, 점 포함, &로 잇기)로 정확히 쓸 수 없는 조각: 음 길이와 음 사이 쉼표 (시작 순).
 * &로 이은 같은 높이 토막은 합친 길이로 본다: 게임에 넣을 글은 이은 음을 합쳐 적으므로 c64&c128은 l64.로 나간다.
 * 출력기는 이런 조각을 게임 범위 밖 숫자(c128)로 적으므로, 편집으로 새로 만들면 안 되고 게임에 넣을 글로 내보낼 수도 없다
 */
export function unwritableSpots(notes: readonly Piece[], limit: LengthLimit): UnwritableSpot[] {
  // 틱 셈 게임(PC)은 어느 자리든 가장 가까운 틱으로 쓴다 (gameView). 그때 생기는 짧은 음·틈은 편집에서 막지 않고 곡 검사가 알린다.
  // 게임에 넣을 글에서는 blockedTracks가 게임 모양으로 따로 본다
  if (usesTicks(limit)) return [];
  return spotsOf(notes, limit);
}

/** 틱 셈 게임에 넣을 모양으로 옮긴 음에서 정확히 쓸 수 없는 조각 */
function shapedSpots(notes: readonly Note[], limit: LengthLimit): UnwritableSpot[] {
  return spotsOf(gameNotes(notes, limit).notes, limit);
}

function spotsOf(notes: readonly Piece[], limit: LengthLimit): UnwritableSpot[] {
  const out: UnwritableSpot[] = [];
  let pos: Rat = ZERO;
  for (const unit of tiedUnits(notes)) {
    const { start } = unit[0]!;
    const last = unit[unit.length - 1]!;
    const end = add(last.start, last.dur);
    if (cmp(start, pos) > 0) {
      const gap = sub(start, pos);
      if (!canWriteExactly(gap, limit)) out.push({ kind: "r", at: pos, len: gap });
    }
    const dur = unit.length === 1 ? last.dur : sub(end, start);
    if (!canWriteExactly(dur, limit)) out.push({ kind: "n", at: start, len: dur });
    if (cmp(end, pos) > 0) pos = end;
  }
  return out;
}

/** 곡 트랙의 음 목록 → 자리. 곡은 바뀌지 않는 객체라 편집마다 안 바뀐 트랙까지 다시 셈하지 않는다 */
const trackSpots = new WeakMap<readonly Piece[], { readonly limit: LengthLimit; readonly spots: readonly UnwritableSpot[] }>();
/** unwritableSpots와 같고, 같은 음 목록(곡 트랙의 notes)이면 앞 결과를 쓴다. 뒤에 고칠 배열에는 쓰지 않는다 */
export function trackUnwritableSpots(notes: readonly Piece[], limit: LengthLimit): readonly UnwritableSpot[] {
  const hit = trackSpots.get(notes);
  if (hit && hit.limit === limit) return hit.spots;
  const spots = unwritableSpots(notes, limit);
  trackSpots.set(notes, { limit, spots });
  return spots;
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
    if (usesTicks(limit)) {
      // 틱 셈 게임은 게임 모양(가장 가까운 틱)으로 옮긴 음을 본다: 가장 짧은 길이보다 짧은 음·틈만 걸린다
      const exact = shapedSpots(track.notes, limit).filter((s) => !inside || (cmp(s.at, inside.to) < 0 && cmp(add(s.at, s.len), inside.from) > 0));
      return exact.length > 0 ? [{ trackId, spots: exact }] : [];
    }
    const joined = unwritableSpots(track.notes, limit);
    const spots = inside
      ? joined.filter((s) => cmp(s.at, inside.to) < 0 && cmp(add(s.at, s.len), inside.from) > 0)
      : joined.length > 0 ? joined : unwritableSpots(track.notes.map(({ start, dur }) => ({ start, dur })), limit);
    return spots.length > 0 ? [{ trackId, spots }] : [];
  });
}

/** 이 트랙에서 곡의 길이 셈으로 정확히 쓸 수 없는 음 (길이나 앞 쉼표를 쓸 수 없음). 판정은 unwritableSpots 하나다 */
export function unwritableNotes(track: Track, limit: LengthLimit): Note[] {
  const spots = trackUnwritableSpots(track.notes, limit);
  if (spots.length === 0) return [];
  const at = new Set(spots.map((s) => ratKey(s.kind === "n" ? s.at : add(s.at, s.len))));
  return [...track.notes].sort((a, b) => cmp(a.start, b.start)).filter((n) => at.has(ratKey(n.start)));
}

const ratKey = (r: Rat) => `${r.n}/${r.d}`;
