import { describe, expect, it } from "vitest";
import { emptySong, type Song } from "@mmlce/core";
import { readProject, writeProject } from "../src/index.js";

const song: Song = {
  ...emptySong({ title: "t", author: "", profileId: "mobile" }),
  players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
  roles: [{ seat: "p1", who: "얼그레이" }, { seat: "p1#2", who: "파이" }],
};

describe("프로젝트: 맡을 사람", () => {
  it("저장했다 열어도 그대로이고, 정하지 않은 곡에는 칸을 적지 않는다", () => {
    const text = writeProject(song);
    const read = readProject(text);
    expect(read.diagnostics).toEqual([]);
    expect(read.song.roles).toEqual(song.roles);
    const { roles: _, ...bare } = song;
    expect(writeProject(bare)).not.toContain("roles");
  });

  it("모양이 틀린 줄은 버리고 나머지를 연다", () => {
    const raw = JSON.parse(writeProject(song)) as { song: { roles: unknown } };
    raw.song.roles = [{ seat: "p1", who: "얼그레이" }, { seat: 3, who: "x" }, null, { seat: "p1#2" }];
    expect(readProject(JSON.stringify(raw)).song.roles).toEqual([{ seat: "p1", who: "얼그레이" }]);
    raw.song.roles = "x";
    expect(readProject(JSON.stringify(raw)).song.roles).toBeUndefined();
  });
});
