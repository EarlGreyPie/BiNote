import { readdirSync, readFileSync } from "node:fs";
import { accentFill, contrast, deriveAccent, onAccent } from "@mmlce/ui/onAccent";
import { describe, expect, it } from "vitest";
import { ACCENT_SURFACES, accentOnGray, ACCENTS, applyAppearance, CLASSIC_DARK_TEXT_CONTRAST, DEFAULT_APPEARANCE, densityOf, LIGHT_BACKGROUNDS, paletteThemeOf, parseAppearance, parsePalette, themeAttrOf, themeKeyOf } from "../src/lib/appearance";

/** 공통 UI 규격 2판 1걸음 (설계_UI표준_바이노트_맞추기.md A1·A2·지킴이) */
const src = new URL("../src/", import.meta.url);
const appCss = readFileSync(new URL("app.css", src), "utf8");
const tokens = JSON.parse(readFileSync(new URL("../../../packages/ui/tokens/ui-tokens.json", import.meta.url), "utf8")) as {
  color: Record<string, Record<string, string>>;
};
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** 규격 색 역할 (--bg-canvas … --danger-fill) */
const ROLES = Object.keys(tokens.color["modern-minimal-dark"]!)
  .filter((k) => k !== "density" && k !== "shape")
  .map((k) => `--${kebab(k)}`);
/** tokens.css가 [data-theme='dark']·'light'에 다는 변수 모두 (역할 색 + 모서리 + 트랙 색, 2판) */
const tokensCss = readFileSync(new URL("../../../packages/ui/tokens.css", import.meta.url), "utf8");
function themeVars(theme: string): string[] {
  const at = tokensCss.indexOf(`[data-theme='${theme}']{`);
  expect(at, theme).toBeGreaterThanOrEqual(0);
  return [...tokensCss.slice(at, tokensCss.indexOf("}", at)).matchAll(/\n\s*(--[a-z0-9-]+):/g)].map((m) => m[1]!);
}

/** app.css에서 선택자 블록 하나의 본문 */
function block(selector: string): string {
  const at = appCss.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return appCss.slice(at, appCss.indexOf("}", at));
}

describe("색 묶음 (모던 미니멀, 1.1.0에 정식·처음 값)", () => {
  it("처음 값은 모던 미니멀이고, 직접 고른 classic만 그대로 지킨다", () => {
    expect(DEFAULT_APPEARANCE.palette).toBe("modern");
    expect(parseAppearance(null).palette).toBe("modern");
    expect(parseAppearance(JSON.stringify({ palette: "modern" })).palette).toBe("modern");
    expect(parseAppearance(JSON.stringify({ palette: "rose" })).palette).toBe("modern");
    // 1.1.0 전에는 다른 화면 설정을 바꿀 때도 처음 값 classic이 같이 저장되었다: 고른 표시가 없으면 새 처음 값으로
    expect(parseAppearance(JSON.stringify({ palette: "classic", accent: "green" })).palette).toBe("modern");
    expect(parseAppearance(JSON.stringify({ palette: "classic", palettePicked: true })).palette).toBe("classic");
    expect(parseAppearance(JSON.stringify({ palette: "classic", palettePicked: true })).palettePicked).toBe(true);
    expect(parseAppearance(JSON.stringify({ palette: "modern", palettePicked: true })).palette).toBe("modern");
    expect(parseAppearance(null).palettePicked).toBe(false);
  });

  it("parsePalette: 고른 값만 classic으로 읽는다", () => {
    expect(parsePalette("classic", true)).toBe("classic");
    expect(parsePalette("classic", false)).toBe("modern");
    expect(parsePalette(undefined, true)).toBe("modern");
    expect(parsePalette("modern", false)).toBe("modern");
  });

  it("바이노트 색은 지금과 같은 data-theme, 모던 미니멀은 시스템 밝기를 보고 규격 이름을 단다", () => {
    expect(themeAttrOf("system", "classic", true)).toBeUndefined();
    expect(themeAttrOf("light", "classic", true)).toBe("light");
    expect(themeAttrOf("dark", "classic", false)).toBe("dark");
    expect(themeAttrOf("system", "modern", true)).toBe("modern-minimal-dark");
    expect(themeAttrOf("system", "modern", false)).toBe("modern-minimal-light");
    expect(themeAttrOf("light", "modern", true)).toBe("modern-minimal-light");
    expect(themeAttrOf("dark", "modern", false)).toBe("modern-minimal-dark");
  });

  it("색 묶음이 바뀌면 캔버스를 다시 그린다", () => {
    const classic = { ...DEFAULT_APPEARANCE, palette: "classic" as const };
    expect(themeKeyOf(classic, false)).not.toBe(themeKeyOf(DEFAULT_APPEARANCE, false));
    expect(themeKeyOf(DEFAULT_APPEARANCE, false)).toBe(themeKeyOf({ ...DEFAULT_APPEARANCE }, false));
  });

  it("화면 간격: 자동은 입력 방식을 따르고(마우스 좁게, 터치 넓게), 직접 고르면 그 값", () => {
    expect(densityOf("auto", false)).toBe("compact");
    expect(densityOf("auto", true)).toBe("roomy");
    expect(densityOf("compact", true)).toBe("compact");
    expect(densityOf("roomy", false)).toBe("roomy");
  });
});

