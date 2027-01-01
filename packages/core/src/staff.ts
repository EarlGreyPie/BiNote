import { add, cmp, div, mul, rat, sub, toFloat, ZERO, type Rat } from "./rat.js";
import type { Note, Song, TrackClef } from "./model.js";
import { meterGrid, pickupOf } from "./meter.js";
import { DEFAULT_BPM, normalizeTempo } from "./time.js";
import { INSTRUMENTS } from "./instruments.js";
import { keyAt } from "./key.js";
import { drumSeat } from "./drum-staff.js";
import { staffOttava, writtenOttava, type StaffOttava } from "./staff-ottava.js";
import { accidentalMarker, pitchNameOf, spellingName, spellingStep, spellOf, staffGraceNames, staffSpell, type NoteName, type StaffAccidental } from "./staff-name.js";
import type { GraceSymbol, NoteSymbols } from "./madeSymbols.js";

/**
 * 오선보 보기 (실험실, 보기 전용). 곡을 마디마다 그릴 음표 모양(온·2·4·8·16·32·64분 + 점 + 잇단음표)으로 나눈다.
 * 곡은 바꾸지 않는다: 박자 밖 음·이상한 길이는 그리기용으로만 가까운 칸에 맞추고(approx 표시), 원래 값(Rat)은 그대로 둔다.
 * 마디선을 넘는 음과 음표 하나로 못 쓰는 길이는 붙임줄로 이은 여러 조각으로 그린다
 */

/** 오선보 마디 하나 (곡 시간, 온음표 단위) */
export interface StaffBar {
  /** 마디 번호 (1부터, 못갖춘마디는 0. barAt과 같은 규칙: 박자가 바뀌기 전 덜 찬 마디도 한 마디) */
  readonly number: number;
  readonly start: Rat;
  readonly end: Rat;
  readonly beats: number;
  readonly unit: number;
  /** 박자표를 그릴지 (첫 마디, 박자가 바뀐 마디) */
  readonly showSig: boolean;
  /**
   * 이 마디를 적는 조표 (올림표 개수, 내림표면 음수). 마디 시작 자리의 곡 조표(Song.keys)다.
   * 조표가 마디 중간에서 바뀌면 다음 마디부터 새 조표로 적는다 (그 마디 남은 음은 앞 조표에 임시표로 적어 소리는 맞다)
   */
  readonly fifths: number;
  /** 조표를 그릴지 (첫 마디가 다장조가 아닐 때, 조표가 바뀐 마디) */
  readonly showKey: boolean;
  /** 조표가 바뀐 마디: 앞 조표 (새 조표에 없는 앞 조표의 올림·내림을 제자리표로 지운다) */
  readonly cancelKey?: number;
  /** 그릴 박자표가 마디 박자와 다를 때 (못갖춘마디는 본 박자표를 그린다) */
  readonly shownSig?: { readonly beats: number; readonly unit: number };
  /** 이 마디 안의 템포 표시 (첫 마디는 처음 템포를 늘 넣는다) */
  readonly tempo: readonly { readonly at: Rat; readonly bpm: number }[];
}

/** 그릴 음표·쉼표 하나 */
export interface StaffItem {
  readonly rest: boolean;
  /** 그리는 자리 (곡 시간). 박자 밖 음이면 맞춘 자리 */
  readonly start: Rat;
  /** 그리는 길이 (곡 시간) */
  readonly dur: Rat;
  /** 음표 모양: 1 = 온음표, 4 = 4분음표 … 64 */
  readonly base: number;
  readonly dots: number;
  /** 잇단음표 묶음 (num개를 occupied개 자리에). group은 트랙 안에서 묶음마다 다른 번호 */
  readonly tuplet?: { readonly group: number; readonly num: number; readonly occupied: number };
  /** MIDI 음 번호 (쉼표는 없음) */
  readonly pitch?: number;
  /** 적을 이름. 조표만 보고 적는 이름(staffSpell)과 다를 때만 있다. 읽을 때는 spellOf */
  readonly name?: NoteName;
  /** 원래 음 id (누르면 그 음으로) */
  readonly noteId?: string;
  /** 새로 치는 음의 첫 조각 (붙임줄로 이어 받은 조각·&로 이은 뒷음이 아님) */
  readonly attack: boolean;
  /** 다음 조각과 붙임줄로 잇는다 */
  readonly tie: boolean;
  /** 임시표 (마디의 조표에 견준다. n = 제자리표) */
  readonly accidental?: StaffAccidental;
  /** 앞 조각에서 붙임줄로 이어 받은 조각 (임시표를 다시 붙이지 않는다) */
  readonly tiedIn?: boolean;
  /** 같은 자리·같은 길이로 함께 치는 다른 음 (큰보표에서 트랙을 합친 화음). pitch와 겹치지 않는다 */
  readonly chord?: readonly StaffChordKey[];
  /** 드럼보로 모아 그린 음의 악기 id. 자리와 머리는 drumSeat(drum, pitch) */
  readonly drum?: string;
  /** 셈여림 (v를 pp~ff로 어림, 앞과 달라진 곳에만) */
  readonly dynamic?: string;
  /** 박자 밖 음이라 그리기용으로 자리·길이를 맞췄다 */
  readonly approx: boolean;
  /** 이음줄 곡선 (높이가 바뀌는 & 사슬에 든 음). 곡선 하나가 이 조각의 앞·뒤로 어떻게 이어지는지 */
  readonly slur?: StaffSlur;
  /** 실제로는 더 길게 울리는데 한 단에 모으느라 여기까지만 그린 음 id. 머리 뒤에 짧은 곡선을 붙인다 */
  readonly rings?: readonly string[];
  /** 만든 기록에서 읽은 기호 (기호로 묶어 보기, staffWithSymbols가 붙인다) */
  readonly symbols?: StaffSymbols;
}

/** 조각 하나(화음이면 화음 전체)에 붙는 기호. graces는 치는 순서대로 한 칸씩, 칸마다 함께 치는 음(낮은 음부터) */
export interface StaffSymbols extends Omit<NoteSymbols, "graces"> {
  readonly graces?: readonly (readonly (GraceSymbol & { readonly name?: NoteName })[])[];
  /** 트릴이 붙은 음의 높이 (화음이면 그 가운데 어느 음인지) */
  readonly trillOn?: number;
  /** 트릴이 붙은 음의 이름 (StaffItem.name과 같다) */
  readonly trillName?: NoteName;
}

/**
 * 이음줄 곡선의 한쪽 끝.
 * - edge: 사슬이 여기서 시작(끝)난다. 곡선 끝을 이 음에 둔다
 * - through: 같은 단·성부의 바로 앞(뒤) 조각과 이어진다
 * - open: 사슬이 다른 단·성부에서 이어진다. 반쪽 곡선으로 그린다
 */
export type StaffSlurSide = "edge" | "through" | "open";

export interface StaffSlur {
  readonly head: StaffSlurSide;
  readonly tail: StaffSlurSide;
}

/** 화음의 다른 음 하나 */
export interface StaffChordKey {
  readonly pitch: number;
  /** 적을 이름 (StaffItem.name과 같다) */
  readonly name?: NoteName;
  readonly noteId: string;
  readonly accidental?: StaffAccidental;
  /** 드럼보로 모아 그린 음의 악기 id */
  readonly drum?: string;
}

export interface StaffMeasure {
  readonly items: readonly StaffItem[];
  /** 마디 전체가 쉼 (온쉼표 하나로 그린다) */
  readonly fullRest: boolean;
}

export type StaffClef = TrackClef | "percussion";

export interface StaffTrack {
  readonly clef: StaffClef;
  /** bars와 같은 순서·개수 */
  readonly measures: readonly StaffMeasure[];
  /** 너무 짧아 그리기용 칸에 맞추면 사라지는 음 수 (곡에는 그대로 있다) */
  readonly hidden: number;
}

/** 셈여림 표시 (v 범위를 여섯으로 나눈다) */
export const STAFF_DYNAMICS = ["pp", "p", "mp", "mf", "f", "ff"] as const;

/** v → 셈여림 (프로필 v 범위 기준) */
export function staffDynamic(vol: number, range: { readonly min: number; readonly max: number }): string {
  const span = Math.max(1, range.max - range.min);
  const i = Math.floor(((vol - range.min) / span) * STAFF_DYNAMICS.length);
  return STAFF_DYNAMICS[Math.max(0, Math.min(STAFF_DYNAMICS.length - 1, i))]!;
}

const endOf = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);
const min = (a: Rat, b: Rat) => (cmp(a, b) <= 0 ? a : b);
const max = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);
const isInt = (r: Rat) => r.d === 1;
const isPow2 = (x: number) => x > 0 && (x & (x - 1)) === 0;
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/** 곡 끝 (가장 늦게 끝나는 음) */
function songEnd(song: Pick<Song, "tracks">): Rat {
  let end = ZERO;
  for (const t of song.tracks) for (const n of t.notes) end = max(end, endOf(n));
  return end;
}

/**
 * 곡의 마디 목록. 곡 끝(음이 없으면 한 마디)까지 박자표를 따라 마디를 나눈다.
 * 박자가 마디 중간에서 바뀌면 그 앞 마디는 덜 찬 마디로 끝낸다 (barAt과 같은 번호)
 */
