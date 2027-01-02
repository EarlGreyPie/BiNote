import { describe, expect, it } from "vitest";
import { rat, type AccompChord, type NamedChord } from "@mmlce/core";
import { chordLabels, chordRowSparse, chordSpotAt, drawChordRow, fitChordRow, pickStaffChords, type ChordLabel } from "../src/lib/chordRow";
import { chordRowSize, inChordRow, type RollView } from "../src/lib/roll";
import { STAFF_CHORD_ROW, staffGeom } from "../src/lib/staffLayout";

// 화음 이름 줄 (실험실 chordRow): 적을 이름과 자리

const ON = { sevenths: true, weak: true };
/** 박(4분음표) 단위 [시작, 끝, 화음, 자리, 확실한지] */
function named(from: number, to: number, chord: AccompChord, extra: Partial<NamedChord> = {}): NamedChord {
  return { start: rat(from, 4), end: rat(to, 4), bar: Math.floor(from / 4) + 1, place: from % 4 === 0 ? "bar" : from % 4 === 2 ? "half" : "beat", chord, sure: "sure", flat: false, ...extra };
}
const C: AccompChord = { root: 0, kind: "major" };
const G: AccompChord = { root: 7, kind: "major" };
const G7: AccompChord = { root: 7, kind: "7" };
const Bb: AccompChord = { root: 10, kind: "major" };
const width = (text: string) => text.length * 6;
const texts = (labels: readonly ChordLabel[]) => labels.map((l) => l.text);

describe("적을 이름", () => {
  it("화음 반주를 만든 기록의 텐션까지 적고, 7화음 표시를 끄면 3화음 이름만 적는다", () => {
    const Dm9: AccompChord = { root: 2, kind: "m7", tensions: ["9"] };
    const list = [named(0, 4, Dm9, { made: true }), named(4, 8, { root: 2, kind: "m7" }, { made: true })];
    expect(texts(chordLabels(list, ON))).toEqual(["Dm9", "Dm7"]);
    expect(chordLabels(list, ON)[0]).toMatchObject({ made: true, weak: false, tones: ["D", "F", "A", "C", "E"] });
    expect(texts(chordLabels(list, { ...ON, sevenths: false }))).toEqual(["Dm"]);
  });
  it("애매한 화음은 ?를 붙이고 다음 후보를 준다. 끄면 뺀다", () => {
    const list = [named(0, 4, C), named(4, 8, G7, { sure: "weak", other: { root: 2, kind: "minor" } })];
    expect(texts(chordLabels(list, ON))).toEqual(["C", "G7 ?"]);
    expect(chordLabels(list, ON)[1]).toMatchObject({ weak: true, other: "Dm", tones: ["G", "B", "D", "F"] });
    expect(texts(chordLabels(list, { ...ON, weak: false }))).toEqual(["C"]);
  });
  it("3화음만 적으면 G와 G7이 한 이름으로 합쳐진다. 떨어져 있으면 다시 적는다", () => {
    const list = [named(0, 4, G), named(4, 8, G7), named(12, 16, G7)];
    expect(texts(chordLabels(list, ON))).toEqual(["G", "G7", "G7"]);
    const triads = chordLabels(list, { ...ON, sevenths: false });
    expect(texts(triads)).toEqual(["G", "G"]);
    expect(triads[0]).toMatchObject({ at: 0, end: 2 });
  });
  it("내림표 이름을 따른다", () => {
    expect(chordLabels([named(0, 4, Bb, { flat: true })], ON)[0]).toMatchObject({ text: "B♭", tones: ["B♭", "D", "F"] });
  });
  it("이름이 적힌 시간이 곡의 5분의 1이 안 되면 안내를 띄운다", () => {
    const one = chordLabels([named(0, 4, C)], ON);
    expect(chordRowSparse(one, 4)).toBe(false);
    expect(chordRowSparse(one, 6)).toBe(true);
    expect(chordRowSparse([], 1)).toBe(true);
    expect(chordRowSparse([], 0)).toBe(false);
  });
});

