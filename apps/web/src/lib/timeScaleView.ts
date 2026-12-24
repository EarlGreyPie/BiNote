import { barBeatAt, bpmAt, cmp, meterMap, normalizeTempo, rat, type GameProfile, type Rat, type Song } from "@mmlce/core";
import { measureTracks, scaledTempo, scoreEnd, tiedUnits, timeScalePlan, TIME_SCALES, type ShortPiece, type TempoSpan, type TimeScaleFactor, type TimeScalePlan } from "@mmlce/mml";
import type { MessageKey, Params } from "@mmlce/i18n";
import { brokenRewrittenTracks, tempoConvertFailedText } from "./tempoConvert";
import { stepGrid } from "./tuplet";

/**
 * 박자 두 배·반으로 바꾸기 창에 보일 숫자와 글 (실험실 timeScale). 적용할 곡과 같은 계획(plan) 하나에서 뽑으므로
 * 창에 보인 것과 결과가 다르지 않다. 화면 상태는 모두 받아서 쓴다
 */
type Translate = (key: MessageKey, params?: Params) => string;

export interface TimeScaleInput {
  readonly song: Song;
  readonly factor: TimeScaleFactor;
  readonly spans: readonly TempoSpan[];
  readonly profile: GameProfile;
  /** 지금 격자 (1/이 수)와 쓸 수 있는 격자 한도 */
  readonly division: number;
  readonly gridLimit: GameProfile["length"];
  readonly hasReference: boolean;
  /** 악보책 나누기에 고정한 자리가 있는지 */
  readonly hasFixedCut: boolean;
}

export interface TimeScaleView {
  readonly factor: TimeScaleFactor;
  readonly before: Song;
  readonly plan?: TimeScalePlan;
  /** 바꿀 수 없는 까닭 (짧아지는 음은 short로 따로) */
  readonly blocked?: string;
  readonly rows: readonly { readonly label: string; readonly value: string; readonly warn?: boolean }[];
  /** 확인이 필요한 줄, 알아 둘 줄 */
  readonly warnings: readonly string[];
  readonly hints: readonly string[];
  readonly short: readonly ShortPiece[];
  readonly shortRows: readonly string[];
  /** 목록에 적지 않은 나머지 */
  readonly shortMore: number;
  /** 음이 지금 격자보다 촘촘한 자리에 놓이면 바꿀 격자 */
  readonly grid?: number;
}

/** 짧아지는 곳을 몇 곳까지 적나 */
const SHOWN = 5;
const PLAIN = [4, 8, 16, 32] as const;

const frac = (r: Rat) => `${r.n}/${r.d}`;
const join = (parts: readonly string[]) => parts.join(" ");

/** 라디오 옆 예시: 곡에서 가장 많은 음 길이와 첫 템포. 계획을 세우지 않아 바로 나온다 */
export function timeScaleExample(song: Song, factor: TimeScaleFactor, t: Translate): string {
  const counts = PLAIN.map((d) => song.tracks.reduce((sum, tr) => sum + tr.notes.filter((n) => n.dur.n === 1 && n.dur.d === d).length, 0));
  const most = Math.max(...counts);
  const from = most > 0 ? PLAIN[counts.indexOf(most)]! : 8;
  const bpm = bpmAt(normalizeTempo(song.tempo), rat(0));
  return t("ui.timeScaleExample", { from, to: factor === "double" ? from / 2 : from * 2, bpm, next: scaledTempo(bpm, TIME_SCALES[factor]) });
}

/** 템포 바뀜을 한 줄로 (t120 → t240, 여러 값이면 t100-t130 → t200-t260) */
export function timeScaleTempoText(plan: TimeScalePlan): string {
  const range = (list: readonly number[]) => {
    const min = Math.min(...list);
    const max = Math.max(...list);
    return min === max ? `t${min}` : `t${min}-t${max}`;
  };
  return `${range(plan.tempo.map((x) => x.bpm))} → ${range(plan.tempo.map((x) => x.to))}`;
}

/** 전에는 격자 칸에 있던 음이 바꾼 뒤 칸 사이로 가면 한 단계 촘촘한 격자 (반으로 줄일 때만) */
function finerGrid(plan: TimeScalePlan, { song, factor, division, gridLimit }: TimeScaleInput): number | undefined {
  const { move } = plan;
  if (factor !== "half" || !move) return undefined;
  const on = (at: Rat) => division % at.d === 0;
  return song.tracks.some((tr) => tr.notes.some((n) => on(n.start) && !on(move(n.start)))) ? stepGrid(division, "half", gridLimit) : undefined;
}

