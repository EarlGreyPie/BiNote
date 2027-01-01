import { add, cmp, div, mul, rat, sub, type Rat } from "./rat.js";
import type { Note, Song } from "./model.js";
import { joinsPitches, tieCrosses, fallsSilent, foldPitch, soundingRangeOf, type GameProfile } from "./profile.js";
import { gameLengths, shortestLength, type LengthLimit } from "./note-length.js";
import { replaceNotes, tieChains } from "./note-edit.js";
import { tieTroubles } from "./tie-crossing.js";
import { positionToSeconds } from "./time.js";
import { isOnePiece, sampleCutChains, writable } from "./slide.js";

/**
 * 기타 벤딩(초킹): 게임 MML에는 피치 벤드가 없으므로 반음 걸음을 &로 이어 흉내 낸다. 높이가 다른 음을 &로 이으면
 * 게임은 다시 치지 않고 높이만 짧게 미끄러지듯 바꾼다(실측). 그래서 빠른 벤딩은 그럴듯하고, 느리면 계단이 들려 슬라이드처럼 된다.
 * 반음보다 좁은 벤딩은 낼 수 없다. 결과만 계산하고 곡은 바꾸지 않는다 (슬라이드 엔진의 부품을 함께 쓴다)
 */

/** 올리기 / 올렸다 내리기 / 미리 올려 내리기 */
export type BendShape = "up" | "release" | "prebend";
export const BEND_SHAPES: readonly BendShape[] = ["up", "release", "prebend"];

/** 빠르기 프리셋: 한 걸음 목표 시간 (그 자리 템포에서 가장 가까운 게임 길이를 고른다) */
export type BendSpeed = "fast" | "normal" | "slow";
export const BEND_SPEED_MS: Readonly<Record<BendSpeed, number>> = { fast: 30, normal: 60, slow: 120 };
/** 한 걸음이 이보다 길면 계단이 또렷해 슬라이드와 구별되지 않는다 (창에 한 줄 알린다) */
export const BEND_SLOW_MS = 100;

export interface BendOptions {
  readonly shape: BendShape;
  /** 폭 (반음 수 1~4: 반음·온음·한음 반·두 음) */
  readonly semitones: number;
  /** 고른 음의 높이가 벤딩한 높이(들리는 음)인지, 벤딩 전 높이(누른 프렛)인지 */
  readonly picked: "bent" | "base";
  /** 한 걸음: 빠르기 프리셋(템포를 본다) 또는 직접 고른 길이 */
  readonly speed: BendSpeed | Rat;
  /** 올리기 전에 벤딩 전 높이로 머무는 길이 (늦은 벤딩). 없으면 한 걸음만큼 (바로) */
  readonly hold?: Rat;
  /** 올렸다 내리기·미리 올려 내리기에서 내리기 시작하는 자리: 음 길이의 몇 분의 몇, 또는 음 시작부터의 길이 */
  readonly release: { readonly fraction: Rat } | { readonly length: Rat };
  /** 음색 경계를 넘을 때: 그대로 잇고 알린다 / 그 음은 건너뛴다 */
  readonly zones: "keep" | "skip";
  /** 트랙이 실제로 소리 내는 악기 (음역 접기·샘플 길이·음색 경계) */
  readonly instrument: string;
  readonly locked?: ReadonlySet<string>;
  /** 이 길이를 게임 길이로 정확히 쓸 수 있는지 (출력기와 같은 판정). 없으면 한 토막을 큰 것부터 채워 본다 */
  readonly canWrite?: (dur: Rat) => boolean;
  /** 새 음을 놓을 타브 줄 (고른 음이 보이는 줄). 없으면 고른 음에 적어 둔 줄 */
  readonly stringOf?: (note: Note) => number | undefined;
}

export interface BendSkipped {
  /** 앞 음에서 &로 이어 받은 음이거나, 뒤로 이어지는 &가 높이를 바꾸게 되는 음 */
  readonly tied: number;
  /** 음이 짧아 걸음과 머무는 토막이 들어가지 않음 */
  readonly short: number;
  /** 남는 길이를 게임 길이로 정확히 쓸 수 없음 */
  readonly unsplittable: number;
  /** 음색 경계를 넘어 건너뜀 (zones = skip) */
  readonly zone: number;
  /** 높이가 음 범위(0~127) 밖이거나 & 높이 차 한도를 넘음 */
  readonly range: number;
}

