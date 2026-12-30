import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES, rawMessage, type MessageKey } from "@mmlce/i18n";
import { back, check, corePart, currentStep, goTo, brokenNeed, moreParts, next, progressKey, startPart, stepNumber, topicStatus, visibleSteps } from "../src/lib/guide/engine";
import { GUIDE_ACTIONS } from "../src/lib/guide/actions";
import { BASICS_TOPICS, EXAMPLE_TOPICS, GUIDE_TOPICS as FEATURE_TOPICS, guideTopic } from "../src/lib/guide/topics/index";
import { KEY_ALIASES, keyParams, placeholdersIn } from "../src/lib/guide/keys";
import { COMMANDS, PRESET_BINDINGS } from "../src/lib/keymap";
import { EXAMPLES } from "../src/lib/examples";
import { guideTargets } from "../src/lib/guide/find";
import { parseGuideState } from "../src/lib/guide/progress";
import { GROUP_LABELS, MENU_LAYOUT } from "../src/lib/menuLayout";
import type { GuideFacts, RecordSummary } from "../src/lib/guide/types";

/**
 * 기능 따라 하기 (설계_흐름_튜토리얼):
 * - 진행기: 차례, 갈래, 건너뛰기·다시 하기, "이미 되어 있습니다", 앞 조건
 * - 분량 규칙 (EarlGreyPie: 튜토리얼이 길면 다들 싫어함): 기본 조각 8걸음 이하, 더 해 보기 2-4걸음, 걸음 글은 한 문장 길이
 * - 이름표·동작·글 열쇠가 실제로 있다
 */

type Patch = {
  env?: Partial<GuideFacts["env"]>;
  labsOn?: boolean;
  song?: Partial<GuideFacts["song"]>;
  sound?: Partial<GuideFacts["sound"]>;
  midi?: Partial<GuideFacts["midi"]>;
  record?: Partial<GuideFacts["record"]>;
  ui?: Partial<Omit<GuideFacts["ui"], "finder">> & { finder?: Partial<GuideFacts["ui"]["finder"]> };
};
const BASE: GuideFacts = {
  env: { webMidi: true, online: true, keyboard: true, width: "wide", beta: true },
  labsOn: true,
  labs: ["examples"],
  song: { open: false, practice: undefined, example: undefined, techniques: {}, tracks: 0, scores: 0, notes: 0, pitchSum: 0, lengthSum: "0/1", volSum: 0, checks: 0, chordLimit: 3, over: 0 },
  midi: { connected: false, devices: 0, presses: 0, pedalSeen: false, pedalCycles: 0 },
  record: { open: false, mode: "overdub", overflow: "middle", pedal: "trim", takes: 0, last: undefined },
  sound: { pack: false, basic: false, basicGetting: false },
  ui: { open: [], commands: {}, finder: { open: false, query: 0, runs: 0 }, view: "roll", keys: {}, picked: 0, preset: "binote2", bound: [], newLength: "grid", pen: false },
};
function facts(p: Patch = {}, from: GuideFacts = BASE): GuideFacts {
  return {
    env: { ...from.env, ...p.env },
    labsOn: p.labsOn ?? from.labsOn,
    labs: from.labs,
    song: { ...from.song, ...p.song },
    sound: { ...from.sound, ...p.sound },
    midi: { ...from.midi, ...p.midi },
    record: { ...from.record, ...p.record },
    ui: { ...from.ui, ...p.ui, finder: { ...from.ui.finder, ...p.ui?.finder } },
  };
}

/** 기능 주제와 예제 곡 주제 모두 (규칙 검사는 함께 받는다) */
const GUIDE_TOPICS = [...FEATURE_TOPICS, ...EXAMPLE_TOPICS, ...BASICS_TOPICS];
const sound = guideTopic("sound")!;
const finder = guideTopic("finder")!;