describe("토큰 들이기 (옛 변수 → 역할 이름)", () => {
  it("옛 이름은 역할 이름을 따라간다", () => {
    const root = block(":root");
    for (const [old, role] of [
      ["--bg", "--bg-canvas"],
      ["--panel", "--bg-panel"],
      ["--text", "--text-primary"],
      ["--muted", "--text-secondary"],
      ["--line", "--line-base"],
      ["--danger", "--state-error"],
    ]) expect(root).toContain(`${old}: var(${role});`);
  });

  // 하나라도 빠지면 그 값은 tokens.css의 규격 'light'·'dark'(둥근 모서리 999 등) 값이 새어 들어오거나, 시스템 따라가기에서 비어 버린다
  it("바이노트 밝게·어둡게 블록은 tokens.css가 테마에 다는 변수를 모두 정한다", () => {
    const vars = [...new Set([...themeVars("light"), ...themeVars("dark"), ...themeVars("modern-minimal-dark")])];
    expect(vars.length).toBeGreaterThanOrEqual(31);
    for (const sel of [':root:not([data-theme^="modern-minimal"])', ":root:not([data-theme])", ':root[data-theme="dark"]']) {
      const body = block(sel);
      for (const v of vars) expect(body, `${sel} ${v}`).toMatch(new RegExp(`\\n\\s*${v}:`));
    }
  });

  it("tokens.css의 MOBICAT 강조색은 바이노트 강조색으로 덮는다", () => {
    const root = block(":root");
    expect(root).toContain("--accent: var(--accent-light, #3b6fd8);");
    expect(root).toContain("--on-accent: var(--on-accent-light, #ffffff);");
    expect(tokensCss).toContain("--accent-fill:var(--accent);");
    // 어두운 테마는 밝은 강조색이라 글 색도 따로 고른다
    for (const sel of [":root:not([data-theme])", ':root[data-theme="dark"]', ':root[data-theme="modern-minimal-dark"]']) expect(block(sel)).toContain("--on-accent: var(--on-accent-dark, #121212);");
  });

  it("바이노트 기본 색은 1.1.0-beta.3까지와 같다 (처음 화면이 바뀌지 않는다)", () => {
    const light = block(':root:not([data-theme^="modern-minimal"])');
    for (const v of ["--bg-canvas: #f6f7f9", "--bg-panel: #ffffff", "--text-primary: #1f2430", "--text-secondary: #6b7280", "--line-base: #d9dde3", "--state-error: #c0392b"]) expect(light).toContain(v);
    const dark = block(':root[data-theme="dark"]');
    for (const v of ["--bg-canvas: #171a21", "--bg-panel: #1f2430", "--text-primary: #e6e8ec", "--text-secondary: #9aa3b2", "--line-base: #333a48", "--state-error: #ff7b6b"]) expect(dark).toContain(v);
  });

  it("모던 미니멀 블록은 역할 색을 덮어쓰지 않는다 (tokens.css 값을 그대로 쓴다)", () => {
    for (const sel of [':root[data-theme="modern-minimal-light"]', ':root[data-theme="modern-minimal-dark"]']) {
      const body = block(sel);
      for (const role of ROLES) expect(body, `${sel} ${role}`).not.toMatch(new RegExp(`\\n\\s*${role}:`));
    }
  });

  it("tokens.css를 app.css보다 먼저 읽는다", () => {
    const main = readFileSync(new URL("main.ts", src), "utf8");
    expect(main.indexOf('"@mmlce/ui/tokens.css"')).toBeGreaterThanOrEqual(0);
    expect(main.indexOf('"@mmlce/ui/tokens.css"')).toBeLessThan(main.indexOf('"./app.css"'));
  });
});

/**
 * 지킴이: 화면 코드에 색 값·글자 크기 숫자를 직접 적은 곳의 수 (CSS 변수 정의 줄은 빼고 센다).
 * 늘어나면 막는다. 새 코드는 변수(--text-primary, --type-body …)만 쓴다. 줄였으면 아래 기준 수도 줄인다.
 * 다른 PR을 합치다 늘었다면 그 PR에서 변수로 바꾸는 것이 먼저이고, 어쩔 수 없을 때만 기준 수를 올리고 PR 설명에 적는다
 */
// 1.1.0-beta.4 통합에서 102·200으로 올림: 함께 합친 창들(늘임표·숨표, 원곡 다듬기, 롤 녹화, 눌러서 맞추기, 템포 목록, 펜 신호 확인, 오선보)이
// 기존 창과 같은 배경 막(rgb 0 0 0 / 0.4)·그림자·제목 글자 크기를 그대로 적었다. var(--…, #색) 뒤 값은 지웠다. 창 공통 변수가 생기면 함께 줄인다
// 1.1.0-beta.5 (UI 규격 2걸음): 대화 창 공통 모양(@mmlce/ui controls.css)과 글자 7단계 변수(--size-*)로 54·1까지 줄였다.
// 남은 글자 크기 하나는 화면 배율의 html 글자 크기(calc(16Px * --ui-scale))다
// 1.1.0-beta.5 통합: 함께 합친 창(트랙 더하기, 버전, 템플릿, 벤딩)도 공통 창 모양으로 바꿔 50·1
const BASELINE = { colors: 46, fontSizes: 1 } as const;

