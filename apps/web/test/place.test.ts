import { describe, expect, it } from "vitest";
import { rat } from "@mmlce/core";
import { onGrid, pasteFrom, pausePlace, placeBarStart, placeOrStart, tabArrowPlace } from "../src/lib/place";

// 자리 하나 (1.1.0-beta.8): 세 보기가 같은 자리를 쓰고, 명령마다 자리가 없을 때의 규칙만 다르다
const fourFour = [{ at: rat(0), beats: 4, unit: 4 }];
// 4/4 두 마디 뒤 3/4
const changed = [...fourFour, { at: rat(2), beats: 3, unit: 4 }];

describe("자리가 없을 때", () => {
  it("마디·템포·마커·이동은 곡 처음", () => {
    expect(placeOrStart(undefined)).toEqual(rat(0));
    expect(placeOrStart(rat(9, 4))).toEqual(rat(9, 4));
  });
  it("칸에 안 맞는 분수 자리도 반올림하지 않는다", () => {
    expect(placeOrStart(rat(1, 7))).toEqual(rat(1, 7));
  });
  it("붙여넣기는 복사한 원래 자리", () => {
    expect(pasteFrom(undefined, rat(3, 2))).toEqual(rat(3, 2));
    expect(pasteFrom(rat(5, 4), rat(3, 2))).toEqual(rat(5, 4));
  });
});

describe("박자를 바꿀 자리", () => {
  it("자리가 든 마디 처음, 자리가 없으면 곡 처음", () => {
    expect(placeBarStart(fourFour, rat(5, 4))).toEqual(rat(1));
    expect(placeBarStart(fourFour, rat(9, 4))).toEqual(rat(2));
    expect(placeBarStart(fourFour, undefined)).toEqual(rat(0));
  });
  it("박자가 바뀐 뒤 마디에서도 마디 처음을 센다", () => {
    // 3/4 마디는 2, 11/4, 7/2 ... 에서 시작한다
    expect(placeBarStart(changed, rat(3))).toEqual(rat(11, 4));
    expect(placeBarStart(changed, rat(7, 2))).toEqual(rat(7, 2));
  });
});

describe("일시정지 자리", () => {
  it("타브는 가장 가까운 칸에 맞춘다", () => {
    // 16분 격자: 0.53 → 8/16 = 1/2
    expect(pausePlace("tab", 0.53, 16)).toEqual(rat(1, 2));
    expect(pausePlace("tab", 0.5624, 16)).toEqual(rat(9, 16));
  });
  it("피아노 롤·오선보는 재생선 자리 그대로", () => {
    expect(pausePlace("roll", 0.53, 16)).toBe(0.53);
    expect(pausePlace("staff", 0.53, 16)).toBe(0.53);
  });
});

describe("타브 화살표", () => {
  it("칸 위면 한 칸씩", () => {
    expect(tabArrowPlace(rat(1, 4), "right", rat(1, 16), 16)).toEqual(rat(5, 16));
    expect(tabArrowPlace(rat(1, 4), "left", rat(1, 16), 16)).toEqual(rat(3, 16));
  });
  it("곡 처음 앞으로는 가지 않는다", () => {
    expect(tabArrowPlace(rat(0), "left", rat(1, 16), 16)).toEqual(rat(0));
  });
  it("칸 밖 자리(붙여넣기 끝 l7 등)면 첫 누름은 옆 칸으로 맞춘다", () => {
    // 1/7은 16분 칸 2와 3 사이 (2/16 = 0.125 < 0.1428 < 0.1875)
    expect(onGrid(rat(1, 7), 16)).toBe(false);
    expect(tabArrowPlace(rat(1, 7), "right", rat(1, 16), 16)).toEqual(rat(3, 16));
    expect(tabArrowPlace(rat(1, 7), "left", rat(1, 16), 16)).toEqual(rat(1, 8));
    // 맞춘 뒤에는 칸 위라 한 칸씩
    expect(onGrid(rat(3, 16), 16)).toBe(true);
  });
  it("넓은 걸음(음 길이만큼 넘어가기)도 칸 위에서는 그대로 더한다", () => {
    expect(tabArrowPlace(rat(1, 4), "right", rat(1, 4), 16)).toEqual(rat(1, 2));
  });
});
