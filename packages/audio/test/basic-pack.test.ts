import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, DRUM_PARTS, foldPitch, INSTRUMENTS, isPending, sampleSecondsAt, soundingRangeOf, timbreBoundaries } from "@mmlce/core";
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
/** 미리 넣은 악기 (게임에 들어오기 전, 프로필 밖 프리셋). build.mjs와 같은 목록 */
const PREADDED: readonly { id: string; name: string; program: number }[] = JSON.parse(
  readFileSync(new URL("../scripts/basic-sound/preadded.json", import.meta.url), "utf8"),
).presets;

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

  it("만든 파일: 3 MB 이하이고 게임 악기(INSTRUMENTS)가 모두 이름으로 찾아진다", () => {
    expect(statSync(SF3).size).toBeLessThanOrEqual(3 * 1024 * 1024);
    const bytes = readFileSync(SF3);
    const bank = loadSoundBank(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const r = new SoundPackRegistry();
    r.add("basic", "binote-basic.sf3", { presets: bank.presets }, { basic: true });
    expect(INSTRUMENTS.length).toBeGreaterThanOrEqual(15);
    for (const inst of INSTRUMENTS) expect(r.resolve(inst.id), inst.id).toMatchObject({ packId: "basic", canonical: inst.id });
    // 공통 표에 번호가 있는 악기는 같은 번호로 둔다
    for (const inst of INSTRUMENTS) if (inst.program !== undefined && !inst.extra) expect(r.resolve(inst.id)?.program, inst.id).toBe(inst.program);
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

describe("기본 소리 4판: 미리 넣은 악기 (대금·거문고, 게임 값 실측 전)", () => {
  const bytes = readFileSync(SF3);
  const bank = loadSoundBank(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const registry = new SoundPackRegistry();
  registry.add("basic", "binote-basic.sf3", { presets: bank.presets }, { basic: true });

  it("프리셋은 모두 게임 악기 목록의 악기다 (낯선 프리셋은 막는다)", () => {
    const known = new Set(INSTRUMENTS.map((i) => i.id));
    for (const p of bank.presets) {
      const canonical = registry.list[0]!.instruments.find((i) => i.program === p.program)?.canonical;
      expect(canonical !== undefined && known.has(canonical), `${p.program} ${p.name}`).toBe(true);
    }
    expect(bank.presets).toHaveLength(INSTRUMENTS.filter((i) => !i.basicAs).length);
  });

  it("미리 넣은 악기는 악기 목록에 새 칸으로 있고 게임 값은 실측 전이다 (들어오면 실측해 게임 구간으로 6판)", () => {
    for (const p of PREADDED) {
      expect(INSTRUMENTS.some((i) => i.id === p.id), p.id).toBe(true);
      expect(isPending(DEFAULT_PROFILE, "newInstrumentValues", p.id), p.id).toBe(true);
      expect(DEFAULT_PROFILE.sampleSeconds[p.id], p.id).toBeUndefined();
      // 악기 이름으로 기본 소리의 그 프리셋이 맞는다
      expect(registry.resolve(p.id), p.id).toMatchObject({ packId: "basic", program: p.program });
    }
  });

  it("사용자 팩(게임 소리 팩 등)을 올려도 듣기 소리로 기본 소리의 미리 넣은 악기를 고를 수 있고, 다른 악기는 사용자 팩이 먼저다", () => {
    const r = new SoundPackRegistry();
    r.add("basic", "binote-basic.sf3", { presets: bank.presets }, { basic: true });
    r.add("game", "BINOTE DLS v0.5.dls", fury);
    expect(r.list.map((p) => p.id)).toEqual(["game", "basic"]);
    expect(r.resolve("piano")).toMatchObject({ packId: "game" });
    expect(r.resolve("flute")).toMatchObject({ packId: "basic" });
    for (const p of PREADDED) expect(r.resolve(p.id), p.id).toMatchObject({ packId: "basic", program: p.program });
    // 사용자 팩(바이노트 DLS 등)에 같은 이름의 악기가 들어오면 그쪽이 먼저다. 다른 악기 소리는 그대로
    const r2 = new SoundPackRegistry();
    r2.add("basic", "binote-basic.sf3", { presets: bank.presets }, { basic: true });
    r2.add("game", "BINOTE DLS v0.6.dls", { presets: [...fury.presets, { program: 50, bankMSB: 0, name: "Daegeum" }, { program: 51, bankMSB: 0, name: "Geomungo" }] });
    expect(r2.resolve("daegeum")).toMatchObject({ packId: "game", program: 50 });
    expect(r2.resolve("geomungo")).toMatchObject({ packId: "game", program: 51 });
    expect(r2.resolve("flute")).toMatchObject({ packId: "basic" });
  });

  it("샘플은 평균율에 맞춰져 기준 음(originalKey) 높이로 난다 (±10센트, 국악 녹음의 음률을 고친 결과)", async () => {
    await BasicSoundBank.isSF3DecoderReady;
    for (const p of PREADDED) {
      const preset = bank.presets.find((x) => x.program === p.program && x.bankMSB === 0)!;
      for (const z of preset.zones[0]!.instrument.zones) {
        const s = z.sample;
        const data = s.getAudioData();
        // 소리가 자리 잡은 곳 (대금은 숨이 자리 잡은 뒤, 거문고는 뜯은 바로 뒤)
        const [a, b] = p.id === "daegeum" ? [0.5, 2] : [0.1, 0.8];
        const seg = data.subarray(Math.round(a * s.sampleRate), Math.round(b * s.sampleRate));
        const f0 = 440 * 2 ** ((s.originalKey - 69) / 12);
        const score = (c: number) => [1, 2, 3].reduce((sum, h) => sum + energyAt(seg, s.sampleRate, h * f0 * 2 ** (c / 1200), b - a) / h, 0);
        let best = 0;
        for (let c = -60; c <= 60; c++) if (score(c) > score(best)) best = c;
        expect(Math.abs(best), `${p.id} ${s.name}`).toBeLessThanOrEqual(10);
      }
    }
  });

  it("건반 0-127을 빈틈 없이 한 영역씩 덮고, 영역마다 다른 원본 음 샘플 (그 음이 원래 높이)", () => {
    for (const p of PREADDED) {
      const preset = bank.presets.find((x) => x.program === p.program && x.bankMSB === 0)!;
      const zones = preset.zones[0]!.instrument.zones;
      expect(zones.length, p.id).toBeGreaterThanOrEqual(4);
      let next = 0;
      for (const z of [...zones].sort((a, b) => a.keyRange.min - b.keyRange.min)) {
        expect(z.keyRange.min, p.id).toBe(next);
        expect(z.sample.originalKey, p.id).toBeGreaterThanOrEqual(z.keyRange.min);
        expect(z.sample.originalKey, p.id).toBeLessThanOrEqual(z.keyRange.max);
        next = z.keyRange.max + 1;
      }
      expect(next, p.id).toBe(128);
      expect(new Set(zones.map((z) => z.sample.name)).size, p.id).toBe(zones.length);
    }
  });
});

describe("기본 소리 2판: 게임처럼 구간마다 샘플 하나", () => {
  const bytes = readFileSync(SF3);
  const bank = loadSoundBank(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const registry = new SoundPackRegistry();
  registry.add("basic", "binote-basic.sf3", { presets: bank.presets }, { basic: true });
  const COARSE_TUNE = 51;
  const allZonesOf = (canonical: string) => {
    const program = registry.resolve(canonical)?.program;
    const preset = bank.presets.find((p) => p.program === program && p.bankMSB === 0)!;
    expect(preset.zones, canonical).toHaveLength(1);
    return preset.zones[0]!.instrument.zones;
  };
  /** 음역 안 영역 (접힘 칸 = 옥타브 조율이 있는 칸은 뺀다) */
  const zonesOf = (canonical: string) => allZonesOf(canonical).filter((z) => z.getGenerator(COARSE_TUNE, 0) === 0);
  const P = DEFAULT_PROFILE;

  it("음이 있는 악기마다 영역 시작이 프로필 음색 경계(음역 안)와 같다. 프로필을 바꾸면 소리 파일을 다시 만들어야 한다", () => {
    const pitched = Object.keys(P.sampleSeconds);
    // 게임에 들어오기 전 새 악기(대금·거문고)는 샘플 길이·구간을 몰라 빠진다 (미리 넣은 악기 시험이 따로 본다)
    expect(pitched.sort()).toEqual(INSTRUMENTS.filter((i) => !i.percussion && !i.kit && !i.extra && !isPending(P, "newInstrumentValues", i.id)).map((i) => i.id).sort());
    for (const canonical of pitched) {
      const range = soundingRangeOf(P, canonical);
      const zones = zonesOf(canonical);
      const cuts = timbreBoundaries(P, canonical).filter((x) => x > range.low && x <= range.high);
      // 음역 안 영역은 음역 첫 음부터 끝 음까지 빈틈 없이
      expect(zones.map((z) => z.keyRange.min), canonical).toEqual([range.low, ...cuts]);
      expect(zones.map((z) => z.keyRange.max), canonical).toEqual([...cuts.map((c) => c - 1), range.high]);
      // 영역마다 다른 샘플 하나
      expect(new Set(zones.map((z) => z.sample.name)).size, canonical).toBe(zones.length);
    }
  });

  it("음역 밖 건반은 게임처럼 옥타브로 접힌 높이의 영역 샘플로 난다 (3MLE 등 다른 프로그램용, 앱은 먼저 접어 보낸다)", () => {
    for (const canonical of Object.keys(P.sampleSeconds)) {
      const range = soundingRangeOf(P, canonical);
      const all = allZonesOf(canonical);
      const inRange = zonesOf(canonical);
      for (let n = 0; n <= 127; n++) {
        const covering = all.filter((z) => z.keyRange.min <= n && n <= z.keyRange.max);
        expect(covering, `${canonical} ${n}`).toHaveLength(1);
        const z = covering[0]!;
        const f = foldPitch(n, range);
        // 조율 = 접힌 높이 - 건반, 샘플 = 접힌 높이가 든 음역 안 영역의 샘플
        expect(z.getGenerator(COARSE_TUNE, 0), `${canonical} ${n}`).toBe(f - n);
        const home = inRange.find((h) => h.keyRange.min <= f && f <= h.keyRange.max)!;
        expect(z.sample, `${canonical} ${n}`).toBe(home.sample);
      }
    }
  });

  it("PC 드럼: 표의 음마다 자기 소리 하나, 높이로 소리가 옮겨지지 않는다. 표에 없는 음은 바로 아래 부위", () => {
    const zones = allZonesOf("drum");
    expect(zones.map((z) => z.sample.name)).toEqual(DRUM_PARTS.map((x) => `Drum ${x.part}`.slice(0, 20)));
    for (let n = 0; n <= 127; n++) {
      const covering = zones.filter((z) => z.keyRange.min <= n && n <= z.keyRange.max);
      expect(covering, `${n}`).toHaveLength(1);
      const at = DRUM_PARTS.filter((x) => x.pitch <= n).at(-1) ?? DRUM_PARTS[0]!;
      expect(covering[0]!.sample.name, `${n}`).toBe(`Drum ${at.part}`.slice(0, 20));
      expect(covering[0]!.getGenerator(56, 100), `${n}`).toBe(0);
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

  it("샬루모는 적은 높이보다 한 옥타브 아래로 소리 난다 (프로필 soundingOctave)", async () => {
    await BasicSoundBank.isSF3DecoderReady;
    expect(P.soundingOctave["chalumeau"]).toBe(-1);
    for (const z of zonesOf("chalumeau")) {
      const s = z.sample;
      const written = 440 * 2 ** ((s.originalKey - 69) / 12);
      const data = s.getAudioData();
      expect(energyAt(data, s.sampleRate, written / 2), s.name).toBeGreaterThan(20 * energyAt(data, s.sampleRate, written));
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

// 따로 내려받는 DLS판 (build.mjs가 sf3와 같은 샘플·영역으로 만든다, scripts/basic-sound/dls.mjs)
const DLS = new URL("../../../apps/web/public/sounds/binote-basic.dls", import.meta.url);

describe("기본 소리 DLS판: sf3와 같은 악기·영역", () => {
  const load = (url: URL) => {
    const bytes = readFileSync(url);
    return loadSoundBank(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  };
  const sf3 = load(SF3);
  const dls = load(DLS);
  // SoundFont 2.04 생성기 번호
  const RELEASE_VOL_ENV = 38;
  const OVERRIDING_ROOT_KEY = 58;
  const SCALE_TUNING = 56;
  const zones = (bank: ReturnType<typeof load>, program: number) => bank.presets.find((p) => p.program === program && p.bankMSB === 0)!.zones[0]!.instrument.zones;
  const rootOf = (z: ReturnType<typeof zones>[number]) => {
    const o = z.getGenerator(OVERRIDING_ROOT_KEY, -1);
    return o >= 0 ? o : z.sample.originalKey;
  };
  /** 실제로 원래 높이가 나는 건반 (기준 음 - 옥타브 조율 - 미세 조율). 접힘 칸은 DLS가 기준 음을 옮기거나 sFineTune으로 적는다 */
  const effectiveRoot = (z: ReturnType<typeof zones>[number]) => rootOf(z) - z.getGenerator(51, 0) - z.getGenerator(52, 0) / 100;

  it("Cloudflare Pages 한 파일 한도(25 MiB) 안이고, 파일 안 이름·저작권 칸이 BINOTE BASIC·CC BY 4.0이다", () => {
    expect(statSync(DLS).size).toBeLessThan(25 * 1024 * 1024);
    for (const bank of [sf3, dls]) {
      expect(bank.soundBankInfo.name).toMatch(/^BINOTE BASIC v\d+$/);
      expect(bank.soundBankInfo.copyright).toContain("CC BY 4.0");
    }
  });

  it("프로그램 번호가 sf3와 같고, 음이 있는 악기는 영역과 기준 음이 sf3와 같다", () => {
    expect(dls.presets.map((p) => p.program).sort((a, b) => a - b)).toEqual(sf3.presets.map((p) => p.program).sort((a, b) => a - b));
    for (const p of sf3.presets) {
      const a = zones(sf3, p.program);
      const b = zones(dls, p.program);
      if (a.every((z) => z.getGenerator(SCALE_TUNING, 100) === 0)) {
        // 높이를 따르지 않는 소리(큰북·심벌즈): DLS는 건반마다 영역 하나, 기준 음 = 그 건반 → 어느 건반이든 같은 높이
        expect(b.map((z) => z.keyRange.min), p.name).toEqual(Array.from({ length: 128 }, (_, k) => k));
        for (const z of b) expect(rootOf(z), p.name).toBe(z.keyRange.min);
        continue;
      }
      expect(b.map((z) => [z.keyRange.min, z.keyRange.max]), p.name).toEqual(a.map((z) => [z.keyRange.min, z.keyRange.max]));
      expect(b.map(effectiveRoot), p.name).toEqual(a.map(effectiveRoot));
      // 샘플 길이도 같다 (DLS는 압축하지 않은 같은 샘플)
      for (let i = 0; i < a.length; i++) expect(b[i]!.sample.getAudioData().length, p.name).toBe(a[i]!.sample.getAudioData().length);
    }
  });

  it("모든 악기의 릴리스가 0.12초, 만돌린만 5초에 걸쳐 줄어든다 (DLS 엔벨로프는 악기 하나에 하나라 전체 영역으로 읽힌다)", () => {
    const DECAY_VOL_ENV = 36;
    const SUSTAIN_VOL_ENV = 37;
    for (const inst of dls.instruments) {
      const g = inst.globalZone;
      expect(Math.abs(g.getGenerator(RELEASE_VOL_ENV, 0) - Math.round(1200 * Math.log2(0.12))), inst.name).toBeLessThanOrEqual(1);
      expect(g.getGenerator(SUSTAIN_VOL_ENV, 0) > 0, inst.name).toBe(inst.name === "Mandolin");
    }
    const mandolin = dls.instruments.find((i) => i.name === "Mandolin")!.globalZone;
    expect(Math.abs(mandolin.getGenerator(DECAY_VOL_ENV, 0) - Math.round(1200 * Math.log2(5)))).toBeLessThanOrEqual(1);
  });
});

describe("기본 소리 만드는 스크립트", () => {
  it("core 원본을 Node로 바로 읽는다 (profile.ts가 다른 파일을 불러와도)", () => {
    const dir = new URL("../scripts/basic-sound/", import.meta.url);
    // 스크립트를 통째로 돌리면 원본 샘플을 내려받으므로, 원본을 읽는 줄만 그대로 돌린다
    const lines = readFileSync(new URL("build.mjs", dir), "utf8").match(/^import .* from "(?:\.\/core\.mjs|.*core\/src\/.*)";$/gm) ?? [];
    expect(lines.length).toBeGreaterThan(0);
    const code = `${lines.join("\n").replace(/from "(.*)"/g, (_, path: string) => `from "${new URL(path, dir).href}"`)}\nconsole.log(DEFAULT_PROFILE.id, DRUM_PARTS.length);`;
    const run = spawnSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8" });
    expect(run.stdout.trim(), run.stderr).toBe(`${DEFAULT_PROFILE.id} ${DRUM_PARTS.length}`);
  });
});
