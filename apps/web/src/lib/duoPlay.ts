import { duoPlays, isSoloInstrument, type DuoPlayBlock, type GameProfile, type Song } from "@mmlce/core";
import type { MessageKey, Params } from "@mmlce/i18n";
import type { ScoreGroup } from "./scores";

/** 둘이 나눠 연주(실험실 duoPlay, 1.1.5)의 화면 쪽: 트랙이 누구 것인지 적는 이름표와, 켤 수 없는 까닭의 문구 */

/** 트랙이 든 몫의 이름표. first면 그 몫의 첫 트랙이라 이름표를 적는 자리 */
export interface PartTag {
  /** 악보 안 몇째 몫인지 (1부터) */
  readonly part: number;
  readonly text: string;
  readonly first: boolean;
}

export interface PartWords {
  readonly say: (key: MessageKey, params?: Params) => string;
  readonly instrument: (canonical: string) => string;
}

/** 둘 가운데 몇째 사람인지 (1, 2). 파일에서 온 악보 이름이 "연주자 1"인 일이 많아 차례로 부른다 */
export const duoPlayerText = (part: number, say: PartWords["say"]): string => say(part === 1 ? "ui.duoFirst" : "ui.duoSecond");

/**
 * 트랙 id → 이름표. 둘이 나눠 연주하는 악보는 "첫째 연주자"·"둘째 연주자"이고, boxes면 여러 대로 나뉜 오르골·축음기 악보에도
 * "오르골 1"·"오르골 2"를 붙인다. 트랙 목록과 오선보가 같은 이름표를 쓴다
 */
export function partTags(song: Song, groups: readonly ScoreGroup[], profile: GameProfile, boxes: boolean, words: PartWords): Map<string, PartTag> {
  const out = new Map<string, PartTag>();
  const put = (ids: readonly string[], part: number, text: string) => ids.forEach((id, k) => out.set(id, { part, text, first: k === 0 }));
  const size = profile.ensembleSeats?.firstMax;
  for (const player of song.players) {
    const mine = groups.filter((g) => g.playerId === player.id);
    if (size !== undefined && duoPlays(song, player.id, profile)) {
      const ids = mine.flatMap((g) => g.trackIds);
      for (const part of [1, 2]) put(ids.slice((part - 1) * size, part * size), part, duoPlayerText(part, words.say));
    } else if (boxes && mine.length > 1 && isSoloInstrument(profile, player.instrument.canonical)) {
      mine.forEach((g, k) => put(g.trackIds, k + 1, words.say("ui.duoBox", { instrument: words.instrument(player.instrument.canonical), n: k + 1 })));
    }
  }
  return out;
}

/** 켤 수 없는 까닭. 게임이 모르는 방법("game")이면 옵션을 아예 두지 않으므로 문구가 없다 */
export function duoBlockText(block: DuoPlayBlock | undefined, profile: GameProfile, say: PartWords["say"]): string | undefined {
  const size = profile.ensembleSeats?.firstMax ?? 0;
  switch (block) {
    case "solo":
      return say("ui.duoBlockSolo");
    case "one":
      return say("ui.duoBlockOne");
    case "instrument":
      return say("ui.duoBlockInstrument");
    case "few":
      return say("ui.duoBlockFew", { count: size + 1 });
    case "many":
      return say("ui.duoBlockMany", { count: Math.min(profile.maxChordsPerPlayer, 2 * size) });
    default:
      return undefined;
  }
}
