import { describe, expect, it } from "vitest";
import { add, barAt, barBounds, bpmAt, cmp, eq, heardOf, isMemo, measureStart, meterAt, playedOf, rat, songProfile, sub, tempoClock, type Note, type Rat, type Song, withHeard } from "@mmlce/core";
import { holdsPickup, measureTracks, planSectionOrder, scoreEnd, songEndLine, songSections, trackEnd, type OrderPiece, type SectionOrderPlan, type SongSection } from "../src/index.js";
import { f, make, notes, plain } from "./paste-helpers.js";
import { int, randomSong, rng } from "./paste-random.js";

/** 구간 순서 바꾸기 (1.1.5 실험실 sectionOrder) */

const end = (n: Note) => add(n.start, n.dur);
const key = (n: Note) => `${n.pitch}|${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}|${n.tie}|${n.tabString ?? ""}`;
function plan(song: Song, pieces: readonly OrderPiece[]): SectionOrderPlan {
  const r = planSectionOrder(song, pieces);
  if (!r.ok) throw new Error(r.problem);
  return r;
}
const mark = (id: string, at: number, label: string) => ({ id, at: rat(at), label });
const order = (sections: readonly SongSection[], list: readonly number[]) => list.map((k) => ({ from: sections[k]!.from, to: sections[k]!.to }));
const tempoOf = (s: Song) => s.tempo.map((e) => [f(e.at), e.bpm]);
const metersOf = (s: Song) => s.timeSig.map((e) => [f(e.at), `${e.beats}/${e.unit}`, ...(e.pickup ? ["못갖춘"] : [])]);
const chars = (s: Song) => [...measureTracks(s, songProfile(s)).values()].map((m) => m.chars);

/** 네 마디: 마디마다 음 하나 (c d e f) */
const four = make([["piano", "c1 d1 e1 f1"]], { tempo: [{ at: rat(0), bpm: 100 }], markers: [mark("m1", 0, "A"), mark("m2", 1, "B"), mark("m3", 2, "C")] });

describe("구간 나누기", () => {
  it("구조 마커와 창에서 나눈 자리에서 나누고, 끝은 곡 끝 마디선이다", () => {
    const s = songSections(four, [rat(3), rat(9)]);
    expect(s.map((x) => [f(x.from), f(x.to), x.label, x.inside])).toEqual([
      [0, 1, "A", undefined],
      [1, 2, "B", undefined],
      [2, 3, "C", undefined],
      [3, 4, undefined, "C"],
    ]);
  });
  it("마디 가운데 마커는 그 마디 처음에서 나누고, 작업 메모는 경계가 아니다", () => {
    const song = { ...four, markers: [{ id: "m1", at: rat(5, 4), label: "B" }, { ...mark("m2", 3, "할 일"), kind: "memo" as const }] };
    expect(songSections(song).map((x) => [f(x.from), f(x.to), x.label])).toEqual([[0, 1, undefined], [1, 4, "B"]]);
  });
  it("끝 쉼표로 지키는 길이까지 곡으로 본다. 음도 쉼표도 없으면 구간이 없다", () => {
    expect(f(songEndLine(make([["piano", "c1r2t120"]])))).toBe(2);
    expect(songSections(make([["piano", ""]]))).toEqual([]);
  });
  it("못갖춘마디가 든 첫 구간을 알아본다", () => {
    const song: Song = { ...four, timeSig: [{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 4, unit: 4 }] };
    expect(songSections(song).map((x) => holdsPickup(song, x))[0]).toBe(true);
    expect(holdsPickup(four, { from: rat(0) })).toBe(false);
  });
});