function styleSources(): { file: string; css: string }[] {
  const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".svelte") || f.endsWith(".css"));
  return files.map((file) => {
    const text = readFileSync(new URL(file, src), "utf8");
    const css = file.endsWith(".css") ? text : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
    return { file, css };
  });
}

/** 변수 정의가 아닌 선언에 적힌 색 값·글자 크기 수 */
function countLiterals(css: string): { colors: number; fontSizes: number } {
  let colors = 0;
  let fontSizes = 0;
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of noComments.matchAll(/(?:^|[;{])\s*([a-zA-Z-]+)\s*:([^;{}]*)/g)) {
    const [, prop, value] = m as unknown as [string, string, string];
    if (prop.startsWith("--")) continue;
    colors += (value.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/g) ?? []).length;
    if (prop === "font-size" && /\d/.test(value.replace(/var\([^)]*\)/g, ""))) fontSizes++;
    if (prop === "font" && /\d(?:px|rem|em)\b/.test(value)) fontSizes++;
  }
  return { colors, fontSizes };
}

describe("지킴이: 화면 코드의 색 값·글자 크기 숫자", () => {
  it("직접 적은 색 값·글자 크기 수가 기준보다 늘지 않는다", () => {
    const total = styleSources().reduce(
      (a, { css }) => {
        const c = countLiterals(css);
        return { colors: a.colors + c.colors, fontSizes: a.fontSizes + c.fontSizes };
      },
      { colors: 0, fontSizes: 0 },
    );
    expect(total.colors).toBeLessThanOrEqual(BASELINE.colors);
    expect(total.fontSizes).toBeLessThanOrEqual(BASELINE.fontSizes);
  });

  it("세는 법: 변수 정의는 빼고, 선언 값의 색·글자 크기만 센다", () => {
    expect(countLiterals(":root { --bg: #fff; } a { color: #123456; background: rgba(0, 0, 0, 0.1); font-size: 12px; } b { font: 600 13px/1.4 var(--ui-font); font-size: var(--body-size); }")).toEqual({ colors: 2, fontSizes: 2 });
  });
});

