import { add, beatUnitOf, cmp, div, firstBarNumber, meterGrid, meterMap, mul, rat, sub, ZERO, type Bar, type Command, type Rat, type Song, type TimeSigEvent } from "@mmlce/core";

/**
 * 마디선 고치기 (설계 "마디별 템포 받기와 격자 맞추기" 8장, 실험실 beatGrid). 두 도구 모두 **박자표만** 바꾼다:
 * 음·템포·마커·연주 시각은 한 자리도 옮기지 않으므로 소리와 MML 출력의 음 길이는 그대로이고 마디선·마디 번호·오선보의 마디 나눔만 달라진다.
 *
 * 방법 (재설계 6장 E): 고른 마디 [A, B]만 본다. 마디·박 지도에서 A부터 B 다음 마디까지 받아, 그 구간의 마디 길이만 고치고
 * 구간 안 박자표를 새 길이로 다시 적은 뒤 B 다음 마디 자리에 원래 박자표를 한 번 적어 뒤를 지킨다. 구간 밖 박자표는 건드리지 않으므로
 * 곡 끝이 어디인지 알 필요가 없다. 앞과 같은 박자표가 그 박자의 마디선 위에 오면 다시 적지 않는다
 */

/** 길이를 박자표로: 원래 분모를 먼저, 안 되면 작은 분모부터 */
function meterOfLength(length: Rat, prefer: number): { beats: number; unit: number } | undefined {
  for (const unit of [prefer, 1, 2, 4, 8, 16, 32, 64]) {
    const beats = mul(length, rat(unit));
    if (beats.d === 1 && beats.n >= 1) return { beats: beats.n, unit };
  }
  return undefined;
}

/** 고친 마디 하나: 새 길이와 길이를 적을 때 먼저 쓸 분모(원래 마디의 박자표) */
interface NewBar {
  readonly length: Rat;
  readonly sig: TimeSigEvent;
}

/**
 * 마디 [A, B]를 새 길이 목록(bars)으로 바꾼 박자표. after는 B 다음 마디 (원래 자리와 박자표).
 * 새 B 다음 마디 자리가 원래 B 다음 마디의 끝에 닿거나 넘으면(그 마디가 사라짐) 길이 거절
 */
function rewriteRange(song: Song, first: Bar, bars: readonly NewBar[], after: Bar): BarLineResult {
  const kept = [...song.timeSig].sort((a, b) => cmp(a.at, b.at));
  const out: TimeSigEvent[] = kept.filter((s) => cmp(s.at, first.start) < 0);
  /** at에 beats/unit을 적는다. 앞 박자표와 같고 at이 그 박자의 마디선이면 적지 않는다 (마디 나눔이 같다) */
  const write = (at: Rat, beats: number, unit: number) => {
    const prev = out[out.length - 1];
    if (prev && !prev.pickup && prev.beats === beats && prev.unit === unit && div(sub(at, prev.at), meterGrid(prev).measure).d === 1) return;
    out.push({ at, beats, unit });
  };
  let at = first.start;
  for (const bar of bars) {
    if (cmp(bar.length, ZERO) <= 0) return { refused: "length" };
    const written = meterOfLength(bar.length, bar.sig.unit);
    if (!written) return { refused: "meter" };
    write(at, written.beats, written.unit);
    at = add(at, bar.length);
  }
  if (cmp(at, after.end) >= 0) return { refused: "length" };
  write(at, after.sig.beats, after.sig.unit);
  const rest = cmp(after.start, at) > 0 ? after.start : at;
  for (const s of kept) if (cmp(s.at, rest) > 0) out.push(s);
  return { timeSig: out };
}

/** 마디 a..b와 b 다음 마디 (지도에서). a가 0번(못갖춘마디)이거나 곡 밖이면 거절 */
function rangeOf(song: Song, a: number, b: number): { readonly bars: Bar[]; readonly after: Bar } | BarLineResult {
  if (a < 1 || b < a) return { refused: a === 0 && firstBarNumber(song.timeSig) === 0 ? "pickup" : "range" };
  const map = meterMap(song.timeSig);
  const first = map.bar(a);
  const last = map.bar(b);
  if (!first || !last) return { refused: "range" };
  const bars = map.bars(first.start, last.end);
  const after = map.barAt(last.end);
  return { bars: bars.filter((x) => x.number <= b), after };
}

