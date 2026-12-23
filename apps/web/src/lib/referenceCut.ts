/**
 * 원곡 다듬기 (실험실 referenceCut): 원본 파일 여러 개에서 쓸 구간과 순서를 골라 .wav 하나로 굽는다. 화면 없는 순수 함수.
 * - 조각의 시작·끝은 원본 소리의 초다. 곡 시간이 아니라서 Rat을 쓰지 않는다 (마디선을 그릴 때만 곡 시간을 초로 바꾼다)
 * - 조각마다 앞뒤 CUT_FADE(10ms) 코사인 반쪽 페이드를 넣고 겹치지 않게 맞대어 붙인다. 그래서 결과 길이 = 조각 길이의 합이다
 * - 결과는 16비트 PCM .wav. 끝에 앱 전용 칸(bnct)을 하나 더해 조각 목록을 적는다 (다른 프로그램은 모르는 칸을 건너뛴다)
 */
import {
  CUT_FADE,
  CUT_NORMALIZE_PEAK,
  MAX_CUT_GAIN,
  MAX_CUT_GAP,
  MAX_CUT_LANES,
  MAX_CUT_ROWS,
  MAX_CUT_SOURCES,
  MIN_CUT_GAIN,
  MIN_CUT_GAP,
  MIN_CUT_PIECE,
  type ReferenceCutLimits,
} from "./referenceCutLimits";
import { createFilter, type CutFilterKind } from "./referenceCutFx";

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

/** 겹쳐 놓는 줄 번호 (1이 원래 줄, 1.1.0-beta.6) */
export type CutLane = 1 | 2 | 3;

export interface CutClip {
  readonly kind: "clip";
  readonly id: string;
  readonly source: string;
  /** 원본의 [start, end)초 */
  readonly start: number;
  readonly end: number;
  /** 놓는 줄 (없으면 1). 같은 줄의 조각끼리 목록 차례대로 맞대어 놓는다 */
  readonly lane?: CutLane;
  /** 조각 음량(dB, 0 이하). 없으면 0 */
  readonly gain?: number;
}

export interface CutGap {
  readonly kind: "gap";
  readonly id: string;
  /** 쉬는 길이(초) */
  readonly length: number;
  readonly lane?: CutLane;
}

export type CutPiece = CutClip | CutGap;

/** 줄마다 굽기 때 거는 손질 (1.1.0-beta.6). 굽기 때 한 번만 걸려 재생 부담이 없다 */
export interface CutLaneFx {
  /** 줄 음량(dB, 0 이하) */
  readonly gain?: number;
  /** 낮은 음 줄이기 (베이스 덜기, 150Hz 아래) */
  readonly lowCut?: true;
  /** 높은 음 줄이기 (3kHz 위) */
  readonly highCut?: true;
  /** 가운데 소리 줄이기 (가운데 놓인 노래·멜로디를 덜기, 스테레오 원본만) */
  readonly centerCut?: true;
}

export interface CutPlan {
  readonly sources: readonly CutSource[];
  readonly pieces: readonly CutPiece[];
  /** 줄 1·2·3의 손질 (없으면 손질 없음) */
  readonly lanes?: readonly (CutLaneFx | undefined)[];
  /** 크기 맞추기: 결과의 가장 큰 소리를 -1 dBFS로 (겹친 줄이 있으면 늘 한다) */
  readonly normalize?: true;
}

