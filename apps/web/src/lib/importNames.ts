import type { ImportPlan, ImportResult } from "@mmlce/midi";

/**
 * 가져오기 창의 연주자 이름. 이름은 음 계산과 상관없는데 계획(ImportPlan)에 들어 있어, 그대로 넘기면 글자 하나마다
 * 곡 전체를 다시 만든다. 그래서 미리보기는 자리표로 만들고, 가져올 때 자리표만 이름으로 바꾼다.
 * 만드는 쪽은 이름 뒤에 번호만 붙이므로("이름 (2) 1") 처음부터 이름을 넣고 만든 곡과 같다
 */

/** k번째 연주자의 자리표. 끝 글자가 있어 1번과 12번이 섞이지 않는다 */
const slot = (k: number) => `\u0000${k}\u0000`;
const SLOT = /^\u0000(\d+)\u0000/;

/** 이름 대신 자리표를 넣은 연주자 */
export function slotNames(players: readonly Omit<ImportPlan["players"][number], "name">[]): ImportPlan["players"] {
  return players.map((p, k) => ({ ...p, name: slot(k) }));
}

/** 자리표로 만든 곡의 연주자와 트랙에 이름을 넣는다 */
export function withNames(song: ImportResult["song"], names: readonly string[]): ImportResult["song"] {
  const named = <T extends { readonly name: string }>(x: T): T => ({ ...x, name: x.name.replace(SLOT, (_, k: string) => names[Number(k)] ?? "") });
  return { ...song, players: song.players.map(named), tracks: song.tracks.map(named) };
}
