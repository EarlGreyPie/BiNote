import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, type GameProfile, type Note, type Player, type Song, type Track } from "@mmlce/core";
import { ensembleSummary, fitPlan, fitPlanSong, fitPlanTable, measureTracks, parseTrackText, scoreAlone, type FitPlan, type FitPlanOptions } from "../src/index.js";
import { crowded as crowdedSong } from "./voice-songs.js";

const piano = (id: string): Player => ({ id, name: id, instrument: { canonical: "piano" } });
const flute: Player = { id: "f", name: "플루트", instrument: { canonical: "flute" } };
const drum: Player = { id: "d", name: "큰북", instrument: { canonical: "bass-drum" } };
const limit = (chars: number): GameProfile => ({ ...MOBILE_PROFILE, charLimitPerScore: chars });
const track = (id: string, playerId: string, text: string, extra: Partial<Track> = {}): Track => ({ id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, spelling: {}, notes: parseTrackText(id, { text }).notes, ...extra });
const song = (players: Player[], tracks: Track[]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks });
const beats = (id: string, bars: number, step = 1): Track => ({
  ...track(id, "d", ""),
  notes: Array.from({ length: bars * 16 }, (_, i): Note => ({ id: `${id}.${i}`, start: rat(i, 16), dur: rat(1, 32), pitch: 60, vol: i % 4 === 0 ? 12 : 8, tie: "none" })).filter((_, i) => i % step === 0),
});
const plan = (s: Song, options: Partial<FitPlanOptions> = {}, profile: GameProfile = MOBILE_PROFILE): FitPlan => fitPlan(s, profile, { target: 12, cut: "inner", ...options });
const row = (p: FitPlan, key: string) => p.rows.find((r) => r.key === key)!;
const fits = (p: FitPlan, profile: GameProfile) => [...measureTracks(p.song, profile).values()].every((m) => m.chars <= m.limit);
const heads = (s: Song) => s.tracks.flatMap((t) => t.notes.map((n) => `${n.start.n}/${n.start.d}:${n.pitch}`)).sort();

// 플루트 1 + 피아노 4 + 4. 피아노 (1)의 d는 c와 겹치지 않고, 피아노 (2)는 네 음 화음이 이어진다
const two = song(
  [flute, piano("p1"), piano("p2")],
  [
    track("x", "f", "o5c1d1e1f1"),
    track("a", "p1", "o5c4d4e4f4g1c4d4e4f4g1"),
    track("b", "p1", "o4c2e2g1c2e2g1"),
    track("c", "p1", "o3c1r1c1r1"),
    track("d", "p1", "o3r1c1r1c1"),
    track("e", "p2", "o6c4d4e4f4g1c4d4e4f4g1"),
    track("g", "p2", "o5e4f4g4a4b1e4f4g4a4b1"),
    track("h", "p2", "o4g4a4b4a4g1g4a4b4a4g1"),
    track("i", "p2", "o3g4a4b4a4g1g4a4b4a4g1"),
  ],
);

