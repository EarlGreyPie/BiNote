import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, PC_PROFILE, rat, type GameProfile, type Player, type Song, type Track } from "@mmlce/core";
import { ensembleSummary, parseTrackText, scorePeople, songSpan } from "../src/index.js";

const player = (id: string, canonical: string): Player => ({ id, name: canonical, instrument: { canonical } });
function track(id: string, text: string, own?: string, playerId = "p1"): Track {
  return { id, playerId, name: id, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, ...(own ? { instrument: { canonical: own } } : {}) };
}
function song(tracks: Track[], over: Partial<Song> = {}): Song {
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [player("p1", "piano")], tracks, tempo: [{ at: rat(0), bpm: 120 }], ...over };
}
const shape = (s: Song, profile: GameProfile = MOBILE_PROFILE) => ensembleSummary(s, profile).seats.map((x) => `${x.score}:${x.instrument}${x.prop ? "*" : ""}:${x.tracks.map((t) => t.number).join("")}`);
const kinds = (s: Song, profile: GameProfile = MOBILE_PROFILE) => ensembleSummary(s, profile).notices.map((n) => n.kind);
const ids = ["a", "b", "c", "d", "e", "f"];

describe("ensembleSummary: 자리와 인원", () => {
  it("큰북·심벌즈·실로폰은 혼자 연주하면 첫 트랙만 나서 트랙마다 한 명이다 (2027-01-01 녹음)", () => {
    const three = ["a", "b", "c"].map((id) => track(id, "c4"));
    for (const canonical of ["bass-drum", "cymbal", "xylophone"]) {
      expect(ensembleSummary(song(three, { players: [player("p1", canonical)] }), MOBILE_PROFILE).people).toBe(3);
      expect(shape(song(three, { players: [player("p1", canonical)] }))).toEqual([1, 2, 3].map((n) => `1:${canonical}:${n}`));
      expect([1, 3].map((n) => scorePeople(MOBILE_PROFILE, canonical, n))).toEqual([1, 3]);
    }
    expect(ensembleSummary(song(three), MOBILE_PROFILE).people).toBe(1);
  });
  it("모두 악보 악기여도 첫 연주자는 3트랙까지고, 4번 트랙부터는 한 트랙에 한 명", () => {
    const s = song(ids.map((id) => track(id, "c1")));
    expect(shape(s)).toEqual(["1:piano:123", "1:piano:4", "1:piano:5", "1:piano:6"]);
    expect(ensembleSummary(s, MOBILE_PROFILE)).toMatchObject({ people: 4, props: 0, tracks: 6, notices: [] });
    expect(ensembleSummary(s, MOBILE_PROFILE).seats.map((x) => x.id)).toEqual(["p1", "d", "e", "f"]);
    expect(ensembleSummary(song(s.tracks.slice(0, 3)), MOBILE_PROFILE).people).toBe(1);
  });

  it("자리는 악보 안 차례로 센다: 앞쪽에 빈 트랙이나 다른 악기가 있어도 4번 트랙은 다음 연주자", () => {
    expect(shape(song([track("a", "c1"), track("b", ""), track("c", "c1"), track("d", "c1")]))).toEqual(["1:piano:13", "1:piano:4"]);
    expect(shape(song([track("a", "c1"), track("b", "c1", "flute"), track("c", "c1"), track("d", "c1")]))).toEqual(["1:piano:13", "1:flute:2", "1:piano:4"]);
    const late = ensembleSummary(song([track("a", ""), track("b", ""), track("c", ""), track("d", "c1")]), MOBILE_PROFILE);
    expect(late.seats.map((x) => x.id)).toEqual(["p1"]);
  });

  it("3+1+1+1: 악기를 따로 정한 트랙은 같은 악기여도 한 트랙에 한 명", () => {
    const s = song(ids.map((id, i) => track(id, "c1", i < 3 ? undefined : "flute")));
    expect(shape(s)).toEqual(["1:piano:123", "1:flute:4", "1:flute:5", "1:flute:6"]);
    expect(ensembleSummary(s, MOBILE_PROFILE).people).toBe(4);
  });

  it("1×6: 트랙마다 악기를 정하면 여섯 명이고 자리 id는 트랙 id", () => {
    const s = song(ids.map((id, i) => track(id, "c1", i ? "violin" : undefined)));
    expect(ensembleSummary(s, MOBILE_PROFILE).seats.map((x) => x.id)).toEqual(["p1", "b", "c", "d", "e", "f"]);
  });

  it("악보가 둘이면 악보마다 첫 연주자가 있다", () => {
    const s = song([track("a", "c1"), track("x", "e1", undefined, "p2"), track("y", "g1", "flute", "p2")], { players: [player("p1", "piano"), player("p2", "lute")] });
    expect(shape(s)).toEqual(["1:piano:1", "2:lute:1", "2:flute:2"]);
    expect(ensembleSummary(s, MOBILE_PROFILE).people).toBe(3);
  });

  it("오르골과 축음기는 사람 수에 넣지 않는다", () => {
    const s = song([track("a", "c1"), track("x", "e1", undefined, "p2")], { players: [player("p1", "piano"), player("p2", "music-box")] });
    expect(ensembleSummary(s, MOBILE_PROFILE)).toMatchObject({ people: 1, props: 1 });
  });

  it("음이 없는 악보와 트랙은 세지 않고, 악보 번호는 내보내기 창과 같게 둔다", () => {
    const s = song([track("a", "r1"), track("x", "e1", undefined, "p2"), track("y", "", undefined, "p2")], { players: [player("p1", "piano"), player("p2", "lute")] });
    expect(shape(s)).toEqual(["2:lute:1"]);
    expect(ensembleSummary(song([]), MOBILE_PROFILE)).toMatchObject({ people: 0, seats: [], seconds: 0, bars: 0, notices: [] });
  });

  it("나누는 법을 모르는 게임(PC)은 악보 하나를 한 명으로 센다", () => {
    const s = song([track("a", "c1"), track("b", "e1", "flute")]);
    expect(shape(s, PC_PROFILE)).toEqual(["1:piano:12"]);
  });
});

