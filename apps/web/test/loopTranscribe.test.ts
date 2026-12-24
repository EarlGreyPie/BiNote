import { cmp, emptySong, MOBILE_PROFILE, rat, toFloat, type Rat, type Song } from "@mmlce/core";
import { midiToSong, shortGaps, suggestPlan, timedPartsToAnalysis, type TimedNote, type TimedPart, type TranscribeTiming } from "@mmlce/midi";
import { canWriteExactly, parseTrackText, pasteSongAt, planPasteAt } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import {
  barsToSpan,
  clockText,
  cropToSpan,
  cutLoopWav,
  defaultTargets,
  keepLoopNotes,
  LOOP_MIN_SECONDS,
  LOOP_PAD_AFTER,
  LOOP_PAD_BEFORE,
  loopFileName,
  loopTiming,
  planLoopClip,
  sourceKeys,
  type LoopAudio,
} from "../src/lib/loopTranscribe";

const profile = MOBILE_PROFILE;
const T120: TranscribeTiming = { tempo: [{ at: rat(0), bpm: 120 }], timeSig: [{ at: rat(0), beats: 4, unit: 4 }], offsetSeconds: 0 };
const part = (notes: readonly TimedNote[], name = "piano"): TimedPart => ({ name, channel: 0, program: 0, notes });
const at = (start: number, dur = 0.2, pitch = 60): TimedNote => ({ start, dur, pitch, velocity: 90 });
/** 악보 하나짜리 곡 (트랙 글마다 트랙 하나) */
const song = (...texts: string[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
  players: [{ id: "p1", name: "악보", instrument: { canonical: "piano" } }],
  tracks: texts.map((text, k) => ({ id: `t${k + 1}`, playerId: "p1", name: `${k + 1}`, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(`t${k + 1}`, { text }).notes, spelling: {}, mml: { text } })),
});

/** 받은 음(보낸 소리 기준 초)을 앱과 같은 길로 구간 안 곡으로 */
function received(notes: readonly TimedNote[], span: { from: Rat; to: Rat }, timing: TranscribeTiming, duration = 600, grid: number | "auto" = 16) {
  const clip = planLoopClip(span, timing, duration)!;
  const kept = keepLoopNotes([part(notes.map((n) => ({ ...n, start: n.start - clip.start })))], clip);
  const analysis = timedPartsToAnalysis(kept.parts, loopTiming(timing, clip));
  const whole = midiToSong(analysis, { ...suggestPlan(analysis, profile), quantize: { grid } }, profile, "t").song;
  return { clip, ringing: kept.ringing, whole, song: cropToSpan(whole, span, profile) };
}
const starts = (s: Song) => s.tracks.flatMap((tr) => tr.notes.map((n) => toFloat(n.start))).sort((a, b) => a - b);

describe("구간을 원곡 시각으로", () => {
  it("앞뒤 여유를 더하고 원곡 처음과 끝에서 멈춘다", () => {
    // t120 4/4: 한 마디 2초. 3마디 = 4-6초
    const span = { from: rat(2), to: rat(3) };
    expect(planLoopClip(span, T120, 100)).toMatchObject({ a: 4, b: 6, start: 4 - LOOP_PAD_BEFORE, end: 6 + LOOP_PAD_AFTER });
    expect(planLoopClip({ from: rat(0), to: rat(1) }, T120, 100)).toMatchObject({ start: 0, end: 3 });
    expect(planLoopClip(span, T120, 6.5)).toMatchObject({ end: 6.5 });
  });

  it("짧은 구간은 뒤, 그다음 앞을 더 보내 최소 길이를 채운다", () => {
    const short = { from: rat(0), to: rat(1, 4) };
    expect(planLoopClip(short, T120, 100)).toMatchObject({ start: 0, end: LOOP_MIN_SECONDS });
    // 원곡 끝에 닿은 짧은 구간
    const clip = planLoopClip({ from: rat(2), to: rat(9, 4) }, { ...T120, offsetSeconds: 6 }, 10.2)!;
    expect(clip.end).toBe(10.2);
    expect(clip.end - clip.start).toBeCloseTo(LOOP_MIN_SECONDS);
  });

  it("원곡과 겹치지 않는 구간은 거절하고, 일부만 겹치면 겹친 만큼 보낸다", () => {
    expect(planLoopClip({ from: rat(10), to: rat(11) }, T120, 15)).toBeUndefined();
    expect(planLoopClip({ from: rat(0), to: rat(1) }, { ...T120, offsetSeconds: -5 }, 15)).toBeUndefined();
    expect(planLoopClip({ from: rat(0), to: rat(4) }, { ...T120, offsetSeconds: -5 }, 15)).toMatchObject({ a: -5, start: 0, end: 4 });
  });

  it("적은 마디를 구간으로 바꾼다 (끝을 비우면 원곡이 끝나는 마디까지)", () => {
    expect(barsToSpan([3, 4], T120, 100)).toEqual({ from: rat(2), to: rat(4) });
    expect(barsToSpan([3, Infinity], T120, 9)).toEqual({ from: rat(2), to: rat(5) });
    expect(barsToSpan([0, 0], T120, 100)).toBeUndefined();
    expect(barsToSpan([9, Infinity], T120, 9)).toBeUndefined();
  });

  it("보내는 파일 이름과 시각 표시", () => {
    expect(loopFileName("내 곡.mp3", { a: 83, b: 165.2 })).toBe("내 곡_0123-0245.wav");
    expect(clockText(83)).toBe("1:23.0");
    expect(clockText(59.96)).toBe("1:00.0");
  });
});

