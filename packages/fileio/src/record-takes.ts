import { add, cmp, fileHeard, filePlayed, ownPlayed, rat, withHeard, ZERO, type Note, type Rat, type Song } from "@mmlce/core";

/**
 * 건반 녹음 묶음 (실험실 recordTakes): 같은 구간을 여러 번 친 녹음과, 마디마다 그중 무엇을 쓰는지. 곡(Song) 밖, 파일 맨 위
 * recordTakes 칸에 적는다 (곡 버전 snapshots와 같은 자리). 곡에는 늘 지금 고른 결과만 들어 있다.
 * 옛 앱과 MIT 읽기(@mmlce/mme)는 이 칸을 모르는 필드로 들고 있다가 그대로 다시 적는다. 그래서 곡 모델도 @mmlce/mme도 바꾸지 않는다
 */

/** 받은 건반 하나 그대로 (곡 위치, 온음표 단위 실수). 격자에 맞추지 않는다 */
export interface TakeKeyData {
  readonly pitch: number;
  readonly velocity: number;
  readonly on: number;
  readonly off: number;
  readonly release?: number;
}

/** 녹음 하나 */
export interface RecordTake {
  readonly id: string;
  /** 화면 번호 (지워도 다시 쓰지 않는다) */
  readonly n: number;
  /** 이 녹음이 덮는 마디들 [처음, 끝) */
  readonly range: readonly [Rat, Rat];
  /** 격자를 세는 기준 자리 (녹음을 시작한 마디 처음) */
  readonly origin: Rat;
  readonly keys: readonly TakeKeyData[];
  /** 구간 끝까지 치지 않고 멈췄다 */
  readonly partial?: true;
  /** 녹음한 때 (ms) */
  readonly at: number;
}

/** 마디마다 무엇을 쓰는지: 녹음 id 또는 "base"(원래). 묶음의 마디 순서대로 */
export type TakePick = readonly string[];

export interface RecordTakeGroup {
  readonly id: string;
  readonly playerId: string;
  /** 녹음할 트랙 (화음을 높은 음부터 넣는 순서) */
  readonly trackIds: readonly string[];
  /** 만들 때 그 악보의 트랙 전체 */
  readonly scoreTrackIds: readonly string[];
  /** 이 묶음이 더한 적이 있는 트랙 */
  readonly addedTrackIds: readonly string[];
  /** 모자랄 때 더할 수 있는 트랙 수 */
  readonly room: number;
  readonly range: readonly [Rat, Rat];
  /** 구간 안 마디의 시작 자리 */
  readonly bars: readonly Rat[];
  /** 녹음하기 전 그 구간에 있던 음. 구간에 걸친 & 사슬은 구간 밖까지 통째로 */
  readonly base: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  readonly takes: readonly RecordTake[];
  /** 다음 녹음에 붙일 번호 */
  readonly nextN: number;
  readonly pick: TakePick;
  readonly options: {
    readonly grid: number;
    readonly mode: "overdub" | "replace";
    readonly pedal: "trim" | "keep" | "ignore";
    readonly velocity: boolean;
  };
  /** 이 묶음이 만든 곡 모양들의 지문과 그때 고른 것 */
  readonly seen: readonly { readonly print: string; readonly pick: TakePick; readonly grid: number }[];
  /** 마지막으로 쓴 때 (ms) */
  readonly usedAt: number;
}

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const texts = (v: unknown): v is string[] => Array.isArray(v) && v.every(text);
const midi = (v: number) => Number.isInteger(v) && v >= 0 && v <= 127;

/** 건반들을 한 줄 글로 ("높이,세기,누름,뗌[,손 뗌];…"). 실수는 자릿수를 줄이지 않는다 */
function writeKeys(keys: readonly TakeKeyData[]): string {
  return keys.map((k) => [k.pitch, k.velocity, k.on, k.off, ...(k.release === undefined ? [] : [k.release])].join(",")).join(";");
}

