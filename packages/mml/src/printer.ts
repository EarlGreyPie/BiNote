import { add, cmp, DEFAULT_PROFILE, eq, gameLengths, gameNotes, gameTempo, lengthLimitKey, sub, ZERO, type GameProfile, type LengthLimit, type Rat, type TempoEvent } from "@mmlce/core";
import type { Diagnostic } from "./parser.js";
import { continues, dropDanglingTies } from "./compare.js";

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
  readonly volume?: number;
  /** 곡의 게임 프로필. lengths·octaves를 따로 주지 않으면 이 프로필 값을 쓴다. 둘 다 없으면 DEFAULT_PROFILE */
  readonly profile?: GameProfile | undefined;
  /** 한 토막으로 쓸 수 있는 음길이 한도 (GameProfile.length). 없으면 profile의 값 */
  readonly lengths?: LengthLimit;
  /** o 명령으로 쓸 수 있는 옥타브 (GameProfile.octave). 없으면 profile의 값 */
  readonly octaves?: GameProfile["octave"];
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
function pieceTable(limit: LengthLimit): Piece[] {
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

/**
 * 길이를 쓸 수 있는 토막들로 나눈다. 온음표 단위 정수 부분은 l1로 채우고,
 * 남은 부분은 토막 4개까지 정확히 맞는 조합을 찾는다. 그래도 없으면 큰 것부터 채우고
 * 남는 만큼 버린다(경고).
 */
const splitCache = new WeakMap<readonly Piece[], Map<string, { pieces: Piece[]; rest: Rat }>>();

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

/** 이 길이를 1~64 음길이(점 포함) 조합으로 정확히 쓸 수 있는지 */
/** 이 길이의 쉼표를 l 기본값과 상관없이 숫자를 붙여 쓴다 (글 끝에 덧붙일 때) */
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

export function canWriteExactly(dur: Rat, limit: LengthLimit): boolean {
  return dur.n === 0 || splitDuration(dur, pieceTable(limit)).rest.n === 0;
}

function splitUncached(dur: Rat, table: readonly Piece[]): { pieces: Piece[]; rest: Rat } {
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

  for (const p of table) {
    while (cmp(p.value, left) <= 0 && pieces.length < 64) {
      pieces.push(p);
      left = sub(left, p.value);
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

function findExact(target: Rat, table: readonly Piece[]): Piece[] | undefined {
  const { map, list } = pairsOf(table);
  const direct = map.get(`${target.n}/${target.d}`);
  if (direct) return direct;
  for (const [value, ps] of list) {
    if (cmp(value, target) >= 0) continue;
    const r = sub(target, value);
    const other = map.get(`${r.n}/${r.d}`);
    if (other) return [...ps, ...other];
  }
  return undefined;
}

/**
 * 음 목록을 MML 텍스트로 쓴다. 글자 수를 줄이는 최적화는 하지 않는 단순 출력기다
 * (최적화기는 4단계). 결과를 다시 parseMml로 읽으면 같은 음이 나와야 한다.
 */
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
  let volume = options.volume ?? 8;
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

  // [from, to) 구간을 템포 위치에서 끊어 조각 목록으로
  const segments = (from: Rat, to: Rat): Rat[] => {
    const cuts: Rat[] = [];
    let cursor = from;
    // 템포는 자리 순이라 to에 닿으면 멈춘다 (템포가 많은 곡에서 음마다 남은 템포를 모두 훑지 않게)
    for (let k = tempoIndex; k < tempo.length; k++) {
      const at = tempo[k]!.at;
      if (cmp(at, to) >= 0) break;
      if (cmp(at, cursor) > 0) {
        cuts.push(sub(at, cursor));
        cursor = at;
      }
    }
    cuts.push(sub(to, cursor));
    return cuts;
  };

  const writeDuration = (dur: Rat, token: string, joiner: string) => {
    const { pieces, rest } = splitDuration(dur, table);
    if (rest.n !== 0) {
      diagnostics.push({
        level: "warning",
        code: "unrepresentable-length",
        params: { min: printLengths(options).min, max: printLengths(options).max },
        span: [0, 0],
      });
    }
    for (const p of pieces) if (p.dots === 0) counts.set(p.length, (counts.get(p.length) ?? 0) + 1);
    out.push(pieces.map((p) => token + lengthText(p)).join(joiner));
  };

  const writeRest = (until: Rat) => {
    for (const seg of segments(pos, until)) {
      flushTempo(pos);
      writeDuration(seg, "r", "");
      pos = add(pos, seg);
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
    const continued = prev !== undefined && continues(prev, note);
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
        flushTempo(pos);
        out.push("&");
      }
      writeDuration(seg, name, "&");
      pos = add(pos, seg);
    });
    if (note.tie === "next") out.push("&");
  }

  // 이 채널의 마지막 음 뒤에 남은 템포는 쉼표로 자리를 만들어 쓴다
  if (tempoIndex < tempo.length) {
    const last = tempo[tempo.length - 1]!.at;
    if (cmp(last, pos) > 0) writeRest(last);
    flushTempo(last);
  }

  return { text: out.join(""), diagnostics, counts };
}
