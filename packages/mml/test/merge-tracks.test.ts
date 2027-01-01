import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, PC_PROFILE, rat, type Note, type Player, type Song, type Track } from "@mmlce/core";
import { canWriteExactly, dropPlaces, gameTimeline, mergeFit, mergeTies, mergeTracksResult, mergeTracksSong, noteChains, parseTrackText, planTrackMerge } from "../src/index.js";

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };

function track(id: string, text: string, extra: Partial<Track> = {}): Track {
  return { id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, ...extra };
}

function song(tracks: Track[]): Song {
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [piano], tracks };
}

const sound = (s: Song) =>
  s.tracks
    .flatMap((t) => mergeTies(t.notes).map((n) => `${n.start.n}/${n.start.d}:${n.pitch}:${n.dur.n}/${n.dur.d}:${n.vol}`))
    .sort();

// 위: 2박마다 쉰다. 가운데: 계속 울린다. 조각: 위가 쉬는 자리에만 음
const top = "o5 c4 d4 r2 e4 f4 r2";
const middle = "o4 c2 d2 e2 f2";
const pieces = "r2 o5 e4 r4 r2 g4 r4";

describe("planTrackMerge 1단계 (음을 빼지 않음)", () => {
  it("비울 트랙의 음을 쉬는 트랙으로 옮기고 지운다", () => {
    const s = song([track("a", top), track("b", middle), track("c", pieces)]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 1 });
    expect(r.kept).toBeUndefined();
    expect(r.emptied).toEqual(["c"]);
    expect(r.dropped).toEqual([]);
    expect(r.moved).toBe(2);
    expect(r.song.tracks.map((t) => t.id)).toEqual(["a", "b"]);
    expect(sound(r.song)).toEqual(sound(s));
  });

  it("자리가 모자라면 그 트랙은 그대로 두고 넣지 못한 음 수를 알린다", () => {
    // 조각 첫 음이 위·가운데 모두 울리는 자리에 있다
    const s = song([track("a", top), track("b", middle), track("c", "o5 g4 r4 r2 r2 g4 r4")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 1 });
    expect(r.emptied).toEqual([]);
    expect(r.stuck).toEqual([{ trackId: "c", left: 1 }]);
    expect(r.song).toBe(s);
  });
});

describe("2단계 (겹친 음만 뺌)", () => {
  // 비울 트랙: 첫 음은 가운데 트랙 o4c와 옥타브 겹침(o5c), 둘째 음은 겹치지 않는 o5g. 둘 다 받을 자리가 없다
  const busy = "o5 c4 c4 d4 d4 e4 e4 f4 f4";
  it("다른 트랙에서 같은 음 이름이 울리는 음만 뺀다", () => {
    const s = song([track("a", busy), track("b", middle), track("c", "o5 c4")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 2 });
    expect(r.emptied).toEqual(["c"]);
    expect(r.dropped.map((d) => d.note.pitch)).toEqual([72]);
    expect(r.dropped[0]!.trackId).toBe("c");
  });

  it("화음 음이 빠지면 같은 자리에서 함께 치던 같은 손의 남은 음 v를 올려 화음 크기를 맞춘다", () => {
    // 0박: a o5c(v8)·c o5c(v8)가 오른손 두 음, b o4c는 왼손. c를 빼면 오른손이 두 음 → 한 음: v8 → v10 (3 dB)
    const s = song([track("a", busy), track("b", middle), track("c", "o5 c4")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 2 });
    expect(r.louder?.map((x) => [x.note.pitch, x.note.vol, x.vol])).toEqual([[72, 8, 10]]);
    const a = r.song.tracks.find((t) => t.id === "a")!;
    expect(a.notes.map((n) => n.vol)).toEqual([10, 8, 8, 8, 8, 8, 8, 8]);
    // 왼손(b)은 그대로
    expect(r.song.tracks.find((t) => t.id === "b")!.notes.every((n) => n.vol === 8)).toBe(true);
    // 잠근 트랙 음은 v를 바꾸지 않는다
    const lockedA = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 2 }, new Set(["a"]));
    expect(lockedA.louder ?? []).toEqual([]);
  });

  it("v를 올린 트랙이 원문 끝 쉼표로 길이를 지키고 있어도 거절하지 않는다", () => {
    const s = song([track("a", `${busy} r1r1`, { mml: { text: `${busy} r1r1` } }), track("b", middle), track("c", "o5 c4")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 2 });
    expect(r.kept).toBeUndefined();
    expect(r.louder?.map((x) => x.vol)).toEqual([10]);
    // 악보 끝(원문 끝 쉼표로 지킨 길이)이 병합 전과 같다
    const end = (x: Song) => gameTimeline(x, MOBILE_PROFILE).split("\n")[0]!.split(" ").pop();
    expect(end(r.song)).toBe(end(s));
  });

  it("겹치지 않는 음은 남길 트랙의 겹친 음을 대신 빼고 넣는다. 그런 음도 없으면 그대로 둔다", () => {
    // o5g는 겹치지 않는다. 그 자리 a의 o5c는 b의 o4c와 옥타브로 겹치니 그 음을 대신 뺀다
    const s = song([track("a", busy), track("b", middle), track("c", "o5 g4")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 2 });
    expect(r.emptied).toEqual(["c"]);
    expect(r.dropped.map((d) => [d.trackId, d.note.pitch])).toEqual([["a", 72]]);
    // a가 o5d(겹치지 않음)를 내는 자리면 뺄 음이 없다
    const s2 = song([track("a", "o5 d4 c4 d4 d4 e4 e4 f4 f4"), track("b", middle), track("c", "o5 g4")]);
    const r2 = mergeTracksResult(s2, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 2 });
    expect(r2.emptied).toEqual([]);
    expect(r2.stuck).toEqual([{ trackId: "c", left: 1 }]);
    expect(r2.song).toBe(s2);
  });
});

