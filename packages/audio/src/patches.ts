import type { InstrumentGains, SoundPackRegistry } from "./registry.js";
import type { Schedule } from "./schedule.js";

/**
 * 트랙마다 채널 하나. 24화음(예비 30)까지 쓰므로 16을 넘으면 채널을 더 만든다.
 * 16채널마다 10번째(인덱스 9, 25, …)는 드럼으로 취급되므로 피한다
 */
/** 건반 미리듣기 전용 채널. 재생 트랙에는 주지 않는다 */
export const PREVIEW_CHANNEL = 63;
export const CHANNELS = Array.from({ length: 64 }, (_, i) => i).filter((c) => c % 16 !== 9 && c !== PREVIEW_CHANNEL);

export interface SlotPatch {
  readonly slot: number;
  readonly channel: number;
  readonly bank: number;
  readonly program: number;
  readonly packId: string;
  /** 악기별 음량 배율 (설정의 악기별 음량). 없으면 1 */
  readonly gain?: number;
}

export interface Unresolved {
  readonly slot: number;
  readonly instrument: string;
  /** 소리 지점의 악기 번호 (화면에 .2·.3 팩 번호를 같이 보이려고) */
  readonly program?: number;
}

/** 소리 지점마다 채널과 실제 패치를 정한다. 찾지 못한 악기는 따로 알려 준다 */
export function assignPatches(
  schedule: Schedule,
  registry: SoundPackRegistry,
  gains: InstrumentGains = {},
): { patches: SlotPatch[]; unresolved: Unresolved[] } {
  const patches: SlotPatch[] = [];
  const unresolved: Unresolved[] = [];
  schedule.slots.forEach((slot, index) => {
    // 듣기 소리가 있으면 그 프리셋. 그 팩·번호가 지금 없으면 게임 악기 소리로 (값은 지우지 않는다)
    // 고른 팩(파일 이름)이 지금 없으면 자동처럼 위쪽 팩부터 찾는다
    const patch = (slot.voice ? registry.voice(slot.voice.pack, slot.voice.program) : undefined) ?? registry.resolve(slot.instrument, slot.program, registry.idOfLabel(slot.pack));
    const channel = CHANNELS[index];
    if (!patch || channel === undefined) {
      unresolved.push(slot.program === undefined ? { slot: index, instrument: slot.instrument } : { slot: index, instrument: slot.instrument, program: slot.program });
      return;
    }
    const gain = registry.gainOf(patch.packId, patch.program, gains);
    patches.push({ slot: index, channel, bank: patch.bank, program: patch.program, packId: patch.packId, ...(gain !== 1 ? { gain } : {}) });
  });
  return { patches, unresolved };
}
