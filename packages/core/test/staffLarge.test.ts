import { describe, expect, it } from "vitest";
import { rat, sameStaffBars, staffBars, staffGrand, staffJoins, staffTrack, type Note, type Rat, type Song } from "../src/index.js";

// 큰 악보 (피아노 트랙 여럿): 음이 두 배가 되면 일도 두 배쯤이어야 한다. 음 수의 제곱으로 늘면 큰 곡에서 오선보가 몇 초씩 멈춘다

const VOL = { min: 0, max: 15 };

/** 시작 자리를 읽은 횟수를 세는 음들 (시간을 재면 컴퓨터에 따라 흔들려서) */
function counted(tracks: number, bars: number) {
  const count = { reads: 0 };
  const lists = Array.from({ length: tracks }, (_, t) =>
    Array.from({ length: bars * 8 }, (_, i): Note => {
      const start: Rat = rat(i, 8);
      const note = { id: `${t}.${i}`, dur: rat(1, t % 2 ? 8 : 16), pitch: 48 + ((i * 7 + t * 5) % 30), vol: 10, tie: "none" };
      return Object.defineProperty(note, "start", { enumerable: true, get: () => (count.reads++, start) }) as unknown as Note;
    }),
  );
  return { count, lists };
}

function songOf(lists: readonly (readonly Note[])[]): Song {
  return { tracks: lists.map((notes) => ({ notes })), timeSig: [], tempo: [{ at: rat(0), bpm: 120 }], keys: [] } as unknown as Song;
}

describe("큰 악보의 오선보 계산", () => {
  const reads = (bars: number, split: "track" | "pitch") => {
    const { count, lists } = counted(6, bars);
    const grid = staffBars(songOf(lists));
    count.reads = 0;
    const tracks = split === "track" ? lists : [lists.flat()];
    staffGrand(lists.flat(), grid, VOL, staffJoins(tracks), tracks);
    return count.reads;
  };
  it.each(["track", "pitch"] as const)("큰보표(%s 나눔): 곡이 네 배 길어도 일은 여섯 배를 넘지 않는다", (split) => {
    expect(reads(80, split) / reads(20, split)).toBeLessThan(6);
  });

  it("같은 리듬이 되풀이돼도 잇단음표 묶음 번호는 마디마다 다르다", () => {
    const notes = Array.from({ length: 24 }, (_, i): Note => ({ id: `n${i}`, start: rat(i, 12), dur: rat(1, 12), pitch: 60, vol: 10, tie: "none" }) as Note);
    const made = staffTrack(notes, staffBars(songOf([notes])), VOL);
    const groups = made.measures.map((m) => new Set(m.items.map((i) => i.tuplet?.group)));
    expect(groups).toHaveLength(2);
    for (const g of groups[0]!) expect(groups[1]!.has(g)).toBe(false);
    expect(made.measures.flatMap((m) => m.items.map((i) => i.noteId))).toEqual(notes.map((n) => n.id));
  });

  it("음만 고치면 마디 목록이 같고, 템포나 박자나 길이를 고치면 다르다", () => {
    const note = (pitch: number, dur = rat(1, 4)): Note => ({ id: "a", start: rat(0), dur, pitch, vol: 10, tie: "none" }) as Note;
    const base = songOf([[note(60)]]);
    const same = (song: Song) => sameStaffBars(staffBars(base), staffBars(song));
    expect(same(songOf([[note(72)]]))).toBe(true);
    expect(same(songOf([[note(60, rat(5, 4))]]))).toBe(false);
    expect(same({ ...base, tempo: [{ at: rat(0), bpm: 90 }] })).toBe(false);
    expect(same({ ...base, timeSig: [{ at: rat(0), beats: 3, unit: 4 }] })).toBe(false);
    expect(same({ ...base, keys: [{ at: rat(0), fifths: 2 }] } as Song)).toBe(false);
  });
});