describe("진행기", () => {
  it("소리 준비를 처음부터 끝까지 따라간다", () => {
    const part = corePart(sound);
    let f = facts();
    let p = startPart("sound", part, f);
    expect(p.step).toBe("status");
    expect(stepNumber(part, p, f)).toEqual({ at: 1, of: 6 });
    p = next(part, p, f); // 읽기 걸음
    expect(p.step).toBe("get");
    expect(p.already).toBeUndefined();
    f = facts({ sound: { basic: true } });
    p = check(part, p, f);
    expect(p.done).toContain("get");
    p = next(part, p, f);
    expect(p.step).toBe("song");
    f = facts({ sound: { basic: true }, song: { open: true } });
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("play");
    expect(brokenNeed(currentStep(part, p, f), f)).toBeUndefined();
    // 횟수 조건은 들어설 때(base)와 견준다
    f = facts({ ui: { commands: { "play.start": 1 } } }, f);
    p = check(part, p, f);
    expect(p.done).toContain("play");
    p = next(part, next(part, p, f), f);
    expect(p.step).toBe("end");
    p = next(part, p, f);
    expect(p.finished).toBe(true);
    expect(p.skipped).toEqual([]);
    expect(topicStatus(sound, p, f)).toEqual({ kind: "done" });
  });

  it("이미 된 걸음은 들어서자마자 '이미 되어 있습니다'", () => {
    const part = corePart(sound);
    const f = facts({ sound: { pack: true } });
    const p = next(part, startPart("sound", part, f), f);
    expect(p.step).toBe("get");
    expect(p.already).toBe(true);
    expect(p.done).toContain("get");
  });

  it("횟수 조건은 들어설 때 이미 된 것으로 치지 않는다", () => {
    const part = corePart(sound);
    const f = facts({ sound: { basic: true }, song: { open: true }, ui: { commands: { "play.start": 3 } } });
    const p = goTo(part, startPart("sound", part, f), "play", f);
    expect(p.step).toBe("play");
    expect(p.already).toBeUndefined();
    expect(p.done).not.toContain("play");
  });

  it("오프라인이면 받기 대신 설정 갈래", () => {
    const part = corePart(sound);
    const off = facts({ env: { online: false } });
    expect(visibleSteps(part, off).map((s) => s.id)).toEqual(["status", "offline", "song", "play", "volume", "end"]);
    expect(visibleSteps(part, facts()).map((s) => s.id)).toEqual(["status", "get", "song", "play", "volume", "end"]);
  });

  it("건너뛰면 적어 두고, 뒤로 가도 한 일은 그대로", () => {
    const part = corePart(sound);
    const f = facts();
    let p = next(part, startPart("sound", part, f), f); // get
    p = next(part, p, f); // get 건너뜀
    expect(p.skipped).toEqual(["get"]);
    expect(p.step).toBe("song");
    p = back(part, p, f);
    expect(p.step).toBe("get");
    expect(p.skipped).toEqual(["get"]);
    // 이번에는 하면 건너뜀에서 빠진다
    const g = facts({ sound: { basic: true } });
    p = check(part, p, g);
    expect(p.done).toContain("get");
    p = next(part, p, g);
    expect(p.skipped).toEqual([]);
  });

  it("앞 조건이 깨지면 알리고, 그 걸음으로 돌아갈 수 있다", () => {
    const part = corePart(sound);
    const f = facts({ sound: { basic: true } });
    const p = goTo(part, startPart("sound", part, f), "play", f);
    const need = brokenNeed(currentStep(part, p, f), f);
    expect(need?.back).toBe("song");
    expect(goTo(part, p, need!.back!, f).step).toBe("song");
  });

  it("갈래가 도중에 사라지면 그 뒤 첫 걸음으로", () => {
    // 명령 찾기 주제: 글쇠판이 없는 기기의 단추 갈래(openTouch)를 하다가 글쇠판이 붙어 갈래가 닫히는 경우
    const part = corePart(finder);
    const touch = facts({ env: { keyboard: false } });
    let p = startPart("finder", part, touch);
    expect(p.step).toBe("openTouch");
    const keys = facts({ env: { keyboard: true }, ui: { finder: { open: true } } });
    p = check(part, p, keys);
    // 한 일 때문에 갈래가 닫혀도 떠날 때까지는 그 걸음에 남아 ✓를 보인다
    expect(p.step).toBe("openTouch");
    expect(p.done).toContain("openTouch");
    p = next(part, p, keys);
    // 닫힌 갈래 대신 열린 갈래(open)도 건너뛰고 그 뒤 첫 걸음으로 간다
    expect(p.step).toBe("type");
  });

  it("명령 찾기: 글쇠판 없는 기기는 단추 갈래, 실행은 횟수로 본다", () => {
    const part = corePart(finder);
    const touch = facts({ env: { keyboard: false } });
    expect(visibleSteps(part, touch).map((s) => s.id)).toEqual(["openTouch", "type", "run", "names", "end"]);
    const f = facts({ ui: { finder: { open: true, query: 2, runs: 4 } } });
    let p = goTo(part, startPart("finder", part, f), "run", f);
    expect(p.done).not.toContain("run");
    p = check(part, p, facts({ ui: { finder: { runs: 5 } } }, f));
    expect(p.done).toContain("run");
  });

  it("주제 상태: 안 해 봄 → 하는 중 n/m", () => {
    const f = facts();
    expect(topicStatus(sound, undefined, f)).toEqual({ kind: "new" });
    const p = next(corePart(sound), startPart("sound", corePart(sound), f), f);
    expect(topicStatus(sound, p, f)).toEqual({ kind: "doing", at: 2, of: 6 });
  });
});

