/**
 * 원곡 다듬기 (실험실 referenceCut): 원본 파일 여러 개에서 쓸 구간과 순서를 골라 .wav 하나로 굽는다. 화면 없는 순수 함수.
 * - 조각의 시작·끝은 원본 소리의 초다. 곡 시간이 아니라서 Rat을 쓰지 않는다 (마디선을 그릴 때만 곡 시간을 초로 바꾼다)
 * - 조각마다 앞뒤 CUT_FADE(10ms) 코사인 반쪽 페이드를 넣고 겹치지 않게 맞대어 붙인다. 그래서 결과 길이 = 조각 길이의 합이다
 * - 결과는 16비트 PCM .wav. 끝에 앱 전용 칸(bnct)을 하나 더해 조각 목록을 적는다 (다른 프로그램은 모르는 칸을 건너뛴다)
 */
import { CUT_FADE, MAX_CUT_GAP, MAX_CUT_ROWS, MAX_CUT_SOURCES, MIN_CUT_GAP, MIN_CUT_PIECE, type ReferenceCutLimits } from "./referenceCutLimits";

/** 원본 파일 하나 (파일 손잡이는 창이 따로 든다) */
export interface CutSource {
  readonly id: string;
  readonly name: string;
  /** 길이(초) */
  readonly duration: number;
  /** 채널 수 (풀어 봐야 안다. 다시 열어 아직 고르지 않은 원본은 없다) */
  readonly channels?: number;
  /** 같은 파일 알아보기 (이름·크기·고친 날) */
  readonly size?: number;
  readonly lastModified?: number;
  /** 영상 파일에서 온 소리인지 */
  readonly video?: boolean;
}

export interface CutClip {
  readonly kind: "clip";
  readonly id: string;
  readonly source: string;
  /** 원본의 [start, end)초 */
  readonly start: number;
  readonly end: number;
}

export interface CutGap {
  readonly kind: "gap";
  readonly id: string;
  /** 쉬는 길이(초) */
  readonly length: number;
}

export type CutPiece = CutClip | CutGap;

export interface CutPlan {
  readonly sources: readonly CutSource[];
  readonly pieces: readonly CutPiece[];
}

export const EMPTY_PLAN: CutPlan = { sources: [], pieces: [] };

let idCount = 0;
/** 조각·원본 id (이번 실행 안에서만 겹치지 않으면 된다) */
export function cutId(prefix: "s" | "p"): string {
  idCount += 1;
  return `${prefix}${idCount}`;
}

export function pieceLength(p: CutPiece): number {
  return p.kind === "gap" ? p.length : p.end - p.start;
}

/** 구울 소리 길이(초) = 조각 길이의 합 */
export function planLength(plan: CutPlan): number {
  return plan.pieces.reduce((sum, p) => sum + pieceLength(p), 0);
}

export function sourceOf(plan: CutPlan, id: string): CutSource | undefined {
  return plan.sources.find((s) => s.id === id);
}

// ---- 목록 고치기 (모두 새 목록을 돌려준다) ----

/** 원본을 더하고 전체를 한 조각으로 목록 끝에 넣는다. 같은 파일(이름·크기·고친 날)이 이미 있으면 원본은 그대로 두고 조각만 더한다 */
export function addSource(plan: CutPlan, source: CutSource): CutPlan {
  const same = plan.sources.find((s) => sameFile(s, source));
  const src = same ?? source;
  const clip: CutClip = { kind: "clip", id: cutId("p"), source: src.id, start: 0, end: src.duration };
  return { sources: same ? plan.sources : [...plan.sources, source], pieces: [...plan.pieces, clip] };
}

/** 이름·크기·고친 날이 모두 같으면 같은 파일 */
export function sameFile(a: Pick<CutSource, "name" | "size" | "lastModified">, b: Pick<CutSource, "name" | "size" | "lastModified">): boolean {
  return a.name === b.name && a.size !== undefined && a.size === b.size && a.lastModified === b.lastModified;
}

/** 원본을 빼면 그 원본의 조각도 함께 빠진다 */
export function removeSource(plan: CutPlan, id: string): CutPlan {
  return { sources: plan.sources.filter((s) => s.id !== id), pieces: plan.pieces.filter((p) => p.kind === "gap" || p.source !== id) };
}

