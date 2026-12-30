import { describe, expect, it } from "vitest";
import { instrumentsOf, MOBILE_PROFILE, PC_PROFILE, rat, staffBars, staffGrand, staffKindOf, staffLedgerLines, staffOctaveOf, staffTrack, staffVoices, type Note, type Rat } from "../src/index.js";

const VOL = { min: 0, max: 15 };
let id = 0;
function note(start: Rat, dur: Rat, pitch: number, o: Partial<Note> = {}): Note {
  return { id: `g${id++}`, start, dur, pitch, vol: 10, tie: "none", ...o };
}
const barsOf = (notes: Note[]) => staffBars({ tracks: [{ notes } as never], timeSig: [], tempo: [] });

describe("악기별 오선보 모양", () => {
  it("건반·하프 계열은 큰보표, 타악기는 타악기 단, 나머지는 한 단", () => {
    expect(["piano", "harp", "music-box", "gramophone"].map(staffKindOf)).toEqual(["grand", "grand", "grand", "grand"]);
    expect(["bass-drum", "cymbal"].map(staffKindOf)).toEqual(["percussion", "percussion"]);
    expect(["lute", "flute", "violin", "xylophone", "folk-guitar"].map(staffKindOf)).toEqual(["single", "single", "single", "single", "single"]);
  });
});

describe("음자리표 옥타브 표시", () => {
  it("기타는 한 옥타브 높여 적고 8vb 높은음자리표, 게임에서 한 옥타브 높게 나는 실로폰·오르골은 그대로 적고 8va", () => {
    const up = MOBILE_PROFILE.soundingOctave;
    expect(staffOctaveOf("folk-guitar", up)).toEqual({ mark: "8vb", shift: 12, clef: "treble" });
    expect(staffOctaveOf("xylophone", up)).toEqual({ mark: "8va", shift: 0 });
    expect(staffOctaveOf("music-box", up)).toEqual({ mark: "8va", shift: 0 });
    for (const id of ["piano", "lute", "mandolin", "flute", "violin", "harp", "gramophone"]) expect(staffOctaveOf(id, up)).toEqual({ shift: 0 });
    // PC: 악기마다 높아지는 옥타브를 빠짐없이 표시한다 (바이올린은 두 옥타브)
    const pc = PC_PROFILE.soundingOctave;
    expect(staffOctaveOf("violin", pc)).toEqual({ mark: "15ma", shift: 0 });
    for (const { id } of instrumentsOf(PC_PROFILE)) expect(staffOctaveOf(id, pc).mark, id).toBe([undefined, "8va", "15ma"][pc[id] ?? 0]);
    // 프로필에 적히지 않은 게임이면 표시하지 않는다
    expect(staffOctaveOf("xylophone", {})).toEqual({ shift: 0 });
  });
});

describe("한 단의 성부 나누기", () => {
  it("같은 자리·길이 음은 화음 하나 (대표는 가장 높은 음)", () => {
    const a = note(rat(0), rat(1, 4), 64);
    const b = note(rat(0), rat(1, 4), 67);
    const c = note(rat(0), rat(1, 4), 60);
    const voices = staffVoices([a, b, c]);
    expect(voices).toHaveLength(1);
    expect(voices[0]!.notes.map((n) => n.pitch)).toEqual([67]);
    expect(voices[0]!.chords.get(b.id)!.map((n) => n.pitch)).toEqual([64, 60]);
  });

  it("길이가 다르게 겹치면 둘째 성부로", () => {
    const long = note(rat(0), rat(1, 2), 64);
    const s1 = note(rat(0), rat(1, 4), 72);
    const s2 = note(rat(1, 4), rat(1, 4), 74);
    const voices = staffVoices([long, s1, s2]);
    expect(voices).toHaveLength(2);
    expect(voices[0]!.notes.map((n) => n.pitch)).toEqual([72, 74]);
    expect(voices[1]!.notes.map((n) => n.pitch)).toEqual([64]);
  });

  it("셋째 성부는 만들지 않고 가장 일찍 끝나는 성부에 넣는다", () => {
    const voices = staffVoices([note(rat(0), rat(1), 60), note(rat(0), rat(1, 2), 64), note(rat(0), rat(1, 4), 67)]);
    expect(voices).toHaveLength(2);
    expect(voices.flatMap((v) => v.notes)).toHaveLength(3);
  });
});

