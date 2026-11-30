import { describe, expect, it } from "vitest";
import { LossCollector, rat } from "../src/index.js";

describe("LossCollector", () => {
  it("같은 kind는 한 줄로, 자리는 순서대로 한 번씩, 넣은 kind 순", () => {
    const c = new LossCollector();
    c.add("b", rat(1, 2));
    c.add("a");
    c.add("b", rat(1, 4));
    c.add("b", rat(1, 2));
    c.add("a", undefined, 3);
    c.add("a", undefined, 0);
    expect(c.items()).toEqual([
      { kind: "b", count: 3, at: [rat(1, 4), rat(1, 2)] },
      { kind: "a", count: 4, at: [] },
    ]);
  });
});
