import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, type Song } from "@mmlce/core";
import { parseTrackText, songProfileChange } from "@mmlce/mml";
import { textTimeline } from "../src/lib/analysis";

// 게임을 바꾸면 트랙·템포 객체는 그대로라도 보이는 글이 달라진다: 재생 강조 글 자리도 새 글로 다시 센다
describe("재생 글 자리 캐시와 게임 바꾸기", () => {
  it("모바일 l5ccccc를 PC로 바꾸면 새 글의 토막으로 다시 센다", () => {
    const mml = { text: "l5ccccc" };
    const base = emptySong({ title: "", author: "", profileId: "mobile" });
    const mobile: Song = {
      ...base,
      players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
      tracks: [{ id: "a", playerId: "p1", name: "a", color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText("a", mml, MOBILE_PROFILE.length).notes, spelling: {}, mml }],
    };
    expect(textTimeline(mobile, mobile.tracks[0]!).length).toBe(5);
    const pc = songProfileChange(mobile, "pc").song;
    expect(pc.tracks[0]).toBe(mobile.tracks[0]);
    expect(textTimeline(pc, pc.tracks[0]!).length).toBeGreaterThan(5);
  });
});
