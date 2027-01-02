import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALES, translate } from "@mmlce/i18n";

/** 빌드의 판 번호를 바꿔 가며 모듈을 새로 읽는다 (값은 앱이 뜰 때 한 번 정해진다) */
async function shownIn(version: string): Promise<boolean> {
  vi.resetModules();
  vi.stubGlobal("__MMLCE_BUILD__", { version, commit: "", build: "", published: true });
  return (await import("../src/lib/basicScriptor")).BASIC_SCRIPTOR_ON;
}

/** Basic Scriptor 연결은 베타 페이지 판에서만 보인다. 누구나 쓰게 되어 정식판에서도 보이면 이 시험도 함께 고친다 */
describe("Basic Scriptor 켜기·숨기기", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("베타·rc 판에서만 보이고 정식판에서는 숨는다", async () => {
    expect(await shownIn("1.1.0-beta.13")).toBe(true);
    expect(await shownIn("1.1.0-rc.1")).toBe(true);
    expect(await shownIn("1.1.0")).toBe(false);
    expect(await shownIn("1.1.5")).toBe(false);
  });

  it("켰을 때 쓰는 문구는 어느 언어에도 Basic Scriptor를 말한다", () => {
    for (const locale of LOCALES) {
      expect(translate(locale, "ui.labTranscribeHelpScriptor"), locale).toMatch(/Basic Scriptor|베이직 스크립터/);
    }
  });

  it("숨겼을 때 보이는 문구는 어느 언어에도 Basic Scriptor·MuScriptor를 말하지 않는다", () => {
    const keys = ["ui.labTranscribeHelp", "ui.transcribeSongTempoHelp", "ui.transcribeRights", "ui.transcribeTooLong"] as const;
    for (const locale of LOCALES) {
      for (const key of keys) {
        const text = translate(locale, key, { minutes: 10 });
        expect(text, `${locale} ${key}`).not.toMatch(/Basic Scriptor|베이직 스크립터|MuScriptor/);
      }
    }
  });
});