/** 원본 정보를 바꾼다 (다시 고른 파일의 크기·채널 등). id는 그대로라 조각은 그대로 이어진다 */
export function replaceSource(plan: CutPlan, source: CutSource): CutPlan {
  return { ...plan, sources: plan.sources.map((s) => (s.id === source.id ? source : s)) };
}

/** 이 원본의 조각 수 */
export function clipsOf(plan: CutPlan, id: string): number {
  return plan.pieces.filter((p) => p.kind === "clip" && p.source === id).length;
}

export function moveRow(plan: CutPlan, index: number, by: -1 | 1): CutPlan {
  const to = index + by;
  if (index < 0 || index >= plan.pieces.length || to < 0 || to >= plan.pieces.length) return plan;
  const pieces = [...plan.pieces];
  [pieces[index], pieces[to]] = [pieces[to]!, pieces[index]!];
  return { ...plan, pieces };
}

/** 줄을 바로 아래에 하나 더 만든다 */
export function duplicateRow(plan: CutPlan, index: number): CutPlan {
  const p = plan.pieces[index];
  if (!p) return plan;
  const pieces = [...plan.pieces];
  pieces.splice(index + 1, 0, { ...p, id: cutId("p") });
  return { ...plan, pieces };
}

export function removeRow(plan: CutPlan, index: number): CutPlan {
  if (index < 0 || index >= plan.pieces.length) return plan;
  return { ...plan, pieces: plan.pieces.filter((_, i) => i !== index) };
}

/** 쉬는 구간을 at 자리에 넣는다 (없으면 끝에) */
export function addGap(plan: CutPlan, length = 1, at = plan.pieces.length): CutPlan {
  const pieces = [...plan.pieces];
  pieces.splice(at, 0, { kind: "gap", id: cutId("p"), length: clampGap(length) });
  return { ...plan, pieces };
}

/** 두 자리로 반올림 (0.01초 칸) */
const cents = (x: number) => Math.round(x * 100) / 100;

export function clampGap(length: number): number {
  return Number.isFinite(length) ? Math.min(MAX_CUT_GAP, Math.max(MIN_CUT_GAP, length)) : 1;
}

/** 조각 시작을 옮긴다. 끝과 MIN_CUT_PIECE 간격에서 멈추고, 원본 밖으로 나가지 않는다 */
export function setClipStart(plan: CutPlan, id: string, at: number): CutPlan {
  return mapPiece(plan, id, (p) => {
    if (p.kind !== "clip" || !Number.isFinite(at)) return p;
    return { ...p, start: Math.max(0, Math.min(p.end - MIN_CUT_PIECE, at)) };
  });
}

export function setClipEnd(plan: CutPlan, id: string, at: number): CutPlan {
  return mapPiece(plan, id, (p) => {
    if (p.kind !== "clip" || !Number.isFinite(at)) return p;
    const duration = sourceOf(plan, p.source)?.duration ?? p.end;
    return { ...p, end: Math.min(duration, Math.max(p.start + MIN_CUT_PIECE, at)) };
  });
}

export function setGapLength(plan: CutPlan, id: string, length: number): CutPlan {
  return mapPiece(plan, id, (p) => (p.kind === "gap" ? { ...p, length: clampGap(cents(length)) } : p));
}

function mapPiece(plan: CutPlan, id: string, f: (p: CutPiece) => CutPiece): CutPlan {
  return { ...plan, pieces: plan.pieces.map((p) => (p.id === id ? f(p) : p)) };
}

// ---- 한도 ----

export type SourceProblem = "bytes" | "seconds" | "count";

/** 원본 파일 하나를 더해도 되는지. seconds는 풀기 전 메타데이터로 읽은 길이(모르면 undefined: 크기만 본다) */
export function sourceProblem(limits: ReferenceCutLimits, file: { readonly bytes: number; readonly seconds?: number | undefined }, sourceCount: number): SourceProblem | undefined {
  if (sourceCount >= MAX_CUT_SOURCES) return "count";
  if (file.bytes > limits.sourceBytes) return "bytes";
  if (file.seconds !== undefined && Number.isFinite(file.seconds) && file.seconds > limits.sourceSeconds) return "seconds";
  return undefined;
}

export type BakeProblem = "empty" | "gapsOnly" | "tooLong" | "rows" | "sources" | "missing";

