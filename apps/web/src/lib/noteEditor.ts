import type { Note, Rat } from "@mmlce/core";
import type { ScopeLevel } from "./selectScope";

/**
 * 편집 칸 부품(피아노 롤, 타브, 오선보)이 앱에 내놓는 고른 음 약속. 앱의 편집 메뉴·단축키는 이것만 부른다.
 * 길이·자리를 바꾸는 명령(길이 ×2·½, 점, 자르기, 붙이기, 복제, 붙여넣기, 커서 앞·뒤 고르기)도 세 편집기가 모두 받는다
 * (오선보는 입력 3-가부터. 어느 보기에서 어떤 명령을 받는지는 viewRules.ts)
 */
export interface NoteEditor {
  /** 고른 음들 (시작 순) */
  selection(): readonly Note[];
  /** 이 id의 음들을 고른다 (없는 음은 버린다) */
  selectIds(ids: readonly string[]): void;
  /**
   * 모두 고르기. level은 고르기 범위 단계 (lib/selectScope.ts, 없으면 그 보기의 첫 단계). 그 보기가 받지 않는 단계는 첫 단계로.
   * 고를 것이 없으면 false
   */
  selectAll(level?: ScopeLevel): boolean;
  /** 고른 음 id 모두 (여러 트랙을 함께 골랐으면 그 음도). 상태줄 범위 글과 Ctrl+A 넓히기가 쓴다 */
  pickedIds(): ReadonlySet<string>;
  /** 고른 음 모두 바꾸기. change가 null이면 지운다. 고른 음이 없으면 false */
  editSelected(change: (n: Note) => Note | null, label: string): boolean;
  /** 고른 음을 다음 음과 &로 잇거나 푼다. 하나도 못 바꾸면 false */
  tieSelected(): boolean;
  /** 고른 음을 앱 클립보드에 복사한다. 고른 음이 없으면 false */
  copySelection(): boolean;
  /** 고른 음을 복사하고 지운다 */
  cutSelection(label: string): boolean;
  /**
   * 고른 음 길이 ×factor (첫 음 시작 기준으로 리듬 모양을 지킨다). 고르지 않은 음은 지우거나 줄이지 않는다.
   * 늘릴 자리가 없으면 false. exact면 다음 음 앞에서 잘리는 음이 있을 때 바꾸지 않는다 (점 붙이기)
   */
  scaleSelected(factor: Rat, label: string): boolean;
  /** 고른 음 가운데 높이가 같고 맞닿은 음을 한 음으로 붙인다. 붙일 것이 없으면 false */
  glueSelected(): boolean;
  /** 고른 트랙에서 at 자리(타브는 타브 커서)에 걸린 음을 자른다. 자를 음이 없으면 false */
  splitAt(at: Rat): boolean;
  /** 복사한 음을 at 자리(없으면 복사한 원래 자리)에 붙이고 붙인 음을 고른다. 붙인 끝 자리, 못 붙였으면 undefined */
  pasteAt(at: Rat | number | undefined, label: string): Rat | undefined;
  /** 고른 음을 바로 뒤에 한 벌 더 놓는다. 고른 음이 없으면 false */
  duplicateSelection(label: string): boolean;
  /** 고른 트랙에서 at 앞·뒤의 음을 고른다 (타브는 없음) */
  selectBeside?(at: Rat, side: "before" | "after"): boolean;
}
