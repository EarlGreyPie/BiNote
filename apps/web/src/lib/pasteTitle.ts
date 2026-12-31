import type { Song } from "@mmlce/core";
import type { MessageKey, Params } from "@mmlce/i18n";
import { oneLine } from "./songInfo";

/** 제목을 복사할 악보 한 장: 곡 안 악보 번호와 수(트랙 목록과 같다), 둘이 나눠 연주하면 몇째 연주자, 악보책이면 몇 권·장 */
export interface TitleSpot {
  readonly score: number;
  readonly scores: number;
  readonly person?: number | undefined;
  readonly part?: string | undefined;
}

/** 게임 악보 제목으로 쓸 곡 이름: 곡 정보의 제목, 없으면 파일 이름(확장자 빼고). 둘 다 없으면 빈 글 */
export function songTitle(song: Pick<Song, "meta">, fileName: string): string {
  return oneLine(song.meta.title) || oneLine(fileName.replace(/\.[^.]+$/, ""));
}

/** 게임 악보 제목. 곡이 악보 여러 장이면 서로 구분되게 뒤에 번호를 붙인다: "밤 산책 악보2-1 3권" */
export function pasteTitle(title: string, spot: TitleSpot, say: (key: MessageKey, params?: Params) => string): string {
  if (!title) return "";
  const score = spot.scores > 1 || spot.person ? `${say("ui.scoreN", { n: spot.score })}${spot.person ? `-${spot.person}` : ""}` : "";
  return [title, score, spot.part].filter(Boolean).join(" ");
}