describe("MIDI 건반 주제", () => {
  const midi = guideTopic("midi")!;
  const part = corePart(midi);
  const take = (f: GuideFacts, last: Partial<RecordSummary>) =>
    facts({ record: { takes: f.record.takes + 1, last: { notes: 1, chord: 1, dropped: 0, spilled: 0, pedaled: 0, mode: f.record.mode, ...last } } }, f);

  it("Web MIDI가 없으면 주제가 흐려지고 까닭이 붙는다", () => {
    expect(topicStatus(midi, undefined, facts({ env: { webMidi: false } }))).toEqual({ kind: "unavailable", why: "guide.midi.unsupported" });
    expect(topicStatus(midi, undefined, facts())).toEqual({ kind: "new" });
  });

  it("연결 → 누르기 → 실행 취소 → 녹음 줄 → 녹음 → 끝", () => {
    let f = facts({ song: { open: true } });
    let p = startPart("midi", part, f);
    expect(p.step).toBe("connect");
    expect(stepNumber(part, p, f)).toEqual({ at: 1, of: 7 });
    // 연결했는데 장치가 0대면 알린다
    f = facts({ midi: { connected: true } }, f);
    expect(brokenNeed(currentStep(part, check(part, p, f), f), f)?.text).toBe("guide.midi.noDevice");
    f = facts({ midi: { devices: 1 } }, f);
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("press");
    f = facts({ midi: { presses: 1 } }, f);
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("undo");
    f = facts({ ui: { commands: { "edit.undo": 1 } } }, f);
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("open");
    f = facts({ record: { open: true } }, f);
    p = next(part, check(part, p, f), f); // look
    p = next(part, p, f);
    expect(p.step).toBe("record");
    // 음이 없던 녹음은 아직
    f = take(f, { notes: 0 });
    p = check(part, p, f);
    expect(p.done).not.toContain("record");
    f = take(f, { notes: 5 });
    p = check(part, p, f);
    expect(p.done).toContain("record");
    p = next(part, next(part, p, f), f);
    expect(p.finished).toBe(true);
    expect(p.skipped).toEqual([]);
  });

  it("녹음 줄이 닫혀 있으면 녹음 걸음에서 알리고 그 걸음으로", () => {
    const f = facts({ midi: { connected: true, devices: 1 } });
    const p = goTo(part, startPart("midi", part, f), "record", f);
    const need = brokenNeed(currentStep(part, p, f), f);
    expect(need?.back).toBe("open");
  });

  it("더 해 보기: 화음 → 가운데 빼기 → 다음 악보로", () => {
    const chords = midi.parts.find((x) => x.id === "chords")!;
    let f = facts({ midi: { connected: true, devices: 1 }, record: { open: true } });
    let p = startPart("midi", chords, f);
    f = take(f, { chord: 2 });
    expect(check(chords, p, f).done).not.toContain("chord");
    f = take(f, { chord: 3 });
    p = next(chords, check(chords, p, f), f);
    expect(p.step).toBe("overflow");
    f = take(f, { chord: 7, dropped: 1 });
    p = next(chords, check(chords, p, f), f);
    expect(p.step).toBe("spill");
    f = take(f, { spilled: 1 });
    expect(check(chords, p, f).done).toContain("spill");
  });

  it("더 해 보기 조각의 앞 조건은 바로 고치는 동작", () => {
    const modes = midi.parts.find((x) => x.id === "modes")!;
    const f = facts();
    const need = brokenNeed(currentStep(modes, startPart("midi", modes, f), f), f);
    expect(need?.command).toBe("midi.connect");
  });

  it("바꿔 녹음은 그 방식으로 녹음했을 때만", () => {
    const modes = midi.parts.find((x) => x.id === "modes")!;
    let f = facts({ midi: { connected: true, devices: 1 }, record: { open: true } });
    let p = goTo(modes, startPart("midi", modes, f), "replace", f);
    f = take(f, { mode: "overdub" });
    expect(check(modes, p, f).done).not.toContain("replace");
    f = take(f, { mode: "replace" });
    p = check(modes, p, f);
    expect(p.done).toContain("replace");
  });

  it("페달: 신호를 받았으면 밟아 보기 걸음이 없다", () => {
    const pedal = midi.parts.find((x) => x.id === "pedal")!;
    expect(visibleSteps(pedal, facts()).map((s) => s.id)).toEqual(["try", "state", "record", "values"]);
    expect(visibleSteps(pedal, facts({ midi: { pedalSeen: true } })).map((s) => s.id)).toEqual(["state", "record", "values"]);
    let f = facts({ midi: { connected: true, devices: 1, pedalSeen: true }, record: { open: true } });
    let p = startPart("midi", pedal, f);
    f = facts({ midi: { pedalCycles: 1 } }, f);
    p = next(pedal, check(pedal, p, f), f);
    expect(p.step).toBe("record");
    f = take(f, { pedaled: 2 });
    expect(check(pedal, p, f).done).toContain("record");
  });
});

