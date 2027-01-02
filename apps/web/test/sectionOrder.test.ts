import { describe, expect, it } from "vitest";
import { rat, ratKey, type Rat, type Song } from "@mmlce/core";
import { adviseJoint, jointTable, planSectionOrder } from "@mmlce/mml";
import {
  alignJoint, canMove, canRepeat, divide, dropItem, everyBars, freshOrder, hasCuts, jointExcerpt, jointIds, jointSpan, moveBy, moveTo, nudge, orderPieces, parsePlaces, partName, partRange, putBack, rangeText, removedParts,
  repeatItem, reopenOrder, resetOrder, sameOrder, setRest, splitAt, takeChoice, workOrder, type OrderState, type PartName,
} from "../src/lib/sectionOrder";
import { orderSong } from "./orderSongs";

// 구간 순서 바꾸기 (실험실 sectionOrder): 창의 상태와 동작

const song = orderSong({ markers: true });
const plain = orderSong();
const name = (n: PartName) => ("label" in n ? n.label : "head" in n ? "처음" : `${n.bar}${n.beat ? `:${n.beat}` : ""}마디`);
const show = (s: OrderState, of: Song = song) => s.items.map((x) => `${name(partName(of, s, x.from))} ${rangeText(partRange(of, x))}`);
const out = (s: OrderState, of: Song = song) => removedParts(s).map((x) => `${name(partName(of, s, x.from))} ${rangeText(partRange(of, x))}`);
const bar = (n: number, beat = 1): Rat => rat((n - 1) * 4 + beat - 1, 4);
const uid = (s: OrderState, k: number) => s.items[k]!.uid;
const START = ["1절 1-16", "2절 17-24", "드럼만 25-28", "3절 29-44"];

describe("옮기기, 빼기, 한 번 더", () => {
  const s = freshOrder(song);
  it("처음에는 구조 마커 구간이 그대로 놓이고 지금 곡과 같다", () => {
    expect(show(s)).toEqual(START);
    expect(sameOrder(s)).toBe(true);
    expect(out(s)).toEqual([]);
    expect(jointIds(s)).toEqual([]);
  });
  it("옮기면 끊어진 자리만 연결 지점이 되고, 제자리로 옮기면 다시 같은 곡이다", () => {
    const moved = moveBy(song, s, uid(s, 1), 1);
    expect(show(moved)).toEqual(["1절 1-16", "드럼만 25-28", "2절 17-24", "3절 29-44"]);
    expect(jointIds(moved)).toHaveLength(3);
    expect(sameOrder(moved)).toBe(false);
    expect(sameOrder(moveBy(song, moved, uid(s, 1), -1))).toBe(true);
    expect(moveTo(song, s, uid(s, 0), 99).items.at(-1)!.uid).toBe(uid(s, 0));
    expect(canMove(song, s, uid(s, 0), -1)).toBe(false);
  });
  it("빼면 뺀 구간에 남고 넣으면 원래 자리로 돌아온다", () => {
    const dropped = dropItem(s, uid(s, 2));
    expect(out(dropped)).toEqual(["드럼만 25-28"]);
    expect(jointIds(dropped)).toEqual([uid(s, 3)]);
    const back = putBack(song, dropped, removedParts(dropped)[0]!);
    expect(show(back)).toEqual(START);
    expect(sameOrder(back)).toBe(true);
  });
  it("모두 빼도 하나씩 다시 넣을 수 있다", () => {
    let none = s;
    for (const x of s.items) none = dropItem(none, x.uid);
    expect(out(none)).toEqual(START);
    for (const k of [3, 0, 1, 0]) none = putBack(song, none, removedParts(none)[Math.min(k, removedParts(none).length - 1)]!);
    expect(show(none)).toEqual(START);
  });
  it("한 번 더 넣으면 마커 이름에 번호가 붙고, 4배를 넘으면 더 넣지 않는다", () => {
    let twice = repeatItem(song, s, uid(s, 1));
    expect(orderPieces(song, twice, name).map((p) => p.copy ?? 1)).toEqual([1, 1, 2, 1, 1]);
    const plan = planSectionOrder(song, orderPieces(song, twice, name));
    expect(plan.ok && plan.song.markers.map((m) => m.label)).toEqual(["1절", "2절", "2절 (2)", "드럼만", "3절"]);
    for (let k = 0; k < 50; k++) twice = repeatItem(song, twice, uid(s, 0));
    expect(canRepeat(song, twice, uid(s, 0))).toBe(false);
    expect(twice.items.reduce((n, x) => n + (x.to.n / x.to.d - x.from.n / x.from.d), 0)).toBeLessThanOrEqual(44 * 4);
  });
  it("못갖춘마디가 든 구간은 맨 앞에서 움직이지 않는다", () => {
    const p = orderSong({ pickup: true });
    const cut = divide(p, freshOrder(p), everyBars(p, freshOrder(p).end, 8));
    expect(moveBy(p, cut, uid(cut, 0), 1)).toBe(cut);
    expect(canRepeat(p, cut, uid(cut, 0))).toBe(false);
    expect(moveTo(p, cut, uid(cut, 2), 0).items[0]!.uid).toBe(uid(cut, 0));
    const dropped = dropItem(cut, uid(cut, 0));
    expect(putBack(p, dropped, removedParts(dropped)[0]!).items[0]!.from).toEqual(rat(0));
  });
});

