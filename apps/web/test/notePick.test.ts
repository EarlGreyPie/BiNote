import { describe, expect, it } from "vitest";
import { emptySong, rat, type Note, type TimeSigEvent } from "@mmlce/core";
import { beatTester, candidatesOf, chordPlaces, DEFAULT_PICK_FORM, parsePickForm, pickNotes, ruleOf, tiedIds, type PickTrack } from "../src/lib/notePick";

let seq = 0;
const note = (start: [number, number], dur: [number, number], pitch: number, vol = 10, tie: Note["tie"] = "none"): Note => ({
  id: `n${++seq}`,
  start: rat(...start),
  dur: rat(...dur),
  pitch,
  vol,
  tie,
});
const sig = (at: [number, number], beats: number, unit: number): TimeSigEvent => ({ at: rat(...at), beats, unit });

describe("조건으로 음 고르기", () => {
  // 연주자 A: 멜로디(t1) + 화음(t2), 연주자 B: 베이스(t3)
  const mel = [note([0, 1], [1, 4], 72, 12), note([1, 4], [1, 8], 74, 8), note([3, 8], [1, 8], 76, 8, "next"), note([1, 2], [1, 4], 76, 8)];
  const chord = [note([0, 1], [1, 4], 64, 9), note([0, 1], [1, 4], 67, 9), note([1, 4], [1, 4], 79, 9)];
  const bass = [note([0, 1], [1, 2], 40, 11), note([1, 2], [1, 2], 43, 11)];
  const tracks: PickTrack[] = [
    { id: "t1", playerId: "A", notes: mel },
    { id: "t2", playerId: "A", notes: chord },
    { id: "t3", playerId: "B", notes: bass },
  ];
  const song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), tracks: tracks as never, timeSig: [sig([0, 1], 4, 4)] };
  const all = candidatesOf(tracks, new Set());
  const pitches = (ids: string[]) => ids.map((id) => tracks.flatMap((t) => t.notes).find((n) => n.id === id)!.pitch);

  it("조건이 없으면 범위의 음을 모두 고른다", () => {
    expect(pickNotes(song, all, {})).toHaveLength(9);
  });

  it("가장 높은 음: 같은 연주자 트랙끼리, 같은 때 시작하는 음끼리 견준다 (다른 연주자는 따로)", () => {
    // 0: A는 72·64·67 → 72, B는 40 혼자 → 40. 1/4: A는 74·79 → 79. 3/8: 76 혼자. 1/2: A 76 혼자, B 43 혼자
    expect(pitches(pickNotes(song, all, { chord: "top" })).sort()).toEqual([40, 43, 72, 76, 76, 79].sort());
    expect(pitches(pickNotes(song, all, { chord: "bottom" })).sort()).toEqual([40, 43, 64, 74, 76, 76].sort());
    expect(pitches(pickNotes(song, all, { chord: "middle" }))).toEqual([67]);
  });

  it("범위를 한 트랙으로 좁혀도 화음 자리는 악보 전체로 센다", () => {
    const onlyChord = candidatesOf(tracks, new Set(), (t) => (t.id === "t2" ? "all" : undefined));
    // 화음 트랙의 79는 같은 때 멜로디 74보다 높아 가장 높은 음, 64·67은 멜로디 72 아래라 아니다
    expect(pitches(pickNotes(song, onlyChord, { chord: "top" }))).toEqual([79]);
  });

  it("박 위 / 박 사이", () => {
    expect(pitches(pickNotes(song, all, { beat: "off" }))).toEqual([76]);
    expect(pickNotes(song, all, { beat: "on" })).toHaveLength(8);
  });

  it("높이·볼륨·길이 범위는 양 끝을 포함한다", () => {
    expect(pitches(pickNotes(song, all, { pitch: [64, 72] }))).toEqual([72, 64, 67]);
    expect(pitches(pickNotes(song, all, { vol: [11, 12] }))).toEqual([72, 40, 43]);
    expect(pitches(pickNotes(song, all, { minLength: rat(1, 2) }))).toEqual([40, 43]);
    expect(pitches(pickNotes(song, all, { maxLength: rat(1, 8) }))).toEqual([74, 76]);
  });

  it("붙임줄: &로 잇는 음과 이어 받는 음", () => {
    expect(pitches(pickNotes(song, all, { tie: "tied" }))).toEqual([76, 76]);
    expect(pickNotes(song, all, { tie: "untied" })).toHaveLength(7);
  });

  it("조건을 모두 만족해야 한다", () => {
    expect(pitches(pickNotes(song, all, { chord: "top", vol: [0, 9] }))).toEqual([76, 76, 79]);
  });

  it("잠근 트랙은 빼고, 고를 음이 없는 트랙은 후보에서 빠진다", () => {
    const c = candidatesOf(tracks, new Set(["t3"]), (t) => (t.id === "t1" ? new Set([mel[0]!.id]) : new Set()));
    expect([...c.keys()]).toEqual(["t1"]);
    expect(pickNotes(song, c, {})).toEqual([mel[0]!.id]);
  });
});

