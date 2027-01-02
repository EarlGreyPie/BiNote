import {
  bpmAt,
  add,
  cmp,
  eq,
  gameAt,
  isCleanTrack,
  memoText,
  meterAt,
  normalizeTempo,
  songProfile,
  ZERO,
  type EditGuard,
  type EditPromise,
  type Note,
  type Rat,
  type Song,
  type Track,
} from "@mmlce/core";
import { insertTime } from "./edit.js";
import { scoreEnd, trackEnd } from "./score-end.js";

/**
 * 명령의 약속 검사 (Command.promise). 이어 붙이기 계산 코드는 부르지 않고 앞뒤 곡만 견준다.
 * 끼워 넣기는 마디 넣기(insertTime)를 그대로 돌린 기준 곡과 견준다: 마디 넣기는 따로 시험한 명령이고,
 * 그 규칙을 여기 다시 적으면 둘이 어긋날 때마다 바른 결과를 거절하거나 틀린 결과를 놓친다.
 * 앱의 편집 검사(History guard)와 이어 붙이기 계산이 부른다
 */

/** 약속을 어긴 곳 */
export type PromiseBreak =
  /** 구간 밖 소리가 옮긴 앞 곡과 다르다 */
  | "sound"
  /** 고른 트랙이 아닌 트랙의 음이 바뀌었다 */
  | "notes"
  /** 트랙이 옮긴 자리보다 짧아졌거나 사라졌다 */
  | "track-end"
  /** 악보 길이가 줄었다 */
  | "score-end"
  /** 구간 밖 템포·박자·조표 값이 다르다 */
  | "maps"
  /** 앞 곡 마커가 옮긴 자리에 없거나 범위 메모 끝이 시작보다 앞이다 */
  | "memos"
  /** 음 id가 겹치거나 바뀐 트랙에 겹친 음·길이 0인 음이 생겼다 */
  | "notes-shape";

const end = (n: Note) => add(n.start, n.dur);

/** 앞 곡 음 시작을 뒤 곡 자리로 (받는 트랙의 소리 조각용. 끼워 넣은 자리와 같으면 민다) */
function moverOf(p: EditPromise): (r: Rat) => Rat {
  const g = p.gap;
  if (!g || g.length.n <= 0) return (r) => r;
  return (r) => (cmp(r, g.at) >= 0 ? add(r, g.length) : r);
}

interface Piece {
  readonly pitch: number;
  readonly vol: number;
  readonly a: Rat;
  readonly b: Rat;
}

/** 소리 조각을 높이·볼륨별로 모으고 바로 붙은 조각을 하나로 잇는다 */
function normalizePieces(pieces: readonly Piece[]): string[] {
  const sorted = [...pieces].sort((x, y) => x.pitch - y.pitch || x.vol - y.vol || cmp(x.a, y.a) || cmp(x.b, y.b));
  const out: Piece[] = [];
  for (const p of sorted) {
    const last = out[out.length - 1];
    if (last && last.pitch === p.pitch && last.vol === p.vol && cmp(p.a, last.b) <= 0) {
      if (cmp(p.b, last.b) > 0) out[out.length - 1] = { ...last, b: p.b };
    } else out.push(p);
  }
  return out.map((p) => `${p.pitch}:${p.vol}:${p.a.n}/${p.a.d}-${p.b.n}/${p.b.d}`);
}

/** [a, b)에서 [from, to)를 뺀 조각들 */
function outside(a: Rat, b: Rat, from: Rat, to: Rat): [Rat, Rat][] {
  const out: [Rat, Rat][] = [];
  if (cmp(a, from) < 0) out.push([a, cmp(b, from) < 0 ? b : from]);
  if (cmp(b, to) > 0) out.push([cmp(a, to) > 0 ? a : to, b]);
  return out.filter(([x, y]) => cmp(y, x) > 0);
}

/** 음이 새로 소리 나는 자리 (같은 높이로 &로 이어 받은 음은 빼고) */
function onsets(notes: readonly Note[], start: (n: Note) => Rat): Rat[] {
  const sorted = [...notes].sort((x, y) => cmp(x.start, y.start));
  return sorted
    .filter((n, k) => {
      const prev = k > 0 ? sorted[k - 1]! : undefined;
      return !(prev && prev.tie === "next" && prev.pitch === n.pitch && eq(end(prev), n.start));
    })
    .map(start);
}

