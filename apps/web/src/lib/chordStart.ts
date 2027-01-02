import {
  accompRecordCells,
  accompTracks,
  add,
  barAt,
  barBounds,
  chordName,
  cmp,
  DEFAULT_BPM,
  defaultAccompVolume,
  eq,
  fifthsOf,
  flatKey,
  meterAt,
  meterGrid,
  mul,
  rat,
  ratKey,
  RHYTHMS,
  rhythmMeter,
  rhythmOf,
  SEED_DENSITIES,
  SEED_SCORE,
  seedCandidates,
  shiftOf,
  soundingRangeOf,
  startCells,
  startJazz,
  SWING_RATIOS,
  trackInstrument,
  ZERO,
  type AccompCellInput,
  type AccompChord,
  type AccompPattern,
  type AccompPlan,
  type CellChoice,
  type CellSuggestion,
  type GameProfile,
  type MadeRecord,
  type Note,
  type Rat,
  type RhythmRow,
  type SeedCandidate,
  type SeedDensity,
  type Song,
  type StartCell,
  type StartPick,
  type StartState,
  type SwingRatio,
} from "@mmlce/core";
import { addAccompTracks, setKeyAt, setMeter, setTempoAt, setTrackRole, setTracksNotes, type AccompTrackSpec, type MadeStep } from "@mmlce/mml";
import { accompPlan, accompSetting, accompSuggestion } from "./accompPlan";
import { accompMadeOptions, parseAccompChoice, withChanges, writePins, type AccompChoice, type AccompMade, type AccompStart } from "./accompOptions";

/**
 * 화음으로 시작 창(ChordStartDialog)의 셈: 누른 화음과 설정에서 곡에 넣을 명령까지, 만든 기록에서 창의 상태까지.
 * 반주는 화음 반주 넣기와 같은 셈(accompPlan.ts)을 쓰고, 화면과 곡은 건드리지 않는다
 */

/** 창에서 고른 것 */
export interface StartChoice {
  readonly state: StartState;
  readonly meter: readonly [number, number];
  readonly tempo: number;
  readonly rhythm: AccompPattern;
  readonly density: SeedDensity;
  /** 멜로디에 셋잇단 넣기. 직접 고르지 않았으면 없음: 리듬의 처음 값을 쓴다 (tripletOf) */
  readonly triplet?: boolean | undefined;
  /** 멜로디 후보 번호 (1부터). 없으면 멜로디 없이 */
  readonly number: number | undefined;
}

/** 멜로디 후보의 만든 기록(tool "seed")의 options */
export interface SeedMade {
  readonly density: SeedDensity;
  readonly number: number;
  readonly variant: number;
  readonly swing?: SwingRatio | undefined;
  readonly triplet?: true | undefined;
}
export function parseSeedMade(raw: unknown): SeedMade | undefined {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const density = SEED_DENSITIES.find((d) => d === o["density"]);
  const whole = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
  const swing = SWING_RATIOS.find((r) => r === o["swing"]);
  return density && whole(o["number"]) && o["number"] > 0 && whole(o["variant"]) ? { density, number: o["number"], variant: o["variant"], ...(swing ? { swing } : {}), ...(o["triplet"] === true ? { triplet: true } : {}) } : undefined;
}

/** 넣을 곡과 자리 */
export interface StartPlace {
  /** 넣기 전 곡 (다시 고치기면 옛 반주를 되돌린 곡) */
  readonly song: Song;
  readonly profile: GameProfile;
  /** 멜로디 트랙 */
  readonly trackId: string;
  /** 첫 칸의 자리 (새 곡이면 0) */
  readonly origin: Rat;
  /** 새 곡이면 템포, 조표, 박자도 곡에 넣는다 */
  readonly fresh: boolean;
  readonly room: (song: Song, trackId: string) => number;
  readonly canWrite: (dur: Rat) => boolean;
  /** 다시 고치는 반주의 기록 */
  readonly old?: AccompMade | undefined;
}
/** 화면에 쓰는 이름 */
export interface StartNames {
  readonly label: string;
  readonly bass: string;
  readonly fold: string;
  readonly harmony: (n: number) => string;
  readonly instrument: (canonical: string) => string;
}

