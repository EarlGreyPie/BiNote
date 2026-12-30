import { BasicInstrument, BasicPreset, BasicSoundBank, EmptySample, Generator, GeneratorTypes } from "spessasynth_core";
import { beforeAll, describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, PC_PROFILE, rat, type Song } from "@mmlce/core";
import { assignPatches, buildSchedule, KIT_RING, kitKey, loadSoundBank, moveBanks, readPresetHeaders, renderPatched, SoundPackRegistry, type ListenVoiceRef } from "../src/index.js";

// 드럼 키트와 뱅크 0이 아닌 소리 (1.1.5, 설계_MIDI출력과_드럼키트_듣기 5장). 사운드폰트는 여기서 합성한다

interface P { readonly name: string; readonly program: number; readonly bank?: number; readonly kit?: boolean; readonly hz: number; readonly keys?: readonly [number, number] }

const RATE = 8000;
/** 프리셋마다 건반과 상관없이 자기 높이(hz)로 나는 사운드폰트. 소리를 재서 어느 프리셋인지 가린다 */
async function bankOf(presets: readonly P[], format: "sf2" | "dls" = "sf2"): Promise<ArrayBuffer> {
  const bank = new BasicSoundBank();
  for (const p of presets) {
    const data = Float32Array.from({ length: RATE }, (_, i) => 0.5 * Math.sin((2 * Math.PI * p.hz * i) / RATE));
    const sample = new EmptySample();
    sample.name = p.name;
    sample.originalKey = 60;
    sample.loopEnd = data.length;
    sample.setAudioData(data, RATE);
    bank.addSamples(sample);
    const inst = new BasicInstrument();
    inst.name = p.name;
    const zone = inst.createZone(sample);
    if (p.keys) zone.keyRange = { min: p.keys[0], max: p.keys[1] };
    zone.addGenerators(new Generator(GeneratorTypes.scaleTuning, 0));
    bank.addInstruments(inst);
    const preset = new BasicPreset(bank);
    preset.name = p.name;
    preset.program = p.program;
    preset.bankMSB = p.bank ?? 0;
    preset.isGMGSDrum = !!p.kit;
    preset.createZone(inst);
    bank.addPresets(preset);
  }
  bank.flush();
  const out = format === "sf2" ? bank.writeSF2() : bank.writeDLS();
  return (await out).slice(0) as ArrayBuffer;
}

const GM: readonly P[] = [
  { name: "Grand", program: 0, hz: 200 },
  { name: "Wide", program: 0, bank: 8, hz: 300 },
  { name: "Standard Kit", program: 0, kit: true, hz: 400, keys: [35, 57] },
  { name: "Room Kit", program: 8, kit: true, hz: 500, keys: [36, 38] },
];
const OTHER: readonly P[] = [
  { name: "Lute", program: 0, hz: 700 },
  { name: "Low Kit", program: 0, kit: true, hz: 900, keys: [36, 36] },
];

function song(canonical: string, pitches: readonly number[], profileId = "mobile", dur = rat(1, 4)): Song {
  return {
    ...emptySong({ title: "", author: "", profileId }),
    tempo: [{ at: rat(0), bpm: 120 }],
    players: [{ id: "p", name: "", instrument: { canonical } }],
    tracks: [{ id: "t", playerId: "p", name: "", color: "", role: "free", mute: false, solo: false, spelling: {}, notes: pitches.map((pitch, i) => ({ id: `n${i}`, start: rat(i, 4), dur, pitch, vol: 15, tie: "none" as const })) }],
  };
}

/** 앱처럼 파일을 올린다: 자리를 정하고, 바이트를 고치고, 신스 이름표로 뱅크 0을 등록 */
function load(registry: SoundPackRegistry, label: string, bytes: ArrayBuffer) {
  const id = registry.newId(label);
  const plan = registry.plan(id, bytes);
  const soundBank = loadSoundBank(moveBanks(bytes, plan.moves));
  registry.add(id, label, { presets: soundBank.presets.filter((p) => p.bankMSB === 0 && !p.isGMGSDrum) });
  return { id, bank: plan.bank, soundBank };
}

/** 가장 센 높이(Hz)를 영점 교차로 */
function hz(left: Float32Array, rate: number): number {
  const part = left.subarray(Math.round(0.05 * rate), Math.round(0.25 * rate));
  let n = 0;
  for (let i = 1; i < part.length; i++) if (part[i - 1]! < 0 && part[i]! >= 0) n++;
  return n / 0.2;
}

let gm: ArrayBuffer;
let other: ArrayBuffer;
beforeAll(async () => {
  gm = await bankOf(GM);
  other = await bankOf(OTHER);
});

