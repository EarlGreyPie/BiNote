import { add, cmp, handSplit, sub, toFloat, type Rat } from "@mmlce/core";
import type { GridNote } from "./quantize.js";

/**
 * 2단계: 화음 수 압축 (설계 11장). 음이 새로 시작하는 자리마다 울리는 음(이어지는 음 + 새 음)이
 * 한도를 넘으면 남길 음을 고르고, 나머지 중 이어지던 음은 그 자리에서 끊고 새 음은 뺀다.
 *
 * 프리셋
 * - outer (기본, EarlGreyPie 방식): 오른손 맨위음·왼손 맨아래음부터 남기고 가운데를 뺀다.
 *   한도를 반씩 나눠 오른손은 위에서부터, 왼손은 아래에서부터 채운다(한쪽이 모자라면 남는 몫은 다른 쪽에).
 *   dropFirst로 어느 손의 화음음을 먼저 뺄지 고를 수 있다(맨위음·맨아래음은 어느 쪽이든 지킨다).
 * - top: 위에서부터 남긴다 / bottom: 아래에서부터 남긴다
 * - strong: 센 음부터 / long: 긴 음부터
 * - doubled (겹친 음 이름부터): 함께 울리는 다른 음과 음 이름이 같은(옥타브로 겹친) 음부터 빼고, 그래도 넘치면 outer로 고른다.
 *   화음 구성음이 더 남는 대신 옥타브로 두껍게 낸 소리가 얇아진다
 * - score (중요한 음 남기기): 음 점수(weigh)가 가장 낮은 음부터 하나씩 뺀다. 하나 뺄 때마다 남은 음끼리 다시 견준다
 */
export type CompressPreset = "outer" | "top" | "bottom" | "strong" | "long" | "doubled" | "score";

/**
 * 넘치는 자리에서 남기는 차례
 * - pitch (기본): 이어지던 음과 새 음을 함께 놓고 프리셋으로 고른다
 * - fresh (새 음 먼저): 새로 치는 음을 먼저 남기고, 남는 자리만 이어지던 음으로 채운다. 앞 음이 길게 겹치는 곡(받아 적은 MIDI)에서
 *   앞 음의 여운이 새 음을 통째로 밀어내지 않는다. 보호한 파트의 이어지던 음은 끊지 않고, 소리가 줄지 않는 악기(holds)에서
 *   이어지던 맨위음이 새 음들보다 오래 이어지면(긴 선율) 새 음보다 먼저 남긴다.
 *   새 음만으로도 넘치면 그 자리 새 음의 맨위음과 맨아래음을 먼저 남긴다 (outer·doubled, keepEnds)
 */
export type CompressOrder = "pitch" | "fresh";

export interface CompressOptions {
  readonly max: number;
  readonly preset?: CompressPreset;
  /** 이 파트의 음은 빼지 않는다 (멜로디 보호) */
  readonly protect?: ReadonlySet<string>;
  /** 오른손·왼손을 가르는 음 (이 음 이상이 오른손). 파트로 손을 알 수 있으면 hands가 우선 */
  readonly split?: number;
  /** outer에서 먼저 뺄 손의 화음음. both = 한도를 반씩 나눈다 (기본) */
  readonly dropFirst?: "both" | "right" | "left";
  /** 파트 → 손. 피아노 MIDI가 오른손·왼손 트랙으로 나뉜 경우 */
  readonly hands?: ReadonlyMap<string, "right" | "left">;
  /** 넘치는 자리에서 남기는 차례 (기본 pitch) */
  readonly order?: CompressOrder;
  /** 소리가 줄지 않고 이어지는 악기 (fresh에서 긴 선율을 지킬지). @mmlce/core holdsTone */
  readonly holds?: boolean;
  /** preset score에서 음 점수 (클수록 지킨다). sounding = 그 자리에 아직 남아 있는 다른 음의 높이. 없으면 score는 outer와 같다 */
  readonly weigh?: (note: GridNote, sounding: readonly number[]) => number;
}

export interface CompressResult {
  readonly notes: GridNote[];
  /** 통째로 뺀 음 */
  readonly dropped: GridNote[];
  /** 끝을 자른 음 수 */
  readonly shortened: number;
  /** 페달 꼬리를 먼저 잘라 자리를 낸 음 수 (꼬리부터 줄이기, 음의 hand가 있을 때만) */
  readonly tailsTrimmed: number;
  /** 빠진 소리: 뺀 음 전체와 자른 음의 남은 부분. 빈 채널 채우기의 후보 */
  readonly spare: GridNote[];
  /** 끝을 자른 음(페달 꼬리 포함)과 자른 비율 (자른 길이 ÷ 원래 길이). 한 음은 한 번만 잘린다 */
  readonly cuts: readonly { readonly note: GridNote; readonly ratio: number }[];
}

