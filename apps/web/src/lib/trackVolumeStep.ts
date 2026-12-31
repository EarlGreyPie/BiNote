import { changeVolumes, quietestVolume, volumeSpan, type GameProfile, type Note, type Track } from "@mmlce/core";

/**
 * 트랙 볼륨 v를 창 없이 바로 ±1 (1.1.5-beta.1). 트랙 메뉴 맨 위, 믹서 줄, 트랙별 볼륨 패널, 살펴보기 칸, 단축키가 모두 이 셈 하나를 쓴다.
 * 트랙별 볼륨(listenMix.ts, dB)과 달리 곡의 v를 바꾼다: MML·게임에 들어가고 실행 취소 한 칸
 */

/** "track" 이 트랙만, "score" 이 트랙이 든 악보의 모든 트랙 */
export type VolumeStepScope = "track" | "score";

export interface VolumeStepOutcome {
  /** 범위 끝(v최대, 내릴 때는 소리 나는 가장 작은 v)에서 멈춘 소리 수 */
  readonly clamped: number;
  readonly edge: number;
}

/** −/+ 묶음(TrackVolumeStep.svelte)이 부르는 곳. 늘 지금 곡을 본다 */
export interface VolumeStepper {
  tracks(scope: VolumeStepScope, trackId: string): readonly Track[];
  /** 범위에 잠근 트랙이 하나라도 있는지 (있으면 묶음을 막는다) */
  locked(scope: VolumeStepScope, trackId: string): boolean;
  /** 소리 나는 가장 작은 v. 모든 음이 이보다 작으면(소리 없음) 묶음을 막는다 */
  quietest(): number;
  /** 높이가 다른 음의 &가 이어지는 게임인지 (joinsPitches). 아니면(PC) 그런 음은 따로 센다 */
  joins(): boolean;
  step(scope: VolumeStepScope, trackId: string, by: number): VolumeStepOutcome | undefined;
}

export interface VolumeStepPlan extends VolumeStepOutcome {
  /** 바뀌는 트랙만 */
  readonly changes: { trackId: string; notes: Note[] }[];
}

/** 트랙마다 모든 소리의 v를 차이를 지킨 채 by만큼. 소리 없는 음(v0)은 건드리지 않는다 */
export function planVolumeStep(tracks: readonly Track[], by: number, profile: Pick<GameProfile, "volume" | "volumeCurve">): VolumeStepPlan {
  let clamped = 0;
  const changes = tracks.flatMap((track) => {
    const r = changeVolumes(track.notes, { kind: "shift", by, keepSilent: true }, profile);
    clamped += r.clamped;
    return r.changed > 0 ? [{ trackId: track.id, notes: r.notes }] : [];
  });
  return { changes, clamped, edge: by > 0 ? profile.volume.max : quietestVolume(profile) };
}

type Span = readonly [number, number] | undefined;
/** 음 목록은 바뀔 때 새로 만들어지므로 목록마다 한 번만 센다 (믹서가 모든 트랙을 함께 보인다) */
const spans = [new WeakMap<readonly Note[], { readonly span: Span }>(), new WeakMap<readonly Note[], { readonly span: Span }>()] as const;

/** 트랙들 소리의 v 범위. 음이 없으면 undefined */
export function tracksVolumeSpan(tracks: readonly Track[], joins: boolean): Span {
  let out: Span;
  const known = spans[joins ? 0 : 1];
  for (const { notes } of tracks) {
    let got = known.get(notes);
    if (!got) known.set(notes, (got = { span: volumeSpan(notes, undefined, joins) }));
    const s = got.span;
    if (s) out = out ? [Math.min(out[0], s[0]), Math.max(out[1], s[1])] : s;
  }
  return out;
}

/** "v5-v12", 모두 같으면 "v8", 음이 없으면 "-" */
export function volumeSpanText(span: Span): string {
  return !span ? "-" : span[0] === span[1] ? `v${span[0]}` : `v${span[0]}-v${span[1]}`;
}
