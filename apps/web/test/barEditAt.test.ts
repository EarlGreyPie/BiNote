import { describe, expect, it } from "vitest";
import { rat } from "@mmlce/core";
import { barEditAt } from "../src/lib/barEditAt";

describe("마디 넣기·빼기 자리", () => {
  it("타브 보기면 타브 커서가 먼저", () => {
    expect(barEditAt("tab", rat(5, 4), rat(1, 4))).toEqual(rat(5, 4));
  });
  it("타브 커서가 없으면 편집 커서", () => {
    expect(barEditAt("tab", undefined, rat(9, 4))).toEqual(rat(9, 4));
    expect(barEditAt("roll", undefined, rat(7, 8))).toEqual(rat(7, 8));
  });
  it("피아노롤에서는 타브 커서를 보지 않는다", () => {
    expect(barEditAt("roll", rat(5, 4), rat(1, 4))).toEqual(rat(1, 4));
    expect(barEditAt("roll", rat(5, 4), undefined)).toEqual(rat(0));
    expect(barEditAt("staff", rat(5, 4), rat(1, 4))).toEqual(rat(1, 4));
  });
  it("커서가 다 없으면(⏮ 뒤, 곡을 막 열었을 때) 곡 처음", () => {
    expect(barEditAt("roll", undefined, undefined)).toEqual(rat(0));
    expect(barEditAt("tab", undefined, undefined)).toEqual(rat(0));
  });
  it("칸에 안 맞는 분수 자리도 반올림하지 않는다", () => {
    expect(barEditAt("roll", undefined, rat(1, 7))).toEqual(rat(1, 7));
  });
});
