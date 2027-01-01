import { DEFAULT_PROFILE, PC_PROFILE, soundingShift } from "@mmlce/core";
import { MIDI_BASE, type MidiRoute } from "./midiOut.js";
import type { InstrumentGains, ResolvedPatch, SoundPackRegistry } from "./registry.js";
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
  /** 팩에 보낼 때 옮길 반음 수. 없으면 0 */
  readonly shift?: number;
  /** 외부 MIDI로 보내는 소리 지점. channel은 MIDI_BASE + MIDI 채널이고, 뱅크·프로그램·팩은 쓰지 않는다 */
  readonly midi?: MidiRoute;
}

/**
 * PC 곡의 음을 이 패치에 보낼 때 옮길 반음 수. PC 게임 음원은 피아노가 한 옥타브, 바이올린이 두 옥타브 위로 나게 만들어져 있어 그대로 보내고,
 * 그렇지 않은 팩(기본 소리, 모바일 팩)은 그만큼 옮겨 같은 높이로 들려준다. shift는 게임에서 적은 음보다 위로 나는 반음 수.
 * 대신 내는 소리(soundOf)면 그 악기의 샘플이 나는 높이로 센다 (론카도라·튜바는 한 옥타브 낮게 나는 샬루모 소리를 쓴다)
 */
export function patchShift(shift: number | undefined, patch: Pick<ResolvedPatch, "canonical" | "pc" | "soundOf">): number {
  if (shift === undefined) return 0;
  const id = patch.soundOf ?? patch.canonical ?? "";
  return shift - (patch.pc ? soundingShift(PC_PROFILE, id) : 12 * (DEFAULT_PROFILE.soundingOctave[id] ?? 0));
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
    if (slot.midi) {
      patches.push({ slot: index, channel: MIDI_BASE + slot.midi.channel, bank: 0, program: 0, packId: "", midi: slot.midi });
      return;
    }
    // 듣기 소리가 있으면 그 프리셋. 그 팩·번호가 지금 없으면 게임 악기 소리로 (값은 지우지 않는다)
    // 고른 팩(파일 이름)이 지금 없으면 자동처럼 위쪽 팩부터 찾는다
    const patch = (slot.voice ? registry.voice(slot.voice) : undefined) ?? registry.resolve(slot.instrument, slot.program, registry.idOfLabel(slot.pack));
    const channel = CHANNELS[index];
    if (!patch || channel === undefined) {
      unresolved.push(slot.program === undefined ? { slot: index, instrument: slot.instrument } : { slot: index, instrument: slot.instrument, program: slot.program });
      return;
    }
    const gain = registry.gainOf(patch, gains);
    const shift = patchShift(slot.shift, patch);
    patches.push({ slot: index, channel, bank: patch.bank, program: patch.program, packId: patch.packId, ...(gain !== 1 ? { gain } : {}), ...(shift !== 0 ? { shift } : {}) });
  });
  return { patches, unresolved };
}
