import { afterEach, describe, expect, it, vi } from "vitest";
import { add, cmp, emptySong, MOBILE_PROFILE, rat, type Note, type Rat, type Song } from "@mmlce/core";
import { analyzeMidi, instrumentRef, midiToSong, readSmf, writeSmf, type SmfEvent } from "@mmlce/midi";
import { MidiRecorder, quantizeTake, sameTake, withoutPedal, type TakeKey, type TakeNote } from "../src/lib/midiRecord";
import { assignTake, planChanges, recordTarget, replaceRange, takeGhosts, type RecordMode, type RecordPedal } from "../src/lib/recordPlan";
import { pedalAfter, previousVolume } from "../src/lib/midiInput";
import { scoreGroups } from "../src/lib/scores";

/** 서스테인 페달(CC64) 녹음: 길이 늘리기, 꼬리부터 줄이기, 끝까지 살리기, 무시 (설계 문서 "MIDI 건반 녹음 서스테인 페달 지원 설계") */

function song(n: number, notes: Record<number, Note[]> = {}): Song {
  const base = emptySong({ title: "", author: "", profileId: "mobile" });
  return {
    ...base,
    tempo: [{ at: rat(0), bpm: 120 }],
    players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
    tracks: Array.from({ length: n }, (_, k) => ({ id: `t${k}`, playerId: "p1", name: "", color: "", role: "free" as const, mute: false, solo: false, notes: notes[k] ?? [], spelling: {} })),
  };
}
const r = (n: number, d = 1) => rat(n, d);
const same = (a: Rat, b: Rat) => cmp(a, b) === 0;
const G = r(1, 16);
const Q = r(1, 4);
const vol = (n: readonly Note[], at: Rat) => previousVolume(n, at);
/** 손으로 친 길이 hand, 페달까지 dur */
const pn = (pitch: number, start: Rat, hand: Rat, dur: Rat): TakeNote => (cmp(hand, dur) < 0 ? { pitch, velocity: 100, start, dur, hand } : { pitch, velocity: 100, start, dur });

function place(s: Song, take: readonly TakeNote[], o: { pedal?: RecordPedal; spill?: boolean; mode?: RecordMode; limit?: number; addTracks?: boolean } = {}) {
  const limit = o.limit ?? 3;
  const target = recordTarget(s, scoreGroups(s, limit), "t0", undefined, new Set(), limit, o.addTracks ?? true, o.spill ?? false)!;
  const assign = assignTake(s, target, take, G, o.mode ?? "overdub", vol, o.pedal ?? "trim");
  return { assign, ...planChanges(assign, true), target };
}
/** 트랙(바꾼 트랙, 그다음 새 트랙)마다 [높이, 시작, 길이] */
function lanesOf(out: ReturnType<typeof place>): [number, string, string][][] {
  const fmt = (x: Rat) => `${x.n}/${x.d}`;
  return [...out.changes.map((c) => c.notes), ...out.newTracks].map((notes) => notes.map((n) => [n.pitch, fmt(n.start), fmt(n.dur)]));
}

describe("페달 값 (CC64)", () => {
  it("64 이상이면 밟음, 밟은 뒤에는 48 아래로 내려가야 뗌 (하프 페달 떨림에 잘게 끊기지 않게)", () => {
    expect(pedalAfter(false, 63)).toBe(false);
    expect(pedalAfter(false, 64)).toBe(true);
    expect(pedalAfter(true, 50)).toBe(true);
    expect(pedalAfter(true, 47)).toBe(false);
    expect(pedalAfter(true, 0)).toBe(false);
  });
});