describe("게임에 넣기 · MIDI 파일 주제", () => {
  const game = guideTopic("game")!;
  const file = guideTopic("midiFile")!;

  it("게임에 넣기: 곡 → 트랙 → 악보 → 글자 → 내보내기 → 복사 → 붙여넣기 (알림이 없으면 검사 걸음 없음)", () => {
    const part = corePart(game);
    let f = facts();
    expect(visibleSteps(part, f).map((s) => s.id)).toEqual(["song", "track", "score", "chars", "export", "copy", "paste"]);
    expect(visibleSteps(part, facts({ song: { checks: 2 } })).map((s) => s.id)).toContain("check");
    let p = startPart("game", part, f);
    f = facts({ song: { open: true, tracks: 1, scores: 1 } });
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("track");
    f = facts({ song: { tracks: 2 } }, f);
    p = next(part, check(part, p, f), f);
    f = facts({ song: { scores: 2, tracks: 3 } }, f);
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("chars");
    p = next(part, p, f);
    expect(p.step).toBe("export");
    f = facts({ ui: { open: ["output"] } }, f);
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("copy");
    f = facts({ ui: { open: ["output"], commands: { "export.copy": 1 } } }, f);
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("paste");
    expect(next(part, p, f).finished).toBe(true);
    expect(p.skipped).toEqual([]);
  });

  it("게임에 넣기: 글자 수가 넘칠 때만 더 해 보기 조각이 있고, 넘침이 없어지면 끝", () => {
    expect(moreParts(game, facts()).map((x) => x.id)).toEqual([]);
    const over = facts({ song: { open: true, over: 1 } });
    const fit = moreParts(game, over)[0]!;
    expect(fit.id).toBe("fit");
    let p = startPart("game", fit, over);
    expect(p.step).toBe("fit");
    const fixed = facts({ song: { over: 0 } }, over);
    p = check(fit, p, fixed);
    expect(p.step).toBe("fit");
    expect(p.done).toContain("fit");
  });

  it("MIDI 파일: 창 열기 → 고르기 → 가져오기 → (넘치면 맞추기) → 내보내기 → 복사", () => {
    const part = corePart(file);
    let f = facts();
    expect(visibleSteps(part, f).map((s) => s.id)).toEqual(["open", "parts", "import", "export", "copy"]);
    expect(visibleSteps(part, facts({ song: { over: 1, checks: 1 } })).map((s) => s.id)).toEqual(["open", "parts", "import", "check", "fit", "export", "copy"]);
    let p = startPart("midiFile", part, f);
    f = facts({ ui: { open: ["midiImport"] } });
    p = next(part, check(part, p, f), f);
    expect(p.step).toBe("parts");
    p = next(part, p, f);
    // 가져오면 창이 닫힌다: 한 일이 확인된 뒤에는 "창이 닫혔습니다"를 알리지 않는다 (앱이 done이면 앞 조건을 숨김)
    f = facts({ song: { open: true }, ui: { open: [], commands: { "midi.import": 1 } } }, f);
    p = check(part, p, f);
    expect(p.done).toContain("import");
  });
});