interface Live {
  note: GridNote;
  end: Rat;
  kept: boolean;
}

export function compressChords(input: readonly GridNote[], options: CompressOptions): CompressResult {
  const max = Math.max(1, options.max);
  const preset = options.preset === "score" && !options.weigh ? "outer" : (options.preset ?? "outer");
  const split = options.split ?? 60;
  // 손을 파트로 모르면 그 자리 화음에서 가장 넓게 벌어진 음 사이를 손 경계로 본다
  // (MMLCS 27곡 검사: 위아래 성부 음높이 차가 대부분 10~22반음이라 경계가 잘 드러난다)
  let chordSplit = split;
  const handOf = (n: GridNote) => options.hands?.get(n.part) ?? (n.pitch >= chordSplit ? "right" : "left");
  const isProtected = (n: GridNote) => options.protect?.has(n.part) ?? false;

  const sorted = [...input].sort((a, b) => cmp(a.start, b.start) || b.pitch - a.pitch);
  const kept: Live[] = [];
  const dropped: GridNote[] = [];
  let sounding: Live[] = [];
  let shortened = 0;
  let tailsTrimmed = 0;
  const tails: { note: GridNote; from: Rat }[] = [];

  for (let i = 0; i < sorted.length; ) {
    const at = sorted[i]!.start;
    const fresh: Live[] = [];
    while (i < sorted.length && cmp(sorted[i]!.start, at) === 0) {
      const note = sorted[i++]!;
      fresh.push({ note, end: add(note.start, note.dur), kept: true });
    }
    sounding = sounding.filter((l) => cmp(l.end, at) > 0);
    // 꼬리부터 줄이기: 넘치면 새 음을 빼기 전에, 손을 뗀 뒤 페달로만 울리던 꼬리를 여기서 끊는다 (건반 녹음과 같은 순서:
    // 먼저 시작한 꼬리부터, 같으면 높은 음부터, 그때 울리는 가장 낮은 음의 꼬리는 맨 나중). 꼬리는 손으로 친 길이보다 짧아지지 않는다
    if (sounding.length + fresh.length > max) {
      const inTail = sounding.filter((l) => l.note.hand && cmp(add(l.note.start, l.note.hand), at) <= 0);
      if (inTail.length > 0) {
        const lowest = Math.min(...sounding.map((l) => l.note.pitch));
        const bass = (l: Live) => (l.note.pitch === lowest ? 1 : 0);
        inTail.sort((a, b) => bass(a) - bass(b) || cmp(a.note.start, b.note.start) || b.note.pitch - a.note.pitch);
        for (const l of inTail) {
          if (sounding.length + fresh.length <= max) break;
          tails.push({ note: l.note, from: at });
          l.end = at;
          tailsTrimmed++;
          sounding = sounding.filter((x) => x !== l);
        }
      }
    }
    const all = [...sounding, ...fresh];
    if (all.length > max) {
      chordSplit = gapSplit(all.map((l) => l.note.pitch), split);
      const first = options.order === "fresh" ? freshFirst(sounding, fresh, max, isProtected, options.holds ?? false) : undefined;
      const keep = choose(all, max, preset, handOf, isProtected, options.dropFirst ?? "both", first, options.weigh);
      for (const l of all) {
        if (keep.has(l)) continue;
        if (fresh.includes(l)) {
          l.kept = false;
          dropped.push(l.note);
        } else {
          // 이어지던 음은 여기서 끊는다
          tails.push({ note: l.note, from: at });
          l.end = at;
          shortened++;
        }
      }
      sounding = all.filter((l) => keep.has(l));
    } else sounding = all;
    for (const l of fresh) if (l.kept) kept.push(l);
  }

  return {
    notes: kept.map((l) => (cmp(l.end, add(l.note.start, l.note.dur)) === 0 ? l.note : { ...l.note, dur: sub(l.end, l.note.start) })),
    dropped,
    shortened,
    tailsTrimmed,
    spare: [
      ...dropped,
      ...tails.map(({ note, from }) => ({ ...note, start: from, dur: sub(add(note.start, note.dur), from) })),
    ].sort((a, b) => cmp(a.start, b.start)),
    cuts: tails.map(({ note, from }) => ({ note, ratio: toFloat(sub(add(note.start, note.dur), from)) / toFloat(note.dur) })),
  };
}

/** 음높이들에서 가장 넓은 틈(5반음 이상, 40~84 사이)의 가운데. 없으면 기본 경계 */
export function gapSplit(pitches: readonly number[], fallback: number): number {
  return handSplit(pitches, fallback, 40, 84);
}

