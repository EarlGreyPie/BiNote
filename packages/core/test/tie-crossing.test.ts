import { describe, expect, it } from "vitest";
import { breakTimbreTies, crossesTimbre, emptySong, INSTRUMENTS, MOBILE_PROFILE, PC_PROFILE, planBends, planGrace, planSlide, rat, soundingRangeOf, tieCrosses, tieOffset, tieTroubles, timbreBoundaries, timbreCrossings, voiceBoundaries, type Note, type Song } from "../src/index.js";

/** 반음씩 &로 이은 음 (l64) */
const run = (pitches: readonly number[]): Note[] => pitches.map((pitch, i) => ({ id: `n${i}`, start: rat(i, 64), dur: rat(1, 64), pitch, vol: 12, tie: i === pitches.length - 1 ? "none" : "next" }));
const songOf = (notes: readonly Note[]): Song => {
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), tracks: [{ id: "t1", playerId: "p1", name: "t1", color: "#000", role: "melody", mute: false, solo: false, spelling: {}, notes: [...notes] }] };
};

describe("&가 음색 경계를 넘을 때의 판정", () => {
  const P = MOBILE_PROFILE;

  it("2027-01-01 새벽에 잰 다섯 악보의 끝 음과 같다", () => {
    const measured: [string, number, number, number][] = [
      ["folk-guitar", 69, 77, 65],
      ["folk-guitar", 50, 57, 45],
      ["violin", 69, 77, 70],
      ["violin", 65, 73, 59],
      ["folk-guitar", 76, 88, 76],
    ];
    for (const [instrument, from, to, heard] of measured) expect(to + tieOffset(P, instrument, from, to)!, `${instrument} ${from}-${to}`).toBe(heard);
  });

  it("2026-10-14 녹음의 o4d+&e(느린 이음)도 포크 기타와 피아노에서 한 옥타브 낮다", () => {
    for (const instrument of ["folk-guitar", "piano"]) expect(tieOffset(P, instrument, 63, 64), instrument).toBe(-12);
  });

  it("아래로 넘으면 같은 폭만큼 높고, 건너뛰어도 같고, 둘을 넘으면 더하고, 안 넘으면 0이다", () => {
    expect(tieOffset(P, "folk-guitar", 77, 76)).toBe(12);
    expect(tieOffset(P, "folk-guitar", 74, 79)).toBe(-12);
    expect(tieOffset(P, "violin", 59, 73)).toBe(-21);
    expect(tieOffset(P, "cat-harmonica", 83, 78)).toBe(9);
    expect(tieOffset(P, "folk-guitar", 77, 88)).toBe(0);
  });

  it("플루트 60은 음색 경계 표에 없지만 &로 넘으면 어긋난다", () => {
    expect(timbreBoundaries(P, "flute")).not.toContain(60);
    expect(voiceBoundaries(P, "flute")).toEqual([60, 75, 87]);
    expect([crossesTimbre(P, "flute", 59, 60), tieCrosses(P, "flute", 59, 60)]).toEqual([false, true]);
    expect(timbreCrossings(P, "flute", run([59, 60])).map((c) => c.tied)).toEqual([true]);
    expect(timbreCrossings(P, "flute", run([59, 60]).map((n): Note => ({ ...n, tie: "none" })))).toEqual([]);
    expect(tieOffset(P, "flute", 59, 60)).toBe(-12);
  });

  it("재지 않은 경계가 사이에 있으면 모르는 것으로 둔다", () => {
    const unknown = { ...P, tieCrossShift: { ...P.tieCrossShift, piano: { 64: 12 } } };
    expect(tieOffset(unknown, "piano", 76, 77)).toBeUndefined();
    expect(tieOffset(unknown, "piano", 63, 77)).toBeUndefined();
    expect(tieOffset(unknown, "piano", 63, 64)).toBe(-12);
  });

  it("사슬은 새로 친 음을 기준으로 본다: 돌아오면 맞고, 새로 치면 다시 센다", () => {
    expect(timbreCrossings(P, "folk-guitar", run([76, 77, 76])).map((c) => c.offset)).toEqual([-12, 0]);
    expect(tieTroubles(P, "folk-guitar", run([76, 77, 76]))).toEqual({ crossings: 1, wrong: 1, at: ["n1"] });
    const notes = run([76, 77, 76, 77]).map((n, i): Note => (i === 1 ? { ...n, tie: "none" } : n));
    expect(timbreCrossings(P, "folk-guitar", notes).map((c) => [c.tied, c.offset])).toEqual([[true, -12], [false, undefined], [true, -12]]);
  });

  it("모두 끊기는 돌아오는 &도 함께 끊어 어긋나는 자리가 남지 않는다", () => {
    const fixed = breakTimbreTies(songOf(run([76, 77, 76])), P, () => "folk-guitar");
    expect(fixed.count).toBe(2);
    expect(tieTroubles(P, "folk-guitar", fixed.changes[0]!.notes).crossings).toBe(0);
  });

  it("알려진 음색 경계는 모두 쟀다", () => {
    // 음역 밖 경계는 접혀 나므로 쓰이지 않는다 (고양이 하모니카)
    const missing = INSTRUMENTS.flatMap(({ id }) => timbreBoundaries(P, id).filter((b) => b > soundingRangeOf(P, id).low && !P.tieCrossShift[id]?.[b]).map((b) => `${id} ${b}`));
    expect(missing).toEqual([]);
    for (const id of Object.keys(P.tieCrossShift)) expect(INSTRUMENTS.some((i) => i.id === id), id).toBe(true);
    expect(PC_PROFILE.tieCrossShift).toEqual({});
  });
});

