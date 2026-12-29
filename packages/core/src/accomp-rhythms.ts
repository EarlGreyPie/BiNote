import type { CellChoice, ChordCell } from "./chord-suggest.js";
import { meterAt } from "./meter.js";
import type { TimeSigEvent } from "./model.js";
import { rat, type Rat } from "./rat.js";

/**
 * 화음 반주 넣기의 리듬 표 (실험실 accomp). 리듬 하나가 한 줄이다: 쓸 수 있는 박자, 자리의 단위, 몇째 자리에 베이스와 화음을 치는지.
 * 새 리듬은 여기에 한 줄을 더하고 이름 문구(ui.accompRhythm.*)를 다섯 언어에 더하면 된다.
 * 값은 EarlGreyPie가 새로 적은 MML에서 옮겼다 (다른 프로그램의 리듬 자료는 쓰지 않는다)
 */

/** 기본 묶음: 1.1.5부터 있던 다섯 모양. 박자마다 걸음이 달라 자리는 accomp.ts가 셈한다 */
export type AccompBasic = "hold" | "beat" | "broken" | "bassChord" | "bass";
export type AccompTableRhythm =
  | "ballad"
  | "eightBeat"
  | "shuffle"
  | "charleston"
  | "charlestonFlip"
  | "swingBeats"
  | "walking"
  | "bossa"
  | "jazzWaltz"
  | "march"
  | "gutgeori"
  | "semachi"
  | "ondo"
  | "matsuri";
export type AccompPattern = AccompBasic | AccompTableRhythm;
export type RhythmGroup = "basic" | "pop" | "jazz" | "dance" | "gugak" | "japan";
export const RHYTHM_GROUPS: readonly RhythmGroup[] = ["basic", "pop", "jazz", "dance", "gugak", "japan"];

/** 박자 [박 수, 단위] */
export type Meter = readonly [number, number];

/** 베이스 한 번. at은 자리 번호(0부터, 둘째 마디는 이어서 센다), len은 자리 수, vol은 베이스 볼륨에서 뺄 값 */
export interface BassHit {
  readonly at: number;
  readonly len: number;
  readonly tone: "root" | "fifth";
  readonly vol: number;
}
/**
 * 화음 한 번. vol은 반주 볼륨에서 뺄 값 (음수면 더 세게).
 * all 화음 모두 / low·mid·high 쌓은 화음의 아래·가운데·위 음 / top 맨 위 음 / fifth·sixth 근음 위 5음과 조 안의 6음
 */
export interface ChordHit {
  readonly at: number;
  readonly len: number;
  readonly tones: "all" | "low" | "mid" | "high" | "top" | "fifth" | "sixth";
  readonly vol: number;
  /** 자리 하나를 이 수로 나눠 거듭 친다 (더러러러 = 3) */
  readonly rolls?: number;
}

/**
 * 트랙을 쓰는 법.
 * chord 화음만 / fold 베이스와 화음 (화음 한 음을 베이스 트랙에 접어 넣는다) / line 베이스와 한 줄 / single 한 줄
 */
export type RhythmVoices = "chord" | "fold" | "line" | "single";

interface RowBase {
  readonly group: RhythmGroup;
  readonly voices: RhythmVoices;
  /** 쓸 수 있는 박자. 없으면 모든 박자 */
  readonly meters?: readonly Meter[];
  /** 자리 둘을 한 쌍으로 보고 뒤 자리를 스윙 비율로 늦춘다 */
  readonly swing?: true;
  /** 다음 화음 당겨 치기를 고를 수 있다 (마디 첫 자리에 화음이 있는 재즈 컴핑) */
  readonly push?: true;
  /** 어울리는 템포 (보여 주기만 한다) */
  readonly tempo?: readonly [number, number];
  /** 화음으로 시작에서 이 리듬을 고를 때의 템포. 없으면 어울리는 템포의 가운데 (rhythmTempo) */
  readonly start?: number;
}
export interface BasicRow extends RowBase {
  readonly id: AccompBasic;
}
export interface TableRow extends RowBase {
  readonly id: AccompTableRhythm;
  readonly meters: readonly Meter[];
  /** 자리 하나의 길이 */
  readonly grid: Rat;
  /** 한 묶음의 마디 수 */
  readonly bars: 1 | 2;
  /** walk = 워킹 베이스 (박마다 한 음) */
  readonly bass: readonly BassHit[] | "walk";
  readonly chord: readonly ChordHit[];
}
export type RhythmRow = BasicRow | TableRow;

