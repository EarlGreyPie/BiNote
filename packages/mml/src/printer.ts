import { add, cmp, DEFAULT_PROFILE, eq, rat, gameLengths, gameNotes, gameTempo, lengthLimitKey, sub, ZERO, type GameProfile, type LengthLimit, type Rat, type TempoEvent } from "@mmlce/core";
import type { Diagnostic } from "./parser.js";
import { sustains, dropDanglingTies } from "./compare.js";

/** 출력에 필요한 음 정보. 모델의 Note와 파서의 ParsedNote 둘 다 넘길 수 있다. */
export interface PrintableNote {
  readonly start: Rat;
  readonly dur: Rat;
  readonly pitch: number;
  readonly vol: number;
  readonly tie: "none" | "next";
}

export interface PrintOptions {
  /** 이 채널에 써 넣을 템포. 곡 템포를 어느 채널에 둘지는 호출한 쪽이 정한다 */
  readonly tempo?: readonly TempoEvent[];
  readonly octave?: number;
  /** 글이 시작할 때 이미 걸려 있는 v (앞 글에 이어 쓸 때). 없으면 첫 음에 v를 늘 적는다: v 없는 글의 크기는 게임마다 다르다 (모바일은 v15, 2027-01-01 실측) */
  readonly volume?: number;
  /** 곡의 게임 프로필. lengths·octaves를 따로 주지 않으면 이 프로필 값을 쓴다. 둘 다 없으면 DEFAULT_PROFILE */
  readonly profile?: GameProfile | undefined;
  /** 한 토막으로 쓸 수 있는 음길이 한도 (GameProfile.length). 없으면 profile의 값 */
  readonly lengths?: LengthLimit;
  /** o 명령으로 쓸 수 있는 옥타브 (GameProfile.octave). 없으면 profile의 값 */
  readonly octaves?: GameProfile["octave"];
  /**
   * 길이 한도로 정확히 쓸 수 없어 남는 조각을 어떻게 할지. 기본은 한도 밖 숫자로라도 적는다(1/128 → c128): 다시 읽으면 음이 그대로다.
   * 게임이 못 읽는 글이 되므로 내보내는 쪽이 막는다 (blockedTracks). "drop"은 버린다:
   * 악보책을 나누며 자르는 자리에서만 생기는 조각처럼, 조금 짧아져도 게임이 읽는 글이어야 할 때만 쓴다
   */
  readonly leftover?: "write" | "drop";
}

/** 출력에 쓸 음길이 한도 (lengths → profile → DEFAULT_PROFILE) */
export function printLengths(options: Pick<PrintOptions, "profile" | "lengths">): LengthLimit {
  return options.lengths ?? (options.profile ?? DEFAULT_PROFILE).length;
}

/** 출력에 쓸 옥타브 범위 (octaves → profile → DEFAULT_PROFILE) */
export function printOctaves(options: Pick<PrintOptions, "profile" | "octaves">): GameProfile["octave"] {
  return options.octaves ?? (options.profile ?? DEFAULT_PROFILE).octave;
}

export interface PrintResult {
  readonly text: string;
  readonly diagnostics: Diagnostic[];
}

interface Piece {
  readonly length: number;
  readonly dots: number;
  readonly value: Rat;
}

const NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"] as const;

/**
 * MML로 쓸 수 있는 음 높이 [low, high] (MIDI 번호). 가장 낮은 옥타브의 c-부터 가장 높은 옥타브의 b+까지다
 * (o0~o9면 o0c- = 11부터 o9b+ = 132까지). 밖의 음은 o-1처럼 다시 읽을 수 없는 옥타브가 있어야 쓸 수 있다
 */
export function mmlPitchRange(octaves: GameProfile["octave"] = DEFAULT_PROFILE.octave): { readonly low: number; readonly high: number } {
  return { low: (octaves.min + 1) * 12 - 1, high: (octaves.max + 1) * 12 + 12 };
}

/** 쓸 수 있는 높이로 옥타브째 옮긴 음 (게임도 범위 밖 음은 옥타브째 접어 낸다). 이미 안이면 그대로 */
function intoWritable(pitch: number, range: { readonly low: number; readonly high: number }): number {
  if (pitch < range.low) return pitch + 12 * Math.ceil((range.low - pitch) / 12);
  if (pitch > range.high) return pitch - 12 * Math.ceil((pitch - range.high) / 12);
  return pitch;
}

