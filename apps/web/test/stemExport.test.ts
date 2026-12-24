import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BasicSoundBank } from "@mmlce/audio";
import { emptySong, rat, type Song, type Track } from "@mmlce/core";
import { MOBILE_CUT_LIMITS } from "../src/lib/referenceCutLimits";
import { scoreGroups } from "../src/lib/scores";
import { stemFileBytes, stemTooBig, STEM_GAIN } from "../src/lib/stemLimits";
import { canStem, planStems, stemSeconds } from "../src/lib/stemPlan";
import type { StemPack, StemTrackInfo } from "../src/lib/engine";
import { stemRenderer, type StemRequest, type StemResult } from "../src/lib/stemRender";
import type { StemEnd, StemInput } from "../src/lib/stemExport.svelte";

// ---- 이름과 고르기 ----

const track = (id: string, playerId: string, name: string, notes = 1): Track => ({
  id, playerId, name, color: "", role: "free", mute: false, solo: false, spelling: {},
  notes: Array.from({ length: notes }, (_, k) => ({ id: `${id}${k}`, start: rat(k, 4), dur: rat(1, 4), pitch: 60, vol: 8, tie: "none" as const })),
});
const song: Song = {
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [
    { id: "p1", name: "류트", instrument: { canonical: "lute" } },
    { id: "p2", name: "플루트", instrument: { canonical: "flute" } },
  ],
  tracks: [track("a", "p1", "멜로디"), track("b", "p1", "화음: 1/2"), track("c", "p1", "", 0), track("d", "p2", "멜로디")],
};
const groups = scoreGroups(song, 6);
const labels = {
  base: "곡",
  instrument: (id: string) => (id === "d" ? "플루트" : "류트"),
  score: (n: number) => `악보${n}`,
  mix: "전체",
};
const info = new Map<string, StemTrackInfo>(song.tracks.map((t, i) => [t.id, { seconds: i + 1, hasPatch: true, voiced: false, basic: false }]));
const names = (...args: Parameters<typeof planStems>) => planStems(...args).map((u) => u.name);

describe("트랙별 WAV 파일 고르기와 이름", () => {
  const picked = new Set(["a", "b", "d"]);
  it("트랙마다: 곡의 트랙 차례 번호, 이름, 악기", () => {
    expect(names(song, groups, { picked, by: "track", mix: false }, labels)).toEqual(["곡-01-멜로디-류트.wav", "곡-02-화음_ 1_2-류트.wav", "곡-04-멜로디-플루트.wav"]);
  });
  it("악보마다, 전체를 섞은 파일은 끝에", () => {
    const units = planStems(song, groups, { picked, by: "score", mix: true }, labels);
    expect(units.map((u) => u.name)).toEqual(["곡-악보1-류트.wav", "곡-악보2-플루트.wav", "곡-전체.wav"]);
    expect(units.map((u) => u.trackIds)).toEqual([["a", "b"], ["d"], ["a", "b", "d"]]);
  });
  it("파일이 하나면 섞은 파일을 더하지 않고, 이름 없는 트랙은 그 토막을 뺀다", () => {
    expect(names(song, groups, { picked: new Set(["c"]), by: "track", mix: true }, labels)).toEqual(["곡-03-류트.wav"]);
    expect(planStems(song, groups, { picked: new Set(), by: "track", mix: true }, labels)).toEqual([]);
  });
  it.each(["가", "🎵", "a🎵", "é"])("아주 긴 이름(%s)도 255바이트를 넘지 않는다 (트랙마다, 악보마다)", (c) => {
    const long = c.repeat(200);
    const s = { ...song, tracks: song.tracks.map((tr) => ({ ...tr, name: long })) };
    for (const by of ["track", "score"] as const) {
      const all = names(s, scoreGroups(s, 6), { picked, by, mix: true }, { base: long, instrument: (id) => id + long, score: () => long, mix: long });
      expect(all.length).toBeGreaterThan(2);
      for (const name of all) expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
    }
  });
  it("음이 없거나 소리 낼 악기가 없는 트랙은 고를 수 없다", () => {
    expect(canStem(song, "a", info)).toBe(true);
    expect(canStem(song, "c", info)).toBe(false);
    expect(canStem(song, "a", new Map([["a", { ...info.get("a")!, hasPatch: false }]]))).toBe(false);
    expect(stemSeconds(picked, info)).toBe(4);
  });
  it("크기 한도: 압축 파일은 묶음 전체, 폴더는 파일 길이만 본다", () => {
    expect(stemFileBytes(60)).toBe(61.5 * 176400 + 44);
    expect(stemTooBig(180, 6, false, MOBILE_CUT_LIMITS)).toBeUndefined();
    expect(stemTooBig(180, 18, false, MOBILE_CUT_LIMITS)).toBe("bytes");
    expect(stemTooBig(180, 18, true, MOBILE_CUT_LIMITS)).toBeUndefined();
    expect(stemTooBig(601, 1, true, MOBILE_CUT_LIMITS)).toBe("seconds");
  });
});

