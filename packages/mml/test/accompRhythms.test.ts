import { describe, expect, it } from "vitest";
import { cmp, planAccomp, rat, type AccompChord, type AccompPattern, type Note, type TimeSigEvent } from "@mmlce/core";
import { parseMml } from "../src/index.js";

// 화음 반주 넣기의 리듬 표가 EarlGreyPie가 적은 견본 MML과 같은 음을 내는지 본다 (자리, 길이, 세기, 높이)

interface Sample {
  readonly pattern: AccompPattern;
  readonly count: number;
  readonly sig: readonly [number, number];
  readonly chords: readonly AccompChord[];
  readonly mml: string;
  /** 쌓는 방법이 견본과 달라 높이는 견주지 않는다 (만든 반주는 3음을 먼저 남기고, 앞 화음에서 덜 움직이는 자리를 고른다) */
  readonly timing?: true;
}
const c = (root: number, kind: AccompChord["kind"], tensions?: AccompChord["tensions"]): AccompChord => ({ root, kind, ...(tensions ? { tensions } : {}) });
const POP = [c(0, "major"), c(9, "minor"), c(5, "major"), c(7, "major")];

const SAMPLES: readonly Sample[] = [
  { pattern: "ballad", count: 3, sig: [4, 4], chords: POP, mml: "MML@t72<<v10l2.cv9g4v10av9e4v10fv9c4v10gv9d4,l8<g>cec<g>cec<a>cec<a>cec<a>cfc<a>cfc<gb>d<bgb>d<b;" },
  { pattern: "eightBeat", count: 2, sig: [4, 4], chords: POP, timing: true, mml: "MML@t120<<v10c>v8l8e<v10cc4>v8er<v10a4>v8e<v10aa4>v8er<v10f4>v8f<v10ff4>v8fr<v10g4>v8d<v10gg4>v8d,r<g8l4.rg8rb+8rb+8ra8ra8rb8rb8;" },
  { pattern: "bossa", count: 2, sig: [4, 4], chords: [c(2, "m7"), c(7, "7"), c(0, "M7"), c(9, "7")], timing: true, mml: "MML@t128<<v10dl8r>v8f<v10a4>v8fr<v10g4>v8fr<v10d>v8f4r<v10c4r>v8e<v10g4>v8er<v10a4>v8c+r<v10e>v8c+4,c8rc8rc8r.<b8rbr8b8rb8rb8r.g8rg;" },
  { pattern: "march", count: 2, sig: [2, 4], chords: [c(0, "major"), c(0, "major"), c(7, "major"), c(0, "major")], timing: true, mml: "MML@t112l16o2v10c8>v8er<v10g8>v8er<v10c8>v8er<v10g8>v8er<v10g8>v8dr<v10d8>v8dr<v10c8>v8er<v10g8>v8e,l16r8<gr8.gr8.gr8.gr8.br8.br8.gr8.g;" },
  { pattern: "jazzWaltz", count: 2, sig: [3, 4], chords: [c(2, "m7"), c(7, "7"), c(0, "M7"), c(9, "7")], timing: true, mml: "MML@t150o2v10dr6>v8f12r<v10g>v8f6rf12<v10cr6>v8e12r<v10a>v8c+6rc+12,l12r3rcr2<b6r4br3rbr2g6r4g;" },
  { pattern: "gutgeori", count: 2, sig: [12, 8], chords: [c(2, "minor"), c(7, "minor")], timing: true, mml: "MML@t105o2v10d>v9a8<v10dr8d>v9a8<v10dr8g>v9g8<v10gr8g>v9g8<v10g,v9dd8rv6l24dddr4v9d8r4v6dddv9d4d8r4v6dddr4v9d8r4v6ddd;" },
  { pattern: "semachi", count: 2, sig: [9, 8], chords: [c(2, "minor"), c(7, "minor"), c(2, "minor"), c(2, "minor")], timing: true, mml: "MML@t135<<v10dl8rd4>v8a<v10d>v8ar<v10g4rg4>v8g<v10g>v8gr<v10d4rd4>v8a<v10d>v8ar<v10d4rd4>v8a<v10d>v8a,dl8rd4drdrd4rd4drdrd4rd4drdrd4rd4drd;" },
  { pattern: "ondo", count: 2, sig: [4, 4], chords: [c(0, "major"), c(9, "minor"), c(7, "major"), c(0, "major")], timing: true, mml: "MML@t116o2v10c6>v7ee12<v9grv10a6>v7ee12<v9erv10g6>v7gg12<v9drv10c6>v7ee12<v9g,v9c6v7cc12v8crv9c6v7cc12v8cr<v9b6v7bb12v8br>v9c6v7cc12v8c;" },
  { pattern: "matsuri", count: 2, sig: [4, 4], chords: [c(9, "minor"), c(2, "minor"), c(7, "major"), c(9, "minor")], timing: true, mml: "MML@t132o2v10a>v7e8e8v8e<v10ed>v7f8f8v8f<v10ag>v7g8g8v8g<v10da>v7e8e8v8e<v10e,v9cv7c8c8v8cv9c<av7a8a8v8av9abv7b8b8v8bv9b>cv7c8c8v8cv9c;" },
  { pattern: "shuffle", count: 2, sig: [4, 4], chords: [c(0, "major"), c(5, "major"), c(0, "major"), c(7, "major")], mml: "MML@t112<<v10l12c6v8cv10c6v8cv10c6v8cv10c6v8cv10f6v8fv10f6v8fv10f6v8fv10f6v8fv10c6v8cv10c6v8cv10c6v8cv10c6v8cv10g6v8gv10g6v8gv10g6v8gv10g6v8g,<<v10l12g6v8gv10a6v8av10g6v8gv10a6v8a>v10c6v8cv10d6v8dv10c6v8cv10d6v8d<v10g6v8gv10a6v8av10g6v8gv10a6v8a>v10d6v8dv10e6v8ev10d6v8dv10e6v8e;" },
  { pattern: "charleston", count: 3, sig: [4, 4], chords: [c(2, "m7", ["9"]), c(7, "7", ["13"]), c(0, "M7", ["9"]), c(0, "6", ["9"])], timing: true, mml: "MML@t132o2v10df6o4v8e12o2v10ag+gf6o4v8e12o2v10dc+ce6o4v8d12o2v10gage6o4v8d12o2v10dc+,<fl12r6fr2f4r6fr2e4r6er2e4r6e,cl12r6cr2<b4r6br2b4r6br2a4r6a;" },
];

