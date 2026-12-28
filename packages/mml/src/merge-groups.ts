import { cmp, techniqueGroups, type Note, type Rat, type Song, type TechniqueGroup, type TechniqueKind } from "@mmlce/core";
import { noteChains } from "./merge.js";
import type { TrimmedUnit } from "./merge-score.js";
import { mainPitchNote, noteAt } from "./note-unit.js";

/**
 * 화음 병합에서 주법 살리기 (실험실 mergeScore의 "주법으로 만든 음은 묶음으로 다루기"). 병합하는 동안 음이 옮겨지고 줄어도
 * 그 음이 어느 주법 묶음인지 알려 준다. 무엇을 할지는 merge-score가, 옮기고 적는 일은 merge-tracks가 한다.
 * 설계: 설계_병합_주법_살리기.md 3장
 */

/** 바뀐 음 묶음이 어떻게 바뀌었는지. main: 꾸밈음을 떼고 본음만, run: 조각들을 본음 하나로, pull: 앞 음이 빠져 시작을 당김 */
export type ReshapeKind = "main" | "run" | "pull";

/** 음 하나의 주법 꼬리표 */
export interface TechniqueTag {
  readonly kind: TechniqueKind | "extended";
  /** 만든 기록에서 읽었는지 (아니면 모양으로 본 것) */
  readonly recorded: boolean;
  /** 굴린 화음이면 함께 울리는 다른 음의 높이 */
  readonly mates: readonly number[];
}

/** 바뀐 주법 묶음 하나. tucked: 굴림 안에서 접어 넣음, spaced: 음이 빠져 간격을 다시 맞춤, main: 본음만 남김, part: 음이 빠지고 간격은 그대로, gone: 통째로 뺌 */
export interface TechniqueChange {
  readonly kind: TechniqueKind;
  readonly recorded: boolean;
  readonly how: "tucked" | "spaced" | "main" | "part" | "gone";
  /** 묶음의 원래 음 모두 */
  readonly notes: readonly Note[];
}

export interface MergeTechniques {
  /** 병합하는 트랙들에 있는 주법 묶음 수 */
  readonly total: number;
  readonly changes: readonly TechniqueChange[];
  /** 원래 곡의 음 → 꼬리표 */
  readonly tags: ReadonlyMap<Note, TechniqueTag>;
  /** 1단계에서 자리를 막은 늘인 음 수 (늘이기 전 끝까지 되돌리면 들어갈 자리) */
  readonly blocking: number;
}

/** 꾸밈음·떨기를 접을 때 잃는 점수: 떼는 꾸밈음 하나, 떨기 하나. 가운데 음 하나를 빼는 것과 견준 값이다 */
const FOLD_COST = { grace: 0.7, run: 2 } as const;

/** 점수 매길 때 한 음처럼 보는 모습 */
export interface UnitView {
  readonly pitch: number;
  readonly vol: number;
  /** 함께 울리는 음을 볼 자리 */
  readonly at: Rat;
  /** 박 자리를 볼 자리 */
  readonly beat: Rat;
  /** 그 자리에서 울리지 않아도 함께 울리는 것으로 볼 음 (굴린 화음의 다른 음) */
  readonly mates: readonly number[];
  readonly tail: boolean;
}

/** 옮기고 빼는 동안의 음에서 원래 곡의 음을 찾는 길과 빠진 음 (merge-tracks가 바꿔 간다) */
export interface MergeSight {
  readonly original: (unit: readonly Note[]) => readonly Note[];
  readonly gone: (note: Note) => boolean;
}

