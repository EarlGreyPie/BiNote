import { type Command, type History, type Rat, type Song } from "@mmlce/core";
import { ask } from "../ask.svelte";
import { t } from "../i18n.svelte";
import { toast } from "../toast.svelte";
import { barLabel } from "./barLabel";
import type { RecordTarget } from "../recordPlan";
import type { TakeCapture } from "../midiRecord";
import { punchTakes, withTakes, type PunchPlan } from "./punch";
import {
  BASE,
  covers,
  dropTake,
  GROUPS_MAX,
  groupsClash,
  groupState,
  movesRange,
  newGroup,
  notePick,
  pickCommand,
  pickWhole,
  rangePrint,
  rebaseGroup,
  trimTakes,
  type GroupState,
  type RecordTake,
  type RecordTakeGroup,
  type TakeDeps,
  type TakeGroupOptions,
  type TakePick,
} from "./takes";

/** 녹음 묶음이 앱에서 쓰는 것 */
export interface TakesHost {
  history(): History | undefined;
  /** 명령을 기록에 넣는다. replace가 기록 맨 위 명령이면 그 칸을 바꿔 끼운다 (App commit) */
  commit(command: Command, replace: Command | undefined): Song | undefined;
  deps: TakeDeps;
  locked(): ReadonlySet<string>;
  /** 한 줄 알림 (상태 줄) */
  tell(text: string): void;
  /** 녹음 중이면 고르지 못한다 */
  busy(): boolean;
}

/** 구간 녹음을 끝낸 결과. empty: 친 음이 없다 / lost: 녹음할 자리가 없어졌다 / kept: 녹음은 묶음에 남겼지만 곡에는 넣지 않았다 */
export type FinishResult = { readonly kind: "empty" | "lost" | "kept" } | { readonly kind: "done"; readonly group: RecordTakeGroup; readonly pick: TakePick; readonly chosen: RecordTake; readonly before: Song };

/** 곡과 맞는 녹음 묶음만 (연 파일의 묶음 가운데 화면에 올릴 것) */
export function fittingTakes(groups: readonly RecordTakeGroup[], song: Song): readonly RecordTakeGroup[] {
  const out: RecordTakeGroup[] = [];
  for (const g of groups) if (out.length < GROUPS_MAX && groupState(song, g).kind !== "gone" && !out.some((o) => groupsClash(o, g))) out.push(g);
  return out;
}

/**
 * 녹음 묶음 목록 (곡 밖 상태. 곡마다 따로, .mme와 자동 보존에 함께 적는다). 곡을 바꾸는 길은 host.commit 하나고,
 * 앱은 곡이 바뀔 때마다 afterRun·afterUndo로 알려 준다: 자리가 밀리거나 트랙이 없어진 묶음을 닫고, 그 편집을 실행 취소하면 되살린다
 */
export class RecordTakes {
  groups = $state.raw<readonly RecordTakeGroup[]>([]);
  /** 방금 녹음하거나 고른 묶음 (커서가 그 구간 밖에 있어도 녹음 줄에 보인다. 커서·반복 구간을 옮기면 앱이 지운다) */
  focus = $state.raw<string | undefined>(undefined);
  /** 지금 녹음 중인 구간. moved: 녹음하는 사이 자리를 미는 편집을 했다 */
  private live: { readonly plan: PunchPlan; moved: boolean } | undefined;
  /** 명령을 하면서(다시 하면서) 닫은 묶음 / 실행 취소하면서 닫은 묶음. 반대로 가면 되살린다 */
  private readonly closedByRun = new WeakMap<Command, readonly RecordTakeGroup[]>();
  private readonly closedByUndo = new WeakMap<Command, readonly RecordTakeGroup[]>();
  /** 이 묶음의 고르기(녹음 포함) 명령인지 */
  private readonly picks = new WeakMap<Command, string>();
  /** 녹음이 묶음과 함께 곡을 바꾸는 동안에는 afterRun이 묶음을 건드리지 않는다 (직접 닫고 적는다) */
  private applying = false;

  constructor(private readonly host: TakesHost) {}

  get deps(): TakeDeps {
    return this.host.deps;
  }

