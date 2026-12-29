import { CHORD_KINDS, type ChordKind } from "./arpeggio.js";
import { TENSIONS, type Tension } from "./chord-tones.js";
import type { AccompCellResult } from "./accomp.js";
import type { AccompChord } from "./chord-suggest.js";
import type { MadeRecord } from "./made.js";
import type { Note, Track } from "./model.js";
import { REHARM_WAYS, type ReharmWay } from "./reharm.js";
import { lowestClass } from "./reharm-move.js";
import { add, cmp, eq, rat, sub, ZERO, type Rat } from "./rat.js";

/**
 * 화음 반주 넣기의 만든 기록(tool "accomp")에 칸마다 실제로 쓴 화음을 적고 읽는다.
 * 근음을 베이스에 맡긴 화음은 음만 보면 다른 화음과 같아서(Dm9에서 D를 빼면 FM7), 이름은 기록에서 읽어야 맞다
 */

/** 기록에 적는 칸 하나 (JSON 값. 시간은 "n/d" 글) */
export interface AccompRecordCell {
  readonly start: string;
  readonly end: string;
  readonly chord: AccompChord;
  /** 멜로디와 부딪혀 바꾸기 전 화음 */
  readonly from?: AccompChord;
  /** 내림표로 적는 조였는지 */
  readonly flat?: true;
  /** 당겨 쳐서 앞 칸에서 시작한 화음의 자리. 이 자리에서 시작하는 음은 앞 칸이 아니라 이 칸의 것이다 */
  readonly early?: string;
  /** 화음 바꾸기로 바꾼 칸이면 바꾸기 전 화음 (다시 바꿔도 처음 것) */
  readonly before?: AccompChord;
  /** 바꾸기 전 화음을 내림표로 적는지 */
  readonly beforeFlat?: true;
  /** 어떤 종류의 후보로 바꿨는지 */
  readonly way?: ReharmWay;
  /** 함께 바꾼 자리 [처음, 끝) "n/d". 반으로 나눈 후보는 두 칸이 한 자리다 */
  readonly unit?: readonly [string, string];
}

/** 화음 바꾸기(tool "reharm")의 기록에 적는 칸. 나눈 후보면 두 칸이다 */
export interface ReharmRecordCell extends AccompRecordCell {
  readonly before: AccompChord;
  readonly way: ReharmWay;
  readonly unit: readonly [string, string];
  /** 바꾼 뒤 칸의 가장 낮은 음의 음이름 (기록을 믿어도 되는지 볼 때 쓴다) */
  readonly low?: number;
}

/** 곡에 그대로 남아 있는 칸의 화음 */
export interface AccompRecordChord {
  readonly start: Rat;
  readonly end: Rat;
  readonly chord: AccompChord;
  readonly flat: boolean;
  /** 이 화음이 적힌 기록 */
  readonly record: string;
  readonly tool: "accomp" | "reharm";
  /** 화음 바꾸기로 바꾼 자리 */
  readonly changed?: ChordChange | undefined;
}

/** 화음 바꾸기로 바꾼 자리: 원래 화음과 함께 바꾼 구간 */
export interface ChordChange {
  readonly start: Rat;
  readonly end: Rat;
  readonly before: AccompChord;
  readonly beforeFlat: boolean;
  readonly way: ReharmWay;
}

const text = (r: Rat) => `${r.n}/${r.d}`;
const pc = (x: number) => ((x % 12) + 12) % 12;

/** 계획의 칸을 기록에 적을 값으로 (쉬는 칸과 음이 하나도 없는 칸은 빼고) */
export function accompRecordCells(cells: readonly AccompCellResult[], flat: (cell: AccompCellResult, index: number) => boolean): AccompRecordCell[] {
  return cells.flatMap((c, i) => {
    if (!c.chord || (c.bass === undefined && c.tones.length === 0)) return [];
    return [{ start: text(c.cell.start), end: text(c.cell.end), chord: c.chord, ...(c.from ? { from: c.from } : {}), ...(flat(c, i) ? { flat: true as const } : {}), ...(c.early ? { early: text(c.early) } : {}) }];
  });
}

function readRat(v: unknown): Rat | undefined {
  const m = typeof v === "string" ? /^(\d+)\/(\d+)$/.exec(v) : null;
  return m && Number(m[2]) > 0 ? rat(Number(m[1]), Number(m[2])) : undefined;
}
function readChord(v: unknown): AccompChord | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o["root"] !== "number" || !Number.isInteger(o["root"]) || typeof o["kind"] !== "string" || !Object.hasOwn(CHORD_KINDS, o["kind"])) return undefined;
  const tensions = Array.isArray(o["tensions"]) ? o["tensions"].filter((t): t is Tension => TENSIONS.includes(t as Tension)) : [];
  return { root: pc(o["root"]), kind: o["kind"] as ChordKind, ...(tensions.length > 0 ? { tensions } : {}) };
}

function readChange(o: Record<string, unknown>): ChordChange | undefined {
  const before = readChord(o["before"]);
  const unit = Array.isArray(o["unit"]) ? o["unit"].map(readRat) : [];
  if (!before || !unit[0] || !unit[1] || cmp(unit[1], unit[0]) <= 0) return undefined;
  return { start: unit[0], end: unit[1], before, beforeFlat: o["beforeFlat"] === true, way: REHARM_WAYS.find((w) => w === o["way"]) ?? "direct" };
}

