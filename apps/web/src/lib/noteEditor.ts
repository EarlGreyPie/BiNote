import type { Note } from "@mmlce/core";

/**
 * 편집 칸 부품(피아노 롤, 타브, 오선보)이 앱에 내놓는 고른 음 약속. 앱의 편집 메뉴·단축키는 이것만 부른다.
 * 길이·자리를 바꾸는 명령(길이 ×2·½, 붙이기, 복제, 붙여넣기)은 이 약속에 없다: 오선보는 그 명령을 받지 않는다 (viewRules.ts)
 */
export interface NoteEditor {
  /** 고른 음들 (시작 순) */
  selection(): readonly Note[];
  /** 이 id의 음들을 고른다 (없는 음은 버린다) */
  selectIds(ids: readonly string[]): void;
  /** 모두 고르기. 고를 것이 없으면 false */
  selectAll(): boolean;
  /** 고른 음 모두 바꾸기. change가 null이면 지운다. 고른 음이 없으면 false */
  editSelected(change: (n: Note) => Note | null, label: string): boolean;
  /** 고른 음을 다음 음과 &로 잇거나 푼다. 하나도 못 바꾸면 false */
  tieSelected(): boolean;
  /** 고른 음을 앱 클립보드에 복사한다. 고른 음이 없으면 false */
  copySelection(): boolean;
  /** 고른 음을 복사하고 지운다 */
  cutSelection(label: string): boolean;
}
