import { describe, expect, it } from "vitest";
import { add, cmp, History, rat, type Note, type Rat, type Song } from "@mmlce/core";
import {
  cutBlock,
  insertTime,
  pasteDefaults,
  pasteSongAt,
  planPasteAt,
  promiseGuard,
  scoreEnd,
  shiftBlock,
  textTempo,
  trackEnd,
  type PasteTarget,
} from "../src/index.js";
import { f, make, notes, opts, plain } from "./paste-helpers.js";
import { int, pick, randomSong, rng } from "./paste-random.js";

/** 설계 문서의 예외 상황 30가지 (다른 곡 이어 붙이기 다시 설계). 번호는 문서 번호 */

function ok(result: ReturnType<typeof planPasteAt>) {
  if (!result.ok) throw new Error(result.problem);
  return result;
}
const end = (s: Song, id: string) => f(trackEnd(s.tracks.find((t) => t.id === id)!));
const tempoOf = (s: Song) => s.tempo.map((e) => [f(e.at), e.bpm]);
const track = (s: Song, id: string) => s.tracks.find((t) => t.id === id)!;
const only = (from: string, to: string) => new Map<string, PasteTarget>([[from, { kind: "track", trackId: to }]]);

describe("이어 붙이기 예외 상황: 받는 곡", () => {
  it("1·2. 받는 트랙 끝 쉼표(c1r1t120): 덮어쓰기는 길이 2 그대로, 1마디 앞 끼워 넣기는 3", () => {
    const home = make([["piano", "c1r1t120"]]);
    const away = make([["piano", "g1"]], {}, "x");
    expect(f(scoreEnd(ok(planPasteAt(home, away, opts(home, away, 1, 1, 1))).song.tracks))).toBe(2);
    expect(f(scoreEnd(ok(planPasteAt(home, away, opts(home, away, 1, 1, 1, { mode: "insert" }))).song.tracks))).toBe(3);
  });

  it("3. 끝 쉼표 사이 템포(t60 c1 c4 t80 r4 r4): t80이 제자리(끼워 넣기는 옮긴 자리)에 남고 길이도 같다", () => {
    const home = make([["piano", "t60c1c4t80r4r4"]]);
    expect(f(trackEnd(home.tracks[0]!))).toBe(1.5);
    const tempo = { tempo: [{ at: rat(0), bpm: 60 }, { at: rat(5, 4), bpm: 80 }] };
    const song = { ...home, ...tempo };
    const away = make([["piano", "g1"]], { tempo: [{ at: rat(0), bpm: 60 }] }, "x");
    const over = ok(planPasteAt(song, away, opts(song, away, 1, 1, 1)));
    const t1 = track(over.song, "t1");
    expect(end(over.song, "t1")).toBe(1.5);
    expect(textTempo("t1", t1.mml!, undefined as never).map((e) => [f(e.at), e.bpm])).toContainEqual([1.25, 80]);
    expect(tempoOf(over.song)).toContainEqual([1.25, 80]);
    const ins = ok(planPasteAt(song, away, opts(song, away, 1, 1, 1, { mode: "insert" })));
    expect(end(ins.song, "t1")).toBe(2.5);
    expect(tempoOf(ins.song)).toContainEqual([2.25, 80]);
    expect(textTempo("t1", track(ins.song, "t1").mml!, undefined as never).map((e) => [f(e.at), e.bpm])).toContainEqual([2.25, 80]);
  });

  it("4. 트랙 끝이 딱 붙일 자리: 끼워 넣기는 끝을 밀지 않고 새 음이 그 뒤에 온다", () => {
    const home = make([["piano", "c1r1t120"]]);
    const away = make([["piano", "g1"]], {}, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 3, 1, 1, { mode: "insert" })));
    expect(notes(r.song, "t1")).toEqual([[0, 1, 60], [2, 1, 67]]);
    expect(end(r.song, "t1")).toBe(3);
  });

  it("5. 받지 않는 트랙: 덮어쓰기는 글자 그대로, 끼워 넣기는 마디 넣기와 같다", () => {
    const home = make([["piano", "c1 d1", "e1r1t120"]]);
    const away = make([["piano", "g1"]], {}, "x");
    const over = ok(planPasteAt(home, away, { ...opts(home, away, 1, 1, 1), map: only("xt1", "t1") }));
    expect(track(over.song, "t2")).toBe(home.tracks[1]);
    const ins = ok(planPasteAt(home, away, { ...opts(home, away, 1, 1, 1, { mode: "insert" }), map: only("xt1", "t1") }));
    expect(track(ins.song, "t2")).toEqual(track(insertTime(rat(0), rat(1)).apply(home), "t2"));
  });

  it("6. 받는 트랙의 음이 붙일 자리에 걸침 (끼워 넣기): 앞뒤 조각, 길이 합 같음, 만든 기록은 끊는다", () => {
    const home = make([["piano", "c2.d1e1"]]);
    const marked: Song = {
      ...home,
      tracks: [{ ...home.tracks[0]!, notes: home.tracks[0]!.notes.map((n): Note => (n.pitch === 62 ? { ...n, made: "mk" } : n)) }],
      made: [{ id: "mk", tool: "trill", trackIds: ["t1"], options: {}, picked: [], before: [], after: [] } as never],
    };
    const away = make([["piano", "g1"]], {}, "x");
    const r = ok(planPasteAt(marked, away, opts(marked, away, 2, 1, 1, { mode: "insert" })));
    expect(notes(r.song, "t1")).toEqual([[0, 0.75, 60], [0.75, 0.25, 62], [1, 1, 67], [2, 0.75, 62], [2.75, 1, 64]]);
    expect(r.song.tracks[0]!.notes.every((n) => n.made === undefined)).toBe(true);
    expect(r.stats).toMatchObject({ split: 1, made: 1 });
  });

  it("7. 받지 않는 트랙의 음이 붙일 자리에 걸침 (끼워 넣기): 나누지 않고 그대로 울린다", () => {
    const home = plain(make([["piano", "c1", "c2.d1"]]));
    const away = make([["piano", "g1"]], {}, "x");
    const r = ok(planPasteAt(home, away, { ...opts(home, away, 2, 1, 1, { mode: "insert" }), map: only("xt1", "t1") }));
    expect(notes(r.song, "t2")).toEqual([[0, 0.75, 60], [0.75, 1, 62]]);
  });

  it("8. 덮어쓰기 구간을 통째로 덮는 긴 음은 앞뒤 조각을 모두 남긴다", () => {
    const meter = { timeSig: [{ at: rat(0), beats: 2, unit: 4 }] };
    const home = make([["piano", "c1."]], meter);
    const away = make([["piano", "r2 a2"]], meter, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 2, 2)));
    expect(notes(r.song, "t1")).toEqual([[0, 0.5, 60], [0.5, 0.5, 69], [1, 0.5, 60]]);
  });

  it("9. 원본 음이 구간 끝을 넘어 울림 (덮어쓰기): 음은 울리는 끝까지 비우고 템포는 구간 끝까지만", () => {
    const home = make([["piano", "c1 d1 e1 f1"]], { tempo: [{ at: rat(0), bpm: 120 }] });
    const away = make([["piano", "g1."]], { tempo: [{ at: rat(0), bpm: 90 }] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1)));
    expect(notes(r.song, "t1")).toEqual([[0, 1, 60], [1, 1.5, 67], [2.5, 0.5, 64], [3, 1, 65]]);
    expect(tempoOf(r.song)).toEqual([[0, 120], [1, 90], [2, 120]]);
  });

  it("10. 다시 읽으면 음이 달라지는 트랙 + 끝 쉼표: 끝을 지킬 수 없으면 거절하고 까닭을 알린다", () => {
    const home = make([["piano", "c1d1r1t120"]]);
    // 원문과 다르게, 게임 길이로 쓸 수 없는 음 (원문을 버리면 출력기가 그 길이를 정확히 쓰지 못한다).
    // 쓸 수 없는 높이의 음은 옥타브째 옮겨 쓰고 끝도 지킬 수 있으므로 거절하지 않는다 (아래 "o0보다 낮은 음이 든 트랙")
    const bad: Song = { ...home, tracks: [{ ...home.tracks[0]!, notes: home.tracks[0]!.notes.map((n) => (n.pitch === 62 ? { ...n, dur: rat(130, 131) } : n)) }] };
    const away = make([["piano", "g1"]], {}, "x");
    expect(planPasteAt(bad, away, opts(bad, away, 1, 1, 1))).toEqual({ ok: false, problem: "length-lost" });
  });

  it("11. 끝 쉼표만 남은 곡(뒤에 음 없음)에 템포가 다른 원본을 덮어쓰면 구간 끝에 원래 템포를 되돌린다", () => {
    const home = make([["piano", "c1r1r1t120"]], { tempo: [{ at: rat(0), bpm: 100 }] });
    const away = make([["piano", "g1"]], { tempo: [{ at: rat(0), bpm: 150 }] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1)));
    expect(tempoOf(r.song)).toEqual([[0, 100], [1, 150], [2, 100]]);
    // 곡 끝 뒤에 붙이면 되돌리지 않는다
    const tail = ok(planPasteAt(home, away, opts(home, away, 4, 1, 1)));
    expect(tempoOf(tail.song)).toEqual([[0, 100], [3, 150]]);
  });

  it("12. 붙일 자리가 곡 끝보다 뒤 (빈 마디를 건너 붙임): 두 방법 결과가 같고 사이는 쉼표", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "g1"]], {}, "x");
    const over = ok(planPasteAt(home, away, opts(home, away, 3, 1, 1)));
    const ins = ok(planPasteAt(home, away, opts(home, away, 3, 1, 1, { mode: "insert" })));
    expect(notes(over.song, "t1")).toEqual([[0, 1, 60], [2, 1, 67]]);
    expect(notes(ins.song, "t1")).toEqual(notes(over.song, "t1"));
  });

  it("13. 곡 처음(0)에 끼워 넣기: 원래 처음 템포·박자가 L 자리로 간다", () => {
    const home = make([["piano", "c1 d1"]], { tempo: [{ at: rat(0), bpm: 90 }], timeSig: [{ at: rat(0), beats: 3, unit: 4 }] });
    const away = make([["piano", "g1"]], { tempo: [{ at: rat(0), bpm: 150 }] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 1, 1, 1, { mode: "insert" })));
    expect(tempoOf(r.song)).toEqual([[0, 150], [1, 90]]);
    expect(r.song.timeSig.map((e) => [f(e.at), e.beats])).toEqual([[0, 4], [1, 3]]);
  });

  it("14. 이 곡의 범위 메모가 붙일 자리에 걸침 (끼워 넣기): 끝이 L만큼 늘고, 끝이 딱 붙일 자리면 그대로", () => {
    const memo = (id: string, at: number, e: number) => ({ id, at: rat(at), end: rat(e), label: id, kind: "memo" as const });
    const home = make([["piano", "c1 d1 e1"]], { markers: [memo("a", 0, 2), memo("b", 0, 1)] });
    const away = make([["piano", "g1"]], {}, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1, { mode: "insert", markers: false })));
    expect(r.song.markers.map((m) => [m.id, f(m.at), f(m.end!)])).toEqual([["a", 0, 3], ["b", 0, 1]]);
  });

  it("15. 받는 트랙이 잠긴 트랙이면 앱이 확인 창을 띄운다 (계산은 그대로 붙인다)", () => {
    const home = make([["piano", "c1"]]);
    const locked: Song = { ...home, tracks: [{ ...home.tracks[0]!, locked: true } as never] };
    const away = make([["piano", "g1"]], {}, "x");
    expect(planPasteAt(locked, away, opts(locked, away, 2, 1, 1)).ok).toBe(true);
  });

  it("16. PC 게임(틱 셈) 곡: 끝은 게임 모양으로 견주고 곡은 분수 그대로", () => {
    const home = make([["piano", "c1r1t120"]], {}, "", "pc");
    const away = make([["piano", "l12 ggg"]], {}, "x", "pc");
    const r = ok(planPasteAt(home, away, opts(home, away, 1, 1, 1)));
    expect(f(scoreEnd(r.song.tracks, undefined, undefined))).toBe(2);
    expect(r.song.tracks[0]!.notes.map((n) => n.dur)).toEqual([rat(1, 12), rat(1, 12), rat(1, 12)]);
  });
});