describe("프리셋 머리 읽기", () => {
  it.each(["sf2", "dls"] as const)("%s에서 뱅크, 번호, 이름, 드럼 키트와 소리가 있는 건반을 읽는다", async (format) => {
    const found = readPresetHeaders(await bankOf(GM, format)).map((h) => [h.name, h.program, h.bank, h.kit, h.keys && [h.keys[0], h.keys.at(-1)]]);
    expect(found).toHaveLength(4);
    expect(found).toEqual(expect.arrayContaining([
      ["Grand", 0, 0, false, undefined],
      ["Wide", 0, 8, false, undefined],
      ["Standard Kit", 0, 0, true, [35, 57]],
      ["Room Kit", 8, 0, true, [36, 38]],
    ]));
  });

  it("XG 방식 드럼(뱅크 127)은 드럼 키트로, 번호가 맞지 않으면 보통 소리로", async () => {
    const kits = async (program: number) => readPresetHeaders(await bankOf([{ name: "A", program: 0, hz: 200 }, { name: "X", program, bank: 127, hz: 300 }])).map((h) => h.kit);
    expect((await kits(0)).filter(Boolean)).toHaveLength(1);
    expect((await kits(100)).filter(Boolean)).toHaveLength(0);
  });

  it("사운드뱅크가 아니거나 잘린 파일은 빈 목록이고 던지지 않는다", () => {
    expect(readPresetHeaders(new ArrayBuffer(4))).toEqual([]);
    expect(readPresetHeaders(new TextEncoder().encode("not a sound bank").buffer as ArrayBuffer)).toEqual([]);
    for (const n of [40, 200, gm.byteLength - 30]) expect(() => readPresetHeaders(gm.slice(0, n))).not.toThrow();
  });
});

describe("뱅크 자리", () => {
  it("뱅크 0만 있는 팩은 바이트를 고치지 않는다", async () => {
    const r = new SoundPackRegistry();
    const plan = r.plan(r.newId("a"), await bankOf([{ name: "Lute", program: 0, hz: 200 }]));
    expect(plan).toEqual({ bank: 0, moves: [], voices: [] });
  });

  it("팩마다 자리가 겹치지 않고, 팩을 빼면 자리를 돌려준다", () => {
    const r = new SoundPackRegistry();
    const ids = Array.from({ length: 4 }, () => r.newId("gm.sf2"));
    const plans = ids.map((id) => r.plan(id, gm));
    const seats = plans.flatMap((p) => [p.bank, ...new Set(p.voices.map((v) => v.at))]);
    expect(new Set(seats).size).toBe(seats.length);
    r.release(ids[1]!);
    expect(r.plan(r.newId("gm.sf2"), gm).bank).toBe(plans[1]!.bank);
  });

  it("자리가 모자라면 그 소리는 고를 수 없다고 남고, 뒤에 올린 팩의 뱅크 0은 그대로 들린다", async () => {
    const r = new SoundPackRegistry();
    const many = await bankOf(Array.from({ length: 90 }, (_, i) => ({ name: `B${i}`, program: 0, bank: i, hz: 200 })));
    const packs = [load(r, "many.sf2", many), load(r, "other.sf2", other.slice(0))];
    const voices = r.list[0]!.voices!;
    expect(voices.filter((v) => v.at === undefined).length).toBeGreaterThan(0);
    const lost = voices.find((v) => v.at === undefined)!;
    expect(r.voice({ pack: "many.sf2", program: 0, bank: lost.bank })).toBeUndefined();
    const s = buildSchedule(song("lute", [60]), MOBILE_PROFILE);
    const { patches } = assignPatches(s, r);
    expect(patches[0]!.packId).toBe(packs[1]!.id);
    const out = await renderPatched(s, patches, packs, { limit: false });
    expect(hz(out.left, out.sampleRate)).toBeCloseTo(700, -2);
  });

  it("드럼으로 표시된 게임 타악기는 뱅크 0의 악기로 이름을 찾는다", async () => {
    const r = new SoundPackRegistry();
    load(r, "game.sf2", await bankOf([{ name: "Lute", program: 0, hz: 200 }, { name: "Cymbal", program: 68, kit: true, hz: 600 }]));
    expect(r.resolve("cymbal")).toMatchObject({ program: 68, name: "Cymbal" });
    expect(r.list[0]!.voices).toBeUndefined();
  });
});

