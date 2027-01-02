import { describe, expect, it } from "vitest";
import { add, KEY_SUGGEST, rat, suggestKeySignature } from "../src/index.js";

/** 4분음표로 이어 치는 음들. times번 되풀이 */
const line = (pitches: readonly number[], times = 1) =>
  Array.from({ length: times }, () => pitches)
    .flat()
    .map((pitch, i) => ({ pitch, start: rat(i, 4), dur: rat(1, 4) }));
/** 다장조 선율: 으뜸·딸림·버금딸림 화음 음과 음계 음 */
const C_TUNE = [60, 64, 67, 64, 65, 69, 67, 65, 64, 62, 60, 64, 62, 67, 71, 67, 72, 67, 64, 60];
/** 가단조 선율 (이끎음 G# 포함) */
const A_MINOR = [57, 60, 64, 60, 62, 65, 64, 62, 60, 59, 57, 60, 59, 64, 68, 64, 69, 64, 60, 57];
const up = (pitches: readonly number[], by: number) => pitches.map((p) => p + by);

describe("조표 제안 (suggestKeySignature)", () => {
  it("장조 선율은 12조 모두 그 조표로 확실하게 추정한다 (♭5~#6)", () => {
    const got = Array.from({ length: 12 }, (_, by) => suggestKeySignature(line(up(C_TUNE, by), 3))!);
    expect(got.map((s) => s.fifths)).toEqual([0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5]);
    expect(got.every((s) => s.sure)).toBe(true);
  });

  it("나란한 단조는 같은 조표다", () => {
    expect(suggestKeySignature(line(A_MINOR, 3))).toMatchObject({ fifths: 0, sure: true });
    expect(suggestKeySignature(line(up(A_MINOR, 7), 3))).toMatchObject({ fifths: 1, sure: true });
  });

  it("4음이 없어 딸림조와 헷갈리는 선율과 5음 음계는 확실하지 않다", () => {
    const noFourth = suggestKeySignature(line([60, 62, 64, 67, 69, 71, 67, 64], 6))!;
    expect(noFourth.sure).toBe(false);
    expect([noFourth.fifths, noFourth.alt].sort()).toEqual([0, 1]);
    const five = suggestKeySignature(line([60, 62, 64, 67, 69], 10))!;
    expect(five.sure).toBe(false);
  });

  it("음이 있는 길이가 짧으면 확실하지 않고, 앞의 빈 마디는 길이로 세지 않는다", () => {
    const short = line(C_TUNE);
    expect(suggestKeySignature(short)).toMatchObject({ fifths: 0, sure: false });
    expect(suggestKeySignature(short.map((n) => ({ ...n, start: rat(n.start.n + 100 * n.start.d, n.start.d) })))!.sure).toBe(false);
  });

  it("음이 없거나 적으면 undefined", () => {
    expect(suggestKeySignature([])).toBeUndefined();
    expect(suggestKeySignature(line(C_TUNE.slice(0, KEY_SUGGEST.minNotes - 1)))).toBeUndefined();
    expect(suggestKeySignature(line(C_TUNE.slice(0, KEY_SUGGEST.minNotes)))).toBeDefined();
  });

  it("점수가 같으면 올림표·내림표가 적은 조표가 먼저다", () => {
    // 12음을 똑같이 쓰면 조표 12개의 점수가 모두 같다
    const all = suggestKeySignature(line([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71], 4))!;
    expect(all).toMatchObject({ fifths: 0, alt: 1, lead: 0, sure: false });
  });

  it("음의 차례나 옥타브는 상관없고 길이로 센다", () => {
    const notes = line(up(C_TUNE, 7), 3);
    const other = [...notes].reverse().map((n, i) => ({ ...n, pitch: n.pitch + (i % 2 ? 12 : -12) }));
    expect(suggestKeySignature(other)).toEqual(suggestKeySignature(notes));
  });

  it("길이의 분모가 제각각이라 분수 합이 정수 범위를 넘는 곡도 예외 없이 추정한다", () => {
    // 트랙마다는 정상이고 합칠 때만 넘친다 (c7c11c13c17, c19c23c29c31 …)
    const tracks = [[7, 11, 13, 17], [19, 23, 29, 31], [37, 41, 43, 47], [53, 59, 61, 2]];
    const notes = tracks.flatMap((dens) => {
      let at = rat(0);
      return dens.map((d) => {
        const note = { pitch: 60, start: at, dur: rat(1, d) };
        at = add(at, note.dur);
        return note;
      });
    });
    expect(suggestKeySignature(notes)).toMatchObject({ sure: false });
  });
});
