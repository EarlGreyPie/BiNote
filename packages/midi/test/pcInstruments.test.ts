import { describe, expect, it } from "vitest";
import { emptySong, instrumentsOf, isSilentPitch, MOBILE_PROFILE, PC_PROFILE, PROFILES, rat, soundingRangeOf, type GameProfile, type Song } from "@mmlce/core";
import { gameScores, parseMml, pitchlessForOutput, splitSong, validateSong } from "@mmlce/mml";
import { analyzeMidi, gmDrumKey, gmProgramOf, midiToSong, readSmf, readMusicXml, songToMusicXml, songToSmf, suggestInstrument, suggestionIn, suggestPlan, writeSmf, type Smf } from "../src/index.js";

const midi = (program: number, pitches: readonly number[]): Smf => ({
  format: 1,
  ppq: 480,
  tracks: [
    {
      events: [
        { tick: 0, type: "program", channel: 0, program } as const,
        ...pitches.flatMap((pitch, i) => [
          { tick: i * 480, type: "noteOn", channel: 0, pitch, velocity: 100 } as const,
          { tick: i * 480 + 480, type: "noteOff", channel: 0, pitch } as const,
        ]),
      ],
    },
  ],
});
const imported = (smf: Smf, profile: GameProfile) => {
  const analysis = analyzeMidi(smf);
  return midiToSong(analysis, suggestPlan(analysis, profile), profile).song;
};
const written = (song: Song) => song.tracks.flatMap((t) => t.notes).sort((a, b) => a.start.n / a.start.d - b.start.n / b.start.d).map((n) => n.pitch);
const instrument = (song: Song) => song.players.map((p) => p.instrument.canonical);
const pcSong = (canonical: string, pitches: readonly number[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "pc" }),
  players: [{ id: "p", name: "", instrument: { canonical } }],
  tracks: [{ id: "t", playerId: "p", name: "", color: "", role: "free", mute: false, solo: false, spelling: {}, notes: pitches.map((pitch, i) => ({ id: `n${i}`, start: rat(i, 4), dur: rat(1, 4), pitch, vol: 12, tie: "none" as const })) }],
});

describe("PC 악기: MIDI 가져오기와 내보내기", () => {
  it("PC 곡에는 PC에 있는 악기만 권한다", () => {
    const have = new Set(instrumentsOf(PC_PROFILE).map((i) => i.id));
    for (let program = 0; program < 128; program++) {
      const part = { program, suggestion: suggestInstrument(program) };
      const s = suggestionIn(PC_PROFILE, part);
      for (const id of [s.canonical, ...s.alternatives]) expect(have.has(id), `${program} ${id}`).toBe(true);
      expect(suggestionIn(MOBILE_PROFILE, part)).toBe(part.suggestion);
    }
    expect([33, 42, 58, 78, 27].map((p) => suggestionIn(PC_PROFILE, { program: p, suggestion: suggestInstrument(p) }).canonical)).toEqual(["bass-guitar", "cello", "tuba", "whistle", "electric-guitar"]);
  });

  it("적은 음보다 위로 나는 악기는 그만큼 내려 적어 같은 높이로 나게 한다. 모바일은 그대로", () => {
    const violin = midi(40, [55, 76, 95]);
    expect(instrument(imported(violin, PC_PROFILE))).toEqual(["violin"]);
    expect(written(imported(violin, PC_PROFILE))).toEqual([31, 52, 71]);
    expect(written(imported(violin, MOBILE_PROFILE))).toEqual([55, 76, 95]);
    // 피아노 건반이 PC 피아노의 소리 나는 음에 들어간다. o0c보다 낮아지는 음은 MML로 적을 수 없어 그대로 둔다
    expect(written(imported(midi(0, [22, 24, 60, 108]), PC_PROFILE))).toEqual([22, 12, 48, 96]);
    expect(written(imported(midi(33, [28, 43]), PC_PROFILE))).toEqual([16, 31]);
  });

  it("꾸밈음과 트릴·하모닉스 높이도 본음과 함께 내려 적어 간격을 지킨다", () => {
    const first = analyzeMidi(midi(40, [72, 76, 79]));
    const analysis = {
      ...first,
      parts: first.parts.map((p) => ({
        ...p,
        notes: p.notes.map((n, i) => (i === 0 ? n : i === 1 ? { ...n, grace: { id: "g", notes: [{ pitch: 74 }] } } : { ...n, tech: { id: "t", trill: { pitch: 81, length: 16 } } })),
      })),
    };
    const of = (profile: GameProfile) => written(midiToSong(analysis, { ...suggestPlan(analysis, profile), quantize: { exact: true }, graces: true, techniques: ["trill"] }, profile).song);
    const mobile = of(MOBILE_PROFILE);
    expect(new Set(mobile)).toEqual(new Set([72, 74, 76, 79, 81]));
    expect(of(PC_PROFILE)).toEqual(mobile.map((p) => p - 24));
  });

  it("MIDI와 MusicXML로 내보냈다가 PC 곡으로 다시 가져오면 적은 음이 같다", () => {
    for (const [id, notes] of [["violin", [28, 50, 71]], ["piano", [12, 60, 96]], ["bass-guitar", [16, 40]], ["lute", [28, 100]], ["cello", [12, 58]]] as const) {
      const song = pcSong(id, notes);
      const back = imported(readSmf(writeSmf(songToSmf(song))), PC_PROFILE);
      expect(instrument(back), id).toEqual([id]);
      expect(written(back), id).toEqual(notes);
      const analysis = readMusicXml(songToMusicXml(song)).analysis;
      expect(written(midiToSong(analysis, suggestPlan(analysis, PC_PROFILE), PC_PROFILE).song), `${id} xml`).toEqual(notes);
    }
  });

  it("모든 PC 악기에 내보낼 GM 번호나 드럼 건반이 있다", () => {
    for (const { id } of instrumentsOf(PC_PROFILE)) expect(id === "piano" || gmDrumKey(id, PC_PROFILE) !== undefined || gmProgramOf(id) > 0, id).toBe(true);
  });
});