/** 구울 수 있는지. resolved: 원본 파일을 지금 쓸 수 있는지 (다시 연 목록의 원본은 다시 골라야 한다) */
export function bakeProblem(plan: CutPlan, limits: ReferenceCutLimits, resolved: (sourceId: string) => boolean): BakeProblem | undefined {
  if (plan.pieces.length === 0) return "empty";
  if (!plan.pieces.some((p) => p.kind === "clip")) return "gapsOnly";
  if (plan.pieces.length > MAX_CUT_ROWS) return "rows";
  // 목록 칸에 원본을 MAX_CUT_SOURCES보다 많이 적으면 다시 열 때 읽지 못한다
  if (plan.sources.length > MAX_CUT_SOURCES) return "sources";
  if (planLength(plan) > limits.resultSeconds + 1e-6) return "tooLong";
  if (plan.pieces.some((p) => p.kind === "clip" && !resolved(p.source))) return "missing";
  return undefined;
}

/** 줄을 더 넣을 수 있는지 */
export function canAddRow(plan: CutPlan): boolean {
  return plan.pieces.length < MAX_CUT_ROWS;
}

// ---- 시간 표 ----

/** 구운 소리의 t초가 어느 원본의 몇 초인지. 쉬는 구간이면 gap, 끝 밖이면 undefined (뒤의 영상 따라가기도 이 표를 쓴다) */
export function bakedToSource(plan: CutPlan, t: number): { readonly source: string; readonly at: number } | { readonly gap: true } | undefined {
  if (!(t >= 0)) return undefined;
  let pos = 0;
  for (const p of plan.pieces) {
    const len = pieceLength(p);
    if (t < pos + len) return p.kind === "gap" ? { gap: true } : { source: p.source, at: p.start + (t - pos) };
    pos += len;
  }
  return undefined;
}

/**
 * 원본 source의 at초가 구운 소리의 몇 초에 처음 오는지. 쓰지 않은 자리면 undefined.
 * 조각은 [시작, 끝)으로 본다: 한 조각의 끝이 뒤 조각의 시작과 같으면 뒤 조각 쪽이다.
 * 어느 조각도 품지 않을 때만 끝 자리에 맞는 조각을 쓴다
 */
export function sourceToBaked(plan: CutPlan, source: string, at: number): number | undefined {
  let pos = 0;
  let atEnd: number | undefined;
  for (const p of plan.pieces) {
    if (p.kind === "clip" && p.source === source) {
      if (at >= p.start - 1e-6 && at < p.end - 1e-6) return pos + Math.max(0, at - p.start);
      if (atEnd === undefined && Math.abs(at - p.end) <= 1e-6) atEnd = pos + (p.end - p.start);
    }
    pos += pieceLength(p);
  }
  return atEnd;
}

/**
 * 구운 소리를 원곡으로 쓸 때의 어긋남(초, 원곡이 늦으면 양수: 곡 s초에 원곡 s + offset초).
 * 첫 조각이 지금 원곡에서 왔으면 그 첫 소리가 곡에서 울리던 자리에 그대로 오게 옮긴다 (새 어긋남 = 옛 어긋남 - 자른 앞 길이 + 앞 쉬는 구간).
 * oldTime: 원본 source의 at초가 지금 원곡의 몇 초인지 (지금 원곡과 관계없는 원본이면 undefined → 어긋남 그대로)
 */
export function bakedOffset(plan: CutPlan, oldOffset: number, oldTime: (source: string, at: number) => number | undefined): number {
  let before = 0;
  for (const p of plan.pieces) {
    if (p.kind === "gap") {
      before += p.length;
      continue;
    }
    const old = oldTime(p.source, p.start);
    // 그 소리는 곡의 (old - oldOffset)초에 울렸다. 새 원곡에서는 before초에 온다
    return old === undefined ? oldOffset : oldOffset - old + before;
  }
  return oldOffset;
}

/** 조각 하나가 결과에 놓이는 자리 (샘플 프레임 단위) */
export interface PieceFrames {
  readonly piece: CutPiece;
  /** 결과에서 시작 프레임 */
  readonly at: number;
  readonly count: number;
  /** 원본에서 시작 프레임 (쉬는 구간은 0) */
  readonly from: number;
}

