import { add, cmp, div, mul, rat, sub, toFloat, type Rat } from "./rat.js";
import { accompTracks, countFromThin, rhythmCount, rhythmMisfit, rhythmOf, type AccompPattern, type ChordHit, type Meter, type TableRow } from "./accomp-rhythms.js";
import type { AccompChord, CellChoice, ChordCell } from "./chord-suggest.js";
import { chordTones, diatonic, pickTones, tensionsOf, type ChordTone, type Tension, type TensionDefault, type ToneRole } from "./chord-tones.js";
import { barAt, barBounds, meterAt, meterGrid } from "./meter.js";
import type { ModeKey } from "./mode.js";
import type { Note, TimeSigEvent } from "./model.js";
import { isPlayablePitch, type GameProfile, type PitchRange } from "./profile.js";
import { strongMelody } from "./reharm.js";
import { swingOffset, type SwingRatio } from "./swing.js";

/**
 * 화음 반주 넣기 (실험실 accomp): 칸마다 고른 화음으로 반주 음을 짓는다. 리듬은 accomp-rhythms.ts의 표에서 읽는다.
 * 늘 새 트랙에만 음을 넣고 있는 트랙의 음은 건드리지 않는다 (되돌리면 만든 트랙째 지워진다, made.ts addedTracks).
 * 음 자리·길이는 모두 Rat이고 정수 틱으로 반올림하지 않는다. 무작위 없이 정해진 규칙만 쓴다. 결과만 계산하고 곡은 바꾸지 않는다
 */

export interface AccompCellInput {
  readonly cell: ChordCell;
  /** 고른 화음 (쉼이면 null) */
  readonly choice: CellChoice;
  /** 칸의 조 (텐션 자동과 조 안의 6음에 쓴다) */
  readonly key?: ModeKey | undefined;
  /** 사람이 고정한 칸: 멜로디와 부딪혀도 바꾸지 않고 알리기만 한다 */
  readonly pinned?: boolean | undefined;
}

export interface AccompOptions {
  readonly timeSig: readonly TimeSigEvent[];
  readonly cells: readonly AccompCellInput[];
  /** 멜로디 음 (반주를 이보다 아래에 둔다) */
  readonly melody: readonly Note[];
  readonly pattern: AccompPattern;
  /** 화음 음 수 (2~4, 리듬의 maxCount까지). 없으면 thin으로 정한다 */
  readonly count?: number | undefined;
  /** 1.1.5의 "5음 빼기" (count가 없을 때만) */
  readonly thin?: boolean | undefined;
  /** 텐션 기본값 (기본 넣지 않음) */
  readonly tension?: TensionDefault | undefined;
  /** 멜로디와 부딪히는 음 피하기 */
  readonly avoidClash?: boolean | undefined;
  /** 스윙 리듬의 비율 (기본 2:1) */
  readonly swing?: SwingRatio | undefined;
  /** 다음 화음 당겨 치기 (표에 push가 있는 리듬만) */
  readonly push?: boolean | undefined;
  /** 같은 화음이 다음 칸으로 이어지면 &로 이어 붙인다 (hold만. 같은 음높이라 음색 경계 문제 없음) */
  readonly tie: boolean;
  /** 반주 악기가 소리 내는 음역 */
  readonly range: PitchRange;
  /** 반주 악기의 음색 경계 (경계 바로 위 음 번호). 자리바꿈 점수가 같으면 한 샘플 구간 안에 드는 쪽 */
  readonly zones?: readonly number[] | undefined;
  /** 화음 음 v와 베이스 v */
  readonly vol: number;
  readonly bassVol: number;
  /** v의 범위 (리듬 표가 더하고 뺀 값을 자른다, GameProfile.volume) */
  readonly volRange?: { readonly min: number; readonly max: number } | undefined;
  /** 반주에 쓸 수 있는 트랙 수 (놓을 곳에 남는 트랙, GameProfile 화음 수에서 센다) */
  readonly maxTracks: number;
  /** 같은 때 같은 높이면 반주 음을 뺄 음 (같은 연주자 동음: 멜로디와 같은 악보의 음) */
  readonly avoid?: readonly Note[] | undefined;
  /** 게임 글로 정확히 쓸 수 있는 길이인지 (가장 짧은 길이 등, GameProfile). 못 쓰는 음은 넣지 않고 센다 */
  readonly canWrite?: ((dur: Rat) => boolean) | undefined;
  /**
   * 칸마다 고정할 화음과 높이 (화음 바꾸기: 바꾸지 않는 칸의 자리바꿈과 베이스가 앞 칸을 따라 달라지지 않게). cells와 같은 순서이고
   * 없는 칸은 지금처럼 앞 칸에서 가장 적게 움직이는 것으로 정한다. 앞 계획의 settled에서 읽는다
   */
  readonly keep?: readonly (AccompSettled | undefined)[] | undefined;
}

/** 칸 하나를 정한 결과: 화음, 쌓은 높이, 베이스 근음 높이. 다음 계획의 keep에 그대로 넘긴다 */
export interface AccompSettled {
  readonly chord: AccompChord;
  /** 쌓은 화음 (낮은 음부터). 화음을 쌓지 않는 리듬이거나 자리가 없으면 없음 */
  readonly tones?: readonly number[] | undefined;
  /** 쌓은 음 가운데 베이스 트랙에 접을 음 */
  readonly fold?: number | undefined;
  readonly thinned?: boolean | undefined;
  readonly bass?: number | undefined;
  readonly from?: AccompChord | undefined;
  readonly clash?: AccompClash | undefined;
}

