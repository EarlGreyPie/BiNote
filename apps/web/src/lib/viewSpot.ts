import { toFloat, type Rat } from "@mmlce/core";

/**
 * 곡 자리로 적어 둔 화면 상태(편집 커서, 반복 구간, 꺼 둔 반복 구간)와 격자. 곡 시간을 늘이거나 줄이는 편집에서
 * 음과 함께 옮기고, 실행 취소·다시 실행이 그 칸을 지날 때 되돌린다
 */
export interface ViewSpot {
  readonly cursor: number | undefined;
  readonly cursorExact: Rat | undefined;
  readonly loop: readonly [number, number] | undefined;
  readonly loopExact: readonly [Rat, Rat] | undefined;
  readonly loopStash: readonly [number, number] | undefined;
  readonly division: number;
}

/** 자리를 move로 옮긴 상태. 분수로 적어 둔 자리가 없으면 asRat로 화면 자리를 분수로 읽는다 */
export function movedSpot(
  now: ViewSpot,
  exact: { readonly cursor: Rat | undefined; readonly loop: readonly [Rat, Rat] | undefined; readonly asRat: (at: number) => Rat },
  move: (at: Rat) => Rat,
  division: number = now.division,
): ViewSpot {
  const cursor = exact.cursor && move(exact.cursor);
  const loop = exact.loop && ([move(exact.loop[0]), move(exact.loop[1])] as const);
  const stash = now.loopStash;
  return {
    cursor: cursor && toFloat(cursor),
    cursorExact: cursor,
    loop: loop && [toFloat(loop[0]), toFloat(loop[1])],
    loopExact: loop,
    loopStash: stash && [toFloat(move(exact.asRat(stash[0]))), toFloat(move(exact.asRat(stash[1])))],
    division,
  };
}

const same = (a: readonly [number, number] | undefined, b: readonly [number, number] | undefined) => a === b || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);

/** from이던 상태를 to로 돌린다. 그 뒤에 사용자가 따로 바꾼 것(now가 from과 다른 것)은 그대로 둔다 */
export function restoredSpot(now: ViewSpot, from: ViewSpot, to: ViewSpot): ViewSpot {
  const cursor = now.cursor === from.cursor ? to : now;
  const loop = same(now.loop, from.loop) ? to : now;
  return {
    cursor: cursor.cursor,
    cursorExact: cursor.cursorExact,
    loop: loop.loop,
    loopExact: loop.loopExact,
    loopStash: same(now.loopStash, from.loopStash) ? to.loopStash : now.loopStash,
    division: now.division === from.division ? to.division : now.division,
  };
}
