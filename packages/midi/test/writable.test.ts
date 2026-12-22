import { describe, expect, it } from "vitest";
import { add, cmp, MOBILE_PROFILE, rat, sub, toFloat, ZERO, type Note, type Rat } from "@mmlce/core";
import { canWriteExactly, gameTimelineOf } from "@mmlce/mml";
import { allocateChords, analyzeMidi, fitWritable, midiToSong, readSmf, suggestPlan, writeSmf, type SmfEvent } from "../src/index.js";
import { fitGridNotes } from "../src/writable.js";

// 박마다 칸이 달라(정규·셋잇단·5잇단) 이웃한 음 사이에 게임에 없는 길이가 생기던 것. 시험 곡은 모두 여기서 만든 합성 데이터다
const L = MOBILE_PROFILE.length;
let id = 0;
const n = (start: Rat, end: Rat, pitch = 60): Note => ({ id: `n${++id}`, start, dur: sub(end, start), pitch, vol: 8, tie: "none" });
const text = (notes: readonly Note[]) => notes.map((x) => `${x.start.n}/${x.start.d}+${x.dur.n}/${x.dur.d}`);

/** 음 길이나 앞 쉼을 적을 수 없는 음 (겹치는 음도 센다) */
function bad(notes: readonly Note[]): Note[] {
  let end: Rat = ZERO;
  return notes.filter((x) => {
    const rest = sub(x.start, end);
    end = add(x.start, x.dur);
    return rest.n < 0 || !canWriteExactly(rest, L) || !canWriteExactly(x.dur, L);
  });
}

describe("칸이 섞인 트랙을 적을 수 있게 (fitGridNotes)", () => {
  it("고칠 것이 없으면 같은 음을 그대로 돌려준다", () => {
    const notes = [n(rat(0), rat(1, 4)), n(rat(1, 4), rat(1, 3)), n(rat(1, 3), rat(5, 12)), n(rat(1, 2), rat(3, 4))];
    const r = fitGridNotes(notes, L)!;
    expect(r.moved).toBe(0);
    expect(r.notes.every((x, i) => x === notes[i])).toBe(true);
  });

  it("쉼만 적을 수 없으면 시작은 두고 앞 음 끝만 옮긴다", () => {
    // 1/5에서 끝나고 13/64에서 시작: 사이 1/320
    const notes = [n(rat(0), rat(1, 5)), n(rat(13, 64), rat(1, 4))];
    expect(bad(notes)).toHaveLength(1);
    const r = fitGridNotes(notes, L)!;
    expect(r.moved).toBe(0);
    expect(text(r.notes)).toEqual(["0/1+13/64", "13/64+3/64"]);
  });

  it("두 시작 사이가 너무 짧으면 가장 조금 옮겨 두 음을 모두 남긴다", () => {
    // 3/16과 1/5 사이 1/80은 가장 짧은 음(1/64)보다 짧다
    const notes = [n(rat(0), rat(3, 16)), n(rat(3, 16), rat(1, 5)), n(rat(1, 5), rat(1, 4)), n(rat(1, 4), rat(1, 2))];
    expect(bad(notes).length).toBeGreaterThan(0);
    const r = fitGridNotes(notes, L)!;
    expect(r.notes).toHaveLength(4);
    expect(bad(r.notes)).toEqual([]);
    expect(r.moved).toBeGreaterThan(0);
    r.notes.forEach((x, i) => expect(Math.abs(toFloat(sub(x.start, notes[i]!.start)))).toBeLessThanOrEqual(1 / 64));
    expect(r.notes[3]).toBe(notes[3]);
  });

  it("섞인 칸을 아무렇게나 늘어놓아도 음을 잃지 않고 모두 적을 수 있다", () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let checked = 0;
    for (let round = 0; round < 150; round++) {
      const starts: Rat[] = [];
      for (let beat = 0; beat < 12; beat++) {
        const cell = [16, 32, 64, 48, 96, 20, 10, 28, 36][Math.floor(random() * 9)]!;
        for (let k = Math.ceil((beat * cell) / 4); k < ((beat + 1) * cell) / 4; k++) if (random() < 0.3) starts.push(rat(k, cell));
      }
      const notes = starts.map((s, i) => n(s, starts[i + 1] && random() < 0.6 ? starts[i + 1]! : add(s, rat(1, 96))));
      const r = fitGridNotes(notes, L);
      if (!r) continue;
      checked++;
      expect(r.notes).toHaveLength(notes.length);
      expect(bad(r.notes)).toEqual([]);
    }
    expect(checked).toBeGreaterThan(140);
  });

  it("틱으로 세는 게임은 그대로 둔다", () => {
    const notes = [n(rat(0), rat(1, 5)), n(rat(13, 64), rat(1, 4))];
    expect(fitGridNotes(notes, { ...L, ticks: { perWhole: 384, rounding: "floor" } })!.notes).toEqual(notes);
  });
});

describe("순서대로 밀기 (fitWritable)", () => {
  it("몰린 음에 밀려 시작이 제 끝을 넘은 음도 가장 짧은 음으로 남긴다", () => {
    // 1/96 간격 24음: 1/64보다 촘촘해 뒤로 갈수록 밀린다
    const notes = Array.from({ length: 24 }, (_, i) => n(rat(i, 96), rat(i + 1, 96)));
    const r = fitWritable(notes, L);
    expect(r.notes).toHaveLength(24);
    expect(r.notes.every((x) => cmp(x.dur, rat(1, 64)) >= 0)).toBe(true);
    expect(bad(r.notes)).toEqual([]);
  });
});

describe("MIDI 가져오기", () => {
  /** 5잇단·셋잇단·32분음표가 박마다 바뀌고 두 파트가 서로 다른 칸을 치는 곡 */
  function mixed() {
    const PPQ = 480;
    const events = (channel: number, cells: readonly number[], hold: number): SmfEvent[] =>
      Array.from({ length: 32 }, (_, beat) => {
        const cell = cells[(beat * 7 + (beat >> 2)) % cells.length]!;
        return Array.from({ length: cell }, (_, k) => {
          const at = Math.round((beat + k / cell) * PPQ);
          const pitch = 55 + channel * 7 + ((beat * 3 + k * 5) % 17);
          return [
            { tick: at, type: "noteOn", channel, pitch, velocity: 90 },
            { tick: at + Math.round((PPQ / cell) * hold), type: "noteOff", channel, pitch },
          ] as SmfEvent[];
        }).flat();
      }).flat();
    return analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [{ tick: 0, type: "tempo", usPerQuarter: 750_000 }] }, { events: events(0, [5, 8, 6, 4, 3], 1.4) }, { events: events(1, [8, 5, 4, 12], 0.7) }] })));
  }

  it("칸이 박마다 바뀌는 곡도 모든 음을 적을 수 있고, 내보낸 글을 다시 읽어도 모든 음이 제자리다", () => {
    const a = mixed();
    for (const budget of [3, 6]) {
      const { song } = midiToSong(a, allocateChords(a, suggestPlan(a, MOBILE_PROFILE), budget, MOBILE_PROFILE), MOBILE_PROFILE);
      for (const t of song.tracks) expect(bad([...t.notes].sort((x, y) => cmp(x.start, y.start)))).toEqual([]);
      const written = [...gameTimelineOf(song, MOBILE_PROFILE).events.values()].flat().map((e) => e.split("|").filter((_, i) => i === 0 || i === 2).join(":")).sort();
      expect(written).toEqual(song.tracks.flatMap((t) => t.notes.map((x) => `${x.start.n}/${x.start.d}:${x.pitch}`)).sort());
    }
  });
});