export function staffBars(song: Pick<Song, "tracks" | "timeSig" | "tempo"> & Partial<Pick<Song, "keys">>): StaffBar[] {
  const sorted = [...song.timeSig].sort((a, b) => cmp(a.at, b.at));
  const sigs: { at: Rat; beats: number; unit: number }[] = [];
  for (const s of sorted) {
    if (sigs.length > 0 && cmp(sigs[sigs.length - 1]!.at, s.at) === 0) sigs[sigs.length - 1] = s;
    else sigs.push(s);
  }
  if (sigs.length === 0 || cmp(sigs[0]!.at, ZERO) > 0) sigs.unshift({ at: ZERO, beats: 4, unit: 4 });
  const end = songEnd(song);
  const raw: { start: Rat; end: Rat; beats: number; unit: number }[] = [];
  for (let i = 0; i < sigs.length; i++) {
    const sig = sigs[i]!;
    const next = sigs[i + 1]?.at;
    // 곡 끝 뒤의 박자 바뀜은 그리지 않는다 (첫 박자표만은 늘 한 마디)
    if (raw.length > 0 && cmp(sig.at, end) >= 0) break;
    const { measure } = meterGrid(sig);
    let pos = sig.at;
    do {
      const barEnd = next ? min(add(pos, measure), next) : add(pos, measure);
      raw.push({ start: pos, end: barEnd, beats: sig.beats, unit: sig.unit });
      pos = barEnd;
      // 다음 박자 바뀜이 곡 끝보다 멀어도 곡 끝에서 멈춘다 (먼 박자표 하나로 빈 마디를 잔뜩 만들지 않게)
    } while ((!next || cmp(pos, next) < 0) && cmp(pos, end) < 0);
  }
  const tempo = normalizeTempo(song.tempo);
  // 못갖춘마디: 0번 마디이고 본 박자표를 그린다. 다음 마디(1번)는 같은 박자표라 다시 그리지 않는다
  const pickup = pickupOf(song.timeSig);
  const first = pickup ? 0 : 1;
  const shown = (i: number) => (pickup && i === 0 ? pickup.main : raw[i]!);
  let bpm = tempo.length > 0 && cmp(tempo[0]!.at, ZERO) === 0 ? tempo[0]!.bpm : DEFAULT_BPM;
  let key: number | undefined;
  return raw.map((b, i) => {
    const prev = raw[i - 1];
    const before = key;
    key = keyAt(song.keys, b.start);
    const showKey = before === undefined ? key !== 0 : before !== key;
    const marks: { at: Rat; bpm: number }[] = i === 0 ? [{ at: ZERO, bpm }] : [];
    for (const e of tempo) {
      if (cmp(e.at, b.start) < 0 || cmp(e.at, b.end) >= 0 || (i === 0 && cmp(e.at, ZERO) === 0)) continue;
      if (e.bpm === bpm) continue;
      bpm = e.bpm;
      marks.push({ at: e.at, bpm: e.bpm });
    }
    const sig = shown(i);
    const prevSig = prev && shown(i - 1);
    return {
      number: i + first,
      start: b.start,
      end: b.end,
      beats: b.beats,
      unit: b.unit,
      showSig: !prevSig || prevSig.beats !== sig.beats || prevSig.unit !== sig.unit,
      ...(sig !== b ? { shownSig: { beats: sig.beats, unit: sig.unit } } : {}),
      fifths: key,
      showKey,
      ...(showKey && before !== undefined && before !== 0 ? { cancelKey: before } : {}),
      tempo: marks,
    };
  });
}

/** 마디 목록이 같은가. 음만 고친 곡은 마디가 그대로라, 앞 목록을 다시 쓰면 다른 트랙을 다시 세지 않는다 */
export function sameStaffBars(a: readonly StaffBar[], b: readonly StaffBar[]): boolean {
  const same = (x: Rat, y: Rat) => x.n === y.n && x.d === y.d;
  return (
    a.length === b.length &&
    a.every((x, i) => {
      const y = b[i]!;
      return (
        x.number === y.number &&
        same(x.start, y.start) &&
        same(x.end, y.end) &&
        x.beats === y.beats &&
        x.unit === y.unit &&
        x.showSig === y.showSig &&
        x.fifths === y.fifths &&
        x.showKey === y.showKey &&
        x.cancelKey === y.cancelKey &&
        x.shownSig?.beats === y.shownSig?.beats &&
        x.shownSig?.unit === y.shownSig?.unit &&
        x.tempo.length === y.tempo.length &&
        x.tempo.every((m, k) => m.bpm === y.tempo[k]!.bpm && same(m.at, y.tempo[k]!.at))
      );
    })
  );
}

/** 오선보 템포 묶음의 이름: 계속 느려짐 / 계속 빨라짐 / 오르내림 (악보 관례 글자라 번역하지 않는다) */
export type StaffTempoRunKind = "rit." | "accel." | "rubato";

/**
 * 템포가 자주 바뀌는 구간 하나 (오선보 템포 "간략히" 보기에서 한 표시로 묶는다).
 * 곡 시간으로 정하므로 화면 배율·배치와 상관없다
 */
export interface StaffTempoRun {
  readonly kind: StaffTempoRunKind;
  /** 묶음에 든 템포 표시 (시간 순, 3개 이상). 마지막 것이 구간이 끝난 뒤 머무는 템포 */
  readonly marks: readonly { readonly at: Rat; readonly bpm: number }[];
  /** 첫 표시가 든 마디 순서 */
  readonly firstBar: number;
  /** 마지막 표시가 든 마디 순서 */
  readonly lastBar: number;
  readonly min: number;
  readonly max: number;
}

/** 묶는 기준: 이어진 템포 표시 수 */
export const STAFF_TEMPO_RUN_MIN = 3;

/**
 * 템포 묶음 (곡 전체에서 한 번 센다). 마디 목록의 템포 표시(같은 값으로 "바뀌는" 템포는 이미 빠져 있다)를 시간 순으로 보고,
 * 이웃한 표시 사이가 한 마디 이하(앞 표시 자리 박자표의 온 마디 길이, 못갖춘마디도 본 박자표로)인 것끼리 잇는다.
 * 이어진 표시가 STAFF_TEMPO_RUN_MIN개 이상이면 묶음 하나. 계속 느려지면 rit., 계속 빨라지면 accel., 아니면 rubato
 */
export function staffTempoRuns(bars: readonly StaffBar[]): StaffTempoRun[] {
  const marks: { at: Rat; bpm: number; bar: number }[] = [];
  bars.forEach((b, i) => {
    for (const m of b.tempo) marks.push({ at: m.at, bpm: m.bpm, bar: i });
  });
  const runs: StaffTempoRun[] = [];
  const flush = (chain: typeof marks) => {
    if (chain.length < STAFF_TEMPO_RUN_MIN) return;
    const bpms = chain.map((m) => m.bpm);
    const down = bpms.every((b, k) => k === 0 || b < bpms[k - 1]!);
    const up = bpms.every((b, k) => k === 0 || b > bpms[k - 1]!);
    runs.push({
      kind: down ? "rit." : up ? "accel." : "rubato",
      marks: chain.map(({ at, bpm }) => ({ at, bpm })),
      firstBar: chain[0]!.bar,
      lastBar: chain[chain.length - 1]!.bar,
      min: Math.min(...bpms),
      max: Math.max(...bpms),
    });
  };
  let chain: typeof marks = [];
  for (const m of marks) {
    const prev = chain[chain.length - 1];
    if (prev) {
      const sig = bars[prev.bar]!.shownSig ?? bars[prev.bar]!;
      if (cmp(sub(m.at, prev.at), rat(sig.beats, sig.unit)) > 0) {
        flush(chain);
        chain = [];
      }
    }
    chain.push(m);
  }
  flush(chain);
  return runs;
}

/**
 * &로 이은 음 (원래 트랙 기준). 큰보표는 여러 트랙을 합쳐 그려서, 합친 뒤의 앞뒤 음으로 &를 보면 다른 트랙 음과 이어진 것으로 잘못 볼 수 있다.
 * 그래서 트랙마다 미리 찾아 넘긴다
 */
export interface StaffJoins {
  /** 음 id → &로 바로 이은 다음 음 id (같은 트랙, 앞 음 끝 = 다음 음 시작) */
  readonly next: ReadonlyMap<string, string>;
  /** 음 id → &로 바로 앞에서 이어 받은 음 id */
  readonly prev: ReadonlyMap<string, string>;
  /** 이음줄 사슬 (&로 이은 사슬 가운데 높이가 한 번이라도 바뀌는 것): 음 id → 사슬의 음 id들 (차례대로) */
  readonly slurOf: ReadonlyMap<string, readonly string[]>;
}

/** 트랙마다(한 배열 = 한 트랙) &로 이은 음과 이음줄 사슬을 찾는다. 같은 높이만 이은 사슬은 붙임줄이라 이음줄이 아니다 */
export function staffJoins(tracks: readonly (readonly Note[])[]): StaffJoins {
  const next = new Map<string, string>();
  const prev = new Map<string, string>();
  const slurOf = new Map<string, readonly string[]>();
  for (const notes of tracks) {
    const sorted = [...notes].filter((n) => n.dur.n > 0).sort((a, b) => cmp(a.start, b.start));
    const pitch = new Map<string, number>();
    for (let i = 0; i < sorted.length; i++) {
      const n = sorted[i]!;
      const m = sorted[i + 1];
      pitch.set(n.id, n.pitch);
      if (m && n.tie === "next" && cmp(endOf(n), m.start) === 0) {
        next.set(n.id, m.id);
        prev.set(m.id, n.id);
      }
    }
    for (const n of sorted) {
      if (prev.has(n.id) || !next.has(n.id)) continue;
      const chain = [n.id];
      for (let id = next.get(n.id); id !== undefined; id = next.get(id)) chain.push(id);
      if (new Set(chain.map((id) => pitch.get(id))).size < 2) continue;
      for (const id of chain) slurOf.set(id, chain);
    }
  }
  return { next, prev, slurOf };
}

/** 음 하나 (트랙 안) */
interface Src {
  readonly note: Note;
  readonly end: Rat;
  /** &로 앞 음에 바로 이은 음 (같은 높이면 이음줄, 다르면 슬라이드. 어느 쪽이든 새로 치지 않는다) */
  readonly joinedIn: boolean;
  /** &로 다음 음에 같은 높이로 이어진다 */
  readonly holdOut: boolean;
}

