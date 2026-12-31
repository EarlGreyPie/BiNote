import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, positionToSeconds, PROFILES, rat, type Note, type Song } from "@mmlce/core";
import { BEND_RANGE, buildSchedule, velocityForVolume } from "../src/index.js";

const n = (id: string, start: [number, number], dur: [number, number], pitch: number, extra: Partial<Note> = {}): Note => ({
  id, start: rat(...start), dur: rat(...dur), pitch, vol: 8, tie: "none", ...extra,
});

function song(tracks: { notes: Note[]; mute?: boolean; solo?: boolean; player?: string }[]): Song {
  const base = emptySong({ title: "", author: "", profileId: "mobile" });
  return {
    ...base,
    tempo: [{ at: rat(0), bpm: 120 }],
    players: [
      { id: "p1", name: "피아노", instrument: { canonical: "piano", program: 21 } },
      { id: "p2", name: "류트", instrument: { canonical: "lute", program: 0 } },
    ],
    tracks: tracks.map((t, i) => ({
      id: `t${i + 1}`, playerId: t.player ?? "p1", name: "", color: "", role: "free",
      mute: t.mute ?? false, solo: t.solo ?? false, notes: t.notes, spelling: {},
    })),
  };
}

describe("buildSchedule", () => {
  it("t120에서 4분음표 = 0.5초", () => {
    const s = buildSchedule(song([{ notes: [n("a", [0, 1], [1, 4], 60), n("b", [1, 4], [1, 4], 62)] }]), MOBILE_PROFILE);
    expect(s.events.map((e) => [e.type, e.time, e.note])).toEqual([
      ["on", 0, 60], ["off", 0.5, 60], ["on", 0.5, 62], ["off", 1, 62],
    ]);
    expect(s.duration).toBe(1);
  });

  it("트랙마다 소리 지점(채널)을 따로 쓴다", () => {
    const s = buildSchedule(
      song([{ notes: [n("a", [0, 1], [1, 4], 60)] }, { notes: [n("b", [0, 1], [1, 4], 64)] }, { notes: [n("c", [0, 1], [1, 4], 48)], player: "p2" }]),
      MOBILE_PROFILE,
    );
    expect(s.slots.map((x) => [x.key, x.instrument])).toEqual([["t1", "piano"], ["t2", "piano"], ["t3", "lute"]]);
  });

  it("트랙에 따로 정한 악기가 있으면 그 악기로 낸다", () => {
    const base = song([{ notes: [n("a", [0, 1], [1, 4], 60)] }, { notes: [n("b", [0, 1], [1, 4], 64)] }]);
    const withFlute = { ...base, tracks: base.tracks.map((t, i) => (i === 1 ? { ...t, instrument: { canonical: "flute", program: 5 } } : t)) };
    expect(buildSchedule(withFlute, MOBILE_PROFILE).slots.map((x) => [x.instrument, x.program])).toEqual([["piano", 21], ["flute", 5]]);
  });

  it("같은 음 &는 한 음으로, 다른 음 &는 다시 치지 않고 높이만 옮긴다 (실측)", () => {
    const s = buildSchedule(
      song([{ notes: [
        n("a", [0, 1], [1, 4], 60, { tie: "next" }), n("b", [1, 4], [1, 4], 60, { tie: "next" }), n("c", [1, 2], [1, 4], 62, { tie: "next" }), n("d", [3, 4], [1, 4], 57),
      ] }]),
      MOBILE_PROFILE,
    );
    expect(s.events.map((e) => [e.type, e.time, e.note, e.bend ?? null])).toEqual([
      ["on", 0, 60, null], ["bend", 1, 60, 2], ["bend", 1.5, 60, -3], ["off", 2, 60, null], ["bend", 2, 60, 0],
    ]);
  });

  it("다른 음 붙임을 다시 칠지는 프로필 높이 차 한도(tieBendLimit)로 정한다", () => {
    // 같은 음색 구간(피아노 64~76) 안: o4f&o4a
    const tied = song([{ notes: [n("a", [0, 1], [1, 4], 65, { tie: "next" }), n("b", [1, 4], [1, 4], 69)] }]);
    expect(buildSchedule(tied, MOBILE_PROFILE).events.map((e) => e.type)).toEqual(["on", "bend", "off", "bend"]);
    // 한도를 3반음으로 줄이면 4반음 위 a는 새로 친다
    expect(buildSchedule(tied, { ...MOBILE_PROFILE, tieBendLimit: 3 }).events.map((e) => [e.type, e.note])).toEqual([
      ["on", 65], ["off", 65], ["on", 69], ["off", 69],
    ]);
    // PC는 한도가 0이라 높이가 다른 음은 새로 치고, 같은 음만 이어진다
    const pc = song([{ notes: [n("a", [0, 1], [1, 4], 65, { tie: "next" }), n("b", [1, 4], [1, 4], 65, { tie: "next" }), n("c", [1, 2], [1, 4], 67)] }]);
    expect(buildSchedule(pc, PROFILES["pc"]!).events.map((e) => [e.type, e.time, e.note])).toEqual([
      ["on", 0, 65], ["off", 1, 65], ["on", 1, 67], ["off", 1.5, 67],
    ]);
    // 신스 벤드 범위는 프로필 한도보다 좁으면 안 된다
    for (const profile of Object.values(PROFILES)) expect(BEND_RANGE, profile.id).toBeGreaterThanOrEqual(profile.tieBendLimit);
  });

  it("다른 음 붙임은 샘플 안 위치를 이어 가며 새 음 샘플 끝에서 끝난다 (게임 실측과 비교)", () => {
    // t120 온음표 2초. 게임 녹음(t60 2분음표 둘 = 4초)과 같은 길이: 앞 음 2초 + 뒤 음 2초
    const tie = (a: number, b: number) =>
      buildSchedule(song([{ notes: [n("a", [0, 1], [1, 1], a, { tie: "next" }), n("b", [1, 1], [1, 1], b)] }]), MOBILE_PROFILE).events.find(
        (e) => e.type === "off",
      )!.time;
    expect(tie(60, 62)).toBeCloseTo(3.19, 1); // c&d 게임 3.19
    expect(tie(60, 72)).toBeCloseTo(3.36, 1); // c&>c 게임 3.36
    expect(tie(63, 64)).toBeCloseTo(3.51, 1); // d+&e 게임 3.51
    expect(tie(60, 67)).toBeCloseTo(3.8, 1); // c&g 게임 3.8
  });

  it("너무 멀리 붙인 음(벤드 범위 밖)은 새로 친다", () => {
    const s = buildSchedule(song([{ notes: [n("a", [0, 1], [1, 4], 40, { tie: "next" }), n("b", [1, 4], [1, 4], 70)] }]), MOBILE_PROFILE);
    expect(s.events.map((e) => [e.type, e.note])).toEqual([["on", 40], ["off", 40], ["on", 70], ["off", 70]]);
  });

  it("& 뒤의 v는 무시하고 첫 음 v로 이어 간다 (실측)", () => {
    const s = buildSchedule(song([{ notes: [n("a", [0, 1], [1, 4], 60, { vol: 15, tie: "next" }), n("b", [1, 4], [1, 4], 60, { vol: 5 })] }]), MOBILE_PROFILE);
    expect(s.events.map((e) => [e.type, e.time, e.velocity])).toEqual([["on", 0, 127], ["off", 1, 127]]);
  });

  it("악기 범위 밖 음은 게임처럼 옥타브째 접어 낸다", () => {
    const s = buildSchedule(song([{ notes: [n("a", [0, 1], [1, 4], 24), n("b", [1, 4], [1, 4], 119)] }]), MOBILE_PROFILE);
    expect(s.events.filter((e) => e.type === "on").map((e) => e.note)).toEqual([36, 95]);
  });

  it("샘플 길이보다 긴 음은 샘플이 끝나는 때 끊는다 (피아노 o4c ≈ 3.3초)", () => {
    // t120 온음표 2초 × 3 = 6초짜리 o4c
    const s = buildSchedule(song([{ notes: [n("a", [0, 1], [3, 1], 60)] }]), MOBILE_PROFILE);
    const off = s.events.find((e) => e.type === "off")!.time;
    expect(off).toBeGreaterThan(3.2);
    expect(off).toBeLessThan(3.4);
    // 곡 길이는 소리가 먼저 끊겨도 악보상 끝(6초). 반복 구간·재생 끝이 악보와 맞아야 한다
    expect(s.duration).toBe(6);
    // 다른 음으로 붙여도 첫 음부터 재므로, 샘플이 끝난 뒤의 음은 소리 내지 않는다
    const t = buildSchedule(song([{ notes: [n("a", [0, 1], [1, 1], 60, { tie: "next" }), n("b", [1, 1], [1, 1], 62, { tie: "next" }), n("c", [2, 1], [1, 1], 64)] }]), MOBILE_PROFILE);
    expect(t.events.map((e) => [e.type, e.bend ?? null])).toEqual([["on", null], ["bend", 2], ["off", null], ["bend", 0]]);
    expect(t.events.find((e) => e.type === "off")!.time).toBeLessThan(3.4);
  });

  it("음소거·솔로", () => {
    const tracks = [{ notes: [n("a", [0, 1], [1, 4], 60)] }, { notes: [n("b", [0, 1], [1, 4], 64)], solo: true }];
    expect(buildSchedule(song(tracks), MOBILE_PROFILE).events.map((e) => e.note)).toEqual([64, 64]);
  });

  it("커서 위치부터: 걸친 음은 그 위치에서 시작", () => {
    const s = buildSchedule(song([{ notes: [n("a", [0, 1], [1, 2], 60), n("b", [1, 2], [1, 4], 62)] }]), MOBILE_PROFILE, { from: rat(1, 4) });
    expect(s.events.map((e) => [e.type, e.time, e.note])).toEqual([
      ["on", 0, 60], ["off", 0.5, 60], ["on", 0.5, 62], ["off", 1, 62],
    ]);
  });
});

