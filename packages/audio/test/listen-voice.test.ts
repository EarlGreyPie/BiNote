import { describe, expect, it } from "vitest";
import { chainSampleEnd, emptySong, MOBILE_PROFILE, rat, type Note, type Song } from "@mmlce/core";
import { assignPatches, buildSchedule, SoundPackRegistry, type PresetSource } from "../src/index.js";

// 실험실 듣기 소리 (listenVoice, 1.1.0-beta.10): 게임 악기 대신 팩의 아무 뱅크 0 프리셋으로 들려준다.
// 음 길이·샘플 끝 끊김은 게임 악기 그대로, 음색 경계 바꿔 타기는 하지 않는다

const n = (id: string, start: [number, number], dur: [number, number], pitch: number, extra: Partial<Note> = {}): Note => ({
  id, start: rat(...start), dur: rat(...dur), pitch, vol: 15, tie: "none", ...extra,
});

function pianoSong(notes: Note[]): Song {
  const base = emptySong({ title: "", author: "", profileId: "mobile" });
  return {
    ...base,
    tempo: [{ at: rat(0), bpm: 120 }],
    players: [{ id: "p1", name: "", instrument: { canonical: "piano", program: 0 } }],
    tracks: [
      { id: "t1", playerId: "p1", name: "", color: "", role: "free" as const, mute: false, solo: false, spelling: {}, notes },
      { id: "t2", playerId: "p1", name: "", color: "", role: "free" as const, mute: false, solo: false, spelling: {}, notes: [n("x", [0, 1], [1, 4], 60)] },
    ],
  };
}

const gm: PresetSource = {
  presets: [
    { program: 0, bankMSB: 0, name: "Piano" },
    { program: 65, bankMSB: 0, name: "Alto Sax" },
    { program: 0, bankMSB: 128, name: "Standard Kit" },
  ],
};

function registry() {
  const r = new SoundPackRegistry();
  r.add("game.dls#0", "game.dls", { presets: [{ program: 0, bankMSB: 0, name: "Piano" }] });
  r.add("gm.sf2#1", "gm.sf2", gm);
  return r;
}

describe("듣기 소리 (listenVoice)", () => {
  it("이름이 게임 악기와 다른 프리셋도 팩 이름·번호로 찾고, 뱅크 0이 아니면 찾지 않는다", () => {
    const r = registry();
    expect(r.voice({ pack: "gm.sf2", program: 65 })).toMatchObject({ packId: "gm.sf2#1", bank: 1, program: 65, name: "Alto Sax" });
    expect(r.voice({ pack: "gm.sf2", program: 66 })).toBeUndefined();
    expect(r.voice({ pack: "gone.sf2", program: 65 })).toBeUndefined();
    // 드럼 키트(뱅크 128)는 게임 악기 목록에 들지 않는다
    expect(r.list.find((p) => p.label === "gm.sf2")!.instruments.map((i) => i.name)).toEqual(["Piano", "Alto Sax"]);
  });

  it("고른 트랙만 그 프리셋으로, 팩이 없으면 게임 악기 소리로 돌아간다", () => {
    const r = registry();
    const s = buildSchedule(pianoSong([n("a", [0, 1], [1, 4], 60)]), MOBILE_PROFILE, { trackVoice: new Map([["t1", { pack: "gm.sf2", program: 65 }]]) });
    expect(s.slots[0]!.voice).toEqual({ pack: "gm.sf2", program: 65 });
    expect(s.slots[1]!.voice).toBeUndefined();
    const { patches } = assignPatches(s, r);
    expect(patches[0]).toMatchObject({ packId: "gm.sf2#1", program: 65 });
    expect(patches[1]).toMatchObject({ packId: "game.dls#0", program: 0 });

    const lost = buildSchedule(pianoSong([n("a", [0, 1], [1, 4], 60)]), MOBILE_PROFILE, { trackVoice: new Map([["t1", { pack: "gone.sf2", program: 65 }]]) });
    expect(assignPatches(lost, r).patches[0]).toMatchObject({ packId: "game.dls#0", program: 0 });
  });

  it("음 길이(샘플 끝 끊김)는 게임 악기 그대로이고, 음색 경계를 넘는 붙임은 바꿔 타지 않는다", () => {
    // 피아노 o4d+(63) & o4e(64): 게임 악기 소리면 바꿔 타기 소리 지점이 생긴다
    const notes = [n("a", [0, 1], [1, 1], 63, { tie: "next" }), n("b", [1, 1], [1, 1], 64)];
    const plain = buildSchedule(pianoSong(notes), MOBILE_PROFILE);
    expect(plain.slots.map((x) => x.key)).toContain("t1#zone");
    const voiced = buildSchedule(pianoSong(notes), MOBILE_PROFILE, { trackVoice: new Map([["t1", { pack: "gm.sf2", program: 65 }]]) });
    expect(voiced.slots.map((x) => x.key)).toEqual(["t1", "t2"]);
    const t1 = voiced.events.filter((e) => e.trackId === "t1");
    expect(t1.map((e) => e.type)).toEqual(["on", "bend", "off", "bend"]);
    // 끊기는 때: 게임 악기(피아노) 샘플 길이 기준. 듣기 소리를 쓰지 않은 같은 높이 한 음과 같은 식
    const off = t1.find((e) => e.type === "off")!.time;
    expect(off).toBeCloseTo(Math.min(4, chainSampleEnd(MOBILE_PROFILE, "piano", [{ at: 0, pitch: 63 }, { at: 2, pitch: 64 }])), 9);
  });

  it("세기는 듣기 소리와 상관없이 같은 v → 세기 환산", () => {
    const notes = [n("a", [0, 1], [1, 4], 60, { vol: 9 })];
    const plain = buildSchedule(pianoSong(notes), MOBILE_PROFILE);
    const voiced = buildSchedule(pianoSong(notes), MOBILE_PROFILE, { trackVoice: new Map([["t1", { pack: "gm.sf2", program: 65 }]]) });
    const vel = (x: typeof plain) => x.events.find((e) => e.type === "on" && e.trackId === "t1")!.velocity;
    expect(vel(voiced)).toBe(vel(plain));
  });
});