/** 마디 안 구간 (마디 시작 기준). src가 없으면 쉼 */
interface Seg {
  readonly s: Rat;
  readonly e: Rat;
  readonly src?: Src;
  /** 마디선(또는 창 경계)에서 잘린 앞·뒤 */
  readonly cutStart: boolean;
  readonly cutEnd: boolean;
  readonly moved?: boolean;
  /** 마디 안 몇 번째 구간인지 (planBar가 붙인다) */
  readonly index?: number;
}

/** 그릴 조각 (마디 시작 기준 실제 시간) */
interface Piece {
  readonly s: Rat;
  readonly e: Rat;
  readonly base: number;
  readonly dots: number;
  readonly seg: Seg;
  readonly first: boolean;
  readonly last: boolean;
  readonly tuplet?: { readonly ref: object; readonly num: number; readonly occupied: number };
}

interface Plan {
  readonly cost: number;
  readonly pieces: readonly Piece[];
  readonly hidden: number;
}

/** 음표 모양 (긴 것부터): [길이, base, 점] */
const SHAPES: readonly (readonly [Rat, number, number])[] = (() => {
  const out: [Rat, number, number][] = [];
  for (const base of [1, 2, 4, 8, 16, 32, 64]) {
    for (const dots of [0, 1, 2]) {
      if (base * 2 ** dots > 64) continue;
      out.push([mul(rat(1, base), rat(2 * 2 ** dots - 1, 2 ** dots)), base, dots]);
    }
  }
  return out.sort((a, b) => cmp(b[0], a[0]));
})();

/**
 * 쓴 길이(written) 구간 [s, e)를 음표 모양으로 나눈다. origin 기준으로 모양 길이(점 뺀 것)의 배수 자리에서만 시작하고,
 * 점음표는 끝이 구간 끝이나 박(beat) 위일 때만 쓴다 (당김음을 점음표로 흐리지 않게)
 */
function shapes(s: Rat, e: Rat, origin: Rat, beat: Rat): { s: Rat; e: Rat; base: number; dots: number }[] {
  const out: { s: Rat; e: Rat; base: number; dots: number }[] = [];
  let pos = s;
  while (cmp(pos, e) < 0) {
    const rem = sub(e, pos);
    let picked: { len: Rat; base: number; dots: number } | undefined;
    for (const [len, base, dots] of SHAPES) {
      if (cmp(len, rem) > 0) continue;
      if (!isInt(div(sub(pos, origin), rat(1, base)))) continue;
      const end = add(pos, len);
      if (dots > 0 && cmp(end, e) !== 0 && !isInt(div(sub(end, origin), beat))) continue;
      picked = { len, base, dots };
      break;
    }
    // 64분음표 칸에도 안 맞는 자리 (맞추기 전 단계에서 걸러지지만 끝없이 돌지 않게)
    if (!picked) picked = { len: rem, base: 64, dots: 0 };
    out.push({ s: pos, e: add(pos, picked.len), base: picked.base, dots: picked.dots });
    pos = add(pos, picked.len);
  }
  return out;
}

/** 2의 거듭제곱 분모이고 64분음표 칸 위인 자리 */
const onBinaryGrid = (r: Rat) => isPow2(r.d) && r.d <= 64;

/** 창 [ws, we) 안으로 자른 구간 */
function clip(segs: readonly Seg[], ws: Rat, we: Rat): Seg[] {
  const out: Seg[] = [];
  for (const g of segs) {
    if (cmp(g.e, ws) <= 0 || cmp(g.s, we) >= 0) continue;
    const s = max(g.s, ws);
    const e = min(g.e, we);
    out.push({ ...g, s, e, cutStart: g.cutStart || cmp(s, g.s) > 0, cutEnd: g.cutEnd || cmp(e, g.e) < 0 });
  }
  return out;
}

/**
 * 마디마다 그 안에 걸친 음 (notes는 시작 순, 겹쳐도 된다. 차례는 그대로). 앞에서부터 한 번만 훑는다:
 * 마디마다 모든 음을 다시 보면 큰 곡에서 마디 수 × 음 수만큼 걸려 오선보가 멈췄다
 */
function* barWindows<T>(notes: readonly T[], bars: readonly StaffBar[], startOf: (n: T) => Rat, endOf: (n: T) => Rat): Generator<readonly T[]> {
  let next = 0;
  let live: T[] = [];
  for (const bar of bars) {
    live = live.filter((n) => cmp(endOf(n), bar.start) > 0);
    for (; next < notes.length && cmp(startOf(notes[next]!), bar.end) < 0; next++) if (cmp(endOf(notes[next]!), bar.start) > 0) live.push(notes[next]!);
    yield live;
  }
}

type Kind = { kind: "binary" } | { kind: "tuplet"; m: number; n: number; a: number } | undefined;

/**
 * 창 안 구간을 그대로 쓸 수 있는지: 모두 2분할 칸 위면 binary, 창을 m(홀수)×2^a 칸으로 나눈 자리면 잇단음표.
 * 박보다 긴 창은 셋잇단·다섯잇단·일곱잇단(창 전체를 m개로)만, 박 이하 창은 여섯잇단(a = 1)까지 쓴다
 */
function kindOf(segs: readonly Seg[], ws: Rat, we: Rat, beat: Rat): Kind {
  const pts: Rat[] = [ws, we];
  for (const g of segs) pts.push(g.s, g.e);
  if (pts.every(onBinaryGrid)) return { kind: "binary" };
  const len = sub(we, ws);
  if (!isPow2(len.d) || len.n !== 1 || !onBinaryGrid(ws)) return undefined;
  let d = 1;
  for (const p of pts) d = lcm(d, div(sub(p, ws), len).d);
  let m = d;
  let a = 0;
  while (m % 2 === 0) {
    m /= 2;
    a++;
  }
  if (m === 1) return undefined;
  const long = cmp(len, beat) > 0;
  if (long ? a !== 0 || m > 7 : a > 1 || m > 15) return undefined;
  const n = 2 ** Math.floor(Math.log2(m));
  // 쓴 칸 길이가 64분음표보다 짧으면 못 쓴다
  if (cmp(div(len, rat(n * 2 ** a)), rat(1, 64)) < 0) return undefined;
  return { kind: "tuplet", m, n, a };
}

function piecesOf(segs: readonly Seg[], ws: Rat, we: Rat, beat: Rat, kind: NonNullable<Kind>): Piece[] {
  const out: Piece[] = [];
  if (kind.kind === "binary") {
    for (const g of segs) {
      const parts = shapes(g.s, g.e, ZERO, beat);
      parts.forEach((p, i) => out.push({ ...p, seg: g, first: i === 0, last: i === parts.length - 1 }));
    }
    return out;
  }
  // 잇단음표: 쓴 길이 = 실제 길이 × m/n (셋잇단 8분음표 셋 = 쓴 길이 3/8이 실제 4분음표 하나), 창 시작 기준
  const toWritten = rat(kind.m, kind.n);
  const toReal = rat(kind.n, kind.m);
  const written = mul(sub(we, ws), toWritten);
  const tuplet = { ref: {}, num: kind.m * 2 ** kind.a, occupied: kind.n * 2 ** kind.a };
  for (const g of segs) {
    const parts = shapes(mul(sub(g.s, ws), toWritten), mul(sub(g.e, ws), toWritten), ZERO, written);
    parts.forEach((p, i) =>
      out.push({
        s: add(ws, mul(p.s, toReal)),
        e: add(ws, mul(p.e, toReal)),
        base: p.base,
        dots: p.dots,
        seg: g,
        first: i === 0,
        last: i === parts.length - 1,
        tuplet,
      }),
    );
  }
  return out;
}

/** 이웃한 쉼 구간을 하나로 */
function mergeRests(segs: readonly Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const g of segs) {
    const prev = out[out.length - 1];
    if (prev && !prev.src && !g.src) out[out.length - 1] = { ...prev, e: g.e };
    else out.push(g);
  }
  return out;
}

/** 맞춰 볼 칸 수 (적은 것부터). 맞출 때는 셋잇단까지만 쓴다 (다섯·일곱잇단은 정확히 맞을 때만) */
const SNAP_DIVISIONS = [1, 2, 3, 4, 6, 8, 16] as const;

/** 이 자리부터 박자 밖으로 본다: 64분음표 3분의 1 (120 BPM에서 약 10 ms)보다 멀면 */
const SNAP_TOLERANCE = rat(1, 192);

/**
 * 그대로 못 쓰는 창: 창을 D칸(SNAP_DIVISIONS)으로 나눈 자리에 경계를 맞춰 본다. 가장 적은 칸으로 허용 오차 안에 드는 것,
 * 없으면 사라지는 음이 가장 적고 오차가 가장 작은 것. 창 경계는 움직이지 않는다
 */
