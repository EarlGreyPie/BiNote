import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appNames, BETA_ICON_FILES, isBetaVersion } from "../src/lib/appName";
import { BETA_ISSUE_URL } from "../src/lib/links";

describe("베타 안내", () => {
  it("판 번호에 -beta.N이나 -rc.N이 든 판을 베타 페이지 판으로 본다 (1.1.0부터 rc도 베타 페이지)", () => {
    expect(isBetaVersion("1.1.0-beta.2")).toBe(true);
    expect(isBetaVersion("1.1.0-beta.12")).toBe(true);
    expect(isBetaVersion("1.1.0-rc.1")).toBe(true);
    expect(isBetaVersion("1.1.0-rc.12")).toBe(true);
    expect(isBetaVersion("1.0.0")).toBe(false);
    expect(isBetaVersion("1.1.0")).toBe(false);
    expect(isBetaVersion("dev")).toBe(false);
    expect(isBetaVersion("1.1.0-rc")).toBe(false);
    expect(isBetaVersion("1.1.0-rc.1x")).toBe(false);
  });


  it("문제 신고 링크는 베타 문제 신고 양식을 연다", () => {
    expect(BETA_ISSUE_URL).toBe("https://github.com/EarlGreyPie/BiNote/issues/new?template=beta.yml");
  });
  it("베타 판은 설치 이름에 베타를 붙이고, 정식판은 manifest 그대로다", () => {
    const manifest = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8")) as { name: string; short_name: string };
    expect(appNames(false).installed).toBe(manifest.name);
    expect(appNames(false).short).toBe(manifest.short_name);
    expect(appNames(true).installed).toBe("BiNote 바이노트 베타");
    expect(appNames(true).short).toBe("BiNote 베타");
  });

  it("베타 아이콘이 정식 아이콘과 같은 이름·크기로 모두 있다", () => {
    for (const f of BETA_ICON_FILES) {
      expect(existsSync(new URL(`../public/${f}`, import.meta.url)), f).toBe(true);
      expect(existsSync(new URL(`../beta-icons/${f}`, import.meta.url)), f).toBe(true);
    }
  });
});
