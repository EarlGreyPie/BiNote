import { describe, expect, it } from "vitest";
import {
  canPickInstruments,
  changedAdvanced,
  collectOptions,
  effectiveValue,
  EMPTY_OPTIONS,
  excludedIds,
  missing,
  needsInstrument,
  parseCatalog,
  parseOptionRows,
  pickText,
  resetAdvanced,
  rowBlocked,
  rowsFor,
  setOption,
  setPick,
  setSolo,
  type OptionContext,
  type OptionRow,
  type OptionState,
  type ScriptorFeatures,
} from "../src/lib/scriptorOptions";
import { audioKey, forgetInstruments } from "../src/lib/transcribePrefs";

const yes = { canRun: true, reason: { ko: "", en: "" } };
const no = { canRun: false, reason: { ko: "환경 없음", en: "no env" } };
const ALL: ScriptorFeatures = { separation: yes, piano_transkun: yes, instrument_list: yes, options: yes };

const ctx = (state: OptionState, features: ScriptorFeatures = ALL, server?: readonly OptionRow[]): OptionContext => ({ rows: rowsFor(server, features), state, features, engine: "muscriptor", velocity: "none" });
const picked = (...ids: string[]) => setOption(setPick(EMPTY_OPTIONS), "instruments", ids);

/** Basic Scriptor가 확정한 GET /options 모양 (handoff 2026-12-22 options_shape) */
const c = (value: string, label: string, label_en: string, needs?: string) => ({ value, label, label_en, ...(needs ? { needs } : {}) });
const SERVER = {
  version: 1,
  kind: "audio",
  client: "binote",
  options: [
    { id: "instrument", type: "choice", level: "basic", label: "악기", label_en: "Instrument", choices: [c("auto", "자동", "Auto"), c("piano", "피아노 독주", "Solo piano"), c("guitar", "기타 독주", "Solo guitar")], default: "auto" },
    { id: "instruments", type: "id_list", level: "basic", label: "곡의 악기", label_en: "Instruments in the song", source: "/instruments", max: 12, default: null, needs: "instrument_list", only_when: [{ option: "instrument", in: ["auto"] }] },
    { id: "separate", type: "choice", level: "advanced", label: "악기 분리", label_en: "Separate instruments", choices: [c("auto", "자동", "Auto"), c("on", "켜기", "On", "separation"), c("off", "끄기", "Off")], default: "auto" },
    { id: "piano_engine", type: "choice", level: "advanced", label: "피아노 엔진 (Transkun)", label_en: "Piano engine (Transkun)", choices: [c("auto", "자동", "Auto"), c("transkun", "늘 쓰기", "Always", "piano_transkun"), c("off", "끄기", "Off")], default: "auto", locked_when: [{ option: "instrument", in: ["piano", "guitar"] }, { option: "instruments", equals: [["piano"], ["guitar"], ["acoustic_guitar"], ["electric_guitar"]] }] },
  ],
};
const TEMPO = { id: "tempo_bpm", type: "number", level: "advanced", label: "템포 알려 주기", label_en: "Tempo hint", min: 20, max: 400, step: 0.1, unit: "BPM", unit_en: "BPM", default: null };
const withRows = (...more: unknown[]) => parseOptionRows({ ...SERVER, options: [...SERVER.options, ...more] })!;

