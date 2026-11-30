import { add, cmp, rat, sub, ZERO, type Rat } from "./rat.js";
import type { TempoEvent } from "./model.js";
import { lengthTicks, type LengthLimit } from "./note-length.js";

/**
 * 게임 모양 (gameView). 곡은 게임과 상관없이 늘 정확한 분수로 저장하고, 길이 숫자를 정수 틱으로 읽는 게임
 * (프로필 length.ticks, PC 마비노기·마비꼬)에 넣을 모양은 저장하지 않고 여기서 계산한다.
 * 이 계산을 부르는 곳은 출력기 들머리(printMml·optimizeMml)와 글 견주기(textMatches), 트랙 끝(trackEnd) 뿐이다.
 * 결과를 곡에 되적지 않는다. 특정 게임 이름은 보지 않고 넘겨받은 길이 한도의 ticks 값만 본다
 * (그래서 곡은 모바일이어도 마비꼬 틱 셈 한도를 넘기면 마비꼬 모양 글이 나온다).
 * 틱이 없는 한도(모바일)에서는 받은 것을 그대로 돌려준다 (동작도 비용도 그대로).
 */

/** 이 한도가 길이 숫자를 정수 틱으로 읽으면 온음표 하나의 틱 수, 아니면 undefined */
export function gameTicks(limit: LengthLimit | undefined): number | undefined {
  return limit?.ticks?.perWhole;
}

/** 이 한도가 정수 틱 셈인지 */
export function usesTicks(limit: LengthLimit | undefined): boolean {
  return gameTicks(limit) !== undefined;
}

/** 틱 셈 한도에 맞춘 한도 (마비꼬로 저장할 때 등). 이미 틱 셈이면 그대로 */
export function withTicks(limit: LengthLimit, perWhole = 384): LengthLimit {
  return limit.ticks ? limit : { ...limit, ticks: { perWhole, rounding: "floor" } };
}

const onTick = (at: Rat, perWhole: number) => perWhole % at.d === 0;

/** 자리 하나를 가장 가까운 틱으로 (한가운데면 뒤쪽). 틱이 없는 한도면 그대로 */
export function gameAt(at: Rat, limit: LengthLimit | undefined): Rat {
  const perWhole = gameTicks(limit);
  if (perWhole === undefined || onTick(at, perWhole)) return at;
  return rat(Math.floor((at.n * perWhole) / at.d + 0.5), perWhole);
}

/** 게임 모양으로 옮길 때 생기는 문제 하나 */
export interface GameIssue {
  /** crowded: 한 틱보다 짧아 1틱으로 두었거나 뒤로 민 음. short-note: 가장 짧은 길이보다 짧은 음(& 사슬은 한 덩어리). short-gap: 가장 짧은 길이보다 짧은 쉼표 틈 */
  readonly kind: "crowded" | "short-note" | "short-gap";
  /** 받은 배열에서 그 음의 번호 (short-gap이면 틈 뒤 음) */
  readonly index: number;
}

export interface GameNotes<T> {
  readonly notes: readonly T[];
  readonly issues: readonly GameIssue[];
}

interface Timed {
  readonly start: Rat;
  readonly dur: Rat;
  readonly tie?: "none" | "next";
  readonly pitch?: number;
}

/** 게임이 쓸 수 있는 가장 짧은 길이의 틱 수 (점 없는 가장 긴 숫자) */
function minTicks(limit: LengthLimit, perWhole: number): number {
  return lengthTicks(limit.max, 0, perWhole);
}

/**
 * 한 트랙 음을 게임 모양으로. 규칙:
 * 1. 음마다 길이를 반올림하지 않고 시작과 끝 자리를 각각 가장 가까운 틱으로 옮긴다 (4분 5잇단 = 19·19·20·19·19틱).
 * 2. 음을 빼거나 순서를 바꾸지 않는다. 높이·볼륨·이음은 그대로다.
 * 3. 겹치지 않던 음은 겹치지 않는다. 0틱이 되는 음은 1틱으로 두고 뒤 음을 그만큼 민다 (issues에 crowded). 처음부터 겹친 음끼리는 밀지 않는다.
 * 4. 가장 짧은 길이보다 짧은 음과 쉼표 틈은 issues에 적는다 (같은 높이로 이은 & 사슬은 한 덩어리).
 * 5. 모두 칸 위면 받은 배열을 그대로 돌려준다. 6. 두 번 해도 한 번 한 것과 같다.
 * 틱이 없는 한도면 받은 배열 그대로, 문제 없음
 */