  /** 새 곡을 열었다. 곡과 맞지 않는 묶음은 버린다 */
  load(groups: readonly RecordTakeGroup[], song: Song): void {
    this.groups = fittingTakes(groups, song);
    this.focus = undefined;
  }

  clear(): void {
    this.focus = undefined;
    this.live = undefined;
    if (this.groups.length > 0) this.groups = [];
  }

  private readonly states = new WeakMap<RecordTakeGroup, { song: Song; state: GroupState }>();
  state(song: Song, group: RecordTakeGroup): GroupState {
    const hit = this.states.get(group);
    if (hit?.song === song) return hit.state;
    const state = groupState(song, group);
    this.states.set(group, { song, state });
    return state;
  }

  /** 지금 곡에 맞춘 묶음: 실행 취소로 곡이 앞뒤로 가면 고른 표와 격자도 따라간다 */
  current(song: Song, group: RecordTakeGroup): RecordTakeGroup {
    const state = this.state(song, group);
    if (state.kind !== "ok" || (state.pick === group.pick && state.grid === group.options.grid)) return group;
    return { ...group, pick: state.pick, options: { ...group.options, grid: state.grid } };
  }

  private replace(group: RecordTakeGroup): void {
    this.groups = this.groups.map((g) => (g.id === group.id ? group : g));
  }

  // ── 곡이 바뀔 때 ──

  /** 명령을 하거나 다시 한 뒤 */
  afterRun(command: Command, song: Song): void {
    if (this.applying) return;
    this.step(command, song, this.closedByUndo, this.closedByRun, true);
  }

  /** 명령을 실행 취소한 뒤 */
  afterUndo(command: Command, song: Song): void {
    this.step(command, song, this.closedByRun, this.closedByUndo, false);
  }

  private step(command: Command, song: Song, back: WeakMap<Command, readonly RecordTakeGroup[]>, into: WeakMap<Command, readonly RecordTakeGroup[]>, tell: boolean): void {
    if (this.live && movesRange(command, this.live.plan.group)) this.live.moved = true;
    const again = back.get(command) ?? [];
    if (this.groups.length === 0 && again.length === 0) return;
    const mine = this.picks.has(command);
    const closing = this.groups.filter((g) => this.state(song, g).kind === "gone" || (!mine && movesRange(command, g)));
    // 되살릴 묶음이 이긴다: 새 녹음을 실행 취소하면 그 녹음이 닫은 옛 묶음이 돌아오고 새 묶음이 물러난다 (다시 실행하면 반대로)
    const revive = again.filter((g) => this.state(song, g).kind !== "gone");
    const clash = this.groups.filter((g) => !closing.includes(g) && revive.some((x) => x.id === g.id || groupsClash(x, g)));
    const closed = [...closing, ...clash];
    const next = [...this.groups.filter((g) => !closed.includes(g)), ...revive];
    if (closed.length > 0) into.set(command, closed);
    else into.delete(command);
    back.delete(command);
    if (closed.length > 0 || revive.length > 0) this.groups = next;
    if (tell && closing.length > 0) this.host.tell(t("ui.recordTakesClosed", { bars: closing.map((g) => barLabel(song.timeSig, g.range)).join(", ") }));
  }

  // ── 고르기 ──

  private lockedNow(group: RecordTakeGroup): boolean {
    const locked = this.host.locked();
    return [...group.trackIds, ...group.addedTrackIds].some((id) => locked.has(id));
  }

  /**
   * 묶음을 pick대로 곡에 넣는다. fresh: 아직 목록에 없는 새 묶음(녹음 직후). 검사가 거절해도 녹음은 묶음에 남는다.
   * 맨 위 실행 취소 칸이 이 묶음의 고르기면 그 칸을 바꿔 끼운다: 몇 번을 바꿔 골라도 한 번 되돌리면 녹음 전이다
   */
  apply(group: RecordTakeGroup, pick: TakePick, fresh = false): boolean {
    const history = this.host.history();
    if (!history) return false;
    const command = pickCommand(group, pick, this.host.deps);
    this.picks.set(command, group.id);
    const top = history.undoCommand;
    const replace = !fresh && top && this.picks.get(top) === group.id ? top : undefined;
    const was = replace ? this.closedByRun.get(replace) : undefined;
    // 더한 트랙을 알아보는 데는 넣기 바로 앞 곡이 아니라 지금 곡이면 된다: 트랙 id는 지문에만 쓰인다
    const before = history.song;
    this.applying = true;
    let after: Song | undefined;
    try {
      after = this.host.commit(command, replace);
    } finally {
      this.applying = false;
    }
    const next = after ? notePick(group, before, after, pick) : group;
    if (fresh) this.open(next, after ? command : undefined);
    else this.replace(next);
    this.focus = next.id;
    if (after && was) this.closedByRun.set(command, was);
    return !!after;
  }

