import { describe, expect, it } from "vitest";
import { check, corePart, next, partOf, startPart, visibleSteps } from "../src/lib/guide/engine";
import { boundIn, keyParams } from "../src/lib/guide/keys";
import { BASICS_COMMANDS, BASICS_TOPIC } from "../src/lib/guide/topics/basics";
import { BASICS_TOUCH_TOPIC } from "../src/lib/guide/topics/basicsTouch";
import { COMMANDS, PRESETS, PRESET_BINDINGS } from "../src/lib/keymap";
import type { GuideFacts } from "../src/lib/guide/types";
import type { ViewMode } from "../src/lib/viewRules";

/**
 * 기본 기능 써 보기 (설계_단축키_튜토리얼 3-4장): 키가 없는 명령의 걸음은 숨고, 끝은 키로 실행했는지로 본다.
 * 세 기본 제공 키 설정 × 세 보기에서 조각마다 걸음이 2개 이상 남아야 한다
 */

const VIEWS: readonly ViewMode[] = ["roll", "tab", "staff"];

function facts(view: ViewMode, preset: (typeof PRESETS)[number], patch: Partial<GuideFacts["ui"]> = {}, song: Partial<GuideFacts["song"]> = {}): GuideFacts {
  return {
    env: { webMidi: true, online: true, keyboard: true, width: "wide", beta: true },
    labsOn: true,
    labs: ["examples"],
    song: { open: true, practice: undefined, example: "odeToJoy", techniques: {}, tracks: 2, scores: 1, notes: 20, pitchSum: 1200, lengthSum: "5/1", volSum: 160, checks: 0, chordLimit: 3, over: 0, ...song },
    midi: { connected: false, devices: 0, presses: 0, pedalSeen: false, pedalCycles: 0 },
    record: { open: false, mode: "overdub", overflow: "middle", pedal: "trim", takes: 0, last: undefined },
    sound: { pack: false, basic: true, basicGetting: false },
    ui: {
      open: [],
      commands: {},
      finder: { open: false, query: 0, runs: 0 },
      view,
      keys: {},
      picked: 0,
      preset,
      bound: boundIn(BASICS_COMMANDS, PRESET_BINDINGS[preset], view),
      newLength: "grid",
      pen: false,
      ...patch,
    },
  };
}

describe("기본 기능 써 보기", () => {
  it("세 키 설정 × 세 보기: 조각마다 걸음이 2개 이상 남는다", () => {
    for (const preset of PRESETS)
      for (const view of VIEWS)
        for (const part of BASICS_TOPIC.parts) expect(visibleSteps(part, facts(view, preset)).length, `${preset} ${view} ${part.id}`).toBeGreaterThanOrEqual(2);
  });

  it("v2면 첫 걸음(키 설정 안내)이 없고, 다른 키 설정이면 있다", () => {
    const core = corePart(BASICS_TOPIC);
    expect(visibleSteps(core, facts("roll", "binote2"))[0]!.id).toBe("play");
    expect(visibleSteps(core, facts("roll", "mmlce"))[0]!.id).toBe("keys");
  });

  it("v2에서는 피아노롤 기본 조각의 걸음이 모두 있다 (BiNote 기본은 자리 옮기기 키가 없어 그 걸음이 빠진다)", () => {
    const core = corePart(BASICS_TOPIC);
    expect(visibleSteps(core, facts("roll", "binote2")).map((s) => s.id)).toEqual(["play", "place", "enter", "length", "pitch", "undo", "end"]);
    expect(visibleSteps(core, facts("roll", "mmlce")).map((s) => s.id)).not.toContain("place");
  });

  it("피아노롤 기본 조각을 키만으로 끝까지", () => {
    const core = corePart(BASICS_TOPIC);
    let f = facts("roll", "binote2");
    let p = startPart("basics", core, f);
    const press = (id: string, n = 1) => {
      f = { ...f, ui: { ...f.ui, keys: { ...f.ui.keys, [id]: (f.ui.keys[id] ?? 0) + n } } };
      p = check(core, p, f);
    };
    const step = (id: string) => {
      expect(p.step).toBe(id);
      expect(p.done).toContain(id);
      p = next(core, p, f);
    };
    press("play.toggle");
    step("play");
    press("place.right");
    step("place");
    f = { ...f, song: { ...f.song, notes: f.song.notes + 1 } };
    p = check(core, p, f);
    step("enter");
    press("edit.lengthHalf");
    step("length");
    press("note.pitchUp");
    step("pitch");
    press("edit.undo");
    step("undo");
    expect(p.step).toBe("end");
    p = next(core, p, f);
    expect(p.finished).toBe(true);
    expect(p.skipped).toEqual([]);
  });

  it("메뉴로 실행한 것은 키 걸음을 끝내지 않는다 (ui.commands만 늘면 그대로)", () => {
    const core = corePart(BASICS_TOPIC);
    let f = facts("roll", "binote2");
    let p = startPart("basics", core, f);
    f = { ...f, ui: { ...f.ui, commands: { "play.toggle": 1 } } };
    p = check(core, p, f);
    expect(p.done).not.toContain("play");
  });

  it("타브는 프렛을 다시 쳐도(음 수 그대로, 높이가 바뀜) 음 넣기가 끝난다", () => {
    const core = corePart(BASICS_TOPIC);
    let f = facts("tab", "binote2");
    let p = startPart("basics", core, f);
    while (p.step !== "enter") p = next(core, p, f);
    f = { ...f, song: { ...f.song, pitchSum: f.song.pitchSum + 2 } };
    p = check(core, p, f);
    expect(p.done).toContain("enter");
  });

  it("한꺼번에 고르기: 롤은 모두 고르기 두 번, 타브는 한 번", () => {
    const part = partOf(BASICS_TOPIC, "select")!;
    for (const [view, times] of [["roll", 2], ["tab", 1], ["staff", 1]] as const) {
      let f = facts(view, "binote2");
      let p = startPart("basics", part, f);
      p = next(part, p, f);
      expect(p.step).toBe("all");
      f = { ...f, ui: { ...f.ui, keys: { "edit.selectAll": times - 1 } } };
      p = check(part, p, f);
      if (times > 1) expect(p.done, view).not.toContain("all");
      f = { ...f, ui: { ...f.ui, keys: { "edit.selectAll": times } } };
      p = check(part, p, f);
      expect(p.done, view).toContain("all");
    }
  });

  it("고르기 풀기: 고른 음이 없으면 알리고, 고른 뒤 풀면 끝", () => {
    const part = partOf(BASICS_TOPIC, "select")!;
    let f = facts("roll", "binote2");
    let p = startPart("basics", part, f);
    while (p.step !== "clear") p = next(part, p, f);
    p = check(part, p, f);
    expect(p.done).not.toContain("clear");
    f = { ...f, ui: { ...f.ui, picked: 5 } };
    p = check(part, p, f);
    f = { ...f, ui: { ...f.ui, picked: 0 } };
    p = check(part, p, f);
    expect(p.done).toContain("clear");
  });

  it("키 자리표: 지금 키 설정과 보기의 키, 맥은 ⌘, 키가 없으면 대신 글", () => {
    const v2 = keyParams(COMMANDS, PRESET_BINDINGS.binote2, "roll", false, (c) => `[${c}]`);
    expect(v2.edit_selectAll).toBe("Ctrl+A");
    expect(v2.place_left).toBe("←");
    expect(v2.note_pitchUp).toBe("↑");
    expect(keyParams(COMMANDS, PRESET_BINDINGS.binote2, "tab", false, (c) => c).note_tie).toBe("L");
    expect(keyParams(COMMANDS, PRESET_BINDINGS.binote2, "staff", false, (c) => c).staffIn_extend).toBe("=");
    expect(keyParams(COMMANDS, PRESET_BINDINGS.binote2, "roll", true, (c) => c).edit_selectAll).toBe("⌘A");
    expect(keyParams(COMMANDS, PRESET_BINDINGS.mmlce, "roll", false, (c) => `[${c}]`).place_left).toBe("[place.left]");
  });
});