export class MergeGroups {
  readonly groups: readonly TechniqueGroup[];
  private readonly extended: ReadonlyMap<Note, Rat>;
  private readonly tails: ReadonlySet<Note>;
  /** 굴린 화음·되풀이: 음(원래 사슬 첫 음) → 묶음 */
  private readonly rolls = new Map<Note, TechniqueGroup>();
  /** 통째로 다루는 묶음(꾸밈·떨기)의 음 → 묶음. 줄인 음도 더해 간다 */
  private readonly lines = new Map<Note, TechniqueGroup>();
  /** 접은 음(새 객체) → 원래 음 */
  private readonly unfolded = new Map<Note, { readonly trackId: string; readonly notes: readonly Note[] }>();

  constructor(song: Song, trackIds: readonly string[]) {
    const found = techniqueGroups(song, trackIds);
    this.groups = found.groups;
    this.extended = found.extended;
    this.tails = found.tails;
    for (const g of found.groups) {
      if (g.kind === "roll" || g.kind === "strum") for (const m of g.members) this.rolls.set(m.notes[0]!, g);
      if (g.kind !== "grace" && g.kind !== "run") continue;
      const notes = g.members.flatMap((m) => m.notes);
      for (const n of notes) this.lines.set(n, g);
      const head = g.folded?.[0];
      if (head && !notes.includes(head)) this.unfolded.set(head, { trackId: g.members[0]!.trackId, notes: g.main ?? notes });
    }
  }

  /** 한 번에 옮기거나 뺄 단위들: 음 하나, &로 이은 음들, 꾸밈음과 본음, 떨기 조각들 */
  units(track: readonly Note[]): Note[][] {
    const out: Note[][] = [];
    let last: TechniqueGroup | undefined;
    for (const chain of noteChains(track)) {
      const line = this.lines.get(chain[0]!);
      if (line && line === last) out[out.length - 1]!.push(...chain);
      else out.push(chain);
      last = line;
    }
    return out;
  }

  /** 묶음 음을 줄여 새 객체가 생겼을 때: 같은 묶음으로 이어 본다 */
  carry(unit: readonly Note[], kept: readonly Note[]): void {
    const line = this.lines.get(unit[0]!);
    if (line) for (const n of kept) this.lines.set(n, line);
  }

  /** 접은 음이면 접기 전 음 */
  before(unit: readonly Note[]): { readonly trackId: string; readonly notes: readonly Note[] } | undefined {
    return this.unfolded.get(unit[0]!);
  }

  line(unit: readonly Note[]): TechniqueGroup | undefined {
    return this.lines.get(unit[0]!);
  }

  /** 손대지 않은 꾸밈·떨기 묶음이면 접은 모습과 접어서 잃는 점수 */
  fold(unit: readonly Note[]): { readonly group: TechniqueGroup; readonly notes: readonly Note[]; readonly cost: number } | undefined {
    const group = this.lines.get(unit[0]!);
    if (!group?.folded) return undefined;
    const notes = group.members.flatMap((m) => m.notes);
    if (notes.length !== unit.length || notes.some((n, i) => n !== unit[i])) return undefined;
    return { group, notes: group.folded, cost: group.kind === "run" ? FOLD_COST.run : FOLD_COST.grace * (notes.length - group.main!.length) };
  }

  /** 묶음의 대표 음부터 (꾸밈이면 본음). original로 바꾼 음을 준다 */
  private core(unit: readonly Note[]): readonly Note[] {
    const main = this.lines.get(unit[0]!)?.main;
    const at = main ? unit.indexOf(main[0]!) : -1;
    return at > 0 ? unit.slice(at) : unit;
  }

  roll(unit: readonly Note[], sight: MergeSight): TechniqueGroup | undefined {
    return this.rolls.get(this.core(sight.original(unit))[0]!);
  }

  /** 굴린 화음의 빠지지 않은 다른 음 높이 */
  mates(unit: readonly Note[], sight: MergeSight): number[] {
    const group = this.roll(unit, sight);
    if (!group) return [];
    const own = this.core(sight.original(unit))[0]!;
    return group.members.flatMap((m) => (m.notes[0] === own || sight.gone(m.notes[0]!) ? [] : [mainPitchNote(m.notes).pitch]));
  }

