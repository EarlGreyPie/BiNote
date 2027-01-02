import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/lib/keymap";
import { isViewMode, repitchTakesMidi, staffRuleKnown, STAFF_BLOCKED, toggledTabView, viewAllows, viewTakesNoteInput, viewTakesRecording } from "../src/lib/viewRules";

describe("보기별 명령 규칙", () => {
  it("모든 명령이 오선보 규칙 표에 있다 (새 명령을 더하면 막을지 정해야 한다)", () => {
    expect(COMMANDS.filter((c) => !staffRuleKnown(c))).toEqual([]);
  });
  it("피아노롤·타브는 모든 명령을 받는다", () => {
    for (const c of COMMANDS) {
      expect(viewAllows("roll", c)).toBe(true);
      expect(viewAllows("tab", c)).toBe(true);
    }
  });
  it("오선보에서 막는 명령은 없고, 건반 녹음은 실험실을 켰을 때만 받는다 (1.1.5)", () => {
    expect([...STAFF_BLOCKED]).toEqual([]);
    for (const c of ["record.toggle", "record.again", "record.takePrev", "record.takeNext", "record.takeBase", "record.takesDone", "play.loopBars"] as const) expect(viewAllows("staff", c)).toBe(true);
    expect(viewTakesRecording("staff", false)).toBe(false);
    expect(viewTakesRecording("staff", true)).toBe(true);
    for (const v of ["roll", "tab"] as const) expect(viewTakesRecording(v, false)).toBe(true);
  });
  it("오선보에서도 이 악보·보이는 트랙 모두 고르기와 길이 도구를 받는다 (1.1.0-beta.13)", () => {
    for (const c of ["edit.selectScore", "edit.selectShown", "edit.legato", "edit.lengthSet", "edit.tripletToggle"] as const) expect(viewAllows("staff", c)).toBe(true);
  });
  it("오선보 여러 트랙 고르기(5단계)를 연다", () => {
    expect(viewAllows("staff", "edit.selectTracks")).toBe(true);
    expect(STAFF_BLOCKED.has("edit.selectTracks")).toBe(false);
  });
  it("오선보 길이·자리 편집(3-가)에서 여는 명령 10개", () => {
    for (const c of ["edit.lengthDouble", "edit.lengthHalf", "edit.dotToggle", "note.split", "note.glue", "edit.paste", "edit.pasteInPlace", "edit.duplicate", "edit.selectBefore", "edit.selectAfter"] as const) {
      expect(viewAllows("staff", c)).toBe(true);
      expect(STAFF_BLOCKED.has(c)).toBe(false);
    }
  });
  it("오선보 고르기(1단계)에서 여는 명령 9개", () => {
    for (const c of ["edit.selectAll", "edit.copy", "edit.cut", "note.delete", "note.octaveUp", "note.octaveDown", "note.volumeUp", "note.volumeDown", "note.tie"] as const) {
      expect(viewAllows("staff", c)).toBe(true);
      expect(STAFF_BLOCKED.has(c)).toBe(false);
    }
  });
  it("오선보에서도 실행 취소·재생·이동·저장·곡 단위 명령은 된다", () => {
    for (const c of ["edit.undo", "edit.redo", "play.toggle", "play.nextBar", "file.saveProject", "event.tempo", "edit.transpose", "track.next", "view.tab", "grid.16"] as const) {
      expect(viewAllows("staff", c)).toBe(true);
    }
  });
  it("높이만 다시 넣기: 오선보에서 켤 수 있고, 켜져 있을 때만 MIDI 건반이 높이 바꾸기로 간다", () => {
    expect(viewAllows("staff", "staff.repitch")).toBe(true);
    expect(repitchTakesMidi("staff", true)).toBe(true);
    expect(repitchTakesMidi("staff", false)).toBe(false);
    expect(repitchTakesMidi("roll", true)).toBe(false);
  });
  it("오선보는 음 넣기(3-나)가 켜져 있을 때만 MIDI 건반 음 입력을 받는다", () => {
    expect(viewTakesNoteInput("staff", false)).toBe(false);
    expect(viewTakesNoteInput("staff", true)).toBe(true);
    expect(viewTakesNoteInput("roll", false)).toBe(true);
    expect(viewTakesNoteInput("tab", false)).toBe(true);
    expect(viewAllows("staff", "staff.input")).toBe(true);
  });
  it("Alt+T: 타브 ↔ 피아노롤, 오선보에서는 타브로", () => {
    expect(toggledTabView("roll")).toBe("tab");
    expect(toggledTabView("tab")).toBe("roll");
    expect(toggledTabView("staff")).toBe("tab");
  });
  it("보기 이름 검사", () => {
    expect(isViewMode("staff")).toBe(true);
    expect(isViewMode("score")).toBe(false);
  });
});
