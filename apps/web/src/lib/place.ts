import { add, cmp, measureStart, rat, sub, ZERO, type Rat, type TimeSigEvent } from "@mmlce/core";
import { snapNearest } from "./roll";
import type { ViewMode } from "./viewRules";

/**
 * 자리 하나 (1.1.0-beta.8). 앱에는 넣고 붙이는 "자리"가 하나뿐이다: 앱의 편집 커서(재생 커서와 같다).
 * 피아노 롤은 세로줄, 타브는 줄이 붙은 커서 칸, 오선보는 넣을 자리 표시로 같은 자리를 그린다.
 * 타브가 따로 드는 것은 커서의 줄 번호뿐이다.
 *
 * 자리를 쓰는 명령은 모두 여기 함수를 지난다.
 * - 붙여넣기: 자리, 없으면 복사한 원래 자리 (pasteFrom)
 * - 템포·마커·메모, 앞·뒤 마디·마커, 마디로 가기, 구간 복제 처음 마디: 자리, 없으면 곡 처음 (placeOrStart)
 * - 박자, 마디 넣기·빼기: 자리가 든 마디 처음, 없으면 곡 처음 (placeBarStart)
 * - 음 자르기·울림 찍기·늘임표·스텝 입력: 자리, 없으면 하지 않는다 (place 그대로)
 * - 재생: 자리, 없으면 곡 처음
 */

/** 자리가 없으면 곡 처음 (⏮ 뒤나 곡을 막 연 뒤) */
export function placeOrStart(place: Rat | undefined): Rat {
  return place ?? ZERO;
}

/** 박자를 바꾸고 마디를 넣고 뺄 마디의 처음: 자리가 든 마디, 자리가 없으면 곡 처음 */
export function placeBarStart(timeSig: readonly TimeSigEvent[], place: Rat | undefined): Rat {
  return place ? measureStart(timeSig, place) : ZERO;
}

/** 붙여넣기(Ctrl+V) 자리: 자리, 없으면 복사한 원래 자리 */
export function pasteFrom(place: Rat | undefined, origin: Rat): Rat {
  return place ?? origin;
}

/**
 * 일시정지로 놓는 자리. 타브는 칸(격자) 위에서만 커서를 그리고 옮기므로 가장 가까운 칸에 맞춘다
 * (마디 번호 줄 누르기와 같다). 피아노 롤·오선보는 재생선 자리 그대로 둔다 (지금까지와 같다)
 */
export function pausePlace(view: ViewMode, playhead: number, division: number): Rat | number {
  return view === "tab" ? snapNearest(playhead, division) : playhead;
}

/** 자리가 격자 칸 위에 있는지 */
export function onGrid(at: Rat, division: number): boolean {
  return (at.n * division) % at.d === 0;
}

/**
 * 타브 화살표 ←·→로 옮긴 자리. 칸 위면 step만큼 옮긴다. 칸 밖(붙여넣기 끝이 l7 자리 등)이면 첫 누름은 옆 칸으로 맞춘다:
 * →는 바로 다음 칸, ←는 바로 앞 칸. 곡 처음 앞으로는 가지 않는다
 */
export function tabArrowPlace(at: Rat, way: "left" | "right", step: Rat, division: number): Rat {
  if (!onGrid(at, division)) {
    const k = (at.n * division) / at.d;
    return way === "right" ? rat(Math.ceil(k), division) : rat(Math.max(0, Math.floor(k)), division);
  }
  if (way === "right") return add(at, step);
  return cmp(at, step) >= 0 ? sub(at, step) : at;
}
