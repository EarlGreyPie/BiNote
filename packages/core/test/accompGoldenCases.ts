import { cmp, rat, suggestChords, type AccompOptions, type CellChoice, type ChordCell, type ChordKind, type Note, type Rat, type TimeSigEvent } from "../src/index.js";

// 기본 묶음 다섯 모양이 1.1.5-beta.6과 같은 음을 내는지 보는 시험의 입력 (accomp-rhythms.test.ts, fixtures/accomp-1.1.5.json)

const mel = (unit: number, spec: readonly (readonly [number, number, number])[]): Note[] => spec.map(([at, len, pitch], i) => ({ id: `m${i}`, start: rat(at * 2, unit * 2), dur: rat(len * 2, unit * 2), pitch, vol: 12, tie: "none" }));
const ODE = mel(4, [[0, 1, 64], [1, 1, 64], [2, 1, 65], [3, 1, 67], [4, 1, 67], [5, 1, 65], [6, 1, 64], [7, 1, 62], [8, 1, 60], [9, 1, 60], [10, 1, 62], [11, 1, 64], [12, 1.5, 64], [13.5, 0.5, 62], [14, 2, 62]]);
const GRACE = mel(4, [[0, 1, 67], [1, 2, 72], [3, 0.5, 76], [3.5, 0.5, 72], [4, 2, 76], [6, 1, 74], [7, 2, 72], [9, 1, 69], [10, 2, 67], [12, 1, 67]]);
const SIX = mel(8, [[0, 3, 72], [3, 3, 76], [6, 6, 79], [12, 3, 77], [15, 3, 74], [18, 6, 72]]);
const TWO = mel(4, [[0, 1, 72], [1, 1, 74], [2, 1, 76], [3, 1, 72], [4, 2, 79]]);
const sig = (beats: number, unit: number): TimeSigEvent[] => [{ at: rat(0), beats, unit }];
const SONGS: readonly (readonly [string, readonly Note[], readonly TimeSigEvent[], Rat])[] = [
  ["ode", ODE, sig(4, 4), rat(4)],
  ["grace", GRACE, [{ at: rat(0), beats: 3, unit: 4, pickup: true }, { at: rat(1, 4), beats: 3, unit: 4 }], rat(13, 4)],
  ["six", SIX, sig(6, 8), rat(3)],
  ["two", TWO, sig(2, 4), rat(3, 2)],
];
export const OLD_PATTERNS = ["hold", "beat", "broken", "bassChord", "bass"] as const;
const OLD_KINDS: readonly ChordKind[] = ["major", "minor", "7", "M7", "m7", "sus4", "sus2", "dim", "aug", "add9"];

export interface GoldenCase {
  readonly name: string;
  readonly options: AccompOptions;
}

export function goldenCases(): GoldenCase[] {
  const base = { range: { low: 28, high: 100 }, zones: [48, 60, 72], vol: 9, bassVol: 10, maxTracks: 6 };
  const out: GoldenCase[] = [];
  for (const [song, melody, timeSig, end] of SONGS)
    for (const span of ["bar", "half"] as const)
      for (const width of ["easy", "full"] as const)
        for (const pattern of OLD_PATTERNS)
          for (const thin of [false, true]) {
            const cells = suggestChords(melody, { timeSig, range: [rat(0), end], span, width }).map((c) => ({ cell: c.cell, choice: c.choice }));
            out.push({ name: `${song} ${span} ${width} ${pattern}${thin ? " thin" : ""}`, options: { ...base, timeSig, melody, cells, pattern, thin, tie: pattern === "hold" } });
          }
  // 종류마다 근음 12개를 한 마디씩
  const cells: ChordCell[] = Array.from({ length: 12 }, (_, i) => ({ start: rat(i), end: rat(i + 1), bar: i + 1, pickup: false }));
  const high: Note[] = [{ id: "m", start: rat(0), dur: rat(12), pitch: 84, vol: 12, tie: "none" }];
  for (const kind of OLD_KINDS)
    for (const pattern of OLD_PATTERNS)
      for (const thin of [false, true])
        out.push({ name: `roots ${kind} ${pattern}${thin ? " thin" : ""}`, options: { ...base, timeSig: sig(4, 4), melody: high, cells: cells.map((cell, root) => ({ cell, choice: { root, kind } as CellChoice })), pattern, thin, tie: false } });
  return out;
}

/** 트랙을 합쳐 자리·높이 순서로 적은 음 (트랙을 접어도 같은 글이 나온다) */
export function mergedText(tracks: readonly (readonly Note[])[]): string {
  return tracks
    .flat()
    .sort((a, b) => cmp(a.start, b.start) || a.pitch - b.pitch)
    .map((n) => `${n.start.n}/${n.start.d} ${n.dur.n}/${n.dur.d} ${n.pitch} v${n.vol}${n.tie === "next" ? "&" : ""}`)
    .join("|");
}
