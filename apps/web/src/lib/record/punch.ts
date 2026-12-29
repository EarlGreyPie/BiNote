import { add, cmp, positionToSeconds, rat, secondsToWhole, sub, type Rat, type Song } from "@mmlce/core";
import type { RecordTake } from "@mmlce/fileio";
import { sameTake, type RecordSpan, type TakeCapture, type TakeKey } from "../midiRecord";
import type { RecordRun } from "../playback.svelte";
import { clearRange, takeGhosts, type RecordGhost } from "../recordPlan";
import { lapAt, splitLaps, type LapWindow } from "./laps";
import { addTakes, BASE, barBefore, barOf, covers, pickWhole, planPick, rangePrint, takeNotes, type RecordTakeGroup, type TakeDeps, type TakePick } from "./takes";

/** 구간만 녹음: 한 마디 앞에서 곡 소리를 들으며 들어가고, 구간 안에서 친 건반만 받는다. 녹음을 시작할 때 정해 끝까지 쓴다 */
export interface PunchPlan {
  /** 녹음을 더할 묶음 (새 구간이면 아직 목록에 없는 빈 묶음) */
  readonly group: RecordTakeGroup;
  /** 이번에 치는 마디들 (묶음 구간 안) */
  readonly range: readonly [Rat, Rat];
  readonly window: LapWindow;
  /** 들려줄 곡 (녹음할 자리의 음을 뺄 수 있다). 넣는 것은 진짜 곡에 한다 */
  readonly song: Song;
  readonly run: RecordRun;
  readonly span: RecordSpan;
  /** 시작할 때 구간의 곡 모양 (녹음하는 사이 고쳤는지 본다) */
  readonly print: string;
  /** 한 바퀴의 건반을 녹음으로 적기 전에 다듬는다 (두드려 넣기의 음 길이). 미리 보기와 넣기가 같이 거친다 */
  readonly shape?: (keys: readonly TakeKey[]) => TakeKey[];
}

export interface PunchOptions {
  /** 구간을 되풀이하며 바퀴마다 녹음 하나씩 */
  readonly repeat: boolean;
  /** 녹음하는 동안 그 구간의 원래 음을 들려주지 않는다 (바꿔 녹음일 때만) */
  readonly mute: boolean;
  readonly rate: number;
}

export function planPunch(song: Song, group: RecordTakeGroup, range: readonly [Rat, Rat], deps: TakeDeps, options: PunchOptions): PunchPlan {
  // 이번에 칠 마디는 녹음 전으로 되돌려 들려준다 (앞서 고른 녹음이 같이 들리지 않게)
  const before = group.pick.map((id, k) => (covers(range, barOf(group, k)) ? BASE : id));
  let heard = group.takes.length > 0 ? planPick(song, group, before, deps).song : song;
  if (options.mute && group.options.mode === "replace") {
    const own = new Set([...group.trackIds, ...group.addedTrackIds]);
    heard = { ...heard, tracks: heard.tracks.map((t) => (own.has(t.id) && t.playerId === group.playerId ? { ...t, notes: clearRange(t.notes, range[0], range[1]).notes } : t)) };
  }
  const seconds = (at: Rat) => positionToSeconds(song.tempo, at);
  const half = rat(1, group.options.grid * 2);
  const [from, to] = [seconds(range[0]), seconds(range[1])];
  const lead = barBefore(song.timeSig, range[0]);
  const start = lead ?? range[0];
  const startSeconds = seconds(start);
  return {
    group,
    range,
    print: rangePrint(song, group),
    song: heard,
    window: {
      from,
      to,
      earlyStart: cmp(range[0], half) >= 0 ? from - seconds(sub(range[0], half)) : seconds(add(range[0], half)) - from,
      earlyEnd: to - seconds(sub(range[1], half)),
      repeat: options.repeat,
    },
    run: { from: start, countIn: lead === undefined, ...(options.repeat ? { loop: [range[0], range[1]] as const } : {}) },
    span: { countIn: lead === undefined, rate: options.rate, ...(options.repeat ? { loop: { end: to - startSeconds, intro: from - startSeconds } } : { until: to }) },
  };
}

