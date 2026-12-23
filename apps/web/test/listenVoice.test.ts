import { describe, expect, it } from "vitest";
import { emptySong, type Song } from "@mmlce/core";
import {
  copyListenVoice,
  keepListenVoices,
  listenVoiceGroups,
  listenVoiceMap,
  listenVoiceState,
  parseListenVoice,
  presetText,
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

  it("큰 사운드팩 알림: 기기 벌마다 권장 크기 (실측 전)", () => {
    expect(packTooBig(200 * 1024 * 1024, MOBILE_PACK_LIMIT)).toBe(true);
    expect(packTooBig(200 * 1024 * 1024, PC_PACK_LIMIT)).toBe(false);
    expect(MOBILE_PACK_LIMIT.measured || PC_PACK_LIMIT.measured).toBe(false);
  });
});

describe("악기 목록 안 듣기 소리 항목 (1.1.0-beta.11)", () => {
  it("듣기 소리 값만 듣기 소리를 바꾸고, 게임 악기 값은 넘긴다", async () => {
    const { applyVoicePick, voiceOptionValue, VOICE_CURRENT, VOICE_OFF } = await import("../src/lib/listenVoice");
    const got: unknown[] = [];
    const field = { value: undefined, groups: listenVoiceGroups(packs), state: undefined, gameLike: false, onchange: (v: unknown) => got.push(v) };
    expect(applyVoicePick("piano", field)).toBe(false);
    expect(applyVoicePick(voiceOptionValue("gm.sf2", 65), field)).toBe(true);
    expect(applyVoicePick(VOICE_CURRENT, field)).toBe(true);
    expect(applyVoicePick(VOICE_OFF, field)).toBe(true);
    expect(applyVoicePick(voiceOptionValue("gm.sf2", 99), field)).toBe(true);
    expect(got).toEqual([sax, undefined]);
  });
});