describe("곡 전체 계획: 트랙 나누기", () => {
  it("목표가 지금 트랙 수 이상이고 넘친 트랙이 없으면 아무것도 바꾸지 않는다", () => {
    const p = plan(two);
    expect(p).toMatchObject({ changed: false, tracks: 9, dropped: 0, books: 1 });
    expect(p.song).toBe(two);
    expect(p.rows.map((r) => [r.key, r.after.tracks])).toEqual([["f:flute", 1], ["p1+p2:piano", 8]]);
  });

  it("목표에 맞을 때까지 음이 가장 적게 빠지는 곳부터 줄인다", () => {
    const p = plan(two, { target: 8 });
    // 번갈아 울리는 c와 d는 음을 잃지 않고 한 트랙이 된다
    expect(p).toMatchObject({ tracks: 8, dropped: 0, changed: true });
    expect(heads(p.song)).toEqual(heads(two));
    expect(ensembleSummary(p.song, MOBILE_PROFILE)).toMatchObject({ tracks: 8 });
  });

  it("같은 악기 악보를 하나로 모으는 편이 나으면 모은다", () => {
    const turns = song([piano("p1"), piano("p2")], [track("a", "p1", "o5c4d4e4f4r1"), track("b", "p1", "o4c2e2r1"), track("c", "p2", "r1o5g4a4b4g4"), track("d", "p2", "r1o4g2e2")]);
    const p = plan(turns, { target: 2 });
    expect(p).toMatchObject({ tracks: 2, dropped: 0 });
    expect(p.rows[0]).toMatchObject({ way: "together", steps: [{ kind: "join", from: ["p2"], tracks: 2 }] });
    expect(p.song.players).toHaveLength(1);
    expect(heads(p.song)).toEqual(heads(turns));
  });

  it("직접 정한 줄은 그대로 두고 나머지만 다시 계산한다. 정한 것을 지우면 추천으로 돌아온다", () => {
    const auto = plan(two, { target: 7 });
    const key = "p1+p2:piano";
    const hand = plan(two, { target: 9, fixed: { [key]: { tracks: 5 } }, known: auto.known });
    expect(row(hand, key)).toMatchObject({ byHand: true, missed: false });
    expect(row(hand, key).after.tracks).toBe(5);
    expect(hand.tracks).toBe(6);
    const back = plan(two, { target: 7, known: hand.known });
    expect(row(back, key).byHand).toBe(false);
    // 그사이 더 센 값이 있으므로 처음 추천과 같거나 더 낫다
    expect(back.tracks).toBeLessThanOrEqual(7);
    expect(back.dropped).toBeLessThanOrEqual(auto.dropped);
  });

  it("지킴 줄은 줄이지 않고, 지킴만으로 목표를 넘으면 까닭을 알린다", () => {
    const kept = plan(two, { target: 8, fixed: { "p1+p2:piano": { keep: true } } });
    expect(kept.problem).toEqual({ kind: "few", least: 9 });
  });

  it("음 빼기를 쓰지 않으면 음이 빠지지 않는 데까지만 줄이고 남은 트랙 수를 알린다", () => {
    const p = plan(two, { target: 4, cut: "none" });
    expect(p.dropped).toBe(0);
    expect(p.tracks).toBeGreaterThan(4);
    expect(heads(p.song)).toEqual(heads(two));
  });

  it("앞에서 무엇을 세었든 같은 계획이 나온다", () => {
    const { known } = fitPlanTable(two, MOBILE_PROFILE, { cut: "inner" });
    for (const target of [8, 6, 4]) expect(plan(two, { target, known }).rows).toEqual(plan(two, { target }).rows);
    const fixed = { "p1+p2:piano": { tracks: 5, way: "apart" as const } };
    expect(plan(two, { fixed, known }).rows).toEqual(plan(two, { fixed }).rows);
  });

  it("직접 고르는 목록은 모든 트랙 수를 세고, 고르면 목록에 적힌 만큼 빠진다", () => {
    const steps: string[] = [];
    const table = fitPlanTable(two, MOBILE_PROFILE, { cut: "inner" }, (t) => steps.push(t.rows["p1+p2:piano"]!.map((c) => (c.state === "ok" ? c.dropped : c.state)).join()));
    const list = table.rows["p1+p2:piano"]!;
    expect(list.map((c) => `${c.way}:${c.tracks}`)).toEqual([...[6, 5, 4, 3, 2, 1].map((n) => `together:${n}`), ...[8, 7, 6, 5, 4, 3, 2].map((n) => `apart:${n}`)]);
    expect(list.every((c) => c.state !== "wait")).toBe(true);
    // 한 번 적은 값은 뒤에 바뀌지 않는다
    const last = steps.at(-1)!.split(",");
    for (const s of steps) s.split(",").forEach((x, i) => x !== "wait" && expect(x).toBe(last[i]));
    for (const c of list) if (c.state === "ok") expect(row(plan(two, { target: 24, fixed: { "p1+p2:piano": { tracks: c.tracks, way: c.way } } }), "p1+p2:piano").after).toMatchObject({ tracks: c.tracks, dropped: c.dropped });
  });

  it("더 찾은 계획은 빠른 계획보다 음이 더 빠지지 않고, 목록에 적힌 값과 같다", () => {
    const quick = plan(two, { target: 6 });
    const table = fitPlanTable(two, MOBILE_PROFILE, { cut: "inner", known: quick.known, deep: true });
    const deep = plan(two, { target: 6, known: table.known, deep: true });
    expect(deep.rough).toBe(false);
    expect(deep.dropped).toBeLessThanOrEqual(quick.dropped);
    expect(plan(two, { target: 6, deep: true }).rows).toEqual(deep.rows);
    const list = table.rows["p1+p2:piano"]!;
    expect(list.some((c) => c.state === "ok" && c.rough)).toBe(false);
    const after = row(deep, "p1+p2:piano").after;
    expect(list.some((c) => c.state === "ok" && c.tracks === after.tracks && c.dropped === after.dropped)).toBe(true);
  });

  it("센 값을 넘기면 다시 세지 않고 같은 계획이 나온다", () => {
    const first = plan(two, { target: 6 });
    const again = plan(two, { target: 6, known: first.known });
    expect(again.rows).toEqual(first.rows);
    expect(Object.keys(again.known)).toEqual(Object.keys(first.known));
  });

  it("혼자 연주하는 트랙 수는 악기가 하나일 때만 고를 수 있다", () => {
    expect(plan(two, { target: 3 }).problem).toEqual({ kind: "solo", instruments: 2 });
    const p = plan(song([piano("p1")], two.tracks.filter((t) => t.playerId === "p1")), { target: 3 });
    expect(p).toMatchObject({ tracks: 3, dropped: 0, people: 1 });
  });

  it("음이 없는 트랙은 세지 않는다", () => {
    const p = plan(song([flute], [track("x", "f", "o5c1"), track("y", "f", "")]));
    expect(p.tracks).toBe(1);
    expect(p.rows[0]).toMatchObject({ empty: 1, before: { tracks: 1 } });
  });

  it("빠진 음은 받은 곡의 음으로 알린다", () => {
    const p = plan(two, { target: 5 });
    expect(p.dropped).toBeGreaterThan(0);
    expect(p.drops).toHaveLength(p.dropped);
    for (const d of p.drops) expect(two.tracks.find((t) => t.id === d.trackId)!.notes).toContain(d.notes[0]);
    expect(heads(p.song).length).toBe(heads(two).length - p.drops.reduce((n, d) => n + d.notes.length, 0));
  });
});