describe("새 순서", () => {
  const abc = songSections(four);
  it("옮기고, 빼고, 한 번 더 넣는다. 원래 붙어 있던 구간 사이는 연결 지점이 아니다", () => {
    const moved = plan(four, order(abc, [0, 2, 1]));
    expect(notes(moved.song, "t1").map((n) => n[2])).toEqual([60, 64, 65, 62]);
    expect(moved.joints.map((j) => [j.left, j.right, j.bar])).toEqual([[0, 1, 2], [1, 2, 4]]);
    const shorter = plan(four, order(abc, [0, 2]));
    expect(notes(shorter.song, "t1")).toEqual([[0, 1, 60], [1, 1, 64], [2, 1, 65]]);
    expect(shorter.bars).toEqual({ before: 4, after: 3 });
    expect(shorter.seconds.after).toBeCloseTo(shorter.seconds.before * 0.75);
    // 한 번 더 나온 구간의 마커는 나눌 자리 표시를 뗀다
    const cutB = { ...four, markers: four.markers.map((m) => (m.id === "m2" ? { ...m, cut: true as const, pause: true as const } : m)) };
    const again = plan(cutB, [...order(abc, [0, 1]), { ...order(abc, [1])[0]!, copy: 2 }, ...order(abc, [2])]);
    expect(again.song.markers.map((m) => [f(m.at), m.cut])).toEqual([[0, undefined], [1, true], [2, undefined], [3, undefined]]);
    expect(again.song.markers.map((m) => m.pause)).toEqual([undefined, true, undefined, undefined]);
    const twice = plan(four, [...order(abc, [0, 1]), { ...order(abc, [1])[0]!, copy: 2 }, ...order(abc, [2])]);
    expect(twice.joints).toHaveLength(1);
    expect(twice.song.markers.map((m) => [f(m.at), m.label])).toEqual([[0, "A"], [1, "B"], [2, "B (2)"], [3, "C"]]);
    expect(twice.places.map((p) => p.map(f))).toEqual([[0, 1], [1, 2], [2, 3], [3, 5]]);
  });
  it("창에서 나눈 구간은 새 곡에 구조 마커로 들어간다", () => {
    const s = songSections({ ...four, markers: [] }, [rat(2)]);
    const r = plan({ ...four, markers: [] }, [{ ...s[1]!, name: "3마디" }, { ...s[0]!, name: "1마디" }]);
    expect(r.song.markers.map((m) => [f(m.at), m.label])).toEqual([[0, "3마디"], [2, "1마디"]]);
  });
  it("조각이 없으면 empty", () => expect(planSectionOrder(four, [])).toEqual({ ok: false, problem: "empty" }));
  it("받은 곡을 바꾸지 않고, 두 번 계산해도 같다", () => {
    const was = JSON.stringify(four);
    expect(plan(four, order(abc, [2, 0]))).toEqual(plan(four, order(abc, [2, 0])));
    expect(JSON.stringify(four)).toBe(was);
  });
  it("원곡 연결과 만든 기록은 옮기지 않고, 만든 기록 수를 센다", () => {
    const song: Song = {
      ...four,
      sources: [{ id: "s", kind: "audio", fileName: "a.mp3", offsetSec: 1 }],
      tracks: four.tracks.map((t) => ({ ...t, notes: t.notes.map((n, k) => (k === 1 ? { ...n, made: "mk1" } : n)) })),
      made: [{ id: "mk1", tool: "trill", trackIds: ["t1"], options: {}, before: [], after: [] } as never],
    };
    const r = plan(song, order(abc, [1, 0]));
    expect(r.made).toBe(1);
    expect(r.song.made).toBeUndefined();
    expect(r.song.sources).toEqual([]);
    expect(r.song.tracks[0]!.notes.every((n) => n.made === undefined)).toBe(true);
    expect(plan(song, order(abc, [2, 0])).made).toBe(0);
  });
  it("원곡에서 받은 길이는 새 id를 받은 음이 가져간다 (두 번 나온 구간도)", () => {
    const song: Song = { ...four, tracks: four.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => withHeard(n, rat(3, 16), rat(1, 2))) })) };
    const r = plan(song, [...order(abc, [1, 0]), { ...order(abc, [1])[0]!, copy: 2 }]);
    const all = r.song.tracks.flatMap((t) => t.notes);
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((n) => heardOf(n)?.hand.n === 3 && heardOf(n)?.pedal?.d === 2)).toBe(true);
  });
});

