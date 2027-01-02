import { describe, expect, it } from "vitest";
import { applyMadeRestore, lengthFitCommand, lengthFitRecords } from "../src/index.js";
import { emptySong, fitSounds, heardOf, History, matchReceived, pedalMarks, planLengthFit, rat, restoreMade, cmp, type Note, type Song } from "@mmlce/core";

// 원곡에 길이 맞추기를 곡에 넣기 (실험실 lengthFit, 설계 8장): 한 번의 명령, 두 겹의 만든 기록

const n = (id: string, at: number, len: number, pitch: number): Note => ({ id, start: rat(at, 16), dur: rat(len, 16), pitch, vol: 10, tie: "none" });
function songOf(...tracks: Note[][]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
    tracks: tracks.map((notes, k) => ({ id: `t${k + 1}`, playerId: "p1", name: `t${k + 1}`, color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
  };
}
const lens = (s: Song) => Object.fromEntries(s.tracks.flatMap((t) => t.notes.map((x) => [x.id, (x.dur.n / x.dur.d) * 16])));

const song = songOf([n("a", 0, 1, 48), n("b", 4, 1, 55), n("c", 16, 4, 50)], []);
const sounds = fitSounds(song, [rat(0), rat(4)], new Set(["t1"]));
const S = 0.125;
const match = matchReceived(song, sounds, {
  sounds: [{ start: 0, pitch: 48, hand: 2 * S }, { start: 4 * S, pitch: 55, hand: 6 * S }, { start: 16 * S, pitch: 50, hand: 20 * S }],
  pedals: [{ down: S, up: 14 * S }],
});
const fit = planLengthFit(song, sounds, match, { canWrite: (r) => (r.n * 192) % r.d === 0 && cmp(r, rat(1, 64)) >= 0, shortest: rat(1, 64), join: true, move: true });
const command = (pedal: boolean, base?: (s: Song) => Song) => lengthFitCommand({ fit, pedal, keep: match, options: { kind: pedal ? "pedal" : "hand" }, picked: ["a", "b", "c"] }, "원곡에 길이 맞추기", base);

describe("원곡에 길이 맞추기 명령", () => {
  it("손 뗀 자리까지는 기록 하나, 받은 길이는 바뀌지 않은 음에도 남는다", () => {
    const h = new History(song);
    const next = h.run(command(false));
    expect(lens(next)).toEqual({ a: 2, b: 2, c: 4 });
    expect(next.made!.map((r) => r.tool)).toEqual(["lengthFit"]);
    expect(next.tracks[0]!.notes.map((x) => !!heardOf(x))).toEqual([true, true, true]);
    expect(next.tracks[0]!.notes.map((x) => x.made)).toEqual(["mk1", "mk1", undefined]);
    expect(h.undo()).toEqual(song);
  });

  it("페달 울림까지는 두 겹이고 실행 취소는 한 번이다. 페달만 되돌리면 손 길이가 남는다", () => {
    const h = new History(song);
    const next = h.run(command(true));
    expect(lens(next)).toEqual({ b: 10, c: 4, a: 14 });
    expect(next.tracks[1]!.notes.map((x) => x.id)).toEqual(["a"]);
    expect(next.made!.map((r) => r.tool)).toEqual(["lengthFit", "pedal"]);
    expect(pedalMarks(next)).toMatchObject([{ trackIds: ["t1", "t2"], spans: [{ down: rat(1, 16), up: rat(14, 16) }], edited: false }]);
    for (const r of next.made!) expect(lengthFitRecords(next, r.id)).toEqual(["mk1", "mk2"]);

    const pedalOff = restoreMade(next, ["mk2"]);
    if (!pedalOff.ok) throw new Error(pedalOff.reason);
    const hand = applyMadeRestore(next, pedalOff);
    expect(lens(hand)).toEqual({ a: 2, b: 2, c: 4 });
    expect(hand.tracks[1]!.notes).toEqual([]);
    expect(lengthFitRecords(hand, "mk1")).toEqual(["mk1"]);

    // 다시 고치기: 둘 다 되돌린 곡에서 시작하고, 되돌린 음에도 받은 길이가 있다
    const both = restoreMade(next, ["mk1", "mk2"]);
    if (!both.ok) throw new Error(both.reason);
    const base = applyMadeRestore(next, both);
    expect(lens(base)).toEqual(lens(song));
    expect(base.tracks[0]!.notes.every((x) => heardOf(x))).toBe(true);
    const again = h.run(command(false, (s) => applyMadeRestore(s, both)));
    expect(again.made!.map((r) => r.tool)).toEqual(["lengthFit"]);
    h.undo();
    expect(h.undo()).toEqual(song);
  });
});