describe("이어 붙이기 예외 상황: 원본", () => {
  it("17·18. 범위 메모: 구간 끝을 넘으면 자르고, 구간 앞에서 시작하면 가져오지 않는다", () => {
    const home = make([["piano", "c1"]]);
    const memo = (id: string, at: Rat, e: Rat) => ({ id, at, end: e, label: id, kind: "memo" as const });
    const away = make([["piano", "g1 a1 b1"]], { markers: [memo("over", rat(3, 2), rat(3)), memo("before", rat(1, 2), rat(3, 2))] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 2, 2)));
    expect(r.song.markers.map((m) => [m.label, f(m.at), f(m.end!)])).toEqual([["over", 1.5, 2]]);
  });

  it("19. 울리는 음 때문에 L이 늘어도 고른 구간 밖 템포·박자·조표는 가져오지 않는다", () => {
    const home = make([["piano", "c1 d1"]]);
    const away = make([["piano", "g1. a2"]], { tempo: [{ at: rat(0), bpm: 120 }, { at: rat(3, 2), bpm: 70 }], keys: [{ at: rat(3, 2), fifths: 4 }] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1, { mode: "insert" })));
    expect(r.song.tempo.map((e) => e.bpm)).not.toContain(70);
    expect((r.song.keys ?? []).map((e) => e.fifths)).not.toContain(4);
  });

  it("20. 구간 앞에서 걸쳐 들어오는 음은 가져오지 않고 수를 알린다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "g1. a2 b1"]], {}, "x");
    expect(ok(planPasteAt(home, away, opts(home, away, 2, 2, 3))).stats).toMatchObject({ straddle: 1, incoming: 2 });
  });

  it("21. 원본 트랙의 끝 쉼표가 구간 안이면 받는 트랙·새 트랙 끝에 반영한다", () => {
    const home = make([["piano", "e1"]]);
    const away = make([["piano", "g1r1t120"]], {}, "x");
    const into = ok(planPasteAt(home, away, opts(home, away, 2, 1, 2)));
    expect(end(into.song, "t1")).toBe(3);
    const fresh = ok(planPasteAt(home, away, { ...opts(home, away, 2, 1, 2), map: new Map([["xt1", { kind: "newTrack", playerId: "p1" }]]) }));
    const added = fresh.song.tracks.find((t) => t.id !== "t1")!;
    expect(f(trackEnd(added))).toBe(3);
    // 고른 구간보다 뒤까지 가는 끝 쉼표는 구간 끝에서 자른다
    const cut = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1)));
    expect(end(cut.song, "t1")).toBe(2);
  });

  it("22. 템포 없는 원본(MML@ 글)은 이 곡 템포를 그대로 두고 t120을 넣지 않는다", () => {
    const home = make([["piano", "c1 d1"]], { tempo: [{ at: rat(0), bpm: 90 }] });
    const away = make([["piano", "g1"]], { tempo: [], timeSig: [] }, "x");
    expect(tempoOf(ok(planPasteAt(home, away, opts(home, away, 2, 1, 1))).song)).toEqual([[0, 90]]);
  });

  it("23. 박자가 다른 원본을 덮어쓰고 구간 끝이 이 곡 마디선이 아니면 박자를 가져와도 뒤 마디선이 밀린다고 알린다", () => {
    const home = make([["piano", "c1 d1 e1"]]);
    const away = make([["piano", "l4 ggg"]], { timeSig: [{ at: rat(0), beats: 3, unit: 4 }] }, "x");
    expect(ok(planPasteAt(home, away, opts(home, away, 2, 1, 1))).stats.offBar).toBe(true);
    expect(ok(planPasteAt(home, away, opts(home, away, 2, 1, 1, { tempo: false }))).stats.offBar).toBe(true);
    // 곡 끝 뒤면 밀릴 마디가 없다
    expect(ok(planPasteAt(home, away, opts(home, away, 4, 1, 1))).stats.offBar).toBe(false);
  });

  it("24. 게임 프로필이 다른 원본: v는 이 곡 범위로 맞추고 알린다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "g1"]], {}, "x", "pc");
    const loud: Song = { ...away, tracks: [{ ...away.tracks[0]!, notes: away.tracks[0]!.notes.map((n) => ({ ...n, vol: 99 })) }] };
    const r = ok(planPasteAt(home, loud, opts(home, loud, 2, 1, 1)));
    expect(r.stats).toMatchObject({ profileDiffers: true, clamped: 1 });
  });

  it("25. 이 곡 게임 템포 범위 밖 템포는 가져오되 미리 보기에서 알린다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "g1"]], { tempo: [{ at: rat(0), bpm: 20 }] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1)));
    expect(r.stats.tempoOutside).toBe(1);
    expect(tempoOf(r.song)).toContainEqual([1, 20]);
  });

  it("26. 구간에 음이 없거나 모두 가져오지 않으면 거절한다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "r1 g1"]], {}, "x");
    expect(planPasteAt(home, away, { ...opts(home, away, 2, 1, 1), map: only("xt1", "t1") })).toEqual({ ok: false, problem: "no-notes" });
  });
});

