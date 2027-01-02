import { songJoins, add, cmp, positionToSeconds, rat, sub, toFloat, type Command, type GameProfile, type History, type Note, type PlaceLoss, type Rat, type Song, type Track } from "@mmlce/core";
import { setTracksNotes, setTracksNotesAddingTracks } from "@mmlce/mml";
import { t } from "./i18n.svelte";
import { trackSoundingRange } from "./instrumentRange";
import { previousVolume } from "./midiInput";
import { beatClicks, countIn, MidiRecorder, quantizeTake, RecordFlow, sameTake, type Click, type RecordClock, type RecordJob, type TakeCapture, type TakeKey, type TakeNote } from "./midiRecord";
import { moveInTracks } from "./multiTrack";
import type { RecordRun } from "./playback.svelte";
import { PLAY_SPEEDS } from "./playSpeed";
import { planPunch, PunchPreview, type PunchPlan } from "./record/punch";
import { barRange, covers, takeNotes, type RecordTakeGroup } from "./record/takes";
import type { RecordTakes } from "./record/takesState.svelte";
import { assignTake, planChanges, takeGhosts, type RecordGhost, type RecordTarget } from "./recordPlan";
import { loadStored, saveStored } from "./persist";
import { beatsLeft, percussionTrack, shapeTaps, tapDrift, TapIntake, tapPitch, TAP_LENGTHS, tapsFrom, tapStart, touchedAt, type TapLength } from "./tapEntry";

/**
 * 두드려 넣기 (실험실 tapEntry)의 상태와 순서. 셈은 tapEntry.ts, 녹음·격자 맞추기·넣기는 MIDI 건반 녹음의 것이다.
 * 건반 녹음과 녹음기를 따로 두어, 건반 녹음의 설정과 동작은 그대로다. App.svelte에는 연결만 있다
 */

/** 이미 음이 있는 자리: 빈 자리에만 넣기 / 두드린 마디를 비우고 넣기 */
export type TapExisting = "skip" | "replace";

export const TAP_GRIDS = [8, 12, 16, 24, 32] as const;

const KEY = "mmlce.tapEntry";
/** 두드림에는 세기가 없다 (볼륨은 앞 음을 따른다) */
const STRENGTH = 100;
const TICK_MS = 50;

export interface TapPrefs {
  grid: number;
  length: TapLength;
  /** 타악기 트랙의 음 길이 (처음 값이 달라 따로 기억한다) */
  drumLength: TapLength;
  speed: number;
  metronome: boolean;
  existing: TapExisting;
  /** 두드릴 때 넣을 높이의 소리를 낸다 */
  sound: boolean;
  /** 마우스를 쓰는 기기에서도 두드림 판을 보인다 */
  pad: boolean;
  /** 반복 구간을 되풀이하며 녹음한다 */
  loop: boolean;
}

export function readTapPrefs(raw: string | null | undefined): TapPrefs {
  let v: Partial<Record<keyof TapPrefs, unknown>> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") v = parsed;
  } catch {
    // 깨진 값은 기본값으로
  }
  const length = (x: unknown, other: TapLength) => (TAP_LENGTHS.includes(x as TapLength) ? (x as TapLength) : other);
  return {
    grid: (TAP_GRIDS as readonly unknown[]).includes(v.grid) ? (v.grid as number) : 16,
    length: length(v.length, "next"),
    drumLength: length(v.drumLength, "cell"),
    speed: (PLAY_SPEEDS as readonly unknown[]).includes(v.speed) ? (v.speed as number) : 1,
    metronome: v.metronome !== false,
    existing: v.existing === "replace" ? "replace" : "skip",
    sound: v.sound !== false,
    pad: v.pad === true,
    loop: v.loop === true,
  };
}

/** 두드린 음의 미리 보기. miss: 있던 음과 겹쳐 넣지 못한 두드림 (×로 그린다) */
export type TapGhost = RecordGhost & { readonly trackId: string; readonly miss?: boolean };

