import { add, cmp, harmonicLabel, isGhost, staffJoins, staffTrack, sub, type Note, type Rat, type StaffBar, type StaffItem, type StaffTrack, type TabTuning, type Track } from "@mmlce/core";
import type { StaffRow } from "./staffDraw";
import { struckNotes, tabEventsOf } from "./tabMarks";

/**
 * 악보 인쇄(실험실 scorePrint)의 타브 단: 타브 보기와 같은 줄 배정(tabEventsOf)을 오선보의 마디와 조각에 맞춘다.
 * 그리기(VexFlow)는 staffDraw가 하고 여기서는 어느 조각에 어떤 글자를 쓸지만 정한다. 화면 타브는 시간 비례라 이 단을 쓰지 않는다
 */

/** 줄에 쓰는 글자 하나 */
export interface TabMarkAt {
  /** 1이 맨 윗줄 */
  readonly string: number;
  /** 프렛 번호, 고스트 "(5)", 하모닉스 "<12>" */
  readonly text: string;
  readonly noteId: string;
}

/** 조각 하나와 그 자리에서 치는 줄. 쉼표이거나 붙임줄로 이어 받은 조각이면 marks가 비어 있다 */
export interface StaffTabItem {
  readonly item: StaffItem;
  readonly marks: readonly TabMarkAt[];
}

export interface StaffTabMeasure {
  readonly voices: readonly (readonly StaffTabItem[])[];
  /** 숫자 아래에 리듬 기둥을 그리나 (타브만 인쇄할 때) */
  readonly stems: boolean;
}

export interface StaffTab {
  /** 줄 수 */
  readonly lines: number;
  /** bars와 같은 순서·개수 */
  readonly measures: readonly StaffTabMeasure[];
}

/** 악보 하나의 줄 배정: 음 id → 줄과 글자, 지판에서 칠 수 없는 음 id */
export interface TabPlaces {
  readonly at: ReadonlyMap<string, TabMarkAt>;
  readonly missing: ReadonlySet<string>;
}

export function tabPlaces(tracks: readonly Pick<Track, "notes">[], tuning: TabTuning): TabPlaces {
  const at = new Map<string, TabMarkAt>();
  const missing = new Set<string>();
  for (const e of tabEventsOf(tracks, tuning)) {
    for (const { note, at: place } of e.notes) {
      if (!place) {
        missing.add(note.id);
        continue;
      }
      const text = harmonicLabel(note, place) ?? String(place.fret);
      at.set(note.id, { string: place.string, text: isGhost(note) ? `(${text})` : text, noteId: note.id });
    }
  }
  return { at, missing };
}

const idsOf = (item: StaffItem): string[] => [item.noteId, ...(item.chord ?? []).map((c) => c.noteId)].filter((id): id is string => id !== undefined);

/** 성부의 조각마다 글자를 붙인다. 음 하나가 여러 조각으로 나뉘면 첫 조각에만 */
function markVoice(view: StaffTrack, marksOf: (item: StaffItem) => readonly TabMarkAt[]): StaffTabItem[][] {
  const seen = new Set<string>();
  return view.measures.map((m) =>
    m.fullRest
      ? []
      : m.items.map((item) => {
          const marks = item.rest ? [] : marksOf(item).filter((x) => !seen.has(x.noteId));
          for (const x of marks) seen.add(x.noteId);
          return { item, marks };
        }),
  );
}

/** 오선 아래에 놓는 타브: 위 오선의 성부를 그대로 따라가 숫자가 음표와 같은 세로 자리에 온다. 리듬은 오선에 있으므로 기둥은 없다 */
export function staffTab(voices: readonly StaffTrack[], places: TabPlaces, lines: number, bars: readonly StaffBar[]): StaffTab {
  const marked = voices.map((v) => markVoice(v, (item) => idsOf(item).flatMap((id) => places.at.get(id) ?? [])));
  return { lines, measures: bars.map((_, i) => ({ voices: marked.map((v) => v[i] ?? []).filter((v) => v.length > 0), stems: false })) };
}

