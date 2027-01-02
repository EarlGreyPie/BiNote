import { cmp, type Marker, type PlayerTab, type Song } from "@mmlce/core";
import { isGpTechnique, type GpMark, type GpMarkKind, type MidiPart } from "@mmlce/midi";
import type { MessageKey } from "@mmlce/i18n";
import { CUSTOM_TUNING, isTuningName, stringsLetters, TUNINGS } from "./tunings";

/** 가져오기 창의 기타 프로 칸에 쓰는 셈과 글. t는 화면 언어로 옮기는 함수 (i18n.svelte.ts) */
type Say = (key: MessageKey, params?: Record<string, string | number>) => string;

/** "6줄 · 드롭 D (DADGBE) · 카포 2". 카포가 없으면 뺀다 */
export function tuningText(tab: PlayerTab, t: Say): string {
  const known = isTuningName(tab.tuning) ? TUNINGS[tab.tuning] : undefined;
  const strings = known?.strings ?? tab.strings ?? [];
  const name = known ? t(known.key) : tab.tuning === CUSTOM_TUNING ? `${t("ui.tuningCustom")} (${stringsLetters(strings)})` : tab.tuning;
  return [t("ui.gpStrings", { n: strings.length }), name, ...(tab.capo > 0 ? [t("ui.capoN", { n: tab.capo })] : [])].join(" · ");
}

export interface GpCounts {
  /** 주법 수 (알림은 빼고) */
  readonly total: number;
  /** 주법 종류마다의 수, 많은 순 */
  readonly kinds: readonly (readonly [GpMarkKind, number])[];
  readonly highFret: number;
  readonly overfull: number;
}

export function gpCounts(marks: readonly GpMark[]): GpCounts {
  const n = new Map<GpMarkKind, number>();
  for (const m of marks) n.set(m.kind, (n.get(m.kind) ?? 0) + 1);
  const kinds = [...n].filter(([kind]) => isGpTechnique(kind)).sort((a, b) => b[1] - a[1]);
  return { total: kinds.reduce((s, [, c]) => s + c, 0), kinds, highFret: n.get("highFret") ?? 0, overfull: n.get("overfull") ?? 0 };
}

/** 튜닝이나 카포가 다른 트랙을 한 연주자에 모았는지 (연주자는 튜닝 하나만 가진다) */
export function mixedTuning(parts: readonly MidiPart[], assign: Readonly<Record<string, string>>): boolean {
  const first = new Map<string, string>();
  return parts.some((part) => {
    const to = assign[part.id];
    if (!to || !part.tab) return false;
    const tab = JSON.stringify([part.tab.tuning, part.tab.capo, part.tab.strings]);
    if (!first.has(to)) first.set(to, tab);
    return first.get(to) !== tab;
  });
}

/** 주법을 자리마다 작업 메모 하나로. 트랙이 여럿이면 어느 트랙인지 앞에 적는다: "Lead: 벤딩, 슬라이드 / Bass: 슬랩" */
export function gpMarkMemos(marks: readonly GpMark[], parts: readonly MidiPart[], t: Say): Marker[] {
  const several = new Set(marks.map((m) => m.part)).size > 1;
  const nameOf = new Map(parts.map((p) => [p.id, p.name]));
  const spots: { at: Marker["at"]; by: Map<string, Set<string>> }[] = [];
  for (const m of marks.filter((x) => isGpTechnique(x.kind)).sort((a, b) => cmp(a.at, b.at))) {
    let spot = spots.at(-1);
    if (!spot || cmp(spot.at, m.at) !== 0) spots.push((spot = { at: m.at, by: new Map() }));
    if (!spot.by.has(m.part)) spot.by.set(m.part, new Set());
    spot.by.get(m.part)!.add(t(`ui.gpMark.${m.kind}` as MessageKey));
  }
  return spots.map((s, i) => ({
    id: `mark${i + 1}`,
    at: s.at,
    label: [...s.by].map(([part, names]) => (several ? `${nameOf.get(part) ?? part}: ` : "") + [...names].join(", ")).join(" / "),
    kind: "memo",
  }));
}

/** 파일의 줄을 그대로 가진 음 수. 주법으로 더해진 음은 빼고, 주법으로 바뀐 음은 바뀌기 전 음으로 센다 */
export function keptFrets(song: Song): number {
  const written = [...song.tracks, ...(song.made ?? []).flatMap((r) => r.before)].flatMap((x) => x.notes);
  return written.filter((n) => n.made === undefined && n.tabString !== undefined).length;
}
