import { INSTRUMENTS, type InstrumentInfo } from "@mmlce/core";

/**
 * 이전·다음 악기 (단축키 track.instrumentPrev / track.instrumentNext, 기본 Ctrl+↑/↓).
 * 트랙 악기 고르기 메뉴와 같은 차례(instruments = 이 게임의 악기 목록)로 한 칸 옮긴다. 끝에서는 반대쪽 끝으로 돈다.
 * 장식품 악기(오르골·축음기)는 건너뛴다: 그 악기로 바꾸면 트랙이 새 악보로 떨어져 나가므로(splitSoloTracks),
 * 키를 연달아 누르며 훑어 듣는 동안 악보 구성이 바뀌지 않게 한다. 장식품은 메뉴에서 고른다.
 * 악보 악기가 장식품이면(오르골 악보) 다른 악기로 바꾸는 것도 떼어 내기라 undefined (메뉴로 바꾼다)
 */
export function stepInstrument(current: string, dir: 1 | -1, solo: (canonical: string) => boolean, scoreSolo: boolean, instruments: readonly InstrumentInfo[] = INSTRUMENTS): string | undefined {
  if (scoreSolo || solo(current)) return undefined;
  const list = instruments.map((i) => i.id).filter((id) => !solo(id));
  if (list.length < 2) return undefined;
  const at = list.indexOf(current);
  if (at < 0) return list[dir === 1 ? 0 : list.length - 1];
  return list[(at + dir + list.length) % list.length];
}
