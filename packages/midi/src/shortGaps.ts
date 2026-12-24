import { planLegato, rat, trackInstrument, type GameProfile, type Song } from "@mmlce/core";
import { canWriteExactly } from "@mmlce/mml";

/** 이어 붙일 짧은 틈: 16분음표까지 */
const SHORT_GAP = rat(1, 16);
/** "많다"의 기준: 여덟 곳 이상이면서 음 스무 개에 한 곳 이상 (실제 곡 여섯 개로 정함. 치는 사람이 일부러 끊은 몇 곳에는 묻지 않는다) */
const MANY_PLACES = 8;
const MANY_SHARE = 0.05;

export interface ShortGaps {
  /** 이을 수 있는 짧은 틈의 수 */
  readonly count: number;
  /** 알릴 만큼 많은지 */
  readonly many: boolean;
  /** 틈을 모두 이은 곡 */
  readonly joined: Song;
}

/**
 * 가져온 곡에서 같은 트랙의 다음 음까지 16분음표 이하로 빈 곳 (1.1.5-beta.1). 받아 적은 MIDI는 빠른 음이 조금씩 짧게 끊겨 있다.
 * 편집 도구 "다음 음까지 늘이기"와 같은 계산을 트랙마다 따로 한다. 높이 없는 타악기는 길이가 들리지 않아 뺀다. 곡은 바꾸지 않는다
 */
export function shortGaps(song: Song, profile: GameProfile): ShortGaps {
  const pitchless = new Set<string>(profile.pitchlessInstruments);
  const notes = song.tracks.filter((tr) => !pitchless.has(trackInstrument(song, tr).canonical)).flatMap((tr) => tr.notes);
  const plan = planLegato(song, notes, { canWrite: (d) => canWriteExactly(d, profile.length), maxGap: SHORT_GAP });
  const changed = new Map(plan.changes.map((c) => [c.trackId, c.notes]));
  return {
    count: plan.made,
    many: plan.made >= MANY_PLACES && plan.made >= notes.length * MANY_SHARE,
    joined: plan.made === 0 ? song : { ...song, tracks: song.tracks.map((tr) => (changed.has(tr.id) ? { ...tr, notes: [...changed.get(tr.id)!] } : tr)) },
  };
}