export interface TapHost {
  history(): History | undefined;
  commit(command: Command): Song | undefined;
  /** 실행 취소 한 번 */
  undo(): void;
  profile(): GameProfile;
  clock: RecordClock;
  /** 예비박(또는 앞 마디)을 두고 재생한다. 시작했으면 그 재생 번호 */
  play(song: Song, from: Rat, rate: number, run: RecordRun | true): Promise<number | undefined>;
  stop(): void;
  trackId(): string | undefined;
  locked(): ReadonlySet<string>;
  cursor(): Rat | undefined;
  /** 반복 구간 (없으면 undefined) */
  loop(): readonly [Rat, Rat] | undefined;
  /** 영상 속도 재기처럼 편집을 막는 중인지 */
  blocked(): boolean;
  colors(): ReadonlyMap<string, string>;
  sound(pitch: number, on: boolean): void;
  /** 두드린 음이 들어갈 자리와 높이를 화면에 보이게 한다 */
  reveal(at: Rat, pitch: number): void;
  /** 지금 보기에서 이 음들을 선택한다 */
  pick(ids: readonly string[]): void;
  trimmed(loss: PlaceLoss): void;
  notice(text: string): void;
  /** 트랙 글자 수 (아직 세지 않았으면 undefined) */
  chars(trackId: string): number | undefined;
  takes: RecordTakes;
}

type TapGoal = { readonly target: RecordTarget; readonly pitch: number; readonly length: TapLength } | { readonly plan: PunchPlan; readonly pitch: number; readonly length: TapLength };

/** 넣은 뒤 줄에 보일 것 */
export interface TapResult {
  readonly trackId: string;
  readonly count: number;
  /** 같은 칸에 겹쳐 하나가 된 두드림 */
  readonly merged: number;
  /** 있던 음과 겹쳐 넣지 않은 두드림 */
  readonly dropped: number;
  readonly ids: readonly string[];
  /** 넣은 높이 (아직 이 높이인 음이 높이를 채우지 않은 음이다) */
  readonly pitch: number;
  readonly percussion: boolean;
  readonly grid: number;
  /** 넣기 전 글자 수 */
  readonly before: number | undefined;
  /** 모두 한쪽으로 밀렸으면 그만큼(칸, 늦으면 +) */
  readonly drift: number | undefined;
  readonly from: Rat;
  /** 구간 녹음이면 그 묶음 (다시 녹음하면 녹음이 하나 더 쌓인다) */
  readonly group: string | undefined;
  readonly misses: readonly TapGhost[];
}

const ghostOf = (g: RecordGhost, trackId: string): TapGhost => ({ ...g, trackId, ...(g.kind === "dropped" ? { miss: true } : {}) });

const NO_IDS: ReadonlySet<string> = new Set();

export class TapEntry {
  open = $state(false);
  prefs = $state<TapPrefs>(loadStored(KEY, readTapPrefs));
  /** 녹음 중이면 그 재생 번호. 준비하는 동안은 preparing */
  run = $state<number | undefined>(undefined);
  preparing = $state(false);
  /** 지금까지 받은 두드림 수, 예비박에서 남은 박, 반복 녹음의 바퀴(1부터) */
  count = $state(0);
  beats = $state(0);
  lap = $state<number | undefined>(undefined);
  /** 녹음 중인 구간 (구간 녹음) */
  punchRange = $state.raw<readonly [Rat, Rat] | undefined>(undefined);
  live = $state.raw<readonly TapGhost[]>([]);
  result = $state.raw<TapResult | undefined>(undefined);
  /** 결과 대신 보일 한 줄 (넣은 것이 없음, 넣지 못함) */
  note = $state("");
  /** 직접 정한 높이 (그 트랙에서만) */
  private chosen = $state.raw<{ readonly trackId: string; readonly pitch: number } | undefined>(undefined);
  /** 같은 높이로 두고 넘어간 음 (높이를 채운 것으로 본다) */
  private kept = $state.raw<ReadonlySet<string>>(NO_IDS);
  /** 이번에 넣은 것과 그 뒤 한 칸 옮기기. 맨 위 실행 취소가 이 가운데 있어야 다시 녹음할 수 있다 */
  private mine: Command[] = [];