describe("이어 붙이기 예외 상황: 명령과 기록", () => {
  it("27. 실행 취소와 다시 실행: 곡이 정확히 같다 (원곡·영상 위치는 앱이 commitBarEdit로 함께 옮긴다)", () => {
    const home = make([["piano", "c1r1t120", "e1"]], { tempo: [{ at: rat(0), bpm: 100 }] });
    const away = make([["piano", "g1 a1"]], { tempo: [{ at: rat(0), bpm: 140 }] }, "x");
    const o = opts(home, away, 1, 1, 2, { mode: "insert" });
    const plan = ok(planPasteAt(home, away, o));
    const history = new History(home, promiseGuard);
    const after = history.run(pasteSongAt(away, o, "붙이기", plan.promise));
    expect(after).toEqual(plan.song);
    expect(history.undo()).toEqual(home);
    expect(history.redo()).toEqual(plan.song);
  });

  it("28. 약속 검사가 거절하면 곡과 기록이 그대로다", () => {
    const home = make([["piano", "c1 d1", "e1 f1"]]);
    const away = make([["piano", "g1"]], {}, "x");
    const o = opts(home, away, 1, 1, 1);
    const plan = ok(planPasteAt(home, away, o));
    // 소리를 바꾸는 트랙을 비워 둔 (틀린) 약속: 받는 트랙 t1의 음이 바뀌었으니 거절해야 한다
    const history = new History(home, promiseGuard);
    expect(history.run(pasteSongAt(away, o, "붙이기", { ...plan.promise, sound: { ...plan.promise.sound!, tracks: [] } }))).toBe(home);
    expect(history.refused).toBe(true);
    expect(history.canUndo).toBe(false);
  });

  it("29. 새 트랙으로 6트랙을 넘어도 막지 않는다 (경고는 창이 GameProfile 한도로 보인다)", () => {
    const home = make([["piano", "c1", "c1", "c1"], ["lute", "c1", "c1", "c1"]]);
    const away = make([["flute", "g1"]], {}, "x");
    const r = ok(planPasteAt(home, away, { ...opts(home, away, 2, 1, 1), map: new Map([["xt1", { kind: "newScore" }]]) }));
    expect(r.song.tracks).toHaveLength(7);
  });

  it("30. 분수 계산이 안전한 정수 범위를 넘으면 멈추지 않고 거절한다 (창의 미리 보기도 같다)", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "g1"]], {}, "x");
    // 음 끝(시작 + 길이)만 계산해도 분모가 안전한 정수 범위를 넘는 음
    const fine: Note[] = [{ id: "f1", start: rat(1, 999983 * 999979), dur: rat(1, 999961 * 999959), pitch: 60, vol: 10, tie: "none" }];
    const weird: Song = { ...away, tracks: [{ ...plain(away).tracks[0]!, notes: fine }] };
    const r = planPasteAt(home, weird, opts(home, weird, 2, 1, 1));
    expect(r).toEqual({ ok: false, problem: "range" });
  });
});

