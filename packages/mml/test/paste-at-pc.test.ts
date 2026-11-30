import { describe, expect, it } from "vitest";
import { rat } from "@mmlce/core";
import { planPasteAt, type PasteTarget } from "../src/index.js";
import { make, opts } from "./paste-helpers.js";

// PC 틱 Codex 1차: 모바일 원본의 틱 밖 끝(1/10)을 PC 트랙에 붙여도 거절하지 않는다
describe("이어 붙이기: 모바일 → PC 트랙", () => {
  for (const len of [10, 20]) {
    it(`길이 1/${len} 음 하나를 빈 PC 트랙에 붙인다`, () => {
      const home = make([["piano", ""]], {}, "", "pc");
      const away = make([["piano", `c${len}`]], {}, "x");
      const o = { ...opts(home, away, 1, 1, 1), map: new Map<string, PasteTarget>([["xt1", { kind: "track", trackId: "t1" }]]) };
      const r = planPasteAt(home, away, o);
      expect(r.ok ? "ok" : r.problem).toBe("ok");
      if (!r.ok) return;
      const n = r.song.tracks.find((t) => t.id === "t1")!.notes;
      // 곡에는 정확한 분수 그대로
      expect(n.map((x) => [x.start, x.dur])).toEqual([[rat(0), rat(1, len)]]);
    });
  }
});