describe("songSpan: 길이와 템포", () => {
  it("맨 끝 쉼표는 길이에 넣지 않고, 가장 긴 트랙을 따른다", () => {
    expect(songSpan(song([track("a", "c1c1r1"), track("b", "c1")]))).toMatchObject({ end: rat(2), seconds: 4, bars: 2 });
  });

  it("템포가 없으면 t120, 뒤에서 시작하면 처음 t120도 범위에 넣고, 같은 값은 바뀜으로 세지 않는다", () => {
    expect(songSpan(song([track("a", "c1")], { tempo: [] })).tempo).toEqual({ min: 120, max: 120, changes: 0, outside: 0 });
    const tempo = [{ at: rat(1), bpm: 90 }, { at: rat(2), bpm: 90 }, { at: rat(3), bpm: 140 }];
    expect(songSpan(song([track("a", "c1c1c1c1")], { tempo })).tempo).toEqual({ min: 90, max: 140, changes: 2, outside: 0 });
  });

  it("못갖춘마디는 0마디부터 센다", () => {
    const timeSig = [{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 4, unit: 4 }] as Song["timeSig"];
    expect(songSpan(song([track("a", "c4c1")], { timeSig })).bars).toBe(2);
  });
});

describe("ensembleSummary: 알림", () => {
  it("글자 수 초과와 게임 범위 밖 템포", () => {
    const tight = { ...MOBILE_PROFILE, charLimitPerScore: 5 };
    const s = song([track("a", "cdefgab"), track("b", "c1")], { tempo: [{ at: rat(0), bpm: 120 }, { at: rat(1, 2), bpm: 300 }] });
    const r = ensembleSummary(s, tight);
    expect(r.over).toContain("a");
    expect(r.notices.map((n) => n.kind)).toEqual(["chars", "tempo"]);
  });

  it("한도를 넘는 트랙 수, 섞인 장식품 악보, 쓸 수 없는 길이", () => {
    const seven = song([...ids, "g"].map((id) => track(id, "c1")));
    expect(ensembleSummary(seven, MOBILE_PROFILE).notices).toContainEqual({ kind: "tracks", trackId: "a", count: 7, limit: 6 });
    expect(ensembleSummary(song([track("a", "c1"), track("b", "c1", "music-box")]), MOBILE_PROFILE).notices).toEqual([{ kind: "solo", trackIds: ["b"] }]);
    const odd = track("a", "c1");
    const loose = song([{ ...odd, notes: odd.notes.map((n) => ({ ...n, dur: rat(1, 1000) })) }]);
    expect(kinds(loose)).toContain("blocked");
  });

  it("먼저 끝나는 악보는 복사할 때 채우므로 채운 뒤의 길이를 적고, 문제로 알리지 않는다", () => {
    const two = (b: string) => song([track("a", "c1c1"), track("x", b, undefined, "p2")], { players: [player("p1", "piano"), player("p2", "lute")] });
    const r = ensembleSummary(two("c1"), MOBILE_PROFILE);
    expect(r.scores.map((s) => [s.end, s.seconds])).toEqual([[rat(2), 4], [rat(2), 4]]);
    expect([r.filled, r.notices]).toEqual([[2], []]);
    // 이미 함께 끝나거나 눈에 안 보일 만큼만 채우면 말하지 않는다
    for (const same of ["c1c1", "c1c2c4c8c16c32r32"]) expect(ensembleSummary(two(same), MOBILE_PROFILE)).toMatchObject({ filled: [], notices: [] });
    // 악보가 하나면 채울 것이 없다
    expect(ensembleSummary(song([track("a", "c1c1"), track("b", "c1")]), MOBILE_PROFILE).filled).toEqual([]);
  });

  it("실측 전인 것은 알리지 않는다: 연주자끼리 같은 음 겹침", () => {
    expect(kinds(song([track("a", "c1"), track("b", "c1", "flute")]))).toEqual([]);
  });
});

describe("scorePeople: 아직 넣지 않은 트랙까지 센 사람 수", () => {
  it("트랙을 실제로 둔 악보의 자리 수와 같다", () => {
    for (let n = 1; n <= ids.length; n++) expect(scorePeople(MOBILE_PROFILE, "piano", n)).toBe(ensembleSummary(song(ids.slice(0, n).map((id) => track(id, "c1"))), MOBILE_PROFILE).people);
    expect([1, 3, 4, 6].map((n) => scorePeople(MOBILE_PROFILE, "piano", n))).toEqual([1, 1, 2, 4]);
  });
});
