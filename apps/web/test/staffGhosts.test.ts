import { emptySong, MOBILE_PROFILE, rat, staffBars, type Note, type Song, type Track } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import type { RecordGhost } from "../src/lib/recordPlan";
import { staffGhosts } from "../src/lib/record/staffGhosts";
import { staffGeom } from "../src/lib/staffLayout";
import { staffRows, type StaffStyle } from "../src/lib/staffRows";

const VOL = { min: 0, max: 15 };
const note = (id: string, pitch: number): Note => ({ id, start: rat(0), dur: rat(1), pitch, vol: 10, tie: "none" });
const track = (id: string, notes: Note[]): Track => ({ id, playerId: "p", name: id, color: "#000", role: "melody", mute: false, solo: false, notes }) as unknown as Track;
const songOf = (instrument: string, ...tracks: Track[]): Song => ({ ...emptySong({ title: "", author: "" } as never), players: [{ id: "p", name: "악보", instrument: { canonical: instrument } }], tracks }) as Song;
const ghost = (pitch: number, trackId = "a"): RecordGhost => ({ start: rat(1, 4), dur: rat(1, 4), pitch, kind: "other", trackId });

/** 음마다 [단 번호, 맨 윗줄에서 내려온 칸 수(줄·칸 하나씩), 덧줄 수, 임시표] */
function placed(song: Song, ghosts: RecordGhost[], shown = song.tracks.map((x) => x.id), style: StaffStyle = {}) {
  const bars = staffBars(song);
  const rows = staffRows(song, shown, bars, new Map(), VOL, MOBILE_PROFILE.soundingOctave, [], undefined, undefined, undefined, style);
  const geom = staffGeom(rows);
  return staffGhosts(song, rows, geom, bars, ghosts, MOBILE_PROFILE.soundingOctave, style).map((g) => {
    const steps = geom.staveY.map((y) => (g.y - y - 40) / 5);
    const row = steps.reduce((best, s, i) => (Math.abs(s - 4) < Math.abs(steps[best]! - 4) ? i : best), 0);
    return [row, steps[row], g.ledgers.length, g.accidental];
  });
}

describe("오선보에 겹쳐 보이는 다른 녹음의 음", () => {
  it("한 단 악기: 높은음자리표 맨 윗줄 F5, 맨 아랫줄 E4, 가온 도는 덧줄 하나, 조표에 없는 음은 임시표", () => {
    const song = songOf("lute", track("a", [note("n", 72)]));
    expect(placed(song, [ghost(77), ghost(64), ghost(60), ghost(78)])).toEqual([
      [0, 0, 0, ""],
      [0, 8, 0, ""],
      [0, 10, 1, ""],
      [0, 0, 0, "♯"],
    ]);
  });

  it("기타는 그린 악보처럼 한 옥타브 높여 놓는다", () => {
    expect(placed(songOf("folk-guitar", track("a", [note("n", 52)])), [ghost(65)])).toEqual([[0, 0, 0, ""]]);
  });

  it("큰보표: 트랙이 하나면 음 높이로, 둘이면 들어갈 트랙의 단에", () => {
    expect(placed(songOf("piano", track("a", [note("n", 72)])), [ghost(77), ghost(57)])).toEqual([
      [0, 0, 0, ""],
      [1, 0, 0, ""],
    ]);
    const two = songOf("piano", track("a", [note("n", 76)]), track("b", [note("m", 48)]));
    expect(placed(two, [ghost(64, "a"), ghost(57, "b"), ghost(57, "a")]).map((x) => x[0])).toEqual([0, 1, 0]);
  });

  it("8va·8vb 꺾쇠 안에서는 그 단의 음과 같은 자리에 놓는다 (Codex #674)", () => {
    const all = ["a", "b"];
    const flute = songOf("flute", track("a", [{ ...note("n", 84), dur: rat(1, 2), ottava: 1 }, { ...note("m", 84), start: rat(1, 2), dur: rat(1, 2) }]));
    const late = { ...ghost(84), start: rat(1, 2) };
    const [inside, after] = placed(flute, [ghost(84), late], all, { noteMarks: true });
    // 플루트의 적는 높이에서 한 옥타브(7칸) 아래. 꺾쇠가 끝난 뒤와 표기를 끈 화면은 그대로
    expect(Number(inside![1]) - Number(after![1])).toBe(7);
    expect(placed(flute, [ghost(84), late], all)).toEqual([after, after]);
    // 큰보표는 음이 놓인 단의 꺾쇠만 따른다
    const piano = songOf("piano", track("a", [{ ...note("n", 96), ottava: 1 }]), track("b", [note("m", 48)]));
    const [up, down] = placed(piano, [ghost(96, "a"), ghost(48, "b")], all, { noteMarks: true });
    expect(up).toEqual(placed(piano, [ghost(84, "a")], all)[0]);
    expect(down).toEqual(placed(piano, [ghost(48, "b")], all)[0]);
  });

  it("화면에 없는 트랙의 음은 그리지 않는다", () => {
    expect(placed(songOf("lute", track("a", [note("n", 72)]), track("b", [note("m", 72)])), [ghost(72, "b")], ["a"])).toEqual([]);
  });
});