describe("박 위치", () => {
  it("6/8은 점4분이 한 박, 박자가 바뀐 자리부터 센다", () => {
    const on = beatTester([sig([0, 1], 6, 8), sig([3, 4], 3, 4)]);
    expect(on(rat(0))).toBe(true);
    expect(on(rat(1, 8))).toBe(false);
    expect(on(rat(3, 8))).toBe(true);
    // 6/8 두 마디 = 3/2? 아니고 3/4 자리에서 3/4로 바뀐다
    expect(on(rat(3, 4))).toBe(true);
    expect(on(rat(1))).toBe(true);
    expect(on(rat(9, 8))).toBe(false);
  });

  it("박자표가 없으면 4/4, 첫 박자표가 0보다 뒤면 그 앞은 4/4", () => {
    expect(beatTester([])(rat(1, 4))).toBe(true);
    const on = beatTester([sig([1, 1], 5, 8)]);
    expect(on(rat(1, 4))).toBe(true);
    expect(on(rat(9, 8))).toBe(true);
    expect(on(rat(17, 16))).toBe(false);
  });

  it("셋잇단 자리는 박 사이다", () => {
    expect(beatTester([])(rat(1, 12))).toBe(false);
  });
});

describe("도움 함수", () => {
  it("이어 받는 음은 다른 높이(슬라이드)여도 붙임줄 음이다", () => {
    const a = note([0, 1], [1, 4], 60, 10, "next");
    const b = note([1, 4], [1, 4], 62);
    const c = note([1, 2], [1, 4], 64);
    expect([...tiedIds([a, b, c])].sort()).toEqual([a.id, b.id].sort());
  });

  it("혼자 시작하는 음은 가장 높고 가장 낮은 음", () => {
    const n = note([0, 1], [1, 4], 60);
    expect([...chordPlaces([{ id: "t", playerId: "p", notes: [n] }]).get(n.id)!].sort()).toEqual(["bottom", "top"]);
  });

  it("창 값: 모르는 값은 기본, 범위는 작은 쪽부터, 끈 조건은 빠진다", () => {
    const form = parsePickForm({ pitchOn: true, pitchLow: 80, pitchHigh: 60, volOn: false, minLength: 7, maxLength: 4, tie: "x", chord: "top", beat: "off" }, 15);
    expect(form.minLength).toBe(0);
    expect(ruleOf(form)).toEqual({ pitch: [60, 80], maxLength: rat(1, 4), chord: "top", beat: "off" });
    expect(ruleOf(parsePickForm(undefined, 15))).toEqual({});
    expect(parsePickForm({}, 13).volHigh).toBe(13);
    expect(DEFAULT_PICK_FORM.tie).toBe("any");
  });
});

describe("타악기가 섞인 악보", () => {
  it("가장 높은 음·가장 낮은 음은 가락끼리 정한다. 드럼은 드럼끼리", () => {
    const track = (id: string, canonical: string, pitch: number) => ({ id, playerId: "p", instrument: { canonical }, notes: [{ ...note([0, 1], [1, 4], pitch), id }] });
    const song = { ...emptySong({ title: "", author: "", profileId: "pc" }), tracks: [track("top", "piano", 72), track("low", "piano", 60), track("kick", "drum", 41)] as never };
    const all = new Map(["top", "low", "kick"].map((id) => [id, "all" as const]));
    expect(pickNotes(song, all, { chord: "bottom" })).toEqual(["low", "kick"]);
    expect(pickNotes(song, all, { chord: "middle" })).toEqual([]);
  });
});
