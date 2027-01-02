import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, PC_PROFILE, type Song, type Track } from "@mmlce/core";
import { mergeTracksResult, parseTrackText } from "@mmlce/mml";
import { barViewNotes, mergeListenSong } from "../src/lib/chordTools";
import { defaultMergeWeights, guessParts, mergeLoss, parseMergeChoose, parseMergeTrim, trimmedPercent, trimmedTail } from "../src/lib/mergeReport";

const track = (id: string, text: string, extra: Partial<Track> = {}): Track => ({ id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, ...extra });
const song = (tracks: Track[]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }], tracks });
const ids = ["a", "b", "c"];

describe("병합 칸 셈 (mergeScore)", () => {
  it("기억한 값: 고르는 법은 점수가 처음 값, 끝 줄이기는 켬이 처음 값", () => {
    expect([null, "score", "legacy", "x"].map(parseMergeChoose)).toEqual(["score", "score", "legacy", "score"]);
    expect([null, "1", "0"].map(parseMergeTrim)).toEqual([true, true, false]);
  });

  it("처음 중요도는 트랙 역할을 따른다", () => {
    const s = song([track("a", "c1", { role: "melody" }), track("b", "c1", { role: "bass" }), track("c", "c1")]);
    expect(defaultMergeWeights(s, ids)).toEqual({ a: "guard", b: "high", c: "normal" });
  });

  it("맨 위·맨 아래 음을 가장 자주 맡는 트랙을 선율·베이스로 어림한다", () => {
    expect(guessParts(song([track("a", "o4 e4 f4 g4 e4"), track("b", "o3 c1"), track("c", "o5 c2 d2")]), ids)).toEqual({ melody: "c", bass: "b" });
    expect(guessParts(song([track("a", "c1")]), ["a"])).toEqual({});
  });

  it("빠지는 음을 맨 위·맨 아래·음 이름째 사라짐으로 센다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o3 c1"), track("c", "o4 e1")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 3 });
    const loss = mergeLoss(s, r, ids);
    expect([loss.top, loss.bottom, loss.other]).toEqual([0, 0, 1]);
    expect([...loss.reasons.values()]).toEqual(["middle"]);
  });

  it("줄어드는 끝부분을 듣기와 마디 그림에 넣는다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o4 e2&e8 r4."), track("c", "r2 o4 g2")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 3, choose: "score", trim: true });
    expect(r.trimmed).toHaveLength(1);
    expect(trimmedPercent(r.trimmed[0]!)).toBe(20);
    expect(trimmedTail(r.trimmed[0]!).map((n) => [n.start, n.dur])).toEqual([[{ n: 1, d: 2 }, { n: 1, d: 8 }]]);
    const heard = mergeListenSong(s, r, ids, "dropped", true);
    expect(heard.tracks.map((t) => t.notes.length)).toEqual([0, 1, 0]);
    const view = barViewNotes(s, r, ids, { from: { n: 0, d: 1 }, to: { n: 1, d: 1 } });
    expect(view.notes.map((n) => [n.trackId, n.kind, n.cut])).toEqual([["a", "own", undefined], ["b", "own", undefined], ["b", "own", 0.5], ["c", "moved", undefined]]);
  });

  it("드럼은 맨 위·맨 아래와 선율·베이스를 세지 않고, 옥타브가 다른 부위를 겹친 음으로 적지 않는다", () => {
    const drum = (tracks: Track[]): Song => ({ ...song(tracks), meta: { ...song([]).meta, profileId: "pc" }, players: [{ id: "p1", name: "드럼", instrument: { canonical: "drum" } }] });
    const s = drum([track("a", "o3 l4 aaaa"), track("b", "o2 a8")]);
    expect(guessParts(s, ["a", "b"])).toEqual({});
    const r = mergeTracksResult(s, PC_PROFILE, { keep: ["a"], remove: ["b"], level: 3 });
    const loss = mergeLoss(s, r, ["a", "b"]);
    expect([loss.top, loss.bottom, loss.other, ...loss.reasons.values()]).toEqual([0, 0, 1, "room"]);
  });
});
