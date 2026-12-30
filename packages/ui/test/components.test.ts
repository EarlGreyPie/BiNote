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

describe("컨트롤 모양 (controls.css)", () => {
  const css = readFileSync(new URL("../controls.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  it("값은 토큰 변수로만: 변수 정의 밖에 색 값·px 숫자를 적지 않는다 (1px 선은 빼고)", () => {
    for (const m of css.matchAll(/(?:^|[;{])\s*([a-zA-Z-]+)\s*:([^;{}]*)/g)) {
      const [, prop, value] = m as unknown as [string, string, string];
      if (prop.startsWith("--")) continue;
      // 1px 테두리 선은 숫자로 둔다 (규격에 선 굵기 토큰이 없다)
      expect(value.replace(/\b1px solid\b/, ""), prop).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\d+px/);
    }
  });

  it("선택자는 모두 :where()로 감싸 쓰는 쪽 스타일이 늘 이긴다", () => {
    for (const m of css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)) {
      const sel = m[1]!.trim();
      if (sel === ":root") continue;
      // 가상 요소(::backdrop)는 :where() 안에서 걸리지 않아 그대로 적는다. 세기 0,0,2라 부품의 클래스 규칙이 이긴다
      if (sel === "dialog::backdrop") continue;
      // 상태를 알리는 글(msg-*)과 상태 이름은 아이콘 자리와 글자색을 지켜야 하므로 클래스 세기 그대로 둔다
      if (/\.(?:msg-|state-name)/.test(sel)) continue;
      for (const part of sel.split(",")) expect(part.trim(), sel).toMatch(/^:where\(/);
    }
  });

  it("대화 창: 모서리 --radius-panel, 단추 최소 폭·사이 토큰", () => {
    expect(css).toContain("border-radius: var(--radius-panel)");
    expect(css).toContain("min-width: var(--dialog-button-min-width)");
    expect(css).toContain("gap: var(--dialog-button-gap)");
  });
});

describe("창 뼈대 부품 (shell.css)", () => {
  const css = readFileSync(new URL("../shell.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  it("값은 토큰 변수로만 (1px 선은 빼고)", () => {
    for (const m of css.matchAll(/(?:^|[;{])\s*([a-zA-Z-]+)\s*:([^;{}]*)/g)) {
      const [, prop, value] = m as unknown as [string, string, string];
      if (prop.startsWith("--")) continue;
      expect(value.replace(/\b1px solid\b/, ""), prop).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\d+px/);
    }
  });

  it("선택자는 모두 :where()로 감싼다", () => {
    for (const m of css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)) {
      const sel = m[1]!.trim();
      for (const part of sel.split(",")) expect(part.trim(), sel).toMatch(/^:where\(/);
    }
  });
});
