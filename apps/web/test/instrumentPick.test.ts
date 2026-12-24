import { SoundPackRegistry } from "@mmlce/audio/browser";
import { describe, expect, it } from "vitest";
import { findPresets, heardVoice, moveIndex, packState, parseInstrumentPickPrefs, shortPackName } from "../src/lib/instrumentPick";

// 악기와 소리 창 (설계_악기와_소리_선택창 3.2): 사운드팩 칸은 재생과 같은 규칙(registry.resolve)으로 지금 들리는 팩을 보인다

const presets = (...names: [number, string][]) => ({ presets: names.map(([program, name]) => ({ program, name, bankMSB: 0 })) });

function registry() {
  const r = new SoundPackRegistry();
  r.add("basic", "BASIC", presets([0, "Piano"], [1, "Harp"], [2, "Flute"]), { basic: true });
  r.add("a", "a.sf2", presets([0, "Piano"]));
  r.add("b", "b.dls", presets([0, "Piano"], [24, "Harp"]));
  return r;
}

describe("사운드팩 칸", () => {
  it("자동: 위쪽 팩부터 찾고, 기본 소리는 늘 마지막이다", () => {
    expect(packState({ canonical: "piano" }, registry())).toEqual({
      chosen: undefined,
      missing: false,
      choices: [{ label: "a.sf2", has: true }, { label: "b.dls", has: true }, { label: "BASIC", has: true }],
      heard: "a.sf2",
      auto: "a.sf2",
    });
    expect(packState({ canonical: "flute" }, registry()).auto).toBe("BASIC");
  });

  it("고른 팩에 악기가 없으면 표시하고, 실제로 들리는 팩을 따로 알린다", () => {
    const s = packState({ canonical: "harp", packId: "a.sf2" }, registry());
    expect(s.chosen).toBe("a.sf2");
    expect(s.choices.map((c) => c.has)).toEqual([false, true, true]);
    expect(s.heard).toBe("b.dls");
  });

  it("고른 팩이 지금 없으면 missing, 자동으로 돌리면 들릴 팩도 안다", () => {
    const s = packState({ canonical: "piano", packId: "gone.sf2" }, registry());
    expect(s).toMatchObject({ chosen: "gone.sf2", missing: true, heard: "a.sf2", auto: "a.sf2" });
  });

  it("팩이 없으면 비고, 같은 이름 팩은 위쪽 것 하나만", () => {
    expect(packState({ canonical: "piano" }, new SoundPackRegistry())).toEqual({ chosen: undefined, missing: false, choices: [], heard: undefined, auto: undefined });
    const r = registry();
    r.add("a2", "a.sf2", presets([1, "Harp"]));
    expect(packState({ canonical: "harp" }, r).choices.filter((c) => c.label === "a.sf2")).toEqual([{ label: "a.sf2", has: false }]);
  });
});

describe("다른 소리로 듣기와 버튼 글", () => {
  const sax = { pack: "gm.sf2", program: 65, name: "Alto Sax" };
  const field = { value: sax, groups: [], state: "ok" as const, gameLike: false, onchange: () => {} };
  it("들리는 동안만 버튼에 보인다", () => {
    expect(heardVoice(field)).toBe(sax);
    expect(heardVoice({ ...field, gameLike: true })).toBeUndefined();
    expect(heardVoice({ ...field, state: "missing" })).toBeUndefined();
    expect(heardVoice(undefined)).toBeUndefined();
  });
  it("이름 일부나 번호로 찾는다", () => {
    const list = [{ program: 0, name: "Piano" }, { program: 65, name: "Alto Sax" }, { program: 5, name: "E. Piano" }];
    expect(findPresets(list, " sax ").map((p) => p.program)).toEqual([65]);
    expect(findPresets(list, "065").map((p) => p.program)).toEqual([65]);
    expect(findPresets(list, "5").map((p) => p.program)).toEqual([65, 5]);
    expect(findPresets(list, "")).toBe(list);
    expect(findPresets(list, "없음")).toEqual([]);
  });
  it("팩 이름은 확장자를 뗀다", () => {
    expect(shortPackName("my-pack.a.SF2")).toBe("my-pack.a");
    expect(shortPackName("pack")).toBe("pack");
  });
});

describe("키보드와 기억", () => {
  it("화살표로 줄·칸을 옮기고 끝에서 멈춘다", () => {
    expect(moveIndex("ArrowRight", 0, 17, 4)).toBe(1);
    expect(moveIndex("ArrowDown", 0, 17, 4)).toBe(4);
    expect(moveIndex("ArrowDown", 14, 17, 4)).toBe(14);
    expect(moveIndex("ArrowLeft", 0, 17, 4)).toBe(0);
    expect(moveIndex("End", 3, 17, 4)).toBe(16);
    expect(moveIndex("a", 3, 17, 4)).toBeUndefined();
  });
  it("처음에는 창 방식이고 두 칸 모두 접혀 있다", () => {
    const first = { mode: "window", packOpen: false, voiceOpen: false };
    expect(parseInstrumentPickPrefs(null)).toEqual(first);
    expect(parseInstrumentPickPrefs("{깨짐")).toEqual(first);
    expect(parseInstrumentPickPrefs('{"mode":"list","packOpen":true}')).toEqual({ mode: "list", packOpen: true, voiceOpen: false });
  });
});
