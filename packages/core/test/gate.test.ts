import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, MOBILE_PROFILE, planGate, rat, type GateOptions, type Note, type Rat, type Song } from "../src/index.js";

/** 모바일 출력기처럼 l1~l64(점 하나까지)를 이어 붙여 정확히 쓸 수 있는지: 1/192 칸(셋잇단 포함)이면서 1/64·1/48 조합 */
function mobileCanWrite(r: Rat): boolean {
  if (r.n === 0) return true;
  // 1/64의 배수이거나 1/48의 배수(셋잇단), 또는 그 둘의 합(간단히: 1/192 칸이고 최소 1/64)
  const in192 = (r.n * 192) % r.d === 0;
  return in192 && cmp(r, rat(1, 64)) >= 0;
}

/** 8분음표 단위 */
const n = (id: string, at: number, len: number, pitch: number, vol = 10, extra: Partial<Note> = {}): Note => ({ id, start: rat(at, 8), dur: rat(len, 8), pitch, vol, tie: "none", ...extra });

function songOf(notes: Note[], more: Note[] = []): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "folk-guitar" } }],
    tracks: [
      { id: "t1", playerId: "p1", name: "t", color: "", role: "free", mute: false, solo: false, notes, spelling: {} },
      { id: "t2", playerId: "p1", name: "u", color: "", role: "free", mute: false, solo: false, notes: more, spelling: {} },
    ],
  };
}
const base: GateOptions = { length: { kind: "ratio", percent: 50 }, scope: "all", canWrite: mobileCanWrite };
const notesOf = (r: { changes: readonly { trackId: string; notes: readonly Note[] }[] }, id = "t1") => r.changes.find((c) => c.trackId === id)?.notes ?? [];
const len = (x: Note) => `${x.dur.n}/${x.dur.d}`;
const end = (x: Note) => add(x.start, x.dur);

