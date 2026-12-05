/**
 * MML 칸의 주석 입력 돕기 (실험실 작업 메모). 글과 고른 범위만 받아 바뀔 글과 커서를 돌려주는 순수 함수라 편집기 없이 시험한다.
 * - `/*`를 치면 `*\/`를 바로 뒤에 같이 넣는다 (주석이 열린 채로 남아 뒤 음이 꺼지지 않게)
 * - Ctrl+/: 고른 글을 주석으로 묶거나, 이미 주석이면 푼다
 */

export interface TextChange {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
  /** 바뀐 뒤 커서(또는 고른 범위) */
  readonly anchor: number;
  readonly head?: number;
}

/** text의 주석 범위들 [시작, 끝) (끝은 `*\/` 뒤, 닫히지 않은 주석은 글 끝까지, closed=false) */
export function commentSpans(text: string): { from: number; to: number; closed: boolean }[] {
  const out: { from: number; to: number; closed: boolean }[] = [];
  let i = 0;
  for (;;) {
    const open = text.indexOf("/*", i);
    if (open < 0) return out;
    const close = text.indexOf("*/", open + 2);
    if (close < 0) {
      out.push({ from: open, to: text.length, closed: false });
      return out;
    }
    out.push({ from: open, to: close + 2, closed: true });
    i = close + 2;
  }
}

/** pos가 주석 안(여는 `/*` 뒤부터 닫는 `*\/` 앞까지)인지 */
function insideComment(text: string, pos: number): boolean {
  return commentSpans(text).some((s) => pos >= s.from + 2 && (s.closed ? pos <= s.to - 2 : true));
}

/**
 * 글자 typed를 from~to 자리에 칠 때 주석 닫기를 같이 넣을지. `/` 바로 뒤에 `*`를 쳐서 주석이 새로 열리면 `*` 뒤에 `*\/`를 넣고 커서를 그 사이에 둔다.
 * 이미 주석 안이면(닫는 `*\/`를 치는 중 등) 넣지 않는다. 할 일이 없으면 undefined
 */
export function autoCloseComment(text: string, from: number, to: number, typed: string): TextChange | undefined {
  if (typed !== "*" || from !== to || from === 0 || text[from - 1] !== "/") return undefined;
  if (insideComment(text, from - 1)) return undefined;
  // `/`가 앞 주석의 닫는 `*\/`의 일부면(`*\/` 바로 뒤에 `*`) 새 주석이 아니다
  if (from >= 2 && text[from - 2] === "*" && insideComment(text, from - 2)) return undefined;
  return { from, to, insert: "**/", anchor: from + 1 };
}

/**
 * Ctrl+/: 고른 범위를 주석으로 묶고 푼다.
 * - 고른 범위(또는 커서)가 주석 하나 안에 있으면 그 주석을 푼다 (`/*`·`*\/`와 그 바로 안쪽 빈칸 하나만 지운다)
 * - 고른 범위에 주석이 들어 있으면 그 주석들을 모두 푼다 (주석 안에 주석을 만들지 않게)
 * - 아니면 고른 글을 `/* … *\/`로 묶는다. 고른 글이 없으면 빈 주석을 넣고 커서를 그 안에 둔다
 */
export function toggleComment(text: string, from: number, to: number): TextChange {
  const spans = commentSpans(text);
  // 커서는 주석 양 끝(바로 앞·바로 뒤)이 아니라 안쪽에 있어야 그 주석으로 본다
  const around = spans.find((s) => (from === to ? from > s.from && from < s.to : from >= s.from && to <= s.to));
  const hit = around ? [around] : from === to ? [] : spans.filter((s) => s.from < to && s.to > from);
  if (hit.length) {
    const lo = Math.min(...hit.map((s) => s.from));
    const hi = Math.max(...hit.map((s) => s.to));
    let out = "";
    let at = lo;
    for (const s of hit) {
      out += text.slice(at, s.from);
      out += unwrap(text.slice(s.from, s.to), s.closed);
      at = s.to;
    }
    out += text.slice(at, hi);
    return { from: lo, to: hi, insert: out, anchor: lo, head: lo + out.length };
  }
  if (from === to) return { from, to, insert: "/**/", anchor: from + 2 };
  const body = text.slice(from, to);
  const insert = `/* ${body} */`;
  return { from, to, insert, anchor: from, head: from + insert.length };
}

/** 주석 글 하나에서 여닫는 표시를 뗀다 (바로 안쪽 빈칸 하나씩도) */
function unwrap(comment: string, closed: boolean): string {
  let body = comment.slice(2, closed ? -2 : undefined);
  if (body.startsWith(" ")) body = body.slice(1);
  if (closed && body.endsWith(" ")) body = body.slice(0, -1);
  return body;
}
