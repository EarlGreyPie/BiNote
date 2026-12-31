import { describe, expect, it } from "vitest";
import { add, cmp, MOBILE_PROFILE, rat, type Note, type Song, type Track } from "@mmlce/core";
import { basisKey, fitPlan, fitPlanSong, guessMelody, measureTracks, planVoiceFix, planVoiceShift, voiceFixCommand, type FitPlan, type PlanBasis } from "../src/index.js";
import { PlanGate, rewriteTracks } from "../src/plan-gate.js";
import { verifyPlan, type PlanCheck, type PlanRule } from "../src/plan-verify.js";
import type { PlanEdit } from "../src/voice-risk.js";
import { caseText, planCase, tightCase, type PlanCase } from "./plan-songs.js";
import { casePlan, PLAN_TOOLS, runCase } from "./plan-check.js";
import { crowded, player, song, track } from "./voice-songs.js";

/**
 * 계획이 지켜야 할 조건 (설계 "누락음 고치기와 곡 전체 계획 재설계" 5장). 조건은 verifyPlan 한 곳에 있고 앱도 같은 함수로 확인한다.
 * 통합 전에는 PLAN_SONGS=5000처럼 곡 수를 늘려 돌린다. 어긋난 곡은 번호와 옵션이 이름에 나온다
 */
const SONGS = Number(process.env["PLAN_SONGS"] ?? 64);
const FROM = Number(process.env["PLAN_FROM"] ?? 1);
const BLOCK = 8;

/** 확인 오류가 없고, 연주 누락음을 끄면 맞는 곡은 켜도 맞는지 */
function expectFits(c: PlanCase) {
  const stuck = (p: FitPlan) => p.rows.filter((r) => r.blocked).map((r) => r.key);
  const plan = casePlan(c);
  expect([caseText(c), plan.faults]).toEqual([caseText(c), undefined]);
  if (stuck(plan).length > 0) expect([caseText(c), stuck(casePlan({ ...c, voices: false }))]).not.toEqual([caseText(c), []]);
}