describe("저장된 진행 읽기", () => {
  const f = facts();
  const ok = startPart("sound", corePart(sound), f);
  it("깨진 글·모양은 빈 상태", () => {
    for (const raw of [null, "", "{", "[]", "3", '"x"']) expect(parseGuideState(raw)).toEqual({ topics: {}, frame: true });
  });
  it("쓸 만한 주제만 남기고 active는 남은 주제일 때만", () => {
    const raw = JSON.stringify({
      active: "finder/basic",
      frame: false,
      topics: { [progressKey("sound", "basic")]: ok, "finder/basic": { topic: "finder", step: 3 }, "x/y": ok },
    });
    const s = parseGuideState(raw);
    expect(Object.keys(s.topics)).toEqual(["sound/basic"]);
    expect(s.active).toBeUndefined();
    expect(s.frame).toBe(false);
    expect(parseGuideState(JSON.stringify({ active: "sound/basic", topics: { "sound/basic": ok } })).active).toBe("sound/basic");
  });
  it("다시 연 페이지: 이 세션에서만 세는 수는 기준을 0으로, 곡에서 읽는 기준과 한 걸음은 그대로", () => {
    const midi = guideTopic("midi")!;
    // 앞 세션: 녹음 5번, 건반 40번, 명령 몇 번 한 뒤 "넘칠 때" 걸음에서 멈췄다
    const before = facts({
      song: { open: true, notes: 30, techniques: { tie: 2 } },
      midi: { connected: true, devices: 1, presses: 40, pedalSeen: true, pedalCycles: 3 },
      record: { open: true, takes: 5, last: { notes: 4, chord: 3, dropped: 0, spilled: 0, pedaled: 0, mode: "overdub" } },
      ui: { commands: { "track.add": 2 }, finder: { open: false, query: 0, runs: 4 } },
    });
    const chords = moreParts(midi, before).find((x) => x.id === "chords")!;
    let p = goTo(chords, startPart("midi", chords, before), "overflow", before);
    p = { ...p, done: ["chord"] };
    const loaded = parseGuideState(JSON.stringify({ active: progressKey("midi", "chords"), topics: { [progressKey("midi", "chords")]: p } })).topics[progressKey("midi", "chords")]!;
    expect(loaded.base.record).toMatchObject({ takes: 0, last: undefined });
    expect(loaded.base.midi).toMatchObject({ presses: 0, pedalSeen: false, pedalCycles: 0, connected: true });
    expect(loaded.base.ui.commands).toEqual({});
    expect(loaded.base.ui.finder.runs).toBe(0);
    expect(loaded.base.song).toEqual(before.song);
    expect(loaded.done).toEqual(["chord"]);
    expect(loaded.step).toBe("overflow");
    // 새 페이지의 첫 녹음(넘친 음 있음)이 바로 이 걸음을 끝낸다 (6번째를 기다리지 않는다)
    const now = facts({
      midi: { presses: 6, pedalSeen: false, pedalCycles: 0 },
      record: { takes: 1, last: { notes: 9, chord: 7, dropped: 2, spilled: 0, pedaled: 0, mode: "overdub" } },
      ui: { commands: {}, finder: { open: false, query: 0, runs: 0 } },
    }, before);
    expect(check(chords, loaded, now).done).toEqual(["chord", "overflow"]);
  });
});