describe("3단계 (자리 없는 음은 뺌, 바깥 음 지킴)", () => {
  it("가운데 음은 빼고, 맨 위 음이면 남길 트랙의 가운데 음을 대신 뺀다", () => {
    // a: o5c(위), b: o3c(아래), c: o4e(가운데) → c는 그냥 뺀다
    const inner = song([track("a", "o5 c1"), track("b", "o3 c1"), track("c", "o4 e1")]);
    const r = mergeTracksResult(inner, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 3 });
    expect(r.emptied).toEqual(["c"]);
    expect(r.dropped.map((d) => d.note.pitch)).toEqual([64]);

    // a: o4e(가운데), b: o3c(아래), c: o5g(맨 위) → a의 가운데 음을 빼고 c를 a에 넣는다
    const outer = song([track("a", "o4 e1"), track("b", "o3 c1"), track("c", "o5 g1")]);
    const r2 = mergeTracksResult(outer, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 3 });
    expect(r2.emptied).toEqual(["c"]);
    expect(r2.dropped.map((d) => [d.trackId, d.note.pitch])).toEqual([["a", 64]]);
    expect(r2.song.tracks.find((t) => t.id === "a")!.notes.map((n) => n.pitch)).toEqual([79]);
  });

  it("우선 트랙 음은 빼지 않는다: 가운데 음이라도 다른 트랙 음을 대신 뺀다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o4 c1"), track("m", "o4 g1"), track("d", "o3 c1")]);
    // m(가운데 o4g)을 비우면서 우선 → 가운데인 b(o4c)를 빼고 들어간다
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b", "d"], remove: ["m"], level: 3, priority: "m" });
    expect(r.emptied).toEqual(["m"]);
    expect(r.dropped.map((d) => [d.trackId, d.note.pitch])).toEqual([["b", 60]]);
    // 우선 트랙이 남길 트랙이면 그 음은 대신 빼지 않는다
    const r2 = planTrackMerge(s, { keep: ["a", "b", "d"], remove: ["m"], level: 3, priority: "b" });
    expect(r2.dropped.map((d) => d.trackId)).toEqual(["m"]);
  });

  it("게임 출력은 원래 곡에서 뺀 음만 지우고 남은 화음 v를 다시 맞춘 것과 같다", () => {
    const s = song([track("a", "o5 c2 d2 e2 f2"), track("b", "o3 c1 c1"), track("c", "o4 e4 g4 e4 g4 e4 g4 e4 g4")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 3 });
    expect(r.kept).toBeUndefined();
    expect(r.dropped.length).toBe(8);
    const gone = new Set(r.dropped.map((d) => d.note));
    const louder = new Map((r.louder ?? []).map((x) => [x.note, x.vol]));
    // 0·1 자리(b o3c가 함께 시작)에서 a의 위 음과 c의 가운데 음이 오른손 두 음이었다: c를 빼면 a 음 v8 → v10.
    // 1/2·3/2 자리는 a 음과 c 음이 10반음 넘게 떨어져 다른 손으로 본다
    expect([...louder.values()]).toEqual([10, 10]);
    const expected = {
      ...s,
      tracks: s.tracks.filter((t) => t.id !== "c").map((t) => ({ ...t, notes: t.notes.filter((n) => !gone.has(n)).map((n) => ({ ...n, vol: louder.get(n) ?? n.vol })) })),
    };
    expect(gameTimeline(r.song, MOBILE_PROFILE)).toBe(gameTimeline(expected, MOBILE_PROFILE));
  });
});

