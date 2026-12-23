import { add, cmp, rat, shortestLength, sub, toFloat, usesTicks, ZERO, type LengthLimit, type Note, type Rat } from "@mmlce/core";
import { canWriteExactly } from "@mmlce/mml";

/**
 * 칸에 맞춘 트랙의 음을 게임 음길이로 적을 수 있게 다듬는다 (MIDI 가져오기의 마지막 단계).
 *
 * 칸은 박마다 다르다(정규·셋잇단·5·7·9잇단). 그래서 한 트랙에서 다른 칸의 음이 이웃하면 둘 사이가 1/160, 7/320, 1/96처럼
 * 게임에 없는 길이가 된다. 그대로 두면 내보낸 글에서 그 음이나 쉼이 사라져 뒤가 밀리고, 화음 병합·분산도 그 트랙을 거절한다.
 *
 * - 음 끝만 옮겨서 되면 시작은 건드리지 않는다. 원래 끝에 가장 가까운 끝을 고른다
 * - 두 시작 사이가 어떻게 나눠도 적을 수 없을 만큼 짧으면 시작을 옮긴다. 둘레 몇 음에서 옮긴 거리의 합이 가장 작은 자리를 고른다
 * - 음은 빼지 않는다. 고칠 것이 없는 음은 그대로 돌려준다. moved: 시작을 옮긴 음 수
 *
 * 자리를 찾지 못하면(아주 짧은 음이 한 칸에 몰린 경우) undefined. 그때는 fitWritable이 순서대로 민다
 */
export function fitGridNotes(notes: readonly Note[], limit: LengthLimit): { notes: Note[]; moved: number } | undefined {
  // 틱 셈 게임은 어느 자리든 가장 가까운 틱으로 쓴다
  if (usesTicks(limit)) return { notes: [...notes], moved: 0 };
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  const starts = placeStarts(sorted, limit);
  if (!starts) return undefined;
  let moved = 0;
  const out: Note[] = [];
  for (const [i, n] of sorted.entries()) {
    const start = starts[i]!;
    const next = starts[i + 1];
    const wanted = later(sub(add(n.start, n.dur), start), shortestLength(limit));
    const dur = fitDur(wanted, next ? sub(next, start) : undefined, limit);
    if (!dur) return undefined;
    if (cmp(start, n.start) !== 0) moved++;
    out.push(cmp(start, n.start) === 0 && cmp(dur, n.dur) === 0 ? n : { ...n, start, dur });
  }
  return { notes: out, moved };
}

/** 시작을 옮길 때 볼 칸 (온음표를 나눈 수): 정규·셋잇단·5잇단의 가장 잔 칸 */
const START_CELLS = [64, 48, 40] as const;
/** 끝을 옮길 때 볼 칸 */
const END_CELLS = [64, 48, 40, 60, 56] as const;
/** 적을 수 없는 틈의 앞뒤로 함께 옮겨 볼 음 수 */
const AROUND = 3;
/** 이보다 길면 어떻게든 음과 쉼으로 나눌 수 있을 만하다. 토막 수 한도에 걸린 긴 길이를 나눠서 다시 본다 */
const LONG_ROOM = rat(1, 4);

const later = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);

/** 두 시작 사이를 음(과 쉼)으로 채울 수 있는가 */
function fillable(room: Rat, limit: LengthLimit): boolean {
  if (room.n <= 0) return false;
  return canWriteExactly(room, limit) || (cmp(room, LONG_ROOM) >= 0 && fitDur(room, room, limit) !== undefined);
}

/** wanted에 가장 가까운, 적을 수 있는 음 길이. room이 있으면 그 안에서 남는 쉼도 적을 수 있어야 한다 */
function fitDur(wanted: Rat, room: Rat | undefined, limit: LengthLimit): Rat | undefined {
  const fits = (d: Rat) => {
    if (d.n <= 0 || !canWriteExactly(d, limit)) return false;
    if (!room) return true;
    const rest = sub(room, d);
    return rest.n === 0 || (rest.n > 0 && canWriteExactly(rest, limit));
  };
  if (fits(wanted)) return wanted;
  const near = (x: Rat, cell: number, reach: number) => {
    const k = Math.round(toFloat(x) * cell);
    return Array.from({ length: reach * 2 + 1 }, (_, i) => rat(k - reach + i, cell));
  };
  const pick = (reach: number) => {
    const list = END_CELLS.flatMap((cell) => [...near(wanted, cell, reach), ...(room ? near(sub(room, wanted), cell, reach).filter((rest) => rest.n >= 0).map((rest) => sub(room, rest)) : [])]);
    if (room) list.push(room);
    const gap = (d: Rat) => Math.abs(toFloat(sub(d, wanted)));
    return list.sort((a, b) => gap(a) - gap(b)).find(fits);
  };
  return pick(2) ?? pick(16);
}

/** 음마다 시작 자리. 이웃한 시작 사이가 모두 적을 수 있는 길이가 되게, 옮긴 거리의 합이 가장 작은 것 */
function placeStarts(sorted: readonly Note[], limit: LengthLimit): Rat[] | undefined {
  const free = new Set<number>();
  sorted.forEach((n, i) => {
    const room = sub(n.start, i === 0 ? ZERO : sorted[i - 1]!.start);
    if ((i === 0 && room.n === 0) || fillable(room, limit)) return;
    for (let k = i - AROUND; k < i + AROUND; k++) if (k >= 0 && k < sorted.length) free.add(k);
  });
  if (free.size === 0) return sorted.map((n) => n.start);
  interface Spot {
    readonly at: Rat;
    readonly cost: number;
    readonly from: Spot | undefined;
  }
  let spots: Spot[] = [{ at: ZERO, cost: 0, from: undefined }];
  for (const [i, n] of sorted.entries()) {
    const choices = [n.start];
    if (free.has(i)) {
      const x = toFloat(n.start);
      for (const cell of START_CELLS) for (const k of [Math.floor(x * cell), Math.floor(x * cell) + 1]) choices.push(rat(k, cell));
    }
    const next: Spot[] = [];
    for (const at of choices) {
      const cost = Math.abs(toFloat(sub(at, n.start)));
      let best: Spot | undefined;
      for (const s of spots) {
        if (best && s.cost >= best.cost) continue;
        const room = sub(at, s.at);
        if ((i === 0 && room.n === 0) || fillable(room, limit)) best = s;
      }
      if (best) next.push({ at, cost: best.cost + cost, from: best });
    }
    if (next.length === 0) return undefined;
    spots = next;
  }
  const out: Rat[] = [];
  for (let s: Spot | undefined = spots.reduce((a, b) => (b.cost < a.cost ? b : a)); s?.from; s = s.from) out.unshift(s.at);
  return out;
}
