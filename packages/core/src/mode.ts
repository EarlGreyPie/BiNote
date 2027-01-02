import { add, cmp, eq, toFloat, ZERO, type Rat } from "./rat.js";
import { barBounds, firstBarNumber, type BarRange } from "./meter.js";
import { clampFifths, keyAt, keyTonic } from "./key.js";
import type { KeyEvent, Note, TimeSigEvent } from "./model.js";

/**
 * 장조·단조 바꾸기 (1.1 실험실 keyMode): 으뜸음은 그대로 두고 음계의 3·6·7번째 음만 반음씩 옮겨
 * 장조 곡을 같은 으뜸음의 단조로(또는 반대로) 바꾼다. 여기는 계산만 하고 곡은 바꾸지 않는다 (key.ts·lab.ts와 같은 방식).
 * 음 하나는 0 또는 반음 하나만 움직인다: 단조로 갈 때는 아래로만, 장조로 갈 때는 위로만.
 * 시간 값(시작·길이)·볼륨·이음줄은 건드리지 않으므로 음 개수와 리듬은 그대로다
 */

/** 장조·단조 */
export type KeyMode = "major" | "minor";
/** 장조 → 단조에서 고르는 단음계 종류 */
export type MinorKind = "natural" | "harmonic" | "melodic";
/** 으뜸음(음 번호 % 12)과 장·단 */
export interface ModeKey {
  readonly tonic: number;
  readonly mode: KeyMode;
}

/** 장조 → 단조: 내리는 자리 (으뜸음에서 몇 반음 위). 자연 3·6·7음, 화성 3·6음, 가락 3음만 (1단계는 오르내림을 가리지 않는다) */
const LOWER: Readonly<Record<MinorKind, readonly number[]>> = { natural: [4, 9, 11], harmonic: [4, 9], melodic: [4] };
/** 단조 → 장조: 올리는 자리 (내려가 있는 3·6·7음). 이미 올라가 있는 6·7음(9·11)은 그대로 */
const RAISE: readonly number[] = [3, 8, 10];
/** 장음계 */
const MAJOR_SCALE: readonly number[] = [0, 2, 4, 5, 7, 9, 11];
/** 단조 곡에서 "음계 안"으로 보는 음: 자연단음계 + 이끎음(올린 7음, 단조 곡에서 거의 늘 쓴다) */
const MINOR_SCALE: readonly number[] = [0, 2, 3, 5, 7, 8, 10, 11];

const pc = (x: number) => ((x % 12) + 12) % 12;

/** 반대 쪽 장·단 */
export function otherMode(mode: KeyMode): KeyMode {
  return mode === "major" ? "minor" : "major";
}

/**
 * 음 하나의 새 높이. from은 지금 조의 장·단이고, 반대 쪽으로 바꾼다 (장조면 minorKind 단음계로, 단조면 장조로).
 * 바뀌지 않는 음은 그대로 돌려주고, 0~127을 넘으면 undefined
 */
export function modeShift(pitch: number, tonic: number, from: KeyMode, minorKind: MinorKind = "natural"): number | undefined {
  const degree = pc(pitch - tonic);
  const step = from === "major" ? (LOWER[minorKind].includes(degree) ? -1 : 0) : RAISE.includes(degree) ? 1 : 0;
  const out = pitch + step;
  return out >= 0 && out <= 127 ? out : undefined;
}

/** 음이 이 조의 음계에 드는지 (단조는 자연단음계 + 이끎음) */
export function inModeScale(pitch: number, key: ModeKey): boolean {
  return (key.mode === "major" ? MAJOR_SCALE : MINOR_SCALE).includes(pc(pitch - key.tonic));
}

/** 고른 조의 음계에 드는 음의 비율 (0~1, 음 개수로 센다). 음이 없으면 undefined */
export function scaleShare(notes: readonly { readonly pitch: number }[], key: ModeKey): number | undefined {
  if (notes.length === 0) return undefined;
  return notes.filter((n) => inModeScale(n.pitch, key)).length / notes.length;
}

/**
 * 으뜸음과 장·단에서 조표 (올림표 +, 내림표 −). 항상 ♭5에서 #6 사이에서 고른다:
 * 내림표가 5개를 넘게 되는 조는 같은 소리의 올림표 조로 적는다 (내림라장조의 같은 으뜸음 단조 ♭8 → 올림다단조 #4)
 */