describe("기본 기능 써 보기 (터치)", () => {
  it("키보드용과 다른 주제, 조각마다 세 보기에서 걸음 2개 이상, 곡 돌아다니기는 없음", () => {
    expect(BASICS_TOUCH_TOPIC.id).not.toBe(BASICS_TOPIC.id);
    expect(BASICS_TOUCH_TOPIC.parts.map((p) => p.id)).toEqual(["basic", "select", "edit"]);
    for (const view of VIEWS) for (const part of BASICS_TOUCH_TOPIC.parts) expect(visibleSteps(part, facts(view, "mmlce")).length, `${view} ${part.id}`).toBeGreaterThanOrEqual(2);
  });

  it("피아노롤 기본 조각: 단추·손가락으로 한 일(ui.commands, 곡·화면 상태)로 넘어간다", () => {
    const core = corePart(BASICS_TOUCH_TOPIC);
    let f = facts("roll", "mmlce");
    let p = startPart("basicsTouch", core, f);
    expect(p.step).toBe("look");
    p = next(core, p, f);
    f = { ...f, ui: { ...f.ui, commands: { "play.start": 1 } } };
    p = check(core, p, f);
    expect(p.done).toContain("play");
    p = next(core, p, f);
    f = { ...f, song: { ...f.song, notes: 21 } };
    p = check(core, p, f);
    expect(p.done).toContain("enter");
    p = next(core, p, f);
    f = { ...f, ui: { ...f.ui, newLength: "8" } };
    p = check(core, p, f);
    expect(p.done).toContain("length");
    p = next(core, p, f);
    f = { ...f, ui: { ...f.ui, picked: 1 } };
    p = check(core, p, f);
    expect(p.done).toContain("pick");
    p = next(core, p, f);
    f = { ...f, ui: { ...f.ui, commands: { ...f.ui.commands, "edit.undo": 1 } } };
    p = check(core, p, f);
    expect(p.done).toContain("undo");
    p = next(core, p, f);
    expect(p.step).toBe("end");
  });

  it("끌어 늘이기만 해도(새 음 길이는 그대로) 길이 걸음이 끝난다", () => {
    const core = corePart(BASICS_TOUCH_TOPIC);
    let f = facts("roll", "mmlce");
    let p = startPart("basicsTouch", core, f);
    while (p.step !== "length") p = next(core, p, f);
    f = { ...f, song: { ...f.song, lengthSum: "21/4" } };
    p = check(core, p, f);
    expect(p.done).toContain("length");
  });

  it("상자 고르기 걸음은 피아노롤에만", () => {
    const part = partOf(BASICS_TOUCH_TOPIC, "select")!;
    expect(visibleSteps(part, facts("roll", "mmlce")).map((s) => s.id)).toContain("box");
    expect(visibleSteps(part, facts("tab", "mmlce")).map((s) => s.id)).not.toContain("box");
  });
});

