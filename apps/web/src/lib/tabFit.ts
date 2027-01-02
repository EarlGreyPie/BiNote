import { assignTab, STANDARD_TUNING, type Player, type Song, type TabTuning } from "@mmlce/core";
import { struckNotes } from "./tabMarks";
import { playableOn } from "./tabSelect";
import { scoreTuningOf, tuningStrings, type ScoreTuning } from "./tunings";

/** 악보에 고른 튜닝과 카포를 줄 고르기(assignTab)가 받는 모양으로 */
export const tabTuningOf = (tuning: ScoreTuning): TabTuning => ({ ...STANDARD_TUNING, strings: tuningStrings(tuning), capo: tuning.capo });

/** 이 악보에서 타브에 놓이지 않는 음의 id. 꺼 둔 트랙도 센다 (켜면 그 음도 타브에 나온다). 튜닝을 정하지 않은 악보면 undefined */
export function tabMissing(song: Pick<Song, "tracks">, player: Pick<Player, "id" | "tab">): Set<string> | undefined {
  const tuning = scoreTuningOf(player.tab);
  if (!tuning) return undefined;
  const notes = song.tracks.filter((tr) => tr.playerId === player.id).flatMap((tr) => struckNotes(tr.notes));
  return new Set(assignTab(notes, tabTuningOf(tuning)).flatMap((e) => e.notes.filter((x) => !x.at).map((x) => x.note.id)));
}

/** 적어 둔 줄에서 그 높이를 칠 수 있는지 (악보마다의 튜닝으로). fallback은 튜닝을 정하지 않은 악보가 쓰는 튜닝 */
export function stringPlayable(players: readonly Pick<Player, "id" | "tab">[], fallback: ScoreTuning): (playerId: string, string: number, pitch: number) => boolean {
  const tunings = new Map(players.map((p) => [p.id, tabTuningOf(scoreTuningOf(p.tab) ?? fallback)]));
  return (playerId, string, pitch) => {
    const tuning = tunings.get(playerId);
    return tuning === undefined || playableOn(tuning, string, pitch);
  };
}