  private readonly recorder: MidiRecorder;
  private readonly flow: RecordFlow<History, TapGoal>;
  private readonly intake: TapIntake;
  private goal: TapGoal | undefined;
  private preview: PunchPreview | undefined;
  private job: { song: Song; from: Rat; rate: number; run: RecordRun | true } | undefined;
  private clicks: readonly Click[] = [];
  private gate = -Infinity;
  private timer: ReturnType<typeof setInterval> | undefined;
  private sounding: number | undefined;
  private before: number | undefined;
  private last: { song: Song; notes: TakeNote[] } | undefined;
  /** 구간 녹음에서 마지막으로 그린 미리 보기 (같은 목록이면 다시 만들지 않는다) */
  private shown: readonly RecordGhost[] | undefined;

  constructor(private readonly host: TapHost) {
    this.recorder = new MidiRecorder(host.clock);
    this.recorder.onstatus = (status) => (this.run = status?.run);
    this.recorder.onlive = () => this.draw();
    this.recorder.onuntil = () => host.stop();
    this.intake = new TapIntake({
      on: (at) => {
        // 예비박에 맞춰 미리 두드린 것은 넣지 않는다 (앞서 누르던 음은 여기서 끝난다)
        if (at >= this.gate) this.recorder.keyOn(this.goal?.pitch ?? 0, STRENGTH, at);
      },
      off: (at) => this.recorder.keyOff(this.goal?.pitch ?? 0, at),
    });
    this.flow = new RecordFlow<History, TapGoal>(this.recorder, {
      owner: () => host.history(),
      open: () => this.open,
      play: async () => (this.job ? host.play(this.job.song, this.job.from, this.job.rate, this.job.run) : undefined),
      stop: () => host.stop(),
      capture: (on) => {
        this.intake.reset();
        if (!on) this.quiet();
      },
      apply: (take, job) => this.apply(take, job),
      lost: () => {
        this.clear();
        this.note = t("ui.midiRecordLost");
      },
    });
  }

  // ── 줄 ──

  set(change: Partial<TapPrefs>): void {
    Object.assign(this.prefs, change);
    saveStored(KEY, JSON.stringify(this.prefs));
  }

  show(): void {
    this.open = true;
    this.note = "";
  }

  close(): void {
    this.end();
    this.open = false;
    this.result = undefined;
    this.note = "";
    this.chosen = undefined;
  }

  /** 앞 곡의 결과를 버린다 (다른 곡을 열 때) */
  clearResult(): void {
    this.result = undefined;
    this.note = "";
    this.chosen = undefined;
    this.mine = [];
  }

  /** 준비 중이거나 녹음 중 (화면이 따라 바뀌는 값) */
  get active(): boolean {
    return this.preparing || this.run !== undefined;
  }

  get busy(): boolean {
    return this.flow.busy;
  }

  private song(): Song | undefined {
    return this.host.history()?.song;
  }

  private track(song: Song | undefined): Track | undefined {
    const id = this.host.trackId();
    return song?.tracks.find((x) => x.id === id);
  }

  /** 이 트랙에서 쓰는 음 길이 (타악기는 따로 기억한다) */
  lengthOf(song: Song | undefined): TapLength {
    const track = this.track(song);
    return song && track && percussionTrack(song, track) ? this.prefs.drumLength : this.prefs.length;
  }

  setLength(song: Song | undefined, length: TapLength): void {
    const track = this.track(song);
    this.set(song && track && percussionTrack(song, track) ? { drumLength: length } : { length });
  }

  /** 녹음할 구간: 반복 구간을 마디까지 넓힌 것 */
  rangeOf(song: Song | undefined): readonly [Rat, Rat] | undefined {
    const loop = this.host.loop();
    return song && loop ? barRange(song.timeSig, loop) : undefined;
  }

  /** 넣을 높이: 직접 정한 것, 없으면 시작 자리 바로 앞 음 등 (tapPitch) */
  pitchOf(song: Song | undefined): number | undefined {
    const track = this.track(song);
    if (!song || !track) return undefined;
    if (this.chosen?.trackId === track.id) return this.chosen.pitch;
    return tapPitch(song, track, this.rangeOf(song)?.[0] ?? tapStart(song, this.host.cursor()), this.host.profile());
  }

