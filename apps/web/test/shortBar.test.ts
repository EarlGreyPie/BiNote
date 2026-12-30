import { barBounds, cmp, emptySong, firstBarNumber, pedalSpansOf, rat, staffBars, ZERO, type Note, type Rat, type TimeSigEvent } from "@mmlce/core";
import { barStarts, sourceBars } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { nextBarStart } from "../src/lib/editNav";
import { barStarts as loudnessBarStarts } from "../src/lib/loudnessCompare";
import { barsIn } from "../src/lib/record/takes";
import { clearRange, replaceRange } from "../src/lib/recordPlan";
import { barStart, nearestBar, nearestBeat, pairBarTempo, tapMarks, tapTempos } from "../src/lib/tempoSync";

/**
 * 박자가 마디 중간에 바뀌어 짧아진 마디. 마디 끝을 "마디 시작 + 박자표 길이"로 따로 세면 다음 마디까지 넘어간다.
 * 마디 끝은 core의 meterMap(barBounds와 같은 규칙) 하나로만 센다
 */
const r = (n: number, d = 1) => rat(n, d);
const s = (x: Rat) => `${x.n}/${x.d}`;
const note = (id: string, start: Rat, dur: Rat): Note => ({ id, start, dur, pitch: 60, vol: 8, tie: "none" });
/** 3/4, 3마디(3/2부터)는 두 박 뒤 2/4로 바뀐다 */
const SHORT: TimeSigEvent[] = [{ at: ZERO, beats: 3, unit: 4 }, { at: r(2), beats: 2, unit: 4 }];
const T120 = [{ at: ZERO, bpm: 120 }];

describe("짧은 마디의 끝", () => {
  it("바꿔 녹음은 친 마디만 비운다", () => {
    const [from, to] = replaceRange(SHORT, [{ start: r(3, 2), dur: r(1, 4), pitch: 60 } as never])!;
    expect([s(from), s(to)]).toEqual(["3/2", "2/1"]);
    const notes = [6, 7, 8, 9].map((i) => note(`n${i}`, r(i, 4), r(1, 4)));
    expect(clearRange(notes, from, to).cleared.map((n) => n.id)).toEqual(["n6", "n7"]);
  });
  it("탭 템포: 일정한 연주는 템포가 바뀌지 않는다", () => {
    expect(tapMarks(SHORT, ZERO, 6, "bar").map(s)).toEqual(["0/1", "3/4", "3/2", "2/1", "5/2", "3/1"]);
    const taps = [0, 0.75, 1.5, 2, 2.5, 3].map((x) => x * 2);
    expect(tapTempos(T120, SHORT, ZERO, taps, { slack: 0, unit: "bar", range: { min: 32, max: 255 } })?.set ?? []).toEqual([]);
  });
  it("가장 가까운 마디와 박은 짧은 마디의 끝을 넘지 않는다", () => {
    expect([s(nearestBar(SHORT, r(19, 10))), s(nearestBeat(SHORT, r(19, 10))), s(nearestBar(SHORT, r(8, 5)))]).toEqual(["2/1", "2/1", "3/2"]);
    expect(tapMarks([SHORT[0]!, { at: r(15, 8), beats: 2, unit: 4 }], r(3, 2), 4, "beat").map(s)).toEqual(["3/2", "7/4", "15/8", "17/8"]);
  });
  it("양옆 마디만 끌면 템포를 마디선에만 넣는다", () => {
    const plan = pairBarTempo(T120, SHORT, r(3, 2), 3.2)!;
    const lines = tapMarks(SHORT, ZERO, 8, "bar").map(s);
    expect(plan.set.every((e) => lines.includes(s(e.at)))).toBe(true);
  });
  it("페달을 마디마다 떼면 마디선을 건너뛰지 않는다", () => {
    const sig: TimeSigEvent[] = [{ at: ZERO, beats: 7, unit: 8 }, { at: r(3), beats: 2, unit: 4 }];
    expect(pedalSpansOf({ timeSig: sig }, [ZERO, r(4)], "bar").map((x) => s(x.down))).toEqual(["0/1", "7/8", "7/4", "21/8", "3/1", "7/2"]);
  });
});

it("무작위 박자표에서 마디를 세는 곳이 모두 같은 마디선을 낸다", () => {
  let a = 12345;
  const pick = (n: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
  const end = r(6);
  for (let k = 0; k < 400; k++) {
    const sig: TimeSigEvent[] = [{ at: ZERO, beats: 1 + pick(7), unit: [4, 8][pick(2)]! }];
    let at = 0;
    for (let i = pick(4); i > 0; i--) sig.push({ at: r((at += 1 + pick(20)), 8), beats: 1 + pick(7), unit: [4, 8][pick(2)]! });
    if (sig[1] && pick(3) === 0) sig[0] = { ...sig[0]!, pickup: true };
    const first = firstBarNumber(sig);
    const lines: string[] = [];
    for (let bar = first; cmp(barBounds(sig, bar)[0], end) < 0; bar++) lines.push(s(barBounds(sig, bar)[0]));
    const walk = [ZERO];
    while (walk.length < lines.length) walk.push(nextBarStart(sig, walk[walk.length - 1]!));
    const track = { id: "t", playerId: "p", name: "", color: "", role: "free" as const, mute: false, solo: false, notes: [note("n", ZERO, end)], spelling: {} };
    const song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), tempo: T120, timeSig: sig, tracks: [track] };
    const found: Record<string, string[]> = {
      spread: barStarts(sig, end).map(s),
      loudness: loudnessBarStarts(sig, end).map(s),
      section: sourceBars(sig, end).map((b) => s(b.start)),
      takes: barsIn(sig, [ZERO, end]).map(s),
      staff: staffBars(song).map((b) => s(b.start)),
      tap: tapMarks(sig, ZERO, lines.length, "bar").map(s),
      nav: walk.map(s),
      number: lines.map((_, i) => s(barStart(sig, first + i))),
      pedal: pedalSpansOf(song, [ZERO, end], "bar").map((x) => s(x.down)),
    };
    for (const [name, got] of Object.entries(found)) expect(got, `${name} ${JSON.stringify(sig)}`).toEqual(lines);
  }
});
