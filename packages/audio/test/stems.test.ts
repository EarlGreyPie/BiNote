import { describe, expect, it } from "vitest";
import { BasicSoundBank } from "spessasynth_core";
import { emptySong, MOBILE_PROFILE, rat, type Song, type Track } from "@mmlce/core";
import { assignPatches, audibleTrackIds, buildSchedule, loadSoundBank, onlyTracks, peakOf, renderPatched, SoundPackRegistry, toWav } from "../src/index.js";

const track = (id: string, pitches: number[], extra: Partial<Track> = {}): Track => ({
  id, playerId: "p1", name: id, color: "", role: "free", mute: false, solo: false, spelling: {},
  notes: pitches.map((pitch, k) => ({ id: `${id}${k}`, start: rat(k, 8), dur: rat(1, 8), pitch, vol: 12, tie: "none" as const })),
  ...extra,
});
const song = (tracks: Track[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [{ id: "p1", name: "류트", instrument: { canonical: "lute", program: 0 } }],
  tracks,
});
const registry = new SoundPackRegistry();
registry.add("saw#0", "saw.sf2", { presets: [{ program: 0, bankMSB: 0, name: "Saw Wave" }] });
const packs = [{ id: "saw#0", bank: 0, soundBank: loadSoundBank(BasicSoundBank.getSampleSoundBankFile()) }];

async function render(s: Song, duration?: number) {
  const schedule = buildSchedule(s, MOBILE_PROFILE);
  const { patches } = assignPatches(schedule, registry);
  return renderPatched({ ...schedule, duration: duration ?? schedule.duration }, patches, packs, { limit: false });
}
const samples = (wav: ArrayBuffer) => new Int16Array(wav, 44);

describe("트랙별 WAV의 소리", () => {
  it("onlyTracks: 끄기·솔로만 덮어써 고른 트랙만 들린다. 곡은 그대로다", () => {
    const s = song([track("a", [60], { solo: true }), track("b", [64], { mute: true }), track("c", [67])]);
    const before = structuredClone(s);
    const only = onlyTracks(s, new Set(["b", "c"]));
    expect(audibleTrackIds(only)).toEqual(["b", "c"]);
    expect(s).toEqual(before);
    expect({ ...only, tracks: only.tracks.map((t) => ({ ...t, mute: false, solo: false })) }).toEqual({ ...s, tracks: s.tracks.map((t) => ({ ...t, mute: false, solo: false })) });
    expect(audibleTrackIds(onlyTracks(song([track("a", [60], { mute: true })]), new Set(["a"])))).toEqual(["a"]);
  });

  it("트랙별 파일을 더하면 전체를 구운 것과 같고, 길이도 모두 같다", async () => {
    const s = song([track("a", [60, 62, 64, 65]), track("b", [48]), track("c", [67, 69])]);
    const all = await render(s);
    const seconds = buildSchedule(s, MOBILE_PROFILE).duration;
    const gain = 0.5;
    const stems = [];
    for (const id of ["a", "b", "c"]) stems.push(samples(toWav(await render(onlyTracks(s, new Set([id])), seconds), { normalize: false, gain })));
    const mix = samples(toWav(all, { normalize: false, gain }));
    expect(stems.map((x) => x.length)).toEqual([mix.length, mix.length, mix.length]);
    let worst = 0;
    let loud = 0;
    for (let i = 0; i < mix.length; i++) {
      worst = Math.max(worst, Math.abs(stems[0]![i]! + stems[1]![i]! + stems[2]![i]! - mix[i]!));
      loud = Math.max(loud, Math.abs(mix[i]!));
    }
    expect(loud).toBeGreaterThan(1000);
    // 파일마다 반올림 반 칸씩
    expect(worst).toBeLessThanOrEqual(3);
  });

  it("같은 사운드뱅크를 다시 써도 같은 소리가 난다 (워커가 읽어 둔 팩)", async () => {
    const s = song([track("a", [60, 62])]);
    const first = await render(s);
    await render(song([track("b", [72], { notes: [] })]));
    expect((await render(s)).left).toEqual(first.left);
  });

  it("음색 경계를 넘는 붙임이 있는 트랙도 따로 구울 때 바꿔 타기 소리 지점을 받는다", () => {
    const tied = track("a", [48, 72], {});
    const s = song([{ ...tied, notes: tied.notes.map((n, i) => (i === 0 ? { ...n, tie: "next" as const } : n)) }, ...Array.from({ length: 70 }, (_, i) => track(`x${i}`, [60]))]);
    const full = buildSchedule(s, MOBILE_PROFILE);
    const alone = buildSchedule(onlyTracks(s, new Set(["a"])), MOBILE_PROFILE);
    expect(full.slots.some((x) => x.key.endsWith("#zone"))).toBe(false);
    expect(alone.slots.map((x) => x.key)).toEqual(["a", "a#zone"]);
  });

  it("toWav: 옵션이 없으면 가장 크게 키우고, 배율을 주면 그만큼만. 넘친 곳은 한도에서 잘린다", () => {
    const sound = { left: Float32Array.from([0, 0.25, -0.5, 2]), right: Float32Array.from([0.1, 0, 0, -2]), sampleRate: 44100 };
    expect(peakOf(sound)).toBe(2);
    const max = samples(toWav(sound));
    expect(Math.max(...max)).toBe(32767);
    expect(max[2]).toBe(Math.trunc((0.25 / 2) * 32767));
    const half = toWav(sound, { normalize: false, gain: 0.5 });
    expect([...samples(half)]).toEqual([0, 1638, 4096, 0, -8192, 0, 32767, -32767].map((v, i) => (i === 1 ? Math.round(0.05 * 32767) : v)));
    expect([...samples(toWav(sound, { normalize: false }))].slice(-2)).toEqual([32767, -32767]);
    // 머리글은 지금 쓰는 WAV와 같다
    expect(new Uint8Array(half, 0, 44)).toEqual(new Uint8Array(toWav(sound), 0, 44));
  });
});
