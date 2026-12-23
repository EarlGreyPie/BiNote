import { describe, expect, it } from "vitest";
import { readProject, writeProject } from "../src/index.js";

// 원문 셈(TrackText.count) 칸이 없는 옛 PC 파일: 그때 앱은 원문을 곡 게임의 틱 셈으로 읽었다
function file(profileId: string, mml: Record<string, unknown>): string {
  return JSON.stringify({
    format: "mmlce",
    version: 1,
    savedAt: "2026-11-28T00:00:00.000Z",
    song: {
      meta: { title: "", author: "", profileId },
      tempo: [{ at: { n: 0, d: 1 }, bpm: 120 }],
      timeSig: [{ at: { n: 0, d: 1 }, num: 4, den: 4 }],
      markers: [],
      players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
      tracks: [{ id: "t1", playerId: "p1", name: "", color: "#4477aa", role: "free", mute: false, solo: false, notes: [], spelling: {}, mml }],
      sources: [],
    },
  });
}

describe("원문 셈: 옛 PC 파일 옮기기", () => {
  it("칸이 없는 옛 PC 파일의 원문은 곡 게임의 틱 셈(384)으로 읽는다", () => {
    const read = readProject(file("pc", { text: "l7cccccccr1t120" }));
    expect(read.song.tracks[0]!.mml).toEqual({ text: "l7cccccccr1t120", count: 384 });
  });

  it("모바일 곡에서 칸이 없으면 분수 셈 그대로", () => {
    const read = readProject(file("mobile", { text: "l7ccc" }));
    expect(read.song.tracks[0]!.mml).toEqual({ text: "l7ccc" });
  });

  it("PC 곡의 분수 셈 원문은 count 0으로 적고, 다시 열면 분수 셈 그대로", () => {
    const first = readProject(file("pc", { text: "l5cc", count: 0 }));
    expect(first.song.tracks[0]!.mml).toEqual({ text: "l5cc" });
    const again = readProject(writeProject(first.song));
    expect(again.song.tracks[0]!.mml).toEqual({ text: "l5cc" });
    expect(writeProject(first.song)).toContain('"count": 0');
  });

  it("틱 셈 원문은 저장하고 다시 열어도 같은 셈", () => {
    const read = readProject(file("pc", { text: "l7c", count: 384 }));
    expect(readProject(writeProject(read.song)).song.tracks[0]!.mml).toEqual({ text: "l7c", count: 384 });
  });
});