describe("PC 악기: 곡 검사와 게임에 넣을 글", () => {
  const silent = (song: Song) => validateSong(song, PROFILES[song.meta.profileId]!).filter((d) => d.code === "silent-pitch");

  it("소리 나지 않는 음을 가까운 범위와 함께 알린다. 모바일 곡에는 없다", () => {
    const song = pcSong("violin", [40, 72]);
    expect(silent(song).map((d) => [d.noteId, d.params])).toEqual([["n1", { min: "o1e", max: "o4b" }]]);
    expect(silent(pcSong("bass-guitar", [57])).map((d) => d.params)).toEqual([{ min: "o0d", max: "o3g" }]);
    expect(silent({ ...song, meta: { ...song.meta, profileId: "mobile" } })).toEqual([]);
  });

  it("모바일 전용 악기를 쓴 곡은 그대로 두고 알린다", () => {
    expect(validateSong(pcSong("folk-guitar", [60]), PC_PROFILE).map((d) => d.code)).toContain("instrument-not-in-game");
  });

  it("심벌즈 o2d+는 다른 소리(징)라 높이를 모으지 않는다", () => {
    expect(pitchlessForOutput(pcSong("cymbal", [39, 60]), PC_PROFILE).tracks[0]!.notes[0]!.pitch).toBe(39);
  });

  it("소리 나지 않는 북·심벌즈 음은 한 높이로 모으지 않아 내보내도 소리가 없다", () => {
    for (const id of ["bass-drum", "snare-drum", "cymbal"]) {
      const song = pcSong(id, [20, 30, 100]);
      const text = gameScores(song, 6)[0]!.texts[0]!.text;
      expect(parseMml(text).notes.map((n) => n.pitch), id).toEqual([20, 60, 100]);
      expect(parseMml(splitSong(song, PC_PROFILE).parts[0]!.texts[0]!.text).notes.map((n) => n.pitch), id).toEqual([20, 60, 100]);
    }
    expect(pitchlessForOutput(pcSong("cymbal", [20, 60]), MOBILE_PROFILE).tracks[0]!.notes.map((n) => n.pitch)).toEqual([60, 60]);
  });

  it("적을 수 없는 소리 없는 음은 옥타브를 옮겨 소리 나게 하지 않고, 적을 수 있는 소리 없는 높이로 적는다", () => {
    for (const id of ["piano", "bass-guitar", "bass-drum"]) {
      const song = pcSong(id, [5, 40]);
      const [low, high] = parseMml(gameScores(song, 6)[0]!.texts[0]!.text).notes.map((n) => n.pitch);
      expect(isSilentPitch(low!, soundingRangeOf(PC_PROFILE, id)), id).toBe(true);
      expect(high, id).toBe(id === "bass-drum" ? 60 : 40);
    }
  });

  it("빈 채널에 되살린 음의 볼륨은 들리는 높이로 손을 갈라 정한다: 내려 적는 PC 피아노도 모바일과 같다", () => {
    // 60은 내내, 72와 74는 앞뒤 한 박만. 두 화음으로 줄이면 58이 빠졌다가 그 사이 쉼에 되살아난다 (60과 58은 다른 손)
    const on = (tick: number, pitch: number) => ({ tick, type: "noteOn", channel: 0, pitch, velocity: 100 }) as const;
    const off = (tick: number, pitch: number) => ({ tick, type: "noteOff", channel: 0, pitch }) as const;
    const smf: Smf = { format: 1, ppq: 480, tracks: [{ events: [{ tick: 0, type: "program", channel: 0, program: 0 }, on(0, 60), on(0, 72), on(0, 58), off(480, 72), on(1440, 74), off(1920, 74), off(1920, 60), off(1920, 58)] }] };
    const analysis = analyzeMidi(smf);
    const restored = (profile: GameProfile) => {
      const plan = suggestPlan(analysis, profile);
      const { song } = midiToSong(analysis, { ...plan, players: plan.players.map((p) => ({ ...p, chords: 2, preset: "top" as const })) }, profile);
      return song.tracks.flatMap((t) => t.notes).filter((n) => n.start.n > 0 && n.pitch < 60).map((n) => [n.pitch, n.vol]);
    };
    const mobile = restored(MOBILE_PROFILE);
    expect(mobile.map(([pitch]) => pitch)).toEqual([58]);
    expect(restored(PC_PROFILE)).toEqual(mobile.map(([pitch, vol]) => [pitch! - 12, vol]));
  });
});