function quantize(segs: readonly Seg[], ws: Rat, we: Rat, beat: Rat): Plan {
  const len = sub(we, ws);
  let best: { segs: Seg[]; hidden: number; err: number; kind: NonNullable<Kind>; within: boolean } | undefined;
  for (const d of SNAP_DIVISIONS) {
    const unit = div(len, rat(d));
    const snap = (p: Rat) => (cmp(p, ws) <= 0 ? ws : cmp(p, we) >= 0 ? we : add(ws, mul(unit, rat(Math.round(toFloat(div(sub(p, ws), unit)))))));
    let err = 0;
    let hidden = 0;
    const moved: Seg[] = [];
    for (const g of segs) {
      const s = snap(g.s);
      const e = snap(g.e);
      err = Math.max(err, Math.abs(toFloat(sub(s, g.s))), Math.abs(toFloat(sub(e, g.e))));
      if (cmp(s, e) >= 0) {
        // 다른 창·마디에 이어지는 조각은 거기서 보인다
        if (g.src && !g.cutStart && !g.cutEnd) hidden++;
        continue;
      }
      moved.push({ ...g, s, e, moved: g.moved || cmp(s, g.s) !== 0 || cmp(e, g.e) !== 0 });
    }
    // 사라진 구간 자리는 앞 구간을 늘려 메운다 (경계를 맞춘 것이라 빈 곳은 생기지 않지만 앞뒤가 붙게)
    const filled: Seg[] = [];
    for (const g of moved) {
      const prev = filled[filled.length - 1];
      if (prev && cmp(prev.e, g.s) !== 0) filled[filled.length - 1] = { ...prev, e: g.s };
      filled.push(g);
    }
    const merged = mergeRests(filled);
    const kind = kindOf(merged, ws, we, beat);
    if (!kind) continue;
    const within = hidden === 0 && err <= toFloat(SNAP_TOLERANCE);
    if (within) {
      best = { segs: merged, hidden, err, kind, within };
      break;
    }
    if (!best || hidden < best.hidden || (hidden === best.hidden && err < best.err - 1e-12)) best = { segs: merged, hidden, err, kind, within };
  }
  if (!best) {
    // 창 길이가 2분할로도 잇단으로도 안 되는 마디(박자가 이상한 자리에서 바뀐 덜 찬 마디): 구간마다 가장 가까운 모양 하나로 그리기만 한다
    const pieces: Piece[] = segs.map((g) => {
      const len = sub(g.e, g.s);
      const shape = SHAPES.find(([l]) => cmp(l, len) <= 0) ?? SHAPES[SHAPES.length - 1]!;
      return { s: g.s, e: g.e, base: shape[1], dots: shape[2], seg: { ...g, moved: true }, first: true, last: true };
    });
    return { cost: 1000 + pieces.length, pieces, hidden: 0 };
  }
  const pieces = piecesOf(best.segs, ws, we, beat, best.kind);
  return { cost: 100 + best.hidden * 50 + pieces.length + (best.kind.kind === "tuplet" ? 1 : 0), pieces, hidden: best.hidden };
}

/** 창을 더 작은 창으로: 마디 → 반 마디(박이 넷 이상 짝수) 또는 박, 박보다 길면 박, 박 이하면 둘(점 박이면 셋)로 */
function children(ws: Rat, we: Rat, bar: Rat, beat: Rat): [Rat, Rat][] {
  const len = sub(we, ws);
  const out: [Rat, Rat][] = [];
  const split = (step: Rat) => {
    for (let p = ws; cmp(p, we) < 0; p = add(p, step)) out.push([p, min(add(p, step), we)]);
  };
  if (cmp(len, beat) > 0) {
    const beats = div(len, beat);
    if (cmp(ws, ZERO) === 0 && cmp(we, bar) === 0 && isInt(beats) && beats.n >= 4 && beats.n % 2 === 0) split(div(len, rat(2)));
    else split(beat);
    return out;
  }
  const parts = len.n === 1 ? 2 : len.n === 3 ? 3 : 0;
  if (parts === 0 || cmp(div(len, rat(parts)), rat(1, 32)) < 0) return [];
  split(div(len, rat(parts)));
  return out;
}

/** 창 하나를 그리는 가장 싼 방법 (조각 수가 적고, 박자 밖으로 맞추는 일이 적은 것) */
function plan(segs: readonly Seg[], ws: Rat, we: Rat, bar: Rat, beat: Rat): Plan {
  const inside = clip(segs, ws, we);
  const kind = kindOf(inside, ws, we, beat);
  if (kind?.kind === "binary") {
    const pieces = piecesOf(inside, ws, we, beat, kind);
    return { cost: pieces.length, pieces, hidden: 0 };
  }
  const options: Plan[] = [];
  if (kind) {
    const pieces = piecesOf(inside, ws, we, beat, kind);
    options.push({ cost: pieces.length + 1, pieces, hidden: 0 });
  }
  const kids = children(ws, we, bar, beat);
  if (kids.length > 1) {
    const parts = kids.map(([a, b]) => plan(inside, a, b, bar, beat));
    options.push({ cost: parts.reduce((s, p) => s + p.cost, 0), pieces: parts.flatMap((p) => p.pieces), hidden: parts.reduce((s, p) => s + p.hidden, 0) });
  }
  if (!kind && (kids.length <= 1 || cmp(sub(we, ws), beat) <= 0)) options.push(quantize(inside, ws, we, beat));
  return options.reduce((a, b) => (b.cost < a.cost ? b : a));
}

/** 리듬 모양을 셀 때 쓰는 자리 채움 (어느 음인지는 index로 안다) */
const SHAPE_SRC: Src = { note: { id: "", start: ZERO, dur: ZERO, pitch: 0 } as Note, end: ZERO, joinedIn: false, holdOut: false };
/** 마디 리듬 → 그리는 방법. 같은 리듬이 되풀이되는 마디가 많아 큰 곡에서 셈의 대부분을 아낀다. 너무 커지면 비운다 */
const planCache = new Map<string, Plan>();
const PLAN_CACHE_MAX = 5000;

/**
 * 마디 하나를 그리는 방법. plan의 답은 구간 자리·쉼인지·잘린 끝·마디 길이·박만으로 정해지고 음 높이나 id와는 상관없다.
 * 돌려주는 조각의 seg.src는 자리 채움이므로 음은 segs[piece.seg.index]에서 찾는다
 */
function planBar(segs: readonly Seg[], len: Rat, beat: Rat): Plan {
  let key = `${len.n}/${len.d} ${beat.n}/${beat.d}`;
  for (const g of segs) key += ` ${g.s.n}/${g.s.d}-${g.e.n}/${g.e.d}${g.src ? "n" : "r"}${g.cutStart ? "<" : ""}${g.cutEnd ? ">" : ""}`;
  const was = planCache.get(key);
  if (was) return was;
  const made = plan(segs.map((g, index) => ({ ...g, index, ...(g.src ? { src: SHAPE_SRC } : {}) })), ZERO, len, len, beat);
  if (planCache.size >= PLAN_CACHE_MAX) planCache.clear();
  planCache.set(key, made);
  return made;
}

/**
 * 트랙 하나의 오선보 (마디마다). bars는 staffBars 결과.
 * volume은 프로필 v 범위 (셈여림 어림)
 */
export interface StaffTrackOptions {
  /** 음자리표를 정해 둔다 (큰보표의 위·아래 단, 타악기). 없으면 음높이 가운데값으로 고른다 */
  readonly clef?: StaffClef;
  /** 대표 음 id → 같은 자리·길이로 함께 치는 다른 음 (화음으로 한 음표에 그린다) */
  readonly chords?: ReadonlyMap<string, readonly Note[]>;
  /** 셈여림을 쓸지 (한 단의 둘째 성부는 겹쳐 쓰지 않는다). 기본 true */
  readonly dynamics?: boolean;
  /** &로 이은 음 (원래 트랙 기준, staffJoins). 없으면 notes를 한 트랙으로 보고 찾는다 */
  readonly joins?: StaffJoins;
  /** 음 id → 악기 id (드럼보로 모아 그릴 때, staffDrums) */
  readonly drums?: ReadonlyMap<string, string>;
  /** 음 id → 적을 이름 (staffNoteNames). 없는 음은 조표만 보고 적는다 */
  readonly names?: ReadonlyMap<string, NoteName>;
  /** 뒤 음에 자리를 내주려고 짧게 그리는 음 id (staff-merge.ts). 그 음의 마지막 조각에 rings로 남긴다 */
  readonly cuts?: ReadonlySet<string>;
}

/** 이름이 조표만 보고 적는 이름과 다를 때만 필드로 둔다 */
function ownName(pitch: number, name: NoteName | undefined, fifths: number): { readonly name?: NoteName } {
  return name === undefined || name === spellingName(staffSpell(pitch, fifths)) ? {} : { name };
}