describe("바이노트 안의 표와 서버 목록 모두", () => {
  for (const [name, server] of [["표", undefined], ["목록", parseOptionRows(SERVER)!]] as const) {
    it(`${name}: 건드리지 않으면 전과 같이 instrument만 보낸다`, () => {
      expect(collectOptions(ctx(EMPTY_OPTIONS, ALL, server))).toEqual({ instrument: "auto" });
    });
    it(`${name}: 고른 값만 보낸다`, () => {
      const s = setOption(setOption(EMPTY_OPTIONS, "separate", "on"), "piano_engine", "transkun");
      expect(collectOptions(ctx(s, ALL, server))).toEqual({ instrument: "auto", separate: "on", piano_engine: "transkun" });
      expect(changedAdvanced(ctx(s, ALL, server)).map((r) => r.id)).toEqual(["separate", "piano_engine"]);
      expect(collectOptions(ctx(resetAdvanced(s, ctx(s, ALL, server).rows), ALL, server))).toEqual({ instrument: "auto" });
    });
    it(`${name}: 독주면 피아노 엔진을 보내지 않는다 (악기 하나만 직접 골라도)`, () => {
      const s = setOption(EMPTY_OPTIONS, "piano_engine", "transkun");
      expect(collectOptions(ctx(setSolo(s, "guitar"), ALL, server))).toEqual({ instrument: "guitar" });
      const one = { ...picked("electric_guitar"), values: { ...picked("electric_guitar").values, piano_engine: "transkun" } };
      expect(collectOptions(ctx(one, ALL, server))).toEqual({ instrument: "auto", instruments: ["electric_guitar"] });
      expect(collectOptions(ctx(setOption(one, "instruments", ["piano", "drums"]), ALL, server))).toEqual({ instrument: "auto", instruments: ["piano", "drums"], piano_engine: "transkun" });
    });
    it(`${name}: 직접 고른 악기는 독주를 고르면 보내지 않고, 고르지 않았으면 시작을 막는다`, () => {
      expect(collectOptions(ctx(setSolo(picked("piano", "drums"), "piano"), ALL, server))).toEqual({ instrument: "piano" });
      expect(needsInstrument(ctx(setPick(EMPTY_OPTIONS), ALL, server))).toBe(true);
      expect(needsInstrument(ctx(picked("drums"), ALL, server))).toBe(false);
      expect(needsInstrument(ctx(EMPTY_OPTIONS, ALL, server))).toBe(false);
    });
    it(`${name}: 준비되지 않은 기능의 값은 고를 수도 보낼 수도 없고, 끄기는 된다`, () => {
      const f = { ...ALL, separation: no, instrument_list: no };
      const s = setOption(picked("piano", "drums"), "separate", "on");
      expect(collectOptions(ctx(s, f, server))).toEqual({ instrument: "auto" });
      expect(canPickInstruments(ctx(s, f, server))).toBe(false);
      expect(needsInstrument(ctx(setPick(EMPTY_OPTIONS), f, server))).toBe(false);
      expect(collectOptions(ctx(setOption(EMPTY_OPTIONS, "separate", "off"), f, server))).toEqual({ instrument: "auto", separate: "off" });
      expect(missing("separation", f)).toEqual({ ko: "환경 없음", en: "no env" });
    });
  }
});

describe("바이노트 안의 표", () => {
  it("기능을 알리지 않는 옛 서버에는 독주 고르기만 보인다", () => {
    expect(rowsFor(undefined, {}).map((r) => r.id)).toEqual(["instrument"]);
    expect(rowsFor(undefined, { separation: no }).map((r) => r.id)).toEqual(["instrument", "separate"]);
  });
  it("서버의 기본값을 모르므로 자동으로 되돌린 값도 보낸다", () => {
    expect(collectOptions(ctx(setOption(EMPTY_OPTIONS, "separate", "auto")))).toEqual({ instrument: "auto", separate: "auto" });
  });
});