function readKeys(raw: unknown): TakeKeyData[] | undefined {
  if (typeof raw !== "string") return undefined;
  if (raw === "") return [];
  const out: TakeKeyData[] = [];
  for (const part of raw.split(";")) {
    const v = part.split(",").map((x) => (x.trim() === "" ? NaN : Number(x)));
    const [pitch, velocity, on, off, release] = v as [number, number, number, number, number | undefined];
    if (v.length < 4 || v.length > 5 || !v.every(Number.isFinite) || !midi(pitch) || !midi(velocity) || on < 0 || off < on) return undefined;
    out.push({ pitch, velocity, on, off, ...(release !== undefined && release >= on && release < off ? { release } : {}) });
  }
  return out;
}

export function writeRecordTakes(groups: readonly RecordTakeGroup[]): Obj[] {
  return groups.map((g) => ({
    ...g,
    base: g.base.map((b) => ({
      trackId: b.trackId,
      notes: b.notes.map((n) => {
        const { played: _p, heard: _h, ...rest } = n;
        const played = filePlayed(n);
        const heard = fileHeard(n);
        return { ...rest, ...(played ? { played } : {}), ...(heard ? { heard } : {}) };
      }),
    })),
    takes: g.takes.map((k) => ({ ...k, keys: writeKeys(k.keys) })),
  }));
}

/** 분수 칸. 정수가 아니거나 분모가 0 이하이거나 음수 자리면 undefined */
function readRat(v: unknown): Rat | undefined {
  if (!isObject(v) || !Number.isSafeInteger(v.n) || !Number.isSafeInteger(v.d) || (v.d as number) <= 0) return undefined;
  return rat(v.n as number, v.d as number);
}

function readRange(v: unknown): [Rat, Rat] | undefined {
  if (!Array.isArray(v) || v.length !== 2) return undefined;
  const [a, b] = [readRat(v[0]), readRat(v[1])];
  return a && b && cmp(a, ZERO) >= 0 && cmp(a, b) < 0 ? [a, b] : undefined;
}

function readNote(v: unknown): Note | undefined {
  if (!isObject(v) || !text(v.id)) return undefined;
  const start = readRat(v.start);
  const dur = readRat(v.dur);
  if (!start || !dur || cmp(start, ZERO) < 0 || cmp(dur, ZERO) <= 0 || !Number.isInteger(v.pitch) || !finite(v.vol)) return undefined;
  const { played, heard, ...rest } = v;
  const p = isObject(played) ? { dStart: readRat(played.dStart), dEnd: readRat(played.dEnd) } : undefined;
  const note = { ...rest, start, dur, tie: v.tie === "next" ? "next" : "none" } as unknown as Note;
  const timed = p?.dStart && p.dEnd ? (ownPlayed({ ...note, played: { dStart: p.dStart, dEnd: p.dEnd } }) as Note) : note;
  const hand = isObject(heard) ? readRat(heard.hand) : undefined;
  return hand ? withHeard(timed, hand, isObject(heard) ? readRat(heard.pedal) : undefined) : timed;
}

function readTake(v: unknown, group: readonly [Rat, Rat]): RecordTake | undefined {
  if (!isObject(v) || !text(v.id) || !Number.isInteger(v.n) || (v.n as number) < 1) return undefined;
  const range = readRange(v.range);
  const origin = readRat(v.origin);
  const keys = readKeys(v.keys);
  if (!range || !origin || cmp(origin, ZERO) < 0 || !keys || cmp(range[0], group[0]) < 0 || cmp(range[1], group[1]) > 0) return undefined;
  return { id: v.id, n: v.n as number, range, origin, keys, ...(v.partial === true ? { partial: true as const } : {}), at: finite(v.at) ? v.at : 0 };
}

const GRIDS = [8, 12, 16, 24, 32];