export function staffTrack(notes: readonly Note[], bars: readonly StaffBar[], volume: { readonly min: number; readonly max: number }, options: StaffTrackOptions = {}): StaffTrack {
  const percussion = options.clef === "percussion";
  const sorted = [...notes].filter((n) => n.dur.n > 0).sort((a, b) => cmp(a.start, b.start));
  const joins = options.joins ?? staffJoins([notes]);
  const pitchOf = new Map<string, number>();
  for (const n of sorted) pitchOf.set(n.id, n.pitch);
  for (const list of options.chords?.values() ?? []) for (const n of list) pitchOf.set(n.id, n.pitch);
  const srcs: Src[] = sorted.map((note) => {
    const next = joins.next.get(note.id);
    return {
      note,
      end: endOf(note),
      joinedIn: joins.prev.has(note.id),
      // 다음 음이 다른 트랙 음과 합쳐진 화음이어도 원래 트랙에서 이은 음과 높이를 견준다
      holdOut: next !== undefined && pitchOf.get(next) === note.pitch,
    };
  });
  const drumOf = (id: string) => {
    const drum = options.drums?.get(id);
    return drum === undefined ? {} : { drum };
  };
  let group = 0;
  const measures: { items: StaffItem[]; fullRest: boolean }[] = [];
  const all: { item: StaffItem; src: Src | undefined; endsNote: boolean }[] = [];
  const windows = barWindows(srcs, bars, (x) => x.note.start, (x) => x.end);
  for (const bar of bars) {
    const named = (n: Note) => (options.names && !percussion ? ownName(n.pitch, options.names.get(n.id), bar.fifths) : {});
    const len = sub(bar.end, bar.start);
    const inBar = windows.next().value as readonly Src[];
    // 잇단음표 묶음 번호 (planBar의 답은 여러 마디가 함께 쓰므로 마디마다 새로 센다)
    const groups = new Map<object, number>();
    const segs: Seg[] = [];
    let pos = ZERO;
    for (const src of inBar) {
      // 한 트랙은 한 번에 한 음: 겹친 앞부분은 앞 음이 차지한다
      const s = max(sub(src.note.start, bar.start), pos);
      const e = min(sub(src.end, bar.start), len);
      if (cmp(s, e) >= 0) continue;
      if (cmp(s, pos) > 0) segs.push({ s: pos, e: s, cutStart: false, cutEnd: false });
      segs.push({ s, e, src, cutStart: cmp(src.note.start, add(bar.start, s)) < 0, cutEnd: cmp(src.end, add(bar.start, e)) > 0 });
      pos = e;
    }
    if (cmp(pos, len) < 0) segs.push({ s: pos, e: len, cutStart: false, cutEnd: false });
    if (segs.every((g) => !g.src)) {
      measures.push({ items: [], fullRest: true });
      continue;
    }
    const { beat } = meterGrid(bar);
    const p = planBar(segs, len, beat);
    const items: StaffItem[] = [];
    for (const piece of p.pieces) {
      const src = piece.seg.src && segs[piece.seg.index!]!.src;
      let tuplet: StaffItem["tuplet"];
      if (piece.tuplet) {
        let id = groups.get(piece.tuplet.ref);
        if (id === undefined) groups.set(piece.tuplet.ref, (id = group++));
        tuplet = { group: id, num: piece.tuplet.num, occupied: piece.tuplet.occupied };
      }
      const item: StaffItem = {
        rest: !src,
        start: add(bar.start, piece.s),
        dur: sub(piece.e, piece.s),
        base: piece.base,
        dots: piece.dots,
        ...(tuplet ? { tuplet } : {}),
        ...(src ? { pitch: src.note.pitch, noteId: src.note.id, ...named(src.note), ...drumOf(src.note.id) } : {}),
        ...(src && options.chords?.get(src.note.id)?.length ? { chord: options.chords.get(src.note.id)!.map((n) => ({ pitch: n.pitch, noteId: n.id, ...named(n), ...drumOf(n.id) })) } : {}),
        attack: !!src && piece.first && !piece.seg.cutStart && !src.joinedIn,
        tie: false,
        approx: !!src && !!piece.seg.moved,
      };
      if (src && options.cuts && piece.last && !piece.seg.cutEnd) {
        const rings = idsOf(item).filter((id) => options.cuts!.has(id));
        if (rings.length > 0) (item as { rings?: readonly string[] }).rings = rings;
      }
      items.push(item);
      all.push({ item, src, endsNote: !!src && piece.last && !piece.seg.cutEnd });
    }
    measures.push({ items, fullRest: false });
  }
  // 붙임줄: 같은 음의 다음 조각, 또는 &로 같은 높이를 이어 받는 다음 음
  const tied = new Set<StaffItem>();
  const tiedFrom = new Set<StaffItem>();
  const srcOf = new Map<StaffItem, Src>();
  for (let i = 0; i < all.length; i++) {
    const { item, src, endsNote } = all[i]!;
    if (src) srcOf.set(item, src);
    const next = all[i + 1];
    if (!src || !next?.src) continue;
    if (cmp(add(item.start, item.dur), next.item.start) !== 0) continue;
    if (next.src === src ? !endsNote : endsNote && src.holdOut && next.src.note.pitch === src.note.pitch && joins.next.get(src.note.id) === next.src.note.id) {
      tied.add(item);
      tiedFrom.add(next.item);
    }
  }
  const slurs = percussion ? new Map<StaffItem, StaffSlur>() : slurMarks(all, joins, sorted, options.chords);
  // 임시표(마디마다 새로. 붙임줄로 이어 받은 조각에는 쓰지 않는다)·셈여림(트랙 전체, 새로 치는 음에서 달라질 때)
  let dynamic: string | undefined;
  const out: StaffMeasure[] = measures.map((m, mi) => {
    const fifths = bars[mi]?.fifths ?? 0;
    const marker = accidentalMarker(fifths);
    const items = m.items.map((item) => {
      let next: StaffItem = tied.has(item) ? { ...item, tie: true } : item;
      const slur = slurs.get(item);
      if (slur) next = { ...next, slur };
      if (item.pitch === undefined) return next;
      if (tiedFrom.has(item)) next = { ...next, tiedIn: true };
      // 타악기는 음높이를 그리지 않아 임시표가 없다
      if (!percussion && !tiedFrom.has(item)) {
        const mark = (x: { readonly pitch: number; readonly name?: NoteName }) => marker(spellOf(x, fifths));
        const acc = mark({ ...item, pitch: item.pitch });
        if (acc) next = { ...next, accidental: acc };
        if (item.chord)
          next = {
            ...next,
            chord: item.chord.map((c) => {
              const a = mark(c);
              return a ? { ...c, accidental: a } : c;
            }),
          };
      }
      if (item.attack && options.dynamics !== false) {
        const d = staffDynamic(srcOf.get(item)?.note.vol ?? volume.max, volume);
        if (d !== dynamic) next = { ...next, dynamic: d };
        dynamic = d;
      }
      return next;
    });
    return { items, fullRest: m.fullRest };
  });
  const shown = new Set(all.map((x) => x.src));
  return { clef: options.clef ?? clefOf(sorted), measures: out, hidden: srcs.filter((x) => !shown.has(x)).length };
}

/**
 * 음에 붙은 기호를 그 음을 그린 조각에 붙인다 (madeSymbols). 화음은 음마다 붙은 기호를 모은다.
 * 붙임줄로 나눠 그린 음은 스타카토 점을 마지막 조각에, 나머지 기호를 첫 조각에 둔다. shift: 옥타브 올려 적는 악기의 반음 수 (꾸밈음 높이).
 * bars가 있으면 꾸밈음도 조표에 맞는 이름으로 적는다 (staffGraceNames).
 * own: 음에 적어 둔 것. ottava = 음마다 더 옮겨 적은 반음 수 (8va·8vb. 꾸밈음은 본음을 따른다), picked = 꾸밈음도 직접 고른 이름으로
 */
export function staffWithSymbols(track: StaffTrack, marks: ReadonlyMap<string, NoteSymbols>, octave = 0, bars?: readonly StaffBar[], own: { readonly ottava?: ReadonlyMap<string, number> | undefined; readonly picked?: boolean } = {}): StaffTrack {
  if (marks.size === 0) return track;
  const seen = new Set<string>();
  const of = (item: StaffItem, fifths: number | undefined): StaffSymbols | undefined => {
    let out: StaffSymbols | undefined;
    const heads = [item, ...(item.chord ?? [])];
    for (const [k, id] of idsOf(item).entries()) {
      const m = marks.get(id);
      if (!m) continue;
      const { staccato, graces, ...head } = m;
      const shift = octave + (own.ottava?.get(id) ?? 0);
      if (staccato && !item.tie) out = { ...out, staccato };
      if (seen.has(id)) continue;
      seen.add(id);
      // 화음 음마다 꾸밈음이 있으면 본음에 가까운 것부터 맞춰 화음으로 쌓는다
      const was = out?.graces ?? [];
      const main = heads[k]?.pitch;
      const names = fifths === undefined || main === undefined || !graces ? undefined : staffGraceNames(graces, main - shift, fifths);
      const list = (graces ?? []).map((g, i) => {
        const name = (own.picked ? pitchNameOf(g) : undefined) ?? names?.[i];
        return shift === 0 && name === undefined ? g : { ...g, pitch: g.pitch + shift, ...(names ? ownName(g.pitch, name, fifths ?? 0) : name === undefined ? {} : { name }) };
      });
      const count = Math.max(was.length, list.length);
      const columns = Array.from({ length: count }, (_, i) => {
        const mine = list[i - count + list.length];
        return [...(was[i - count + was.length] ?? []), ...(mine ? [mine] : [])].sort((a, b) => a.pitch - b.pitch);
      });
      out = { ...out, ...head, ...(count > 0 ? { graces: columns } : {}), ...(head.trill && main !== undefined ? { trillOn: main, ...(heads[k]!.name === undefined ? {} : { trillName: heads[k]!.name }) } : {}) };
    }
    return out && Object.keys(out).length > 0 ? out : undefined;
  };
  return {
    ...track,
    // 기호가 없는 마디는 받은 것 그대로 (마디로 찾는 캐시가 맞게)
    measures: track.measures.map((m, mi) => {
      const items = m.items.map((item) => {
        const symbols = item.rest ? undefined : of(item, bars && track.clef !== "percussion" ? (bars[mi]?.fifths ?? 0) : undefined);
        return symbols ? { ...item, symbols } : item;
      });
      return items.every((item, k) => item === m.items[k]) ? m : { ...m, items };
    }),
  };
}

/** 조각의 음 id들 (대표 음 + 화음) */
const idsOf = (item: StaffItem): string[] => (item.noteId === undefined ? [] : [item.noteId, ...(item.chord ?? []).map((c) => c.noteId)]);

/**
 * 이음줄 곡선 표시. 한 사슬에 곡선 하나: 조각마다 바로 앞·뒤 조각(같은 단·성부, 맞닿음)이 같은 사슬이면 through.
 * 화음은 대표 음이나 화음 음 가운데 처음 찾은 사슬 하나만 쓴다 (여러 트랙이 같이 이어져도 곡선은 하나).
 * 사슬이 다른 단·성부로 넘어가면 open (반쪽 곡선). 사슬 끝 음이 너무 짧아 안 그려졌으면 그려진 음에서 끝낸다 (edge)
 */