describe("서버 목록", () => {
  it("기본값은 그 서버의 실제 값이라, 같은 값은 보내지 않고 다른 값은 자동도 보낸다", () => {
    const rows = parseOptionRows({ ...SERVER, options: SERVER.options.map((o) => (o.id === "separate" ? { ...o, default: "off" } : o)) })!;
    expect(effectiveValue(ctx(EMPTY_OPTIONS, ALL, rows), "separate")).toBe("off");
    expect(collectOptions(ctx(setOption(EMPTY_OPTIONS, "separate", "off"), ALL, rows))).toEqual({ instrument: "auto" });
    expect(collectOptions(ctx(setOption(EMPTY_OPTIONS, "separate", "auto"), ALL, rows))).toEqual({ instrument: "auto", separate: "auto" });
  });

  it("새 줄이 코드 변경 없이 생기고 값이 실린다 (숫자·참거짓·고르기)", () => {
    const rows = withRows(TEMPO, { id: "time_signature", type: "choice", level: "advanced", label: "박자", choices: [{ value: "auto" }, { value: "3/4" }], default: "auto" }, { id: "swing", type: "bool", label: "스윙", default: false });
    expect(rows.map((r) => r.id)).toEqual(["instrument", "instruments", "separate", "piano_engine", "tempo_bpm", "time_signature", "swing"]);
    expect(collectOptions(ctx(EMPTY_OPTIONS, ALL, rows))).toEqual({ instrument: "auto" });
    const s = setOption(setOption(setOption(EMPTY_OPTIONS, "tempo_bpm", 92.5), "time_signature", "3/4"), "swing", true);
    expect(collectOptions(ctx(s, ALL, rows))).toEqual({ instrument: "auto", tempo_bpm: 92.5, time_signature: "3/4", swing: true });
    expect(collectOptions(ctx(setOption(EMPTY_OPTIONS, "tempo_bpm", 10), ALL, rows)), "범위 밖").toEqual({ instrument: "auto" });
    expect(rows[5]!.choices[1]!.label).toEqual({ ko: "3/4", en: "3/4" });
  });

  it("줄이나 값이 빠지면 기억해 둔 값도 보내지 않는다", () => {
    const rows = parseOptionRows({ ...SERVER, options: SERVER.options.slice(0, 2) })!;
    expect(collectOptions(ctx(setOption(EMPTY_OPTIONS, "separate", "on"), ALL, rows))).toEqual({ instrument: "auto" });
    const fewer = parseOptionRows({ ...SERVER, options: [{ ...SERVER.options[2]!, choices: [c("auto", "자동", "Auto"), c("off", "끄기", "Off")] }] })!;
    expect(collectOptions(ctx(setOption(EMPTY_OPTIONS, "separate", "on"), ALL, fewer))).toEqual({ instrument: "auto" });
  });

  it("instrument 줄이 빠진 목록이면 바이노트의 줄을 맨 앞에 두고, 조건은 그 값으로 따진다", () => {
    const rows = parseOptionRows({ ...SERVER, options: SERVER.options.slice(1) })!;
    expect(rows[0]!.id).toBe("instrument");
    const piano = rows.find((r) => r.id === "piano_engine")!;
    expect(rowBlocked(ctx(setSolo(EMPTY_OPTIONS, "piano"), ALL, rows), piano)).toBe("locked");
  });

  it("바이노트가 맡는 칸, 모르는 종류, 이상한 이름, 겹친 줄은 넘긴다", () => {
    const bad = [
      { id: "engine", type: "choice", choices: [{ value: "x" }] },
      { id: "separator_notice", type: "bool" },
      { id: "color", type: "color" },
      { id: "__proto__", type: "bool" },
      { id: "separate", type: "bool" },
      { id: "empty", type: "choice", choices: [] },
      { id: "away", type: "id_list", source: "//evil.example/x" },
      { id: "upside", type: "number", min: 5, max: 1 },
      null,
      3,
    ];
    expect(withRows(...bad).map((r) => r.id)).toEqual(["instrument", "instruments", "separate", "piano_engine"]);
  });

  it("긴 글과 많은 줄·값을 자른다", () => {
    const long = { id: "long", type: "choice", label: "가".repeat(99), help: "나".repeat(999), choices: Array.from({ length: 40 }, (_, i) => ({ value: i })) };
    const row = parseOptionRows({ version: 1, options: [long] })!.find((r) => r.id === "long")!;
    expect([row.label.ko.length, row.help.ko.length, row.choices.length]).toEqual([40, 200, 16]);
    expect(parseOptionRows({ version: 1, options: Array.from({ length: 60 }, (_, i) => ({ id: `b${i}`, type: "bool" })) })!.filter((r) => r.type === "bool")).toHaveLength(24);
  });

  it("판이 다르거나 모양이 틀리면 없음 (표로 돌아간다)", () => {
    for (const raw of [undefined, null, [], "x", {}, { version: 2, options: SERVER.options }, { version: 1, options: {} }, { version: 1, options: [] }, { version: 1, options: [{ id: "color", type: "color" }] }]) expect(parseOptionRows(raw)).toBeUndefined();
  });

  it("조건: 모르는 꼴은 없는 것으로, 모르는 칸은 맞지 않은 것으로, 바이노트가 아는 칸은 그 값으로", () => {
    const row = (more: object) => withRows({ id: "extra", type: "bool", ...more });
    const blocked = (more: object) => {
      const rows = row(more);
      return rowBlocked(ctx(EMPTY_OPTIONS, ALL, rows), rows.at(-1)!);
    };
    expect(blocked({ locked_when: [{ option: "separate", above: 3 }] })).toBeUndefined();
    expect(blocked({ only_when: [{ option: "separate", above: 3 }] })).toBeUndefined();
    expect(blocked({ locked_when: [{ option: "nowhere", in: ["x"] }] })).toBeUndefined();
    expect(blocked({ only_when: [{ option: "nowhere", in: ["x"] }] })).toBe("locked");
    expect(blocked({ locked_when: [{ option: "engine", in: ["muscriptor"] }] })).toBe("locked");
    expect(blocked({ only_when: [{ option: "velocity", in: ["none"] }] })).toBeUndefined();
  });

  it("조건이 서로를 가리켜도 멈추지 않는다", () => {
    const rows = withRows({ id: "a", type: "bool", default: true, locked_when: [{ option: "b", in: [true] }] }, { id: "b", type: "bool", default: true, locked_when: [{ option: "a", in: [true] }] });
    expect(rows.slice(-2).map((r) => rowBlocked(ctx(EMPTY_OPTIONS, ALL, rows), r))).toEqual(["locked", "locked"]);
  });
});