const ratKey = (r: Rat) => `${r.n}/${r.d}`;

/** 같은 높이로 &로 이은 음은 사슬 첫 음의 볼륨으로 울린다 (소리 일정과 같다). 음마다 실제로 울리는 볼륨으로 바꾼다 */
function soundingVol(notes: readonly Note[]): Note[] {
  const sorted = [...notes].sort((x, y) => cmp(x.start, y.start));
  const out: Note[] = [];
  for (const n of sorted) {
    const prev = out[out.length - 1];
    out.push(prev && prev.tie === "next" && prev.pitch === n.pitch && eq(end(prev), n.start) ? { ...n, vol: prev.vol } : n);
  }
  return out;
}

/** 앞 곡 트랙의 소리를 옮긴 자리로 (끼워 넣은 자리에 걸친 음은 둘로 나눈다) */
function movedPieces(notes: readonly Note[], p: EditPromise): Piece[] {
  const g = p.gap;
  return notes.flatMap((n): Piece[] => {
    const a = n.start;
    const b = end(n);
    if (!g || cmp(b, g.at) <= 0) return [{ pitch: n.pitch, vol: n.vol, a, b }];
    if (cmp(a, g.at) >= 0) return [{ pitch: n.pitch, vol: n.vol, a: add(a, g.length), b: add(b, g.length) }];
    return [
      { pitch: n.pitch, vol: n.vol, a, b: g.at },
      { pitch: n.pitch, vol: n.vol, a: add(g.at, g.length), b: add(b, g.length) },
    ];
  });
}

/**
 * 기준 곡: 앞 곡에 약속한 끼워 넣기(마디 넣기, insertTime)를 그대로 돌린 곡. 끼워 넣기가 없으면 앞 곡이다.
 * 구간 밖 템포·박자·조표·마커, 받지 않는 트랙의 음과 끝은 이 곡과 같아야 한다.
 * 마디 넣기 규칙(무엇을 밀고 무엇을 두며 &를 언제 푸는지)을 검사기가 따로 옮겨 적지 않으려고 마디 넣기 코드를 그대로 쓴다
 */
function referenceOf(before: Song, p: EditPromise): Song {
  const g = p.gap;
  return g && g.length.n > 0 ? insertTime(g.at, g.length).apply(before) : before;
}

const noteKey = (n: Note) => `${n.id}|${n.pitch}|${n.vol}|${ratKey(n.start)}|${ratKey(n.dur)}|${n.tie}`;
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((k, i) => k === b[i]);

function soundBreak(before: Song, ref: Song, after: Song, p: EditPromise, pos: (r: Rat) => Rat): PromiseBreak | undefined {
  const s = p.sound;
  // 소리 약속이 없으면 음은 자유롭게 바뀐다 (짧게 끊기 등: 끝·지도·마커만 지킨다)
  if (!s) return undefined;
  const targets = new Set(s.tracks);
  for (const old of ref.tracks) {
    const now = after.tracks.find((t) => t.id === old.id);
    if (!now) return "notes";
    if (targets.has(old.id)) continue;
    // 받지 않는 트랙: 음 목록이 기준 곡과 꼭 같다 (& 포함)
    if (!sameList(old.notes.map(noteKey).sort(), now.notes.map(noteKey).sort())) return "notes";
  }
  const clip = (pieces: readonly Piece[]) => normalizePieces(pieces.flatMap((x) => outside(x.a, x.b, s.from, s.to).map(([a, b]) => ({ ...x, a, b }))));
  // 구간 밖 시작 자리 (구간 끝 자리는 보지 않는다: 구간에 걸친 음의 뒤 조각이 그 자리에서 새로 난다)
  const out = (r: Rat) => cmp(r, s.from) < 0 || cmp(r, s.to) > 0;
  for (const old of before.tracks) {
    if (!targets.has(old.id)) continue;
    const now = after.tracks.find((t) => t.id === old.id)!;
    // 받는 트랙은 끼워 넣은 자리에 걸친 음을 둘로 나눈다 (마디 넣기와 다른 이어 붙이기 규칙). 소리 조각으로 견준다
    const was = clip(movedPieces(soundingVol(old.notes), p));
    const is = clip(soundingVol(now.notes).map((n) => ({ pitch: n.pitch, vol: n.vol, a: n.start, b: end(n) })));
    if (!sameList(was, is)) return "sound";
    const wasOn = onsets(old.notes, (n) => pos(n.start)).filter(out).map(ratKey).sort();
    const isOn = onsets(now.notes, (n) => n.start).filter(out).map(ratKey).sort();
    if (!sameList(wasOn, isOn)) return "sound";
  }
  return undefined;
}

