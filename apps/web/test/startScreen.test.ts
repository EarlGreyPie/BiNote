import { readFileSync } from "node:fs";
import { LOCALES, translate } from "@mmlce/i18n";
import { describe, expect, it } from "vitest";
import { BASIC_SCRIPTOR_URL, guideQuickStartUrl, guideUrl } from "../src/lib/links";
import { GUIDE_QUICK_ANCHORS, openExtensions, startFormats, startLabFormats, startLayout } from "../src/lib/startScreen";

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
