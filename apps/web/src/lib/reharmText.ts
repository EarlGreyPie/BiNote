import { chordName, type AccompChord, type ChordUnit, type ReharmCandidate } from "@mmlce/core";
import { pitchName } from "./accompText";
import { t } from "./i18n.svelte";

/** 화음 바꾸기 창의 글: 후보 이름과 이유. 이유는 후보를 낸 규칙(ReharmCandidate)에서 만든다 */

export const partsName = (parts: readonly { readonly chord: AccompChord; readonly flat: boolean }[], join = " | "): string => parts.map((p) => chordName(p.chord, p.flat)).join(join);

/** 근음에서 반음 수 → 텐션 이름 */
const STEP_NAMES = ["1", "♭9", "9", "♯9", "3", "11", "♯11", "5", "♭13", "13", "7", "M7"] as const;

const pc = (x: number) => ((x % 12) + 12) % 12;

export interface ReasonInput {
  readonly from: { readonly chord: AccompChord; readonly flat: boolean };
  readonly prev: ChordUnit | undefined;
  readonly next: ChordUnit | undefined;
  /** 조를 내림표로 적는지 */
  readonly flat: boolean;
}

/** 후보 한 줄의 이유 */
export function reasonText(c: ReharmCandidate, { from, prev, next, flat }: ReasonInput): string {
  const out: string[] = [];
  const nextChord = next?.now[0];
  const first = c.parts[0]!;
  const root = (chord: AccompChord, asFlat: boolean) => pitchName(chord.root, asFlat);
  if (c.way === "diatonic") out.push(t("ui.reharmWhyShared", { chord: chordName(from.chord, from.flat), notes: c.shared.map((p) => pitchName(p, flat)).join(", ") }));
  else if (c.way === "secondary" && nextChord) out.push(t("ui.reharmWhyNext", { chord: chordName(nextChord.chord, nextChord.flat) }));
  else if (c.way === "twoFive") out.push(t("ui.reharmWhySplit", { chords: partsName(c.parts, ", ") }));
  else if (c.way === "tritone" && nextChord) {
    const before = prev?.now[prev.now.length - 1];
    const notes = [...(before && pc(before.chord.root - first.chord.root) === 1 ? [root(before.chord, before.flat)] : []), root(first.chord, first.flat), root(nextChord.chord, nextChord.flat)];
    out.push(t("ui.reharmWhyDown", { notes: notes.join(", ") }));
  } else if (c.way === "passing" && nextChord) {
    out.push(t("ui.reharmWhySplit", { chords: partsName(c.parts, ", ") }), t("ui.reharmWhyUp", { notes: [...c.parts.map((p) => root(p.chord, p.flat)), root(nextChord.chord, nextChord.flat)].join(", ") }));
  } else if (c.way === "borrowed") {
    const m = c.moved[0];
    out.push(m ? t("ui.reharmWhyTone", { from: pitchName(m[0], flat), to: pitchName(m[1], true) }) : t("ui.reharmWhyMinor"));
  }
  if (c.colors.length > 0) out.push(t("ui.reharmWhyColor", { notes: colorNotes(c) }));
  return out.join(" ");
}

/** 화음 밖의 멜로디 음과 그 화음에서의 이름: A(♭13), G(♯11) */
export const colorNotes = (c: ReharmCandidate): string => c.colors.map((x) => `${pitchName(x.pitch, c.parts[x.part]!.flat)}(${STEP_NAMES[x.step]})`).join(", ");
/** 부딪힌 멜로디 음 이름 (겹치는 이름은 한 번) */
export const clashNotes = (c: ReharmCandidate): string => [...new Set(c.colors.map((x) => pitchName(x.pitch, c.parts[x.part]!.flat)))].join(", ");
