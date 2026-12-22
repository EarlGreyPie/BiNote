import { describe, expect, it } from "vitest";
import { add, cmp, fitTempos, meterMap, playedEnd, playedOf, playedStart, MOBILE_PROFILE, rat, tempoClock, tempoKeepPoints, toFloat, type Rat } from "@mmlce/core";
import { METER_FIXTURES } from "../../core/test/meterFixtures.js";
import { analyzeMidi, beatGrid, beatGridByDefault, instrumentRef, lossCurves, meterChanges, midiToSong, readSmf, writeSmf, type ImportPlan, type MidiAnalysis, type SmfEvent } from "../src/index.js";

// 마디별 템포 받기와 박마다 격자 (실험실 beatGrid, 설계 13장 시험)
const PPQ = 480;
const BAR = PPQ * 4;

/** 고정된 씨앗의 난수 (시험마다 같은 곡) */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** 마디마다 템포 하나 (4/4). tick → 초, 초 → tick(소수) */
function tempoMap(bpms: readonly number[]) {
  const us = bpms.map((b) => Math.round(60_000_000 / b));
  const barSeconds = us.map((u) => (u * 4) / 1e6);
  const startSec = [0];
  for (const s of barSeconds) startSec.push(startSec.at(-1)! + s);
  const sec = (tick: number) => {
    const bar = Math.min(us.length - 1, Math.floor(tick / BAR));
    return startSec[bar]! + ((tick - bar * BAR) * us[bar]!) / PPQ / 1e6;
  };
  const tickOf = (seconds: number) => {
    let bar = 0;
    while (bar < us.length - 1 && startSec[bar + 1]! <= seconds) bar++;
    return bar * BAR + ((seconds - startSec[bar]!) * 1e6 * PPQ) / us[bar]!;
  };
  return { us, sec, tickOf };
}

function plan(analysis: MidiAnalysis, extra: Partial<ImportPlan> = {}): ImportPlan {
  return {
    players: [{ name: "p", instrument: instrumentRef("piano"), parts: analysis.parts.map((p) => p.id), chords: 3, preset: "outer" }],
    quantize: { grid: "beat" },
    fill: false,
    merge: false,
    attenuate: false,
    ...extra,
  };
}

const PATTERNS = {
  straight: [rat(0), rat(1, 2)],
  swing: [rat(0), rat(2, 3)],
  triplet: [rat(0), rat(1, 3), rat(2, 3)],
  sixteenth: [rat(0), rat(1, 4), rat(1, 2), rat(3, 4)],
} as const;

/** 흔들린 템포(마디마다 ±3%)와 흔들린 음(±20 ms)으로 만든 사람 연주 같은 MIDI. expected = 음마다 맞는 자리 (온음표 단위) */
function humanSong(bars: number, seed: number, options: { jitter?: number; status?: string } = {}) {
  const rnd = random(seed);
  const bpms = Array.from({ length: bars }, () => 120 * (1 + (rnd() * 2 - 1) * 0.03));
  const map = tempoMap(bpms);
  const kinds = Object.keys(PATTERNS) as (keyof typeof PATTERNS)[];
  const events: SmfEvent[] = [{ tick: 0, type: "timeSig", beats: 4, unit: 4 }];
  if (options.status) events.push({ tick: 0, type: "text", text: options.status });
  map.us.forEach((u, i) => events.push({ tick: i * BAR, type: "tempo", usPerQuarter: u }));
  const expected: { at: Rat; pitch: number }[] = [];
  let pitch = 40;
  for (let beat = 0; beat < bars * 4; beat++) {
    const kind = kinds[Math.floor(rnd() * kinds.length)]!;
    for (const f of PATTERNS[kind]) {
      const ideal = beat * PPQ + toFloat(f) * PPQ;
      const jitter = (rnd() * 2 - 1) * (options.jitter ?? 0.02);
      const tick = Math.max(0, Math.round(map.tickOf(map.sec(ideal) + jitter)));
      pitch = pitch >= 80 ? 40 : pitch + 1;
      events.push({ tick, type: "noteOn", channel: 0, pitch, velocity: 90 });
      events.push({ tick: tick + 100, type: "noteOff", channel: 0, pitch });
      expected.push({ at: add(rat(beat, 4), rat(f.n, f.d * 4)), pitch });
    }
  }
  const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
  return { analysis, expected, bpms };
}