let serial = 0;
const plain = (notes: readonly Note[], timing: boolean) =>
  [...notes]
    .sort((a, b) => cmp(a.start, b.start) || a.pitch - b.pitch || a.vol - b.vol)
    .map((n) => `${n.start.n}/${n.start.d} ${n.dur.n}/${n.dur.d} v${n.vol}${timing ? "" : ` ${n.pitch}`}`)
    .sort();

describe("리듬 표와 견본 MML", () => {
  for (const s of SAMPLES)
    it(s.pattern, () => {
      const timeSig: TimeSigEvent[] = [{ at: rat(0), beats: s.sig[0], unit: s.sig[1] }];
      const bar = (i: number) => rat(i * s.sig[0], s.sig[1]);
      const melody: Note[] = [{ id: "m", start: rat(0), dur: bar(s.chords.length), pitch: 86, vol: 12, tie: "none" }];
      const cells = s.chords.map((choice, i) => ({ cell: { start: bar(i), end: bar(i + 1), bar: i + 1, pickup: false }, choice, key: { tonic: 0, mode: "major" as const } }));
      const plan = planAccomp({ timeSig, cells, melody, pattern: s.pattern, count: s.count, tie: false, range: { low: 24, high: 100 }, vol: 9, bassVol: 10, maxTracks: 6 }, () => `a${serial++}`);
      if (!plan.ok) throw new Error(plan.reason);
      const sample = s.mml.slice(4, -1).split(",").flatMap((text) => parseMml(text).notes.map((n) => ({ ...n, id: "", tie: "none" as const })));
      expect(plain(plan.tracks.flat(), s.timing ?? false)).toEqual(plain(sample, s.timing ?? false));
    });
});