describe("원본 조각 (cutBlock) 불변 조건", () => {
  it("무작위 원본 500개: 조각 안 모든 자리는 0 이상 take 이하 (음 끝만 ring까지), 처음 값은 0 자리", () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 500; seed++) {
      const source = randomSong(seed + 5000, "x");
      const r = rng(seed);
      const ends = source.tracks.flatMap((t) => t.notes.map((n) => f(add(n.start, n.dur))));
      const last = Math.max(1, ...ends);
      const from = rat(int(r, 0, Math.floor(last)) * 4, 4);
      const to = add(from, pick(r, [rat(1, 2), rat(1), rat(3, 2), rat(9, 4)]));
      const b = cutBlock(source, from, to, () => r() < 0.8);
      const inside = (x: Rat, upTo: Rat) => cmp(x, rat(0)) >= 0 && cmp(x, upTo) <= 0;
      const fail = (why: string) => bad.push(`씨앗 ${seed}: ${why}`);
      for (const t of b.tracks) {
        for (const n of t.notes) {
          if (!inside(n.start, b.take) || !(cmp(n.start, b.take) < 0)) fail("음 시작");
          if (!inside(add(n.start, n.dur), b.ring)) fail("음 끝");
          if (n.made !== undefined) fail("만든 기록 표시");
        }
        if (!inside(t.end, cmp(b.ring, b.take) > 0 ? b.ring : b.take)) fail("트랙 끝");
      }
      for (const map of [b.tempo, b.timeSig, b.keys]) {
        if (!map) continue;
        if (cmp(map[0]!.at, rat(0)) !== 0) fail("처음 값");
        for (const e of map) if (!inside(e.at, b.take) || cmp(e.at, b.take) === 0) fail("지도 자리");
      }
      for (const m of b.markers) {
        if (!inside(m.at, b.take) || cmp(m.at, b.take) === 0) fail("마커 자리");
        if (m.end && (!inside(m.end, b.take) || cmp(m.end, m.at) <= 0)) fail("메모 끝");
      }
      // shiftBlock은 자리마다 at을 더하기만 한다
      const moved = shiftBlock(b, rat(3));
      if (moved.tracks.some((t, k) => cmp(t.end, add(b.tracks[k]!.end, rat(3))) !== 0)) fail("shiftBlock 트랙 끝");
    }
    expect(bad).toEqual([]);
  });
});

