import type { GuideTopic } from "../types";
import { DANNY_BOY_TOPIC, ODE_TOPIC, TURKISH_MARCH_TOPIC } from "./examples";
import { FINDER_TOPIC } from "./finder";
import { GAME_TOPIC } from "./game";
import { MIDI_TOPIC } from "./midi";
import { MIDI_FILE_TOPIC } from "./midiFile";
import { SOUND_TOPIC } from "./sound";

/** 기능 따라 하기 주제 목록 (처음이라면 카드·창에 이 차례로 보인다. 명령 찾기가 "시작" 묶음 맨 앞) */
export const GUIDE_TOPICS: readonly GuideTopic[] = [FINDER_TOPIC, SOUND_TOPIC, GAME_TOPIC, MIDI_TOPIC, MIDI_FILE_TOPIC];

/** 예제 곡 따라 하기 주제 (처음이라면 카드의 예제 곡 줄에서 연다. 진행·걸음 줄은 기능 주제와 같은 틀) */
export const EXAMPLE_TOPICS: readonly GuideTopic[] = [ODE_TOPIC, TURKISH_MARCH_TOPIC, DANNY_BOY_TOPIC];

export function guideTopic(id: string | undefined): GuideTopic | undefined {
  return GUIDE_TOPICS.find((t) => t.id === id) ?? EXAMPLE_TOPICS.find((t) => t.id === id);
}
