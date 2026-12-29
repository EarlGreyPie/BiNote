import type { AccompChord } from "./chord-suggest.js";
import { chordTones, type Tension } from "./chord-tones.js";
import type { MadeNotes } from "./made.js";
import type { Note } from "./model.js";
import type { PitchRange } from "./profile.js";
import type { ReharmPart } from "./reharm.js";
import { repitchGroups } from "./repitch.js";
import { add, cmp, sub, ZERO, type Rat } from "./rat.js";

/**
 * 화음 바꾸기에서 이미 있는 반주(채보하거나 직접 입력한 것)의 음 높이를 새 화음으로 옮긴다 (설계_화음_바꾸기.md 6.2절).
 * 리듬, 길이, 볼륨, 트랙은 그대로 두고 높이만 바꾼다. 결과만 계산하고 곡은 바꾸지 않는다
 */

export interface MoveTrack {
  readonly id: string;
  readonly notes: readonly Note[];
  /** 트랙 악기가 소리 내는 음역 */
  readonly range: PitchRange;
}

export interface MoveInput {
  /** 바꿀 반주 트랙 (타악기와 멜로디는 뺀 것) */
  readonly tracks: readonly MoveTrack[];
  readonly parts: readonly ReharmPart[];
  /** 지금 화음 */
  readonly from: AccompChord;
  readonly melody: readonly Note[];
}

export interface MoveResult {
  /** 바뀐 트랙의 음 전체 */
  readonly changes: readonly MadeNotes[];
  /** 옮길 대상 음 수와 실제로 높이가 바뀐 음 수 */
  readonly total: number;
  readonly moved: number;
  /** 앞 칸에서 이어져 울려 옮기지 않은 음 수 */
  readonly carried: number;
  /** 자리가 없어 옮기지 못한 음 수 */
  readonly stuck: number;
  /** 칸에 베이스로 볼 음(가장 낮은 음이 지금 화음의 근음)이 있는지 */
  readonly bass: boolean;
}

const pc = (x: number) => ((x % 12) + 12) % 12;
const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);
const overlaps = (a: Note, b: Note) => cmp(a.start, end(b)) < 0 && cmp(b.start, end(a)) < 0;
const tonesOf = (c: AccompChord) => chordTones(c, Array.isArray(c.tensions) ? (c.tensions as readonly Tension[]) : []);
const inPart = (at: Rat, p: { start: Rat; end: Rat }) => cmp(at, p.start) >= 0 && cmp(at, p.end) < 0;
const sameChord = (a: AccompChord, b: AccompChord) => pc(a.root) === pc(b.root) && a.kind === b.kind;

/** 구간 안에서 새로 시작하는 반주 음이 있는지 (반으로 나누는 후보는 뒤 절반에 있어야 한다: 길이를 자르지 않으므로) */
export function startsIn(tracks: readonly Pick<MoveTrack, "notes">[], start: Rat, stop: Rat): boolean {
  return tracks.some((t) => repitchGroups(t.notes).some((g) => inPart(g[0]!.start, { start, end: stop })));
}

interface Group {
  readonly track: MoveTrack;
  readonly notes: readonly Note[];
  readonly pitch: number;
}

const meets = (a: Group, b: Group) => a.notes.some((n) => b.notes.some((x) => overlaps(x, n)));

