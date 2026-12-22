import { readFileSync } from "node:fs";
import { searchCommands } from "@mmlce/ui/commandSearch";
import { describe, expect, it } from "vitest";
import { menuCommands, otherNames } from "../src/lib/commandFind";
import { commandFor, PRESET_BINDINGS, resolve, DEFAULT_SETTINGS } from "../src/lib/keymap";
import type { MenuItem } from "../src/lib/menuLayout";

const noop = () => {};

describe("명령 찾기 목록 (실험실 commandFind)", () => {
  it("화면 글에서 다른 언어 이름을 되찾는다", () => {
    const names = otherNames("파일", "ko");
    expect(names).toContain("File");
    expect(names).toContain("ファイル");
    // 말줄임표가 붙은 메뉴 이름도
    expect(otherNames("설정…", "ko")).toContain("Settings");
    // 숫자를 끼운 글처럼 되찾지 못하면 빈 목록
    expect(otherNames("125%", "ko")).toEqual([]);
  });

  it("이름을 바꾼 입력 판은 옛 이름(키판·숫자판·음표 입력판·창·판)으로도 찾힌다", () => {
    // 새 이름 글 쪽 (트랙·악보 더하기 PR에서 이름이 바뀌어 옛 글 "타브 숫자판"은 이제 화면에 없다)
    expect(otherNames("MML 음 입력기", "ko")).toEqual(expect.arrayContaining(["MML 키판", "키판"]));
    expect(otherNames("타브 숫자 입력기", "ko")).toContain("숫자판");
    expect(otherNames("음표 입력기", "ko")).toContain("음표 입력판");
    expect(otherNames("입력기", "ko")).toContain("창·판");
    const list = menuCommands([{ label: "보기", items: [{ label: "입력기", items: [{ label: "MML 음 입력기", run: noop }] }] }], { locale: "ko" });
    expect(searchCommands(list, "키판").map((e) => e.label)).toEqual(["MML 음 입력기"]);
    expect(searchCommands(list, "창·판").map((e) => e.label)).toEqual(["MML 음 입력기"]);
  });

  it("메뉴를 메뉴 차례대로 펼치고, 하위 메뉴 이름을 자리로 붙인다. 줄 긋기는 뺀다", () => {
    const run = noop;
    const items: MenuItem[] = [
      { label: "열기…", hint: "Ctrl+O", run },
      { separator: true },
      { label: "다른 형식으로 저장", items: [{ label: "MIDI로 저장…", run }, { separator: true }, { label: "WAV로 저장…", disabled: true, run }] },
      { label: "막힌 묶음", disabled: true, items: [{ label: "안쪽", run }] },
    ];
    const list = menuCommands([{ label: "파일", items }, { label: "", items: [{ label: "설정…", checked: true, run }] }], { locale: "ko", reason: "열린 곡이 없음" });
    expect(list.map((e) => [e.label, e.path.join(">"), !!e.disabled])).toEqual([
      ["열기…", "파일", false],
      ["MIDI로 저장…", "파일>다른 형식으로 저장", false],
      ["WAV로 저장…", "파일>다른 형식으로 저장", true],
      ["안쪽", "파일>막힌 묶음", true],
      ["설정…", "", false],
    ]);
    expect(list[0]!.hint).toBe("Ctrl+O");
    expect(list[0]!.reason).toBeUndefined();
    expect(list[2]!.reason).toBe("열린 곡이 없음");
    expect(list[4]!.checked).toBe(true);
    expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
  });

  it("영어·일본어 메뉴 이름으로 한국어 화면의 명령을 찾는다 (실행 함수는 메뉴 것 그대로)", () => {
    const run = () => {};
    const list = menuCommands([{ label: "파일", items: [{ label: "설정…", run }] }], { locale: "ko" });
    expect(searchCommands(list, "settings").map((e) => e.label)).toEqual(["설정…"]);
    expect(searchCommands(list, "file").map((e) => e.label)).toEqual(["설정…"]);
    expect(searchCommands(list, "ㅅㅈ")[0]!.run).toBe(run);
  });
});

describe("명령 찾기 단축키", () => {
  it("두 키 설정 모두 Ctrl+K(맥 Cmd+K)이고, 다른 명령과 겹치지 않는다", () => {
    for (const preset of ["mmlce", "mabiicco"] as const) {
      expect(PRESET_BINDINGS[preset]["view.commandFind"]).toEqual(["Ctrl+K"]);
      expect(commandFor(resolve({ ...DEFAULT_SETTINGS, preset }), "Ctrl+K")).toBe("view.commandFind");
    }
  });

  it("App: 명령 찾기는 1.1.0에 정식 (실험실과 상관없이 Ctrl+K·단추·? 메뉴)", () => {
    const app = readFileSync(new URL("../src/App.svelte", import.meta.url), "utf8");
    expect(app).toMatch(/case "view\.commandFind":\s*commandFindOpen = true;/);
    expect(app).not.toContain("{#if labs.on}{@render commandFindButton()}{/if}");
    expect(app).toContain('{ label: t("ui.commandFind") + "…", hint: keyOf("view.commandFind"), run: openCommandFind }');
  });
});
