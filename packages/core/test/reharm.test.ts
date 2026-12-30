import { describe, expect, it } from "vitest";
import { chordName, isSilentPitch, moveHarmony, PC_PROFILE, rat, reharmCandidates, soundingRangeOf, startsIn, type AccompChord, type ModeKey, type Note, type ReharmInput, type TimeSigEvent } from "../src/index.js";

// 화음 바꾸기의 후보와 음 옮기기 (실험실 reharm, 설계_화음_바꾸기.md 5절, 6.2절)

const C: ModeKey = { tonic: 0, mode: "major" };
const sig = (beats: number, unit: number): TimeSigEvent[] => [{ at: rat(0), beats, unit }];
let k = 0;
const note = (at: number, len: number, pitch: number, more: Partial<Note> = {}): Note => ({ id: `n${++k}`, start: rat(at, 8), dur: rat(len, 8), pitch, vol: 10, tie: "none", ...more });
const ask = (chord: AccompChord, next: AccompChord | undefined, more: Partial<ReharmInput> = {}) =>
  reharmCandidates({ timeSig: sig(4, 4), start: rat(0), end: rat(1), chord, next, key: C, flat: false, melody: [], ...more });
const names = (list: ReturnType<typeof ask>) => list.map((c) => `${c.way} ${c.parts.map((p) => chordName(p.chord, p.flat)).join("|")}`);
const M7 = (root: number): AccompChord => ({ root, kind: "M7" });
const G7: AccompChord = { root: 7, kind: "7" };