/** 소스에 적힌 data-guide 이름표 (템플릿 {…}·${…}은 정규식으로) */
function sourceLabels(): RegExp[] {
  const out: RegExp[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith(".svelte")) {
        const text = readFileSync(p, "utf8");
        // 메뉴 단추 이름표는 guide="menu.file" 속성이나 guide: "menu.file" 값으로 건넨다
        for (const m of text.matchAll(/\bguide(?:=|: )"([^"]+)"/g)) out.push(new RegExp(`^${m[1]!.replace(/\./g, "\\.")}$`));
        for (const m of text.matchAll(/data-guide=(?:"([^"]+)"|\{guide \? `([^`]+)`)/g)) {
          const raw = m[1] ?? m[2]!.replace(/\$\{guide\}/g, "(?:finder)");
          const pattern = raw.replace(/\./g, "\\.").replace(/\\\.\{[^}]+\}/g, "\\.[\\w-]+").replace(/\{[^}]+\}/g, "[\\w-]+").replace(/\(\?:finder\)/g, "finder");
          out.push(new RegExp(`^${pattern}$`));
        }
      }
    }
  };
  walk(join(__dirname, "../src"));
  // 메뉴 항목은 자리표에서 저절로 "cmd:자리", 묶음은 "group:묶음" (menuLayout.ts buildMenu)
  const slots = new Set<string>();
  for (const rows of Object.values(MENU_LAYOUT))
    for (const row of rows) {
      if (typeof row === "string") slots.add(row);
      else for (const r of row.items) slots.add(r);
    }
  for (const slot of slots) if (slot !== "-") out.push(new RegExp(`^cmd:${slot.replace(/\./g, "\\.")}$`));
  for (const group of Object.keys(GROUP_LABELS)) out.push(new RegExp(`^group:${group.replace(/\./g, "\\.")}$`));
  walk(join(__dirname, "../../../packages/ui/src"));
  return out;
}