/**
 * 트랙 끝은 기준 곡의 트랙 끝보다 짧아지지 않는다. 받는 트랙은 끼워 넣은 자리에 걸친 음을 둘로 나누므로
 * 그 뒤 조각의 끝(+L)까지도 지킨다. 악보 길이도 같다
 */
function endBreak(before: Song, ref: Song, after: Song, p: EditPromise): PromiseBreak | undefined {
  const lengths = songProfile(ref).length;
  const is = songProfile(after).length;
  const g = p.gap;
  const targets = new Set(p.sound?.tracks ?? []);
  const want = new Map<string, Rat>();
  for (const old of ref.tracks) {
    const now = after.tracks.find((t) => t.id === old.id);
    if (!now) return "track-end";
    let e = trackEnd(old, lengths);
    if (g && g.length.n > 0 && targets.has(old.id)) {
      const was = before.tracks.find((t) => t.id === old.id)!;
      // 받는 트랙의 넣은 구간 안은 조각이 채운다 (조각 검사가 본다). 기준 곡 끝이 넣은 구간 안에서 끝나면
      // (마디 넣기가 넣는 자리에서 끝난 트랙에 빈 쉼표를 채운 끝) 앞 곡 끝만 지킨다
      const was0 = trackEnd(was, songProfile(before).length);
      if (cmp(e, add(g.at, g.length)) <= 0 && cmp(was0, e) < 0) e = was0;
      for (const n of was.notes) {
        if (cmp(n.start, g.at) >= 0 || cmp(end(n), g.at) <= 0) continue;
        const tail = gameAt(add(end(n), g.length), lengths);
        if (cmp(tail, e) > 0) e = tail;
      }
    }
    want.set(old.id, e);
    // 게임이 바뀐 곡은 양쪽을 두 게임의 셈으로 옮겨 견준다 (정확한 분수 끝과 그 끝의 틱 자리는 같은 끝이다)
    if (cmp(gameAt(trackEnd(now, is), lengths), gameAt(e, is)) < 0) return "track-end";
  }
  for (const player of ref.players) {
    let wantEnd: Rat = ZERO;
    // 다른 악보로 옮겨 간 트랙은 새 악보에서 끝을 지킨다 (위에서 트랙마다 보았다)
    const stays = (id: string) => after.tracks.find((t) => t.id === id)!.playerId === player.id;
    for (const t of ref.tracks) if (t.playerId === player.id && stays(t.id) && cmp(want.get(t.id)!, wantEnd) > 0) wantEnd = want.get(t.id)!;
    if (cmp(gameAt(scoreEnd(after.tracks.filter((t) => t.playerId === player.id), undefined, is), lengths), gameAt(wantEnd, is)) < 0) return "score-end";
  }
  return undefined;
}

/** 지도의 값 (at 자리나 그 앞 마지막 값) */
function lastAt<T extends { readonly at: Rat }>(events: readonly T[], at: Rat): T | undefined {
  let found: T | undefined;
  for (const e of events) if (cmp(e.at, at) <= 0) found = e;
  return found;
}