export function gameNotes<T extends Timed>(notes: readonly T[], limit: LengthLimit | undefined): GameNotes<T> {
  const perWhole = gameTicks(limit);
  if (perWhole === undefined || !limit) return { notes, issues: [] };
  const issues: GameIssue[] = [];
  let out: readonly T[] = notes;
  if (!notes.every((n) => onTick(n.start, perWhole) && onTick(n.dur, perWhole))) {
    const one = rat(1, perWhole);
    const moved: T[] = [...notes];
    const order = notes.map((_, k) => k).sort((a, b) => cmp(notes[a]!.start, notes[b]!.start) || a - b);
    // 아직 울리는 앞 음들 (원래 끝이 지금 음 시작보다 뒤). 끝난 음은 꺼내며 옮긴 끝을 floor에 모은다
    let pending: { end: Rat; snappedEnd: Rat }[] = [];
    let floor: Rat | undefined;
    for (const k of order) {
      const n = notes[k]!;
      const end = add(n.start, n.dur);
      const ended = pending.filter((p) => cmp(p.end, n.start) <= 0);
      if (ended.length > 0) {
        pending = pending.filter((p) => cmp(p.end, n.start) > 0);
        for (const p of ended) if (!floor || cmp(p.snappedEnd, floor) > 0) floor = p.snappedEnd;
      }
      const near = gameAt(n.start, limit);
      let start = near;
      // 이 음보다 먼저 끝난 앞 음(원래 끝 ≤ 이 음 시작)의 옮긴 끝보다 앞에서 시작하지 않게 민다. 처음부터 겹친 음끼리는 밀지 않는다
      if (floor && cmp(start, floor) < 0) start = floor;
      let snappedEnd = gameAt(end, limit);
      if (cmp(snappedEnd, start) <= 0) snappedEnd = add(start, one);
      if (cmp(start, near) !== 0 || cmp(snappedEnd, gameAt(end, limit)) !== 0) issues.push({ kind: "crowded", index: k });
      pending.push({ end, snappedEnd });
      if (cmp(start, n.start) === 0 && cmp(snappedEnd, end) === 0) continue;
      moved[k] = { ...n, start, dur: sub(snappedEnd, start) };
    }
    out = moved;
  }
  issues.push(...shortIssues(out, rat(minTicks(limit, perWhole), perWhole)));
  return { notes: out, issues };
}

/** 가장 짧은 길이 min보다 짧은 음(& 사슬은 한 덩어리)과 쉼표 틈 */
function shortIssues(notes: readonly Timed[], min: Rat): GameIssue[] {
  const out: GameIssue[] = [];
  const order = notes.map((_, k) => k).sort((a, b) => cmp(notes[a]!.start, notes[b]!.start) || a - b);
  let chain: Rat = ZERO;
  let chainFirst = -1;
  let end: Rat = ZERO;
  for (let i = 0; i < order.length; i++) {
    const k = order[i]!;
    const n = notes[k]!;
    const gap = sub(n.start, end);
    if (gap.n > 0 && cmp(gap, min) < 0) out.push({ kind: "short-gap", index: k });
    if (chainFirst < 0) chainFirst = k;
    chain = add(chain, n.dur);
    const e = add(n.start, n.dur);
    if (cmp(e, end) > 0) end = e;
    const next = order[i + 1] === undefined ? undefined : notes[order[i + 1]!];
    // 같은 높이로 맞닿아 이은 음만 한 덩어리 (출력기도 그렇게 한 음으로 쓴다)
    if (n.tie === "next" && next && cmp(next.start, e) === 0 && next.pitch === n.pitch) continue;
    if (cmp(chain, min) < 0) out.push({ kind: "short-note", index: chainFirst });
    chain = ZERO;
    chainFirst = -1;
  }
  return out;
}

/** 템포 자리를 틱으로. 한 틱에 둘 이상 모이면 뒤 자리 것만 남긴다. 모두 칸 위면 받은 배열 그대로 */
export function gameTempo(tempo: readonly TempoEvent[], limit: LengthLimit | undefined): readonly TempoEvent[] {
  const perWhole = gameTicks(limit);
  if (perWhole === undefined || tempo.every((e) => onTick(e.at, perWhole))) return tempo;
  const sorted = tempo.map((e, k) => ({ e, k })).sort((a, b) => cmp(a.e.at, b.e.at) || a.k - b.k);
  const out: TempoEvent[] = [];
  let lastExact: Rat | undefined;
  for (const { e } of sorted) {
    const at = gameAt(e.at, limit);
    const top = out[out.length - 1];
    // 원래 다른 자리였는데 한 틱에 모였으면 뒤 것만 (원래 같은 자리에 둘 적힌 것은 그대로 둔다)
    if (top && cmp(top.at, at) === 0 && lastExact && cmp(lastExact, e.at) !== 0) out.pop();
    out.push(at === e.at ? e : { ...e, at });
    lastExact = e.at;
  }
  return out;
}

interface Placed extends Timed {
  readonly pitch: number;
}

/**
 * 글을 고쳤을 때 읽은 음(read, 게임 셈) 가운데 게임 모양이 옛 음(old)의 게임 모양과 같은 음은 옛 정확한 자리를 지킨다.
 * 자리(시작·길이)가 같은 음끼리 순서대로 짝짓는다 (높이만 고친 음도 자리는 지킨다).
 * 지킨 결과의 게임 모양이 read와 같지 않으면 read 그대로. 틱이 없는 한도면 read 그대로
 */
export function keepExact<T extends Placed>(old: readonly Placed[], read: readonly T[], limit: LengthLimit | undefined): readonly T[] {
  if (!usesTicks(limit)) return read;
  const shaped = gameNotes(old, limit).notes;
  const key = (n: Timed) => `${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}`;
  const pool = new Map<string, number[]>();
  shaped.forEach((n, k) => {
    const list = pool.get(key(n));
    if (list) list.push(k);
    else pool.set(key(n), [k]);
  });
  let changed = false;
  const out = read.map((n) => {
    const k = pool.get(key(n))?.shift();
    if (k === undefined) return n;
    const was = old[k]!;
    if (cmp(was.start, n.start) === 0 && cmp(was.dur, n.dur) === 0) return n;
    changed = true;
    return { ...n, start: was.start, dur: was.dur };
  });
  if (!changed) return read;
  const back = gameNotes(out, limit).notes;
  const same = back.length === read.length && back.every((n, k) => cmp(n.start, read[k]!.start) === 0 && cmp(n.dur, read[k]!.dur) === 0);
  return same ? out : read;
}
