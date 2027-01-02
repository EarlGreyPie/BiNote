import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, type Player, type Song, type Track } from "@mmlce/core";
import { joinedScores, mergeJoinGroups, removedText } from "../src/lib/mergeJoin";

const player = (id: string, canonical = "piano", extra: Partial<Player> = {}): Player => ({ id, name: id, instrument: { canonical }, ...extra });
const track = (id: string, playerId: string, extra: Partial<Track> = {}): Track => ({ id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes: [], spelling: {}, ...extra });
const song = (players: Player[], tracks: Track[]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks });
const find = (s: Song, locked: string[] = []) => {
  const { groups, blocked } = mergeJoinGroups(s, MOBILE_PROFILE, new Set(locked));
  return { groups: groups.map((g) => g.map((x) => x.playerId)), blocked: blocked.map((b) => [b.playerId, b.reason]) };
};

describe("mergeJoinGroups", () => {
  const two = [player("p1"), player("f", "flute"), player("p2")];
  const tracks = [track("a", "p1"), track("x", "f"), track("b", "p2"), track("c", "p2")];

  it("같은 악기 악보끼리 묶고, 악보가 하나뿐인 악기는 넣지 않는다", () => {
    const { groups, blocked } = mergeJoinGroups(song(two, tracks), MOBILE_PROFILE, new Set());
    expect(groups).toEqual([[{ playerId: "p1", ids: ["a"] }, { playerId: "p2", ids: ["b", "c"] }]]);
    expect(blocked).toEqual([]);
    expect(joinedScores(groups[0]!)).toEqual({ into: "p1", from: ["p2"] });
    expect(removedText(groups[0]!, ["a", "c"], (id) => `<${id}>`)).toBe("<p1> 1, <p2> 2");
  });

  it("채널 볼륨이 다르면 묶지 않고 까닭을 알린다. 적지 않은 값은 기본값과 같다", () => {
    const mix = (volume: number) => tracks.map((t) => (t.playerId === "p2" ? { ...t, mix: { volume } } : t));
    expect(find(song(two, mix(100)))).toEqual({ groups: [["p1", "p2"]], blocked: [] });
    expect(find(song(two, mix(80)))).toEqual({ groups: [], blocked: [["p1", "mix"], ["p2", "mix"]] });
    // 셋 가운데 하나만 다르면 그 악보만 알린다
    const three = song([...two, player("p3")], [...tracks, track("d", "p3", { mute: true })]);
    expect(find(three)).toEqual({ groups: [["p1", "p2"]], blocked: [["p3", "mix"]] });
    // 악보 안에서 다른 것도 같다
    expect(find(song(two, tracks.map((t) => (t.id === "c" ? { ...t, solo: true } : t)))).blocked).toEqual([["p2", "mix"]]);
  });

  it("잠근 트랙, 섞인 악기, 소리 번호, 트랙이 많은 악보, 둘이 나눠 연주, 오르골은 까닭을 알린다", () => {
    expect(find(song(two, tracks), ["b"]).blocked).toEqual([["p2", "locked"]]);
    expect(find(song(two, tracks.map((t) => (t.id === "c" ? { ...t, instrument: { canonical: "flute" } } : t)))).blocked).toEqual([["p2", "kinds"]]);
    expect(find(song([player("p1"), { ...player("p2"), instrument: { canonical: "piano", program: 5 } }], [track("a", "p1"), track("b", "p2")])).blocked).toEqual([["p1", "program"], ["p2", "program"]]);
    // 번호가 같아도 고른 팩이 다르면 묶지 않고, 팩까지 같으면 묶는다
    const packs = (a?: string, b?: string) => find(song([player("p1", "piano", { instrument: { canonical: "piano", ...(a ? { packId: a } : {}) } }), player("p2", "piano", { instrument: { canonical: "piano", ...(b ? { packId: b } : {}) } })], [track("a", "p1"), track("b", "p2")]));
    expect(packs("A.dls", "B.dls")).toEqual({ groups: [], blocked: [["p1", "program"], ["p2", "program"]] });
    expect(packs(undefined, "B.dls").groups).toEqual([]);
    expect(packs("A.dls", "A.dls")).toEqual({ groups: [["p1", "p2"]], blocked: [] });
    const many = Array.from({ length: 7 }, (_, i) => track(`m${i}`, "p2"));
    expect(find(song([player("p1"), player("p2")], [track("a", "p1"), ...many])).blocked).toEqual([["p2", "other"]]);
    const noted = Array.from({ length: 6 }, (_, i) => track(`m${i}`, "p2", { notes: [{ id: `n${i}`, start: { n: 0, d: 1 }, dur: { n: 1, d: 4 }, pitch: 60, vol: 10, tie: "none" }] }));
    expect(find(song([player("p1"), player("p2", "piano", { duoPlay: true })], [track("a", "p1"), ...noted])).blocked).toEqual([["p2", "other"]]);
    expect(find(song([player("p1", "music-box"), player("p2", "music-box")], [track("a", "p1"), track("b", "p2")])).blocked).toEqual([["p1", "other"], ["p2", "other"]]);
  });

  it("악기가 겹치는 악보가 없으면 아무것도 알리지 않는다", () => {
    expect(find(song([player("p1"), player("f", "flute")], [track("a", "p1"), track("b", "p1", { mute: true }), track("x", "f")]))).toEqual({ groups: [], blocked: [] });
  });
});