function slurMarks(all: readonly { item: StaffItem; src: Src | undefined }[], joins: StaffJoins, sorted: readonly Note[], chords: ReadonlyMap<string, readonly Note[]> | undefined): Map<StaffItem, StaffSlur> {
  const out = new Map<StaffItem, StaffSlur>();
  if (joins.slurOf.size === 0) return out;
  // 이 단·성부에 든 음과 그려진 음
  const lane = new Set<string>();
  for (const n of sorted) {
    lane.add(n.id);
    for (const c of chords?.get(n.id) ?? []) lane.add(c.id);
  }
  const shown = new Set<string>();
  for (const { item } of all) for (const id of idsOf(item)) shown.add(id);
  const chainOf = (item: StaffItem | undefined): { chain: readonly string[]; at: number } | undefined => {
    if (!item || item.rest) return undefined;
    for (const id of idsOf(item)) {
      const chain = joins.slurOf.get(id);
      if (chain) return { chain, at: chain.indexOf(id) };
    }
    return undefined;
  };
  const touching = (a: StaffItem, b: StaffItem) => cmp(add(a.start, a.dur), b.start) === 0;
  /** 사슬 남은 음이 모두 이 단에 있고 하나도 안 그려졌다 (= 여기서 끝으로 본다) */
  const ends = (rest: readonly string[]) => rest.every((id) => lane.has(id) && !shown.has(id));
  for (let i = 0; i < all.length; i++) {
    const item = all[i]!.item;
    const here = chainOf(item);
    if (!here) continue;
    const linked = (other: StaffItem | undefined, after: boolean): boolean => {
      const there = chainOf(other);
      if (!there || there.chain !== here.chain) return false;
      return after ? there.at >= here.at && touching(item, other!) : there.at <= here.at && touching(other!, item);
    };
    const head: StaffSlurSide = linked(all[i - 1]?.item, false) ? "through" : ends(here.chain.slice(0, here.at)) ? "edge" : "open";
    const tail: StaffSlurSide = linked(all[i + 1]?.item, true) ? "through" : ends(here.chain.slice(here.at + 1)) ? "edge" : "open";
    out.set(item, { head, tail });
  }
  return out;
}

/**
 * 악기마다 오선보 모양: 건반·하프처럼 두 손으로 치는 악기는 큰보표(높은·낮은음자리표 두 단, 악보 트랙을 합쳐 그린다),
 * 타악기는 음높이 없는 한 단, 나머지는 지금처럼 트랙마다 한 단. 게임 한도가 아니라 표기 규칙이라 여기 둔다
 */
export type StaffKind = "grand" | "single" | "percussion";

const GRAND_STAFF: ReadonlySet<string> = new Set(["piano", "harp", "lyre", "music-box", "gramophone"]);

export function staffKindOf(canonical: string): StaffKind {
  if (GRAND_STAFF.has(canonical)) return "grand";
  if (INSTRUMENTS.find((i) => i.id === canonical)?.percussion) return "percussion";
  return "single";
}

/**
 * 오선보 음자리표의 옥타브 표시. mark "8vb" = 적은 음보다 한 옥타브 낮게 소리 난다, "8va" = 한 옥타브 높게, "15ma" = 두 옥타브 높게.
 * shift: 그 표시에 맞춰 적을 때 MML 음에 더할 반음 수. clef: 음역과 상관없이 쓸 음자리표
 */
export interface StaffOctave {
  readonly mark?: "8va" | "8vb" | "15ma";
  readonly shift: number;
  readonly clef?: TrackClef;
}

/** 음자리표와 높이를 정하는 방법 */
export interface StaffWriting {
  /** 악기마다 관례대로 쓰는 음자리표와 고른 음자리표(clef)를 따른다. 끄면 기타만 높은음자리표(아래 8)로 정하고 나머지는 음역으로 */
  readonly clefs?: boolean;
  /** 이 트랙에서 고른 음자리표 (Track.staffClef) */
  readonly clef?: TrackClef | undefined;
  /** 소리 나는 높이로 적는다: 옥타브 높게 나는 악기를 그만큼 올려 적고 8va·15ma를 떼며(낮게 나는 악기는 내려 적고 8vb를 뗀다), 기타 종류와 베이스는 관례대로 한 옥타브 더 올려 8vb로 적는다 */
  readonly sounding?: boolean;
}

/**
 * 악기의 관례 음자리표. octaveUp = 소리보다 한 옥타브 높여 적는다(아래 8). 게임 한도가 아니라 표기 규칙이라 여기 둔다.
 * 축제·튜닝 악기는 바탕 악기와 같다
 */
const HOME_CLEFS: Readonly<Record<string, { readonly clef: TrackClef; readonly octaveUp?: boolean }>> = {
  "folk-guitar": { clef: "treble", octaveUp: true },
  lute: { clef: "treble", octaveUp: true },
  "electric-guitar": { clef: "treble", octaveUp: true },
  "bass-guitar": { clef: "bass", octaveUp: true },
  cello: { clef: "bass" },
};
/** 축제·튜닝 악기의 바탕 악기 */
export const baseInstrument = (canonical: string) => canonical.replace(/^(festival|tuned)-/, "");

/**
 * 악기의 음자리표 옥타브 표시. 기타는 한 옥타브 높여 적고 8vb, 게임에서 한 옥타브 높게 소리 나는 악기
 * (soundingOctave = GameProfile.soundingOctave, 실로폰·오르골)는 MML 높이 그대로 적고 8va, 두 옥타브면 15ma (PC 바이올린).
 * 한 옥타브 낮게 나는 악기(모바일 샬루모)도 MML 높이 그대로 적고 8vb를 붙인다. 기타의 8vb와 달리 shift가 0이다.
 * MML 높이로 적을 때 한 옥타브 올려 적는 8vb는 MML 높이 그대로 나는 기타와 류트에만 쓴다 (PC 일렉트릭 기타·베이스는 이미 8va·15ma라 소리 나는 높이로 적을 때만)
 */
export function staffOctaveOf(canonical: string, soundingOctave: Readonly<Record<string, number>>, writing: StaffWriting = {}): StaffOctave {
  const up = soundingOctave[canonical] ?? 0;
  const base = baseInstrument(canonical);
  const home = writing.clefs || base === "folk-guitar" ? HOME_CLEFS[base] : undefined;
  const clef = (writing.clefs ? writing.clef : undefined) ?? home?.clef;
  const fixed = clef ? { clef } : {};
  const octaveUp = home?.octaveUp === true && clef === home.clef && (writing.sounding === true || up === 0);
  if (writing.sounding) return { ...(octaveUp ? { mark: "8vb" as const } : {}), shift: 12 * (up + (octaveUp ? 1 : 0)), ...fixed };
  if (octaveUp) return { mark: "8vb", shift: 12, ...fixed };
  if (up === 1) return { mark: "8va", shift: 0, ...fixed };
  if (up === 2) return { mark: "15ma", shift: 0, ...fixed };
  if (up === -1) return { mark: "8vb", shift: 0, ...fixed };
  return { shift: 0, ...fixed };
}

/** 큰보표에서 위·아래 단을 나누는 음: 가온 도(o4c = 60)부터 위 단 */
export const GRAND_SPLIT = 60;

/** 한 단의 성부 수 (기둥 위·아래 둘). 더 겹치는 음은 일찍 끝나는 성부에 넣고, 겹친 앞부분은 앞 음이 차지한다 */
const MAX_VOICES = 2;

/**
 * 음들을 한 단에 그릴 성부로 나눈다. 같은 자리·같은 길이·같은 붙임(&)인 음은 화음 하나로 묶고(대표 = 가장 높은 음),
 * 앞 성부가 비어 있으면 거기에, 아니면 다음 성부에, 다 차 있으면 가장 일찍 끝나는 성부에 넣는다
 */
export function staffVoices(notes: readonly Note[]): { notes: Note[]; chords: Map<string, Note[]> }[] {
  const sorted = [...notes].filter((n) => n.dur.n > 0).sort((a, b) => cmp(a.start, b.start) || b.pitch - a.pitch);
  const groups: Note[][] = [];
  // 시작 순이라 같은 때 시작한 묶음은 끝에 모여 있다. 거기만 본다 (모든 묶음을 다시 보면 음 수의 제곱만큼 걸린다)
  let from = 0;
  for (const n of sorted) {
    while (from < groups.length && cmp(groups[from]![0]!.start, n.start) < 0) from++;
    let g: Note[] | undefined;
    for (let i = from; i < groups.length && !g; i++) if (sameShape(groups[i]![0]!, n) && !groups[i]!.some((m) => m.pitch === n.pitch)) g = groups[i];
    if (g) g.push(n);
    else groups.push([n]);
  }
  groups.sort((a, b) => cmp(a[0]!.start, b[0]!.start) || b[0]!.pitch - a[0]!.pitch);
  const voices: { notes: Note[]; chords: Map<string, Note[]>; end: Rat }[] = [];
  for (const g of groups) {
    const start = g[0]!.start;
    let v = voices.find((x) => cmp(x.end, start) <= 0);
    if (!v && voices.length < MAX_VOICES) voices.push((v = { notes: [], chords: new Map(), end: ZERO }));
    v ??= voices.reduce((a, b) => (cmp(b.end, a.end) < 0 ? b : a));
    const [head, ...rest] = g;
    v.notes.push(head!);
    if (rest.length > 0) v.chords.set(head!.id, rest);
    v.end = max(v.end, endOf(head!));
  }
  return voices.map(({ notes, chords }) => ({ notes, chords }));
}

/** 큰보표 한 단: 성부마다 오선보 (첫 성부는 기둥 위, 둘째는 아래) */
export interface StaffGrandStaff {
  readonly voices: readonly StaffTrack[];
  /** 이 단의 8va·8vb (ottava를 켰을 때만) */
  readonly ottava?: StaffOttava;
}

/** 큰보표에서 위·아래 단을 나눈 방법. track = 트랙마다 한 단, pitch = 음마다 가온 도 기준 */
export type StaffGrandSplit = "track" | "pitch";

export interface StaffGrand {
  readonly upper: StaffGrandStaff;
  readonly lower: StaffGrandStaff;
  readonly split: StaffGrandSplit;
  /**
   * 단마다 든 트랙 (tracks 안 자리, 높은 트랙이 앞). split이 track일 때만 나뉜다:
   * pitch면 모든 트랙이 두 단에 걸치므로 upper에 트랙 순서대로 모두, lower는 비운다.
   * 음이 없는 트랙은 어느 단에도 없어서 upper 끝에 붙인다 (맨 앞 칸 이름이 빠지지 않게)
   */
  readonly trackSides: { readonly upper: readonly number[]; readonly lower: readonly number[] };
}

