import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, type Player, type Song, type Track } from "@mmlce/core";
import { gameTimeline, mergeTargets, mergeTracksResult, parseTrackText, targetMerge, targetPossible, targetWeights, type MergeTargetOptions, type MergeTargetProgress } from "../src/index.js";

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const track = (id: string, text: string, extra: Partial<Track> = {}): Track => ({ id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, ...extra });
const song = (tracks: Track[]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [piano], tracks });

// a: 선율(계속 울림), b: 가운데(계속 울림), c: 앞 반만, d: 뒤 반만, e: 가운데 조각
const full = song([
  track("a", "o5 c4d4e4f4g4a4b4>c4"),
  track("b", "o4 c4e4g4e4c4e4g4e4"),
  track("c", "o3 c4c4c4c4"),
  track("d", "r1 o3 g4g4g4g4"),
  track("e", "r2 o4 a4a4"),
]);
const group = full.tracks.map((t) => t.id);
const guardA: MergeTargetOptions = { level: 3, weights: { a: "guard" } };

describe("targetWeights", () => {
  it("멜로디 역할 트랙은 모두 지키고, 없으면 묶음의 첫 트랙을 지킨다", () => {
    expect(targetWeights(full, group, { b: "high" })).toEqual({ a: "guard", b: "high" });
    const s = song([track("a", "c"), track("b", "c", { role: "melody" }), track("c", "c", { role: "melody" })]);
    expect(targetWeights(s, ["a", "b", "c"], { b: "guard", c: "high" })).toEqual({ b: "guard", c: "guard" });
    // 이미 직접 지킨 트랙이 있으면 첫 트랙을 더하지 않는다
    expect(targetWeights(full, group, { d: "guard" })).toEqual({ d: "guard" });
  });
});

describe("targetPossible", () => {
  it("비울 후보가 모자라거나 받을 트랙이 없으면 고를 수 없다", () => {
    expect(targetPossible(group, 1, guardA)).toBe(true);
    expect(targetPossible(group, 5, guardA)).toBe(false);
    expect(targetPossible(group, 1, { ...guardA, weights: { a: "guard", b: "guard" } })).toBe(false);
    expect(targetPossible(group, 2, { ...guardA, skip: ["b"] })).toBe(true);
    expect(targetPossible(group, 1, { ...guardA, skip: ["b"] })).toBe(false);
    // 지킬 트랙 없이 나머지를 모두 제외하면 음을 받을 트랙이 없다
    expect(targetPossible(["a", "b"], 1, { level: 3, skip: ["a"] })).toBe(false);
  });
});

describe("mergeTargets", () => {
  it("지킬 트랙을 뺀 조합을 모두 세고, 빠지는 음이 적은 순서로 늘어놓는다", () => {
    const r = mergeTargets(full, MOBILE_PROFILE, group, 3, guardA);
    expect(r.total).toBe(6);
    expect(r.ways).toHaveLength(6);
    expect(r.reachable).toBeUndefined();
    expect(r.ways.every((w) => !w.remove.includes("a"))).toBe(true);
    const lost = r.ways.map((w) => w.dropped);
    expect(lost).toEqual([...lost].sort((a, b) => a - b));
    // 추천 조합은 뒤 트랙부터 비우는 조합보다 많이 빼지 않고, 둘 다 게임 출력까지 확인했다
    const back = r.ways.find((w) => w.back)!;
    expect(back.remove).toEqual(["d", "e"]);
    expect(back.checked).toBe(true);
    expect(r.ways[0]!.checked).toBe(true);
    expect(r.ways[0]!.dropped).toBeLessThanOrEqual(back.dropped);
  });

  it("고른 조합을 병합하면 센 수와 같고, 지킨 트랙의 음은 빠지지 않는다", () => {
    for (const choose of ["score", "legacy"] as const) {
      const options: MergeTargetOptions = { ...guardA, choose, trim: true };
      for (const way of mergeTargets(full, MOBILE_PROFILE, group, 2, options).ways.filter((w) => w.checked && !w.kept)) {
        const r = mergeTracksResult(full, MOBILE_PROFILE, targetMerge(group, way.remove, options));
        expect([r.emptied.length, r.dropped.length, r.trimmed.length]).toEqual([way.emptied, way.dropped, way.trimmed]);
        expect(r.song.tracks).toHaveLength(2);
        expect(r.dropped.some((d) => d.trackId === "a")).toBe(false);
      }
    }
  });

  it("쉬는 자리로 모두 옮길 수 있으면 소리가 그대로다", () => {
    // c 뒤에 d가 이어져 1단계로 한 트랙이 된다
    const s = song(full.tracks.filter((t) => t.id !== "e"));
    const options: MergeTargetOptions = { ...guardA, level: 1 };
    const r = mergeTargets(s, MOBILE_PROFILE, ["a", "b", "c", "d"], 3, options);
    expect(r.ways[0]).toMatchObject({ emptied: 1, dropped: 0, checked: true });
    const merged = mergeTracksResult(s, MOBILE_PROFILE, targetMerge(["a", "b", "c", "d"], r.ways[0]!.remove, options)).song;
    expect(merged.tracks).toHaveLength(3);
    expect(gameTimeline(merged, MOBILE_PROFILE, "p1")).toBe(gameTimeline(s, MOBILE_PROFILE, "p1"));
  });

  it("이 단계로 목표까지 못 줄이면 몇 트랙까지 줄일 수 있는지 알린다", () => {
    // e는 c나 d에 겹쳐 1단계로는 못 옮긴다: 5트랙에서 c와 d만 합쳐 4트랙
    expect(mergeTargets(full, MOBILE_PROFILE, group, 3, { ...guardA, level: 1 })).toMatchObject({ total: 6, reachable: expect.any(Number) });
    expect(mergeTargets(full, MOBILE_PROFILE, group, 2, { ...guardA, level: 1 }).reachable).toBeLessThan(5);
    const stuck = song([track("a", "o5c1"), track("b", "o4c1"), track("c", "o3g1")]);
    expect(mergeTargets(stuck, MOBILE_PROFILE, ["a", "b", "c"], 2, { ...guardA, level: 1 }).reachable).toBe(3);
  });

  it("제외한 트랙은 그대로 남고 음을 받지 않는다", () => {
    const options: MergeTargetOptions = { ...guardA, skip: ["b"] };
    const r = mergeTargets(full, MOBILE_PROFILE, group, 3, options);
    expect(r.total).toBe(3);
    expect(targetMerge(group, r.ways[0]!.remove, options).keep).not.toContain("b");
    expect(r.ways.every((w) => !w.remove.includes("b"))).toBe(true);
  });

  it("센 만큼 진행을 알리고, 알리다가 멈추면 그 자리에서 끝난다", () => {
    const seen: MergeTargetProgress[] = [];
    mergeTargets(full, MOBILE_PROFILE, group, 3, guardA, undefined, (p) => seen.push(p));
    expect(seen.slice(0, 7).map((p) => [p.done, p.total, p.ways.length])).toEqual([0, 1, 2, 3, 4, 5, 6].map((n) => [n, 6, n]));
    expect(() =>
      mergeTargets(full, MOBILE_PROFILE, group, 3, guardA, undefined, (p) => {
        if (p.done === 2) throw new Error("stop");
      }),
    ).toThrow("stop");
  });

  it("고를 수 없는 목표면 아무것도 세지 않는다", () => {
    expect(mergeTargets(full, MOBILE_PROFILE, group, 5, guardA)).toEqual({ total: 0, ways: [] });
  });
});