describe("mergeTracksSong", () => {
  it("잠근 트랙은 비우지도 받지도 않고, 실행 취소하면 앞 곡", () => {
    const s = song([track("a", top), track("b", middle), track("c", pieces)]);
    const locked = new Set(["c"]);
    expect(mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 3 }, locked).song).toBe(s);
    const command = mergeTracksSong(MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 1 });
    const after = command.apply(s);
    expect(after.tracks).toHaveLength(2);
    expect(command.invert(s).apply(after)).toBe(s);
  });
});

describe("트랙은 남기고 옮길 수 있는 음만 몰기 (partial)", () => {
  // 조각 첫 음(o5g)은 위·가운데 모두 울리는 자리라 못 넣고, 셋째 음(o5g, 6박)은 위가 쉬는 자리라 넣을 수 있다
  const stuckFirst = "o5 g4 r4 r2 r2 g4 r4";

  it("자리가 있는 음은 옮기고 못 넣은 음은 그 트랙에 남긴다. 트랙은 지우지 않고 소리는 그대로", () => {
    const s = song([track("a", top), track("b", middle), track("c", stuckFirst)]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 1, partial: true });
    expect(r.kept).toBeUndefined();
    expect(r.emptied).toEqual([]);
    expect(r.partial).toEqual(["c"]);
    expect(r.stuck).toEqual([{ trackId: "c", left: 1 }]);
    expect(r.moved).toBe(1);
    expect(r.dropped).toEqual([]);
    expect(r.song.tracks.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(r.song.tracks.find((t) => t.id === "c")!.notes.map((n) => n.pitch)).toEqual([79]);
    // 음 수 합과 소리(음 자리·높이·길이·v)가 같다
    expect(sound(r.song)).toEqual(sound(s));
    expect(gameTimeline(r.song, MOBILE_PROFILE)).toBe(gameTimeline(s, MOBILE_PROFILE));
  });

  it("끄면 지금과 같다 (그 트랙 몫을 모두 되돌린다)", () => {
    const s = song([track("a", top), track("b", middle), track("c", stuckFirst)]);
    const off = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 1, partial: false });
    expect(off.song).toBe(s);
    expect(off.partial).toEqual([]);
    expect(off.stuck).toEqual([{ trackId: "c", left: 1 }]);
  });

  it("옮길 음이 하나도 없으면 곡은 그대로", () => {
    const s = song([track("a", "o5 c1 c1"), track("b", "o4 c1 c1"), track("c", "o5 g1")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 1, partial: true });
    expect(r.song).toBe(s);
    expect(r.partial).toEqual([]);
    expect(r.moved).toBe(0);
  });

  it("다 비울 수 있는 트랙은 지금처럼 지운다", () => {
    const s = song([track("a", top), track("b", middle), track("c", pieces)]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 1, partial: true });
    expect(r.emptied).toEqual(["c"]);
    expect(r.partial).toEqual([]);
    expect(r.song.tracks.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("&로 이은 묶음은 통째로 옮기거나 통째로 남긴다", () => {
    // 첫 묶음(o5g4&g4)은 위가 쉬지 않아 못 넣고, 뒤 묶음(6박 o5g8&g8)은 위가 쉬는 자리라 통째로 옮긴다
    const s = song([track("a", top), track("b", middle), track("c", "o5 g4&g4 r2 r2 g8&g8 r4")]);
    const plan = planTrackMerge(s, { keep: ["a", "b"], remove: ["c"], level: 1, partial: true });
    expect(plan.partial).toEqual(["c"]);
    expect(plan.stuck).toEqual([{ trackId: "c", left: 2 }]);
    expect(plan.moved).toBe(2);
    expect(plan.song.tracks.find((t) => t.id === "c")!.notes).toHaveLength(2);
  });

  it("실행 명령으로 적용해도 같은 결과", () => {
    const s = song([track("a", top), track("b", middle), track("c", stuckFirst)]);
    const next = mergeTracksSong(MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 1, partial: true }).apply(s);
    expect(next.tracks.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(sound(next)).toEqual(sound(s));
  });
});

