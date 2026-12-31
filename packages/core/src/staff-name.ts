import { cmp, sub, add, rat, type Rat } from "./rat.js";
import type { Note } from "./model.js";

/**
 * 오선보에 적을 음 이름 (글자와 임시표)을 정하는 한 곳. 화면, 임시표 폭, 인쇄, MusicXML이 모두 여기서 받은 이름을 쓴다.
 * 이름은 적는 방법일 뿐이라 음 높이와 소리, MML 글자는 바꾸지 않는다
 */

/** 임시표: 올림표·내림표·제자리표, 겹올림표·겹내림표 */
export type StaffAccidental = "#" | "b" | "n" | "##" | "bb";

/** 음 이름: 소문자 글자 하나에 올림 "#"·"##", 내림 "b"·"bb" ("c", "f##", "bb" = 시 내림, "bbb" = 시 겹내림). 옥타브는 음 높이로 정해진다 */
export type NoteName = string;

const LETTERS = ["c", "c", "d", "d", "e", "f", "f", "g", "g", "a", "a", "b"] as const;
const SHARP = [false, true, false, true, false, false, true, false, true, false, true, false] as const;
/** 글자 → 제자리 음 번호 % 12 */
const NATURAL: Readonly<Record<string, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** 올림표가 붙는 차례 (내림표는 거꾸로) */
const SHARP_ORDER = ["f", "c", "g", "d", "a", "e", "b"] as const;

/** 조표가 이 글자에 붙이는 올림(1)·내림(-1)·없음(0) */
export function keyAlter(letter: string, fifths: number): -1 | 0 | 1 {
  const i = SHARP_ORDER.indexOf(letter as (typeof SHARP_ORDER)[number]);
  if (i < 0) return 0;
  if (fifths > 0) return i < fifths ? 1 : 0;
  if (fifths < 0) return 6 - i < -fifths ? -1 : 0;
  return 0;
}

export type StaffAlter = -2 | -1 | 0 | 1 | 2;

/** 오선 위 음 이름: 글자, 올림(1, 겹올림 2)·내림(-1, 겹내림 -2)·제자리(0), 옥타브 (글자 기준. B#3 = 가온 도) */
export interface StaffSpelling {
  readonly letter: string;
  readonly alter: StaffAlter;
  readonly octave: number;
}

/**
 * 음 번호 → 오선 위 글자·올림·옥타브 (o4c = 60 = c/4). fifths는 조표.
 * 조 안 음은 조표대로 적는다 (F# 장조의 E#, G♭ 장조의 C♭도). 조 밖 음은 올림표 조·다장조면 올림표, 내림표 조면 내림표로 적는다
 */
export function staffSpell(pitch: number, fifths = 0): StaffSpelling {
  const pc = ((pitch % 12) + 12) % 12;
  // 조 안 음: 글자마다 조표가 붙인 높이와 같은가
  for (const letter of SHARP_ORDER) {
    const alter = keyAlter(letter, fifths);
    if (alter !== 0 && (NATURAL[letter]! + alter + 12) % 12 === pc) return { letter, alter, octave: Math.floor((pitch - alter) / 12) - 1 };
  }
  const natural = Object.entries(NATURAL).find(([, n]) => n === pc);
  if (natural) return { letter: natural[0], alter: 0, octave: Math.floor(pitch / 12) - 1 };
  if (fifths < 0) {
    const letter = LETTERS[(pc + 1) % 12]!;
    return { letter, alter: -1, octave: Math.floor((pitch + 1) / 12) - 1 };
  }
  return { letter: LETTERS[pc]!, alter: 1, octave: Math.floor(pitch / 12) - 1 };
}

/** 음 번호 → 오선 위 글자·올림표·옥타브 (o4c = 60 = c/4). 조표 없이 올림표로 쓴다 */
export function staffPitch(pitch: number): { readonly letter: string; readonly sharp: boolean; readonly octave: number } {
  const pc = ((pitch % 12) + 12) % 12;
  return { letter: LETTERS[pc]!, sharp: SHARP[pc]!, octave: Math.floor(pitch / 12) - 1 };
}

/** 임시표 글자. n = 제자리표 */
export function accidentalOf(alter: StaffAlter): StaffAccidental {
  return alter === 0 ? "n" : alter > 0 ? (alter === 2 ? "##" : "#") : alter === -2 ? "bb" : "b";
}