function readGroup(v: unknown, song: Song): RecordTakeGroup | undefined {
  if (!isObject(v) || !text(v.id) || !text(v.playerId) || !texts(v.trackIds) || !texts(v.scoreTrackIds) || !texts(v.addedTrackIds)) return undefined;
  const range = readRange(v.range);
  if (!range || !Array.isArray(v.bars) || v.bars.length === 0 || !Array.isArray(v.base) || !Array.isArray(v.takes)) return undefined;
  const bars = v.bars.map(readRat);
  if (!bars.every((b): b is Rat => b !== undefined) || cmp(bars[0]!, range[0]) !== 0 || cmp(bars[bars.length - 1]!, range[1]) >= 0) return undefined;
  if (bars.some((b, i) => i > 0 && cmp(bars[i - 1]!, b) >= 0)) return undefined;
  if (!song.players.some((p) => p.id === v.playerId)) return undefined;
  const base: { trackId: string; notes: Note[] }[] = [];
  for (const b of v.base) {
    if (!isObject(b) || !text(b.trackId) || !Array.isArray(b.notes)) return undefined;
    const notes = b.notes.map(readNote);
    if (!notes.every((n): n is Note => n !== undefined)) return undefined;
    // 한 트랙은 한 번에 한 음이다. 겹친 음이 적힌 묶음은 곡을 깨뜨리므로 버린다
    if (notes.some((n, i) => i > 0 && cmp(add(notes[i - 1]!.start, notes[i - 1]!.dur), n.start) > 0)) return undefined;
    base.push({ trackId: b.trackId, notes });
  }
  const takes = v.takes.map((x) => readTake(x, range));
  if (takes.length === 0 || !takes.every((x): x is RecordTake => x !== undefined)) return undefined;
  const ids = new Set(["base", ...takes.map((x) => x.id)]);
  if (ids.size !== takes.length + 1) return undefined;
  const validPick = (p: unknown): p is string[] => texts(p) && p.length === bars.length && p.every((id) => ids.has(id));
  const o = v.options;
  if (!validPick(v.pick) || !isObject(o) || !GRIDS.includes(o.grid as number)) return undefined;
  const seen = (Array.isArray(v.seen) ? v.seen : [])
    .filter((x): x is { print: string; pick: string[]; grid: number } => isObject(x) && text(x.print) && validPick(x.pick) && GRIDS.includes(x.grid as number))
    .map((x) => ({ print: x.print, pick: x.pick, grid: x.grid }));
  return {
    id: v.id,
    playerId: v.playerId,
    trackIds: v.trackIds,
    scoreTrackIds: v.scoreTrackIds,
    addedTrackIds: v.addedTrackIds,
    room: Number.isInteger(v.room) && (v.room as number) >= 0 ? (v.room as number) : 0,
    range,
    bars,
    base,
    takes,
    nextN: Math.max(Number.isSafeInteger(v.nextN) ? (v.nextN as number) : 1, ...takes.map((x) => x.n + 1)),
    pick: v.pick,
    options: {
      grid: o.grid as number,
      mode: o.mode === "overdub" ? "overdub" : "replace",
      pedal: o.pedal === "keep" || o.pedal === "ignore" ? o.pedal : "trim",
      velocity: o.velocity === true,
    },
    seen,
    usedAt: finite(v.usedAt) ? v.usedAt : 0,
  };
}

/** 파일에 적힌 묶음을 검사해 읽는다. 맞지 않는 묶음은 통째로 버린다 (곡에는 고른 결과가 그대로 있다) */
export function readRecordTakes(raw: unknown, song: Song): RecordTakeGroup[] {
  if (!Array.isArray(raw)) return [];
  const out: RecordTakeGroup[] = [];
  for (const v of raw) {
    let group: RecordTakeGroup | undefined;
    try {
      group = readGroup(v, song);
    } catch (e) {
      // 안전한 정수 범위를 넘는 분수
      if (!(e instanceof RangeError)) throw e;
    }
    if (group && !out.some((g) => g.id === group.id)) out.push(group);
  }
  return out;
}
