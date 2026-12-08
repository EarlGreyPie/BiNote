import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, INSTRUMENTS, sampleSecondsAt, soundingRangeOf, timbreBoundaries } from "@mmlce/core";
import { BasicSoundBank } from "spessasynth_core";
import { loadSoundBank, SoundPackRegistry, type PresetSource } from "../src/index.js";

const fury: PresetSource = {
  presets: [
    { program: 21, bankMSB: 0, name: "Piano" },
    { program: 30, bankMSB: 0, name: "guitar" },
    { program: 77, bankMSB: 0, name: "unknown thing" },
  ],
};
const basic: PresetSource = {
  presets: [
    { program: 21, bankMSB: 0, name: "Piano" },
    { program: 40, bankMSB: 0, name: "Folk Guitar" },
    { program: 43, bankMSB: 0, name: "Gramophone" },
    { program: 77, bankMSB: 0, name: "Xylophone" },
  ],
};

const SF3 = new URL("../../../apps/web/public/sounds/binote-basic.sf3", import.meta.url);

describe("기본 소리 팩", () => {
  it("올린 팩이 갖고 있는 악기는 기본 소리로 내지 않는다", () => {
    const r = new SoundPackRegistry();
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    r.add("fury", "Fury v1.02.dls", fury);
    expect(r.list.map((p) => p.id)).toEqual(["fury", "basic"]);
    expect(r.resolve("piano")).toMatchObject({ packId: "fury" });
    expect(r.resolve("folk-guitar")).toMatchObject({ packId: "fury" });
  });

  it("팩에 없는 악기만 기본 소리로 채운다", () => {
    const r = new SoundPackRegistry();
    r.add("fury", "Fury v1.02.dls", fury);
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    expect(r.resolve("gramophone")).toMatchObject({ packId: "basic", program: 43 });
    expect(r.isBasic("basic")).toBe(true);
    expect(r.isBasic("fury")).toBe(false);
  });

  it("번호로만 아는 악기에는 대답하지 않는다 (.2·.3 번호 포함)", () => {
    const r = new SoundPackRegistry();
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    expect(r.resolve("mabi:21")).toBeUndefined();
    expect(r.resolve("mabi:1045")).toBeUndefined();
    expect(r.resolve("mabi:77")).toBeUndefined();
    // 알지 못하는 이름 + 번호도 번호로는 찾지 않는다
    expect(r.resolve("something", 43)).toBeUndefined();
    // 사용자 팩은 그대로 번호로 찾는다
    r.add("fury", "Fury v1.02.dls", fury);
    expect(r.resolve("mabi:77")).toMatchObject({ packId: "fury", program: 77 });
  });

  it("순서를 바꿔도 맨 끝에 남는다", () => {
    const r = new SoundPackRegistry();
    r.add("fury", "Fury v1.02.dls", fury);
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    r.add("muse", "Harmonic Muse v0.25.dls", { presets: [{ program: 21, bankMSB: 0, name: "Piano" }] });
    expect(r.list.map((p) => p.id)).toEqual(["fury", "muse", "basic"]);
    r.setOrder(["basic", "muse", "fury"]);
    expect(r.list.map((p) => p.id)).toEqual(["muse", "fury", "basic"]);
    expect(r.resolve("piano")).toMatchObject({ packId: "muse" });
  });

  it("트랙에서 기본 소리를 고르면 이름으로 찾는 악기는 기본 소리로 듣는다", () => {
    const r = new SoundPackRegistry();
    r.add("fury", "Fury v1.02.dls", fury);
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    expect(r.resolve("piano", undefined, "basic")).toMatchObject({ packId: "basic" });
    expect(r.resolve("mabi:21", undefined, "basic")).toMatchObject({ packId: "fury" });
  });

  it("만든 파일: 3 MB 이하이고 게임 악기 15개가 모두 이름으로 찾아진다", () => {
    expect(statSync(SF3).size).toBeLessThanOrEqual(3 * 1024 * 1024);
    const bytes = readFileSync(SF3);
    const bank = loadSoundBank(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const r = new SoundPackRegistry();
    r.add("basic", "binote-basic.sf3", { presets: bank.presets }, { basic: true });
    expect(INSTRUMENTS).toHaveLength(15);
    for (const inst of INSTRUMENTS) expect(r.resolve(inst.id), inst.id).toMatchObject({ packId: "basic", canonical: inst.id });
    // 공통 표에 번호가 있는 악기는 같은 번호로 둔다
    for (const inst of INSTRUMENTS) if (inst.program !== undefined) expect(r.resolve(inst.id)?.program, inst.id).toBe(inst.program);
  });
});

/** 샘플 앞부분에서 freq Hz 성분의 세기 (Goertzel) */
function energyAt(data: Float32Array, rate: number, freq: number, seconds = 0.25): number {
  const n = Math.min(data.length, Math.round(seconds * rate));
  const k = 2 * Math.cos((2 * Math.PI * freq) / rate);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const s0 = data[i]! + k * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - k * s1 * s2;
}

describe("기본 소리 2판: 게임처럼 구간마다 샘플 하나", () => {
  const bytes = readFileSync(SF3);
  const bank = loadSoundBank(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const registry = new SoundPackRegistry();
  registry.add("basic", "binote-basic.sf3", { presets: bank.presets }, { basic: true });
  const zonesOf = (canonical: string) => {
    const program = registry.resolve(canonical)?.program;
    const preset = bank.presets.find((p) => p.program === program && p.bankMSB === 0)!;
    expect(preset.zones, canonical).toHaveLength(1);
    return preset.zones[0]!.instrument.zones;
  };
  const P = DEFAULT_PROFILE;

  it("음이 있는 악기마다 영역 시작이 프로필 음색 경계(음역 안)와 같다. 프로필을 바꾸면 소리 파일을 다시 만들어야 한다", () => {
    const pitched = Object.keys(P.sampleSeconds);
    expect(pitched).toHaveLength(13);
    for (const canonical of pitched) {
      const range = soundingRangeOf(P, canonical);
      const zones = zonesOf(canonical);
      const cuts = timbreBoundaries(P, canonical).filter((x) => x > range.low && x <= range.high);
      expect(zones.map((z) => z.keyRange.min), canonical).toEqual([0, ...cuts]);
      // 빈틈 없이 이어지고 맨 위는 127까지 (접힘은 앱이 한다)
      expect(zones.map((z) => z.keyRange.max), canonical).toEqual([...cuts.map((c) => c - 1), 127]);
      // 영역마다 다른 샘플 하나
      expect(new Set(zones.map((z) => z.sample.name)).size, canonical).toBe(zones.length);
    }
  });

  // SoundFont 2.04 생성기 번호
  const SAMPLE_MODES = 54;
  const RELEASE_VOL_ENV = 38;

  it("모든 영역이 반복 없이 한 번만 울리고 릴리스는 0.12초", () => {
    for (const inst of bank.instruments)
      for (const z of inst.zones) {
        expect(z.getGenerator(SAMPLE_MODES, 0), `${inst.name} ${z.sample.name}`).toBe(0);
        expect(z.getGenerator(RELEASE_VOL_ENV, 0), `${inst.name} ${z.sample.name}`).toBe(Math.round(1200 * Math.log2(0.12)));
      }
  });

  it("실로폰·오르골은 적은 높이보다 한 옥타브 위로 소리 난다 (프로필 soundingOctave)", async () => {
    await BasicSoundBank.isSF3DecoderReady;
    for (const canonical of ["xylophone", "music-box"]) {
      expect(P.soundingOctave[canonical]).toBe(1);
      for (const z of zonesOf(canonical)) {
        const s = z.sample;
        const written = 440 * 2 ** ((s.originalKey - 69) / 12);
        const data = s.getAudioData();
        expect(energyAt(data, s.sampleRate, written * 2), `${canonical} ${s.name}`).toBeGreaterThan(20 * energyAt(data, s.sampleRate, written));
      }
    }
  });

  // 기타 원본(HD28)은 높은 음일수록 녹음이 짧아 프로필 길이보다 일찍 끝날 수 있다. 나머지(피아노·합성음)는 프로필 길이 그대로 만든다
  const SHORT_SOURCE = new Set(["folk-guitar", "lute", "mandolin", "harp"]);

  it("샘플 길이가 그 영역의 프로필 샘플 길이와 같다 (원본 음 높이로 잼. 기타 계열은 넘지만 않으면 됨)", () => {
    for (const canonical of Object.keys(P.sampleSeconds))
      for (const z of zonesOf(canonical)) {
        const s = z.sample;
        const seconds = s.getAudioData().length / s.sampleRate;
        // 영역의 첫 음(음역 안)에서 프로필 길이를 재 원본 음 높이로 옮긴다 (원본 음이 구간 경계 아래여도 이 구간 길이)
        const first = Math.max(z.keyRange.min, soundingRangeOf(P, canonical).low);
        const want = sampleSecondsAt(P, canonical, first)! * 2 ** ((first - s.originalKey) / 12);
        expect(seconds, `${canonical} ${s.name}`).toBeLessThanOrEqual(want + 0.05);
        if (!SHORT_SOURCE.has(canonical)) expect(seconds, `${canonical} ${s.name}`).toBeGreaterThanOrEqual(want - 0.05);
      }
  });
});
