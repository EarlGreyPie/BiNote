import { emptySong, madeSymbols, MOBILE_PROFILE, planGate, planTrill, rat, recordMade, type Note, type Song } from "@mmlce/core";
import { timeScale } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { movesRange } from "../src/lib/record/takes";

/** 따로 만든 기능끼리 만나는 곳 (1.1.5 통합): 박자 두 배·반 × 기호로 묶어 보기, 박자 두 배·반 × 건반 녹음 묶음 */
const note = (id: string, at: number, pitch: number): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch, vol: 10, tie: "none" });
const base: Song = {
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  tempo: [{ at: rat(0), bpm: 100 }],
  players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
  tracks: [{ id: "t1", playerId: "p1", name: "", color: "", role: "free", mute: false, solo: false, notes: [0, 1, 2, 3].map((i) => note(`n${i}`, i, 60 + i)), spelling: {} }],
};
const canWrite = () => true;
type Changes = readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
const put = (s: Song, changes: Changes): Song => ({ ...s, tracks: s.tracks.map((t) => ({ ...t, notes: [...(changes.find((c) => c.trackId === t.id)?.notes ?? t.notes)] })) });

describe("1.1.5 기능끼리", () => {
  it.each(["double", "half"] as const)("박자 %s로 바꿔도 스타카토와 트릴 기호가 그대로 묶인다", (factor) => {
    let seq = 0;
    const [first, second] = [[base.tracks[0]!.notes[0]!], [base.tracks[0]!.notes[2]!]];
    const cut = planGate(base, first, { length: { kind: "ratio", percent: 50 }, scope: "all", canWrite }, MOBILE_PROFILE);
    const gated = recordMade(base, put(base, cut.changes), { tool: "gate", options: { choice: { mode: "ratio", percent: 50 } }, picked: ["n0"] });
    const shake = planTrill(gated, second, { kind: "trill", offset: 2, length: rat(1, 16), startOther: false, endOnMain: false, tie: false, canWrite }, MOBILE_PROFILE, () => `x${++seq}`);
    const s = recordMade(gated, put(gated, shake.changes), { tool: "trill", options: { choice: { kind: "trill", offset: 2, length: "16", tie: false } }, picked: ["n2"] });
    const want = [...madeSymbols(s).marks];
    expect(want).toHaveLength(2);
    const after = timeScale(factor, [[rat(0), undefined]]).apply(s);
    expect(after).not.toBe(s);
    expect([...madeSymbols(after).marks]).toEqual(want);
  });

  it("박자 두 배로 바꾸면 자리가 밀린 녹음 묶음은 더 쓰지 않는다", () => {
    const command = timeScale("double", [[rat(0), undefined]]);
    command.apply(base);
    expect(movesRange(command, { range: [rat(0), rat(1)], bars: [rat(0)] })).toBe(true);
  });
});
