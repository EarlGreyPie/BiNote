import { describe, expect, it } from "vitest";
import { rat, type Marker } from "@mmlce/core";
import { fitText, isDoubleTap, layoutMemoRow, memoRowOn, memoSpotAt, textCells } from "../src/lib/memoRow";
import { barBottom, barTop, eventLabels, eventRow, eventsBottom, inMemoRow, memoLabelAt, memoLabels, type RollView } from "../src/lib/roll";

// 실험실 메모 줄: 마디 번호 줄 위 작업 메모만 보이는 줄 (설계: 작업 메모와 주석 연동 3절)

/** 한 글자 = 10px (한글은 20px) */
const width = (text: string) => textCells(text) * 10;
const memo = (id: string, at: number, label: string, more: Partial<Marker> = {}): Marker => ({ id, at: rat(at), label, kind: "memo", ...more });
const marker = (id: string, at: number, label: string): Marker => ({ id, at: rat(at), label });

describe("메모 줄 켜기", () => {
  it("실험실을 켰고 설정이 켜져 있을 때만 (처음 값 켬은 App 저장 값)", () => {
    expect(memoRowOn(true, true)).toBe(true);
    expect(memoRowOn(false, true)).toBe(false);
    expect(memoRowOn(true, false)).toBe(false);
  });
});

describe("글 폭과 말줄임", () => {
  it("한글·한자·가나는 두 칸", () => {
    expect(textCells("ab")).toBe(2);
    expect(textCells("볼륨")).toBe(4);
    expect(textCells("音量")).toBe(4);
    expect(textCells("17마디")).toBe(6);
  });

  it("들어가면 그대로, 넘치면 앞부분 + …", () => {
    expect(fitText("abcd", 40, width)).toBe("abcd");
    expect(fitText("abcdef", 40, width)).toBe("abc…");
    expect(fitText("다시 확인", 50, width)).toBe("다시…");
    expect(fitText("abcdef", 10, width)).toBe("…");
    expect(fitText("abcdef", 5, width)).toBe("");
  });

  it("여러 줄 메모는 첫 줄만 쓰고 …", () => {
    expect(fitText("첫 줄\n둘째 줄", 1000, width)).toBe("첫 줄…");
    expect(fitText("\n둘째 줄", 1000, width)).toBe("둘째 줄");
  });
});

describe("메모 줄 자리", () => {
  const pos = (at: { n: number; d: number }) => (at.n / at.d) * 100;

  it("작업 메모만 자리순으로, 구조 마커는 빼고", () => {
    const spots = layoutMemoRow([memo("b", 2, "뒤"), marker("m", 1, "A"), memo("a", 0, "앞")], pos, width);
    expect(spots.map((s) => s.id)).toEqual(["a", "b"]);
  });

  it("다음 메모 앞까지 쓰고 넘치면 말줄임, 마지막 메모는 끝까지", () => {
    const spots = layoutMemoRow([memo("a", 0, "abcdefghijkl"), memo("b", 1, "abcdefghijkl")], pos, width, 1000);
    // 앞 메모: 2부터 다음 글 칸(102) - 4 = 98까지 → 깃발+빈칸 20px, 글 76px → 6자 + …
    expect(spots[0]!.left).toBe(2);
    expect(spots[0]!.shown).toBe("✎ abcdef…");
    expect(spots[0]!.cut).toBe(true);
    expect(spots[0]!.right).toBeLessThanOrEqual(spots[1]!.left - 4);
    expect(spots[1]!.shown).toBe("✎ abcdefghijkl");
    expect(spots[1]!.cut).toBe(false);
  });

  it("같은 자리 메모는 깃발이 겹치지 않게 뒤로 민다 (앞 것은 깃발만)", () => {
    const spots = layoutMemoRow([memo("a", 0, "하나"), memo("b", 0, "둘")], pos, width);
    expect(spots[1]!.left).toBeGreaterThanOrEqual(spots[0]!.left + 10 + 4);
    expect(spots[0]!.shown).toBe("✎");
    expect(spots[1]!.pos).toBe(spots[0]!.pos);
  });

  it("끝낸 메모는 체크, 범위 메모는 끝 자리", () => {
    const [s] = layoutMemoRow([memo("a", 1, "x", { done: true, end: rat(3) })], pos, width);
    expect(s!.shown).toBe("✓ x");
    expect(s!.done).toBe(true);
    expect(s!.pos).toBe(100);
    expect(s!.endPos).toBe(300);
  });

  it("누른 자리의 메모 (뒤 것 먼저)", () => {
    const spots = layoutMemoRow([memo("a", 0, "ab"), memo("b", 1, "cd")], pos, width);
    expect(memoSpotAt(spots, 10)?.id).toBe("a");
    expect(memoSpotAt(spots, 110)?.id).toBe("b");
    expect(memoSpotAt(spots, 70)).toBeUndefined();
  });
});