describe("화음 바꾸기 후보", () => {
  it("여섯 종류가 종류 순서로 나온다", () => {
    expect(names(ask(M7(0), { root: 9, kind: "m7" }))).toEqual(["diatonic Em7", "diatonic Am7", "secondary E7"]);
    expect(names(ask(G7, M7(0)))).toEqual(["diatonic Em7", "twoFive Dm7|G7", "tritone D♭7"]);
    expect(names(ask(M7(5), G7))).toEqual(["diatonic Dm7", "diatonic Am7", "secondary D7", "passing FM7|F#dim7", "borrowed Fm6", "borrowed B♭7"]);
    expect(names(ask({ root: 2, kind: "m7" }, G7))).toContain("borrowed Dm7♭5");
  });

  it("7화음과 m7♭5로는 같은 조 안에서 바꾸지 않는다", () => {
    for (const root of [0, 2, 4, 5, 9]) expect(names(ask(root === 0 || root === 5 ? M7(root) : { root, kind: "m7" }, undefined)).filter((n) => n.startsWith("diatonic") && /G7|♭5/.test(n))).toEqual([]);
  });

  it("다음 화음이 단조 쪽이면 앞에 넣는 ii가 m7♭5", () => {
    expect(names(ask({ root: 9, kind: "7" }, { root: 2, kind: "m7" }))).toContain("twoFive Em7♭5|A7");
    // 다음 근음이 5도 아래가 아니면 트라이톤 대리가 없다
    expect(names(ask(G7, { root: 9, kind: "m7" })).some((n) => n.startsWith("tritone"))).toBe(false);
  });

  it("3화음이면 후보도 3화음 (도미넌트와 디미니시만 7화음)", () => {
    expect(names(ask({ root: 0, kind: "major" }, { root: 5, kind: "major" }))).toEqual(["diatonic Em", "diatonic Am", "secondary C7"]);
    expect(names(ask({ root: 5, kind: "major" }, { root: 7, kind: "major" }))).toEqual(["diatonic Dm", "diatonic Am", "secondary D7", "passing F|F#dim7", "borrowed Fm", "borrowed B♭"]);
  });

  it("단조는 자연 단음계와 V7을 조 안으로 본다", () => {
    const key: ModeKey = { tonic: 9, mode: "minor" };
    expect(names(ask({ root: 9, kind: "m7" }, { root: 4, kind: "7" }, { key }))).toEqual(["diatonic CM7", "diatonic FM7", "secondary B7"]);
    expect(names(ask({ root: 4, kind: "7" }, { root: 9, kind: "m7" }, { key }))).toContain("twoFive Bm7♭5|E7");
  });

  it("반으로 나누는 후보는 반 마디를 받는 박자의 온마디 칸에서만", () => {
    const split = (timeSig: TimeSigEvent[], end = rat(timeSig[0]!.beats, timeSig[0]!.unit), start = rat(0)) => ask(G7, M7(0), { timeSig, start, end }).some((c) => c.parts.length === 2);
    expect([sig(4, 4), sig(2, 2), sig(6, 8), sig(12, 8)].map((s) => split(s))).toEqual([true, true, true, true]);
    expect([sig(3, 4), sig(2, 4), sig(9, 8), sig(5, 4)].map((s) => split(s))).toEqual([false, false, false, false]);
    expect(split(sig(4, 4), rat(1, 2))).toBe(false);
    const parts = ask(G7, M7(0)).find((c) => c.way === "twoFive")!.parts;
    expect(parts.map((p) => [p.start, p.end])).toEqual([[rat(0), rat(1, 2)], [rat(1, 2), rat(1)]]);
  });

  it("G7을 D♭7으로: 멜로디 G는 색이 강함(♯11), C는 부딪힘. 박 사이의 짧은 음은 보지 않는다", () => {
    const tritone = (melody: Note[]) => ask(G7, M7(0), { melody }).find((c) => c.way === "tritone")!;
    expect(tritone([note(0, 4, 79)])).toMatchObject({ fit: "strong", colors: [{ pitch: 79, step: 6 }] });
    expect(tritone([note(0, 4, 72)])).toMatchObject({ fit: "clash", colors: [{ step: 11 }] });
    expect(tritone([note(0, 1, 77), note(1, 1, 72)]).fit).toBe("good");
    expect(tritone([note(0, 1, 77), note(1, 2, 72)]).fit).toBe("clash");
  });

  it("같은 입력이면 같은 순서이고, 잘 맞는 것부터 나온다", () => {
    const melody = [note(0, 4, 81), note(4, 4, 79)];
    const list = ask(G7, M7(0), { melody });
    expect(ask(G7, M7(0), { melody })).toEqual(list);
    const order = ["good", "fair", "strong", "clash"];
    const at = list.map((c) => order.indexOf(c.fit));
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
});

describe("이미 있는 반주의 음 옮기기", () => {
  const range = { low: 28, high: 100 };
  const whole = (chord: AccompChord) => [{ start: rat(0), end: rat(1), chord, flat: true }];
  const move = (notes: Note[], from: AccompChord, to: AccompChord, melody: Note[] = []) => moveHarmony({ tracks: [{ id: "a", notes, range }], parts: whole(to), from, melody });
  const pitches = (r: ReturnType<typeof move>, notes: Note[]) => (r.changes[0]?.notes ?? notes).map((n) => n.pitch);

  it("베이스는 새 근음, 나머지는 가까운 화음 음. 이미 새 화음 음이면 그대로", () => {
    const notes = [note(0, 2, 43), note(2, 2, 59), note(4, 2, 65), note(6, 2, 59)];
    const r = move(notes, G7, { root: 1, kind: "7" });
    // D♭7: G2 → D♭, B와 F는 D♭7의 7음과 3음이라 그대로
    expect(pitches(r, notes)).toEqual([37, 59, 65, 59]);
    expect(r).toMatchObject({ total: 4, moved: 1, carried: 0, stuck: 0, bass: true });
  });

  it("리듬, 길이, 볼륨은 그대로이고 옮긴 음의 타브 줄만 지운다", () => {
    const notes = [note(0, 3, 43, { vol: 11, tabString: 6 }), note(3, 5, 59, { vol: 7, tabString: 3 }), note(3, 5, 65, { tabString: 2 })];
    const out = move(notes, G7, { root: 1, kind: "7" }).changes[0]!.notes;
    expect(out.map(({ start, dur, vol }) => ({ start, dur, vol }))).toEqual(notes.map(({ start, dur, vol }) => ({ start, dur, vol })));
    expect(out.map((n) => n.tabString)).toEqual([undefined, 3, 2]);
  });

  it("앞 칸에서 이어져 울리는 음은 옮기지 않고 센다", () => {
    const held = { ...note(0, 4, 62), start: rat(-1, 4), dur: rat(1, 2) };
    const r = move([held, note(2, 2, 43)], G7, { root: 1, kind: "7" });
    expect(r.carried).toBe(1);
    expect(r.changes[0]!.notes[0]!.pitch).toBe(62);
  });

  it("붙임줄로 이은 음은 함께 옮기고, 3음이 없으면 하나를 3음으로", () => {
    const tied = [note(0, 4, 43), note(4, 2, 62, { tie: "next" }), note(6, 2, 62)];
    const out = move(tied, G7, { root: 0, kind: "major" }).changes[0]!.notes;
    expect(out[1]!.pitch).toBe(out[2]!.pitch);
    expect(out.some((n) => n.pitch % 12 === 4)).toBe(true);
  });

  it("멜로디보다 낮게, 음역 안에, 같은 때 같은 높이로 겹치지 않게", () => {
    const melody = [note(0, 8, 65)];
    const a = [note(0, 8, 48)];
    const b = [note(0, 8, 60)];
    const c = [note(0, 8, 64)];
    const r = moveHarmony({ tracks: [a, b, c].map((notes, i) => ({ id: `t${i}`, notes, range })), parts: whole({ root: 5, kind: "major" }), from: { root: 0, kind: "major" }, melody });
    const all = [a, b, c].map((notes, i) => (r.changes.find((x) => x.trackId === `t${i}`)?.notes ?? notes)[0]!.pitch);
    expect(new Set(all).size).toBe(3);
    expect(Math.max(...all)).toBeLessThan(65);
    expect(all.map((p) => p % 12).every((p) => [5, 9, 0].includes(p))).toBe(true);
    const narrow = moveHarmony({ tracks: [{ id: "a", notes: [note(0, 8, 43)], range: { low: 40, high: 100 } }], parts: whole({ root: 1, kind: "7" }), from: G7, melody: [] });
    expect(narrow.changes[0]!.notes[0]!.pitch).toBe(49);
  });

  it("옮길 자리가 없는 음의 높이로 다른 음을 보내지 않는다", () => {
    const [E, Gsm]: AccompChord[] = [{ root: 4, kind: "major" }, { root: 8, kind: "minor" }];
    const run = (notes: Note[], melody: Note[]) => moveHarmony({ tracks: [{ id: "a", notes, range: { low: 28, high: 100 } }], parts: whole(Gsm!), from: E!, melody });
    // G#1은 멜로디 B1과 음역 사이에 갇혀 있다. 베이스 E1을 G#1로 보내면 두 음이 한 음이 된다
    const pair = [note(0, 8, 28), note(0, 8, 32)];
    const r = run(pair, [note(0, 8, 35)]);
    expect(pitches(r, pair)).toEqual([28, 32]);
    expect(r).toMatchObject({ moved: 0, stuck: 2 });
    // 같은 때 울리지 않으면 전처럼 옮긴다
    const apart = [note(0, 4, 28), note(4, 4, 32)];
    expect(pitches(run(apart, [note(0, 8, 35)]), apart)[0]).toBe(32);
  });

  it("무작위 반주에서도 떨어져 있던 두 음이 한 높이로 겹치지 않는다", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const kinds = ["major", "minor", "7", "M7", "m7", "dim"] as const;
    let stuck = 0;
    for (let round = 0; round < 3000; round++) {
      const low = 28 + rnd(6);
      const notes = [...new Set(Array.from({ length: 2 + rnd(4) }, () => low + rnd(16)))].map((p) => note(rnd(3), 2 + rnd(5), p));
      const melody = [note(0, 8, low + 6 + rnd(14))];
      const r = moveHarmony({ tracks: [{ id: "a", notes, range: { low, high: low + 20 } }], parts: whole({ root: rnd(12), kind: kinds[rnd(6)]! }), from: { root: notes[0]!.pitch % 12, kind: "major" }, melody });
      stuck += r.stuck;
      const out = r.changes[0]?.notes ?? notes;
      const span = (n: Note) => [(n.start.n * 8) / n.start.d, ((n.start.n * 8) / n.start.d) + (n.dur.n * 8) / n.dur.d] as const;
      out.forEach((a, i) => out.slice(i + 1).forEach((b) => {
        const [[s, e], [t, f]] = [span(a), span(b)];
        if (a.pitch === b.pitch && s < f && t < e) throw new Error(`${round}: ${notes.map((n) => n.pitch)} → ${out.map((n) => n.pitch)}`);
      }));
    }
    expect(stuck).toBeGreaterThan(0);
  });

  it("뒤 절반에 새로 시작하는 음이 있는지 본다 (한 마디 내내 누르면 없다)", () => {
    expect(startsIn([{ notes: [note(0, 8, 48)] }], rat(1, 2), rat(1))).toBe(false);
    expect(startsIn([{ notes: [note(0, 4, 48, { tie: "next" }), note(4, 4, 48)] }], rat(1, 2), rat(1))).toBe(false);
    expect(startsIn([{ notes: [note(0, 4, 48), note(4, 4, 48)] }], rat(1, 2), rat(1))).toBe(true);
  });

  it("소리가 나지 않는 높이로는 옮기지 않는다 (PC 베이스)", () => {
    const gaps = soundingRangeOf(PC_PROFILE, "bass-guitar");
    const notes = [note(0, 8, 43), note(0, 8, 55), note(0, 8, 62)];
    const to: AccompChord = { root: 5, kind: "major" };
    const silent = (r: { readonly low: number; readonly high: number }) =>
      moveHarmony({ tracks: [{ id: "a", notes, range: r }], parts: whole(to), from: G7, melody: [] }).changes.flatMap((c) => c.notes).filter((n) => isSilentPitch(n.pitch, gaps));
    expect(silent({ low: gaps.low, high: gaps.high }).length).toBeGreaterThan(0);
    expect(silent(gaps)).toEqual([]);
  });
});
