import { expect, it } from "vitest";
import { chordName, songChordNames, toFloat, type AccompChord } from "@mmlce/core";
import { readMmlAt } from "../src/index.js";

// 화음 이름 줄: 박마다 화음이 바뀌는 곡(파헬벨 캐논, 라장조)을 붙여넣어 이름을 견준다 (설계_화음이름_줄.md 8절 ①)
const CANON =
  "MML@>f+edc+<bab>c+dc+<bagf+ge>l8df+agf+df+edc-dagbagl16f+def+ec+dedc-c+dc+<ab>c+<bgabaf+gab>dc+c-c+edc+l4f+edc+<bab>c+l8df+agf+df+edc-dagbagl16f+def+ec+dedc-c+dc+<ab>c+<bgabaf+gab>dc+c-c+edc+l4f+edc+c-c+d2," +
  "l1rrrr<l16f+a>d<aea>c+<af+b>d<bf+a>c+<agb>d<bf+a>d<agb>d<bea>c+<af+a>d<aea>c+<af+b>d<bf+a>c+<agb>d<bf+a>d<agb>d<bea>c+<af+a>d<aea>c+<af+b>d<bf+a>c+<agb>d<bf+a>d<agb>d<bea>c+<af+a>d<aea>c+<af+b>d<bf+a>c+<agb>d<bf+a>d<agb>d<bea>c+<af+a>d<aea>c+<af+b>d<bf+a>c+<agb>d<bf+a>d<agb>d<bea>c+<af+a>d<aea>c+<af+b>d<bf+a>c+<agb>d<bea>c+<aa2," +
  "t60<d<abf+g>d<ga>d<abf+g>d<ga>d<abf+g>d<ga>d<abf+g>d<ga>d<abf+g>d<ga>d<abf+g>d<ga>d<abf+g>d<ga>d<abf+ga>d2;";
const EXPECTED = ["D", "A", "Bm", "F#m", "G", "D", "G", "A"];

/** 7화음은 3화음으로 읽어 견준다 */
const triad = (c: AccompChord) => chordName({ root: c.root, kind: c.kind === "7" || c.kind === "M7" ? "major" : c.kind === "m7" ? "minor" : c.kind });

it("캐논 7-10마디에서 D A Bm F#m G D G A가 박마다 나온다", () => {
  const list = songChordNames(readMmlAt(CANON).song);
  const at = (beat: number) => {
    const t = beat / 4;
    const c = list.find((x) => toFloat(x.start) <= t && t < toFloat(x.end));
    return c ? triad(c.chord) : "-";
  };
  const beats = Array.from({ length: 62 }, (_, b) => at(b));
  if (process.env.CHORD_REPORT) console.log("canon", beats.filter((n, b) => n === EXPECTED[b % 8]).length, beats.join(" "));
  expect(beats.slice(24, 40)).toEqual([...EXPECTED, ...EXPECTED]);
  expect(beats.filter((n, b) => n === EXPECTED[b % 8]).length).toBeGreaterThanOrEqual(53);
});