describe("velocityForVolume", () => {
  it("v 최대 = 127, v0 = 소리 없음, 단조 증가", () => {
    expect(velocityForVolume(MOBILE_PROFILE, 15)).toBe(127);
    expect(velocityForVolume(MOBILE_PROFILE, 0)).toBe(0);
    const vs = Array.from({ length: 15 }, (_, i) => velocityForVolume(MOBILE_PROFILE, i + 1));
    expect(vs.every((v, i) => i === 0 || v >= vs[i - 1]!)).toBe(true);
  });

  it("실측 곡선이면 세기 = v×127/15", () => {
    for (let v = 1; v <= 15; v++) expect(velocityForVolume(MOBILE_PROFILE, v)).toBe(Math.round((v * 127) / 15));
  });

  it("번호로만 아는 악기(#42.3)도 canonicalOf가 알려 준 악기의 음역·샘플 길이로 그린다", () => {
    const base = emptySong({ title: "", author: "", profileId: "mobile" });
    const song: Song = {
      ...base,
      tempo: [{ at: rat(0), bpm: 120 }],
      players: [{ id: "p", name: "", instrument: { canonical: `mabi:${3 * 512 + 42}`, program: 3 * 512 + 42 } }],
      tracks: [{ id: "t", playerId: "p", name: "", color: "", role: "free", mute: false, solo: false, spelling: {},
        notes: [{ id: "n", start: rat(0), dur: rat(1), pitch: 48, vol: 15, tie: "none" }] }],
    };
    const plain = buildSchedule(song, MOBILE_PROFILE);
    expect(plain.events.find((e) => e.type === "on")?.note).toBe(48);
    const known = buildSchedule(song, MOBILE_PROFILE, { canonicalOf: () => "cat-harmonica" });
    const on = known.events.find((e) => e.type === "on")!;
    const off = known.events.find((e) => e.type === "off")!;
    expect(on.note).toBe(72);
    expect(off.time).toBeLessThan(1);
    // 패치는 원래 번호로 찾는다
    expect(known.slots[0]).toMatchObject({ instrument: `mabi:${3 * 512 + 42}`, program: 3 * 512 + 42 });
  });
});

