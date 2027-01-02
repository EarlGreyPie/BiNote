import type { ChordKind } from "./arpeggio.js";
import { beatStrength, chordPitchClasses, CHORD_SCORE, halfBarMeter, type AccompChord } from "./chord-suggest.js";
import { chordTones, diatonic } from "./chord-tones.js";
import { barAt, barBounds, meterAt, meterGrid } from "./meter.js";
import type { ModeKey } from "./mode.js";
import type { Note, TimeSigEvent } from "./model.js";
import { add, cmp, mul, rat, sub, type Rat } from "./rat.js";

/**
 * 화음 바꾸기 (실험실 reharm, 설계_화음_바꾸기.md 5절): 지금 화음 자리에 쓸 수 있는 다른 화음을 낸다.
 * 여섯 종류의 규칙으로 후보를 내고 멜로디와 견주어 단계를 정한다. AI와 무작위 없이 정해진 규칙만 써서 같은 입력이면 늘 같은 결과다.
 * 결과만 계산하고 곡은 바꾸지 않는다 (반주를 바꾸는 것은 accomp-amend.ts와 reharm-move.ts)
 */

/** 후보 종류 (목록 순서). direct = 직접 선택한 화음 */
export const REHARM_WAYS = ["diatonic", "secondary", "twoFive", "tritone", "passing", "borrowed", "direct"] as const;
export type ReharmWay = (typeof REHARM_WAYS)[number];

/** 멜로디와의 단계: 잘 맞음 / 무난함 / 색이 강함 / 부딪힘 */
export type ReharmFit = "good" | "fair" | "strong" | "clash";
const FIT_ORDER: readonly ReharmFit[] = ["good", "fair", "strong", "clash"];
const worse = (a: ReharmFit, b: ReharmFit) => (FIT_ORDER.indexOf(b) > FIT_ORDER.indexOf(a) ? b : a);

/**
 * 근음에서 멜로디 음까지 반음 수마다의 단계 (화음 음은 잘 맞음이라 적지 않는다). 여기에 없는 음은 부딪힘이다.
 * 이론 자료로 잡은 시작 값이다. 실제 곡으로 맞춘다
 */
export const REHARM_FIT: Readonly<Record<ChordKind, { readonly fair: readonly number[]; readonly strong: readonly number[] }>> = {
  "7": { fair: [2, 9], strong: [1, 3, 6, 8] },
  M7: { fair: [2, 9], strong: [6] },
  "6": { fair: [2], strong: [6, 11] },
  m7: { fair: [2, 5, 9], strong: [] },
  m6: { fair: [2, 5, 11], strong: [] },
  m7b5: { fair: [2, 5], strong: [8] },
  dim7: { fair: [2, 5, 8, 11], strong: [] },
  "7sus4": { fair: [2, 9], strong: [] },
  major: { fair: [2, 9], strong: [] },
  minor: { fair: [2, 5, 10], strong: [] },
  // 후보로는 나오지 않고 직접 선택할 때만 쓰는 종류
  dim: { fair: [2, 5, 10], strong: [8] },
  aug: { fair: [2, 10], strong: [6] },
  sus4: { fair: [2, 9, 10], strong: [] },
  sus2: { fair: [5, 9, 10], strong: [] },
  add9: { fair: [9], strong: [6, 11] },
};

/** 후보의 한 조각. 반으로 나누는 후보는 둘이다 */
export interface ReharmPart {
  readonly start: Rat;
  readonly end: Rat;
  readonly chord: AccompChord;
  /** 내림표로 적는지 */
  readonly flat: boolean;
}

/** 화음 밖의 멜로디 음 하나 (가장 나쁜 단계의 처음 음) */
export interface ReharmColor {
  readonly pitch: number;
  /** 그 화음의 근음에서 반음 수 */
  readonly step: number;
  readonly fit: ReharmFit;
  /** 몇째 조각의 것인지 */
  readonly part: number;
}

export interface ReharmCandidate {
  readonly way: ReharmWay;
  readonly parts: readonly ReharmPart[];
  readonly fit: ReharmFit;
  /** fit을 정한 멜로디 음 (음이름마다 하나, 자리 순서). 잘 맞으면 빈 목록 */
  readonly colors: readonly ReharmColor[];
  /** 지금 화음과 겹치는 음이름 (diatonic) */
  readonly shared: readonly number[];
  /** 지금 화음에서 달라지는 음이름 [전, 후] (borrowed에서 근음이 같을 때) */
  readonly moved: readonly (readonly [number, number])[];
}