describe("중요한 음 남기기 (choose: score)", () => {
  const base = { keep: ["a", "b"], remove: ["c"], level: 3 } as const;
  const droppedOf = (r: { dropped: readonly { trackId: string; note: { pitch: number } }[] }) => r.dropped.map((d) => [d.trackId, d.note.pitch]);

  it("예전 방식을 고르면 음 하나까지 같고, 1단계는 어느 방식이든 같다", () => {
    const s = song([track("a", "o5 c2 d2 e2 f2"), track("b", "o3 c1 c1"), track("c", "o4 e4 g4 e4 g4 e4 g4 e4 g4")]);
    for (const level of [1, 2, 3] as const) {
      const now = mergeTracksResult(s, MOBILE_PROFILE, { ...base, level });
      expect(mergeTracksResult(s, MOBILE_PROFILE, { ...base, level, choose: "legacy", weights: { a: "high", c: "low" }, trim: true })).toEqual(now);
    }
    const one = song([track("a", top), track("b", middle), track("c", pieces)]);
    const plain = mergeTracksResult(one, MOBILE_PROFILE, { ...base, level: 1 });
    expect(mergeTracksResult(one, MOBILE_PROFILE, { ...base, level: 1, choose: "score", trim: true })).toEqual(plain);
  });

  it("비울 트랙의 가운데 음보다 남길 트랙의 겹친 음이 덜 아까우면 그 음을 뺀다", () => {
    // a: 맨 위 o5g, b: a와 같은 음 이름 o4g(겹친 음), d: 맨 아래, c: 겹치지 않는 o4e
    const s = song([track("a", "o5 g1"), track("b", "o4 g1"), track("d", "o3 c1"), track("c", "o4 e1")]);
    const options = { keep: ["a", "b", "d"], remove: ["c"], level: 3 } as const;
    expect(droppedOf(mergeTracksResult(s, MOBILE_PROFILE, options))).toEqual([["c", 64]]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { ...options, choose: "score" });
    expect(r.kept).toBeUndefined();
    expect(droppedOf(r)).toEqual([["b", 67]]);
  });

  it("같은 높이로 겹친 음(유니즌)이 먼저 빠진다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o4 e1"), track("d", "o3 c1"), track("c", "o4 e1")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b", "d"], remove: ["c"], level: 3, choose: "score" });
    expect(r.dropped.map((d) => d.note.pitch)).toEqual([64]);
    expect(r.song.tracks.flatMap((t) => t.notes.map((n) => n.pitch)).sort()).toEqual([48, 64, 72]);
  });

  it("한 성부가 잇달아 사라지지 않는다: 예전 방식보다 연속 빠짐이 짧다", () => {
    // 가운데 성부 둘(b, c)이 같은 박자로 움직인다. 예전에는 비울 c만 모두 빠졌다
    const s = song([track("a", "o5 g1 g1"), track("b", "o4 e4 f4 e4 f4 e4 f4 e4 f4"), track("d", "o3 c1 c1"), track("c", "o4 a4 b4 a4 b4 a4 b4 a4 b4")]);
    const options = { keep: ["a", "b", "d"], remove: ["c"], level: 3 } as const;
    const longest = (r: { dropped: readonly { trackId: string; note: { start: { n: number; d: number } } }[] }) => {
      let run = 0;
      let best = 0;
      for (let i = 0; i < 8; i++) {
        run = r.dropped.some((d) => d.trackId === "c" && d.note.start.n / d.note.start.d === i / 4) ? run + 1 : 0;
        best = Math.max(best, run);
      }
      return best;
    };
    const old = mergeTracksResult(s, MOBILE_PROFILE, options);
    const now = mergeTracksResult(s, MOBILE_PROFILE, { ...options, choose: "score" });
    expect(longest(old)).toBe(8);
    expect(now.kept).toBeUndefined();
    expect(now.dropped).toHaveLength(8);
    expect(longest(now)).toBeLessThan(8);
  });

  it("지킴 트랙은 여럿이어도 빼지도 줄이지도 않고, 낮게 둔 트랙이 먼저 빠진다", () => {
    const s = song([track("a", "o5 g1"), track("b", "o4 e1"), track("d", "o3 c1"), track("c", "o4 a1")]);
    const options = { keep: ["a", "b", "d"], remove: ["c"], level: 3, choose: "score", trim: true } as const;
    expect(droppedOf(mergeTracksResult(s, MOBILE_PROFILE, { ...options, weights: { b: "low" } }))).toEqual([["b", 64]]);
    expect(droppedOf(mergeTracksResult(s, MOBILE_PROFILE, { ...options, weights: { c: "low" } }))).toEqual([["c", 69]]);
    const all = mergeTracksResult(s, MOBILE_PROFILE, { ...options, weights: { a: "guard", b: "guard", c: "guard", d: "guard" } });
    expect(all.song).toBe(s);
    expect(all.stuck).toEqual([{ trackId: "c", left: 1 }]);
  });

  it("2단계는 겹친 음 이름이 아닌 음을 빼지 않는다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o4 e1"), track("c", "o4 g1")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { ...base, level: 2, choose: "score" });
    expect(r.song).toBe(s);
    expect(r.dropped).toEqual([]);
  });
});