describe("짧게 끊기", () => {
  it("비율: 시작은 그대로, 다음 음 시작도 그대로 (음 + 쉼표 = 원래 길이)", () => {
    const s = songOf([n("a", 0, 2, 60), n("b", 2, 2, 62)]);
    const r = planGate(s, s.tracks[0]!.notes, base, MOBILE_PROFILE);
    expect(r.made).toBe(2);
    const out = notesOf(r);
    expect(out.map(len)).toEqual(["1/8", "1/8"]);
    expect(out.map((x) => x.start)).toEqual([rat(0), rat(1, 4)]);
    expect(cmp(end(out[0]!), out[1]!.start)).toBeLessThan(0);
  });

  it("25·75%도 쓸 수 있는 길이로, 정한 길이(32분)도", () => {
    const s = songOf([n("a", 0, 2, 60)]);
    const pick = s.tracks[0]!.notes;
    expect(notesOf(planGate(s, pick, { ...base, length: { kind: "ratio", percent: 25 } }, MOBILE_PROFILE)).map(len)).toEqual(["1/16"]);
    expect(notesOf(planGate(s, pick, { ...base, length: { kind: "ratio", percent: 75 } }, MOBILE_PROFILE)).map(len)).toEqual(["3/16"]);
    expect(notesOf(planGate(s, pick, { ...base, length: { kind: "fixed", value: rat(1, 32) } }, MOBILE_PROFILE)).map(len)).toEqual(["1/32"]);
  });

  it("가장 짧은 음(l64)은 그대로, 정한 길이보다 이미 짧은 음도 그대로", () => {
    const s = songOf([{ ...n("a", 0, 1, 60), dur: rat(1, 64) }, n("b", 1, 1, 62)]);
    const r = planGate(s, s.tracks[0]!.notes, { ...base, length: { kind: "fixed", value: rat(1, 4) } }, MOBILE_PROFILE);
    expect(r.made).toBe(0);
    expect(r.skipped.short).toBe(2);
    // 비율로 줄여도 l64 밑으로는 가지 않는다
    const s2 = songOf([{ ...n("a", 0, 1, 60), dur: rat(1, 32) }]);
    expect(notesOf(planGate(s2, s2.tracks[0]!.notes, { ...base, length: { kind: "ratio", percent: 25 } }, MOBILE_PROFILE)).map(len)).toEqual(["1/64"]);
  });

  it("쓸 수 없는 길이는 만들지 않는다: 셋잇단 음은 셋잇단 칸으로", () => {
    // 4분 셋잇단(1/6)의 50% = 1/12
    const s = songOf([{ ...n("a", 0, 1, 60), dur: rat(1, 6) }, { ...n("b", 0, 1, 62), start: rat(1, 6), dur: rat(1, 6) }]);
    const out = notesOf(planGate(s, [s.tracks[0]!.notes[0]!], base, MOBILE_PROFILE));
    expect(len(out[0]!)).toBe("1/12");
    for (const x of out) expect(mobileCanWrite(x.dur)).toBe(true);
    expect(mobileCanWrite(rat(1, 12))).toBe(true);
  });

  it("PC 프로필처럼 틱 칸만 쓸 수 있으면 그 칸에 맞는 길이로 (1/24 칸이면 l4의 50%는 1/8이 아니라 칸 안에서 가까운 값)", () => {
    // 가상의 틱 칸: 온음표 = 24틱. 1/8 = 3틱이라 쓸 수 있고, 1/16 = 1.5틱이라 못 쓴다
    const tick = (r: Rat) => r.n === 0 || (r.n * 24) % r.d === 0;
    const s = songOf([n("a", 0, 2, 60), n("b", 2, 2, 62)]);
    const r = planGate(s, [s.tracks[0]!.notes[0]!], { ...base, length: { kind: "ratio", percent: 25 }, canWrite: tick }, MOBILE_PROFILE);
    const a = notesOf(r)[0]!;
    // 25% = 1/16은 칸 밖 → 가장 가까운 칸 길이 1/12 또는 1/24 가운데
    expect(tick(a.dur)).toBe(true);
    expect(tick(rat(1, 4))).toBe(true);
    expect(tick(rat(1, 16))).toBe(false);
  });

  it("& 같은 높이 사슬은 한 음으로 보고 사슬 전체에서 줄인다 (넘는 토막은 지우고 마지막은 &를 뗀다)", () => {
    const s = songOf([n("a", 0, 2, 60, 10, { tie: "next" }), n("a2", 2, 2, 60), n("c", 4, 2, 64)]);
    const r = planGate(s, [s.tracks[0]!.notes[1]!], { ...base, length: { kind: "ratio", percent: 25 } }, MOBILE_PROFILE);
    expect(r.made).toBe(1);
    const out = notesOf(r);
    // 사슬 2분음표(1/2)의 25% = 1/8: 첫 토막만 남는다
    expect(out.map((x) => x.id)).toEqual(["a", "c"]);
    expect(len(out[0]!)).toBe("1/8");
    expect(out[0]!.tie).toBe("none");
  });

  it("& 사슬 75%: 뒤 토막이 짧아지고 앞 토막은 &를 그대로", () => {
    const s = songOf([n("a", 0, 2, 60, 10, { tie: "next" }), n("a2", 2, 2, 60)]);
    const out = notesOf(planGate(s, [s.tracks[0]!.notes[0]!], { ...base, length: { kind: "ratio", percent: 75 } }, MOBILE_PROFILE));
    expect(out.map(len)).toEqual(["1/4", "1/8"]);
    expect(out.map((x) => x.tie)).toEqual(["next", "none"]);
  });

  it("슬라이드(다른 높이로 이음)는 마지막 높이 토막만 줄인다", () => {
    const s = songOf([n("a", 0, 2, 60, 10, { tie: "next" }), n("b", 2, 2, 62)]);
    const out = notesOf(planGate(s, [s.tracks[0]!.notes[0]!], base, MOBILE_PROFILE));
    expect(out.map(len)).toEqual(["1/4", "1/8"]);
    expect(out[0]!.tie).toBe("next");
  });

  it("프레이즈 끝만: 쉼표나 고른 범위 끝 바로 앞 음만", () => {
    // a b (쉼표) c d — 모두 고르면 b와 d만
    const s = songOf([n("a", 0, 1, 60), n("b", 1, 1, 62), n("c", 3, 1, 64), n("d", 4, 1, 65), n("e", 5, 1, 67)]);
    const picked = s.tracks[0]!.notes.filter((x) => x.id !== "e");
    const r = planGate(s, picked, { ...base, scope: "phraseEnd" }, MOBILE_PROFILE);
    // d는 바로 뒤 e가 이어지지만 e는 고르지 않았으므로 고른 범위의 끝
    expect(r.made).toBe(2);
    expect(r.skipped.inner).toBe(2);
    const changed = notesOf(r).filter((x) => cmp(x.dur, rat(1, 8)) < 0).map((x) => x.id);
    expect(changed).toEqual(["b", "d"]);
  });

  it("고스트처럼 작게: 주변 보통 음 기준 (고스트 노트와 같은 계산), 사슬 전체에 같은 v", () => {
    const s = songOf([n("a", 0, 1, 60, 12), n("b", 1, 2, 62, 12, { tie: "next" }), n("b2", 3, 1, 62, 12), n("c", 4, 1, 64, 12)]);
    const out = notesOf(planGate(s, [s.tracks[0]!.notes[1]!], { ...base, ghostSteps: 4 }, MOBILE_PROFILE));
    const b = out.find((x) => x.id === "b")!;
    expect(b.vol).toBe(8);
    expect(b.lab).toEqual({ kind: "ghost", vol: 12 });
    expect(out.find((x) => x.id === "a")!.vol).toBe(12);
  });

  it("잠근 트랙은 건너뛰고, 다른 트랙 음은 그대로", () => {
    const s = songOf([n("a", 0, 2, 60)], [n("x", 0, 2, 67)]);
    const r = planGate(s, [...s.tracks[0]!.notes, ...s.tracks[1]!.notes], { ...base, locked: new Set(["t1"]) }, MOBILE_PROFILE);
    expect(r.skipped.locked).toBe(1);
    expect(r.changes.map((c) => c.trackId)).toEqual(["t2"]);
  });

  it("뒤 쉼표를 쓸 수 없으면 다른 후보를 고르고, 아무것도 안 되면 건너뛴다", () => {
    // 64분 칸만 쓸 수 있는 가상 출력: 1/8 음 + 1/8 쉼표는 되지만 3/64 쉼표는 안 된다고 둔다
    const only = (r: Rat) => r.n === 0 || cmp(r, rat(1, 8)) === 0 || cmp(r, rat(1, 4)) === 0;
    const s = songOf([n("a", 0, 2, 60), n("b", 2, 2, 62)]);
    const r = planGate(s, [s.tracks[0]!.notes[0]!], { ...base, length: { kind: "ratio", percent: 25 }, canWrite: only }, MOBILE_PROFILE);
    expect(notesOf(r).map(len)).toEqual(["1/8", "1/4"]);
    const none = planGate(s, [s.tracks[0]!.notes[0]!], { ...base, canWrite: () => false }, MOBILE_PROFILE);
    expect(none).toMatchObject({ made: 0, skipped: { unwritable: 1 } });
  });

  it("고른 음이 없거나 바뀌는 것이 없으면 빈 결과", () => {
    const s = songOf([n("a", 0, 2, 60)]);
    expect(planGate(s, [], base, MOBILE_PROFILE)).toMatchObject({ made: 0, changes: [], ids: [] });
  });
});
