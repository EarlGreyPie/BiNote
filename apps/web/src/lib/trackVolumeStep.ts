import { changeVolumes, headBars, quietestVolume, volumeSpan, type BarRange, type GameProfile, type HeadBar, type Note, type TimeSigEvent, type Track } from "@mmlce/core";

/**
 * 트랙 볼륨 v를 창 없이 바로 ±1 (1.1.5-beta.1). 트랙 메뉴 맨 위, 믹서 줄, 트랙별 볼륨 패널, 살펴보기 칸, 단축키가 모두 이 셈 하나를 쓴다.
 * 트랙별 볼륨(listenMix.ts, dB)과 달리 곡의 v를 바꾼다: MML·게임에 들어가고 실행 취소 한 칸
 */

/** "track" 이 트랙만, "score" 이 트랙이 든 악보의 모든 트랙, "instrument" 이 트랙과 같은 악기를 내는 모든 트랙(악보가 달라도), "song" 곡 전체, "together" 함께 선택한 트랙(편집 중인 트랙과 Ctrl+클릭·트랙 메뉴로 더한 트랙) */
export type VolumeStepScope = "track" | "score" | "instrument" | "song" | "together";

export interface VolumeStepOutcome {
  /** 범위 끝(v최대, 내릴 때는 소리 나는 가장 작은 v)에서 멈춘 소리 수 */
  readonly clamped: number;
  readonly edge: number;
}

/** −/+ 묶음(TrackVolumeStep.svelte)이 부르는 곳. 늘 지금 곡을 본다 */
export interface VolumeStepper {
  tracks(scope: VolumeStepScope, trackId: string): readonly Track[];
  /** 범위에 든 잠근 트랙 이름 ("a, b"). 하나라도 있으면 묶음을 막는다. 없으면 빈 글 */
  lockedNames(scope: VolumeStepScope, trackId: string): string;
  /** 소리 나는 가장 작은 v. 모든 음이 이보다 작으면(소리 없음) 묶음을 막는다 */
  quietest(): number;
  /** 범위에 든 소리의 v 범위. 음이 없으면 undefined */
  span(scope: VolumeStepScope, trackId: string): Span;
  step(scope: VolumeStepScope, trackId: string, by: number): VolumeStepOutcome | undefined;
}

/** 선택한 마디(반복 구간이 걸친 마디) 안에서 시작하는 소리만 바꾸는 묶음. tracks는 그런 소리가 있는 트랙만 준다 */
export interface BarVolumeStepper extends VolumeStepper {
  /** 그 마디에서 시작하는 소리 수 (& 사슬은 하나) */
  count(scope: VolumeStepScope, trackId: string): number;
}

export interface VolumeStepPlan extends VolumeStepOutcome {
  /** 바뀌는 트랙만 */
  readonly changes: { trackId: string; notes: Note[] }[];
}

/**
 * 트랙마다 모든 소리의 v를 차이를 지킨 채 by만큼. 소리 없는 음(v0)은 건드리지 않는다.
 * picked(트랙 id → 음 id)를 주면 그 소리만 바꾼다 (선택한 마디)
 */
export function planVolumeStep(
  tracks: readonly Track[],
  by: number,
  profile: Pick<GameProfile, "volume" | "volumeCurve"> & Partial<Pick<GameProfile, "tieBendLimit">>,
  picked?: ReadonlyMap<string, ReadonlySet<string>>,
): VolumeStepPlan {
  let clamped = 0;
  const changes = tracks.flatMap((track) => {
    const r = changeVolumes(track.notes, { kind: "shift", by, keepSilent: true }, profile, picked && (picked.get(track.id) ?? new Set()));
    clamped += r.clamped;
    return r.changed > 0 ? [{ trackId: track.id, notes: r.notes }] : [];
  });
  return { changes, clamped, edge: by > 0 ? profile.volume.max : quietestVolume(profile) };
}

export type Span = readonly [number, number] | undefined;
/** 음 목록은 바뀔 때 새로 만들어지므로 목록마다 한 번만 센다 (믹서가 모든 트랙을 함께 보인다) */
const spans = [new WeakMap<readonly Note[], { readonly span: Span }>(), new WeakMap<readonly Note[], { readonly span: Span }>()] as const;

/** 트랙들 소리의 v 범위. 음이 없으면 undefined */
export function tracksVolumeSpan(tracks: readonly Track[], joins: boolean): Span {
  let out: Span;
  const known = spans[joins ? 0 : 1];
  for (const { notes } of tracks) {
    let got = known.get(notes);
    if (!got) known.set(notes, (got = { span: volumeSpan(notes, undefined, joins) }));
    out = widen(out, got.span);
  }
  return out;
}

const widen = (a: Span, b: Span): Span => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.max(a[1], b[1])]);

/** 음 목록마다 소리가 시작하는 마디를 한 번만 세어 둔다. 마디 선택이 바뀔 때는 숫자만 견준다 */
const bars = new WeakMap<readonly Note[], { readonly timeSig: readonly TimeSigEvent[]; readonly joins: boolean; readonly heads: readonly HeadBar[] }>();

/** 트랙 하나에서 마디 [첫, 끝] 안에서 시작하는 소리의 수와 v 범위 (볼륨 일괄 조정의 "선택 마디만"이 바꾸는 소리와 같다) */
export function barSounds(notes: readonly Note[], timeSig: readonly TimeSigEvent[], [first, last]: BarRange, joins: boolean): { readonly count: number; readonly span: Span } {
  let got = bars.get(notes);
  if (!got || got.timeSig !== timeSig || got.joins !== joins) bars.set(notes, (got = { timeSig, joins, heads: headBars(notes, timeSig, joins) }));
  let count = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const h of got.heads) {
    if (h.bar < first || h.bar > last) continue;
    count++;
    if (h.vol < lo) lo = h.vol;
    if (h.vol > hi) hi = h.vol;
  }
  return { count, span: count > 0 ? [lo, hi] : undefined };
}

/** 트랙들의 barSounds를 모은 것 */
export function tracksBarSounds(tracks: readonly Track[], timeSig: readonly TimeSigEvent[], range: BarRange, joins: boolean): { readonly count: number; readonly span: Span } {
  let count = 0;
  let span: Span;
  for (const { notes } of tracks) {
    const s = barSounds(notes, timeSig, range, joins);
    count += s.count;
    span = widen(span, s.span);
  }
  return { count, span };
}

/** "v5-v12", 모두 같으면 "v8", 음이 없으면 "-" */
export function volumeSpanText(span: Span): string {
  return !span ? "-" : span[0] === span[1] ? `v${span[0]}` : `v${span[0]}-v${span[1]}`;
}