describe("연결 지점", () => {
  const cut = (song: Song, at: number[], list: number[]) => plan(song, order(songSections({ ...song, markers: [] }, at.map((x) => rat(x * 4, 4))), list));
  it("끝을 넘는 음은 끊고, 넘어오던 음은 들어오지 않는다. 붙어 있는 구간 사이는 그대로", () => {
    // 2마디 처음을 넘는 d1., 그 뒤 e
    const song = make([["piano", "c2d1.e1f1"]]);
    const r = cut(song, [1, 2], [0, 2]);
    expect(notes(r.song, "t1").slice(0, 2)).toEqual([[0, 0.5, 60], [0.5, 0.5, 62]]);
    expect(r.joints[0]).toMatchObject({ cut: 1, entering: 0, ties: 0 });
    const back = cut(song, [1, 2], [1, 0]);
    expect(back.joints.map((j) => [j.left, j.right, j.cut, j.entering])).toEqual([[-1, 0, 0, 1], [0, 1, 0, 0], [1, -1, 1, 0]]);
    expect(notes(cut(song, [1, 2], [0, 1, 2]).song, "t1")).toEqual(notes(song, "t1"));
  });
  it("끊은 음이 짧은 다음 구간 뒤에 다시 나타나지 않는다", () => {
    const song = make([["piano", "c1 d1&d1&d1 e1 f1"]]);
    // [2마디(길게 울림), 5마디] → 5마디 뒤에 d가 남지 않는다
    const r = cut(plain(song), [1, 2, 4, 5], [1, 3]);
    expect(notes(r.song, "t1")).toEqual([[0, 1, 62], [1, 1, 64]]);
  });
  it("연결 지점을 건너 잇던 &는 풀고, 새로 소리 나는 음에 울리던 볼륨을 적는다", () => {
    const song = make([["piano", "v9c1&v3c1 d1"]]);
    const r = cut(song, [1, 2], [2, 1, 0]);
    expect(r.joints.map((j) => j.ties)).toEqual([1, 0, 1]);
    expect(r.song.tracks[0]!.notes.map((n) => [n.vol, n.tie])).toEqual([[song.tracks[0]!.notes[2]!.vol, "none"], [9, "none"], [9, "none"]]);
    expect(notes(cut(song, [1, 2], [0, 1]).song, "t1")).toHaveLength(2);
    expect(cut(song, [1, 2], [0, 1]).song.tracks[0]!.notes[0]!.tie).toBe("next");
  });
  it("템포, 박자, 조표가 구간과 함께 옮겨지고 달라지는 값을 알린다", () => {
    const song = make([["piano", "c1 d1 e2. f2."]], {
      tempo: [{ at: rat(0), bpm: 100 }, { at: rat(3, 2), bpm: 80 }, { at: rat(2), bpm: 140 }],
      timeSig: [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(2), beats: 3, unit: 4 }],
      keys: [{ at: rat(2), fifths: 3 }],
    });
    const s = songSections(song, [rat(1), rat(2)]);
    const r = plan(song, order(s, [0, 2, 1]));
    expect(tempoOf(r.song)).toEqual([[0, 100], [1, 140], [2.5, 100], [3, 80]]);
    expect(metersOf(r.song)).toEqual([[0, "4/4"], [1, "3/4"], [2.5, "4/4"]]);
    expect(r.song.keys!.map((k) => [f(k.at), k.fifths])).toEqual([[1, 3], [2.5, 0]]);
    expect(r.joints[0]).toMatchObject({ tempo: [100, 140], meter: ["4/4", "3/4"], key: true });
    expect(r.joints[1]).toMatchObject({ tempo: [140, 100], meter: ["3/4", "4/4"], key: true });
    // 템포가 달라지는 가운데(80)를 자른 자리는 잘린 자리의 값
    expect(plan(song, order(s, [1, 0])).joints[0]).toMatchObject({ tempo: [80, 100] });
  });
  it("음이 없는 구간도 길이를 지킨다", () => {
    const song = make([["piano", "c1 r1 r1 d1"]]);
    const r = cut(song, [1, 3], [1, 0, 2]);
    expect(notes(r.song, "t1")).toEqual([[2, 1, 60], [3, 1, 62]]);
    // 쉼표 구간이 맨 끝이면 끝 쉼표로 지킨다
    const last = cut(song, [1, 3], [0, 2, 1]);
    expect(f(trackEnd(last.song.tracks[0]!))).toBe(4);
    expect(last.shortEnds).toBe(0);
  });
  it("쉼 넣기: 빈 시간이 들어가고, 마디가 모자라면 짧은 마디로 맞춘다", () => {
    const s = songSections(four);
    const [a, , c] = order(s, [0, 1, 2]);
    const bar = plan(four, [a!, { ...c!, rest: rat(1) }]);
    expect(notes(bar.song, "t1").map((n) => n[0])).toEqual([0, 2, 3]);
    expect(metersOf(bar.song)).toEqual([[0, "4/4"]]);
    const beat = plan(four, [a!, { ...c!, rest: rat(1, 4) }]);
    expect(metersOf(beat.song)).toEqual([[0, "4/4"], [1, "1/4"], [1.25, "4/4"]]);
    expect(beat.joints[0]!.short!.beats).toBe(1);
    // 원래 이웃인 구간 사이에 쉼을 넣으면 연결 지점이 된다
    const [x, y] = order(s, [0, 1]);
    expect(plan(four, [x!, { ...y!, rest: rat(1) }]).joints).toHaveLength(1);
  });
});

