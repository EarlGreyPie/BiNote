import { describe, expect, it } from "vitest";
import { unrollGp, type GpBar } from "../src/index.js";

/** 마디 하나를 짧게: "|:" 되돌이 시작, ":|3" 세 번, "[12]" 1·2번 괄호, 그 밖은 이동 표시 */
function bar(text = ""): GpBar {
  const out: { -readonly [K in keyof GpBar]: GpBar[K] } = { beats: 4, unit: 4, fifths: 0 };
  const signs: string[] = [];
  for (const word of text.split(" ").filter(Boolean)) {
    if (word === "|:") out.repeatStart = true;
    else if (word.startsWith(":|")) out.repeatEnd = Number(word.slice(2) || 2);
    else if (word.startsWith("[")) out.endings = [...word.slice(1, -1)].reduce((m, d) => m | (1 << (Number(d) - 1)), 0);
    else signs.push(word);
  }
  if (signs.length > 0) out.directions = signs as unknown as NonNullable<GpBar["directions"]>;
  return out;
}
/** 치는 순서를 1부터 센 마디 번호로 */
const play = (...bars: string[]) => {
  const r = unrollGp(bars.map(bar));
  return `${r.order.map((i) => i + 1).join(" ")}${r.unresolved ? ` ?${r.unresolved}` : ""}`;
};

describe("기타 프로 도돌이표 펼치기", () => {
  it("표시가 없으면 적힌 순서", () => expect(play("", "", "")).toBe("1 2 3"));
  it("두 번, 세 번", () => {
    expect(play("", "|:", ":|", "")).toBe("1 2 3 2 3 4");
    expect(play("|: :|3", "")).toBe("1 1 1 2");
  });
  it("시작 표시가 없으면 곡 처음, 앞 되돌이가 있으면 그 뒤부터", () => {
    expect(play("", ":|", "")).toBe("1 2 1 2 3");
    expect(play("|:", ":|", "", ":|", "")).toBe("1 2 1 2 3 4 3 4 5");
  });
  it("끝맺음 괄호", () => {
    expect(play("|:", "[1] :|", "[2]", "")).toBe("1 2 1 3 4");
    // 2번 괄호에도 끝 표시가 있는 파일
    expect(play("|:", "[1] :|", "[2] :|", "")).toBe("1 2 1 3 4");
    // 1·2번을 함께, 3번 따로
    expect(play("|:", "[12] :|3", "[3]", "")).toBe("1 2 1 2 1 3 4");
    // 1번 괄호만 적고 2번째는 표시 없이 이어지는 파일
    expect(play("|:", "[1] :|", "", "")).toBe("1 2 1 3 4");
  });
  it("여러 마디 괄호: 첫 마디에만 적었거나 마디마다 적었거나 같다", () => {
    expect(play("|:", "[1]", ":|", "[2]", "", "")).toBe("1 2 3 1 4 5 6");
    expect(play("|:", "[1]", "[1] :|", "[2]", "[2]", "")).toBe("1 2 3 1 4 5 6");
    // 가운데 괄호가 여러 마디여도 마지막 괄호까지 한 묶음이다
    expect(play("|:", "[1]", ":|", "[2]", ":|", "[3]", "")).toBe("1 2 3 1 4 5 1 6 7");
    expect(play("|:", "[1] :|", "[2]", "[2] :|", "[3]", "")).toBe("1 2 1 3 4 1 5 6");
  });
  it("끝맺음 괄호가 있는 되돌이 뒤에 시작 표시 없는 되돌이가 이어진다", () => {
    expect(play("|:", "[1] :|", "[2]", "", ":|", "")).toBe("1 2 1 3 4 5 4 5 6");
    expect(play("|:", "[1] :|", "[2]", "", "[1] :|", "[2]", "")).toBe("1 2 1 3 4 5 4 6 7");
  });
  it("겹친 되돌이", () => {
    expect(play("|:", "|:", ":|", ":|", "")).toBe("1 2 3 2 3 4 1 2 3 2 3 4 5");
  });
  it("D.C. al Fine", () => expect(play("", "fine", "", "dcFine", "")).toBe("1 2 3 4 1 2"));
  it("D.C.로 돌아간 뒤에는 되돌이를 한 번만, 마지막 괄호로", () => {
    expect(play("|:", "[1] :|", "[2] fine", "dcFine")).toBe("1 2 1 3 4 1 3");
  });
  it("D.S. al Coda", () => {
    expect(play("", "segno", "daCoda", "dsCoda", "coda", "")).toBe("1 2 3 4 2 3 5 6");
    // Coda 안의 되돌이는 처음 치는 곳이라 되풀이한다
    expect(play("segno", "daCoda", "dsCoda", "coda |:", ":|")).toBe("1 2 3 1 2 4 5 4 5");
  });
  it("D.S.S. al Double Coda", () => {
    expect(play("segno", "segnoSegno daDoubleCoda", "dssDoubleCoda", "doubleCoda")).toBe("1 2 3 2 4");
  });
  it("되돌이 끝에 적힌 D.S.는 되풀이를 마친 뒤 뛴다", () => {
    expect(play("segno", "|:", ":| ds", "")).toBe("1 2 3 2 3 1 2 3 4");
  });
  it("가리키는 곳이 없는 표시는 건너뛰고 센다", () => {
    expect(play("", "ds", "")).toBe("1 2 3 ?1");
    expect(play("", "dcFine", "")).toBe("1 2 3 ?1");
    expect(play("segno", "daCoda", "dsCoda")).toBe("1 2 3 ?2");
    expect(play("|:", "", "")).toBe("1 2 3 ?1");
  });
  it("한도를 넘으면 적힌 대로", () => {
    const bars = [bar("|:"), bar(":|50")];
    expect(unrollGp(bars, 40)).toEqual({ order: [0, 1], unresolved: 0, tooLong: true });
    expect(unrollGp(bars, 100).order).toHaveLength(100);
    // 되돌이 없이 원래 긴 곡은 그대로
    expect(unrollGp(Array.from({ length: 50 }, () => bar()), 40).tooLong).toBe(false);
  });
});
