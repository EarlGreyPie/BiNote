import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { currentIsBeta, labsStart } from "../src/lib/labsStart";

describe("실험실 처음 값", () => {
  it("고른 적이 없으면 정식판은 끔, 베타 판은 켬", () => {
    expect(labsStart(null, false)).toBe(false);
    expect(labsStart(null, true)).toBe(true);
  });

  it("직접 고른 값은 판에 상관없이 그대로 따른다", () => {
    expect(labsStart("0", true)).toBe(false);
    expect(labsStart("0", false)).toBe(false);
    expect(labsStart("1", false)).toBe(true);
    expect(labsStart("1", true)).toBe(true);
  });

  it("알 수 없는 값은 고른 적 없음과 같게 본다", () => {
    expect(labsStart("", true)).toBe(true);
    expect(labsStart("yes", false)).toBe(false);
  });

  it("빌드 정보가 없는 곳(테스트)은 정식판으로 본다", () => {
    expect(currentIsBeta()).toBe(false);
  });

  it("실험실 스위치가 labsStart로 처음 값을 정하고, 처음 값을 저장하지 않는다", () => {
    const src = readFileSync(new URL("../src/lib/labs.svelte.ts", import.meta.url), "utf8");
    expect(src).toContain('on: loadStored(LABS_KEY, (raw) => labsStart(raw, currentIsBeta())),');
    // 저장은 사용자가 스위치를 만졌을 때(setLabs)만 한다
    expect(src.match(/saveStored\(LABS_KEY/g)).toHaveLength(1);
    expect(src).toMatch(/export function setLabs\(on: boolean\): void \{\n  labs\.on = on;\n  saveStored\(LABS_KEY/);
  });
});