describe("자리가 모자랄 때", () => {
  /** 박마다 바뀌는 화음 16마디 */
  const labels = chordLabels(
    Array.from({ length: 64 }, (_, b) => named(b, b + 1, b % 2 ? G : C)),
    ON,
  );
  const shown = (px: number) => fitChordRow(labels, px, width).spots.map((s) => s.label);
  it("넉넉하면 다 적고, 줄이면 박 중간부터, 다음은 반 마디, 다음은 몇 마디에 하나만 남긴다", () => {
    expect(shown(200)).toHaveLength(64);
    // 4분음표 하나에 8px: 이름 하나(6px + 틈 5px)가 안 들어간다
    const half = shown(32);
    expect(half.every((l) => (l.at * 4) % 2 === 0)).toBe(true);
    expect(half).toHaveLength(32);
    expect(shown(14).every((l) => Number.isInteger(l.at))).toBe(true);
    expect(shown(6).map((l) => l.bar)).toEqual([1, 3, 5, 7, 9, 11, 13, 15]);
  });
  it("숨긴 자리를 알리고, 놓은 이름은 겹치지 않는다", () => {
    for (const px of [5, 9, 17, 33, 61, 120]) {
      const fit = fitChordRow(labels, px, width);
      expect(fit.spots.length + fit.hidden.length).toBe(64);
      for (let i = 1; i < fit.spots.length; i++) expect(fit.spots[i]!.left).toBeGreaterThanOrEqual(fit.spots[i - 1]!.right + 5);
    }
  });
  it("누른 자리의 이름을 찾는다", () => {
    const fit = fitChordRow(labels, 200, width);
    expect(chordSpotAt(fit, 51)?.label.at).toBe(0.25);
    expect(chordSpotAt(fit, 30)).toBeUndefined();
  });
  it("오선보는 마디마다 들어가는 만큼 마디 첫 화음부터 남긴다", () => {
    const chords = labels.slice(0, 8).map((label) => ({ label, bar: label.bar - 1 }));
    const picked = pickStaffChords(chords, () => 20, (bar) => (bar === 0 ? 200 : 60));
    expect(picked.shown.map((c) => c.label.at)).toEqual([0, 0.25, 0.5, 0.75, 1, 1.5]);
    expect(picked.hidden).toBe(2);
  });
});

describe("줄 자리", () => {
  const view = { orientation: "horizontal", width: 800, height: 400, start: 0, pxPerWhole: 100, edgePitch: 80, pxPerKey: 10, keyboard: 44, chordRow: 14 } as RollView;
  it("눈금 줄의 맨 끝 한 칸이고, 끄면 없다", () => {
    expect(chordRowSize(view)).toBe(14);
    expect(inChordRow(view, 100, 43, 56)).toBe(true);
    expect(inChordRow(view, 100, 41, 56)).toBe(false);
    expect(inChordRow(view, 100, 56, 56)).toBe(false);
    expect(inChordRow(view, 20, 43, 56)).toBe(false);
    expect(inChordRow({ ...view, chordRow: 0 }, 100, 43, 56)).toBe(false);
  });
  it("세로 롤에서는 눈금 칸의 음 쪽 끝", () => {
    const v = { ...view, orientation: "vertical", chordRow: 49 } as RollView;
    expect(inChordRow(v, 60, 100, 91)).toBe(true);
    expect(inChordRow(v, 30, 100, 91)).toBe(false);
    expect(inChordRow(v, 60, 380, 91)).toBe(false);
  });
  it("오선보는 줄마다 그만큼만 높아진다", () => {
    const rows = [{ clef: "treble" as const, voices: [] }];
    expect(staffGeom(rows, false, true).height - staffGeom(rows).height).toBe(STAFF_CHORD_ROW);
    expect(staffGeom(rows, false, true).staveY[0]! - staffGeom(rows).staveY[0]!).toBe(STAFF_CHORD_ROW);
  });
});

describe("그리기", () => {
  /** 그린 것과 폭을 잰 횟수를 적는 캔버스 */
  function paper() {
    const drawn: unknown[] = [];
    let measured = 0;
    const g = {
      save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
      fillStyle: "", font: "", globalAlpha: 1,
      measureText: (text: string) => (measured++, { width: width(text) }),
      fillRect: (...box: number[]) => drawn.push(["rect", ...box]),
      fillText(text: string, x: number, y: number) { drawn.push([text, x, y, g.globalAlpha]); },
    };
    return { g: g as unknown as CanvasRenderingContext2D, drawn, measured: () => measured };
  }
  const labels = Array.from({ length: 400 }, (_, i): ChordLabel => ({ ...chordLabels([named(0, 4, [C, G7, Bb][i % 3]!)], ON)[0]!, at: i, end: i + 1, bar: i + 1, weak: i % 5 === 0 }));
  const PX = 40;

  it.each([true, false])("화면에 걸리는 이름은 모두 그리고, 화면 밖 이름은 폭을 재지 않는다 (가로 %s)", (horizontal) => {
    const fit = fitChordRow(labels, PX, horizontal ? width : () => 11);
    const [lo, hi] = [28, 828];
    for (let scroll = -50; scroll < 400 * PX; scroll += 333.3) {
      const { g, drawn, measured } = paper();
      const screenOf = (at: number) => (horizontal ? lo + at * PX - scroll : hi - at * PX + scroll);
      drawChordRow(g, { fit, horizontal, axis: [lo, hi], at: 10, size: 16, font: 11, screenOf, css: (name) => name });
      const seen = fit.spots.filter(({ label }) => {
        const p = screenOf(label.at);
        return horizontal ? p + width(label.text) >= lo - 4 && p <= hi : p >= lo && p - 11 <= hi;
      });
      const names = drawn.filter((d) => (d as unknown[])[0] !== "rect" && (d as unknown[])[0] !== "…").map((d) => (d as unknown[])[0]);
      expect(names).toEqual(seen.map((s) => s.label.text));
      expect(measured()).toBeLessThanOrEqual(seen.length + 4);
    }
  });
});