/** 템포·박자·조표: 가져온 구간(maps) 밖은 기준 곡과 같은 자리에서 같은 값이다 */
function mapsBreak(ref: Song, after: Song, p: EditPromise): PromiseBreak | undefined {
  // 곡 끝 뒤 값은 소리에 상관없다 (끝 쉼표까지 본다)
  const limit = scoreEnd(ref.tracks, undefined, songProfile(ref).length);
  const w = p.maps;
  const tempoOf = (s: Song) => {
    const map = normalizeTempo(s.tempo);
    return (at: Rat) => String(bpmAt(map, at));
  };
  const keyOf = (s: Song) => {
    const keys = [...(s.keys ?? [])].sort((a, b) => cmp(a.at, b.at));
    return (at: Rat) => String(lastAt(keys, at)?.fifths ?? 0);
  };
  const points = new Map<string, Rat>([["0/1", ZERO]]);
  const put = (r: Rat) => points.set(ratKey(r), r);
  for (const s of [ref, after]) for (const e of [...s.tempo, ...s.timeSig, ...(s.keys ?? [])]) put(e.at);
  if (w) put(w.to);
  const inWindow = (r: Rat) => !!w && cmp(r, w.from) >= 0 && cmp(r, w.to) < 0;
  const tempoA = tempoOf(after);
  const tempoB = tempoOf(ref);
  const keyA = keyOf(after);
  const keyB = keyOf(ref);
  for (const at of points.values()) {
    if (cmp(at, limit) >= 0 || inWindow(at)) continue;
    if (tempoA(at) !== tempoB(at) || keyA(at) !== keyB(at)) return "maps";
    // 박자는 값과 함께 그 박자가 시작한 자리(마디선을 세는 기준)도 같아야 한다
    const m = meterAt(after.timeSig, at);
    const o = meterAt(ref.timeSig, at);
    if (m.beats !== o.beats || m.unit !== o.unit) return "maps";
    // 가져온 구간 안에서 시작한 박자가 구간 뒤까지 이어지면(뒤에 되돌림이 없음) 시작 자리는 견주지 않는다
    if (!eq(m.at, o.at) && !(w && cmp(m.at, w.from) >= 0 && cmp(m.at, w.to) <= 0)) return "maps";
  }
  return undefined;
}

/**
 * 마커: 기준 곡의 마커는 그대로 있고, 새 마커는 id가 겹치지 않고 범위 메모 끝이 시작보다 뒤다.
 * 주석에서 온 트랙 메모는 자리가 글 속 주석 자리를 따르고(기록의 다듬기), 트랙이 지워지면 곡 메모가 되므로
 * 자리와 트랙은 보지 않고 메모 글만 본다
 */
function memoBreak(ref: Song, after: Song): PromiseBreak | undefined {
  const ids = new Set<string>();
  for (const m of after.markers) {
    if (ids.has(m.id)) return "memos";
    ids.add(m.id);
    if (m.end && cmp(m.end, m.at) <= 0) return "memos";
  }
  for (const m of ref.markers) {
    const now = after.markers.find((x) => x.id === m.id);
    if (!now) return "memos";
    if (m.kind === "memo" && m.trackId !== undefined) {
      if (now.kind !== "memo" || memoText(now) !== memoText(m) || !!now.done !== !!m.done) return "memos";
      continue;
    }
    if (now.label !== m.label || !eq(now.at, m.at)) return "memos";
    if ((m.end === undefined) !== (now.end === undefined)) return "memos";
    if (m.end && now.end && !eq(now.end, m.end)) return "memos";
  }
  return undefined;
}

function duplicateIds(tracks: readonly Track[]): Set<string> {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const t of tracks) for (const n of t.notes) (seen.has(n.id) ? dup : seen).add(n.id);
  return dup;
}

function shapeBreak(before: Song, after: Song): PromiseBreak | undefined {
  const was = duplicateIds(before.tracks);
  for (const id of duplicateIds(after.tracks)) if (!was.has(id)) return "notes-shape";
  for (const t of after.tracks) {
    const old = before.tracks.find((x) => x.id === t.id);
    if (old && old.notes === t.notes) continue;
    if (t.notes.some((n) => n.dur.n <= 0)) return "notes-shape";
    // 앞 곡에서 이미 겹친 음이 있던 트랙은 보지 않는다 (이 명령이 만든 것이 아니다)
    if ((!old || isCleanTrack(old.notes)) && !isCleanTrack(t.notes)) return "notes-shape";
  }
  return undefined;
}

/** 약속을 어긴 첫 곳. 지켰으면 undefined */
export function promiseBreak(before: Song, after: Song, promise: EditPromise): PromiseBreak | undefined {
  const shape = shapeBreak(before, after);
  if (shape) return shape;
  const ref = referenceOf(before, promise);
  return soundBreak(before, ref, after, promise, moverOf(promise)) ?? endBreak(before, ref, after, promise) ?? mapsBreak(ref, after, promise) ?? memoBreak(ref, after);
}

/** 약속을 지켰는지 */
export function keepsPromise(before: Song, after: Song, promise: EditPromise): boolean {
  return promiseBreak(before, after, promise) === undefined;
}

/** 편집 검사: 약속이 있는 명령은 약속을 지켰을 때만 받는다 (약속이 없으면 통과) */
export const promiseGuard: EditGuard = (before, after, command) => !command.promise || keepsPromise(command.promiseBase?.(before) ?? before, after, command.promise);
