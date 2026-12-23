import { describe, expect, it } from "vitest";
import { History, rat, withPromise, type EditPromise, type Song } from "@mmlce/core";
import { insertTime, parseTrackText, planPasteAt, promiseBreak, promiseGuard, setTracksNotes, type PasteTarget } from "../src/index.js";
import { make, opts, plain } from "./paste-helpers.js";

/** 트랙 하나의 음을 글로 바꾼 곡 (원문은 버린다) */
function withNotes(song: Song, trackId: string, text: string): Song {
  return {
    ...song,
    tracks: song.tracks.map((t) => {
      if (t.id !== trackId) return t;
      const { mml: _m, ...rest } = t;
      return { ...rest, notes: parseTrackText(trackId, { text }).notes.map((n, k) => ({ ...n, id: `${trackId}n${k}` })) };
    }),
  };
}

const r = (x: number) => rat(Math.round(x * 48), 48);
const over = (from: number, to: number, tracks = ["t1"]): EditPromise => ({ sound: { from: r(from), to: r(to), tracks }, maps: { from: r(from), to: r(to) } });

describe("약속 검사 (keepsPromise)", () => {
  it("아무것도 안 바뀐 곡은 지킨다", () => {
    const song = make([["piano", "c1 d1r1t120", "e1"]], { tempo: [{ at: rat(0), bpm: 100 }], markers: [{ id: "m1", at: rat(1), label: "A", kind: "memo", end: rat(2) }] });
    expect(promiseBreak(song, song, over(1, 2))).toBeUndefined();
    expect(promiseBreak(song, song, {})).toBeUndefined();
  });

  it("틀린 결과 1: 구간을 통째로 덮는 음의 뒤 조각이 없다 (Codex 1차)", () => {
    const meter = { timeSig: [{ at: rat(0), beats: 2, unit: 4 }] };
    const before = plain(make([["piano", "c1."]], meter));
    // 2마디(0.5~1)를 덮어쓰고 뒤 조각(1~1.5)을 잃은 결과
    const after = withNotes(before, "t1", "c2a2");
    expect(promiseBreak(before, after, over(0.5, 1))).toBe("sound");
    expect(promiseBreak(before, withNotes(before, "t1", "c2a2c2"), over(0.5, 1))).toBeUndefined();
  });

  it("틀린 결과 2: 받는 트랙의 끝 쉼표가 사라졌다 (Codex 5차)", () => {
    const before = make([["piano", "c1r1t120"]]);
    const after = withNotes(before, "t1", "g1");
    expect(promiseBreak(before, after, over(0, 1))).toBe("track-end");
  });

  it("틀린 결과 3: 끼워 넣기에서 트랙 끝을 밀지 않았다 (Codex 5차)", () => {
    const before = make([["piano", "c1r1t120"]]);
    // 0에 1마디를 넣었으니 끝은 3이어야 한다. 끝 쉼표를 2까지만 지킨 결과
    const after = { ...withNotes(before, "t1", "g1c1"), tracks: [{ ...withNotes(before, "t1", "g1c1").tracks[0]!, mml: { text: "g1c1t120" } }] };
    const gap: EditPromise = { gap: { at: rat(0), length: rat(1) }, sound: { from: rat(0), to: rat(1), tracks: ["t1"] } };
    expect(promiseBreak(before, after, gap)).toBe("track-end");
    const ok = { ...after, tracks: [{ ...after.tracks[0]!, mml: { text: "g1c1r1t120" } }] };
    expect(promiseBreak(before, ok, gap)).toBeUndefined();
  });

  it("틀린 결과 4: 범위 메모의 끝이 시작보다 앞이거나 옮기지 않았다 (Codex 4차)", () => {
    const before = make([["piano", "c1 d1 e1"]], { markers: [{ id: "m1", at: rat(1), label: "A", kind: "memo", end: rat(2) }] });
    const backwards = { ...before, markers: [...before.markers, { id: "m2", at: rat(2), label: "B", kind: "memo" as const, end: rat(1) }] };
    expect(promiseBreak(before, backwards, over(0, 1))).toBe("memos");
    // 끼워 넣기: 메모 끝은 넣은 자리보다 뒤이므로 밀려야 한다
    const short = make([["piano", "c1"]], { markers: before.markers });
    const gap: EditPromise = { gap: { at: rat(3, 2), length: rat(1) } };
    expect(promiseBreak(short, short, gap)).toBe("memos");
    const moved = { ...short, markers: [{ ...short.markers[0]!, end: rat(3) }] };
    expect(promiseBreak(short, moved, gap)).toBeUndefined();
  });

  it("틀린 결과 5: 고른 구간 밖 원본 템포를 가져왔다 (Codex 2차)", () => {
    const before = make([["piano", "c1 d1 e1 f1"]], { tempo: [{ at: rat(0), bpm: 120 }] });
    const after = { ...before, tempo: [{ at: rat(0), bpm: 120 }, { at: rat(1), bpm: 90 }, { at: rat(5, 2), bpm: 80 }] };
    expect(promiseBreak(before, after, over(1, 2))).toBe("maps");
    // 박자도 같다: 구간 밖에서 박자가 바뀌면 거절
    const meter = { ...before, timeSig: [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(3), beats: 3, unit: 4 }] };
    expect(promiseBreak(before, meter, over(1, 2))).toBe("maps");
  });

  it("틀린 결과 6: 짧게 끊기로 마지막 음을 줄여 트랙이 짧아졌다 (Codex 4차)", () => {
    const before = plain(make([["piano", "c1 d1"]]));
    const after = withNotes(before, "t1", "c1 d2");
    expect(promiseBreak(before, after, {})).toBe("track-end");
    // 끝 쉼표로 길이를 지키면 통과
    const kept = { ...after, tracks: [{ ...after.tracks[0]!, mml: { text: "c1d2r2t120" } }] };
    expect(promiseBreak(before, kept, {})).toBeUndefined();
  });

  it("틀린 결과 7: 템포를 가져오지 않는 끼워 넣기 뒤에 템포를 바꿨다 (Codex 6차)", () => {
    const before = make([["piano", "c1 d1 e1"]], { tempo: [{ at: rat(0), bpm: 120 }] });
    const gap: EditPromise = { gap: { at: rat(1), length: rat(1) } };
    const moved = withNotes(before, "t1", "c1r1d1e1");
    const bad = { ...moved, tempo: [{ at: rat(0), bpm: 120 }, { at: rat(1), bpm: 150 }] };
    expect(promiseBreak(before, bad, gap)).toBe("maps");
  });

  it("틀린 결과 8: 받지 않는 트랙의 &를 마음대로 풀었다 (Codex 6차)", () => {
    const before = plain(make([["piano", "c1&c1 d1", "e1 f1"]]));
    const untied = { ...before, tracks: [{ ...before.tracks[0]!, notes: before.tracks[0]!.notes.map((n) => ({ ...n, tie: "none" as const })) }, before.tracks[1]!] };
    expect(promiseBreak(before, untied, over(2, 3, ["t2"]))).toBe("notes");
    expect(promiseBreak(before, before, over(2, 3, ["t2"]))).toBeUndefined();
    // 뒤 음 없는 &(e1&r1)는 받지 않는 트랙에서 그대로 두면 지킨다 (Codex 7차)
    const dangling = make([["piano", "c1d1", "e1&r1"]]);
    expect(promiseBreak(dangling, dangling, over(0, 1))).toBeUndefined();
  });

  it("바른 결과: 뒤 음 없는 &가 있는 받지 않는 트랙 뒤에 끼워 넣기 (Codex 8차, 검사기를 마디 넣기와 같게)", () => {
    const before = make([["piano", "c1d1e1", "e1&r1f1"]]);
    const gap: EditPromise = { gap: { at: rat(1), length: rat(1) } };
    // 마디 넣기를 그대로 돌린 곡은 늘 지킨다
    expect(promiseBreak(before, insertTime(rat(1), rat(1)).apply(before), gap)).toBeUndefined();
    // 첫 트랙에만 g1을 끼워 넣는 붙이기 (템포는 가져오지 않음)
    const source = make([["piano", "g1"]], {}, "x");
    const o = opts(before, source, 2, 1, 1, { mode: "insert", tempo: false, map: new Map<string, PasteTarget>([["xt1", { kind: "track", trackId: "t1" }]]) });
    const result = planPasteAt(before, source, o);
    expect(result.ok ? "ok" : result.problem).toBe("ok");
  });

  it("틀린 결과 9: 구간 안 음의 볼륨을 바꿔 &로 이은 구간 밖 음까지 크게 울린다 (Codex 9차)", () => {
    const before = plain(make([["piano", "v8c1&v4c1 d1"]]));
    const louder = { ...before, tracks: [{ ...before.tracks[0]!, notes: before.tracks[0]!.notes.map((n, k) => (k === 0 ? { ...n, vol: 12 } : n)) }] };
    expect(promiseBreak(before, louder, over(0, 1))).toBe("sound");
    expect(promiseBreak(before, before, over(0, 1))).toBeUndefined();
  });

  it("바른 결과: 볼륨이 다른 & 사슬을 붙이기가 끊어도 남은 음은 원래 울리던 볼륨을 지킨다 (Codex 10차)", () => {
    const before = make([["piano", "v8c1&v4c1 d1"]]);
    const source = make([["piano", "g1"]], {}, "x");
    for (const [mode, at] of [["overwrite", 1], ["insert", 2]] as const) {
      const result = planPasteAt(before, source, opts(before, source, at, 1, 1, { mode, tempo: false }));
      expect(result.ok ? "ok" : result.problem).toBe("ok");
      if (!result.ok) continue;
      const c = result.song.tracks[0]!.notes.filter((n) => n.pitch === before.tracks[0]!.notes[1]!.pitch && n.start.n / n.start.d >= 1);
      expect(c.every((n) => n.vol === 8)).toBe(true);
    }
  });

  it("받지 않는 트랙의 음이 바뀌면 거절, 겹친 음·겹친 id도 거절", () => {
    const before = plain(make([["piano", "c1 d1", "e1 f1"]]));
    expect(promiseBreak(before, withNotes(before, "t2", "e1 g1"), over(1, 2))).toBe("notes");
    const overlap = { ...before, tracks: [{ ...before.tracks[0]!, notes: [...before.tracks[0]!.notes, { ...before.tracks[0]!.notes[0]!, id: "z", start: rat(1, 2) }] }, before.tracks[1]!] };
    expect(promiseBreak(before, overlap, {})).toBe("notes-shape");
  });

  it("편집 검사(promiseGuard)로 History.run이 거절하고 곡과 기록이 그대로다. 짧게 끊기도 같은 약속을 건다", () => {
    const song = plain(make([["piano", "c1 d1"]]));
    const history = new History(song, promiseGuard);
    // 원문 끝 쉼표를 지키지 못하는(지킬 원문이 없는) 줄이기 + 약속
    const bad = withPromise({ label: "x", apply: (s) => withNotes(s, "t1", "c1 d2"), invert: () => ({ label: "x", apply: () => song, invert: () => bad }) }, {});
    expect(history.run(bad)).toBe(song);
    expect(history.refused).toBe(true);
    expect(history.canUndo).toBe(false);
    // 짧게 끊기처럼 "hold"로 끝을 지키면 받는다
    const gate = withPromise(setTracksNotes([{ trackId: "t1", notes: parseTrackText("t1", { text: "c1 d2" }).notes }], "짧게 끊기", "hold"), {});
    const after = history.run(gate);
    expect(history.refused).toBe(false);
    expect(after).not.toBe(song);
  });
});