describe("녹음 모으기: 페달", () => {
  const begin = (pedalBefore = false) => {
    let now: number | undefined = 2;
    const rec = new MidiRecorder({ heardSeconds: () => now, click: () => {} });
    if (pedalBefore) rec.pedal(true);
    rec.begin(song(1), r(1), 1, false);
    return { rec, at: (t: number) => (now = t) };
  };

  it("밟은 동안 손을 뗀 음은 페달을 뗄 때 끝나고, 손을 뗀 자리를 release로 남긴다", () => {
    const { rec, at } = begin();
    rec.pedal(true);
    rec.keyOn(60, 100);
    at(2.5);
    rec.keyOff(60);
    at(3);
    rec.pedal(false);
    at(3.5);
    const take = rec.end()!;
    expect(take.keys).toHaveLength(1);
    expect(take.keys[0]).toMatchObject({ pitch: 60, on: 1, off: 1.5 });
    expect(take.keys[0]!.release).toBeCloseTo(1.25);
  });

  it("페달 안에서 같은 음을 다시 치면 앞 음은 다시 친 자리에서 끝난다", () => {
    const { rec, at } = begin();
    rec.pedal(true);
    rec.keyOn(60, 100);
    at(2.25);
    rec.keyOff(60);
    at(2.5);
    rec.keyOn(60, 100);
    at(2.75);
    rec.keyOff(60);
    at(3);
    rec.pedal(false);
    const keys = rec.end()!.keys;
    expect(keys.map((k) => [k.on, k.off])).toEqual([
      [1, 1.25],
      [1.25, 1.5],
    ]);
  });

  it("밟은 채 녹음을 시작해도 첫 음부터 걸리고, 밟은 채 멈추면 멈춘 자리에서 끝난다", () => {
    const { rec, at } = begin(true);
    rec.keyOn(60, 100);
    at(2.5);
    rec.keyOff(60);
    at(3);
    rec.cut(3.2);
    const [k] = rec.end()!.keys;
    expect(k!.off).toBeCloseTo(1.6);
    expect(k!.release).toBeCloseTo(1.25);
  });

  it("치는 동안 live()에 페달에 걸린 음도 지금 자리까지 보인다", () => {
    const { rec, at } = begin();
    rec.pedal(true);
    rec.keyOn(60, 100);
    at(2.5);
    rec.keyOff(60);
    at(3);
    const live = rec.live()!;
    expect(live.keys).toHaveLength(1);
    expect(live.keys[0]!.off).toBeCloseTo(1.5);
    expect(rec.status?.count).toBe(1);
  });

  it("페달을 밟지 않으면 예전과 같다 (release 없음)", () => {
    const { rec, at } = begin();
    rec.keyOn(60, 100);
    at(2.5);
    rec.keyOff(60);
    const [k] = rec.end()!.keys;
    expect(k!.release).toBeUndefined();
  });
});

describe("격자 맞추기: 손 길이", () => {
  it("손을 뗀 자리도 격자에 맞춰 hand로 둔다. 페달을 밟지 않은 음은 hand가 없다", () => {
    const keys: TakeKey[] = [
      { pitch: 60, velocity: 100, on: 0, off: 0.5, release: 0.24 },
      { pitch: 64, velocity: 100, on: 0, off: 0.25 },
    ];
    const [a, b] = quantizeTake(keys, G, r(0)).sort((x, y) => x.pitch - y.pitch);
    expect(same(a!.dur, r(1, 2)) && same(a!.hand!, Q)).toBe(true);
    expect(b!.hand).toBeUndefined();
  });

  it("손 길이는 격자 한 칸 이상이고, 같은 높이를 다시 쳐 끊기면 손 길이도 그 안으로", () => {
    const keys: TakeKey[] = [
      { pitch: 60, velocity: 100, on: 0, off: 1, release: 0.01 },
      { pitch: 60, velocity: 100, on: 0.125, off: 0.25 },
    ];
    const [a] = quantizeTake(keys, G, r(0));
    expect(same(a!.dur, r(1, 8)) && same(a!.hand!, G)).toBe(true);
  });

  it("무시(withoutPedal)는 손을 뗀 자리를 끝으로 본다", () => {
    const keys: TakeKey[] = [{ pitch: 60, velocity: 100, on: 0, off: 1, release: 0.25 }];
    const [n] = quantizeTake(withoutPedal(keys), G, r(0));
    expect(same(n!.dur, Q) && n!.hand === undefined).toBe(true);
  });

  it("미리 보기 건너뛰기(sameTake)는 손 길이가 달라도 다른 것으로 본다", () => {
    const a = [pn(60, r(0), Q, r(1))];
    expect(sameTake(a, [pn(60, r(0), Q, r(1))])).toBe(true);
    expect(sameTake(a, [pn(60, r(0), r(1, 2), r(1))])).toBe(false);
    expect(sameTake(a, [pn(60, r(0), r(1), r(1))])).toBe(false);
  });
});