describe("Basic Scriptor 상태 글 읽기", () => {
  it("0번 트랙 텍스트(FF 01)의 kind=·pedal=을 읽는다", () => {
    const { analysis } = humanSong(2, 1, { status: "BS tempo kind=variable pedal=cc64" });
    expect(analysis.bs).toEqual({ kind: "variable", pedal: "cc64" });
  });

  it("텍스트가 없으면 bs가 없고, 다른 글의 낱말 일부(mykind=)는 읽지 않는다", () => {
    expect(humanSong(1, 1).analysis.bs).toBeUndefined();
    expect(humanSong(1, 1, { status: "mykind=variable" }).analysis.bs).toBeUndefined();
  });

  it("마커로 온 상태 글은 dropBsStatus일 때만 곡 마커에서 빠진다", () => {
    const events: SmfEvent[] = [
      { tick: 0, type: "marker", text: "kind=variable" },
      { tick: 0, type: "marker", text: "Intro" },
      { tick: 0, type: "noteOn", channel: 0, pitch: 60, velocity: 90 },
      { tick: 240, type: "noteOff", channel: 0, pitch: 60 },
    ];
    const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    expect(analysis.bs).toEqual({ kind: "variable", markerLabels: ["kind=variable"] });
    const labels = (p: ImportPlan) => midiToSong(analysis, p, MOBILE_PROFILE).song.markers.map((m) => m.label);
    expect(labels(plan(analysis, { quantize: { grid: 16 } }))).toEqual(["kind=variable", "Intro"]);
    expect(labels(plan(analysis, { quantize: { grid: 16 }, dropBsStatus: true }))).toEqual(["Intro"]);
  });

  it("텍스트 이벤트는 쓰고 다시 읽어도 같다", () => {
    const smf = readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [{ tick: 0, type: "text", text: "kind=variable" }] }] }));
    expect(smf.tracks[0]!.events).toEqual([{ tick: 0, type: "text", text: "kind=variable" }]);
  });
});

