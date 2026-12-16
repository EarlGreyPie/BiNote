import { add, cmp, div, mul, rat, sub, toFloat, type Rat } from "./rat.js";
import { barAt, barBounds, meterAt, meterGrid } from "./meter.js";
import { chordPitchClasses, type CellChoice, type ChordCell } from "./chord-suggest.js";
import type { Note, TimeSigEvent } from "./model.js";
import type { GameProfile, PitchRange } from "./profile.js";

/**
 * 화음 반주 넣기 (1.1 실험실 accomp, 설계_화음_반주넣기.md 4절): 칸마다 고른 화음으로 반주 음을 짓는다.
 * 늘 새 트랙에만 음을 넣고 있는 트랙의 음은 건드리지 않는다 (되돌리면 만든 트랙째 지워진다, made.ts addedTracks).
 * 음 자리·길이는 모두 Rat이고 정수 틱으로 반올림하지 않는다. 결과만 계산하고 곡은 바꾸지 않는다
 */

/**
 * 반주 모양
 * - hold: 칸마다 화음을 한 번 길게 (3트랙, 5음 빼면 2)
 * - beat: 박마다 화음을 다시 침 (3트랙, 5음 빼면 2)
 * - broken: 한 트랙에 화음 음을 차례로 (4/4 근-5-3-5, 3/4 근-3-5, 2/4 근-5-3-5 8분, 6/8 근-3-5-근-3-5)
 * - bassChord: 센박 베이스, 여린박 화음 (4/4 쿵짝쿵짝, 3/4 쿵짝짝, 1 + 2트랙)
 * - bass: 근음만 길게 (1트랙)
 */
export type AccompPattern = "hold" | "beat" | "broken" | "bassChord" | "bass";
export const ACCOMP_PATTERNS: readonly AccompPattern[] = ["hold", "beat", "broken", "bassChord", "bass"];

export interface AccompOptions {
  readonly timeSig: readonly TimeSigEvent[];
  /** 칸마다 고른 화음 (쉼이면 null) */
  readonly cells: readonly { readonly cell: ChordCell; readonly choice: CellChoice }[];
  /** 멜로디 음 (반주를 이보다 아래에 둔다) */
  readonly melody: readonly Note[];
  readonly pattern: AccompPattern;
  /** 화음에서 5음을 뺀다 (hold·beat를 2트랙으로) */
  readonly thin: boolean;
  /** 같은 화음이 다음 칸으로 이어지면 &로 이어 붙인다 (hold만. 같은 음높이라 음색 경계 문제 없음) */
  readonly tie: boolean;
  /** 반주 악기가 소리 내는 음역 */
  readonly range: PitchRange;
  /** 반주 악기의 음색 경계 (경계 바로 위 음 번호). 자리바꿈 점수가 같으면 한 샘플 구간 안에 드는 쪽 */
  readonly zones?: readonly number[] | undefined;
  /** 화음 음 v와 베이스 v */
  readonly vol: number;
  readonly bassVol: number;
  /** 반주에 쓸 수 있는 트랙 수 (놓을 곳에 남는 트랙, GameProfile 화음 수에서 센다) */
  readonly maxTracks: number;
  /** 같은 때 같은 높이면 반주 음을 뺄 음 (같은 연주자 동음: 멜로디와 같은 악보의 음) */
  readonly avoid?: readonly Note[] | undefined;
  /** 게임 글로 정확히 쓸 수 있는 길이인지 (가장 짧은 길이 등, GameProfile). 못 쓰는 음은 넣지 않고 센다 */
  readonly canWrite?: ((dur: Rat) => boolean) | undefined;
}

export type AccompPlan =
  | {
      readonly ok: true;
      /** 새 트랙마다 음 (모양 순서: 베이스가 있으면 맨 앞) */
      readonly tracks: readonly (readonly Note[])[];
      /** 트랙마다 역할 (베이스·화음) */
      readonly roles: readonly ("bass" | "harmony")[];
      readonly skipped: {
        /** 멜로디가 너무 낮거나 음역이 좁아 화음 음을 둘 자리가 없던 칸 */
        readonly low: number;
        /** 같은 때 같은 높이 음이 있어 뺀 음 */
        readonly unison: number;
        /** 게임 글로 쓸 수 없는 길이라 뺀 음 */
        readonly unwritable: number;
      };
    }
  | {
      readonly ok: false;
      /** tracks: 남는 트랙이 모자람 / meter: 이 박자에서 쓸 수 없는 모양 / empty: 화음을 고른 칸이 없음 */
      readonly reason: "tracks" | "meter" | "empty";
      /** 이 모양이 쓰는 트랙 수 */
      readonly need: number;
    };

