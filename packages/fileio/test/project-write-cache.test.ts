import { describe, expect, it, vi } from "vitest";
import { rat, type Note, type Song } from "@mmlce/core";
import { newSong } from "@mmlce/mml";
import { writeProject } from "../src/index.js";

const savedAt = new Date(0);
const note = (id: string, k: number, pitch = 60): Note => ({ id, start: rat(k, 8), dur: rat(1, 8), pitch, vol: 8, tie: "none" });
/** 아무것도 기억하지 않은 상태로 적은 글 */
async function fresh(song: Song, options = {}): Promise<string> {
  vi.resetModules();
  const io = await import("../src/index.js");
  return io.writeProject(song, { savedAt, ...options });
}

describe("이어서 적을 때 그대로인 트랙을 다시 쓰는 것", () => {
  it("고치고 되돌리고 다른 곡을 적어도 처음부터 적은 글과 같다", async () => {
    const base = newSong({ playerName: "피아노", trackName: "트랙 1" });
    const track = base.tracks[0]!;
    const a: Song = { ...base, tracks: [{ ...track, notes: [note("a", 0), note("b", 1)] }, { ...track, id: "t2", notes: [note("c", 0)] }, { ...track, id: "t3", notes: [] }] };
    // 트랙 하나만 고침, 트랙 차례 바꿈, 같은 음 목록을 두 트랙이 함께 씀
    const b: Song = { ...a, tracks: [{ ...a.tracks[0]!, notes: [note("a", 0, 72), note("b", 1)] }, ...a.tracks.slice(1)] };
    const c: Song = { ...b, tracks: [b.tracks[1]!, b.tracks[0]!, { ...b.tracks[2]!, notes: b.tracks[1]!.notes }] };
    const snapshots = [{ id: "s1", name: "처음", savedAt: "", song: a }];
    for (const [song, options] of [[a, {}], [b, {}], [c, { snapshots }], [b, { snapshots }], [a, {}], [base, {}]] as const) {
      expect(writeProject(song, { savedAt, ...options })).toBe(await fresh(song, options));
    }
  });
});
