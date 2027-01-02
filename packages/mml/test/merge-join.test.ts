import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, trackInstrument, type Player, type Song, type TempoEvent, type Track } from "@mmlce/core";
import {
  gameTimelineOf,
  joinTimelines,
  mergeTargets,
  mergeTracksResult,
  mergeTracksSong,
  parseTrackText,
  settleMove,
  targetMerge,
  targetPossible,
  timelineText,
  type JoinedScores,
  type MergeTargetOptions,
  type MergeTracksOptions,
} from "../src/index.js";

const piano = (id: string, extra: Partial<Player> = {}): Player => ({ id, name: id, instrument: { canonical: "piano" }, ...extra });
const flute: Player = { id: "f", name: "플루트", instrument: { canonical: "flute" } };
const T120: TempoEvent[] = [{ at: rat(0), bpm: 120 }];

function track(id: string, playerId: string, text: string, extra: Partial<Track> = {}): Track {
  return { id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, spelling: {}, notes: parseTrackText(id, { text }).notes, ...extra };
}
/** 원문까지 있는 트랙 */
const written = (id: string, playerId: string, text: string): Track => track(id, playerId, text, { mml: { text } });
const song = (players: Player[], tracks: Track[], tempo = T120): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks, tempo });
const join: JoinedScores = { into: "p1", from: ["p2"] };
const run = (s: Song, options: Partial<MergeTracksOptions> & { remove: string[] }) => {
  const mine = s.tracks.filter((t) => t.playerId === "p1" || (options.join ?? join).from.includes(t.playerId)).map((t) => t.id);
  return mergeTracksResult(s, MOBILE_PROFILE, { level: 1, join, keep: mine.filter((id) => !options.remove.includes(id)), ...options });
};
const heads = (s: Song) => s.tracks.flatMap((t) => t.notes.filter((_, i) => t.notes[i - 1]?.tie !== "next").map((n) => `${n.start.n}/${n.start.d}:${n.pitch}`)).sort();

describe("joinTimelines", () => {
  const line = (id: string, tempo: string, end: string, events: string[]) => ({ scores: [`${id}#0 t=${tempo} end=${end}`], events: new Map([[`${id}#0|piano||false|false|100|64`, events]]) });

  it("음은 모두 모으고 끝은 늦은 쪽을 따른다", () => {
    const joined = joinTimelines([line("p1", "", "2/1", ["a", "c"]), line("p2", "", "3/1", ["a", "b"])], "p1")!;
    expect(joined.scores).toEqual(["p1#0 t= end=3/1"]);
    expect([...joined.events]).toEqual([["p1#0|piano||false|false|100|64", ["a", "a", "b", "c"]]]);
  });

  it("먼저 끝난 악보에 없는 뒤 템포는 늦게 끝나는 악보에서 온다. 겹치는 동안의 템포가 다르면 합치지 않는다", () => {
    expect(joinTimelines([line("p1", "0/1:90", "2/1", []), line("p2", "0/1:90;2/1:60", "3/1", [])], "p1")!.scores).toEqual(["p1#0 t=0/1:90;2/1:60 end=3/1"]);
    expect(joinTimelines([line("p1", "0/1:90", "2/1", []), line("p2", "0/1:90;1/1:60", "3/1", [])], "p1")).toBeUndefined();
    expect(joinTimelines([line("p1", "0/1:90;1/1:60", "2/1", []), line("p2", "0/1:90", "3/1", [])], "p1")).toBeUndefined();
  });

  it("악보가 나뉜 연주자는 합치지 않는다", () => {
    expect(joinTimelines([{ scores: ["p1#0 t= end=1/1", "p1#1 t= end=1/1"], events: new Map() }], "p1")).toBeUndefined();
  });
});

