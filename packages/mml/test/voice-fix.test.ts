import { describe, expect, it } from "vitest";
import { add, cmp, eq, History, MOBILE_PROFILE, PC_PROFILE, rat, toFloat, type GameProfile, type Note, type Player, type Rat, type Song, type Track } from "@mmlce/core";
import {
  canWriteExactly,
  guessMelody,
  measureTracks,
  octaveNotes,
  octaveShifts,
  planVoiceFix,
  promiseGuard,
  scoreEnd,
  setTracksNotes,
  voiceDrops,
  voiceFixCommand,
  voiceSpot,
  type VoiceFixOptions,
} from "../src/index.js";
import { crowded, player, song, track } from "./voice-songs.js";

const P = MOBILE_PROFILE;
const MAIN: ReadonlySet<string> = new Set(["main"]);
const fix = (s: Song, options: VoiceFixOptions = {}, profile: GameProfile = P) => planVoiceFix(s, profile, { melody: MAIN, ...options });
const drops = (s: Song) => voiceDrops(s, P).filter((p) => p.level === "drop").reduce((n, p) => n + p.count, 0);
const ids = (list: readonly { readonly noteId: string }[]) => list.map((n) => n.noteId);
const why = (p: ReturnType<typeof fix>) => p.removed.map((n) => [n.noteId, n.why]);
const four = (n: number): Player[] => Array.from({ length: n }, (_, k) => player(`p${k + 1}`));
const endsOf = (s: Song) => s.players.map((p) => scoreEnd(s.tracks.filter((t) => t.playerId === p.id), undefined, P.length));

/** 바이올린 한 구간(o5c+ 이상)을 채우는 온음표. 볼륨을 따로 정한다 */
const PITCH = ["o5d", "o5e", "o5f", "o5g", "o5a", "o6c", "o6d", "o6e"];
const chord = (vols: readonly number[], len = "1") => vols.map((v, k) => track(`h${k + 1}`, `p${1 + (k >> 1)}`, `v${v}${PITCH[k]}${len}`));
/** 온음표 7개 위에 2박에서 주선율(v13)과 보강(v8)이 같은 음을 겹쳐 친다: 9개 */
const base = (vols: readonly number[] = [8, 7, 6, 5, 6, 7, 8], sub = "v8o5r4b2.", main = "v13o5r4b2.") =>
  song([...chord(vols), track("main", "p5", main), track("sub", "p6", sub)], four(6));

describe("주선율 짐작", () => {
  it("같은 악기에서 겹친 음의 큰 쪽이 가장 많은 트랙이고, 겹친 음이 없거나 규칙이 없는 게임이면 없음", () => {
    expect(guessMelody(base(), P)).toBe("main");
    expect(guessMelody(song(chord([8, 8, 8]), four(2)), P)).toBeUndefined();
    expect(guessMelody(base(), PC_PROFILE)).toBeUndefined();
  });
});

