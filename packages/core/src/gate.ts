import { songJoins } from "./profile.js";
import { add, cmp, mul, rat, sub, toFloat, type Rat } from "./rat.js";
import type { Note, NoteLab, Song } from "./model.js";
import type { GameProfile } from "./profile.js";
import { ghostReference } from "./lab.js";
import { gameLengths, shortestLength } from "./note-length.js";

/**
 * 실험실 짧게 끊기 (뮤트·게이트 흉내): 고른 음을 원래보다 짧게 쓰고 남은 자리는 쉼표로 둔다.
 * 게임은 음 길이 뒤 잠깐(모바일 약 0.15초) 뒤에 소리를 끝내므로 음을 짧게 쓰면 소리도 짧아진다. 소리를 강제로 끄는 것은 아니다.
 * - 음의 시작과 다음 음의 시작은 그대로 (음 + 쉼표 = 원래 길이)
 * - &로 이은 같은 높이 사슬은 한 음으로 보고 사슬 전체 길이에서 줄인다. 다른 높이로 이은 음(슬라이드)은 마지막 높이 토막만 줄인다
 * - 결과 길이와 뒤 쉼표는 출력기가 정확히 쓸 수 있는 길이만 (canWrite: 모바일은 게임 길이, PC는 틱 칸), 가장 짧은 길이보다 짧게 하지 않는다
 * 결과만 계산하고 곡은 바꾸지 않는다
 */

/** 줄일 길이: 원래 길이의 비율(%) 또는 정한 길이 (온음표 단위) */
export type GateLength = { readonly kind: "ratio"; readonly percent: number } | { readonly kind: "fixed"; readonly value: Rat };

/** all: 고른 음 모두 / phraseEnd: 쉼표나 고른 범위 끝 바로 앞 음만 */
export type GateScope = "all" | "phraseEnd";

export interface GateOptions {
  readonly length: GateLength;
  readonly scope: GateScope;
  /** 고스트처럼 작게: 주변 보통 음보다 이만큼 작은 v (고스트 노트와 같은 계산). 없으면 v 그대로 */
  readonly ghostSteps?: number;
  readonly locked?: ReadonlySet<string>;
  /** 이 길이를 출력기가 정확히 쓸 수 있는지 (음·쉼표 모두) */
  readonly canWrite: (dur: Rat) => boolean;
}

export interface GateSkipped {
  readonly locked: number;
  /** 이미 그 길이보다 짧거나 가장 짧은 길이라 줄일 수 없음 */
  readonly short: number;
  /** 줄인 길이나 남는 쉼표를 정확히 쓸 수 없음 */
  readonly unwritable: number;
  /** 프레이즈 끝만 고를 때 뒤에 고른 음이 바로 이어져 건너뜀 */
  readonly inner: number;
}

export interface GateResult {
  /** 바뀐 트랙과 그 트랙 음 전체 */
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 줄인 음 수 (& 사슬은 하나) */
  readonly made: number;
  /** 바뀐 음 id (적용 뒤 고른 음으로 쓴다) */
  readonly ids: readonly string[];
  readonly skipped: GateSkipped;
}

export const GATE_PERCENTS: readonly number[] = [25, 50, 75];

const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);
const tiedTo = (a: Note, b: Note | undefined) => !!b && a.tie === "next" && cmp(end(a), b.start) === 0;

/** 시작 순 트랙 음을 & 사슬(이어진 음 묶음, 높이가 바뀌어도 하나)로 나눈다. 값은 음 번호 범위 [first, last] */
function chainsOf(sorted: readonly Note[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (tiedTo(sorted[j]!, sorted[j + 1])) j++;
    out.push([i, j]);
    i = j + 1;
  }
  return out;
}

/** 사슬 [first, last]에서 줄일 토막의 첫 음: 마지막 음과 같은 높이로 이어진 끝 부분 */
function segmentStart(sorted: readonly Note[], first: number, last: number): number {
  let s = last;
  while (s > first && sorted[s - 1]!.pitch === sorted[last]!.pitch) s--;
  return s;
}

/**
 * 토막 길이 len을 줄일 후보 길이 (가까운 순은 부르는 쪽이 고른다): 온음표 w개 + 게임 한 토막, 또는 온음표 w개.
 * len보다 짧고 가장 짧은 길이 이상
 */
function candidates(len: Rat, profile: GameProfile): Rat[] {
  const shortest = shortestLength(profile.length);
  const singles = gameLengths(profile.length).map((g) => g.value);
  const out: Rat[] = [];
  const wholes = Math.floor(toFloat(len));
  for (let w = 0; w <= wholes; w++) {
    const base = rat(w);
    if (w > 0) out.push(base);
    for (const v of singles) out.push(add(base, v));
  }
  return out.filter((v) => cmp(v, len) < 0 && cmp(v, shortest) >= 0);
}

