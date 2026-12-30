import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { accentFill, contrast, contrastWithWhite, deriveAccent, onAccent } from "../src/onAccent";

/**
 * tokens.css는 모비캣이 ui-tokens.json에서 만든 파일을 그대로 넣는다(이 저장소에서는 만들지 않는다).
 * 여기서는 두 파일의 값이 어긋나지 않는지만 본다. 새 판을 받으면 두 파일을 함께 바꿔 넣는다
 */
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const css = read("../tokens.css");
const t = JSON.parse(read("../tokens/ui-tokens.json")) as any;
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** 선택자 블록 안 변수 → 값 */
function vars(selector: string): Map<string, string> {
  const at = css.indexOf(`${selector}{`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  const body = css.slice(at, css.indexOf("\n}", at));
  return new Map([...body.matchAll(/\n\s*(--[a-z0-9-]+):([^;]*);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}
const same = (a: string | undefined, b: string | number) => expect(a?.toLowerCase()).toBe(String(b).toLowerCase());

describe("공통 UI 규격 토큰: tokens.css와 ui-tokens.json이 어긋나지 않는다", () => {
  it("판 번호", () => {
    expect(css).toContain(`ui-tokens.json ${t.version}에서`);
  });

  it("글자·여백·움직임·그림자·층·편집 판 공통 값", () => {
    const root = vars(":root");
    for (const [k, v] of Object.entries<{ size: number; weight: number; line?: number }>(t.type)) if (!k.startsWith("$")) same(root.get(`--type-${kebab(k)}`), `${v.weight} ${k === "body" ? `var(--body-size,${v.size}px)` : `${v.size}px`}${v.line ? `/${v.line}` : ""} var(--font-body)`);
    for (const [k, v] of Object.entries(t.space)) same(root.get(`--space-${k}`), `${v}px`);
    for (const k of ["fast", "base", "slow"]) same(root.get(`--motion-${k}`), `${t.motion[k]}ms`);
    for (const [k, v] of Object.entries<string>(t.elevation)) if (!k.startsWith("$")) same(root.get(`--elevation-${k}`), v);
    for (const [k, v] of Object.entries(t.layer)) same(root.get(`--layer-${k}`), String(v));
    expect(root.get("--focus-ring-width")).toBe(`${t.component.focusRing.width}px`);
    expect(root.get("--disabled-opacity")).toBe(String(t.component.disabled.opacity));
    same(root.get("--editor-black-key-row"), t.editor.role.blackKeyRow);
    same(root.get("--note-dim-fill"), t.editor.dimmedTrack.fill);
    same(root.get("--note-dim-stroke"), t.editor.dimmedTrack.stroke);
  });

  it("덧붙임 7: 고르는 칸 꺾쇠·끌어다 놓는 자리", () => {
    const root = vars(":root");
    same(root.get("--select-chevron"), `${t.component.select.chevron}px`);
    same(root.get("--select-padding-right"), `${t.component.select.paddingRight}px`);
    same(root.get("--drop-zone-border"), `${t.component.dropZone.border}px`);
    same(root.get("--drop-zone-padding"), `${t.component.dropZone.padding}px`);
    same(root.get("--drop-zone-hover-accent-percent"), String(t.component.dropZone.hoverAccentPercent));
  });

  it("덧붙임 7: 테마마다 위험 단추 글(--on-danger)·가림막(--scrim)", () => {
    for (const [th, tv] of Object.entries<any>(t.color)) {
      const m = vars(`[data-theme='${th}']`);
      expect(tv.onDanger, th).toBeTruthy();
      expect(tv.scrim, th).toBeTruthy();
      same(m.get("--on-danger"), tv.onDanger);
      same(m.get("--scrim"), tv.scrim);
    }
  });

  it("덧붙임 7: 화면 언어별 본문 글꼴 차례 (ko는 :root의 --font-body)", () => {
    const list = (fonts: string[]) => fonts.map((f) => (f.includes(" ") ? `'${f}'` : f)).join(",") + ",sans-serif";
    same(vars(":root").get("--font-body"), list(t.font.locale.ko));
    for (const lang of ["ja", "zh-Hans", "zh-Hant"]) {
      const m = css.match(new RegExp(`:root:lang\\(${lang}\\)[^{]*\\{\\s*--font-body:([^;]*);`));
      expect(m?.[1], lang).toBe(list(t.font.locale[lang]));
    }
  });

  it("밀도 두 가지", () => {
    for (const [d, dv] of Object.entries<any>(t.density)) {
      if (d.startsWith("$")) continue;
      const m = vars(`[data-density='${d}']`);
      for (const g of ["control", "row", "bar"]) for (const [k, v] of Object.entries(dv[g])) same(m.get(`--${g}-${kebab(k)}`), `${v}px`);
      same(m.get("--body-size"), `${dv.body}px`);
      same(m.get("--menu-row"), `${dv.menuRow}px`);
    }
  });

  it("테마마다 색 역할·모서리·트랙 색·이벤트 색", () => {
    for (const [th, tv] of Object.entries<any>(t.color)) {
      const m = vars(`[data-theme='${th}']`);
      for (const [k, v] of Object.entries<string>(tv)) if (k !== "density" && k !== "shape") same(m.get(`--${kebab(k)}`), v);
      for (const [k, v] of Object.entries(t.shape[tv.shape])) same(m.get(`--radius-${kebab(k)}`), `${v}px`);
      const mode = th.includes("dark") ? "dark" : "light";
      (t.editor.track[mode] as string[]).forEach((v, i) => same(m.get(`--track-${i + 1}`), v));
      for (const [k, v] of Object.entries<string>(t.editor.event[mode])) same(m.get(`--event-${kebab(k)}`), v);
    }
  });

  it("규격 2판 확정: 트랙 색 차례는 바이노트 차례(4 보라, 5 노랑), 이벤트 짝은 템포 보라·박자 초록·조 청록·마커 노랑·메모 분홍", () => {
    const dark = vars("[data-theme='modern-minimal-dark']");
    same(dark.get("--track-4"), "#C08CFF");
    same(dark.get("--track-5"), "#F5C542");
    same(dark.get("--event-tempo"), "#C5A8FF");
    same(dark.get("--event-meter"), "#8FD1AD");
    same(dark.get("--event-key"), "#8FCBE6");
    same(dark.get("--event-marker"), "#E2C374");
    same(dark.get("--event-memo"), "#F29AB8");
  });

  it("주 동작 버튼: 면과 글자 색은 원본 판단과 같다 (MOBICAT 짙은 글, 바이노트 흰 글)", () => {
    for (const [name, a] of Object.entries<any>(t.accent)) {
      if (a === null || typeof a !== "object") continue;
      expect(accentFill(a.base, t.accent.onLight, t.accent.onDark), name).toBe(a.fill);
      expect(onAccent(a.fill, t.accent.onLight, t.accent.onDark), name).toBe(a.on);
    }
    const root = vars(":root");
    expect(root.get("--accent-fill")).toBe("var(--accent)");
    same(root.get("--on-accent"), t.accent.mobicat.on);
    expect(contrastWithWhite("#3B6FD8")).toBeGreaterThan(4.5);
  });

  it("강조색에서 계산한 값(면·옅은 바탕·글자·포커스)은 표준의 표와 같다", () => {
    const white = t.color["modern-minimal-light"];
    const surfaces: Record<string, any> = { dark: t.color["modern-minimal-dark"], light: white, gray: { ...white, ...t.lightBackground.gray } };
    let seen = 0;
    for (const [name, a] of Object.entries<any>(t.accents)) {
      if (name === "rule" || name.startsWith("$")) continue;
      for (const [mode, want] of Object.entries<any>(a)) {
        expect(deriveAccent(want.base, surfaces[mode]), `${name} ${mode}`).toEqual({ soft: want.soft, text: want.text, focus: want.focus });
        expect(accentFill(want.base, t.accent.onLight, t.accent.onDark), `${name} ${mode}`).toBe(want.fill);
        expect(onAccent(want.fill, t.accent.onLight, t.accent.onDark), `${name} ${mode}`).toBe(want.on);
        seen++;
      }
    }
    expect(seen).toBe(12);
  });

  it("어떤 강조색이든 면 위의 글자는 흰 글 4.5 : 1, 짙은 글 8.6 : 1을 넘는다", () => {
    const { textContrast, darkTextContrast, darkThemeTextContrast } = t.accents.rule;
    expect([textContrast, darkTextContrast, darkThemeTextContrast["modern-minimal-dark"]]).toEqual([4.5, 8.6, 6.3]);
    for (let r = 0; r < 256; r += 51)
      for (let g = 0; g < 256; g += 51)
        for (let b = 0; b < 256; b += 51) {
          const base = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
          const fill = accentFill(base);
          const on = onAccent(fill);
          expect(contrast(on, fill), base).toBeGreaterThanOrEqual(on === "#FFFFFF" ? textContrast : darkTextContrast);
        }
  });

  it("버튼의 호버와 누름에 섞는 비율은 controls.css의 처음 값과 같다 (밝은 테마)", () => {
    const controls = read("../controls.css");
    const { hover, pressed } = t.accents.rule.buttonState.lightTheme;
    for (const kind of ["primary", "danger"]) {
      expect(controls).toMatch(new RegExp(`--${kind}-hover-amount, ${hover[1]}%\\)`));
      expect(controls).toMatch(new RegExp(`--${kind}-press-amount, ${pressed[1]}%\\)`));
    }
  });
});
