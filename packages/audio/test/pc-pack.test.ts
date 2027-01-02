import { describe, expect, it } from "vitest";
import { emptySong, INSTRUMENTS, instrumentByProgram, instrumentsOf, isSilentPitch, MOBILE_PROFILE, PC_PROFILE, rat, soundingRangeOf, timbreBoundaries, type Song } from "@mmlce/core";
import { assignPatches, buildSchedule, SoundPackRegistry } from "../src/index.js";

/** PC 게임 음원의 번호와 이름만 흉내 낸 팩 (파일은 저장소에 없다) */
const preset = (program: number, name: string) => ({ program, bankMSB: 0, name });
const FILE1 = [preset(0, "Lute"), preset(1, "Ukulele"), preset(5, "Flute"), preset(6, "Oboe"), preset(22, "Viollin_vt"), preset(29, "Bass")];
const FILE3 = [preset(50, "Lute"), preset(54, "Flute"), preset(55, "Flute_Nonvib"), preset(67, "snare_1"), preset(77, "Chime")];
const MOBILE = [preset(0, "Lute"), preset(21, "Piano"), preset(22, "Violin"), preset(29, "Music Box")];

function pcRegistry(order: readonly (readonly [string, readonly ReturnType<typeof preset>[]])[]) {
  const registry = new SoundPackRegistry();
  for (const [id, presets] of order) registry.add(id, `${id}.dls`, { presets });
  return registry;
}

function song(profileId: string, canonical: string, pitches: readonly number[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId }),
    players: [{ id: "p", name: "", instrument: { canonical } }],
    tracks: [{ id: "t", playerId: "p", name: "", color: "", role: "free", mute: false, solo: false, spelling: {}, notes: pitches.map((pitch, i) => ({ id: `n${i}`, start: rat(i, 4), dur: rat(1, 4), pitch, vol: 12, tie: "none" as const })) }],
  };
}

describe("PC 게임 음원 불러오기", () => {
  it("이름이 겹치는 악기는 번호로 가리므로 파일을 올린 순서와 상관없다", () => {
    for (const order of [[["a", FILE1], ["b", FILE3]], [["b", FILE3], ["a", FILE1]]] as const) {
      const r = pcRegistry(order);
      const at = (id: string) => r.resolve(id)?.program;
      expect([at("lute"), at("festival-lute"), at("flute"), at("festival-flute"), at("tuned-flute")]).toEqual([0, 50, 5, 54, 55]);
      // 다른 말로 적힌 이름
      expect([at("chalumeau"), at("violin"), at("bass-guitar"), at("snare-drum"), at("xylophone")]).toEqual([6, 22, 29, 67, 77]);
      // 29번은 PC에서 베이스다. 오르골로 울리지 않는다
      expect(r.resolve("music-box", 29)).toBeUndefined();
    }
  });

  it("번호는 곡의 게임에 따라 읽는다", () => {
    expect(instrumentByProgram(29)?.id).toBe("music-box");
    expect(instrumentByProgram(29, MOBILE_PROFILE)?.id).toBe("music-box");
    expect(instrumentByProgram(29, PC_PROFILE)?.id).toBe("bass-guitar");
    expect(instrumentByProgram(23)?.id).toBeUndefined();
    expect(instrumentByProgram(23, PC_PROFILE)?.id).toBe("cello");
    expect(instrumentByProgram(22, PC_PROFILE)?.id).toBe("violin");
  });

  it("기본 소리에 없는 PC 악기는 가까운 악기로 들려준다", () => {
    const r = new SoundPackRegistry();
    r.add("basic", "basic", { presets: MOBILE }, { basic: true });
    expect(r.resolve("ukulele")).toMatchObject({ program: 0, canonical: "ukulele" });
    expect(r.resolve("cello")).toMatchObject({ program: 22, canonical: "cello" });
    for (const i of INSTRUMENTS.filter((x) => x.basicAs)) expect(instrumentsOf(MOBILE_PROFILE).map((x) => x.id), i.id).toContain(i.basicAs);
  });

  it("PC 곡의 바이올린은 두 옥타브 위로 난다: PC 음원은 그대로, 다른 팩은 옮겨서. 모바일 곡은 옮기지 않는다", () => {
    const shiftOf = (profileId: string, presets: typeof MOBILE) => {
      const profile = profileId === "pc" ? PC_PROFILE : MOBILE_PROFILE;
      return assignPatches(buildSchedule(song(profileId, "violin", [40]), profile), pcRegistry([["x", presets]])).patches[0]!.shift;
    };
    expect(shiftOf("pc", FILE1)).toBeUndefined();
    expect(shiftOf("pc", MOBILE)).toBe(24);
    expect(shiftOf("mobile", MOBILE)).toBeUndefined();
    expect(shiftOf("mobile", FILE1)).toBeUndefined();
    // 피아노는 번호와 이름이 모바일 팩과 같지만, 팩의 다른 악기로 모바일 팩임을 안다
    const piano = assignPatches(buildSchedule(song("pc", "piano", [40]), PC_PROFILE), pcRegistry([["x", MOBILE]])).patches[0]!;
    expect(piano.shift).toBe(12);
  });
});

