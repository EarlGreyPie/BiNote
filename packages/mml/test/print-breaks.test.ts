import { describe, expect, it } from "vitest";
import { History, MOBILE_PROFILE, printBreaks, rat, songProfile, toFloat, type Song } from "@mmlce/core";
import { clearPrintBreaks, deleteBars, insertTime, lostOpenMemos, measureTracks, planSectionOrder, setMarkerMemo, setPrintBreak, songSections, splitSong, timeScale } from "../src/index.js";
import { make } from "./paste-helpers.js";

/** 인쇄 줄바꿈 (1.1.5 실험실 scorePrint): 작업 메모에 print 칸을 더한 것이라 소리·글자 수·나누기에 들지 않고 음과 함께 옮겨진다 */
const base = make([["piano", "c1 d1 e1 f1 g1 a1"]], { markers: [{ id: "m1", at: rat(0), label: "A" }, { id: "m2", at: rat(3), label: "B" }] });
const breaks = (s: Song) => printBreaks(s.markers).map((b) => [toFloat(b.at), b.kind]);
const put = (s: Song, bar: number, kind: "line" | "page") => setPrintBreak(rat(bar), rat(bar + 1), kind, "줄 바꿈").apply(s);
const both = put(put(base, 2, "line"), 4, "page");

describe("인쇄 줄바꿈", () => {
  it("한 마디에 하나: 다시 넣으면 바뀌고, 같으면 곡을 바꾸지 않으며, 지우고 되돌린다", () => {
    const h = new History(base);
    h.run(setPrintBreak(rat(2), rat(3), "line", "줄 바꿈"));
    h.run(setPrintBreak(rat(2), rat(3), "page", "쪽 바꿈"));
    expect(breaks(h.song)).toEqual([[2, "page"]]);
    expect(put(h.song, 2, "page")).toBe(h.song);
    h.run(setPrintBreak(rat(2), rat(3), undefined, ""));
    expect(h.song.markers).toEqual(base.markers);
    h.undo();
    h.undo();
    expect(breaks(h.song)).toEqual([[2, "line"]]);
    expect(breaks(clearPrintBreaks().apply(both))).toEqual([]);
    expect(clearPrintBreaks().apply(base)).toBe(base);
  });

  it("음, 글자 수, 구간 목록, 악보책 나누기는 없을 때와 같다", () => {
    expect(both.tracks).toBe(base.tracks);
    expect([...measureTracks(both, songProfile(both)).values()]).toEqual([...measureTracks(base, songProfile(base)).values()]);
    expect(songSections(both)).toEqual(songSections(base));
    const long = make([["piano", "c16d8e16f8g16a8b16".repeat(270)]]);
    const books = (s: Song) => splitSong(s, MOBILE_PROFILE).parts.map((p) => JSON.stringify(p, (k, v) => (k === "markers" ? undefined : v)));
    const plain = books(long);
    expect(plain.length).toBeGreaterThan(1);
    expect(books(put(put(long, 20, "line"), 31, "page"))).toEqual(plain);
  });

  it("마디를 넣고 빼거나 구간 순서, 박자를 바꾸면 음을 따라간다", () => {
    expect(breaks(insertTime(rat(1), rat(1)).apply(both))).toEqual([[3, "line"], [5, "page"]]);
    const cut = deleteBars([[1, 1]]).apply(both);
    expect(breaks(cut).at(-1)?.[1]).toBe("page");
    const s = songSections(both);
    const r = planSectionOrder(both, [s[1]!, s[0]!, s[0]!].map(({ from, to }) => ({ from, to })));
    if (!r.ok) throw new Error(r.problem);
    // 되풀이한 구간에는 한 번만
    expect(breaks(r.song)).toEqual([[1, "page"], [5, "line"]]);
    expect(r.memosLeft).toBe(0);
    expect(breaks(timeScale("double", [[rat(0), undefined]]).apply(both)).map((b) => b[1])).toEqual(["line", "page"]);
  });

  it("마디를 지울 때 없어지는 할 일로 세지 않고, 마커로 바꾸면 줄바꿈이 아니다", () => {
    expect(lostOpenMemos(both, base)).toBe(0);
    const id = printBreaks(both.markers)[0]!.id;
    const marker = setMarkerMemo(id, false).apply(both).markers.find((m) => m.id === id)!;
    expect("print" in marker).toBe(false);
  });
});