describe("나누기", () => {
  it("구조 마커가 없는 곡은 한 구간이고, N마디마다 나누면 앞서 나눈 자리를 바꾼다", () => {
    const s = freshOrder(plain);
    expect(show(s, plain)).toEqual(["1마디 1-44"]);
    const eight = divide(plain, s, everyBars(plain, s.end, 8));
    expect(show(eight, plain)).toEqual(["1마디 1-8", "9마디 9-16", "17마디 17-24", "25마디 25-32", "33마디 33-40", "41마디 41-44"]);
    expect(sameOrder(eight)).toBe(true);
    expect(hasCuts(plain, eight)).toBe(true);
    expect(divide(plain, eight, everyBars(plain, s.end, 16)).items).toHaveLength(3);
    // 순서를 바꾼 뒤에는 바꾼 순서를 지키고 더 나눈다
    const moved = moveBy(plain, eight, uid(eight, 0), 1);
    expect(show(divide(plain, moved, [bar(5)]), plain).slice(0, 3)).toEqual(["9마디 9-16", "1마디 1-4", "5마디 5-8"]);
  });
  it("선택한 구간만 박 자리에서도 나눈다", () => {
    const s = freshOrder(song);
    const cut = splitAt(s, [bar(20, 3)], uid(s, 1));
    expect(show(cut)).toEqual(["1절 1-16", "2절 17-20:2", "20:3마디 20:3-24", "드럼만 25-28", "3절 29-44"]);
    expect(sameOrder(cut)).toBe(true);
    expect(show(resetOrder(dropItem(cut, uid(cut, 0))))).toEqual(show(cut));
  });
  it("자리 읽기: 마디와 박. 범위, 없는 박, 곡 밖은 읽지 않는다", () => {
    const end = freshOrder(song).end;
    expect(parsePlaces(song, end, "9, 20:3")!.map(ratKey)).toEqual([bar(9), bar(20, 3)].map(ratKey));
    for (const bad of ["", "9-12", "20:5", "20:1.5", "99", "1", "가"]) expect(parsePlaces(song, end, bad), bad).toBeUndefined();
  });
  it("쉼이 든 연결 지점의 앞 조각을 나눠도 쉼이 남는다", () => {
    const s = freshOrder(song);
    const dropped = dropItem(s, uid(s, 2));
    const rested = setRest(dropped, uid(s, 3), "bar");
    const cut = splitAt(rested, [bar(20)], uid(s, 1));
    expect(orderPieces(song, cut, name).at(-1)!.rest).toEqual(rat(1));
    // 앞 조각이 달라지면 쉼은 없어진다
    expect(orderPieces(song, moveBy(song, rested, uid(s, 1), -1), name).every((p) => !p.rest)).toBe(true);
  });
});