describe("롤 메모 줄", () => {
  const base: RollView = { orientation: "horizontal", width: 600, height: 400, start: 0, pxPerWhole: 100, edgePitch: 84, pxPerKey: 12, keyboard: 44, barRow: 14, eventRow: 14 };
  const on: RollView = { ...base, memoRow: 18 };
  const events = { tempo: [], timeSig: [{ at: rat(0), beats: 4, unit: 4 }], markers: [marker("m", 1, "A"), memo("n", 2, "메모")] };

  it("메모 줄이 없으면 자리는 그대로 (마디 번호 줄이 맨 위)", () => {
    expect(barTop(base)).toBe(0);
    expect(eventsBottom(base)).toBe(14 + 28);
    expect(memoLabels(base, events.markers)).toEqual([]);
    expect(eventLabels(base, events).some((l) => l.memo)).toBe(true);
  });

  it("메모 줄이 있으면 마디 번호 줄·이벤트 줄이 그만큼 아래로, 메모는 이벤트 줄에서 빠진다", () => {
    expect(barTop(on)).toBe(18);
    expect(barBottom(on)).toBe(32);
    expect(eventsBottom(on)).toBe(32 + 28);
    const labels = eventLabels(on, events);
    expect(labels.some((l) => l.memo)).toBe(false);
    expect(labels.find((l) => l.kind === "marker")?.y).toBe(32 + 14);
    expect(eventRow(on, 100, 20)).toBeUndefined();
    expect(eventRow(on, 100, 33)).toBe(0);
    expect(eventRow(on, 100, 50)).toBe(1);
  });

  it("메모 줄 글 칸과 누르기", () => {
    const [l] = memoLabels(on, events.markers);
    expect(l!.id).toBe("n");
    expect(l!.x).toBe(44 + 200 + 2);
    expect(l!.y + l!.h).toBeLessThanOrEqual(18);
    expect(inMemoRow(on, 100, 5)).toBe(true);
    expect(inMemoRow(on, 30, 5)).toBe(false);
    expect(inMemoRow(on, 100, 20)).toBe(false);
    expect(memoLabelAt(on, [l!], l!.x + 3, 8)?.id).toBe("n");
    expect(memoLabelAt(on, [l!], l!.x + 3, 25)).toBeUndefined();
  });

  it("세로 롤은 마디 번호 줄 왼쪽 칸, 걸린 자리 위에 칸 폭에 맞춰 줄이고 겹치면 위로 민다", () => {
    const v: RollView = { ...on, orientation: "vertical", memoRow: 70 };
    const ls = memoLabels(v, [memo("a", 1, "아주 긴 메모 글입니다"), memo("b", 1, "둘")]);
    expect(ls[0]!.x).toBe(2);
    expect(ls[0]!.w).toBeLessThanOrEqual(66);
    expect(ls[0]!.cut).toBe(true);
    expect(ls[0]!.y + ls[0]!.h).toBe(ls[0]!.pos);
    expect(ls[1]!.y).toBe(ls[0]!.y - ls[1]!.h);
    expect(barTop(v)).toBe(70);
    expect(eventLabels(v, { tempo: [], timeSig: [], markers: [marker("m", 1, "A")] })[0]!.x).toBe(72);
  });
});

describe("두 번 누르기", () => {
  it("가까운 때·자리만 (터치는 넓게)", () => {
    const a = { t: 0, x: 10, y: 10 };
    expect(isDoubleTap(undefined, a, false)).toBe(false);
    expect(isDoubleTap(a, { t: 300, x: 12, y: 10 }, false)).toBe(true);
    expect(isDoubleTap(a, { t: 500, x: 10, y: 10 }, false)).toBe(false);
    expect(isDoubleTap(a, { t: 200, x: 25, y: 10 }, false)).toBe(false);
    expect(isDoubleTap(a, { t: 200, x: 25, y: 10 }, true)).toBe(true);
  });
});

describe("주석에서 온 트랙 메모 (메모 줄)", () => {
  it("글은 [x]와 앞뒤 빈칸을 뺀 메모 글, 앞에 트랙 색 점 자리를 둔다", async () => {
    const { layoutMemoRow, memoDotSplit, TRACK_DOT } = await import("../src/lib/memoRow");
    const { rat } = await import("@mmlce/core");
    const spots = layoutMemoRow(
      [
        { id: "m1", at: rat(0), label: " [x] 볼륨 ", kind: "memo", done: true, trackId: "t1" },
        { id: "m2", at: rat(1), label: "곡 메모", kind: "memo" },
      ],
      (at) => at.n * 100,
      (text) => text.length * 6,
    );
    expect(spots[0]!.text).toBe("볼륨");
    expect(spots[0]!.trackId).toBe("t1");
    expect(spots[0]!.shown.startsWith(TRACK_DOT + " ")).toBe(true);
    expect(memoDotSplit(spots[0]!)).toEqual({ dot: true, rest: "✓ 볼륨", prefix: TRACK_DOT + " " });
    expect(memoDotSplit(spots[1]!)).toEqual({ dot: false, rest: spots[1]!.shown, prefix: "" });
  });
});