describe("끝 줄여 넣기 (trim)", () => {
  const base = { keep: ["a", "b"], remove: ["c"], level: 3, choose: "score", trim: true } as const;

  it("울리던 음의 끝을 줄여 새 음의 시작을 살린다", () => {
    // b의 o4e가 2분음표 + 8분음표 울리는데 c가 2분음표 자리에서 들어온다
    const s = song([track("a", "o5 c1"), track("b", "o4 e2&e8 r4."), track("c", "r2 o4 g2")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, base);
    expect(r.kept).toBeUndefined();
    expect(r.dropped).toEqual([]);
    expect(r.trimmed.map((t) => [t.trackId, t.notes[0]!.pitch, t.at, t.end])).toEqual([["b", 64, { n: 1, d: 2 }, { n: 5, d: 8 }]]);
    expect(sound(r.song)).toEqual(["0/1:64:1/2:8", "0/1:72:1/1:8", "1/2:67:1/2:8"]);
    // 끄면 음 하나가 통째로 빠진다
    expect(mergeTracksResult(s, MOBILE_PROFILE, { ...base, trim: false }).dropped).toHaveLength(1);
  });

  it("넣을 음의 끝을 줄여 넣고, &로 이은 음은 끊은 자리 뒤를 버린다", () => {
    const s = song([track("a", "o5 c1"), track("b", "r2r8 o4 e4."), track("c", "o4 g4&g4&g4 r4")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, base);
    expect(r.kept).toBeUndefined();
    expect(r.dropped).toEqual([]);
    expect(r.trimmed).toHaveLength(1);
    expect(r.trimmed[0]!.notes.length).toBe(s.tracks[2]!.notes.length);
    expect(sound(r.song)).toEqual(["0/1:67:5/8:8", "0/1:72:1/1:8", "5/8:64:3/8:8"]);
  });

  it("슬라이드(높이가 다른 &)는 도착 음 안에서만 끊는다: 도착 음이 사라지는 자리에서는 줄이지 않는다", () => {
    // 가: 2분음표 도에서 미끄러져 미에 닿는다. 다: 미끄러지기 시작하는 자리에 들어올 음
    const slide = song([track("a", "o4 c2&c+32&d32&d+32&e4&e8&e32"), track("b", "o3 c1"), track("c", "r2 o5 c2")]);
    const options = { keep: ["a", "b"], remove: ["c"], level: 3 as const, choose: "score" as const, trim: true, weights: { b: "guard" as const } };
    const early = planTrackMerge(slide, options);
    expect(early.trimmed).toEqual([]);
    expect(early.dropped.length).toBeGreaterThan(0);
    // 도착 음이 넉넉히 난 뒤에 들어오면 그 끝만 줄인다
    const late = planTrackMerge(song([track("a", "o4 c16&d16&e2.&e8"), track("b", "o3 c1"), track("c", "r2. o5 c4")]), options);
    expect(late.dropped).toEqual([]);
    expect(late.trimmed[0]!.kept.map((n) => n.pitch)).toEqual([60, 62, 64]);
  });

  it("슬라이드 점수는 가장 오래 나는 높이로 매긴다: 짧은 첫 음이 맨 위여도 맨 위 음으로 보지 않는다", () => {
    // 가: o5e에서 미끄러져 내려와 o4e(가운데 음)로 오래 난다. 다: 그 뒤에 들어올 맨 위 음 o5c
    const s = song([track("a", "o5 e32&d32&o4 e2...&e32&e32"), track("b", "o3 c1"), track("c", "r16 o5 c2...")]);
    const r = planTrackMerge(s, { keep: ["a", "b"], remove: ["c"], level: 3, choose: "score" });
    expect(r.dropped.map((d) => d.note.pitch)).toEqual([76, 74, 64, 64, 64]);
  });

  it("절반도 남지 않고 4분음표보다 짧아지면 줄이지 않는다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o4 e4 r2."), track("c", "r16 o4 g4 r2r8r16")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, base);
    expect(r.trimmed).toEqual([]);
    expect(r.dropped).toHaveLength(1);
  });

  it("지킴 트랙 음은 줄이지 않는다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o4 e2&e8 r4."), track("c", "r2 o4 g2")]);
    // 나만 지키면 가의 끝을 줄여 음을 빼지 않는다
    const one = mergeTracksResult(s, MOBILE_PROFILE, { ...base, weights: { b: "guard" } });
    expect([one.dropped.length, ...one.trimmed.map((t) => t.trackId)]).toEqual([0, "a"]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { ...base, weights: { a: "guard", b: "guard" } });
    expect(r.trimmed).toEqual([]);
    expect(r.dropped.map((d) => d.trackId)).toEqual(["c"]);
  });

  it("줄이면 게임이 못 쓰는 길이가 생기는 자리는 줄이지 않는다", () => {
    // b를 c가 시작하는 자리에서 끊은 길이(33/67)는 게임 글로 쓸 수 없다. 줄이는 값이 가장 싸지만 고르지 않고 c를 뺀다
    const at = { n: 33, d: 67 };
    const s0 = song([track("a", "o5 c1"), track("b", "o4 e2 r2"), track("c", "o4 g4")]);
    const c = s0.tracks[2]!;
    const s = { ...s0, tracks: [s0.tracks[0]!, s0.tracks[1]!, { ...c, notes: [{ ...c.notes[0]!, start: at, dur: { n: 34, d: 67 } }] }] };
    const r = mergeTracksResult(s, MOBILE_PROFILE, base);
    expect(r.kept).toBeUndefined();
    expect(r.trimmed).toEqual([]);
    expect(r.dropped.map((d) => d.trackId)).toEqual(["c"]);
  });

  it("줄인 음은 화음 세기 맞추기에서 빠진 음으로 세지 않는다", () => {
    // 첫 자리 화음은 a·b·c 모두 시작음이 남는다 → v를 올리지 않는다
    const s = song([track("a", "o5 c1"), track("b", "o4 e2&e8 r4."), track("c", "r2 o4 g2")]);
    expect(mergeTracksResult(s, MOBILE_PROFILE, base).louder).toEqual([]);
  });

  it("실행 취소하면 병합 전 곡으로 돌아간다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o4 e2&e8 r4."), track("c", "r2 o4 g2")]);
    const command = mergeTracksSong(MOBILE_PROFILE, base);
    const next = command.apply(s);
    expect(next).not.toBe(s);
    expect(command.invert(s).apply(next)).toEqual(s);
  });
});

