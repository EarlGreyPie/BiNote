import { rat, type Song } from "@mmlce/core";
import { addTrack, newSong, trackSource } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { read3mle, readMmi, readProject, write3mle, writeMmi, writeProject } from "../src/index.js";

// 1.1.0의 예제 곡에서 시작해 저장한 곡: 트랙에 음은 있는데 원문은 빈 글이다
function blankSong(): Song {
  const song = addTrack("p1", "화음").apply(newSong({ title: "예제에서 시작한 곡", playerName: "피아노", trackName: "멜로디" }));
  const notes = [
    { id: "a", start: rat(0), dur: rat(1, 4), pitch: 60, vol: 8, tie: "none" as const },
    { id: "b", start: rat(1, 4), dur: rat(1, 4), pitch: 64, vol: 8, tie: "none" as const },
  ];
  return { ...song, tracks: song.tracks.map((t, i) => (i === 0 ? { ...t, notes } : t)) };
}

describe("음은 있는데 원문이 빈 .mme", () => {
  it("열면 음에서 코드를 쓰고, .mmi와 .mml로 저장해도 음이 남는다", () => {
    const broken = blankSong();
    expect(trackSource(broken, broken.tracks[0]!).text).toBe("");
    const { song } = readProject(writeProject(broken));
    expect(song.tracks[0]!.notes).toEqual(broken.tracks[0]!.notes);
    expect(trackSource(song, song.tracks[0]!).text).not.toBe("");
    for (const again of [readMmi(writeMmi(song).text).song, read3mle(write3mle(song).text).song]) expect(again.tracks[0]!.notes.map((n) => n.pitch)).toEqual([60, 64]);
  });

  it("곡 버전의 트랙도 같게 읽는다", () => {
    const text = writeProject(blankSong(), { snapshots: [{ id: "s1", name: "완성본", savedAt: "2026-12-23T00:00:00.000Z", song: blankSong() }] });
    const track = readProject(text).snapshots[0]!.song.tracks[0]!;
    expect(track.mml).toBeUndefined();
    expect(track.notes).toHaveLength(2);
  });

  it("음이 없는 빈 트랙의 빈 원문과, 음이 있는 원문은 그대로 둔다", () => {
    const song = newSong({ title: "", playerName: "", trackName: "" });
    expect(readProject(writeProject(song)).song.tracks[0]!.mml).toEqual({ text: "" });
    const written: Song = { ...blankSong(), tracks: blankSong().tracks.map((t, i) => (i === 0 ? { ...t, mml: { text: "o4ce" } } : t)) };
    expect(readProject(writeProject(written)).song.tracks[0]!.mml).toEqual({ text: "o4ce" });
  });
});