export interface ReharmInput {
  readonly timeSig: readonly TimeSigEvent[];
  readonly start: Rat;
  readonly end: Rat;
  /** 지금 화음 */
  readonly chord: AccompChord;
  /** 바로 이어지는 다음 칸의 화음 */
  readonly next?: AccompChord | undefined;
  readonly key: ModeKey;
  /** 조를 내림표로 적는지 */
  readonly flat: boolean;
  readonly melody: readonly Note[];
}

const pc = (x: number) => ((x % 12) + 12) % 12;
const TRIADS: ReadonlySet<ChordKind> = new Set(["major", "minor", "dim", "aug", "sus4", "sus2", "add9"]);
const MINOR: ReadonlySet<ChordKind> = new Set(["minor", "m7", "m6", "m7b5"]);
const triadOf = (c: AccompChord) => chordPitchClasses(c).slice(0, 3);
const same = (a: AccompChord, b: AccompChord) => pc(a.root) === pc(b.root) && a.kind === b.kind;

/** 후보로 낼 조 안의 화음 (7화음과 m7♭5, 감3화음은 뺀다) */
function diatonicChords(key: ModeKey, triad: boolean): AccompChord[] {
  const scale = [...diatonic(key)].sort((a, b) => pc(a - key.tonic) - pc(b - key.tonic));
  const at = (i: number) => scale[i % 7]!;
  return scale.flatMap((root, i) => {
    const third = pc(at(i + 2) - root);
    const fifth = pc(at(i + 4) - root);
    const seventh = pc(at(i + 6) - root);
    if (fifth !== 7) return [];
    if (triad) return [{ root, kind: third === 4 ? "major" : "minor" } as AccompChord];
    if (third === 4 && seventh === 10) return [];
    return [{ root, kind: third === 4 ? "M7" : "m7" } as AccompChord];
  });
}

/** 조 안의 화음인지: 음이 모두 조 안이거나, 단조의 V와 V7 */
function inKey(chord: AccompChord, key: ModeKey): boolean {
  const scale = diatonic(key);
  if (chordPitchClasses(chord).every((p) => scale.has(p))) return true;
  return key.mode === "minor" && pc(chord.root - key.tonic) === 7 && (chord.kind === "major" || chord.kind === "7");
}

/** 멜로디와 견줄 음: 박 머리에서 시작하거나 한 박 이상 이어지는 음 (화음 반주 넣기의 부딪히는 음 피하기와 같다) */
export function strongMelody(melody: readonly Note[], timeSig: readonly TimeSigEvent[]): Note[] {
  return melody.filter((m) => beatStrength(timeSig, m.start) > CHORD_SCORE.strength.off || cmp(m.dur, meterGrid(meterAt(timeSig, m.start)).beat) >= 0);
}

/** 꽉 찬 한 마디이고 반으로 나눌 수 있는 박자면 그 가운데 자리 */
export function reharmHalf(timeSig: readonly TimeSigEvent[], start: Rat, end: Rat): Rat | undefined {
  const [from, to] = barBounds(timeSig, barAt(timeSig, start));
  const sig = meterAt(timeSig, from);
  const whole = meterGrid(sig).measure;
  if (cmp(from, start) !== 0 || cmp(to, end) !== 0 || cmp(sub(to, from), whole) !== 0 || !halfBarMeter(sig)) return undefined;
  return add(from, mul(whole, rat(1, 2)));
}

/** 조각마다 멜로디와 견준 단계와 그 단계를 정한 멜로디 음. 지금 화음(now)을 그대로 두는 절반은 달라지는 것이 없으므로 보지 않는다 */
export function reharmFit(parts: readonly ReharmPart[], melody: readonly Note[], timeSig: readonly TimeSigEvent[], now?: AccompChord): { fit: ReharmFit; colors: ReharmColor[] } {
  const strong = strongMelody(melody, timeSig).sort((a, b) => cmp(a.start, b.start));
  let fit: ReharmFit = "good";
  const all: ReharmColor[] = [];
  parts.forEach((p, part) => {
    if (now && same(p.chord, now)) return;
    const tones = new Set(chordTones(p.chord, Array.isArray(p.chord.tensions) ? p.chord.tensions : []).map((t) => t.pc));
    const table = REHARM_FIT[p.chord.kind];
    for (const n of strong) {
      if (cmp(n.start, p.end) >= 0 || cmp(add(n.start, n.dur), p.start) <= 0 || tones.has(pc(n.pitch))) continue;
      const step = pc(n.pitch - p.chord.root);
      const f: ReharmFit = table.fair.includes(step) ? "fair" : table.strong.includes(step) ? "strong" : "clash";
      fit = worse(fit, f);
      if (!all.some((c) => c.part === part && c.step === step)) all.push({ pitch: n.pitch, step, fit: f, part });
    }
  });
  return { fit, colors: all.filter((c) => c.fit === fit) };
}

