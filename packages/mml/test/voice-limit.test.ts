import { describe, expect, it } from "vitest";
import { add, emptySong, eq, History, MOBILE_PROFILE, PC_PROFILE, rat, toFloat, type GameProfile, type Note, type Player, type Song, type TempoEvent, type Track } from "@mmlce/core";
import {
  countDrops,
  distributeChords,
  findSpreadSpans,
  songWithDrops,
  measureTracks,
  parseTrackText,
  planSongFix,
  planVoiceFix,
  promiseGuard,
  scoreEnd,
  spreadResult,
  validateSong,
  voiceDrops,
  voiceFixCommand,
  type VoiceFixOptions,
} from "../src/index.js";
import { int, rng } from "./paste-random.js";
import { crowded, player, song, track } from "./voice-songs.js";

const P = MOBILE_PROFILE;
const lost = (s: Song, level: "drop" | "near" = "drop", profile: GameProfile = P) => voiceDrops(s, profile).filter((p) => p.level === level);
const count = (s: Song) => lost(s).reduce((n, p) => n + p.count, 0);
const ids = (notes: readonly { readonly noteId?: string }[]) => notes.map((n) => n.noteId);
const flat = (s: Song) => s.tracks.map((t) => t.notes.map((n) => `${n.id}:${n.pitch}:${n.vol}:${n.start.n}/${n.start.d}:${n.dur.n}/${n.dur.d}`));
const endOf = (s: Song) => s.players.map((p) => scoreEnd(s.tracks.filter((t) => t.playerId === p.id), undefined, P.length));

/** 바이올린 한 구간(o5c+ 이상)을 채우는 긴 음 n개. 트랙마다 하나 */
const HELD = ["o5d", "o5e", "o5f", "o5g", "o5a", "o6c", "o6d", "o6e"];
const held = (n: number, playerOf: (k: number) => string, len = "1") => HELD.slice(0, n).map((p, k) => track(`h${k + 1}`, playerOf(k), `${p}${len}`));

/** 연주자 셋(바이올린): 긴 음 7개 위에 주선율(v13)과 겹쳐 친 보조(v8)가 2박에 함께 시작한다 */
function doubled(sub = "o5l4rb2", options: { subExtra?: Partial<Track>; main?: string } = {}): Song {
  return song(
    [...held(7, (k) => `p${1 + Math.floor(k / 3)}`), track("main", "p3", options.main ?? "o5l4v13rb2"), track("sub", "p3", sub.startsWith("o") ? `v8${sub}` : sub, options.subExtra)],
    [player("p1"), player("p2"), player("p3")],
  );
}

