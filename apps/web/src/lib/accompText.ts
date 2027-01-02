import { barAt, barBounds, chordName, div, flatKey, meterAt, meterGrid, modeKeyName, sub, TENSION_NAMES, toFloat, type AccompCellResult, type ChordKind, type ModeKey, type TimeSigEvent } from "@mmlce/core";
import type { AccompVoice } from "./accompPlan";
import { t } from "./i18n.svelte";

/** 화음 반주 넣기 창과 화음 바꾸기 창이 같이 쓰는 글: 음 이름, 조 이름, 멜로디와 부딪힌 이유 */

export const pitchName = (pc: number, flat: boolean): string => chordName({ root: ((pc % 12) + 12) % 12, kind: "major" }, flat);

/** 근음에서 반음 수 → 몇 음인지 */
export function roleName(root: number, kind: ChordKind, pc: number): string {
  const step = (((pc - root) % 12) + 12) % 12;
  if (step === 0) return t("ui.accompRoleRoot");
  const n = step === 9 ? (kind === "dim7" ? 7 : 6) : [1, 2, 2, 3, 3, 4, 5, 5, 5, 6, 7, 7][step]!;
  return t("ui.accompRoleNth", { n: kind === "add9" && step === 2 ? 9 : n });
}

/** 반주 음이 멜로디와 반음으로 부딪힌 이유. noteFlat = 음 이름, chordFlat = 화음 이름을 내림표로 */
export function accompClashText(r: AccompCellResult, timeSig: readonly TimeSigEvent[], noteFlat: boolean, chordFlat: boolean): string | undefined {
  const c = r.clash;
  const chord = r.from ?? r.chord;
  if (!c || !chord) return undefined;
  const bar = barAt(timeSig, c.at);
  const beat = Math.floor(toFloat(div(sub(c.at, barBounds(timeSig, bar)[0]), meterGrid(meterAt(timeSig, c.at)).beat)) + 1e-9) + 1;
  const key = c.fix === "chord" ? "ui.accompClashChord" : c.fix === "omit" ? "ui.accompClashOmit" : "ui.accompClashNone";
  return t(key, {
    bar,
    beat,
    note: pitchName(c.melody, noteFlat),
    tone: pitchName(c.pc, noteFlat),
    chord: chordName(chord, chordFlat),
    role: c.tension ? t("ui.accompRoleNth", { n: TENSION_NAMES[c.tension] }) : roleName(chord.root, chord.kind, c.pc),
    to: r.chord ? chordName(r.chord, chordFlat) : "",
  });
}

/** 넣으면 게임에서 음이 빠질 자리와 아슬아슬한 자리 (화음 반주 넣기와 화음으로 시작이 같은 한 줄) */
export const accompVoiceText = (v: AccompVoice): string => t("ui.accompVoice", { drop: v.drop, near: v.near });

// ── 조 고르기 ──
export const KEY_OPTIONS: readonly ModeKey[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].flatMap((tonic) => [
  { tonic, mode: "major" as const },
  { tonic, mode: "minor" as const },
]);
export const keyValue = (k: ModeKey | undefined): string => (k ? `${k.tonic}:${k.mode}` : "auto");
export function parseKey(value: string): ModeKey | undefined {
  if (value === "auto") return undefined;
  const [tonic, mode] = value.split(":");
  return { tonic: Number(tonic), mode: mode === "minor" ? "minor" : "major" };
}
export const keyLabel = (k: ModeKey): string => t(k.mode === "major" ? "ui.accompKeyMajor" : "ui.accompKeyMinor", { name: modeKeyName(k, flatKey(k)) });