describe("어느 팩의 어느 소리인지", () => {
  it.each([
    ["gm.sf2의 뱅크 8", { pack: "gm.sf2", program: 0, bank: 8 }, 300],
    ["gm.sf2의 키트 0", { pack: "gm.sf2", program: 0, kit: true, key: 36 }, 400],
    ["gm.sf2의 키트 8", { pack: "gm.sf2", program: 8, kit: true, key: 36 }, 500],
    ["other.sf2의 키트 0 (번호가 같아도 제 팩의 것)", { pack: "other.sf2", program: 0, kit: true, key: 36 }, 900],
    ["gm.sf2의 뱅크 0", { pack: "gm.sf2", program: 0 }, 200],
  ] as [string, ListenVoiceRef, number][])("%s", async (_name, voice, want) => {
    const r = new SoundPackRegistry();
    const packs = [load(r, "gm.sf2", gm.slice(0)), load(r, "other.sf2", other.slice(0))];
    const s = buildSchedule(song("bass-drum", [60]), MOBILE_PROFILE, { trackVoice: new Map([["t", voice]]) });
    const { patches } = assignPatches(s, r);
    const out = await renderPatched(s, patches, packs, { limit: false });
    expect(Math.abs(hz(out.left, out.sampleRate) - want)).toBeLessThan(15);
  });

  it("악기별 음량은 뱅크 0의 악기에만 걸린다", () => {
    const r = new SoundPackRegistry();
    load(r, "gm.sf2", gm.slice(0));
    const gains = { "gm.sf2#0": 6 };
    expect(r.gainOf(r.voice({ pack: "gm.sf2", program: 0 })!, gains)).toBeGreaterThan(1);
    expect(r.gainOf(r.voice({ pack: "gm.sf2", program: 0, kit: true })!, gains)).toBe(1);
  });
});

describe("드럼 키트로 듣는 일정", () => {
  const kit: ListenVoiceRef = { pack: "gm.sf2", program: 0, kit: true };
  const hits = (s: Song, voice = kit, profile = MOBILE_PROFILE) => buildSchedule(s, profile, { trackVoice: new Map([["t", voice]]) });

  it("큰북·심벌즈는 한 소리로, PC 드럼은 부위마다, 그 밖의 악기는 음높이 그대로", () => {
    expect(kitKey("bass-drum", {}, 72)).toBe(36);
    expect(kitKey("cymbal", {}, 72)).toBe(49);
    expect(kitKey("cymbal", { key: 51 }, 72)).toBe(51);
    expect([41, 45, 57, 60].map((p) => kitKey("drum", { key: 51 }, p))).toEqual([36, 38, 42, 49]);
    expect(kitKey("piano", { key: 51 }, 60)).toBe(60);
    const ons = hits(song("drum", [41, 42, 45], "pc"), kit, PC_PROFILE).events.filter((e) => e.type === "on");
    // 42는 PC 드럼에 없는 음이라 소리가 나지 않는다
    expect(ons.map((e) => e.note)).toEqual([36, 38]);
  });

  it("음 끝에서 끊지 않고 울리되, 같은 소리를 다시 치면 끄고 곡 끝을 넘지 않는다", () => {
    const s = hits(song("bass-drum", [60, 60], "mobile", rat(1, 16)));
    const e = s.events.map((x) => [x.type, x.time]);
    expect(e).toEqual([["on", 0], ["off", 0.5], ["on", 0.5], ["off", s.duration]]);
    const long = hits(song("piano", [60, ...Array(20).fill(62)], "mobile"));
    expect(long.events.find((x) => x.type === "off" && x.note === 60)!.time).toBe(KIT_RING);
  });

  it("높이가 다른 음을 붙임줄로 이어도 큰북은 한 번만 친다", () => {
    const base = song("bass-drum", [60, 62]);
    const tied: Song = { ...base, tracks: [{ ...base.tracks[0]!, notes: base.tracks[0]!.notes.map((n, i) => (i === 0 ? { ...n, tie: "next" as const } : n)) }] };
    expect(hits(tied).events.map((x) => x.type)).toEqual(["on", "off"]);
    expect(hits(tied).duration).toBe(1);
  });

  it("붙임줄로 이은 소리의 세기는 첫 음의 것이다: 뒤 음의 v가 0이어도 끝까지 울리고, 첫 음이 0이면 치지 않는다", () => {
    // 한 음이 4초(= KIT_RING)라, 이은 음을 빠뜨리면 끄는 때가 4초 앞당겨진다. 높이가 같은 붙임줄은 앞에서 한 음으로 합쳐지므로 높이를 달리한다
    const base = song("bass-drum", [60, 62, 64], "mobile", rat(2));
    const events = (vols: readonly number[], ties: readonly ("next" | "none")[]) =>
      hits({
        ...base,
        tracks: [{ ...base.tracks[0]!, notes: base.tracks[0]!.notes.map((n, i) => ({ ...n, start: rat(2 * i), vol: vols[i]!, tie: ties[i]! })) }],
      }).events.map((x) => [x.type, x.time]);
    expect(events([15, 0, 0], ["next", "none", "none"])).toEqual([["on", 0], ["off", 8]]);
    expect(events([15, 0, 15], ["next", "none", "none"])).toEqual([["on", 0], ["off", 8], ["on", 8], ["off", 12]]);
    // 치지 않은 소리에 이은 음이 그 앞에 친 다른 음을 늘이지 않는다
    expect(events([15, 0, 15], ["none", "next", "none"])).toEqual([["on", 0], ["off", 4]]);
  });
});
