import { describe, expect, it } from "vitest";
import { add, cmp, cutMarkers, emptySong, eq, History, MOBILE_PROFILE, PC_PROFILE, positionToSeconds, rat, sub, toFloat, ZERO, type Marker, type Note, type Player, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { cutPlaces, moveMarkerCut, parseMml, parseTrackText, setMarkerCut, setMarkerMemo, setMarkerPause, splitSong, type SplitPart } from "../src/index.js";

/** 악보책 넘어가는 방법 (실험실 cutMarker): 소리 지키기 자리에서는 끝까지 연주하고 쉰 뒤 넘어간다 */
const NAMES = ["나눌 자리"];
const GAP = 1.01;
const player = (id: string): Player => ({ id, name: id, instrument: { canonical: "piano" } });

function track(id: string, playerId: string, text: string): Track {
  return { id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} };
}
const mark = (at: Rat, pause = true, id = `m${at.n}_${at.d}`): Marker => ({ id, at, label: "나눌 자리", cut: true, ...(pause ? { pause: true as const } : {}) });

/** texts: 연주자마다 트랙 글들 */
function song(texts: string[][], markers: Marker[] = [], tempo?: TempoEvent[]): Song {
  const tracks = texts.flatMap((list, p) => list.map((t, k) => track(`t${p}_${k}`, `p${p}`, t)));
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: texts.map((_, p) => player(`p${p}`)), tracks, tempo: tempo ?? texts.flat().flatMap((t) => parseMml(t).tempo), markers };
}
const notesOf = (p: SplitPart, k: number) => parseMml(p.texts[k]!.text).notes;
/** 악보(연주자)마다 게임에서 끝나는 자리 */
const endsOf = (s: Song, p: SplitPart) => s.players.map((pl) => s.tracks.flatMap((t, k) => (t.playerId === pl.id ? [parseMml(p.texts[k]!.text).gameEnd] : [])).reduce((a, b) => (cmp(a, b) >= 0 ? a : b), ZERO));
const shape = (n: Pick<Note, "start" | "dur" | "pitch">) => `${n.pitch}@${toFloat(n.start)}+${toFloat(n.dur)}`;