describe("연주 누락음 찾기", () => {
  it("한 악기의 같은 샘플 구간에서 9번째 소리부터 빠진다. 연주자가 달라도 함께 센다", () => {
    const at = (n: number) => song([...held(n, (k) => (k < 6 ? "p1" : "p2")), track("x", "p2", "o5r4b4")], [player("p1"), player("p2")]);
    expect(lost(at(7))).toEqual([]);
    const [place, ...rest] = lost(at(8));
    expect(rest).toEqual([]);
    expect(place).toMatchObject({ at: rat(1, 4), instrument: "violin", count: 1, certain: true, playerId: "p2" });
    expect(ids(place!.notes)).toEqual(["x.0"]);
    expect(place!.held).toHaveLength(8);
  });

  it("다른 악기, 다른 샘플 구간은 따로 센다", () => {
    const with9 = (canonical: string, pitch: string) =>
      song([...held(8, (k) => (k < 6 ? "p1" : "p2")), track("x", "p3", `r4${pitch}4`)], [player("p1"), player("p2"), player("p3", canonical)]);
    expect(count(with9("violin", "o5b"))).toBe(1);
    expect(count(with9("piano", "o5b"))).toBe(0);
    expect(count(with9("violin", "o3f"))).toBe(0);
  });

  it("플루트는 음색이 같은 o4c(60)의 위와 아래도 따로 센다: 한쪽에 9음이면 하나가 빠지고, 6음과 3음이면 빠지지 않는다 (2027-01-01 녹음)", () => {
    const low = ["o3d", "o3e", "o3f", "o3g", "o3a", "o3b"];
    const high = ["o4c", "o4d", "o4e"];
    const nine = (pitches: string[]) => song(pitches.map((p, k) => track(`f${k}`, `p${1 + Math.floor(k / 3)}`, `${p}2`)), ["p1", "p2", "p3"].map((id) => player(id, "flute")));
    expect(count(nine([...low, ...high]))).toBe(0);
    expect(count(nine([...low, "o2b", "o3c", "o3c+"]))).toBe(1);
  });

  it("끝난 소리도 280ms 동안 자리를 차지한다", () => {
    // t120: 온음표 2초. 긴 음 8개가 끝난 뒤 쉬었다가 새 음 하나 (r8 = 250ms, r8r64 = 281ms)
    const after = (rest: string) => song([...held(8, (k) => (k < 6 ? "p1" : "p2"), "2"), track("x", "p2", `o5r2${rest}b4`)], [player("p1"), player("p2")]);
    expect(count(after("r8"))).toBe(1);
    expect(count(after("r8r64"))).toBe(0);
  });

  it("마지막 자리까지 차는 순간은 아슬아슬한 자리다. 악보가 다르면 그때 시작하는 음이 모두 후보다", () => {
    const at = (n: number) => song([...held(n, (k) => (k < 6 ? "p1" : "p2")), track("x", "p2", "o5r4b4")], [player("p1"), player("p2")]);
    expect(voiceDrops(at(6), P)).toEqual([]);
    expect(voiceDrops(at(7), P).map((p) => [p.level, p.count, ids(p.notes), p.held.length])).toEqual([["near", 1, ["x.0"], 7]]);
    const two = song([...held(6, () => "p1"), track("main", "p2", "o5r4b4"), track("sub", "p3", "o5r4b4")], [player("p1"), player("p2"), player("p3")]);
    expect(voiceDrops(two, P).map((p) => [p.level, p.certain, ids(p.notes)])).toEqual([["near", false, ["main.0", "sub.0"]]]);
    // 비워 둘 자리 수를 0으로 두면 아슬아슬한 자리가 없다
    expect(voiceDrops(at(7), { ...P, voiceLimit: { ...P.voiceLimit!, spare: 0 } })).toEqual([]);
  });

  it("빠진 음은 자리를 차지하지 않는다", () => {
    // 1박에 하나가 빠지고, 긴 음 하나가 풀린 3박에는 새 음이 난다
    const s = song(
      [...held(7, (k) => (k < 6 ? "p1" : "p2")), track("h8", "p2", "o6e4"), track("x", "p2", "o5r8b1"), track("y", "p2", "o5r2a+4")],
      [player("p1"), player("p2")],
    );
    expect(lost(s).flatMap((p) => ids(p.notes))).toEqual(["x.0"]);
  });

  it("&로 이은 음은 한 소리로 세고, v0과 타악기는 세지 않고, 끈 트랙은 센다", () => {
    const base = held(8, (k) => (k < 6 ? "p1" : "p2"));
    const players = [player("p1"), player("p2"), player("p3", "bass-drum")];
    expect(lost(song([...base, track("x", "p2", "o5r4b8&b8&b4")], players)).map((p) => [p.count, p.notes[0]!.noteIds.length])).toEqual([[1, 3]]);
    expect(count(song([...base, track("x", "p2", "o5r4v0b4")], players))).toBe(0);
    expect(count(song([...base, track("x", "p3", "o5r4b4")], players))).toBe(0);
    expect(count(song([...base.slice(0, 7), { ...base[7]!, mute: true }, track("x", "p2", "o5r4b4")], players))).toBe(1);
  });

  it("같은 순간 시작하는 음은 한 악보면 뒤 트랙이 빠지고, 악보가 다르면 후보로 묶는다", () => {
    const same = doubled();
    expect(lost(same).map((p) => [p.count, p.certain, ids(p.notes)])).toEqual([[1, true, ["sub.0"]]]);
    const other: Song = { ...same, players: [...same.players, player("p4")], tracks: same.tracks.map((t) => (t.id === "sub" ? { ...t, playerId: "p4" } : t)) };
    const [place] = lost(other);
    expect([place!.count, place!.certain, ids(place!.notes), ids(place!.dropped)]).toEqual([1, false, ["main.0", "sub.0"], ["sub.0"]]);
    expect(place!.playerId).toBeUndefined();
  });

  it("음색을 다른 악기로 고른 팩이면 실제로 나는 악기로 센다", () => {
    const s = song([...held(8, (k) => (k < 6 ? "p1" : "p2")), track("x", "p3", "o5r4b4")], [player("p1"), player("p2"), player("p3", "piano")]);
    const drops = (options = {}) => voiceDrops(s, P, options).filter((p) => p.level === "drop");
    expect(drops()).toEqual([]);
    expect(drops({ canonicalOf: () => "violin" })).toHaveLength(1);
  });

  it("재지 않은 게임(마비노기)은 찾지 않는다", () => {
    expect(voiceDrops(doubled(), PC_PROFILE)).toEqual([]);
    expect(planVoiceFix(doubled(), PC_PROFILE, { near: true }).removed).toEqual([]);
  });

  it("곡 검사: 켰을 때만 빠질 자리는 경고, 아슬아슬한 자리는 알림으로 낸다", () => {
    const s = doubled();
    const codes = (x: Song, on: boolean) => validateSong(x, P, { voiceDrop: on }).filter((d) => d.code.startsWith("voice-")).map((d) => [d.level, d.code, d.noteId, d.params]);
    expect(codes(s, false)).toEqual([]);
    expect(codes(s, true)).toEqual([["warning", "voice-drop", "sub.0", { instrument: "violin", limit: 8, count: 1 }]]);
    const near = song([...held(7, (k) => (k < 6 ? "p1" : "p2")), track("x", "p2", "o5r4b4")], [player("p1"), player("p2")]);
    expect(codes(near, true)).toMatchObject([["info", "voice-near", "x.0", { count: 1 }]]);
  });

  it("게임에서 나는 대로 듣기: 빠지는 음만 뺀 곡", () => {
    const s = doubled();
    const h = songWithDrops(s, P);
    expect(h.tracks.find((t) => t.id === "sub")!.notes).toEqual([]);
    expect(h.tracks.filter((t) => t.id !== "sub")).toEqual(s.tracks.filter((t) => t.id !== "sub"));
  });

  it("음 10만 개를 1초 안에 본다", () => {
    const n = 100_000 / 12;
    const notes = (id: string, k: number): Note[] =>
      Array.from({ length: n }, (_, i) => ({ id: `${id}.${i}`, start: rat(i, 16), dur: rat(1, 16), pitch: 74 + ((i * 5 + k * 3) % 12), vol: 5 + ((i + k) % 10), tie: "none" }) as Note);
    const s = song(
      Array.from({ length: 12 }, (_, k) => ({ ...track(`t${k}`, `p${1 + Math.floor(k / 3)}`, ""), notes: notes(`t${k}`, k) })),
      [player("p1"), player("p2"), player("p3"), player("p4")],
    );
    const from = performance.now();
    expect(voiceDrops(s, P).length).toBeGreaterThan(1000);
    // 보통 0.3초 안팎. 바쁜 기계에서도 멈춘 것과 구분되게 넉넉히 둔다
    expect(performance.now() - from).toBeLessThan(5000);
  });
});