export function fifthsOf(tonic: number, mode: KeyMode): number {
  // 단조는 나란한 장조(단3도 위)의 조표. 장조 으뜸음 t의 조표 f는 f×7 ≡ t (mod 12), 7×7 ≡ 1이라 f ≡ 7t
  const major = mode === "major" ? pc(tonic) : pc(tonic + 3);
  const f = (major * 7) % 12;
  return f > 6 ? f - 12 : f;
}

/** 조표 하나가 뜻하는 장조 또는 나란한 단조의 으뜸음 */
export function tonicOfFifths(fifths: number, mode: KeyMode): number {
  const major = keyTonic(fifths);
  return mode === "major" ? major : pc(major + 9);
}

/** 조 추정 점수 하나 */
export interface KeyGuess extends ModeKey {
  /** 음 이름 분포와 조 모양의 닮은 정도 (−1~1, 클수록 닮음) */
  readonly score: number;
}

// 널리 쓰는 조 추정 방법(음 이름별 길이 분포와 조마다의 음 비중 모양의 상관)에 쓰는 모양. 으뜸음 자리부터
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

/** 두 분포의 상관 (−1~1). 한쪽이 모두 같은 값이면 0 */
export function correlation(a: readonly number[], b: readonly number[]): number {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i]! - ma) * (b[i]! - mb);
    da += (a[i]! - ma) ** 2;
    db += (b[i]! - mb) ** 2;
  }
  return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db);
}

/**
 * 조 후보를 점수 순으로. 음 이름 12개마다 길이를 Rat으로 더한 뒤 점수 계산에서만 실수로 바꾼다.
 * hintFifths(그 자리에 정해 둔 조표)가 있으면 그 조표의 장조와 나란한 단조 둘만 (사용자가 정한 조표를 추정이 뒤집지 않는다).
 * 없으면 24개. 음이 없으면 점수는 모두 0이고 장조(조표가 있으면 그 장조, 없으면 C장조)가 먼저다
 */
export function guessKeys(notes: readonly { readonly pitch: number; readonly dur: Rat }[], hintFifths?: number): KeyGuess[] {
  const sums: Rat[] = Array.from({ length: 12 }, () => ZERO);
  for (const n of notes) sums[pc(n.pitch)] = add(sums[pc(n.pitch)]!, n.dur);
  const hist = sums.map(toFloat);
  const keys: ModeKey[] =
    hintFifths !== undefined
      ? [
          { tonic: tonicOfFifths(hintFifths, "major"), mode: "major" },
          { tonic: tonicOfFifths(hintFifths, "minor"), mode: "minor" },
        ]
      : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].flatMap((t) => [
          { tonic: t, mode: "major" as const },
          { tonic: t, mode: "minor" as const },
        ]);
  const scored = keys.map((k) => {
    const shape = k.mode === "major" ? MAJOR_PROFILE : MINOR_PROFILE;
    const rotated = hist.map((_, i) => shape[pc(i - k.tonic)]!);
    return { ...k, score: correlation(hist, rotated) };
  });
  // 같은 점수면 처음 차례(장조 먼저, C부터)를 지킨다
  return scored.map((k, i) => ({ k, i })).sort((a, b) => b.k.score - a.k.score || a.i - b.i).map((x) => x.k);
}

/** 조표 구간 하나의 으뜸음 (at = 그 구간 시작. 음은 시작 자리로 구간을 찾는다) */
export interface ModeSegment {
  readonly at: Rat;
  readonly tonic: number;
}

export interface ModeChangeOptions {
  /** 구간마다 으뜸음 (시작 순이 아니어도 된다). 첫 구간보다 앞 음은 첫 구간을 따른다 */
  readonly segments: readonly ModeSegment[];
  /** 지금 조의 장·단 (반대 쪽으로 바꾼다) */
  readonly mode: KeyMode;
  readonly minorKind: MinorKind;
  /** 바꿀 음 id (없으면 모두) */
  readonly picked?: ReadonlySet<string>;
}