/** 직접 선택한 화음도 같은 모양의 후보로 */
export function reharmDirect(chord: AccompChord, input: ReharmInput): ReharmCandidate {
  const parts = [{ start: input.start, end: input.end, chord, flat: input.flat }];
  return { way: "direct", parts, ...reharmFit(parts, input.melody, input.timeSig), shared: [], moved: [] };
}

/**
 * 지금 칸에 쓸 수 있는 후보 전부 (부딪히는 것도 fit "clash"로 함께). 잘 맞음, 무난함, 색이 강함, 부딪힘 순서이고
 * 같은 단계에서는 종류 순서다. 같은 화음이 두 종류에서 나오면 앞 종류만 남긴다
 */
export function reharmCandidates(input: ReharmInput): ReharmCandidate[] {
  const { chord: now, next, key, start, end, timeSig, flat } = input;
  const triad = TRIADS.has(now.kind);
  const half = reharmHalf(timeSig, start, end);
  const root = pc(now.root);
  const raw: { way: ReharmWay; chords: readonly { chord: AccompChord; flat: boolean }[]; shared?: number[]; moved?: (readonly [number, number])[] }[] = [];
  const one = (way: ReharmWay, chord: AccompChord, asFlat = flat, more: { shared?: number[]; moved?: (readonly [number, number])[] } = {}) => raw.push({ way, chords: [{ chord, flat: asFlat }], ...more });

  if (inKey(now, key)) {
    const mine = triadOf(now);
    for (const c of diatonicChords(key, triad)) {
      const shared = triadOf(c).filter((p) => mine.includes(p));
      if (c.root !== root && shared.length >= 2) one("diatonic", c, flat, { shared });
    }
  }
  if (next && inKey(next, key) && next.kind !== "m7b5" && next.kind !== "dim") one("secondary", { root: pc(next.root + 7), kind: "7" });
  if (now.kind === "7" && half)
    raw.push({ way: "twoFive", chords: [{ chord: { root: pc(root + 7), kind: next && MINOR.has(next.kind) ? "m7b5" : "m7" }, flat }, { chord: now, flat }] });
  if (now.kind === "7" && next && pc(next.root) === pc(root + 5)) one("tritone", { root: pc(root + 6), kind: "7" }, true);
  if (next && pc(next.root) === pc(root + 2) && half) raw.push({ way: "passing", chords: [{ chord: now, flat }, { chord: { root: pc(root + 1), kind: "dim7" }, flat: false }] });
  if (key.mode === "major") {
    if (root === pc(key.tonic + 5) && (now.kind === "major" || now.kind === "M7" || now.kind === "6" || now.kind === "add9")) {
      const third: readonly [number, number] = [pc(root + 4), pc(root + 3)];
      one("borrowed", { root, kind: triad ? "minor" : "m6" }, flat, { moved: [third] });
      // ♭VII은 조 밖의 근음이라 늘 내림표로 적는다 (다장조의 B♭7)
      one("borrowed", { root: pc(key.tonic + 10), kind: triad ? "major" : "7" }, true);
    }
    if (root === pc(key.tonic + 2) && (now.kind === "minor" || now.kind === "m7" || now.kind === "m6")) one("borrowed", { root, kind: triad ? "dim" : "m7b5" }, flat, { moved: [[pc(root + 7), pc(root + 6)]] });
  }

  const out: ReharmCandidate[] = [];
  for (const r of raw) {
    if (r.chords.length === 1 && same(r.chords[0]!.chord, now)) continue;
    if (out.some((o) => o.parts.length === r.chords.length && o.parts.every((p, i) => same(p.chord, r.chords[i]!.chord)))) continue;
    const parts = r.chords.map((c, i) => ({ start: i === 0 ? start : half!, end: i === r.chords.length - 1 ? end : half!, ...c }));
    out.push({ way: r.way, parts, ...reharmFit(parts, input.melody, timeSig, now), shared: r.shared ?? [], moved: r.moved ?? [] });
  }
  return out.map((c, i) => ({ c, i })).sort((a, b) => FIT_ORDER.indexOf(a.c.fit) - FIT_ORDER.indexOf(b.c.fit) || a.i - b.i).map((x) => x.c);
}