export const laneOf = (p: CutPiece): CutLane => p.lane ?? 1;
/** 원래 줄(1)의 조각만 (영상 따라가기·파형 띠 경계·원곡 자리 셈은 이 줄만 본다) */
export function mainPieces(plan: CutPlan): readonly CutPiece[] {
  return plan.pieces.some((p) => laneOf(p) !== 1) ? plan.pieces.filter((p) => laneOf(p) === 1) : plan.pieces;
}
/** 조각이 있는 줄 (차례대로) */
export function usedLanes(plan: CutPlan): CutLane[] {
  const set = new Set(plan.pieces.flatMap((p) => (p.kind === "clip" ? [laneOf(p)] : [])));
  return ([1, 2, 3] as const).filter((l) => set.has(l));
}
export function laneFx(plan: CutPlan, lane: CutLane): CutLaneFx {
  return plan.lanes?.[lane - 1] ?? {};
}
export function clampGain(db: number): number {
  return Number.isFinite(db) ? Math.max(MIN_CUT_GAIN, Math.min(MAX_CUT_GAIN, Math.round(db * 2) / 2)) : 0;
}
/** dB → 배율 */
export const gainOf = (db: number | undefined) => (db ? 10 ** (db / 20) : 1);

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

/** 구울 소리 길이(초) = 줄마다 조각 길이의 합 가운데 가장 긴 것 */
export function planLength(plan: CutPlan): number {
  const by = [0, 0, 0];
  for (const p of plan.pieces) by[laneOf(p) - 1]! += pieceLength(p);
  return Math.max(...by);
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
  return { ...plan, sources: same ? plan.sources : [...plan.sources, source], pieces: [...plan.pieces, clip] };
}

/** 이름·크기·고친 날이 모두 같으면 같은 파일 */
export function sameFile(a: Pick<CutSource, "name" | "size" | "lastModified">, b: Pick<CutSource, "name" | "size" | "lastModified">): boolean {
  return a.name === b.name && a.size !== undefined && a.size === b.size && a.lastModified === b.lastModified;
}

