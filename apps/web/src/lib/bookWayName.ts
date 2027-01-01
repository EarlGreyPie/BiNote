import type { MessageKey } from "@mmlce/i18n";
import type { BookWay } from "@mmlce/mml";

const PEOPLE = ["ui.bookWaySolo", "ui.bookWayTwo", "ui.bookWayThree", "ui.bookWayFour"] as const;

/** 연주 방법의 이름 ("혼자 2권", "둘이 1권"). 카드와 창 바닥 줄의 곡 바꾸기 버튼이 함께 쓴다 */
export function bookWayName(way: Pick<BookWay, "people" | "books">, t: (key: MessageKey, params?: Record<string, string | number>) => string): string {
  const key = PEOPLE[way.people - 1];
  return key ? t(key, { books: way.books }) : t("ui.bookWayMany", { people: way.people, books: way.books });
}

/** 이 방법을 쓰려면 곡을 바꿔야 하는지 (트랙을 더하거나 둘이 나눠 연주를 켠다) */
export const changesSong = (way: Pick<BookWay, "added" | "duo">): boolean => way.added.length > 0 || !!way.duo;
