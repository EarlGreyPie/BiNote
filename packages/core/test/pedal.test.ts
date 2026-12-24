import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, pedalMarks, pedalSpansOf, pedalSpansText, planPedal, rat, recordMade, sustainEnd, type NamedChord, type Note, type PedalOptions, type Rat, type Song } from "../src/index.js";

// 편집 도구 "페달 넣기" (악상기호 설계 4.8·7.1, 묶음 G-1)

/** 1/192 칸이면서 1/64 이상이면 쓸 수 있다고 본다 (모바일 출력기를 간단히) */
function canWrite(r: Rat): boolean {
  return (r.n * 192) % r.d === 0 && cmp(r, rat(1, 64)) >= 0;
}
const key = (r: Rat) => `${r.n}/${r.d}`;
/** 8분음표 단위 */
const n = (id: string, at: number, len: number, pitch: number, extra: Partial<Note> = {}): Note => ({ id, start: rat(at, 8), dur: rat(len, 8), pitch, vol: 10, tie: "none", ...extra });

function songOf(...tracks: Note[][]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
    tracks: tracks.map((notes, k) => ({ id: `t${k + 1}`, playerId: "p1", name: `t${k + 1}`, color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
  };
}
const all = (s: Song) => s.tracks.flatMap((t) => t.notes);
const plan = (s: Song, o: Partial<PedalOptions> = {}, picked = all(s)) =>
  planPedal(s, picked, { release: "bar", keep: "all", range: [rat(0), rat(2)], canWrite, ...o });
/** 트랙마다 "id 시작 길이" */
function lanes(s: Song, r: ReturnType<typeof planPedal>): string[][] {
  const changed = new Map(r.changes.map((c) => [c.trackId, c.notes]));
  return s.tracks.map((t) => [...(changed.get(t.id) ?? t.notes)].sort((a, b) => cmp(a.start, b.start)).map((x) => `${x.id} ${key(x.start)} ${key(x.dur)}`));
}

describe("페달 구간과 규칙", () => {
  it("마디마다·반 마디마다·범위 끝", () => {
    const s = songOf([]);
    const text = (release: "bar" | "half" | "end") => pedalSpansOf(s, [rat(1, 4), rat(2)], release).map((x) => `${key(x.down)}-${key(x.up)}`);
    expect(text("bar")).toEqual(["1/4-1/1", "1/1-2/1"]);
    expect(text("half")).toEqual(["1/4-1/2", "1/2-1/1", "1/1-3/2", "3/2-2/1"]);
    expect(text("end")).toEqual(["1/4-2/1"]);
  });

  it("밟은 자리에서 끝나는 음은 늘이지 않고, 같은 높이를 다시 치면 거기까지 (가져오기와 같은 규칙)", () => {
    const spans = [{ down: rat(0), up: rat(1) }];
    expect(sustainEnd(rat(0), rat(1, 4), [], spans)).toEqual(rat(1));
    expect(sustainEnd(rat(0), rat(1, 4), [rat(0), rat(1, 2)], spans)).toEqual(rat(1, 2));
    expect(sustainEnd(rat(-1, 4), rat(0), [], spans)).toBeUndefined();
    expect(sustainEnd(rat(0), rat(1), [], spans)).toBeUndefined();
  });
});

describe("페달 넣기", () => {
  it("맨 아래음만 (처음 값): 마디마다 베이스만 마디 끝까지", () => {
    const s = songOf([n("c", 0, 2, 48), n("g", 8, 2, 43)], [n("e", 0, 1, 64), n("f", 2, 1, 65)]);
    const r = plan(s, { keep: "lowest" });
    expect(r.made).toBe(2);
    expect(lanes(s, r)).toEqual([
      ["c 0/1 1/1", "g 1/1 1/1"],
      ["e 0/1 1/8", "f 1/4 1/8"],
    ]);
    expect(r.spans.map((x) => `${key(x.down)}-${key(x.up)}`)).toEqual(["0/1-1/1", "1/1-2/1"]);
  });

  it("맨 아래·맨 위: 구간의 가장 낮은 음과 가장 높은 음", () => {
    const s = songOf([n("c", 0, 1, 48)], [n("e", 0, 1, 64)], [n("g", 0, 1, 67)]);
    const r = plan(s, { keep: "outer", range: [rat(0), rat(1)] });
    expect(r.ids).toEqual(["c", "g"]);
  });

  it("같은 트랙 다음 음과 겹치면 같은 연주자의 빈 트랙으로 옮긴다 (강의 3번). 음은 빼지 않는다", () => {
    // 한 트랙에 펼친 화음 C3 E3 G3 (8분씩)
    const s = songOf([n("c", 0, 1, 48), n("e", 1, 1, 52), n("g", 2, 1, 55)], [], []);
    const r = plan(s, { range: [rat(0), rat(1)] });
    expect(r.made).toBe(3);
    expect(r.moved).toBe(2);
    expect(lanes(s, r)).toEqual([["g 1/4 3/4"], ["c 0/1 1/1"], ["e 1/8 7/8"]]);
    expect(all(s).length).toBe(lanes(s, r).flat().length);
  });

  it("옮길 빈 트랙이 없으면 다음 음 앞까지만", () => {
    const s = songOf([n("c", 0, 1, 48), n("e", 2, 1, 52)]);
    const r = plan(s, { range: [rat(0), rat(1)] });
    expect(r.partial).toBe(1);
    expect(lanes(s, r)).toEqual([["c 0/1 1/4", "e 1/4 3/4"]]);
  });

  it("같은 높이를 다시 치면 거기까지 (다른 트랙이어도 같은 연주자면)", () => {
    const s = songOf([n("a", 0, 1, 60)], [n("b", 4, 1, 60)]);
    const r = plan(s, { range: [rat(0), rat(1)] }, [s.tracks[0]!.notes[0]!]);
    expect(lanes(s, r)[0]).toEqual(["a 0/1 1/2"]);
  });

  it("거의 들리지 않을 자리 뒤로는 늘이지 않는다 (sampleDecay 한도)", () => {
    const s = songOf([n("a", 0, 1, 60)], [n("b", 0, 4, 72)]);
    // a는 3/8에서, b는 1/4에서 거의 안 들린다 (b는 이미 1/2까지 써 있어 늘일 것이 없다)
    const fadeEnd = (_: string, pitch: number) => (pitch === 60 ? rat(3, 8) : rat(1, 4));
    const r = plan(s, { range: [rat(0), rat(1)], fadeEnd });
    expect(lanes(s, r)[0]).toEqual(["a 0/1 3/8"]);
    expect(r.skipped.faded).toBe(1);
  });

  it("타브 울리게 두기: 같은 줄을 다시 칠 때까지", () => {
    const s = songOf([n("a", 0, 1, 52, { tabString: 3 }), n("b", 2, 1, 55, { tabString: 2 }), n("c", 4, 1, 50, { tabString: 3 })], []);
    const r = plan(s, { release: "string", range: [rat(0), rat(1)] });
    // a: 같은 줄(3) 다음 음 c(1/2)까지 → 한 트랙에 b가 있어 빈 트랙으로 옮긴다. b: 범위 끝까지, c: 범위 끝까지
    expect(lanes(s, r)).toEqual([
      ["b 1/4 1/4", "c 1/2 1/2"],
      ["a 0/1 1/2"],
    ]);
    expect(r.ids).toEqual(["a", "b", "c"]);
  });

  it("타브 울리게 두기: 줄을 고정하지 않은 음은 화면의 자동 줄 배정(strings)으로 본다 (Codex 지적)", () => {
    const s = songOf([n("a", 0, 1, 64), n("b", 2, 1, 65)], []);
    const r = plan(s, { release: "string", range: [rat(0), rat(1)], strings: new Map([["a", 1], ["b", 1]]) });
    // a는 같은 줄(1)을 다시 치는 b(1/4)까지만. 범위 끝까지 늘지 않는다
    expect(lanes(s, r).flat()).toContain("a 0/1 1/4");
    expect(lanes(s, r).flat()).not.toContain("a 0/1 1/1");
  });

  it("트랙 악기가 다른 빈 트랙으로는 옮기지 않는다 (옮기면 그 음의 악기가 바뀐다, Codex 지적)", () => {
    const base = songOf([n("c", 0, 1, 48), n("d", 1, 1, 50)], []);
    const s: Song = { ...base, tracks: [base.tracks[0]!, { ...base.tracks[1]!, instrument: { canonical: "flute" } }] };
    const r = plan(s, { range: [rat(0), rat(1)], keep: "lowest" });
    expect(r.moved).toBe(0);
    expect(lanes(s, r)[1]).toEqual([]);
    const same: Song = { ...base, tracks: [base.tracks[0]!, { ...base.tracks[1]!, instrument: { canonical: "piano" } }] };
    expect(plan(same, { range: [rat(0), rat(1)], keep: "lowest" }).moved).toBeGreaterThan(0);
  });

  it("꺼진 트랙으로는 옮기지 않는다 (옮기면 들리던 음이 재생에서 사라진다, Codex 지적)", () => {
    const base = songOf([n("c", 0, 1, 48), n("d", 1, 1, 50)], []);
    const s: Song = { ...base, tracks: [base.tracks[0]!, { ...base.tracks[1]!, mute: true }] };
    expect(plan(s, { range: [rat(0), rat(1)], keep: "lowest" }).moved).toBe(0);
  });

  it("옮길 데가 없을 때도 계산한 끝(범위 끝)을 넘어 늘이지 않는다 (Codex 지적)", () => {
    // 범위 끝 1 뒤 쉼표 1/192를 쓸 수 없어 제자리에 못 두고, 다음 음은 193/192에 있다
    const s = songOf([n("a", 0, 1, 48), { id: "b", start: rat(193, 192), dur: rat(1, 8), pitch: 50, vol: 10, tie: "none" }]);
    const r = plan(s, { range: [rat(0), rat(1)], keep: "lowest" });
    const a = lanes(s, r)[0]!.find((x) => x.startsWith("a "))!;
    expect(a).not.toBe("a 0/1 193/192");
    expect(cmp(rat(Number(a.split(" ")[2]!.split("/")[0]), Number(a.split(" ")[2]!.split("/")[1])), rat(1))).toBeLessThanOrEqual(0);
  });

  it("타브 울리게 두기: &로 이은 뒷토막은 같은 줄을 다시 친 것이 아니다 (Codex 지적)", () => {
    const s = songOf([n("a", 0, 1, 52, { tabString: 3, tie: "next" }), n("a2", 1, 1, 52, { tabString: 3 })], []);
    const r = plan(s, { release: "string", range: [rat(0), rat(1)] });
    expect(lanes(s, r)[0]).toEqual(["a 0/1 1/8", "a2 1/8 7/8"]);
  });

  it("& 사슬은 한 소리: 마지막 토막을 늘인다. 범위 밖에서 시작한 소리, 뺀 트랙·잠긴 트랙은 그대로", () => {
    const s = songOf([n("a", 0, 1, 60, { tie: "next" }), n("a2", 1, 1, 60)], [n("x", 0, 1, 40)], [n("y", 0, 1, 41)]);
    const r = plan(s, { range: [rat(0), rat(1)], excluded: new Set(["t2"]), locked: new Set(["t3"]) });
    expect(lanes(s, r)[0]).toEqual(["a 0/1 1/8", "a2 1/8 7/8"]);
    expect(r.changes.map((c) => c.trackId)).toEqual(["t1"]);
    expect(r.skipped.locked).toBe(1);
  });

  it("이미 뗄 자리까지 울리는 음은 건너뛴다", () => {
    const s = songOf([n("a", 0, 8, 60)]);
    const r = plan(s, { range: [rat(0), rat(1)] });
    expect(r.made).toBe(0);
    expect(r.skipped.long).toBe(1);
  });
});

describe("페달 표시 (G-2): 만든 기록에서 읽기", () => {
  /** 페달 넣기를 적용하고 만든 기록을 남긴 곡 */
  function applied(s: Song, tab = false, scope = "picked"): Song {
    const r = plan(s, { keep: "lowest" });
    const after = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: r.changes.find((c) => c.trackId === t.id)?.notes ?? t.notes })) };
    return recordMade(s, after, { tool: "pedal", options: { choice: { scope }, spans: pedalSpansText(r.spans), ...(tab ? { tab: true } : {}) }, picked: all(s).map((x) => x.id) });
  }
  const text = (m: ReturnType<typeof pedalMarks>[number]) => m.spans.map((x) => `${key(x.down)}-${key(x.up)}`);

  it("기록의 구간과 음이 있는 트랙", () => {
    const s = applied(songOf([n("c", 0, 2, 48), n("g", 8, 2, 43)], [n("e", 0, 1, 64)]));
    const marks = pedalMarks(s);
    expect(marks).toHaveLength(1);
    expect(text(marks[0]!)).toEqual(["0/1-1/1", "1/1-2/1"]);
    expect(marks[0]!.trackIds).toEqual(["t1"]);
    expect(marks[0]!.edited).toBe(false);
    expect(marks[0]!.tab).toBe(false);
  });

  it("만든 음이 모두 같이 옮겨지면(곡 앞에 마디 넣기) 구간도 옮기고, 하나만 고치면 흐리게", () => {
    const s = applied(songOf([n("c", 0, 2, 48), n("g", 8, 2, 43)]));
    const shifted = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.map((x) => ({ ...x, start: add(x.start, rat(1)) })) })) };
    expect(text(pedalMarks(shifted)[0]!)).toEqual(["1/1-2/1", "2/1-3/1"]);
    const edited = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.map((x) => (x.id === "c" ? { ...x, dur: rat(1, 2) } : x)) })) };
    const m = pedalMarks(edited)[0]!;
    expect(m.edited).toBe(true);
    expect(text(m)).toEqual(["0/1-1/1", "1/1-2/1"]);
  });

  it("타브에서 곡 전체에 건 기록은 let ring throughout", () => {
    const m = pedalMarks(applied(songOf([n("c", 0, 2, 48)]), true, "song"))[0]!;
    expect(m.tab).toBe(true);
    expect(m.throughout).toBe(true);
  });

  it("기록이 없거나 기록의 음이 곡에 없으면 그리지 않는다", () => {
    expect(pedalMarks(songOf([n("c", 0, 2, 48)]))).toEqual([]);
    const s = applied(songOf([n("c", 0, 2, 48)]));
    expect(pedalMarks({ ...s, tracks: s.tracks.map((t) => ({ ...t, notes: [] })) })).toEqual([]);
  });
});