/** 음 이름 → 오선 위 자리. 이름이 그 높이의 이름이 아니면 (음을 옮긴 뒤의 옛 이름 따위) undefined */
export function spellAs(pitch: number, name: NoteName): StaffSpelling | undefined {
  const letter = name[0] ?? "";
  const natural = NATURAL[letter];
  const marks = name.slice(1);
  if (natural === undefined || !/^(#{0,2}|b{1,2})$/.test(marks)) return undefined;
  const alter = (marks[0] === "#" ? marks.length : -marks.length || 0) as StaffAlter;
  if ((((natural + alter - pitch) % 12) + 12) % 12 !== 0) return undefined;
  return { letter, alter, octave: Math.floor((pitch - alter) / 12) - 1 };
}

/** 직접 고른 이름 (Note.pitchName) 읽기는 이것으로만 한다. 지금 높이의 이름이 아니면 (반음을 옮긴 뒤의 옛 이름) 없는 것이다. 옥타브만 옮기면 그대로다 */
export function pitchNameOf(note: Pick<Note, "pitch" | "pitchName">): NoteName | undefined {
  return note.pitchName !== undefined && spellAs(note.pitch, note.pitchName) ? note.pitchName : undefined;
}

/** 이 높이에 붙일 수 있는 이름들 (겹올림표·겹내림표까지). 아래 글자부터 위 글자로: 도♯ = 시𝄪, 도♯, 레♭ */
export function pitchNames(pitch: number): NoteName[] {
  const names: { name: NoteName; step: number }[] = [];
  for (const letter of "cdefgab")
    for (const marks of ["bb", "b", "", "#", "##"]) {
      const sp = spellAs(pitch, letter + marks);
      if (sp) names.push({ name: letter + marks, step: spellingStep(sp) });
    }
  return names.sort((a, b) => a.step - b.step).map((x) => x.name);
}

/** 그릴 음의 자리: 정해 둔 이름이 있으면 그 이름, 없으면 조표만 보고 정한 이름 */
export function spellOf(note: { readonly pitch: number; readonly name?: NoteName }, fifths: number): StaffSpelling {
  return (note.name === undefined ? undefined : spellAs(note.pitch, note.name)) ?? staffSpell(note.pitch, fifths);
}

/** 온음 자리 (옥타브 × 7 + 글자 순서). 오선 위 높이와 머리 차례를 견줄 때 쓴다 */
export function spellingStep(sp: Pick<StaffSpelling, "letter" | "octave">): number {
  return sp.octave * 7 + "cdefgab".indexOf(sp.letter);
}

/** 자리 → 이름 */
export const spellingName = (sp: Pick<StaffSpelling, "letter" | "alter">): NoteName => sp.letter + (sp.alter > 0 ? "#".repeat(sp.alter) : "b".repeat(-sp.alter));

/** 5도 줄에서의 자리 (파 = -1, 도 = 0, 솔 = 1 …) → 이름 */
function lineName(k: number): NoteName {
  return spellingName({ letter: "fcgdaeb"[(((k + 1) % 7) + 7) % 7]!, alter: Math.floor((k + 1) / 7) as StaffAlter });
}

/**
 * 조표에 맞는 이름. 조 안 음은 조표대로 적고, 조 밖 음은 그 조에서 흔히 쓰는 쪽으로 적는다:
 * 5도 줄(파-도-솔-레 …)에서 으뜸음의 왼쪽 세 칸부터 오른쪽 여덟 칸까지 열두 이름이다 (다장조면 E♭ B♭ F C G D A E B F♯ C♯ G♯).
 *
 * step은 바로 다음 음까지의 반음 수다. 알면 두 가지를 더 살핀다:
 * - 내림 쪽 두 음(E♭, B♭ 자리)이 반음 위로 풀리면 올림 쪽 이름으로 적는다 (가단조 D♯ → E, 다단조 F♯ → G)
 * - 겹올림표·겹내림표가 되는 이름은 바로 다음 음이 그쪽으로 반음 풀릴 때만 쓰고 (올림사단조 F𝄪 → G♯), 아니면 staffSpell의 이름으로 적는다
 */
export function staffNoteName(pitch: number, fifths: number, step?: number): NoteName {
  const pc = ((pitch % 12) + 12) % 12;
  // k ≡ pc × 7 (mod 12)이고 fifths - 3 ≤ k ≤ fifths + 8
  const low = fifths - 3;
  let k = low + ((((pc * 7 - low) % 12) + 12) % 12);
  if (step === 1 && k <= fifths - 2) k += 12;
  const double = k > 12 ? 1 : k < -8 ? -1 : 0;
  if (double !== 0 && step !== double) return spellingName(staffSpell(pitch, fifths));
  return lineName(k);
}

/** 다음 음으로 풀린다고 볼 가장 긴 빈틈 (짧게 끊은 음 뒤의 쉼) */
const RESOLVE_GAP = rat(1, 4);

/**
 * 한 트랙 음들의 이름 (음 id → 이름). bars는 마디 시작과 조표 (시작 순), 음은 시작한 마디의 조표로 적는다.
 * 같은 높이를 &로 이은 음은 한 음으로 보고 이름 하나를 쓴다. 다음 음이 반음 위로 풀려 올림 쪽으로 적은 음은
 * 같은 마디의 같은 음도 그 이름을 따른다 (한 마디에 D♯과 E♭이 섞이지 않게). 반음 아래로 가는 음은 제 이름 그대로 둔다.
 * 겹올림표는 따르지 않는다: 꼭 맞는 자리에만 쓴다.
 * 직접 고른 이름(pitchNameOf)이 있는 음은 그 이름이 먼저다. picked를 false로 주면 고른 이름을 보지 않는다 (자동 이름과 견줄 때)
 */
export function staffNoteNames(notes: readonly Note[], bars: readonly { readonly start: Rat; readonly fifths: number }[], picked = true): Map<string, NoteName> {
  const out = new Map<string, NoteName>();
  /** 이어진 같은 높이 음 묶음 */
  const runs = tiedRuns(notes).map((run) => {
    const last = run.at(-1)!;
    return { ids: run.map((n) => n.id), pitch: run[0]!.pitch, start: run[0]!.start, end: add(last.start, last.dur) };
  });
  let bar = 0;
  /** 이 마디에서 올림 쪽으로 돌린 음 (음 번호 % 12 → 이름)과 아직 돌리지 않은 묶음 */
  let turned = new Map<number, NoteName>();
  let held: { run: (typeof runs)[number]; name: NoteName; step: number | undefined }[] = [];
  const flush = () => {
    for (const { run, name, step } of held) {
      const own = step === -1 ? undefined : turned.get(run.pitch % 12);
      for (const id of run.ids) out.set(id, own ?? name);
    }
    held = [];
    turned = new Map();
  };
  runs.forEach((run, i) => {
    let at = bar;
    while (at + 1 < bars.length && cmp(bars[at + 1]!.start, run.start) <= 0) at++;
    if (at !== bar) flush();
    bar = at;
    const fifths = bars[bar]?.fifths ?? 0;
    const next = runs[i + 1];
    const step = next && cmp(sub(next.start, run.end), RESOLVE_GAP) <= 0 ? next.pitch - run.pitch : undefined;
    const name = staffNoteName(run.pitch, fifths, step);
    if (step === 1 && !name.endsWith("##") && name !== staffNoteName(run.pitch, fifths)) turned.set(run.pitch % 12, name);
    held.push({ run, name, step });
  });
  flush();
  if (picked) for (const [id, name] of pickedNoteNames(notes)) out.set(id, name);
  return out;
}

/** 직접 고른 이름만 (음 id → 이름). 같은 높이를 &로 이은 음은 이름 하나를 함께 쓴다 (앞 음의 것) */
export function pickedNoteNames(notes: readonly Note[]): Map<string, NoteName> {
  const out = new Map<string, NoteName>();
  if (!notes.some((n) => n.pitchName !== undefined)) return out;
  for (const run of tiedRuns(notes)) {
    let name: NoteName | undefined;
    for (const n of run) name ??= pitchNameOf(n);
    if (name !== undefined) for (const n of run) out.set(n.id, name);
  }
  return out;
}

/** 같은 높이를 &로 이은 음 묶음 (시작 순). 길이 없는 음은 뺀다 */
function tiedRuns(notes: readonly Note[]): Note[][] {
  const out: Note[][] = [];
  for (const n of notes.filter((x) => x.dur.n > 0).sort((a, b) => cmp(a.start, b.start))) {
    const last = out.at(-1)?.at(-1);
    if (last && last.tie === "next" && last.pitch === n.pitch && cmp(add(last.start, last.dur), n.start) === 0) out.at(-1)!.push(n);
    else out.push([n]);
  }
  return out;
}

/**
 * 고른 음의 이름을 바꾼 음 목록들 (tracks와 같은 차례, 그대로면 undefined).
 * dir 1 = 한 글자 위 이름, -1 = 한 글자 아래 이름 (끝이면 반대쪽 끝으로), 0 = 자동 이름으로.
 * 같은 음(옥타브와 상관없이)은 맨 앞 음(같은 때면 높은 음)을 기준으로 한 번만 정해 모두 같은 이름을 쓴다.
 * now는 지금 보이는 이름, auto는 자동 이름이다. 정한 이름이 자동 이름과 같으면 적어 두지 않는다
 */
export function renameNotes(
  tracks: readonly (readonly Note[])[],
  picked: ReadonlySet<string>,
  dir: 1 | -1 | 0,
  now: (n: Note) => NoteName,
  auto: (n: Note) => NoteName,
): (Note[] | undefined)[] {
  // &로 이은 음은 하나만 골라도 함께
  const want = new Set<string>();
  const first = new Map<number, Note>();
  for (const notes of tracks)
    for (const run of tiedRuns(notes)) {
      if (!run.some((n) => picked.has(n.id))) continue;
      for (const n of run) want.add(n.id);
      const head = run[0]!;
      const pc = head.pitch % 12;
      const was = first.get(pc);
      const order = was ? cmp(head.start, was.start) || was.pitch - head.pitch : -1;
      if (order < 0) first.set(pc, head);
    }
  const next = new Map<number, NoteName>();
  if (dir !== 0)
    for (const [pc, n] of first) {
      const names = pitchNames(n.pitch);
      next.set(pc, names[(names.indexOf(now(n)) + dir + names.length) % names.length]!);
    }
  return tracks.map((notes) => {
    let changed = false;
    const out = notes.map((n): Note => {
      if (!want.has(n.id)) return n;
      const name = next.get(n.pitch % 12);
      const keep = name === undefined || name === auto(n) ? undefined : name;
      if (n.pitchName === keep) return n;
      changed = true;
      const { pitchName: _p, ...rest } = n;
      return keep === undefined ? rest : { ...rest, pitchName: keep };
    });
    return changed ? out : undefined;
  });
}

/** 꾸밈음들의 이름 (치는 순서). 꾸밈음은 다음 꾸밈음, 마지막은 본음으로 풀린다 */
export function staffGraceNames(graces: readonly { readonly pitch: number }[], main: number, fifths: number): NoteName[] {
  return graces.map((g, i) => staffNoteName(g.pitch, fifths, (graces[i + 1]?.pitch ?? main) - g.pitch));
}

/**
 * 한 마디 한 단의 임시표를 차례로 정한다 (마디마다 새로 만든다). 지금 그 자리에 걸린 임시표와 같으면 undefined.
 * 자리는 글자와 옥타브이고, 마디 처음에는 조표대로다
 */
export function accidentalMarker(fifths: number): (sp: StaffSpelling) => StaffAccidental | undefined {
  const state = new Map<number, number>();
  return (sp) => {
    const key = spellingStep(sp);
    const changed = (state.get(key) ?? keyAlter(sp.letter, fifths)) !== sp.alter;
    state.set(key, sp.alter);
    return changed ? accidentalOf(sp.alter) : undefined;
  };
}

/** 조표와 견준 임시표 하나 (앞 음을 보지 않는다: 꾸밈음, 겹쳐 보이는 음) */
export function plainAccidental(sp: StaffSpelling, fifths: number): StaffAccidental | undefined {
  return sp.alter === keyAlter(sp.letter, fifths) ? undefined : accidentalOf(sp.alter);
}

/** 트릴 위 음에 붙일 임시표: 본음 바로 윗글자를 조표대로 읽은 높이와 다를 때만 (tr 위에 적는다). name = 본음의 이름 */
export function trillAccidental(pitch: number, step: 1 | 2, fifths: number, name?: NoteName): StaffAccidental | undefined {
  const sp = spellOf({ pitch, ...(name === undefined ? {} : { name }) }, fifths);
  const names = "cdefgab";
  const i = names.indexOf(sp.letter);
  const letter = names[(i + 1) % 7]!;
  const natural = (sp.octave + (i === 6 ? 1 : 0) + 1) * 12 + NATURAL[letter]!;
  const alter = pitch + step - natural;
  if (alter === keyAlter(letter, fifths) || Math.abs(alter) > 2) return undefined;
  return accidentalOf(alter as StaffAlter);
}