describe("드럼과 타악기: 겹친 음은 같은 소리뿐이다", () => {
  const drums = (profileId: string, canonical: string, texts: string[]): Song => ({
    ...emptySong({ title: "", author: "", profileId }),
    players: [{ id: "p1", name: "드럼", instrument: { canonical } }],
    tracks: texts.map((text, i) => track("abc"[i]!, text)),
  });

  it.each(["legacy", "score"] as const)("마비노기 드럼의 스네어(o2a)를 하이햇(o3a)과 겹친 음으로 보고 빼지 않는다 (%s)", (choose) => {
    const s = drums("pc", "drum", ["o3 l8 aaaaaaaa", "r4 o2 a4 r4 a4"]);
    const r = mergeTracksResult(s, PC_PROFILE, { keep: ["a"], remove: ["b"], level: 2, choose });
    expect(r.dropped).toEqual([]);
    expect(r.stuck).toEqual([{ trackId: "b", left: 2 }]);
    expect(r.song).toBe(s);
    // 같은 부위가 겹치면 뺀다
    const same = mergeTracksResult(drums("pc", "drum", ["o3 l8 aaaaaaaa", "r4 o3 a4 r4 a4"]), PC_PROFILE, { keep: ["a"], remove: ["b"], level: 2, choose });
    expect(same.dropped).toHaveLength(2);
  });

  it("높이가 없는 큰북은 적은 높이가 달라도 겹친 음이고, 심벌즈의 징은 마비노기에서만 다른 소리다", () => {
    const level2 = (profileId: string, canonical: string, texts: string[]) =>
      mergeTracksResult(drums(profileId, canonical, texts), profileId === "pc" ? PC_PROFILE : MOBILE_PROFILE, { keep: ["a"], remove: ["b"], level: 2 }).dropped.length;
    expect(level2("mobile", "bass-drum", ["o4 l8 cccccccc", "r4 o3 g4 r4 g4"])).toBe(2);
    expect(level2("pc", "cymbal", ["o4 l4 cccc", "o2 d+4"])).toBe(0);
    expect(level2("pc", "cymbal", ["o3 l4 d+d+d+d+", "o2 d+4"])).toBe(0);
    expect(level2("mobile", "cymbal", ["o4 l4 cccc", "o2 d+4"])).toBe(1);
  });

  it("3단계로 스네어를 빼도 남은 하이햇의 v를 올리지 않는다", () => {
    const s = drums("pc", "drum", ["o3 v10 l4 aaaa", "o2 v10 a8"]);
    const r = mergeTracksResult(s, PC_PROFILE, { keep: ["a"], remove: ["b"], level: 3 });
    expect(r.dropped).toHaveLength(1);
    expect(new Set(r.song.tracks.flatMap((t) => t.notes.map((n) => n.vol)))).toEqual(new Set([10]));
  });
});

