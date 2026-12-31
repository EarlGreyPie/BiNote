import { cutMarkers, emptySong, rat, sectionMarkers, structureMarkers, type Song } from "@mmlce/core";
import { parseTrackText, setCheckMarkers, setMarker, setMarkerCut, setMarkerMemo, songSections } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { readMmi, readProject, writeMmi, writeProject } from "../src/index.js";

/** 연주 누락음 고치기의 "표시만"이 넣는 표시 마커 */
function base(): Song {
  const notes = parseTrackText("t", { text: "o4c1d1e1f1g1a1b1c1" }).notes;
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p", name: "p", instrument: { canonical: "piano" } }],
    tracks: [{ id: "t", playerId: "p", name: "t", color: "#000", role: "free", mute: false, solo: false, notes, spelling: {} }],
    tempo: [{ at: rat(0), bpm: 120 }],
    timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
    markers: [{ id: "m1", at: rat(4), label: "후렴" }],
  };
}
const marks = [
  { at: rat(9, 4), label: "누락 바이올린 9/8" },
  { at: rat(5), label: "아슬아슬 바이올린 8/8" },
];
const labels = (s: Song) => s.markers.map((m) => `${m.id}:${m.label}`);

describe("표시 마커", () => {
  it("넣으면 자리순으로 들어가고, 다시 넣으면 바뀌고, 빈 목록이면 지운다. 사용자 마커는 그대로다", () => {
    const s = setCheckMarkers(marks).apply(base());
    expect(labels(s)).toEqual(["m2:누락 바이올린 9/8", "m1:후렴", "m3:아슬아슬 바이올린 8/8"]);
    expect(labels(setCheckMarkers(marks.slice(1)).apply(s))).toHaveLength(2);
    expect(setCheckMarkers([]).apply(s).markers).toEqual(base().markers);
    const plain = base();
    expect(setCheckMarkers([]).apply(plain)).toBe(plain);
  });

  it("구간 이름과 악보책 나눌 자리로 쓰지 않는다", () => {
    const s = setCheckMarkers(marks).apply(base());
    expect(sectionMarkers(s.markers).map((m) => m.label)).toEqual(["후렴"]);
    expect(structureMarkers(s.markers)).toHaveLength(3);
    expect(songSections(s)).toEqual(songSections(base()));
    // 표시 마커 자리에 나눌 자리를 넣으면 새 마커가 생기고 표시 마커는 그대로다
    const cut = setMarkerCut(undefined, rat(5), true, ["나눌 자리"]).apply(s);
    expect(cutMarkers(cut.markers).map((m) => m.label)).toEqual(["나눌 자리"]);
    expect(cut.markers.filter((m) => m.check)).toHaveLength(2);
  });

  it("이름을 고치거나 메모로 바꾸면 사용자의 마커가 되어 다시 표시해도 남는다", () => {
    const s = setCheckMarkers(marks).apply(base());
    const renamed = setMarker("m2", rat(9, 4), "여기 고치기").apply(s);
    expect(setCheckMarkers([]).apply(renamed).markers.map((m) => m.label)).toEqual(["여기 고치기", "후렴"]);
    const memo = setMarkerMemo("m3", true).apply(s);
    expect(memo.markers.find((m) => m.id === "m3")?.check).toBeUndefined();
  });

  it("프로젝트 파일(.mme)에 그대로 남고, 마비꼬(.mmi)에는 보통 마커로 나간다", () => {
    const s = setCheckMarkers(marks).apply(base());
    const back = readProject(writeProject(s));
    expect(back.song!.markers).toEqual(s.markers);
    const mmi = readMmi(writeMmi(s).text);
    expect(mmi.song!.markers.map((m) => [m.label, m.at])).toEqual(s.markers.map((m) => [m.label, m.at]));
  });
});