describe("꼬리부터 줄이기 (기본)", () => {
  it("설계 문서 예: 한도 3, 페달을 밟고 도 미 솔 시를 한 박씩 → 도는 끝까지, 미 꼬리를 시에서 끊는다", () => {
    // 페달은 1에서 뗀다: 각 음은 [k/4, 1), 손 길이는 한 박
    const take = [60, 64, 67, 71].map((p, k) => pn(p, r(k, 4), Q, r(4 - k, 4)));
    const out = place(song(1), take);
    expect(out.assign.dropped).toHaveLength(0);
    expect(lanesOf(out)).toEqual([
      [[60, "0/1", "1/1"]],
      [
        [64, "1/4", "1/2"],
        [71, "3/4", "1/4"],
      ],
      [[67, "1/2", "1/2"]],
    ]);
    expect(out.assign.trimmed).toBe(1);
  });

  it("페달을 밟고 8분 아르페지오 한 마디(8음)를 쳐도 친 음은 빠지지 않고, 넘기기를 켜도 악보가 늘지 않는다", () => {
    const take = Array.from({ length: 8 }, (_, k) => pn(48 + k * 2, r(k, 8), r(1, 8), r(8 - k, 8)));
    for (const spill of [false, true]) {
      const out = place(song(1), take, { spill });
      expect(out.assign.dropped).toHaveLength(0);
      expect(out.changes.length + out.newTracks.length).toBe(3);
      // 가장 낮은 음(48)은 끝까지
      const low = [...out.changes.flatMap((c) => c.notes), ...out.newTracks.flat()].find((n) => n.pitch === 48)!;
      expect(same(low.dur, r(1))).toBe(true);
      // 손으로 친 길이보다 짧은 음은 없다
      for (const n of [...out.changes.flatMap((c) => c.notes), ...out.newTracks.flat()]) expect(cmp(n.dur, r(1, 8))).toBeGreaterThanOrEqual(0);
    }
  });

  it("모자라면 트랙 더하기를 끄고 한 트랙에 녹음하면 꼬리가 다음 음에서 끊겨 한 줄 선율로 들어간다", () => {
    const take = [60, 62, 64].map((p, k) => pn(p, r(k, 4), r(1, 8), r(3 - k, 4)));
    const out = place(song(1), take, { addTracks: false });
    expect(out.assign.dropped).toHaveLength(0);
    expect(lanesOf(out)).toEqual([
      [
        [60, "0/1", "1/4"],
        [62, "1/4", "1/4"],
        [64, "1/2", "1/4"],
      ],
    ]);
  });

  it("손으로 누르고 있는 음만으로 한도를 넘을 때만 친 음이 빠진다 (가운데 음부터)", () => {
    const take = [48, 55, 60, 64].map((p) => pn(p, r(0), r(1, 2), r(1)));
    const out = place(song(1), take);
    expect(out.assign.dropped.map((n) => n.pitch)).toEqual([55]);
  });

  it("꼬리는 곡에 있던 음 앞에서 끝나고, 곡 음은 그대로다 (덧녹음)", () => {
    const old: Note = { id: "x", start: r(1, 2), dur: Q, pitch: 50, vol: 9, tie: "none" };
    const out = place(song(1, { 0: [old] }), [pn(60, r(0), Q, r(1))], { addTracks: false });
    expect(lanesOf(out)).toEqual([
      [
        [60, "0/1", "1/2"],
        [50, "1/2", "1/4"],
      ],
    ]);
    expect(out.assign.trimmed).toBe(1);
  });

  it("바꿔 녹음은 손으로 친 길이로 비울 마디를 정한다 (꼬리만 넘어간 마디는 지우지 않는다)", () => {
    const take = [pn(60, r(1, 2), Q, r(3, 4))];
    expect(replaceRange(song(1).timeSig, take)).toEqual([r(0), r(1)]);
    const old: Note = { id: "x", start: r(1), dur: Q, pitch: 50, vol: 9, tie: "none" };
    const out = place(song(1, { 0: [old] }), take, { mode: "replace", addTracks: false });
    expect(out.assign.cleared).toHaveLength(0);
    expect(lanesOf(out)).toEqual([
      [
        [60, "1/2", "1/2"],
        [50, "1/1", "1/4"],
      ],
    ]);
  });

  it("레가토 페달: 앞 화음 꼬리가 새 화음과 격자 한 칸 이하로 겹치면 끊고 같은 트랙에 넣는다", () => {
    const a = [72, 67, 60].map((p) => pn(p, r(0), r(7, 16), r(9, 16)));
    const b = [74, 69, 62].map((p) => pn(p, r(1, 2), r(1, 2), r(1, 2)));
    const out = place(song(1), [...a, ...b]);
    expect(out.assign.dropped).toHaveLength(0);
    expect(out.changes.length + out.newTracks.length).toBe(3);
    expect(lanesOf(out)[0]!.map((n) => n[0])).toEqual([72, 74]);
  });
});