/** 같은 높이로 &해 이어 울리는 뒷음까지 더한 끝 자리: 친 음 id → 끝 */
function ringEnds(track: readonly Note[]): Map<string, Rat> {
  const out = new Map<string, Rat>();
  const struck = new Set(struckNotes(track).map((n) => n.id));
  let head: string | undefined;
  for (const n of [...track].sort((a, b) => cmp(a.start, b.start))) {
    if (struck.has(n.id)) head = n.id;
    if (head !== undefined) out.set(head, add(n.start, n.dur));
  }
  return out;
}

/**
 * 타브만 인쇄할 때: 모든 트랙을 한 줄의 리듬으로 모은다. 같은 때 치는 음은 한 묶음이고, 길이는 다음 묶음까지(그 전에 모두 끝나면 거기까지).
 * 모으면 적을 수 없는 마디(3 대 2로 엇갈린 잇단음 등)는 트랙마다 따로 놓고 기둥을 그리지 않는다. 숫자가 빠지거나 자리가 어긋나는 것보다 낫다
 */
export function rhythmTab(tracks: readonly Pick<Track, "notes">[], voices: readonly StaffTrack[], places: TabPlaces, lines: number, bars: readonly StaffBar[], volume: { readonly min: number; readonly max: number }): { readonly tab: StaffTab; readonly columns: StaffTrack } {
  const struck = tracks.flatMap((t) => {
    const ends = ringEnds(t.notes);
    return struckNotes(t.notes).map((note) => ({ note, end: ends.get(note.id) ?? add(note.start, note.dur) }));
  });
  struck.sort((a, b) => cmp(a.note.start, b.note.start));
  const groups: { start: Rat; end: Rat; notes: Note[] }[] = [];
  for (const { note, end } of struck) {
    const last = groups.at(-1);
    if (last && cmp(last.start, note.start) === 0) {
      last.notes.push(note);
      if (cmp(end, last.end) > 0) last.end = end;
    } else groups.push({ start: note.start, end, notes: [note] });
  }
  const members = new Map<string, readonly Note[]>();
  const heads = groups.map((g, k) => {
    const next = groups[k + 1]?.start;
    const end = next && cmp(next, g.end) < 0 ? next : g.end;
    const head: Note = { ...g.notes[0]!, dur: sub(end, g.start), tie: "none" };
    members.set(head.id, g.notes);
    return head;
  });
  const whole = staffTrack(heads, bars, volume, { clef: "treble", dynamics: false, joins: staffJoins([]) });
  const apart = staffTab(voices, places, lines, bars);
  const joined = markVoice(whole, (item) => (members.get(item.noteId ?? "") ?? []).flatMap((n) => places.at.get(n.id) ?? []));
  const measures = apart.measures.map((own, i): StaffTabMeasure => {
    const one = joined[i] ?? [];
    const got = new Set(one.flatMap((x) => x.marks.map((m) => m.noteId)));
    const loses = own.voices.some((v) => v.some((x) => x.marks.some((m) => !got.has(m.noteId))));
    const bends = one.some((x) => x.item.approx) && !own.voices.some((v) => v.some((x) => x.item.approx));
    if (loses || bends) return own;
    return { voices: one.length > 0 ? [one] : [], stems: true };
  });
  // 마디 폭은 모은 리듬으로 잡는다. 임시표는 타브에 없으므로 자리도 뺀다
  const columns: StaffTrack = { ...whole, measures: whole.measures.map((m) => ({ ...m, items: m.items.map(({ accidental: _accidental, ...item }) => item) })) };
  return { tab: { lines, measures }, columns };
}

/** 단 목록의 맨 아래 단에 타브를 붙인다 (악보 하나의 단들) */
export function withTab(rows: readonly StaffRow[], tab: StaffTab): StaffRow[] {
  return rows.map((row, r) => (r === rows.length - 1 ? { ...row, tab } : row));
}