/**
 * 쓸 수 없는 높이의 음만 쓸 수 있는 높이로 옮긴 목록 (출력기가 쓴 글을 다시 읽으면 나오는 높이). 모두 쓸 수 있으면 받은 목록 그대로.
 * `o0c<`처럼 원문으로만 적을 수 있는 낮은 음이 든 트랙을 출력기로 다시 쓸 때, 다시 읽은 음과 견주는 쪽에 쓴다
 */
export function writablePitches<T extends { readonly pitch: number }>(notes: readonly T[], octaves: GameProfile["octave"]): readonly T[] {
  const range = mmlPitchRange(octaves);
  if (notes.every((n) => n.pitch >= range.low && n.pitch <= range.high)) return notes;
  return notes.map((n) => ({ ...n, pitch: intoWritable(n.pitch, range) }));
}

/** 옥타브 범위 안에서 이 음을 쓰는 옥타브와 이름. 범위 끝 음(o0c-, o9b+)은 c-·b+로 쓴다 */
function spell(pitch: number, octaves: GameProfile["octave"]): { readonly octave: number; readonly name: string } {
  const octave = Math.floor(pitch / 12) - 1;
  if (octave < octaves.min) return { octave: octaves.min, name: "c-" };
  if (octave > octaves.max) return { octave: octaves.max, name: "b+" };
  return { octave, name: NAMES[((pitch % 12) + 12) % 12]! };
}

const tableCache = new Map<string, Piece[]>();

/**
 * 게임이 받는 한 토막 길이 표 (gameLengths). 긴 것부터, 같은 값이면 짧게 쓰이는 표기(점 없는 쪽)부터.
 * 틱 모형에서는 여러 숫자가 같은 값이 될 수 있어 (온음표 384틱이면 l23·l24 = 16틱) 점 수가 같으면
 * 글자가 짧은 쪽, 그다음 틱이 나머지 없이 나뉘는 쪽(l24)을 먼저 둔다. 정확한 분수 모형에서는 점 수가 같은 두 표기가
 * 같은 값일 수 없어 뒤의 두 기준은 순서를 바꾸지 않는다
 */
export function pieceTable(limit: LengthLimit): Piece[] {
  const key = lengthLimitKey(limit);
  const cached = tableCache.get(key);
  if (cached) return cached;
  const perWhole = limit.ticks?.perWhole;
  const uneven = (p: Piece) => (perWhole !== undefined && perWhole % p.length !== 0 ? 1 : 0);
  const built = [...gameLengths(limit)].sort(
    (a, b) => cmp(b.value, a.value) || a.dots - b.dots || String(a.length).length - String(b.length).length || uneven(a) - uneven(b),
  );
  tableCache.set(key, built);
  return built;
}

const splitCache = new WeakMap<readonly Piece[], Map<string, { pieces: Piece[]; rest: Rat }>>();

/**
 * 길이를 쓸 수 있는 토막들로 나눈다. 온음표 단위 정수 부분은 l1로 채우고,
 * 남은 부분은 토막 4개까지 정확히 맞는 조합을 찾는다. 없으면 토막 수를 제한하지 않고 찾는다 (findLong).
 * 그래도 없으면 정확히 쓸 수 없는 길이다: 큰 것부터 채우고 남는 만큼을 rest로 돌려준다
 */
