import { describe, expect, it } from "vitest";
import { add, barBreaks, barRehearsals, cmp, rat, staffTidy, tidyGrand, todoMemos, toFloat, type Marker, type Note, type StaffBar } from "../src/index.js";

const note = (id: string, start: [number, number], dur: [number, number], pitch = 60, more: Partial<Note> = {}): Note => ({ id, start: rat(...start), dur: rat(...dur), pitch, vol: 10, tie: "none", ...more });
const bars: StaffBar[] = [0, 1, 2, 3].map((i) => ({ start: rat(i), end: rat(i + 1), beats: 4, unit: 4, fifths: 0 }) as unknown as StaffBar);
const lens = (l: readonly Note[]) => l.map((n) => toFloat(n.dur));

describe("보기 정리: 짧은 틈 메우기", () => {
  const gap = rat(1, 16);
  it("한도 안이고 음 길이의 절반을 넘지 않는 틈만 다음 음 앞까지 잇고, 받은 음은 그대로 둔다", () => {
    const list = [note("a", [0, 1], [3, 16]), note("b", [1, 4], [1, 8]), note("c", [1, 2], [1, 32]), note("d", [9, 16], [1, 4])];
    const before = JSON.stringify(list);
    const r = staffTidy([list], bars, { gap });
    // a: 틈 1/16 → 메움. b: 틈 1/8 → 한도 밖. c: 틈 1/32이지만 음(1/32)의 절반보다 길다
    expect(lens(r.lists[0]!)).toEqual([0.25, 0.125, 1 / 32, 0.25]);
    expect([r.gaps, r.overlaps]).toEqual([1, 0]);
    expect(JSON.stringify(list)).toBe(before);
    expect(lens(staffTidy([list], bars, { gap: rat(1, 8) }).lists[0]!)[1]).toBe(0.125);
  });
  it("마디선과 마지막 음, &로 이은 음은 그대로 두고, 마디 끝까지만 늘린다", () => {
    const list = [note("a", [1, 2], [7, 16]), note("b", [17, 16], [1, 4]), note("c", [3, 2], [1, 4], 60, { tie: "next" }), note("d", [7, 4], [3, 16]), note("e", [2, 1], [1, 4])];
    // a는 다음 음(1.0625)이 아니라 마디선(1)까지. d는 앞에서 &로 이어졌다
    const r = staffTidy([list], bars, { gap: rat(1, 8) });
    expect(lens(r.lists[0]!)).toEqual([0.5, 0.25, 0.25, 0.1875, 0.25]);
  });
  it("규칙이 없거나 바뀐 것이 없으면 받은 목록 그대로 (다시 그리지 않게)", () => {
    const lists = [[note("a", [0, 1], [1, 4]), note("b", [1, 4], [1, 4])]];
    expect(staffTidy(lists, bars, {}).lists).toBe(lists);
    expect(staffTidy(lists, bars, { gap, overlap: true }).lists).toBe(lists);
  });
});

describe("보기 정리: 겹친 음", () => {
  it("한 단에 모은 다른 트랙의 음과 16분음표까지 겹치면 줄이고, 두 성부로 겹친 것은 둔다", () => {
    const up = [note("a", [0, 1], [9, 32], 72), note("b", [1, 2], [1, 1], 74)];
    const low = [note("c", [1, 4], [1, 4], 60), note("d", [3, 4], [1, 4], 62)];
    const r = staffTidy([up, low], bars, { overlap: true });
    expect([lens(r.lists[0]!), lens(r.lists[1]!)]).toEqual([[0.25, 1], [0.25, 0.25]]);
    expect([r.gaps, r.overlaps]).toEqual([0, 1]);
    expect(staffTidy([up], bars, { overlap: true }).overlaps).toBe(0);
  });
  it("큰보표는 위아래 단을 따로 본다: 다른 단의 음과 겹친 것은 정리하지 않는다", () => {
    const mixed = [note("a", [0, 1], [9, 32], 72), note("c", [1, 4], [1, 4], 40)];
    const other = [note("b", [1, 4], [1, 4], 70), note("e", [0, 1], [9, 32], 45)];
    const r = tidyGrand([mixed, other], bars, { overlap: true });
    expect(r.overlaps).toBe(2);
    expect(tidyGrand([[mixed[0]!], [mixed[1]!]], bars, { overlap: true }).overlaps).toBe(0);
  });
  it("무작위: 정리한 뒤에도 시작과 높이는 같고 길이는 절반 넘게 바뀌지 않으며 마디선을 새로 넘지 않는다", () => {
    let seed = 7;
    const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 200; round++) {
      const lists = [0, 1].map((t) => {
        let at = rat(0);
        return Array.from({ length: 12 }, (_, i) => {
          at = add(at, rat(r(3), 32));
          const n: Note = { ...note(`${t}${i}`, [0, 1], [1 + r(12), 32], 50 + r(30)), start: at };
          at = add(at, n.dur);
          return n;
        });
      });
      const out = staffTidy(lists, bars, { gap: rat(1, 8), overlap: true });
      out.lists.forEach((l, t) =>
        l.forEach((n, i) => {
          const was = lists[t]![i]!;
          expect([n.id, n.start, n.pitch]).toEqual([was.id, was.start, was.pitch]);
          expect(Math.abs(toFloat(n.dur) / toFloat(was.dur) - 1)).toBeLessThanOrEqual(0.5);
          const line = (x: Note) => bars.filter((b) => cmp(b.start, x.start) > 0 && cmp(add(x.start, x.dur), b.start) > 0).length;
          expect(line(n)).toBeLessThanOrEqual(line(was));
        }),
      );
    }
  });
});

describe("인쇄 줄바꿈과 연습 기호의 마디", () => {
  const br = (id: string, at: [number, number], print: "line" | "page"): Marker => ({ id, at: rat(...at), label: "줄 바꿈", kind: "memo", print });
  it("그 자리가 든 마디에 걸고, 첫 마디와 곡 밖은 뺀다. 한 마디에 둘이면 쪽 바꿈", () => {
    const markers = [br("a", [1, 2], "line"), br("b", [5, 4], "line"), br("c", [3, 2], "page"), br("d", [7, 4], "line"), br("e", [3, 1], "line"), br("f", [9, 1], "page")];
    expect([...barBreaks(markers, bars)]).toEqual([[1, "page"], [3, "line"]]);
  });
  it("할 일 메모로 세지 않고, 연습 기호는 구조 마커만 마디마다 첫 이름", () => {
    const markers: Marker[] = [br("a", [1, 1], "line"), { id: "m", at: rat(1), label: "확인", kind: "memo" }, { id: "x", at: rat(3, 2), label: "후렴" }, { id: "y", at: rat(1), label: " " }, { id: "z", at: rat(7, 4), label: "뒤" }];
    expect(todoMemos(markers).map((m) => m.id)).toEqual(["m"]);
    expect([...barRehearsals(markers, bars)]).toEqual([[1, "후렴"]]);
  });
});
