import { describe, expect, it } from "vitest";
import { emptySong, type Song } from "@mmlce/core";
import {
  bankText,
  copyListenVoice,
  keepListenVoices,
  listenVoiceGroups,
  listenVoiceMap,
  listenVoiceState,
  kitKeyText,
  oneKitKey,
  parseListenVoice,
  presetText,
  voiceOfPreset,
  withKitKey,
  withListenVoice,
} from "../src/lib/listenVoice";
import { editorStateKey, parseEditorState } from "../src/lib/projectEditor";
import { MOBILE_PACK_LIMIT, packTooBig, PC_PACK_LIMIT } from "../src/lib/soundPackLimits";

// 실험실 듣기 소리 바꾸기 (listenVoice, 1.1.0-beta.10): 곡 밖 듣기 층, 팩 파일 이름 + 뱅크 0 프리셋 번호 + 프리셋 이름

const packs = [
  { label: "game.dls", instruments: [{ program: 0, name: "Piano", canonical: "piano" }] },
  { label: "gm.sf2", instruments: [{ program: 0, name: "Piano", canonical: "piano" }, { program: 65, name: "Alto Sax" }] },
  // 같은 이름 팩이 둘이면 목록 위쪽 것 하나만
  { label: "gm.sf2", instruments: [{ program: 65, name: "Other" }] },
];
const sax = { pack: "gm.sf2", program: 65, name: "Alto Sax" };
const kit = { pack: "gm.sf2", program: 0, kit: true as const, name: "Standard Kit" };
/** 드럼 키트와 다른 뱅크가 든 팩 (at이 없는 것은 자리가 모자라 못 올린 소리) */
const banks = [
  {
    ...packs[1]!,
    voices: [
      { program: 0, name: "Standard Kit", bank: 0, kit: true as const, keys: [36, 38], at: 125 },
      { program: 8, name: "Room Kit", bank: 0, kit: true as const, keys: [36] },
      { program: 0, name: "Piano Wide", bank: 8, at: 124 },
      { program: 65, name: "Sax XG", bank: 0, lsb: 3, at: 123 },
    ],
  },
];
const gm = listenVoiceGroups(banks)[0]!;