describe("템포 받기: 오차 묶기", () => {
  const bars = 200;
  const rnd = random(7);
  const bpms = Array.from({ length: bars }, () => 120 * (1 + (rnd() * 2 - 1) * 0.03));
  const received = bpms.map((bpm, i) => ({ at: rat(i), bpm }));
  const keep = Array.from({ length: bars + 1 }, (_, i) => rat(i));

  it("모든 마디선이 허용 오차 안이거나 넘은 자리 목록에 있고, 곡 끝까지 오차가 쌓이지 않는다", () => {
    for (const ms of [20, 30, 50]) {
      const fit = fitTempos(received, keep, { tolerance: ms / 1000, range: MOBILE_PROFILE.tempo });
      expect(fit.tempo.every((e) => Number.isInteger(e.bpm))).toBe(true);
      // 한 자리도 못 가는 곳만 넘을 수 있고, 그때도 조금만 넘는다
      expect(fit.maxError).toBeLessThan((ms + 10) / 1000);
      expect(fit.tempo.length).toBeLessThan(bars);
    }
  });

  it("허용 오차가 클수록 템포 수가 준다", () => {
    const counts = [20, 30, 50].map((ms) => fitTempos(received, keep, { tolerance: ms / 1000, range: MOBILE_PROFILE.tempo }).tempo.length);
    expect(counts[0]).toBeGreaterThanOrEqual(counts[1]!);
    expect(counts[1]).toBeGreaterThanOrEqual(counts[2]!);
  });

  it("범위 밖 템포는 범위 끝 값이 되고 넘은 자리에 나온다", () => {
    const fast = [{ at: rat(0), bpm: 120 }, { at: rat(2), bpm: 300 }, { at: rat(4), bpm: 120 }];
    const fit = fitTempos(fast, Array.from({ length: 7 }, (_, i) => rat(i)), { tolerance: 0.03, range: MOBILE_PROFILE.tempo });
    expect(fit.tempo).toContainEqual({ at: rat(2), bpm: MOBILE_PROFILE.tempo.max });
    expect(fit.over.length).toBeGreaterThan(0);
  });

  it("가져오기: 오차 묶기는 하나씩 반올림보다 템포가 적고 마디선이 덜 밀린다", () => {
    const { analysis } = humanSong(48, 3);
    const round = midiToSong(analysis, plan(analysis, { tempoFit: { mode: "round", toleranceMs: 30 } }), MOBILE_PROFILE);
    const fit = midiToSong(analysis, plan(analysis, { tempoFit: { mode: "fit", toleranceMs: 30 } }), MOBILE_PROFILE);
    expect(fit.tempoFit!.after).toBeLessThan(round.tempoFit!.after);
    expect(fit.tempoFit!.before).toBe(48);
    expect(fit.tempoFit!.maxErrorMs).toBeLessThan(40);
    // 음 자리는 템포 방식과 상관없다 (박 자리는 받은 템포로 먼저 정한다)
    const starts = (r: typeof fit) => r.song.tracks.flatMap((t) => t.notes.map((n) => `${n.start.n}/${n.start.d}:${n.pitch}`)).sort();
    expect(starts(fit)).toEqual(starts(round));
  });

  it("정수 템포만 있는 파일은 두 방식과 지금 가져오기가 같다", () => {
    const events: SmfEvent[] = [
      { tick: 0, type: "tempo", usPerQuarter: 500_000 },
      { tick: BAR, type: "tempo", usPerQuarter: Math.round(60_000_000 / 125) },
      { tick: 0, type: "noteOn", channel: 0, pitch: 60, velocity: 90 },
      { tick: BAR * 2, type: "noteOff", channel: 0, pitch: 60 },
    ];
    const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    const base = midiToSong(analysis, plan(analysis, { quantize: { grid: 16 } }), MOBILE_PROFILE);
    const fit = midiToSong(analysis, plan(analysis, { quantize: { grid: 16 }, tempoFit: { mode: "fit", toleranceMs: 30 } }), MOBILE_PROFILE);
    expect(fit.song.tempo).toEqual(base.song.tempo);
    expect(fit.tempoFit).toBeUndefined();
  });
});