  /** a와 b가 같은 굴린 화음이고 b가 그 화음의 맨 위·맨 아래 음이 아니면: b의 울림을 a 앞에서 끊어도 된다 (되풀이는 아니다) */
  tucks(a: readonly Note[], b: readonly Note[], sight: MergeSight): boolean {
    const group = this.roll(b, sight);
    if (group?.kind !== "roll" || this.roll(a, sight) !== group) return false;
    const pitch = mainPitchNote(sight.original(b)).pitch;
    const mates = this.mates(b, sight);
    return mates.some((p) => p > pitch) && mates.some((p) => p < pitch);
  }

  /** 늘이기 전 끝 */
  naturalEnd(unit: readonly Note[], sight: MergeSight): Rat | undefined {
    return this.extended.get(this.core(sight.original(unit))[0]!);
  }

  view(unit: readonly Note[], sight: MergeSight): UnitView {
    const line = this.lines.get(unit[0]!);
    const whole = sight.original(unit);
    const roll = this.roll(unit, sight);
    const beat = roll ? roll.members[0]!.notes[0]!.start : (line?.folded?.[0] ?? unit[0]!).start;
    const mates = this.mates(unit, sight);
    const tail = this.tails.has(whole[0]!);
    if (line?.kind === "run") return { pitch: line.folded?.[0]!.pitch ?? unit[0]!.pitch, vol: Math.max(...unit.map((n) => n.vol)), at: unit[0]!.start, beat, mates, tail };
    const core = line?.main && !this.unfolded.has(unit[0]!) ? this.core(unit) : unit;
    const main = mainPitchNote(core);
    return { pitch: main.pitch, vol: core[0]!.vol, at: main.start, beat, mates, tail };
  }

  /** 음마다 꼬리표 (창에 보여 준다) */
  tags(): Map<Note, TechniqueTag> {
    const out = new Map<Note, TechniqueTag>();
    for (const head of this.extended.keys()) out.set(head, { kind: "extended", recorded: true, mates: [] });
    for (const g of this.groups)
      for (const m of g.members) {
        const mates = g.kind === "roll" ? g.members.flatMap((x) => (x === m ? [] : [mainPitchNote(x.notes).pitch])) : [];
        for (const n of m.notes) out.set(n, { kind: g.kind, recorded: g.recorded, mates });
      }
    return out;
  }

  /** 묶음마다 무엇이 바뀌었는지 */
  changes(gone: (note: Note) => boolean, records: ReadonlyMap<Note, TrimmedUnit>): TechniqueChange[] {
    return this.groups.flatMap((g): TechniqueChange[] => {
      const notes = g.members.flatMap((m) => m.notes);
      const lost = notes.filter(gone).length;
      const has = (test: (r: TrimmedUnit) => boolean) => notes.some((n) => records.has(n) && test(records.get(n)!));
      const how =
        lost === notes.length
          ? "gone"
          : (g.kind === "grace" && lost > 0) || has((r) => r.shape === "run")
            ? "main"
            : lost > 0
              ? has((r) => r.shape === "pull")
                ? "spaced"
                : "part"
              : has((r) => r.tucked === true)
                ? "tucked"
                : undefined;
      return how ? [{ kind: g.kind, recorded: g.recorded, how, notes }] : [];
    });
  }

  /** 넣지 못한 묶음의 자리를 막고 있는 늘인 음 (늘이기 전 끝이 그 묶음 시작보다 앞이거나 같다) */
  blockers(unit: readonly Note[], tracks: readonly (readonly Note[])[]): Note[] {
    return tracks.flatMap((track) => {
      const n = noteAt(track, unit[0]!.start);
      const chain = n && noteChains(track).find((c) => c.includes(n));
      const end = chain && this.extended.get(chain[0]!);
      return end && cmp(end, unit[0]!.start) <= 0 ? [chain[0]!] : [];
    });
  }
}
