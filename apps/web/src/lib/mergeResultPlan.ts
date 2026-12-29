import type { Command, GameProfile, Song } from "@mmlce/core";
import { mergeTracksResult, type MergeTracksOptions, type MergeTracksResult } from "@mmlce/mml";
import { gameChars } from "./chordTools";

// 워커와 화면 쪽이 같이 쓰는 병합 결과 계산 (jobs.ts는 워커를 만들므로 워커가 불러오면 순환이 된다)

export interface MergeResultRequest {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly options: MergeTracksOptions;
  readonly locked: readonly string[];
  /** 자리 맞추기 */
  readonly slots: boolean;
}

export interface MergeResultReply {
  /** 계산한 쪽이 받은 곡. 결과에 든 음 객체가 이 곡의 음이라, 화면 쪽 곡과 짝지을 때 쓴다 */
  readonly base: Song;
  readonly result: MergeTracksResult;
  /** 병합한 곡의 트랙마다 게임 글자 수. 글로 다시 쓴 것은 계산한 쪽에만 기억되므로, 화면 쪽에서 또 쓰지 않게 함께 보낸다 */
  readonly chars: ReadonlyMap<string, number>;
}

export function planMergeResult({ song, profile, options, locked, slots }: MergeResultRequest): MergeResultReply {
  const result = mergeTracksResult(song, profile, options, new Set(locked), slots);
  return { base: song, result, chars: gameChars(result.song, profile) };
}

/**
 * 워커가 보낸 결과를 화면 쪽 곡에 다시 잇는다. 병합 창은 빠지는 음·줄인 음을 원래 곡의 음 객체로 찾는데(Set·Map의 열쇠),
 * 워커를 거치면 곡도 음도 모두 사본이 된다. 사본 곡과 원래 곡은 모양이 같으므로 자리대로 짝지어 사본을 원래 객체로 바꾼다.
 * 결과에만 있는 객체(줄인 음, 새 트랙)는 그대로 두고, 여러 곳에서 함께 가리키던 것은 그대로 함께 가리킨다.
 * reply는 워커가 보낸 사본이라 그 자리에서 고친다. 화면 쪽에서 계산한 결과면 이을 것이 없다
 */
export function relinkResult({ base, result }: Pick<MergeResultReply, "base" | "result">, song: Song): MergeTracksResult {
  if (base === song) return result;
  /** 사본 → 원래 객체. 결과에만 있는 객체는 자기 자신 */
  const links = new Map<object, object>();
  const pair = (copy: unknown, original: unknown) => {
    if (!isObject(copy) || !isObject(original) || links.has(copy)) return;
    links.set(copy, original);
    for (const key of Object.keys(copy)) pair((copy as Record<string, unknown>)[key], (original as Record<string, unknown>)[key]);
  };
  pair(base, song);
  const link = (value: unknown): unknown => {
    if (!isObject(value)) return value;
    const known = links.get(value);
    if (known) return known;
    links.set(value, value);
    if (value instanceof Map) {
      const entries = [...value];
      value.clear();
      for (const [k, v] of entries) value.set(link(k), link(v));
    } else if (value instanceof Set) {
      const items = [...value];
      value.clear();
      for (const v of items) value.add(link(v));
    } else {
      const fields = value as Record<string, unknown>;
      for (const key of Object.keys(fields)) fields[key] = link(fields[key]);
    }
    return value;
  };
  return link(result) as MergeTracksResult;
}

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** 이미 계산한 결과를 그대로 넣는 병합 명령. 계산했던 곡이 아닌 곡에 적용하면 command가 다시 계산한다 */
export function reuseResult(command: Command, song: Song, result: MergeTracksResult): Command {
  return { ...command, apply: (now) => (now === song ? result.song : command.apply(now)) };
}