/** 멜로디와 부딪힌 곳 (칸마다 처음 하나) */
export interface AccompClash {
  /** 부딪힌 자리와 멜로디 음 높이 */
  readonly at: Rat;
  readonly melody: number;
  /** 부딪힌 반주 음의 음 이름과 역할 */
  readonly pc: number;
  readonly role: ToneRole;
  readonly tension?: Tension | undefined;
  /** chord 화음을 바꿨다 / omit 그 음만 뺐다 / none 바꾸지 않고 알리기만 한다 */
  readonly fix: "chord" | "omit" | "none";
}

/** 칸 하나에 실제로 넣은 것 */
export interface AccompCellResult {
  readonly cell: ChordCell;
  /** 실제로 소리 나는 화음 (텐션은 소리 나는 것만) */
  readonly chord: CellChoice;
  /** 부딪혀서 바꾸기 전 화음 */
  readonly from?: AccompChord | undefined;
  readonly clash?: AccompClash | undefined;
  /** 베이스 근음과 화음 음의 높이 (낮은 것부터) */
  readonly bass?: number | undefined;
  readonly tones: readonly number[];
  /** 당겨 쳐서 칸보다 먼저 시작하는 화음의 자리 */
  readonly early?: Rat | undefined;
}

export type AccompPlan =
  | {
      readonly ok: true;
      /** 새 트랙마다 음 (베이스가 있으면 맨 앞) */
      readonly tracks: readonly (readonly Note[])[];
      /** 트랙마다 역할 (베이스·화음) */
      readonly roles: readonly ("bass" | "harmony")[];
      readonly cells: readonly AccompCellResult[];
      /** 칸마다 정한 높이 (쉬는 칸은 없음) */
      readonly settled: readonly (AccompSettled | undefined)[];
      /** 베이스 트랙에 화음 음을 접어 넣었는지 */
      readonly folded: boolean;
      readonly skipped: {
        /** 멜로디가 너무 낮거나 음역이 좁아 화음 음을 둘 자리가 없던 칸 */
        readonly low: number;
        /** 같은 때 같은 높이 음이 있어 뺀 음 */
        readonly unison: number;
        /** 게임 글로 쓸 수 없는 길이라 뺀 음 */
        readonly unwritable: number;
      };
      readonly adjusted: {
        /** 자리가 좁아 화음 음 수를 줄인 칸 */
        readonly thinned: number;
        /** 베이스와 같은 때라 뺀 화음 음 */
        readonly together: number;
      };
    }
  | {
      readonly ok: false;
      /** tracks: 남는 트랙이 모자람 / meter: 이 박자에서 쓸 수 없는 리듬 / empty: 화음을 고른 칸이 없음 */
      readonly reason: "tracks" | "meter" | "empty";
      /** 이 리듬이 쓰는 트랙 수 */
      readonly need: number;
      /** 쓸 수 없는 박자 (meter) */
      readonly meter?: Meter | undefined;
    };

/**
 * 편곡 규칙 값 (게임 한도가 아니다). 리듬 표의 화음은 o3d~o4a에 두고(두 음이면 조금 낮게), 베이스는 o2f 가까이에 둔다.
 * 악기 음역이 이 창과 거의 겹치지 않으면 옥타브째 올린다
 */
const CHORD_WINDOW: PitchRange = { low: 50, high: 69 };
const BASS_TARGET = 41;
/** 멜로디가 비었으면(화음으로 시작) 그 자리에 올 멜로디를 o4b쯤으로 보고 반주를 그 아래에 둔다 */
const NO_MELODY_MID = 71;
/** 워킹 베이스의 사이 음이 베이스 자리에서 내려갈 수 있는 폭 (o1a까지) */
const WALK_BELOW = 8;

/** 반주 기본 세기: 멜로디 가운데 v − 3, 베이스 −2 (프로필 볼륨 범위로 자른다) */
export function defaultAccompVolume(melody: readonly Note[], profile: Pick<GameProfile, "volume">): { vol: number; bassVol: number } {
  const vols = melody.map((n) => n.vol).sort((a, b) => a - b);
  const mid = vols.length > 0 ? vols[Math.floor((vols.length - 1) / 2)]! : profile.volume.max;
  const clamp = (v: number) => Math.max(profile.volume.min, Math.min(profile.volume.max, v));
  return { vol: clamp(mid - 3), bassVol: clamp(mid - 2) };
}

const pc = (x: number) => ((x % 12) + 12) % 12;
const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);

/** 모아 쌓은(한 옥타브 안) 자리바꿈 후보 전부: 음 이름을 돌려 가며 옥타브마다 */
function closedVoicings(notes: readonly number[], range: PitchRange, ceiling: number): number[][] {
  const out: number[][] = [];
  // 첫 음에서 올라가는 순서로 놓고 돌린다. add9(근음·3음·9음)처럼 순서가 어긋나면 어떻게 돌려도 한 옥타브를 넘는다
  const classes = [...notes].sort((a, b) => pc(a - notes[0]!) - pc(b - notes[0]!));
  for (let rot = 0; rot < classes.length; rot++) {
    const order = [...classes.slice(rot), ...classes.slice(0, rot)];
    for (let base = range.low - (range.low % 12) - 12; base <= range.high; base += 12) {
      const first = base + order[0]!;
      const pitches = [first];
      for (const c of order.slice(1)) {
        let p = pitches[pitches.length - 1]! + 1;
        while (pc(p) !== c) p++;
        pitches.push(p);
      }
      if (!pitches.every((p) => isPlayablePitch(p, range)) || pitches[pitches.length - 1]! >= ceiling) continue;
      if (pitches[pitches.length - 1]! - pitches[0]! >= 12) continue;
      out.push(pitches);
    }
  }
  return out;
}

const zoneOf = (zones: readonly number[] | undefined, p: number) => (zones ?? []).filter((b) => b <= p).length;
const oneZone = (zones: readonly number[] | undefined, ps: readonly number[]) => ps.every((p) => zoneOf(zones, p) === zoneOf(zones, ps[0]!));
const mean = (ps: readonly number[]) => ps.reduce((s, p) => s + p, 0) / ps.length;

