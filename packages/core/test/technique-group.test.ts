import { describe, expect, it } from "vitest";
import { emptySong, rat, techniqueGroups, type Note, type Rat, type Song } from "../src/index.js";

type Spec = readonly [start: Rat, dur: Rat, pitch: number, vol?: number];
let seq = 0;
function songOf(...tracks: readonly (readonly Spec[])[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
    tracks: tracks.map((notes, i) => ({
      id: `t${i + 1}`, playerId: "p1", name: `t${i + 1}`, color: "#000", role: "free" as const, mute: false, solo: false, spelling: {},
      notes: notes.map(([start, dur, pitch, vol = 12]): Note => ({ id: `n${++seq}`, start, dur, pitch, vol, tie: "none" })),
    })),
  };
}
const kinds = (song: Song) => techniqueGroups(song, song.tracks.map((t) => t.id)).groups.map((g) => `${g.kind}:${g.members.length}`);
const at = (n: number) => rat(n, 32);
/** 시작을 조금씩 늦추고 끝은 함께 맞춘 화음 */
const spread = (pitches: readonly number[], step = 1): Spec[][] => pitches.map((p, i) => [[at(i * step), rat(16 - i * step, 32), p]]);

describe("기록 없이 모양으로 주법을 알아보기", () => {
  it("시작이 조금씩 늦고 함께 끝나는 화음은 굴린 화음이다 (위로, 아래로)", () => {
    expect(kinds(songOf(...spread([48, 55, 64, 72])))).toEqual(["roll:4"]);
    expect(kinds(songOf(...spread([72, 64, 55, 48])))).toEqual(["roll:4"]);
  });

  it("같이 치는 화음과 한 트랙의 빠른 음은 굴린 화음이 아니다", () => {
    expect(kinds(songOf(...[48, 55, 64].map((p): Spec[] => [[rat(0), rat(1, 2), p]])))).toEqual([]);
    expect(kinds(songOf([0, 1, 2, 3].map((i): Spec => [at(i), at(1), 60 + i * 2])))).toEqual([]);
  });

  it("박마다 한 음씩 쌓는 화음은 굴린 화음이 아니다", () => {
    expect(kinds(songOf(...[48, 55, 64].map((p, i): Spec[] => [[rat(i, 4), rat(4 - i, 4), p]])))).toEqual([]);
  });

  it("긴 음 바로 앞의 아주 짧은 음은 꾸밈음이고, 같은 길이로 이어지는 빠른 음은 아니다", () => {
    const graces = techniqueGroups(songOf([[rat(0), rat(1, 64), 71], [rat(1, 64), rat(1, 4), 72]]), ["t1"]).groups;
    expect(graces.map((g) => [g.kind, g.recorded, g.main!.map((n) => n.pitch)])).toEqual([["grace", false, [72]]]);
    expect(kinds(songOf([0, 1, 2].map((i): Spec => [rat(i, 64), rat(1, 64), 70 + i])))).toEqual([]);
  });

  it("두 음을 번갈아 치는 빠른 음은 트릴이다", () => {
    expect(kinds(songOf(Array.from({ length: 8 }, (_, i): Spec => [at(i), at(1), i % 2 ? 74 : 72])))).toEqual(["run:8"]);
  });

  it("한 번에 뚝 작아진 뒤 이어지는 같은 음은 울림이다", () => {
    const echo = songOf([12, 5, 3].map((v, i): Spec => [rat(i, 8), rat(1, 8), 72, v]));
    expect([...techniqueGroups(echo, ["t1"]).tails].map((n) => n.vol)).toEqual([5, 3]);
  });

  it("고르지 않은 트랙의 음은 묶음에 넣지 않는다", () => {
    const song = songOf(...spread([48, 55, 64, 72]));
    const ids = ["t1", "t2", "t3"];
    for (const g of techniqueGroups(song, ids).groups) for (const m of g.members) expect(ids).toContain(m.trackId);
  });
});

it("음 끝은 모양을 볼 때만 읽고 곡은 바꾸지 않는다", () => {
  const song = songOf(...spread([48, 55, 64]));
  const before = JSON.stringify(song);
  techniqueGroups(song, ["t1", "t2", "t3"]);
  expect(JSON.stringify(song)).toBe(before);
});