/** 모양이 쓰는 트랙 수 */
export function accompTracks(pattern: AccompPattern, thin: boolean): number {
  if (pattern === "hold" || pattern === "beat") return thin ? 2 : 3;
  if (pattern === "bassChord") return 3;
  return 1;
}

/** 펼쳐 치기·베이스 + 화음을 쓸 수 있는 박자 (2/4·3/4·4/4·6/8) */
export function rhythmMeter(sig: Pick<TimeSigEvent, "beats" | "unit">): boolean {
  return (sig.unit === 4 && (sig.beats === 2 || sig.beats === 3 || sig.beats === 4)) || (sig.unit === 8 && sig.beats === 6);
}

/** 이 모양을 칸들의 박자에서 쓸 수 있는지 (화음을 고른 칸만 본다) */
export function patternFits(pattern: AccompPattern, timeSig: readonly TimeSigEvent[], cells: readonly { readonly cell: ChordCell; readonly choice: CellChoice }[]): boolean {
  if (pattern !== "broken" && pattern !== "bassChord") return true;
  return cells.every((c) => c.choice === null || rhythmMeter(meterAt(timeSig, c.cell.start)));
}

/** 반주 기본 세기: 멜로디 가운데 v − 3, 베이스 −2 (프로필 볼륨 범위로 자른다) */
export function defaultAccompVolume(melody: readonly Note[], profile: Pick<GameProfile, "volume">): { vol: number; bassVol: number } {
  const vols = melody.map((n) => n.vol).sort((a, b) => a - b);
  const mid = vols.length > 0 ? vols[Math.floor((vols.length - 1) / 2)]! : profile.volume.max;
  const clamp = (v: number) => Math.max(profile.volume.min, Math.min(profile.volume.max, v));
  return { vol: clamp(mid - 3), bassVol: clamp(mid - 2) };
}

const pc = (x: number) => ((x % 12) + 12) % 12;
const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);

/** 칸에서 울리는 멜로디 음 */
function melodyIn(melody: readonly Note[], cell: ChordCell): Note[] {
  return melody.filter((n) => cmp(end(n), cell.start) > 0 && cmp(n.start, cell.end) < 0);
}

/** 화음에서 쌓을 음 이름 (근음부터). voices 개수만큼: 3 = 3화음(7화음이면 5음 대신 7음), 2 = 근·3음(7화음이면 3·7음) */
function voiceClasses(choice: Exclude<CellChoice, null>, voices: number, upper: boolean): number[] {
  const all = chordPitchClasses(choice);
  const [r, third, fifth, seventh] = all;
  if (upper) return seventh !== undefined ? [third!, seventh] : [third!, fifth!];
  if (voices >= 3) return seventh !== undefined ? [r!, third!, seventh] : [r!, third!, fifth!];
  return seventh !== undefined ? [third!, seventh] : [r!, third!];
}

/** 모아 쌓은(한 옥타브 안) 자리바꿈 후보 전부: 음 이름을 돌려 가며 옥타브마다 */
function closedVoicings(classes: readonly number[], range: PitchRange, ceiling: number): number[][] {
  const out: number[][] = [];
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
      if (pitches[0]! < range.low || pitches[pitches.length - 1]! > range.high || pitches[pitches.length - 1]! >= ceiling) continue;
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
    if (pc(p) !== pc(root)) continue;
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
  if (sig.beats === 2) return { step: rat(1, 8), order: [0, 2, 1, 2] };
  return { step: rat(1, 4), order: [0, 2, 1, 2] };
}

/** 베이스 + 화음 걸음과 센박 간격 (k번째 걸음이 k % strong === 0이면 베이스) */
function bassChordShape(sig: Pick<TimeSigEvent, "beats" | "unit">): { step: Rat; strong: number } {
  if (sig.unit === 8) return { step: rat(1, 8), strong: 3 };
  if (sig.beats === 3) return { step: rat(1, 4), strong: 3 };
  return { step: rat(1, 4), strong: 2 };
}

/**
 * 반주 계획. 칸마다 고른 화음을 모양대로 깔고, 화음은 그 칸 멜로디 가장 낮은 음보다 아래에 모아 쌓는다 (앞 칸에서 가장 적게 움직이게).
 * 남는 트랙이 모자라거나 박자에 맞지 않는 모양이면 까닭을 돌려준다
 */
