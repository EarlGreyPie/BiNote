import { describe, expect, it } from "vitest";
import { emptySong, GM_GONG, MOBILE_PROFILE, PC_PROFILE, rat, soundingShift, type GameProfile, type Note, type Song } from "@mmlce/core";
import {
  allocateMidiChannels, assignPatches, bendBytes, bendRangeBytes, buildSchedule, LivePlayer, MIDI_BASE, MidiSink, midiStrokeEvents, PairClock, programBytes, routeSink, SoundPackRegistry,
  type ListenVoiceRef, type LiveSink, type MidiChannelTrack, type MidiHost, type MidiRoute, type Schedule,
} from "../src/index.js";

// 외부 MIDI로 듣기 (실험실 midiOut, 1.1.5): 채널 나누기, 붙인 음, 타악기 건반, 보내는 때, 멈출 때 음 끄기

const n = (id: string, start: [number, number], dur: [number, number], pitch: number, extra: Partial<Note> = {}): Note => ({
  id, start: rat(...start), dur: rat(...dur), pitch, vol: 15, tie: "none", ...extra,
});

function song(tracks: Note[][], canonical = "piano", profileId = "mobile"): Song {
  const base = emptySong({ title: "", author: "", profileId });
  return {
    ...base,
    tempo: [{ at: rat(0), bpm: 120 }],
    players: [{ id: "p1", name: "", instrument: { canonical } }],
    tracks: tracks.map((notes, i) => ({ id: `t${i + 1}`, playerId: "p1", name: "", color: "", role: "free" as const, mute: false, solo: false, spelling: {}, notes })),
  };
}
const routes = (...list: [string, MidiRoute][]) => new Map(list);
const show = (s: Schedule, track?: string) => s.events.filter((e) => !track || e.trackId === track).map((e) => [e.type, e.time, e.note, ...(e.bend === undefined ? [] : [e.bend])]);

describe("채널 나누기", () => {
  const t = (id: string, playerId: string, voice: MidiChannelTrack["voice"] = {}, percussion = false): MidiChannelTrack => ({ id, playerId, voice, percussion });
  const channels = (list: MidiChannelTrack[], split: "score" | "track" = "score") => {
    const r = allocateMidiChannels(list, split);
    return { ch: Object.fromEntries([...r.routes].map(([id, v]) => [id, v.channel])), overflow: r.overflow, clash: [...r.clash] };
  };

  it("악보마다 채널 하나, 타악기는 10번", () => {
    expect(channels([t("a", "p1"), t("b", "p1"), t("d", "p2", {}, true), t("c", "p3")]).ch).toEqual({ a: 1, b: 1, d: 10, c: 2 });
    expect(channels([t("a", "p1"), t("b", "p1")], "track").ch).toEqual({ a: 1, b: 2 });
  });

  it("같은 악보라도 음색이 다르면 채널을 나누고, 직접 고른 채널은 자동이 비켜 간다", () => {
    expect(channels([t("a", "p1", { program: 1 }), t("b", "p1", { program: 2 }), t("c", "p2", { channel: 1 })]).ch).toEqual({ a: 2, b: 3, c: 1 });
  });

  it("15개를 넘는 악보는 넘친 것으로 알리고, 10번에는 주지 않는다", () => {
    const r = channels(Array.from({ length: 17 }, (_, i) => t(`t${i}`, `p${i}`)));
    expect(r.overflow).toEqual(["t15", "t16"]);
    expect(Object.values(r.ch)).not.toContain(10);
  });

  it("음색이 다른 트랙이 직접 고른 채널을 함께 쓰면 겹침으로 알린다", () => {
    expect(channels([t("a", "p1", { channel: 3, program: 1 }), t("b", "p2", { channel: 3, program: 2 })]).clash).toEqual([3]);
    expect(channels([t("a", "p1", { channel: 3, program: 1 }), t("b", "p2", { channel: 3, program: 1 })]).clash).toEqual([]);
  });
});