/** 자리바꿈 고르기: 앞 화음에서 가장 적게 움직이는 것, 같으면 한 샘플 구간 안, 그다음 중심에 가까운 것 */
function pickVoicing(options: readonly number[][], prev: readonly number[] | undefined, center: number, zones: readonly number[] | undefined): number[] | undefined {
  let best: { v: number[]; cost: number; zone: number; near: number } | undefined;
  for (const v of options) {
    const near = Math.abs(mean(v) - center);
    const cost = prev && prev.length === v.length ? v.reduce((s, p, i) => s + Math.abs(p - prev[i]!), 0) + near * 0.25 : near;
    const zone = oneZone(zones, v) ? 0 : 1;
    if (!best || cost < best.cost - 1e-9 || (Math.abs(cost - best.cost) <= 1e-9 && (zone < best.zone || (zone === best.zone && near < best.near - 1e-9)))) best = { v, cost, zone, near };
  }
  return best?.v;
}

/** 베이스 근음 높이: below보다 낮고 음역 안에서, 앞 베이스에서 덜 움직이고 target에 가까운 것 */
function pickBass(root: number, below: number, range: PitchRange, target: number, prev: number | undefined): number | undefined {
  let best: { p: number; cost: number } | undefined;
  for (let p = range.low; p <= range.high && p < below; p++) {
    if (pc(p) !== pc(root) || !isPlayablePitch(p, range)) continue;
    const cost = Math.abs(p - target) + (prev !== undefined ? 0.5 * Math.abs(p - prev) : 0);
    if (!best || cost < best.cost - 1e-9) best = { p, cost };
  }
  return best?.p;
}

/** 칸 안에서 step 간격 자리들 (마디 첫머리 기준 몇 번째 걸음인지와 함께). 칸 끝에서 자른다 */
function stepsIn(timeSig: readonly TimeSigEvent[], cell: ChordCell, step: Rat): { at: Rat; dur: Rat; index: number }[] {
  const [barStart] = barBounds(timeSig, barAt(timeSig, cell.start));
  const out: { at: Rat; dur: Rat; index: number }[] = [];
  // 칸 시작 이후 첫 걸음 자리 (반 마디 칸이면 마디 가운데부터)
  const offset = div(sub(cell.start, barStart), step);
  let index = Math.ceil(toFloat(offset) - 1e-9);
  for (let at = add(barStart, mul(step, rat(index))); cmp(at, cell.end) < 0; at = add(at, step), index++) {
    const to = cmp(add(at, step), cell.end) < 0 ? add(at, step) : cell.end;
    out.push({ at, dur: sub(to, at), index });
  }
  return out;
}

/** 펼쳐 치기 걸음과 차례 (근 = 0, 3음 = 1, 5음 = 2) */
function brokenShape(sig: Pick<TimeSigEvent, "beats" | "unit">): { step: Rat; order: readonly number[] } {
  if (sig.unit === 8) return { step: rat(1, 8), order: [0, 1, 2, 0, 1, 2] };
  if (sig.beats === 3) return { step: rat(1, 4), order: [0, 1, 2] };
  if (sig.beats === 2 && sig.unit === 4) return { step: rat(1, 8), order: [0, 2, 1, 2] };
  return { step: rat(1, 4), order: [0, 2, 1, 2] };
}

/** 베이스 + 화음 걸음과 센박 간격 (k번째 걸음이 k % strong === 0이면 베이스) */
function bassChordShape(sig: Pick<TimeSigEvent, "beats" | "unit">): { step: Rat; strong: number } {
  if (sig.unit === 8) return { step: rat(1, 8), strong: 3 };
  if (sig.beats === 3) return { step: rat(1, 4), strong: 3 };
  return { step: rat(1, 4), strong: 2 };
}

/** 칸 안에서 치는 화음 한 번 */
interface Strike {
  readonly start: Rat;
  readonly end: Rat;
  readonly tones: ChordHit["tones"] | number;
  readonly vol: number;
  readonly rolls: number;
}
interface BassStrike {
  readonly start: Rat;
  readonly end: Rat;
  readonly tone: "root" | "fifth";
  readonly vol: number;
}
interface CellHits {
  readonly chord: Strike[];
  readonly bass: BassStrike[];
}

/** 기본 묶음의 자리 (칸마다, 1.1.5와 같은 계산) */
function basicHits(pattern: AccompPattern, timeSig: readonly TimeSigEvent[], cell: ChordCell): CellHits {
  const sig = meterAt(timeSig, cell.start);
  const out: CellHits = { chord: [], bass: [] };
  const chord = (start: Rat, dur: Rat, tones: Strike["tones"]) => out.chord.push({ start, end: add(start, dur), tones, vol: 0, rolls: 1 });
  const whole = sub(cell.end, cell.start);
  if (pattern === "hold") chord(cell.start, whole, "all");
  else if (pattern === "beat") for (const s of stepsIn(timeSig, cell, meterGrid(sig).beat)) chord(s.at, s.dur, "all");
  else if (pattern === "broken") {
    const { step, order } = brokenShape(sig);
    for (const s of stepsIn(timeSig, cell, step)) chord(s.at, s.dur, order[s.index % order.length]!);
  } else if (pattern === "bass") out.bass.push({ start: cell.start, end: cell.end, tone: "root", vol: 0 });
  else {
    const { step, strong } = bassChordShape(sig);
    for (const s of stepsIn(timeSig, cell, step)) {
      if (s.index % strong === 0) out.bass.push({ start: s.at, end: add(s.at, s.dur), tone: "root", vol: 0 });
      else chord(s.at, s.dur, "all");
    }
  }
  return out;
}

