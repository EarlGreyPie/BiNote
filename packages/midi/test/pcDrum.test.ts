import { describe, expect, it } from "vitest";
import { DRUM_PARTS, drumPartAt, heardPitch, isPending, MOBILE_PROFILE, PC_PROFILE, PROFILES, rat, type GameProfile, type Song } from "@mmlce/core";
import { validateSong } from "@mmlce/mml";
import { analyzeGp, analyzeMidi, drumInstrument, drumKitPitch, gmDrumKey, midiToSong, playedKeyPitch, readSmf, readMusicXml, songToSmf, songToMusicXml, suggestPlan, writeSmf, type GpScore, type Smf } from "../src/index.js";

/** 10번 채널 드럼만 있는 MIDI. hits = [16분음표 자리, 건반] */
const drums = (hits: readonly (readonly [number, number])[], channel = 9): Smf => ({
  format: 1,
  ppq: 480,
  tracks: [
    {
      events: hits
        .flatMap(([at, pitch]) => [
          { tick: at * 120, type: "noteOn", channel, pitch, velocity: 100 } as const,
          { tick: at * 120 + 110, type: "noteOff", channel, pitch } as const,
        ])
        .sort((a, b) => a.tick - b.tick),
    },
  ],
});
const imported = (smf: Smf, profile: GameProfile) => {
  const analysis = analyzeMidi(smf);
  return midiToSong(analysis, suggestPlan(analysis, profile), profile);
};
const pitches = (song: Song) => [...new Set(song.tracks.flatMap((t) => t.notes.map((n) => n.pitch)))].sort((a, b) => a - b);
const codes = (song: Song) => validateSong(song, PROFILES[song.meta.profileId]!).map((d) => d.code);

/** 킥·스네어·하이햇이 겹치는 한 마디 + 필인 + 카우벨 */
const BEAT: readonly (readonly [number, number])[] = [
  [0, 36], [0, 42], [0, 49], [2, 42], [4, 38], [4, 42], [6, 46], [8, 36], [8, 42], [10, 44], [12, 50], [13, 47], [14, 43], [15, 56],
];

describe("PC 드럼: 부위 표", () => {
  it("o2f 베이스 드럼부터 o4f 라이드 컵까지 15곳이고, 반음은 표에 없다", () => {
    expect(DRUM_PARTS).toHaveLength(15);
    expect([41, 45, 57, 60, 65].map(drumPartAt)).toEqual(["bass", "snare", "closed-hat", "crash", "ride-cup"]);
    expect([40, 42, 44, 49, 54, 58, 61, 66].map(drumPartAt)).toEqual(Array(8).fill(undefined));
  });

  it("GM 드럼 번호를 부위로 옮기고, 림숏·고스트·초크는 치는 방법이 적혀 있을 때만 가른다", () => {
    expect([36, 38, 42, 46, 49, 51].map((k) => drumPartAt(drumKitPitch(k)!))).toEqual(["bass", "snare", "closed-hat", "open-hat", "crash", "ride"]);
    expect([drumKitPitch(38, "rim-shot"), drumKitPitch(38, "ghost"), drumKitPitch(49, "choke"), drumKitPitch(36, "ghost")]).toEqual([47, 50, 62, 41]);
    expect([39, 54, 56, 60, 75].map((k) => drumKitPitch(k))).toEqual(Array(5).fill(undefined));
  });

  it("내보낸 GM 건반을 다시 가져오면 GM으로 나뉘는 부위는 같은 음으로 돌아온다", () => {
    const key = gmDrumKey("drum", PC_PROFILE)!;
    const lost = new Set(["rim-shot", "ghost", "crash-choke"]);
    for (const { pitch, part } of DRUM_PARTS) if (!lost.has(part)) expect(drumKitPitch(key(pitch)), part).toBe(pitch);
    expect(gmDrumKey("piano", PC_PROFILE)).toBeUndefined();
  });
});

