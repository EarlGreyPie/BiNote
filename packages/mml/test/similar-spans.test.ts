import { describe, expect, it } from "vitest";
import { add, cmp, History, rat, sub, type Note, type Rat, type Song } from "@mmlce/core";
import {
  copyToSpansCommand,
  findSimilarSpans,
  parsePlaceText,
  parseSpanText,
  planCopyToSpans,
  promiseGuard,
  scoreEnd,
  spanDiff,
  spanPlaceProblem,
  spanText,
  trackEnd,
  type SpanSource,
} from "../src/index.js";
import { make, notes, plain } from "./paste-helpers.js";
import { barsOf, int, randomSong, rng } from "./paste-random.js";

const A = "o4l4cdef";
const src = (song: Song, text: string, ...trackIds: string[]): SpanSource => {
  const [from, to] = parseSpanText(song, text)!;
  return { from, to, trackIds: trackIds.length > 0 ? trackIds : ["t1"] };
};
const bar = (song: Song, n: number | string) => parsePlaceText(song, String(n))!;
const found = (song: Song, s: SpanSource, min?: number) => {
  const r = findSimilarSpans(song, s, min);
  return r.ok ? r.spans.map((x) => [spanText(song, x.at, x.end), Math.round(x.ratio * 100)]) : r.problem;
};
const inBar = (song: Song, id: string, a: number, b = a) => notes(song, id).filter(([s]) => s! >= a - 1 && s! < b).map(([s, d, p]) => [s! - (a - 1), d, p]);

describe("비슷한 구간 찾기", () => {
  it("같은 곳과 한 음만 다른 곳을 마디 차례로 찾고, 다른 곳은 빼며 길이·볼륨은 보지 않는다", () => {
    const song = make([["piano", `${A} v5 cdef c8r8def cdeg gggg`]]);
    expect(found(song, src(song, "1"))).toEqual([
      ["2", 100],
      ["3", 100],
      ["4", 60],
    ]);
    expect(found(song, src(song, "1"))).toEqual(found(song, src(song, "1")));
  });
  it("40%까지 넓히면 덜 비슷한 곳도 나온다", () => {
    const song = make([["piano", `${A} cdeg cdr4a`]]);
    expect(found(song, src(song, "1"))).toEqual([["2", 60]]);
    expect(found(song, src(song, "1"), 0.4)).toEqual([
      ["2", 60],
      ["3", 40],
    ]);
  });
  it("한 마디씩 밀려 겹치는 후보는 가장 비슷한 것만 남긴다", () => {
    const song = make([["piano", "o4l4cdef cdef gggg cdef cdef cdef"]]);
    // 4-5와 5-6이 겹치며 둘 다 100%다: 앞쪽을 남긴다
    expect(found(song, src(song, "1-2"))).toEqual([["4-5", 100]]);
  });
  it("박자가 다른 마디와 못갖춘마디, 원본과 겹치는 자리는 후보가 아니다", () => {
    const song = make([["piano", "o4l4cde cde cde"]], { timeSig: [{ at: rat(0), beats: 3, unit: 4 }, { at: rat(3, 2), beats: 6, unit: 8 }] });
    expect(found(song, src(song, "1"))).toEqual([["2", 100]]);
    const up = make([["piano", "o4l4d cdef cdef"]], { timeSig: [{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 4, unit: 4 }] });
    expect(found(up, src(up, "1"))).toEqual([["2", 100]]);
  });
  it("음이 셋보다 적으면 찾지 않는다", () => {
    const song = make([["piano", "o4l4cdr2 cdr2"]]);
    expect(found(song, src(song, "1"))).toBe("few-notes");
  });
  it("마디 중간에서 시작하는 원본은 같은 박에서 시작하는 곳만 본다", () => {
    const song = make([["piano", "o4l4r4def cdef gdef c"]]);
    expect(found(song, src(song, "1:2-1"))).toEqual([
      ["2:2-2", 100],
      ["3:2-3", 100],
    ]);
  });
  it("여러 트랙은 자기 트랙끼리 견주어 센 수를 더한다", () => {
    const song = make([["piano", `${A} cdef`, "o3l1c g"]]);
    expect(found(song, src(song, "1", "t1", "t2"))).toEqual([["2", 67]]);
    // 트랙이 바뀌어 있으면 같은 것으로 치지 않는다
    const swap = make([["piano", `${A} gggg`, `o4l4gggg cdef`]]);
    expect(found(swap, src(swap, "1", "t1", "t2"))).toEqual([]);
  });
  it("범위 글을 읽고 쓴다", () => {
    const song = make([["piano", "o4l1cccccccccccc"]]);
    for (const text of ["9-12", "9", "2:3-5:2", "2:2.5-4"]) expect(spanText(song, ...parseSpanText(song, text)!)).toBe(text);
    for (const text of ["", "12-9", "3:5", "a", "1-2-3", "0", "9-"]) expect(parseSpanText(song, text)).toBeUndefined();
  });
  it("직접 더하는 자리: 박자가 다름, 원본·다른 줄과 겹침, 곡 끝", () => {
    const song = make([["piano", "o4l1cccccccc"]], { timeSig: [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(6), beats: 2, unit: 4 }] });
    const s = src(song, "1-2");
    expect(spanPlaceProblem(song, s, bar(song, 3), [])).toBeUndefined();
    expect(spanPlaceProblem(song, s, bar(song, "3:2"), [])).toBeUndefined();
    expect(spanPlaceProblem(song, s, bar(song, 2), [])).toBe("source");
    expect(spanPlaceProblem(song, s, bar(song, 4), [bar(song, 3)])).toBe("overlap");
    expect(spanPlaceProblem(song, s, bar(song, 6), [])).toBe("meter");
    expect(spanPlaceProblem(song, s, bar(song, 40), [])).toBe("end");
  });
});

