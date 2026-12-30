import type { GameProfile, Song } from "@mmlce/core";
import { bestOctave, caseSong, countCase, instrumentKey, type CaseStats, type InstrumentCase, type InstrumentSlot } from "@mmlce/mml";
import { stringPlayable, tabMissing } from "./tabFit";
import type { ScoreTuning } from "./tunings";

/**
 * 악기와 조 비교 창(실험실 instrumentKey)의 계산. 줄마다 경우 하나를 곡에 적용해 세고, 된 줄부터 돌려준다.
 * 조 목록은 곡 전체를, 악기 목록은 그 악보만 센다
 */

/** 셀 줄 하나. slot이 있으면 악기 목록의 줄이다: 그 악보만 세고, auto면 옥타브를 정해서 센다 */
export interface CountItem {
  readonly id: string;
  readonly case: InstrumentCase;
  readonly slot?: InstrumentSlot;
  readonly auto?: string;
}

export interface CountRequest {
  readonly song: Song;
  readonly profile: GameProfile;
  /** 번호로만 아는 악기의 실제 악기 (트랙 id → 악기) */
  readonly sounding: Readonly<Record<string, string>>;
  /** 튜닝을 정하지 않은 악보가 쓰는 튜닝 */
  readonly tuning: ScoreTuning;
  readonly items: readonly CountItem[];
}

export interface CountedRow {
  readonly id: string;
  /** 센 경우 (auto면 정한 옥타브가 든 경우) */
  readonly case: InstrumentCase;
  /** MIDI 범위를 넘어 옮길 수 없으면 undefined */
  readonly stats: CaseStats | undefined;
  /** 타브에 놓이지 않는 음. 센 범위에 튜닝을 정한 악보가 없으면 undefined */
  readonly tabMissing: number | undefined;
}

/** 경우에서 이 악보의 악기와 옥타브만 바꾼 것. 지금 악기 그대로면 두 값을 적지 않는다 (같은 경우가 같은 모양이게) */
export function withSlot(c: InstrumentCase, slot: InstrumentSlot, canonical: string, octave: number): InstrumentCase {
  const { [slot.key]: _i, ...instruments } = c.instruments;
  const { [slot.key]: _o, ...octaves } = c.octaves;
  return {
    semitones: c.semitones,
    instruments: canonical === slot.canonical ? instruments : { ...instruments, [slot.key]: canonical },
    octaves: octave === 0 ? octaves : { ...octaves, [slot.key]: octave },
  };
}

export const slotInstrument = (c: InstrumentCase, slot: InstrumentSlot): string => c.instruments[instrumentKey(slot.playerId, slot.canonical)] ?? slot.canonical;
export const slotOctave = (c: InstrumentCase, slot: InstrumentSlot): number => c.octaves[slot.key] ?? 0;

/** 부호를 붙인 수 (0은 그대로) */
export const signedCount = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/** 같은 경우면 같은 글 (센 값을 담아 두는 열쇠) */
export function caseKey(c: InstrumentCase): string {
  const list = (r: Readonly<Record<string, string | number>>) => Object.entries(r).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([c.semitones, list(c.instruments), list(c.octaves)]);
}

export function countRows(request: CountRequest, onRow: (row: CountedRow) => void): true {
  const { song, profile, sounding, tuning } = request;
  const playable = stringPlayable(song.players, tuning);
  for (const item of request.items) {
    const { slot, auto } = item;
    const c = slot && auto !== undefined ? withSlot(item.case, slot, auto, bestOctave(song, profile, slot, auto, item.case.semitones)) : item.case;
    const stats = countCase(song, profile, c, { ...(slot ? { playerId: slot.playerId } : {}), sounding });
    const tabbed = song.players.filter((p) => p.tab?.tuning !== undefined && (!slot || p.id === slot.playerId));
    const moved = stats && tabbed.length > 0 ? caseSong(song, profile, c, { playable }) : undefined;
    const missing = moved && tabbed.flatMap((p) => tabMissing(moved, p) ?? []);
    onRow({ id: item.id, case: c, stats, tabMissing: missing && missing.length > 0 ? missing.reduce((sum, ids) => sum + ids.size, 0) : undefined });
  }
  return true;
}