describe("푼 소리에서 떼기", () => {
  const audio = (channels: Float32Array[], sampleRate = 1000): LoopAudio => ({
    sampleRate,
    length: channels[0]!.length,
    duration: channels[0]!.length / sampleRate,
    numberOfChannels: channels.length,
    getChannelData: (c: number) => channels[c]! as Float32Array<ArrayBuffer>,
  });
  const samples = (wav: ArrayBuffer) => new Int16Array(wav, 44);

  it("구간의 표본만 그대로 옮기고, 원곡 가운데 가장자리만 페이드한다", () => {
    const src = Float32Array.from({ length: 4000 }, () => 0.5);
    const middle = samples(cutLoopWav(audio([src]), { start: 1, end: 2 }));
    expect(middle).toHaveLength(1000);
    expect(middle[0]).toBe(0);
    expect(middle[999]).toBe(0);
    expect(middle[500]).toBe(Math.round(0.5 * 32767));
    const whole = samples(cutLoopWav(audio([src]), { start: 0, end: 4 }));
    expect(whole[0]).toBe(whole[2000]);
    expect(whole.at(-1)).toBe(whole[2000]);
  });

  it("딸깍 소리의 자리가 표본 단위로 맞고, 스테레오는 두 채널로 적는다", () => {
    const left = new Float32Array(4000);
    left[1500] = 1;
    const wav = cutLoopWav(audio([left, new Float32Array(4000)]), { start: 1, end: 3 });
    const data = samples(wav);
    expect(new DataView(wav).getUint16(22, true)).toBe(2);
    expect(data.indexOf(32767)).toBe(500 * 2);
  });
});

describe("받은 음을 곡 자리에", () => {
  const changing: TranscribeTiming = { tempo: [{ at: rat(0), bpm: 120 }, { at: rat(2), bpm: 60 }, { at: rat(5, 2), bpm: 90 }], timeSig: [], offsetSeconds: 0 };
  // 구간 [2, 3)의 8분음표마다. 곡 시각은 템포 지도로 구한다
  const seconds = (whole: number) => (whole < 2 ? whole * 2 : whole < 2.5 ? 4 + (whole - 2) * 4 : 6 + (whole - 2.5) * (240 / 90));

  it.each([0, 1.234, -0.7])("구간 가운데 템포가 바뀌어도, 어긋남이 %f초여도 원곡과 같은 자리다", (offsetSeconds) => {
    const timing = { ...changing, offsetSeconds };
    const clicks = Array.from({ length: 12 }, (_, k) => 1.75 + k / 8);
    const got = received(clicks.map((w) => at(seconds(w) + offsetSeconds, 0.1)), { from: rat(2), to: rat(3) }, timing);
    expect(starts(got.song)).toEqual(clicks.filter((w) => w >= 2 && w < 3));
  });

  it("원곡 처음에 닿는 구간과 곡보다 앞선 원곡에서도 여유의 음이 구간 처음에 쌓이지 않는다", () => {
    // 어긋남 3초: 곡 처음 = 원곡 3초. 여유(1-3초)의 음은 곡 앞이라 들어오지 않는다
    const got = received([at(1.5), at(2.8, 0.5), at(3), at(3.5)], { from: rat(0), to: rat(1) }, { ...T120, offsetSeconds: 3 });
    expect(starts(got.song)).toEqual([0, 0.25]);
    expect(got.ringing).toBe(1);
    expect(starts(received([at(0), at(1)], { from: rat(0), to: rat(1) }, T120).song)).toEqual([0, 0.5]);
  });

  it("조금 일찍 시작한 첫 음은 구간 처음에, 구간 끝 바로 앞에서 시작한 다음 마디 첫 음은 뺀다", () => {
    const got = received([at(3.97, 0.5), at(5.99, 0.5)], { from: rat(2), to: rat(3) }, T120);
    expect(starts(got.song)).toEqual([2]);
    expect(got.ringing).toBe(0);
  });

  it("구간 끝을 넘는 음은 구간 끝에서 멈추고, 마디선에 맞지 않는 끝에서도 적을 수 있는 길이다", () => {
    const span = { from: rat(2), to: rat(3) };
    const last = received([at(5.5, 2)], span, T120).song.tracks[0]!.notes[0]!;
    expect([last.start, last.dur]).toEqual([rat(11, 4), rat(1, 4)]);
    const odd = { from: rat(2), to: rat(2 * 7 + 5, 7) };
    for (const n of received([at(5, 2)], odd, T120).song.tracks[0]!.notes) {
      expect(toFloat(n.start) + toFloat(n.dur)).toBeLessThanOrEqual(2 + 5 / 7);
      expect(canWriteExactly(n.dur, profile.length)).toBe(true);
    }
  });
});