describe("차이 세기", () => {
  it("음높이, 길이, 한쪽에만 있는 음, 볼륨을 따로 센다", () => {
    const song = make([["piano", "o4l4v10cdef v8c8r8dgr4"]]);
    const d = spanDiff(song, src(song, "1"), bar(song, 2), false);
    expect([d.pitch, d.length, d.onlySource, d.onlyHere, d.volume]).toEqual([1, 1, 1, 0, 2]);
    expect(d.notesSame).toBe(false);
    expect(d.tracks[0]!.incoming.map((n) => n.pitch)).toEqual([64, 65]);
    expect(d.tracks[0]!.removed.map((n) => n.pitch)).toEqual([67]);
  });
  it("볼륨만 다르면 음만 옮길 때는 달라질 것이 없고, 볼륨도 옮길 때는 있다", () => {
    const song = make([["piano", "o4l4v10cdef v8cdef"]]);
    const [a, b] = [false, true].map((v) => spanDiff(song, src(song, "1"), bar(song, 2), v));
    expect([a!.notesSame, a!.unchanged, a!.volume]).toEqual([true, true, 4]);
    expect(b!.unchanged).toBe(false);
  });
});

describe("옮기기", () => {
  const run = (song: Song, s: SpanSource, places: readonly (number | string)[], volumes = false) => planCopyToSpans(song, s, places.map((p) => bar(song, p)), volumes);

  it("음만 옮기면 같은 자리의 볼륨을 지키고, 새 음은 앞 음의 볼륨을 받는다", () => {
    const song = make([["piano", "o4l4v10cdef v5c v6d r4 v7g"]]);
    const r = run(song, src(song, "1"), [2]);
    expect(inBar(r.song, "t1", 2)).toEqual(inBar(song, "t1", 1));
    expect(r.song.tracks[0]!.notes.slice(4).map((n) => n.vol)).toEqual([5, 6, 6, 7]);
    const v = run(song, src(song, "1"), [2], true);
    expect(v.song.tracks[0]!.notes.slice(4).map((n) => n.vol)).toEqual([10, 10, 10, 10]);
  });
  it("& 사슬은 첫 음의 볼륨을 따른다", () => {
    const song = make([["piano", "o4l4v10c&cef v5c v6def"]]);
    const r = run(song, src(song, "1"), [2]);
    const now = r.song.tracks[0]!.notes;
    expect(now.slice(4).map((n) => [n.pitch, n.tie, n.vol])).toEqual([[60, "next", 5], [60, "none", 5], [64, "none", 6], [65, "none", 6]]);
  });
  it("원본에 넘어오는 음이 없으면 받는 곳으로 넘어오던 음을 범위 처음에서 끊는다", () => {
    const song = make([["piano", "o4l4cdef c2.d2 r8e8f"]]);
    const r = run(song, src(song, "1"), [3]);
    expect(inBar(r.song, "t1", 2)).toEqual([[0, 0.75, 60], [0.75, 0.25, 62]]);
    expect(inBar(r.song, "t1", 3)).toEqual(inBar(song, "t1", 1));
  });
  it("원본과 받는 곳에 같은 모양으로 넘어오면 아무것도 달라지지 않는다", () => {
    const song = make([["piano", "o4l4r2.c2efg r2.c2efg"]]);
    const s = src(song, "2");
    // 2마디와 4마디: 넘어온 c 뒤에 e f g
    expect(found(song, s)).toEqual([["4", 100]]);
    const d = spanDiff(song, s, bar(song, 4), false);
    expect([d.unchanged, d.ringMissing, d.length]).toEqual([true, 0, 0]);
    expect(run(song, s, [4]).song).toBe(song);
  });
  it("같은 음이 더 길게 넘어오면 원본에서 끝나는 자리까지 줄인다", () => {
    const song = make([["piano", "o4l4r2.c2efg r2.c2.fg"]]);
    const s = src(song, "2");
    const d = spanDiff(song, s, bar(song, 4), false);
    expect([d.length, d.onlySource, d.ringMissing]).toEqual([1, 1, 0]);
    const r = run(song, s, [4]);
    expect(inBar(r.song, "t1", 3, 4)).toEqual(inBar(song, "t1", 1, 2));
  });
  it("받는 곳에 넘어오는 음이 없거나 높이가 다르면 그대로 두고 센다", () => {
    const song = make([["piano", "o4l4r2.c2efg r1r4efa r2.d2efa"]]);
    const s = src(song, "2");
    expect(spanDiff(song, s, bar(song, 4), false).ringMissing).toBe(1);
    expect(spanDiff(song, s, bar(song, 6), false).ringMissing).toBe(1);
    const r = run(song, s, [4, 6]);
    expect(notes(r.song, "t1").filter(([, , p]) => p === 62)).toEqual(notes(song, "t1").filter(([, , p]) => p === 62));
  });
  it("원본 끝을 넘어 울리는 음은 다음 음 앞에서 끊고 그 음을 지우지 않는다", () => {
    const song = make([["piano", "o4l4cde1r4 cdeg8r8 r8a8g2."]]);
    // 1마디 e는 온음표라 2마디까지 울린다. 3마디... 받는 곳은 뒤에 음이 있는 자리
    const s = src(song, "1");
    const target = bar(song, 3);
    const d = spanDiff(song, s, target, false);
    const r = run(song, s, [3]);
    const outside = (x: Song) => x.tracks[0]!.notes.filter((n) => cmp(n.start, add(target, rat(1))) >= 0).map((n) => n.id);
    expect(outside(r.song)).toEqual(outside(song));
    expect(r.refused).toEqual([]);
    const last = r.song.tracks[0]!.notes.filter((n) => cmp(n.start, add(target, rat(1))) < 0).at(-1)!;
    const next = r.song.tracks[0]!.notes.find((n) => cmp(n.start, add(target, rat(1))) >= 0);
    if (next) expect(cmp(add(last.start, last.dur), next.start)).toBeLessThanOrEqual(0);
    expect(d.blocked).toBe(next && cmp(add(target, rat(3, 2)), next.start) > 0 ? 1 : 0);
  });
  it("받는 곳에서 범위 끝을 넘어 울리던 음의 꼬리는 남지 않고 악보 길이는 그대로다", () => {
    const song = make([["piano", "o4l4cdef cdeg1."]]);
    const r = run(song, src(song, "1"), [2]);
    expect(notes(r.song, "t1")).toHaveLength(8);
    expect(inBar(r.song, "t1", 2)).toEqual(inBar(song, "t1", 1));
    expect(trackEnd(r.song.tracks[0]!)).toEqual(trackEnd(song.tracks[0]!));
  });
  it("세 곳, 두 트랙을 한 번에 옮기고 실행 취소 한 번으로 돌아온다", () => {
    const song = make([["piano", `${A} cdeg cdea cdeb gggg`, "o3l2ce cf cg ca gg"], ["lute", "o3l1ccccc"]], { tempo: [{ at: rat(1), bpm: 90 }] });
    const s = src(song, "1", "t1", "t2");
    const places = [2, 3, 4].map((n) => bar(song, n));
    const plan = planCopyToSpans(song, s, places, false);
    const h = new History(song);
    h.run(copyToSpansCommand(s, places, false, "옮기기", plan.promise));
    for (const n of [2, 3, 4]) for (const id of ["t1", "t2"]) expect(inBar(h.song, id, n)).toEqual(inBar(song, id, 1));
    expect(inBar(h.song, "t1", 5)).toEqual(inBar(song, "t1", 5));
    expect(h.song.tracks[2]).toEqual(song.tracks[2]);
    expect(h.song.tempo).toBe(song.tempo);
    h.undo();
    expect(h.song.tracks).toEqual(song.tracks);
  });
  it("만든 기록은 끊고 수를 센다. 타브 줄 번호는 옮긴다", () => {
    const base = make([["guitar", `${A} cdeg`]]);
    const song: Song = {
      ...plain(base),
      made: [{ id: "mk1", tool: "arpeggio", before: [], options: {} } as never],
      tracks: plain(base).tracks.map((t) => ({ ...t, notes: t.notes.map((n, k) => (k === 4 ? { ...n, made: "mk1" } : k === 0 ? { ...n, tabString: 3 } : n)) })),
    };
    expect(spanDiff(song, src(song, "1"), bar(song, 2), false)).toMatchObject({ made: 1, marks: 1 });
    const r = run(song, src(song, "1"), [2]);
    expect(r.made).toBe(1);
    expect(r.song.tracks[0]!.notes.some((n) => n.made !== undefined)).toBe(false);
    expect(r.song.tracks[0]!.notes[4]!.tabString).toBe(3);
  });
});