describe("박마다 격자", () => {
  it("곧은 8분·2:1 스윙·셋잇단·16분 박이 섞이고 음마다 ±20 ms 흔들려도 박마다 맞는 칸으로 붙는다", () => {
    const { analysis, expected } = humanSong(32, 11);
    const result = midiToSong(analysis, plan(analysis), MOBILE_PROFILE);
    const got = new Map(result.song.tracks.flatMap((t) => t.notes).map((n) => [`${n.pitch}@${n.start.n}/${n.start.d}`, n]));
    const hit = expected.filter((e) => got.has(`${e.pitch}@${e.at.n}/${e.at.d}`)).length;
    expect(hit / expected.length).toBeGreaterThan(0.95);
    // 음 수는 같은 트랙 같은 높이 같은 자리로 합쳐진 수만큼만 준다
    const total = result.song.tracks.reduce((s, t) => s + t.notes.length, 0);
    expect(total).toBe(expected.length - result.merged);
    const counts = result.beatGrid!.counts;
    expect((counts[2] ?? 0) + (counts[3] ?? 0) + (counts[4] ?? 0)).toBeGreaterThan(100);
    expect(result.beatGrid!.medianMoveMs).toBeLessThan(25);
  });

  it("곡 중간 3/8·5/4 마디 뒤에도 박을 마디선부터 센다", () => {
    // 4/4 한 마디, 3/8 한 마디, 4/4 두 마디. 3/8 뒤 마디의 둘째 8분음표 자리에 음
    const sigs: SmfEvent[] = [
      { tick: 0, type: "timeSig", beats: 4, unit: 4 },
      { tick: BAR, type: "timeSig", beats: 3, unit: 8 },
      { tick: BAR + 720, type: "timeSig", beats: 5, unit: 4 },
      { tick: BAR + 720 + PPQ * 5, type: "timeSig", beats: 4, unit: 4 },
    ];
    const bar3 = BAR + 720;
    const bar4 = bar3 + PPQ * 5;
    const notes: SmfEvent[] = [];
    const put = (tick: number, pitch: number) => notes.push({ tick, type: "noteOn", channel: 0, pitch, velocity: 90 }, { tick: tick + 60, type: "noteOff", channel: 0, pitch });
    put(0, 60);
    put(bar3 + 240 + 12, 62); // 5/4 마디 첫 박 + 8분, 약간 늦게
    put(bar4 + 240 - 12, 64); // 4/4 마디 첫 박 + 8분, 약간 이르게
    put(bar4 + PPQ + 160 + 8, 65); // 둘째 박 셋잇단 첫 자리
    put(bar4 + PPQ + 320 - 8, 66);
    const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [...sigs, ...notes] }] })));
    const song = midiToSong(analysis, plan(analysis), MOBILE_PROFILE).song;
    const at = (pitch: number) => song.tracks.flatMap((t) => t.notes).find((n) => n.pitch === pitch)!.start;
    const whole = (tick: number) => rat(tick, BAR);
    expect(cmp(at(62), whole(bar3 + 240))).toBe(0);
    expect(cmp(at(64), whole(bar4 + 240))).toBe(0);
    expect(cmp(at(65), whole(bar4 + PPQ + 160))).toBe(0);
    expect(cmp(at(66), whole(bar4 + PPQ + 320))).toBe(0);
    expect(song.timeSig.map((s) => `${s.beats}/${s.unit}`)).toEqual(["4/4", "3/8", "5/4", "4/4"]);
    expect(meterChanges(song).count).toBe(3);
  });

  it("다시 맞추기: 박마다 고른 칸 길이를 자리마다 돌려준다 (셋잇단 박은 1/12, 음 없는 박은 8분)", () => {
    const b = beatGrid(meterMap([{ at: rat(0), beats: 4, unit: 4 }]), tempoClock([{ at: rat(0), bpm: 120 }]));
    b.choose([0, 1, 2].map((i) => ({ at: rat(i, 12) })));
    expect(cmp(b.cellAt(rat(1, 24)), rat(1, 12))).toBe(0);
    expect(cmp(b.snap(rat(1, 12)), rat(1, 12))).toBe(0);
    expect(cmp(b.cellAt(rat(5, 8)), rat(1, 8))).toBe(0);
  });

  it("온음표 둘보다 긴 마디(16/4)에서도 박을 끝없이 센다 (박 목록의 끝이 없다)", () => {
    const b = beatGrid(meterMap([{ at: rat(0), beats: 16, unit: 4 }]), tempoClock([{ at: rat(0), bpm: 120 }]));
    b.choose([{ at: rat(1) }]);
    expect(cmp(b.snap(rat(1)), rat(1))).toBe(0);
    expect(cmp(b.snap(rat(9, 8)), rat(9, 8))).toBe(0);
  });

  it("격자 길이는 모두 게임 한도(가장 짧은 음표) 안이다", () => {
    const { analysis } = humanSong(8, 5);
    const song = midiToSong(analysis, plan(analysis), MOBILE_PROFILE).song;
    for (const n of song.tracks.flatMap((t) => t.notes)) {
      expect(96 % n.start.d === 0 || 64 % n.start.d === 0).toBe(true);
    }
  });
});

const STATUS = "basic_scriptor:timing contract=1.5 kind=variable tempo_status=rejected detected_bpm=123.6136 octave_shift=+0 meter_source=downbeats anchor=none pickup_ticks=0 anacrusis=no bars=beats pedal=cc64 grid=none";

/**
 * Basic Scriptor 계약 1.5 모양의 마디별 템포 MIDI: tick 0에 상태 글·첫(짧은) 박자표·BS:pickup, 마디마다 소수 템포,
 * 한 박 = 박자표 분모 한 칸 (n/4는 4분음표, 4/8은 8분음표). 음은 박마다 곧은·스윙·셋잇단 가운데 하나에 ±15 ms
 */
