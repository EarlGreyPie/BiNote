import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";

/**
 * 재생 중 지금 울리는 음을 트랙 글에 표시한다 (3MLE처럼 글에서 재생 자리를 따라간다).
 *
 * 장식(Decoration)으로 칠하면 음이 바뀔 때마다 글을 나누는 요소가 바뀌어, 줄바꿈까지 입력창의 배치를 다시 셈한다.
 * 느린 기기에서는 이것만으로 재생 화면이 끊긴다. 그래서 글을 그대로 두고 색만 칠하는 CSS Custom Highlight를 쓰고,
 * 그것이 없는 브라우저에서만 장식으로 칠한다.
 */
export type Span = readonly [number, number];

/** 강조 이름 (mml-highlight.ts의 ::highlight와 같다). 편집기가 여럿 열려도 하나를 함께 쓴다 */
const NAME = "mml-playing";
/** 따라 스크롤할 때 위아래로 남기는 px */
const FOLLOW_MARGIN = 24;

const canHighlight = (): boolean => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

/** 글이 바뀌었을 때 표시 자리를 옮긴다. 표시한 글이 지워졌으면 undefined */
export function mapSpan(span: Span, changes: ViewUpdate["changes"]): Span | undefined {
  const from = changes.mapPos(span[0], 1);
  const to = changes.mapPos(span[1], -1);
  return to > from ? [from, to] : undefined;
}

/** 편집기마다 표시한 자리. 확장이 아니라 여기에 둔다: 찾기 칸 문구(언어)를 바꾸면 편집기가 확장을 모두 새로 만든다 */
const spans = new WeakMap<EditorView, Span>();

const painter = ViewPlugin.fromClass(
  class {
    private range: Range | undefined;
    private closed = false;

    constructor(private readonly view: EditorView) {
      if (spans.has(view)) this.repaint();
    }

    show(span: Span | undefined) {
      if (span) spans.set(this.view, span);
      else spans.delete(this.view);
      this.paint();
    }

    update(u: ViewUpdate) {
      const span = spans.get(this.view);
      if (!span) return;
      if (u.docChanged) {
        const moved = mapSpan(span, u.changes);
        if (moved) spans.set(this.view, moved);
        else spans.delete(this.view);
      }
      this.repaint();
    }

    /** 글이나 다른 장식이 바뀌면 글 요소가 새로 만들어질 수 있다. 화면에 반영된 뒤 다시 잡는다 */
    private repaint() {
      this.view.requestMeasure({ key: this, read: () => this.paint() });
    }

    private paint() {
      // 입력창을 닫는 사이 늦게 온 표시가 닫힌 글을 다시 칠하지 않게
      if (this.closed) return;
      const old = this.range;
      this.range = undefined;
      const span = spans.get(this.view);
      if (span) {
        const a = this.view.domAtPos(span[0], 1);
        const b = this.view.domAtPos(span[1], -1);
        this.range = document.createRange();
        this.range.setStart(a.node, a.offset);
        this.range.setEnd(b.node, b.offset);
      }
      let marks = CSS.highlights.get(NAME);
      if (!marks) CSS.highlights.set(NAME, (marks = new Highlight()));
      if (old) marks.delete(old);
      if (this.range) marks.add(this.range);
    }

    destroy() {
      this.closed = true;
      if (this.range) CSS.highlights.get(NAME)?.delete(this.range);
    }
  },
);

const markPlaying = StateEffect.define<Span | null>();
const playingMark = Decoration.mark({ class: "cm-playing-note" });
const decorated = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    marks = marks.map(tr.changes);
    for (const e of tr.effects) if (e.is(markPlaying)) marks = e.value ? Decoration.set([playingMark.range(e.value[0], e.value[1])]) : Decoration.none;
    return marks;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** 편집기를 만들 때 넣는 확장 */
export function playingNote(): Extension {
  return canHighlight() ? painter : decorated;
}

/** 표시를 at으로 옮긴다 (undefined면 지운다). follow면 그 자리가 보이게 스크롤한다. 입력 중(초점)에는 스크롤하지 않는다 */
export function showPlayingNote(view: EditorView, at: Span | undefined, follow: boolean): void {
  const length = view.state.doc.length;
  const from = at ? Math.min(at[0], length) : 0;
  const to = at ? Math.min(at[1], length) : 0;
  const span: Span | undefined = to > from ? [from, to] : undefined;
  const scroll = at && follow && !view.hasFocus ? [EditorView.scrollIntoView(from, { y: "nearest", yMargin: FOLLOW_MARGIN })] : [];
  const plugin = view.plugin(painter);
  if (!plugin) {
    if (span || view.state.field(decorated).size > 0) view.dispatch({ effects: [markPlaying.of(span ?? null), ...scroll] });
    return;
  }
  // 이미 보이는 자리면 편집기를 갱신하지 않는다 (갱신마다 선택 자리를 다시 읽어 배치를 셈한다)
  if (scroll.length > 0 && hidden(view, from)) view.dispatch({ effects: scroll });
  plugin.show(span);
}

/** 글 자리가 스크롤하는 칸(편집기와 그것을 담은 칸들) 밖에 있고, 스크롤하면 더 보일 수 있는지 */
function hidden(view: EditorView, pos: number): boolean {
  const at = view.coordsAtPos(pos, 1);
  if (!at) return true;
  for (let el: HTMLElement | null = view.scrollDOM; el; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight) continue;
    const page = el === document.documentElement || el === document.body;
    const box = page ? { top: 0, bottom: window.innerHeight } : el.getBoundingClientRect();
    const above = at.top < box.top + FOLLOW_MARGIN && el.scrollTop > 0;
    const below = at.bottom > box.bottom - FOLLOW_MARGIN && el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    if ((above || below) && !["visible", "clip"].includes(getComputedStyle(el).overflowY)) return true;
  }
  return false;
}