describe("연결 지점", () => {
  const s = freshOrder(song);
  const dropped = dropItem(s, uid(s, 2));
  const at = uid(s, 3);
  it("추천한 자리로 정하면 두 구간이 줄고 줄어든 마디는 뺀 구간에 더해진다. 다시 넣으면 원래대로다", () => {
    const span = jointSpan(dropped, at)!;
    expect([span.left.from, span.right.to].map(ratKey)).toEqual([rat(0), dropped.end].map(ratKey));
    const { state, right } = takeChoice(dropped, at, { left: bar(23), right: bar(31) });
    expect(show(state)).toEqual(["1절 1-16", "2절 17-22", "3절 31-44"]);
    expect(out(state)).toEqual(["2절 23-24", "드럼만 25-28", "3절 29-30"]);
    expect(right).toBe(at);
    let back = state;
    for (let k = 0; k < 3; k++) back = putBack(song, back, removedParts(back)[0]!);
    expect(show(back)).toEqual(START);
    expect(sameOrder(back)).toBe(true);
  });
  it("앞 구간을 통째로 넘어서 정하면 그 앞 구간에서 자른다", () => {
    const { state } = takeChoice(dropped, at, { left: bar(9), right: bar(29) });
    expect(show(state)).toEqual(["1절 1-8", "3절 29-44"]);
  });
  it("추천이 가리키는 자리마다 새 곡을 만들 수 있고 들어 볼 짧은 곡은 앞뒤 2마디다", () => {
    const advice = adviseJoint(song, jointTable(song), jointSpan(dropped, at)!);
    const all = [advice.asIs, ...advice.tiers.flatMap((t) => t.choices)];
    expect(all.length).toBeGreaterThan(1);
    for (const c of all) {
      const { state } = takeChoice(dropped, at, c);
      expect(planSectionOrder(song, orderPieces(song, state, name)).ok).toBe(true);
      const short = jointExcerpt(song, dropped, at, c)!;
      expect(Math.max(...short.tracks.flatMap((t) => t.notes.map((n) => n.start.n / n.start.d + n.dur.n / n.dur.d)))).toBeLessThanOrEqual(4);
    }
  });
  it("한 박씩 옮기고, 마디선이 어긋나면 넣는 짧은 마디를 없앨 수 있다", () => {
    const moved = nudge(song, dropped, at, "left", -1)!;
    expect(show(moved)[1]).toBe("2절 17-24:3");
    const plan = planSectionOrder(song, orderPieces(song, moved, name));
    const short = plan.ok ? plan.joints[0]!.short : undefined;
    expect(short?.beats).toBe(3);
    const fixed = alignJoint(song, moved, at, short!.length)!;
    const again = planSectionOrder(song, orderPieces(song, fixed, name));
    expect(again.ok && again.joints[0]!.short).toBeUndefined();
    expect(nudge(song, nudge(song, dropped, at, "right", -1)!, at, "right", 1)!.items).toEqual(dropped.items);
  });
});

describe("기억과 계산", () => {
  it("구간이 그대로면 기억한 순서를 이어 쓰고, 마커가 바뀌면 처음부터다", () => {
    const s = freshOrder(song);
    const kept = dropItem(s, uid(s, 1));
    expect(reopenOrder({ ...song, tracks: song.tracks.slice(1) }, kept)).toBe(kept);
    expect(sameOrder(reopenOrder({ ...song, markers: song.markers.slice(1) }, kept))).toBe(true);
  });
  it("글자 수와 화음은 처음 한 번만 함께 온다", () => {
    const s = freshOrder(song);
    const pieces = orderPieces(song, dropItem(s, uid(s, 0)), name);
    const first = workOrder({ song, pieces, first: true });
    expect(first.before).toHaveLength(5);
    expect(first.chords!.length).toBeGreaterThan(8);
    expect(first.after.every((x, k) => x.chars < first.before![k]!.chars)).toBe(true);
    expect(workOrder({ song, pieces, first: false }).before).toBeUndefined();
  });
});
