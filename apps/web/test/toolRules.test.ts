import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MENU_SLOTS } from "../src/lib/menuLayout";
import { PICKED_COMMANDS } from "../src/lib/selectScope";
import { NOT_PICKED_SLOTS, TOOL_RULES } from "../src/lib/toolRules";

describe("도구 표", () => {
  it("편집·곡·실험실 메뉴 자리는 모두 표나 '고른 음에 하지 않음' 목록 가운데 한 곳에 있다", () => {
    for (const slot of MENU_SLOTS.filter((s) => /^(edit|song|lab)\./.test(s))) {
      expect([slot, slot in TOOL_RULES, NOT_PICKED_SLOTS.has(slot)]).toEqual([slot, !NOT_PICKED_SLOTS.has(slot), !(slot in TOOL_RULES)]);
    }
  });
  it("고른 음 전부에 하는 단축키 명령은 표에서도 여러 트랙을 받는다", () => {
    // 메뉴 자리 이름이 단축키 명령과 다른 것. 반음·격자 옮기기는 메뉴에 없는 키다
    const slotOf: Record<string, string> = { "edit.transpose": "song.transpose", "edit.volume": "song.volume", "edit.keyFit": "song.keyFit", ...Object.fromEntries(["nameNext", "namePrev", "nameAuto", "ottavaUp", "ottavaDown", "ottavaOff"].map((id) => [`note.${id}`, `lab.${id}`])) };
    const keyOnly = new Set(["note.pitchUp", "note.pitchDown", "note.nudgeLeft", "note.nudgeRight"]);
    for (const [command, kind] of Object.entries(PICKED_COMMANDS)) {
      const slot = slotOf[command] ?? command.replace(/^note\./, "edit.");
      if (kind === "all" && !keyOnly.has(command)) expect([slot, (TOOL_RULES as Record<string, { across: string }>)[slot]?.across]).toEqual([slot, "each"]);
      if (kind === "not") expect([slot, slot in TOOL_RULES]).toEqual([slot, false]);
    }
  });
});

describe("도구는 고른 음을 picked.ts로만 받는다", () => {
  // 보기의 고른 음은 롤·오선보에서 지금 트랙만이라, 도구가 직접 읽으면 여러 트랙 고르기가 조용히 줄어든다
  const app = readFileSync(new URL("../src/App.svelte", import.meta.url), "utf8");
  const lines = app.split("\n").map((l) => l.trim()).filter((l) => !l.startsWith("//") && !l.startsWith("*") && !l.startsWith("/*"));
  it("selectedNotes는 pickedNow에 넘기는 곳과 화면에 그릴 음에만 쓴다", () => {
    expect(lines.filter((l) => /\bselectedNotes\b/.test(l))).toEqual([
      "const selectedNotes = $derived(editor?.selection() ?? []);",
      "const selectedIds = $derived(new Set(selectedNotes.map((n) => n.id)));",
      "selection: selectedNotes,",
    ]);
  });
  it("보기의 selection()·wideSelection()을 읽는 곳은 정해 둔 곳뿐이다", () => {
    const allowed = [
      // 고른 음 읽기 자체
      "const selectedNotes = $derived(editor?.selection() ?? []);",
      "wide: across?.selectingTracks() ? across.wideSelection() : [],",
      "const hasSelection = () => (editor?.selection().length ?? 0) > 0 || (wideEditor()?.wideSelection().length ?? 0) > 0;",
      // 화음↔트랙 정리는 지금 트랙 하나를 다루는 창이다 (고른 음을 다른 트랙으로 옮기기)
      'const picked = viewMode === "roll" ? (roll?.selection().length ?? 0) : 0;',
      "const ids = new Set((roll?.selection() ?? []).map((n) => n.id));",
      // 고르기를 넓히고 옮기는 명령 (고른 음을 바꾸지 않는다)
      "const span = loop ?? spanOf(across.selection());",
      "const at = editCursor() ?? beside.selection()[0]?.start;",
      "const nowPicked = pickedKey(roll.selection().map((n) => n.id));",
      "const picked = editor.selection().filter((n) => track.notes.some((x) => x.id === n.id));",
      // 높이만 다시 넣기: 지금 트랙에서 시작할 음 하나와, 방금 바꾼 음(스스로 선택해 둔 것)의 반음 고침
      "const from = repitchHere.start(first ?? editor?.selection().find((n) => track.notes.some((x) => x.id === n.id)));",
      "const picked = editor?.selection() ?? [];",
    ];
    expect(lines.filter((l) => /\b(selection|wideSelection)\(\)/.test(l)).filter((l) => !allowed.includes(l))).toEqual([]);
  });
});
