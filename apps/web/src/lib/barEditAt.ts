import { ZERO, type Rat } from "@mmlce/core";
import type { ViewMode } from "./viewRules";

/**
 * 마디 넣기·빼기 자리 (도구줄 단추, ⋯ 메뉴, 곡 메뉴, Alt+I·Alt+Shift+I). 타브 보기면 타브 커서, 아니면(피아노롤·오선보) 편집 커서,
 * 둘 다 없으면 곡 처음. ⏮(처음으로)는 커서를 지우므로 그 뒤에도 곡 처음에 넣을 수 있다.
 * 앞·뒤 마디로 가기(play.prevBar·nextBar)와 템포·마커 창이 쓰는 규칙과 같다
 */
export function barEditAt(viewMode: ViewMode, tabCursor: Rat | undefined, editCursor: Rat | undefined): Rat {
  return (viewMode === "tab" ? tabCursor : undefined) ?? editCursor ?? ZERO;
}