const FOUR = [4, 4] as const;
export const MELODY_METER = FOUR;
/** 멜로디 후보를 만드는 박자인지 (4/4만) */
export const seedMeter = (meter: readonly [number, number]): boolean => meter[0] === FOUR[0] && meter[1] === FOUR[1];
/** 고를 수 있는 박자: 리듬 표에 있는 박자 */
export const START_METERS: readonly (readonly [number, number])[] = [FOUR, [3, 4], [2, 4], [2, 2], [6, 8], [9, 8], [12, 8]];
/** 화음 음 수 (혼자 연주: 멜로디 1트랙과 반주 2트랙) */
const COUNT = 2;
/** 이 박자에서 쓸 수 있는 리듬 */
export const startRhythms = (meter: readonly [number, number]): RhythmRow[] => RHYTHMS.filter((r) => rhythmMeter(r, { beats: meter[0], unit: meter[1] }) && accompTracks(r.id, COUNT) <= COUNT);
/** 박자를 바꿔 지금 리듬을 쓸 수 없으면 대신할 리듬 */
export function rhythmFor(meter: readonly [number, number], now: AccompPattern): AccompPattern {
  const list = startRhythms(meter);
  return (list.find((r) => r.id === now) ?? list.find((r) => r.id === "bassChord") ?? list[0]!).id;
}

export const FIRST_STATE: StartState = { key: { tonic: 0, mode: "major" }, bars: 8, endTonic: true, presses: [], picks: new Map() };

const DEFAULT_CHOICE = parseAccompChoice(undefined);
/** 화음 반주 넣기의 설정으로. 다시 고치기면 스윙 비율처럼 이 창에 없는 것은 기록의 값을 이어 쓴다 */
function accompChoice(choice: StartChoice, place: StartPlace): AccompChoice {
  const jazz = startJazz(choice.state);
  const { vol } = defaultAccompVolume([{ vol: SEED_SCORE.vol } as Note], place.profile);
  return {
    ...DEFAULT_CHOICE,
    vol,
    ...(place.old?.choice ?? {}),
    scope: "song",
    key: choice.state.key,
    source: "melody",
    span: "bar",
    width: jazz ? "jazz" : "full",
    tension: jazz ? "auto" : "none",
    avoid: true,
    rhythm: choice.rhythm,
    count: COUNT,
  };
}

const EIGHTH = rat(1, 8);
/** 멜로디의 박 사이 8분음표를 반주와 같은 자리로 늦추는 비율: 셋잇단 리듬은 2:1, 8분 스윙 리듬은 고른 비율. 16분 스윙에서는 8분음표가 제자리라 늦추지 않는다 */
const swingOf = (choice: StartChoice, place: StartPlace): SwingRatio | undefined => {
  const row = rhythmOf(choice.rhythm);
  if (row.triple) return "2:1";
  return row.swing && "grid" in row && eq(row.grid, EIGHTH) ? (place.old?.choice.swing ?? DEFAULT_CHOICE.swing) : undefined;
};
/** 셋잇단 넣기를 고를 수 있는 리듬인지: 멜로디의 8분음표를 늦추는 리듬 */
export const tripletShown = (choice: StartChoice, place: StartPlace): boolean => swingOf(choice, place) !== undefined;
/** 멜로디에 셋잇단을 넣는지. 고르지 않았으면 셋잇단 리듬에서만 넣는다 */
export const tripletOf = (choice: StartChoice, place: StartPlace): boolean => tripletShown(choice, place) && (choice.triplet ?? !!rhythmOf(choice.rhythm).triple);

/** 멜로디 후보 1번부터 count번까지. 4/4가 아니면 없다. 음은 넣을 자리로 옮겨 돌려준다 */
export function startSeeds(choice: StartChoice, place: StartPlace, count: number): SeedCandidate[] {
  if (!seedMeter(choice.meter)) return [];
  const track = place.song.tracks.find((t) => t.id === place.trackId);
  const list = seedCandidates(
    {
      bars: startCells(choice.state),
      key: choice.state.key,
      density: choice.density,
      swing: swingOf(choice, place),
      triplet: tripletOf(choice, place),
      range: soundingRangeOf(place.profile, track ? trackInstrument(place.song, track).canonical : "piano"),
      volume: place.profile.volume,
      canWrite: place.canWrite,
    },
    count,
  );
  return place.origin.n === 0 ? list : list.map((c) => ({ ...c, notes: c.notes.map((n) => ({ ...n, start: add(n.start, place.origin) })) }));
}

/** 곡에 있는 음과 겹치지 않는 음 id */
function noteIds(song: Song, head: string): () => string {
  const used = new Set(song.tracks.flatMap((t) => t.notes.map((n) => n.id)));
  let k = 0;
  return () => {
    let id: string;
    do id = `${head}${++k}`;
    while (used.has(id));
    return id;
  };
}