describe("고치는 순서", () => {
  const lostMelody = (s: Song, melody = MAIN) => new Set(voiceDrops(s, P).flatMap((p) => (p.level === "drop" ? p.dropped.filter((n) => melody.has(n.trackId)).map((n) => n.noteId) : [])));

  it("반주를 빼서 난 자리에 다른 긴 음이 들어와 주선율이 새로 빠지면 빼지 않는다", () => {
    const held = chord([8, 8, 8, 8, 8, 8, 8]);
    const s = song([...held, track("short", "p5", "v8o6e16"), track("long", "p5", "r8v8o6f2"), track("main", "p6", "r4v13o6d+8")], four(6));
    expect(voiceDrops(s, P).filter((p) => p.level === "drop").flatMap((p) => p.dropped.map((n) => n.trackId))).toEqual(["long"]);
    const p = fix(s, { way: "safe", locked: new Set([...held.map((t) => t.id), "long"]) });
    expect(p.removed).toEqual([]);
    expect(lostMelody(p.after).size).toBe(0);
  });

  it("무작위 곡: 고친 뒤에 빠지는 주선율은 모두 고치기 전에도 빠지던 음이다", () => {
    for (let seed = 1; seed <= 64; seed++) {
      const s = crowded(seed);
      const melody = new Set([guessMelody(s, P) ?? s.tracks[0]!.id]);
      const was = lostMelody(s, melody);
      for (const way of ["less", "safe"] as const) for (const id of lostMelody(planVoiceFix(s, P, { melody, way }).after, melody)) expect(was.has(id), `씨앗 ${seed} ${way} ${id}`).toBe(true);
    }
  });

  it("화음 음을 작은 음부터 빼고, 가장 낮은 음과 보강 선율은 남긴다", () => {
    expect(why(fix(base()))).toEqual([["h4.0", "chord"]]);
    // 가장 작은 음이 가장 낮은 음(h1)이면 그다음으로 작은 음
    expect(why(fix(base([1, 7, 6, 5, 6, 7, 8])))).toEqual([["h4.0", "chord"]]);
    // 주선율을 정하지 않으면 예전처럼 겹친 작은 음
    expect(why(fix(base(), { melody: new Set() }))).toEqual([["sub.0", "pair"]]);
  });

  it("볼륨이 같으면 오래 울리는 음을 빼서 뒤의 자리까지 푼다", () => {
    // h3은 온음표, s1은 2분음표. 둘 다 v5다
    const s = song([...chord([8, 8, 5, 8, 8]), track("s1", "p3", "v5o6c2"), track("s2", "p4", "v8o6d1"), track("main", "p5", "v13o5r4b2."), track("sub", "p6", "v8o5r4b2.")], four(6));
    expect(ids(fix(s).removed)).toEqual(["h3.0"]);
  });

  it("끝은 남길 비율보다 짧게 줄이지 않는다 (기본 3/4, 절반까지 옵션)", () => {
    // 1초짜리 음을 0.35초 줄이면 65%가 남는다
    const s = song([...chord([8, 7, 6, 5, 6, 7]), track("h7", "p4", "v4o6d2r2"), track("main", "p5", "v13o5r2b2"), track("sub", "p6", "v8o5r2b2")], four(6));
    expect(fix(s).cut).toEqual([]);
    const half = fix(s, { endShare: 1 / 2 });
    expect([ids(half.cut), half.removed]).toEqual([["h7.0"], []]);
  });

  it("반주끼리 겹친 음은 화음 음보다 먼저, 작은 쪽을 뺀다", () => {
    const s = song([...chord([8, 7, 3, 5, 6]), track("x", "p4", "v9o5r4a+2."), track("y", "p5", "v7o5r4a+2."), track("main", "p5", "v13o5r4b2."), track("sub", "p6", "v8o5r4b2.")], four(6));
    expect(why(fix(s))).toEqual([["y.0", "pair"]]);
  });

  it("보강 선율은 9개째로 넘칠 때만 덜 빼기에서 뺀다. 자리마다 두거나 다른 음을 뺄 수 있다", () => {
    // 화음이 모두 주선율이라 뺄 화음 음이 없다: 남는 것은 보강 선율과 가장 낮은 음(h1)
    const s = base();
    const all = new Set(["main", ...["h2", "h3", "h4", "h5", "h6", "h7"]]);
    const less = fix(s, { melody: all });
    expect(why(less)).toEqual([["sub.0", "support"]]);
    const spot = less.removed[0]!.spot;
    expect(spot).toBe(voiceSpot(voiceDrops(s, P)[0]!));
    const leave = fix(s, { melody: all, spots: new Map([[spot, "leave"]]) });
    expect([leave.removed, leave.open.length]).toEqual([[], 1]);
    expect(why(fix(s, { melody: all, spots: new Map([[spot, "other"]]) }))).toEqual([["h1.0", "bass"]]);
  });

  it("보강 선율이 주선율과 한 악보의 뒤 트랙이라 빠질 음이 정해져 있어도, 빼서 꽉 찬 자리로 만든다", () => {
    // 뺀 뒤에 주선율이 아슬아슬해지지만, 빼기 전에도 같은 순간에 자리가 모자랐으므로 나빠진 것이 아니다
    const s = song([...chord([8, 7, 6, 5, 6, 7, 8]), track("main", "p5", "v13o5r4b2."), track("sub", "p5", "v8o5r4b2.")], four(5));
    expect(voiceDrops(s, P)[0]).toMatchObject({ certain: true, notes: [{ trackId: "sub" }] });
    const p = fix(s, { melody: new Set(["main", ...["h1", "h2", "h3", "h4", "h5", "h6", "h7"]]) });
    expect([why(p), p.open]).toEqual([[["sub.0", "support"]], []]);
  });

  it("덜 빼기 2단계는 주선율이 시작하는 자리만 비우고 보강 선율을 두며, 안전하게는 모두 7개까지 맞춘다", () => {
    const all = new Set(["main", "h2", "h3", "h4", "h5", "h6"]);
    const s = song([...chord([8, 8, 8, 8, 8, 8]), track("main", "p5", "v13o5r4b2."), track("sub", "p6", "v8o5r4b2.")], four(6));
    expect(fix(s, { near: true, melody: all })).toMatchObject({ removed: [], targets: [{ level: "near" }], open: [{ level: "near" }] });
    const safe = fix(s, { near: true, melody: all, way: "safe" });
    expect([why(safe), safe.open]).toEqual([[["sub.0", "support"]], []]);
    // 주선율이 시작하지 않는 꽉 찬 자리
    const quiet = song([...chord([8, 7, 6, 5, 6, 7, 8]), track("x", "p5", "v8o5r4b2."), track("main", "p6", "v13o3c1")], four(6));
    expect(fix(quiet, { near: true })).toMatchObject({ removed: [], targets: [], open: [] });
    expect(fix(quiet, { near: true, way: "safe" }).removed).toHaveLength(1);
  });

  it("보강 선율 트랙으로 정하면 높이가 달라도 마지막에 뺀다", () => {
    const s = base([8, 7, 6, 2, 6, 7, 8]);
    expect(ids(fix(s, { support: new Set(["h4"]) }).removed)).toEqual(["h3.0"]);
  });

  it("&로 높이가 바뀌는 음은 높이 줄 전체가 같을 때만 반주끼리 겹친 음으로 뺀다", () => {
    const at = (y: string) => song([...chord([8, 7, 3, 5, 6]), track("x", "p4", "v9o5r4a+2."), track("y", "p5", `v7o5r4${y}`), track("main", "p5", "v13o5r4b2."), track("sub", "p6", "v8o5r4b2.")], four(6));
    // 뒤의 f+는 겹치지 않으므로 화음 음 순서(작은 음부터)를 따른다
    expect(why(fix(at("a+4&f+2")))).toEqual([["h3.0", "chord"]]);
    expect(why(fix(at("a+4&a+2")))).toEqual([["y.0", "pair"]]);
    // 주선율과 함께 시작한 보강 선율은 뒤의 높이가 달라져도 마지막까지 남긴다
    expect(why(fix(base([8, 7, 6, 5, 6, 7, 8], "v1o5r4b4&a+2")))).toEqual([["h4.0", "chord"]]);
  });

  it("고친 자리에서 난 긴 음 때문에 뒤에서 더 많이 빠지면 고치지 않는다", () => {
    // 1박에 9개가 함께 시작해 마지막 긴 음(v15)이 빠진다. 작은 음을 빼면 긴 음이 나서, 뒤의 8개짜리 두 자리에서 하나씩 빠진다
    const short = ["o5d", "o5e", "o5f", "o5g", "o5a", "o6c", "o6d"].map((p, k) => track(`s${k}`, `p${1 + (k >> 1)}`, `v${8 - k}${p}16r8.r4${p}16r8.r4${p}16r8.`));
    const s = song([...short, track("main", "p5", "v13o5b16r8.r4b16r8.r4b16r8."), track("long", "p6", "v15o6e1&e4")], four(6));
    expect(drops(s)).toBe(1);
    for (const way of ["less", "safe"] as const) {
      // 긴 음을 뺄 수 있으면 뒤까지 풀고, 잠겨 있어 뺄 수 없으면 그대로 둔다
      for (const near of [false, true]) expect(drops(fix(s, { way, near }).after), `${way} ${near}`).toBe(0);
      const first = fix(s, { way, locked: new Set(["long", ...short.map((t) => t.id)].filter((id) => id !== "s6")), within: (_, at) => at.n === 0 });
      expect([first.removed, drops(first.after)]).toEqual([[], 1]);
    }
  });

  it("가장 높은 음, 하나뿐인 계이름, 주선율이 없는 자리를 남기는 옵션", () => {
    // 가장 작은 음 h7(o6d)은 시작할 때 가장 높고, o5d와 계이름이 같다
    const s = base([8, 7, 6, 5, 6, 7, 2]);
    expect(ids(fix(s).removed)).toEqual(["h7.0"]);
    expect(ids(fix(s, { keepTop: true }).removed)).toEqual(["h4.0"]);
    // h4(o5g)는 하나뿐인 계이름, h7(o6d)은 h1과 겹치는 계이름
    expect(ids(fix(base(), { keepOnlyTone: true }).removed)).toEqual(["h7.0"]);
    const quiet = song([...chord([8, 7, 6, 5, 6, 7, 8, 8]), track("x", "p5", "v8o5r4b2."), track("main", "p6", "v13o3c1")], four(6));
    expect(fix(quiet).removed).toHaveLength(1);
    expect(fix(quiet, { melodyPlacesOnly: true })).toMatchObject({ removed: [], targets: [] });
  });
});

