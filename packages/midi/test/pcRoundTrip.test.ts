import { describe, expect, it } from "vitest";
import { assignTab, emptySong, hasFixedPitch, instrumentsOf, isSilentPitch, MOBILE_PROFILE, PC_PROFILE, rat, soundingRangeOf, soundingShift, type GameProfile, type Note, type Song } from "@mmlce/core";
import { read3mle, readMmi, write3mle, writeMmi } from "@mmlce/fileio";
import { gameScores, parseMml } from "@mmlce/mml";
import { analyzeGp, analyzeMidi, drumInstrument, instrumentRef, midiToSong, readMusicXml, readSmf, songToMusicXml, songToSmf, suggestPlan, writeSmf, type GpScore, type ImportPlan, type MidiAnalysis, type Smf } from "../src/index.js";

/** PC 악기를 모두 내보냈다가 다시 읽어 견준다: 음이 빠지거나 높이가 바뀌면 실패한다 */
const ids = instrumentsOf(PC_PROFILE).map((i) => i.id);
const quarter = (pitch: number, i: number): Note => ({ id: `n${i}`, start: rat(i, 4), dur: rat(1, 4), pitch, vol: 12, tie: "none" });
const pcSong = (canonical: string, pitches: readonly number[], profileId = "pc"): Song => ({
  ...emptySong({ title: "", author: "", profileId }),
  players: [{ id: "p", name: "악보", instrument: instrumentRef(canonical) }],
  tracks: [{ id: "t", playerId: "p", name: "트랙", color: "#000000", role: "free", mute: false, solo: false, spelling: {}, notes: pitches.map(quarter) }],
});
const notesOf = (song: Song) => song.tracks.flatMap((t) => t.notes).sort((a, b) => a.start.n / a.start.d - b.start.n / b.start.d);
const written = (song: Song) => notesOf(song).map((n) => n.pitch);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const silent = (id: string, pitch: number) => isSilentPitch(pitch, soundingRangeOf(PC_PROFILE, id));
/** 추천 대신 이 악기로 가져온다 (사용자가 가져오기 창에서 고른 것과 같다) */
const as = (analysis: MidiAnalysis, id: string, profile: GameProfile = PC_PROFILE, more: Partial<ImportPlan> = {}) => {
  const plan = suggestPlan(analysis, profile);
  return midiToSong(analysis, { ...plan, ...more, players: plan.players.slice(0, 1).map((p) => ({ ...p, instrument: instrumentRef(id) })) }, profile);
};
const viaMidi = (song: Song) => analyzeMidi(readSmf(writeSmf(songToSmf(song))));
const viaXml = (song: Song) => readMusicXml(songToMusicXml(song)).analysis;
const drums = (keys: readonly number[]): Smf => ({
  format: 1,
  ppq: 480,
  tracks: [{ events: keys.flatMap((pitch, i) => [{ tick: i * 480, type: "noteOn", channel: 9, pitch, velocity: 100 } as const, { tick: i * 480 + 240, type: "noteOff", channel: 9, pitch } as const]) }],
});