describe("PC 드럼: MIDI 가져오기와 내보내기", () => {
  it("PC 곡은 드럼 한 악기로 모두 옮기고 겹친 부위도 남긴다. 표에 없는 소리만 뺀 수로 센다", () => {
    const { song, unmappedDrums } = imported(drums(BEAT), PC_PROFILE);
    expect(song.players.map((p) => p.instrument)).toEqual([{ canonical: "drum", program: 27 }]);
    expect(song.tracks.flatMap((t) => t.notes)).toHaveLength(BEAT.length - 1);
    expect(song.tracks.length).toBeLessThanOrEqual(PC_PROFILE.maxChordsPerPlayer);
    expect(pitches(song)).toEqual([41, 43, 45, 52, 53, 55, 57, 59, 60]);
    expect(unmappedDrums).toBe(1);
    expect(codes(song)).not.toContain("drum-other-pitch");
  });

  it("모바일 곡은 지금처럼 큰북과 심벌즈로만 옮긴다", () => {
    const { song, unmappedDrums } = imported(drums(BEAT), MOBILE_PROFILE);
    expect(song.players.map((p) => p.instrument.canonical)).toEqual(["bass-drum", "cymbal"]);
    expect(pitches(song)).toEqual([MOBILE_PROFILE.percussionPitch]);
    expect(unmappedDrums).toBe(BEAT.filter(([, k]) => drumInstrument(k) === undefined).length);
  });

  it("MIDI로 내보내면 10번 채널의 부위 건반으로 나가고, 다시 가져와도 같은 음이다", () => {
    const { song } = imported(drums(BEAT), PC_PROFILE);
    const smf = songToSmf(song);
    const on = smf.tracks.flatMap((t) => t.events).filter((e) => e.type === "noteOn");
    expect(new Set(on.map((e) => e.channel))).toEqual(new Set([9]));
    expect(pitches(imported(readSmf(writeSmf(smf)), PC_PROFILE).song)).toEqual(pitches(song));
  });

  it("MusicXML로 내보내면 부위마다 소리를 나눠 적고, 다시 가져와도 같은 음이다", () => {
    const { song } = imported(drums(BEAT), PC_PROFILE);
    const xml = songToMusicXml(song);
    expect(xml.match(/<midi-unpitched>/g)).toHaveLength(9);
    const { analysis } = readMusicXml(xml);
    expect(pitches(midiToSong(analysis, { ...suggestPlan(analysis, PC_PROFILE), quantize: { exact: true } }, PC_PROFILE).song)).toEqual(pitches(song));
  });
});

describe("PC 드럼: 기타 프로", () => {
  it("림숏, 고스트, 초크를 표의 부위로 가른다", () => {
    const beat = (note: { pitch: number; stroke?: "rim-shot" | "choke"; ghost?: boolean }) => ({ dur: { type: 4, dots: 0 }, notes: [note] });
    const score: GpScore = {
      format: "Guitar Pro 7", title: "드럼", bars: [{ beats: 4, unit: 4, fifths: 0 }],
      tracks: [{ group: "1", name: "Drums", program: 0, drum: true, strings: [], capo: 0, bars: [[[beat({ pitch: 38 }), beat({ pitch: 38, stroke: "rim-shot" }), beat({ pitch: 38, ghost: true }), beat({ pitch: 49, stroke: "choke" })]]] }],
    } as unknown as GpScore;
    const { analysis } = analyzeGp(score);
    const { song } = midiToSong(analysis, { ...suggestPlan(analysis, PC_PROFILE), quantize: { exact: true } }, PC_PROFILE);
    expect(song.tracks[0]!.notes.map((n) => n.pitch)).toEqual([45, 47, 50, 62]);
  });

  it("기타 프로 드럼의 꾸밈음도 같은 표로 바꾸고, 표에 없는 꾸밈음은 빠진 드럼 소리로 센다", () => {
    const run = (gracePitch: number, profile: GameProfile, main = 38) => {
      const beat = (pitch: number, extra: object = {}) => ({ dur: { type: 4, dots: 0 }, notes: [{ pitch, velocity: 100, ...extra }] });
      const score = {
        format: "Guitar Pro 7", title: "드럼", bars: [{ beats: 4, unit: 4, fifths: 0 }],
        tracks: [{ group: "1", name: "Drums", program: 0, drum: true, strings: [], capo: 0, bars: [[[beat(main), { ...beat(gracePitch), dur: { type: 16, dots: 0 }, grace: "before" }, beat(main)]]] }],
      } as unknown as GpScore;
      const { analysis } = analyzeGp(score);
      const { song, techniques, unmappedDrums } = midiToSong(analysis, { ...suggestPlan(analysis, profile), quantize: { exact: true }, techniques: ["grace"] }, profile);
      return { pitches: song.tracks.flatMap((t) => t.notes.map((n) => n.pitch)), placed: [...(techniques?.placed ?? [])], unmappedDrums };
    };
    expect(run(38, PC_PROFILE)).toEqual({ pitches: [45, 45, 45], placed: [expect.stringContaining(":grace")], unmappedDrums: 0 });
    expect(run(41, PC_PROFILE).pitches).toEqual([45, 43, 45]);
    // 카우벨은 표에 없다
    expect(run(56, PC_PROFILE)).toEqual({ pitches: [45, 45], placed: [], unmappedDrums: 1 });
    const { percussionPitch } = MOBILE_PROFILE;
    expect(run(35, MOBILE_PROFILE, 36).pitches).toEqual([percussionPitch, percussionPitch, percussionPitch]);
    expect(run(38, MOBILE_PROFILE, 36).pitches).toEqual([percussionPitch, percussionPitch]);
  });

  it("기타 프로 드럼의 트릴 상대 음도 같은 표로 바꾼다", () => {
    const score = {
      format: "Guitar Pro 7", title: "드럼", bars: [{ beats: 4, unit: 4, fifths: 0 }],
      tracks: [{ group: "1", name: "Drums", program: 0, drum: true, strings: [], capo: 0, bars: [[[{ dur: { type: 4, dots: 0 }, notes: [{ pitch: 38, velocity: 100, trill: { pitch: 41, length: 16 } }] }]]] }],
    } as unknown as GpScore;
    const { analysis } = analyzeGp(score);
    const { song } = midiToSong(analysis, { ...suggestPlan(analysis, PC_PROFILE), quantize: { exact: true }, techniques: ["trill"] }, PC_PROFILE);
    expect(pitches(song)).toEqual([43, 45]);
  });
});

