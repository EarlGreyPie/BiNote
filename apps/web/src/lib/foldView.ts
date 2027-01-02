import { foldPitch, type GameProfile, type PitchRange, type Song, type Track } from "@mmlce/core";
import { trackSoundingInstrument, trackSoundingRange, type CanonicalOf } from "./instrumentRange";

/**
 * 접혀 나는 음 표시 (피아노롤 사선과 접힘 구간, 타브·오선보 화살표가 함께 쓰는 규칙).
 * 악기 범위 밖 음은 게임이 옥타브째 옮겨 낸다. 높이를 바꿔도 같은 소리인 악기(큰북·심벌즈)는 옮겨도 다르게 들리지 않아 표시하지 않는다
 */

/** 이 트랙에서 접히지 않는 범위. 표시하지 않는 악기면 undefined */
export function trackFoldRange(profile: GameProfile, song: Pick<Song, "players">, track: Pick<Track, "playerId" | "instrument">, canonicalOf?: CanonicalOf): PitchRange | undefined {
  if (profile.pitchlessInstruments.includes(trackSoundingInstrument(song, track, canonicalOf))) return undefined;
  return trackSoundingRange(profile, song, track, canonicalOf);
}

/** 게임이 옮기는 반음 수 (위로 +12, 아래로 -12 …). 범위 안이면 0 */
export function foldShift(pitch: number, range: PitchRange | undefined): number {
  return range ? foldPitch(pitch, range) - pitch : 0;
}

/** 접혀 나는 음 id → 옮기는 반음 수. 접히지 않는 음은 넣지 않는다 */
export function foldedNotes(profile: GameProfile, song: Pick<Song, "players">, tracks: readonly Pick<Track, "playerId" | "instrument" | "notes">[], canonicalOf?: CanonicalOf): Map<string, number> {
  const out = new Map<string, number>();
  for (const track of tracks) {
    const range = trackFoldRange(profile, song, track, canonicalOf);
    if (!range) continue;
    for (const n of track.notes) {
      const shift = foldShift(n.pitch, range);
      if (shift !== 0) out.set(n.id, shift);
    }
  }
  return out;
}

/** 접힘 구간: low ~ high 줄 가운데 범위 아래(위로 접힘)와 위(아래로 접힘). 보이지 않으면 undefined */
export function foldAreas(range: PitchRange, low: number, high: number): { readonly below?: PitchRange; readonly above?: PitchRange } {
  return {
    ...(low < range.low ? { below: { low, high: Math.min(high, range.low - 1) } } : {}),
    ...(high > range.high ? { above: { low: Math.max(low, range.high + 1), high } } : {}),
  };
}

type ArrowPen = Pick<CanvasRenderingContext2D, "beginPath" | "moveTo" | "lineTo" | "stroke">;

/** 접힘 화살표: (x, y) 가운데, 높이 size. up이면 위로 (소리가 위로 옮겨 난다). 색과 굵기는 부르는 쪽이 정한다 */
export function strokeFoldArrow(g: ArrowPen, x: number, y: number, size: number, up: boolean): void {
  const tip = up ? y - size / 2 : y + size / 2;
  const tail = up ? y + size / 2 : y - size / 2;
  const wing = tip + (up ? 1 : -1) * size * 0.42;
  g.beginPath();
  g.moveTo(x, tail);
  g.lineTo(x, tip);
  g.moveTo(x - size * 0.35, wing);
  g.lineTo(x, tip);
  g.lineTo(x + size * 0.35, wing);
  g.stroke();
}
