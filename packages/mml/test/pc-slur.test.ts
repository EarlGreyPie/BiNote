import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, PC_PROFILE, isPending, joinsPitches, planSlides, rat, type GameProfile, type Note, type Song } from "@mmlce/core";
import { validateSong } from "../src/index.js";

const note = (id: string, at: number, pitch: number, tie = false): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch, vol: 12, tie: tie ? "next" : "none" });

const song = (profile: GameProfile, notes: Note[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: profile.id }),
  tempo: [{ at: rat(0), bpm: 120 }],
  players: [{ id: "p1", name: "p", instrument: { canonical: "violin" } }],
  tracks: [{ id: "t1", playerId: "p1", name: "t", color: "", role: "free", mute: false, solo: false, notes, spelling: {} }],
});

const codes = (profile: GameProfile, notes: Note[]) =>
  validateSong(song(profile, notes), profile)
    .filter((d) => d.code === "slur-restrike" || d.code === "tie-across-boundary")
    .map((d) => [d.code, d.noteId]);

describe("PC 마비노기: 높이가 다른 음의 &(슬러)", () => {
  it("PC만 이어지지 않는다고 보고, 실측 전으로 표시한다", () => {
    expect(joinsPitches(MOBILE_PROFILE)).toBe(true);
    expect(joinsPitches(PC_PROFILE)).toBe(false);
    expect(isPending(PC_PROFILE, "tieBendLimit")).toBe(true);
    expect(PC_PROFILE.pending.filter((p) => p.key === "tieBendLimit")).toHaveLength(1);
  });

  it("곡 검사가 다른 음 &만 앞 음에서 알린다. 같은 음 &와 떨어진 음은 아니다", () => {
    const notes = [note("a", 0, 60, true), note("b", 1, 62), note("c", 2, 62, true), note("d", 3, 62, true), note("e", 5, 64)];
    expect(codes(PC_PROFILE, notes)).toEqual([["slur-restrike", "a"]]);
    expect(codes(MOBILE_PROFILE, notes).filter(([c]) => c === "slur-restrike")).toEqual([]);
  });

  it("PC에서는 음색 경계 경고 대신 이 알림만 낸다", () => {
    const notes = [note("a", 0, 59, true), note("b", 1, 74)];
    expect(codes(MOBILE_PROFILE, notes)).toEqual([["tie-across-boundary", "a"]]);
    expect(codes(PC_PROFILE, notes)).toEqual([["slur-restrike", "a"]]);
  });

  it("미끄러짐은 PC 곡에서 만들지 않고 건너뛴 수로 알린다", () => {
    const run = (profile: GameProfile) => {
      const notes = [note("a", 0, 60), note("b", 1, 64)];
      let k = 0;
      return planSlides(song(profile, notes), notes, { kind: "between", path: "chromatic", direction: "down", semitones: 2, length: rat(1, 16), instrumentOf: () => "violin" }, profile, () => `s${++k}`);
    };
    expect(run(MOBILE_PROFILE)).toMatchObject({ made: 1, skipped: { bend: 0 } });
    expect(run(PC_PROFILE)).toMatchObject({ made: 0, skipped: { bend: 1 } });
  });
});
