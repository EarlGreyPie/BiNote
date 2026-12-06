import { describe, expect, it } from "vitest";
import { BETA_URL, isBetaVersion, otherSite, STABLE_URL } from "../src/lib/links";

// 정보 창의 다른 쪽 페이지 링크: 정식 판은 베타로, 베타 판은 정식으로 (베타에서 베타로 가는 링크가 되지 않게)
describe("정보 창의 베타·정식 페이지 링크", () => {
  it("베타 페이지 판은 판 번호가 -beta.N이나 -rc.N으로 끝난다", () => {
    expect(isBetaVersion("1.1.0-beta.2")).toBe(true);
    expect(isBetaVersion("1.1.0-beta.10")).toBe(true);
    expect(isBetaVersion("1.0.2")).toBe(false);
    expect(isBetaVersion("1.1.0")).toBe(false);
    expect(isBetaVersion("1.1.0-rc.1")).toBe(true);
  });

  it("정식 판에서는 베타 페이지로 간다", () => {
    expect(otherSite("1.0.2")).toEqual({ to: "beta", url: BETA_URL });
    expect(BETA_URL).toBe("https://beta.binote.pages.dev");
  });

  it("베타 판에서는 정식 페이지로 돌아간다", () => {
    expect(otherSite("1.1.0-beta.2")).toEqual({ to: "stable", url: STABLE_URL });
    // rc도 베타 페이지에 올리므로 정식 페이지로 간다 (베타에서 베타로 가는 링크가 되지 않게)
    expect(otherSite("1.1.0-rc.1")).toEqual({ to: "stable", url: STABLE_URL });
    expect(STABLE_URL).toBe("https://binote.pages.dev");
  });
});