describe("소리 지키기로 넘어가기", { timeout: 30_000 }, () => {
  it("앞 권이 자르는 자리까지 모두 담고, 권 길이도 그 자리까지다", () => {
    const s = song([["t120l8cdefgab>c<cdefgab>c<cdefgab>c"]], [mark(rat(1))]);
    const r = splitSong(s, MOBILE_PROFILE);
    expect(r.parts).toHaveLength(2);
    expect(r.parts[0]).toMatchObject({ pause: true, fixed: true, clean: true, lost: 0, gone: 0, cut: 0, ring: 0, lossy: [] });
    expect(r.parts[0]!.wait).toBeCloseTo(GAP);
    expect(eq(r.parts[0]!.trim, ZERO)).toBe(true);
    expect(notesOf(r.parts[0]!, 0)).toHaveLength(8);
    expect(eq(endsOf(s, r.parts[0]!)[0]!, rat(1))).toBe(true);
    expect(r.parts[1]).toMatchObject({ pause: false, wait: 0 });
    // 박자 지키기는 전처럼 그만큼 일찍 끝난다
    const tight = splitSong({ ...s, markers: [mark(rat(1), false)] }, MOBILE_PROFILE);
    expect(tight.parts[0]).toMatchObject({ pause: false, wait: 0 });
    expect(tight.parts[0]!.trim.n).toBeGreaterThan(0);
    expect(notesOf(tight.parts[0]!, 0).length).toBeLessThan(8);
  });

  it("걸친 음과 이은 음은 앞 권에서 끝까지 울리고 다음 권에서 다시 치지 않는다", () => {
    // 첫 트랙: 1에 걸친 온음표가 1.75까지, 둘째 트랙: 이은 음이 1.25까지
    const s = song([["t120l4ccco5c1cc", "t120o4l4eeee&e4ee"]], [mark(rat(1))]);
    const long = s.tracks[0]!.notes[3]!;
    const r = splitSong(s, MOBILE_PROFILE);
    const [front, back] = r.parts as [SplitPart, SplitPart];
    expect(toFloat(add(long.start, long.dur))).toBe(1.75);
    expect(front.ring).toBeCloseTo(1.5);
    expect(front.wait).toBeCloseTo(1.5 + GAP);
    expect(front.lossy).toEqual([]);
    expect(notesOf(front, 0).map(shape)).toEqual(s.tracks[0]!.notes.slice(0, 4).map(shape));
    expect(toFloat(endsOf(s, front)[0]!)).toBe(1.75);
    // 다음 권에는 1부터 새로 시작한 음만 있다
    expect(notesOf(back, 0).map((n) => toFloat(n.start))).toEqual([0.75, 1]);
    expect(notesOf(back, 1).map((n) => toFloat(n.start))).toEqual([0.25, 0.5]);
    expect(back.lossy).toEqual([]);
  });

  it("악보가 여럿이면 앞 권 끝을 모두 같은 자리로 맞춘다", () => {
    const s = song([["t120l4cccc1ccc"], ["t120o3l4cccccccc", "t120o3l4e2"], ["t120o2l8cr"]], [mark(rat(1))]);
    const [front] = splitSong(s, MOBILE_PROFILE).parts;
    expect(endsOf(s, front!).map(toFloat)).toEqual([1.75, 1.75, 1.75]);
    expect(front!.lossy).toEqual([]);
  });

  it("걸친 음이 울리는 동안 바뀌는 템포를 앞 권에도 적고, 쉬는 시간도 그 템포로 센다", () => {
    const tempo = [{ at: ZERO, bpm: 120 }, { at: rat(5, 4), bpm: 60 }];
    const s = song([["l4cccc1cc"], ["o3l4cccccccc"]], [mark(rat(1))], tempo);
    const [front, back] = splitSong(s, MOBILE_PROFILE).parts as [SplitPart, SplitPart];
    expect(front.ring).toBeCloseTo(0.5 + 2);
    for (const t of front.texts) expect(parseMml(t.text).tempo.map((e) => [toFloat(e.at), e.bpm])).toEqual([[0, 120], [1.25, 60]]);
    expect(front.lossy).toEqual([]);
    expect(back.lossy).toEqual([]);
  });

  it("쉼표로 끝나는 자리, 셋잇단음, v0, 빈 트랙이 있어도 길이가 맞는다", () => {
    const s = song([["t120l12cdefgab>c<r4 l12cdefga", "t120v0l4ccccv8cc", ""], ["t140l4cr2.cc"]], [mark(rat(1))]);
    const r = splitSong(s, MOBILE_PROFILE);
    expect(endsOf(s, r.parts[0]!).map(toFloat)).toEqual([1, 1]);
    for (const p of r.parts) expect(p.lossy).toEqual([]);
  });

  /** 권을 게임처럼 이어 연주한 시각(초)과 높이, 길이 */
  const played = (s: Song, parts: readonly SplitPart[], k: number) => {
    const out: { at: number; pitch: number; len: number }[] = [];
    let from = 0;
    for (const p of parts) {
      const tempo = p.texts.map((t) => parseMml(t.text)).map((x) => x.tempo).reduce((a, b) => (a.length >= b.length ? a : b), []);
      const sec = (r: Rat) => positionToSeconds(tempo, r);
      for (const n of notesOf(p, k)) out.push({ at: from + sec(n.start), pitch: n.pitch, len: sec(add(n.start, n.dur)) - sec(n.start) });
      from += Math.max(...endsOf(s, p).map(sec)) + GAP;
    }
    return out;
  };

  it("이어 연주하면 원래 곡에서 그 자리 뒤만 쉰 만큼 늦다 (박자 지키기와 섞여도)", () => {
    const s = song([["t120l8" + "cdefgab>c<".repeat(3) + "c2.c2.l8cdef" + "gfed".repeat(4)]], [mark(rat(1), false), mark(rat(7, 2)), mark(rat(5), false)]);
    const r = splitSong(s, MOBILE_PROFILE);
    expect(r.parts.slice(0, -1).map((p) => [toFloat(p.end), p.pause])).toEqual([[1, false], [3.5, true], [5, false]]);
    const cut = r.parts[1]!;
    // c2.는 3부터 3.75까지: 3.5에서 0.25(0.5초) 더 울린다
    expect(cut.ring).toBeCloseTo(0.5);
    const heard = played(s, r.parts, 0);
    const late = (n: Note) => (cmp(n.start, cut.end) >= 0 ? cut.wait : 0);
    for (const h of heard) {
      const same = s.tracks[0]!.notes.find((n) => n.pitch === h.pitch && Math.abs(positionToSeconds(s.tempo, n.start) + late(n) - h.at) < 0.02);
      expect(same, JSON.stringify(h)).toBeDefined();
    }
  });

  it("사이가 넘치면 더 나누고, 그 자리는 박자 지키기다. 모든 권이 한도 안이다", () => {
    const small = { ...MOBILE_PROFILE, charLimitPerScore: 40 };
    const s = song([["t100 " + "cdefgab>c<".repeat(10)]], [mark(rat(5))]);
    const r = splitSong(s, small);
    expect(r.parts.length).toBeGreaterThan(2);
    expect(r.parts.filter((p) => p.pause).map((p) => toFloat(p.end))).toEqual([5]);
    for (const p of r.parts) for (const t of p.texts) expect(t.text.length).toBeLessThanOrEqual(40);
  });

  it("다음 권에 새로 시작하는 소리가 없으면 그 자리는 쓰지 않는다", () => {
    const s = song([["t120l4cccc1"], ["t120l4cccc"]], [mark(rat(1))]);
    expect(cutPlaces(s)[0]!.trouble).toBe("end");
    const r = splitSong(s, MOBILE_PROFILE);
    expect(r.parts).toHaveLength(1);
    expect(r.ignored.map(toFloat)).toEqual([1]);
    // 끝까지 울린 소리만 남은 자리에 박자 지키기 마커가 있어도 빈 권을 만들지 않는다
    const two = song([["t120l4cccc1.r4"], ["t120l4ccccc"]], [mark(rat(1)), mark(rat(3, 2), false)]);
    expect(cutPlaces(two).map((c) => c.trouble)).toEqual([undefined, "end"]);
    expect(splitSong(two, MOBILE_PROFILE).parts).toHaveLength(2);
  });

  it("마비노기에서는 쉬는 자리를 보지 않는다", () => {
    const s = { ...song([["t120l8cdefgab>c<cdefgab>c"]], [mark(rat(1))]), meta: { ...emptySong({ title: "", author: "", profileId: "pc" }).meta } };
    expect(splitSong(s, PC_PROFILE).parts.every((p) => !p.pause)).toBe(true);
  });
});

