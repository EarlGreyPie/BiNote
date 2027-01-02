import {
  add,
  barAt,
  barBounds,
  cmp,
  firstBarNumber,
  isSoloInstrument,
  maxChordsOf,
  positionToSeconds,
  rat,
  secondsToWhole,
  shortestLength,
  sub,
  toFloat,
  trackInstrument,
  type BarRange,
  type GameProfile,
  type Note,
  type Rat,
  type Song,
  type TempoEvent,
  type TimeSigEvent,
} from "@mmlce/core";
import type { TimedNote, TimedPart, TranscribeTiming } from "@mmlce/midi";
import { canWriteExactly, type PasteTarget } from "@mmlce/mml";
import { createWav, fadeFrames, fadeGain, finishWav, mixMatrix, stemOf, toInt16 } from "./referenceCut";

/**
 * 반복 구간만 받아 적기 (1.1.5, 실험실 transcribe): 원곡에서 곡의 [from, to)에 해당하는 소리만 떼어 받아 적고,
 * 받은 음을 지금 곡의 같은 자리에 넣는다. 여기에는 화면 없는 계산만 둔다.
 * - 자르는 쪽은 BiNote다. 재생하려고 이미 푼 소리에서 떼므로 자리가 재생과 어긋나지 않고, 두 엔진이 같은 소리를 받는다
 * - 앞뒤로 조금 더 보내고(여유), 여유에서 나온 음은 가져오기 창에 넘기기 전에 버린다. 그래야 음 수·화음 줄이기·짧은 틈이 구간 안 음만 본다
 * - 곡 안의 자리는 Rat 그대로다. 초로 바꾸는 곳은 원곡과 닿는 planLoopClip과 keepLoopNotes뿐이다
 */

/** 구간 앞뒤로 더 보내는 소리(초). 모델이 첫 음의 앞머리와 끝 음의 꼬리를 보게 한다 (실기 전 값) */
export const LOOP_PAD_BEFORE = 2;
export const LOOP_PAD_AFTER = 1;
/** 보내는 소리의 최소 길이(초). Basic Scriptor의 구간 최소와 같다 (실기 전 값) */
export const LOOP_MIN_SECONDS = 3;
/** 받은 음이 구간 처음보다 이만큼(초)까지 일찍 시작하면 구간 첫 음으로 본다. 받아 적은 음 시작은 조금 흔들린다 (실기 전 값) */
export const LOOP_EARLY = 0.05;
/** Basic Scriptor에 보내는 소리의 최대 길이(초) */
export const SCRIPTOR_MAX_SECONDS = 20 * 60;

/** 곡의 구간 [from, to) */
export interface LoopSpan {
  readonly from: Rat;
  readonly to: Rat;
}

/** 원곡에서 떼어 보낼 곳. 모두 원곡 시각(초)이다 */
export interface LoopClip extends LoopSpan {
  /** 구간의 처음과 끝 (원곡 밖으로 나갈 수 있다) */
  readonly a: number;
  readonly b: number;
  /** 여유까지 더해 보내는 소리의 처음과 끝 (원곡 안) */
  readonly start: number;
  readonly end: number;
}

/** 구간을 원곡 시각으로 바꾸고 보낼 곳을 정한다. padAfter는 뒤 여유(초). 구간에 원곡이 없으면 undefined */
export function planLoopClip(span: LoopSpan, timing: TranscribeTiming, duration: number, padAfter = LOOP_PAD_AFTER): LoopClip | undefined {
  const a = positionToSeconds(timing.tempo, span.from) + timing.offsetSeconds;
  const b = positionToSeconds(timing.tempo, span.to) + timing.offsetSeconds;
  if (!(Math.min(b, duration) > Math.max(a, 0))) return undefined;
  let start = Math.max(0, a - LOOP_PAD_BEFORE);
  let end = Math.min(duration, b + padAfter);
  // 너무 짧으면 뒤를, 그래도 짧으면 앞을 더 보낸다
  end = Math.min(duration, Math.max(end, start + LOOP_MIN_SECONDS));
  start = Math.max(0, Math.min(start, end - LOOP_MIN_SECONDS));
  return { ...span, a, b, start, end };
}

/** 푼 소리 (AudioBuffer에서 쓰는 만큼) */
export type LoopAudio = Pick<AudioBuffer, "sampleRate" | "length" | "duration" | "numberOfChannels" | "getChannelData">;