describe("&를 만드는 도구의 알림", () => {
  const long = (pitch: number, id = "a", at = 0): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch, vol: 12, tie: "none" });
  let k = 0;
  const newId = () => `x${++k}`;

  it("슬라이드: 끊기를 켜면 경계에서 새로 치고, 끄면 틀린 높이로 나는 곳을 센다", () => {
    const song = songOf([long(74), long(79, "b", 1)]);
    const base = { kind: "between", path: "chromatic", direction: "down", semitones: 2, length: rat(1, 16), instrument: "folk-guitar" } as const;
    const on = planSlide(song, song.tracks[0]!.id, song.tracks[0]!.notes, { ...base, breakAtZones: true }, MOBILE_PROFILE, newId);
    expect([on.zoneBreaks, on.zoneCrossings, on.zoneWrong]).toEqual([1, 0, 0]);
    expect(timbreCrossings(MOBILE_PROFILE, "folk-guitar", on.notes!).some((c) => c.tied)).toBe(false);
    const off = planSlide(song, song.tracks[0]!.id, song.tracks[0]!.notes, base, MOBILE_PROFILE, newId);
    expect([off.zoneBreaks, off.zoneCrossings, off.zoneWrong]).toEqual([0, 1, 1]);
  });

  it("벤딩: 올려서 넘은 곳을 세고, 내려와 제 높이로 돌아온 곳은 세지 않는다", () => {
    const song = songOf([long(77)]);
    const plan = (shape: "up" | "release") =>
      planBends(song, song.tracks[0]!.notes, { shape, semitones: 2, picked: "bent", speed: "fast", release: { fraction: rat(1, 2) }, zones: "keep", instrumentOf: () => "folk-guitar" }, MOBILE_PROFILE, newId);
    expect([plan("up").zoneCrossings, plan("up").zoneWrong]).toEqual([1, 1]);
    expect([plan("release").zoneCrossings, plan("release").zoneWrong]).toEqual([1, 1]);
  });

  it("꾸밈음: &로 이을 때만 세고, 곡 검사가 찾는 수와 같다", () => {
    const song = songOf([long(77)]);
    const plan = (tie: boolean) => planGrace(song, song.tracks[0]!.notes, { offsets: [-1], length: rat(1, 32), timing: "on", tie, canWrite: () => true, instrumentOf: () => "folk-guitar" }, MOBILE_PROFILE, newId);
    expect([plan(true).zoneCrossings, plan(true).zoneWrong]).toEqual([1, 1]);
    expect([plan(false).zoneCrossings, plan(false).zoneWrong]).toEqual([0, 0]);
    const made = { ...song, tracks: [{ ...song.tracks[0]!, notes: [...plan(true).changes[0]!.notes] }] };
    expect(breakTimbreTies(made, MOBILE_PROFILE, () => "folk-guitar").count).toBe(1);
    expect(tieTroubles(MOBILE_PROFILE, "folk-guitar", made.tracks[0]!.notes)).toMatchObject({ crossings: 1, wrong: 1 });
  });
});