/** 트랙 나눔을 그만두는 덧줄 수: 이보다 많은 덧줄이 붙는 음이 한 트랙의 4분의 1을 넘으면 가온 도 나눔으로 되돌린다 */
const GRAND_LEDGER_MAX = 5;
const GRAND_LEDGER_SHARE = 1 / 4;

/** 음 하나에 붙는 덧줄 수 (조표 없이 적은 글자 자리 기준). 높은음자리표 오선 = E4-F5, 낮은음자리표 = G2-A3 */
export function staffLedgerLines(pitch: number, clef: "treble" | "bass"): number {
  const sp = staffSpell(pitch, 0);
  const step = spellingStep(sp);
  const [bottom, top] = clef === "treble" ? [4 * 7 + 2, 5 * 7 + 3] : [2 * 7 + 4, 3 * 7 + 5];
  if (step > top) return Math.floor((step - top) / 2);
  if (step < bottom) return Math.floor((bottom - step) / 2);
  return 0;
}

/** 음높이 가운데값 (아래쪽 가운데) */
export const medianPitch = (notes: readonly Note[]): number => {
  const pitches = notes.map((n) => n.pitch).sort((a, b) => a - b);
  return pitches[Math.floor((pitches.length - 1) / 2)]!;
};

/**
 * 큰보표 단을 트랙마다 정한다: 트랙 음높이 가운데값이 가온 도 이상이면 위 단, 아니면 아래 단.
 * 음이 있는 트랙이 둘 미만이거나, 한쪽 단으로 몰리거나, 덧줄이 아주 많은 트랙이 있으면 undefined (가온 도 나눔)
 */
function grandTrackSides(groups: readonly (readonly Note[])[]): { upper: Note[][]; lower: Note[][]; upperTracks: number[]; lowerTracks: number[] } | undefined {
  const tracks = groups.map((g, i) => ({ notes: g.filter((n) => n.dur.n > 0), i })).filter((g) => g.notes.length > 0);
  if (tracks.length < 2) return undefined;
  // 높은 트랙이 앞 (같으면 트랙 순서). i = groups 안 자리
  const ranked = tracks.map(({ notes, i }) => ({ notes, i, mid: medianPitch(notes) })).sort((a, b) => b.mid - a.mid || a.i - b.i);
  const upper = ranked.filter((t) => t.mid >= GRAND_SPLIT);
  const lower = ranked.filter((t) => t.mid < GRAND_SPLIT);
  if (upper.length === 0 || lower.length === 0) return undefined;
  const crowded = (notes: readonly Note[], clef: "treble" | "bass") => notes.filter((n) => staffLedgerLines(n.pitch, clef) > GRAND_LEDGER_MAX).length > notes.length * GRAND_LEDGER_SHARE;
  if (upper.some((t) => crowded(t.notes, "treble")) || lower.some((t) => crowded(t.notes, "bass"))) return undefined;
  return { upper: upper.map((t) => [...t.notes]), lower: lower.map((t) => [...t.notes]), upperTracks: upper.map((t) => t.i), lowerTracks: lower.map((t) => t.i) };
}

/** 큰보표 단마다 그릴 트랙 (트랙 자리). 트랙대로 나누지 못해 가온 도로 나누면 undefined: 모든 트랙이 두 단에 섞인다 */
export function staffGrandSides(groups: readonly (readonly Note[])[]): { readonly upper: readonly number[]; readonly lower: readonly number[] } | undefined {
  const sides = grandTrackSides(groups);
  return sides && { upper: sides.upperTracks, lower: sides.lowerTracks };
}

/** 같은 자리·같은 길이·같은 붙임(&)인가 */
const sameShape = (a: Note, b: Note) => cmp(a.start, b.start) === 0 && cmp(a.dur, b.dur) === 0 && (a.tie ?? null) === (b.tie ?? null);

/**
 * 한 단에 든 트랙들(높은 트랙이 앞)을 성부로 나눈다. 마디마다 정한다:
 * 그 마디에 소리 나는 트랙이 하나이거나 모두 같은 리듬이면 화음 한 줄(첫 성부), 다르면 가장 높은 트랙이 첫 성부, 나머지가 둘째 성부.
 * 마디선을 넘는 음은 시작한 마디의 성부를 따른다. 바라는 성부가 차 있으면 빈 성부, 둘 다 차 있으면 바라는 성부 (겹친 앞부분은 앞 음이 차지)
 */
export function staffTrackVoices(tracks: readonly (readonly Note[])[], bars: readonly StaffBar[]): { notes: Note[]; chords: Map<string, Note[]> }[] {
  const groups = voiceGroups(tracks, bars);
  const voices = [0, 1].map(() => ({ notes: [] as Note[], chords: new Map<string, Note[]>(), end: ZERO }));
  for (const g of groups) {
    const start = g.notes[0]!.start;
    const free = (i: number) => cmp(voices[i]!.end, start) <= 0;
    // 바라는 성부가 차 있으면 빈 성부로. 둘 다 차 있으면 바라는 성부에 둔다 (겹친 앞부분은 앞 음이 차지, 높은 트랙 성부를 뺏지 않는다)
    const vi = free(g.v) || !free(1 - g.v) ? g.v : 1 - g.v;
    const v = voices[vi]!;
    const [head, ...rest] = g.notes;
    v.notes.push(head!);
    if (rest.length > 0) v.chords.set(head!.id, rest);
    v.end = max(v.end, endOf(head!));
  }
  // 첫 성부가 비면 둘째 성부를 첫 성부로 올린다
  const used = voices.filter((v) => v.notes.length > 0);
  return used.map(({ notes, chords }) => ({ notes, chords }));
}

/**
 * 한 단에 든 트랙들(높은 트랙이 앞)의 음을 한 음표로 그릴 묶음과 바라는 성부(0 = 첫, 1 = 둘째)로 나눈다 (staffTrackVoices의 규칙). 시작 순.
 * pairs면 그 마디에서 가장 높은 트랙과 리듬이 같은 트랙도 첫 성부로 보내 화음으로 묶는다 (가락과 화음이 같이 움직이고 낮은 음만 따로 갈 때)
 */
export function voiceGroups(tracks: readonly (readonly Note[])[], bars: readonly StaffBar[], pairs = false): { readonly v: number; readonly notes: Note[] }[] {
  const lists = tracks.map((t) => [...t].filter((n) => n.dur.n > 0).sort((a, b) => cmp(a.start, b.start)));
  // 음 id → 바라는 성부 (0 = 첫, 1 = 둘째)
  const want = new Map<string, number>();
  let bi = 0;
  const windows = lists.map((l) => barWindows(l, bars, (n) => n.start, endOf));
  for (const bar of bars) {
    const inBar = windows.map((w) => w.next().value as readonly Note[]);
    const active = inBar.map((l, t) => ({ l, t })).filter((x) => x.l.length > 0);
    const [first, ...others] = active;
    const follows = (l: readonly Note[]) => l.length === first!.l.length && l.every((n, k) => sameShape(n, first!.l[k]!));
    const same = !!first && others.every((o) => follows(o.l));
    for (const { l, t } of active) {
      const v = same || t === first!.t || (pairs && follows(l)) ? 0 : 1;
      for (const n of l) if (cmp(n.start, bar.start) >= 0 || (bi === 0 && !want.has(n.id))) want.set(n.id, v);
    }
    bi++;
  }
  // 같은 성부를 바라는 같은 모양 음은 화음 하나 (대표 = 가장 높은 음, 같은 높이는 묶지 않는다)
  const all = lists.flat().sort((a, b) => cmp(a.start, b.start) || b.pitch - a.pitch);
  const groups: { v: number; notes: Note[] }[] = [];
  // 시작 순이라 같은 때 시작한 묶음만 본다 (staffVoices와 같다)
  let from = 0;
  for (const n of all) {
    const v = want.get(n.id) ?? 0;
    while (from < groups.length && cmp(groups[from]!.notes[0]!.start, n.start) < 0) from++;
    let g: { v: number; notes: Note[] } | undefined;
    for (let i = from; i < groups.length && !g; i++) {
      const x = groups[i]!;
      if (x.v === v && sameShape(x.notes[0]!, n) && !x.notes.some((m) => m.pitch === n.pitch)) g = x;
    }
    if (g) g.notes.push(n);
    else groups.push({ v, notes: [n] });
  }
  return groups.sort((a, b) => cmp(a.notes[0]!.start, b.notes[0]!.start) || a.v - b.v || b.notes[0]!.pitch - a.notes[0]!.pitch);
}

/**
 * 셈여림을 트랙마다 센다: 새로 치는 음에서 그 트랙의 v 단계가 바뀌었고, 그 단에 마지막으로 적은 표시와 다를 때만 적는다.
 * 같은 자리에는 하나만 (먼저 바뀐 트랙 = 높은 음). 트랙 v가 번갈아 나와도 표시는 바뀌지 않는다
 */
export function trackDynamics(voices: readonly StaffTrack[], noteOf: ReadonlyMap<string, Note>, trackOf: ReadonlyMap<string, number>, volume: { readonly min: number; readonly max: number }): StaffTrack[] {
  const events: { v: number; mi: number; k: number; item: StaffItem }[] = [];
  voices.forEach((t, v) => t.measures.forEach((m, mi) => m.items.forEach((item, k) => item.attack && item.noteId !== undefined && events.push({ v, mi, k, item }))));
  events.sort((a, b) => cmp(a.item.start, b.item.start) || a.v - b.v);
  const last = new Map<number, string>();
  let written: string | undefined;
  const marks = new Map<StaffItem, string>();
  for (let i = 0; i < events.length; ) {
    let j = i;
    let pick: string | undefined;
    for (; j < events.length && cmp(events[j]!.item.start, events[i]!.item.start) === 0; j++) {
      for (const id of idsOf(events[j]!.item)) {
        const note = noteOf.get(id);
        if (!note) continue;
        const track = trackOf.get(id) ?? -1;
        const d = staffDynamic(note.vol ?? volume.max, volume);
        if (last.get(track) !== d) pick ??= d;
        last.set(track, d);
      }
    }
    if (pick !== undefined && pick !== written) {
      marks.set(events[i]!.item, pick);
      written = pick;
    }
    i = j;
  }
  return voices.map((t) => ({
    ...t,
    measures: t.measures.map((m) => ({
      ...m,
      items: m.items.map((item) => {
        const d = marks.get(item);
        const { dynamic: _d, ...rest } = item;
        return d ? { ...rest, dynamic: d } : rest;
      }),
    })),
  }));
}