describe("외부 MIDI 일정", () => {
  const slide = [n("a", [0, 1], [1, 4], 60, { tie: "next" }), n("b", [1, 4], [1, 4], 72)];

  it("채널을 혼자 쓰면 붙인 음은 높이만 옮긴다. 음색 경계 바꿔 타기는 하지 않는다", () => {
    const s = buildSchedule(song([slide]), MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 1 }]) });
    expect(show(s)).toEqual([["on", 0, 60], ["bend", 0.5, 60, 12], ["off", 1, 60], ["bend", 1, 60, 0]]);
    expect(s.slots).toHaveLength(1);
    expect(s.slots[0]!.midi).toEqual({ channel: 1 });
  });

  it("옮긴 동안 같은 채널에 다른 음이 울리면 새로 친다. 다른 채널이면 그대로 옮긴다", () => {
    const two = song([slide, [n("x", [3, 8], [1, 4], 48)]]);
    expect(show(buildSchedule(two, MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 1 }], ["t2", { channel: 1 }]) }), "t1")).toEqual([
      ["on", 0, 60], ["off", 0.5, 60], ["on", 0.5, 72], ["off", 1, 72],
    ]);
    expect(show(buildSchedule(two, MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 1 }], ["t2", { channel: 2 }]) }), "t1").map((e) => e[0])).toContain("bend");
  });

  it("벤드 범위를 넘거나 새로 치기로 두면 새로 친다", () => {
    for (const midiBendRange of [2, 0]) {
      expect(show(buildSchedule(song([slide]), MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 1 }]), midiBendRange })).map((e) => e[0])).toEqual(["on", "off", "on", "off"]);
    }
  });

  it("켜고 끄는 때는 앱에서 듣는 소리와 같다 (샘플 끝 끊김까지)", () => {
    const long = song([[n("a", [0, 1], [4, 1], 60), n("b", [4, 1], [1, 4], 64)]]);
    const times = (s: Schedule) => s.events.map((e) => [e.type, e.time, e.velocity]);
    expect(times(buildSchedule(long, MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 1 }]) }))).toEqual(times(buildSchedule(long, MOBILE_PROFILE)));
  });

  it("적은 음높이 그대로 보내기: 큰북·심벌즈·작은북은 적은 높이로 나가고, 높이가 다른 붙임은 다시 친다", () => {
    const written = [n("a", [0, 4], [1, 4], 36), n("b", [1, 4], [1, 4], 38, { tie: "next" }), n("c", [2, 4], [1, 4], 42)];
    const ons = (canonical: string, voice: MidiRoute, profile = MOBILE_PROFILE, id = "mobile") =>
      buildSchedule(song([written], canonical, id), profile, { trackMidi: routes(["t1", voice]) }).events.filter((e) => e.type === "on").map((e) => e.note);
    for (const drum of ["bass-drum", "cymbal"]) expect(ons(drum, { channel: 10, asWritten: true })).toEqual([36, 38, 42]);
    expect(ons("snare-drum", { channel: 10, asWritten: true }, PC_PROFILE, "pc")).toEqual([36, 38, 42]);
    // 끄면 지금까지처럼 소리 하나 (이은 음은 같은 소리라 다시 치지 않는다)
    expect(ons("bass-drum", { channel: 10 })).toEqual([36, 36]);
    // 드럼과 다른 악기에는 뜻이 없다
    for (const other of ["piano", "drum"]) expect(ons(other, { channel: 10, asWritten: true }, PC_PROFILE, "pc")).toEqual(ons(other, { channel: 10 }, PC_PROFILE, "pc"));
  });

  it("적은 음높이 그대로 보내도 자동 채널은 10번이고 채널을 나누는 까닭이 되지 않는다", () => {
    const r = allocateMidiChannels([{ id: "a", playerId: "p1", percussion: true, voice: { asWritten: true } }, { id: "b", playerId: "p1", percussion: true, voice: {} }], "score");
    expect([...r.routes]).toEqual([["a", { channel: 10, asWritten: true }], ["b", { channel: 10 }]]);
    expect(r.clash.size).toBe(0);
  });

  it("큰북은 GM 드럼 건반으로 보낸다", () => {
    const s = buildSchedule(song([[n("a", [0, 1], [1, 4], 60)]], "bass-drum"), MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 10 }]) });
    expect(s.events.filter((e) => e.type === "on").map((e) => e.note)).toEqual([36]);
  });

  it("마비노기 심벌즈의 징은 MIDI로 저장할 때와 같은 건반(차이나 심벌)으로 보내고, 모바일 심벌즈는 모두 한 소리다", () => {
    const keys = (profileId: string, profile: GameProfile, voice?: ListenVoiceRef) =>
      buildSchedule(song([[n("a", [0, 1], [1, 4], 38), n("b", [1, 4], [1, 4], 39)]], "cymbal", profileId), profile, voice ? { trackVoice: new Map([["t1", voice]]) } : { trackMidi: routes(["t1", { channel: 10 }]) })
        .events.filter((e) => e.type === "on").map((e) => e.note);
    expect(keys("pc", PC_PROFILE)).toEqual([49, GM_GONG]);
    expect(keys("mobile", MOBILE_PROFILE)).toEqual([49, 49]);
    // 사운드팩의 키트로 들을 때는 고른 소리 하나로 난다 (kitKey)
    expect(keys("pc", PC_PROFILE, { pack: "gm.sf2", program: 0, kit: true })).toEqual([49, 49]);
  });

  it("한 채널에 음이 아주 많아도 음 수만큼만 걸린다", () => {
    const count = 150_000;
    const strokes = Array.from({ length: count }, (_, i) => ({ slot: 0, trackId: "t1", channel: 1, on: i, off: i + 0.5, pitch: 60, velocity: 100, tied: false }));
    const start = performance.now();
    expect(midiStrokeEvents(strokes, 24)).toHaveLength(count * 2);
    // 음마다 채널의 목록을 새로 베끼면 몇 분이 걸린다. 느린 컴퓨터에서도 넉넉하게 둔다
    expect(performance.now() - start).toBeLessThan(4000);
    // 일정 전체도 만들 수 있다 (이벤트를 인수로 펼치면 여기서 오류가 난다)
    const notes = Array.from({ length: count / 2 }, (_, i) => n(`n${i}`, [i, 4], [1, 8], 60));
    expect(buildSchedule(song([notes]), MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 1 }]) }).events).toHaveLength(count);
  });

  it("같은 채널에서 타악기가 울리는 동안에는 붙인 음을 벤드하지 않고 새로 친다", () => {
    const base = song([[n("a", [0, 1], [1, 4], 60, { tie: "next" }), n("b", [1, 4], [1, 2], 65)], [n("h", [3, 8], [1, 8], 60)]]);
    const both: Song = { ...base, players: [...base.players, { id: "p2", name: "", instrument: { canonical: "bass-drum" } }], tracks: base.tracks.map((t, i) => (i === 1 ? { ...t, playerId: "p2" } : t)) };
    const types = (drum: number) => show(buildSchedule(both, MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 1 }], ["t2", { channel: drum }]) }), "t1").map((e) => e[0]);
    expect(types(1)).toEqual(["on", "off", "on", "off"]);
    expect(types(10)).toContain("bend");
  });

  it("PC 곡은 게임에서 들리는 높이로 보낸다", () => {
    const s = buildSchedule(song([[n("a", [0, 1], [1, 4], 60)]], "violin", "pc"), PC_PROFILE, { trackMidi: routes(["t1", { channel: 1 }]) });
    expect(s.events[0]!.note).toBe(60 + soundingShift(PC_PROFILE, "violin"));
  });

  it("사운드팩이 없어도 외부 MIDI 트랙은 찾지 못한 악기로 치지 않는다", () => {
    const s = buildSchedule(song([slide, [n("x", [0, 1], [1, 4], 60)]]), MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 3, program: 5 }]) });
    const { patches, unresolved } = assignPatches(s, new SoundPackRegistry());
    expect(patches).toEqual([{ slot: 0, channel: MIDI_BASE + 3, bank: 0, program: 0, packId: "", midi: { channel: 3, program: 5 } }]);
    expect(unresolved.map((u) => u.slot)).toEqual([1]);
  });
});

