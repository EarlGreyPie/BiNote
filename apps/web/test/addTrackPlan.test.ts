import { describe, expect, it } from "vitest";
import { addPlayer, addTrack, newSong } from "@mmlce/mml";
import { addTrackPlan, lastTrackOf } from "../src/lib/addTrackPlan";
import { scoreGroups } from "../src/lib/scores";

/** 피아노 연주자에 트랙 n개 (악보 하나에 limit개) */
function song(n: number) {
  let s = newSong({ playerName: "피아노", trackName: "트랙 1" });
  for (let i = 2; i <= n; i++) s = addTrack("p1", `트랙 ${i}`).apply(s);
  return s;
}

describe("트랙 더하기 자리와 한도", () => {
  const limit = () => 6;

  it("연주자 끝에 더할 때는 마지막 악보가 찼는지 본다", () => {
    const five = song(5);
    expect(addTrackPlan(five, scoreGroups(five, 6), limit, "p1")).toMatchObject({ score: 1, full: false, limit: 6 });
    const six = song(6);
    expect(addTrackPlan(six, scoreGroups(six, 6), limit, "p1")).toMatchObject({ score: 1, full: true });
    // 7개면 악보 2에 한 개뿐이라 끝에 더해도 안 찼다
    const seven = song(7);
    expect(addTrackPlan(seven, scoreGroups(seven, 6), limit, "p1")).toMatchObject({ score: 2, full: false });
  });

  it("트랙 아래에 더할 때는 그 트랙이 든 악보를 본다", () => {
    const seven = song(7);
    const groups = scoreGroups(seven, 6);
    expect(addTrackPlan(seven, groups, limit, "p1", "t2")).toMatchObject({ after: "t2", score: 1, full: true });
    expect(addTrackPlan(seven, groups, limit, "p1", "t7")).toMatchObject({ after: "t7", score: 2, full: false });
  });

  it("다른 연주자의 트랙을 주면 연주자 끝으로 본다", () => {
    const s = addPlayer("flute", "플루트 1", "트랙 1").apply(song(2));
    const groups = scoreGroups(s, 6);
    const flute = s.tracks.find((t) => t.playerId === "p2")!.id;
    expect(addTrackPlan(s, groups, limit, "p1", flute)).toMatchObject({ after: undefined, score: 1, full: false });
  });

  it("한도는 연주자 악기마다 GameProfile에서 받은 값을 쓴다 (오르골 3)", () => {
    const three = song(3);
    expect(addTrackPlan(three, scoreGroups(three, 3), () => 3, "p1")).toMatchObject({ full: true, limit: 3 });
  });

  it("악보 마지막 트랙", () => {
    const seven = song(7);
    const groups = scoreGroups(seven, 6);
    expect(lastTrackOf(groups, 1)).toBe("t6");
    expect(lastTrackOf(groups, 2)).toBe("t7");
    expect(lastTrackOf(groups, 3)).toBeUndefined();
  });
});
