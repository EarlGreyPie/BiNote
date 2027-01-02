import { describe, expect, it } from "vitest";
import { add, cutMarkers, emptySong, eq, History, MOBILE_PROFILE, PC_PROFILE, rat, sub, toFloat, type Marker, type Player, type Rat, type Song, type Track } from "@mmlce/core";
import {
  clearMarkerCuts, cutPlaces, deleteBars, fewerBooks, insertTime, moveMarker, moveMarkerCut, parseMml, parseTrackText, planBooks, setMarker, setMarkerCut, setMarkerMemo, setMemo, splitSong,
} from "../src/index.js";

/** 나눌 자리 마커 (실험실 cutMarker): 마커 자리에서 반드시 악보책을 나눈다 */
const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const NAMES = ["나눌 자리", "Book split"];

function track(id: string, text: string): Track {
  return { id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} };
}
const marker = (id: string, at: Rat, label: string, cut = true): Marker => ({ id, at, label, ...(cut ? { cut: true as const } : {}) });

function song(texts: string[], markers: Marker[] = []): Song {
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [piano], tracks: texts.map((t, k) => track(`t${k}`, t)), tempo: texts.flatMap((t) => parseMml(t).tempo), markers };
}

const small = { ...MOBILE_PROFILE, charLimitPerScore: 40 };
const melody = "t100 " + "cdefgab>c<".repeat(3) + "r2 " + "cegce".repeat(4) + "r2 " + "fedcba".repeat(3);
const bass = "o3 l2 " + "cgfg".repeat(6);
const endsOf = (r: ReturnType<typeof splitSong>) => r.parts.slice(0, -1).map((p) => toFloat(p.end));