describe("3단계에서 겹친 음만 빼도 되는 자리 (중요한 음 남기기)", () => {
  const options = { keep: ["a", "b"], remove: ["c"], level: 3, choose: "score" } as const;
  const placesOf = (s: Song, r: ReturnType<typeof mergeTracksResult>) => [...dropPlaces(s, r, ["a", "b", "c"]).values()];

  it("겹친 음만 빼는 계획이 덜 잃으면 그것을 쓴다", () => {
    // 나의 긴 도는 가의 도와 옥타브로 겹친다. 그 도를 빼면 다의 시와 파가 들어가 사라지는 음 이름이 없다
    const s = song([track("a", "o5 c1"), track("b", "o4 c1"), track("c", "o4 c4 b4 f2")]);
    const double = mergeTracksResult(s, MOBILE_PROFILE, { ...options, level: 2 });
    const r = mergeTracksResult(s, MOBILE_PROFILE, options);
    expect(r.kept).toBeUndefined();
    expect(r.narrow).toBe(true);
    expect(r.emptied).toEqual(["c"]);
    expect(r.dropped.length).toBeGreaterThan(0);
    expect(placesOf(s, r).every((p) => p.doubled && !p.highest && !p.lowest)).toBe(true);
    expect(sound(r.song)).toEqual(sound(double.song));
    // 이전 방식은 견주지 않는다
    expect(mergeTracksResult(s, MOBILE_PROFILE, { ...options, choose: "legacy" }).narrow).toBeUndefined();
  });

  it("겹친 음만 빼서는 비울 수 없으면 3단계 그대로 필요한 만큼 뺀다", () => {
    const s = song([track("a", "o5 c1"), track("b", "o4 e1"), track("c", "o4 g1")]);
    expect(mergeTracksResult(s, MOBILE_PROFILE, { ...options, level: 2 }).stuck).toEqual([{ trackId: "c", left: 1 }]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, options);
    expect([r.narrow, r.emptied, placesOf(s, r).map((p) => p.doubled)]).toEqual([undefined, ["c"], [false]]);
  });

  it("옥타브로 겹쳤어도 맨 아래 음은 아까운 음으로 본다: 가운데 음을 빼는 쪽이 낫다", () => {
    // 겹친 음만 빼면 베이스 도가 빠진다 (위의 도와 옥타브)
    const s = song([track("a", "o5 c1"), track("b", "o3 c1"), track("c", "o4 g1")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, options);
    expect(r.narrow).toBeUndefined();
    expect(r.dropped.map((d) => d.note.pitch)).toEqual([67]);
  });
});

describe("뺀 음 되살리기: 결과에 빈자리가 있으면 음을 빼지 않는다", () => {
  /** 시드로 만드는 곡: 트랙마다 음과 쉼표가 섞인 여덟 마디 */
  function randomSong(seed: number): Song {
    let x = seed * 7919 + 1;
    const next = (n: number) => (x = (x * 48271) % 2147483647) % n;
    const line = (octave: number) => {
      let text = `o${octave}`;
      for (let i = 0; i < 40; i++) text += `${next(4) === 0 ? "r" : "cdefgab"[next(7)]}${[4, 8, 8, 16, 2][next(5)]}`;
      return text;
    };
    return song([track("a", line(5)), track("b", line(4)), track("c", line(4)), track("d", line(3))]);
  }
  const ways = [
    { name: "이전 방식", choose: "legacy", trim: false },
    { name: "중요한 음 남기기", choose: "score", trim: false },
    { name: "중요한 음 남기기 + 끝 줄이기", choose: "score", trim: true },
  ] as const;

  for (const { name, choose, trim } of ways)
    it(`${name}: 그대로 들어갈 자리가 있는 음은 빠지지 않고, 남은 소리는 뺀 음만 빠진 곡과 같다`, () => {
      let dropped = 0;
      for (let seed = 1; seed <= 25; seed++) {
        const s = randomSong(seed);
        const options = { keep: ["a", "b"], remove: ["c", "d"], level: 3, choose, trim } as const;
        const r = mergeTracksResult(s, MOBILE_PROFILE, options);
        expect(r.kept).toBeUndefined();
        const kept = ["a", "b"].map((id) => r.song.tracks.find((t) => t.id === id)!.notes);
        const gone = new Set(r.dropped.map((d) => d.note));
        dropped += gone.size;
        for (const t of s.tracks) for (const unit of noteChains(t.notes)) if (gone.has(unit[0]!)) expect(kept.map((notes) => mergeFit(notes, unit, Infinity))).toEqual([Infinity, Infinity]);
        // 음 수가 맞는다: 남은 음 + 뺀 음 = 원래 음 (글로 다시 쓰면 긴 음이 &로 나뉘기도 하므로 계획에서 센다)
        const planned = planTrackMerge(s, options).song.tracks.flatMap((t) => t.notes);
        expect(planned.length + gone.size).toBe(s.tracks.flatMap((t) => t.notes).length);
        // 옮긴 목록에는 뺀 음이 없고 같은 음이 두 번 나오지 않는다
        expect(new Set(r.moves.map((m) => m.note)).size).toBe(r.moves.length);
        expect(r.moves.some((m) => gone.has(m.note))).toBe(false);
      }
      expect(dropped).toBeGreaterThan(0);
    });

  it("자리는 비었는데 게임이 쓸 수 없는 길이면 쓸 수 있는 길이로 조금 줄여 넣는다", () => {
    // 7/160은 게임 길이로 나눠 쓸 수 없다. 받을 트랙은 그 둘레가 모두 비어 있다
    const odd: Note = { id: "odd", start: rat(37, 32), dur: rat(7, 160), pitch: 61, vol: 14, tie: "none" };
    expect(canWriteExactly(odd.dur, MOBILE_PROFILE.length)).toBe(false);
    const c = { ...track("c", ""), notes: [odd] };
    const s = song([track("a", "o5 c1 r1 c1"), track("b", "o4 c1 r1 c1"), c]);
    const options = { keep: ["a", "b"], remove: ["c"], level: 3, choose: "score", trim: true } as const;
    const r = mergeTracksResult(s, MOBILE_PROFILE, options);
    expect(r.kept).toBeUndefined();
    expect(r.dropped).toEqual([]);
    expect(r.trimmed.map((t) => t.notes[0])).toEqual([odd]);
    const left = r.song.tracks.flatMap((t) => t.notes).find((n) => n.pitch === 61)!;
    expect(left.start).toEqual(odd.start);
    expect(canWriteExactly(left.dur, MOBILE_PROFILE.length)).toBe(true);
    // 끝 줄이기를 끄면 줄이지 않는다
    expect(mergeTracksResult(s, MOBILE_PROFILE, { ...options, trim: false }).trimmed).toEqual([]);
  });

  it("분모가 아주 큰 길이는 계산을 멈추지 않고 쓸 수 없는 길이로 본다", () => {
    expect(canWriteExactly(rat(4503599627370448, 4503599627370449), MOBILE_PROFILE.length)).toBe(false);
  });

  it("곡의 맨 끝 음이 빠져도 끝이 달라졌다고 거절하지 않는다", () => {
    // 나의 마지막 음이 가장 늦게 끝나고, 다의 음에 밀려 빠진다
    const s = song([track("b", "o4 c2 c1"), track("c", "r2 o5 g2")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["b"], remove: ["c"], level: 3, choose: "score", weights: { c: "guard" } });
    expect(r.dropped.map((d) => d.note.pitch)).toEqual([60]);
    expect(r.kept).toBeUndefined();
  });
});