function bsSong(options: { pickup: readonly [number, number]; beats: number; unit: number; bars: number; bpm: number; seed: number }) {
  const rnd = random(options.seed);
  const beatTicks = BAR / options.unit;
  const pickupTicks = (BAR * options.pickup[0]) / options.pickup[1];
  const events: SmfEvent[] = [
    { tick: 0, type: "text", text: STATUS },
    { tick: 0, type: "timeSig", beats: options.pickup[0], unit: options.pickup[1] },
    { tick: 0, type: "marker", text: "BS:pickup" },
    { tick: pickupTicks, type: "timeSig", beats: options.beats, unit: options.unit },
  ];
  // 구간 [tick, 초, µs]
  const segments: { tick: number; sec: number; us: number }[] = [];
  const addTempo = (tick: number, bpm: number) => {
    const us = Math.round(60_000_000 / bpm);
    const last = segments.at(-1);
    const sec = last ? last.sec + ((tick - last.tick) * last.us) / PPQ / 1e6 : 0;
    segments.push({ tick, sec, us });
    events.push({ tick, type: "tempo", usPerQuarter: us });
  };
  addTempo(0, options.bpm);
  for (let b = 0; b < options.bars; b++) addTempo(pickupTicks + b * beatTicks * options.beats, options.bpm * (1 + (rnd() * 2 - 1) * 0.04));
  const segOf = (tick: number) => [...segments].reverse().find((g) => g.tick <= tick)!;
  const sec = (tick: number) => {
    const g = segOf(tick);
    return g.sec + ((tick - g.tick) * g.us) / PPQ / 1e6;
  };
  const tickOf = (seconds: number) => {
    const g = [...segments].reverse().find((x) => x.sec <= seconds)!;
    return g.tick + ((seconds - g.sec) * 1e6 * PPQ) / g.us;
  };
  // 박마다 한 높이 (BS 시험 파일처럼): 빠른 곡에서 한 박을 넷으로 친 같은 음이 합쳐지지 않아야 한다
  const patterns = [PATTERNS.straight, PATTERNS.swing, PATTERNS.triplet, PATTERNS.sixteenth];
  const expected: { at: Rat; pitch: number }[] = [];
  let pitch = 50;
  for (let beat = 0; beat < options.bars * options.beats; beat++) {
    pitch = pitch >= 80 ? 50 : pitch + 1;
    for (const f of patterns[Math.floor(rnd() * patterns.length)]!) {
      const ideal = pickupTicks + beat * beatTicks + toFloat(f) * beatTicks;
      const tick = Math.round(tickOf(sec(ideal) + (rnd() * 2 - 1) * 0.015));
      events.push({ tick, type: "noteOn", channel: 0, pitch, velocity: 90 }, { tick: tick + 40, type: "noteOff", channel: 0, pitch });
      expected.push({ at: add(rat(options.pickup[0], options.pickup[1]), rat(beat * f.d + f.n, f.d * options.unit)), pitch });
    }
  }
  return { analysis: analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] }))), expected };
}