describe("큰보표", () => {
  it("가온 도부터 위 단, 아래는 낮은음자리표 단. 여러 트랙에 흩어진 화음이 한 음표로 모인다", () => {
    // 화음 압축으로 세 트랙에 나뉜 C 장화음 + 왼손 베이스
    const notes = [note(rat(0), rat(1, 2), 60), note(rat(0), rat(1, 2), 64), note(rat(0), rat(1, 2), 67), note(rat(0), rat(1), 48)];
    const bars = barsOf(notes);
    const g = staffGrand(notes, bars, VOL);
    expect(g.upper.voices[0]!.clef).toBe("treble");
    expect(g.lower.voices[0]!.clef).toBe("bass");
    const head = g.upper.voices[0]!.measures[0]!.items[0]!;
    expect(head.pitch).toBe(67);
    expect(head.chord!.map((c) => c.pitch)).toEqual([64, 60]);
    expect(g.lower.voices[0]!.measures[0]!.items[0]!.pitch).toBe(48);
  });

  it("셈여림은 한 단에만: 위 단이 두 성부면 아래 단에", () => {
    const one = [note(rat(0), rat(1, 4), 72), note(rat(0), rat(1, 4), 48)];
    const g1 = staffGrand(one, barsOf(one), VOL);
    expect(g1.upper.voices[0]!.measures[0]!.items[0]!.dynamic).toBe("f");
    expect(g1.lower.voices[0]!.measures[0]!.items[0]!.dynamic).toBeUndefined();
    const two = [note(rat(0), rat(1, 2), 64), note(rat(0), rat(1, 4), 72), note(rat(0), rat(1, 4), 48)];
    const g2 = staffGrand(two, barsOf(two), VOL);
    expect(g2.upper.voices.flatMap((v) => v.measures[0]!.items).some((i) => i.dynamic)).toBe(false);
    expect(g2.lower.voices[0]!.measures[0]!.items[0]!.dynamic).toBe("f");
  });

  it("한 단의 두 성부는 임시표를 함께 쓴다: 앞 성부의 F#4 뒤에 겹치는 F4는 제자리표", () => {
    const notes = [note(rat(0), rat(1, 2), 66), note(rat(1, 4), rat(1, 4), 65)];
    const g = staffGrand(notes, barsOf(notes), VOL);
    const items = g.upper.voices.flatMap((v) => v.measures[0]!.items).filter((i) => i.pitch !== undefined);
    expect(items.find((i) => i.pitch === 66)!.accidental).toBe("#");
    expect(items.find((i) => i.pitch === 65)!.accidental).toBe("n");
  });

  it("한쪽 단이 비어도 쉼 마디로 그린다", () => {
    const notes = [note(rat(0), rat(1, 4), 72)];
    const g = staffGrand(notes, barsOf(notes), VOL);
    expect(g.lower.voices).toHaveLength(1);
    expect(g.lower.voices[0]!.measures[0]!.fullRest).toBe(true);
  });

  it("화음 음에도 임시표가 붙는다", () => {
    const notes = [note(rat(0), rat(1, 4), 61), note(rat(0), rat(1, 4), 66)];
    const g = staffGrand(notes, barsOf(notes), VOL);
    const head = g.upper.voices[0]!.measures[0]!.items[0]!;
    expect(head.accidental).toBe("#");
    expect(head.chord![0]!.accidental).toBe("#");
  });
});

describe("타악기 단", () => {
  it("음자리표는 타악기, 임시표는 쓰지 않는다", () => {
    const notes = [note(rat(0), rat(1, 4), 61)];
    const t = staffTrack(notes, barsOf(notes), VOL, { clef: "percussion" });
    expect(t.clef).toBe("percussion");
    expect(t.measures[0]!.items[0]!.accidental).toBeUndefined();
  });
});