  /** 넣을 높이를 직접 정한다 (줄의 버튼, 피아노롤 왼쪽 건반). 그 악기가 내는 높이 안에서 */
  choosePitch(pitch: number): void {
    const song = this.song();
    const track = this.track(song);
    if (!song || !track || this.busy) return;
    const range = trackSoundingRange(this.host.profile(), song, track);
    this.chosen = { trackId: track.id, pitch: Math.min(range.high, Math.max(range.low, pitch)) };
  }

  /** 시작할 수 없는 까닭 (시작할 수 있으면 undefined) */
  refusal(song: Song | undefined): string | undefined {
    const track = this.track(song);
    if (!track) return t("ui.tapEntryNoTrack");
    if (this.host.locked().has(track.id)) return t("ui.tapEntryLocked");
    return undefined;
  }

  // ── 녹음 ──

  toggle(): void {
    if (this.busy) this.end();
    else void this.start();
  }

  /** at: 다시 녹음할 자리 (없으면 편집 커서가 든 마디). again: 이 묶음에 녹음을 하나 더 */
  async start(at?: Rat, again?: RecordTakeGroup): Promise<void> {
    const owner = this.host.history();
    const s = owner?.song;
    const refusal = this.refusal(s);
    if (!owner || !s || this.busy || this.host.blocked()) return;
    if (refusal) return this.host.notice(refusal);
    const track = this.track(s)!;
    const pitch = this.pitchOf(s)!;
    const length = this.lengthOf(s);
    const range = again?.range ?? (at ? undefined : this.rangeOf(s));
    this.note = "";
    this.before = this.host.chars(track.id);
    const target: RecordTarget = { playerId: track.playerId, trackIds: [track.id], room: 0, spill: false, inScore: 0, limit: 1, canAdd: false, auto: false, groupTrackIds: [track.id] };
    if (range) {
      const loop = this.rangeOf(s);
      const { takes } = this.host;
      const group = again ? takes.current(s, again) : takes.groupFor(s, target, range, { grid: this.prefs.grid, mode: this.prefs.existing === "replace" ? "replace" : "overdub", pedal: "trim", velocity: false });
      const bars = again && loop && covers(group.range, loop) ? loop : range;
      if (!(await takes.confirmEdited(group)) || this.host.history() !== owner || this.busy || !this.open) return;
      const grid = rat(1, group.options.grid);
      const base = planPunch(s, group, bars, takes.deps, { repeat: this.prefs.loop && !!loop && covers(bars, loop), mute: true, rate: this.prefs.speed });
      // 들려줄 곡에는 다시 칠 마디가 녹음 전으로 돌아가 있어, 그 음이 "있던 음"이다
      const around = group.options.mode === "overdub" ? base.song.tracks.find((x) => x.id === track.id)?.notes : undefined;
      const plan: PunchPlan = { ...base, shape: (keys) => shapeTaps(keys, { length, grid, from: bars[0], timeSig: s.timeSig, around }) };
      this.punchRange = bars;
      this.preview = new PunchPreview(plan, takes.deps);
      takes.begin(plan);
      const lead = plan.run.countIn ? countIn(plan.song, bars[0]).clicks : beatClicks(plan.song, toFloat(plan.run.from), toFloat(bars[0]));
      await this.launch({ plan, pitch, length }, plan.song, plan.run.from, plan.run, lead, tapsFrom(s, bars[0], grid));
      return;
    }
    const from = at ?? tapStart(s, this.host.cursor());
    await this.launch({ target, pitch, length }, s, from, true, countIn(s, from).clicks, tapsFrom(s, from, rat(1, this.prefs.grid)));
  }

