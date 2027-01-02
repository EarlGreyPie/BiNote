import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  accompTracks,
  add,
  CHORD_KIND_IDS,
  CHORD_KINDS,
  chordName,
  cmp,
  getProfile,
  planAccomp,
  rat,
  rhythmMeter,
  rhythmOf,
  RHYTHMS,
  SWING_RATIOS,
  toFloat,
  writable,
  type AccompChord,
  type AccompOptions,
  type AccompPattern,
  type CellChoice,
  type Meter,
  type Note,
} from "../src/index.js";
import { goldenCases, mergedText } from "./accompGoldenCases.js";

let serial = 0;
const newId = () => `a${serial++}`;

describe("기본 묶음", () => {
  it("다섯 모양은 1.1.5와 같은 음을 낸다 (트랙에 접는 방법만 다르다)", () => {
    const golden = JSON.parse(readFileSync(new URL("./fixtures/accomp-1.1.5.json", import.meta.url), "utf8")) as Record<string, string>;
    for (const { name, options } of goldenCases()) {
      const plan = planAccomp(options, newId);
      expect(plan.ok ? mergedText(plan.tracks) : plan.reason, name).toBe(golden[name]);
    }
  });
});

const C_MAJOR = { tonic: 0, mode: "major" as const };
const ch = (root: number, kind: AccompChord["kind"], tensions?: AccompChord["tensions"]): AccompChord => ({ root, kind, ...(tensions ? { tensions } : {}) });
/** 화음마다 한 마디. 멜로디를 주지 않으면 아주 높은 음 하나 */
function plan(chords: readonly CellChoice[], pattern: AccompPattern, extra: Partial<AccompOptions> & { sig?: readonly [number, number]; pinned?: boolean } = {}) {
  const [beats, unit] = extra.sig ?? [4, 4];
  const bar = (i: number) => rat(i * beats, unit);
  const cells = chords.map((choice, i) => ({ cell: { start: bar(i), end: bar(i + 1), bar: i + 1, pickup: false }, choice, key: C_MAJOR, pinned: extra.pinned }));
  const melody: Note[] = [{ id: "m", start: rat(0), dur: bar(chords.length), pitch: 88, vol: 12, tie: "none" }];
  const result = planAccomp({ timeSig: [{ at: rat(0), beats, unit }], cells, melody, pattern, tie: false, range: { low: 24, high: 100 }, vol: 9, bassVol: 10, maxTracks: 6, ...extra }, newId);
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const names = (pitches: readonly number[]) => pitches.map((p) => NAMES[p % 12]).join(" ");
const at = (n: Note) => toFloat(n.start);
const TWO_FIVE_ONE = [ch(2, "m7"), ch(7, "7"), ch(0, "M7"), ch(0, "M7")];

describe("근음 뺀 보이싱", () => {
  it("혼자(두 음): Dm7 = F C, G7 = F B, CM7 = E B", () => {
    const p = plan(TWO_FIVE_ONE, "charleston", { count: 2, tension: "auto" });
    expect(p.cells.map((c) => names(c.tones))).toEqual(["F C", "F B", "E B", "E B"]);
    // 두 음이면 텐션이 들어갈 자리가 없어 이름에도 적지 않는다
    expect(p.cells.map((c) => chordName(c.chord!))).toEqual(["Dm7", "G7", "CM7", "CM7"]);
    expect(p.tracks).toHaveLength(2);
  });

  it("둘이(세 음): Dm9 = F C E, G13 = F B E, CM9 = E B D", () => {
    const p = plan(TWO_FIVE_ONE, "charleston", { count: 3, tension: "auto" });
    expect(p.cells.map((c) => names(c.tones))).toEqual(["F C E", "F B E", "E B D", "E B D"]);
    expect(p.cells.map((c) => chordName(c.chord!))).toEqual(["Dm9", "G13", "CM9", "CM9"]);
    expect(p.tracks).toHaveLength(3);
  });

  it("화음 음은 o3d에서 o4a 사이, 3화음은 3음을 늘 남긴다", () => {
    for (let root = 0; root < 12; root++)
      for (const kind of CHORD_KIND_IDS)
        for (const count of [2, 3, 4]) {
          const p = plan([ch(root, kind), ch((root + 5) % 12, kind)], "eightBeat", { count });
          for (const [i, c] of p.cells.entries()) {
            const name = `${root} ${kind} ${count}`;
            expect(c.tones.length, name).toBeGreaterThan(1);
            expect(Math.min(...c.tones), name).toBeGreaterThanOrEqual(50);
            expect(Math.max(...c.tones), name).toBeLessThanOrEqual(69);
            const third = (root + i * 5 + CHORD_KINDS[kind][1]!) % 12;
            expect(c.tones.map((t) => t % 12), name).toContain(third);
          }
        }
  });

  it("멜로디가 낮으면 음 수를 줄이고 센다. 칸은 비지 않는다", () => {
    const melody: Note[] = [{ id: "m", start: rat(0), dur: rat(1), pitch: 59, vol: 12, tie: "none" }];
    const p = plan([ch(2, "m7", ["9"])], "charleston", { count: 3, melody });
    expect(p.adjusted.thinned).toBe(1);
    expect(p.cells[0]!.tones.length).toBeGreaterThan(0);
    expect(Math.max(...p.cells[0]!.tones)).toBeLessThan(59);
  });

  it("음역이 높은 악기는 창을 옥타브째 올린다", () => {
    const melody: Note[] = [{ id: "m", start: rat(0), dur: rat(1), pitch: 108, vol: 12, tie: "none" }];
    const p = plan([ch(2, "m7")], "eightBeat", { count: 2, melody, range: { low: 60, high: 108 } });
    expect(p.skipped.low).toBe(0);
    expect(p.cells[0]!.bass!).toBeLessThan(p.cells[0]!.tones[0]!);
  });
});

describe("접어 넣기", () => {
  it("모든 리듬·음 수에서 한 트랙은 한 번에 한 음이고, 쓰는 트랙 수가 표와 같다", () => {
    for (const row of RHYTHMS)
      for (const count of [2, 3, 4]) {
        const sig = row.meters?.[0] ?? ([4, 4] as const);
        const p = plan([ch(2, "m7", ["9"]), ch(7, "7"), ch(0, "major"), ch(9, "minor")], row.id, { count, sig });
        expect(p.tracks, row.id).toHaveLength(accompTracks(row.id, count));
        for (const list of p.tracks) {
          expect(list.length, row.id).toBeGreaterThan(0);
          for (let i = 1; i < list.length; i++) expect(cmp(list[i]!.start, add(list[i - 1]!.start, list[i - 1]!.dur)), `${row.id} ${count}`).toBeGreaterThanOrEqual(0);
        }
      }
  });

  it("베이스와 같은 때면 가장 덜 중요한 음을 빼고, 3음과 7음은 남긴다", () => {
    const p = plan([ch(2, "m7", ["9"])], "bossa", { count: 3 });
    const first = p.tracks.flat().filter((n) => n.start.n === 0).map((n) => n.pitch).sort((a, b) => a - b);
    expect(names(first)).toBe("D F C");
    expect(p.adjusted.together).toBe(1);
  });

  it("울리던 베이스는 화음 자리에서 끊긴다", () => {
    const p = plan([ch(2, "m7")], "charlestonFlip", { count: 2 });
    const bass = p.tracks[0]!;
    expect(bass[0]!.dur).toEqual(rat(1, 6));
    expect(bass[1]!.start).toEqual(rat(1, 6));
    expect(bass[1]!.dur).toEqual(rat(1, 12));
  });
});

describe("워킹 베이스", () => {
  const line = (chords: readonly CellChoice[]) => plan(chords, "walking").tracks[0]!;
  it("Dm7 G7 CM7 CM7 = D F A G♯ / G F D C♯ / C E G B / C G E G, 두 번 만들어도 같다", () => {
    const notes = line(TWO_FIVE_ONE);
    expect(names(notes.map((n) => n.pitch))).toBe("D F A G# G F D C# C E G B C G E G");
    expect(line(TWO_FIVE_ONE).map((n) => n.pitch)).toEqual(notes.map((n) => n.pitch));
    for (const n of notes) expect(n.dur).toEqual(rat(1, 4));
  });
  it("앞 음에서 한 옥타브 넘게 뛰지 않는다", () => {
    const notes = line(Array.from({ length: 24 }, (_, i) => ch((i * 5) % 12, i % 3 === 0 ? "major" : "m7")));
    for (let i = 1; i < notes.length; i++) expect(Math.abs(notes[i]!.pitch - notes[i - 1]!.pitch)).toBeLessThanOrEqual(12);
  });
});

describe("다음 화음 당겨 치기", () => {
  it("마디 첫 화음을 앞 마디 끝 8분에서 미리 친다. 첫 마디는 그대로", () => {
    const p = plan([ch(2, "m7"), ch(7, "7")], "charleston", { count: 2, push: true });
    const harmony = p.tracks[1]!.map(at);
    expect(harmony[0]).toBe(0);
    expect(harmony).toContain(toFloat(rat(11, 12)));
    expect(harmony).not.toContain(1);
    // 쉼 뒤에서는 옮기지 않는다
    const q = plan([null, ch(7, "7")], "charleston", { count: 2, push: true });
    expect(q.tracks[1]!.map(at)[0]).toBe(1);
  });
});

describe("멜로디와 부딪히는 음 피하기", () => {
  const held = (pitch: number): Note[] => [{ id: "m", start: rat(0), dur: rat(1), pitch, vol: 12, tie: "none" }];
  it("CM7에서 도를 길게 끌면 C6으로, G7에서 도를 길게 끌면 G7sus4로", () => {
    const c = plan([ch(0, "M7")], "swingBeats", { count: 3, melody: held(72), avoidClash: true }).cells[0]!;
    expect(chordName(c.chord!)).toBe("C6");
    expect(chordName(c.from!)).toBe("CM7");
    expect(c.clash).toMatchObject({ melody: 72, pc: 11, role: "seventh", fix: "chord" });
    const g = plan([ch(7, "7")], "eightBeat", { count: 3, melody: held(72), avoidClash: true }).cells[0]!;
    expect(chordName(g.chord!)).toBe("G7sus4");
  });
  it("텐션이 부딪히면 텐션만 뺀다", () => {
    const c = plan([ch(2, "m7", ["9"])], "eightBeat", { count: 3, melody: held(77), avoidClash: true }).cells[0]!;
    expect(chordName(c.chord!)).toBe("Dm7");
    expect(c.clash?.tension).toBe("9");
  });
  it("고정한 칸은 바꾸지 않고 알리기만 한다. 끄면 아무것도 하지 않는다", () => {
    const c = plan([ch(0, "M7")], "eightBeat", { count: 3, melody: held(72), avoidClash: true, pinned: true }).cells[0]!;
    expect(chordName(c.chord!)).toBe("CM7");
    expect(c.clash?.fix).toBe("none");
    expect(plan([ch(0, "M7")], "eightBeat", { count: 3, melody: held(72) }).cells[0]!.clash).toBeUndefined();
  });
  it("박 뒤의 짧은 음은 보지 않는다", () => {
    const melody: Note[] = [{ id: "m", start: rat(3, 16), dur: rat(1, 8), pitch: 72, vol: 12, tie: "none" }];
    expect(plan([ch(0, "M7")], "hold", { count: 3, melody, avoidClash: true }).cells[0]!.clash).toBeUndefined();
  });

  it("근음과 5음이 모두 부딪혀 빠져도 3음만으로 만든다", () => {
    const two = [61, 68].map((pitch, i): Note => ({ id: `m${i}`, start: rat(i, 2), dur: rat(1, 2), pitch, vol: 12, tie: "none" }));
    const c = plan([ch(0, "major")], "eightBeat", { count: 2, melody: two, avoidClash: true }).cells[0]!;
    expect(names(c.tones)).toBe("E");
  });

  it("어떤 화음, 리듬, 음 수에서도 피하기가 멈추지 않고 계획을 돌려준다", () => {
    const meters: Meter[] = [[4, 4], [3, 4], [2, 4], [12, 8], [9, 8]];
    for (const row of RHYTHMS) {
      const sig = meters.find(([beats, unit]) => rhythmMeter(row, { beats, unit }))!;
      for (const kind of CHORD_KIND_IDS)
        for (const count of [2, 3, 4])
          for (let low = 60; low < 72; low++) {
            const m = [low, low + 3, low + 7, low + 8].map((pitch, i): Note => ({ id: `m${i}`, start: rat(i, 4), dur: rat(1, 4), pitch, vol: 12, tie: "none" }));
            expect(() => plan([ch(0, kind)], row.id, { count, melody: m, avoidClash: true, sig }), `${row.id} ${kind} ${count} ${low}`).not.toThrow();
          }
    }
  });
});

describe("박자와 길이", () => {
  it("리듬마다 표에 있는 박자에서만 쓴다", () => {
    const meters: Meter[] = [[2, 4], [3, 4], [4, 4], [2, 2], [6, 8], [9, 8], [12, 8], [5, 4], [7, 8]];
    const open = (id: AccompPattern) => meters.filter(([beats, unit]) => rhythmMeter(rhythmOf(id), { beats, unit })).map((m) => m.join("/")).join(" ");
    expect(open("hold")).toBe("2/4 3/4 4/4 2/2 6/8 9/8 12/8 5/4 7/8");
    expect(open("broken")).toBe("2/4 3/4 4/4 2/2 6/8 9/8 12/8");
    expect(open("charleston")).toBe("4/4");
    expect(open("march")).toBe("2/4");
    expect(open("jazzWaltz")).toBe("3/4");
    expect(open("gutgeori")).toBe("12/8");
    expect(open("semachi")).toBe("9/8");
    expect(open("ondo")).toBe("4/4 2/2");
  });

  it("맞지 않는 박자면 그 박자를 알려 준다", () => {
    const cells = [{ cell: { start: rat(0), end: rat(3, 4), bar: 1, pickup: false }, choice: ch(0, "major") }];
    const r = planAccomp({ timeSig: [{ at: rat(0), beats: 3, unit: 4 }], cells, melody: [], pattern: "bossa", tie: false, range: { low: 24, high: 100 }, vol: 9, bassVol: 10, maxTracks: 6 }, newId);
    expect(r).toEqual({ ok: false, reason: "meter", need: 3, meter: [3, 4] });
  });

  it("12/8·9/8·2/2에서도 박마다 치기, 펼쳐 치기, 베이스 + 화음이 박에 맞는다", () => {
    const starts = (pattern: AccompPattern, sig: readonly [number, number]) => [...new Set(plan([ch(0, "major")], pattern, { sig, count: 2 }).tracks.flat().map((n) => `${n.start.n}/${n.start.d}`))].length;
    expect(starts("beat", [12, 8])).toBe(4);
    expect(starts("beat", [9, 8])).toBe(3);
    expect(starts("beat", [2, 2])).toBe(2);
    expect(starts("broken", [12, 8])).toBe(12);
    expect(starts("broken", [9, 8])).toBe(9);
    expect(starts("broken", [2, 2])).toBe(4);
    for (const sig of [[12, 8], [9, 8], [2, 2]] as const) expect(plan([ch(0, "major")], "bassChord", { sig }).folded).toBe(true);
  });

  it("모든 리듬과 스윙 비율의 길이를 게임 글로 쓸 수 있다", () => {
    const lengths = new Set<string>();
    for (const row of RHYTHMS)
      for (const swing of SWING_RATIOS)
        for (const n of plan([ch(2, "m7"), ch(7, "7")], row.id, { count: 3, swing, sig: row.meters?.[0] ?? [4, 4] }).tracks.flat()) lengths.add(`${n.dur.n}/${n.dur.d}`);
    const { length } = getProfile("mobile");
    for (const text of lengths) {
      const [n, d] = text.split("/").map(Number) as [number, number];
      expect(writable(rat(n, d), length), text).toBe(true);
    }
  });

  it("16분 스윙: 16분 쌍만 비율대로 나뉘고 8분 자리는 그대로다", () => {
    const starts = (swing: (typeof SWING_RATIOS)[number]) => [...new Set(plan([ch(2, "m7")], "swing16", { count: 2, swing }).tracks.flat().map((n) => `${n.start.n}/${n.start.d}`))].sort();
    expect(starts("2:1")).toEqual(["0/1", "1/2", "1/4", "11/24", "23/24", "3/4"]);
    expect(starts("3:1")).toEqual(["0/1", "1/2", "1/4", "15/32", "3/4", "31/32"]);
    expect(starts("3:2")).toEqual(["0/1", "1/2", "1/4", "19/20", "3/4", "9/20"]);
  });

  it("16분 스윙: 어느 비율, 음 수에서도 한 트랙의 음이 겹치지 않는다", () => {
    for (const swing of SWING_RATIOS)
      for (const count of [2, 3, 4] as const)
        for (const track of plan(TWO_FIVE_ONE, "swing16", { count, swing }).tracks)
          track.forEach((n, i) => i > 0 && expect(cmp(add(track[i - 1]!.start, track[i - 1]!.dur), n.start), `${swing} ${count}`).toBeLessThanOrEqual(0));
  });

  it("16분 스윙은 PC에서 2:1과 3:1이면 모두 쓸 수 있고, 3:2는 다른 스윙 리듬처럼 쓸 수 없는 길이가 있다", () => {
    const { length } = getProfile("pc");
    const lost = (id: AccompPattern, swing: (typeof SWING_RATIOS)[number]) => plan(TWO_FIVE_ONE, id, { count: 3, swing }).tracks.flat().filter((n) => !writable(n.dur, length)).length;
    expect([lost("swing16", "2:1"), lost("swing16", "3:1")]).toEqual([0, 0]);
    expect(lost("swing16", "3:2")).toBeGreaterThan(0);
    expect(lost("charleston", "3:2")).toBeGreaterThan(0);
  });

  it("반 마디 칸에서는 자리가 든 칸의 화음을 쓰고, 넘어가는 근음은 새로 친다", () => {
    const half = (i: number) => ({ start: rat(i, 2), end: rat(i + 1, 2), bar: 1, pickup: false });
    const cells = [{ cell: half(0), choice: ch(0, "major") }, { cell: half(1), choice: ch(5, "major") }];
    const r = planAccomp({ timeSig: [{ at: rat(0), beats: 4, unit: 4 }], cells, melody: [], pattern: "ballad", tie: false, range: { low: 24, high: 100 }, vol: 9, bassVol: 10, maxTracks: 6 }, newId);
    if (!r.ok) throw new Error(r.reason);
    expect(names(r.tracks[0]!.map((n) => n.pitch))).toBe("C F C");
    expect(r.tracks[0]!.map(at)).toEqual([0, 0.5, 0.75]);
  });
});