describe("나눌 자리 마커로 나누기", { timeout: 30_000 }, () => {
  it("마커 자리에서 꼭 자르고, 사이가 한 권에 안 들어가면 더 나눈다", () => {
    const r = splitSong(song([melody, bass], [marker("m1", rat(2), "후렴")]), small);
    expect(r.parts.find((p) => eq(p.end, rat(2)))?.fixed).toBe(true);
    expect(r.parts.filter((p) => p.fixed)).toHaveLength(1);
    expect(r.parts.length).toBeGreaterThan(2);
    expect(r).toMatchObject({ needed: true, forced: false, ignored: [] });
    for (const p of r.parts) for (const t of p.texts) expect(t.text.length).toBeLessThanOrEqual(40);
    // 고정 자리로 준 것과 같은 결과다
    expect(endsOf(r)).toEqual(endsOf(splitSong(song([melody, bass]), small, { fixed: [rat(2)] })));
  });

  it("한 권에 들어가는 곡도 마커대로 나누고 forced로 알린다. 표시 없는 마커와 메모로는 나누지 않는다", () => {
    const cut = splitSong(song([melody, bass], [marker("m1", rat(2), "A"), marker("m2", rat(5), "B")]), MOBILE_PROFILE);
    expect(endsOf(cut)).toEqual([2, 5]);
    expect(cut).toMatchObject({ needed: false, forced: true, ignored: [] });
    const plain = splitSong(song([melody, bass], [marker("m1", rat(2), "A", false), { id: "m2", at: rat(3), label: "메모", kind: "memo", cut: true }]), MOBILE_PROFILE);
    expect(plain.parts).toHaveLength(1);
    expect(plain).toMatchObject({ needed: false, forced: false });
  });

  it("창의 임시 고정만 있는 한 권짜리 곡은 전처럼 나누지 않는다", () => {
    const r = splitSong(song([melody, bass]), MOBILE_PROFILE, { fixed: [rat(2)] });
    expect(r.parts).toHaveLength(1);
    expect(r).toMatchObject({ forced: false, ignored: [rat(2)] });
  });

  it("첫 음 앞과 마지막 음 끝부터는 쓰지 않고 알린다", () => {
    const s = song(["r1cdefgab>c", "r1l1cg"], [marker("a", rat(1, 2), "a"), marker("b", rat(1), "b"), marker("c", rat(3), "c"), marker("d", rat(50), "d")]);
    const r = splitSong(s, MOBILE_PROFILE);
    expect(r.parts).toHaveLength(1);
    expect(r.ignored.map(toFloat)).toEqual([0.5, 1, 3, 50]);
    const some = splitSong({ ...s, markers: [...s.markers, marker("e", rat(2), "e")] }, MOBILE_PROFILE);
    expect(endsOf(some)).toEqual([2]);
    expect(some.ignored.map(toFloat)).toEqual([0.5, 1, 3, 50]);
  });

  it("나눈 권을 이으면 음 시작과 높이가 원래 곡과 같다", () => {
    const s = song([melody, bass], [marker("m1", rat(9, 4), "A"), marker("m2", rat(5), "B")]);
    const r = splitSong(s, MOBILE_PROFILE);
    s.tracks.forEach((t, k) => {
      const joined = r.parts.flatMap((p) => parseTrackText(t.id, { text: p.texts[k]!.text }).notes.map((n) => ({ at: toFloat(add(p.start, n.start)), pitch: n.pitch })));
      // 앞 권 끝 지연 구간에서 시작하는 음은 빠지므로 그 음만 뺀다
      const lost = (at: number) => r.parts.slice(0, -1).some((p) => at >= toFloat(sub(p.end, p.trim)) && at < toFloat(p.end));
      const wanted = t.notes.map((n) => ({ at: toFloat(n.start), pitch: n.pitch })).filter((n) => !lost(n.at));
      for (const n of wanted) expect(joined).toContainEqual(n);
    });
  });

  it("PC 악보집은 마커를 보지 않는다", () => {
    expect(splitSong(song([melody, bass], [marker("m1", rat(2), "A")]), PC_PROFILE).forced).toBe(false);
  });

  it("planBooks: 마커대로 나눈 한 권짜리 곡의 음은 옮기지 않고, 다른 자리도 찾는다", () => {
    const s = song([melody, bass], [marker("m1", rat(2), "A")]);
    const plan = planBooks(s, MOBILE_PROFILE, { choices: true, thorough: true });
    expect(plan.song).toBe(s);
    expect(plan.spread).toBeUndefined();
    expect(endsOf(plan.result)).toEqual([2]);
  });

  it("planBooks와 권 줄이기도 마커를 지킨다 (음을 옮겨 한 권에 들어가는 곡 포함)", () => {
    const s = song(["l8" + "cdefgab>c<".repeat(8), "l1" + "c".repeat(8)], [marker("m1", rat(4), "A")]);
    for (const limit of [50, 60, 70, 80]) {
      const profile = { ...MOBILE_PROFILE, charLimitPerScore: limit };
      const plan = planBooks(s, profile, { choices: true });
      expect(plan.result.parts.some((p) => p.fixed && eq(p.end, rat(4))), `${limit}`).toBe(true);
      expect(fewerBooks(s, profile, 2)).toBeUndefined();
    }
  });
});

