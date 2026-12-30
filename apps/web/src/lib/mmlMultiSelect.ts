/**
 * MML 편집기의 여러 곳 선택 (1.1.5): Ctrl+D(맥 Cmd+D)를 누를 때마다 선택한 것과 같은 코드를 하나 더 선택해 한꺼번에 고친다.
 * 브라우저는 주 선택 하나만 그려 주므로 나머지 자리는 여기서 칠한다 (선택 전체를 직접 그리는 drawSelection은 터치 기기의 선택 손잡이를 없애 쓰지 않는다)
 */
import { selectNextOccurrence } from "@codemirror/search";
import { EditorState, type EditorSelection, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type KeyBinding, type ViewUpdate } from "@codemirror/view";

class ExtraCaret extends WidgetType {
  override eq(): boolean {
    return true;
  }
  toDOM(): HTMLElement {
    const caret = document.createElement("span");
    caret.className = "cm-extra-caret";
    caret.setAttribute("aria-hidden", "true");
    return caret;
  }
  override ignoreEvent(): boolean {
    return false;
  }
}
const extraRange = Decoration.mark({ class: "cm-extra-selection" });
const extraCaret = Decoration.widget({ widget: new ExtraCaret(), side: 1 });

/** 주 선택이 아닌 자리들의 표시 */
export function extraMarks(selection: EditorSelection): DecorationSet {
  if (selection.ranges.length < 2) return Decoration.none;
  return Decoration.set(
    selection.ranges.filter((r) => r !== selection.main).map((r) => (r.empty ? extraCaret.range(r.head) : extraRange.range(r.from, r.to))),
    true,
  );
}

const extras = ViewPlugin.fromClass(
  class {
    marks: DecorationSet;
    constructor(view: EditorView) {
      this.marks = extraMarks(view.state.selection);
    }
    update(u: ViewUpdate) {
      if (u.selectionSet || u.docChanged) this.marks = extraMarks(u.state.selection);
    }
  },
  { decorations: (p) => p.marks },
);

/** 더 선택할 곳이 없어도 키는 먹는다: 브라우저의 북마크 창이 뜨지 않게 */
export const selectSameKey: KeyBinding = { key: "Mod-d", scope: "editor search-panel", preventDefault: true, run: (view) => (selectNextOccurrence(view), true) };

export const multiSelect: Extension = [
  EditorState.allowMultipleSelections.of(true),
  // Ctrl+클릭은 전처럼 커서만 옮긴다. 여러 곳 선택은 Ctrl+D로만 만든다
  EditorView.clickAddsSelectionRange.of(() => false),
  extras,
  EditorView.baseTheme({
    ".cm-extra-selection": { background: "color-mix(in srgb, Highlight 45%, transparent)" },
    ".cm-extra-caret": { display: "inline-block", width: "0", height: "1.1em", marginRight: "-1px", borderLeft: "1px solid currentColor", verticalAlign: "text-bottom" },
  }),
];