export function timeScaleView(input: TimeScaleInput, t: Translate): TimeScaleView {
  const { song, factor, spans, profile } = input;
  const empty = { factor, before: song, rows: [], warnings: [], hints: [], short: [], shortRows: [], shortMore: 0 };
  let plan: TimeScalePlan;
  try {
    plan = timeScalePlan(song, factor, spans, { loose: true });
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return { ...empty, blocked: t("ui.rangeEdit") };
  }
  if (plan.failed.length > 0) return { ...empty, plan, blocked: tempoConvertFailedText(song, plan.failed, profile.length.max, t) };
  if (!plan.song) return { ...empty, plan, blocked: t("ui.timeScaleNoBars") };
  const after = plan.song;
  const broken = brokenRewrittenTracks(song, after);
  if (broken.length > 0) return { ...empty, plan, blocked: t("ui.outputTempoConvertBroken", { names: broken.join(", ") }) };

  const name = (id: string) => song.tracks.find((tr) => tr.id === id)?.name || id;
  const inSpans = (at: Rat) => spans.some(([from, to]) => cmp(at, from) >= 0 && (to === undefined || cmp(at, to) < 0));
  const total = song.tracks.reduce((sum, tr) => sum + tiedUnits(tr.notes).filter((unit) => inSpans(unit[0]!.start)).length, 0);
  const shortNotes = plan.short.filter((s) => s.kind === "n").length;
  const rests = plan.short.length - shortNotes;

  const was = measureTracks(song, profile);
  const now = measureTracks(after, profile);
  const longest = (m: typeof was) => Math.max(0, ...[...m.values()].map((x) => x.chars));
  const over = [...now].filter(([id, m]) => m.chars > m.limit && (was.get(id)?.chars ?? 0) <= m.limit);

  const rows = [
    { label: t("ui.timeScaleTempo"), value: timeScaleTempoText(plan) },
    { label: t("ui.timeScaleBars"), value: t("ui.timeScaleBarsValue", { before: plan.bars.before, after: plan.bars.after }) },
    { label: t("ui.timeScaleNotes"), value: t(rests > 0 ? "ui.timeScaleNotesRests" : "ui.timeScaleNotesValue", { total, n: shortNotes, rests }), warn: plan.short.length > 0 },
    { label: t("ui.timeScaleChars"), value: t("ui.timeScaleCharsValue", { before: longest(was), after: longest(now) }) },
  ];

  const warnings: string[] = [];
  const scale = TIME_SCALES[factor];
  const rounded = new Map(plan.tempo.filter((x) => !x.exact).map((x) => [x.bpm, x.to]));
  if (rounded.size > 0) {
    const list = [...rounded].map(([bpm, to]) => `t${bpm} → t${to} (${(Math.abs((to * scale.d) / (bpm * scale.n) - 1) * 100).toFixed(1)}%)`);
    warnings.push(join([t("ui.timeScaleRounded", { list: list.join(", ") }), ...(input.hasReference ? [t("ui.timeScaleReference")] : [])]));
  }
  const out = plan.tempo.filter((x) => !x.inRange).length;
  if (out > 0) warnings.push(t("ui.tempoChangeOut", { n: out, min: profile.tempo.min, max: profile.tempo.max }));
  if (plan.bars.partial.length > 0) warnings.push(t("ui.timeScalePartial", { bars: plan.bars.partial.join(", ") }));
  if (over.length > 0) warnings.push(t("ui.timeScaleOver", { list: over.map(([id, m]) => `${name(id)} ${m.chars}/${m.limit}`).join(", ") }));

  const hints: string[] = [];
  if (plan.shift) {
    // 구간 끝에서 마디를 새로 시작하므로 뒤 마디 번호는 구간 안 마디 수가 달라진 만큼 밀린다
    const n = plan.bars.after - plan.bars.before;
    hints.push(n === 0 ? t("ui.timeScaleShiftSame") : t(n > 0 ? "ui.timeScaleShiftLater" : "ui.timeScaleShiftEarlier", { n: Math.abs(n) }));
  }
  // 3/4, 6/8처럼 한 마디 박 수가 2로만 나뉘지 않으면 바꾼 뒤 묶이는 박이 달라져 보인다
  const songEnd = scoreEnd(song.tracks, undefined, profile.length);
  if (spans.some(([from, to]) => meterMap(song.timeSig).bars(from, to ?? songEnd).some((b) => !Number.isInteger(Math.log2(b.sig.beats))))) hints.push(t("ui.timeScaleMeter"));
  if (input.hasFixedCut) hints.push(t("ui.timeScaleFixed"));
  hints.push(t("ui.timeScaleRewrite"));

  const shortRows = plan.short.slice(0, SHOWN).map((s) => {
    const { bar, beat } = barBeatAt(song.timeSig, s.at);
    return t(s.kind === "n" ? "ui.timeScaleShortNote" : "ui.timeScaleShortRest", {
      track: name(s.trackId),
      bar,
      beat: Number.isInteger(beat) ? beat : beat.toFixed(2),
      was: frac(s.was),
      len: frac(s.len),
    });
  });
  const grid = finerGrid(plan, input);
  return { factor, before: song, plan, rows, warnings, hints, short: plan.short, shortRows, shortMore: plan.short.length - shortRows.length, ...(grid ? { grid } : {}) };
}

/** 적용 알림 */
export function timeScaleDoneText(view: TimeScaleView, t: Translate): string {
  const { plan } = view;
  if (!plan) return "";
  const parts = [t(view.factor === "double" ? "ui.timeScaleDoneDouble" : "ui.timeScaleDoneHalf", { tempo: timeScaleTempoText(plan), before: plan.bars.before, after: plan.bars.after })];
  if (view.grid) parts.push(t("ui.timeScaleDoneGrid", { n: view.grid }));
  if (view.short.length > 0) parts.push(t("ui.timeScaleDoneLoose", { n: view.short.length }));
  return parts.join(" · ");
}
