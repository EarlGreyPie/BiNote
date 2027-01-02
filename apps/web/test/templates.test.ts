import { describe, expect, it } from "vitest";
import { getProfile, rat, DEFAULT_PROFILE, type Song } from "@mmlce/core";
import { addPlayer, newSong } from "@mmlce/mml";
import { readProject } from "@mmlce/fileio";
import { addTrackFromTemplate, builtInTemplates, songFromTemplate, songTemplateOf, templateFileName, templateText, trackTemplateOf } from "../src/lib/templates";

function sample(): Song {
  let s = newSong({ title: "곡", playerName: "기타", trackName: "멜로디", canonical: "guitar" });
  s = addPlayer("piano", "피아노", "반주").apply(s);
  return {
    ...s,
    tempo: [{ at: rat(0), bpm: 90 }, { at: rat(4), bpm: 120 }],
    timeSig: [{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 3, unit: 4 }, { at: rat(5), beats: 4, unit: 4 }],
    keys: [{ at: rat(0), fifths: 2 }, { at: rat(3), fifths: 0 }],
    markers: [{ id: "m1", at: rat(1), label: "A" }, { id: "m2", at: rat(2), label: "할 일", kind: "memo" }],
    tracks: s.tracks.map((t, k) => ({ ...t, role: k === 0 ? "melody" : "harmony", notes: [{ id: `n${k}`, start: rat(0), dur: rat(1, 4), pitch: 60, vol: 8, tie: "none" as const }], mml: { text: "c" } })),
    sources: [{ id: "a", kind: "audio", fileName: "x.wav", offsetSec: 0 }],
  };
}

describe("곡 템플릿", () => {
  it("음·원문·원곡·작업 메모를 빼고 곡 처음의 템포·박자(못갖춘마디째)·조표만 남긴다", () => {
    const tpl = songTemplateOf(sample(), { markers: false });
    expect(tpl.tracks.every((t) => t.notes.length === 0 && t.mml === undefined)).toBe(true);
    expect(tpl.tracks.map((t) => [t.name, t.role])).toEqual([["멜로디", "melody"], ["반주", "harmony"]]);
    expect(tpl.players.map((p) => p.instrument.canonical)).toEqual(["guitar", "piano"]);
    expect(tpl.tempo).toEqual([{ at: rat(0), bpm: 90 }]);
    expect(tpl.timeSig).toHaveLength(2);
    expect(tpl.keys).toEqual([{ at: rat(0), fifths: 2 }]);
    expect(tpl.markers).toEqual([]);
    expect(tpl.sources).toEqual([]);
    expect(tpl.meta.title).toBe("");
  });

  it("구조 마커는 고르면 넣고, 작업 메모는 넣지 않는다", () => {
    expect(songTemplateOf(sample(), { markers: true }).markers.map((m) => m.label)).toEqual(["A"]);
  });

  it("템플릿 글은 템플릿 표시가 달린 프로젝트로 읽히고, 새 곡은 음 없이 그대로 시작한다", () => {
    const text = templateText("song", "합주", songTemplateOf(sample(), { markers: false }));
    const read = readProject(text);
    expect(read.template).toEqual({ kind: "song", name: "합주" });
    const fresh = songFromTemplate(read.song);
    expect(fresh.tracks).toHaveLength(2);
    expect(fresh.tempo[0]!.bpm).toBe(90);
  });

  it("기본 템플릿: 독주와 2-4인 합주", () => {
    const list = builtInTemplates({ profileId: DEFAULT_PROFILE.id, solo: "독주", ensemble: (n) => `${n}인`, playerName: (n) => `악보 ${n}`, trackName: "트랙 1" });
    expect(list.map((x) => x.song.players.length)).toEqual([1, 2, 3, 4]);
    expect(list.every((x) => x.builtIn && x.song.tracks.length === x.song.players.length)).toBe(true);
  });

  it("파일 이름에 못 쓰는 글자는 바꾼다", () => {
    expect(templateFileName('a/b:c?', ".mme")).toBe("a_b_c_.mme");
  });
});

describe("트랙 템플릿", () => {
  it("트랙 하나를 실제로 쓰는 악기와 함께 남기고, 다른 악보에 더하면 그 악기를 트랙 악기로 준다", () => {
    const s = sample();
    const tpl = trackTemplateOf(s, s.tracks[0]!.id)!;
    expect(tpl.tracks).toHaveLength(1);
    expect(tpl.tracks[0]!.instrument?.canonical).toBe("guitar");
    const r = addTrackFromTemplate(s, s.players[1]!.id, tpl, getProfile(DEFAULT_PROFILE.id), "더하기")!;
    const next = r.command.apply(s);
    const added = next.tracks.find((t) => !s.tracks.some((o) => o.id === t.id))!;
    expect(added.playerId).toBe(s.players[1]!.id);
    expect(added.name).toBe("멜로디");
    expect(added.role).toBe("melody");
    expect(added.instrument?.canonical).toBe("guitar");
    expect(added.notes).toEqual([]);
    // 같은 악기 악보에 더하면 트랙 악기를 따로 적지 않는다
    const same = addTrackFromTemplate(s, s.players[0]!.id, tpl, getProfile(DEFAULT_PROFILE.id), "더하기")!.command.apply(s);
    expect(same.tracks.find((t) => !s.tracks.some((o) => o.id === t.id))!.instrument).toBeUndefined();
    // 실행 취소는 더하기 전 곡으로
    expect(r.command.invert(s).apply(next)).toBe(s);
  });
});