export interface BendResult {
  /** 바뀐 트랙과 그 트랙 음 전체 */
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 만든 벤딩 수 */
  readonly made: number;
  /** 만든 사슬의 음 id. 적용 뒤 고른 음으로 쓴다 */
  readonly chain: readonly string[];
  readonly skipped: BendSkipped;
  /** 잠겨서 건너뛴 트랙 수 */
  readonly locked: number;
  /** 샘플 끝에 닿아 소리가 일찍 끊길 수 있는 사슬 수 */
  readonly sampleCut: number;
  /** 음색 경계를 &로 넘는 곳 수 (zones = keep) */
  readonly zoneCrossings: number;
  /** 그 가운데 게임에서 틀린 높이로 난다고 잰 곳 수 (tie-crossing.ts) */
  readonly zoneWrong: number;
  /** 음색 경계 바로 뒤 음 id (높이나 음색이 달라지는 음). 미리 보기 표시용 */
  readonly zoneAt: readonly string[];
  /** 프리셋 빠르기가 템포가 느려 게임 최단 길이보다 빠르게 걸을 수 없어 최단 길이로 걸은 벤딩 수 */
  readonly atFloor: number;
  /** 한 걸음이 BEND_SLOW_MS보다 길어 계단이 들릴 벤딩 수 */
  readonly slow: number;
  /** 만든 벤딩의 한 걸음 시간(ms) 가운데 가장 짧은 것과 긴 것 */
  readonly stepMs?: { readonly min: number; readonly max: number };
}

const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);

/**
 * canWrite가 없을 때의 판정: 잇단음이 아닌 길이(1·2·4·8…분과 점)만으로 큰 것부터 채워 본 뒤, 안 되면 슬라이드와 같은 판정.
 * (잇단음 길이부터 채우면 7/32 같은 보통 길이를 놓친다.) 창은 출력기와 같은 판정(canWrite)을 넘긴다
 */
function plainWritable(dur: Rat, limit: LengthLimit): boolean {
  const pieces = gameLengths(limit)
    .filter((g) => (g.length & (g.length - 1)) === 0)
    .map((g) => g.value)
    .sort((a, b) => cmp(b, a));
  let left = dur;
  for (let guard = 0; guard < 16 && cmp(left, rat(0)) > 0; guard++) {
    const p = pieces.find((x) => cmp(x, left) <= 0);
    if (!p) break;
    left = sub(left, p);
  }
  return cmp(left, rat(0)) === 0 || writable(dur, limit);
}

/** 고른 음 하나를 벤딩으로 바꾼 조각들 (높이·길이). 첫 조각이 원래 음 id를 이어 받는다 */
interface Piece {
  readonly pitch: number;
  readonly dur: Rat;
}

/**
 * 음 하나(길이 D)를 모양대로 조각낸다. 벤딩 전 높이 P, 폭 k, 걸음 s, 머묾 h, 내리는 자리 R(음 시작부터).
 * 써지지 않으면(짧음·나눌 수 없음) 까닭을 돌려준다
 */
function piecesOf(
  shape: BendShape,
  P: number,
  k: number,
  D: Rat,
  s: Rat,
  h: Rat,
  R: Rat | undefined,
  shortest: Rat,
  canWrite: (r: Rat) => boolean,
): Piece[] | "short" | "unsplittable" {
  const steps = (from: number, dir: number, count: number): Piece[] => Array.from({ length: count }, (_, i) => ({ pitch: from + dir * i, dur: s }));
  const ok = (r: Rat) => cmp(r, shortest) >= 0;
  let pieces: Piece[];
  if (shape === "up") {
    // P(머묾) & P+1 … P+k−1 (걸음) & P+k (나머지)
    const rest = sub(D, add(h, mul(s, rat(k - 1))));
    if (!ok(rest)) return "short";
    pieces = [{ pitch: P, dur: h }, ...steps(P + 1, 1, k - 1), { pitch: P + k, dur: rest }];
  } else if (shape === "release") {
    // P(머묾) & 올라가는 걸음 & P+k (내리는 자리까지) & 내려가는 걸음 & P (나머지)
    const peak = sub(R!, add(h, mul(s, rat(k - 1))));
    const rest = sub(sub(D, R!), mul(s, rat(k - 1)));
    if (!ok(peak) || !ok(rest)) return "short";
    pieces = [{ pitch: P, dur: h }, ...steps(P + 1, 1, k - 1), { pitch: P + k, dur: peak }, ...steps(P + k - 1, -1, k - 1), { pitch: P, dur: rest }];
  } else {
    // P+k (내리는 자리까지) & P+k−1 … P+1 (걸음) & P (나머지)
    const rest = sub(sub(D, R!), mul(s, rat(k - 1)));
    if (!ok(R!) || !ok(rest)) return "short";
    pieces = [{ pitch: P + k, dur: R! }, ...steps(P + k - 1, -1, k - 1), { pitch: P, dur: rest }];
  }
  if (pieces.some((p) => cmp(p.dur, shortest) < 0)) return "short";
  if (!pieces.every((p) => canWrite(p.dur))) return "unsplittable";
  return pieces;
}

