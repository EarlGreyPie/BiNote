import { add, bpmAt, cmp, eq, meterMap, mul, normalizeTempo, rat, songProfile, sub, ZERO, type Bar, type Command, type Rat, type Song } from "@mmlce/core";
import { chainedMove, convertTempoResult, movingSongCommand, scaledTempo, tidySpans, type ShortPiece, type TempoConvertFailure, type TempoSpan } from "./edit.js";
import { scoreEnd } from "./score-end.js";

/**
 * 박자 두 배·반으로 바꾸기 (실험실 timeScale, 설계_박자_두배_반.md): 음 길이와 자리, 템포를 함께 두 배나 반으로 바꿔
 * 들리는 빠르기는 그대로 두고 적힌 모습만 바꾼다. 박자표는 그대로라 마디 수가 달라진다.
 * 계산은 실제 시간 유지 템포 변환(convertTempoResult) 하나를 쓴다. 창에 보이는 숫자와 적용할 곡이 이 계획 하나에서 나온다
 */
export type TimeScaleFactor = "double" | "half";

export const TIME_SCALES: Readonly<Record<TimeScaleFactor, Rat>> = { double: rat(2), half: rat(1, 2) };

/** 바뀌는 템포 하나 (구간 처음에 울리는 템포 포함) */
export interface TimeScaleTempo {
  readonly at: Rat;
  readonly bpm: number;
  readonly to: number;
  /** 반올림하지 않았는지. 아니면 빠르기가 아주 조금 달라진다 */
  readonly exact: boolean;
  /** 바꾼 템포가 게임 템포 범위 안인지 */
  readonly inRange: boolean;
}

export interface TimeScalePlan {
  /** 바꾼 곡과 자리 옮김. 바꿀 수 없거나 바뀌는 것이 없으면 없다 */
  readonly song?: Song;
  readonly move?: (at: Rat) => Rat;
  /** 새로 생기는, 게임 음길이로 쓸 수 없는 조각 (바꾸기 전 자리, 앞에서부터) */
  readonly short: readonly ShortPiece[];
  readonly tempo: readonly TimeScaleTempo[];
  /** 구간 안 마디 수. partial = 새로 생기는 덜 찬 마디 번호 (바꾼 뒤 번호) */
  readonly bars: { readonly before: number; readonly after: number; readonly partial: readonly number[] };
  /** 구간 뒤가 밀리는 길이 (줄면 음수). 곡 끝까지 바꾸면 없다 */
  readonly shift?: Rat;
  /** 짧은 음 말고 다른 거절 까닭 (end, tempo, meter) */
  readonly failed: readonly TempoConvertFailure[];
}

export interface TimeScaleOptions {
  /** 짧아지는 음을 게임 밖 길이로 남기고 바꾼다 (실험실 "게임 밖 길이"). 끄면 하나라도 있을 때 곡을 바꾸지 않는다 */
  readonly loose?: boolean;
}

const lengthOf = (b: Bar) => sub(b.end, b.start);
const isPartial = (b: Bar) => b.number > 0 && cmp(lengthOf(b), rat(b.sig.beats, b.sig.unit)) < 0;

/**
 * 구간들을 factor배로 바꾸는 계획. 뒤 구간부터 바꿔서 알리는 자리는 모두 바꾸기 전 곡 기준이다.
 * 한 구간이라도 거절하면 song이 없다. 분수 값이 계산 범위를 넘으면 RangeError를 던진다 (부르는 쪽이 알린다)
 */
export function timeScalePlan(song: Song, factor: TimeScaleFactor, spans: readonly TempoSpan[], options: TimeScaleOptions = {}): TimeScalePlan {
  const scale = TIME_SCALES[factor];
  const profile = songProfile(song);
  const songEnd = scoreEnd(song.tracks, undefined, profile.length);
  // 곡 끝 뒤 구간은 바꿀 것이 없고, 곡 끝을 넘는 구간은 끝까지로 본다 (convertTempoResult와 같은 규칙)
  const parts = tidySpans(spans)
    .filter(([from]) => cmp(from, songEnd) < 0)
    .map(([from, to]) => ({ from, to: to !== undefined && cmp(to, songEnd) < 0 ? to : undefined }));

  let cur = song;
  const short: ShortPiece[] = [];
  const failed: TempoConvertFailure[] = [];
  const moves: ((r: Rat) => Rat)[] = [];
  for (const { from, to } of [...parts].reverse()) {
    const r = convertTempoResult(cur, scale, from, to, { meter: "keep", loose: true });
    short.push(...(r.short ?? []));
    failed.push(...r.failed);
    if (r.failed.length > 0) continue;
    cur = r.song;
    if (r.move) moves.push(r.move);
  }
  short.sort((a, b) => cmp(a.at, b.at));
  failed.sort((a, b) => cmp(a.at, b.at));

  const map = normalizeTempo(song.tempo);
  const tempo = parts.flatMap(({ from, to }) =>
    [{ at: from, bpm: bpmAt(map, from) }, ...map.filter((e) => cmp(e.at, from) > 0 && (to === undefined || cmp(e.at, to) < 0))].map(({ at, bpm }): TimeScaleTempo => {
      const now = scaledTempo(bpm, scale);
      return { at, bpm, to: now, exact: now * scale.d === bpm * scale.n, inRange: now >= profile.tempo.min && now <= profile.tempo.max };
    }),
  );

  const move = (at: Rat) => moves.reduce((x, m) => m(x), at);
  const before = parts.flatMap(({ from, to }) => meterMap(song.timeSig).bars(from, to ?? songEnd));
  const changed = failed.length === 0 && cur !== song;
  const after = changed ? parts.flatMap(({ from, to }) => meterMap(cur.timeSig).bars(move(from), move(to ?? songEnd))) : before;
  const wasPartial = before.filter(isPartial).map((b) => move(b.end));
  const partial = after.filter((b) => isPartial(b) && !wasPartial.some((end) => eq(end, b.end))).map((b) => b.number);

  const closed = parts.filter((p) => p.to !== undefined);
  const shift = closed.reduce((sum, { from, to }) => add(sum, mul(sub(to!, from), sub(scale, rat(1)))), ZERO);
  return {
    ...(changed && (short.length === 0 || options.loose) ? { song: cur, ...chainedMove(moves) } : {}),
    short,
    tempo,
    bars: { before: before.length, after: after.length, partial },
    ...(closed.length > 0 ? { shift } : {}),
    failed,
  };
}

/** timeScalePlan을 실행 취소 한 칸 명령으로 (바꿀 수 없으면 곡 그대로) */
export function timeScale(factor: TimeScaleFactor, spans: readonly TempoSpan[], options: TimeScaleOptions = {}, label = "박자 두 배·반으로 바꾸기"): Command {
  return movingSongCommand(label, (song) => {
    const { song: next, move } = timeScalePlan(song, factor, spans, options);
    return { song: next ?? song, ...(move ? { move } : {}) };
  });
}