describe("끝 줄이기", () => {
  const long = (text: string, extra: Partial<Track> = {}) =>
    song([...chord([8, 7, 6, 5, 6, 7]), track("h7", "p4", text, extra), track("main", "p5", "v13o5r1b1"), track("sub", "p6", "v8o5r1b1")].map((t) => (t.id.startsWith("h") && t.id !== "h7" ? { ...t, notes: t.notes.map((n) => ({ ...n, dur: rat(2) })) } : t)), four(6));

  it("앞 음의 끝을 0.35초 앞으로 당겨 풀리면 음을 빼지 않는다. 당긴 자리는 쓸 수 있는 길이다", () => {
    // 2초에 들어오는 주선율. h7은 바로 앞까지 울려 자리를 차지한다
    const s = long("v4o6d1r1");
    expect(drops(s)).toBe(1);
    const p = fix(s);
    expect(p.removed).toEqual([]);
    expect(ids(p.cut)).toEqual(["h7.0"]);
    const { end } = p.cut[0]!;
    expect(2 - 2 * toFloat(end)).toBeGreaterThanOrEqual(0.35 - 1e-9);
    expect(toFloat(end)).toBeGreaterThanOrEqual(3 / 4);
    expect(canWriteExactly(end, P.length)).toBe(true);
    expect(drops(p.after)).toBe(0);
    expect(endsOf(p.after)).toEqual(endsOf(s));
  });

  it("&로 이은 음은 마지막 조각을 줄이거나 빼고, 뒤 음의 볼륨을 지킨다", () => {
    const s = long("v4o6d2&d4&d4v9o6e1");
    const p = fix(s);
    expect(ids(p.cut)).toEqual(["h7.0"]);
    const notes = p.after.tracks.find((t) => t.id === "h7")!.notes;
    const last = notes.filter((n) => n.vol === 4).at(-1)!;
    expect([last.tie, eq(add(last.start, last.dur), p.cut[0]!.end)]).toEqual(["none", true]);
    expect(notes.at(-1)).toMatchObject({ vol: 9, start: rat(1) });
  });

  it("높이가 바뀌는 &는 마지막 높이의 시작보다 앞에서 자르지 않는다", () => {
    const s = long("v4o6d2.&e4r1");
    const p = fix(s);
    for (const c of p.cut) if (c.noteId === "h7.0") expect(cmp(c.end, rat(3, 4))).toBeGreaterThan(0);
  });

  it("잠근 트랙, 만든 기록, 범위 밖의 음은 줄이지 않는다", () => {
    const s = long("v4o6d1");
    expect(ids(fix(s).cut)).toEqual(["h7.0"]);
    expect(ids(fix(s, { locked: new Set(["h7"]) }).cut)).not.toContain("h7.0");
    expect(ids(fix(s, { within: (id) => id !== "h7" }).cut)).not.toContain("h7.0");
    const made = long("v4o6d1");
    const marked: Song = { ...made, tracks: made.tracks.map((t) => (t.id === "h7" ? { ...t, notes: t.notes.map((n) => ({ ...n, made: "m1" })) } : t)) };
    expect(ids(fix(marked).cut)).not.toContain("h7.0");
  });

  it("줄이면 글자 수 한도를 넘는 트랙은 그대로 두고 다음 방법으로 푼다", () => {
    const s = long("v4o6d1v9o6e1");
    const now = measureTracks(s, P).get("h7")!.chars;
    expect(measureTracks(fix(s).after, P).get("h7")!.chars).toBeGreaterThan(now);
    const tight = { ...P, charLimits: undefined, charLimitPerScore: now } as GameProfile;
    const p = fix(s, {}, tight);
    expect(ids(p.cut)).not.toContain("h7.0");
    expect(ids(p.removed)).toContain("h7.0");
    for (const [id, m] of measureTracks(p.after, tight)) if (m.chars > now) expect(m.chars, id).toBeLessThanOrEqual(measureTracks(s, tight).get(id)!.chars);
  });
});

