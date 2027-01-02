import { describe, expect, it } from "vitest";
import { accompCountOf, parseAccompChoice, parseAccompMade, widthChange } from "../src/lib/accompOptions";

describe("화음 반주 넣기의 처음 화음 (1.1.5)", () => {
  it("처음 값은 곡에서 찾은 화음. 1.1.5 전에 저장한 창 설정도 곡에서 찾은 화음으로 연다", () => {
    expect(parseAccompChoice(undefined).source).toBe("found");
    expect(parseAccompChoice({ scope: "song", span: "half" })).toMatchObject({ source: "found", span: "half" });
    expect(parseAccompChoice({ source: "melody" }).source).toBe("melody");
  });
  it("1.1.5 전에 만든 기록은 멜로디로 추천한 것이다 (다시 고치기에서 화음이 달라지지 않게)", () => {
    expect(parseAccompMade({ choice: { scope: "song" } }).choice.source).toBe("melody");
    expect(parseAccompMade({ choice: { source: "found" } }).choice.source).toBe("found");
  });
});

describe("화음 반주 넣기의 리듬·음 수 (1.1.5-beta.7)", () => {
  it("1.1.5-beta.6까지의 기록은 반주 모양과 5음 빼기를 리듬과 화음 음 수로 읽는다", () => {
    const old = (choice: object) => parseAccompMade({ choice }).choice;
    expect(old({ pattern: "hold", thin: false })).toMatchObject({ rhythm: "hold", count: 3, tension: "none", avoid: false });
    expect(old({ pattern: "beat", thin: true })).toMatchObject({ rhythm: "beat", count: 2 });
    // 베이스 + 화음은 늘 화음 두 음이었다
    expect(old({ pattern: "bassChord", thin: false })).toMatchObject({ rhythm: "bassChord", count: 2 });
  });
  it("새 기록은 음 수를 정하지 않았으면 다시 열어도 연주 방식의 기본값이다", () => {
    const again = (choice: object) => accompCountOf(parseAccompMade(JSON.parse(JSON.stringify({ choice: { ...parseAccompChoice({}), ...choice } }))).choice);
    expect(again({ rhythm: "hold", place: "same" })).toBe(2);
    expect(again({ rhythm: "bassChord", place: "new" })).toBe(3);
    expect(again({ rhythm: "hold", place: "same", count: 4 })).toBe(4);
  });
  it("창 설정은 음 수를 정하지 않았으면 연주 방식을 따른다 (혼자 2, 둘이 3)", () => {
    const c = parseAccompChoice({ pattern: "hold", thin: false });
    expect(c.count).toBeUndefined();
    expect(accompCountOf(c)).toBe(2);
    expect(accompCountOf({ ...c, place: "new" })).toBe(3);
    expect(accompCountOf(parseAccompChoice({ count: 4, place: "new" }))).toBe(4);
    expect(parseAccompChoice({ count: 9, rhythm: "polka", swing: "9:1" })).toMatchObject({ count: undefined, rhythm: "bassChord", swing: "2:1" });
  });
  it("화음 폭을 재즈로 바꾸면 텐션 자동과 피하기가 켜지고, 다른 폭끼리 바꾸면 그대로다", () => {
    expect(widthChange("jazz", "easy")).toEqual({ width: "jazz", tension: "auto", avoid: true });
    expect(widthChange("easy", "jazz")).toEqual({ width: "easy", tension: "none", avoid: false });
    expect(widthChange("full", "easy")).toEqual({ width: "full" });
  });
  it("직접 선택한 칸의 텐션을 읽고 모르는 텐션은 버린다", () => {
    const made = parseAccompMade({ choice: {}, pinned: [["0/1", { root: 7, kind: "7", tensions: ["13", "99"] }], ["1/1", { root: 0, kind: "6", tensions: "auto" }]] });
    expect(made.pinned.map((p) => p[1])).toEqual([{ root: 7, kind: "7", tensions: ["13"] }, { root: 0, kind: "6", tensions: "auto" }]);
  });
});
