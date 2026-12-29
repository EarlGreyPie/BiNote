import { duoPlays, isSoloInstrument, maxChordsOf, trackInstrument, type GameProfile, type Song } from "@mmlce/core";
import { mixKey } from "./mix-key.js";
import type { JoinedScores } from "./settle.js";

/** 어느 악보들을 함께 줄일 수 있는지 (화음 병합의 "여러 악보를 하나로 병합"과 곡 전체 계획이 함께 쓴다). 병합 계산은 merge-tracks·merge-target (join) */

export interface JoinScore {
  readonly playerId: string;
  readonly ids: readonly string[];
}

/** 함께 줄일 수 있는 같은 악기 악보들 (둘 이상, 곡의 악보 차례) */
export type JoinGroup = readonly JoinScore[];

/** 같은 악기 악보가 또 있는데 함께 줄일 수 없는 까닭: 잠근 트랙, 섞인 악기, 끄기·솔로·볼륨·팬, 사운드팩에서 고른 소리(팩과 번호), 그 밖(악보책으로 나뉨·둘이 나눠 연주·오르골) */
export type JoinBlock = "locked" | "kinds" | "mix" | "program" | "other";

export interface JoinGroups {
  readonly groups: readonly JoinGroup[];
  readonly blocked: readonly { readonly playerId: string; readonly reason: JoinBlock }[];
}

export function mergeJoinGroups(song: Song, profile: GameProfile, locked: ReadonlySet<string>): JoinGroups {
  const scores = song.players.flatMap((player) => {
    const tracks = song.tracks.filter((t) => t.playerId === player.id);
    if (tracks.length === 0) return [];
    const instruments = tracks.map((t) => trackInstrument(song, t));
    const kinds = [...new Set(instruments.map((i) => i.canonical))];
    // 고른 팩이 다르면 번호가 같아도 다른 소리다 (옮긴 트랙은 결과 악보의 팩을 따른다)
    const programs = [...new Set(instruments.map((i) => JSON.stringify([i.program ?? null, i.packId ?? null])))];
    const mixes = [...new Set(tracks.map((t) => `${t.mute}|${t.solo}|${mixKey(t)}`))];
    const reason: JoinBlock | undefined = tracks.some((t) => locked.has(t.id))
      ? "locked"
      : kinds.length > 1
        ? "kinds"
        : tracks.length > maxChordsOf(profile, player.instrument.canonical) || isSoloInstrument(profile, player.instrument.canonical) || duoPlays(song, player.id, profile)
          ? "other"
          : mixes.length > 1
            ? "mix"
            : programs.length > 1
              ? "program"
              : undefined;
    return [{ playerId: player.id, ids: tracks.map((t) => t.id), kinds, mix: mixes[0]!, program: programs[0]!, reason }];
  });
  const byKey = new Map<string, JoinScore[]>();
  const keyOf = (s: (typeof scores)[number]) => `${s.kinds[0]}|${s.program}|${s.mix}`;
  for (const s of scores) if (!s.reason) byKey.set(keyOf(s), [...(byKey.get(keyOf(s)) ?? []), { playerId: s.playerId, ids: s.ids }]);
  const blocked = scores.flatMap((s) => {
    const others = scores.filter((o) => o !== s && o.kinds.some((k) => s.kinds.includes(k)));
    if (others.length === 0) return [];
    if (s.reason) return [{ playerId: s.playerId, reason: s.reason }];
    if (byKey.get(keyOf(s))!.length > 1) return [];
    // 혼자 남은 악보: 함께할 수 있었을 악보와 무엇이 다른지. 그런 악보가 없으면 까닭은 다른 악보 쪽에 적힌다
    const open = others.filter((o) => !o.reason);
    if (open.length === 0) return [];
    return [{ playerId: s.playerId, reason: open.some((o) => o.mix !== s.mix) ? ("mix" as const) : ("program" as const) }];
  });
  return { groups: [...byKey.values()].filter((g) => g.length > 1), blocked };
}

/** 고른 악보들: 가장 앞 악보가 결과가 된다 */
export function joinedScores(scores: JoinGroup): JoinedScores {
  return { into: scores[0]!.playerId, from: scores.slice(1).map((s) => s.playerId) };
}
