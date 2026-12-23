import { afterEach, describe, expect, it } from "vitest";
import { type Song } from "@mmlce/core";
import {
  addPlayer,
  addTrack,
  appendSong,
  duplicateTrack,
  newSong,
  newTrackColor,
  paintByScore,
  paintScoreColors,
  paintSixColors,
  SCORE_TONE_COLORS,
  scoreTone,
  setScoreTone,
  setScoreTones,
  TRACK_COLORS,
  withScoreTone,
} from "../src/index.js";

afterEach(() => setScoreTones(false));

const base = () => newSong({ playerName: "피아노", trackName: "트랙 1" });
/** 연주자 n명, 연주자마다 트랙 k개를 명령으로 만든 곡 */
function build(players: number, tracks: number): Song {
  let s = base();
  for (let p = 1; p < players; p++) s = addPlayer("piano", `악보 ${p + 1}`, "트랙 1").apply(s);
  for (const player of s.players) for (let k = 1; k < tracks; k++) s = addTrack(player.id, `트랙 ${k + 1}`).apply(s);
  return s;
}
const colorsOf = (s: Song, playerId: string) => s.tracks.filter((t) => t.playerId === playerId).map((t) => t.color);

describe("24색 표", () => {
  it("값이 고정이고 톤 0은 기본 6색 그대로다 (파일에 저장되는 값이라 바꾸면 안 된다)", () => {
    expect(SCORE_TONE_COLORS[0]).toEqual(TRACK_COLORS);
    expect(SCORE_TONE_COLORS).toEqual([
      ["#4f8cff", "#ff7a59", "#2bb673", "#b061ff", "#f2b705", "#00b8d9"],
      ["#94bafd", "#febfaf", "#92d6ac", "#cba4fe", "#ffe9be", "#93dbef"],
      ["#2b5fc1", "#c35135", "#0b834f", "#7f37c1", "#b78b11", "#00869f"],
      ["#736ae7", "#d87902", "#019e93", "#d82793", "#a0bd2c", "#359cd9"],
    ]);
    expect(new Set(SCORE_TONE_COLORS.flat()).size).toBe(24);
  });
});

describe("새 트랙 색 (newTrackColor)", () => {
  it("실험실을 끄면 예전 규칙: 악보마다 같은 6색", () => {
    const s = build(2, 3);
    expect(colorsOf(s, "p1")).toEqual(TRACK_COLORS.slice(0, 3));
    expect(colorsOf(s, "p2")).toEqual(TRACK_COLORS.slice(0, 3));
  });

  it("악보가 하나인 곡은 켜도 지금과 똑같은 6색", () => {
    setScoreTones(true);
    expect(colorsOf(build(1, 6), "p1")).toEqual([...TRACK_COLORS]);
  });

  it("켜면 악보 2는 연한 톤, 악보 3은 진한 톤, 악보 4는 사이 색이고 색 차례는 악보 차례만큼 밀린다", () => {
    setScoreTones(true);
    const s = build(4, 2);
    expect(colorsOf(s, "p1")).toEqual([TRACK_COLORS[0], TRACK_COLORS[1]]);
    expect(colorsOf(s, "p2")).toEqual([SCORE_TONE_COLORS[1]![1], SCORE_TONE_COLORS[1]![2]]);
    expect(colorsOf(s, "p3")).toEqual([SCORE_TONE_COLORS[2]![2], SCORE_TONE_COLORS[2]![3]]);
    expect(colorsOf(s, "p4")).toEqual([SCORE_TONE_COLORS[3]![3], SCORE_TONE_COLORS[3]![4]]);
  });

  it("6트랙 꽉 찬 악보도 6색을 다 쓰고, 악보 다섯째부터 톤을 다시 돈다", () => {
    setScoreTones(true);
    const s = build(5, 6);
    for (const p of s.players) expect(new Set(colorsOf(s, p.id)).size).toBe(6);
    expect(scoreTone(s, "p5")).toBe(0);
    // 다섯째 악보는 톤이 같은 악보 1과 색 차례가 달라 첫 트랙 색이 갈린다
    expect(colorsOf(s, "p5")[0]).toBe(TRACK_COLORS[4]);
  });

  it("직접 고른 색만 있는 악보는 안 쓰는 톤을 받는다", () => {
    setScoreTones(true);
    let s = build(2, 1);
    s = { ...s, tracks: s.tracks.map((t) => (t.playerId === "p2" ? { ...t, color: "#123456", colorPinned: true } : t)) };
    expect(scoreTone(s, "p2")).toBeUndefined();
    expect(newTrackColor(s, "p2")).toBe(SCORE_TONE_COLORS[1]![1]);
  });

  it("트랙 복제도 그 악보 톤에서 안 쓴 색", () => {
    setScoreTones(true);
    const s = build(2, 1);
    const dup = duplicateTrack(s.tracks.find((t) => t.playerId === "p2")!.id, "복제").apply(s);
    expect(colorsOf(dup, "p2")).toEqual([SCORE_TONE_COLORS[1]![1], SCORE_TONE_COLORS[1]![2]]);
  });
});