describe("끝까지 살리기 / 무시", () => {
  const arp = Array.from({ length: 8 }, (_, k) => pn(48 + k * 2, r(k, 8), r(1, 8), r(8 - k, 8)));

  it("끝까지 살리기 + 가운데 음부터 빼기: 꼬리가 자리를 차지해 방금 친 음이 빠질 수 있다", () => {
    const out = place(song(1), arp, { pedal: "keep" });
    expect(out.assign.dropped.length).toBeGreaterThan(0);
    expect(out.assign.trimmed).toBe(0);
  });

  it("끝까지 살리기 + 다음 악보로 넘기기: 꼬리를 줄이지 않고 다음 악보에 온전히 담는다", () => {
    const out = place(song(1), arp, { pedal: "keep", spill: true });
    expect(out.assign.dropped).toHaveLength(0);
    expect(out.changes.length + out.newTracks.length).toBe(8);
    for (const notes of [...out.changes.map((c) => c.notes), ...out.newTracks]) expect(same(add(notes[0]!.start, notes[0]!.dur), r(1))).toBe(true);
  });

  it("Codex: 끝까지 살리기는 꼬리까지 빈 트랙을 골라, 곡 음 앞에서 꼬리를 줄이지 않는다", () => {
    // t0에는 1/2에 곡 음이 있고 t1은 비었다. [0, 1) 음을 1/4에 손을 뗐다
    const s = song(2, { 0: [{ id: "old", start: r(1, 2), dur: Q, pitch: 50, vol: 8, tie: "none" }] });
    const out = place(s, [pn(72, r(0), Q, r(1))], { pedal: "keep", addTracks: false });
    expect(out.assign.dropped).toHaveLength(0);
    const got = out.assign.lanes.flatMap((l) => l.added.map((n) => [l.trackId, n.start, n.dur]));
    expect(got).toEqual([["t1", r(0), r(1)]]);
    // 꼬리부터 줄이기는 전처럼 첫 트랙에 넣고 꼬리를 곡 음 앞에서 끝낸다
    const trim = place(s, [pn(72, r(0), Q, r(1))], { pedal: "trim", addTracks: false });
    expect(trim.assign.lanes.flatMap((l) => l.added.map((n) => [l.trackId, n.start, n.dur]))).toEqual([["t0", r(0), r(1, 2)]]);
  });

  it("페달을 쓰지 않은 녹음은 세 값 모두 같은 결과다", () => {
    const take = [pn(60, r(0), Q, Q), pn(64, r(0), Q, Q), pn(67, r(1, 4), Q, Q)];
    const results = (["trim", "keep", "ignore"] as const).map((pedal) => lanesOf(place(song(1), take, { pedal })));
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });
});