describe("곡 전체 계획: 글자 수 맞추기", () => {
  it("악보 하나만 떼어 맞출 때도 다른 악보와 함께 끝나려고 붙는 쉼표를 센다", () => {
    const s = song([piano("p1"), piano("p2")], [track("a", "p1", "o4c16r16e16r16g8r8".repeat(6)), track("b", "p2", "o4c1&c1&c1&c1&c1&c1&c1&c1&c1")]);
    const { chars } = measureTracks(s, MOBILE_PROFILE).get("a")!;
    expect(measureTracks({ ...s, players: [s.players[0]!], tracks: [s.tracks[0]!] }, MOBILE_PROFILE).get("a")!.chars).toBeLessThan(chars);
    expect(measureTracks(scoreAlone(s, "p1"), MOBILE_PROFILE).get("a")!.chars).toBe(chars);
    // 더 줄일 수 없으면 맞지 않는다고 알리고, 떼어 낼 때 적은 끝자리는 곡에 남지 않는다
    const p = plan(s, {}, limit(chars - 1));
    expect(p.rows[0]!.blocked).toEqual({ kind: "over", left: 1 });
    expect(p.song).toMatchObject({ players: s.players, tracks: [{ id: "a" }, { id: "b" }] });
    expect(Object.getOwnPropertySymbols(p.song)).toEqual([]);
    for (let seed = 1; seed <= 30; seed++) {
      const x = crowdedSong(seed);
      const whole = measureTracks(x, MOBILE_PROFILE);
      for (const { id } of x.players) for (const [key, m] of measureTracks(scoreAlone(x, id), MOBILE_PROFILE)) expect([seed, key, m.text]).toEqual([seed, key, whole.get(key)!.text]);
    }
  });

  it("다른 악보가 더 늦게 끝나도 타악기를 여러 트랙으로 나눈다", () => {
    const s = song([drum, piano("p1")], [beats("t", 4), track("a", "p1", "o4c1&c1&c1&c1&c1&c1")]);
    const p = plan(s, { cut: "none", fixed: { "d:bass-drum": { split: true, longer: "8" } } }, limit(50));
    const r = row(p, "d:bass-drum");
    expect(r.blocked).toBeUndefined();
    expect(r).toMatchObject({ after: { tracks: 4, dropped: 0 } });
    expect(fits(p, limit(50))).toBe(true);
    expect(heads(p.song)).toEqual(heads(s));
  });

  it("비어 있던 트랙에 음을 옮길 때도 정한 트랙 수를 넘지 않는다", () => {
    const s = song([piano("p1")], [track("a", "p1", "o4c16r16e16r16g8r8".repeat(12)), track("b", "p1", "")]);
    const tight = limit(Math.ceil(measureTracks(s, MOBILE_PROFILE).get("a")!.chars * 0.7));
    const used = (target: number) => plan(s, { target, cut: "none" }, tight).song.tracks.filter((t) => t.notes.length > 0).length;
    expect(used(1)).toBe(1);
    // 남는 트랙이 있으면 빈 트랙을 쓴다
    expect(plan(s, { target: 2 }, tight)).toMatchObject({ tracks: 2, dropped: 0 });
    expect(plan(s, { target: 2 }, tight).song.tracks).toHaveLength(2);
  });

  const long = "o4c16d16e16f16g16a16b16g16".repeat(12);
  const crowded = song([piano("p1")], [track("a", "p1", long), track("b", "p1", `o3${"c1".repeat(6)}`)]);

  it("트랙 여유가 있으면 음을 빼기 전에 빈 트랙을 더한다. 여유가 없으면 음을 뺀다", () => {
    const profile = limit(80);
    const p = plan(crowded, { target: 6 }, profile);
    expect(p.dropped).toBe(0);
    expect(p.rows[0]!.steps.some((s) => s.kind === "add")).toBe(true);
    expect(fits(p, profile)).toBe(true);
    expect(p.tracks).toBeLessThanOrEqual(6);
    const tight = plan(crowded, { target: 2, cut: "none" }, profile);
    expect(tight.rows[0]!.blocked?.kind).toBe("over");
  });

  it("맞지 않는 악보는 허용할 때만 악보책으로 나눈다", () => {
    const profile = limit(80);
    const p = plan(crowded, { target: 2, cut: "none", books: true }, profile);
    expect(p.books).toBeGreaterThan(1);
    expect(p.rows[0]!.blocked).toBeUndefined();
  });

  it("타악기는 1트랙 그대로 음을 빼서 맞추고, 나누기를 고르면 빈 트랙을 더한다", () => {
    const s = song([drum], [beats("t", 8)]);
    const profile = limit(measureTracks(s, MOBILE_PROFILE).get("t")!.chars - 20);
    const one = plan(s, {}, profile);
    expect(one.tracks).toBe(1);
    expect(one.dropped).toBeGreaterThan(0);
    expect(one.rows[0]!.hits.length).toBeGreaterThan(0);
    expect(one.rows[0]!.lengths[0]!.trackId).toBe("t");
    expect(fits(one, profile)).toBe(true);
    // 모두 꺼서 맞지 않아도 다시 켤 수 있게 묶음은 그대로 알린다
    const kept = plan(s, { keepHits: new Set(plan(s, { cut: "inner" }, limit(100)).rows[0]!.hits.map((h) => h.key)) }, limit(100));
    expect(kept.rows[0]!.blocked?.kind).toBe("over");
    expect(kept.rows[0]!.hits.some((h) => h.kept)).toBe(true);
    const split = plan(s, { fixed: { "d:bass-drum": { split: true } } }, profile);
    expect(split.tracks).toBeGreaterThan(1);
    expect(split.dropped).toBe(0);
    expect(fits(split, profile)).toBe(true);
  });

  it("타악기 음 길이는 고른 때만 늘인다", () => {
    const s = song([drum], [beats("t", 8, 2)]);
    const now = measureTracks(s, MOBILE_PROFILE).get("t")!.chars;
    const profile = limit(now - 20);
    const longer = plan(s, { cut: "none", fixed: { "d:bass-drum": { longer: "8" } } }, profile);
    expect(longer).toMatchObject({ dropped: 0, tracks: 1 });
    expect(fits(longer, profile)).toBe(true);
    expect(plan(s, { cut: "none" }, profile).rows[0]!.blocked?.kind).toBe("over");
  });
});