/** 조각마다 결과의 몇 번째 프레임부터 몇 프레임인지. 합이 결과 길이다 (조각마다 반올림하므로 샘플 단위로 정확히 맞는다) */
export function frameLayout(plan: CutPlan, rate: number): { readonly pieces: readonly PieceFrames[]; readonly total: number } {
  const out: PieceFrames[] = [];
  let at = 0;
  for (const piece of plan.pieces) {
    if (piece.kind === "gap") {
      const count = Math.round(piece.length * rate);
      out.push({ piece, at, count, from: 0 });
      at += count;
    } else {
      const from = Math.round(piece.start * rate);
      const count = Math.max(0, Math.round(piece.end * rate) - from);
      out.push({ piece, at, count, from });
      at += count;
    }
  }
  return { pieces: out, total: at };
}

/** 결과 채널 수: 쓰는 원본이 모두 모노면 1, 아니면 2 */
export function outputChannels(plan: CutPlan): 1 | 2 {
  const used = new Set(plan.pieces.flatMap((p) => (p.kind === "clip" ? [p.source] : [])));
  return plan.sources.every((s) => !used.has(s.id) || s.channels === 1) && used.size > 0 ? 1 : 2;
}

// ---- 페이드와 섞기 ----

/** 페이드 길이(프레임): 10ms, 조각이 짧으면 반까지 */
export function fadeFrames(count: number, rate: number): number {
  return Math.max(0, Math.min(Math.round(CUT_FADE * rate), Math.floor(count / 2)));
}

/** 조각 안 i번째 프레임(0부터, 모두 count개)의 크기. 처음과 마지막 프레임은 0, 페이드 밖은 1 (코사인 반쪽) */
export function fadeGain(i: number, count: number, fade: number): number {
  if (fade <= 0) return 1;
  const head = i;
  const tail = count - 1 - i;
  const k = Math.min(head, tail);
  if (k >= fade) return 1;
  return 0.5 - 0.5 * Math.cos((Math.PI * k) / fade);
}

const HALF = Math.SQRT1_2;

/** 원본 채널을 결과 채널로 섞는 표: 결과 채널마다 [원본 채널, 무게] 목록. 5.1은 가운데 채널의 멜로디를 잃지 않게 표준 비율로 내린다 */
export function mixMatrix(sourceChannels: number, outChannels: 1 | 2): readonly (readonly (readonly [number, number])[])[] {
  if (outChannels === 1) return sourceChannels <= 1 ? [[[0, 1]]] : [[[0, 0.5], [1, 0.5]]];
  if (sourceChannels <= 1) return [[[0, 1]], [[0, 1]]];
  // Web Audio 5.1 순서: L R C LFE SL SR
  if (sourceChannels === 6) return [[[0, 1], [2, HALF], [4, HALF]], [[1, 1], [2, HALF], [5, HALF]]];
  return [[[0, 1]], [[1, 1]]];
}

/**
 * 조각 하나를 16비트 결과(채널이 섞인 Int16Array)에 적는다. src: 푼 원본 채널들.
 * 원본이 조금 짧게 풀렸으면(길이 차이) 모자란 자리는 0으로 둔다
 */
export function writeClip(out: Int16Array, outChannels: 1 | 2, frames: PieceFrames, src: readonly Float32Array[], rate: number): void {
  const matrix = mixMatrix(src.length, outChannels);
  const fade = fadeFrames(frames.count, rate);
  const length = src[0]?.length ?? 0;
  for (let i = 0; i < frames.count; i++) {
    const s = frames.from + i;
    if (s >= length) break;
    const g = fadeGain(i, frames.count, fade);
    const base = (frames.at + i) * outChannels;
    for (let c = 0; c < outChannels; c++) {
      let x = 0;
      for (const [ch, w] of matrix[c]!) x += src[ch]![s]! * w;
      out[base + c] = toInt16(x * g);
    }
  }
}

/** 듣기용(이음매 듣기): 조각 하나를 실수 결과 채널에 적는다 */
export function writeClipFloat(out: readonly Float32Array[], frames: PieceFrames, src: readonly Float32Array[], rate: number): void {
  const outChannels = out.length === 1 ? 1 : 2;
  const matrix = mixMatrix(src.length, outChannels);
  const fade = fadeFrames(frames.count, rate);
  const length = src[0]?.length ?? 0;
  for (let i = 0; i < frames.count; i++) {
    const s = frames.from + i;
    if (s >= length) break;
    const g = fadeGain(i, frames.count, fade);
    for (let c = 0; c < outChannels; c++) {
      let x = 0;
      for (const [ch, w] of matrix[c]!) x += src[ch]![s]! * w;
      out[c]![frames.at + i] = x * g;
    }
  }
}