describe("큰보표 트랙에 맞추기", () => {
  const pitches = (s: { voices: readonly { measures: readonly { items: readonly { pitch?: number; chord?: readonly { pitch: number }[] }[] }[] }[] }) =>
    s.voices.flatMap((v) => v.measures.flatMap((m) => m.items.flatMap((i) => (i.pitch === undefined ? [] : [i.pitch, ...(i.chord ?? []).map((c) => c.pitch)])))).sort((a, b) => a - b);
  const barsFor = (...tracks: Note[][]) => staffBars({ tracks: tracks.map((notes) => ({ notes }) as never), timeSig: [], tempo: [] });

  it("오른손 트랙이 가온 도 아래로 내려가도 위 단에 덧줄로, 왼손 트랙이 올라가도 아래 단에", () => {
    const right = [note(rat(0), rat(1, 4), 72), note(rat(1, 4), rat(1, 4), 57), note(rat(1, 2), rat(1, 2), 67)];
    const left = [note(rat(0), rat(1, 2), 48), note(rat(1, 2), rat(1, 2), 62), note(rat(1), rat(1, 4), 43)];
    const g = staffGrand([...right, ...left], barsFor(right, left), VOL, undefined, [right, left]);
    expect(g.split).toBe("track");
    expect(pitches(g.upper)).toEqual([57, 67, 72]);
    expect(pitches(g.lower)).toEqual([43, 48, 62]);
  });

  it("단마다 든 트랙을 알려 준다: 트랙대로면 높은 트랙이 앞, 음 없는 트랙은 위 단 끝, 가온 도로 나누면 모두 위 단", () => {
    const right = [note(rat(0), rat(1, 4), 72), note(rat(1, 4), rat(1, 4), 67)];
    const right2 = [note(rat(0), rat(1, 4), 64)];
    const left = [note(rat(0), rat(1, 2), 48)];
    const left2 = [note(rat(0), rat(1, 2), 43)];
    const all = [left, right2, [], right, left2];
    const g = staffGrand(all.flat(), barsFor(...all), VOL, undefined, all);
    expect(g.split).toBe("track");
    expect(g.trackSides).toEqual({ upper: [3, 1, 2], lower: [0, 4] });
    const one = [note(rat(0), rat(1, 4), 72), note(rat(0), rat(1, 4), 48)];
    expect(staffGrand(one, barsFor(one), VOL, undefined, [one, []]).trackSides).toEqual({ upper: [0, 1], lower: [] });
  });

  it("트랙이 하나뿐이거나 한쪽 단으로 몰리면 가온 도로 나눈다", () => {
    const one = [note(rat(0), rat(1, 4), 72), note(rat(0), rat(1, 4), 48)];
    expect(staffGrand(one, barsFor(one), VOL, undefined, [one]).split).toBe("pitch");
    const a = [note(rat(0), rat(1, 4), 72), note(rat(1, 4), rat(1, 4), 55), note(rat(1, 2), rat(1, 4), 74)];
    const b = [note(rat(0), rat(1, 4), 67)];
    const g = staffGrand([...a, ...b], barsFor(a, b), VOL, undefined, [a, b]);
    expect(g.split).toBe("pitch");
    expect(pitches(g.lower)).toEqual([55]);
  });

  it("덧줄이 아주 많은 음이 4분의 1을 넘는 트랙이 있으면 가온 도 나눔으로 되돌린다", () => {
    expect(staffLedgerLines(60, "treble")).toBe(1);
    expect(staffLedgerLines(96, "treble")).toBe(5);
    expect(staffLedgerLines(98, "treble")).toBe(6);
    expect(staffLedgerLines(43, "bass")).toBe(0);
    expect(staffLedgerLines(76, "bass")).toBe(5);
    expect(staffLedgerLines(77, "bass")).toBe(6);
    // 왼손 트랙 가운데값은 가온 도 아래지만 절반이 아주 높다
    const right = [note(rat(0), rat(1, 4), 72)];
    const left = [note(rat(0), rat(1, 4), 40), note(rat(1, 4), rat(1, 4), 41), note(rat(1, 2), rat(1, 4), 86), note(rat(3, 4), rat(1, 4), 88)];
    expect(staffGrand([...right, ...left], barsFor(right, left), VOL, undefined, [right, left]).split).toBe("pitch");
  });

  it("같은 단의 트랙이 같은 리듬이면 화음 한 줄, 다르면 높은 트랙이 첫 성부이고 마디 안에서 성부를 오가지 않는다", () => {
    // 1마디: 두 트랙 같은 리듬 → 화음. 2마디: 리듬이 다름 → 높은 트랙(위)이 첫 성부
    const hi = [note(rat(0), rat(1, 2), 76), note(rat(1, 2), rat(1, 2), 77), note(rat(1), rat(1, 4), 79), note(rat(5, 4), rat(1, 4), 81), note(rat(3, 2), rat(1, 2), 72)];
    const mid = [note(rat(0), rat(1, 2), 72), note(rat(1, 2), rat(1, 2), 74), note(rat(1), rat(1, 2), 64), note(rat(3, 2), rat(1, 4), 76), note(rat(7, 4), rat(1, 4), 74)];
    const low = [note(rat(0), rat(2), 48)];
    const g = staffGrand([...hi, ...mid, ...low], barsFor(hi, mid, low), VOL, undefined, [hi, mid, low]);
    expect(g.split).toBe("track");
    const [v1, v2] = g.upper.voices;
    const bar1 = v1!.measures[0]!.items.filter((i) => !i.rest);
    expect(bar1.map((i) => [i.pitch, i.chord?.map((c) => c.pitch)])).toEqual([
      [76, [72]],
      [77, [74]],
    ]);
    expect(v2!.measures[0]!.items.every((i) => i.rest)).toBe(true);
    const hiIds = new Set(hi.map((n) => n.id));
    const midIds = new Set(mid.map((n) => n.id));
    const bar2v1 = v1!.measures[1]!.items.filter((i) => !i.rest);
    const bar2v2 = v2!.measures[1]!.items.filter((i) => !i.rest);
    expect(bar2v1.every((i) => hiIds.has(i.noteId!))).toBe(true);
    expect(bar2v2.every((i) => midIds.has(i.noteId!))).toBe(true);
    expect(bar2v1.map((i) => i.pitch)).toEqual([79, 81, 72]);
  });

  it("셈여림은 트랙마다: v8·v12 트랙이 번갈아 나와도 처음 한 번씩만 적는다", () => {
    const VOL15 = { min: 0, max: 15 };
    const a: Note[] = [];
    const b: Note[] = [];
    for (let i = 0; i < 8; i++) (i % 2 ? a : b).push(note(rat(i, 4), rat(1, 4), i % 2 ? 50 : 48, { vol: i % 2 ? 8 : 12 }));
    const right = [note(rat(0), rat(2), 72, { vol: 12 })];
    const g = staffGrand([...a, ...b, ...right], barsFor(a, b, right), VOL15, undefined, [right, a, b]);
    expect(g.split).toBe("track");
    const marks = g.lower.voices.flatMap((v) => v.measures.flatMap((m) => m.items)).filter((i) => i.dynamic).sort((x, y) => x.start.n / x.start.d - y.start.n / y.start.d).map((i) => i.dynamic);
    // b(v12)가 먼저 → f, a(v8)가 처음 나올 때 mf, 그 뒤로는 없음
    expect(marks).toEqual(["f", "mf"]);
    // 위 단도 자기 트랙 셈여림을 적는다
    expect(g.upper.voices[0]!.measures[0]!.items[0]!.dynamic).toBe("f");
  });

  it("트랙이 셋이고 리듬이 모두 다르면 높은 트랙이 첫 성부, 나머지는 둘째 성부", () => {
    const t1 = [note(rat(0), rat(1, 4), 84), note(rat(1, 4), rat(3, 4), 83)];
    const t2 = [note(rat(0), rat(1, 2), 76), note(rat(1, 2), rat(1, 2), 74)];
    const t3 = [note(rat(0), rat(3, 4), 67), note(rat(3, 4), rat(1, 4), 69)];
    const low = [note(rat(0), rat(1), 48)];
    const g = staffGrand([...t1, ...t2, ...t3, ...low], barsFor(t1, t2, t3, low), VOL, undefined, [t1, t2, t3, low]);
    expect(g.upper.voices).toHaveLength(2);
    // 높은 트랙은 첫 성부에만, 둘째 성부를 바라는 음은 첫 성부를 뺏지 않는다 (셋째 줄은 겹친 앞부분이 잘린다)
    const ids = (v: number) => new Set(g.upper.voices[v]!.measures[0]!.items.map((i) => i.noteId));
    for (const n of t1) expect(ids(0).has(n.id)).toBe(true);
    for (const n of [...t2, ...t3]) expect(ids(0).has(n.id)).toBe(false);
  });
});