describe("마디 중간에서 나누기", () => {
  const song = make([["piano", "l4cdefgab>c<cdefgab>c<cdef"]]);
  const pieces = (a: Rat, b: Rat) => [{ from: rat(0), to: a }, { from: b, to: songEndLine(song) }];
  it("뺀 길이가 마디의 배수면 마디선이 그대로 맞는다", () => {
    const r = plan(song, pieces(rat(5, 4), rat(13, 4)));
    expect(metersOf(r.song)).toEqual([[0, "4/4"]]);
    expect(r.joints[0]!.short).toBeUndefined();
    expect(r.bars.after).toBe(3);
  });
  it("맞지 않으면 짧은 마디 하나를 넣고, 뒤를 그만큼 늦게 시작하면 없어진다", () => {
    const r = plan(song, pieces(rat(5, 4), rat(3)));
    expect(metersOf(r.song)).toEqual([[0, "4/4"], [1, "1/4"], [1.25, "4/4"]]);
    expect(r.joints[0]!.short!.beats).toBe(1);
    const more = plan(song, pieces(rat(7, 4), rat(13, 4)));
    // 3박 + 3박 = 온 마디 하나와 2박 마디
    expect(metersOf(more.song)).toEqual([[0, "4/4"], [2, "2/4"], [2.5, "4/4"]]);
    expect(plan(song, pieces(rat(7, 4), add(rat(13, 4), more.joints[0]!.short!.length))).joints[0]!.short).toBeUndefined();
  });
  it("마디 중간에서 시작하는 새 곡은 못갖춘마디로 시작한다", () => {
    const r = plan(song, [{ from: rat(3, 4), to: rat(3) }]);
    expect(metersOf(r.song)).toEqual([[0, "1/4", "못갖춘"], [0.25, "4/4"]]);
  });
  it("못갖춘마디로 시작하는 곡: 맨 앞에 두면 그대로, 빼면 온 마디로 시작한다", () => {
    const up: Song = { ...make([["piano", "l4gcdefgab>c"]]), timeSig: [{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 4, unit: 4 }] };
    const s = songSections(up, [rat(5, 4)]);
    expect(metersOf(plan(up, order(s, [0, 1])).song)).toEqual(metersOf(up));
    expect(metersOf(plan(up, order(s, [1])).song)).toEqual([[0, "4/4"]]);
    expect(metersOf(plan(up, order(s, [0, 1, 1])).song)).toEqual(metersOf(up));
  });
});