export interface ModeChangePlan {
  /** 바꾼 뒤 트랙 음 (바뀌지 않은 음은 같은 객체) */
  readonly notes: Note[];
  /** 바뀐 음 id */
  readonly changedIds: string[];
  /** 고른 음 가운데 그 조 음계 밖 음 (그대로 둔다) */
  readonly outOfScale: number;
  /** 0~127을 넘어 바꿀 수 없는 음 */
  readonly invalid: number;
}

/** 시작 자리가 든 구간 (첫 구간보다 앞이면 첫 구간) */
function segmentAt(sorted: readonly ModeSegment[], at: Rat): ModeSegment | undefined {
  let found = sorted[0];
  for (const s of sorted) if (cmp(s.at, at) <= 0) found = s;
  return found;
}

/**
 * 트랙 하나의 음을 바꾼 결과와 숫자. 음마다 시작 자리 구간의 으뜸음으로 modeShift.
 * & 사슬에서 같은 높이를 이어 받는 뒷음은 사슬 앞 음의 구간을 따라, 조표 경계를 넘는 사슬도 갈라지지 않는다.
 * 높이가 다른 음을 이은 사슬(슬라이드)은 음마다 따로 바꾼다
 */
export function planModeChange(notes: readonly Note[], options: ModeChangeOptions): ModeChangePlan {
  const segments = [...options.segments].sort((a, b) => cmp(a.at, b.at));
  const byId = new Map<string, Note>();
  const changedIds: string[] = [];
  let outOfScale = 0;
  let invalid = 0;
  let prev: Note | undefined;
  let prevTonic: number | undefined;
  for (const n of [...notes].sort((a, b) => cmp(a.start, b.start))) {
    const held = prev !== undefined && prev.tie === "next" && prev.pitch === n.pitch && eq(add(prev.start, prev.dur), n.start);
    const tonic = held && prevTonic !== undefined ? prevTonic : segmentAt(segments, n.start)?.tonic;
    prev = n;
    prevTonic = tonic;
    if (tonic === undefined || (options.picked && !options.picked.has(n.id))) continue;
    if (!inModeScale(n.pitch, { tonic, mode: options.mode })) outOfScale++;
    const pitch = modeShift(n.pitch, tonic, options.mode, options.minorKind);
    if (pitch === undefined) {
      invalid++;
      continue;
    }
    if (pitch === n.pitch) continue;
    byId.set(n.id, { ...n, pitch });
    changedIds.push(n.id);
  }
  return { notes: notes.map((n) => byId.get(n.id) ?? n), changedIds, outOfScale, invalid };
}

/**
 * 바꾸고 나서 새로 같은 높이가 된 자리 수. 트랙마다 이웃한 두 음(시작 순)과, 다른 트랙에서 같은 자리에 시작하는 음을 본다.
 * before·after는 트랙 차례가 같고, 음은 id로 맞춘다 (음 개수는 그대로라 같은 id가 있다)
 */
export function newUnisons(before: readonly (readonly Note[])[], after: readonly (readonly Note[])[]): number {
  let count = 0;
  const pitchAfter = new Map<string, number>();
  for (const list of after) for (const n of list) pitchAfter.set(n.id, n.pitch);
  const now = (n: Note) => pitchAfter.get(n.id) ?? n.pitch;
  // 트랙 안 이웃한 음
  for (const list of before) {
    const sorted = [...list].sort((a, b) => cmp(a.start, b.start));
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1]!;
      const b = sorted[i]!;
      if (a.pitch !== b.pitch && now(a) === now(b)) count++;
    }
  }
  // 다른 트랙의 같은 자리 음: 그 자리 높이 가짓수가 줄어든 만큼
  const groups = new Map<string, Note[]>();
  for (const list of before) for (const n of list) {
    const key = `${n.start.n}/${n.start.d}`;
    const g = groups.get(key);
    if (g) g.push(n);
    else groups.set(key, [n]);
  }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const was = new Set(g.map((n) => n.pitch)).size;
    const is = new Set(g.map(now)).size;
    if (is < was) count += was - is;
  }
  return count;
}