export interface StartResult {
  readonly plan: AccompPlan;
  /** 칸 (마디를 반으로 나눴으면 두 칸) */
  readonly cells: readonly CellSuggestion[];
  readonly range: readonly [Rat, Rat];
  /** 새 반주 트랙 */
  readonly specs: readonly AccompTrackSpec[];
  /** 넣은 뒤 곡 (들어 보기와 글자 수) */
  readonly preview: Song;
  /** 넣는 단계들. 반주를 만들 수 없으면 없음 */
  readonly steps: readonly MadeStep[] | undefined;
  /** 칸 하나를 그 화음으로 정했을 때의 계획 */
  readonly planWith: (index: number, chord: AccompChord) => AccompPlan;
}

/**
 * 창의 상태에서 곡에 넣을 단계까지. seed는 고른 멜로디 후보, "keep"이면 멜로디 트랙을 그대로 두고 그 멜로디 아래에 반주만 만든다.
 * seedId는 그대로 둔 멜로디의 기록
 */
export function startResult(choice: StartChoice, place: StartPlace, seed: SeedCandidate | "keep" | undefined, names: StartNames, seedId?: string): StartResult {
  const { state } = choice;
  const steps: MadeStep[] = [];
  let song = place.song;
  const push = (step: MadeStep) => {
    steps.push(step);
    song = step.command.apply(song);
  };
  if (place.fresh) {
    push({ command: setMeter(ZERO, choice.meter[0], choice.meter[1], names.label) });
    push({ command: setKeyAt(ZERO, fifthsOf(state.key.tonic, state.key.mode), names.label) });
    push({ command: setTempoAt(ZERO, choice.tempo, names.label) });
    push({ command: setTrackRole(place.trackId, "melody", names.label) });
  }
  let seedStep = -1;
  if (seed !== "keep") {
    const now = song.tracks.find((t) => t.id === place.trackId)?.notes ?? [];
    const newId = noteIds(song, "sd");
    const notes = (seed?.notes ?? []).map((n) => ({ ...n, id: newId() }));
    if (notes.length > 0 || now.length > 0) {
      const swing = swingOf(choice, place);
      const options: SeedMade | undefined = seed && { density: choice.density, number: seed.number, variant: seed.variant, ...(swing ? { swing } : {}), ...(tripletOf(choice, place) ? { triplet: true } : {}) };
      if (options) seedStep = steps.length;
      push({ command: setTracksNotes([{ trackId: place.trackId, notes }], names.label, "tail"), ...(options ? { info: { tool: "seed" as const, options, trackId: place.trackId, picked: [] } } : {}) });
    }
  }

  // 칸: 마디마다 하나, 화음 바꾸기로 나눈 마디는 둘. 모두 화음을 정해 넘기고 부딪힘을 피해도 되는지만 출처로 가른다
  const filled = startCells(state);
  const first = barAt(song.timeSig, place.origin);
  const bounds = filled.map((_, i) => barBounds(song.timeSig, first + i));
  const range = [bounds[0]![0], bounds[bounds.length - 1]![1]] as const;
  const halfOf = (i: number) => add(bounds[i]![0], mul(rat(1, 2), subOf(bounds[i]!)));
  const pins = new Map<string, CellChoice>();
  const halves = new Set<string>();
  filled.forEach((c, i) => {
    const at = ratKey(bounds[i]![0]);
    pins.set(at, c.chord);
    if (c.half === undefined) return;
    halves.add(at);
    pins.set(ratKey(halfOf(i)), c.half);
  });
  const accomp = accompChoice(choice, place);
  const { cells } = accompSuggestion(song, accomp, place.trackId, range, pins, halves, []);
  const inputs = cells.map((c): AccompCellInput => ({ cell: c.cell, choice: c.choice, key: state.key, pinned: filled[c.cell.bar - first]?.source === "picked" }));
  const setting = accompSetting(song, place.profile, accomp, place.trackId, place.room(song, place.trackId));
  const planOf = (list: readonly AccompCellInput[]) => accompPlan(song, place.profile, accomp, place.trackId, setting, list, place.canWrite);
  const plan = planOf(inputs);
  const planWith = (index: number, chord: AccompChord) => planOf(inputs.map((c, i) => (i === index ? { ...c, choice: chord, pinned: true } : c)));

  const specs: AccompTrackSpec[] = [];
  if (plan.ok) {
    let harmony = 0;
    plan.tracks.forEach((notes, i) => {
      const role = plan.roles[i]!;
      const name = role === "bass" ? (plan.folded ? names.fold : names.bass) : names.harmony(++harmony);
      if (notes.length > 0) specs.push({ name, role, notes });
    });
  }
  const melody = song.tracks.find((t) => t.id === place.trackId);
  if (!plan.ok || specs.length === 0 || !melody) return { plan, cells, range, specs, preview: song, steps: undefined, planWith };

  const used = new Map(plan.cells.map((c) => [ratKey(c.cell.start), c.chord] as const));
  const written = (at: string): CellChoice => {
    const c = used.get(at);
    return c ? { ...c, tensions: c.tensions ?? [] } : null;
  };
  // 실제로 쓴 화음을 적는다. 직접 선택한 칸은 고른 그대로 (텐션 자동을 고른 것도 남게)
  const pinned = new Map(filled.flatMap((c, i) => {
    const [at, mid] = [ratKey(bounds[i]![0]), ratKey(halfOf(i))];
    const of = (key: string, chord: CellChoice) => [key, c.source === "picked" ? chord : written(key)] as const;
    return c.half === undefined ? [of(at, c.chord)] : [of(at, c.chord), of(mid, c.half)];
  }));
  const flat = flatKey(state.key);
  const start = (id: string | undefined): AccompStart => ({ ...(state.prog ? { prog: state.prog } : {}), bars: state.bars, endTonic: state.endTonic, presses: state.presses, cells: filled.map((c) => [c.source, c.chord] as const), ...(id ? { seed: id } : {}) });
  const options = (id: string | undefined) =>
    accompMadeOptions({
      choice: accomp,
      trackId: place.trackId,
      range,
      ...writePins({ pinned, halves: new Map([...halves].map((at) => [at, pins.get(at)] as const)) }, song.timeSig),
      cells: withChanges(accompRecordCells(plan.cells, () => flat), place.old?.cells),
      start: start(id),
    });
  const target = setting.place === "same" ? { playerId: melody.playerId } : { player: { canonical: setting.newInstrument, name: names.instrument(setting.newInstrument) } };
  const picked = melody.notes.filter((n) => cmp(n.start, range[1]) < 0 && cmp(add(n.start, n.dur), range[0]) > 0).map((n) => n.id);
  push({
    command: addAccompTracks(target, specs, names.label, setting.place === "same" ? melody.instrument : undefined),
    info: (ids) => ({ tool: "accomp", options: options(seedStep >= 0 ? ids[seedStep] : seed === "keep" ? seedId : undefined), trackId: place.trackId, picked }),
  });
  return { plan, cells, range, specs, preview: song, steps, planWith };
}