export function planAccomp(options: AccompOptions, newId: () => string): AccompPlan {
  const need = accompTracks(options.pattern, options.thin);
  if (need > options.maxTracks) return { ok: false, reason: "tracks", need };
  if (!patternFits(options.pattern, options.timeSig, options.cells)) return { ok: false, reason: "meter", need };
  if (!options.cells.some((c) => c.choice !== null)) return { ok: false, reason: "empty", need };
  const { range, zones, pattern } = options;
  const hasBass = pattern === "bassChord" || pattern === "bass";
  const tracks: Note[][] = Array.from({ length: need }, () => []);
  const roles: ("bass" | "harmony")[] = Array.from({ length: need }, (_, i) => (hasBass && i === 0 ? "bass" : "harmony"));
  const skipped = { low: 0, unison: 0, unwritable: 0 };
  // 중심: 멜로디 가운데 음에서 한 옥타브 아래
  const pitches = options.melody.map((n) => n.pitch).sort((a, b) => a - b);
  const mid = pitches.length > 0 ? pitches[Math.floor((pitches.length - 1) / 2)]! : Math.round((range.low + range.high) / 2);
  const center = mid - 12;
  const melodyLow = pitches.length > 0 ? pitches[0]! : range.high + 1;
  let prevVoicing: number[] | undefined;
  let prevBass: number | undefined;
  let prevChord: CellChoice = null;
  let ceilingBefore = melodyLow;
  const put = (track: number, at: Rat, dur: Rat, pitch: number, vol: number) => {
    tracks[track]!.push({ id: "", start: at, dur, pitch, vol, tie: "none" });
  };
  for (const { cell, choice } of options.cells) {
    if (choice === null) {
      prevChord = null;
      continue;
    }
    const here = melodyIn(options.melody, cell);
    const ceiling = here.length > 0 ? Math.min(...here.map((n) => n.pitch)) : ceilingBefore;
    ceilingBefore = ceiling;
    const sig = meterAt(options.timeSig, cell.start);
    const cellDur = sub(cell.end, cell.start);
    if (pattern === "bass") {
      const p = pickBass(choice.root, ceiling, range, center - 12, prevBass);
      if (p === undefined) {
        skipped.low++;
        continue;
      }
      put(0, cell.start, cellDur, p, options.bassVol);
      prevBass = p;
      prevChord = choice;
      continue;
    }
    if (pattern === "broken") {
      // 근음 자리 3화음 (근·3·5)을 차례로
      const classes = chordPitchClasses(choice).slice(0, 3);
      const shapes = closedVoicings(classes, range, ceiling).filter((v) => pc(v[0]!) === pc(choice.root));
      const v = pickVoicing(shapes, prevVoicing, center, zones);
      if (!v) {
        skipped.low++;
        continue;
      }
      const { step, order } = brokenShape(sig);
      for (const s of stepsIn(options.timeSig, cell, step)) put(0, s.at, s.dur, v[order[s.index % order.length]!]!, options.vol);
      prevVoicing = v;
      prevChord = choice;
      continue;
    }
    const upper = pattern === "bassChord";
    const voices = upper ? 2 : need;
    const classes = voiceClasses(choice, voices, upper);
    const v = pickVoicing(closedVoicings(classes, range, ceiling), prevVoicing, center, zones);
    if (!v) {
      skipped.low++;
      continue;
    }
    if (pattern === "hold") {
      const tied = options.tie && prevChord !== null && prevVoicing && prevVoicing.length === v.length && prevVoicing.every((p, i) => p === v[i]) && sameChoice(prevChord, choice);
      v.forEach((p, i) => {
        const list = tracks[i]!;
        const last = list[list.length - 1];
        if (tied && last && cmp(end(last), cell.start) === 0 && last.pitch === p) list[list.length - 1] = { ...last, tie: "next" };
        put(i, cell.start, cellDur, p, options.vol);
      });
    } else if (pattern === "beat") {
      const { beat } = meterGrid(sig);
      for (const s of stepsIn(options.timeSig, cell, beat)) v.forEach((p, i) => put(i, s.at, s.dur, p, options.vol));
    } else {
      const bass = pickBass(choice.root, v[0]!, range, v[0]! - 12, prevBass);
      const { step, strong } = bassChordShape(sig);
      for (const s of stepsIn(options.timeSig, cell, step)) {
        if (s.index % strong === 0) {
          if (bass !== undefined) put(0, s.at, s.dur, bass, options.bassVol);
        } else v.forEach((p, i) => put(i + 1, s.at, s.dur, p, options.vol));
      }
      if (bass === undefined) skipped.low++;
      else prevBass = bass;
    }
    prevVoicing = v;
    prevChord = choice;
  }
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
  return { ok: true, tracks: out, roles, skipped };
}

function sameChoice(a: CellChoice, b: CellChoice): boolean {
  return a !== null && b !== null && pc(a.root) === pc(b.root) && a.kind === b.kind;
}