describe("무작위 곡", () => {
  for (const profileId of ["mobile", "pc"])
    it(`${profileId}: 옮긴 곳은 원본과 같고 범위 밖, 다른 트랙, 지도, 곡 길이는 그대로다. 다시 옮길 것이 남지 않고 실행 취소하면 앞 곡이다`, () => {
      const failures: string[] = [];
      let copied = 0;
      for (let seed = 1; seed <= 600 && failures.length < 5; seed++) {
        const r = rng(seed + 7_000_000);
        const song = randomSong(seed, "", profileId);
        const ids = song.tracks.filter(() => r() < 0.7).map((t) => t.id);
        const last = barsOf(song);
        const beat = r() < 0.3 ? ":2" : "";
        const a = int(r, 1, Math.max(1, last - 1));
        const span = parseSpanText(song, `${a}${beat}-${Math.min(last, a + int(r, 0, 1))}`);
        if (ids.length === 0 || !span) continue;
        const s: SpanSource = { from: span[0], to: span[1], trackIds: ids };
        const places: Rat[] = [];
        for (let k = 0; k < 6; k++) {
          const at = parsePlaceText(song, `${int(r, 1, last)}${r() < 0.8 ? beat : ""}`);
          if (at && spanPlaceProblem(song, s, at, places) === undefined) places.push(at);
        }
        const volumes = r() < 0.5;
        const plan = planCopyToSpans(song, s, places, volumes);
        if (plan.refused.length > 0) failures.push(`씨앗 ${seed}: ${plan.refused.map((x) => x.problem).join()}`);
        if (plan.copied.length === 0) continue;
        copied += plan.copied.length;
        const h = new History(song, promiseGuard);
        h.run(copyToSpansCommand(s, places, volumes, "옮기기", plan.promise));
        if (h.refused) failures.push(`씨앗 ${seed}: 편집 검사 거절`);
        else if (JSON.stringify(h.undo()) !== JSON.stringify(song)) failures.push(`씨앗 ${seed}: 실행 취소가 앞 곡과 다름`);
        if (cmp(scoreEnd(plan.song.tracks), scoreEnd(song.tracks)) < 0) failures.push(`씨앗 ${seed}: 곡이 짧아짐`);
        const key = (list: readonly Note[], from: Rat) => list.filter((n) => cmp(n.start, from) >= 0 && cmp(n.start, add(from, sub(s.to, s.from))) < 0).map((n) => `${JSON.stringify(sub(n.start, from))}${n.pitch}`).join();
        const outside = (list: readonly Note[]) => list.filter((n) => !places.some((p) => cmp(n.start, p) >= 0 && cmp(n.start, add(p, sub(s.to, s.from))) < 0)).map((n) => `${n.id}${n.pitch}${JSON.stringify(n.start)}`).join();
        for (const t of song.tracks) {
          const now = plan.song.tracks.find((x) => x.id === t.id)!;
          if (!ids.includes(t.id)) {
            if (now !== t) failures.push(`씨앗 ${seed}: 다른 트랙이 바뀜`);
            continue;
          }
          if (outside(now.notes) !== outside(t.notes)) failures.push(`씨앗 ${seed}: 범위 밖 음이 바뀜`);
          for (const at of places) if (key(now.notes, at) !== key(t.notes, s.from)) failures.push(`씨앗 ${seed}: 옮긴 곳이 원본과 다름`);
        }
        // 원본이 그대로면(원본 끝을 넘는 음이 바로 뒤 곳에서 잘리지 않았으면) 다시 옮길 것이 없다
        const same = ids.every((id) => JSON.stringify(plan.song.tracks.find((t) => t.id === id)!.notes.filter((n) => cmp(add(n.start, n.dur), s.from) > 0 && cmp(n.start, s.to) < 0)) === JSON.stringify(song.tracks.find((t) => t.id === id)!.notes.filter((n) => cmp(add(n.start, n.dur), s.from) > 0 && cmp(n.start, s.to) < 0)));
        if (same && places.some((p) => !spanDiff(plan.song, s, p, volumes).notesSame)) failures.push(`씨앗 ${seed}: 옮긴 뒤 음이 같지 않음`);
        if (same && places.length === 1 && !spanDiff(plan.song, s, places[0]!, volumes).unchanged) failures.push(`씨앗 ${seed}: 다시 옮길 것이 남음`);
      }
      expect(failures).toEqual([]);
      expect(copied).toBeGreaterThan(300);
    }, 60_000);
});

describe("PC 곡의 슬러", () => {
  it("앞 마디의 다른 높이 음과 &로 이어진 자리에 옮겨도 첫 음은 원본의 볼륨이다 (PC는 새로 친다)", () => {
    const text = "o4l4v3ccc&v9edef v3ggg&v5edeg";
    const copied = (profileId: string) => {
      const base = make([["piano", text]]);
      const song: Song = { ...base, meta: { ...base.meta, profileId } };
      const plan = planCopyToSpans(song, { from: rat(3, 4), to: rat(7, 4), trackIds: ["t1"] }, [rat(10, 4)], true);
      return plan.song.tracks[0]!.notes.filter((n) => cmp(n.start, rat(10, 4)) >= 0).map((n) => [n.pitch, n.vol]);
    };
    expect(copied("pc")).toEqual([[64, 9], [62, 9], [64, 9], [65, 9]]);
    expect(copied("mobile")[0]).toEqual([64, 3]);
  });
});