/**
 * 새 음 먼저: 고를 차례를 앞뒤로 나눈다. 앞 묶음을 다 남긴 뒤 남는 자리에 다음 묶음을 채운다.
 * 이어지던 긴 선율: 소리가 줄지 않는 악기에서 이어지던 맨위음이 새 음 모두보다 오래 이어질 때. 1화음이면 새 음을 하나도 못 내게 되므로 지키지 않는다
 */
function freshFirst(sounding: readonly Live[], fresh: readonly Live[], max: number, isProtected: (n: GridNote) => boolean, holds: boolean): readonly (readonly Live[])[] {
  const kept = new Set(sounding.filter((l) => isProtected(l.note)));
  if (holds && max > 1 && fresh.length > 0) {
    const top = sounding.reduce<Live | undefined>((a, l) => (!a || l.note.pitch > a.note.pitch ? l : a), undefined);
    if (top && fresh.every((f) => f.note.pitch < top.note.pitch && cmp(f.end, top.end) < 0)) kept.add(top);
  }
  return [[...kept], fresh, sounding.filter((l) => !kept.has(l))];
}

function choose(
  all: readonly Live[],
  max: number,
  preset: CompressPreset,
  handOf: (n: GridNote) => "right" | "left",
  isProtected: (n: GridNote) => boolean,
  dropFirst: "both" | "right" | "left",
  stages?: readonly (readonly Live[])[],
  weigh?: CompressOptions["weigh"],
): Set<Live> {
  const keep = new Set<Live>();
  if (stages) {
    for (const stage of stages) {
      if (keep.size >= max) break;
      if (keep.size + stage.length <= max) for (const l of stage) keep.add(l);
      else fillStage(keep, stage, max, preset, handOf, isProtected, dropFirst, stage === stages[1], true, weigh);
    }
    return keep;
  }
  fillStage(keep, all, max, preset, handOf, isProtected, dropFirst, preset === "doubled", preset === "doubled", weigh);
  return keep;
}

/**
 * 맨위음과 맨아래음을 먼저 남긴다. outer는 손마다 한쪽 끝만 보므로, 화음이 통째로 한 손에 들면(모두 높거나 모두 낮은 화음,
 * 한 손 파트) 다른 쪽 끝이 빠졌다. 둘 다 남길 자리가 없으면 아무것도 하지 않고 outer가 고르게 둔다
 */
function keepEnds(keep: Set<Live>, all: readonly Live[], max: number, newerFirst: (a: Live, b: Live) => number): void {
  const order = [...all].sort((a, b) => b.note.pitch - a.note.pitch || newerFirst(a, b));
  const top = order[0]!;
  const low = order.filter((l) => l.note.pitch === order.at(-1)!.note.pitch).sort(newerFirst)[0]!;
  const ends = [...new Set([top, low])].filter((l) => !keep.has(l));
  if (keep.size + ends.length <= max) for (const l of ends) keep.add(l);
}

/**
 * 겹친 음 이름부터: 남는 자리(room)에 들 때까지, 이미 남긴 음이나 남은 후보와 음 이름이 같은 음을 하나씩 뺀 후보.
 * 겹친 음이 여럿이면 먼저 뺄 손(dropsFirst)의 음부터, 그 안에서는 화음 가운데 음부터 뺀다. 겹친 음이 없으면 넘친 채로 돌려주고 outer가 고른다
 */
function withoutDoubled(candidates: readonly Live[], keep: ReadonlySet<Live>, room: number, dropsFirst: (l: Live) => boolean): Live[] {
  const left = [...candidates].sort((a, b) => b.note.pitch - a.note.pitch);
  const count = new Map<number, number>();
  const name = (l: Live) => l.note.pitch % 12;
  for (const l of [...keep, ...left]) count.set(name(l), (count.get(name(l)) ?? 0) + 1);
  while (left.length > room) {
    let pick = -1;
    let best = -1;
    left.forEach((l, i) => {
      const rank = Math.min(i, left.length - 1 - i) + (dropsFirst(l) ? left.length : 0);
      if (count.get(name(l))! > 1 && rank > best) {
        pick = i;
        best = rank;
      }
    });
    if (pick < 0) break;
    const [out] = left.splice(pick, 1);
    count.set(name(out!), count.get(name(out!))! - 1);
  }
  return left;
}

/** 남는 자리(room)에 들 때까지 점수가 가장 낮은 음을 하나씩 뺀 후보. 점수가 같으면 화음 가운데 음부터 뺀다 */
function heaviest(candidates: readonly Live[], keep: ReadonlySet<Live>, room: number, weigh: NonNullable<CompressOptions["weigh"]>): Live[] {
  const left = [...candidates].sort((a, b) => b.note.pitch - a.note.pitch);
  while (left.length > Math.max(0, room)) {
    const sounding = [...keep, ...left];
    let out = 0;
    let least = Infinity;
    let inner = -1;
    left.forEach((l, i) => {
      const w = weigh(l.note, sounding.filter((x) => x !== l).map((x) => x.note.pitch));
      const depth = Math.min(i, left.length - 1 - i);
      if (w < least - 1e-9 || (w <= least + 1e-9 && depth > inner)) {
        out = i;
        least = w;
        inner = depth;
      }
    });
    left.splice(out, 1);
  }
  return left;
}