describe("나눌 자리 마커 명령", () => {
  const base = song([melody, bass]);
  it("없는 자리에 켜면 이름을 넣고, 끄면 이름 없이 넣은 마커만 지운다", () => {
    const on = setMarkerCut(undefined, rat(2), true, NAMES).apply(base);
    expect(on.markers).toEqual([marker("m1", rat(2), "나눌 자리")]);
    expect(setMarkerCut(undefined, rat(2), false, NAMES).apply(on).markers).toEqual([]);
    // 다른 언어로 넣은 이름도 이름 없이 넣은 것으로 본다
    expect(setMarkerCut(undefined, rat(2), false, NAMES).apply(song([melody], [marker("m1", rat(2), "Book split")])).markers).toEqual([]);
    expect(setMarkerCut(undefined, rat(2), false, NAMES).apply(base)).toBe(base);
  });

  it("이름 있는 마커는 표시만 켜고 끈다. 이름을 고치거나 옮겨도 표시는 남는다", () => {
    const s = song([melody], [marker("m1", rat(2), "후렴", false)]);
    const on = setMarkerCut(undefined, rat(2), true, NAMES).apply(s);
    expect(on.markers).toEqual([marker("m1", rat(2), "후렴")]);
    expect(setMarker("m1", rat(2), "브리지").apply(on).markers[0]).toMatchObject({ label: "브리지", cut: true });
    expect(setMarker("m1", rat(2), "브리지", "", false).apply(on).markers[0]).toEqual(marker("m1", rat(2), "브리지", false));
    expect(moveMarker("m1", rat(3)).apply(on).markers[0]).toEqual(marker("m1", rat(3), "후렴"));
    expect(setMarkerCut("m1", rat(2), false, NAMES).apply(on)).toEqual(s);
  });

  it("작업 메모에는 붙지 않고, 메모로 바꾸면 떨어진다", () => {
    const memo = setMemo(undefined, { at: rat(2), text: "메모" }).apply(base);
    const on = setMarkerCut(undefined, rat(2), true, NAMES).apply(memo);
    expect(on.markers).toHaveLength(2);
    expect(cutMarkers(on.markers)).toHaveLength(1);
    const s = song([melody], [marker("m1", rat(2), "후렴")]);
    expect(setMarkerMemo("m1", true).apply(s).markers[0]).not.toHaveProperty("cut");
    expect(setMemo("m1", { at: rat(2), text: "x" }).apply(s).markers[0]).not.toHaveProperty("cut");
  });

  it("옮기기: 마커를 옮기고, 그 자리에 마커가 있으면 표시를 넘긴다. 모두 풀기는 한 번에", () => {
    const s = song([melody], [marker("m1", rat(2), "나눌 자리"), marker("m2", rat(3), "후렴", false)]);
    expect(moveMarkerCut(rat(2), rat(4), NAMES).apply(s).markers.map((m) => [m.id, toFloat(m.at)])).toEqual([["m2", 3], ["m1", 4]]);
    expect(moveMarkerCut(rat(2), rat(3), NAMES).apply(s).markers).toEqual([marker("m2", rat(3), "후렴")]);
    expect(moveMarkerCut(rat(1), rat(5), NAMES).apply(s).markers).toHaveLength(3);
    const both = song([melody], [marker("m1", rat(2), "나눌 자리"), marker("m2", rat(3), "후렴")]);
    expect(clearMarkerCuts(NAMES).apply(both).markers).toEqual([marker("m2", rat(3), "후렴", false)]);
  });

  it("마디 넣기·지우기를 따라가고 실행 취소로 돌아온다", () => {
    const h = new History(song([melody, bass], [marker("m1", rat(2), "A"), marker("m2", rat(5), "B")]));
    h.run(insertTime(rat(1), rat(1)));
    expect(cutMarkers(h.song.markers).map((m) => toFloat(m.at))).toEqual([3, 6]);
    h.undo();
    h.run(deleteBars([[3, 3]]));
    expect(cutMarkers(h.song.markers).map((m) => toFloat(m.at))).toEqual([4]);
    h.undo();
    expect(cutMarkers(h.song.markers).map((m) => toFloat(m.at))).toEqual([2, 5]);
  });

  it("쓸 수 없는 마커와 까닭은 나누기가 쓰지 않은 자리와 같다", () => {
    const late = song(["t100 r1 cdefgab>c<"], [marker("m1", rat(1, 2), "앞"), marker("m2", rat(1), "첫 음"), marker("m3", rat(3, 2), "가운데"), marker("m4", rat(3), "끝"), marker("m5", rat(9), "뒤"), marker("m6", rat(1), "보통", false)]);
    const places = cutPlaces(late);
    expect(places.map((c) => [c.marker.label, c.trouble])).toEqual([["앞", "front"], ["첫 음", "front"], ["가운데", undefined], ["끝", "end"], ["뒤", "end"]]);
    const r = splitSong(late, MOBILE_PROFILE);
    expect(r.ignored.map(toFloat)).toEqual(places.filter((c) => c.trouble).map((c) => toFloat(c.marker.at)));
    expect(endsOf(r)).toEqual([1.5]);
    expect(cutPlaces(song([""], [marker("m1", rat(1), "빈 곡")]))[0]?.trouble).toBe("end");
  });
});