/** 시계를 손으로 돌리는 기기. 오디오 0초 = 1000ms */
class FakeHost implements MidiHost {
  ms = 1000;
  range = 24;
  offset = 0;
  hidden = false;
  cleared = 0;
  sent: { data: number[]; at: number }[] = [];
  tick: (() => void) | undefined;
  now = () => this.ms;
  audioNow = () => (this.ms - 1000) / 1000;
  heardAt = (audio: number) => 1000 + audio * 1000 + this.offset;
  send = (data: readonly number[], at: number) => void this.sent.push({ data: [...data], at: Math.round(at) });
  clear = () => void this.cleared++;
  bendRange = () => this.range;
  direct = () => this.hidden;
  setInterval = (fn: () => void) => ((this.tick = fn), 1);
  clearInterval = () => (this.tick = undefined);
  /** 켜기와 끄기만 "on 1 60 @1100" 꼴로 */
  get notes(): string[] {
    return this.sent.filter(({ data }) => (data[0]! & 0xe0) === 0x80).map(({ data, at }) => `${(data[0]! & 0xf0) === 0x90 ? "on" : "off"} ${(data[0]! & 15) + 1} ${data[1]} @${at}`);
  }
  run(ms: number, player?: LivePlayer): void {
    for (const end = this.ms + ms; this.ms < end; this.ms += 10) {
      if (player && this.ms % 50 === 0) player.tick();
      this.tick?.();
    }
  }
}

