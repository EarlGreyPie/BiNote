import { describe, expect, it } from "vitest";
import { autoCloseComment, commentSpans, toggleComment, type TextChange } from "../src/lib/mmlCommentKeys";

const apply = (text: string, c: TextChange) => text.slice(0, c.from) + c.insert + text.slice(c.to);

describe("주석 입력 돕기", () => {
  it("주석 범위를 찾는다 (닫히지 않은 것은 글 끝까지)", () => {
    expect(commentSpans("c /* a */ d /* b")).toEqual([
      { from: 2, to: 9, closed: true },
      { from: 12, to: 16, closed: false },
    ]);
  });

  it("/ 뒤에 *를 치면 */를 같이 넣고 커서를 사이에 둔다", () => {
    const c = autoCloseComment("cde /", 5, 5, "*")!;
    expect(apply("cde /", c)).toBe("cde /**/");
    expect(c.anchor).toBe(6);
  });

  it("주석 안에서 */를 치는 중이면 넣지 않는다", () => {
    expect(autoCloseComment("/* a /", 6, 6, "*")).toBeUndefined();
    expect(autoCloseComment("c *", 3, 3, "*")).toBeUndefined();
    expect(autoCloseComment("c /", 3, 3, "a")).toBeUndefined();
    // 앞 주석의 닫는 */ 바로 뒤
    expect(autoCloseComment("/* a */", 7, 7, "*")).toBeUndefined();
  });

  it("고른 글을 묶고 다시 푼다", () => {
    const wrap = toggleComment("cdef gab", 0, 4);
    const wrapped = apply("cdef gab", wrap);
    expect(wrapped).toBe("/* cdef */ gab");
    const un = toggleComment(wrapped, wrap.anchor, wrap.head!);
    expect(apply(wrapped, un)).toBe("cdef gab");
  });

  it("커서가 주석 안이면 그 주석을 푼다, 밖이면 빈 주석을 넣는다", () => {
    expect(apply("c /* x */ d", toggleComment("c /* x */ d", 5, 5))).toBe("c x d");
    const empty = toggleComment("c d", 1, 1);
    expect(apply("c d", empty)).toBe("c/**/ d");
    expect(empty.anchor).toBe(3);
    // 주석 바로 뒤 커서는 주석 안이 아니다
    expect(apply("/*a*/c", toggleComment("/*a*/c", 5, 5))).toBe("/*a*//**/c");
  });

  it("주석이 든 범위를 고르면 묶지 않고 안의 주석을 푼다 (주석 안에 주석이 생기지 않게)", () => {
    const text = "c /* a */ d /* b */ e";
    expect(apply(text, toggleComment(text, 0, text.length))).toBe("c a d b e");
  });
});