/** 고른 음을 짧게 끊는다 */
export function planGate(song: Song, picked: readonly Note[], options: GateOptions, profile: GameProfile): GateResult {
  const skipped = { locked: 0, short: 0, unwritable: 0, inner: 0 };
  const pickedIds = new Set(picked.map((n) => n.id));
  const changes: { trackId: string; notes: Note[] }[] = [];
  const ids: string[] = [];
  let made = 0;
  const shortest = shortestLength(profile.length);
  const clampVol = (v: number) => Math.max(profile.volume.min, Math.min(profile.volume.max, v));

  for (const tr of song.tracks) {
    const sorted = [...tr.notes].sort((a, b) => cmp(a.start, b.start));
    const chains = chainsOf(sorted);
    const isPicked = chains.map(([a, b]) => sorted.slice(a, b + 1).some((n) => pickedIds.has(n.id)));
    if (!isPicked.some((x) => x)) continue;
    if (options.locked?.has(tr.id)) {
      skipped.locked += isPicked.filter((x) => x).length;
      continue;
    }
    // 고스트 기준에서 뺄 음: 이번에 끊는 사슬의 음 전부 (planGhost의 "고른 음"과 같은 뜻)
    const targetIds = new Set(chains.flatMap(([a, b], k) => (isPicked[k] ? sorted.slice(a, b + 1).map((n) => n.id) : [])));
    const replace = new Map<string, Note | null>();
    let changed = 0;
    chains.forEach(([first, last], k) => {
      if (!isPicked[k]) return;
      const lastNote = sorted[last]!;
      const next = sorted[last + 1];
      if (options.scope === "phraseEnd" && next && cmp(next.start, end(lastNote)) <= 0 && isPicked[k + 1]) {
        skipped.inner++;
        return;
      }
      const seg = segmentStart(sorted, first, last);
      const from = sorted[seg]!.start;
      const len = sub(end(lastNote), from);
      const target = options.length.kind === "ratio" ? mul(len, rat(Math.max(1, Math.min(99, Math.round(options.length.percent))), 100)) : options.length.value;
      if (cmp(len, shortest) <= 0 || (options.length.kind === "fixed" && cmp(target, len) >= 0)) {
        skipped.short++;
        return;
      }
      // 쓸 수 있는 후보 가운데 목표에 가장 가까운 길이 (같으면 짧은 쪽)
      const fits = (v: Rat) => {
        const stop = add(from, v);
        // 끝이 걸치는 음의 남는 길이와 뒤 쉼표가 모두 쓸 수 있어야 한다
        for (let i = seg; i <= last; i++) {
          const n = sorted[i]!;
          if (cmp(n.start, stop) < 0 && cmp(stop, end(n)) <= 0) {
            if (!options.canWrite(sub(stop, n.start))) return false;
            break;
          }
        }
        return !next || options.canWrite(sub(next.start, stop));
      };
      let best: Rat | undefined;
      let bestGap = Infinity;
      for (const v of candidates(len, profile)) {
        const gap = Math.abs(toFloat(v) - toFloat(target));
        if (gap > bestGap + 1e-12 || (Math.abs(gap - bestGap) <= 1e-12 && best && cmp(v, best) >= 0)) continue;
        if (!fits(v)) continue;
        best = v;
        bestGap = gap;
      }
      if (!best) {
        skipped.unwritable++;
        return;
      }
      const stop = add(from, best);
      const vol = options.ghostSteps !== undefined ? clampVol(ghostReference(sorted, first, targetIds, songJoins(song)) - Math.max(1, options.ghostSteps)) : undefined;
      for (let i = first; i <= last; i++) {
        const n = sorted[i]!;
        let out: Note | null = n;
        if (i >= seg) {
          if (cmp(n.start, stop) >= 0) out = null;
          else if (cmp(end(n), stop) >= 0) out = { ...n, dur: sub(stop, n.start), tie: "none" };
        }
        if (out && vol !== undefined) {
          const lab: NoteLab = n.lab ?? { kind: "ghost", vol: n.vol };
          out = { ...out, vol, lab };
        }
        if (out !== n) replace.set(n.id, out);
        if (out) ids.push(out.id);
      }
      changed++;
    });
    if (changed === 0) continue;
    made += changed;
    const notes: Note[] = [];
    for (const n of tr.notes) {
      const r = replace.get(n.id);
      if (r === null) continue;
      notes.push(r ?? n);
    }
    changes.push({ trackId: tr.id, notes });
  }
  return { changes, made, ids, skipped };
}