describe("가장 길게와 빠른 음 빼기 (1.1.5-beta.1)", () => {
  const at = (s: Song, beats: number, unit: number): Song => ({ ...s, timeSig: [{ at: rat(0), beats, unit }] });

  it("한 박까지·반 마디까지: 시작부터 잰 길이로 자르고, 이미 그만큼 긴 소리는 그대로", () => {
    const s = songOf([n("a", 0, 1, 60)], [n("b", 0, 2, 64)], [n("c", 0, 3, 67)]);
    expect(lanes(s, plan(s, { limit: "beat" }))).toEqual([["a 0/1 1/4"], ["b 0/1 1/4"], ["c 0/1 3/8"]]);
    expect(plan(s, { limit: "beat" }).skipped.long).toBe(2);
    expect(lanes(s, plan(s, { limit: "half" }))).toEqual([["a 0/1 1/2"], ["b 0/1 1/2"], ["c 0/1 1/2"]]);
    expect(lanes(s, plan(s, { limit: "none" }))).toEqual(lanes(s, plan(s)));
  });

  it("한 박은 박자표의 박: 6/8은 점4분음표, 5/8은 8분음표", () => {
    const s = songOf([{ ...n("a", 0, 1, 60), dur: rat(1, 16) }]);
    expect(lanes(at(s, 6, 8), plan(at(s, 6, 8), { limit: "beat" }))).toEqual([["a 0/1 3/8"]]);
    expect(lanes(at(s, 5, 8), plan(at(s, 5, 8), { limit: "beat" }))).toEqual([["a 0/1 1/8"]]);
    expect(lanes(at(s, 6, 8), plan(at(s, 6, 8), { limit: "half" }))).toEqual([["a 0/1 3/8"]]);
  });

  it("못갖춘마디의 음은 본 박자표의 박을 따른다", () => {
    const s: Song = { ...songOf([{ ...n("a", 0, 1, 60), dur: rat(1, 16) }]), timeSig: [{ at: rat(0), beats: 3, unit: 8, pickup: true }, { at: rat(3, 8), beats: 4, unit: 4 }] };
    expect(lanes(s, plan(s, { limit: "beat" }))).toEqual([["a 0/1 1/4"]]);
  });

  it("가장 낮은 음만 늘일 때는 한도를 쓰지 않는다", () => {
    const s = songOf([n("a", 0, 1, 40)]);
    expect(lanes(s, plan(s, { keep: "lowest", limit: "beat" }))).toEqual([["a 0/1 1/1"]]);
  });

  it("타브의 같은 줄 방식에도 한도가 걸린다", () => {
    const s = songOf([n("a", 0, 1, 60, { tabString: 1 })]);
    expect(lanes(s, plan(s, { release: "string", limit: "beat" }))).toEqual([["a 0/1 1/4"]]);
  });

  it("빠른 음 빼기: 16분음표 간격으로 이어지는 음은 빼고 센다. 줄 끝에서 길게 멈추는 음은 건다", () => {
    const x = (id: string, k: number, len: number, pitch: number): Note => ({ ...n(id, 0, 1, pitch), start: rat(k, 32), dur: rat(len, 32) });
    // 32분음표로 짧게 끊긴 16분음표 간격 셋, 8분음표로 멈춤, 쉬고 4분음표 자리의 8분음표
    const s = songOf([x("a", 0, 1, 60), x("b", 2, 1, 62), x("c", 4, 1, 64), x("d", 6, 4, 65), x("e", 16, 4, 67)]);
    const on = plan(s, { skipFast: true });
    expect(on.skipped.fast).toBe(3);
    expect(lanes(s, on)).toEqual([["a 0/1 1/32", "b 1/16 1/32", "c 1/8 1/32", "d 3/16 5/16", "e 1/2 1/2"]]);
    expect(plan(s).skipped.fast).toBe(0);
    // 줄 끝 음도 짧으면 같이 뺀다
    const t = songOf([x("a", 0, 1, 60), x("b", 2, 1, 62)]);
    expect(plan(t, { skipFast: true })).toMatchObject({ made: 0, skipped: { fast: 2 } });
  });

  it("빠른 음은 트랙마다 따로 본다: 여러 트랙에 나뉜 16분음표 분산화음은 울린다", () => {
    const x = (id: string, k: number, pitch: number): Note => ({ ...n(id, 0, 1, pitch), start: rat(k, 16), dur: rat(1, 16) });
    const s = songOf([x("a", 0, 60)], [x("b", 1, 64)], [x("c", 2, 67)]);
    expect(plan(s, { skipFast: true, limit: "beat" })).toMatchObject({ made: 3, skipped: { fast: 0 } });
  });

  it("가장 낮은 음이 빠른 음이면 다른 음을 대신 늘이지 않는다", () => {
    const x = (id: string, k: number, pitch: number): Note => ({ ...n(id, 0, 1, pitch), start: rat(k, 16), dur: rat(1, 16) });
    const s = songOf([x("a", 0, 40), x("b", 1, 52)], [n("m", 0, 1, 72)]);
    expect(plan(s, { keep: "lowest", skipFast: true })).toMatchObject({ made: 0, skipped: { fast: 1 } });
  });
});