export function splitDuration(dur: Rat, table: readonly Piece[]): { pieces: Piece[]; rest: Rat } {
  let cache = splitCache.get(table);
  if (!cache) splitCache.set(table, (cache = new Map()));
  const key = `${dur.n}/${dur.d}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const result = splitUncached(dur, table);
  cache.set(key, result);
  return result;
}

/** 이 길이의 쉼표를 l 기본값과 상관없이 숫자를 붙여 쓴다 (글 끝에 덧붙일 때. 뒤에 음이 없으므로 쓸 수 없는 나머지는 뺀다) */
export function restText(dur: Rat, limit: LengthLimit): string {
  return splitDuration(dur, pieceTable(limit))
    .pieces.map((p) => `r${p.length}${".".repeat(p.dots)}`)
    .join("");
}

/** 이 길이를 음길이 숫자(점 포함) 토막들로. 정확히 쓸 수 없으면 undefined (&로 이어 쓸 때) */
export function lengthPieces(dur: Rat, limit: LengthLimit): string[] | undefined {
  const split = splitDuration(dur, pieceTable(limit));
  return split.rest.n === 0 && split.pieces.length > 0 ? split.pieces.map((p) => `${p.length}${".".repeat(p.dots)}`) : undefined;
}

/** 이 값을 숫자 하나로 쓸 때 출력기가 고르는 표기 (같은 값을 내는 표기가 여럿이면 pieceTable 순서에서 앞의 것). 없으면 undefined */
export function preferredPiece(value: Rat, limit: LengthLimit): { readonly length: number; readonly dots: number; readonly value: Rat } | undefined {
  return pieceTable(limit).find((p) => eq(p.value, value));
}

/** 이 길이를 길이 한도 안 숫자(점 포함)의 조합으로 정확히 쓸 수 있는지. 출력기와 같은 나누기로 본다 */
export function canWriteExactly(dur: Rat, limit: LengthLimit): boolean {
  return dur.n === 0 || splitDuration(dur, pieceTable(limit)).rest.n === 0;
}

function splitUncached(dur: Rat, table: readonly Piece[]): { pieces: Piece[]; rest: Rat } {
  // 0이나 음수 길이(겹친 음 사이를 물을 때 등)는 채울 것이 없다
  if (dur.n <= 0) return { pieces: [], rest: dur };
  const single = table.find((p) => eq(p.value, dur));
  if (single) return { pieces: [single], rest: ZERO };

  const whole = table.find((p) => p.length === 1 && p.dots === 0);
  const pieces: Piece[] = [];
  let left = dur;
  while (whole && cmp(left, whole.value) > 0) {
    pieces.push(whole);
    left = sub(left, whole.value);
  }
  if (left.n === 0) return { pieces, rest: ZERO };

  const exact = findExact(left, table);
  if (exact) return { pieces: [...pieces, ...exact], rest: ZERO };

  // 온음표를 먼저 떼어서 못 쓰게 된 길이(129/128 = l1 + 1/128)와 토막이 다섯 이상 드는 길이
  const long = findLong(pieces.length > 0 ? add(left, whole!.value) : left, table);
  if (long?.rest.n === 0) return { pieces: [...pieces.slice(1), ...long.pieces], rest: ZERO };

  for (const p of table) {
    while (cmp(p.value, left) <= 0 && pieces.length < 64) {
      const next = subSafe(left, p.value);
      if (!next) break;
      pieces.push(p);
      left = next;
    }
    if (left.n === 0) break;
  }
  return { pieces, rest: left };
}

// 토막 1~2개로 만들 수 있는 길이 → 그 토막들. 4토막까지는 이 표 두 번 조회로 찾는다.
const pairCache = new WeakMap<readonly Piece[], { map: Map<string, Piece[]>; list: [Rat, Piece[]][] }>();

function pairsOf(table: readonly Piece[]) {
  let pairs = pairCache.get(table);
  if (pairs) return pairs;
  const map = new Map<string, Piece[]>();
  const put = (v: Rat, ps: Piece[]) => {
    const key = `${v.n}/${v.d}`;
    const old = map.get(key);
    if (!old || old.length > ps.length) map.set(key, ps);
  };
  table.forEach((p, i) => {
    put(p.value, [p]);
    for (let j = i; j < table.length; j++) put(add(p.value, table[j]!.value), [p, table[j]!]);
  });
  const list: [Rat, Piece[]][] = [...map.entries()].map(([k, ps]) => {
    const [n, d] = k.split("/").map(Number) as [number, number];
    return [{ n, d }, ps];
  });
  pairs = { map, list };
  pairCache.set(table, pairs);
  return pairs;
}

/** a - b. 분모가 아주 큰 길이라 분수로 적을 수 없으면 undefined (그런 길이는 표에 없다) */
function subSafe(a: Rat, b: Rat): Rat | undefined {
  try {
    return sub(a, b);
  } catch (e) {
    if (e instanceof RangeError) return undefined;
    throw e;
  }
}

function findExact(target: Rat, table: readonly Piece[]): Piece[] | undefined {
  const { map, list } = pairsOf(table);
  const direct = map.get(`${target.n}/${target.d}`);
  if (direct) return direct;
  for (const [value, ps] of list) {
    if (cmp(value, target) >= 0) continue;
    const r = subSafe(target, value);
    const other = r && map.get(`${r.n}/${r.d}`);
    if (other) return [...ps, ...other];
  }
  return undefined;
}

/** findLong이 셈할 칸 수 상한 (분모가 아주 큰 길이에서 오래 걸리지 않게) */
const LONG_CELLS = 20_000;

/**
 * 토막 수를 제한하지 않고 target을 정확히 채우는 가장 적은 토막. 없으면 target 안에서 가장 멀리 가는 토막들과 남는 길이(rest).
 * target의 분모(와 그 두 배) 칸 위에 놓이는 토막만으로 셈한다. 칸이 너무 많으면 undefined
 */
function findLong(target: Rat, table: readonly Piece[]): { pieces: Piece[]; rest: Rat } | undefined {
  let short: { pieces: Piece[]; rest: Rat } | undefined;
  for (const cells of [target.d, target.d * 2]) {
    const goal = target.n * (cells / target.d);
    if (goal > LONG_CELLS) return short;
    const usable = table.filter((p) => cells % p.value.d === 0).map((p) => ({ p, size: p.value.n * (cells / p.value.d) }));
    const count = new Int32Array(goal + 1).fill(-1);
    const via = new Int16Array(goal + 1);
    count[0] = 0;
    for (let at = 1; at <= goal; at++) {
      usable.forEach(({ size }, k) => {
        const before = at >= size ? count[at - size]! : -1;
        if (before >= 0 && (count[at]! < 0 || before + 1 < count[at]!)) {
          count[at] = before + 1;
          via[at] = k;
        }
      });
    }
    let reach = goal;
    while (count[reach]! < 0) reach--;
    if (reach < goal && short) continue;
    const pieces: Piece[] = [];
    for (let at = reach; at > 0; at -= usable[via[at]!]!.size) pieces.push(usable[via[at]!]!.p);
    pieces.sort((a, b) => cmp(b.value, a.value));
    if (reach === goal) return { pieces, rest: ZERO };
    short = { pieces, rest: rat(goal - reach, cells) };
  }
  return short;
}

const fullCache = new WeakMap<readonly Piece[], Map<string, Piece[]>>();

/** 길이를 적는 토막 모두. 한도로 정확히 쓸 수 없으면 남는 조각을 한도 밖 숫자로 적는다 (outsidePieces) */
export function fullPieces(dur: Rat, table: readonly Piece[], limit: LengthLimit): Piece[] {
  const split = splitDuration(dur, table);
  if (split.rest.n === 0) return split.pieces;
  let cache = fullCache.get(table);
  if (!cache) fullCache.set(table, (cache = new Map()));
  const key = `${dur.n}/${dur.d}`;
  let out = cache.get(key);
  if (!out) {
    // 같은 분모 칸 위에서 채우면 나머지의 분모가 커지지 않아 짧고 정확하게 적힌다
    const near = findLong(dur, table);
    const best = near && near.rest.n <= REPEAT ? near : split;
    cache.set(key, (out = [...best.pieces, ...outsidePieces(best.rest, limit)]));
  }
  return out;
}

/** 같은 숫자를 이만큼까지는 되풀이해 적는다 */
const REPEAT = 64;

/**
 * 한도로 못 쓰고 남은 조각(splitDuration의 rest)을 한도 밖 숫자로 정확히 적는 토막들: 1/128 → 128, 3/256 → 128., 2/255 → 255 둘.
 * 음을 잃지 않으려고 화면 글과 파일에 쓴다. 게임은 이런 숫자를 읽지 못하므로 게임에 넣을 글이면 내보내는 쪽이 막는다.
 * 분모가 아주 크면 1/n들의 합으로 줄여 적고, 안전한 정수를 넘으면 거기서 그친다 (음은 남고 길이만 아주 조금 짧다)
 */
export function outsidePieces(rest: Rat, limit: LengthLimit): Piece[] {
  const unit = (length: number): Piece => ({ length, dots: 0, value: { n: 1, d: length } });
  if (rest.n <= 0) return [];
  if (rest.n === 3 && rest.d % 2 === 0 && limit.dots > 0 && !limit.ticks) return [{ length: rest.d / 2, dots: 1, value: rest }];
  if (rest.n <= REPEAT) return Array.from({ length: rest.n }, () => unit(rest.d));
  const out: Piece[] = [];
  let left = rest;
  try {
    while (left.n > 0) {
      const p = unit(Math.ceil(left.d / left.n));
      const next = sub(left, p.value);
      out.push(p);
      left = next;
    }
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    if (out.length === 0) out.push(unit(Math.ceil(left.d / left.n)));
  }
  return out;
}

/** 구간을 템포에서 끊은 조각 하나. 이 조각을 쓰기 전에 upto까지(그 자리 포함) 걸린 템포를 적는다 */
export interface TempoSegment {
  readonly dur: Rat;
  readonly upto: Rat;
}

/**
 * [from, to) 구간을 그 안에 걸린 템포 자리에서 끊은 조각들 (tempo는 자리 순, index부터 아직 쓰지 않은 것).
 * 구간은 정확히 쓸 수 있는데 템포에서 끊은 조각은 쓸 수 없으면 앞뒤를 모두 쓸 수 있는 가장 가까운 자리에서 끊는다
 * (nearCut, 그런 자리가 없으면 구간 끝): 템포가 조금 밀리는 것이 음이 줄거나 게임이 못 읽는 길이로 쪼개지는 것보다 낫다.
 * 구간 자체를 정확히 쓸 수 없으면 한쪽만이라도 쓸 수 있는 자리에서 끊는다 (못 쓰는 조각이 늘지 않게)
 */
export function tempoSegments(from: Rat, to: Rat, tempo: readonly TempoEvent[], index: number, limit: LengthLimit): TempoSegment[] {
  const out: TempoSegment[] = [];
  let cursor = from;
  let upto = from;
  // 템포는 자리 순이라 to에 닿으면 멈춘다 (템포가 많은 곡에서 음마다 남은 템포를 모두 훑지 않게)
  for (let k = index; k < tempo.length; k++) {
    const at = tempo[k]!.at;
    if (cmp(at, to) >= 0) break;
    if (cmp(at, from) <= 0) continue;
    if (cmp(at, cursor) <= 0) {
      // 앞 템포가 이 템포 뒤로 밀린 자리에서 끊었다: 같은 자리에 이어 적는다
      upto = at;
      continue;
    }
    // 곡 템포보다 앞에 적거나 다음 템포를 넘지 않는 자리를 먼저 찾는다 (넘으면 이 템포가 들리지 않는다)
    const next = tempo[k + 1]?.at;
    const cut = nearCut(cursor, at, to, limit, (c) => cmp(c, at) >= 0 && (!next || cmp(c, next) < 0)) ?? nearCut(cursor, at, to, limit);
    if (!cut) continue;
    out.push({ dur: sub(cut, cursor), upto });
    cursor = cut;
    upto = at;
  }
  out.push({ dur: sub(to, cursor), upto });
  return out;
}

/**
 * 마지막 음 뒤(pos)에 남은 템포를 쓰려고 쉼표로 차례차례 갈 자리들. 뒤에 밀릴 음이 없으므로 앞 템포부터의 사이만 정확히 쓸 수 있으면 그 자리에 쓴다.
 * 쓸 수 없는 사이를 만나면 그 뒤는 마지막 템포까지 한 번에 간다 (tempoSegments가 가장 가까운 자리를 찾는다)
 */
export function tailStops(pos: Rat, tempo: readonly TempoEvent[], index: number, limit: LengthLimit): Rat[] {
  const out: Rat[] = [];
  let from = pos;
  for (let k = index; k < tempo.length; k++) {
    const at = tempo[k]!.at;
    if (cmp(at, from) <= 0) continue;
    if (!canWriteExactly(sub(at, from), limit)) return [...out, tempo[tempo.length - 1]!.at];
    out.push(at);
    from = at;
  }
  return out;
}

/** cursor와 to 사이에서 앞뒤 조각을 모두(이 구간을 정확히 쓸 수 없으면 한쪽만) 정확히 쓸 수 있는, at에 가장 가까운 자리. 칸(게임에서 가장 짧은 길이 언저리의 격자)에서만 찾고 없으면 undefined. allow를 주면 그 자리만 고른다 */
export function nearCut(cursor: Rat, at: Rat, to: Rat, limit: LengthLimit, allow: (c: Rat) => boolean = () => true): Rat | undefined {
  const writable = (a: Rat, b: Rat) => canWriteExactly(sub(b, a), limit);
  const need = writable(cursor, to) ? 2 : 1;
  const fits = (c: Rat) => cmp(c, cursor) > 0 && cmp(c, to) < 0 && allow(c) && Number(writable(cursor, c)) + Number(writable(c, to)) >= need;
  if (fits(at)) return at;
  const cells = [limit.max, limit.max * 2, Math.floor((limit.max * 3) / 4), sub(to, cursor).d];
  const before = sub(at, cursor);
  const after = sub(to, at);
  const near: Rat[] = [];
  for (const d of cells) {
    const k = Math.floor((before.n * d) / before.d);
    const j = Math.floor((after.n * d) / after.d);
    for (const step of [-1, 0, 1, 2]) {
      if (k + step > 0) near.push(add(cursor, rat(k + step, d)));
      if (j + step > 0) near.push(sub(to, rat(j + step, d)));
    }
  }
  const far = (c: Rat) => (cmp(c, at) < 0 ? sub(at, c) : sub(c, at));
  return near.sort((a, b) => cmp(far(a), far(b))).find(fits);
}

/**
 * 출력기 들머리: 받은 음과 템포를 넘겨받은 길이 한도의 게임 모양으로 (gameView). 곡의 프로필이 아니라 한도(lengths·profile)만 본다.
 * 틱이 없는 한도(모바일)면 받은 것 그대로라 출력은 한 글자도 바뀌지 않는다. 두 번 해도 같다
 */
export function gameInput<O extends PrintOptions>(notes: readonly PrintableNote[], options: O): { notes: readonly PrintableNote[]; options: O } {
  const lengths = printLengths(options);
  const shaped = gameNotes(notes, lengths).notes;
  const tempo = options.tempo && gameTempo(options.tempo, lengths);
  return { notes: shaped, options: tempo === options.tempo ? options : { ...options, tempo } };
}

/**
 * 음 목록을 MML 텍스트로 쓴다. 글자 수를 줄이는 최적화는 하지 않는 단순 출력기다 (최적화기는 optimizer.ts).
 * 결과를 다시 parseMml로 읽으면 같은 음이 나온다. 길이 한도로 쓸 수 없는 길이도 버리지 않고 한도 밖 숫자로 적는다 (options.leftover)
 */
export function printMml(input: readonly PrintableNote[], given: PrintOptions = {}): PrintResult {
  const { notes, options } = gameInput(input, given);
  const table = pieceTable(printLengths(options));
  // 한 번 써 보고 가장 많이 나온 점 없는 토막 길이를 l 기본값으로 삼아 다시 쓴다
  const draft = printWith(notes, options, table, 4);
  let best = 4;
  let bestCount = draft.counts.get(4) ?? 0;
  for (const [length, count] of draft.counts) {
    if (count > bestCount) [best, bestCount] = [length, count];
  }
  if (best === 4) return { text: draft.text, diagnostics: draft.diagnostics };
  const final = printWith(notes, options, table, best);
  return { text: final.text, diagnostics: final.diagnostics };
}

function printWith(
  notes: readonly PrintableNote[],
  options: PrintOptions,
  table: readonly Piece[],
  defaultLength: number,
): PrintResult & { counts: Map<number, number> } {
  const counts = new Map<number, number>();
  const diagnostics: Diagnostic[] = [];
  // 쉼표 앞의 &는 게임이 무시하므로 쓰지 않는다
  const sorted = dropDanglingTies(notes);
  const tempo = [...(options.tempo ?? [])].sort((a, b) => cmp(a.at, b.at));
  const out: string[] = [];

  let octave = options.octave ?? 4;
  let volume = options.volume;
  const octaves = printOctaves(options);
  const writable = mmlPitchRange(octaves);
  if (defaultLength !== 4) out.push(`l${defaultLength}`);

  let pos: Rat = ZERO;
  let tempoIndex = 0;

  const lengthText = (p: Piece) =>
    p.length === defaultLength && p.dots === 0 ? "" : `${p.length}${".".repeat(p.dots)}`;

  // 위치 at 이전(at 포함)에 걸린 템포를 모두 쓴다
  const flushTempo = (at: Rat) => {
    while (tempoIndex < tempo.length && cmp(tempo[tempoIndex]!.at, at) <= 0) {
      out.push(`t${tempo[tempoIndex]!.bpm}`);
      tempoIndex++;
    }
  };

  const limit = printLengths(options);
  const segments = (from: Rat, to: Rat) => tempoSegments(from, to, tempo, tempoIndex, limit);

  const writeDuration = (dur: Rat, token: string, joiner: string, drop = options.leftover === "drop") => {
    const split = splitDuration(dur, table);
    const rest = split.rest;
    const pieces = rest.n === 0 || drop ? split.pieces : fullPieces(dur, table, limit);
    if (rest.n !== 0) {
      diagnostics.push({
        level: "warning",
        code: "unrepresentable-length",
        params: { min: limit.min, max: limit.max },
        span: [0, 0],
      });
    }
    for (const p of pieces) if (p.dots === 0) counts.set(p.length, (counts.get(p.length) ?? 0) + 1);
    out.push(pieces.map((p) => token + lengthText(p)).join(joiner));
  };

  const writeRest = (until: Rat, drop?: boolean) => {
    for (const seg of segments(pos, until)) {
      flushTempo(seg.upto);
      writeDuration(seg.dur, "r", "", drop);
      pos = add(pos, seg.dur);
    }
  };

  /** 바로 앞에 쓴 음 (& 뒤 음인지 보려고) */
  let prev: PrintableNote | undefined;
  for (const note of sorted) {
    if (cmp(note.start, pos) < 0) {
      diagnostics.push({
        level: "error",
        code: "overlap",
        span: [0, 0],
      });
      continue;
    }
    const continued = prev !== undefined && sustains(prev, note, limit);
    prev = note;
    if (cmp(note.start, pos) > 0) writeRest(note.start);
    flushTempo(pos);

    // 쓸 수 없는 높이(o0c-보다 낮은 음 등)는 o-1로 쓰면 다시 읽을 수 없으므로 옥타브째 옮겨 쓰고 알린다
    const pitch = intoWritable(note.pitch, writable);
    if (pitch !== note.pitch) {
      diagnostics.push({ level: "warning", code: "pitch-unwritable", params: { min: octaves.min, max: octaves.max }, span: [0, 0] });
    }
    const { octave: noteOctave, name } = spell(pitch, octaves);
    const diff = noteOctave - octave;
    if (diff === 1) out.push(">");
    else if (diff === -1) out.push("<");
    else if (diff !== 0) out.push(`o${noteOctave}`);
    octave = noteOctave;

    // & 뒤의 v는 게임이 무시하므로 쓰지 않는다. 다음에 v가 필요한지는 마지막으로 쓴 v로 따진다
    if (!continued && note.vol !== volume) {
      out.push(`v${note.vol}`);
      volume = note.vol;
    }

    const end = add(note.start, note.dur);
    const segs = segments(note.start, end);
    segs.forEach((seg, k) => {
      if (k > 0) {
        // 사용자 곡(Twinkle 샘플)에서 인게임 동작이 확인된 "음 t &음" 순서로 쓴다
        flushTempo(seg.upto);
        out.push("&");
      }
      writeDuration(seg.dur, name, "&");
      pos = add(pos, seg.dur);
    });
    if (note.tie === "next") out.push("&");
  }

  // 이 채널의 마지막 음 뒤에 남은 템포는 쉼표로 자리를 만들어 쓴다. 뒤에 밀릴 음이 없으므로 쓸 수 없는 나머지는 뺀다 (게임이 읽는 글로 남게)
  if (tempoIndex < tempo.length) {
    const last = tempo[tempo.length - 1]!.at;
    for (const stop of tailStops(pos, tempo, tempoIndex, limit)) writeRest(stop, true);
    flushTempo(last);
  }

  return { text: out.join(""), diagnostics, counts };
}