  /** 새 묶음을 목록에 넣는다. 같은 트랙의 같은 마디를 쓰던 옛 묶음과, 한도를 넘으면 가장 오래 안 쓴 묶음을 닫는다 */
  private open(group: RecordTakeGroup, command: Command | undefined): void {
    const closed = this.groups.filter((g) => groupsClash(g, group));
    const rest = this.groups.filter((g) => !closed.includes(g));
    while (rest.length >= GROUPS_MAX) {
      const oldest = rest.reduce((a, b) => (b.usedAt < a.usedAt ? b : a));
      rest.splice(rest.indexOf(oldest), 1);
      closed.push(oldest);
    }
    if (command && closed.length > 0) this.closedByRun.set(command, closed);
    this.groups = [...rest, group];
  }

  /** 고친 구간이면 묻는다. 그대로 진행해도 되면 true */
  async confirmEdited(group: RecordTakeGroup): Promise<boolean> {
    const history = this.host.history();
    const song = history?.song;
    if (!song) return false;
    if (this.lockedNow(group)) {
      this.host.tell(t("ui.recordTakesLocked"));
      return false;
    }
    if (this.state(song, group).kind === "ok") return true;
    const yes = await ask({ title: t("ui.recordTakesEditedTitle"), body: t("ui.recordTakesEditedBody", { bars: barLabel(song.timeSig, group.range) }), action: t("ui.askChange") });
    return yes === true && this.host.history() === history && history!.song === song;
  }

  private async change(group: RecordTakeGroup, pickOf: (g: RecordTakeGroup) => TakePick, next: RecordTakeGroup = group): Promise<boolean> {
    if (this.host.busy() || !(await this.confirmEdited(group))) return false;
    return this.apply(next, pickOf(next));
  }

  /** 녹음 하나(또는 원래)를 고른다 */
  choose(group: RecordTakeGroup, id: string): Promise<boolean> {
    return this.change(group, (g) => pickWhole(g, id));
  }

  /** 마디 하나만 고른다 */
  chooseBar(group: RecordTakeGroup, bar: number, id: string): Promise<boolean> {
    return this.change(group, (g) => g.pick.map((old, k) => (k === bar ? id : old)));
  }

  /** 격자를 바꿔 받은 건반을 다시 맞춘다 */
  setGrid(group: RecordTakeGroup, grid: number): Promise<boolean> {
    return this.change(group, (g) => g.pick, { ...group, options: { ...group.options, grid } });
  }

  /** 앞(-1)·뒤(+1) 녹음으로. "원래"도 한 자리로 센다 */
  step1(group: RecordTakeGroup, by: 1 | -1): Promise<boolean> {
    const ids = [BASE, ...group.takes.map((x) => x.id)];
    const now = ids.findIndex((id) => (id === BASE ? group.pick.every((p) => p === BASE) : group.pick.includes(id)));
    const next = ids[(Math.max(0, now) + by + ids.length) % ids.length]!;
    return this.choose(group, next);
  }

  /** 녹음 하나를 지운다. 고른 녹음이면 그 마디는 원래로 되돌린다. 알림의 되돌리기로 되살린다 */
  async remove(group: RecordTakeGroup, id: string): Promise<void> {
    const take = group.takes.find((x) => x.id === id);
    if (!take || this.host.busy()) return;
    if (group.pick.includes(id) && !(await this.change(group, (g) => g.pick.map((x) => (x === id ? BASE : x))))) return;
    const now = this.groups.find((g) => g.id === group.id);
    if (!now) return;
    const next = dropTake(now, id);
    if (next.takes.length === 0) this.groups = this.groups.filter((g) => g.id !== group.id);
    else this.replace(next);
    this.offerBack(t("ui.recordTakeDeleted", { n: take.n }), now);
  }