describe("모바일 샬루모는 한 옥타브 낮게 난다", () => {
  it("그 소리를 빌려 쓰는 PC 곡은 적은 높이로 들리게 한 옥타브 올려 보낸다", () => {
    const r = new SoundPackRegistry();
    r.add("basic", "basic", { presets: [...MOBILE, preset(6, "Chalumeau")] }, { basic: true });
    const shiftOf = (profileId: string, id: string) =>
      assignPatches(buildSchedule(song(profileId, id, [60]), profileId === "pc" ? PC_PROFILE : MOBILE_PROFILE), r).patches[0]!.shift;
    // 론카도라와 튜바는 기본 소리에 없어 샬루모 소리로 대신한다
    for (const id of ["chalumeau", "roncadora", "tuba"]) expect(shiftOf("pc", id), id).toBe(12);
    expect(shiftOf("mobile", "chalumeau")).toBeUndefined();
  });
});

describe("PC 악기의 소리 나는 음", () => {
  const notes = (canonical: string, pitches: readonly number[]) =>
    buildSchedule(song("pc", canonical, pitches), PC_PROFILE).events.filter((e) => e.type === "on").map((e) => e.note);

  it("소리 나는 건반 밖은 접지 않고 소리를 내지 않는다. 건반 안에서 되풀이되는 음만 접는다", () => {
    expect(notes("violin", [27, 28, 71, 72])).toEqual([28, 71]);
    expect(notes("whistle", [23, 24, 71, 72, 101])).toEqual([72, 83, 72]);
    expect(notes("bass-guitar", [55, 56, 61, 62])).toEqual([55, 62]);
    expect(notes("drum", [41, 42, 43])).toEqual([41, 43]);
  });

  it("모든 PC 악기에 범위가 있고, 경계는 소리 나는 음 안에 있다", () => {
    for (const { id } of instrumentsOf(PC_PROFILE)) {
      const range = soundingRangeOf(PC_PROFILE, id);
      expect(range.keys, id).toBeDefined();
      expect(range.high - range.low, id).toBeGreaterThanOrEqual(11);
      for (const b of timbreBoundaries(PC_PROFILE, id)) expect(isSilentPitch(b, range), `${id} ${b}`).toBe(false);
    }
    // 건반마다 샘플이 있는 악기에는 경계가 없다
    expect(timbreBoundaries(PC_PROFILE, "piano")).toEqual([]);
    expect(timbreBoundaries(PC_PROFILE, "lute")).toEqual([60, 78, 92]);
    expect(timbreBoundaries(PC_PROFILE, "bass-guitar")).toEqual([62]);
  });
});