describe("여러 악보를 하나로 병합", () => {
  // 앞은 p1만, 뒤는 p2만 연주한다
  const turns = song(
    [flute, piano("p1"), piano("p2")],
    [track("x", "f", "o5c1d1"), track("a", "p1", "o5c4d4e4f4"), track("b", "p1", "o4c2e2"), track("c", "p2", "r1o5g4a4b4g4"), track("d", "p2", "r1o4g2e2")],
  );

  it("쉬는 자리가 있으면 1단계로 음을 빼지 않고 악보 하나가 된다", () => {
    const r = run(turns, { remove: ["c", "d"] });
    expect(r.kept).toBeUndefined();
    expect(r.dropped).toEqual([]);
    expect(r.song.players.map((p) => p.id)).toEqual(["f", "p1"]);
    expect(r.song.tracks.map((t) => [t.id, t.playerId])).toEqual([["x", "f"], ["a", "p1"], ["b", "p1"]]);
    expect(heads(r.song)).toEqual(heads(turns));
    // 다른 악보는 객체까지 그대로
    expect(r.song.tracks[0]).toBe(turns.tracks[0]);
    const want = joinTimelines(["p1", "p2"].map((id) => gameTimelineOf(turns, MOBILE_PROFILE, id)), "p1")!;
    expect(timelineText(gameTimelineOf(r.song, MOBILE_PROFILE, "p1"))).toBe(timelineText(want));
  });

  it("트랙을 비우지 않고 모으기만 해도 된다", () => {
    const r = run(turns, { remove: [] });
    expect(r.kept).toBeUndefined();
    expect(r.song.tracks.map((t) => [t.id, t.playerId])).toEqual([["x", "f"], ["a", "p1"], ["b", "p1"], ["c", "p1"], ["d", "p1"]]);
    expect(heads(r.song)).toEqual(heads(turns));
  });

  it("첫 악보의 트랙을 모두 비워도 결과는 첫 악보 자리에 모인다", () => {
    const r = run(turns, { remove: ["a", "b"] });
    expect(r.kept).toBeUndefined();
    expect(r.song.tracks.map((t) => [t.id, t.playerId])).toEqual([["x", "f"], ["c", "p1"], ["d", "p1"]]);
    expect(r.song.players.map((p) => p.id)).toEqual(["f", "p1"]);
  });

  it("모은 트랙이 쓰던 악기와 고른 사운드팩은 그대로다", () => {
    const [A, B] = ["A.dls", "B.dls"].map((packId) => ({ canonical: "piano", packId }));
    const tracks = (own: Partial<Track>, other: Partial<Track>) => [track("a", "p1", "o5c1", own), track("c", "p2", "o4e1", other), track("d", "p2", "r1o4g1", other)];
    const cases: [Player[], Track[]][] = [
      // 결과 악보는 B, 그 트랙만 A로 따로 정했고, 옮길 트랙은 악보에서 A를 물려받는다
      [[piano("p1", { instrument: B! }), piano("p2", { instrument: A! })], tracks({ instrument: A! }, {})],
      [[piano("p1", { instrument: A! }), piano("p2", { instrument: B! })], tracks({}, { instrument: A! })],
      [[piano("p1", { instrument: A! }), piano("p2", { instrument: A! })], tracks({}, {})],
    ];
    for (const [players, list] of cases) {
      const r = run(song(players, list), { remove: ["d"] });
      expect(r.kept).toBeUndefined();
      expect(r.song.tracks.map((t) => [t.id, t.playerId, trackInstrument(r.song, t)])).toEqual([["a", "p1", A], ["c", "p1", A]]);
      // 결과 악보와 같은 악기면 트랙에 따로 적지 않는다
      expect(r.song.tracks[1]!.instrument).toEqual(players[0]!.instrument === A ? undefined : A);
    }
  });

  it("실행 취소하면 악보 둘로 돌아온다", () => {
    const command = mergeTracksSong(MOBILE_PROFILE, { level: 1, join, remove: ["c", "d"], keep: ["a", "b"] });
    const next = command.apply(turns);
    expect(next.players).toHaveLength(2);
    expect(command.invert(turns).apply(next)).toEqual(turns);
  });

  it("3단계에서는 뺀 음만 빠진다", () => {
    const s = song([piano("p1"), piano("p2")], [track("a", "p1", "o5c4d4e4f4"), track("b", "p1", "o3c1"), track("c", "p2", "o4e4r4g4r4"), track("d", "p2", "r2.o4a4")]);
    for (const trim of [true, false]) {
      const r = run(s, { remove: ["c", "d"], level: 3, choose: "score", trim, groups: true });
      expect(r.kept).toBeUndefined();
      const left = [...heads(r.song), ...r.dropped.map((d) => `${d.note.start.n}/${d.note.start.d}:${d.note.pitch}`)].sort();
      expect(left).toEqual(heads(s));
      expect(r.dropped.length + r.trimmed.length).toBeGreaterThan(0);
    }
  });

  it("다 비우지 못하거나 한도보다 많이 남으면 곡을 그대로 둔다", () => {
    const s = song([piano("p1"), piano("p2")], [track("a", "p1", "o5c1"), track("c", "p2", "o4e1")]);
    const stuck = run(s, { remove: ["c"] });
    expect(stuck.kept).toBe("count");
    expect(stuck.stuck).toEqual([{ trackId: "c", left: 1 }]);
    expect(stuck.song).toBe(s);
    const many = song([piano("p1"), piano("p2")], ["p1", "p2"].flatMap((p) => [1, 2, 3, 4].map((i) => track(`${p}${i}`, p, `o${i + 2}c4`))));
    const r = run(many, { remove: ["p24"], level: 3 });
    expect(r.kept).toBe("count");
    expect(r.song).toBe(many);
  });

  it("없어진 악보를 원래 악보로 가리키던 연결을 지운다", () => {
    const s = { ...turns, players: [{ ...flute, splitFrom: "p2" }, piano("p1", { splitFrom: "p2" }), piano("p2")] };
    const r = run(s, { remove: ["c", "d"] });
    expect(r.kept).toBeUndefined();
    expect(r.song.players.some((p) => "splitFrom" in p)).toBe(false);
  });

  it("뒤 악보에만 들리던 템포와 끝 길이가 남는다", () => {
    const tempo: TempoEvent[] = [{ at: rat(0), bpm: 100 }, { at: rat(3, 2), bpm: 70 }];
    const s = song(
      [piano("p1"), piano("p2")],
      [written("a", "p1", "t100o5c4d4e4f4"), written("b", "p1", "o4c2e2"), written("c", "p2", "t100r1o5g2t70a2r1t70"), written("d", "p2", "r1o5g4")],
      tempo,
    );
    for (const remove of [["c", "d"], ["d"], ["a", "b"]]) {
      const r = run(s, { remove, level: 3 });
      expect(r.kept).toBeUndefined();
      expect(gameTimelineOf(r.song, MOBILE_PROFILE, "p1").scores).toEqual(["p1#0 t=0/1:100;3/2:70 end=3/1"]);
    }
  });

  it("뒤 악보의 음이 모두 겹쳐 빠지고 앞 악보 음이 그대로여도 끝 길이를 지킨다", () => {
    const s = song([piano("p1"), piano("p2")], [written("a", "p1", "o5c1"), written("c", "p2", "v0o5c1r1t120")]);
    const r = run(s, { remove: ["c"], level: 2 });
    expect(r.dropped).toHaveLength(1);
    expect(r.kept).toBeUndefined();
    expect(gameTimelineOf(r.song, MOBILE_PROFILE, "p1").scores).toEqual(["p1#0 t=2/1:120 end=2/1"]);
  });

  it("끝 쉼표를 지키려고 붙인 템포가 한쪽에만 있어도 합친다", () => {
    for (const [first, second] of [["o5c1r1t120", "o4c1c1"], ["o4c1c1", "o5c1r1t120"]] as const) {
      const s = song([piano("p1"), piano("p2")], [written("a", "p1", first), written("c", "p2", second)]);
      expect(run(s, { remove: [] }).kept).toBeUndefined();
    }
  });

  it("맨 끝 음이 빠지면 끝도 그만큼 짧아진 소리와 견준다", () => {
    const s = song([piano("p1"), piano("p2")], [track("a", "p1", "o5c2d2"), track("b", "p1", "o3c2d2"), track("c", "p2", "r2.o4f2")]);
    const r = run(s, { remove: ["c"], level: 3, choose: "score", trim: false });
    expect(r.kept).toBeUndefined();
    expect(r.song.tracks).toHaveLength(2);
  });

  it("제외한 트랙은 음을 주고받지 않고 함께 옮겨진다", () => {
    const r = run(turns, { remove: ["c"], keep: ["a", "b"] });
    expect(r.kept).toBeUndefined();
    expect(r.song.tracks.find((t) => t.id === "d")).toMatchObject({ playerId: "p1" });
    expect(r.song.tracks.find((t) => t.id === "d")!.notes.map((n) => n.pitch)).toEqual(turns.tracks[4]!.notes.map((n) => n.pitch));
  });

  it("처음부터 음이 없던 트랙도 비우면 없어진다", () => {
    const s = song([piano("p1"), piano("p2")], [track("a", "p1", "o5c1"), track("b", "p2", "r1o5d1"), track("e", "p2", "r1")]);
    const r = run(s, { remove: ["b", "e"] });
    expect(r.kept).toBeUndefined();
    expect(r.song.tracks.map((t) => t.id)).toEqual(["a"]);
  });

  it("악보 셋 가운데 고른 둘만 합친다", () => {
    const s = song([piano("p1"), piano("p2"), piano("p3")], [track("a", "p1", "o5c1"), track("b", "p2", "r1o5d1"), track("c", "p3", "r1r1o5e1")]);
    const r = run(s, { remove: ["c"], join: { into: "p1", from: ["p3"] } });
    expect(r.kept).toBeUndefined();
    expect(r.song.tracks.map((t) => [t.id, t.playerId])).toEqual([["a", "p1"], ["b", "p2"]]);
  });

  it("조건이 맞지 않아 꺼져 있던 둘이 나눠 연주가 트랙이 늘며 살아나지 않는다", () => {
    const s = song([piano("p1", { duoPlay: true }), piano("p2")], [1, 2].flatMap((p) => [1, 2, 3].map((i) => track(`${p}${i}`, `p${p}`, `o${i + 2}c4`))));
    const r = run(s, { remove: [] });
    expect(r.kept).toBeUndefined();
    expect(r.song.players).toEqual([piano("p1")]);
  });

  it("앞부분은 한 악보만 연주하는 곡이면 따로 줄여 합칠 때보다 음이 덜 빠진다", () => {
    const first = ["o6c4d4e4f4", "o5g4a4b4g4", "o5c4d4e4f4", "o4g4a4b4g4"].map((x, i) => track(`a${i}`, "p1", x));
    const second = ["r1o6c4d4e4f4", "r1o5g4a4b4g4", "r1o5c4d4e4f4", "r1o4g4a4b4g4"].map((x, i) => track(`b${i}`, "p2", x));
    const s = song([piano("p1"), piano("p2")], [...first, ...second]);
    const options = { level: 3 as const, choose: "score" as const, trim: true, groups: true };
    const alone = (player: string, s: Song) => {
      const ids = s.tracks.filter((t) => t.playerId === player).map((t) => t.id);
      return mergeTracksResult(s, MOBILE_PROFILE, { ...options, keep: ids.slice(0, 2), remove: ids.slice(2) });
    };
    const a = alone("p1", s);
    const b = alone("p2", a.song);
    const both = run(s, { ...options, remove: second.map((t) => t.id) });
    expect(both.kept).toBeUndefined();
    expect(both.dropped).toHaveLength(0);
    expect(a.dropped.length + b.dropped.length).toBeGreaterThan(8);
  });
});

