import { isKit } from "./instruments.js";
import { DRUM_PARTS, type DrumPart } from "./pc-drum.js";
import type { GameProfile } from "./profile.js";

/** 큰북·심벌즈·작은북은 GM 드럼 채널(10번)에 이 건반으로 낸다 */
const GM_DRUM_KEY: Readonly<Record<string, number>> = { "bass-drum": 36, cymbal: 49, "snare-drum": 38 };

/** PC 심벌즈의 o2d+는 징이다. GM에는 징이 없어 가장 가까운 차이나 심벌로 내보내고, 차이나 심벌은 징으로 읽는다 */
export const GM_GONG = 52;

/** PC 드럼 부위 → GM 드럼 건반 (MIDI·MusicXML로 저장할 때, 사운드팩의 드럼 키트로 들을 때). GM에 없는 림숏, 고스트, 초크는 가장 가까운 소리로 */
export const DRUM_KIT_KEY: Readonly<Record<DrumPart, number>> = {
  bass: 36, "low-tom": 45, snare: 38, "rim-shot": 40, "side-stick": 37, ghost: 38, "middle-tom": 47, "high-tom": 50,
  "open-hat": 46, "closed-hat": 42, "foot-hat": 44, crash: 49, "crash-choke": 57, ride: 51, "ride-cup": 53,
};

/**
 * 타악기의 음을 GM 드럼 채널(10번)의 건반으로 바꾸는 함수. 타악기가 아니면 undefined.
 * 드럼에서 표에 없는 음은 바로 아래 부위로 (표보다 낮으면 베이스 드럼). PC 곡에서는 소리가 나지 않는 음이라 내보내기가 먼저 뺀다 (heardHits).
 * 심벌즈의 징처럼 높이마다 소리가 다른 건반은 곡의 게임(profile.pitchedKeys)에서 읽는다. 모바일 심벌즈는 모든 높이가 같은 소리다
 */
export function gmDrumKey(canonical: string, profile: Pick<GameProfile, "pitchedKeys">): ((pitch: number) => number) | undefined {
  const one = gmDrumKeyOf(canonical);
  const gong = profile.pitchedKeys?.[canonical];
  if (gong && one !== undefined) return (pitch) => (gong.includes(pitch) ? GM_GONG : one);
  if (one !== undefined) return () => one;
  if (!isKit(canonical)) return undefined;
  return (pitch) => DRUM_KIT_KEY[(DRUM_PARTS.filter((x) => x.pitch <= pitch).at(-1) ?? DRUM_PARTS[0]!).part];
}

/** 소리 하나로 나는 타악기(큰북·심벌즈·작은북)의 GM 드럼 건반. 그 밖의 악기는 undefined */
export function gmDrumKeyOf(canonical: string): number | undefined {
  return GM_DRUM_KEY[canonical];
}

/** GM 드럼 건반의 표준 이름 (GM 1의 35부터 81까지) */
const GM_DRUM_NAMES: readonly string[] = [
  "Acoustic Bass Drum", "Bass Drum 1", "Side Stick", "Acoustic Snare", "Hand Clap", "Electric Snare", "Low Floor Tom", "Closed Hi-Hat",
  "High Floor Tom", "Pedal Hi-Hat", "Low Tom", "Open Hi-Hat", "Low-Mid Tom", "Hi-Mid Tom", "Crash Cymbal 1", "High Tom",
  "Ride Cymbal 1", "Chinese Cymbal", "Ride Bell", "Tambourine", "Splash Cymbal", "Cowbell", "Crash Cymbal 2", "Vibraslap",
  "Ride Cymbal 2", "Hi Bongo", "Low Bongo", "Mute Hi Conga", "Open Hi Conga", "Low Conga", "High Timbale", "Low Timbale",
  "High Agogo", "Low Agogo", "Cabasa", "Maracas", "Short Whistle", "Long Whistle", "Short Guiro", "Long Guiro",
  "Claves", "Hi Wood Block", "Low Wood Block", "Mute Cuica", "Open Cuica", "Mute Triangle", "Open Triangle",
];

/** GM 드럼 건반의 이름. 표준에 없는 번호는 undefined */
export function gmDrumName(key: number): string | undefined {
  return GM_DRUM_NAMES[key - 35];
}