const subOf = ([from, to]: readonly [Rat, Rat]): Rat => add(to, mul(from, rat(-1)));

// ── 다시 고치기 ──

const moveChord = (c: AccompChord, by: number): AccompChord => ({ ...c, root: (((c.root + by) % 12) + 12) % 12 });
const moveChoice = (c: CellChoice, by: number): CellChoice => c && moveChord(c, by);
const sameChoice = (a: CellChoice | undefined, b: CellChoice | undefined) => a === b || (!!a && !!b && a.root === b.root && a.kind === b.kind && String(a.tensions) === String(b.tensions));

/** 고른 음의 기록에서 화음으로 시작으로 만든 반주 기록을 찾는다 (멜로디 후보를 골랐으면 함께 넣은 반주) */
export function startRecordOf(song: Song, record: MadeRecord | undefined): MadeRecord | undefined {
  if (!record) return undefined;
  const start = (r: MadeRecord) => (r.tool === "accomp" ? ((r.options as { start?: { seed?: unknown } } | null)?.start ?? undefined) : undefined);
  if (record.tool === "seed") return song.made?.find((r) => start(r)?.seed === record.id);
  return start(record) ? record : undefined;
}

/** 다시 고칠 때 멜로디 트랙의 모습. seed: 후보 그대로 / none: 비어 있음 / edited: 손으로 고침 / other: 후보가 아닌 음이거나 지금 규칙으로는 다르게 나오는 후보 */
export type StartMelody = "seed" | "none" | "edited" | "other";

export interface StartReopen {
  readonly choice: StartChoice;
  readonly origin: Rat;
  readonly old: AccompMade;
  readonly melody: StartMelody;
  readonly seedId: string | undefined;
}

/**
 * 만든 기록에서 창의 상태를 되살린다. 반주를 모두 같은 만큼 옮겼거나 조옮김했으면 그만큼 따라간다.
 * 반주 자리의 박자가 도중에 바뀌는 등 이 창으로 다시 만들 수 없으면 undefined (화음 반주 넣기 창으로 연다)
 */
