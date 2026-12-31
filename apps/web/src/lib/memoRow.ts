import { cmp, memoMarkers, printBreakOf, memoText, type Marker, type PrintBreak, type Rat } from "@mmlce/core";

/**
 * 메모 줄 (작업 메모, 1.1.0에 정식): 피아노 롤과 타브의 마디 번호 줄 바로 위에 작업 메모만 보이는 얇은 줄.
 * 켜면 메모는 이 줄에만 그리고 이벤트 줄(템포·박자·마커)에서는 뺀다. 끄면 지금처럼 이벤트 줄에 보인다.
 * 이 파일은 롤·타브가 같이 쓰는 자리 계산만 한다 (그리기·누르기는 각 화면)
 */

/** 메모 깃발: 안 끝낸 것은 연필, 끝낸 것은 체크 (이벤트 줄 메모 라벨과 같은 표시) */
/** 인쇄 줄바꿈은 할 일이 아니라서 다른 표시를 쓴다 */
export function memoFlag(done: boolean, print?: PrintBreak): string {
  if (print) return print === "page" ? "▤" : "↵";
  return done ? "✓" : "✎";
}

/**
 * 주석에서 온 트랙 메모 앞에 붙이는 점 (그 트랙 색으로 그린다). 글 칸 자리 계산에 점과 빈칸 폭도 넣는다.
 * 그릴 때는 shown이 이 글로 시작하면 점만 트랙 색으로 따로 그린다 (memoDotSplit)
 */
export const TRACK_DOT = "●";
const DOT_PREFIX = TRACK_DOT + " ";

/** 그릴 글을 트랙 색 점과 나머지로 나눈다 (트랙 메모가 아니면 점 없음) */
export function memoDotSplit(spot: Pick<MemoSpot, "shown" | "trackId">): { readonly dot: boolean; readonly rest: string; readonly prefix: string } {
  return spot.trackId !== undefined && spot.shown.startsWith(DOT_PREFIX) ? { dot: true, rest: spot.shown.slice(DOT_PREFIX.length), prefix: DOT_PREFIX } : { dot: false, rest: spot.shown, prefix: "" };
}

/** 깃발과 글 사이 */
const FLAG_GAP = " ";
/** 말줄임 */
export const ELLIPSIS = "…";

/**
 * 고정폭 글꼴에서 글이 차지하는 칸 수 어림: 한글·한자·가나·전각 글자는 두 칸, 나머지는 한 칸.
 * 롤은 그리기 전에도(누르기 판정) 같은 폭을 써야 해서 measureText 대신 이 값을 쓴다
 */
export function textCells(text: string): number {
  let n = 0;
  for (const ch of text) n += wide(ch.codePointAt(0) ?? 0) ? 2 : 1;
  return n;
}

function wide(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe4f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x1f300 && code <= 0x1faff) ||
    (code >= 0x20000 && code <= 0x3fffd)
  );
}

/**
 * 폭 room(px) 안에 들어가게 글을 줄인다. 다 들어가면 그대로, 아니면 앞부분 + "…".
 * "…"도 안 들어가면 빈 글 (깃발만 보인다). 여러 줄 메모는 첫 줄만 쓰고 뒤는 "…"
 */
export function fitText(text: string, room: number, widthOf: (text: string) => number): string {
  const lines = text.split(/\r?\n/);
  const first = lines[0]!.trim() === "" && lines.length > 1 ? lines.find((l) => l.trim() !== "") ?? "" : lines[0]!;
  const more = lines.filter((l) => l.trim() !== "").length > 1;
  if (!more && widthOf(first) <= room) return first;
  const chars = [...first];
  for (let n = chars.length - (more ? 0 : 1); n > 0; n--) {
    const cut = chars.slice(0, n).join("").trimEnd() + ELLIPSIS;
    if (widthOf(cut) <= room) return cut;
  }
  return widthOf(ELLIPSIS) <= room ? ELLIPSIS : "";
}

