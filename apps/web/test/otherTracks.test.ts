import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCORE_TONES } from "@mmlce/mml";
import { DEFAULT_APPEARANCE, DEFAULT_OTHER_TRACKS, parseAppearance, sharedOtherTone, themeKeyOf, withOtherTone } from "../src/lib/appearance";
import { DEFAULT_ROLL_TONE, rollTone } from "../src/lib/rollDraw";
import { toneColor } from "../src/lib/scores";
import { contrast, isDarkColor, NOTE_CONTRAST, parseColor, rimColor } from "../src/lib/staffColor";

/** 설계_고른트랙_시인성: 다른 트랙 진하기 (피아노 롤·타브·오선보 따로) */
describe("다른 트랙 진하기 설정", () => {
  it("처음 값은 롤 윤곽만, 타브·오선보 보통. 이 설정이 없는 예전 저장 값도 같다", () => {
    expect(DEFAULT_APPEARANCE.otherTracks).toEqual({ roll: "outline", tab: "normal", staff: "normal" });
    expect(parseAppearance(null).otherTracks).toEqual(DEFAULT_OTHER_TRACKS);
    expect(parseAppearance(JSON.stringify({ calm: true })).otherTracks).toEqual(DEFAULT_OTHER_TRACKS);
  });

  it("저장한 값을 읽고, 모르는 값은 그 보기의 처음 값", () => {
    const a = parseAppearance(JSON.stringify({ otherTracks: { roll: "strong", tab: "outline", staff: "strong" } }));
    expect(a.otherTracks).toEqual({ roll: "strong", tab: "outline", staff: "strong" });
    const b = parseAppearance(JSON.stringify({ otherTracks: { roll: "dark", tab: 3, staff: null } }));
    expect(b.otherTracks).toEqual(DEFAULT_OTHER_TRACKS);
  });

  it("보기 하나만 바꾸면 나머지 두 보기는 그대로, 모두 같이는 세 보기를 한꺼번에", () => {
    const one = withOtherTone(DEFAULT_OTHER_TRACKS, "strong", "tab");
    expect(one).toEqual({ roll: "outline", tab: "strong", staff: "normal" });
    expect(withOtherTone(one, "normal")).toEqual({ roll: "normal", tab: "normal", staff: "normal" });
  });

  it("모두 같이 줄: 세 값이 같을 때만 그 값, 다르면 고른 칸 없음 (처음 상태는 다르다)", () => {
    expect(sharedOtherTone(DEFAULT_OTHER_TRACKS)).toBeUndefined();
    expect(sharedOtherTone({ roll: "outline", tab: "outline", staff: "outline" })).toBe("outline");
  });

  it("값이 바뀌면 캔버스를 다시 그리는 열쇠도 바뀐다", () => {
    const base = themeKeyOf(DEFAULT_APPEARANCE, false);
    for (const view of ["roll", "tab", "staff"] as const) {
      expect(themeKeyOf({ ...DEFAULT_APPEARANCE, otherTracks: withOtherTone(DEFAULT_OTHER_TRACKS, "strong", view) }, false), view).not.toBe(base);
    }
  });
});

