import { heardPitch, instrumentInGame, isKit, trackInstrument, type GameProfile, type Song } from "@mmlce/core";
import { chordsPerScore } from "./clipboard.js";
import { gameChars } from "./game-output.js";
import { widestLimit } from "./track-limits.js";
import { unwritableSpots } from "./unwritable.js";
import { validateSong, type ValidateSongOptions } from "./validate.js";

/**
 * 게임 바꾸기(songProfileChange)로 이름표만 바꾼 곡에서 확인할 것. 곡은 바꾸지 않고 세기만 한다.
 * 없는 악기, 소리 나지 않는 음, 트랙 수는 곡 검사(validateSong)의 진단을 그대로 세고, 글자 수는 내보낼 때와 같은 수(gameChars)로 세어 다른 화면의 수와 어긋나지 않는다.
 * 게임 이름은 보지 않고 두 프로필의 값만 읽는다
 */
export interface GameChecks {
  /** 이 게임에 없는 악기를 쓰는 악보 수와 그 악기 */
  readonly missing: { readonly scores: number; readonly instruments: readonly string[] };
  /** 소리가 나지 않는 음 수. 없는 악기의 음은 missing이 알리므로 세지 않는다 */
  readonly silent: number;
  /**
   * 바꾸기 전 게임과 다른 높이로 들리는 악보 수와 악기마다 몇 옥타브 달라졌는지. 음마다 다르면 octaves가 없다.
   * 어느 한쪽 게임에 없는 악기와 소리 나지 않는 음은 견줄 수 없어 뺀다
   */
  readonly moved: { readonly scores: number; readonly instruments: readonly { readonly instrument: string; readonly octaves?: number }[] };
  /** 한 사람이 맡을 수 있는 트랙보다 트랙이 많은 악보 수와 그 한도 */
  readonly crowded: { readonly scores: number; readonly limit: number };
  /** 붙여넣는 자리의 글자 수 한도를 넘는 트랙 수 */
  readonly long: number;
  /** 이 게임의 길이로 정확히 쓸 수 없는 자리 수 */
  readonly lengths: number;
}

export function gameChecks(song: Song, from: GameProfile, to: GameProfile, options: Pick<ValidateSongOptions, "canonicalOf"> = {}): GameChecks {
  const missing = new Set<string>();
  const missingInstruments = new Set<string>();
  const crowded = new Set<string>();
  let silent = 0;
  for (const d of validateSong(song, to, options)) {
    if (d.code === "silent-pitch" || d.code === "drum-other-pitch") silent++;
    else if (d.code === "player-channel-limit") crowded.add(d.playerId!);
    else if (d.code === "instrument-not-in-game") {
      missing.add(d.playerId!);
      missingInstruments.add(trackInstrument(song, song.tracks.find((t) => t.id === d.trackId)!).canonical);
    }
  }

  const movedScores = new Set<string>();
  const shifts = new Map<string, Set<number>>();
  for (const track of song.tracks) {
    const ref = trackInstrument(song, track);
    if (isKit(ref.canonical) || !instrumentInGame(from, ref.canonical) || !instrumentInGame(to, ref.canonical)) continue;
    // 소리와 음역은 재생과 같이 트랙에서 고른 팩의 실제 악기로 정한다
    const instrument = options.canonicalOf?.(ref.canonical, ref.program, ref.packId) ?? ref.canonical;
    const seen = new Set<number>();
    for (const n of track.notes) {
      const before = heardPitch(from, instrument, n.pitch);
      const after = heardPitch(to, instrument, n.pitch);
      if (before !== undefined && after !== undefined) seen.add(after - before);
    }
    if ([...seen].every((x) => x === 0)) continue;
    movedScores.add(track.playerId);
    shifts.set(ref.canonical, new Set([...(shifts.get(ref.canonical) ?? []), ...seen]));
  }
  const moved = [...shifts].map(([instrument, by]) => {
    const [only] = by;
    return by.size === 1 && only! % 12 === 0 ? { instrument, octaves: only! / 12 } : { instrument };
  });

  let long = 0;
  try {
    const { counts, limits } = gameChars(song, chordsPerScore(song, to), to.maxChordsPerPlayer, widestLimit(to));
    for (const [id, count] of counts) if (count > (limits.get(id) ?? widestLimit(to))) long++;
  } catch {
    // 게임에 넣을 글로 쓸 수 없는 곡은 글자 수를 셀 수 없다 (lengths가 까닭을 센다)
  }

  return {
    missing: { scores: missing.size, instruments: [...missingInstruments] },
    silent,
    moved: { scores: movedScores.size, instruments: moved },
    crowded: { scores: crowded.size, limit: to.maxChordsPerPlayer },
    long,
    lengths: song.tracks.reduce((sum, t) => sum + unwritableSpots(t.notes, to.length).length, 0),
  };
}

/** 확인할 것이 몇 가지인지 (0이면 안내 줄을 띄우지 않는다) */
export function gameCheckCount(c: GameChecks): number {
  return [c.missing.scores, c.silent, c.moved.scores, c.crowded.scores, c.long, c.lengths].filter((n) => n > 0).length;
}