describe("주제 목록", () => {
  const steps = GUIDE_TOPICS.flatMap((t) => t.parts.flatMap((p) => p.steps.map((s) => ({ t, p, s }))));
  const keys = new Set<MessageKey>();
  for (const t of GUIDE_TOPICS) {
    keys.add(t.title).add(t.about);
    for (const p of t.parts) keys.add(p.title);
  }
  for (const { s } of steps) {
    keys.add(s.text);
    if (s.more) keys.add(s.more);
    for (const k of [...Object.values(s.textBy ?? {}), ...Object.values(s.moreBy ?? {})]) keys.add(k);
    if (s.actionLabel) keys.add(s.actionLabel);
    for (const n of s.needs ?? []) keys.add(n.text);
  }
  /** 걸음 글 (보기마다): 키 자리표를 바이노트 단축키 v2의 키 이름으로 바꾼 뒤 (설계_단축키_튜토리얼 4.4) */
  const shown = (key: MessageKey, view: "roll" | "tab" | "staff") => {
    const params = keyParams(COMMANDS, PRESET_BINDINGS.binote2, view, false, (c) => `"${c}"`);
    return rawMessage("ko", key)!.replace(/\{(\w+)\}/g, (whole, name: string) => params[name] ?? whole);
  };

  it("주제 id가 겹치지 않고, 주제마다 기본 조각이 꼭 하나", () => {
    expect(new Set(GUIDE_TOPICS.map((t) => t.id)).size).toBe(GUIDE_TOPICS.length);
    for (const t of GUIDE_TOPICS) {
      expect(t.parts.filter((p) => p.core).length, t.id).toBe(1);
      expect(new Set(t.parts.map((p) => p.id)).size, t.id).toBe(t.parts.length);
    }
  });

  it("분량: 기본 조각 8걸음·5분 이하, 더 해 보기 2-4걸음", () => {
    for (const t of GUIDE_TOPICS) {
      expect(t.minutes, t.id).toBeLessThanOrEqual(5);
      for (const p of t.parts) {
        if (p.core) expect(p.steps.length, `${t.id}/${p.id}`).toBeLessThanOrEqual(8);
        else {
          expect(p.steps.length, `${t.id}/${p.id}`).toBeGreaterThanOrEqual(2);
          expect(p.steps.length, `${t.id}/${p.id}`).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it("조각 안 걸음 id가 겹치지 않고, 앞 조건이 돌아갈 걸음이 있다", () => {
    for (const t of GUIDE_TOPICS)
      for (const p of t.parts) {
        const ids = p.steps.map((s) => s.id);
        expect(new Set(ids).size, `${t.id}/${p.id}`).toBe(ids.length);
        for (const s of p.steps)
          for (const n of s.needs ?? []) {
            expect(n.back !== undefined || n.command !== undefined, `${t.id}/${s.id}`).toBe(true);
            if (n.back !== undefined) expect(ids, `${t.id}/${s.id}`).toContain(n.back);
            if (n.command !== undefined) expect(GUIDE_ACTIONS).toContain(n.command);
          }
      }
  });

  it("걸음 글은 짧게: 한국어 80자, 펼친 글 200자 이하 (보기마다, 키 자리표는 v2 키로 바꿔 잰다)", () => {
    for (const { t, s } of steps)
      for (const view of ["roll", "tab", "staff"] as const) {
        expect(shown(s.textBy?.[view] ?? s.text, view).length, `${t.id}/${s.id} ${view}`).toBeLessThanOrEqual(80);
        const more = s.moreBy?.[view] ?? s.more;
        if (more) expect(shown(more, view).length, `${t.id}/${s.id} ${view} more`).toBeLessThanOrEqual(200);
      }
  });

  it("걸음 글의 키 자리표는 모두 실제 명령 (다섯 언어 같은 자리표)", () => {
    // 명령 하나로 적을 수 없는 자리표({stop_any})는 KEY_ALIASES에 있어야 한다
    const ids = new Set([...COMMANDS.map((c) => c.replace(/\./g, "_")), ...Object.keys(KEY_ALIASES)]);
    for (const k of keys) {
      const ko = placeholdersIn(rawMessage("ko", k)!).filter((n) => n.includes("_"));
      for (const n of ko) expect(ids.has(n), `${k} {${n}}`).toBe(true);
      for (const locale of LOCALES) expect(placeholdersIn(rawMessage(locale, k)!).filter((n) => n.includes("_")).sort(), `${locale} ${k}`).toEqual([...ko].sort());
    }
  });

  it("글 열쇠가 다섯 언어에 모두 있다", () => {
    for (const locale of LOCALES) for (const k of keys) expect(rawMessage(locale, k), `${locale} ${k}`).toBeTruthy();
  });

  it("대신 열기 동작은 GUIDE_ACTIONS 안", () => {
    for (const { t, s } of steps) if (s.command) expect(GUIDE_ACTIONS, `${t.id}/${s.id}`).toContain(s.command);
  });

  it("짚을 이름표가 화면 소스에 있다", () => {
    const labels = sourceLabels();
    for (const { t, s } of steps)
      for (const target of [s.target, ...Object.values(s.targetBy ?? {})])
        for (const name of guideTargets(target)) expect(labels.some((re) => re.test(name)), `${t.id}/${s.id} → ${name}`).toBe(true);
  });
});

describe("예제 곡 따라 하기", () => {
  it("예제마다 주제가 하나, 주제는 그 예제를 연다", () => {
    expect(EXAMPLE_TOPICS.map((t) => t.example)).toEqual(EXAMPLES.map((e) => e.id));
    for (const t of EXAMPLE_TOPICS) expect(t.id).toBe(t.example);
  });

  it("정거장 걸음은 그 주법이 곡에 하나 더 생기면 ✓, 예제가 아닌 곡이면 앞 조건을 알린다", () => {
    const topic = guideTopic("turkishMarch")!;
    const part = corePart(topic);
    let f = facts({ song: { open: true, example: "turkishMarch", techniques: { gate: 0 } } });
    let p = startPart(topic.id, part, f);
    expect(p.step).toBe("gate");
    expect(brokenNeed(currentStep(part, p, f), f)).toBeUndefined();
    // 다른 주법(꾸밈음)이 생겨도 짧게 끊기 걸음은 그대로
    f = facts({ song: { techniques: { grace: 1 } } }, f);
    p = check(part, p, f);
    expect(p.done).toEqual([]);
    f = facts({ song: { techniques: { grace: 1, gate: 1 } } }, f);
    p = check(part, p, f);
    expect(p.done).toEqual(["gate"]);
    // 다른 곡을 열면 앞 조건이 깨지고 "대신 열기"가 그 예제를 연다
    const other = facts({ song: { example: undefined } }, f);
    p = next(part, p, other);
    expect(brokenNeed(currentStep(part, p, other), other)?.command).toBe("example.turkishMarch");
  });

  it("트릴 걸음과 트레몰로 걸음은 따로 센다", () => {
    const topic = guideTopic("turkishMarch")!;
    const part = corePart(topic);
    const f = facts({ song: { open: true, example: "turkishMarch" } });
    let p = goTo(part, startPart(topic.id, part, f), "tremolo", f);
    p = check(part, p, facts({ song: { techniques: { trill: 1 } } }, f));
    expect(p.done).toEqual([]);
    p = check(part, p, facts({ song: { techniques: { tremolo: 1 } } }, f));
    expect(p.done).toEqual(["tremolo"]);
  });

  it("빈 화면에서 시작해 예제가 나중에 열려도 곡을 연 변화로 첫 걸음을 건너뛰지 않는다", () => {
    const topic = guideTopic("odeToJoy")!;
    const part = corePart(topic);
    // 예제를 열기 전(곡 없음)에 기준이 잡혔다
    const empty = facts({ song: { open: false, example: undefined, notes: 0, tracks: 0 } });
    let p = startPart(topic.id, part, empty);
    expect(p.step).toBe("fill");
    // 예제가 열리며 음 48개가 한꺼번에 생긴다: 해낸 일이 아니고 기준만 옮긴다
    const opened = facts({ song: { open: true, example: "odeToJoy", notes: 48, tracks: 1 } }, empty);
    p = check(part, p, opened);
    expect(p.done).toEqual([]);
    expect(p.base).toBe(opened);
    // 그 뒤 음을 8개 채우면 ✓
    p = check(part, p, facts({ song: { notes: 56 } }, opened));
    expect(p.done).toEqual(["fill"]);
  });
});