export type BarLineRefusal = "pickup" | "range" | "length" | "meter";

export interface BarLineResult {
  readonly timeSig?: readonly TimeSigEvent[];
  /** 고칠 수 없으면 까닭: pickup 0번 마디(못갖춘마디)는 고를 수 없음 / range 마디 범위가 곡 밖 / length 마디 길이가 0 이하 / meter 박자표로 쓸 수 없는 길이 */
  readonly refused?: BarLineRefusal;
}

/**
 * 마디선 밀기: 마디 a의 길이를 delta만큼 늘이거나 줄여 그 뒤 마디선을 민다. rebalance(구간 끝에서 되맞추기)면 마디 b의 길이를 반대로
 * 바꿔 b 뒤 마디선은 제자리로 온다 (a < b일 때). 아니면 a 뒤 마디선이 모두 delta만큼 밀린다. 예: 4/4 곡 a=3, b=5, 한 박 뒤로 →
 * 3마디 5/4, 4마디 4/4, 5마디 3/4
 */
export function shiftBarLineResult(song: Song, a: number, b: number, delta: Rat, rebalance: boolean): BarLineResult {
  const range = rangeOf(song, a, b);
  if (!("bars" in range)) return range;
  if (delta.n === 0) return { timeSig: song.timeSig };
  const last = range.bars.length - 1;
  const bars = range.bars.map((bar, i) => {
    let length = sub(bar.end, bar.start);
    if (i === 0) length = add(length, delta);
    if (rebalance && b > a && i === last) length = sub(length, delta);
    return { length, sig: bar.sig };
  });
  return rewriteRange(song, range.bars[0]!, bars, range.after);
}

/**
 * 마디 합치기: a부터 b까지 앞에서부터 둘씩 한 마디로 (3/4 두 마디 → 6/4). 박자표가 다른 두 마디는 길이를 더한 박자표
 * (앞 마디 분모로 쓸 수 없으면 작은 분모부터). 홀수 개면 마지막 마디는 남긴다
 */
export function mergeBarsResult(song: Song, a: number, b: number): BarLineResult {
  if (b <= a && a >= 1) return { refused: "range" };
  const range = rangeOf(song, a, b);
  if (!("bars" in range)) return range;
  const bars: NewBar[] = [];
  for (let i = 0; i < range.bars.length; i += 2) {
    const x = range.bars[i]!;
    const y = range.bars[i + 1];
    bars.push({ length: sub((y ?? x).end, x.start), sig: x.sig });
  }
  return rewriteRange(song, range.bars[0]!, bars, range.after);
}

function barLineCommand(label: string, compute: (song: Song) => BarLineResult): Command {
  const command: Command = {
    label,
    apply: (song) => {
      const r = compute(song);
      return r.timeSig && r.timeSig !== song.timeSig ? { ...song, timeSig: [...r.timeSig] } : song;
    },
    invert: (before) => ({ label, apply: (s) => ({ ...s, timeSig: before.timeSig }), invert: () => command }),
  };
  return command;
}

/** shiftBarLineResult를 실행 취소 한 칸 명령으로 (고칠 수 없으면 곡 그대로) */
export function shiftBarLine(a: number, b: number, delta: Rat, rebalance: boolean, label = "마디선 밀기"): Command {
  return barLineCommand(label, (song) => shiftBarLineResult(song, a, b, delta, rebalance));
}

/** mergeBarsResult를 실행 취소 한 칸 명령으로 */
export function mergeBars(a: number, b: number, label = "마디 합치기"): Command {
  return barLineCommand(label, (song) => mergeBarsResult(song, a, b));
}

/** 마디 a의 한 박 (마디·박 지도의 박: 겹박자면 점음표, 분모 16 이상이면 4분음표). 곡 밖 마디는 4분음표 */
export function barBeat(song: Song, a: number): Rat {
  const bar = meterMap(song.timeSig).bar(a);
  return bar ? beatUnitOf(bar.sig).unit : rat(1, 4);
}
