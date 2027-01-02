import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, MOBILE_PROFILE, normalizeTempo, PC_PROFILE, rat, ZERO, type GameProfile, type Note, type Player, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { audibleTempo, gamePaste, gameScores, gameTimeline, mergeTies, parseMml, playerScores, splitSong, tempoTrackText } from "../src/index.js";
import { int, pick, rng } from "./paste-random.js";

/** 템포 트랙(tempo-track.ts): 3트랙 이하 악보가 한도를 넘을 때만 쉼표와 템포만 있는 채널을 더하고, 음과 템포는 그대로인지 */
const player = (instrument: string): Player => ({ id: "p1", name: "연주자", instrument: { canonical: instrument } });
const text = (r: Rat) => `${r.n}/${r.d}`;
const texts = (mml: string) => mml.replace(/^MML@/, "").replace(/;$/, "").split(",");

/** 4·8·16분음과 (triplets면) 셋잇단이 섞인 무작위 곡. 템포는 16분 자리마다 바뀔 수 있다 */
function randomSong(seed: number, trackCount: number, { instrument = "piano", profileId = "mobile", triplets = true } = {}): Song {
  const r = rng(seed);
  const tracks = Array.from({ length: trackCount }, (_, k): Track => {
    const notes: Note[] = [];
    let at = ZERO;
    for (let i = 0; i < 60; i++) {
      const dur = pick(r, [rat(1, 8), rat(1, 16), rat(1, 4), ...(triplets ? [rat(1, 12), rat(1, 6)] : [])]);
      if (r() < 0.8) notes.push({ id: `n${k}_${i}`, start: at, dur, pitch: int(r, 48, 80), vol: pick(r, [8, 10, 12]), tie: "none" });
      at = add(at, dur);
    }
    return { id: `t${k + 1}`, playerId: "p1", name: `t${k + 1}`, color: "", role: "free", mute: false, solo: false, notes, spelling: {} };
  });
  const end = tracks.flatMap((t) => t.notes.map((n) => add(n.start, n.dur))).reduce((a, b) => (cmp(a, b) > 0 ? a : b), ZERO);
  const tempo = new Map<number, number>([[0, 100]]);
  for (let i = 0; i < 30; i++) tempo.set(int(r, 1, Math.floor((end.n / end.d) * 16) - 1), int(r, 60, 180));
  return { ...emptySong({ title: "", author: "", profileId }), players: [player(instrument)], tracks, tempo: [...tempo].sort((a, b) => a[0] - b[0]).map(([at, bpm]) => ({ at: rat(at, 16), bpm })) };
}

const heardTempo = (list: readonly TempoEvent[], end: Rat) =>
  audibleTempo(normalizeTempo([{ at: ZERO, bpm: 120 }, ...list])).filter((e) => cmp(e.at, end) < 0).map((e) => `${text(e.at)} ${e.bpm}`);
const sound = (notes: Parameters<typeof mergeTies>[0]) => mergeTies(notes).map((n) => `${text(n.start)} ${text(n.dur)} ${n.pitch} ${n.vol}`);

/** 붙여넣는 글을 다시 읽으면 음, 템포, 길이가 곡과 같다 */
function expectSame(mml: string, song: Song, note: string) {
  const parsed = texts(mml).map((x) => parseMml(x, { lengths: MOBILE_PROFILE.length }));
  const end = song.tracks.flatMap((t) => t.notes.map((n) => add(n.start, n.dur))).reduce((a, b) => (cmp(a, b) > 0 ? a : b), ZERO);
  song.tracks.forEach((t, k) => expect(sound(parsed[k]!.notes), `${note} ${t.id}`).toEqual(sound(t.notes)));
  for (const p of parsed.slice(song.tracks.length)) expect(p.notes, note).toEqual([]);
  expect(heardTempo(parsed.flatMap((p) => p.tempo), end), note).toEqual(heardTempo(song.tempo, end));
  expect(text(parsed.map((p) => p.gameEnd).reduce((a, b) => (cmp(a, b) > 0 ? a : b), ZERO)), note).toBe(text(end));
}

const limited = (limit: number): GameProfile => ({ ...MOBILE_PROFILE, charLimitPerScore: limit });
const ids = (s: Song) => s.tracks.map((t) => t.id);