/**
 * 화음 이름을 적은 기록(화음 반주 넣기, 화음 바꾸기)의 칸 가운데, 만든 음이 들리는 트랙에 그대로 남아 있는 칸의 화음. 칸의 음이 모두 같은 만큼 옮겨졌으면 자리와 근음도 그만큼 옮긴다.
 * 고치거나 지운 음이 있는 칸, 꺼 둔 트랙에 든 칸은 빼서 울리는 음으로 짚게 한다
 */
export function recordChords(records: readonly MadeRecord[] | undefined, audible: readonly Track[]): AccompRecordChord[] {
  const mine = (records ?? []).filter((r) => r.tool === "accomp" || r.tool === "reharm");
  if (mine.length === 0) return [];
  const now = new Map<string, Note>();
  for (const t of audible) for (const n of t.notes) if (n.made !== undefined && n.vol > 0) now.set(n.id, n);
  const out: AccompRecordChord[] = [];
  for (const record of mine) {
    const cells = (record.options as { cells?: unknown } | null | undefined)?.cells;
    if (!Array.isArray(cells)) continue;
    const made = record.after.flatMap((a) => a.notes).sort((a, b) => cmp(a.start, b.start));
    const list = (cells as unknown[]).flatMap((raw) => {
      const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const [start, end, chord] = [readRat(o["start"]), readRat(o["end"]), readChord(o["chord"])];
      if (!start || !end || !chord || cmp(end, start) <= 0) return [];
      return [{ start, end, chord, flat: o["flat"] === true, change: readChange(o), low: typeof o["low"] === "number" ? o["low"] : undefined, early: readRat(o["early"]), notes: [] as Note[] }];
    });
    // 음마다 어느 칸의 것인지: 울리는 칸 모두 (두 칸에 걸친 베이스는 두 칸의 것). 당겨 친 화음만은 앞 칸에서 울려도 제 칸의 것이다
    const early = new Map(list.flatMap((c) => (c.early ? [[text(c.early), c] as const] : [])));
    let k = 0;
    for (const n of made) {
      while (k < list.length && cmp(list[k]!.end, n.start) <= 0) k++;
      const own = early.get(text(n.start));
      if (own) own.notes.push(n);
      else for (let i = k; i < list.length && cmp(list[i]!.start, add(n.start, n.dur)) < 0; i++) list[i]!.notes.push(n);
    }
    const reharm = record.tool === "reharm";
    // 화음 바꾸기의 칸은 높이가 바뀐 음만 기록에 있다. 하나도 바뀌지 않은 칸은 다른 칸의 음이 옮겨진 만큼을 따른다
    const spare = reharm ? commonShift(made, now, record.id) : undefined;
    for (const { start, end, chord, flat, change, low, notes } of list) {
      let shift: { readonly time: Rat; readonly pitch: number } | undefined;
      let whole = notes.length > 0 || spare !== undefined;
      for (const was of notes) {
        const is = now.get(was.id);
        if (!is || is.made !== record.id || !eq(is.dur, was.dur)) {
          whole = false;
          continue;
        }
        const time = sub(is.start, was.start);
        const pitch = is.pitch - was.pitch;
        shift ??= { time, pitch };
        if (!eq(shift.time, time) || shift.pitch !== pitch) whole = false;
      }
      shift ??= spare;
      if (!whole || !shift) continue;
      const { time, pitch } = shift;
      const at = add(start, time);
      if (cmp(at, ZERO) < 0) continue;
      // 옮기지 않은 음까지 보아야 이름을 믿을 수 있다: 가장 낮은 음이 바꾼 때와 다르면 쓰지 않는다
      if (reharm && (low === undefined || lowestClass(audible.map((t) => t.notes), at, add(end, time)) !== pc(low + pitch))) continue;
      out.push({ start: at, end: add(end, shift.time), chord: up(chord, pitch), flat, record: record.id, tool: reharm ? "reharm" : "accomp", ...(change ? { changed: { ...change, start: add(change.start, time), end: add(change.end, time), before: up(change.before, pitch) } } : {}) });
    }
  }
  return out.sort((a, b) => cmp(a.start, b.start));
}

const up = (c: AccompChord, by: number): AccompChord => ({ ...c, root: pc(c.root + by) });

/** 기록의 음이 모두 그대로거나 같은 만큼 옮겨졌으면 그 만큼 */
function commonShift(made: readonly Note[], now: ReadonlyMap<string, Note>, id: string): { readonly time: Rat; readonly pitch: number } | undefined {
  let shift: { readonly time: Rat; readonly pitch: number } | undefined;
  for (const was of made) {
    const is = now.get(was.id);
    if (!is || is.made !== id) return undefined;
    const here = { time: sub(is.start, was.start), pitch: is.pitch - was.pitch };
    shift ??= here;
    if (!eq(shift.time, here.time) || shift.pitch !== here.pitch) return undefined;
  }
  return shift;
}