export function reopenStart(song: Song, record: MadeRecord, old: AccompMade, place: Omit<StartPlace, "origin" | "fresh" | "old">): StartReopen | undefined {
  const { start, range } = old;
  if (!start || !range) return undefined;
  const { dt, dp } = shiftOf(song.tracks.flatMap((t) => t.notes.filter((n) => n.made === record.id)), record.after.flatMap((a) => a.notes));
  const origin = add(range[0], dt);
  if (cmp(origin, ZERO) < 0) return undefined;
  const sig = meterAt(song.timeSig, origin);
  const { measure } = meterGrid(sig);
  const first = barAt(song.timeSig, origin);
  const at = (i: number) => mul(measure, rat(i));
  for (let i = 0; i < start.bars; i++) if (!eq(barBounds(song.timeSig, first + i)[0], add(origin, at(i))) || !eq(barBounds(song.timeSig, first + i)[1], add(origin, at(i + 1)))) return undefined;
  const meter = [sig.beats, sig.unit] as const;
  if (!startRhythms(meter).some((r) => r.id === old.choice.rhythm)) return undefined;

  const now = new Map(old.pinned);
  const before = new Map((old.base ?? old).pinned);
  const halves = new Map((old.halves ?? []).map((h) => [h[0], h] as const));
  const picks = new Map<number, StartPick>();
  start.cells.forEach(([source, chord], i) => {
    const key = ratKey(add(range[0], at(i)));
    const half = halves.get(key);
    const pin = now.has(key) ? now.get(key)! : chord;
    if (half) picks.set(i, { chord: moveChoice(half[1], dp), half: moveChoice(half[2], dp) });
    else if (source === "picked" || !sameChoice(pin, before.get(key))) picks.set(i, { chord: moveChoice(pin, dp) });
  });
  const key = old.choice.key ?? FIRST_STATE.key;
  const state: StartState = { key: { ...key, tonic: (((key.tonic + dp) % 12) + 12) % 12 }, bars: start.bars, endTonic: start.endTonic, presses: start.presses.map((c) => moveChord(c, dp)), prog: start.prog, picks };

  const seedRecord = song.made?.find((r) => r.id === start.seed && r.tool === "seed");
  const seed = parseSeedMade(seedRecord?.options);
  const notes = song.tracks.find((t) => t.id === place.trackId)?.notes ?? [];
  const tempo = [...song.tempo].reverse().find((e) => cmp(e.at, origin) <= 0)?.bpm ?? DEFAULT_BPM;
  // 처음 값과 같으면 비워 두어, 창에서 리듬을 바꾸면 그 리듬의 처음 값을 따르게 한다
  const triplet = seed && !!seed.triplet !== !!rhythmOf(old.choice.rhythm).triple ? !!seed.triplet : undefined;
  const base = { state, meter, tempo, rhythm: old.choice.rhythm, density: seed?.density ?? "normal", triplet } as const;
  const choice: StartChoice = { ...base, number: seed?.number };
  const result = (melody: StartMelody): StartReopen => ({ choice, origin, old, melody, seedId: seedRecord?.id });
  if (notes.length === 0) return { ...result("none"), choice: { ...base, number: undefined } };
  if (!seedRecord || !seed) return result("other");
  const again = startSeeds(choice, { ...place, origin, fresh: false, old }, seed.number).at(-1);
  if (again?.number === seed.number && again.variant === seed.variant && sameTune(again.notes, notes)) return result("seed");
  const marked = notes.filter((n) => n.made === seedRecord.id);
  const made = seedRecord.after.flatMap((a) => a.notes);
  const touched = marked.length !== notes.length || marked.length !== made.length || shiftOf(marked, made).edited.size > 0;
  return result(touched ? "edited" : "other");
}

const sameTune = (a: readonly Note[], b: readonly Note[]) => a.length === b.length && a.every((n, i) => eq(n.start, b[i]!.start) && eq(n.dur, b[i]!.dur) && n.pitch === b[i]!.pitch && n.vol === b[i]!.vol && b[i]!.tie === "none");

/** 멜로디 트랙이 반주 끝을 넘는지 */
export function melodyLonger(song: Song, trackId: string, end: Rat): boolean {
  return song.tracks.some((t) => t.id === trackId && t.notes.some((n) => cmp(add(n.start, n.dur), end) > 0));
}

/** 칸 이름 (반으로 나눈 마디면 둘) */
export const startCellName = (c: StartCell, flat: boolean, rest: string): string => [c.chord, ...(c.half !== undefined ? [c.half] : [])].map((x) => (x ? chordName(x, flat) : rest)).join(" ");