describe("악기 목록", () => {
  const catalog = parseCatalog({
    groups: [
      { id: "g", label: "기타", label_en: "Guitars", items: [{ id: "guitar", label: "기타", excludes: ["acoustic_guitar"] }, { id: "acoustic_guitar", label: "통기타" }] },
      { id: "d", label: "드럼", items: [{ id: "drums", label: "드럼" }, { id: "BAD ID" }] },
      { id: "empty", items: [] },
    ],
    presets: [{ id: "p", label: "둘", items: ["acoustic_guitar", "drums"] }, { id: "q", label: "모르는 악기", items: ["kazoo"] }],
  })!;
  it("모르는 악기가 든 빠른 선택과 빈 묶음은 뺀다", () => {
    expect(catalog.groups.map((g) => g.items.map((i) => i.id))).toEqual([["guitar", "acoustic_guitar"], ["drums"]]);
    expect(catalog.presets.map((p) => p.id)).toEqual(["p"]);
    expect(parseCatalog({ groups: [] })).toBeUndefined();
  });
  it("한쪽에만 적힌 겹침도 양쪽에서 막는다", () => {
    expect([...excludedIds(catalog, ["guitar"])]).toEqual(["acoustic_guitar"]);
    expect([...excludedIds(catalog, ["acoustic_guitar"])]).toEqual(["guitar"]);
    expect([...excludedIds(catalog, ["drums"])]).toEqual([]);
  });
});

describe("글과 기억", () => {
  it("한국어 화면은 한국어, 그 밖은 영어를 먼저 쓰고 없으면 있는 쪽", () => {
    expect(pickText("ko", { ko: "가", en: "a" })).toBe("가");
    expect(pickText("ja", { ko: "가", en: "a" })).toBe("a");
    expect(pickText("en", { ko: "가", en: "" })).toBe("가");
  });
  it("음원이 바뀌면 악기만 자동으로 되돌린다", () => {
    const s = setOption(picked("piano", "drums"), "separate", "off");
    expect(collectOptions(ctx(forgetInstruments(s)))).toEqual({ instrument: "auto", separate: "off" });
    const a = new File(["x"], "a.wav", { lastModified: 1 });
    expect(audioKey(a)).not.toBe(audioKey(new File(["xy"], "a.wav", { lastModified: 1 })));
    expect(audioKey(undefined)).toBe("");
  });
});