describe("Basic Scriptor 계약 1.5 파일", () => {
  it("상태 글 한 줄에서 kind·bars·pedal·grid를 읽고, bars=beats일 때만 처음부터 켠다", () => {
    const { analysis } = bsSong({ pickup: [39, 64], beats: 3, unit: 4, bars: 2, bpm: 125, seed: 1 });
    expect(analysis.bs).toEqual({ kind: "variable", pedal: "cc64", bars: "beats", grid: "none" });
    expect(analysis.pickup).toBe(true);
    expect(beatGridByDefault(analysis.bs)).toBe(true);
    expect(beatGridByDefault({ kind: "variable", bars: "score" })).toBe(false);
    expect(beatGridByDefault({ kind: "variable" })).toBe(true);
    expect(beatGridByDefault({ kind: "reference", bars: "beats" })).toBe(false);
    expect(beatGridByDefault(undefined)).toBe(false);
  });

  it("39/64 못갖춘마디 + 3/4 왈츠: 박을 본 마디선부터 세고 곧은·스윙·셋잇단 박이 맞는다", () => {
    const { analysis, expected } = bsSong({ pickup: [39, 64], beats: 3, unit: 4, bars: 24, bpm: 125, seed: 21 });
    const result = midiToSong(analysis, plan(analysis, { tempoFit: { mode: "fit", toleranceMs: 30 } }), MOBILE_PROFILE);
    const got = new Set(result.song.tracks.flatMap((t) => t.notes).map((n) => `${n.pitch}@${n.start.n}/${n.start.d}`));
    const hit = expected.filter((e) => got.has(`${e.pitch}@${e.at.n}/${e.at.d}`)).length;
    expect(hit / expected.length).toBeGreaterThan(0.95);
    expect(result.song.timeSig[0]).toMatchObject({ beats: 39, unit: 64, pickup: true });
    expect(result.tempoFit!.after).toBeLessThan(result.tempoFit!.before);
    expect(result.tempoFit!.maxErrorMs).toBeLessThan(40);
  });

  it("4/8(한 박이 8분음표인 빠른 곡): 박을 8분음표로 끊는다", () => {
    const { analysis, expected } = bsSong({ pickup: [21, 32], beats: 4, unit: 8, bars: 16, bpm: 140, seed: 5 });
    const result = midiToSong(analysis, plan(analysis), MOBILE_PROFILE);
    const got = new Set(result.song.tracks.flatMap((t) => t.notes).map((n) => `${n.pitch}@${n.start.n}/${n.start.d}`));
    const hit = expected.filter((e) => got.has(`${e.pitch}@${e.at.n}/${e.at.d}`)).length;
    expect(hit / expected.length).toBeGreaterThan(0.95);
    // 한 박을 넷으로 친 같은 음이 셋잇단 칸으로 모여 합쳐지지 않는다
    expect(result.song.tracks.reduce((s, t) => s + t.notes.length, 0)).toBe(expected.length);
  });
});