  private async launch(goal: TapGoal, song: Song, from: Rat, run: RecordRun | true, clicks: readonly Click[], gate: number): Promise<void> {
    this.result = undefined;
    this.goal = goal;
    this.job = { song, from, rate: this.prefs.speed, run };
    this.clicks = clicks;
    this.gate = gate;
    this.count = 0;
    this.beats = Math.max(1, clicks.length);
    this.lap = "plan" in goal && goal.plan.span.loop ? 1 : undefined;
    this.preparing = true;
    const started = await this.flow.start(goal, song, from, this.prefs.metronome ? true : "count", "plan" in goal ? goal.plan.span : undefined);
    if (this.goal !== goal) return;
    this.preparing = false;
    if (!started) return this.clear();
    this.host.reveal("plan" in goal ? goal.plan.range[0] : from, goal.pitch);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  private tick(): void {
    const heard = this.host.clock.heardSeconds();
    if (heard === undefined || this.run === undefined) return;
    const left = beatsLeft(this.clicks, heard, this.gate);
    if (left !== this.beats) this.beats = left;
  }

  /** 지금 끝낸다: 준비 중이면 취소, 녹음 중이면 시작한 곡에 넣는다 */
  end(): void {
    this.flow.end();
    if (this.preparing) this.clear();
  }

  /** 재생이 멈췄거나 다른 재생으로 바뀌었으면 녹음을 넣는다 */
  watch(playing: boolean, runs: number): void {
    if (this.run !== undefined && (!playing || runs !== this.run)) this.flow.finish();
  }

  /** 재생이 멈추는 바로 그때 들리던 곡 시각 */
  cut(heard: number): void {
    this.recorder.cut(heard);
  }

  private clear(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.quiet();
    this.goal = undefined;
    this.preview = undefined;
    this.punchRange = undefined;
    this.preparing = false;
    this.live = [];
    this.last = undefined;
    this.shown = undefined;
    this.beats = 0;
    this.lap = undefined;
  }

  // ── 두드림 ──

  /** 두드림을 받는 중인지 (예비박 포함) */
  get taking(): boolean {
    return this.run !== undefined;
  }

  /** source: 키나 손가락 하나. time: 이벤트에 적힌 닿은 시각(ms) */
  down(source: string, time: number): void {
    const at = this.touched(time);
    if (at === undefined || !this.intake.down(source, at)) return;
    if (this.prefs.sound && this.goal) {
      this.quiet();
      this.sounding = this.goal.pitch;
      this.host.sound(this.sounding, true);
    }
    this.sync();
  }

  up(source: string, time: number): void {
    const at = this.touched(time);
    if (at === undefined) return;
    if (this.intake.up(source, at)) this.quiet();
    this.sync();
  }

  private touched(time: number): number | undefined {
    const heard = this.taking ? this.host.clock.heardSeconds() : undefined;
    return heard === undefined ? undefined : touchedAt(heard, time, performance.now(), this.job?.rate ?? 1);
  }

  private quiet(): void {
    if (this.sounding !== undefined) this.host.sound(this.sounding, false);
    this.sounding = undefined;
  }

  // ── 미리 보기와 넣기 (같은 셈) ──

  /** 두드린 것을 넣을 모양으로: 길이 → 격자 맞추기 → 트랙에 놓기. 트랙이 없어졌거나 잠겼으면 undefined */
  private assign(song: Song, goal: TapGoal & { target: RecordTarget }, take: { readonly from: Rat; readonly keys: readonly TakeKey[] }) {
    const id = goal.target.trackIds[0]!;
    const track = song.tracks.find((x) => x.id === id && x.playerId === goal.target.playerId);
    if (!track || this.host.locked().has(id)) return undefined;
    const grid = rat(1, this.prefs.grid);
    const skip = this.prefs.existing === "skip";
    const keys = shapeTaps(take.keys, { length: goal.length, grid, from: take.from, timeSig: song.timeSig, around: skip ? track.notes : undefined });
    const notes = quantizeTake(keys, grid, take.from);
    return { track, notes, assign: () => assignTake(song, goal.target, notes, grid, skip ? "overdub" : "replace", (own, where) => previousVolume(own, where)) };
  }

  private sync(): void {
    const n = this.preview ? undefined : this.recorder.live()?.keys.length;
    if (n !== undefined && n !== this.count) this.count = n;
  }

  private draw(): void {
    const goal = this.goal;
    const song = this.song();
    const live = this.recorder.live();
    if (!goal || !song || !live) return;
    if ("plan" in goal) {
      const now = this.preview!.update(song, live, this.host.colors());
      const id = goal.plan.group.trackIds[0]!;
      if (this.shown !== now.ghosts) {
        this.shown = now.ghosts;
        this.live = now.ghosts.map((g) => ghostOf(g, id));
      }
      this.count = now.count;
      if (goal.plan.span.loop) this.lap = now.lap + 1;
      return;
    }
    this.sync();
    const now = this.assign(song, goal, live);
    if (!now) {
      this.live = [];
      return;
    }
    // 누르고 있으면 0.1초마다 오지만, 격자 칸이 그대로면 다시 놓지 않는다
    if (this.last?.song === song && sameTake(this.last.notes, now.notes)) return;
    this.last = { song, notes: now.notes };
    this.live = this.ghosts(now.assign(), now.track.id);
  }

  private ghosts(assign: ReturnType<typeof assignTake>, trackId: string): TapGhost[] {
    return takeGhosts(assign, this.host.colors()).map((g) => ghostOf(g, trackId));
  }

  private apply(take: TakeCapture, { target: goal }: RecordJob<History, TapGoal>): void {
    this.clear();
    const s = this.song();
    if (!s) return;
    if (take.keys.length === 0) {
      this.note = t("ui.tapEntryEmpty");
      return;
    }
    if ("plan" in goal) return this.applyPunch(goal.plan, goal.pitch, take);
    const now = this.assign(s, goal, take);
    if (!now) {
      this.note = t("ui.midiRecordLost");
      return;
    }
    const assign = now.assign();
    const { changes } = planChanges(assign, songJoins(s));
    const added = assign.lanes[0]?.added ?? [];
    let after: Song | undefined = s;
    this.mine = [];
    if (changes.length > 0) {
      const command = setTracksNotesAddingTracks(goal.target.playerId, changes, [], (n) => t("ui.newTrackName", { n }), t("ui.tapEntry"), now.track.instrument);
      after = this.host.commit(command);
      if (!after) return;
      this.mine = [command];
    }
    this.done(after, now.track.id, goal.pitch, added.map((n) => n.id), {
      merged: take.keys.length - now.notes.length,
      dropped: assign.dropped.length,
      grid: this.prefs.grid,
      drift: tapDrift(take.keys, rat(1, this.prefs.grid), take.from),
      from: take.from,
      group: undefined,
      misses: this.ghosts(assign, now.track.id).filter((g) => g.kind === "dropped"),
    });
  }

  /** 구간 녹음: 바퀴마다 녹음 하나로 묶음에 남기고, 끝까지 두드린 마지막 것을 넣는다 (건반 녹음과 같다) */
  private applyPunch(plan: PunchPlan, pitch: number, take: TakeCapture): void {
    const done = this.host.takes.finish(plan, take);
    this.mine = [];
    if (done.kind !== "done") {
      this.note = t(done.kind === "empty" ? "ui.tapEntryEmpty" : done.kind === "kept" ? "ui.recordTakesKept" : "ui.midiRecordLost");
      return;
    }
    const id = done.group.trackIds[0]!;
    const after = this.song()!;
    const old = new Set(done.before.tracks.find((x) => x.id === id)?.notes.map((n) => n.id));
    const ids = (after.tracks.find((x) => x.id === id)?.notes ?? []).filter((n) => !old.has(n.id) && n.pitch === pitch && cmp(n.start, plan.range[0]) >= 0 && cmp(n.start, plan.range[1]) < 0).map((n) => n.id);
    const notes = takeNotes(done.group.options, done.chosen);
    this.done(after, id, pitch, ids, {
      merged: done.chosen.keys.length - notes.length,
      dropped: Math.max(0, notes.length - ids.length),
      grid: done.group.options.grid,
      drift: tapDrift(done.chosen.keys, rat(1, done.group.options.grid), plan.range[0]),
      from: plan.range[0],
      group: done.group.id,
      misses: [],
    });
  }

  private done(after: Song, trackId: string, pitch: number, ids: readonly string[], rest: Pick<TapResult, "merged" | "dropped" | "grid" | "drift" | "from" | "group" | "misses">): void {
    const track = after.tracks.find((x) => x.id === trackId);
    const there = new Set(track?.notes.map((n) => n.id));
    const kept = ids.filter((id) => there.has(id));
    this.kept = NO_IDS;
    this.result = { trackId, pitch, ids: kept, count: kept.length, percussion: !!track && percussionTrack(after, track), before: this.before, ...rest };
    if (kept.length > 0) this.host.pick(kept);
  }

  // ── 넣은 뒤 ──

  /** 넣은 음 가운데 지금 곡에 있는 것 (실행 취소하면 비고, 다시 실행하면 돌아온다) */
  alive(song: Song | undefined): readonly Note[] {
    const r = this.result;
    if (!r || !song) return [];
    const mine = new Set(r.ids);
    return song.tracks.find((x) => x.id === r.trackId)?.notes.filter((n) => mine.has(n.id)) ?? [];
  }

  /** 높이를 아직 채우지 않은 음 (줄이 열려 있는 동안만). 넣은 높이 그대로이고, 같은 높이로 두고 넘어가지 않은 것 */
  unfilled(song: Song | undefined): ReadonlySet<string> {
    const r = this.result;
    if (!r || r.percussion || !this.open) return NO_IDS;
    return new Set(this.alive(song).filter((n) => n.pitch === r.pitch && !this.kept.has(n.id)).map((n) => n.id));
  }

  /** 높이만 다시 넣기에서 이 음들의 높이를 정했다 (넣은 높이와 같아도 채운 것이다) */
  filled(ids: readonly string[]): void {
    if (!this.result) return;
    this.kept = new Set([...this.kept, ...ids]);
  }

  /** 넣은 음 전체를 격자 한 칸 앞(-1)·뒤(+1)로 */
  shift(dir: 1 | -1): void {
    const s = this.song();
    const r = this.result;
    const notes = this.alive(s);
    if (!s || !r || this.busy || notes.length === 0 || !this.canShift(s, dir)) return;
    const step = rat(1, r.grid);
    const moved = new Map(notes.map((n) => [n.id, { ...n, start: dir > 0 ? add(n.start, step) : sub(n.start, step) }]));
    const done = moveInTracks(s.tracks, moved, songJoins(s));
    const command = setTracksNotes(done.changes, t("ui.tapEntryShift"));
    if (!this.host.commit(command)) return;
    this.mine.push(command);
    if (done.loss.cut.size + done.loss.removed.size > 0) this.host.trimmed(done.loss);
    this.host.pick(notes.map((n) => n.id));
  }

  canShift(song: Song | undefined, dir: 1 | -1): boolean {
    const notes = this.alive(song);
    const r = this.result;
    if (!r || notes.length === 0 || this.host.locked().has(r.trackId)) return false;
    return dir > 0 || notes.every((n) => cmp(n.start, rat(1, r.grid)) >= 0);
  }

  /** 다시 녹음할 수 있는지: 구간 녹음이면 늘, 아니면 방금 넣은 것이 맨 위 실행 취소일 때 (그 뒤 고친 것을 함께 되돌리지 않게) */
  canAgain(song: Song | undefined): boolean {
    const r = this.result;
    if (!r || !song) return false;
    if (r.group) return this.host.takes.groups.some((g) => g.id === r.group);
    const top = this.host.history()?.undoCommand;
    return this.mine.length === 0 || (!!top && this.mine.includes(top));
  }

  /** 방금 넣은 것을 되돌리고 같은 자리에서 다시 녹음한다. 구간 녹음이면 되돌리지 않고 녹음을 하나 더 쌓는다 */
  again(): void {
    const r = this.result;
    if (!r || this.busy || !this.canAgain(this.song())) return;
    if (r.group) return void this.start(undefined, this.host.takes.groups.find((g) => g.id === r.group));
    for (let top = this.host.history()?.undoCommand; top && this.mine.includes(top); top = this.host.history()?.undoCommand) {
      this.mine = this.mine.filter((c) => c !== top);
      this.host.undo();
    }
    void this.start(r.from);
  }
}