describe("화음 분산과 함께", () => {
  it("끝을 줄여 한도를 넘으면 같은 악보의 빈 트랙으로 음을 옮겨 자리를 만든다. 끄면 다음 방법으로 푼다", () => {
    const full = (v: number) => `v${v}o6d1${"v9o6ev8e".repeat(8)}`;
    const text = full(4).replace(/v9o6ev8e/g, "v9o4e16v8g16");
    const longs = chord([8, 7, 6, 5, 6, 7]).map((t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, dur: rat(2) })) }));
    const s = song([...longs, track("h7", "p4", text), track("spare", "p4", "r1r1"), track("main", "p5", "v13o5r1b1"), track("sub", "p6", "v8o5r1b1")], four(6));
    const now = measureTracks(s, P).get("h7")!.chars;
    const tight = { ...P, charLimits: undefined, charLimitPerScore: now } as GameProfile;
    const off = fix(s, {}, tight);
    expect([ids(off.cut).includes("h7.0"), off.moved]).toEqual([false, 0]);
    const on = fix(s, { distribute: true }, tight);
    expect(ids(on.cut)).toContain("h7.0");
    expect(on.moved).toBeGreaterThan(0);
    for (const [id, m] of measureTracks(on.after, tight)) expect(m.chars, id).toBeLessThanOrEqual(now);
    // 옮기며 &로 나눠 적은 음은 하나로 센다
    const tones = (x: Song) => x.tracks.flatMap((t) => t.notes.filter((_, k) => t.notes[k - 1]?.tie !== "next").map((n) => `${n.pitch}@${n.start.n}/${n.start.d}v${n.vol}`)).sort();
    expect(tones(on.after)).toEqual(tones(s));
  });

  it("마디를 고르면 그 마디의 음만 옮긴다", () => {
    const longs = chord([8, 7, 6, 5, 6, 7]).map((t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, dur: rat(2) })) }));
    const s = song([...longs, track("h7", "p4", `v4o6d1${"v9o4e16v8g16".repeat(16)}`), track("spare", "p4", "r1r1"), track("main", "p5", "v13o5r1b1"), track("sub", "p6", "v8o5r1b1")], four(6));
    const tight = { ...P, charLimits: undefined, charLimitPerScore: measureTracks(s, P).get("h7")!.chars } as GameProfile;
    const spare = (within?: (id: string, at: Rat) => boolean) => fix(s, { distribute: true, ...(within ? { within } : {}) }, tight).after.tracks.find((t) => t.id === "spare")!.notes;
    expect(spare().some((n) => cmp(n.start, rat(1)) >= 0)).toBe(true);
    const first = fix(s, { distribute: true, within: (_, at) => cmp(at, rat(1)) < 0 }, tight);
    for (const t of first.after.tracks) expect(t.notes.filter((n) => cmp(n.start, rat(1)) >= 0).map((n) => n.pitch), t.id).toEqual(s.tracks.find((x) => x.id === t.id)!.notes.filter((n) => cmp(n.start, rat(1)) >= 0).map((n) => n.pitch));
  });
});

