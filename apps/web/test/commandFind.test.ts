import { readFileSync } from "node:fs";
import { LOCALES, messageKeys, translate, type MessageKey } from "@mmlce/i18n";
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

  it("1.1.5-beta.10에서 바꾼 이름은 이전 이름으로도 찾힌다", () => {
    const renamed: [MessageKey, string][] = [
      ["ui.addTrackMenu", "트랙 더하기"],
      ["ui.addScoreMenu", "악보 더하기"],
      ["ui.labTranscribe", "음원에서 받아 적기"],
      ["ui.transcribeLoop", "반복 구간만 받아 적기"],
      ["ui.menuBulk", "한꺼번에 바꾸기"],
      ["ui.tempoChange", "템포 한꺼번에 바꾸기"],
      ["ui.deleteBar", "마디 빼기"],
      ["ui.recoverMenu", "지난 작업 되살리기"],
      ["ui.labChordRow", "화음 이름 줄"],
      ["ui.listenMix", "재생 볼륨"],
      ["cmd.track.volumeUp", "선택한 트랙 볼륨(v) 올리기"],
      ["ui.transpose", "음정 변환"],
      ["ui.keyMode", "조성 변환"],
      ["ui.fitTrim", "글자 수 조정하기"],
      ["ui.midiKeysConnect", "MIDI 키보드 연결"],
      ["ui.muteAllTracks", "모든 트랙 끄기"],
    ];
    for (const [key, old] of renamed) {
      const now = translate("ko", key);
      expect(now, key).not.toContain(old);
      expect(otherNames(now, "ko"), key).toContain(old);
    }
  });

  it("선택한 음 격자에 맞추기는 스윙과 셔플, 길이로도 찾힌다", () => {
    const list = menuCommands([{ label: "편집", items: [{ label: translate("ko", "ui.snapNotes") + "…", run: noop }] }], { locale: "ko" });
    for (const word of ["스윙", "swing", "셔플", "shuffle", "6-12", "12-24", "スウィング", "搖擺", "摇摆"]) expect(searchCommands(list, word), word).toHaveLength(1);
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

  it("선택한 트랙 강조는 옛 이름(다른 트랙 진하기)으로도 찾힌다", () => {
    expect(otherNames("선택한 트랙 강조", "ko")).toContain("다른 트랙 진하기");
    expect(otherNames("選択中のトラックの強調", "ja")).toContain("他のトラックの濃さ");
    expect(otherNames("Selected track emphasis (all views)", "en")).toContain("Other tracks");
  });

  it("게임은 정식 이름으로만 부르고, 옛 이름(PC 마비노기)으로도 찾힌다", () => {
    expect(otherNames("마비노기 (실험)", "ko")).toEqual(expect.arrayContaining(["PC 마비노기", "마비노기 PC"]));
    expect(otherNames("Mabinogi, no vocal part (experimental)", "en")).toContain("Mabinogi PC");
    for (const l of LOCALES)
      for (const key of messageKeys()) expect(translate(l, key), `${l} ${key}`).not.toMatch(/PC 마비노기|마비노기 PC|PC 게임|Mabinogi PC|PC (Mabinogi|game)|PC版マビノギ|PC ?ゲーム|PC 版?[瑪玛]奇|洛奇/);
  });

  it("표준 용어로 바꾼 이름은 옛 낱말(고르기·고른·음량)로도 찾힌다", () => {
    expect(otherNames("모두 선택", "ko")).toContain("모두 고르기");
    expect(otherNames("선택한 음 지우기", "ko")).toContain("고른 음 지우기");
    expect(otherNames("전체 볼륨", "ko")).toContain("전체 음량");
    const list = menuCommands([{ label: "편집", items: [{ label: "선택", items: [{ label: "조건으로 음 선택…", run: noop }] }, { label: "이조…", run: noop }] }], { locale: "ko" });
    expect(searchCommands(list, "음 고르기").map((e) => e.label)).toEqual(["조건으로 음 선택…"]);
  });

  it("흔히 쓰는 비슷한 말로도 찾힌다 (어느 화면 언어에서나)", () => {
    const cases: [string, MessageKey[]][] = [
      ["조옮김", ["ui.transpose", "ui.keyMode"]],
      ["이조", ["ui.transpose", "ui.keyMode"]],
      ["전조", ["ui.transpose", "ui.keyMode"]],
      ["키 변경", ["ui.transpose", "ui.keyMode"]],
      ["트랙 추가", ["ui.addTrackMenu"]],
      ["최적화", ["ui.menuFitChars", "ui.compact"]],
      ["글자 줄이기", ["ui.menuFitChars", "ui.compact"]],
      ["퀀타이즈", ["ui.snapNotes"]],
      ["화음 줄이기", ["ui.merge"]],
      ["채보", ["ui.labTranscribe"]],
      ["음 씹힘", ["ui.fastRunFix"]],
      ["음씹힘", ["ui.fastRunFix"]],
      ["템포 변경", ["ui.tempoChange"]],
      ["레가토", ["ui.labLegato"]],
      ["legato", ["ui.labLegato"]],
      ["レガート", ["ui.labLegato"]],
      ["끊김", ["ui.labLegato"]],
      ["잇기", ["ui.labLegato"]],
      ["스타카토", ["ui.labLegato", "ui.labGate"]],
      ["staccato", ["ui.labLegato", "ui.labGate"]],
    ];
    const keys = [...new Set(cases.flatMap(([, k]) => k))];
    for (const locale of LOCALES) {
      const list = menuCommands([{ label: "", items: keys.map((k) => ({ label: `${translate(locale, k)}…`, run: noop })) }], { locale });
      for (const [query, want] of cases) {
        expect(searchCommands(list, query).map((e) => e.label).sort(), `${locale} ${query}`).toEqual(want.map((k) => `${translate(locale, k)}…`).sort());
      }
    }
  });

  it("되돌리기·삭제·미디 가져오기·게임·복사로 찾는다. 되돌리기는 실행 취소가 설정 되돌리기보다 위", () => {
    const keys: MessageKey[] = ["ui.settingsReset", "ui.deleteNotes", "ui.removeTrack", "ui.openFile", "ui.outputMenu", "ui.undo"];
    const cases: [string, MessageKey[]][] = [
      ["되돌리기", ["ui.undo"]],
      ["revert", ["ui.undo"]],
      ["取り消し", ["ui.undo"]],
      ["撤銷", ["ui.undo"]],
      ["回退", ["ui.undo"]],
      ["삭제", ["ui.deleteNotes", "ui.removeTrack"]],
      ["delete", ["ui.deleteNotes", "ui.removeTrack"]],
      ["削除", ["ui.deleteNotes", "ui.removeTrack"]],
      ["刪除", ["ui.deleteNotes", "ui.removeTrack"]],
      ["删除", ["ui.deleteNotes", "ui.removeTrack"]],
      ["트랙 삭제", ["ui.removeTrack"]],
      ["미디 가져오기", ["ui.openFile"]],
      ["import midi", ["ui.openFile"]],
      ["MIDIを読み込む", ["ui.openFile"]],
      ["匯入MIDI", ["ui.openFile"]],
      ["导入MIDI", ["ui.openFile"]],
      ["게임", ["ui.outputMenu"]],
      ["복사", ["ui.outputMenu"]],
      ["game", ["ui.outputMenu"]],
      ["ゲーム", ["ui.outputMenu"]],
      ["遊戲", ["ui.outputMenu"]],
      ["游戏", ["ui.outputMenu"]],
    ];
    for (const locale of LOCALES) {
      const list = menuCommands([{ label: "", items: keys.map((k) => ({ label: translate(locale, k), run: noop })) }], { locale });
      for (const [query, want] of cases) {
        const found = searchCommands(list, query).map((e) => e.label);
        expect(found.slice(0, want.length).sort(), `${locale} ${query}`).toEqual(want.map((k) => translate(locale, k)).sort());
      }
    }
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