describe("겹쳐 친 음 빼기", () => {
  const fix = (s: Song, options: VoiceFixOptions = {}) => planVoiceFix(s, P, options);

  it("작은 음을 빼고, 남은 음과 악보 길이는 그대로다. 실행 취소하면 돌아온다", () => {
    const s = doubled();
    const plan = fix(s);
    expect(ids(plan.removed)).toEqual(["sub.0"]);
    expect(plan.left.map((p) => p.level)).toEqual(["near"]);
    expect(flat({ ...plan.after, tracks: plan.after.tracks.filter((t) => t.id !== "sub") })).toEqual(flat({ ...s, tracks: s.tracks.filter((t) => t.id !== "sub") }));
    expect(endOf(plan.after)).toEqual(endOf(s));
    const h = new History(s, promiseGuard);
    h.run(voiceFixCommand(plan, (x) => fix(x)));
    expect(h.song).toEqual(plan.after);
    h.undo();
    expect(h.song).toEqual(s);
  });

  it("앞 트랙이 작으면 앞 트랙을 뺀다 (게임에서 빠지는 음과 뺄 음은 다를 수 있다)", () => {
    const s = doubled("v15o5l4rb2");
    expect(lost(s).flatMap((p) => ids(p.notes))).toEqual(["sub.0"]);
    expect(ids(fix(s).removed)).toEqual(["main.0"]);
    expect(fix(s).left.map((p) => p.level)).toEqual(["near"]);
  });

  it("소리가 넘치지 않는 자리의 겹침은 두고, 넘치는 자리에 겹침이 없으면 빼지 않는다", () => {
    const quiet = song([track("main", "p1", "v13o5b4"), track("sub", "p1", "v8o5b4")], [player("p1")]);
    expect(fix(quiet).after).toBe(quiet);
    const full = doubled("o5l4ra+2");
    expect(count(full)).toBe(1);
    expect(fix(full)).toMatchObject({ removed: [], left: [{ count: 1 }] });
  });

  it("틱밀기로 조금 늦춘 음도 겹친 음이고, 65ms보다 늦으면 아니다", () => {
    // t120: 32분음표 62.5ms, 점32분음표 94ms
    expect(ids(fix(doubled("o5r4r32b4")).removed)).toEqual(["sub.0"]);
    expect(fix(doubled("o5r4r32.b4")).removed).toEqual([]);
  });

  it("&로 높이가 바뀌는 음은 높이 줄 전체가 같아야 겹친 음이다 (Codex #674)", () => {
    const at = (main: string, sub: string) => song([...held(7, (k) => (k < 6 ? "p1" : "p2")), track("main", "p2", `v13${main}`), track("sub", "p2", `v8${sub}`)], [player("p1"), player("p2")]);
    const plan = (main: string, sub: string) => planVoiceFix(at(main, sub), P);
    // 뒤의 g와 a는 겹치지 않으므로 빼지 않는다
    expect(plan("o5r4b2", "o5r4b8&g8&a8").removed).toEqual([]);
    expect(plan("o5r4b8&g8&a8", "o5r4b2").removed).toEqual([]);
    // 높이가 같아도 바뀌는 때가 다르면 겹친 음이 아니다
    expect(plan("o5r4b4&g8", "o5r4b8&g4").removed).toEqual([]);
    // 줄 전체가 같으면 통째로 뺀다. 같은 음을 이은 것은 한 음이다
    expect(ids(plan("o5r4b8&g8&a8", "o5r4b8&g8&a8").removed)).toEqual(["sub.0"]);
    expect(ids(plan("o5r4b4", "o5r4b8&b8").removed)).toEqual(["sub.0"]);
  });

  it("빼면 뒤에서 더 많이 빠지는 음은 빼지 않는다 (Codex #674)", () => {
    // 1박에 9개가 함께 시작하고 마지막 긴 음이 빠진다. 겹친 음을 빼 긴 음이 나면 뒤의 8개짜리 두 자리에서 하나씩 빠진다
    const burst = "r4";
    const short = ["o5d", "o5e", "o5f", "o5g", "o5a", "o6c", "o5b", "o5b"].map((p, k) => track(`s${k}`, k < 6 ? "p1" : "p2", `v${k === 7 ? 8 : 13}${p}16r8.${burst}${k === 7 ? "o6d" : p}16r8.${burst}${k === 7 ? "o6d" : p}16r8.`));
    const s = song([...short, track("long", "p2", "v10o6e1&e4")], [player("p1"), player("p2")]);
    expect(count(s)).toBe(1);
    for (const near of [false, true]) {
      const plan = planVoiceFix(s, P, { near });
      expect(count(plan.after)).toBeLessThanOrEqual(1);
      expect(ids(plan.removed)).not.toContain("s7.0");
    }
    // 뒤에 넘칠 자리가 없으면 뺀다
    const calm = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.slice(0, 1) })) };
    expect(ids(planVoiceFix(calm, P).removed)).toEqual(["s7.0"]);
    expect(count(planVoiceFix(calm, P).after)).toBe(0);
  });

  it("높이가 같아도 악기가 다르면 겹친 음이 아니다", () => {
    const s = doubled();
    const other: Song = { ...s, players: [...s.players, player("p4", "piano")], tracks: s.tracks.map((t) => (t.id === "sub" ? { ...t, playerId: "p4" } : t)) };
    expect(fix(other).removed).toEqual([]);
  });

  it("잠근 트랙, 만든 기록, 범위 밖의 음은 빼지 않고 까닭을 센다", () => {
    const s = doubled();
    expect(fix(s, { locked: new Set(["sub"]) })).toMatchObject({ removed: [], skipped: { locked: 1 }, left: [{}] });
    expect(fix(s, { within: () => false })).toMatchObject({ removed: [], skipped: { outside: 1 } });
    const made: Song = { ...s, tracks: s.tracks.map((t) => (t.id === "sub" ? { ...t, notes: t.notes.map((n) => ({ ...n, made: "mk" })) } : t)) };
    expect(fix(made)).toMatchObject({ removed: [], skipped: { made: 1 } });
  });

  it("&로 이은 음이 범위 밖까지 이어지면 빼지 않는다 (Codex #674)", () => {
    const s = song([...held(7, (k) => (k < 6 ? "p1" : "p2"), "1&"), track("main", "p2", "v13o5r2.b4&b4"), track("sub", "p2", "v8o5r2.b4&b4")], [player("p1"), player("p2")]);
    const until = (bars: number) => fix(s, { within: (_, at) => toFloat(at) < bars });
    expect(until(1)).toMatchObject({ removed: [], skipped: { outside: 1 } });
    expect(flat(until(1).after)).toEqual(flat(s));
    expect(until(2).removed[0]!.noteIds).toEqual(["sub.0", "sub.1"]);
  });

  it("&로 이은 음은 통째로 빼고, 앞뒤 음은 그대로다", () => {
    const s = doubled("o5l4rb8&b8&b8g8");
    const plan = fix(s);
    expect(plan.removed.map((n) => n.noteIds)).toEqual([["sub.0", "sub.1", "sub.2"]]);
    expect(plan.after.tracks.find((t) => t.id === "sub")!.notes).toEqual(s.tracks.find((t) => t.id === "sub")!.notes.slice(3));
  });

  it("뺄 음이 악보의 마지막 음이면 끝 쉼표로 길이를 지킨다", () => {
    const s: Song = { ...doubled("o5l4rb1"), players: [player("p1"), player("p2"), player("p3"), player("p4")] };
    const alone: Song = { ...s, tracks: s.tracks.map((t) => (t.id === "sub" ? { ...t, playerId: "p4" } : t)) };
    const plan = fix(alone);
    expect(ids(plan.removed)).toEqual(["sub.0"]);
    expect(endOf(plan.after)).toEqual(endOf(alone));
  });

  it("2단계는 꽉 찬 자리까지 고쳐 7개만 남긴다. 자리 하나만 고칠 수도 있다", () => {
    // 1마디 2박은 9개라 빠짐, 3마디 2박은 8개로 꽉 참
    const tracks = [
      ...held(7, (k) => `p${1 + Math.floor(k / 3)}`).map((t, k) => ({ ...t, notes: parseTrackText(t.id, { text: `${HELD[k]}1r1${k < 6 ? HELD[k] : "r"}1` }).notes })),
      track("main", "p3", "v13o5r4b4r2r1r4f+4"),
      track("sub", "p4", "v8o5r4b4r2r1r4f+4"),
    ];
    const s = song(tracks, [player("p1"), player("p2"), player("p3"), player("p4")]);
    expect(voiceDrops(s, P).map((p) => [p.level, p.count])).toEqual([["drop", 1], ["near", 1]]);
    const one = fix(s);
    expect([ids(one.removed), one.left.map((p) => p.level)]).toEqual([["sub.0"], ["near", "near"]]);
    const two = fix(s, { near: true });
    expect(ids(two.removed)).toEqual(["sub.0", "sub.1"]);
    // 첫 자리는 겹친 음을 하나 빼도 8개라 꽉 찬 채 남는다
    expect(two.left.map((p) => p.level)).toEqual(["near"]);
    const [drop, near] = voiceDrops(s, P);
    expect(ids(fix(s, { only: new Set([drop!.key]), near: true }).removed)).toEqual(["sub.0"]);
    expect(ids(fix(s, { only: new Set([near!.key]) }).removed)).toEqual(["sub.1"]);
  });

  it("곡이 바뀐 뒤 적용하면 바뀐 곡으로 다시 고른다", () => {
    const s = doubled();
    const louder = doubled("v15o5l4rb2");
    const command = voiceFixCommand(fix(s), (x) => fix(x));
    expect(command.apply(s).tracks.find((t) => t.id === "sub")!.notes).toEqual([]);
    expect(command.apply(louder).tracks.find((t) => t.id === "main")!.notes).toEqual([]);
  });

  it("빼면 글자 수 한도를 넘는 음은 두고 까닭을 센다", () => {
    // 악보의 마지막 음을 빼면 끝 쉼표가 붙어 글자가 늘어난다. 한도가 빠듯할 때만 건너뛴다
    const s = doubled("o5l4rb1");
    const alone: Song = { ...s, players: [...s.players, player("p4")], tracks: s.tracks.map((t) => (t.id === "sub" ? { ...t, playerId: "p4" } : t)) };
    const now = measureTracks(alone, P).get("sub")!.chars;
    const tight = { ...P, charLimits: undefined, charLimitPerScore: now } as GameProfile;
    expect(planVoiceFix(alone, P).chars.after).toBeGreaterThan(now);
    expect(planVoiceFix(alone, tight)).toMatchObject({ removed: [], skipped: { limit: 1 } });
  });

  it("곡 교정의 연주 누락음은 1단계 덜 빼기와 같다 (주선율은 겹친 음의 큰 쪽)", () => {
    const s = doubled();
    const less = fix(s, { melody: new Set(["main"]) });
    const p = planSongFix(s, P, new Set(["fastRun"] as const));
    const pass = p.passes.find((x) => x.item === "fastRun")!;
    expect(p.after).toEqual(less.after);
    expect(less.removed.map((n) => n.why)).toEqual(["chord"]);
    expect([ids(pass.hits), pass.left]).toEqual([ids(less.removed), 0]);
    const off = planSongFix(s, P, new Set(["compact"] as const));
    expect(off.passes.find((x) => x.item === "fastRun")!.hits).toHaveLength(1);
    expect(off.after.tracks.flatMap((t) => t.notes)).toHaveLength(9);
  });

  it("무작위 곡 120개: 빠질 음이 늘지 않고, 뺀 음 말고는 그대로고, 두 번째는 (거의 늘) 뺄 것이 없다", () => {
    let removed = 0;
    let again = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const s = crowded(seed);
      const locked = new Set(seed % 3 === 0 ? [s.tracks[seed % s.tracks.length]!.id] : []);
      const options = { near: seed % 2 === 0, locked };
      const plan = fix(s, options);
      const why = `씨앗 ${seed}`;
      removed += plan.removed.length;
      expect(count(plan.after), why).toBeLessThanOrEqual(count(s));
      const gone = new Set(plan.removed.flatMap((n) => n.noteIds));
      for (const t of s.tracks) {
        const next = plan.after.tracks.find((x) => x.id === t.id)!;
        expect(next.notes.map(({ tie: _, ...n }) => n), why).toEqual(t.notes.filter((n) => !gone.has(n.id)).map(({ tie: _, ...n }) => n));
        if (locked.has(t.id)) expect(next, why).toBe(t);
        for (const n of t.notes) if (n.made !== undefined) expect(gone.has(n.id), why).toBe(false);
      }
      // 뺀 음마다 같은 높이의 더 크거나 같은 음이 65ms 안에 남아 있다 (간단히: 온음표 1/8 안)
      for (const n of plan.removed) {
        const mate = plan.after.tracks.some((t) => t.notes.some((m) => m.pitch === n.pitch && m.vol >= n.vol && Math.abs(m.start.n / m.start.d - n.start.n / n.start.d) <= 1 / 8));
        expect(mate, `${why} ${n.noteId}`).toBe(true);
      }
      expect(endOf(plan.after), why).toEqual(endOf(s));
      // 뺀 음 때문에 다른 음이 새로 빠지면 그 음은 두므로, 고친 곡에서 다시 고르면 더 뺄 것이 드물게 나온다. 그래도 나빠지지는 않는다
      const second = fix(plan.after, options);
      if (second.removed.length > 0) again++;
      expect(count(second.after), why).toBeLessThanOrEqual(count(plan.after));
      const h = new History(s, promiseGuard);
      h.run(voiceFixCommand(plan, (x) => fix(x, options)));
      expect(h.song.tracks.flatMap((t) => t.notes).length, why).toBe(plan.after.tracks.flatMap((t) => t.notes).length);
      if (plan.removed.length) h.undo();
      expect(h.song, why).toEqual(s);
    }
    expect(removed).toBeGreaterThan(200);
    expect(again).toBeLessThanOrEqual(3);
  }, 30_000);
});