describe("미리 보기 = 넣는 것", () => {
  it("넣을 음에 꼬리 시작 자리가 보이고, 넣는 바꿈과 같은 모양이다", () => {
    const take = [60, 64, 67, 71].map((p, k) => pn(p, r(k, 4), Q, r(4 - k, 4)));
    const out = place(song(1), take);
    const ghosts = takeGhosts(out.assign, new Map()).filter((g) => g.kind === "placed");
    const placed = [...out.changes.flatMap((c) => c.notes), ...out.newTracks.flat()];
    expect(ghosts.map((g) => [g.pitch, g.start, g.dur]).sort()).toEqual(placed.map((n) => [n.pitch, n.start, n.dur]).sort());
    const c = ghosts.find((g) => g.pitch === 60)!;
    expect(same(c.tailFrom!, Q)).toBe(true);
    // 꼬리가 잘려 손 길이만 남은 음은 꼬리 자리가 없다
    const e = ghosts.find((g) => g.pitch === 64)!;
    expect(same(e.tailFrom!, r(1, 2))).toBe(true);
  });
});

describe("MIDI 건반: 페달과 미리듣기 소리", () => {
  afterEach(() => vi.unstubAllGlobals());
  type Handlers = { onNoteOn: (p: number, v: number) => void; onNoteOff: (p: number) => void; onMessage: (data: number[]) => void; devices: (n: number) => void };
  async function connect(sustain = () => true) {
    // 루트 vitest는 svelte 룬을 옮기지 않으므로 $state를 그대로 값을 돌려주는 함수로 둔다 (playback.test.ts와 같이)
    vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
    const { MidiKeys } = await import("../src/lib/midiKeys.svelte");
    const inputs = new Map<string, { name: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null }>();
    inputs.set("a", { name: "kb", onmidimessage: null });
    const access = { inputs, onstatechange: null as null | (() => void) };
    vi.stubGlobal("navigator", { requestMIDIAccess: async () => access });
    const offs: number[] = [];
    const pedals: boolean[] = [];
    const keys = new MidiKeys({
      previewOn: () => {},
      previewOff: (p) => offs.push(p),
      chord: () => {},
      unsupported: () => {},
      askVelocity: async () => false,
      sustain,
    });
    await keys.toggle();
    const send = (data: number[]) => inputs.get("a")!.onmidimessage!({ data: new Uint8Array(data) });
    const h: Handlers = {
      onNoteOn: (p, v) => send([0x90, p, v]),
      onNoteOff: (p) => send([0x80, p, 0]),
      onMessage: send,
      devices: (n) => {
        if (n === 0) inputs.clear();
        access.onstatechange?.();
      },
    };
    return { keys, offs, pedals, h };
  }

  it("페달을 밟은 동안 손을 떼도 소리를 끄지 않고, 페달을 뗄 때 끈다 (다시 누르고 있는 건반은 두고)", async () => {
    const { keys, offs, h } = await connect();
    h.onMessage([0xb0, 64, 127]);
    expect(keys.pedal).toBe(true);
    h.onNoteOn(60, 100);
    h.onNoteOff(60);
    h.onNoteOn(64, 100);
    expect(offs).toEqual([]);
    h.onMessage([0xb0, 64, 0]);
    expect(offs).toEqual([60]);
    h.onNoteOff(64);
    expect(offs).toEqual([60, 64]);
    keys.stop();
  });

  it("녹음으로 보내기 시작할 때 지금 페달 상태를 알리고, 바뀔 때마다 알린다. 장치가 끊기면 뗀 것으로", async () => {
    const { keys, offs, pedals, h } = await connect();
    h.onMessage([0xb1, 64, 100]); // 채널은 가리지 않는다
    keys.capture = { on: () => {}, off: () => {}, pedal: (d) => pedals.push(d) };
    h.onNoteOn(60, 100);
    h.onNoteOff(60);
    h.onMessage([0xb0, 64, 50]); // 48 위: 그대로 밟음
    h.devices(0);
    expect(pedals).toEqual([true, false]);
    expect(offs).toEqual([60]);
    keys.stop();
  });

  it("녹음 줄 페달이 무시면(sustain false) 손을 뗄 때 바로 끈다", async () => {
    const { keys, offs, h } = await connect(() => false);
    h.onMessage([0xb0, 64, 127]);
    h.onNoteOn(60, 100);
    h.onNoteOff(60);
    expect(offs).toEqual([60]);
    keys.stop();
  });
});

