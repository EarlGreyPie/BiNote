import { readFileSync } from "node:fs";
import { compile } from "svelte/compiler";
import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");

describe("목록 판 부품", () => {
  for (const name of ["ListPanel.svelte", "ListRow.svelte"]) {
    it(`${name}는 경고 없이 만들어진다`, () => {
      // 스타일 블록의 lang 없는 TS 스크립트는 svelte 5가 바로 읽는다
      const out = compile(read(name), { filename: name, generate: "client" });
      expect(out.warnings.map((w) => w.message)).toEqual([]);
    });
  }

  it("색·크기는 토큰 변수로만 쓴다 (색 값·px 글자 크기를 직접 적지 않는다)", () => {
    for (const name of ["ListPanel.svelte", "ListRow.svelte"]) {
      const style = read(name).split("<style>")[1] ?? "";
      expect(style).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
      expect(style).not.toMatch(/font-size:\s*[\d.]+/);
      expect(style).not.toMatch(/(min-)?height:\s*[\d.]+px/);
    }
  });

  it("목록 줄은 고른 줄을 aria-selected로, 높이 단계를 밀도 토큰으로 쓴다", () => {
    const row = read("ListRow.svelte");
    expect(row).toContain('role="option"');
    expect(row).toContain("aria-selected={selected}");
    for (const v of ["var(--row-dense)", "var(--row-regular)", "var(--row-two-line)"]) expect(row).toContain(v);
  });
});