describe("MidiSink", () => {
  it("60ms 안에 들어온 것만 맡기고, 박자 맞추기만큼 옮긴다", () => {
    const host = new FakeHost();
    host.offset = 30;
    const sink = new MidiSink(host);
    sink.noteOn(1, 60, 100, 0.2);
    sink.noteOff(1, 60, 0.3);
    sink.pump();
    expect(host.sent).toEqual([]);
    host.run(180);
    expect(host.notes).toEqual(["on 1 60 @1230"]);
    host.run(100);
    expect(host.notes).toEqual(["on 1 60 @1230", "off 1 60 @1330"]);
    // 다 보냈으면 타이머도 멈춘다
    expect(host.tick).toBeUndefined();
  });

  it("두 트랙이 같은 채널에서 같은 높이를 치면 마지막 것이 끝날 때 끈다", () => {
    const host = new FakeHost();
    host.hidden = true;
    const sink = new MidiSink(host);
    sink.noteOn(1, 60, 100, 0);
    sink.noteOn(1, 60, 90, 0.1);
    sink.noteOff(1, 60, 0.2);
    sink.noteOff(1, 60, 0.3);
    expect(host.notes).toEqual(["on 1 60 @1000", "off 1 60 @1100", "on 1 60 @1100", "off 1 60 @1300"]);
  });

  it("멈추면 아직 맡기지 않은 음은 버리고, 울리는 음을 지금과 맡긴 때 뒤에 두 번 끈다", () => {
    const host = new FakeHost();
    const sink = new MidiSink(host);
    sink.noteOn(2, 60, 100, 0);
    sink.noteOn(2, 64, 100, 0.05);
    sink.noteOn(2, 67, 100, 0.2);
    sink.pump();
    host.sent = [];
    sink.silence();
    expect(host.cleared).toBe(1);
    expect(host.notes).toEqual(["off 2 60 @1000", "off 2 64 @1000", "off 2 60 @1051", "off 2 64 @1051"]);
    // 채널째 끄기: 음 끄기 123, 소리 끊기 120, 페달 64, 벤드 가운데
    expect(host.sent.filter((s) => s.at === 1051).slice(2).map((s) => s.data)).toEqual([[0xb1, 123, 0], [0xb1, 120, 0], [0xb1, 64, 0], [0xe1, 0, 64]]);
    host.run(400);
    expect(host.notes).toHaveLength(4);
  });

  it("보낸 적이 없으면 멈춰도 아무것도 보내지 않고, 모든 음 끄기는 16채널에 보낸다", () => {
    const host = new FakeHost();
    const sink = new MidiSink(host);
    sink.silence();
    expect(host.sent).toEqual([]);
    sink.panic();
    expect(new Set(host.sent.filter((s) => s.data[1] === 123).map((s) => s.data[0]! & 15)).size).toBe(16);
  });

  it("정하지 않은 음색 번호와 뱅크는 보내지 않는다", () => {
    expect(programBytes(1, {})).toEqual([]);
    expect(programBytes(2, { program: 33, bankMsb: 1 })).toEqual([[0xb1, 0, 1], [0xc1, 33]]);
    expect(bendRangeBytes(1, 12)[2]).toEqual([0xb0, 6, 12]);
    expect(bendBytes(1, 12, 12)).toEqual([0xe0, 127, 127]);
    expect(bendBytes(1, 0, 12)).toEqual([0xe0, 0, 64]);
  });

  it("재생기로 이어 보내고, 가운데서 멈추면 남는 음이 없다", () => {
    const host = new FakeHost();
    const midi = new MidiSink(host);
    const calls: string[] = [];
    const synth: LiveSink = {
      get currentTime() {
        return host.audioNow();
      },
      setPatch: (c) => void calls.push(`patch ${c}`), noteOn: (c, note) => void calls.push(`on ${c} ${note}`), noteOff: () => {}, pitchBend: () => {}, setBendRange: () => {}, silence: () => void calls.push("silence"),
    };
    const player = new LivePlayer(routeSink(synth, midi), { timers: { setInterval: () => 1, clearInterval: () => {} } });
    const s = buildSchedule(song([[n("a", [0, 1], [1, 4], 60), n("b", [1, 4], [1, 1], 62)], [n("c", [0, 1], [1, 4], 72)]]), MOBILE_PROFILE, { trackMidi: routes(["t1", { channel: 4, program: 9 }]) });
    const patches = [{ slot: 0, channel: MIDI_BASE + 4, bank: 0, program: 0, packId: "", midi: { channel: 4, program: 9 } }, { slot: 1, channel: 1, bank: 1, program: 0, packId: "a" }];
    midi.setRoutes([{ channel: 4, program: 9 }]);
    player.start(s, patches);
    host.run(800, player);
    expect(calls).toEqual(["patch 1", "on 1 72"]);
    expect(host.sent[0]!.data).toEqual([0xc3, 9]);
    expect(host.notes).toEqual(["on 4 60 @1100", "off 4 60 @1600", "on 4 62 @1600"]);
    player.stop();
    expect(host.notes.at(-1)).toMatch(/^off 4 62/);
    const count = host.notes.length;
    host.run(1000);
    expect(host.notes).toHaveLength(count);
  });
});

describe("PairClock", () => {
  it("계단처럼 늦게 읽힌 값에 흔들리지 않고, 시계가 건너뛰면 다시 잰다", () => {
    const c = new PairClock();
    expect(c.ms(1)).toBeUndefined();
    c.add(1, 5000);
    c.add(1, 5008);
    c.add(1.02, 5021);
    expect(c.ms(2)).toBe(6000);
    c.add(1.03, 9000);
    expect(c.ms(2)).toBeCloseTo(9970);
  });
});