describe("MIDI 건반: 방향이 반대인 페달", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("방향 반대를 켜면 뗐을 때 127·밟을 때 0을 보내는 페달도 바르게 본다 (켜는 순간 받은 값으로 다시 본다)", async () => {
    vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
    const { MidiKeys } = await import("../src/lib/midiKeys.svelte");
    const inputs = new Map<string, { name: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null }>();
    inputs.set("a", { name: "kb", onmidimessage: null });
    vi.stubGlobal("navigator", { requestMIDIAccess: async () => ({ inputs, onstatechange: null }) });
    const offs: number[] = [];
    const pedals: boolean[] = [];
    const keys = new MidiKeys({ previewOn: () => {}, previewOff: (p) => offs.push(p), chord: () => {}, unsupported: () => {}, askVelocity: async () => false });
    keys.setPedalInvert(false);
    await keys.toggle();
    const send = (data: number[]) => inputs.get("a")!.onmidimessage!({ data: new Uint8Array(data) });
    keys.capture = { on: () => {}, off: () => {}, pedal: (d) => pedals.push(d) };
    // 발을 뗀 채: 반대 방향 페달은 127을 보낸다 → 아직은 밟음으로 본다 (제보된 증상)
    send([0xb0, 64, 127]);
    expect(keys.pedal).toBe(true);
    keys.setPedalInvert(true);
    expect(keys.pedalInvert).toBe(true);
    expect(keys.pedal).toBe(false);
    // 손을 떼면 바로 끈다
    send([0x90, 60, 100]);
    send([0x80, 60, 0]);
    expect(offs).toEqual([60]);
    // 밟으면(0) 밟음, 떼면(127) 뗌
    send([0xb0, 64, 0]);
    expect(keys.pedal).toBe(true);
    send([0x90, 62, 100]);
    send([0x80, 62, 0]);
    expect(offs).toEqual([60]);
    send([0xb0, 64, 127]);
    expect(keys.pedal).toBe(false);
    expect(offs).toEqual([60, 62]);
    expect(pedals).toEqual([false, true, false, true, false]);
    // 받은 값이 없으면(다시 연결) 방향을 바꿔도 뗀 것으로 둔다
    keys.stop();
    await keys.toggle();
    keys.setPedalInvert(false);
    expect(keys.pedal).toBe(false);
    keys.stop();
  });
});