/** 보낼 소리를 16비트 .wav로 뗀다. 원곡의 처음·끝이 아닌 가장자리만 10ms 페이드한다 (첫 음 앞머리를 깎지 않게) */
export function cutLoopWav(audio: LoopAudio, clip: Pick<LoopClip, "start" | "end">): ArrayBuffer {
  const rate = audio.sampleRate;
  const from = Math.min(audio.length, Math.round(clip.start * rate));
  const to = Math.min(audio.length, Math.round(clip.end * rate));
  const count = Math.max(0, to - from);
  const channels = audio.numberOfChannels === 1 ? 1 : 2;
  const wav = createWav(count, channels, rate);
  const matrix = mixMatrix(audio.numberOfChannels, channels);
  const src = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c));
  const fade = fadeFrames(count, rate);
  for (let i = 0; i < count; i++) {
    const edge = Math.min(from > 0 ? i : Infinity, to < audio.length ? count - 1 - i : Infinity);
    const gain = fadeGain(edge, Infinity, fade);
    for (let c = 0; c < channels; c++) {
      let x = 0;
      for (const [ch, weight] of matrix[c]!) x += src[ch]![from + i]! * weight;
      wav.data[i * channels + c] = toInt16(x * gain);
    }
  }
  finishWav(wav);
  return wav.buffer;
}

/** 보내는 파일 이름: 원곡 이름_분초-분초.wav (Basic Scriptor의 구간 결과 이름과 같은 꼴) */
export function loopFileName(reference: string, clip: Pick<LoopClip, "a" | "b">): string {
  const at = (s: number) => {
    const whole = Math.max(0, Math.round(s));
    return `${String(Math.floor(whole / 60)).padStart(2, "0")}${String(whole % 60).padStart(2, "0")}`;
  };
  return `${stemOf(reference)}_${at(clip.a)}-${at(clip.b)}.wav`;
}

/** 받은 음(보낸 소리의 0초부터)을 곡 자리에 놓을 시간 틀 */
export function loopTiming(timing: TranscribeTiming, clip: Pick<LoopClip, "start">): TranscribeTiming {
  return { ...timing, offsetSeconds: timing.offsetSeconds - clip.start };
}

/**
 * 받은 음에서 구간 안에서 시작한 것만 남긴다. 구간 처음보다 아주 조금 일찍 시작한 음은 구간 처음으로 옮긴다(끝은 그대로).
 * ringing: 구간 앞에서 시작해 구간 안까지 울려서 뺀 음 수
 */
export function keepLoopNotes(parts: readonly TimedPart[], clip: LoopClip): { readonly parts: TimedPart[]; readonly ringing: number } {
  const a = clip.a - clip.start;
  const b = clip.b - clip.start;
  let ringing = 0;
  const out = parts.map((part) => {
    const notes: TimedNote[] = [];
    for (const n of part.notes) {
      const end = n.start + n.dur;
      if (n.start >= b) continue;
      if (n.start >= a) notes.push(n);
      else if (end <= a + LOOP_EARLY) continue;
      else if (n.start >= a - LOOP_EARLY) {
        const { hand, ...rest } = n;
        // 손 끝도 제자리에 둔다
        const held = hand === undefined ? undefined : n.start + hand - a;
        notes.push({ ...rest, start: a, dur: end - a, ...(held !== undefined && held > 0 ? { hand: held } : {}) });
      }
      else ringing++;
    }
    return { ...part, notes };
  });
  return { parts: out.filter((p) => p.notes.length > 0), ringing };
}

/** limit 안에서 dur보다 길지 않은, 게임 MML로 적을 수 있는 가장 긴 길이. 없으면 undefined */
function writableWithin(dur: Rat, profile: GameProfile): Rat | undefined {
  if (canWriteExactly(dur, profile.length)) return dur;
  const step = shortestLength(profile.length);
  for (let k = Math.floor(toFloat(dur) / toFloat(step)); k > 0; k--) {
    const cut = rat(step.n * k, step.d);
    if (canWriteExactly(cut, profile.length)) return cut;
  }
  return undefined;
}

/**
 * 격자에 맞춘 곡을 구간 안으로 자른다: 구간 안에서 시작하는 음만 남기고, 구간 끝을 넘는 음은 구간 끝에서 멈춘다.
 * 넘는 채로 넣으면 이어 붙이기가 구간 뒤의 원래 음까지 지운다. 격자 때문에 구간 앞으로 밀린 음은 구간 처음에 둔다.
 * 음이 남지 않은 트랙과 악보는 뺀다. 템포와 박자는 곡의 것 그대로다
 */
