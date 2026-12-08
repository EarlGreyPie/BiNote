import { add, cmp, sub, usesTicks, ZERO, type LengthLimit, type Note, type Rat, type Song } from "@mmlce/core";
import { canWriteExactly, mmlPitchRange } from "@mmlce/mml";

type Notes = readonly Pick<Note, "start" | "dur">[];

/** 게임 음길이로 정확히 쓸 수 없는 조각 하나: 음(n) 길이나 음 사이 쉼표(r). at은 그 조각이 시작하는 곡 위치 */
export interface UnwritableSpot {
  readonly kind: "n" | "r";
  readonly at: Rat;
  readonly len: Rat;
}

/** 조각을 길이별로 세는 열쇠 ("n:1/70", "r:1/70") */
const spotKey = (s: UnwritableSpot) => `${s.kind}:${s.len.n}/${s.len.d}`;

/**
 * 트랙 음 목록에서 게임 음길이(1~64, 점 포함, &로 잇기)로 정확히 쓸 수 없는 조각: 음 길이와 음 사이 쉼표 (시작 순).
 * 출력기는 이런 길이의 남는 조각을 버리므로(음이 빠지거나 뒤 음이 당겨짐) 편집으로 새로 만들면 안 된다
 */
export function unwritableSpots(notes: Notes, limit: LengthLimit): UnwritableSpot[] {
  // 틱 셈 게임(PC)은 어느 자리든 가장 가까운 틱으로 쓴다 (gameView). 그때 생기는 짧은 음·틈은 막지 않고 곡 검사가 알린다
  if (usesTicks(limit)) return [];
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

/** 쓸 수 없는 길이 목록 ("n:1/70", "r:1/70"). unwritableSpots를 길이 열쇠로 */
export function unwritableLengths(notes: Notes, limit: LengthLimit): string[] {
  return unwritableSpots(notes, limit).map(spotKey);
}

export function unwritableCount(notes: Notes, limit: LengthLimit): number {
  return unwritableSpots(notes, limit).length;
}

/** 편집이 새로 만든 쓸 수 없는 조각: 그 트랙과 첫 조각, 새로 생긴 조각 수 */
export interface NewUnwritable {
  readonly trackId: string;
  readonly spot: UnwritableSpot;
  readonly count: number;
}

/**
 * 곡을 바꾼 결과(after)가 편집 전(before)에 없던 쓸 수 없는 길이를 만든 트랙과 그 자리. 없으면 undefined.
 * 곡 전체의 쓸 수 없는 길이를 길이별로 세어 늘어난 길이가 있으면 그 길이를 가진 트랙(바뀐 트랙 먼저)을 고른다.
 * 길이별로 세므로 개수가 같아도 다른 길이로 바뀌면 잡고, 원래 있던 조각을 다른 트랙으로 옮기거나(합치기·나누기)
 * 앞뒤로 밀기만 하면(마디 넣기) 막지 않는다.
 * 자리(spot)는 그 트랙에서 늘어난 길이의 조각 가운데 편집 전 같은 트랙 같은 자리에 없던 첫 조각 (없으면 그 길이의 첫 조각).
 * 경고에 "어디서" 생기는지 보이려고 쓴다
 */
export function newUnwritable(before: Song, after: Song, limit: LengthLimit): NewUnwritable | undefined {
  const cache = new Map<Notes, UnwritableSpot[]>();
  const of = (notes: Notes) => {
    let v = cache.get(notes);
    if (!v) cache.set(notes, (v = unwritableSpots(notes, limit)));
    return v;
  };
  const count = new Map<string, number>();
  for (const tr of before.tracks) for (const s of of(tr.notes)) count.set(spotKey(s), (count.get(spotKey(s)) ?? 0) + 1);
  const added = new Map<string, number>();
  for (const tr of after.tracks) {
    for (const s of of(tr.notes)) {
      const k = spotKey(s);
      const left = (count.get(k) ?? 0) - 1;
      count.set(k, left);
      if (left < 0) added.set(k, (added.get(k) ?? 0) + 1);
    }
  }
  if (added.size === 0) return undefined;
  const old = new Map(before.tracks.map((tr) => [tr.id, tr.notes]));
  const changed = after.tracks.filter((tr) => old.get(tr.id) !== tr.notes);
  const rest = after.tracks.filter((tr) => old.get(tr.id) === tr.notes);
  const track = [...changed, ...rest].find((tr) => of(tr.notes).some((s) => added.has(spotKey(s))));
  if (!track) return undefined;
  const candidates = of(track.notes).filter((s) => added.has(spotKey(s)));
  const was = new Set(of(old.get(track.id) ?? []).map((s) => `${spotKey(s)}@${s.at.n}/${s.at.d}`));
  const spot = candidates.find((s) => !was.has(`${spotKey(s)}@${s.at.n}/${s.at.d}`)) ?? candidates[0]!;
  let total = 0;
  for (const n of added.values()) total += n;
  return { trackId: track.id, spot, count: total };
}

/** newUnwritable의 트랙만 */
export function newUnwritableTrack(before: Song, after: Song, limit: LengthLimit): string | undefined {
  return newUnwritable(before, after, limit)?.trackId;
}

/** MML로 쓸 수 있는 음 높이 [가장 낮은, 가장 높은] (o{min}c부터, MIDI 127까지) */
export function writablePitchRange(octave: { readonly min: number; readonly max: number }): [number, number] {
  return [(octave.min + 1) * 12, Math.min(127, (octave.max + 1) * 12 + 11)];
}

/**
 * 곡을 바꾼 결과(after)가 쓸 수 있는 음 높이 밖의 음을 새로 만든 트랙. 없으면 undefined.
 * 저장한 파일을 다시 열면 그런 음은 빠지고, MML로는 잘못된 옥타브(o-1 등)로 써지므로 편집으로 새로 만들면 안 된다.
 * 음마다 본다: 원래 곡에 같은 음(id와 높이, 또는 높이·시작·길이)이 이미 범위 밖으로 있었으면 막지 않는다
 * (다른 트랙으로 옮기기처럼 원래 있던 음을 그대로 옮기는 편집은 된다). 원래 음 하나는 한 번만 쓴다:
 * 범위 밖 음을 복제해 하나가 둘이 되면 새로 만든 것이다
 */
export function newOutOfRangeTrack(before: Song, after: Song, octave: { readonly min: number; readonly max: number }): string | undefined {
  const [low, high] = writablePitchRange(octave);
  const outside = (n: Note) => n.pitch < low || n.pitch > high;
  const shape = (n: Note) => `${n.pitch}|${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}`;
  const idKey = (n: Note) => `${n.id}|${n.pitch}`;
  // 원래 범위 밖 음 (하나씩 쓰면 used)
  const was = before.tracks.flatMap((tr) => tr.notes.filter(outside)).map((n) => ({ id: idKey(n), shape: shape(n), used: false }));
  if (!after.tracks.some((tr) => tr.notes.some(outside))) return undefined;
  const old = new Map(before.tracks.map((tr) => [tr.id, tr.notes]));
  // 그대로인 트랙의 음이 먼저 제 몫을 쓰고, 바뀐 트랙의 음이 남은 몫을 쓴다
  const order = [...after.tracks.filter((tr) => old.get(tr.id) === tr.notes), ...after.tracks.filter((tr) => old.get(tr.id) !== tr.notes)];
  const notes = order.flatMap((tr) => tr.notes.filter(outside).map((n) => ({ tr, n, ok: false })));
  // id가 같은 음을 먼저 맞추고, 남은 음은 높이·시작·길이로 맞춘다
  const take = (want: (w: (typeof was)[number], n: Note) => boolean) => {
    for (const x of notes) {
      if (x.ok) continue;
      const w = was.find((w) => !w.used && want(w, x.n));
      if (w) {
        w.used = true;
        x.ok = true;
      }
    }
  };
  take((w, n) => w.id === idKey(n));
  take((w, n) => w.shape === shape(n));
  const bad = notes.find((x) => !x.ok && old.get(x.tr.id) !== x.tr.notes) ?? notes.find((x) => !x.ok);
  return bad?.tr.id;
}

/**
 * 편집으로 출력기가 새로 다시 쓰게 된, 출력기가 제 높이로 쓸 수 없는 음(o0c-보다 낮거나 o9b+보다 높은 음)이 있는 트랙 id 목록.
 * 출력기는 그런 음을 옥타브째 옮겨 쓰므로(pitch-unwritable), 원문 그대로 나가던 음이 편집 한 번으로 말없이 바뀌지 않게 알린다.
 * 바뀐 트랙만 본다: 원문(mml)이 있다가 없어진 트랙은 그런 음이 하나라도 있으면 넣는다.
 * 이미 원문 없이 다시 쓰던 트랙은 편집 전에도 다시 쓰던 범위 밖 음(id와 높이, 또는 높이·시작·길이가 같은 음)이면 넣지 않는다
 * (같은 트랙을 고칠 때마다 다시 알리지 않게). 다른 트랙의 원문에서 옮겨 온 음(합치기 등)만 새로 친다
 */
export function newlyReprintedOutOfRange(before: Song, after: Song, octave: { readonly min: number; readonly max: number }): string[] {
  const { low, high } = mmlPitchRange(octave);
  const outside = (n: Note) => n.pitch < low || n.pitch > high;
  const old = new Map(before.tracks.map((tr) => [tr.id, tr]));
  // 원문 없이 출력기로 나가고, 편집 전과 달라진 트랙만 (그대로인 트랙은 볼 것이 없다)
  const changed = after.tracks.filter((tr) => {
    if (tr.mml) return false;
    const was = old.get(tr.id);
    return !was || was.mml !== undefined || was.notes !== tr.notes;
  });
  if (changed.length === 0) return [];
  const idKey = (n: Note) => `id|${n.id}|${n.pitch}`;
  const shape = (n: Note) => `at|${n.pitch}|${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}`;
  // 편집 전에도 출력기가 옮겨 쓰던 음 (필요할 때만 센다)
  let printed: Set<string> | undefined;
  const wasPrinted = (n: Note) => {
    printed ??= new Set(before.tracks.filter((tr) => !tr.mml).flatMap((tr) => tr.notes.filter(outside).flatMap((m) => [idKey(m), shape(m)])));
    return printed.has(idKey(n)) || printed.has(shape(n));
  };
  return changed
    .filter((tr) => {
      const lost = old.get(tr.id)?.mml !== undefined;
      return tr.notes.some((n) => outside(n) && (lost || !wasPrinted(n)));
    })
    .map((tr) => tr.id);
}