describe("듣기 소리", () => {
  it("값을 넣고 빼고, 지운 트랙 값은 치우고, 복제하면 따라간다", () => {
    const a = withListenVoice({}, "t1", sax);
    expect(a).toEqual({ t1: sax });
    expect(withListenVoice(a, "t1", undefined)).toEqual({});
    expect(keepListenVoices({ t1: sax, gone: sax }, ["t1", "t2"])).toEqual({ t1: sax });
    expect(copyListenVoice(a, "t1", "t3")).toEqual({ t1: sax, t3: sax });
    expect(copyListenVoice(a, "t2", "t3")).toBe(a);
  });

  it("팩·번호가 없으면 missing, 프리셋 이름이 다르면 renamed", () => {
    expect(listenVoiceState(sax, packs)).toBe("ok");
    expect(listenVoiceState({ ...sax, pack: "gone.sf2" }, packs)).toBe("missing");
    expect(listenVoiceState({ ...sax, program: 66 }, packs)).toBe("missing");
    expect(listenVoiceState({ ...sax, name: "Tenor Sax" }, packs)).toBe("renamed");
  });

  it("엔진 표: 실험실 끔·게임처럼 듣기면 빈 표, 찾지 못하는 값과 곡에 없는 트랙은 뺀다", () => {
    const map = { t1: sax, t2: { ...sax, pack: "gone.sf2" }, gone: sax };
    expect([...listenVoiceMap(map, ["t1", "t2"], packs, false)]).toEqual([["t1", { pack: "gm.sf2", program: 65 }]]);
    expect(listenVoiceMap(map, ["t1", "t2"], packs, true).size).toBe(0);
  });

  it("고르기 목록은 팩마다(같은 이름은 하나), 프리셋 글은 번호 세 자리", () => {
    expect(listenVoiceGroups(packs).map((g) => [g.pack, g.presets.map((p) => p.name)])).toEqual([
      ["game.dls", ["Piano"]],
      ["gm.sf2", ["Piano", "Alto Sax"]],
    ]);
    expect(presetText(65, "Alto Sax")).toBe("065 Alto Sax");
  });

  it("파일 값 읽기: 모양이 틀리면 버리고, 팩이 없어도 값은 남긴다", () => {
    expect(parseListenVoice(sax)).toEqual(sax);
    expect(parseListenVoice({ pack: "gm.sf2", program: 128, name: "" })).toBeUndefined();
    expect(parseListenVoice({ pack: "", program: 1 })).toBeUndefined();
    expect(parseListenVoice({ pack: "gm.sf2", program: 1.5 })).toBeUndefined();
    expect(parseListenVoice({ pack: "gm.sf2", program: 3 })).toEqual({ pack: "gm.sf2", program: 3, name: "" });
    expect(parseListenVoice("x")).toBeUndefined();
  });

  it("화면 상태(.mme editor 칸)에 남고, 곡에 없는 트랙 값은 읽을 때 걸러진다", () => {
    const song: Song = {
      ...emptySong({ title: "", author: "", profileId: "mobile" }),
      players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
      tracks: [{ id: "t1", playerId: "p1", name: "", color: "", role: "free", mute: false, solo: false, notes: [], spelling: {} }],
    };
    const st = parseEditorState({ listenVoice: { t1: { ...sax, pack: "not-here.sf2" }, t9: sax } }, song);
    expect(st.listenVoice).toEqual({ t1: { ...sax, pack: "not-here.sf2" } });
    expect(parseEditorState({ listenVoice: { t1: { pack: 3 } } }, song)).toEqual({});
    expect(editorStateKey({ listenVoice: { t1: sax } })).not.toBe(editorStateKey({}));
  });

  it("드럼 키트와 다른 뱅크: 목록을 나누고, 자리가 없는 소리는 고를 수 없게 표시한다", () => {
    expect(gm.kits.map((p) => [p.program, p.name, p.off])).toEqual([[0, "Standard Kit", undefined], [8, "Room Kit", true]]);
    expect(gm.presets.map((p) => [p.name, bankText(p)])).toEqual([["Piano", undefined], ["Piano Wide", "8"], ["Alto Sax", undefined], ["Sax XG", "0:3"]]);
    // 값에는 소리를 가리키는 칸만 남는다. 악기 소리는 예전 버전도 읽는 모양 그대로
    expect(voiceOfPreset("gm.sf2", gm.presets[2]!, undefined)).toEqual(sax);
    expect(voiceOfPreset("gm.sf2", gm.presets[1]!, { ...kit, key: 41 })).toEqual({ pack: "gm.sf2", program: 0, bank: 8, name: "Piano Wide" });
    expect(voiceOfPreset("gm.sf2", gm.kits[0]!, { ...kit, program: 8, key: 41 })).toEqual({ ...kit, key: 41 });
  });

  it("키트·다른 뱅크 값의 상태와 엔진 표: 번호가 같아도 뱅크 0의 소리와 헷갈리지 않는다", () => {
    expect(listenVoiceState(kit, banks)).toBe("ok");
    expect(listenVoiceState({ ...kit, name: "Piano" }, banks)).toBe("renamed");
    expect(listenVoiceState({ ...kit, program: 8, name: "Room Kit" }, banks)).toBe("missing");
    expect(listenVoiceState({ ...sax, bank: 8 }, banks)).toBe("missing");
    expect(listenVoiceState(kit, packs)).toBe("missing");
    expect([...listenVoiceMap({ t1: { ...kit, key: 41 } }, ["t1"], banks, false)]).toEqual([["t1", { pack: "gm.sf2", program: 0, kit: true, key: 41 }]]);
  });

  it("키트·뱅크 값 읽기: 뱅크가 틀리면 버리고, 키트에서 낼 소리만 틀리면 기본값", () => {
    expect(parseListenVoice({ ...kit, key: 41 })).toEqual({ ...kit, key: 41 });
    expect(parseListenVoice({ ...kit, key: 200 })).toEqual(kit);
    expect(parseListenVoice({ ...sax, bank: 8, lsb: 1 })).toEqual({ ...sax, bank: 8, lsb: 1 });
    expect(parseListenVoice({ ...sax, bank: 0, key: 41 })).toEqual(sax);
    expect(parseListenVoice({ ...sax, bank: 300 })).toBeUndefined();
  });

  it("키트에서 낼 소리: 큰북·심벌즈만 고르고, 기본값은 적지 않는다", () => {
    expect([oneKitKey("bass-drum", kit), oneKitKey("cymbal", kit), oneKitKey("drum", kit), oneKitKey("piano", kit)]).toEqual([36, 49, undefined, undefined]);
    expect(withKitKey("cymbal", kit, 51)).toEqual({ ...kit, key: 51 });
    expect(withKitKey("cymbal", { ...kit, key: 51 }, 49)).toEqual(kit);
    expect([kitKeyText(36), kitKeyText(90)]).toEqual(["36 Bass Drum 1", "90"]);
  });

  it("큰 사운드팩 알림: 기기 벌마다 권장 크기 (실측 전)", () => {
    expect(packTooBig(200 * 1024 * 1024, MOBILE_PACK_LIMIT)).toBe(true);
    expect(packTooBig(200 * 1024 * 1024, PC_PACK_LIMIT)).toBe(false);
    expect(MOBILE_PACK_LIMIT.measured || PC_PACK_LIMIT.measured).toBe(false);
  });
});