export function cropToSpan(song: Song, span: LoopSpan, profile: GameProfile): Song {
  const tracks = song.tracks.flatMap((track) => {
    const notes: Note[] = [];
    for (const n of track.notes) {
      const end = add(n.start, n.dur);
      if (cmp(n.start, span.to) >= 0 || cmp(end, span.from) <= 0) continue;
      const start = cmp(n.start, span.from) < 0 ? span.from : n.start;
      const over = cmp(end, span.to) > 0;
      if (!over && start === n.start) {
        notes.push(n);
        continue;
      }
      const dur = writableWithin(sub(over ? span.to : end, start), profile);
      if (dur) notes.push({ ...n, start, dur, tie: "none" });
    }
    return notes.length > 0 ? [{ ...track, notes }] : [];
  });
  const used = new Set(tracks.map((tr) => tr.playerId));
  return { ...song, tracks, players: song.players.filter((p) => used.has(p.id)) };
}

/** 적은 마디(하나의 범위)를 구간으로. 없는 마디면 undefined. "20-"의 끝은 원곡이 끝나는 마디 */
export function barsToSpan(bars: BarRange, timing: TranscribeTiming, duration: number): LoopSpan | undefined {
  const { timeSig, tempo, offsetSeconds } = timing;
  const first = Math.max(bars[0], firstBarNumber(timeSig));
  const last = bars[1] === Infinity ? lastReferenceBar(tempo, timeSig, duration - offsetSeconds) : bars[1];
  if (last < first) return undefined;
  try {
    return { from: barBounds(timeSig, first)[0], to: barBounds(timeSig, last)[1] };
  } catch {
    // 마디 번호가 너무 커서 분수로 나타낼 수 없음
    return undefined;
  }
}

function lastReferenceBar(tempo: readonly TempoEvent[], timeSig: readonly TimeSigEvent[], end: number): number {
  return end <= 0 ? 0 : barAt(timeSig, rat(Math.floor(secondsToWhole(tempo, end) * 1024), 1024));
}

/** 초를 분:초로 (1:23.5) */
export function clockText(seconds: number): string {
  const tenths = Math.max(0, Math.round(seconds * 10));
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
}

// ---- 넣을 트랙 ----

/** 원본 트랙을 가리키는 이름표: 트랙 id는 받아 적을 때마다 새로 붙으므로, 다시 받아 적어도 같은 줄을 찾게 이름과 순번으로 */
export function sourceKeys(source: Song): Map<string, string> {
  const seen = new Map<string, number>();
  return new Map(
    source.tracks.map((tr) => {
      const n = (seen.get(tr.name) ?? 0) + 1;
      seen.set(tr.name, n);
      return [tr.id, `${tr.name}#${n}`];
    }),
  );
}

/**
 * 넣을 트랙의 기본값: 아무것도 지우지 않게 모두 새 트랙. 같은 악기의 악보에 자리가 있으면 그 악보에, 없으면 새 악보에.
 * remembered: 이 곡에서 지난번에 고른 것 (sourceKeys의 이름표마다). 그 트랙이나 악보가 아직 있으면 그대로 쓴다
 */
export function defaultTargets(song: Song, source: Song, profile: GameProfile, remembered: ReadonlyMap<string, PasteTarget> = new Map()): Map<string, PasteTarget> {
  const out = new Map<string, PasteTarget>();
  const keys = sourceKeys(source);
  const stillThere = (to: PasteTarget) =>
    to.kind === "track" ? song.tracks.some((tr) => tr.id === to.trackId) : to.kind === "newTrack" ? song.players.some((p) => p.id === to.playerId) : true;
  const room = new Map(song.players.map((p) => [p.id, maxChordsOf(profile, p.instrument.canonical) - song.tracks.filter((tr) => tr.playerId === p.id).length]));
  const taken = new Set<string>();
  for (const player of source.players) {
    const rest: string[] = [];
    for (const tr of source.tracks.filter((x) => x.playerId === player.id)) {
      const last = remembered.get(keys.get(tr.id)!);
      if (!last || !stillThere(last) || (last.kind === "track" && taken.has(last.trackId))) rest.push(tr.id);
      else {
        out.set(tr.id, last);
        if (last.kind === "track") taken.add(last.trackId);
        if (last.kind === "newTrack") room.set(last.playerId, room.get(last.playerId)! - 1);
      }
    }
    const canonical = player.instrument.canonical;
    const fits = (p: Song["players"][number]) =>
      p.instrument.canonical === canonical &&
      room.get(p.id)! >= rest.length &&
      (!isSoloInstrument(profile, canonical) || rest.every((id) => trackInstrument(source, source.tracks.find((tr) => tr.id === id)!).canonical === canonical));
    const home = rest.length > 0 ? song.players.find(fits) : undefined;
    for (const id of rest) out.set(id, home ? { kind: "newTrack", playerId: home.id } : { kind: "newScore" });
    if (home) room.set(home.id, room.get(home.id)! - rest.length);
  }
  return out;
}