describe("마커, 메모, 주석", () => {
  it("작업 메모는 처음 나오는 자리에 한 번만, 범위는 덩어리 끝에서 자르고, 뺀 메모 수를 센다", () => {
    const song: Song = { ...four, markers: [...four.markers, { ...mark("a", 1, "할 일"), kind: "memo", end: rat(3) }, { ...mark("b", 3, "나중"), kind: "memo" }] };
    const [a, b] = order(songSections(song), [0, 1]);
    const r = plan(song, [b!, a!, { ...b!, copy: 2 }]);
    expect(r.song.markers.filter(isMemo).map((m) => [f(m.at), f(m.end!), m.label])).toEqual([[0, 1, "할 일"]]);
    expect(r.memosLeft).toBe(1);
  });
  it("트랙 메모는 새 글에 주석으로 다시 보인다", () => {
    const song: Song = {
      ...four,
      tracks: four.tracks.map((t) => ({ ...t, commentMemos: true as const, mml: { text: "c1 d1 /* 여기 */e1 f1" } })),
      markers: [...four.markers, { ...mark("a", 2, " 여기 "), kind: "memo", trackId: "t1" }],
    };
    const r = plan(song, order(songSections(song), [2, 0]));
    expect(r.song.markers.find(isMemo)).toMatchObject({ at: rat(0), trackId: "t1", label: " 여기 " });
    expect(r.song.tracks[0]!.comments).toMatchObject([{ kind: "comment", at: rat(0), text: " 여기 " }]);
  });
  it("메모로 옮기지 않은 주석도 구간과 함께 옮긴다", () => {
    const song: Song = { ...four, tracks: four.tracks.map((t) => ({ ...t, mml: { text: "c1 d1 /*여기*/e1 f1" } })) };
    expect(plan(song, order(songSections(song), [2, 0])).song.tracks[0]!.comments).toEqual([{ kind: "comment", at: rat(0), text: "여기" }]);
  });
});

/** 무작위 곡의 마디선 몇 곳에서 나눈다 (가끔 박 자리) */
function randomCuts(r: () => number, song: Song): Rat[] {
  const stop = songEndLine(song);
  const bars = barAt(song.timeSig, sub(stop, rat(1, 64)));
  const out: Rat[] = [];
  for (let k = int(r, 1, 4); k > 0; k--) {
    const at = barBounds(song.timeSig, int(r, 1, bars))[0];
    out.push(r() < 0.25 ? add(at, rat(1, meterAt(song.timeSig, at).unit)) : at);
  }
  return out;
}