describe("mergeTargets (여러 악보)", () => {
  // 악보마다 6트랙: p1은 앞 마디, p2는 둘째 마디에 음이 있다. 트랙마다 음 수가 다르다
  const six = (player: string, lead: string) => [1, 2, 3, 4, 5, 6].map((i) => track(`${player}t${i}`, player, `${lead}o${i + 1}${"c8".repeat(i)}`));
  const s = song([piano("p1"), piano("p2")], [...six("p1", ""), ...six("p2", "r1")]);
  const group = s.tracks.map((t) => t.id);
  const options: MergeTargetOptions = { level: 3, choose: "score", trim: true, groups: true, weights: { p1t1: "guard" }, join };

  it("조합이 많으면 대표 조합 셋만 세고 모두 확인한다", () => {
    const r = mergeTargets(s, MOBILE_PROFILE, group, 6, options);
    expect(r.total).toBe(3);
    expect(r.sampled).toBe(462);
    expect(r.ways.every((w) => w.checked && !w.kept)).toBe(true);
    const by = Object.fromEntries(r.ways.map((w) => [w.kind, w.remove]));
    expect(by).toEqual({
      back: ["p2t1", "p2t2", "p2t3", "p2t4", "p2t5", "p2t6"],
      sparse: ["p1t2", "p1t3", "p2t1", "p2t2", "p2t3", "p1t4"].sort((a, b) => group.indexOf(a) - group.indexOf(b)),
      front: ["p1t2", "p1t3", "p1t4", "p1t5", "p1t6", "p2t1"],
    });
    // 뒤 악보를 앞 악보의 쉬는 자리로 모두 옮길 수 있다
    expect(r.ways[0]).toMatchObject({ dropped: 0, emptied: 6 });
    const merged = mergeTracksResult(s, MOBILE_PROFILE, targetMerge(group, r.ways[0]!.remove, options));
    expect(merged.kept).toBeUndefined();
    expect(merged.song.tracks).toHaveLength(6);
    expect(merged.song.players).toHaveLength(1);
  });

  it("더 찾으면 대표 조합보다 음이 덜 빠지는 조합이 나오고, 도중에 멈췄다 이어도 같다", () => {
    // 트랙마다 다른 자리에 드문드문 음이 있어, 어느 트랙을 비우는지에 따라 빠지는 음이 다르다
    let seed = 7;
    const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % 9973 % n;
    const texts = Array.from({ length: 12 }, (_, i) => `o${2 + (i % 6)}` + Array.from({ length: 24 }, () => ("cdefgabr"[next(8)] ?? "r") + [2, 4, 8, 8, 16][next(5)]).join("") + "c4");
    const mixed = song([piano("p1"), piano("p2")], texts.map((x, i) => track(group[i]!, i < 6 ? "p1" : "p2", x)));
    const quick = mergeTargets(mixed, MOBILE_PROFILE, group, 6, options);
    const tried = new Map();
    const deep = mergeTargets(mixed, MOBILE_PROFILE, group, 6, { ...options, deep: true }, undefined, undefined, tried);
    expect(deep).toMatchObject({ sampled: 462, deep: true, total: tried.size });
    expect(deep.ways[0]!.dropped).toBeLessThan(quick.ways[0]!.dropped);
    expect(deep.ways.every((w) => w.checked && !w.remove.includes("p1t1"))).toBe(true);
    const best = mergeTracksResult(mixed, MOBILE_PROFILE, targetMerge(group, deep.ways[0]!.remove, options));
    expect([best.kept, best.dropped.length]).toEqual([undefined, deep.ways[0]!.dropped]);
    // 바꿔 볼 것을 다 본 뒤라 어느 한 트랙을 바꿔도 더 나아지지 않는다. 이미 센 조합을 받아도 결과는 같다
    const half = new Map([...tried].slice(0, tried.size >> 1));
    expect(mergeTargets(mixed, MOBILE_PROFILE, group, 6, { ...options, deep: true }, undefined, undefined, half)).toEqual(deep);
  }, 30_000);

  it("더 찾아도 글자 수 한도를 넘는 조합은 한도 안에 드는 조합 앞에 오지 않는다", () => {
    const r = mergeTargets(s, { ...MOBILE_PROFILE, charLimitPerScore: 16 }, group, 6, { ...options, deep: true });
    const over = r.ways.map((w) => w.over?.length ?? 0);
    expect(over).toEqual([...over].sort((a, b) => a - b));
  });

  it("지킬 트랙과 제외한 트랙은 비우지 않는다", () => {
    const r = mergeTargets(s, MOBILE_PROFILE, group, 6, { ...options, weights: { p2t6: "guard" }, skip: ["p2t5"] });
    expect(r.ways.length).toBeGreaterThan(0);
    for (const w of r.ways) {
      expect(w.remove).not.toContain("p2t6");
      expect(w.remove).not.toContain("p2t5");
      expect(targetMerge(group, w.remove, { ...options, skip: ["p2t5"] }).keep).not.toContain("p2t5");
    }
  });

  it("조합이 적으면 모두 세고, 트랙 수가 그대로면 비우지 않는 조합 하나다", () => {
    const small = song([piano("p1"), piano("p2")], [track("a", "p1", "o5c1"), track("b", "p1", "o4c1"), track("c", "p2", "r1o5c1"), track("d", "p2", "r1o4c1")]);
    const ids = ["a", "b", "c", "d"];
    const all = mergeTargets(small, MOBILE_PROFILE, ids, 2, { level: 1, join, weights: { a: "guard" } });
    expect(all).toMatchObject({ total: 3 });
    expect(all.sampled).toBeUndefined();
    expect(all.ways[0]).toMatchObject({ emptied: 2, dropped: 0, checked: true });
    expect(targetPossible(ids, 4, { level: 1, join })).toBe(true);
    expect(targetPossible(ids, 4, { level: 1 })).toBe(false);
    expect(mergeTargets(small, MOBILE_PROFILE, ids, 4, { level: 1, join })).toEqual({ total: 1, ways: [{ remove: [], emptied: 0, dropped: 0, trimmed: 0, back: false, checked: true }] });
  });

  it("글자 수 한도를 넘는 조합은 한도 안에 드는 조합 뒤로 간다", () => {
    const profile = { ...MOBILE_PROFILE, charLimitPerScore: 16 };
    const r = mergeTargets(s, profile, group, 6, options);
    const over = r.ways.map((w) => w.over?.length ?? 0);
    expect(over).toEqual([...over].sort((a, b) => a - b));
    expect(over.at(-1)).toBeGreaterThan(0);
    expect(r.ways.at(-1)!.over![0]!.chars).toBeGreaterThan(16);
  });

  it("이 단계로 목표까지 못 줄이면 줄일 수 있는 트랙 수를 알린다", () => {
    const full = song([piano("p1"), piano("p2")], [...six("p1", ""), ...six("p2", "")].map((t) => ({ ...t, notes: parseTrackText(t.id, { text: `o${t.id.at(-1)}c1` }).notes })));
    const r = mergeTargets(full, MOBILE_PROFILE, group, 6, { ...options, level: 1 });
    expect(r.reachable).toBe(12);
    expect(r.ways.every((w) => !w.checked)).toBe(true);
  });

  it("고른 조합을 병합하면 센 수와 같다", () => {
    for (const way of mergeTargets(s, MOBILE_PROFILE, group, 4, options).ways) {
      const r = mergeTracksResult(s, MOBILE_PROFILE, targetMerge(group, way.remove, options));
      expect([r.emptied.length, r.dropped.length, r.trimmed.length]).toEqual([way.emptied, way.dropped, way.trimmed]);
    }
  });
});

describe("settleMove의 joined", () => {
  it("음이 빠졌는데 견줄 곡에 적지 않으면 거절한다", () => {
    const s = song([piano("p1"), piano("p2")], [track("a", "p1", "o5c1"), track("b", "p2", "r1o5d1")]);
    const moved = { ...s, players: [piano("p1")], tracks: [s.tracks[0]!] };
    const r = settleMove(s, moved, MOBILE_PROFILE, { joined: join });
    expect(r.kept).toBe("sound");
    expect(r.song).toBe(s);
  });
});