describe("PC 드럼: 함께 친 부위가 트랙 수를 넘을 때", () => {
  for (const preset of [undefined, "outer", "top", "doubled", "score"] as const) {
    it(`베이스 드럼과 스네어를 남기고 하이햇부터 뺀다 (${preset ?? "처음 값"})`, () => {
      const analysis = analyzeMidi(drums([[0, 36], [0, 38], [0, 49], [0, 42], [0, 44]]));
      const plan = suggestPlan(analysis, PC_PROFILE);
      const { song } = midiToSong(analysis, { ...plan, players: plan.players.map((p) => ({ ...p, ...(preset ? { preset } : {}) })) }, PC_PROFILE);
      expect(pitches(song).map(drumPartAt)).toEqual(["bass", "snare", "crash"]);
    });
  }
});

describe("PC 드럼: 곡 검사", () => {
  it("표에 없는 음과, 드럼이 없는 게임으로 바꾼 곡을 알린다", () => {
    const { song } = imported(drums(BEAT), PC_PROFILE);
    const odd: Song = { ...song, tracks: song.tracks.map((t, i) => (i === 0 ? { ...t, notes: t.notes.map((n, k) => (k === 0 ? { ...n, start: rat(0), pitch: 42 } : n)) } : t)) };
    expect(codes(odd).filter((c) => c === "drum-other-pitch")).toHaveLength(1);
    const mobile: Song = { ...song, meta: { ...song.meta, profileId: "mobile" } };
    expect(codes(mobile).filter((c) => c === "instrument-not-in-game")).toHaveLength(song.tracks.length);
    const piano: Song = { ...mobile, players: mobile.players.map((p) => ({ ...p, instrument: { canonical: "piano" } })) };
    expect(codes(piano)).not.toContain("instrument-not-in-game");
  });

  it("드럼의 게임 값은 PC에서만 실측 전으로 표시한다", () => {
    expect(isPending(PC_PROFILE, "sampleDecay", "drum")).toBe(true);
    expect(isPending(MOBILE_PROFILE, "sampleDecay", "drum")).toBe(false);
  });
});

describe("MIDI 건반·패드로 타악기 트랙에 칠 때", () => {
  it("드럼은 GM 건반을 부위로 바꾸고, 표에 없는 건반은 누른 음 그대로다", () => {
    expect([36, 38, 42, 46, 49].map((k) => drumPartAt(playedKeyPitch("drum", k, PC_PROFILE)))).toEqual(["bass", "snare", "closed-hat", "open-hat", "crash"]);
    expect(playedKeyPitch("drum", 60, PC_PROFILE)).toBe(60);
  });
  it("큰북·심벌즈는 소리 나지 않는 건반만 바꾸고, 가락 악기와 모바일은 그대로다", () => {
    for (let k = 0; k < 128; k++) {
      expect(playedKeyPitch("piano", k, PC_PROFILE)).toBe(k);
      expect(playedKeyPitch("bass-drum", k, MOBILE_PROFILE)).toBe(k);
      expect(heardPitch(PC_PROFILE, "bass-drum", playedKeyPitch("bass-drum", k, PC_PROFILE))).toBeDefined();
    }
  });
});