describe("MIDI 파일 가져오기와 같은 길이 (트랙이 넉넉할 때)", () => {
  it("같은 페달 입력을 녹음과 가져오기에 넣으면 음 길이가 같다", () => {
    // t120: 4분음표 = 0.5초, 온음표 = 2초. ppq 480
    const ev: { t: number; e: "on" | "off" | "down" | "up"; p?: number }[] = [
      { t: 0, e: "down" },
      { t: 0, e: "on", p: 60 },
      { t: 0.25, e: "off", p: 60 },
      { t: 0.5, e: "on", p: 64 },
      { t: 0.75, e: "off", p: 64 },
      { t: 1, e: "on", p: 60 },
      { t: 1.25, e: "off", p: 60 },
      { t: 1.5, e: "up" },
      { t: 1.5, e: "on", p: 67 },
      { t: 1.75, e: "off", p: 67 },
    ];
    const tick = (sec: number) => Math.round((sec / 0.5) * 480);
    const events: SmfEvent[] = [{ tick: 0, type: "tempo", usPerQuarter: 500000 }];
    for (const x of ev) {
      if (x.e === "on") events.push({ tick: tick(x.t), type: "noteOn", channel: 0, pitch: x.p!, velocity: 100 });
      else if (x.e === "off") events.push({ tick: tick(x.t), type: "noteOff", channel: 0, pitch: x.p! });
      else events.push({ tick: tick(x.t), type: "control", channel: 0, control: 64, value: x.e === "down" ? 127 : 0 });
    }
    const imported = analyzeMidi({ format: 0, ppq: 480, tracks: [{ events, endTick: tick(2) }] }).parts.flatMap((p) => p.notes);

    let now: number | undefined = 0;
    const rec = new MidiRecorder({ heardSeconds: () => now, click: () => {} });
    rec.begin(song(1), r(0), 1, false);
    for (const x of ev) {
      now = x.t;
      if (x.e === "on") rec.keyOn(x.p!, 100);
      else if (x.e === "off") rec.keyOff(x.p!);
      else rec.pedal(x.e === "down");
    }
    now = 2;
    const recorded = quantizeTake(rec.end()!.keys, G, r(0));
    const key = (n: { pitch: number; start: Rat; dur: Rat }) => `${n.pitch}@${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}`;
    expect(recorded.map(key).sort()).toEqual(imported.map(key).sort());
  });
});

describe("파일 가져오기 꼬리부터 줄이기와 같은 결과 (악상기호 설계 묶음 B 교차 확인)", () => {
  // 같은 연주를 MIDI 파일로 만들어 가져오기(페달 = 꼬리부터 줄이기, 화음 3)로 넣으면 녹음과 같은 음이 남는다
  const PPQ = 480;
  const fileOf = (notes: { pitch: number; start: number; hand: number }[], up: number) => {
    const ev: SmfEvent[] = [{ tick: 0, type: "control", channel: 0, control: 64, value: 127 }];
    for (const n of notes) {
      ev.push({ tick: n.start, type: "noteOn", channel: 0, pitch: n.pitch, velocity: 100 });
      ev.push({ tick: n.start + n.hand, type: "noteOff", channel: 0, pitch: n.pitch });
    }
    ev.push({ tick: up, type: "control", channel: 0, control: 64, value: 0 });
    return analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: ev }] })));
  };
  const imported = (a: ReturnType<typeof analyzeMidi>) =>
    midiToSong(a, { players: [{ name: "", instrument: instrumentRef("piano"), parts: a.parts.map((p) => p.id), chords: 3 }], quantize: { grid: 16, triplets: false }, fill: false, merge: false, pedal: "trim" }, MOBILE_PROFILE)
      .song.tracks.flatMap((t) => t.notes.map((n) => `${n.pitch} ${n.start.n}/${n.start.d} ${n.dur.n}/${n.dur.d}`))
      .sort();
  const recorded = (out: ReturnType<typeof place>) => lanesOf(out).flat().map(([p, s, d]) => `${p} ${s} ${d}`).sort();

  it("도 미 솔 시를 한 박씩 (설계 문서 예)", () => {
    const take = [60, 64, 67, 71].map((p, k) => pn(p, r(k, 4), Q, r(4 - k, 4)));
    const a = fileOf([60, 64, 67, 71].map((pitch, k) => ({ pitch, start: k * PPQ, hand: PPQ })), PPQ * 4);
    expect(imported(a)).toEqual(recorded(place(song(1), take)));
  });

  it("8분 아르페지오 한 마디: 친 음은 빠지지 않고 가장 낮은 음은 끝까지", () => {
    const take = Array.from({ length: 8 }, (_, k) => pn(48 + k * 2, r(k, 8), r(1, 8), r(8 - k, 8)));
    const a = fileOf(Array.from({ length: 8 }, (_, k) => ({ pitch: 48 + k * 2, start: (k * PPQ) / 2, hand: PPQ / 2 })), PPQ * 4);
    const got = imported(a);
    expect(got).toHaveLength(8);
    expect(got).toContain("48 0/1 1/1");
    expect(got).toEqual(recorded(place(song(1), take)));
  });
});