/** 원본을 빼면 그 원본의 조각도 함께 빠진다 */
export function removeSource(plan: CutPlan, id: string): CutPlan {
  return { ...plan, sources: plan.sources.filter((s) => s.id !== id), pieces: plan.pieces.filter((p) => p.kind === "gap" || p.source !== id) };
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

/** 조각·쉬는 구간을 다른 줄로 (1이면 lane 칸을 지운다) */
export function setPieceLane(plan: CutPlan, id: string, lane: CutLane): CutPlan {
  if (lane < 1 || lane > MAX_CUT_LANES) return plan;
  return mapPiece(plan, id, (p) => {
    const { lane: _old, ...rest } = p;
    return lane === 1 ? (rest as CutPiece) : ({ ...rest, lane } as CutPiece);
  });
}

export function setClipGain(plan: CutPlan, id: string, db: number): CutPlan {
  const g = clampGain(db);
  return mapPiece(plan, id, (p) => {
    if (p.kind !== "clip") return p;
    const { gain: _old, ...rest } = p;
    return g === 0 ? rest : { ...rest, gain: g };
  });
}

/** 줄 손질 바꾸기. 빈 손질은 지운다 */
export function setLaneFx(plan: CutPlan, lane: CutLane, change: { gain?: number; lowCut?: boolean; highCut?: boolean; centerCut?: boolean }): CutPlan {
  const now = laneFx(plan, lane);
  const gain = change.gain !== undefined ? clampGain(change.gain) : (now.gain ?? 0);
  const pick = (k: "lowCut" | "highCut" | "centerCut") => change[k] ?? now[k] === true;
  const fx: CutLaneFx = { ...(gain !== 0 ? { gain } : {}), ...(pick("lowCut") ? { lowCut: true } : {}), ...(pick("highCut") ? { highCut: true } : {}), ...(pick("centerCut") ? { centerCut: true } : {}) };
  const lanes = [0, 1, 2].map((i) => (i === lane - 1 ? fx : plan.lanes?.[i]));
  const empty = (f: CutLaneFx | undefined) => !f || Object.keys(f).length === 0;
  const { lanes: _old, ...rest } = plan;
  return lanes.every(empty) ? rest : { ...rest, lanes: lanes.map((f) => (empty(f) ? undefined : f)) };
}

export function setNormalize(plan: CutPlan, on: boolean): CutPlan {
  const { normalize: _old, ...rest } = plan;
  return on ? { ...rest, normalize: true } : rest;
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
  for (const p of mainPieces(plan)) {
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
  for (const p of mainPieces(plan)) {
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
  for (const p of mainPieces(plan)) {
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
  readonly lane: CutLane;
  /** 결과에서 시작 프레임 */
  readonly at: number;
  readonly count: number;
  /** 원본에서 시작 프레임 (쉬는 구간은 0) */
  readonly from: number;
}

/** 조각마다 결과의 몇 번째 프레임부터 몇 프레임인지. 합이 결과 길이다 (조각마다 반올림하므로 샘플 단위로 정확히 맞는다) */
export function frameLayout(plan: CutPlan, rate: number): { readonly pieces: readonly PieceFrames[]; readonly total: number } {
  const out: PieceFrames[] = [];
  const ats = [0, 0, 0];
  for (const piece of plan.pieces) {
    const lane = laneOf(piece);
    const at = ats[lane - 1]!;
    if (piece.kind === "gap") {
      const count = Math.round(piece.length * rate);
      out.push({ piece, lane, at, count, from: 0 });
      ats[lane - 1] = at + count;
    } else {
      const from = Math.round(piece.start * rate);
      const count = Math.max(0, Math.round(piece.end * rate) - from);
      out.push({ piece, lane, at, count, from });
      ats[lane - 1] = at + count;
    }
  }
  return { pieces: out, total: Math.max(...ats) };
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

/** 조각 하나를 섞는 법: 배율(줄 음량 × 조각 음량 × 겹친 줄 여유), 결과에 더할지, 줄 손질 */
export interface ClipMix {
  readonly gain: number;
  /** 겹친 줄이 있으면 결과에 더한다 (없으면 덮어쓴다) */
  readonly add: boolean;
  readonly fx?: CutLaneFx;
}

export const PLAIN_MIX: ClipMix = { gain: 1, add: false };

/**
 * 조각의 섞는 법. lanes: 조각이 있는 줄 수. 겹친 줄이 있으면 줄 수만큼 나눠 더해 넘치지 않게 하고,
 * 다 구운 뒤 크기 맞추기(normalizeWav)로 되돌린다
 */
export function clipMix(plan: CutPlan, piece: CutPiece, lanes: number): ClipMix {
  const fx = laneFx(plan, laneOf(piece));
  const gain = (gainOf(fx.gain) * gainOf(piece.kind === "clip" ? piece.gain : undefined)) / Math.max(1, lanes);
  return { gain, add: lanes > 1, ...(fx.lowCut || fx.highCut || fx.centerCut ? { fx } : {}) };
}

/** 원본 채널들의 i번째 프레임을 결과 채널 c로 섞는 함수 (가운데 소리 줄이기면 (L - R)/2를 두 채널에) */
function sampler(src: readonly Float32Array[], outChannels: 1 | 2, fx: CutLaneFx | undefined): (c: number, s: number) => number {
  if (fx?.centerCut && src.length >= 2) {
    const l = src[0]!;
    const r = src[1]!;
    return (_c, s) => (l[s]! - r[s]!) * 0.5;
  }
  const matrix = mixMatrix(src.length, outChannels);
  return (c, s) => {
    let x = 0;
    for (const [ch, w] of matrix[c]!) x += src[ch]![s]! * w;
    return x;
  };
}

/** 결과 채널마다 거르개 사슬 (손질이 없으면 그대로 돌려주는 함수) */
function filters(outChannels: 1 | 2, fx: CutLaneFx | undefined, rate: number): ((c: number, x: number) => number) {
  if (!fx?.lowCut && !fx?.highCut) return (_c, x) => x;
  const kinds: CutFilterKind[] = [...(fx.lowCut ? (["lowCut"] as const) : []), ...(fx.highCut ? (["highCut"] as const) : [])];
  const chains = Array.from({ length: outChannels }, () => kinds.map((k) => createFilter(k, rate)));
  return (c, x) => {
    let y = x;
    for (const f of chains[c]!) y = f.process(y);
    return y;
  };
}

/**
 * 조각 하나를 16비트 결과(채널이 섞인 Int16Array)에 적는다. src: 푼 원본 채널들.
 * 원본이 조금 짧게 풀렸으면(길이 차이) 모자란 자리는 0으로 둔다. mix.add면 이미 적힌 소리에 더한다 (넘치면 끝값에서 멈춤)
 */
export function writeClip(out: Int16Array, outChannels: 1 | 2, frames: PieceFrames, src: readonly Float32Array[], rate: number, mix: ClipMix = PLAIN_MIX): void {
  const read = sampler(src, outChannels, mix.fx);
  const filter = filters(outChannels, mix.fx, rate);
  const fade = fadeFrames(frames.count, rate);
  const length = src[0]?.length ?? 0;
  for (let i = 0; i < frames.count; i++) {
    const s = frames.from + i;
    if (s >= length) break;
    const g = fadeGain(i, frames.count, fade) * mix.gain;
    const base = (frames.at + i) * outChannels;
    for (let c = 0; c < outChannels; c++) {
      const x = filter(c, read(c, s)) * g;
      out[base + c] = mix.add ? toInt16(out[base + c]! / 32767 + x) : toInt16(x);
    }
  }
}

/** 듣기용(이음매·겹친 자리 듣기): 조각 하나를 실수 결과 채널에 적는다 (mix.add면 더한다) */
export function writeClipFloat(out: readonly Float32Array[], frames: PieceFrames, src: readonly Float32Array[], rate: number, mix: ClipMix = PLAIN_MIX): void {
  const outChannels = out.length === 1 ? 1 : 2;
  const read = sampler(src, outChannels, mix.fx);
  const filter = filters(outChannels, mix.fx, rate);
  const fade = fadeFrames(frames.count, rate);
  const length = src[0]?.length ?? 0;
  for (let i = 0; i < frames.count; i++) {
    const s = frames.from + i;
    if (s >= length) break;
    const g = fadeGain(i, frames.count, fade) * mix.gain;
    for (let c = 0; c < outChannels; c++) {
      const x = filter(c, read(c, s)) * g;
      out[c]![frames.at + i] = mix.add ? out[c]![frames.at + i]! + x : x;
    }
  }
}

/** 크기 맞추기를 할지: 고른 경우와 겹친 줄이 있을 때 (줄 수만큼 낮춰 더했으므로) */
export function needsNormalize(plan: CutPlan): boolean {
  return plan.normalize === true || usedLanes(plan).length > 1;
}

/** 16비트 결과의 가장 큰 소리를 target(-1 dBFS)으로 맞춘다. 돌려주는 값은 곱한 배율 (소리가 없으면 1) */
export function normalizeWav(data: Int16Array, target = CUT_NORMALIZE_PEAK): number {
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const v = Math.abs(data[i]!);
    if (v > peak) peak = v;
  }
  if (peak === 0) return 1;
  const k = (target * 32767) / peak;
  if (Math.abs(k - 1) < 1e-3) return 1;
  for (let i = 0; i < data.length; i++) data[i] = toInt16((data[i]! / 32767) * k);
  return k;
}

/** 실수 결과(듣기용)를 같은 규칙으로 맞춘다 */
export function normalizeFloat(out: readonly Float32Array[], target = CUT_NORMALIZE_PEAK): void {
  let peak = 0;
  for (const ch of out) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]!));
  if (peak === 0) return;
  const k = target / peak;
  for (const ch of out) for (let i = 0; i < ch.length; i++) ch[i] = ch[i]! * k;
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
  const before = seamBefore(plan, row);
  const a = before === undefined ? undefined : plan.pieces[before];
  const b = plan.pieces[row];
  if (!a || !b || (a.kind === "gap" && b.kind === "gap")) return undefined;
  const lane = laneOf(b);
  const strip = (p: CutPiece): CutPiece => {
    const { lane: _l, ...rest } = p;
    return rest as CutPiece;
  };
  const tail: CutPiece = strip(a.kind === "gap" ? { ...a, length: Math.min(a.length, span) } : { ...a, start: Math.max(a.start, a.end - span) });
  const head: CutPiece = strip(b.kind === "gap" ? { ...b, length: Math.min(b.length, span) } : { ...b, end: Math.min(b.end, b.start + span) });
  const fx = laneFx(plan, lane);
  return { sources: plan.sources, pieces: [tail, head], ...(Object.keys(fx).length > 0 ? { lanes: [fx] } : {}) };
}

/** row 줄 앞에서 같은 줄에 놓인 바로 앞 조각의 번호 (이음매). 없으면 undefined */
export function seamBefore(plan: CutPlan, row: number): number | undefined {
  const b = plan.pieces[row];
  if (!b) return undefined;
  for (let i = row - 1; i >= 0; i--) if (laneOf(plan.pieces[i]!) === laneOf(b)) return i;
  return undefined;
}

/** 조각이 결과에서 시작하는 초 (그 줄 안에서) */
export function pieceStartAt(plan: CutPlan, id: string): number | undefined {
  const pos = [0, 0, 0];
  for (const p of plan.pieces) {
    const l = laneOf(p) - 1;
    if (p.id === id) return pos[l];
    pos[l]! += pieceLength(p);
  }
  return undefined;
}

/**
 * 결과의 [from, to)초만 잘라 낸 작은 목록 (겹친 자리 들어 보기). 줄마다 그 구간에 걸친 조각을 잘라 넣고,
 * 구간 처음과 조각 사이 빈 곳은 쉬는 구간으로 채운다. 줄 음량·손질·크기 맞추기는 그대로 둔다
 */
export function windowPlan(plan: CutPlan, from: number, to: number): CutPlan {
  const pieces: CutPiece[] = [];
  const pos = [0, 0, 0];
  const cursor = [from, from, from];
  for (const p of plan.pieces) {
    const l = laneOf(p) - 1;
    const start = pos[l]!;
    const len = pieceLength(p);
    pos[l] = start + len;
    const a = Math.max(from, start);
    const b = Math.min(to, start + len);
    if (b - a <= 1e-6 || p.kind === "gap") continue;
    if (a - cursor[l]! > 1e-6) pieces.push({ kind: "gap", id: cutId("p"), length: a - cursor[l]!, ...(p.lane ? { lane: p.lane } : {}) });
    pieces.push({ ...p, id: cutId("p"), start: p.start + (a - start), end: p.start + (b - start) });
    cursor[l] = b;
  }
  return { sources: plan.sources, pieces, ...(plan.lanes ? { lanes: plan.lanes } : {}), ...(plan.normalize ? { normalize: true as const } : {}) };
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

/**
 * 판 2 (1.1.0-beta.6): 겹친 줄(l)·조각 음량(gn)·줄 손질(fx)·크기 맞추기(nm)를 더한다. 이런 것이 없는 목록은 판 1로 적어
 * 옛 앱도 그대로 다시 고칠 수 있게 한다. 판 1만 아는 옛 앱은 판 2 목록을 "목록 없는 보통 .wav"로 다뤄 소리만 쓴다
 */
interface CutListV2 extends Omit<CutListV1, "v" | "pieces"> {
  readonly v: 2;
  readonly pieces: readonly ({ readonly s: number; readonly a: number; readonly b: number; readonly l?: 2 | 3; readonly gn?: number } | { readonly g: number; readonly l?: 2 | 3 })[];
  readonly fx?: readonly ({ readonly gn?: number; readonly lc?: 1; readonly hc?: 1; readonly cc?: 1 } | null)[];
  readonly nm?: 1;
}

/** 판 2 칸이 필요한지 */
function needsV2(plan: CutPlan): boolean {
  return plan.normalize === true || (plan.lanes?.some((f) => !!f && Object.keys(f).length > 0) ?? false) || plan.pieces.some((p) => p.lane !== undefined || (p.kind === "clip" && !!p.gain));
}

export function encodeCutList(plan: CutPlan): Uint8Array {
  const index = new Map(plan.sources.map((s, i) => [s.id, i]));
  const round = (x: number) => Math.round(x * 1e6) / 1e6;
  const sources = plan.sources.map((s) => ({ name: s.name, duration: round(s.duration), ...(s.video ? { vd: 1 as const } : {}) }));
  if (!needsV2(plan)) {
    const list: CutListV1 = {
      v: 1,
      app: "BiNote",
      sources,
      pieces: plan.pieces.map((p) => (p.kind === "gap" ? { g: round(p.length) } : { s: index.get(p.source) ?? -1, a: round(p.start), b: round(p.end) })),
    };
    return new TextEncoder().encode(JSON.stringify(list));
  }
  const lane = (p: CutPiece) => (p.lane && p.lane !== 1 ? { l: p.lane } : {});
  const list: CutListV2 = {
    v: 2,
    app: "BiNote",
    sources,
    pieces: plan.pieces.map((p) =>
      p.kind === "gap" ? { g: round(p.length), ...lane(p) } : { s: index.get(p.source) ?? -1, a: round(p.start), b: round(p.end), ...lane(p), ...(p.gain ? { gn: p.gain } : {}) },
    ),
    ...(plan.lanes ? { fx: plan.lanes.map((f) => (f && Object.keys(f).length > 0 ? { ...(f.gain ? { gn: f.gain } : {}), ...(f.lowCut ? { lc: 1 as const } : {}), ...(f.highCut ? { hc: 1 as const } : {}), ...(f.centerCut ? { cc: 1 as const } : {}) } : null)) } : {}),
    ...(plan.normalize ? { nm: 1 as const } : {}),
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
  const r = raw as Partial<Omit<CutListV2, "v">> & { v?: unknown };
  if ((r.v !== 1 && r.v !== 2) || !Array.isArray(r.sources) || !Array.isArray(r.pieces)) return undefined;
  const v2 = r.v === 2;
  const laneIn = (x: unknown): { lane?: CutLane } => (v2 && (x === 2 || x === 3) ? { lane: x } : {});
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
      pieces.push({ kind: "gap", id: cutId("p"), length: clampGap(p.g), ...laneIn(p.l) });
      continue;
    }
    const src = typeof p.s === "number" ? sources[p.s] : undefined;
    if (!src || typeof p.a !== "number" || typeof p.b !== "number" || !(p.a >= 0 && p.b > p.a && p.b <= src.duration + 1e-3)) return undefined;
    const gain = v2 && typeof p.gn === "number" ? clampGain(p.gn) : 0;
    pieces.push({ kind: "clip", id: cutId("p"), source: src.id, start: p.a, end: Math.min(p.b, src.duration), ...laneIn(p.l), ...(gain ? { gain } : {}) });
  }
  let plan: CutPlan = { sources, pieces };
  if (v2 && Array.isArray(r.fx)) {
    for (const [i, f] of r.fx.slice(0, MAX_CUT_LANES).entries()) {
      if (!f || typeof f !== "object") continue;
      plan = setLaneFx(plan, (i + 1) as CutLane, { ...(typeof f.gn === "number" ? { gain: f.gn } : {}), lowCut: f.lc === 1, highCut: f.hc === 1, centerCut: f.cc === 1 });
    }
  }
  if (v2 && r.nm === 1) plan = setNormalize(plan, true);
  return plan;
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
