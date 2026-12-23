import { describe, expect, it } from "vitest";
import type { Song } from "@mmlce/core";
import { nextTrackName } from "../src/lib/trackName";

/** 이름만 보는 시험이라 트랙은 id·이름·연주자만 채운다 */
function songOf(tracks: readonly { id: string; name: string; playerId: string }[]): Song {
  return { tracks } as unknown as Song;
}
const fallback = (n: number) => `트랙 ${n}`;

describe("nextTrackName", () => {
  it("옆 트랙이 '연주자 1-2'면 같은 규칙으로 다음 번호", () => {
    const song = songOf([
      { id: "t1", name: "연주자 1-1", playerId: "p1" },
      { id: "t2", name: "연주자 1-2", playerId: "p1" },
      { id: "t3", name: "연주자 2-1", playerId: "p2" },
    ]);
    expect(nextTrackName(song, "p1", "t1", fallback)).toBe("연주자 1-3");
    expect(nextTrackName(song, "p1", undefined, fallback)).toBe("연주자 1-3");
    expect(nextTrackName(song, "p2", "t3", fallback)).toBe("연주자 2-2");
  });

  it("기본 이름 '트랙 N'도 같은 규칙이고, 이미 있는 이름은 건너뛴다", () => {
    const song = songOf([
      { id: "t1", name: "트랙 1", playerId: "p1" },
      { id: "t2", name: "트랙 2", playerId: "p2" },
    ]);
    expect(nextTrackName(song, "p1", "t1", fallback)).toBe("트랙 3");
  });

  it("옆 트랙 이름이 숫자로 끝나지 않으면 지금까지처럼 '트랙 N'", () => {
    const song = songOf([
      { id: "t1", name: "멜로디", playerId: "p1" },
      { id: "t2", name: "반주", playerId: "p1" },
    ]);
    expect(nextTrackName(song, "p1", "t1", fallback)).toBe("트랙 3");
    expect(nextTrackName(songOf([]), "p1", undefined, fallback)).toBe("트랙 1");
  });
});