// 한 악보에 큰북과 심벌즈가 함께 있는 곡. 둘 다 글자 수가 넘친다
describe("곡 전체 계획: 악기가 섞인 악보", () => {
  const cymbal = (id: string, bars: number): Track => ({ ...beats(id, bars), instrument: { canonical: "cymbal" } });
  const mixed = song([drum], [beats("t", 8), cymbal("y", 8)]);
  const bass = "d:bass-drum";
  const top = "d:cymbal";
  const profile = limit(measureTracks(mixed, MOBILE_PROFILE).get("t")!.chars - 20);
  const count = (s: Song, id: string) => s.tracks.find((t) => t.id === id)!.notes.length;

  it("빠진 음을 악기마다 제 묶음에 센다", () => {
    const p = plan(mixed, {}, profile);
    expect(fits(p, profile)).toBe(true);
    for (const [key, id] of [[bass, "t"], [top, "y"]] as const) {
      const lost = count(mixed, id) - count(p.song, id);
      expect(lost).toBeGreaterThan(0);
      expect(row(p, key).after.dropped).toBe(lost);
      expect(p.drops.filter((d) => d.trackId === id)).toHaveLength(lost);
      expect(row(p, key).hits.every((h) => h.trackId === id)).toBe(true);
    }
    expect(p.dropped).toBe(row(p, bass).after.dropped + row(p, top).after.dropped);
  });

  it.each([[bass, "t", top, "y"], [top, "y", bass, "t"]])("지킴을 켠 악기(%s)는 음을 빼지 않고 다른 악기만 맞춘다", (key, id, other, otherId) => {
    const p = plan(mixed, { fixed: { [key]: { keep: true } } }, profile);
    expect(p.song.tracks.find((t) => t.id === id)!.notes).toEqual(mixed.tracks.find((t) => t.id === id)!.notes);
    expect(row(p, key).after.dropped).toBe(0);
    expect(row(p, key).blocked?.kind).toBe("over");
    expect(p.drops.every((d) => d.trackId === otherId)).toBe(true);
    expect(row(p, other).after.dropped).toBeGreaterThan(0);
    expect(row(p, other).blocked).toBeUndefined();
    const now = measureTracks(p.song, profile).get(otherId)!;
    expect(now.chars).toBeLessThanOrEqual(now.limit);
  });

  it("나누기와 음 길이도 고른 악기에만 쓴다", () => {
    const split = plan(mixed, { fixed: { [top]: { split: true } } }, profile);
    expect(fits(split, profile)).toBe(true);
    expect(row(split, top).after).toMatchObject({ dropped: 0 });
    expect(row(split, top).after.tracks).toBeGreaterThan(1);
    expect(row(split, bass).after.tracks).toBe(1);
    expect(row(split, bass).after.dropped).toBeGreaterThan(0);

    const sparse = song([drum], [beats("t", 8, 2), { ...beats("y", 8, 2), instrument: { canonical: "cymbal" } }]);
    const tight = limit(measureTracks(sparse, MOBILE_PROFILE).get("t")!.chars - 20);
    const longer = plan(sparse, { cut: "none", fixed: { [top]: { longer: "8" } } }, tight);
    expect(row(longer, top).blocked).toBeUndefined();
    expect(row(longer, bass).blocked?.kind).toBe("over");
    expect(longer.song.tracks.find((t) => t.id === "t")!.notes).toEqual(sparse.tracks.find((t) => t.id === "t")!.notes);
  });
});

describe("곡 전체 계획: 적용", () => {
  it("한 번에 적용하고 한 번에 되돌린다. 그사이 바뀐 곡에는 넣지 않는다", () => {
    const p = plan(two, { target: 6 });
    const command = fitPlanSong(two, p.song);
    expect(command.apply(two)).toBe(p.song);
    expect(command.invert(two).apply(p.song)).toEqual(two);
    const other = { ...two };
    expect(command.apply(other)).toBe(other);
  });

  it("둘이 나눠 연주는 켠 때만 적용한다", () => {
    const s = song([piano("p2")], Array.from({ length: 6 }, (_, i) => track(`t${i}`, "p2", `o${i + 2}c1d1`)));
    const off = plan(s);
    const p = plan(s, { fixed: { "p2:piano": { duo: true } } });
    expect(p.people).toBeLessThan(off.people);
    expect(p.tracks).toBe(6);
    expect(p.rows[0]).toMatchObject({ duo: { can: true, on: true }, steps: [{ kind: "duo" }] });
  });
});
