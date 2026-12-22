import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, type Player, type Song, type Track } from "@mmlce/core";
import { findSpreadSpans, gameTimeline, mergeTracksResult, parseTrackText, soundGroups, spreadCandidates, spreadResult } from "../src/index.js";

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };

function track(id: string, text: string, extra: Partial<Track> = {}): Track {
  return { id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, ...extra };
}

function song(tracks: Track[]): Song {
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [piano], tracks };
}

// 3MLE에서 연 트랙은 채널 볼륨 100·팬 64가 적혀 있다. 분산 칸의 "트랙 더하기"로 만든 트랙은 비어 있다
const fromThreeMle = { mix: { volume: 100, pan: 64 } };
const melody = "o5 l8 cdefgab>c< cdefgab>c< cdefgab>c< cdefgab>c<";

describe("채널 볼륨·팬을 적지 않은 트랙은 기본값(100·64)과 같은 소리", () => {
  it("같은 소리 묶음과 게임 시간표가 적지 않은 트랙과 100·64 트랙을 같게 본다", () => {
    const s = song([track("a", melody, fromThreeMle), track("b", "")]);
    const groups = soundGroups(s, MOBILE_PROFILE);
    expect(groups.get("a")).toBe(groups.get("b"));
    const moved = song([track("a", "", fromThreeMle), track("b", melody)]);
    expect(gameTimeline(moved, MOBILE_PROFILE, "p1")).toBe(gameTimeline(s, MOBILE_PROFILE, "p1"));
  });

  it("3MLE 곡에 새로 더한 빈 트랙으로 화음 분산을 할 수 있다", () => {
    const s = song([track("a", melody, fromThreeMle), track("b", "")]);
    expect(spreadCandidates(s, MOBILE_PROFILE, "a").find((c) => c.trackId === "b")?.block).toBeUndefined();
    const spans = findSpreadSpans(s, "a", ["b"]);
    expect(spans.length).toBeGreaterThan(0);
    const r = spreadResult(s, MOBILE_PROFILE, "a", spans.slice(0, 1));
    expect(r.kept).toBeUndefined();
    expect(r.moved).toBeGreaterThan(0);
  });

  it("3MLE 트랙의 음을 새로 더한 트랙으로 병합할 수 있다", () => {
    const s = song([track("a", "o5 c2 r2 d2 r2", fromThreeMle), track("b", "r2 o5 e2 r2 f2")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["b"], remove: ["a"], level: 1 });
    expect(r.emptied).toEqual(["a"]);
  });

  it("값이 정말 다르면 여전히 다른 소리로 막는다", () => {
    const s = song([track("a", melody, fromThreeMle), track("b", "", { mix: { volume: 80, pan: 64 } })]);
    expect(spreadCandidates(s, MOBILE_PROFILE, "a").find((c) => c.trackId === "b")?.block).toBe("sound");
  });
});