describe("PC 악기마다 내보냈다가 다시 읽기", () => {
  it.each(ids)("%s: 마비꼬(.mmi)와 3MLE 파일은 악기도 모든 음도 그대로", (id) => {
    const pitches = range(11, 119);
    const song = pcSong(id, pitches);
    for (const back of [readMmi(writeMmi(song).text, undefined, { profileId: "pc" }).song, read3mle(write3mle(song).text, { profileId: "pc" }).song]) {
      expect(back.players[0]!.instrument.canonical).toBe(id);
      expect(written(back)).toEqual(pitches);
    }
  });

  it.each(ids.filter((id) => !hasFixedPitch(PC_PROFILE, id)))("%s: MIDI와 MusicXML은 같은 악기로 가져오면 소리 없는 음까지 그대로", (id) => {
    const shift = soundingShift(PC_PROFILE, id);
    // MIDI가 담을 수 있는 높이(127)까지. 그보다 높게 나는 음은 옥타브로 접고 알린다
    const midi = range(12, 127 - shift);
    expect(written(as(viaMidi(pcSong(id, midi)), id).song)).toEqual(midi);
    const xml = range(12, 119);
    expect(written(as(viaXml(pcSong(id, xml)), id, PC_PROFILE, { quantize: { exact: true } }).song)).toEqual(xml);
  });

  it.each(ids.filter((id) => hasFixedPitch(PC_PROFILE, id)))("%s: 타악기는 소리 나는 음만 나가고, 다시 가져와도 하나도 빠지지 않는다", (id) => {
    const pitches = range(11, 119);
    const hits = pitches.filter((p) => !silent(id, p));
    for (const analysis of [viaMidi(pcSong(id, pitches)), viaXml(pcSong(id, pitches))]) {
      const { song, unmappedDrums } = as(analysis, id);
      expect(notesOf(song).map((n) => n.start)).toEqual(hits.map((p) => quarter(p, p - 11).start));
      expect(written(song).some((p) => silent(id, p))).toBe(false);
      expect(unmappedDrums).toBe(0);
      // 다른 소리(심벌즈의 징)는 그 소리로 돌아온다
      const own = PC_PROFILE.pitchedKeys?.[id] ?? [];
      expect(written(song).filter((p) => own.includes(p))).toEqual(own);
    }
  });

  it("추천대로 가져와도 게임에서 나는 높이가 같다", () => {
    for (const id of ids.filter((x) => !hasFixedPitch(PC_PROFILE, x))) {
      const pitches = range(12, 100).filter((p) => !silent(id, p));
      const analysis = viaMidi(pcSong(id, pitches));
      const { song } = midiToSong(analysis, suggestPlan(analysis, PC_PROFILE), PC_PROFILE);
      const to = song.players[0]!.instrument.canonical;
      expect(written(song).map((p) => p + soundingShift(PC_PROFILE, to)), `${id} → ${to}`).toEqual(pitches.map((p) => p + soundingShift(PC_PROFILE, id)));
    }
  });

  it("피아노의 낮은 시(23)도 옥타브가 바뀌지 않는다", () => {
    const song = as(viaMidi(pcSong("piano", [11, 12])), "piano").song;
    expect(written(song)).toEqual([11, 12]);
    expect(parseMml(gameScores(song, 6)[0]!.texts[0]!.text).notes.map((n) => n.pitch)).toEqual([11, 12]);
  });

  it("심벌즈의 징(o2d+)은 크래시가 아니라 차이나 심벌로 나간다", () => {
    const keys = songToSmf(pcSong("cymbal", [39, 60])).tracks.flatMap((t) => t.events).flatMap((e) => (e.type === "noteOn" ? [e.pitch] : []));
    expect(keys).toEqual([52, 49]);
  });

  it("모바일 심벌즈는 어느 높이든 같은 소리라 모두 크래시로 나간다", () => {
    const song = pcSong("cymbal", [27, 39, 60, 108], "mobile");
    const keys = songToSmf(song).tracks.flatMap((t) => t.events).flatMap((e) => (e.type === "noteOn" ? [e.pitch] : []));
    expect(keys).toEqual([49, 49, 49, 49]);
    // MusicXML의 midi-unpitched는 1부터 센다
    expect([...songToMusicXml(song).matchAll(/<midi-unpitched>(\d+)</g)].map((m) => m[1])).toEqual(["50"]);
    // 차이나 심벌(52)도 모바일에서는 같은 심벌즈
    expect(written(as(analyzeMidi(drums([49, 52])), "cymbal", MOBILE_PROFILE).song)).toEqual([MOBILE_PROFILE.percussionPitch, MOBILE_PROFILE.percussionPitch]);
  });
});

describe("드럼 파트를 작은북으로 가져오기", () => {
  const keys = [36, 38, 40, 42, 49];
  it("GM 스네어(38, 40)를 치고, 칠 악기가 없는 소리만 센다", () => {
    const analysis = analyzeMidi(drums(keys));
    const one = as(analysis, "snare-drum");
    expect(notesOf(one.song).map((n) => [n.start, n.pitch])).toEqual([[rat(1, 4), PC_PROFILE.percussionPitch], [rat(1, 2), PC_PROFILE.percussionPitch]]);
    // 큰북과 심벌즈 소리는 연주자를 더하면 치므로 세지 않는다 (모바일과 같다)
    expect(one.unmappedDrums).toBe(1);
    const part = analysis.parts.map((p) => p.id);
    const three = midiToSong(analysis, { players: ["bass-drum", "snare-drum", "cymbal"].map((id) => ({ name: id, instrument: instrumentRef(id), parts: part, chords: 1 })) }, PC_PROFILE);
    expect(three.song.tracks.map((t) => t.notes.length)).toEqual([1, 2, 1]);
    expect(three.unmappedDrums).toBe(1);
    expect(as(analysis, "bass-drum").unmappedDrums).toBe(3);
  });

  it("모바일의 대응은 그대로다", () => {
    const analysis = analyzeMidi(drums(keys));
    const { song, unmappedDrums } = midiToSong(analysis, suggestPlan(analysis, MOBILE_PROFILE), MOBILE_PROFILE);
    expect(song.tracks.map((t) => t.notes.length)).toEqual([1, 1]);
    expect(unmappedDrums).toBe(3);
    expect([38, 40].map(drumInstrument)).toEqual([undefined, undefined]);
  });
});