/**
 * 큰보표: 한 악보(연주자)의 트랙을 위(높은음자리표)·아래(낮은음자리표) 단에 나눈다. 곡은 바꾸지 않는다.
 * - 트랙이 둘 이상이고 위·아래로 갈리면 트랙마다 단을 정한다 (트랙 음높이 가운데값 ≥ 가온 도면 위). 성부는 마디마다 트랙대로 (staffTrackVoices)
 * - 트랙이 하나뿐이거나 한쪽 단으로 몰리거나 덧줄이 아주 많은 트랙이 있으면 음마다 가온 도로 나눈다
 * 화음 압축으로 여러 트랙에 흩어진 음도 같은 자리·길이면 한 화음으로 다시 모인다. 셈여림은 트랙마다 센다
 */
export function staffGrand(
  notes: readonly Note[],
  bars: readonly StaffBar[],
  volume: { readonly min: number; readonly max: number },
  /** &로 이은 음 (원래 트랙 기준). 없으면 notes를 한 트랙으로 본다 */
  joins: StaffJoins = staffJoins([notes]),
  /** 트랙마다 음 (notes를 나눈 것). 없으면 notes를 한 트랙으로 본다 */
  tracks: readonly (readonly Note[])[] = [notes],
  names?: ReadonlyMap<string, NoteName>,
  /** 음에 적어 둔 8va·8vb를 단마다 그린다. 단은 소리 나는 높이로 먼저 정한다 */
  ottavas = false,
): StaffGrand {
  const noteOf = new Map<string, Note>();
  for (const n of notes) noteOf.set(n.id, n);
  const trackOf = new Map<string, number>();
  tracks.forEach((t, i) => t.forEach((n) => trackOf.set(n.id, i)));
  const build = (own: readonly (readonly Note[])[], split: (own: readonly (readonly Note[])[]) => { notes: Note[]; chords: Map<string, Note[]> }[], clef: "treble" | "bass", dynamicsOf: (voices: number) => boolean): StaffGrandStaff => {
    const ottava = ottavas ? staffOttava(own.flat()) : undefined;
    const voices = split(ottava ? own.map((notes) => writtenOttava(notes, ottava)) : own);
    const dynamics = dynamicsOf(voices.length);
    if (voices.length === 0) return { voices: [staffTrack([], bars, volume, { clef, joins })] };
    const made = voices.map((v) => staffTrack(v.notes, bars, volume, { clef, chords: v.chords, dynamics: false, joins, ...(names ? { names } : {}) }));
    const shared = made.length > 1 ? shareAccidentals(made, bars) : made;
    return { voices: dynamics ? trackDynamics(shared, noteOf, trackOf, volume) : shared, ...(ottava ? { ottava } : {}) };
  };
  const sides = grandTrackSides(tracks);
  if (sides) {
    // 트랙대로: 단마다 그 단 트랙의 셈여림을 적는다
    const placed = new Set([...sides.upperTracks, ...sides.lowerTracks]);
    const silent = tracks.map((_, i) => i).filter((i) => !placed.has(i));
    return {
      upper: build(sides.upper, (own) => staffTrackVoices(own, bars), "treble", () => true),
      lower: build(sides.lower, (own) => staffTrackVoices(own, bars), "bass", () => true),
      split: "track",
      trackSides: { upper: [...sides.upperTracks, ...silent], lower: sides.lowerTracks },
    };
  }
  // 셈여림은 한 번만: 위 단이 한 성부면 위 단 밑에, 두 성부면(밑에 둘째 성부 음이 있어 겹친다) 아래 단 밑에. 위 단이 비면 아래 단
  let dynamicsUp = false;
  const upper = build([notes.filter((n) => n.pitch >= GRAND_SPLIT)], (own) => staffVoices(own.flat()), "treble", (voices) => (dynamicsUp = voices === 1));
  return {
    upper,
    lower: build([notes.filter((n) => n.pitch < GRAND_SPLIT)], (own) => staffVoices(own.flat()), "bass", () => !dynamicsUp),
    split: "pitch",
    trackSides: { upper: tracks.map((_, i) => i), lower: [] },
  };
}

/** 드럼보에 모을 트랙 하나 */
export interface StaffDrumTrack {
  /** 악기 id (DRUM_STAFF에 있는 것) */
  readonly instrument: string;
  readonly notes: readonly Note[];
}

/**
 * 드럼보: 여러 타악기 트랙을 한 단의 두 성부로 모은다 (늘 [위, 아래] 둘. 빈 성부는 온쉼표 마디뿐이다). 곡은 바꾸지 않는다.
 * 같은 때 치는 음은 한 음표로 묶고(앞 트랙이 대표), 울리는 동안 같은 성부의 다음 음이 나오면 거기까지만 그린다 (드럼 악보 관례. 길이가 겹쳐도 친 자리가 하나도 빠지지 않는다).
 * &로 이어 받은 음은 그 자리에 새로 치는 음이 있으면 그리지 않는다. 그래서 notes는 소리 나는 대로의 음(soundedNotes)이어야 한다
 */
export function staffDrums(tracks: readonly StaffDrumTrack[], bars: readonly StaffBar[], volume: { readonly min: number; readonly max: number }): StaffTrack[] {
  const joins = staffJoins(tracks.map((t) => t.notes));
  const drums = new Map<string, string>();
  const noteOf = new Map<string, Note>();
  const trackOf = new Map<string, number>();
  tracks.forEach((t, i) =>
    t.notes.forEach((n) => {
      drums.set(n.id, t.instrument);
      noteOf.set(n.id, n);
      trackOf.set(n.id, i);
    }),
  );
  const struck = (n: Note) => !joins.prev.has(n.id);
  const voices = [0, 1].map((v) => {
    // 정렬은 제자리를 지키므로 같은 때의 음은 트랙 순서다
    const own = tracks.flatMap((t) => t.notes.filter((n) => n.dur.n > 0 && (drumSeat(t.instrument, n.pitch)?.voice ?? 0) === v)).sort((a, b) => cmp(a.start, b.start));
    const groups: Note[][] = [];
    for (const n of own) {
      const last = groups.at(-1);
      if (last && cmp(last[0]!.start, n.start) === 0) last.push(n);
      else groups.push([n]);
    }
    const chords = new Map<string, Note[]>();
    const heads = groups.map((g, k) => {
      const hits = g.some(struck) ? g.filter(struck) : g;
      // 같은 높이로 이어지는 음이 있으면 그 음이 대표라야 붙임줄이 이어진다
      const head = hits.find((n) => noteOf.get(joins.next.get(n.id) ?? "")?.pitch === n.pitch) ?? hits[0]!;
      const rest = hits.filter((n) => n !== head);
      if (rest.length > 0) chords.set(head.id, rest);
      const end = hits.reduce((m, n) => max(m, endOf(n)), ZERO);
      const next = groups[k + 1]?.[0]!.start;
      return { ...head, dur: sub(next ? min(end, next) : end, head.start) };
    });
    return staffTrack(heads, bars, volume, { clef: "percussion", chords, joins, drums, dynamics: false });
  });
  return trackDynamics(voices, noteOf, trackOf, volume);
}

/**
 * 한 단의 여러 성부는 임시표를 함께 쓴다 (악보 관례: 마디 안 임시표는 그 단의 모든 성부에 걸린다).
 * 성부마다 따로 센 임시표를 버리고, 마디마다 모든 성부의 음을 시간 순(같은 자리면 성부 순)으로 다시 센다
 */
export function shareAccidentals(tracks: readonly StaffTrack[], bars: readonly StaffBar[]): StaffTrack[] {
  const measures = tracks.map((t) => t.measures.map((m) => [...m.items]));
  const count = Math.max(...measures.map((m) => m.length));
  for (let mi = 0; mi < count; mi++) {
    const fifths = bars[mi]?.fifths ?? 0;
    const marker = accidentalMarker(fifths);
    const mark = (x: { readonly pitch: number; readonly name?: NoteName }) => marker(spellOf(x, fifths));
    const order: { v: number; k: number }[] = [];
    measures.forEach((m, v) => m[mi]?.forEach((item, k) => item.pitch !== undefined && !item.tiedIn && order.push({ v, k })));
    order.sort((a, b) => cmp(measures[a.v]![mi]![a.k]!.start, measures[b.v]![mi]![b.k]!.start) || a.v - b.v);
    for (const { v, k } of order) {
      const { accidental: _a, ...item } = measures[v]![mi]![k]!;
      const acc = mark({ ...item, pitch: item.pitch! });
      const chord = item.chord?.map(({ accidental: _c, ...c }) => {
        const a = mark(c);
        return a ? { ...c, accidental: a } : c;
      });
      measures[v]![mi]![k] = { ...item, ...(acc ? { accidental: acc } : {}), ...(chord ? { chord } : {}) };
    }
  }
  return tracks.map((t, v) => ({ ...t, measures: t.measures.map((m, mi) => ({ ...m, items: measures[v]![mi]! })) }));
}

/** 음 높이 가운데값이 가온 도(60)보다 낮으면 낮은음자리표 */
export function clefOf(notes: readonly Pick<Note, "pitch">[]): "treble" | "bass" {
  if (notes.length === 0) return "treble";
  const pitches = notes.map((n) => n.pitch).sort((a, b) => a - b);
  return pitches[Math.floor(pitches.length / 2)]! < 60 ? "bass" : "treble";
}