/** 마디 안 자리 번호 → 마디 처음부터의 시간. 스윙이면 홀수 자리를 비율만큼 늦춘다 */
function slotTime(row: TableRow, k: number, swing: SwingRatio): Rat {
  if (!row.swing || k % 2 === 0) return mul(row.grid, rat(k));
  const pair = mul(row.grid, rat(2));
  return add(mul(pair, rat((k - 1) / 2)), swingOffset(pair, swing));
}

/**
 * 리듬 표의 자리를 칸마다 나눈다. 자리는 마디 첫머리부터 세고(반 마디 칸도), 그 자리가 든 칸의 화음을 쓴다. 칸 끝을 넘는 음은 자른다.
 * 두 마디 묶음은 첫 온마디부터 세고 박자가 바뀌면 다시 센다. 근음이 다음 칸까지 이어지는 자리면 다음 칸은 그 화음의 근음을 새로 친다
 */
function tableHits(row: TableRow, options: AccompOptions): CellHits[] {
  const { cells, timeSig } = options;
  const swing = options.swing ?? "2:1";
  const out: CellHits[] = cells.map(() => ({ chord: [], bass: [] }));
  let cycle = 0;
  let before: { readonly sig: TimeSigEvent; readonly start: Rat; readonly slots: number; readonly last: number } | undefined;
  for (let i = 0; i < cells.length; ) {
    const bar = cells[i]!.cell.bar;
    let stop = i + 1;
    while (stop < cells.length && cells[stop]!.cell.bar === bar) stop++;
    const first = i;
    i = stop;
    if (cells[first]!.cell.pickup) continue;
    const [start] = barBounds(timeSig, bar);
    const sig = meterAt(timeSig, start);
    if (before && (before.sig.beats !== sig.beats || before.sig.unit !== sig.unit)) {
      cycle = 0;
      before = undefined;
    }
    const slots = Math.round(toFloat(div(meterGrid(sig).measure, row.grid)));
    const base = (cycle % row.bars) * slots;
    cycle++;
    const cellAt = (at: Rat) => {
      for (let c = first; c < stop; c++) if (cmp(cells[c]!.cell.start, at) <= 0 && cmp(at, cells[c]!.cell.end) < 0) return c;
      return undefined;
    };
    const span = (at: number, len: number) => ({ start: add(start, slotTime(row, at - base, swing)), end: add(start, slotTime(row, at - base + len, swing)) });
    const mine = <T extends { readonly at: number }>(list: readonly T[]) => list.filter((h) => h.at >= base && h.at < base + slots);
    if (row.bass !== "walk")
      for (const h of mine(row.bass)) {
        const { start: from, end: to } = span(h.at, h.len);
        const c = cellAt(from);
        if (c === undefined) continue;
        const edge = cells[c]!.cell.end;
        out[c]!.bass.push({ start: from, end: cmp(to, edge) < 0 ? to : edge, tone: h.tone, vol: h.vol });
        if (h.tone === "root" && cmp(to, edge) > 0 && c + 1 < stop) out[c + 1]!.bass.push({ start: edge, end: cmp(to, cells[c + 1]!.cell.end) < 0 ? to : cells[c + 1]!.cell.end, tone: "root", vol: h.vol });
      }
    for (const h of mine(row.chord)) {
      const { start: from, end: to } = span(h.at, h.len);
      const c = cellAt(from);
      if (c === undefined) continue;
      const strike = { tones: h.tones, vol: h.vol, rolls: h.rolls ?? 1 };
      // 당겨 치기: 마디 첫 자리 화음을 앞 마디 마지막 자리에서 미리 치고 1박 끝까지 이어 둔다 (첫 마디와 쉼 뒤에서는 옮기지 않는다)
      if (options.push && row.push && h.at === base && before && cells[before.last]!.choice !== null && cells[c]!.choice !== null) {
        const early = add(before.start, slotTime(row, before.slots - 1, swing));
        if (cmp(early, start) < 0) {
          out[c]!.chord.push({ ...strike, start: early, end: add(start, slotTime(row, 2, swing)) });
          continue;
        }
      }
      const edge = cells[c]!.cell.end;
      out[c]!.chord.push({ ...strike, start: from, end: cmp(to, edge) < 0 ? to : edge });
    }
    before = { sig, start, slots, last: stop - 1 };
  }
  return out;
}

interface Voiced {
  /** 남긴 음 (중요한 것부터) */
  readonly tones: readonly ChordTone[];
  /** 높이 (낮은 것부터) */
  readonly pitches: readonly number[];
  /** 화음 음 수를 줄였는지 */
  readonly thinned: boolean;
  /** 베이스 트랙에 접을 음 (음 수가 모자라 트랙이 남으면 없음) */
  readonly fold: number | undefined;
}

const roleAt = (tones: readonly ChordTone[], p: number) => tones.find((t) => t.pc === pc(p));

/** 멜로디와 부딪힌 화음을 바꾸는 방법 */
type Fix = { readonly chord: AccompChord; readonly fix: "chord" } | { readonly omit: number; readonly fix: "omit" };
function fixOf(chord: AccompChord, tone: ChordTone): Fix | undefined {
  const to = (kind: AccompChord["kind"], tensions: readonly Tension[] = []): Fix => ({ chord: { root: chord.root, kind, tensions }, fix: "chord" });
  if (tone.tension) return to(chord.kind, (chord.tensions as readonly Tension[]).filter((t) => t !== tone.tension));
  if (tone.role === "seventh" && chord.kind === "M7") return to("6");
  if (tone.role === "third" && chord.kind === "7") return to("7sus4");
  if (tone.role === "third" && chord.kind === "major") return to("sus4");
  if (tone.role === "fifth" || tone.role === "root") return { omit: tone.pc, fix: "omit" };
  return undefined;
}