describe("고르게 겹치는지 세기", () => {
  it("한 마디 안에서 이웃한 주선율 음의 겹침이 바뀌는 횟수와 겹친 음 수", () => {
    const vols = [8, 8, 8, 8, 8, 8, 8];
    const s = song([...chord(vols, "4"), track("main", "p5", "v13o5r4b8b8b8b8"), track("sub", "p6", "v8o5r4b8r8b8b8")], four(6));
    expect(fix(s).evenness?.before).toEqual({ doubled: 3, switches: 2 });
    expect(fix(base(), { melody: new Set() }).evenness).toBeUndefined();
    expect(fix(base()).evenness).toEqual({ before: { doubled: 1, switches: 0 }, after: { doubled: 1, switches: 0 } });
  });
});

describe("한 옥타브 옮기기", () => {
  it("옮기면 줄어드는 트랙만 세어 보이고, 주선율과 잠근 트랙은 뺀다", () => {
    const s = base();
    const list = octaveShifts(s, P, { melody: MAIN, locked: new Set(["h1"]) });
    expect(list.map((o) => o.trackId)).toContain("sub");
    expect(list.map((o) => o.trackId)).not.toContain("main");
    expect(list.map((o) => o.trackId)).not.toContain("h1");
    const sub = list.find((o) => o.trackId === "sub")!;
    expect(sub).toMatchObject({ semitones: -12, notes: 1, drops: { before: 1, after: 0 }, outside: 0, added: 0 });
    // 센 값은 옮긴 곡을 검사한 값과 같다
    const moved = setTracksNotes([{ trackId: "sub", notes: octaveNotes(s.tracks.find((t) => t.id === "sub")!, sub.semitones)! }]).apply(s);
    expect(drops(moved)).toBe(sub.drops.after);
    expect(voiceDrops(moved, P).filter((p) => p.level === "near")).toHaveLength(sub.near.after);
    expect(octaveShifts(s, PC_PROFILE, { melody: MAIN })).toEqual([]);
  });

  it("옮긴 높이에서 이미 연주하는 같은 악기 트랙을 알린다", () => {
    const s = base();
    const low = { ...s, players: [...s.players, player("p7")], tracks: [...s.tracks, track("low", "p7", "v8o4r4b4b4b4")] };
    const sub = octaveShifts(low, P, { melody: MAIN }).find((o) => o.trackId === "sub")!;
    expect(sub.company).toEqual([{ trackId: "low", notes: 3 }]);
  });

  it("범위를 주면 그 안에서 시작한 음만 옮기고, &로 이은 음은 함께 옮긴다", () => {
    const t = track("t", "p1", "o5c1c2&c2&c1");
    const moved = octaveNotes(t, -12, (_, at) => cmp(at, rat(1)) >= 0 && cmp(at, rat(3, 2)) < 0)!;
    expect(moved.map((n) => n.pitch - t.notes[0]!.pitch)).toEqual([0, -12, -12, -12]);
    expect(octaveNotes(t, -12, () => false)).toBeUndefined();
  });
});