/** 공통 UI 규격 2판 2걸음 (1.1.0-beta.5): 대화 창·글자·모서리·단추·아이콘 */
describe("컨트롤 통일 (2걸음)", () => {
  const sources = styleSources();
  const decls = (prop: string) =>
    sources.flatMap(({ file, css }) =>
      [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(new RegExp(`(?:^|[;{\\s])${prop}\\s*:\\s*([^;{}]+)`, "g"))].map((m) => `${file}: ${m[1]!.trim()}`),
    );

  it("글자 크기는 7단계 변수(--size-*)로만 쓴다", () => {
    const bad = decls("font-size").filter((d) => !/: (var\(--size-(caption|label|body|title|title-large|number|number-large)\)|inherit|calc\(16Px \* var\(--ui-scale, 1\)\))$/.test(d));
    expect(bad).toEqual([]);
  });

  it("굵기는 400·500·600만 (700·bold를 쓰지 않는다)", () => {
    const bad = decls("font-weight").filter((d) => !/: (400|500|600|normal)$/.test(d));
    expect(bad).toEqual([]);
  });

  it("모서리는 규격 변수(--radius-*, 진행 막대 2)나 원(50%)만", () => {
    const bad = decls("border-radius").filter((d) => !/: (?:(?:var\(--(?:radius-[a-z]+|progress-radius)\)|0|50%)\s*)+$/.test(d));
    expect(bad).toEqual([]);
  });

  it("대화 창은 공통 모양을 쓴다: 창마다 바탕·테두리·모서리·안 여백·가림막을 따로 적지 않는다", () => {
    const bad: string[] = [];
    for (const { file, css } of sources) {
      for (const m of css.matchAll(/(?:^|\n)\s*dialog(::backdrop)?\s*\{([^}]*)\}/g)) {
        if (m[1]) bad.push(`${file}: dialog::backdrop`);
        else if (/(?:^|\n)\s*(background|border|border-radius|padding)\s*:/.test(m[2]!)) bad.push(`${file}: dialog`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("칸 전환의 고른 칸은 강조색이 아니라 고른 면(--bg-active)", () => {
    const at = appCss.indexOf(".seg button.on,");
    expect(at).toBeGreaterThanOrEqual(0);
    const body = appCss.slice(at, appCss.indexOf("}", at));
    expect(body).toContain("background: var(--bg-active)");
    expect(body).not.toContain("--accent");
  });

  it("아이콘 선은 화면에 보이는 굵기로 1, 상태 아이콘은 1.5 (공통 표준 5.1절)", () => {
    const icon = readFileSync(new URL("lib/Icon.svelte", src), "utf8");
    expect(icon).toContain("((status ? 1.5 : 1) * 24) / size");
    expect(icon).toContain("stroke-width={stroke}");
    expect(tokensCss).toContain("--icon-status-stroke:1.5");
  });

  it("본문 글자는 밀도를 따른다 (마우스 13, 손가락 14)", () => {
    expect(block("body")).toContain("font: var(--size-body)/1.5 var(--ui-font)");
    expect(tokensCss).toMatch(/\[data-density='compact'\]\{[^}]*--body-size:13px/);
    expect(tokensCss).toMatch(/\[data-density='roomy'\]\{[^}]*--body-size:14px/);
  });

  it("controls.css를 tokens.css 다음, app.css 앞에 읽는다", () => {
    const main = readFileSync(new URL("main.ts", src), "utf8");
    const at = main.indexOf('"@mmlce/ui/controls.css"');
    expect(at).toBeGreaterThan(main.indexOf('"@mmlce/ui/tokens.css"'));
    expect(at).toBeLessThan(main.indexOf('"./app.css"'));
  });
});

describe("덧붙임 7 (1.1.0-beta.12)", () => {
  const controls = readFileSync(new URL("../../../packages/ui/controls.css", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../../../packages/ui/shell.css", import.meta.url), "utf8");

  it("바이노트 색 블록의 가림막·위험 단추 글은 예전에 보이던 값 그대로 (서랍·내보내기 0.4, 대화 창은 브라우저 기본 0.1)", () => {
    for (const sel of [':root:not([data-theme^="modern-minimal"])', ":root:not([data-theme])", ':root[data-theme="dark"]']) {
      expect(block(sel), sel).toContain("--scrim: rgb(0 0 0 / 0.4);");
      expect(block(sel), sel).toContain("--dialog-scrim: rgb(0 0 0 / 0.1);");
      expect(block(sel), sel).toContain("--on-danger: #ffffff;");
    }
    // 모던 미니멀은 tokens.css의 --scrim 하나를 쓴다
    for (const sel of [':root[data-theme="modern-minimal-light"]', ':root[data-theme="modern-minimal-dark"]']) expect(block(sel), sel).not.toContain("scrim");
  });

  it("가림막은 --scrim 하나, 위험 단추 글은 --on-danger", () => {
    // ::backdrop은 :where() 안에서 걸리지 않는다 (예전 규칙이 그랬다)
    expect(controls).not.toMatch(/:where\([^)]*::backdrop/);
    expect(controls).toMatch(/\ndialog::backdrop \{\s*background: var\(--dialog-scrim, var\(--scrim\)\);/);
    expect(shell).toMatch(/\.side-scrim\)\s*\{[^}]*background: var\(--scrim\);/);
    expect(controls).toMatch(/button\.primary\.danger\)\s*\{[^}]*color: var\(--on-danger\);/);
    expect(controls + shell + appCss).not.toMatch(/--modal-backdrop/);
  });

  it("일본어·중국어 화면도 --font-body는 바이노트 차례(--ui-font)가 이긴다 (tokens.css :root:lang 줄보다 뒤, 같은 세기)", () => {
    expect(tokensCss).toMatch(/:root:lang\(ja\)\{\s*--font-body:/);
    expect(appCss).toMatch(/:root:lang\(ja\),\n:root:lang\(zh-Hans\),\n:root:lang\(zh-Hant\) \{\n  --font-body: var\(--ui-font\);\n\}/);
  });

  it("고르는 칸 꺾쇠는 규격 토큰 크기·보조 글 색", () => {
    const body = block("select:not([multiple]):not([size])");
    expect(body).toContain("appearance: none");
    expect(body).toContain("padding-right: var(--select-padding-right)");
    expect(body).toContain("var(--select-chevron)");
    expect(body).toContain("var(--text-secondary)");
  });

  it("나중에 적용하는 값은 스위치가 아니라 체크 상자 (곡 교정 창)", () => {
    expect(readFileSync(new URL("lib/SongFixDialog.svelte", src), "utf8")).not.toContain("<Switch");
  });
});

describe("밝은 화면 바탕 (1.1.0-rc.2)", () => {
  const gray = { ...DEFAULT_APPEARANCE, lightBackground: "gray" as const };
  /** applyAppearance가 단 data-light-bg */
  const applied = (a: typeof DEFAULT_APPEARANCE, systemDark: boolean) => {
    const root = { dataset: { lightBg: "gray" } as Record<string, string>, style: { setProperty: () => undefined } };
    applyAppearance(a, root as unknown as HTMLElement, { systemDark });
    return root.dataset.lightBg;
  };

  it("처음 값은 흰색, 저장한 gray만 연회색으로 읽는다", () => {
    expect(DEFAULT_APPEARANCE.lightBackground).toBe("white");
    expect(parseAppearance(null).lightBackground).toBe("white");
    expect(parseAppearance(JSON.stringify({ lightBackground: "paper" })).lightBackground).toBe("white");
    expect(parseAppearance(JSON.stringify(gray)).lightBackground).toBe("gray");
  });

  it("모던 미니멀이 밝게로 보일 때만 바탕과 트랙 색이 함께 바뀐다", () => {
    for (const [a, systemDark, on] of [
      [gray, false, true],
      [{ ...gray, theme: "light" }, true, true],
      [gray, true, false],
      [{ ...gray, theme: "dark" }, false, false],
      [{ ...gray, palette: "classic" }, false, false],
      [DEFAULT_APPEARANCE, false, false],
    ] as const) {
      expect(applied(a, systemDark)).toBe(on ? "gray" : undefined);
      expect(paletteThemeOf(a, systemDark) === "light-gray").toBe(on);
    }
    expect(paletteThemeOf(gray, true)).toBe("dark");
    expect(paletteThemeOf(DEFAULT_APPEARANCE, false)).toBe("light");
  });

  it("회색·짙은 회색도 저장되고, 모던 미니멀이 밝게로 보일 때만 걸린다", () => {
    expect(LIGHT_BACKGROUNDS).toEqual(["white", "gray", "midgray", "darkgray"]);
    for (const bg of ["midgray", "darkgray"] as const) {
      const a = { ...DEFAULT_APPEARANCE, lightBackground: bg };
      expect(parseAppearance(JSON.stringify(a)).lightBackground).toBe(bg);
      expect(applied(a, false)).toBe(bg);
      expect(paletteThemeOf(a, false)).toBe(`light-${bg}`);
      expect(applied(a, true)).toBeUndefined();
      expect(paletteThemeOf(a, true)).toBe("dark");
      expect(applied({ ...a, palette: "classic" }, false)).toBeUndefined();
    }
  });

  it("회색·짙은 회색: 글자와 표시 색이 판에서 읽히고, 고르지 않은 트랙은 바탕이 어두울수록 진하다", () => {
    const value = (body: string, name: string) => new RegExp(`${name}: ([^;]+);`).exec(body)?.[1] ?? "";
    const num = (bg: string, tail: string, name: string) => Number(value(block(`:root[data-light-bg="${bg}"]${tail}`), name));
    for (const bg of ["midgray", "darkgray"]) {
      const body = block(`:root[data-theme="modern-minimal-light"][data-light-bg="${bg}"]`);
      const panel = value(body, "--bg-panel");
      for (const n of ["--text-primary", "--text-secondary", "--text-tertiary", "--state-live", "--state-stale", "--state-error", "--mml-octave", "--mml-length", "--mml-volume", "--mml-tie"]) expect(contrast(value(body, n), panel), `${bg} ${n}`).toBeGreaterThanOrEqual(4.5);
      for (const n of ["--event-tempo", "--event-meter", "--event-key", "--event-marker", "--event-memo", "--staff-line", "--state-idle", ...[1, 2, 3, 5, 6, 7, 8].map((k) => `--track-${k}`)]) expect(contrast(value(body, n), panel), `${bg} ${n}`).toBeGreaterThanOrEqual(3);
      for (const n of ["--bg-canvas", "--bg-panel", "--bg-raised"]) expect(contrast(value(body, "--line-control-strong"), value(body, n)), `${bg} ${n}`).toBeGreaterThanOrEqual(3);
    }
    for (const tail of ["", '[data-other-roll="outline"]', "[data-calm]", '[data-calm][data-other-roll="strong"]', '[data-calm][data-other-roll="outline"]', '[data-other-roll="strong"]']) {
      for (const n of tail === '[data-other-roll="strong"]' ? ["--roll-other-edge"] : ["--roll-other-fill", "--roll-other-edge"]) {
        const [a, b, c] = ["gray", "midgray", "darkgray"].map((bg) => num(bg, tail, n)) as [number, number, number];
        expect(b, tail + n).toBeGreaterThan(a);
        expect(c, tail + n).toBeGreaterThan(b);
        expect(c, tail + n).toBeLessThan(1);
      }
    }
    // 타브 숫자 칸은 진하게, 오선보 음표는 바탕 쪽으로 덜 섞는다
    expect(num("midgray", "", "--tab-tint")).toBeGreaterThan(0.16);
    expect(num("darkgray", "", "--tab-tint")).toBeGreaterThan(num("midgray", "", "--tab-tint"));
    expect(num("midgray", "", "--staff-other-dim")).toBeLessThan(0.5);
    expect(num("darkgray", "", "--staff-other-dim")).toBeLessThan(num("midgray", "", "--staff-other-dim"));
  });

  it("회색·짙은 회색의 강조색은 판에서 4.5 : 1이 되게 어둡고, 흰색·연회색은 고른 색 그대로다", () => {
    for (const a of ACCENTS) {
      expect(accentOnGray(a.light, undefined)).toBe(a.light);
      expect(accentOnGray(a.light, "gray")).toBe(a.light);
      expect(contrast(accentOnGray(a.light, "midgray"), ACCENT_SURFACES.modernMidgray.bgPanel), a.id).toBeGreaterThanOrEqual(4.5);
      expect(contrast(accentOnGray(a.light, "darkgray"), ACCENT_SURFACES.modernDarkgray.bgPanel), a.id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("바탕을 바꾸면 캔버스를 다시 그린다", () => {
    expect(themeKeyOf(gray, false)).not.toBe(themeKeyOf(DEFAULT_APPEARANCE, false));
  });

  it("확정한 바탕 값이고, 피아노 롤의 고르지 않은 트랙은 흰 바탕보다 진하고 고른 트랙보다 옅다", () => {
    const body = block(':root[data-theme="modern-minimal-light"][data-light-bg="gray"]');
    // 바탕 값은 공통 표준(tokens.css)이 정하고 app.css는 덮지 않는다
    expect(body).not.toMatch(/--(?:bg|line|text|state)-/);
    const tokensGray = tokensCss.slice(tokensCss.indexOf("[data-light-bg='gray']:not([data-surface='read']){"));
    for (const v of ["--bg-panel:#F2F3F5", "--bg-canvas:#E3E5E9", "--bg-sidebar:#DADCE1"]) expect(tokensGray.slice(0, tokensGray.indexOf("}"))).toContain(v);
    const num = (sel: string, name: string) => Number(new RegExp(`${name}: ([\\d.]+);`).exec(block(sel))?.[1]);
    // [연회색 블록, 견줄 흰 바탕 블록]. 흰 바탕의 윤곽만은 차분하게 보기와 한 블록이다
    for (const [tail, white] of [
      ["", ""],
      ['[data-other-roll="outline"]', '[data-calm][data-other-roll="outline"]'],
      ["[data-calm]", "[data-calm]"],
      ['[data-calm][data-other-roll="strong"]', '[data-calm][data-other-roll="strong"]'],
      ['[data-calm][data-other-roll="outline"]', '[data-calm][data-other-roll="outline"]'],
    ] as const) {
      for (const name of ["--roll-other-fill", "--roll-other-edge"]) {
        const on = num(`:root[data-light-bg="gray"]${tail}`, name);
        expect(on, tail + name).toBeGreaterThan(num(`:root${white}`, name));
        expect(on, tail + name).toBeLessThan(1);
      }
    }
  });
});

describe("공통 표준 0.6.0 (1.1.5-beta.1)", () => {
  /** applyAppearance가 단 속성과 변수 */
  const applied = (change: Partial<typeof DEFAULT_APPEARANCE>, ctx: { systemDark: boolean; coarse?: boolean }) => {
    const vars: Record<string, string> = {};
    const root = { dataset: { controlLine: "strong" } as Record<string, string>, style: { setProperty: (k: string, v: string) => (vars[k] = v) } };
    applyAppearance({ ...DEFAULT_APPEARANCE, ...change }, root as unknown as HTMLElement, ctx);
    return { data: root.dataset, vars };
  };

  it("화면 간격과 입력란 테두리: 처음 값은 자동이고 모르는 값은 자동으로 읽는다", () => {
    expect(parseAppearance(null)).toMatchObject({ density: "auto", controlLine: "auto" });
    expect(parseAppearance(JSON.stringify({ density: "wide", controlLine: 3 }))).toMatchObject({ density: "auto", controlLine: "auto" });
    expect(parseAppearance(JSON.stringify({ density: "roomy", controlLine: "strong" }))).toMatchObject({ density: "roomy", controlLine: "strong" });
  });

  it("문서에 단다: 자동 간격은 입력 방식을 따르고, 자동 테두리는 속성을 지워 시스템 요청을 따른다", () => {
    expect(applied({}, { systemDark: false, coarse: true }).data.density).toBe("roomy");
    expect(applied({ density: "compact" }, { systemDark: false, coarse: true }).data.density).toBe("compact");
    expect(applied({}, { systemDark: false }).data.controlLine).toBeUndefined();
    expect(applied({ controlLine: "base" }, { systemDark: false }).data.controlLine).toBe("base");
    expect(applied({ controlLine: "strong" }, { systemDark: false }).data.controlLine).toBe("strong");
  });

  it("강조색을 계산하는 표면 색은 화면이 실제로 쓰는 값과 같다", () => {
    const css = (body: string) => Object.fromEntries(["bgCanvas", "bgSidebar", "bgPanel", "bgRaised", "bgHover"].map((k) => [k, new RegExp(`--${kebab(k)}:\\s*(#\\w{6})`).exec(body)?.[1]?.toUpperCase()]));
    const from = (selector: string) => {
      const at = tokensCss.indexOf(selector);
      expect(at, selector).toBeGreaterThanOrEqual(0);
      return css(tokensCss.slice(at, tokensCss.indexOf("}", at)));
    };
    expect(ACCENT_SURFACES.modernLight).toEqual(from("[data-theme='modern-minimal-light']{"));
    expect(ACCENT_SURFACES.modernDark).toEqual(from("[data-theme='modern-minimal-dark']{"));
    expect(ACCENT_SURFACES.modernGray).toEqual(from("[data-light-bg='gray']:not([data-surface='read']){"));
    for (const [bg, surface] of [["midgray", ACCENT_SURFACES.modernMidgray], ["darkgray", ACCENT_SURFACES.modernDarkgray]] as const) {
      expect(surface).toEqual(css(block(`:root[data-theme="modern-minimal-light"][data-light-bg="${bg}"]`)));
    }
    expect(ACCENT_SURFACES.classicLight).toEqual(css(block(':root:not([data-theme^="modern-minimal"])')));
    expect(ACCENT_SURFACES.classicDark).toEqual(css(block(':root[data-theme="dark"]')));
  });

  it("강조색 여섯 가지 모두 어느 바탕에서나 글자 4.5 : 1, 포커스 3 : 1을 넘는다", () => {
    for (const a of ACCENTS) {
      for (const [name, surface] of Object.entries(ACCENT_SURFACES)) {
        const d = deriveAccent(name.endsWith("Dark") ? a.dark : a.light, surface);
        for (const behind of [...Object.values(surface), d.soft]) {
          expect(contrast(d.text, behind), `${a.id} ${name} text`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(d.focus, behind), `${a.id} ${name} focus`).toBeGreaterThanOrEqual(3);
        }
      }
    }
    // 연회색 바탕을 고르면 글자 색도 그 바탕에 맞춘다
    expect(applied({ lightBackground: "gray" }, { systemDark: false }).vars["--accent-text-light"]).not.toBe(applied({}, { systemDark: false }).vars["--accent-text-light"]);
  });

  it("바이노트 색의 진한 입력란 테두리도 바탕·패널·올린 면에서 3 : 1을 넘는다", () => {
    for (const sel of [':root:not([data-theme^="modern-minimal"])', ":root:not([data-theme])", ':root[data-theme="dark"]']) {
      const value = (name: string) => new RegExp(`--${name}: (#\\w{6});`).exec(block(sel))![1]!;
      for (const s of ["bg-canvas", "bg-panel", "bg-raised"]) expect(contrast(value("line-control-strong"), value(s)), `${sel} ${s}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("화면 크기는 입력 방식이 아니라 화면 간격을 따른다 (마우스를 올릴 수 없어 늘 보여야 하는 단추만 입력 방식을 본다)", () => {
    const bad = styleSources().flatMap(({ file, css }) => [...css.matchAll(/@media \(pointer: coarse\) \{\s*([^{]*)\{/g)].map((m) => `${file}: ${m[1]!.trim()}`));
    expect(bad).toEqual(["lib/StructureList.svelte: .side .add-here"]);
  });

  it("브라우저의 물음 창(confirm·prompt·alert)을 쓰지 않는다: ask.svelte.ts의 창이나 토스트를 쓴다", () => {
    const dir = new URL("../src/", import.meta.url);
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.(ts|svelte)$/.test(f));
    expect(files.length).toBeGreaterThan(100);
    const bad = files.filter((f) => /(?<![\w.$])(?:window\.|globalThis\.)?(?:confirm|prompt|alert)\(/.test(readFileSync(new URL(f.replaceAll("\\", "/"), dir), "utf8")));
    expect(bad).toEqual([]);
  });
});

/** 공통 표준 0.8: 강조색 면과 글자, 상태를 알리는 글 */
describe("강조색 면과 상태 표시 (공통 표준 4.3절, 5.1절, 5.3절)", () => {
  const CLASSIC_LIGHT = ':root:not([data-theme^="modern-minimal"])';
  const DARKS = [":root:not([data-theme])", ':root[data-theme="dark"]', ':root[data-theme="modern-minimal-dark"]'];
  const gray = (bg: string) => `:root[data-theme="modern-minimal-light"][data-light-bg="${bg}"]`;
  const value = (body: string, name: string) => new RegExp(`${name}: ([^;]+);`).exec(body)?.[1] ?? "";
  const setBy = (change: object) => {
    const vars: Record<string, string> = {};
    const root = { dataset: {}, style: { setProperty: (k: string, v: string) => (vars[k] = v) } };
    applyAppearance({ ...DEFAULT_APPEARANCE, ...change }, root as unknown as HTMLElement, { systemDark: false });
    return vars;
  };

  it("글자를 올리는 면은 다섯 색만 기준색과 다르고, 어느 바탕에서나 글자가 읽힌다", () => {
    const different = ACCENTS.flatMap((a) => (["light", "dark"] as const).filter((m) => accentFill(a[m]) !== a[m].toUpperCase()).map((m) => `${a.id} ${m} ${accentFill(a[m])}`));
    expect(different.sort()).toEqual(["green light #1A855B", "orange light #B95D10", "pink light #C74580", "purple dark #BAA2FF", "teal light #0E828C"]);
    for (const { id } of ACCENTS)
      for (const lightBackground of LIGHT_BACKGROUNDS) {
        const vars = setBy({ accent: id, lightBackground });
        for (const m of ["light", "dark"]) {
          const [fill, on] = [vars[`--accent-fill-${m}`]!, vars[`--on-accent-${m}`]!];
          expect(on, id).toBe(onAccent(fill));
          expect(contrast(on, fill), `${id} ${lightBackground} ${m}`).toBeGreaterThanOrEqual(on === "#FFFFFF" ? 4.5 : 8.6);
        }
      }
    expect(block(":root")).toContain("--accent-fill: var(--accent-fill-light, ");
    for (const sel of DARKS) expect(block(sel)).toContain("--accent-fill: var(--accent-fill-dark, ");
  });

  it("어두운 테마의 강조색 글자: 모던 미니멀 6.3 : 1, 바이노트 색 6.5 : 1, CSS의 처음 값은 파랑의 계산값", () => {
    for (const a of ACCENTS)
      for (const [palette, surface, least] of [["modern", ACCENT_SURFACES.modernDark, 6.3], ["classic", ACCENT_SURFACES.classicDark, CLASSIC_DARK_TEXT_CONTRAST]] as const) {
        const text = setBy({ accent: a.id, palette })["--accent-text-dark"]!;
        for (const behind of [...Object.values(surface), deriveAccent(a.dark, surface).soft]) expect(contrast(text, behind), `${a.id} ${palette}`).toBeGreaterThanOrEqual(least);
      }
    const blue = (palette: string) => `--accent-text: var(--accent-text-dark, ${setBy({ accent: "blue", palette })["--accent-text-dark"]!.toLowerCase()});`;
    expect(blue("modern")).toContain("#99c3fe");
    expect(blue("classic")).toContain("#93bfff");
    for (const sel of DARKS) expect(block(sel)).toContain(blue(sel.includes("modern") ? "modern" : "classic"));
  });

  it("상태 상자: 어느 바탕에서나 글자 4.5 : 1, 아이콘 3 : 1을 넘고, 회색과 짙은 회색은 규격 값을 쓴다", () => {
    const root = [...appCss.matchAll(/^:root \{([^}]*)\}/gm)].map((m) => m[1]!).join("\n");
    const mix = (fg: string, bg: string, percent: number) =>
      `#${[1, 3, 5].map((i) => Math.round((parseInt(fg.slice(i, i + 2), 16) * percent + parseInt(bg.slice(i, i + 2), 16) * (100 - percent)) / 100).toString(16).padStart(2, "0")).join("")}`;
    const boxes = [["info", "text-secondary"], ["stale", "state-stale-icon"], ["error", "state-error"], ["live", "state-live"]] as const;
    const percent = (name: string) => (name === "error" ? 16 : 10);
    for (const [name, icon] of boxes) {
      expect(value(root, `--state-${name}-soft`)).toBe(`color-mix(in srgb, var(--${icon}) ${percent(name)}%, var(--bg-panel))`);
      expect(value(root, `--state-${name}-line`)).toBe(`color-mix(in srgb, var(--${icon}) 40%, var(--bg-panel))`);
    }
    const want: Record<string, readonly string[]> = {
      [gray("midgray")]: ["#dedfe2", "#e6e2da", "#e7d0d3", "#d9e3e1"],
      [gray("darkgray")]: ["#d4d6d9", "#dbd8d2", "#dcc7cb", "#d0dad8"],
    };
    for (const sel of [CLASSIC_LIGHT, DARKS[0]!, DARKS[1]!, gray("midgray"), gray("darkgray")]) {
      const body = block(sel);
      boxes.forEach(([name, icon], i) => {
        const color = value(body, `--${icon}`);
        const set = value(body, `--state-${name}-soft`);
        expect(set, `${sel} ${name}`).toBe(want[sel]?.[i] ?? "");
        const soft = set || mix(color, value(body, "--bg-panel"), percent(name));
        expect(contrast(value(body, "--text-primary"), soft), `${sel} ${name}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(color, soft), `${sel} ${name}`).toBeGreaterThanOrEqual(3);
      });
      for (const n of ["--bg-canvas", "--bg-panel", "--bg-raised"]) expect(contrast(value(body, "--state-stale-icon"), value(body, n)), `${sel} ${n}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("위험 동작 버튼: 어두운 테마의 호버는 검은색 8%, 누름은 16%", () => {
    for (const sel of DARKS) {
      expect(block(sel)).toContain("--danger-hover-amount: 8%;");
      expect(block(sel)).toContain("--danger-press-amount: 16%;");
    }
  });

  it("문장에는 상태 색 글자를 쓰지 않는다: 예전 이름(--warn, .error)과 노란 글자 문단이 다시 생기지 않는다", () => {
    const dir = new URL("../src/", import.meta.url);
    const bad: string[] = [];
    for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((x) => /\.(svelte|css)$/.test(x))) {
      const text = readFileSync(new URL(f.replaceAll("\\", "/"), dir), "utf8");
      if (/var\(--warn\b/.test(text)) bad.push(`${f}: --warn`);
      for (const m of text.matchAll(/<p[^>]*class="[^"]*(?<![\w-])(?:warn|error|bad)(?![\w-])[^"]*"/g)) bad.push(`${f}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });
});
