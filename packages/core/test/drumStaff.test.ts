import { describe, expect, it } from "vitest";
import { DRUM_PARTS, DRUM_KIT, DRUM_STAFF, drumSeat, drumSeatKey, INSTRUMENTS, onDrumStaff, rat, staffBars, staffDrums, toFloat, type Note, type Rat, type StaffTrack } from "../src/index.js";

const VOL = { min: 0, max: 15 };
const note = (id: string, start: Rat, dur: Rat, pitch = 60, o: Partial<Note> = {}): Note => ({ id, start, dur, pitch, vol: 10, tie: "none", ...o });
const barsOf = (...tracks: Note[][]) => staffBars({ tracks: tracks.map((notes) => ({ notes })) as never, timeSig: [], tempo: [] });
/** 그린 음표: [시작, 길이, 대표 음, 함께 치는 음…] */
const drawn = (v: StaffTrack) => v.measures.flatMap((m) => m.items.filter((i) => !i.rest).map((i) => [toFloat(i.start), toFloat(i.dur), i.noteId, ...(i.chord ?? []).map((c) => c.noteId)]));

describe("드럼보 자리 표", () => {
  it("게임의 타악기는 모두 표에 있다", () => {
    for (const i of INSTRUMENTS.filter((x) => x.percussion)) expect(onDrumStaff(i.id), i.id).toBe(true);
    expect(onDrumStaff("lute")).toBe(false);
    expect(drumSeat("lute", 60)).toBeUndefined();
    expect(drumSeat(undefined, 60)).toBeUndefined();
  });

  it("큰북과 심벌즈는 높이와 상관없이 자리 하나", () => {
    for (const p of [0, 48, 60, 61, 127]) {
      expect(drumSeat("bass-drum", p)).toEqual({ step: "f", octave: 4, head: "normal", voice: 1 });
      expect(drumSeat("cymbal", p)).toEqual({ step: "a", octave: 5, head: "x", voice: 0 });
    }
  });

  it("PC 드럼의 부위 표에 있는 음은 모두 드럼보에도 자리가 있고, 작은북은 스네어 자리다", () => {
    const kit = DRUM_STAFF[DRUM_KIT]!;
    expect(Object.keys("byPitch" in kit ? kit.byPitch : {}).map(Number)).toEqual(DRUM_PARTS.map((x) => x.pitch));
    const snare = drumSeat(DRUM_KIT, DRUM_PARTS.find((x) => x.part === "snare")!.pitch);
    for (const p of [24, 60, 96]) expect(drumSeat("snare-drum", p)).toEqual(snare);
  });

  it("PC 드럼은 게임 표의 열다섯 높이가 모두 다른 자리나 모양이고, 표에 없는 높이는 그 어느 것과도 겹치지 않는다", () => {
    const kit = DRUM_STAFF["drum"]!;
    const pitches = Object.keys("byPitch" in kit ? kit.byPitch : {}).map(Number);
    expect(pitches).toEqual([41, 43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65]);
    const keys = pitches.map((p) => drumSeatKey(drumSeat("drum", p)!));
    expect(new Set(keys).size).toBe(15);
    expect(keys).not.toContain(drumSeatKey(drumSeat("drum", 42)!));
    // 발로 치는 것만 아래 성부: 베이스 드럼, 풋 하이햇
    expect(pitches.filter((p) => drumSeat("drum", p)!.voice === 1)).toEqual([41, 59]);
  });
});