describe("연주 시각 남기기 (keepPlayed, 설계 6장)", () => {
  it("칸에 맞춘 음마다 받은 시작·끝을 어긋난 양으로 남기고, 연주 시작 = 받은 시작이다 (못갖춘마디 당김 포함)", () => {
    const { analysis } = bsSong({ pickup: [39, 64], beats: 3, unit: 4, bars: 4, bpm: 125, seed: 3 });
    const kept = midiToSong(analysis, plan(analysis, { keepPlayed: true }), MOBILE_PROFILE).song;
    const notes = kept.tracks.flatMap((t) => t.notes);
    expect(notes.some((n) => n.played)).toBe(true);
    // 높이가 박마다 하나라 같은 높이 첫 음끼리 견준다: 받은 시작 = 지금 시작 + dStart
    const raw = analysis.parts.flatMap((p) => p.notes);
    for (const n of notes.filter((x) => x.played)) {
      const at = add(n.start, n.played!.dStart);
      expect(raw.some((r) => r.pitch === n.pitch && cmp(r.start, at) === 0)).toBe(true);
    }
    // 끄면(기본) 아무것도 남기지 않는다
    expect(midiToSong(analysis, plan(analysis), MOBILE_PROFILE).song.tracks.flatMap((t) => t.notes).some((n) => n.played)).toBe(false);
  });

  it("상태 글이 grid=beat인 파일은 이미 격자에 붙어 있어 남기지 않는다", () => {
    const { analysis } = bsSong({ pickup: [39, 64], beats: 3, unit: 4, bars: 2, bpm: 125, seed: 4 });
    const beatFile: MidiAnalysis = { ...analysis, bs: { ...analysis.bs, grid: "beat" } };
    expect(midiToSong(beatFile, plan(beatFile, { keepPlayed: true }), MOBILE_PROFILE).song.tracks.flatMap((t) => t.notes).some((n) => n.played)).toBe(false);
  });

  it("보통 격자(16분)로 가져와도 남긴다. 칸에 딱 맞는 음은 적지 않는다", () => {
    const events: SmfEvent[] = [
      { tick: 0, type: "noteOn", channel: 0, pitch: 60, velocity: 90 },
      { tick: 240, type: "noteOff", channel: 0, pitch: 60 },
      { tick: 250, type: "noteOn", channel: 0, pitch: 62, velocity: 90 },
      { tick: 470, type: "noteOff", channel: 0, pitch: 62 },
    ];
    const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    const notes = midiToSong(analysis, plan(analysis, { quantize: { grid: 16 }, keepPlayed: true }), MOBILE_PROFILE).song.tracks.flatMap((t) => t.notes);
    const a = notes.find((n) => n.pitch === 60)!;
    const b = notes.find((n) => n.pitch === 62)!;
    expect(playedOf(a)).toBeUndefined();
    expect(b.start).toEqual(rat(1, 8));
    expect(b.played).toEqual({ dStart: rat(10, PPQ * 4), dEnd: rat(-10, PPQ * 4), of: b.id });
  });

  it("게임 길이로 적으려고 자리·길이를 다듬은 음도 받은 시작·끝이 그대로다", () => {
    // Codex(#528)의 본보기와, 박마다 칸이 섞이는 무작위 연주. 높이가 모두 달라 높이로 짝짓는다
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const songs: [number, number][][] = [[[178, 141], [391, 47], [1166, 97], [1538, 92]]];
    for (let k = 0; k < 60; k++) {
      let at = 0;
      songs.push(Array.from({ length: 12 }, () => {
        const start = at + rnd(120);
        const dur = 40 + rnd(400);
        at = start + dur;
        return [start, dur];
      }));
    }
    let fitted = 0;
    for (const list of songs) {
      const events: SmfEvent[] = list.flatMap(([tick, dur], i) => [
        { tick, type: "noteOn", channel: 0, pitch: 48 + i, velocity: 90 },
        { tick: tick + dur, type: "noteOff", channel: 0, pitch: 48 + i },
      ]);
      const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
      const notes = midiToSong(analysis, plan(analysis, { quantize: { grid: 16 }, fill: false, merge: false, keepPlayed: true }), MOBILE_PROFILE).song.tracks.flatMap((t) => t.notes);
      for (const n of notes) {
        const [tick, dur] = list[n.pitch - 48]!;
        expect([playedStart(n), playedEnd(n)]).toEqual([rat(tick, PPQ * 4), rat(tick + dur, PPQ * 4)]);
        if ((n.start.d % 5 === 0) || (n.dur.d % 5 === 0)) fitted++;
      }
    }
    expect(fitted).toBeGreaterThan(0);
  });
});

describe("박자표 본보기 (재설계 9장 METER_FIXTURES): 박마다 격자로 가져오기", () => {
  for (const f of METER_FIXTURES) {
    it(`${f.name}: 박 시작마다 친 음이 모두 제자리에 붙는다 (마지막 마디까지)`, () => {
      const map = meterMap(f.timeSig);
      const tickOf = (at: Rat) => (at.n * BAR) / at.d;
      const events: SmfEvent[] = f.timeSig.map((s) => ({ tick: tickOf(s.at), type: "timeSig", beats: s.beats, unit: s.unit }));
      // 못갖춘마디는 Basic Scriptor처럼 BS:pickup 마커로 알린다
      if (f.timeSig[0]?.pickup) events.push({ tick: 0, type: "marker", text: "BS:pickup" });
      const starts = map.beats(rat(0), f.end).filter((b) => cmp(b.start, f.end) < 0).map((b) => b.start);
      starts.forEach((at, i) => {
        const pitch = 40 + (i % 40);
        events.push({ tick: tickOf(at), type: "noteOn", channel: 0, pitch, velocity: 90 }, { tick: tickOf(at) + 60, type: "noteOff", channel: 0, pitch });
      });
      const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
      const notes = midiToSong(analysis, plan(analysis), MOBILE_PROFILE).song.tracks.flatMap((t) => t.notes);
      expect(notes.map((n) => `${n.start.n}/${n.start.d}`).sort()).toEqual(starts.map((at) => `${at.n}/${at.d}`).sort());
    });
  }
});