describe("넘어가는 방법 바꾸기", () => {
  const base = song([["t120l4cccccccc"]]);

  it("자동으로 나눈 자리에서 켜면 나눌 자리 마커도 함께 넣고, 실행 취소 한 번으로 돌아간다", () => {
    const h = new History(base);
    h.run(setMarkerPause(undefined, rat(1), true, NAMES));
    expect(cutMarkers(h.song.markers)).toMatchObject([{ label: "나눌 자리", cut: true, pause: true }]);
    h.undo();
    expect(h.song.markers).toEqual([]);
  });

  it("끄면 나눌 자리는 남고, 나눌 자리를 끄거나 메모로 바꾸면 함께 떨어진다", () => {
    const on = { ...base, markers: [{ ...mark(rat(1)), label: "후렴" }] };
    const id = on.markers[0]!.id;
    expect(setMarkerPause(id, rat(1), false, NAMES).apply(on).markers).toEqual([{ id, at: rat(1), label: "후렴", cut: true }]);
    expect(setMarkerCut(id, rat(1), false, NAMES).apply(on).markers).toEqual([{ id, at: rat(1), label: "후렴" }]);
    const memo = setMarkerMemo(id, true).apply(on).markers[0]!;
    expect(memo).toMatchObject({ kind: "memo" });
    expect(memo.cut ?? memo.pause).toBeUndefined();
  });

  it("다른 마커가 있는 자리로 옮겨도 넘어가는 방법을 지킨다", () => {
    const s = { ...base, markers: [mark(rat(1)), { id: "v", at: rat(3, 2), label: "후렴" }] };
    const moved = moveMarkerCut(rat(1), rat(3, 2), NAMES).apply(s).markers;
    expect(moved).toEqual([{ id: "v", at: rat(3, 2), label: "후렴", cut: true, pause: true }]);
    expect(toFloat(sub(moved[0]!.at, rat(1)))).toBe(0.5);
  });
});
