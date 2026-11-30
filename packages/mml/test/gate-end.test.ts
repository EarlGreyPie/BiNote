import { describe, expect, it } from "vitest";
import { cmp, emptySong, MOBILE_PROFILE, PC_PROFILE, planGate, rat, type Song } from "@mmlce/core";
import { parseTrackText, scoreEnd, setTrackNotes, setTracksNotes } from "../src/index.js";

/** Codex: 짧게 끊기로 트랙 마지막 음을 끊어도 트랙(악보) 길이는 그대로 */
function songOf(text: string, withText: boolean): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "t", color: "", role: "free", mute: false, solo: false, notes: parseTrackText("t1", { text }).notes, spelling: {}, ...(withText ? { mml: { text } } : {}) }],
  };
}

describe("짧게 끊기 뒤 트랙 길이", () => {
  for (const [text, withText, end] of [["c1", false, rat(1)], ["c1", true, rat(1)], ["c1r1t120", true, rat(2)]] as const) {
    it(`${text} (원문 ${withText ? "있음" : "없음"}) 50% 끊어도 길이 ${end.n}/${end.d}`, () => {
      const s = songOf(text, withText);
      const r = planGate(s, s.tracks[0]!.notes, { length: { kind: "ratio", percent: 50 }, scope: "all", canWrite: () => true }, MOBILE_PROFILE);
      const after = setTracksNotes(r.changes, "끊기", "hold").apply(s);
      expect(after.tracks[0]!.notes[0]!.dur).toEqual(rat(1, 2));
      expect(scoreEnd(after.tracks, undefined, MOBILE_PROFILE.length)).toEqual(end);
    });
  }
});

describe("Codex: PC로 바꾼 분수 자리 곡의 끝 쉼표", () => {
  it("모바일 c5r1t120을 PC로 바꾸고 높이만 올려도 끝 쉼표 마디가 남는다", () => {
    const text = "c5r1t120";
    const base = songOf(text, true);
    const s: Song = { ...base, meta: { ...base.meta, profileId: "pc" } };
    const before = scoreEnd(s.tracks, undefined, PC_PROFILE.length);
    const notes = s.tracks[0]!.notes.map((n) => ({ ...n, pitch: n.pitch + 1 }));
    const after = setTrackNotes("t1", notes).apply(s);
    expect(after.tracks[0]!.notes[0]!.start).toEqual(rat(0));
    expect(after.tracks[0]!.notes[0]!.dur).toEqual(rat(1, 5));
    expect(scoreEnd(after.tracks, undefined, PC_PROFILE.length)).toEqual(before);
    expect(cmp(before, rat(1))).toBeGreaterThan(0);
  });
});