  /** 묶음을 닫는다: 곡은 지금 고른 그대로, 다른 녹음은 지운다 */
  close(group: RecordTakeGroup): void {
    const song = this.host.history()?.song;
    if (!song || this.host.busy()) return;
    this.groups = this.groups.filter((g) => g.id !== group.id);
    this.offerBack(t("ui.recordTakesDone", { bars: barLabel(song.timeSig, group.range) }), group);
  }

  private offerBack(text: string, group: RecordTakeGroup): void {
    const history = this.host.history();
    toast({
      text,
      action: t("ui.undo"),
      run: () => {
        const song = this.host.history()?.song;
        if (!song || this.host.history() !== history || this.state(song, group).kind === "gone") return;
        const rest = this.groups.filter((g) => g.id !== group.id);
        if (!rest.some((g) => groupsClash(g, group))) this.groups = [...rest, group];
      },
    });
  }

  // ── 녹음 ──

  /** 구간을 품은 같은 트랙의 묶음 */
  find(song: Song, target: RecordTarget, range: readonly [Rat, Rat]): RecordTakeGroup | undefined {
    return this.groups.find((g) => {
      const mine = target.trackIds.filter((id) => !g.addedTrackIds.includes(id));
      return g.playerId === target.playerId && covers(g.range, range) && mine.length === g.trackIds.length && mine.every((id) => g.trackIds.includes(id)) && this.state(song, g).kind !== "gone";
    });
  }

  /** 이 트랙·구간을 녹음할 묶음: 있으면 그것, 없으면 새 묶음 (아직 목록에 넣지 않는다) */
  groupFor(song: Song, target: RecordTarget, range: readonly [Rat, Rat], options: TakeGroupOptions): RecordTakeGroup {
    const old = this.find(song, target, range);
    return old ? this.current(song, old) : newGroup(song, target, range, options);
  }

  /** 구간 녹음을 시작했다 */
  begin(plan: PunchPlan): void {
    this.live = { plan, moved: false };
  }

  /** 구간 녹음을 끝냈다: 받은 건반을 녹음으로 나눠 묶음에 더하고, 끝까지 친 마지막 것을 고른다 */
  finish(plan: PunchPlan, take: Pick<TakeCapture, "raw" | "heardTo">): FinishResult {
    const moved = this.live?.plan === plan && this.live.moved;
    this.live = undefined;
    const song = this.host.history()?.song;
    const takes = punchTakes(plan, take);
    if (!song) return { kind: "lost" };
    if (takes.length === 0) return { kind: "empty" };
    const old = this.groups.find((g) => g.id === plan.group.id);
    // 실행 취소·다시 실행으로 곡이 앞뒤로 갔으면 다시 치지 않은 마디와 격자도 지금 곡을 따른다
    let group = old ? this.current(song, old) : plan.group;
    // 고르던 묶음이 녹음하는 사이 닫혔거나, 자리가 밀렸거나, 녹음할 트랙이 없어졌으면 넣을 곳이 없다
    if (moved || (!old && plan.group.takes.length > 0) || groupState(song, group).kind === "gone") return { kind: "lost" };
    const edited = rangePrint(song, group) !== plan.print;
    if (edited && !old) group = rebaseGroup(song, group);
    const next = withTakes(group, takes)!;
    // 녹음하는 사이 구간을 손으로 고쳤거나 트랙을 잠갔으면 덮지 않고 녹음만 남긴다
    if ((edited && old) || this.lockedNow(group)) {
      const kept = trimTakes(next.group, group.pick);
      if (old) this.replace(kept);
      else this.open(kept, undefined);
      this.focus = kept.id;
      return { kind: "kept" };
    }
    if (!this.record(next.group, next.pick)) return { kind: "kept" };
    return { kind: "done", ...next, before: song };
  }

  has(group: RecordTakeGroup): boolean {
    return this.groups.some((g) => g.id === group.id);
  }

  /** 녹음을 더한 묶음을 넣는다 (한도를 넘는 옛 녹음은 뺀다) */
  record(group: RecordTakeGroup, pick: TakePick): boolean {
    return this.apply(trimTakes(group, pick), pick, !this.has(group));
  }
}