describe("buildSchedule: 트랙에서 고른 사운드팩", () => {
  it("고른 팩 이름을 소리 지점에 싣고 키에도 넣는다. canonicalOf에도 같은 팩을 넘긴다", () => {
    const base = song([{ notes: [n("a", [0, 1], [1, 4], 60)] }, { notes: [n("b", [0, 1], [1, 4], 60)] }]);
    const picked: Song = { ...base, tracks: base.tracks.map((t, i) => (i === 1 ? { ...t, instrument: { canonical: "piano", program: 21, packId: "pack-b.dls" } } : t)) };
    const asked: (string | undefined)[] = [];
    const s = buildSchedule(picked, MOBILE_PROFILE, { canonicalOf: (_i, _p, pack) => (asked.push(pack), undefined) });
    expect(s.slots).toEqual([
      { key: "t1", instrument: "piano", program: 21 },
      { key: "t2@pack-b.dls", instrument: "piano", program: 21, pack: "pack-b.dls" },
    ]);
    expect(asked).toEqual([undefined, "pack-b.dls"]);
  });
});

describe("buildSchedule: 템포가 많은 긴 곡 (점검 S35)", () => {
  it("켜고 끄는 시각이 positionToSeconds와 똑같고, 6트랙 × 2000음 · 템포 400개도 금방 만든다", () => {
    const line = (t: number) => Array.from({ length: 2000 }, (_, i) => n(`${t}-${i}`, [i, 4], [1, 4], 48 + ((i * 5 + t) % 30)));
    const base = song(Array.from({ length: 6 }, (_, t) => ({ notes: line(t) })));
    const tempo = Array.from({ length: 400 }, (_, i) => ({ at: rat(i * 5, 4), bpm: 60 + ((i * 37) % 200) }));
    const s: Song = { ...base, tempo };
    const t = performance.now();
    const out = buildSchedule(s, MOBILE_PROFILE);
    expect(performance.now() - t).toBeLessThan(2000);
    const ons = out.events.filter((e) => e.type === "on" && e.trackId === "t1").map((e) => e.time);
    expect(ons).toEqual(line(0).map((x) => positionToSeconds(tempo, x.start)));
    const from = rat(7, 3);
    const late = buildSchedule(s, MOBILE_PROFILE, { from });
    // 걸쳐 있는 음(9/4~10/4)은 그 위치에서 바로, 다음 음은 시작까지 남은 초 뒤에
    const lateOns = late.events.filter((e) => e.type === "on" && e.trackId === "t1").map((e) => e.time);
    expect(lateOns.slice(0, 2)).toEqual([0, positionToSeconds(tempo, rat(10, 4)) - positionToSeconds(tempo, from)]);
  });
});

describe("트랙별 볼륨 (trackDb, 1.1.0-beta.6)", () => {
  it("트랙마다 더한 dB만큼 세기가 바뀌고, 다른 트랙과 127 위로는 그대로", () => {
    const s = song([{ notes: [n("a", [0, 1], [1, 4], 60)] }, { notes: [n("b", [0, 1], [1, 4], 64, { vol: 15 })] }]);
    const plain = buildSchedule(s, MOBILE_PROFILE);
    const mixed = buildSchedule(s, MOBILE_PROFILE, { trackDb: new Map([["t1", -12], ["t2", 6]]) });
    const vel = (x: typeof plain, id: string) => x.events.find((e) => e.type === "on" && e.trackId === id)!.velocity;
    expect(vel(mixed, "t1")).toBe(Math.round(vel(plain, "t1") * 10 ** (-12 / 40)));
    expect(vel(mixed, "t2")).toBe(127);
    expect(velocityForVolume(MOBILE_PROFILE, 8, 0)).toBe(velocityForVolume(MOBILE_PROFILE, 8));
  });
});