describe("드럼보로 모으기", () => {
  it("심벌즈는 위 성부, 큰북은 아래 성부. 한쪽만 있어도 성부 둘이고 빈 성부는 온쉼표 마디다", () => {
    const c = [note("c1", rat(0), rat(1, 4)), note("c2", rat(1, 4), rat(1, 4))];
    const b = [note("b1", rat(0), rat(1, 2))];
    const [up, down] = staffDrums([{ instrument: "bass-drum", notes: b }, { instrument: "cymbal", notes: c }], barsOf(b, c), VOL);
    expect(drawn(up!)).toEqual([[0, 0.25, "c1"], [0.25, 0.25, "c2"]]);
    expect(drawn(down!)).toEqual([[0, 0.5, "b1"]]);
    const only = staffDrums([{ instrument: "bass-drum", notes: b }], barsOf(b), VOL);
    expect(only).toHaveLength(2);
    expect(only[0]!.measures.every((m) => m.fullRest)).toBe(true);
  });

  it("길이가 달라도 같은 때 친 음은 한 음표고, 울리는 동안 다음 음이 나오면 거기까지만 그린다 (친 음이 하나도 빠지지 않는다)", () => {
    const a = [note("a1", rat(0), rat(1))];
    const b = [note("b1", rat(0), rat(1, 8)), note("b2", rat(1, 4), rat(1, 4)), note("b3", rat(3, 4), rat(1, 4))];
    const [up] = staffDrums([{ instrument: "cymbal", notes: a }, { instrument: "cymbal", notes: b }], barsOf(a, b), VOL);
    expect(drawn(up!)).toEqual([[0, 0.25, "a1", "b1"], [0.25, 0.25, "b2"], [0.75, 0.25, "b3"]]);
    expect(up!.hidden).toBe(0);
  });

  it("한 트랙만 있으면 음 길이 그대로고, 마디선을 넘는 음은 붙임줄로 잇는다", () => {
    const b = [note("b1", rat(3, 4), rat(1, 2)), note("b2", rat(3, 2), rat(1, 4))];
    const [, down] = staffDrums([{ instrument: "bass-drum", notes: b }], barsOf(b), VOL);
    const items = down!.measures.flatMap((m) => m.items.filter((i) => !i.rest));
    expect(items.map((i) => [toFloat(i.start), i.noteId, i.tie, !!i.tiedIn])).toEqual([[0.75, "b1", true, false], [1, "b1", false, true], [1.5, "b2", false, false]]);
  });

  it("&로 이어 받은 음은 붙임줄로 잇고, 그 자리에 다른 트랙이 새로 치면 친 음만 그린다", () => {
    const a = [note("a1", rat(0), rat(1, 4), 60, { tie: "next" }), note("a2", rat(1, 4), rat(1, 4))];
    const alone = staffDrums([{ instrument: "bass-drum", notes: a }], barsOf(a), VOL)[1]!;
    expect(alone.measures[0]!.items.filter((i) => !i.rest).map((i) => [i.noteId, i.tie])).toEqual([["a1", true], ["a2", false]]);
    const b = [note("b1", rat(1, 4), rat(1, 4))];
    const both = staffDrums([{ instrument: "bass-drum", notes: a }, { instrument: "bass-drum", notes: b }], barsOf(a, b), VOL)[1]!;
    expect(both.measures[0]!.items.filter((i) => !i.rest).map((i) => [i.noteId, i.tie, i.attack])).toEqual([["a1", false, true], ["b1", false, true]]);
  });

  it("PC 드럼은 높이마다 악기 자리를 지키고 손과 발로 성부가 갈린다", () => {
    const d1 = [note("kick", rat(0), rat(1, 4), 41), note("snare", rat(1, 4), rat(1, 4), 45)];
    const d2 = [note("hat1", rat(0), rat(1, 8), 57), note("hat2", rat(1, 4), rat(1, 8), 57)];
    const [up, down] = staffDrums([{ instrument: "drum", notes: d1 }, { instrument: "drum", notes: d2 }], barsOf(d1, d2), VOL);
    expect(drawn(up!)).toEqual([[0, 0.125, "hat1"], [0.25, 0.25, "snare", "hat2"]]);
    expect(drawn(down!)).toEqual([[0, 0.25, "kick"]]);
    const chord = up!.measures[0]!.items.find((i) => i.noteId === "snare")!;
    expect([drumSeatKey(drumSeat(chord.drum, chord.pitch!)!), drumSeatKey(drumSeat(chord.chord![0]!.drum, chord.chord![0]!.pitch)!)]).toEqual(["c5/normal/", "g5/x/"]);
  });

  it("임시표와 이음줄은 없고, 셈여림은 바뀔 때 한 번만 적는다", () => {
    const c = [note("c1", rat(0), rat(1, 4), 61, { tie: "next" }), note("c2", rat(1, 4), rat(1, 4), 63), note("c3", rat(1, 2), rat(1, 4), 60, { vol: 3 })];
    const items = staffDrums([{ instrument: "cymbal", notes: c }], barsOf(c), VOL)[0]!.measures[0]!.items;
    expect(items.some((i) => i.accidental || i.slur)).toBe(false);
    expect(items.filter((i) => i.dynamic)).toHaveLength(2);
  });
});