type NewTake = Omit<RecordTake, "id" | "n">;

/** 받은 건반을 녹음(바퀴마다 하나)으로. 한 음도 치지 않은 바퀴는 없다 */
export function punchTakes(plan: PunchPlan, take: Pick<TakeCapture, "raw" | "heardTo">, now = Date.now()): NewTake[] {
  return splitLaps(take.raw, plan.window, take.heardTo, (s) => secondsToWhole(plan.song.tempo, s)).map((lap, i) => ({
    range: plan.range,
    origin: plan.range[0],
    keys: plan.shape?.(lap.keys) ?? lap.keys,
    ...(lap.complete ? {} : { partial: true as const }),
    at: now + i,
  }));
}

/** 멈췄을 때 고를 녹음: 끝까지 친 마지막 것. 없으면 치다 멈춘 마지막 것 */
export function chooseTake<T extends { readonly partial?: true }>(takes: readonly T[]): T | undefined {
  return [...takes].reverse().find((x) => !x.partial) ?? takes[takes.length - 1];
}

/** 녹음들을 묶음에 더하고, 그 가운데 하나를 이번 마디에 고른 표를 낸다 */
export function withTakes(group: RecordTakeGroup, takes: readonly NewTake[]): { group: RecordTakeGroup; pick: TakePick; chosen: RecordTake } | undefined {
  const { group: next, ids } = addTakes(group, takes);
  const chosen = chooseTake(next.takes.filter((x) => ids.includes(x.id)));
  return chosen && { group: next, pick: pickWhole(next, chosen.id), chosen };
}

/**
 * 치는 동안 보일 것: 이번 바퀴에 친 음만 (앞 바퀴는 그리지 않는다). 멈출 때 넣는 것과 같은 계산(planPick)이라 보이는 대로 들어간다.
 * last를 넘기면 모양이 그대로일 때 다시 나누지 않는다
 */
export class PunchPreview {
  private last: { song: Song; lap: number; notes: ReturnType<typeof takeNotes>; ghosts: RecordGhost[]; count: number } | undefined;

  constructor(
    private readonly plan: PunchPlan,
    private readonly deps: TakeDeps,
  ) {}

  update(song: Song, take: Pick<TakeCapture, "raw" | "heardTo">, colors: ReadonlyMap<string, string>): { lap: number; count: number; ghosts: RecordGhost[] } {
    const { plan } = this;
    const lap = lapAt(take.heardTo, plan.window);
    // 곧 시작할 바퀴로 넘어간 음도 나누되, 보이는 것은 지금 바퀴뿐이다
    const mine = splitLaps(take.raw, plan.window, Infinity, (s) => secondsToWhole(plan.song.tempo, s)).find((x) => x.index === lap);
    const count = mine?.keys.length ?? 0;
    const entry = { range: plan.range, origin: plan.range[0], keys: (mine && plan.shape?.(mine.keys)) ?? mine?.keys ?? [], at: 0 };
    const notes = takeNotes(plan.group.options, entry);
    const last = this.last;
    if (last && last.song === song && last.lap === lap && last.count === count && sameTake(last.notes, notes)) return last;
    let ghosts: RecordGhost[] = [];
    if (count > 0) {
      const next = withTakes(plan.group, [entry])!;
      const { assign } = planPick(song, next.group, next.pick, this.deps);
      // 묶음의 다른 마디(이미 곡에 있는 녹음)는 다시 그리지 않는다
      ghosts = takeGhosts(assign, colors).filter((g) => cmp(g.start, plan.range[1]) < 0 && cmp(add(g.start, g.dur), plan.range[0]) > 0);
    }
    this.last = { song, lap, notes, ghosts, count };
    return this.last;
  }
}