describe("템포 트랙", { timeout: 60_000 }, () => {
  it("한도 안이면 더하지 않고, 넘으면 맨 뒤에 하나 더한다. 음과 템포, 길이는 그대로다", () => {
    let added = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const count = 1 + (seed % 3);
      const s = randomSong(seed, count);
      const roomy = gameScores(s, 6, 6, 2400)[0]!;
      expect(roomy.tempoTrack).toBeUndefined();
      expect(texts(roomy.text)).toHaveLength(count);
      const limit = Math.max(...roomy.texts.map((t) => t.text.length)) - 1;
      const tight = gameScores(s, 6, 6, limit)[0]!;
      expectSame(tight.text, s, `씨앗 ${seed}`);
      const paste = gamePaste(s, ids(s), 6, 6, { tempo: true, charLimit: limit });
      expectSame(paste.text, s, `씨앗 ${seed} 게임에 넣기`);
      expect(paste.tempoTrack === undefined).toBe(tight.tempoTrack === undefined);
      expect(gameTimeline(s, MOBILE_PROFILE)).toBe(gameTimeline(s, limited(limit)));
      if (tight.tempoTrack === undefined) continue;
      added++;
      expect(texts(tight.text)).toHaveLength(count + 1);
      expect(texts(tight.text)[count]).toBe(tight.tempoTrack);
      expect(tight.tempoTrack.length).toBeLessThanOrEqual(limit);
      expect(tight.texts.map((t) => t.trackId)).toEqual(ids(s));
      expect(Math.max(...tight.texts.map((t) => t.text.length))).toBeLessThanOrEqual(limit);
    }
    expect(added).toBeGreaterThan(20);
  });

  it("4트랙 이상, 오르골, PC, 템포를 끈 복사, 템포가 없는 곡에는 더하지 않는다", () => {
    const widest = (s: Song) => Math.max(...gameScores(s, 6, 6, 2400).flatMap((x) => x.texts.map((t) => t.text.length)));
    const tight = (s: Song) => gameScores(s, 6, 6, widest(s) - 1).map((x) => x.tempoTrack);
    expect(tight(randomSong(1, 3))[0]).toBeDefined();
    expect(tight(randomSong(1, 4))).toEqual([undefined]);
    expect(tight(randomSong(1, 3, { instrument: "music-box" }))).toEqual([undefined]);
    expect(tight(randomSong(1, 3, { profileId: PC_PROFILE.id }))).toEqual([undefined]);
    expect(tight({ ...randomSong(1, 3), tempo: [] })).toEqual([undefined]);
    const s = randomSong(1, 3);
    expect(gamePaste(s, ids(s), 6, 6, { tempo: false, charLimit: widest(s) - 1 }).tempoTrack).toBeUndefined();
  });

  it("맨 끝에 버려질 쉼표를 두고, 다시 읽은 템포가 다르면 쓰지 않는다", () => {
    expect(tempoTrackText([{ at: ZERO, bpm: 60 }, { at: rat(1), bpm: 200 }], MOBILE_PROFILE)).toBe("t60r1t200r64");
    expect(tempoTrackText([], MOBILE_PROFILE)).toBeUndefined();
    expect(tempoTrackText([{ at: rat(1, 300), bpm: 60 }], MOBILE_PROFILE)).toBeUndefined();
  });

  it("바로 앞 템포와의 사이를 쉼표로 쓸 수 없는 템포는 음이 있는 트랙에 남긴다", () => {
    const base = randomSong(3, 3);
    // 1/3과 1/3+1/64+1/192 자리: 처음부터는 쓸 수 있어도 둘 사이는 게임 길이로 쓸 수 없는 자리가 섞인다
    const s: Song = { ...base, tempo: [...base.tempo, { at: rat(1, 3), bpm: 77 }, { at: rat(3, 8), bpm: 78 }, { at: rat(5, 12), bpm: 79 }].sort((a, b) => cmp(a.at, b.at)).filter((e, k, all) => k === 0 || cmp(e.at, all[k - 1]!.at) > 0) };
    const widest = Math.max(...gameScores(s, 6, 6, 2400)[0]!.texts.map((t) => t.text.length));
    const tight = gameScores(s, 6, 6, widest - 1)[0]!;
    expect(tight.tempoTrack).toBeDefined();
    expectSame(tight.text, s, "촘촘한 템포");
  });

  it("악보책 나누기: 템포 트랙으로 한 권에 들어가면 나누지 않고, 나눠도 권마다 음과 템포를 지킨다", () => {
    let used = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = randomSong(seed, 3, { triplets: false });
      const widest = Math.max(...gameScores(s, 6, 6, 2400)[0]!.texts.map((t) => t.text.length));
      const one = splitSong(s, limited(widest - 1));
      const [part] = one.parts;
      if (one.parts.length === 1) {
        expect(part!.tempoTracks.size, `씨앗 ${seed}`).toBe(1);
        expectSame(playerScores(s, part!.texts, 6, 6, part!.tempoTracks)[0]!.text, s, `씨앗 ${seed}`);
      }
      const many = splitSong(s, limited(200));
      expect(many.parts.length).toBeGreaterThan(1);
      used += many.parts.filter((p) => p.tempoTracks.size > 0).length;
      for (const p of many.parts) {
        expect(p.lossy, `씨앗 ${seed}`).toEqual([]);
        expect(p.texts.every((t) => t.text.length <= 200)).toBe(true);
        const channels = texts(playerScores(s, p.texts, 6, 6, p.tempoTracks)[0]!.text);
        expect(channels).toHaveLength(3 + p.tempoTracks.size);
        const until = add(p.end, { n: -p.trim.n, d: p.trim.d });
        const want = [...s.tempo.filter((e) => cmp(e.at, p.start) <= 0).slice(-1).map((e) => ({ at: ZERO, bpm: e.bpm })), ...s.tempo.filter((e) => cmp(e.at, p.start) > 0 && cmp(e.at, until) < 0).map((e) => ({ at: add(e.at, { n: -p.start.n, d: p.start.d }), bpm: e.bpm }))];
        const length = add(until, { n: -p.start.n, d: p.start.d });
        expect(heardTempo(channels.flatMap((c) => parseMml(c, { lengths: MOBILE_PROFILE.length }).tempo), length), `씨앗 ${seed}`).toEqual(heardTempo(want, length));
      }
    }
    expect(used).toBeGreaterThan(0);
  });
});