// ---- 굽기 부품 (합성한 작은 사운드팩) ----

describe("stemRenderer", () => {
  const bytes = BasicSoundBank.getSampleSoundBankFile();
  const request = (withBytes: boolean): StemRequest => ({
    schedule: {
      slots: [{ key: "a", instrument: "lute" }],
      events: [
        { time: 0, type: "on", slot: 0, note: 60, velocity: 100, trackId: "a" },
        { time: 0.1, type: "off", slot: 0, note: 60, velocity: 0, trackId: "a" },
      ],
      duration: 0.1,
    },
    patches: [{ slot: 0, channel: 0, bank: 0, program: 0, packId: "saw" }],
    packs: [{ key: "k", id: "saw", bank: 0, ...(withBytes ? { bytes } : {}) }],
    gain: 0.5,
  });
  it("바이트는 처음에만 받고, 읽어 둔 팩이 없으면 missing을 돌려준다", async () => {
    const render = stemRenderer();
    expect(await render(request(false), () => {})).toEqual({ missing: true });
    const first = await render(request(true), () => {});
    const again = await render(request(false), () => {});
    expect(first.missing).toBeFalsy();
    expect(again).toEqual(first);
    if (first.missing) return;
    expect(first.peak).toBeGreaterThan(0);
    // 배율은 파일마다 같다: 가장 큰 표본이 peak × gain
    const loudest = new Int16Array(first.wav, 44).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(loudest).toBe(Math.min(32767, Math.round(first.peak * 0.5 * 32767)));
  });
});

// ---- 차례로 굽고 저장하기 ----