describe("내려 적는 악기", () => {
  const GUITAR = [64, 59, 55, 50, 45, 40];
  const gp = {
    format: "Guitar Pro 7", title: "", bars: [{ beats: 4, unit: 4, fifths: 0 }],
    tracks: [{ group: "1", name: "Guitar", program: 29, drum: false, strings: GUITAR, capo: 0, bars: [[[[6, 3, 43], [5, 2, 47], [4, 0, 50], [1, 5, 69]].map(([string, fret, pitch]) => ({ dur: { type: 4, dots: 0 }, notes: [{ string, fret, pitch }] }))]] }],
  } as unknown as GpScore;

  it("기타 프로의 줄과 프렛이 그대로 보이게 튜닝도 함께 내린다. 모바일은 파일 튜닝 그대로", () => {
    const { analysis } = analyzeGp(gp, { tuningName: () => "standard" });
    const frets = (song: Song, strings: readonly number[]) => assignTab(notesOf(song), { strings, capo: 0, maxFret: 24 }).flatMap((e) => e.notes.map((n) => [n.at?.string, n.at?.fret]));
    const want = [[6, 3], [5, 2], [4, 0], [1, 5]];
    const pc = as(analysis, "electric-guitar", PC_PROFILE, { quantize: { exact: true } }).song;
    expect(pc.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: GUITAR.map((p) => p - 24) });
    expect(frets(pc, pc.players[0]!.tab!.strings!)).toEqual(want);
    expect(as(analysis, "lute", PC_PROFILE, { quantize: { exact: true } }).song.players[0]!.tab).toEqual({ tuning: "standard", capo: 0 });
    const mobile = as(analysis, "lute", MOBILE_PROFILE, { quantize: { exact: true } }).song;
    expect(mobile.players[0]!.tab).toEqual({ tuning: "standard", capo: 0 });
    expect(frets(mobile, GUITAR)).toEqual(want);
  });

  it("화음을 줄일 때 들리는 높이로 견준다: PC와 모바일이 같은 음을 남긴다", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    // 피아노(두 손)와 바이올린이 가까운 높이에서 겹친다. PC에서 피아노는 한 옥타브, 바이올린은 두 옥타브 내려 적는다
    const part = (program: number, channel: number, size: number, low: number): Smf["tracks"][number] => ({
      events: [
        { tick: 0, type: "program", channel, program },
        ...range(0, 15).flatMap((k) => {
          const pitches = [...new Set(range(1, size).map(() => low + random(30)))];
          return [
            ...pitches.map((pitch) => ({ tick: k * 480, type: "noteOn", channel, pitch, velocity: 60 + random(60) }) as const),
            ...pitches.map((pitch) => ({ tick: k * 480 + 470, type: "noteOff", channel, pitch }) as const),
          ];
        }),
      ],
    });
    const analysis = analyzeMidi({ format: 1, ppq: 480, tracks: [part(0, 0, 7, 45), part(40, 1, 3, 55)] });
    for (const order of [undefined, "fresh"] as const) {
      const heard = (profile: GameProfile) => {
        const plan = suggestPlan(analysis, profile);
        const { song } = midiToSong(analysis, { ...plan, ...(order ? { order } : {}), merge: false, fill: false, players: plan.players.map((p) => ({ ...p, chords: 3, ...(order ? { preset: "score" as const } : {}) })) }, profile);
        return song.players.map((p) => song.tracks.filter((t) => t.playerId === p.id).flatMap((t) => t.notes.map((n) => `${n.start.n}/${n.start.d}:${n.pitch + soundingShift(profile, p.instrument.canonical)}`)).sort());
      };
      expect(heard(PC_PROFILE), order ?? "기본").toEqual(heard(MOBILE_PROFILE));
    }
  });
});