export function toInt16(x: number): number {
  const v = Math.round(x * 32767);
  return v > 32767 ? 32767 : v < -32768 ? -32768 : v;
}

/**
 * 이음매 듣기용 작은 목록: row-1 줄의 끝 span초와 row 줄의 처음 span초. 쉬는 구간도 그만큼 쉰다.
 * 두 줄 모두 조각이 아니면(쉬는 구간끼리) undefined
 */
export function seamPlan(plan: CutPlan, row: number, span = 2): CutPlan | undefined {
  const a = plan.pieces[row - 1];
  const b = plan.pieces[row];
  if (!a || !b || (a.kind === "gap" && b.kind === "gap")) return undefined;
  const tail: CutPiece = a.kind === "gap" ? { ...a, length: Math.min(a.length, span) } : { ...a, start: Math.max(a.start, a.end - span) };
  const head: CutPiece = b.kind === "gap" ? { ...b, length: Math.min(b.length, span) } : { ...b, end: Math.min(b.end, b.start + span) };
  return { sources: plan.sources, pieces: [tail, head] };
}

// ---- .wav 쓰기와 조각 목록 칸 ----

/** 조각 목록 칸 이름 (RIFF 칸 id, 4글자) */
export const CUT_CHUNK_ID = "bnct";

/** 영상 파일 이름 (beta.4에서 구운 목록에는 영상 표시가 없어 이름으로 본다) */
export const VIDEO_NAME = /\.(mp4|m4v|mov|webm|mkv|ogv|avi)$/i;

/** .wav 안에 적는 조각 목록 (판 1). 원본은 이름·길이만, 조각은 원본 번호와 시작·끝, 쉬는 구간은 길이 */
interface CutListV1 {
  readonly v: 1;
  readonly app: "BiNote";
  /** vd: 영상 파일에서 온 소리 (beta.5에 더함. 없으면 이름의 확장자로 본다) */
  readonly sources: readonly { readonly name: string; readonly duration: number; readonly vd?: 1 }[];
  readonly pieces: readonly ({ readonly s: number; readonly a: number; readonly b: number } | { readonly g: number })[];
}

export function encodeCutList(plan: CutPlan): Uint8Array {
  const index = new Map(plan.sources.map((s, i) => [s.id, i]));
  const round = (x: number) => Math.round(x * 1e6) / 1e6;
  const list: CutListV1 = {
    v: 1,
    app: "BiNote",
    sources: plan.sources.map((s) => ({ name: s.name, duration: round(s.duration), ...(s.video ? { vd: 1 as const } : {}) })),
    pieces: plan.pieces.map((p) => (p.kind === "gap" ? { g: round(p.length) } : { s: index.get(p.source) ?? -1, a: round(p.start), b: round(p.end) })),
  };
  return new TextEncoder().encode(JSON.stringify(list));
}

/** 조각 목록 칸을 읽는다. 깨졌거나 모르는 판이면 undefined (목록 없는 보통 .wav로 다룬다) */
export function decodeCutList(bytes: Uint8Array): CutPlan | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<CutListV1>;
  if (r.v !== 1 || !Array.isArray(r.sources) || !Array.isArray(r.pieces)) return undefined;
  if (r.sources.length > MAX_CUT_SOURCES || r.pieces.length > MAX_CUT_ROWS) return undefined;
  const sources: CutSource[] = [];
  for (const s of r.sources) {
    if (!s || typeof s.name !== "string" || !(typeof s.duration === "number" && s.duration > 0 && Number.isFinite(s.duration))) return undefined;
    const video = s.vd === 1 || VIDEO_NAME.test(s.name);
    sources.push({ id: cutId("s"), name: s.name, duration: s.duration, ...(video ? { video } : {}) });
  }
  const pieces: CutPiece[] = [];
  for (const p of r.pieces) {
    if (!p || typeof p !== "object") return undefined;
    if ("g" in p) {
      if (!(typeof p.g === "number" && p.g > 0 && Number.isFinite(p.g))) return undefined;
      pieces.push({ kind: "gap", id: cutId("p"), length: clampGap(p.g) });
      continue;
    }
    const src = typeof p.s === "number" ? sources[p.s] : undefined;
    if (!src || typeof p.a !== "number" || typeof p.b !== "number" || !(p.a >= 0 && p.b > p.a && p.b <= src.duration + 1e-3)) return undefined;
    pieces.push({ kind: "clip", id: cutId("p"), source: src.id, start: p.a, end: Math.min(p.b, src.duration) });
  }
  return { sources, pieces };
}

const LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

/** 구울 .wav 그릇: 머리·조각 목록 칸까지 적은 버퍼와 소리를 바로 적을 16비트 칸 (실수형 결과를 따로 만들지 않는다) */
export interface WavTarget {
  readonly buffer: ArrayBuffer;
  /** 채널이 섞인 16비트 소리 (buffer 안의 data 칸) */
  readonly data: Int16Array;
}

export function createWav(frames: number, channels: 1 | 2, rate: number, list?: Uint8Array): WavTarget {
  const dataBytes = frames * channels * 2;
  const listBytes = list ? 8 + list.length + (list.length & 1) : 0;
  const size = 44 + dataBytes + listBytes;
  const buffer = new ArrayBuffer(size);
  const view = new DataView(buffer);
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, size - 8, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, dataBytes, true);
  if (list) {
    const at = 44 + dataBytes;
    text(at, CUT_CHUNK_ID);
    view.setUint32(at + 4, list.length, true);
    new Uint8Array(buffer, at + 8, list.length).set(list);
  }
  return { buffer, data: new Int16Array(buffer, 44, frames * channels) };
}

/** 16비트 칸을 다 적은 뒤 부른다. 빅 엔디언 기기라면(실제로는 없음) 바이트를 뒤집어 .wav 순서로 맞춘다 */
export function finishWav(target: WavTarget): void {
  if (LITTLE_ENDIAN) return;
  const bytes = new Uint8Array(target.data.buffer, target.data.byteOffset, target.data.byteLength);
  for (let i = 0; i < bytes.length; i += 2) {
    const a = bytes[i]!;
    bytes[i] = bytes[i + 1]!;
    bytes[i + 1] = a;
  }
}

/**
 * .wav 파일에서 조각 목록 칸을 찾는다. read(from, to)로 필요한 곳만 읽는다 (100MB .wav를 통째로 다시 읽지 않게).
 * RIFF/WAVE가 아니거나 칸이 없거나 깨졌으면 undefined
 */
export async function readCutList(read: (from: number, to: number) => Promise<Uint8Array>, size: number): Promise<CutPlan | undefined> {
  if (size < 12) return undefined;
  const head = await read(0, 12);
  if (ascii(head, 0) !== "RIFF" || ascii(head, 8) !== "WAVE") return undefined;
  let pos = 12;
  for (let n = 0; n < 64 && pos + 8 <= size; n++) {
    const h = await read(pos, pos + 8);
    if (h.length < 8) return undefined;
    const id = ascii(h, 0);
    const len = new DataView(h.buffer, h.byteOffset, 8).getUint32(4, true);
    if (id === CUT_CHUNK_ID) {
      // 목록은 작다. 터무니없이 크면 깨진 것으로 본다
      if (len > 1 << 20 || pos + 8 + len > size) return undefined;
      return decodeCutList(await read(pos + 8, pos + 8 + len));
    }
    pos += 8 + len + (len & 1);
  }
  return undefined;
}

function ascii(b: Uint8Array, at: number): string {
  return String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
}

/** Blob(File)에서 조각 목록 칸을 찾는다 */
export function readCutListFromBlob(blob: Blob): Promise<CutPlan | undefined> {
  return readCutList(async (from, to) => new Uint8Array(await blob.slice(from, to).arrayBuffer()), blob.size).catch(() => undefined);
}

/** 확장자를 뗀 이름 + "-다듬음" 같은 처음 이름에 쓸 줄기 */
export function stemOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** 다시 고른 파일이 목록의 원본과 맞는지: 이름이 같고 길이가 0.1초 안 */
export function matchesSource(source: Pick<CutSource, "name" | "duration">, file: { readonly name: string; readonly duration: number }): boolean {
  return source.name === file.name && Math.abs(source.duration - file.duration) <= 0.1;
}