const root = (at: number, len: number, vol = 0): BassHit => ({ at, len, tone: "root", vol });
const fifth = (at: number, len: number, vol = 0): BassHit => ({ at, len, tone: "fifth", vol });
const hit = (at: number, len: number, vol = 1): ChordHit => ({ at, len, tones: "all", vol });
const one = (at: number, tones: ChordHit["tones"], vol = 1): ChordHit => ({ at, len: 1, tones, vol });

const EIGHTH = rat(1, 8);
const FOUR: readonly Meter[] = [[4, 4]];
const WIDE: readonly Meter[] = [[2, 4], [3, 4], [4, 4], [2, 2], [6, 8], [9, 8], [12, 8]];

export const RHYTHMS: readonly RhythmRow[] = [
  { id: "hold", group: "basic", voices: "chord" },
  { id: "beat", group: "basic", voices: "chord" },
  { id: "broken", group: "basic", voices: "single", meters: WIDE },
  { id: "bassChord", group: "basic", voices: "fold", meters: WIDE },
  { id: "bass", group: "basic", voices: "single" },

  {
    id: "ballad", group: "pop", voices: "line", meters: FOUR, tempo: [60, 90], start: 84, grid: EIGHTH, bars: 1,
    bass: [root(0, 6), fifth(6, 2, 1)],
    chord: (["low", "mid", "high", "mid", "low", "mid", "high", "mid"] as const).map((tones, at) => one(at, tones)),
  },
  { id: "eightBeat", group: "pop", voices: "fold", meters: FOUR, tempo: [90, 140], start: 112, grid: EIGHTH, bars: 1, bass: [root(0, 2), root(3, 1), root(4, 2)], chord: [hit(2, 1), hit(6, 1)] },
  {
    id: "shuffle", group: "pop", voices: "line", meters: FOUR, swing: true, tempo: [80, 130], grid: EIGHTH, bars: 1,
    bass: [0, 1, 2, 3, 4, 5, 6, 7].map((at) => root(at, 1, at % 2 === 0 ? 0 : 2)),
    chord: [0, 1, 2, 3, 4, 5, 6, 7].map((at) => one(at, at % 4 < 2 ? "fifth" : "sixth", at % 2 === 0 ? -1 : 1)),
  },

  { id: "charleston", group: "jazz", voices: "fold", meters: FOUR, swing: true, push: true, tempo: [100, 200], grid: EIGHTH, bars: 1, bass: "walk", chord: [hit(0, 2), hit(3, 1)] },
  { id: "charlestonFlip", group: "jazz", voices: "fold", meters: FOUR, swing: true, tempo: [100, 200], grid: EIGHTH, bars: 1, bass: "walk", chord: [hit(1, 1), hit(4, 2)] },
  { id: "swingBeats", group: "jazz", voices: "fold", meters: FOUR, swing: true, push: true, tempo: [100, 200], grid: EIGHTH, bars: 1, bass: "walk", chord: [hit(0, 1, 2), hit(2, 1), hit(4, 1, 2), hit(6, 1)] },
  { id: "walking", group: "jazz", voices: "single", meters: FOUR, tempo: [100, 200], grid: EIGHTH, bars: 1, bass: "walk", chord: [] },
  {
    id: "bossa", group: "jazz", voices: "fold", meters: FOUR, tempo: [110, 140], start: 126, grid: EIGHTH, bars: 2,
    bass: [root(0, 2), fifth(4, 2), root(8, 2), fifth(12, 2)],
    chord: [hit(0, 1), hit(3, 1), hit(6, 1), hit(10, 1), hit(13, 2)],
  },
  { id: "jazzWaltz", group: "jazz", voices: "fold", meters: [[3, 4]], swing: true, tempo: [120, 180], grid: EIGHTH, bars: 2, bass: [root(0, 2), root(6, 2)], chord: [hit(3, 1), hit(8, 1), hit(11, 1)] },

  { id: "march", group: "dance", voices: "fold", meters: [[2, 4]], tempo: [100, 130], grid: rat(1, 16), bars: 1, bass: [root(0, 2), fifth(4, 2)], chord: [hit(2, 1), hit(6, 1)] },

  // 덩 = 베이스와 화음, 쿵 = 베이스, 덕·기덕 = 화음, 더러러러 = 화음 한 음을 여리게 세 번
  {
    id: "gutgeori", group: "gugak", voices: "fold", meters: [[12, 8]], tempo: [90, 110], grid: EIGHTH, bars: 1,
    bass: [root(0, 2), root(3, 2), root(6, 2), root(9, 2)],
    chord: [hit(0, 2, 0), hit(2, 1, 0), { ...one(5, "top", 3), rolls: 3 }, hit(8, 1, 0), { ...one(11, "top", 3), rolls: 3 }],
  },
  { id: "semachi", group: "gugak", voices: "fold", meters: [[9, 8]], tempo: [120, 150], grid: EIGHTH, bars: 1, bass: [root(0, 2), root(3, 2), root(6, 1)], chord: [hit(0, 2), hit(3, 2), hit(5, 1), hit(7, 1)] },

  // 북 장단 "도돈가돈" (1박과 3박을 세게)
  { id: "ondo", group: "japan", voices: "fold", meters: [[4, 4], [2, 2]], swing: true, tempo: [100, 130], grid: EIGHTH, bars: 1, bass: [root(0, 1), fifth(4, 2, 1)], chord: [hit(0, 1, 0), hit(1, 2, 2), hit(3, 1, 2), hit(4, 2, 1)] },
  // 북 장단 "돈 도코 돈 돈" (1박과 4박을 세게)
  { id: "matsuri", group: "japan", voices: "fold", meters: FOUR, tempo: [110, 140], grid: EIGHTH, bars: 1, bass: [root(0, 2), fifth(6, 2)], chord: [hit(0, 2, 0), hit(2, 1, 2), hit(3, 1, 2), hit(4, 2, 1), hit(6, 2, 0)] },
];