/** 자리 at에서 길이 len이 몇 ms인지 (템포 바뀜을 따라) */
function msOf(song: Song, at: Rat, len: Rat): number {
  return (positionToSeconds(song.tempo, add(at, len)) - positionToSeconds(song.tempo, at)) * 1000;
}

/**
 * 프리셋 빠르기의 걸음 후보: 그 자리 템포에서 목표 시간에 가까운 순으로 한 토막 게임 길이 (최단 이상).
 * 가장 가까운 것이 나눌 수 없으면 다음 후보를 써 본다 (한 걸음은 늘 한 토막)
 */
function stepCandidates(song: Song, at: Rat, target: number, profile: GameProfile): { steps: Rat[]; atFloor: boolean } {
  const limit = profile.length;
  const shortest = shortestLength(limit);
  const seen = new Set<string>();
  const list: { r: Rat; ms: number }[] = [];
  for (const g of gameLengths(limit)) {
    // 흔한 길이만 (2의 거듭제곱 분음표와 그 3잇단, 점 없이): l33 같은 낯선 길이는 글이 읽기 어렵고 다른 음과 맞물리지 않는다
    const pow2 = (x: number) => (x & (x - 1)) === 0;
    if (g.dots !== 0 || !(pow2(g.length) || (g.length % 3 === 0 && pow2(g.length / 3)))) continue;
    if (cmp(g.value, shortest) < 0 || !isOnePiece(g.value, limit)) continue;
    const key = `${g.value.n}/${g.value.d}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ r: g.value, ms: msOf(song, at, g.value) });
  }
  // 로그 거리 (2배 느림과 2배 빠름을 같게 본다). 같으면 긴 쪽(글자가 적다)
  list.sort((a, b) => Math.abs(Math.log(a.ms / target)) - Math.abs(Math.log(b.ms / target)) || cmp(b.r, a.r));
  const atFloor = msOf(song, at, shortest) > target * 1.25;
  return { steps: list.map((x) => x.r), atFloor };
}

/** 한 트랙의 고른 음을 벤딩으로 (planBends가 트랙마다 부른다) */
function planTrack(
  song: Song,
  trackId: string,
  picked: readonly Note[],
  options: BendOptions,
  profile: GameProfile,
  newId: () => string,
  out: { skipped: Record<keyof BendSkipped, number>; zoneAt: string[]; chain: string[] },
): { notes?: Note[]; made: number; sampleCut: number; zoneCrossings: number; zoneWrong: number; atFloor: number; slow: number; ms: number[] } {
  const none = { made: 0, sampleCut: 0, zoneCrossings: 0, zoneWrong: 0, atFloor: 0, slow: 0, ms: [] as number[] };
  const track = song.tracks.find((t) => t.id === trackId);
  if (!track || picked.length === 0) return none;
  const limit = profile.length;
  const shortest = shortestLength(limit);
  const canWrite = options.canWrite ?? ((r: Rat) => plainWritable(r, limit));
  const range = soundingRangeOf(profile, options.instrument);
  const fold = (p: number) => foldPitch(p, range);
  const k = Math.max(1, Math.min(4, Math.round(options.semitones)));
  const sorted = [...track.notes].sort((a, b) => cmp(a.start, b.start));
  const indexOf = new Map(sorted.map((n, i) => [n.id, i]));
  const chainOf = new Map<string, Note[]>();
  for (const c of tieChains(sorted)) for (const n of c) chainOf.set(n.id, c);
  const ids = new Set(picked.map((n) => n.id));
  const changes = new Map<string, Note>();
  const touched: Note[][] = [];
  let made = 0;
  let zoneCrossings = 0;
  let zoneWrong = 0;
  let atFloor = 0;
  let slow = 0;
  const ms: number[] = [];
  /**
   * 내리는 자리 후보. 음 길이의 몇 분의 몇이 게임 길이로 안 떨어지면(4분음표의 1/3 등) 최단 길이 눈금으로 내리고 올린 자리도 써 본다.
   * 직접 고른 길이는 그대로. 올리기는 내리지 않는다
   */
  const releaseAt = (D: Rat, unit: Rat): (Rat | undefined)[] => {
    if (options.shape === "up") return [undefined];
    if (!("fraction" in options.release)) return [options.release.length];
    const R = mul(D, options.release.fraction);
    const q = div(R, unit);
    const down = mul(unit, rat(Math.floor(q.n / q.d)));
    const up = mul(unit, rat(Math.ceil(q.n / q.d)));
    return [R, ...(cmp(down, R) !== 0 ? [down, up] : [])];
  };
  for (const n of sorted) {
    if (!ids.has(n.id)) continue;
    const i = indexOf.get(n.id)!;
    const prev = sorted[i - 1];
    const next = sorted[i + 1];
    // 앞 음에서 이어 받은 음은 다시 치지 않으므로 벤딩을 시작할 수 없다
    if (prev && prev.tie === "next" && cmp(end(prev), n.start) === 0) {
      out.skipped.tied++;
      continue;
    }
    const P = options.picked === "bent" ? n.pitch - k : n.pitch;
    const last = options.shape === "up" ? P + k : P;
    const tiedOn = n.tie === "next" && !!next && cmp(end(n), next.start) === 0;
    // 뒤로 이어지는 원래 &는 마지막 조각이 물려받는다. 마지막 높이가 원래와 다르면 뒤 음과의 잇기가 바뀌므로 건너뛴다
    if (tiedOn && last !== n.pitch) {
      out.skipped.tied++;
      continue;
    }
    if (P < 0 || P + k > 127 || fallsSilent(n.pitch, Array.from({ length: k + 1 }, (_, i) => P + i), range)) {
      out.skipped.range++;
      continue;
    }
    // & 높이 차 한도: 사슬 첫 음(이 음) 기준으로 뒤로 이어지는 음까지
    const rest = tiedOn ? (chainOf.get(n.id) ?? [n]).slice((chainOf.get(n.id) ?? [n]).findIndex((x) => x.id === n.id) + 1) : [];
    const head = options.shape === "prebend" ? P + k : P;
    if ([P, P + k, ...rest.map((x) => x.pitch)].some((p) => Math.abs(fold(p) - fold(head)) > profile.tieBendLimit)) {
      out.skipped.range++;
      continue;
    }
    const crossing: number[] = [];
    for (let p = P; p < P + k; p++) if (tieCrosses(profile, options.instrument, p, p + 1)) crossing.push(p + 1);
    if (crossing.length > 0 && options.zones === "skip") {
      out.skipped.zone++;
      continue;
    }
    // 걸음 후보 (직접 고른 길이면 그것만)
    let floor = false;
    let candidates: Rat[];
    if (typeof options.speed === "string") {
      const c = stepCandidates(song, n.start, BEND_SPEED_MS[options.speed], profile);
      candidates = c.steps;
      floor = c.atFloor;
    } else candidates = [options.speed];
    let pieces: Piece[] | undefined;
    let step: Rat | undefined;
    let why: "short" | "unsplittable" = "short";
    for (const s of candidates) {
      const h = options.hold ?? s;
      for (const R of releaseAt(n.dur, shortest)) {
        const got = piecesOf(options.shape, P, k, n.dur, s, h, R, shortest, canWrite);
        if (typeof got !== "string") {
          pieces = got;
          step = s;
          break;
        }
        // 짧음보다 나눌 수 없음을 알린다 (다른 걸음·자리면 됐을 수 있다)
        if (got === "unsplittable") why = got;
      }
      if (pieces) break;
    }
    if (!pieces || !step) {
      out.skipped[why]++;
      continue;
    }
    const string = options.stringOf?.(n) ?? n.tabString;
    const tab = string !== undefined ? { tabString: string } : {};
    let at = n.start;
    const part: Note[] = pieces.map((p, j) => {
      const x: Note = {
        ...(j === 0 ? n : { id: newId(), vol: n.vol }),
        start: at,
        dur: p.dur,
        pitch: p.pitch,
        tie: j === pieces!.length - 1 ? n.tie : "next",
        ...tab,
      } as Note;
      at = add(at, p.dur);
      return x;
    });
    // 첫 음은 원래 음 그대로 다른 표시(lab 등)를 지닌다. 새 음은 표시 없이
    for (const x of part) changes.set(x.id, x);
    const zones = tieTroubles(profile, options.instrument, part);
    out.zoneAt.push(...zones.at);
    zoneCrossings += zones.crossings;
    zoneWrong += zones.wrong;
    if (floor) atFloor++;
    const stepMs = msOf(song, n.start, step);
    ms.push(stepMs);
    if (stepMs > BEND_SLOW_MS) slow++;
    out.chain.push(...part.map((x) => x.id));
    touched.push(part);
    made++;
  }
  if (made === 0) return none;
  const notes = replaceNotes(track.notes, changes, new Set(changes.keys()), joinsPitches(profile));
  return { notes, made, sampleCut: sampleCutChains(song, notes, touched, profile, options.instrument), zoneCrossings, zoneWrong, atFloor, slow, ms };
}

/**
 * 고른 음을 트랙마다 벤딩으로 바꾼다. 화음은 줄마다 이미 자기 트랙에 있으므로 줄마다 자기 트랙 안에서 벤딩한다
 * (트랙을 새로 만들지 않아 연주자 화음 수 한도를 넘지 않는다). 시간은 정확한 분수, 길이는 canWrite로 써지는 것만
 */
export function planBends(
  song: Song,
  picked: readonly Note[],
  options: Omit<BendOptions, "instrument"> & { readonly instrumentOf: (trackId: string) => string | undefined },
  profile: GameProfile,
  /** 새 음 id (그 음이 들어갈 트랙) */
  newId: (trackId: string) => string,
): BendResult {
  const ids = new Set(picked.map((n) => n.id));
  const out = { skipped: { tied: 0, short: 0, unsplittable: 0, zone: 0, range: 0 }, zoneAt: [] as string[], chain: [] as string[] };
  const changes: { trackId: string; notes: readonly Note[] }[] = [];
  let made = 0;
  let locked = 0;
  let sampleCut = 0;
  let zoneCrossings = 0;
  let zoneWrong = 0;
  let atFloor = 0;
  let slow = 0;
  const ms: number[] = [];
  for (const track of song.tracks) {
    const mine = track.notes.filter((n) => ids.has(n.id));
    if (mine.length === 0) continue;
    if (options.locked?.has(track.id)) {
      locked++;
      continue;
    }
    const r = planTrack(song, track.id, mine, { ...options, instrument: options.instrumentOf(track.id) ?? "" }, profile, () => newId(track.id), out);
    if (!r.notes) continue;
    changes.push({ trackId: track.id, notes: r.notes });
    made += r.made;
    sampleCut += r.sampleCut;
    zoneCrossings += r.zoneCrossings;
    zoneWrong += r.zoneWrong;
    atFloor += r.atFloor;
    slow += r.slow;
    ms.push(...r.ms);
  }
  return {
    changes,
    made,
    chain: out.chain,
    skipped: out.skipped,
    locked,
    sampleCut,
    zoneCrossings,
    zoneWrong,
    zoneAt: out.zoneAt,
    atFloor,
    slow,
    ...(ms.length > 0 ? { stepMs: { min: Math.min(...ms), max: Math.max(...ms) } } : {}),
  };
}

/** 타브에 글자로 쓰는 벤딩 사슬 하나 */
export interface BendMark {
  /** 사슬의 음 id (시간 순, 첫 음이 숫자 칸의 주인) */
  readonly ids: readonly string[];
  readonly shape: BendShape;
  /** 첫 음 높이에서 벤딩 전 높이까지 (보통 0, 미리 올려 내리기는 −폭) */
  readonly baseOffset: number;
  /** 폭 (반음) */
  readonly semitones: number;
}

/**
 * 곡에서 벤딩 기록이 붙은 사슬을 찾는다 (타브 글자 표기 `7b9`·`7b9r7`·`7pb9r7`용). 기록과 같은 모습(자리·길이·높이·잇기)으로
 * 남은 사슬만: 손으로 걸음을 고쳐 기록과 달라졌으면 넣지 않는다 (예전처럼 슬라이드 표기로 보인다). 첫 음 id → 표시
 */
export function bendMarks(song: Song): Map<string, BendMark> {
  const out = new Map<string, BendMark>();
  const records = (song.made ?? []).filter((r) => r.tool === "bend");
  if (records.length === 0) return out;
  // 기록마다 만든 때의 사슬: 기록의 after 음을 트랙마다 시간 순으로 놓고 &로 빈틈없이 이어진 묶음 (첫 음 id → 사슬)
  const byRecord = new Map<string, { notes: Map<string, Note>; chains: Map<string, readonly string[]> }>();
  for (const r of records) {
    const notes = new Map<string, Note>();
    const chains = new Map<string, readonly string[]>();
    for (const g of r.after) {
      const sorted = [...g.notes].sort((a, b) => cmp(a.start, b.start));
      let cur: Note[] = [];
      for (const n of sorted) {
        notes.set(n.id, n);
        const prev = cur.at(-1);
        if (prev && (prev.tie !== "next" || cmp(end(prev), n.start) !== 0)) {
          chains.set(cur[0]!.id, cur.map((x) => x.id));
          cur = [];
        }
        cur.push(n);
      }
      if (cur.length > 0) chains.set(cur[0]!.id, cur.map((x) => x.id));
    }
    byRecord.set(r.id, { notes, chains });
  }
  for (const track of song.tracks) {
    const sorted = [...track.notes].sort((a, b) => cmp(a.start, b.start));
    let i = 0;
    while (i < sorted.length) {
      const first = sorted[i]!;
      const rec = first.made !== undefined ? byRecord.get(first.made) : undefined;
      if (!rec) {
        i++;
        continue;
      }
      // 같은 기록이 붙고 &로 빈틈없이 이어진 음을 모은다
      const run = [first];
      while (i + run.length < sorted.length) {
        const a = run.at(-1)!;
        const b = sorted[i + run.length]!;
        if (a.tie !== "next" || cmp(end(a), b.start) !== 0 || b.made !== first.made) break;
        run.push(b);
      }
      i += run.length;
      // 만든 때의 사슬 전체가 그대로 남았을 때만 (걸음을 지웠거나 안쪽 &를 뗐으면 슬라이드 표기로)
      const want = rec.chains.get(first.id);
      const whole = !!want && want.length === run.length && want.every((id, j) => run[j]!.id === id);
      const same =
        whole &&
        run.every((n, j) => {
          const was = rec.notes.get(n.id)!;
          return cmp(was.start, n.start) === 0 && cmp(was.dur, n.dur) === 0 && was.pitch === n.pitch && (j === run.length - 1 || was.tie === n.tie);
        });
      if (!same || run.length < 2) continue;
      const mark = shapeOf(run.map((n) => n.pitch));
      if (mark) out.set(first.id, { ids: run.map((n) => n.id), ...mark });
    }
  }
  return out;
}

/** 높이 줄(같은 높이 토막 포함)이 벤딩 세 모양 가운데 어느 것인지. 반음씩 한쪽으로만 움직여야 한다 */
function shapeOf(pitches: readonly number[]): Omit<BendMark, "ids"> | undefined {
  const p = pitches.filter((x, i) => i === 0 || x !== pitches[i - 1]);
  if (p.length < 2) return undefined;
  const steps = p.slice(1).map((x, i) => x - p[i]!);
  if (steps.some((d) => Math.abs(d) !== 1)) return undefined;
  const turn = steps.findIndex((d) => d !== steps[0]);
  const lo = Math.min(...p);
  const hi = Math.max(...p);
  const k = hi - lo;
  if (k < 1 || k > 4) return undefined;
  if (turn === -1) return steps[0]! > 0 ? { shape: "up", baseOffset: 0, semitones: k } : { shape: "prebend", baseOffset: -k, semitones: k };
  // 올렸다 내리기: 끝까지 올라갔다가 처음 높이로 끝까지 내려온다
  if (steps[0]! > 0 && steps.slice(turn).every((d) => d < 0) && p[0] === lo && p.at(-1) === lo) return { shape: "release", baseOffset: 0, semitones: k };
  return undefined;
}

/** 타브 글자: 벤딩 전 프렛 f, 폭 k → 올리기 `7b9`, 올렸다 내리기 `7b9r7`, 미리 올려 내리기 `7pb9r7` */
export function bendTabText(shape: BendShape, fret: number, semitones: number): string {
  const top = fret + semitones;
  return shape === "up" ? `${fret}b${top}` : shape === "release" ? `${fret}b${top}r${fret}` : `${fret}pb${top}r${fret}`;
}