describe("StemExport", () => {
  let StemExport: typeof import("../src/lib/stemExport.svelte").StemExport;
  beforeAll(async () => {
    vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
    ({ StemExport } = await import("../src/lib/stemExport.svelte"));
  });
  afterAll(() => vi.unstubAllGlobals());

  /** 가짜 굽기: 파일마다 정해 둔 가장 큰 값. 받은 배율과 팩 바이트를 적어 둔다 */
  function setup(peaks: number[], opts: { hold?: number; forget?: number; failWrite?: () => boolean } = {}) {
    const requests: StemRequest[] = [];
    const ends: StemEnd[] = [];
    const folder = new Map<string, string>();
    let reads = 0;
    const pack: StemPack = { key: "k", id: "saw", bank: 0, bytes: async () => (reads++, new ArrayBuffer(4)) };
    const state = { hold: opts.hold };
    const makeJob = () => {
      let cached = false;
      let release: ((r: undefined) => void) | undefined;
      let n = 0;
      return {
        lastError: undefined,
        async run(request: StemRequest): Promise<StemResult | undefined> {
          requests.push(request);
          if (requests.length - 1 === opts.forget) cached = false;
          if (request.packs.some((p) => p.bytes)) cached = true;
          if (!cached) return { missing: true };
          const i = n++;
          if (i === state.hold) return new Promise((r) => (release = r));
          return { wav: new TextEncoder().encode(`${(request.schedule as unknown as { tag: string }).tag}@${request.gain}`).buffer as ArrayBuffer, crc: 0, peak: peaks[i]! };
        },
        dispose: () => release?.(undefined),
      };
    };
    const stems = new StemExport((end) => ends.push(end), makeJob);
    const input = (toFolder: boolean, loudest = false): StemInput => ({
      prepared: { units: peaks.map((_, i) => ({ schedule: { tag: `u${i}` } as never, patches: [], packs: [pack] })), unresolved: [] },
      names: peaks.map((_, i) => `f${i}.wav`),
      loudest,
      folder: toFolder ? { name: "곡 트랙별", write: async (name, data) => (opts.failWrite?.() ? false : (folder.set(name, await (data as Blob).text()), true)) } : undefined,
      zipName: "곡 트랙별.zip",
    });
    return { stems, ends, requests, folder, input, state, reads: () => reads };
  }

  it("모든 파일을 같은 배율로 굽고, 사운드팩은 한 번만 읽는다", async () => {
    const x = setup([0.3, 0.9, 1.2]);
    await x.stems.start(x.input(true));
    expect(x.ends).toEqual([{ kind: "folder", count: 3, folder: "곡 트랙별" }]);
    expect(x.requests.map((r) => r.gain)).toEqual([STEM_GAIN, STEM_GAIN, STEM_GAIN]);
    expect(x.reads()).toBe(1);
    expect(x.stems.clipped).toBeUndefined();
    expect(x.stems.busy).toBe(false);
  });

  it("폴더가 없으면 zip 하나로, 파일이 하나면 .wav 그대로", async () => {
    const x = setup([0.3, 0.3]);
    await x.stems.start(x.input(false));
    expect(x.ends[0]).toMatchObject({ kind: "file", file: { name: "곡 트랙별.zip", mime: "application/zip" } });
    const one = setup([0.3]);
    await one.stems.start(one.input(false));
    expect(one.ends[0]).toMatchObject({ kind: "file", file: { name: "f0.wav", mime: "audio/wav" } });
  });

  it("하나만 넘쳐도 모든 파일을 같은 배율로 줄여 처음 정한 것으로 다시 쓴다", async () => {
    const x = setup([0.4, 3]);
    await x.stems.start(x.input(true));
    expect(x.stems.clipped).toEqual({ names: ["f1.wav"], mixed: false });
    await x.stems.lowerAll();
    const gain = 0.99 / 3;
    expect(x.requests.slice(2).map((r) => r.gain)).toEqual([gain, gain]);
    expect(3 * gain).toBeLessThanOrEqual(1);
    expect([...x.folder]).toEqual([["f0.wav", `u0@${gain}`], ["f1.wav", `u1@${gain}`]]);
    expect(x.stems.clipped).toBeUndefined();
  });

  it("줄여 다시 쓰다 멈추면 폴더의 크기가 섞였다고 남기고, 다시 하면 맞춘다", async () => {
    const x = setup([0.4, 3]);
    await x.stems.start(x.input(true));
    x.state.hold = 1;
    const run = x.stems.lowerAll();
    await vi.waitFor(() => expect(x.requests).toHaveLength(4));
    x.stems.cancel();
    await run;
    expect(x.ends.at(-1)).toEqual({ kind: "cancelled", saved: 1 });
    expect(x.stems.clipped).toEqual({ names: ["f1.wav"], mixed: true });
    x.state.hold = undefined;
    await x.stems.lowerAll();
    expect(x.stems.clipped).toBeUndefined();
    expect(new Set([...x.folder.values()].map((v) => v.split("@")[1])).size).toBe(1);
  });

  it("파일마다 가장 크게 키우면 넘치지 않으므로 묻지 않는다", async () => {
    const x = setup([0.4, 3]);
    await x.stems.start(x.input(true, true));
    expect(x.requests.map((r) => r.gain)).toEqual(["max", "max"]);
    expect(x.stems.clipped).toBeUndefined();
  });

  it("워커가 읽어 둔 팩을 잊으면 바이트를 실어 한 번만 다시 보낸다", async () => {
    const x = setup([0.1, 0.1], { forget: 1 });
    await x.stems.start(x.input(true));
    expect(x.requests.map((r) => r.packs[0]!.bytes !== undefined)).toEqual([true, false, true]);
    expect(x.ends[0]).toMatchObject({ kind: "folder", count: 2 });
  });

  it("취소하면 이미 쓴 파일은 남고, 폴더에 못 쓰면 멈춘다", async () => {
    const x = setup([0.1, 0.1, 0.1], { hold: 1 });
    const run = x.stems.start(x.input(true));
    await vi.waitFor(() => expect(x.requests).toHaveLength(2));
    expect(x.stems.busy).toBe(true);
    x.stems.cancel();
    await run;
    expect(x.ends).toEqual([{ kind: "cancelled", saved: 1 }]);
    expect(x.stems.busy).toBe(false);
    expect(x.stems.clipped).toBeUndefined();

    let writes = 0;
    const y = setup([0.1, 0.1], { failWrite: () => ++writes > 1 });
    await y.stems.start(y.input(true));
    expect(y.ends).toEqual([{ kind: "failed", saved: 1, reason: "write" }]);
  });
});