describe("Codex 지적 (beta.12 통합 점검 #508)", () => {
  it("1차: 4/4, 템포 120.2와 60.2, 곡 끝 7/4 (마디 중간에서 끝남): 마지막 구간 템포가 남고 오차 보고가 맞다", () => {
    const events: SmfEvent[] = [
      { tick: 0, type: "timeSig", beats: 4, unit: 4 },
      { tick: 0, type: "tempo", usPerQuarter: Math.round(60_000_000 / 120.2) },
      { tick: BAR, type: "tempo", usPerQuarter: Math.round(60_000_000 / 60.2) },
      { tick: 0, type: "noteOn", channel: 0, pitch: 60, velocity: 90 },
      { tick: BAR + PPQ * 3, type: "noteOff", channel: 0, pitch: 60 },
    ];
    const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    expect(tempoKeepPoints(meterMap(analysis.timeSig), analysis.tempo, rat(7, 4)).map(toFloat)).toEqual([0, 1, 1.75]);
    for (const mode of ["fit", "round"] as const) {
      const r = midiToSong(analysis, plan(analysis, { quantize: { grid: 16 }, tempoFit: { mode, toleranceMs: 30 } }), MOBILE_PROFILE);
      expect(r.song.tempo.map((t) => [toFloat(t.at), t.bpm])).toEqual([
        [0, 120],
        [1, 60],
      ]);
      // 곡 끝(7/4)이 받은 시각과 어긋나는 양: 120 대신 120.2로 한 마디, 60 대신 60.2로 3/4 마디
      const clock = tempoClock(analysis.tempo);
      const expectedMs = Math.abs(2 + 3 - clock(rat(7, 4))) * 1000;
      expect(r.tempoFit!.maxErrorMs).toBeCloseTo(expectedMs, 6);
      expect(r.tempoFit!.over.count).toBe(0);
    }
  });

  it("2차: 16/4 곡에서 자리 1(5번째 박)의 음이 제자리에 남는다", () => {
    const events: SmfEvent[] = [{ tick: 0, type: "timeSig", beats: 16, unit: 4 }];
    for (const [tick, pitch] of [
      [0, 60],
      [BAR, 62],
      [BAR * 3 + PPQ, 64],
    ] as const)
      events.push({ tick, type: "noteOn", channel: 0, pitch, velocity: 90 }, { tick: tick + PPQ / 2, type: "noteOff", channel: 0, pitch });
    const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    const notes = midiToSong(analysis, plan(analysis), MOBILE_PROFILE).song.tracks.flatMap((t) => t.notes);
    const at = (pitch: number) => notes.find((n) => n.pitch === pitch)!.start;
    expect(at(62)).toEqual(rat(1));
    expect(at(64)).toEqual(rat(13, 4));
  });
});

describe("Codex beta.13 통합 1차 (#528)", () => {
  it("박마다 격자로 가져올 때 화음 손실 어림(lossCurves)도 박마다 격자로 맞춘 음으로 잰다", () => {
    // 6/8, 200 BPM: 높이가 다른 두 음이 틱 0과 60에서 80틱씩. 박마다 격자에서는 같은 칸으로 모여 1성부면 한 음이 빠진다
    const events: SmfEvent[] = [
      { tick: 0, type: "timeSig", beats: 6, unit: 8 },
      { tick: 0, type: "tempo", usPerQuarter: Math.round(60_000_000 / 200) },
      { tick: 0, type: "noteOn", channel: 0, pitch: 60, velocity: 90 },
      { tick: 80, type: "noteOff", channel: 0, pitch: 60 },
      { tick: 60, type: "noteOn", channel: 0, pitch: 64, velocity: 90 },
      { tick: 140, type: "noteOff", channel: 0, pitch: 64 },
    ];
    const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    const p = plan(analysis, { players: [{ name: "p", instrument: instrumentRef("piano"), parts: analysis.parts.map((x) => x.id), chords: 1, preset: "outer" }] });
    const imported = midiToSong(analysis, p, MOBILE_PROFILE).song.tracks.flatMap((t) => t.notes).length;
    const curve = lossCurves(analysis, p, MOBILE_PROFILE)[0]!;
    expect(curve.notes - curve.lost[1]!).toBe(imported);
    expect(curve.lost[1]).toBe(1);
  });
});