describe("app.css 값", () => {
  const css = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");
  /** 선택자 블록의 변수들 (처음 나오는 블록) */
  const block = (sel: string) => {
    const i = css.indexOf(sel);
    expect(i, sel).toBeGreaterThanOrEqual(0);
    const body = css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i));
    return new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
  };
  const base = block(":root {");
  const tone = (vars: Map<string, string>) => rollTone((n) => vars.get(n) ?? base.get(n) ?? "");

  it("보통(:root 기본)은 가안 값: 다른 트랙 14% / 50%, 고른 트랙 채움 100%, v 진하기 바닥 45%", () => {
    const t = tone(base);
    expect(t).toMatchObject({ otherFill: 0.14, otherEdge: 0.5, otherFold: 0.5, ownFill: 1, ownShadeFloor: 0.45, ownRimLight: 0.4, ownRimDark: 0.55 });
    for (const k of ["otherFill", "otherEdge", "otherFold", "ownFill", "ownShadeFloor", "ownRimLight", "ownRimDark"] as const) expect(t[k], k).toBe(DEFAULT_ROLL_TONE[k]);
    expect(base.get("--tab-tint")).toBe("0.16");
    expect(base.get("--tab-tint-own")).toBe("0.62");
    expect(base.get("--staff-other-dim")).toBe("0.5");
  });

  it("진하게는 1.1.0-beta.11까지의 값 (규격 흐린 음 값, 타브 칸 모두 32%, 오선보 흐림 없음)", () => {
    const strong = block(':root[data-other-roll="strong"]');
    expect(strong.get("--roll-other-fill")).toBe("var(--note-dim-fill)");
    expect(strong.get("--roll-other-edge")).toBe("var(--note-dim-stroke)");
    expect(tone(strong)).toMatchObject({ otherFold: 0.75, ownFill: 0.95, ownShadeFloor: 0.3 });
    const tab = block(':root[data-other-tab="strong"]');
    expect(tab.get("--tab-tint")).toBe("0.32");
    expect(tab.get("--tab-tint-own")).toBe("0.32");
    expect(block(':root[data-other-staff="strong"]').get("--staff-other-dim")).toBe("0");
  });

  it("윤곽만: 롤 채움을 거의 비우고, 타브 다른 칸은 색 없음, 오선보는 회색", () => {
    expect(tone(block(':root[data-other-roll="outline"]')).otherFill).toBeLessThan(tone(base).otherFill);
    expect(block(':root[data-other-tab="outline"]').get("--tab-tint")).toBe("0");
    expect(block(':root[data-other-staff="outline"]').get("--staff-other-grey")).toBe("1");
  });

  it("차분하게 보기는 보통을 한 걸음 더 옅게 (10% / 30%, 타브 12%)", () => {
    const calm = tone(block(":root[data-calm]"));
    expect(calm.otherFill).toBe(0.1);
    expect(calm.otherEdge).toBe(0.3);
    expect(block(":root[data-calm]").get("--tab-tint")).toBe("0.12");
  });
});

describe("고른 트랙 음 테두리 색", () => {
  const BGS = { light: ["#ffffff", "#FFFFFF"], dark: ["#1f2430", "#27282C", "#111823"] } as const;
  const colors = (theme: "light" | "dark") => Array.from({ length: SCORE_TONES }, (_, tone) => Array.from({ length: 6 }, (_, hue) => toneColor(tone, hue, theme))).flat();

  it("바탕 밝기를 가린다", () => {
    expect(isDarkColor("#ffffff")).toBe(false);
    expect(isDarkColor("#1f2430")).toBe(true);
    expect(isDarkColor("rgb(17, 24, 35)")).toBe(true);
    expect(isDarkColor("var(--x)")).toBeUndefined();
  });

  it("어두운 바탕은 흰색 쪽, 밝은 바탕은 검정 쪽으로 섞는다", () => {
    const c = parseColor("#3b82f6")!;
    const light = parseColor(rimColor("#3b82f6", true, 0.55))!;
    const dark = parseColor(rimColor("#3b82f6", false, 0.4))!;
    for (let k = 0; k < 3; k++) {
      expect(light[k]!).toBeGreaterThanOrEqual(c[k]!);
      expect(dark[k]!).toBeLessThanOrEqual(c[k]!);
    }
  });

  it("기본 6색과 모든 톤에서 바탕과 대비 3 이상 (밝은·어두운 테마)", () => {
    for (const theme of ["light", "dark"] as const) {
      for (const bg of BGS[theme]) {
        for (const color of colors(theme)) {
          const rim = rimColor(color, theme === "dark", theme === "dark" ? 0.55 : 0.4, bg);
          expect(contrast(parseColor(rim)!, parseColor(bg)!), `${theme} ${bg} ${color} → ${rim}`).toBeGreaterThanOrEqual(NOTE_CONTRAST);
        }
      }
    }
  });

  it("못 읽는 색은 그대로", () => {
    expect(rimColor("var(--x)", true, 0.5)).toBe("var(--x)");
  });
});

describe("세 보기가 같은 설정을 쓴다", () => {
  const read = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  it("롤은 --roll-*, 타브는 --tab-tint-own, 오선보는 --staff-other-dim을 읽는다", () => {
    expect(read("lib/rollDraw.ts")).toContain("--roll-other-fold");
    expect(read("lib/TabView.svelte")).toContain("--tab-tint-own");
    expect(read("lib/StaffView.svelte")).toContain("--staff-other-dim");
  });
  it("⋯ 메뉴(도구 줄 하나, 세 보기 같은 자리)와 명령 찾기에 같은 메뉴를 넘긴다", () => {
    const app = read("App.svelte");
    expect(app).toContain("{otherTracksMenu}");
    expect(app).toContain("items: [otherTracksMenu, otherTracksAllMenu]");
  });
});
