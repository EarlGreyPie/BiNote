import { CHORD_KINDS, type ChordKind } from "./arpeggio.js";
import type { AccompChord } from "./chord-suggest.js";
import { keyScale } from "./key.js";
import type { ModeKey } from "./mode.js";

/**
 * 화음 음마다 역할(근음·3음·5음·7음·텐션)을 붙이고, 역할로 남길 음을 정한다 (실험실 accomp).
 * 음 이름만 다루고 높이는 정하지 않는다 (자리 놓기는 accomp.ts). 정해진 규칙만 쓴다
 */

/** 화음 종류에 더하는 텐션 */
export type Tension = "9" | "11" | "13" | "b9" | "#9" | "#11" | "b13";
export const TENSIONS: readonly Tension[] = ["9", "11", "13", "b9", "#9", "#11", "b13"];

/** 텐션마다 근음에서 반음 수 */
const TENSION_STEPS: Readonly<Record<Tension, number>> = { "9": 14, "11": 17, "13": 21, b9: 13, "#9": 15, "#11": 18, b13: 20 };

export type ToneRole = "root" | "third" | "fifth" | "seventh" | "tension";

export interface ChordTone {
  /** 음 이름 0~11 */
  readonly pc: number;
  /** 근음에서 반음 수 (9음은 14) */
  readonly step: number;
  readonly role: ToneRole;
  /** 화음의 성격을 정하는 변화된 5음 (dim·aug·m7♭5) */
  readonly vital?: boolean;
  /** 종류에 없는, 더한 텐션 */
  readonly tension?: Tension;
}

const pc = (x: number) => ((x % 12) + 12) % 12;

/** 음 이름의 역할. 넷째 음은 7음 자리다 (6화음의 6음, dim7의 감7음도). add9의 9음만 텐션 */
function roleOf(kind: ChordKind, i: number): ToneRole {
  if (i === 0) return "root";
  if (i === 1) return "third";
  if (i === 2) return "fifth";
  return kind === "add9" ? "tension" : "seventh";
}

/** 화음 음과 역할 (근음부터, 텐션은 선택한 차례). ♭13을 넣으면 반음으로 부딪히는 5음을 뺀다 */
export function chordTones(chord: Pick<AccompChord, "root" | "kind">, tensions: readonly Tension[] = []): ChordTone[] {
  const base: ChordTone[] = CHORD_KINDS[chord.kind].map((step, i) => {
    const role = roleOf(chord.kind, i);
    return { pc: pc(chord.root + step), step, role, ...(role === "fifth" && step !== 7 ? { vital: true } : {}) };
  });
  const used = new Set(base.map((t) => t.pc));
  const added: ChordTone[] = [];
  for (const tension of tensions) {
    const step = TENSION_STEPS[tension];
    const at = pc(chord.root + step);
    if (used.has(at)) continue;
    used.add(at);
    added.push({ pc: at, step, role: "tension", tension });
  }
  return [...base.filter((t) => t.role !== "fifth" || t.vital || !tensions.includes("b13")), ...added];
}

/**
 * 남길 순서대로 앞에서 count개. 근음은 베이스 트랙이 없을 때만 맨 앞이고, 있으면 맨 뒤다 (베이스가 친다).
 * 3음, 7음(6화음은 6음), 변화된 5음, 텐션, 5음 순서. 맨 뒤 음이 가장 덜 중요한 음이다 (접어 넣을 때 베이스 트랙에 적는다)
 */
export function pickTones(tones: readonly ChordTone[], count: number, hasBass: boolean): ChordTone[] {
  const rank = (t: ChordTone) => {
    if (t.role === "root") return hasBass ? 6 : 0;
    if (t.role === "third") return 1;
    if (t.role === "seventh") return 2;
    if (t.role === "tension") return 4;
    return t.vital ? 3 : 5;
  };
  return tones
    .map((t, i) => ({ t, i }))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i)
    .slice(0, count)
    .map((x) => x.t);
}

/** 조 안의 음 이름 (단조는 자연 단음계) */
export function diatonic(key: ModeKey): ReadonlySet<number> {
  const major = key.mode === "major" ? key.tonic : key.tonic + 3;
  return new Set(keyScale(0).map((s) => pc(s + major)));
}

/** 넣을 수 없는 텐션의 까닭: 이미 화음에 있음 / 그 역할의 화음 음보다 반음 위라 부딪힘 */
export type TensionBlock = { readonly reason: "has" } | { readonly reason: "clash"; readonly with: ToneRole; readonly pc: number; /** 대신 쓸 종류 */ readonly kind?: ChordKind; /** 대신 쓸 텐션 */ readonly tension?: Tension };

/** 7화음은 ♭9·♭13을 쓴다 (♭9는 근음과, ♭13은 5음과 반음이지만 5음을 뺀다) */
const DOMINANT: ReadonlySet<ChordKind> = new Set(["7", "7sus4"]);

/** 이 종류에 텐션을 넣을 수 없으면 그 까닭 */
export function tensionBlock(chord: Pick<AccompChord, "root" | "kind">, tension: Tension): TensionBlock | undefined {
  const at = pc(chord.root + TENSION_STEPS[tension]);
  const tones = chordTones(chord);
  if (tones.some((t) => t.pc === at)) return { reason: "has" };
  if (DOMINANT.has(chord.kind) && (tension === "b9" || tension === "b13")) return undefined;
  const hit = tones.find((t) => pc(t.pc + 1) === at);
  if (!hit) return undefined;
  const third = tension === "11" && hit.role === "third";
  return {
    reason: "clash",
    with: hit.role,
    pc: hit.pc,
    ...(third && chord.kind === "7" ? { kind: "7sus4" as const } : third && chord.kind === "major" ? { kind: "sus4" as const } : third && (chord.kind === "M7" || chord.kind === "6") ? { tension: "#11" as const } : {}),
  };
}

/** 텐션의 음 이름 */
export function tensionPitchClass(chord: Pick<AccompChord, "root">, tension: Tension): number {
  return pc(chord.root + TENSION_STEPS[tension]);
}

/** 텐션 자동: 종류마다 살펴보는 순서 */
const AUTO: Partial<Readonly<Record<ChordKind, readonly Tension[]>>> = {
  M7: ["9"],
  "6": ["9"],
  m7: ["9"],
  "7": ["13", "9", "b9"],
  "7sus4": ["9"],
  m7b5: ["11"],
};

/** 텐션 자동: 조 안의 음이고 화음 음보다 반음 위가 아닌 첫 텐션 하나 (7화음의 ♭9만 예외). 앞뒤 화음을 보지 않아 같은 조의 같은 화음은 늘 같다 */
export function autoTensions(chord: Pick<AccompChord, "root" | "kind">, key: ModeKey): Tension[] {
  const scale = diatonic(key);
  const found = AUTO[chord.kind]?.find((t) => scale.has(tensionPitchClass(chord, t)) && !tensionBlock(chord, t));
  return found ? [found] : [];
}

/** 창의 텐션 기본값 */
export type TensionDefault = "none" | "auto";

/** 화음에 실제로 넣을 텐션: 직접 선택한 것이 먼저, 없으면 창의 기본값. 부딪히는 텐션은 넣지 않는다 */
export function tensionsOf(chord: AccompChord, fallback: TensionDefault, key: ModeKey | undefined): Tension[] {
  const want = chord.tensions ?? fallback;
  if (want === "none") return [];
  if (want === "auto") return key ? autoTensions(chord, key) : [];
  return want.filter((t) => !tensionBlock(chord, t));
}