/** all에서 프리셋 차례로 골라 keep을 max개까지 채운다. ends면 맨위음·맨아래음을 먼저 남긴다 (outer·doubled).
 *  countKept면 이미 남긴 음(앞 단계, 보호한 음, 양끝)을 그 손의 몫으로 센다: 양손 반반은 그만큼 덜 받고, 먼저 뺄 손을 골랐으면
 *  더 끝에 있는 음이 이미 남은 쪽은 끝 음을 또 챙기지 않는다. 예전 차례는 결과를 그대로 두려고 끈다 */
function fillStage(
  keep: Set<Live>,
  all: readonly Live[],
  max: number,
  preset: CompressPreset,
  handOf: (n: GridNote) => "right" | "left",
  isProtected: (n: GridNote) => boolean,
  dropFirst: "both" | "right" | "left",
  ends: boolean,
  countKept: boolean,
  weigh?: CompressOptions["weigh"],
): void {
  // 보호한 음 먼저 (넘치면 높은 음부터)
  for (const l of [...all].filter((l) => isProtected(l.note)).sort((a, b) => b.note.pitch - a.note.pitch)) {
    if (keep.size < max) keep.add(l);
  }
  // 같은 높이면 새로 치는 음(나중에 시작한 음)을 먼저 남긴다
  const newerFirst = (a: Live, b: Live) => cmp(b.note.start, a.note.start);
  if (ends && (preset === "outer" || preset === "doubled")) keepEnds(keep, all, max, newerFirst);
  const candidates = all.filter((l) => !keep.has(l));
  // 자리가 하나뿐인 화음에서는 뺄 겹친 음을 고를 것 없이 outer가 한 음을 고른다
  const rest = preset === "doubled" && max > 1 ? withoutDoubled(candidates, keep, max - keep.size, (l) => handOf(l.note) === dropFirst) : candidates;
  const fill = (order: Live[]) => {
    for (const l of order) if (keep.size < max) keep.add(l);
  };
  switch (preset) {
    case "top":
      fill(rest.sort((a, b) => b.note.pitch - a.note.pitch || newerFirst(a, b)));
      break;
    case "bottom":
      fill(rest.sort((a, b) => a.note.pitch - b.note.pitch || newerFirst(a, b)));
      break;
    case "strong":
      fill(rest.sort((a, b) => b.note.velocity - a.note.velocity || b.note.pitch - a.note.pitch));
      break;
    case "long":
      fill(rest.sort((a, b) => cmp(b.end, a.end) || b.note.pitch - a.note.pitch));
      break;
    case "score":
      fill(heaviest(rest, keep, max - keep.size, weigh!));
      break;
    case "outer":
    case "doubled": {
      const right = rest.filter((l) => handOf(l.note) === "right").sort((a, b) => b.note.pitch - a.note.pitch || newerFirst(a, b));
      const left = rest.filter((l) => handOf(l.note) === "left").sort((a, b) => a.note.pitch - b.note.pitch || newerFirst(a, b));
      if (dropFirst === "both") {
        const room = max - keep.size;
        const rightKept = [...keep].filter((l) => handOf(l.note) === "right").length;
        const share = countKept ? Math.min(room, Math.max(0, Math.ceil(max / 2) - rightKept)) : Math.ceil(room / 2);
        let rightRoom = Math.min(right.length, share);
        const leftRoom = Math.min(left.length, room - rightRoom);
        rightRoom = Math.min(right.length, room - leftRoom);
        // 오른손은 위에서부터, 왼손은 아래에서부터: 맨위음과 맨아래음이 먼저 남고 가운데가 빠진다
        fill(right.slice(0, rightRoom));
        fill(left.slice(0, leftRoom));
      } else {
        // 맨위음·맨아래음을 먼저 남기고, 남는 자리는 버리지 않는 손부터 채운다
        // 이미 남긴 음이 더 끝에 있으면 챙길 것이 없다: 또 챙기면 남길 손의 자리를 빼앗는다
        const held = countKept ? [...keep].map((l) => l.note.pitch) : [];
        if (right[0] && !held.some((p) => p >= right[0]!.note.pitch)) fill(right.slice(0, 1));
        if (left[0] && !held.some((p) => p <= left[0]!.note.pitch)) fill(left.slice(0, 1));
        const [first, second] = dropFirst === "right" ? [left, right] : [right, left];
        fill(first);
        fill(second);
      }
      break;
    }
  }
}
