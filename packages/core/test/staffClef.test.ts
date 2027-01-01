import { describe, expect, it } from "vitest";
import { getProfile, staffKindOf, staffOctaveOf } from "../src/index.js";

const mobile = getProfile("mobile").soundingOctave;
const pc = getProfile("pc").soundingOctave;

describe("악기마다 음자리표와 적는 높이", () => {
  it("관례 음자리표를 끄면 전과 같다", () => {
    expect(staffOctaveOf("folk-guitar", mobile)).toEqual({ mark: "8vb", shift: 12, clef: "treble" });
    expect(staffOctaveOf("lute", mobile)).toEqual({ shift: 0 });
    expect(staffOctaveOf("xylophone", mobile)).toEqual({ mark: "8va", shift: 0 });
    expect(staffOctaveOf("violin", pc)).toEqual({ mark: "15ma", shift: 0 });
    // 모바일 샬루모는 한 옥타브 낮게 난다: 기타와 달리 음은 MML 높이 그대로 두고 8vb만. PC는 적은 높이대로 난다
    expect(staffOctaveOf("chalumeau", mobile)).toEqual({ mark: "8vb", shift: 0 });
    expect(staffOctaveOf("chalumeau", mobile, { clefs: true, clef: "bass" })).toEqual({ mark: "8vb", shift: 0, clef: "bass" });
    expect(staffOctaveOf("chalumeau", pc)).toEqual({ shift: 0 });
    // 끄면 곡에 저장된 음자리표도 따르지 않는다
    expect(staffOctaveOf("flute", mobile, { clef: "alto" })).toEqual({ shift: 0 });
  });

  it("자동: 류트는 기타처럼 8vb, 첼로와 베이스 기타는 낮은음자리표. 축제·튜닝 악기도 같다", () => {
    for (const id of ["lute", "festival-lute"]) expect(staffOctaveOf(id, pc, { clefs: true })).toEqual({ mark: "8vb", shift: 12, clef: "treble" });
    for (const id of ["cello", "tuned-cello"]) expect(staffOctaveOf(id, pc, { clefs: true })).toEqual({ mark: "15ma", shift: 0, clef: "bass" });
    expect(staffOctaveOf("bass-guitar", pc, { clefs: true })).toEqual({ mark: "8va", shift: 0, clef: "bass" });
    expect(staffOctaveOf("violin", pc, { clefs: true })).toEqual({ mark: "15ma", shift: 0 });
  });

  it("고른 음자리표가 관례와 다르면 MML 높이 그대로 적는다", () => {
    expect(staffOctaveOf("lute", mobile, { clefs: true, clef: "bass" })).toEqual({ shift: 0, clef: "bass" });
    expect(staffOctaveOf("cello", pc, { clefs: true, clef: "tenor" })).toEqual({ mark: "15ma", shift: 0, clef: "tenor" });
  });

  it("소리 나는 높이로: 8va·15ma를 떼고 올려 적으며, 기타와 베이스는 관례대로 한 옥타브 더 올려 8vb", () => {
    const on = { clefs: true, sounding: true } as const;
    expect(staffOctaveOf("violin", pc, on)).toEqual({ shift: 24 });
    expect(staffOctaveOf("chalumeau", mobile, on)).toEqual({ shift: -12 });
    expect(staffOctaveOf("cello", pc, on)).toEqual({ shift: 24, clef: "bass" });
    expect(staffOctaveOf("piano", pc, on)).toEqual({ shift: 12 });
    expect(staffOctaveOf("lute", pc, on)).toEqual({ mark: "8vb", shift: 12, clef: "treble" });
    expect(staffOctaveOf("electric-guitar", pc, on)).toEqual({ mark: "8vb", shift: 36, clef: "treble" });
    expect(staffOctaveOf("bass-guitar", pc, on)).toEqual({ mark: "8vb", shift: 24, clef: "bass" });
  });

  it("리라는 하프처럼 큰보표, 거문고와 가야금은 한 단", () => {
    expect([staffKindOf("lyre"), staffKindOf("geomungo"), staffKindOf("gayageum")]).toEqual(["grand", "single", "single"]);
  });
});
