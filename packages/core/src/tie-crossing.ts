import type { Note } from "./model.js";
import { crossesTimbre, foldPitch, soundingRangeOf, tieCrosses, timbreBoundaries, type GameProfile } from "./profile.js";
import { add, cmp } from "./rat.js";

/**
 * &로 이은 음이 음색 경계를 넘을 때 게임에서 나는 소리의 판정. 곡 검사, "모두 끊기", 악기와 조 비교, 피아노롤의 빨간 이음 선,
 * &를 만드는 도구(슬라이드·벤딩·꾸밈음·기타 프로 가져오기)의 알림이 모두 여기를 읽는다.
 * 규칙(2027-01-01 녹음, 음정 악기 13개): &로 이으면 처음 친 음의 샘플이 그대로 남고, 친 음과 지금 음 사이의 경계마다 정해진 폭만큼
 * 높이가 어긋난다. 위로 넘으면 낮게, 아래로 넘으면 높게 나고, 돌아오면 맞는다. 빠르기와 걸음 폭은 상관없다. 폭은 GameProfile.tieCrossShift에만 있다
 */

/**
 * struck을 치고 &로 이어 pitch까지 왔을 때 게임에서 어긋나는 반음 수 (음수면 적은 높이보다 낮게, 양수면 높게, 0이면 맞게).
 * 사이에 재지 않은 경계가 있으면 undefined. 높이는 접기 전 값을 받는다
 */
export function tieOffset(profile: GameProfile, instrument: string | undefined, struck: number, pitch: number): number | undefined {
  if (!tieCrosses(profile, instrument, struck, pitch)) return 0;
  const range = soundingRangeOf(profile, instrument);
  const from = foldPitch(struck, range);
  const to = foldPitch(pitch, range);
  const [lo, hi] = from < to ? [from, to] : [to, from];
  const between = (x: number) => lo < x && x <= hi;
  const shifts = profile.tieCrossShift[instrument!] ?? {};
  if (timbreBoundaries(profile, instrument).some((x) => between(x) && shifts[x] === undefined)) return undefined;
  const sum = Object.entries(shifts).reduce((s, [x, by]) => (between(Number(x)) ? s + by : s), 0);
  return from < to ? -sum : sum;
}

export interface TimbreCrossing {
  readonly from: Note;
  readonly to: Note;
  /** &로 이은 자리 (아니면 새로 치므로 높이는 맞고 음색만 다르다) */
  readonly tied: boolean;
  /** &로 이은 자리에서 뒤 음이 어긋나는 반음 수 (tieOffset). 0이면 친 음의 구간으로 돌아와 맞게 난다. 없으면 재지 않은 자리 */
  readonly offset?: number;
}

/** 쉼표 없이 이어진 두 음이 음색 경계를 사이에 둔 자리. 음은 시작 순이어야 한다 */
export function timbreCrossings(profile: GameProfile, instrument: string | undefined, sorted: readonly Note[]): TimbreCrossing[] {
  const out: TimbreCrossing[] = [];
  if (timbreBoundaries(profile, instrument).length === 0) return out;
  /** 마지막으로 새로 친 음의 높이 */
  let struck = sorted[0]?.pitch ?? 0;
  for (let i = 0; i + 1 < sorted.length; i++) {
    const from = sorted[i]!;
    const to = sorted[i + 1]!;
    const next = cmp(add(from.start, from.dur), to.start) === 0;
    const tied = next && from.tie === "next";
    if (!tied) struck = to.pitch;
    if (!next || from.pitch === to.pitch || !(tied ? tieCrosses : crossesTimbre)(profile, instrument, from.pitch, to.pitch)) continue;
    const offset = tied ? tieOffset(profile, instrument, struck, to.pitch) : undefined;
    out.push({ from, to, tied, ...(offset !== undefined ? { offset } : {}) });
  }
  return out;
}

/** &로 이어 높이가 어긋나거나 어긋날 수 있는 자리 (친 음의 구간으로 돌아와 맞게 나는 곳은 뺀다) */
export const isTieTrouble = (c: TimbreCrossing): boolean => c.tied && c.offset !== 0;

/** 도구가 만든 사슬 조각(시간 순)에서 알릴 자리. wrong은 그 가운데 틀린 높이로 난다고 잰 자리, at은 그 뒤 음 id */
export function tieTroubles(profile: GameProfile, instrument: string | undefined, part: readonly Note[]): { crossings: number; wrong: number; at: string[] } {
  const hits = timbreCrossings(profile, instrument, part).filter(isTieTrouble);
  return { crossings: hits.length, wrong: hits.filter((c) => c.offset !== undefined).length, at: hits.map((c) => c.to.id) };
}
