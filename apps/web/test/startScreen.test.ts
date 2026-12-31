import { readFileSync } from "node:fs";
import { LOCALES, translate } from "@mmlce/i18n";
import { describe, expect, it } from "vitest";
import { BASIC_SCRIPTOR_URL, guideQuickStartUrl, guideSpecUrl, guideUrl } from "../src/lib/links";
import { DEVICE_SPEC, GUIDE_QUICK_ANCHORS, GUIDE_SPEC_ANCHORS, openExtensions, specDevice, specLine, startFormats, startLabFormats, startLayout } from "../src/lib/startScreen";

const base = { labs: true, pc: true, scriptorOn: true, scriptorUrl: "" };

/** GitHub가 제목에서 닻을 만드는 방식 (소문자, 글자·숫자·밑줄·하이픈·공백만 남기고, 공백은 하이픈) */
function githubAnchor(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, "")
    .replace(/ /g, "-");
}

const GUIDE_DOCS = {
  ko: "../../../docs/가이드북.md",
  en: "../../../docs/guide/en.md",
  ja: "../../../docs/guide/ja.md",
  "zh-TW": "../../../docs/guide/zh-TW.md",
  "zh-Hans": "../../../docs/guide/zh-Hans.md",
} as const;

describe("시작 화면 (대문)", () => {
  it("늘 되는 양식은 파일·글·악보(MusicXML, 1.1.0에 정식) 세 줄이고, 글 줄에 붙여넣기 링크가 있다", () => {
    const rows = startFormats();
    expect(rows.map((r) => r.label)).toEqual(["ui.startFormatFile", "ui.startFormatText", "ui.startFormatScore"]);
    expect(rows[1]!.action).toBe("paste");
  });

  it("실험실 카드는 실험실을 켠 때만, 기타 프로 파일과 음원 두 줄", () => {
    expect(startLabFormats({ ...base, labs: false })).toEqual([]);
    const rows = startLabFormats(base);
    expect(rows.map((r) => r.label)).toEqual(["ui.startFormatScore", "ui.startFormatAudio"]);
    expect(rows[1]!.action).toBe("transcribe");
  });

  it("Basic Scriptor 문장은 주소가 있고 PC이며 켠 판일 때만", () => {
    expect(startLabFormats(base)[1]!.scriptorUrl).toBeUndefined();
    const url = "https://example.invalid/bs";
    expect(startLabFormats({ ...base, scriptorUrl: url })[1]!.scriptorUrl).toBe(url);
    expect(startLabFormats({ ...base, scriptorUrl: url, pc: false })[1]!.scriptorUrl).toBeUndefined();
    expect(startLabFormats({ ...base, scriptorUrl: url, scriptorOn: false })[1]!.scriptorUrl).toBeUndefined();
  });

  it("Basic Scriptor 주소는 아직 비어 있다 (비면 아무것도 그리지 않는다)", () => {
    expect(BASIC_SCRIPTOR_URL).toBe("");
  });

  it("주소가 있으면 새 탭 링크(target=_blank rel=noopener)로 그린다", () => {
    const src = readFileSync(new URL("../src/lib/StartScreen.svelte", import.meta.url), "utf8");
    expect(src).toMatch(/href=\{row\.scriptorUrl\} target="_blank" rel="noopener"/);
  });

  it("고르기 창: MusicXML과 기타 프로 확장자를 더한다", () => {
    expect(openExtensions([".mme", ".mml"])).toEqual([".mme", ".mml", ".musicxml", ".mxl", ".xml", ".gp3", ".gp4", ".gp5", ".gpx", ".gp"]);
  });

  it("폭 480 미만은 폰 배치", () => {
    expect(startLayout(390)).toBe("phone");
    expect(startLayout(480)).toBe("wide");
  });

  it("퀵 가이드 닻은 다섯 가이드 문서의 0장 제목과 맞는다", () => {
    for (const locale of LOCALES) {
      const doc = readFileSync(new URL(GUIDE_DOCS[locale], import.meta.url), "utf8");
      const title = doc.split("\n").find((l) => /^## 0\. /.test(l));
      expect(title, locale).toBeDefined();
      expect(githubAnchor(title!.slice(3)), locale).toBe(GUIDE_QUICK_ANCHORS[locale]);
      expect(guideQuickStartUrl(locale).startsWith(guideUrl(locale) + "#"), locale).toBe(true);
    }
  });

  it("기기 사양: 아이패드·아이폰과 안드로이드는 그 기기 것만, PC는 둘 다", () => {
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";
    expect(specDevice(mac, 5)).toBe("apple");
    expect(specDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", 5)).toBe("apple");
    expect(specDevice("Mozilla/5.0 (Linux; Android 11; K)", 5)).toBe("android");
    expect(specDevice(mac, 0)).toBe("all");
    expect(specDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10)).toBe("all");
  });

  it("기기 사양 문구: 다섯 언어 모두 최소와 큰 악보 권장 값이 채워진다", () => {
    const { apple, android } = DEVICE_SPEC;
    const values = {
      apple: [String(apple.os), `${apple.min}\u00a0GB`, `${apple.big}\u00a0GB`],
      android: [String(android.os), `${android.min}\u00a0GB`, `${android.big}\u00a0GB`],
      all: [apple.min, apple.big, android.min, android.big].map((n) => `${n}\u00a0GB`),
    } as const;
    for (const locale of LOCALES)
      for (const device of ["apple", "android", "all"] as const) {
        const { key, params } = specLine(device);
        const text = translate(locale, key, params);
        for (const v of values[device]) expect(text, `${locale} ${key}`).toContain(v);
        expect(text, `${locale} ${key}`).not.toMatch(/[{}]/);
      }
  });

  it("기기 사양 링크의 닻과 표의 값은 다섯 가이드 문서의 14장과 맞는다", () => {
    for (const locale of LOCALES) {
      const lines = readFileSync(new URL(GUIDE_DOCS[locale], import.meta.url), "utf8").split("\n");
      const at = lines.findIndex((l) => l.startsWith("### ") && githubAnchor(l.slice(4)) === GUIDE_SPEC_ANCHORS[locale]);
      expect(at, locale).toBeGreaterThan(-1);
      expect(lines.slice(0, at).filter((l) => l.startsWith("## ")).at(-1), locale).toMatch(/^## 14\. /);
      const rows = lines.slice(at).filter((l) => l.startsWith("| ")).slice(1, 3);
      [DEVICE_SPEC.apple, DEVICE_SPEC.android].forEach((spec, i) => {
        const [, , min, big] = rows[i]!.split("|");
        expect(min, locale).toContain(`${spec.min} GB`);
        expect(min, locale).toMatch(new RegExp(`${spec.os}\\s*$`));
        expect(big, locale).toContain(`${spec.big} GB`);
      });
      expect(guideSpecUrl(locale), locale).toBe(`${guideUrl(locale)}#${encodeURIComponent(GUIDE_SPEC_ANCHORS[locale])}`);
    }
  });

  it("새 문구는 다섯 언어 모두 있다", () => {
    const keys = ["ui.startTitle", "ui.startLead", "ui.startOpen", "ui.startFormatsTitle", "ui.startSoundTitle", "ui.startQuickGuide", "ui.startBetaTitle", "ui.startBetaNew", "ui.startBetaIssue"] as const;
    for (const locale of LOCALES) {
      for (const k of keys) expect(translate(locale, k).length, `${locale} ${k}`).toBeGreaterThan(0);
      expect(translate(locale, "ui.startBasicSoundSub", { mb: 3 }), locale).toContain("3");
      // 문제 신고 문장에는 링크 자리가 한 번 있다
      expect(translate(locale, "ui.startBetaContact", { link: "@@" }).split("@@").length, locale).toBe(2);
    }
  });
});