describe("화음이 바뀌는 곳에서 떼기 (1.1.5)", () => {
  /** 화음 칸 (8분음표 단위) */
  const named = (from: number, to: number, root: number, sure: NamedChord["sure"] = "sure"): NamedChord => ({
    start: rat(from, 8), end: rat(to, 8), bar: Math.floor(from / 8) + 1, place: "bar", chord: { root, kind: "major" }, sure, flat: false,
  });
  const spans = (r: ReturnType<typeof planPedal>) => r.spans.map((x) => `${key(x.down)}-${key(x.up)}`);
  /** 8분음표마다 치는 음 (빈 자리가 없게) */
  const steady = (bars: number) => Array.from({ length: bars * 8 }, (_, i) => n(`m${i}`, i, 1, 72 + (i % 5)));

  it("확실한 화음마다 한 번 밟고, 같은 화음이면 마디를 넘어도 떼지 않는다", () => {
    const r = plan(songOf(steady(3)), { release: "chord", range: [rat(0), rat(3)], chords: [named(0, 16, 0), named(16, 22, 5), named(22, 24, 7)] });
    expect(spans(r)).toEqual(["0/1-2/1", "2/1-11/4", "11/4-3/1"]);
    expect(r.chordSpans).toEqual({ matched: 3, half: 0 });
  });

  it("애매한 화음과 화음을 모르는 자리는 반 마디마다 뗀다", () => {
    const r = plan(songOf(steady(3)), { release: "chord", range: [rat(0), rat(3)], chords: [named(0, 6, 0), named(6, 16, 5, "weak")] });
    // 1마디 4박(화음 뒤)부터: 마디선, 반 마디마다
    expect(spans(r)).toEqual(["0/1-3/4", "3/4-1/1", "1/1-3/2", "3/2-2/1", "2/1-5/2", "5/2-3/1"]);
    expect(r.chordSpans).toEqual({ matched: 1, half: 5 });
    // 화음이 하나도 없으면 반 마디마다와 같다
    const half = plan(songOf(steady(3)), { release: "half", range: [rat(0), rat(3)] });
    const none = plan(songOf(steady(3)), { release: "chord", range: [rat(0), rat(3)], chords: [] });
    expect(spans(none)).toEqual(spans(half));
    expect(none.changes).toEqual(half.changes);
    expect(half.chordSpans).toBeUndefined();
  });

  it("범위가 화음 가운데서 시작하고 끝나면 그 안에서만 밟는다", () => {
    const r = plan(songOf(steady(3)), { release: "chord", range: [rat(1, 2), rat(9, 4)], chords: [named(0, 8, 0), named(8, 24, 5)] });
    expect(spans(r)).toEqual(["1/2-1/1", "1/1-9/4"]);
  });

  it("화음 뒤가 비어 있으면 마디 끝까지 밟고, 다음 마디의 긴 쉼표까지 메우지 않는다", () => {
    const s = songOf([n("c", 0, 2, 48), n("g", 24, 2, 43)]);
    const r = plan(s, { release: "chord", range: [rat(0), rat(4)], chords: [named(0, 2, 0), named(24, 26, 7)] });
    expect(lanes(s, r)[0]).toEqual(["c 0/1 1/1", "g 3/1 1/1"]);
  });

  it("같은 화음으로 묶여도 치는 음이 없는 마디로는 넘어가지 않는다", () => {
    const s = songOf([n("c", 0, 2, 48), n("e", 24, 2, 52)]);
    const r = plan(s, { release: "chord", range: [rat(0), rat(4)], chords: [named(0, 32, 0)] });
    expect(lanes(s, r)[0]).toEqual(["c 0/1 1/1", "e 3/1 1/1"]);
  });

  it("가장 낮은 음만: 같은 화음이 여러 마디여도 마디마다 베이스를 늘인다", () => {
    const s = songOf([n("c", 0, 2, 48), n("g", 8, 2, 55)], [n("e", 0, 1, 64), n("f", 8, 1, 65)], []);
    const r = plan(s, { release: "chord", keep: "lowest", chords: [named(0, 16, 0)] });
    expect(r.made).toBe(2);
    // c는 두 마디를 울리려고 빈 트랙으로 옮긴다
    expect(lanes(s, r)).toEqual([["g 1/1 1/1"], ["e 0/1 1/8", "f 1/1 1/8"], ["c 0/1 2/1"]]);
  });

  it("앞 화음에서 넘어온 소리는 다음 화음 끝까지 늘이지 않는다", () => {
    const s = songOf([n("e", 0, 9, 64)], [n("f", 8, 2, 53)]);
    const r = plan(s, { release: "chord", chords: [named(0, 8, 0), named(8, 16, 5)] });
    expect(lanes(s, r)).toEqual([["e 0/1 9/8"], ["f 1/1 1/1"]]);
  });

  it("화음을 주지 않으면 곡에서 짚는다: 화음 이름 줄과 같은 자리에서 뗀다", () => {
    const block = (at: number, ps: number[]) => ps.map((p, i) => n(`b${at}-${i}`, at, 3, p));
    const all = [...block(0, [48, 60, 64, 67]), ...block(4, [53, 60, 65, 69]), ...block(8, [55, 59, 62, 67]), ...block(12, [48, 60, 64, 67])];
    const s = songOf(...[0, 1, 2, 3].map((k) => all.filter((x) => x.id.endsWith(`-${k}`))));
    const r = plan(s, { release: "chord" });
    expect(spans(r)).toEqual(["0/1-1/2", "1/2-1/1", "1/1-3/2", "3/2-2/1"]);
    expect(r.chordSpans).toEqual({ matched: 4, half: 0 });
  });
});