describe("붙일 마디 처음 값", () => {
  it("곡 끝(끝 쉼표 포함) 다음 마디: 끝 쉼표 마디 위에 붙지 않는다", () => {
    const home = make([["piano", "c1r1t120"]]);
    const away = make([["piano", "g1"]], {}, "x");
    expect(pasteDefaults(home, away).atBar).toBe(3);
    expect(pasteDefaults(plain(home), away).atBar).toBe(2);
  });
});

describe("o0보다 낮은 음이 든 트랙", () => {
  it("구간 끝에 쉼표가 있어도 붙이고, 음 높이와 길이를 지킨다", () => {
    // o0c 아래로 내린 음은 원문으로만 적을 수 있다. 출력기는 옥타브째 올려 쓰므로 다시 읽은 높이가 음 목록과 다르다
    const home = make([["piano", ""]]);
    const away = make([["piano", "o0l4c<fr2r1c1"]], {}, "x");
    const low = away.tracks[0]!.notes[1]!.pitch;
    expect(low).toBeLessThan(11);
    const r = ok(planPasteAt(home, away, opts(home, away, 1, 1, 2)));
    expect(track(r.song, "t1").notes.map((n) => n.pitch)).toEqual([12, low]);
    expect(end(r.song, "t1")).toBe(2);
  });
});