describe("짧은 틈", () => {
  const span = { from: rat(2), to: rat(4) };
  // 0초부터 8분음표마다 16분음표 길이. 구간은 4-8초
  const run = Array.from({ length: 48 }, (_, k) => at(k * 0.25, 0.125, 60 + (k % 5)));

  it("여유의 틈은 세지 않고, 구간 안 틈만 센다", () => {
    const got = received(run, span, T120);
    expect(starts(got.song)).toHaveLength(16);
    // 마지막 음 뒤는 구간 끝이라 틈이 아니다
    expect(shortGaps(got.song, profile).count).toBe(15);
  });

  it("이어 붙여 넣어도 구간 밖 원래 음과 구간 끝이 그대로다", () => {
    const here = song("l4cdefgabagfedcdefgfed");
    const joined = shortGaps(received(run, span, T120).song, profile).joined;
    for (const tr of joined.tracks) for (const n of tr.notes) expect(toFloat(n.start) + toFloat(n.dur)).toBeLessThanOrEqual(4);
    const map = new Map(joined.tracks.map((tr, k) => [tr.id, k === 0 ? ({ kind: "track", trackId: here.tracks[0]!.id } as const) : ({ kind: "skip" } as const)]));
    const options = { at: span.from, from: span.from, to: span.to, mode: "overwrite", map, tempo: false, markers: false } as const;
    const result = planPasteAt(here, joined, options);
    expect(result.ok).toBe(true);
    const next = pasteSongAt(joined, options).apply(here);
    const outside = (s: Song) => s.tracks[0]!.notes.filter((n) => cmp(n.start, span.from) < 0 || cmp(n.start, span.to) >= 0).map((n) => [toFloat(n.start), toFloat(n.dur), n.pitch]);
    expect(outside(next)).toEqual(outside(here));
    expect(next.tempo).toEqual(here.tempo);
  });
});

describe("넣을 트랙 기본값", () => {
  const source = received([at(4), at(4.5)], { from: rat(2), to: rat(3) }, T120).song;
  const id = source.tracks[0]!.id;

  it("아무것도 지우지 않는다: 같은 악기 악보에 자리가 있으면 거기 새 트랙, 없으면 새 악보", () => {
    const here = song("cdef");
    const same = { ...here, players: here.players.map((p) => ({ ...p, instrument: source.players[0]!.instrument })) };
    expect(defaultTargets(same, source, profile).get(id)).toEqual({ kind: "newTrack", playerId: same.players[0]!.id });
    const other = { ...here, players: here.players.map((p) => ({ ...p, instrument: { ...p.instrument, canonical: "flute" } })) };
    expect(defaultTargets(other, source, profile).get(id)).toEqual({ kind: "newScore" });
    const full = song("c", "d", "e", "f", "g", "a");
    const fullSame = { ...full, players: full.players.map((p) => ({ ...p, instrument: source.players[0]!.instrument })) };
    expect(defaultTargets(fullSame, source, profile).get(id)).toEqual({ kind: "newScore" });
  });

  it("지난번에 고른 트랙이 아직 있으면 그대로, 없어졌으면 기본값", () => {
    const here = song("cdef");
    const last = new Map([[sourceKeys(source).get(id)!, { kind: "track", trackId: here.tracks[0]!.id } as const]]);
    expect(defaultTargets(here, source, profile, last).get(id)).toEqual({ kind: "track", trackId: here.tracks[0]!.id });
    const gone = { ...here, tracks: here.tracks.map((tr) => ({ ...tr, id: "x" })) };
    expect(defaultTargets(gone, source, profile, last).get(id)?.kind).not.toBe("track");
  });
});