describe("악보마다 칠하기", () => {
  it("paintByScore: 악보 1은 6색 그대로, 직접 고른 색 유지, colorsKept, 두 번 불러도 같다", () => {
    const s0 = build(3, 2);
    const s: Song = { ...s0, tracks: s0.tracks.map((t, i) => (i === 3 ? { ...t, color: "#123456", colorPinned: true } : t)) };
    const once = paintByScore(s);
    expect(once.colorsKept).toBe(true);
    expect(colorsOf(once, "p1")).toEqual([TRACK_COLORS[0], TRACK_COLORS[1]]);
    expect(colorsOf(once, "p2")).toEqual([SCORE_TONE_COLORS[1]![1], "#123456"]);
    expect(colorsOf(once, "p3")).toEqual([SCORE_TONE_COLORS[2]![2], SCORE_TONE_COLORS[2]![3]]);
    expect(paintByScore(once)).toEqual(once);
  });

  it("6색으로 다시 칠하기와 톤 바꾸기 (색 차례는 그대로)", () => {
    const toned = paintByScore(build(2, 2));
    expect(colorsOf(paintSixColors(toned), "p2")).toEqual([TRACK_COLORS[0], TRACK_COLORS[1]]);
    expect(colorsOf(withScoreTone(toned, "p2", 3), "p2")).toEqual([SCORE_TONE_COLORS[3]![1], SCORE_TONE_COLORS[3]![2]]);
  });

  it("명령은 실행 취소 한 칸이고, 바뀔 것이 없으면 곡을 그대로 돌려준다", () => {
    const s = build(2, 2);
    const cmd = paintScoreColors();
    const painted = cmd.apply(s);
    expect(colorsOf(painted, "p2")[0]).toBe(SCORE_TONE_COLORS[1]![1]);
    expect(cmd.invert(s).apply(painted)).toBe(s);
    expect(paintScoreColors().apply(painted)).toBe(painted);
    const tone = setScoreTone("p2", 2);
    expect(scoreTone(tone.apply(painted), "p2")).toBe(2);
  });
});

describe("다른 곡 더하기 (appendSong)", () => {
  it("켜면 더하는 악보의 톤이 겹치지 않게 안 쓰는 톤으로 옮긴다 (색 차례는 그대로)", () => {
    setScoreTones(true);
    const host = build(1, 2);
    const other = build(1, 3);
    const merged = appendSong(other).apply(host);
    expect(colorsOf(merged, "p2")).toEqual(SCORE_TONE_COLORS[1]!.slice(0, 3));
  });

  it("끄면 예전처럼 더하는 곡 색 그대로", () => {
    const merged = appendSong(build(1, 2)).apply(build(1, 2));
    expect(colorsOf(merged, "p2")).toEqual(TRACK_COLORS.slice(0, 2));
  });
});