describe("고침 하나를 되돌렸을 때 빠지는 음 세기 (Codex #674)", () => {
  it("무작위 소리 300벌: 달라지는 데까지만 세도 처음부터 다시 센 것과 같다", () => {
    const rule = P.voiceLimit!;
    let short = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const r = rng(seed);
      let at = 0;
      const sounds = Array.from({ length: 80 }, () => ({ at: (at += r() < 0.5 ? 0 : int(r, 1, 6) * 0.05), end: at + int(r, 1, 30) * 0.05 }));
      const gone = new Set(sounds.flatMap((_, k) => (r() < 0.2 ? [k] : [])));
      const cut = new Map(sounds.flatMap((s, k) => (r() < 0.2 && !gone.has(k) ? [[k, (s.at + s.end) / 2] as const] : [])));
      const ends = (k: number) => (gone.has(k) ? undefined : (cut.get(k) ?? sounds[k]!.end));
      const drops = countDrops(sounds, rule, ends);
      for (const k of [...gone, ...cut.keys()]) {
        const { drops: n, until } = drops.without(k, sounds[k]!.end);
        expect(n, `씨앗 ${seed}, ${k}`).toBe(countDrops(sounds, rule, (x) => (x === k ? sounds[x]!.end : ends(x))).total);
        if (until < sounds.length) short++;
      }
    }
    expect(short).toBeGreaterThan(3000);
  });

  it("떨어진 자리 2,000곳을 고치고 하나는 고칠 수 없어도 멈추지 않는다", () => {
    const at = (id: string, i: number, pitch: number, vol: number): Note => ({ id, start: rat(i, 2), dur: rat(1, 16), pitch, vol, tie: "none" }) as Note;
    const low = [74, 76, 77, 79, 81, 84, 86];
    const s = song(
      Array.from({ length: 9 }, (_, k) => ({
        ...track(`t${k}`, `p${1 + Math.floor(k / 3)}`, ""),
        notes: [...Array.from({ length: 2000 }, (_, i) => at(`t${k}.${i}`, i, low[k] ?? 83, k === 8 ? 8 : 13)), at(`t${k}.end`, 2000, [...low, 88, 91][k]!, 13)],
      })),
      [player("p1"), player("p2"), player("p3")],
    );
    const from = performance.now();
    const plan = planVoiceFix(s, P);
    // 보통 0.6초. 고침마다 곡 전체를 다시 세면 8초쯤 걸린다
    expect(performance.now() - from).toBeLessThan(4000);
    expect(plan.removed).toHaveLength(2000);
    expect(count(plan.after)).toBe(1);
  });
});

