import { DRUM_PARTS, instrumentInGame, isKit, type DrumPart, type GameProfile } from "@mmlce/core";

/** 피아노롤 건반 띠의 기본 두께 */
export const KEYBOARD_SIZE = 44;
/** 건반 이름 글꼴 (폭을 재는 곳과 그리는 곳이 함께 쓴다) */
export const KEY_NAME_FONT = '10px "Pretendard GOV", system-ui, sans-serif';
/** 건반 이름을 건반 띠 끝에서 띄우는 거리 */
export const KEY_NAME_PAD = 4;
/** 음 한 줄이 이보다 낮으면 이웃한 소리 이름(미들 탐·하이 탐)이 겹쳐 숨긴다 */
export const KIT_NAME_MIN_ROW = 10;

/** 소리 이름이 다 들어가는 건반 띠 두께. 이름을 숨기는 배율이거나 이름이 없으면 기본 두께 */
export function kitStripSize(names: Iterable<string> | undefined, pxPerKey: number, widthOf: (text: string) => number): number {
  if (!names || pxPerKey < KIT_NAME_MIN_ROW) return KEYBOARD_SIZE;
  let widest = 0;
  for (const name of names) widest = Math.max(widest, widthOf(name));
  return Math.max(KEYBOARD_SIZE, Math.ceil(widest) + KEY_NAME_PAD * 2 + 2);
}

/** 드럼 악보에서 흔히 쓰는 약자. 어느 언어에서나 같다 */
export const DRUM_SHORT: Readonly<Record<DrumPart, string>> = {
  bass: "BD", "low-tom": "LT", snare: "SD", "rim-shot": "RS", "side-stick": "SS", ghost: "GH", "middle-tom": "MT", "high-tom": "HT",
  "open-hat": "OH", "closed-hat": "CH", "foot-hat": "FH", crash: "CR", "crash-choke": "CC", ride: "RD", "ride-cup": "RC",
};

/** 음(MIDI 번호) → 소리 이름. 여기에 없는 음은 소리가 나지 않는다 */
export interface KitNames {
  readonly full: ReadonlyMap<number, string>;
  /** 건반에 적을 글 (전체 이름이나 약자) */
  readonly shown: ReadonlyMap<number, string>;
}

/** 드럼 악기의 소리 이름. 드럼이 아니거나 그 게임에 없는 악기면 undefined */
export function kitNames(profile: GameProfile, canonical: string, short: boolean, nameOf: (part: DrumPart) => string): KitNames | undefined {
  if (!isKit(canonical) || !instrumentInGame(profile, canonical)) return undefined;
  const full = new Map(DRUM_PARTS.map((x) => [x.pitch, nameOf(x.part)]));
  return { full, shown: short ? new Map(DRUM_PARTS.map((x) => [x.pitch, DRUM_SHORT[x.part]])) : full };
}
