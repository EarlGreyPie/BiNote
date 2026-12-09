import { describe, expect, it } from "vitest";
import { emptySong, rat, type Song } from "@mmlce/core";
import { meterEditAt } from "../src/lib/meterTarget";

const fourFour = [{ at: rat(0), beats: 4, unit: 4 }];


describe("이벤트 창에서 박자로 바꿔 넣기", () => {
  it("빈 자리에서 연 창에서 박자를 넣으면 그 자리가 든 마디 처음부터 바꾼다", () => {
    const song: Song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), timeSig: fourFour };
    const next = meterEditAt(song.timeSig, rat(11, 8), 3, 4).apply(song);
    expect(next.timeSig).toEqual([
      { at: rat(0), beats: 4, unit: 4 },
      { at: rat(1), beats: 3, unit: 4 },
    ]);
  });
});
