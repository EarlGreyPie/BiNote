/**
 * PC 마비노기의 드럼: 악기 하나에 음마다 다른 부위가 하나씩 있다 (게임 안내표, EarlGreyPie 2026-12-30).
 * 게임 음원 파일의 드럼(27번)도 이 15곳에만 소리가 있다. 표에 없는 반음(o2f+ 등)과 표 밖 옥타브는 소리가 나지 않는다 (PC_PROFILE instrumentRanges, pending pcSampleValues).
 */
export const DRUM_KIT = "drum";

export type DrumPart =
  | "bass" | "low-tom" | "snare" | "rim-shot" | "side-stick" | "ghost" | "middle-tom" | "high-tom"
  | "open-hat" | "closed-hat" | "foot-hat" | "crash" | "crash-choke" | "ride" | "ride-cup";

/** 음(MIDI 번호) → 부위. 낮은 음부터 */
export const DRUM_PARTS: readonly { readonly pitch: number; readonly part: DrumPart }[] = [
  { pitch: 41, part: "bass" }, // o2f
  { pitch: 43, part: "low-tom" },
  { pitch: 45, part: "snare" },
  { pitch: 47, part: "rim-shot" },
  { pitch: 48, part: "side-stick" }, // o3c
  { pitch: 50, part: "ghost" },
  { pitch: 52, part: "middle-tom" },
  { pitch: 53, part: "high-tom" },
  { pitch: 55, part: "open-hat" },
  { pitch: 57, part: "closed-hat" },
  { pitch: 59, part: "foot-hat" },
  { pitch: 60, part: "crash" }, // o4c
  { pitch: 62, part: "crash-choke" },
  { pitch: 64, part: "ride" },
  { pitch: 65, part: "ride-cup" },
];

const PART_OF: ReadonlyMap<number, DrumPart> = new Map(DRUM_PARTS.map((x) => [x.pitch, x.part]));

/** 이 음에서 나는 드럼 부위. 표에 없는 음이면 undefined */
export function drumPartAt(pitch: number): DrumPart | undefined {
  return PART_OF.get(pitch);
}

/** 함께 칠 수 있는 수가 모자랄 때 남기는 차례 (앞이 먼저). 박을 세우는 베이스 드럼과 스네어, 그다음 한 번 치는 심벌즈와 톰, 되풀이되는 하이햇과 라이드가 뒤다 */
const PART_KEEP_ORDER: readonly DrumPart[] = [
  "bass", "snare", "rim-shot", "side-stick", "crash", "crash-choke", "low-tom", "middle-tom", "high-tom", "open-hat", "ride", "closed-hat", "ride-cup", "ghost", "foot-hat",
];

/** 드럼 음을 남길 차례의 점수 (클수록 먼저 남긴다). 부위가 없는 음은 0 */
export function drumKeepScore(pitch: number): number {
  const part = drumPartAt(pitch);
  return part === undefined ? 0 : PART_KEEP_ORDER.length - PART_KEEP_ORDER.indexOf(part);
}

/** 이 부위를 치는 음 */
export function drumPitchOf(part: DrumPart): number {
  return DRUM_PARTS.find((x) => x.part === part)!.pitch;
}