/** 워킹 베이스: 범위 안 마디 순서를 4로 나눈 나머지마다 2박·3박의 음과 4박이 다음 근음의 위(1)·아래(-1) 어느 쪽인지 */
const WALK = [
  { mid: ["third", "fifth"], side: 1 },
  { mid: ["seventh", "fifth"], side: 1 },
  { mid: ["third", "fifth"], side: -1 },
  { mid: ["fifth", "third"], side: -1 },
] as const;

/**
 * 반주 계획. 칸마다 화음을 정하고(텐션, 멜로디와 부딪히는 음), 그 칸 멜로디 가장 낮은 음보다 아래에 모아 쌓은 다음(앞 칸에서 가장 적게 움직이게),
 * 리듬 자리에 놓는다. 베이스와 화음이 있는 리듬은 화음 한 음을 베이스 트랙의 빈 자리에 접어 넣는다.
 * 남는 트랙이 모자라거나 박자에 맞지 않는 리듬이면 까닭을 돌려준다
 */
export function planAccomp(options: AccompOptions, newId: () => string): AccompPlan {
  const { range, zones, pattern, cells, timeSig } = options;
  const row = rhythmOf(pattern);
  const count = rhythmCount(pattern, options.count ?? countFromThin(pattern, options.thin ?? false));
  const need = accompTracks(pattern, count);
  if (need > options.maxTracks) return { ok: false, reason: "tracks", need };
  const meter = rhythmMisfit(row, timeSig, cells);
  if (meter) return { ok: false, reason: "meter", need, meter };
  if (!cells.some((c) => c.choice !== null)) return { ok: false, reason: "empty", need };
  const table = "grid" in row ? row : undefined;
  const walk = table?.bass === "walk";
  const hasBass = row.voices === "fold" || row.voices === "line" || pattern === "bass" || walk;
  const folds = row.voices === "fold";
  const hits = table ? tableHits(table, options) : cells.map((c) => basicHits(pattern, timeSig, c.cell));
  const tracks: Note[][] = Array.from({ length: need }, () => []);
  const roles: ("bass" | "harmony")[] = Array.from({ length: need }, (_, i) => (hasBass && i === 0 ? "bass" : "harmony"));
  const skipped = { low: 0, unison: 0, unwritable: 0 };
  const adjusted = { thinned: 0, together: 0 };
  const level = (v: number) => (options.volRange ? Math.max(options.volRange.min, Math.min(options.volRange.max, v)) : v);
  const put = (track: number, start: Rat, to: Rat, pitch: number, vol: number) => {
    if (cmp(to, start) > 0) tracks[track]!.push({ id: "", start, dur: sub(to, start), pitch, vol: level(vol), tie: "none" });
  };

  // 중심: 기본 묶음은 멜로디 가운데 음에서 한 옥타브 아래, 리듬 표는 o3d~o4a의 가운데
  const heights = options.melody.map((n) => n.pitch).sort((a, b) => a - b);
  const mid = heights.length > 0 ? heights[Math.floor((heights.length - 1) / 2)]! : Math.max(range.low, Math.min(range.high, NO_MELODY_MID));
  let window = range;
  let up = 0;
  if (table) {
    while (CHORD_WINDOW.high + up - range.low < 12 && CHORD_WINDOW.low + up + 12 <= range.high) up += 12;
    window = { ...range, low: Math.max(CHORD_WINDOW.low + up, range.low), high: Math.min(CHORD_WINDOW.high + up, range.high) };
  }
  const center = table ? (count === 2 && row.voices === "fold" ? window.low + 4 : Math.floor((window.low + window.high) / 2)) : mid - 12;

  /** 이 리듬이 칸에서 쌓을 음 (중요한 것부터). 후보가 여럿이면 앞 화음에서 덜 움직이는 쪽 */
  const wanted = (tones: readonly ChordTone[]): ChordTone[][] => {
    if (pattern === "broken") return [pickTones(tones.filter((t) => t.role === "root" || t.role === "third" || t.role === "fifth"), 3, false)];
    if (row.voices === "line") return [pickTones(tones, 3, true)];
    // 한 줄로 펼쳐 치는 리듬은 화음 음 수와 상관없이 세 음
    if (table && row.voices === "single") return [pickTones(tones, 3, false)];
    const plain = tones.every((t) => t.role === "root" || t.role === "third" || (t.role === "fifth" && !t.vital));
    if (table && count === 2 && plain) {
      // 3화음 두 음: 3음과, 5음이나 근음 가운데 가까운 음
      const third = tones.filter((t) => t.role === "third");
      const rest = [...tones.filter((t) => t.role === "fifth"), ...tones.filter((t) => t.role === "root")];
      // 부딪혀서 근음과 5음이 모두 빠졌으면 3음만
      return rest.length > 0 ? rest.map((t) => [...third, t]) : [third];
    }
    // 베이스 없이 두 음이면 1.1.5처럼 7화음은 3음과 7음
    if (!hasBass && count === 2 && tones.some((t) => t.role === "seventh" || t.role === "tension")) return [pickTones(tones, 2, true)];
    return [pickTones(tones, count, hasBass)];
  };
  /** 화음을 쌓는다. 자리가 없으면 덜 중요한 음부터 뺀다 */
  const voice = (tones: readonly ChordTone[], ceiling: number, prev: readonly number[] | undefined): Voiced | undefined => {
    const want = wanted(tones);
    const full = want[0]!.length;
    for (let n = full; n > 0; n--) {
      const options = want.flatMap((list) => closedVoicings(list.slice(0, n).map((t) => t.pc), window, ceiling).filter((v) => pattern !== "broken" || roleAt(list, v[0]!)?.role === "root"));
      const v = pickVoicing(options, prev, center, zones);
      if (!v) {
        if (pattern === "broken") return undefined;
        continue;
      }
      const kept = want.map((list) => list.slice(0, n)).find((list) => list.every((t) => v.some((p) => pc(p) === t.pc)))!;
      const last = kept[kept.length - 1]!;
      return { tones: kept, pitches: v, thinned: n < full, fold: folds && n === count ? v.find((p) => pc(p) === last.pc) : undefined };
    }
    return undefined;
  };

  /** 부딪힘을 살필 멜로디 음: 박 머리에서 시작하거나 한 박 이상 이어지는 음 */
  const strongNotes = options.avoidClash ? strongMelody(options.melody, timeSig) : [];
  const overlaps = (a: { start: Rat; end: Rat }, n: Note) => cmp(n.start, a.end) < 0 && cmp(end(n), a.start) > 0;
  const beatLength = rat(1, 4);
  const coincides = (i: number, at: Rat) => {
    if (!walk) return hits[i]!.bass.some((b) => cmp(b.start, at) === 0);
    const q = div(sub(at, cells[i]!.cell.start), beatLength);
    return q.d === 1 && q.n >= 0;
  };
  /** 이번 화음에서 실제로 울리는 높이 (베이스와 같은 때면 접을 음은 빠진다) */
  const sounding = (i: number, s: Strike, v: Voiced): readonly number[] => {
    if (s.tones === "all") return v.fold !== undefined && coincides(i, s.start) ? v.pitches.filter((p) => p !== v.fold) : v.pitches;
    const p = lineTone(s.tones, v.pitches);
    return p === undefined ? [] : [p];
  };
  const clashOf = (i: number, v: Voiced): { readonly melody: Note; readonly tone: ChordTone; readonly at: Rat } | undefined => {
    let found: { melody: Note; tone: ChordTone; at: Rat } | undefined;
    for (const s of hits[i]!.chord) {
      const ps = sounding(i, s, v);
      for (const m of strongNotes) {
        if (!overlaps(s, m)) continue;
        const p = ps.find((x) => m.pitch - x === 1 || m.pitch - x === 13);
        const at = cmp(m.start, s.start) > 0 ? m.start : s.start;
        if (p !== undefined && (!found || cmp(at, found.at) < 0)) found = { melody: m, tone: roleAt(v.tones, p)!, at };
      }
    }
    return found;
  };

  // 1. 칸마다 화음과 쌓기
  const lowest = heights.length > 0 ? heights[0]! : range.high + 1;
  let ceilingBefore = lowest;
  let prevVoicing: readonly number[] | undefined;
  const needsVoicing = pattern !== "bass" && pattern !== "walking" && pattern !== "shuffle";
  interface CellPlan {
    readonly chord: AccompChord;
    readonly voiced: Voiced | undefined;
    readonly ceiling: number;
    readonly from?: AccompChord;
    readonly clash?: AccompClash;
  }
  const plans = cells.map(({ cell, choice, key, pinned }, i): CellPlan | undefined => {
    if (choice === null) return undefined;
    // 당겨 친 화음은 앞 칸 멜로디와도 함께 울린다
    const early = hits[i]!.chord.reduce((at, s) => (cmp(s.start, at) < 0 ? s.start : at), cell.start);
    const here = options.melody.filter((n) => overlaps({ start: early, end: cell.end }, n));
    const ceiling = here.length > 0 ? Math.min(...here.map((n) => n.pitch)) : ceilingBefore;
    ceilingBefore = ceiling;
    const kept = options.keep?.[i];
    if (kept) {
      const tones = chordTones(kept.chord, Array.isArray(kept.chord.tensions) ? (kept.chord.tensions as readonly Tension[]) : []);
      const voiced: Voiced | undefined = kept.tones && { tones, pitches: kept.tones, thinned: kept.thinned ?? false, fold: kept.fold };
      if (voiced) prevVoicing = voiced.pitches;
      if (voiced?.thinned) adjusted.thinned++;
      return { chord: kept.chord, voiced, ceiling, ...(kept.from ? { from: kept.from } : {}), ...(kept.clash ? { clash: kept.clash } : {}) };
    }
    const asked: AccompChord = { root: pc(choice.root), kind: choice.kind, tensions: tensionsOf(choice, options.tension ?? "none", key) };
    if (!needsVoicing) return { chord: { ...asked, tensions: [] }, voiced: undefined, ceiling };
    let chord = asked;
    const omit = new Set<number>();
    const build = () => voice(chordTones(chord, chord.tensions as readonly Tension[]).filter((t) => !omit.has(t.pc)), ceiling, prevVoicing);
    let voiced = build();
    let clash: AccompClash | undefined;
    for (let turn = 0; voiced && turn < 6; turn++) {
      const hit = clashOf(i, voiced);
      if (!hit) break;
      const fix = pinned ? undefined : fixOf(chord, hit.tone);
      clash ??= { at: hit.at, melody: hit.melody.pitch, pc: hit.tone.pc, role: hit.tone.role, ...(hit.tone.tension ? { tension: hit.tone.tension } : {}), fix: fix?.fix ?? "none" };
      if (!fix) break;
      if (fix.fix === "chord") chord = fix.chord;
      else omit.add(fix.omit);
      if (fix.fix === "chord" && clash.fix === "omit") clash = { ...clash, fix: "chord" };
      voiced = build();
    }
    if (voiced) prevVoicing = voiced.pitches;
    if (voiced?.thinned) adjusted.thinned++;
    // 이름에는 소리 나는 텐션만 적는다
    const heard = new Set(voiced ? hits[i]!.chord.flatMap((s) => sounding(i, s, voiced).map(pc)) : []);
    const audible = (c: AccompChord): AccompChord => {
      const list = (c.tensions as readonly Tension[]).filter((t) => voiced?.tones.some((x) => x.tension === t && heard.has(x.pc)));
      return { root: c.root, kind: c.kind, ...(list.length > 0 ? { tensions: list } : {}) };
    };
    const changed = clash?.fix === "chord";
    return { chord: audible(chord), voiced, ceiling, ...(changed ? { from: plainTensions(asked) } : {}), ...(clash ? { clash } : {}) };
  });

  // 2. 칸마다 베이스 근음 높이
  const roots: (number | undefined)[] = [];
  let prevBass: number | undefined;
  plans.forEach((p, i) => {
    let at: number | undefined;
    const kept = options.keep?.[i];
    if (p && kept) at = kept.bass;
    else if (p && hasBass) {
      const low = p.voiced?.pitches[0];
      if (needsVoicing) at = low === undefined ? undefined : pickBass(p.chord.root, low, range, table ? BASS_TARGET + up : low - 12, prevBass);
      else {
        const top = pattern === "shuffle" ? p.ceiling - sixthStep(p.chord, cells[i]!.key) : p.ceiling;
        at = pickBass(p.chord.root, top, range, table ? BASS_TARGET + up : center - 12, prevBass);
      }
    }
    roots.push(at);
    if (at !== undefined) prevBass = at;
    if (p && ((needsVoicing && !p.voiced) || (hasBass && at === undefined))) skipped.low++;
  });

  // 3. 베이스 음
  const bass: { start: Rat; end: Rat; pitch: number; vol: number }[] = [];
  const addBass = (start: Rat, to: Rat, pitch: number, vol: number) => {
    const last = bass[bass.length - 1];
    // 반 마디 칸에 걸친 긴 근음이 같은 높이로 이어지면 한 음으로 둔다
    if (table && !walk && last && last.pitch === pitch && last.vol === vol && cmp(last.end, start) === 0 && meetsInBar(cells, start)) last.end = to;
    else bass.push({ start, end: to, pitch, vol });
  };
  if (hasBass) {
    const firstBar = cells.find((c) => !c.cell.pickup)?.cell.bar ?? 0;
    plans.forEach((p, i) => {
      const at = roots[i];
      if (!p || at === undefined) return;
      const { cell } = cells[i]!;
      const tones = chordTones(p.chord);
      const top = p.voiced?.pitches[0] ?? p.ceiling;
      if (!walk) {
        const fifth = pc(p.chord.root + (tones.find((t) => t.role === "fifth")?.step ?? 7));
        for (const h of hits[i]!.bass) {
          const pitch = h.tone === "root" ? at : pickBass(fifth, top, range, BASS_TARGET + up, at);
          if (pitch !== undefined) addBass(h.start, h.end, pitch, options.bassVol - h.vol);
        }
        return;
      }
      const steps = stepsIn(timeSig, cell, beatLength);
      const rule = WALK[(cell.bar - firstBar) % WALK.length]!;
      const next = i + 1 < plans.length && cmp(cells[i + 1]!.cell.start, cell.end) === 0 ? plans[i + 1] : undefined;
      const nextRoot = roots[i + 1];
      const pcOf = (role: ToneRole) => tones.find((t) => t.role === role)?.pc;
      const seventh = pcOf("seventh");
      const floor = BASS_TARGET + up - WALK_BELOW;
      const other = next && nextRoot !== undefined && next.chord.root !== p.chord.root;
      const approach = other ? [nextRoot + rule.side, nextRoot - rule.side].find((x) => x < top && isPlayablePitch(x, range)) : undefined;
      let from = at;
      steps.forEach((s, k) => {
        let pitch: number | undefined;
        if (k === 0) pitch = at;
        else if (k === steps.length - 1) {
          if (other) pitch = approach;
          else pitch = nearTone(next && nextRoot !== undefined ? (seventh ?? pcOf("third")) : pcOf("fifth"), from, from, at, top, range, floor);
        } else {
          const role = rule.mid[(k - 1) % 2]!;
          // 3화음에는 7음이 없다: 7음 자리는 5음으로, 그 마디의 5음 자리는 3음으로
          const want = seventh === undefined && rule === WALK[1] ? (role === "seventh" ? "fifth" : "third") : role;
          pitch = nearTone(pcOf(want), from, k === steps.length - 2 ? (approach ?? from) : from, at, top, range, floor);
        }
        pitch ??= at;
        bass.push({ start: s.at, end: add(s.at, s.dur), pitch, vol: options.bassVol });
        from = pitch;
      });
    });
    bass.sort((a, b) => cmp(a.start, b.start));
  }

  // 4. 화음 음을 트랙에
  const first = hasBass ? 1 : 0;
  const folded: { start: Rat; end: Rat; pitch: number; vol: number }[] = [];
  let prevPlan: CellPlan | undefined;
  plans.forEach((p, i) => {
    const before = prevPlan;
    prevPlan = p;
    if (!p) return;
    const { cell, key } = cells[i]!;
    const v = p.voiced;
    for (const s of hits[i]!.chord) {
      const vol = options.vol - s.vol;
      if (s.tones !== "all") {
        const root = roots[i];
        const pitch =
          s.tones === "fifth" || s.tones === "sixth"
            ? root === undefined ? undefined : root + (s.tones === "sixth" ? sixthStep(p.chord, key) : (chordTones(p.chord).find((t) => t.role === "fifth")?.step ?? 7))
            : v && lineTone(s.tones, v.pitches);
        if (pitch === undefined) continue;
        const step = mul(sub(s.end, s.start), rat(1, s.rolls));
        for (let k = 0; k < s.rolls; k++) put(tracks.length - 1, add(s.start, mul(step, rat(k))), add(s.start, mul(step, rat(k + 1))), pitch, vol);
        continue;
      }
      if (!v) continue;
      const tied = options.tie && pattern === "hold" && before?.voiced && cmp(cells[i - 1]!.cell.end, cell.start) === 0 && samePitches(before.voiced.pitches, v.pitches) && sameChoice(before.chord, p.chord);
      v.pitches
        .filter((x) => x !== v.fold)
        .forEach((x, k) => {
          const list = tracks[first + k]!;
          const last = list[list.length - 1];
          if (tied && last && cmp(end(last), s.start) === 0 && last.pitch === x) list[list.length - 1] = { ...last, tie: "next" };
          put(first + k, s.start, s.end, x, vol);
        });
      if (v.fold !== undefined) folded.push({ start: s.start, end: s.end, pitch: v.fold, vol });
    }
  });

  // 5. 접어 넣기: 베이스와 같은 때 시작하면 빼고, 울리던 베이스는 그 자리에서 끊는다. 다음 베이스가 시작하면 끝낸다
  let placed = 0;
  for (const f of folded) {
    if (bass.some((b) => cmp(b.start, f.start) === 0)) {
      adjusted.together++;
      continue;
    }
    for (const b of bass) if (cmp(b.start, f.start) < 0 && cmp(b.end, f.start) > 0) b.end = f.start;
    const next = bass.find((b) => cmp(b.start, f.start) > 0);
    put(0, f.start, next && cmp(next.start, f.end) < 0 ? next.start : f.end, f.pitch, f.vol);
    placed++;
  }
  for (const b of bass) put(0, b.start, b.end, b.pitch, b.vol);
  if (hasBass) tracks[0]!.sort((a, b) => cmp(a.start, b.start));

  // 같은 때 같은 높이 음(같은 연주자 동음)과 쓸 수 없는 길이는 뺀다. 남은 음에 새 id
  const avoid = [...options.melody, ...(options.avoid ?? [])];
  const out = tracks.map((list) =>
    list
      .filter((n) => {
        if (avoid.some((a) => a.pitch === n.pitch && cmp(a.start, end(n)) < 0 && cmp(n.start, end(a)) < 0)) {
          skipped.unison++;
          return false;
        }
        if (options.canWrite && !options.canWrite(n.dur)) {
          skipped.unwritable++;
          return false;
        }
        return true;
      })
      .map((n, i, kept) => {
        // 뺀 음 앞에서 &로 이어 붙인 음은 잇지 않는다
        const next = kept[i + 1];
        const tie = n.tie === "next" && next && cmp(end(n), next.start) === 0 && next.pitch === n.pitch ? "next" : "none";
        return { ...n, id: newId(), tie } as Note;
      }),
  );
  return {
    ok: true,
    tracks: out,
    roles,
    folded: placed > 0,
    skipped,
    adjusted,
    settled: plans.map((p, i) => p && { chord: p.chord, tones: p.voiced?.pitches, fold: p.voiced?.fold, thinned: p.voiced?.thinned, bass: roots[i], from: p.from, clash: p.clash }),
    cells: cells.map(({ cell }, i) => {
      const p = plans[i];
      const early = p?.voiced && hits[i]!.chord.find((s) => cmp(s.start, cell.start) < 0)?.start;
      return { cell, chord: p?.chord ?? null, from: p?.from, clash: p?.clash, bass: roots[i], tones: p?.voiced?.pitches ?? [], ...(early ? { early } : {}) };
    }),
  };
}

