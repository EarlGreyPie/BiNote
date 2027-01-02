import { describe, expect, it } from "vitest";
import { emptySong } from "@mmlce/core";
import { LOCALES, translate } from "@mmlce/i18n";
import { pasteTitle, songTitle } from "../src/lib/pasteTitle";

const ko = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate("ko", key, params);
const named = (title: string) => emptySong({ title, author: "", profileId: "mobile" });

describe("악보 제목 복사", () => {
  it("곡 정보의 제목을 쓰고, 없으면 확장자를 뺀 파일 이름을 쓴다", () => {
    expect(songTitle(named(" 밤\n산책 "), "a.mme")).toBe("밤 산책");
    expect(songTitle(named(""), "밤 산책 v1.2.mme")).toBe("밤 산책 v1.2");
    expect(songTitle(named(""), "")).toBe("");
  });

  it("악보가 하나면 제목만, 여러 장이면 번호를 붙인다", () => {
    expect(pasteTitle("밤 산책", { score: 1, scores: 1 }, ko)).toBe("밤 산책");
    expect(pasteTitle("밤 산책", { score: 2, scores: 3 }, ko)).toBe("밤 산책 악보2");
    expect(pasteTitle("밤 산책", { score: 1, scores: 1, person: 2 }, ko)).toBe("밤 산책 악보1-2");
    expect(pasteTitle("밤 산책", { score: 1, scores: 1, part: "3권" }, ko)).toBe("밤 산책 3권");
    expect(pasteTitle("", { score: 2, scores: 3, part: "3권" }, ko)).toBe("");
  });

  it("다섯 언어에서 한 곡의 장마다 제목이 모두 다르다", () => {
    for (const locale of LOCALES) {
      const say: typeof ko = (key, params) => translate(locale, key, params);
      const all = [1, 2].flatMap((score) => [1, 2].flatMap((person) => [1, 2].map((n) => pasteTitle("x", { score, scores: 2, person, part: say("ui.splitPart", { n }) }, say))));
      expect(new Set(all).size).toBe(8);
    }
  });
});