describe("화음 분산은 결과를 바꾸지 않는다", () => {
  /** 악기마다 울리는 음 */
  const byInstrument = (s: Song) =>
    s.tracks
      .flatMap((t) => t.notes.map((n) => `${s.players.find((p) => p.id === t.playerId)!.instrument.canonical}:${n.pitch}:${n.start.n}/${n.start.d}:${eq(add(n.start, n.dur), n.start)}`))
      .sort();

  it("음을 다른 악기 트랙으로 옮기지 않는다 (자동 분산, 구간 분산)", () => {
    const s = song(
      [track("a", "p1", "o5l16" + "defgag".repeat(20) + "r1r1"), track("b", "p1", "r1r1r1r1r1r1r1r1o5d1"), track("c", "p2", "r1r1r1r1r1r1r1r1o5d1")],
      [player("p1"), player("p2", "piano")],
    );
    const moved = distributeChords(s, { ...P, charLimitPerScore: 100 });
    expect(moved.moved).toBeGreaterThan(0);
    expect(byInstrument(moved.song)).toEqual(byInstrument(s));
    const spread = spreadResult(s, P, "a", findSpreadSpans(s, "a", ["b"]).slice(0, 1));
    expect(byInstrument(spread.song)).toEqual(byInstrument(s));
    expect(voiceDrops(moved.song, P).map((p) => p.count)).toEqual(voiceDrops(s, P).map((p) => p.count));
  });
});