describe("무작위 곡: 끝 확인의 조건", () => {
  it.each(Array.from({ length: Math.ceil(SONGS / BLOCK) }, (_, k) => FROM + k * BLOCK))("%i번부터 여덟 곡: 창 셋과 곡 전체 계획이 모든 조건을 지킨다", (first) => {
    for (let seed = first; seed < first + BLOCK; seed++) {
      const c = planCase(seed);
      for (const tool of PLAN_TOOLS) expect([caseText(c), tool, runCase(c, tool)]).toEqual([caseText(c), tool, []]);
      expect([caseText(c), casePlan(c).faults]).toEqual([caseText(c), undefined]);
    }
  }, 60_000);

  it.each(Array.from({ length: Math.ceil(SONGS / BLOCK) }, (_, k) => FROM + k * BLOCK))("%i번부터 여덟 곡, 글자 수와 트랙 수가 함께 빠듯할 때: 확인 오류가 없고, 누락음을 끄면 맞는 곡은 켜도 맞는다", (first) => {
    for (let seed = first; seed < first + BLOCK; seed++) {
      for (const from of [planCase(seed).song, crowded(seed)]) {
        for (const short of [false, true]) expectFits(tightCase(seed, from, short));
      }
    }
  }, 60_000);

  // 누락음을 고치며 늘린 글자를, 목표가 닫은 빈 트랙이 받아 주리라 보던 곡
  it.each([42, 159, 180, 687])("빠듯한 곡 %i: 확인 번호 8로 막히지 않는다", (seed) => expectFits(tightCase(seed)));

  it.each([["p", 42], ["p", 486], ["c", 9], ["c", 29], ["c", 660]] as const)("처음부터 넘친 곡 %s %i: 누락음을 먼저 고치면 나눌 수 없게 되어도, 맞추기를 먼저 해 맞춘다", (kind, seed) =>
    expectFits(tightCase(seed, kind === "p" ? planCase(seed).song : crowded(seed), true)));

  it.each([3, 11, 47, 60, 62])("앞서 어긋났던 곡 %i: 병합이 음을 나눠 다시 쳐도 장부와 결과가 맞는다", (seed) => {
    const s = crowded(seed);
    for (const melody of [new Set([guessMelody(s, MOBILE_PROFILE) ?? s.tracks[0]!.id]), new Set(["t01"])]) {
      const p = fitPlan(s, { ...MOBILE_PROFILE, charLimitPerScore: 70 }, { target: 4, cut: "inner", voices: { melody, near: true, way: "safe" } });
      expect(p.problem).toBeUndefined();
      expect(p.faults).toBeUndefined();
    }
  }, 30_000);

  it("혼자 연주할 트랙 수인데 한 악보로 모을 수 없는 곡도 멈추지 않고, 줄일 수 있는 데까지 줄인다", () => {
    const p = casePlan(planCase(550));
    expect(p.faults).toBeUndefined();
    expect(p.tracks).toBeGreaterThan(planCase(550).target);
  });

  it("덜 빼기에서 뺀 보강 선율은 하나만 되돌려도 관문이 받아들이지 않는다", () => {
    let seen = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = crowded(seed);
      for (const near of [false, true]) {
        const melody = new Set([guessMelody(s, MOBILE_PROFILE) ?? s.tracks[0]!.id]);
        const plan = planVoiceFix(s, MOBILE_PROFILE, { melody, near, way: "less" });
        const gate = new PlanGate(s, MOBILE_PROFILE, { melody });
        expect(gate.commit(plan.after, { kind: "voice" })).toBeUndefined();
        for (const n of plan.removed) {
          if (n.why !== "support") continue;
          seen++;
          const notes = s.tracks.find((t) => t.id === n.trackId)!.notes.filter((x) => n.noteIds.includes(x.id));
          const here = plan.after.tracks.find((t) => t.id === n.trackId)!.notes;
          const back = rewriteTracks(plan.after, MOBILE_PROFILE, [{ trackId: n.trackId, notes: [...here, ...notes].sort((a, b) => cmp(a.start, b.start)) }]);
          expect([seed, near, n.noteId, gate.check(back, { kind: "revive" }).fault?.rule]).toEqual([seed, near, n.noteId, "risk"]);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe("끝 확인은 어긋난 결과를 찾는다", () => {
  const base = song([track("m", "p1", "v15o5g4a4"), track("a", "p1", "v8o5d4e4"), track("b", "p2", "v8o5f4r8f8"), track("e", "p2", "", { mute: true })], [player("p1"), player("p2")]);
  const edit = (id: string, change: (notes: readonly Note[]) => readonly Note[], extra: Partial<Track> = {}): Song => ({
    ...base,
    tracks: base.tracks.map((t) => {
      if (t.id !== id) return t;
      const { mml: _mml, ...rest } = t;
      return { ...rest, ...extra, notes: [...change(t.notes)] };
    }),
  });
  const rules = (after: Song, edits: readonly PlanEdit[], more: Partial<PlanCheck> = {}): PlanRule[] => verifyPlan({ before: base, after, profile: MOBILE_PROFILE, edits: new Set(edits), ...more }).map((f) => f.rule);
  const first = (change: Partial<Note>) => (notes: readonly Note[]) => notes.map((n, k) => (k === 0 ? { ...n, ...change } : n));
  const a0 = base.tracks[1]!.notes[0]!;

  it("바르게 고친 결과에는 어긋남이 없다", () => {
    const after = edit("a", (notes) => notes.slice(1));
    expect(rules(after, ["voice"], { claims: { removed: [a0.id], cut: [] } })).toEqual([]);
  });

  it.each<readonly [string, PlanRule, Song, readonly PlanEdit[], Partial<PlanCheck>]>([
    ["볼륨을 바꿈", 1, edit("a", first({ vol: 3 })), ["voice"], {}],
    ["주선율 먼저 시작이 음을 뺌", 1, edit("a", (n) => n.slice(1)), ["shift"], {}],
    ["모르는 음이 생김", 2, edit("b", (n) => [...n, { ...n[0]!, id: "ghost", start: rat(1, 4), dur: rat(1, 8) }]), ["voice"], {}],
    ["id가 겹침", 2, edit("b", (n) => [...n, { ...n[0]!, start: rat(1, 4), dur: rat(1, 8) }]), ["fit"], {}],
    ["잠근 트랙을 고침", 3, edit("a", (n) => n.slice(1)), ["voice"], { locked: new Set(["a"]) }],
    ["범위 밖을 고침", 3, edit("a", (n) => n.slice(1)), ["voice"], { within: (_: string, at) => at.n > 0 }],
    ["높이를 바꿈", 4, edit("a", first({ pitch: a0.pitch + 12 })), ["voice"], {}],
    ["옥타브 옮기기가 다른 만큼 옮김", 4, edit("a", first({ pitch: a0.pitch + 7 })), ["octave"], {}],
    ["누락음 고치기가 시작을 옮김", 4, edit("b", (n) => n.map((x, k) => (k === 1 ? { ...x, start: rat(5, 16) } : x))), ["voice"], {}],
    ["정도 0인데 바뀜", 5, edit("a", (n) => n.slice(1)), [], {}],
    ["악보 끝이 짧아짐", 6, { ...base, tracks: base.tracks.map((t) => { const { mml: _mml, ...rest } = t; return t.playerId === "p2" ? t : { ...rest, notes: t.notes.slice(0, 1) }; }) }, ["voice"], {}],
    ["템포가 바뀜", 6, { ...base, tempo: [{ at: rat(0), bpm: 99 }] }, ["voice"], {}],
    ["트랙 수를 넘김", 9, edit("e", () => [{ ...a0, id: `${a0.id}&2`, start: rat(0) }]), ["fit"], { target: 3 }],
    ["소리가 다른 트랙으로 옮김", 10, { ...edit("e", () => [base.tracks[2]!.notes[0]!]), tracks: edit("e", () => [base.tracks[2]!.notes[0]!]).tracks.map((t) => (t.id === "b" ? { ...t, mml: undefined as never, notes: t.notes.slice(1) } : t)) }, ["fit"], {}],
    ["뺀 음을 적지 않음", 15, edit("a", (n) => n.slice(1)), ["voice"], { claims: { removed: [] } }],
    ["남은 음을 뺐다고 적음", 16, edit("a", (n) => n.slice(1)), ["voice"], { claims: { removed: [a0.id, base.tracks[0]!.notes[0]!.id] } }],
    ["줄인 끝을 적지 않음", 15, edit("a", first({ dur: rat(1, 8) })), ["voice"], { claims: { removed: [], cut: [] } }],
  ])("%s → %i번", (_name, rule, after, edits, more) => {
    expect(rules(after, edits, more)).toContain(rule);
  });

  it("한도를 넘은 트랙을 알리지 않으면 어긋난다", () => {
    const profile = { ...MOBILE_PROFILE, charLimitPerScore: 2 };
    const after = edit("a", (n) => n.slice(1));
    const check = { before: base, after, profile, edits: new Set<PlanEdit>(["fit"]) };
    expect(verifyPlan({ ...check, claims: { removed: [a0.id] } }).map((f) => f.rule)).toContain(8);
    expect(verifyPlan({ ...check, claims: { removed: [a0.id], blocked: new Set(base.tracks.map((t) => t.id)) } }).map((f) => f.rule)).not.toContain(8);
  });

  it("맞추기가 한 번도 받아들여지지 않은 계획도, 넘친다고 알린 트랙은 어긋남으로 세지 않는다", () => {
    // a의 끝을 줄여 쉼표가 늘었다
    const after = edit("a", first({ dur: rat(3, 16) }));
    const limit = Math.max(...[...measureTracks(base, MOBILE_PROFILE).values()].map((m) => m.chars));
    const check = { before: base, after, profile: { ...MOBILE_PROFILE, charLimitPerScore: limit }, edits: new Set<PlanEdit>(["voice"]) };
    expect(verifyPlan(check).map((f) => f.rule)).toEqual([8]);
    expect(verifyPlan({ ...check, claims: { removed: [], cut: [a0.id], blocked: new Set(["a"]) } })).toEqual([]);
  });

  it("주선율이나 다른 음이 새로 빠지면 어긋난다", () => {
    // 앞의 긴 음을 늘여 아홉 번째 소리가 되게 한다
    const nine = song(
      [track("m", "p1", "v15r4o5g4"), ...["d", "d+", "e", "f", "f+", "g+", "a"].map((p, k) => track(`c${k}`, "p1", `o5${p}2`)), track("x", "p1", "o5b16")],
      [player("p1")],
    );
    const long: Song = { ...nine, tracks: nine.tracks.map((t) => (t.id === "x" ? { ...t, mml: undefined as never, notes: t.notes.map((n) => ({ ...n, dur: rat(1, 2) })) } : t)) };
    const check = { before: nine, after: long, profile: MOBILE_PROFILE, edits: new Set<PlanEdit>(["revive"]) };
    expect(verifyPlan({ ...check, melody: new Set(["m"]) }).map((f) => f.rule)).toContain(11);
    expect(verifyPlan(check).map((f) => f.rule)).toContain(13);
    // 관문도 같은 까닭으로 받아들이지 않는다
    expect(new PlanGate(nine, MOBILE_PROFILE, { melody: new Set(["m"]) }).check(long, { kind: "revive" }).fault).toMatchObject({ rule: "risk", risk: "newly" });
  });
});

describe("계획의 성질", () => {
  it("같은 입력이면 결과가 같고, 적용한 뒤 되돌리면 곡이 완전히 같다", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const c = planCase(seed);
      const options = { melody: c.melody, support: c.support, near: c.near, way: c.way, locked: c.locked };
      const fix = () => planVoiceFix({ ...c.song }, c.profile, options);
      expect(fix().after.tracks).toEqual(fix().after.tracks);
      const plan = planVoiceFix(c.song, c.profile, options);
      const command = voiceFixCommand(plan, () => plan);
      expect(command.invert(c.song).apply(command.apply(c.song))).toEqual(c.song);
      const whole = casePlan(c);
      expect(casePlan(planCase(seed)).song.tracks.map((t) => t.notes)).toEqual(whole.song.tracks.map((t) => t.notes));
      const all = fitPlanSong(c.song, whole.song);
      expect(all.invert(c.song).apply(all.apply(c.song))).toEqual(c.song);
    }
  }, 30_000);

  it("고친 곡을 같은 기준으로 한 번 더 고쳐도 새로 빠지는 음이 없다", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const c = planCase(seed);
      const options = { melody: c.melody, support: c.support, near: c.near, way: c.way, locked: c.locked, ...(c.canonicalOf ? { canonicalOf: c.canonicalOf } : {}) };
      const again = planVoiceFix(planVoiceFix(c.song, c.profile, options).after, c.profile, options);
      expect([seed, again.faults]).toEqual([seed, undefined]);
      if (c.melody.size === 0) continue;
      const shifted = planVoiceShift(c.song, c.profile, { ...options, melody: c.melody });
      expect([seed, planVoiceShift(shifted.after, c.profile, { ...options, melody: c.melody }).faults]).toEqual([seed, undefined]);
    }
  }, 30_000);

  it("기준 묶음의 항목을 하나씩 바꾸면 열쇠가 달라지고, 차례만 다르면 같다", () => {
    const s = song([track("a", "p1", "o5c4"), track("b", "p2", "o5d4")], [player("p1"), player("p2", "lute")]);
    const choice = { near: false, way: "less", melody: new Set(["a", "b"]), target: 12, fixed: { x: { tracks: 2 } } };
    const basis: PlanBasis = { song: s, profile: MOBILE_PROFILE, locked: new Set(["a", "b"]), scope: { tracks: new Set(["a"]), spans: [[rat(0), rat(1)]] }, choice };
    const key = basisKey(basis);
    const changed: PlanBasis[] = [
      { ...basis, song: { ...s } },
      { ...basis, profile: { ...MOBILE_PROFILE } },
      { ...basis, canonicalOf: (x) => (x === "lute" ? "violin" : undefined) },
      { ...basis, locked: new Set(["a"]) },
      { ...basis, scope: undefined },
      { ...basis, scope: { ...basis.scope, tracks: new Set(["b"]) } },
      { ...basis, scope: { ...basis.scope, spans: [[rat(0), add(rat(1), rat(1))]] } },
      ...[{ near: true }, { way: "safe" }, { melody: new Set(["a"]) }, { target: 13 }, { fixed: { x: { tracks: 3 } } }].map((x) => ({ ...basis, choice: { ...choice, ...x } })),
    ];
    const keys = changed.map(basisKey);
    expect(new Set([key, ...keys]).size).toBe(changed.length + 1);
    expect(basisKey({ ...basis, locked: new Set(["b", "a"]), canonicalOf: (x) => x, choice: { fixed: { x: { tracks: 2, way: undefined } }, target: 12, melody: new Set(["b", "a"]), way: "less", near: false } })).toBe(key);
  });
});