/** 한 줄로 칠 음: 자리 이름이나 아래에서부터 센 번호 */
function lineTone(which: ChordHit["tones"] | number, pitches: readonly number[]): number | undefined {
  const top = pitches.length - 1;
  if (typeof which === "number") return pitches[Math.min(which, top)];
  return which === "low" ? pitches[0] : which === "mid" ? pitches[Math.min(1, top)] : which === "high" || which === "top" ? pitches[top] : undefined;
}

/** 근음에서 조 안의 6음까지 (장6도가 조 안이면 9, 단6도만 조 안이면 8) */
function sixthStep(chord: AccompChord, key: ModeKey | undefined): number {
  if (!key) return 9;
  const scale = diatonic(key);
  return !scale.has(pc(chord.root + 9)) && scale.has(pc(chord.root + 8)) ? 8 : 9;
}

/** 워킹 베이스의 사이 음: 앞 음(from)과 다음에 갈 음(to)에 가장 가까운 높이 (근음에서 한 옥타브 안, 화음보다 낮고 floor보다 높게. 같으면 위) */
function nearTone(at: number | undefined, from: number, to: number, root: number, below: number, range: PitchRange, floor: number): number | undefined {
  if (at === undefined) return undefined;
  const leap = (p: number) => Math.abs(p - from) + Math.abs(p - to);
  let best: number | undefined;
  for (let p = Math.min(range.high, root + 12); p >= Math.max(range.low, Math.min(root, floor)); p--) {
    if (pc(p) !== at || p >= below || !isPlayablePitch(p, range)) continue;
    if (best === undefined || leap(p) < leap(best)) best = p;
  }
  return best;
}

/** 이 자리가 마디 안의 칸 경계인지 (반 마디 칸 사이) */
function meetsInBar(cells: readonly AccompCellInput[], at: Rat): boolean {
  const i = cells.findIndex((c) => cmp(c.cell.start, at) === 0);
  return i > 0 && cells[i - 1]!.cell.bar === cells[i]!.cell.bar;
}

const samePitches = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((p, i) => p === b[i]);
const plainTensions = (c: AccompChord): AccompChord => (Array.isArray(c.tensions) && c.tensions.length === 0 ? { root: c.root, kind: c.kind } : c);

function sameChoice(a: CellChoice, b: CellChoice): boolean {
  return a !== null && b !== null && pc(a.root) === pc(b.root) && a.kind === b.kind && String(a.tensions ?? "") === String(b.tensions ?? "");
}