describe("무작위 곡", () => {
  const heard = (notes: readonly Note[]) => notes.map((n) => `${n.id}:${n.pitch}:${n.start.n}/${n.start.d}`);

  it("100개: 주선율은 그대로고, 남은 음의 높이와 시작과 악보 끝이 같고, 줄인 음은 쓸 수 있고, 안전하게는 빠질 음을 늘리지 않는다", () => {
    let [cuts, removed] = [0, 0];
    for (let seed = 1; seed <= 100; seed++) {
      const s = crowded(seed);
      const guess = guessMelody(s, P) ?? s.tracks[0]!.id;
      const locked = new Set(seed % 3 === 0 ? [s.tracks[seed % s.tracks.length]!.id] : []);
      const options: VoiceFixOptions = { melody: new Set([guess]), near: seed % 2 === 0, way: seed % 4 < 2 ? "less" : "safe", locked, endShare: seed % 5 === 0 ? 1 / 2 : 3 / 4 };
      const p = planVoiceFix(s, P, options);
      const name = `씨앗 ${seed}`;
      cuts += p.cut.length;
      removed += p.removed.length;
      expect(drops(p.after), name).toBeLessThanOrEqual(drops(s));
      const gone = new Set(p.removed.flatMap((n) => n.noteIds));
      const cut = new Set(p.cut.flatMap((n) => n.noteIds));
      for (const t of s.tracks) {
        const next = p.after.tracks.find((x) => x.id === t.id)!;
        if (t.id === guess || locked.has(t.id)) expect(next, name).toBe(t);
        // 줄인 음 말고는 뺀 음을 뺀 그대로
        const [a, b] = [heard(next.notes.filter((n) => !cut.has(n.id))), heard(t.notes.filter((n) => !gone.has(n.id) && !cut.has(n.id)))];
        expect(a, name).toEqual(b);
        for (const n of t.notes) if (n.made !== undefined) expect(gone.has(n.id) || cut.has(n.id), name).toBe(false);
      }
      const [was, now] = [measureTracks(s, P), measureTracks(p.after, P)];
      for (const [id, m] of now) if (was.get(id)!.writable) expect(m.writable, `${name} ${id}`).toBe(true);
      expect(endsOf(p.after), name).toEqual(endsOf(s));
      const h = new History(s, promiseGuard);
      h.run(voiceFixCommand(p, (x) => planVoiceFix(x, P, options)));
      expect(h.song.tracks.flatMap((t) => heard(t.notes)), name).toEqual(p.after.tracks.flatMap((t) => heard(t.notes)));
      if (p.after !== s) h.undo();
      expect(h.song, name).toEqual(s);
    }
    expect(cuts).toBeGreaterThan(20);
    expect(removed).toBeGreaterThan(100);
  });
});