export interface ModeKeysOptions {
  /** 바꾼 마디 (없으면 곡 전체) */
  readonly ranges?: readonly BarRange[];
  readonly timeSig: readonly TimeSigEvent[];
  /** 곡 끝. 마디 범위가 여기까지 닿으면 뒤에 옛 조표를 다시 넣지 않는다 */
  readonly end: Rat;
  /** 옛 조표 구간(at이 든 구간)의 새 조표 */
  readonly newFifths: (at: Rat) => number;
}

/** 조표 목록을 위치 순으로 정리: 같은 자리는 뒤에 적은 것, 앞 조표와 같은 값(곡 처음 다장조 포함)은 뺀다 */
function tidyKeys(keys: readonly KeyEvent[]): KeyEvent[] {
  const byAt = new Map<string, KeyEvent>();
  for (const k of keys) byAt.set(`${k.at.n}/${k.at.d}`, k);
  const sorted = [...byAt.values()].sort((a, b) => cmp(a.at, b.at));
  const out: KeyEvent[] = [];
  let now = 0;
  for (const k of sorted) {
    const f = clampFifths(k.fifths);
    if (f === now) continue;
    out.push(f === k.fifths ? k : { ...k, fifths: f });
    now = f;
  }
  return out;
}

/**
 * 장조·단조 바꾸기에 맞춘 새 Song.keys (곡 전체 트랙을 바꿀 때만 쓴다).
 * - 마디 범위가 없으면: 모든 조표 구간을 새 조표로. 조표가 없던 곡은 곡 처음에 하나 넣는다
 * - 마디 범위가 있으면: 이어진 마디 묶음마다 첫 마디 앞에 새 조표, 안의 조표는 새 조표로, 끝 마디 뒤에 옛 조표를 다시 넣는다.
 *   이미 그 자리에 조표가 있으면 겹쳐 넣지 않고, 범위가 곡 끝까지면 뒤 조표는 넣지 않는다
 */
export function changeKeysForMode(keys: readonly KeyEvent[] | undefined, options: ModeKeysOptions): KeyEvent[] {
  const old = [...(keys ?? [])].sort((a, b) => cmp(a.at, b.at));
  const renew = (k: KeyEvent): KeyEvent => ({ ...k, fifths: options.newFifths(k.at) });
  if (!options.ranges) {
    const starts = old.some((k) => cmp(k.at, ZERO) === 0) ? [] : [{ at: ZERO, fifths: 0 } as KeyEvent];
    return tidyKeys([...starts, ...old].map(renew));
  }
  // 이어진 마디 묶음을 [from, to) 자리로 (to가 없으면 곡 끝까지)
  const spans: { from: Rat; to: Rat | undefined }[] = [];
  const first = firstBarNumber(options.timeSig);
  for (const [a, b] of [...options.ranges].sort((x, y) => x[0] - y[0])) {
    // 못갖춘마디가 없는 곡의 0번 마디처럼 첫 마디 앞 번호는 뺀다
    if (b < first) continue;
    const from = barBounds(options.timeSig, Math.max(first, a))[0];
    if (cmp(from, options.end) >= 0) continue;
    const endRat = b === Infinity ? undefined : barBounds(options.timeSig, b)[1];
    const to = endRat && cmp(endRat, options.end) < 0 ? endRat : undefined;
    const last = spans[spans.length - 1];
    if (last && (last.to === undefined || cmp(from, last.to) <= 0)) {
      if (last.to !== undefined && (to === undefined || cmp(to, last.to) > 0)) last.to = to;
      continue;
    }
    spans.push({ from, to });
  }
  const inside = (at: Rat) => spans.some((s) => cmp(at, s.from) >= 0 && (s.to === undefined || cmp(at, s.to) < 0));
  const out: KeyEvent[] = old.filter((k) => !inside(k.at));
  for (const s of spans) {
    const here = old.find((k) => eq(k.at, s.from));
    out.push(here ? renew(here) : { at: s.from, fifths: options.newFifths(s.from) });
    for (const k of old) if (cmp(k.at, s.from) > 0 && (s.to === undefined || cmp(k.at, s.to) < 0)) out.push(renew(k));
    if (s.to !== undefined && !old.some((k) => eq(k.at, s.to!))) out.push({ at: s.to, fifths: keyAt(old, s.to) });
  }
  return tidyKeys(out);
}