/** 새 화음으로 옮긴 결과. 규칙은 설계 6.2절의 순서 그대로다 */
export function moveHarmony(input: MoveInput): MoveResult {
  const { tracks, parts, melody } = input;
  const first = parts[0]!;
  const last = parts[parts.length - 1]!;
  const groups: Group[] = tracks.flatMap((track) => repitchGroups(track.notes).map((notes) => ({ track, notes, pitch: notes[0]!.pitch })));
  /** 음 id → 옮긴 높이 */
  const to = new Map<string, number>();
  const nowOf = (g: Group) => to.get(g.notes[0]!.id) ?? g.pitch;
  const near = groups.filter((g) => cmp(end(g.notes[g.notes.length - 1]!), first.start) > 0);
  // 다음 칸의 가장 낮은 음: 다음 칸에서 처음 새로 치는 자리의 음 가운데
  const later = near.filter((g) => cmp(g.notes[0]!.start, last.end) >= 0).sort((a, b) => cmp(a.notes[0]!.start, b.notes[0]!.start) || a.pitch - b.pitch);
  const nextLow = later[0]?.pitch;
  let [total, moved, stuck, bass] = [0, 0, 0, false];
  const carried = near.filter((g) => cmp(g.notes[0]!.start, first.start) < 0).reduce((s, g) => s + g.notes.filter((n) => cmp(end(n), first.start) > 0).length, 0);

  for (const part of parts) {
    const mine = near.filter((g) => inPart(g.notes[0]!.start, part));
    total += mine.reduce((s, g) => s + g.notes.length, 0);
    if (mine.length === 0) continue;
    const pitches = [...new Set(mine.map((g) => g.pitch))].sort((a, b) => a - b);
    const lowest = pitches[0]!;
    const rooted = pc(lowest) === pc(input.from.root);
    if (part === first && rooted) bass = true;
    // 지금 화음을 그대로 두는 조각은 건드리지 않는다
    if (sameChord(part.chord, input.from)) continue;
    const tones = tonesOf(part.chord);
    const settled = new Set<number>();
    /** 이 높이의 음을 모두 p로 옮겨도 되는지: 겹치는 음, 멜로디, 음역 */
    const fits = (pitch: number, p: number) =>
      mine
        .filter((g) => g.pitch === pitch)
        .every((g) => {
          const { low, high } = g.track.range;
          if ((p < low || p > high) && pitch >= low && pitch <= high) return false;
          return g.notes.every((n) => {
            // 원래 멜로디와 같은 높이로 치던 음은 그대로 두어도 된다
            const above = p === pitch ? [] : melody.filter((m) => overlaps(m, n)).map((m) => m.pitch);
            if (above.length > 0) {
              const top = Math.min(...above);
              if (above.includes(p) || (pitch < top && p >= top)) return false;
            }
            return !near.some((o) => o !== g && o.pitch !== pitch && (settled.has(o.pitch) || !mine.includes(o)) && nowOf(o) === p && o.notes.some((x) => overlaps(x, n)));
          });
        });
    const put = (pitch: number, p: number) => {
      for (const g of mine) if (g.pitch === pitch) for (const n of g.notes) to.set(n.id, p);
      settled.add(pitch);
    };
    /** 가까운 순서로 옮길 자리. 같은 거리면 prefer가 작은 쪽, 그것도 같으면 아래 */
    const nearest = (pitch: number, classes: ReadonlySet<number>, prefer: (p: number) => number = () => 0) =>
      Array.from({ length: 25 }, (_, i) => pitch - 12 + i)
        .filter((p) => p >= 0 && p <= 127 && classes.has(pc(p)))
        .sort((a, b) => Math.abs(a - pitch) - Math.abs(b - pitch) || prefer(a) - prefer(b) || a - b);
    const all = new Set(tones.map((t) => t.pc));
    /** 옮긴 베이스의 높이 */
    let low: number | undefined;
    const root = new Set([pc(part.chord.root)]);
    /** 옮길 자리가 없는데 앞서 정한 음이 그 높이로 와서, 제자리를 먼저 지켜 주고 처음부터 다시 정하는 높이 */
    const pinned = new Set<number>();
    let left: number[] = [];
    for (let i = 0; i < pitches.length; i++) {
      const pitch = pitches[i]!;
      if (pinned.has(pitch)) {
        left.push(pitch);
        continue;
      }
      const asBass = pitch === lowest && rooted;
      if (!asBass && all.has(pc(pitch)) && fits(pitch, pitch)) {
        put(pitch, pitch);
        continue;
      }
      let options = nearest(pitch, asBass ? root : all, asBass && nextLow !== undefined ? (p) => Math.abs(p - nextLow) : undefined).filter((p) => fits(pitch, p));
      // 베이스는 바로 위 음보다 낮게 남는 쪽을 먼저 고른다
      if (asBass && pitches[1] !== undefined) options = [...options.filter((p) => p < pitches[1]!), ...options.filter((p) => p >= pitches[1]!)];
      // 나머지 음은 옮긴 베이스보다 높게 남는 쪽을 먼저 고른다 (둘이 한 음으로 겹치지 않게)
      if (!asBass && rooted) options = [...options.filter((p) => p > (low ?? -1)), ...options.filter((p) => p <= (low ?? -1))];
      if (asBass) low = options[0];
      if (options[0] !== undefined) put(pitch, options[0]);
      else if (mine.some((o) => o.pitch !== pitch && settled.has(o.pitch) && nowOf(o) === pitch && mine.some((g) => g.pitch === pitch && meets(g, o)))) {
        // 한 번에 한 높이씩 지키므로 많아야 높이 수만큼 되풀이한다
        pinned.add(pitch);
        for (const g of mine) for (const n of g.notes) to.delete(n.id);
        settled.clear();
        for (const p of pinned) settled.add(p);
        [low, left, i] = [undefined, [], -1];
      } else {
        left.push(pitch);
        settled.add(pitch);
      }
    }
    stuck += mine.filter((g) => left.includes(g.pitch)).reduce((s, g) => s + g.notes.length, 0);
    // 3음이 하나도 없으면 베이스가 아닌 높이 가운데 3음에 가장 가까운 것을 3음으로 돌린다
    const third = tones.find((t) => t.role === "third")!.pc;
    const target = (p: number) => to.get(mine.find((g) => g.pitch === p)!.notes[0]!.id) ?? p;
    const ringing = near.filter((g) => g.notes.some((n) => cmp(n.start, part.end) < 0 && cmp(end(n), part.start) > 0));
    if (!ringing.some((g) => pc(nowOf(g)) === third)) {
      const upper = pitches.filter((p) => !(p === lowest && rooted));
      const best = upper
        .flatMap((p) => nearest(target(p), new Set([third])).map((t) => ({ p, t, d: Math.abs(t - target(p)) })))
        .filter((x) => fits(x.p, x.t))
        .sort((a, b) => a.d - b.d || a.p - b.p)[0];
      if (best) put(best.p, best.t);
    }
  }

  const changes: MadeNotes[] = [];
  for (const t of tracks) {
    let changed = false;
    const notes = t.notes.map((n) => {
      const p = to.get(n.id);
      if (p === undefined || p === n.pitch) return n;
      changed = true;
      moved++;
      // 타브 줄은 지금 자동 배치 규칙으로 다시 정한다
      const { tabString: _tab, ...rest } = n;
      return { ...rest, pitch: p };
    });
    if (changed) changes.push({ trackId: t.id, notes });
  }
  return { changes, total, moved, carried, stuck, bass };
}

/** 구간에서 울리는 가장 낮은 음의 음이름 */
export function lowestClass(tracks: readonly (readonly Note[])[], start: Rat, stop: Rat): number | undefined {
  if (cmp(sub(stop, start), ZERO) <= 0) return undefined;
  let low = Infinity;
  for (const notes of tracks) for (const n of notes) if (n.pitch < low && cmp(n.start, stop) < 0 && cmp(end(n), start) > 0) low = n.pitch;
  return low < Infinity ? pc(low) : undefined;
}