/** 메모 줄의 메모 하나 (시간 축 한 방향으로 놓은 자리) */
export interface MemoSpot {
  readonly id: string;
  readonly at: Rat;
  /** 범위 메모 끝 (곡 위치) */
  readonly end?: Rat;
  readonly done: boolean;
  /** 인쇄 줄바꿈이면 그 종류 */
  readonly print?: PrintBreak;
  /** 주석에서 온 트랙 메모면 그 트랙 (글 앞에 트랙 색 점) */
  readonly trackId?: string;
  /** 메모 전체 글 (올리거나 누르면 보인다) */
  readonly text: string;
  /** 그리는 글: 깃발 + (줄였으면 말줄임한) 글 */
  readonly shown: string;
  /** 글이 줄었는지 */
  readonly cut: boolean;
  /** 시간 축 화면 자리: 메모가 걸린 곳 */
  readonly pos: number;
  /** 범위 메모 끝의 화면 자리 */
  readonly endPos?: number;
  /** 글 칸의 시작·끝 (시간 축 방향 px). 앞 메모와 겹치면 뒤로 민 자리 */
  readonly left: number;
  readonly right: number;
}

/**
 * 메모 줄의 글 자리 (시간이 커지는 쪽으로 화면 값이 커지는 축: 가로 롤·타브).
 * 메모는 자리순으로 놓고, 걸린 자리 조금 뒤에 깃발과 글을 쓴다. 앞 메모 깃발과 겹치면 뒤로 민다.
 * 글은 다음 메모 글 칸 앞까지만 쓰고 넘치면 말줄임 (마지막 메모는 limit까지).
 * markers에서 작업 메모만 쓴다 (구조 마커는 이벤트 줄에 남는다)
 */
export function layoutMemoRow(
  markers: readonly Marker[],
  posOf: (at: Rat) => number,
  widthOf: (text: string) => number,
  limit = Infinity,
  gap = 4,
): MemoSpot[] {
  const memos = [...memoMarkers(markers)].sort((a, b) => cmp(a.at, b.at));
  // 1차: 깃발만 놓아 자리를 정한다 (겹치면 민다)
  const lefts: number[] = [];
  let last = -Infinity;
  for (const m of memos) {
    const flag = widthOf((m.trackId !== undefined ? DOT_PREFIX : "") + memoFlag(!!m.done, printBreakOf(m)));
    const left = Math.max(posOf(m.at) + 2, last + gap);
    lefts.push(left);
    last = left + flag;
  }
  // 2차: 다음 글 칸 앞까지 글을 채운다
  return memos.map((m, i) => {
    const left = lefts[i]!;
    const next = i + 1 < memos.length ? lefts[i + 1]! - gap : limit;
    const flag = (m.trackId !== undefined ? DOT_PREFIX : "") + memoFlag(!!m.done, printBreakOf(m)) + FLAG_GAP;
    const room = next - left - widthOf(flag);
    // 트랙 메모의 글은 주석 안 글에서 끝냄 표시 [x]와 앞뒤 빈칸을 뺀 것
    const text = memoText(m);
    const fit = fitText(text, room, widthOf);
    const shown = (flag + fit).trimEnd();
    return {
      id: m.id,
      at: m.at,
      ...(m.end ? { end: m.end, endPos: posOf(m.end) } : {}),
      done: !!m.done,
      ...(printBreakOf(m) ? { print: printBreakOf(m)! } : {}),
      ...(m.trackId !== undefined ? { trackId: m.trackId } : {}),
      text,
      shown,
      cut: fit !== text,
      pos: posOf(m.at),
      left,
      right: left + widthOf(shown),
    };
  });
}

/** 시간 축 자리 x(px)에 걸린 메모 글 칸 (양옆 pad까지, 여럿이면 뒤 것). 없으면 undefined */
export function memoSpotAt<T extends Pick<MemoSpot, "left" | "right">>(spots: readonly T[], x: number, pad = 2): T | undefined {
  for (let i = spots.length - 1; i >= 0; i--) {
    const s = spots[i]!;
    if (x >= s.left - pad && x <= s.right + pad) return s;
  }
  return undefined;
}

/**
 * 메모 줄 두 번 누르기 (터치는 두 번 톡): 앞 누름과 시간·거리가 가까운지.
 * 빈 곳을 두 번 누르면 그 자리에 메모 넣기 창을 연다
 */
export function isDoubleTap(prev: { readonly t: number; readonly x: number; readonly y: number } | undefined, now: { readonly t: number; readonly x: number; readonly y: number }, touch: boolean): boolean {
  if (!prev) return false;
  return now.t - prev.t <= 400 && Math.hypot(now.x - prev.x, now.y - prev.y) <= (touch ? 24 : 6);
}
