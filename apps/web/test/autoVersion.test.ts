import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AUTO_TASKS, parseAutoVersion } from "../src/lib/autoVersion";

const app = readFileSync(new URL("../src/App.svelte", import.meta.url), "utf8");

/** App.svelte의 함수 하나의 글 (들여쓰기 두 칸짜리 함수의 처음부터 닫는 괄호까지) */
function body(name: string): string {
  const start = app.search(new RegExp(`^  (async )?function ${name}\\(`, "m"));
  if (start < 0) throw new Error(`${name} 함수가 없습니다`);
  return app.slice(start, app.indexOf("\n  }\n", start));
}

describe("큰 작업 전 자동 버전의 관문", () => {
  // 곡을 크게 바꾸는 도구. 새 도구를 더하면 여기에도 더한다
  const direct = ["convertAdviceTempo", "applyFewer", "appendPasted", "applyPasteAt", "changeAllTemposKeepTime", "applyTempoLength", "applySongFix", "applyLegato", "applyPedal", "restoreSnapshot", "commitFolded", "applyTimeScale", "commitBarEdit", "applyChordTool", "runIfChanged", "editText", "applyTranspose", "applyInstrumentKey", "applyKeyFit", "applyKeyMode", "applyVolumeFit", "applyVolume", "applyChordAtt", "commitVoice"];
  it.each(direct)("%s은 commit을 바로 부르지 않고 commitBig을 지난다", (name) => {
    const text = body(name);
    expect(text).toMatch(/commitBig\(|commitBarEdit\([^]*"pasteAt"|commitFolded\([^]*"timeScale"/);
    expect(text).not.toMatch(/[^\w.]commit\(/);
  });

  it("연주 누락음 고치기 창의 작업은 모두 commitVoice를 지난다", () => {
    for (const name of ["applyVoiceFix", "applyVoiceShift", "applyVoiceOctave"]) {
      expect(body(name), name).toContain("commitVoice(");
      expect(body(name), name).not.toMatch(/[^\w.]commit\(/);
    }
  });

  it("모든 작업 이름을 App이나 화음 창이 실제로 쓴다", () => {
    const fit = readFileSync(new URL("../src/lib/FitDialog.svelte", import.meta.url), "utf8");
    for (const task of Object.keys(AUTO_TASKS)) expect(app + fit, task).toContain(`"${task}"`);
  });

  it("자동 버전은 commitBig에서만 만든다", () => {
    expect(app.match(/keepAuto\(/g)).toHaveLength(1);
    expect(body("commitBig")).toContain("keepAuto(");
  });

  it("설정은 끈 적이 있을 때만 끔이다", () => {
    expect([null, "1", "x", "0"].map(parseAutoVersion)).toEqual([true, true, true, false]);
  });
});