describe("무작위 곡", () => {
  it("같은 순서로 다시 조립하면 음, 지도, 마커, 트랙 끝, 게임 글자 수가 원래와 같다", () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 150; seed++) {
      const song = randomSong(seed);
      const s = songSections(song, randomCuts(rng(seed + 5000), song));
      if (s.length === 0) continue;
      const r = plan(song, order(s, s.map((_, k) => k)));
      const fail = (why: string) => bad.push(`씨앗 ${seed}: ${why}`);
      const stop = songEndLine(song);
      const lengths = songProfile(song).length;
      if (r.joints.length > 0) fail("연결 지점");
      song.tracks.forEach((t, k) => {
        const now = r.song.tracks[k]!;
        if (JSON.stringify(t.notes.map(key)) !== JSON.stringify(now.notes.map(key))) fail(`${t.id} 음`);
        // 끝 쉼표 사이 템포를 이 트랙이 새로 맡으면 그 자리까지 갈 수 있다 (곡 끝은 넘지 않는다)
        if (cmp(trackEnd(now, lengths), trackEnd(t, lengths)) < 0 || cmp(trackEnd(now, lengths), stop) > 0) fail(`${t.id} 끝 ${f(trackEnd(t, lengths))} → ${f(trackEnd(now, lengths))}`);
      });
      for (const p of song.players) {
        const own = (x: Song) => scoreEnd(x.tracks.filter((t) => t.playerId === p.id), undefined, lengths);
        if (!eq(own(song), own(r.song))) fail(`${p.id} 악보 끝`);
      }
      const at = <T extends { readonly at: Rat }>(list: readonly T[]) => list.filter((e) => cmp(e.at, stop) < 0);
      for (const e of at(song.tempo)) if (bpmAt(song.tempo, e.at) !== bpmAt(r.song.tempo, e.at)) fail("템포");
      if (JSON.stringify(at(song.timeSig)) !== JSON.stringify(r.song.timeSig)) fail(`박자 ${JSON.stringify(metersOf(song))} → ${JSON.stringify(metersOf(r.song))}`);
      // 범위 메모의 끝은 곡 끝에서 자른다
      const m = (x: Song) => at(x.markers).map((e) => `${f(e.at)} ${e.label} ${e.end ? Math.min(f(stop), f(e.end)) : ""}`).sort().join();
      if (m(song) !== m(r.song)) fail("마커");
      // 원문이 군더더기 쉼표와 템포를 적었던 트랙은 짧아질 수 있다. 길어지지는 않는다
      const sum = (x: Song) => chars(x).reduce((a, b) => a + b, 0);
      if (sum(r.song) > sum(song)) fail(`글자 수 ${chars(song)} → ${chars(r.song)}`);
    }
    expect(bad).toEqual([]);
  });

  it("무작위 순서: 구간마다 음과 템포, 마디선이 원본과 같고 길이가 구간 길이의 합이다", () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const song = randomSong(seed, "", seed % 4 === 0 ? "pc" : "mobile");
      const r = rng(seed + 9000);
      const s = songSections(song, randomCuts(r, song));
      if (s.length === 0) continue;
      const list = Array.from({ length: int(r, 1, 6) }, () => int(r, 0, s.length - 1));
      const pieces: OrderPiece[] = order(s, list).map((p) => (r() < 0.15 ? { ...p, rest: rat(int(r, 1, 4), 4) } : p));
      const out = plan(song, pieces);
      const fail = (why: string) => bad.push(`씨앗 ${seed} [${list}]: ${why}`);
      // 자리
      let at = rat(0);
      pieces.forEach((p, k) => {
        at = add(at, p.rest ?? rat(0));
        if (!eq(out.places[k]![0], at)) fail(`${k}번 자리`);
        at = add(at, sub(p.to, p.from));
      });
      if (out.shortEnds === 0 && song.tracks.some((t) => cmp(trackEnd(t, songProfile(song).length), pieces.at(-1)!.to) >= 0) && cmp(scoreEnd(out.song.tracks, undefined, songProfile(song).length), at) !== 0) fail("악보 길이");
      song.tracks.forEach((t, i) => {
        const now = out.song.tracks[i]!.notes;
        const want = pieces.flatMap((p, k) => {
          // 이어진 조각의 끝
          let j = k;
          while (pieces[j + 1] && !pieces[j + 1]!.rest && eq(pieces[j]!.to, pieces[j + 1]!.from)) j++;
          return t.notes
            .filter((n) => cmp(n.start, p.from) >= 0 && cmp(n.start, p.to) < 0)
            .map((n) => {
              const stop = cmp(end(n), pieces[j]!.to) > 0 ? pieces[j]!.to : end(n);
              return `${n.pitch}|${f(add(out.places[k]![0], sub(n.start, p.from))).toFixed(9)}|${f(sub(stop, n.start)).toFixed(9)}`;
            });
        });
        if (want.join() !== now.map((n) => `${n.pitch}|${f(n.start).toFixed(9)}|${f(n.dur).toFixed(9)}`).join()) fail(`${t.id} 음`);
        now.forEach((n, k) => {
          const next = now[k + 1];
          if (next && cmp(end(n), next.start) > 0) fail(`${t.id} 겹침`);
          if (n.tie === "next" && !(next && eq(end(n), next.start))) fail(`${t.id} 끊긴 &`);
          if (n.played && !playedOf(n)) fail(`${t.id} 연주 시각 주인`);
        });
      });
      const ids = out.song.tracks.flatMap((t) => t.notes.map((n) => n.id));
      if (new Set(ids).size !== ids.length) fail("음 id");
      pieces.forEach((p, k) => {
        const to = (x: Rat) => add(out.places[k]![0], sub(x, p.from));
        for (const x of [p.from, ...song.tempo.map((e) => e.at).filter((e) => cmp(e, p.from) > 0 && cmp(e, p.to) < 0)]) if (bpmAt(song.tempo, x) !== bpmAt(out.song.tempo, to(x))) fail(`${k}번 템포`);
        // 조각 안의 원본 마디선은 새 곡에서도 마디선이다
        for (let b = barAt(song.timeSig, p.from); ; b++) {
          const [line] = barBounds(song.timeSig, b);
          if (cmp(line, p.to) >= 0) break;
          if (cmp(line, p.from) < 0) continue;
          if (!eq(measureStart(out.song.timeSig, to(line)), to(line))) fail(`${k}번 조각 ${b}마디 마디선`);
        }
      });
      if (Math.abs(out.seconds.after - tempoClock(out.song.tempo)(at)) > 1e-9) fail("시간");
      if (out.bars.after !== barAt(out.song.timeSig, sub(at, rat(1, 128))) - barAt(out.song.timeSig, rat(0)) + 1) fail(`마디 수 ${out.bars.after}`);
    }
    expect(bad).toEqual([]);
  });
});