const BY_ID = new Map(RHYTHMS.map((r) => [r.id, r]));
export const ACCOMP_PATTERNS: readonly AccompPattern[] = RHYTHMS.map((r) => r.id);

export function rhythmOf(id: AccompPattern): RhythmRow {
  return BY_ID.get(id)!;
}

/** 어울리는 템포가 없는 리듬(기본 묶음)의 처음 템포 */
const PLAIN_TEMPO = 84;
/** 이 리듬으로 새 곡을 시작할 때의 템포 (화음으로 시작) */
export function rhythmTempo(id: AccompPattern): number {
  const { start, tempo } = rhythmOf(id);
  return start ?? (tempo ? Math.round((tempo[0] + tempo[1]) / 2) : PLAIN_TEMPO);
}

/** 이 박자에서 쓸 수 있는지 */
export function rhythmMeter(row: RhythmRow, sig: Pick<TimeSigEvent, "beats" | "unit">): boolean {
  return !row.meters || row.meters.some(([beats, unit]) => beats === sig.beats && unit === sig.unit);
}

/** 화음을 고른 칸 가운데 이 리듬을 쓸 수 없는 첫 박자 (모두 되면 undefined) */
export function rhythmMisfit(row: RhythmRow, timeSig: readonly TimeSigEvent[], cells: readonly { readonly cell: ChordCell; readonly choice: CellChoice }[]): Meter | undefined {
  if (!row.meters) return undefined;
  for (const c of cells) {
    if (c.choice === null) continue;
    const sig = meterAt(timeSig, c.cell.start);
    if (!rhythmMeter(row, sig)) return [sig.beats, sig.unit];
  }
  return undefined;
}

/** 반주가 쓰는 트랙 수 (count = 화음 음 수). 베이스와 화음은 접어 넣어 화음 음 수와 같다 */
export function accompTracks(pattern: AccompPattern, count: number): number {
  const { voices } = rhythmOf(pattern);
  return voices === "single" ? 1 : voices === "line" ? 2 : count;
}

/** 화음 음 수를 쓰는 리듬인지 (한 줄짜리는 쓰지 않는다) */
export function usesCount(pattern: AccompPattern): boolean {
  const { voices } = rhythmOf(pattern);
  return voices === "chord" || voices === "fold";
}

/** 1.1.5의 "5음 빼기"를 화음 음 수로 (베이스 + 화음은 늘 화음 두 음이었다) */
export function countFromThin(pattern: AccompPattern, thin: boolean): number {
  return pattern === "bassChord" || thin ? 2 : 3;
}
