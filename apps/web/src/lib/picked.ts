import { add, cmp, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import type { ToolRule } from "./toolRules";
import type { ViewMode } from "./viewRules";

/**
 * 도구가 바꿀 음을 정하는 곳 하나 (1.1.0-beta.13). 세 보기의 도구(창, 키, 메뉴)는 모두 이 함수로 고른 음을 받는다.
 * 보기 부품의 고른 음을 도구가 직접 읽으면 여러 트랙에서 함께 고른 음이 조용히 빠지므로 읽지 않는다.
 *
 * 정하는 차례: 그 보기에서 고른 음 전부(여러 트랙 포함) → 없으면 표(toolRules.ts)가 받는다고 한 때만 자리의 음.
 * 잠근 트랙의 음은 넣는다 (도구가 건너뛰고 수를 알린다).
 */
export interface PickedInput {
  readonly view: ViewMode;
  readonly song: Pick<Song, "tracks">;
  readonly activeTrackId: string | undefined;
  /** 그 보기에서 고른 음: 롤·오선보는 지금 트랙의 음, 타브는 악보의 모든 트랙의 음 */
  readonly selection: readonly Note[];
  /** 롤·오선보에서 다른 트랙에서 함께 고른 음 */
  readonly wide?: readonly Note[];
  /** 자리 (앱의 편집 커서) */
  readonly place?: Rat | undefined;
  /** 이 보기에 그리는 트랙. 없으면 모두 */
  readonly shown?: readonly string[] | undefined;
  /** 타브 커서 줄에서 자리에 시작하는 음 (이어 울려 괄호로 보이는 음도) */
  readonly lineNote?: Note | undefined;
}

export interface PickedTrack {
  readonly trackId: string;
  readonly notes: readonly Note[];
}

export interface Picked {
  /** 어디서 왔나: 고른 음, 자리의 음, 없음 */
  readonly from: "selection" | "place" | "none";
  /** 곡의 트랙 순서 */
  readonly tracks: readonly PickedTrack[];
  /** 시작 순 (같은 시작이면 트랙 순서). 어느 보기에서 골랐든 같은 차례 */
  readonly notes: readonly Note[];
  /** 자리의 음이면 그 자리 */
  readonly at?: Rat;
  /** 보이지 않는 트랙이라 뺀 음 수 */
  readonly hidden: number;
}

const NONE: Picked = { from: "none", tracks: [], notes: [], hidden: 0 };

function collect(tracks: readonly Track[], ids: ReadonlySet<string>): Pick<Picked, "tracks" | "notes"> {
  const out = tracks.map((tr) => ({ trackId: tr.id, notes: tr.notes.filter((n) => ids.has(n.id)) })).filter((x) => x.notes.length > 0);
  // sort는 같은 시작의 차례(트랙 순서)를 지킨다
  return { tracks: out, notes: out.flatMap((x) => x.notes).sort((a, b) => cmp(a.start, b.start)) };
}

/** 자리의 음을 볼 트랙: 롤·오선보는 지금 트랙, 타브는 지금 악보의 소리 켠 트랙 (타브에 보이는 트랙) */
function placeTracks(input: PickedInput): readonly Track[] {
  const active = input.song.tracks.find((tr) => tr.id === input.activeTrackId);
  if (!active) return [];
  return input.view === "tab" ? input.song.tracks.filter((tr) => tr.playerId === active.playerId && !tr.mute) : [active];
}

export function pickedNow(input: PickedInput, rule: Pick<ToolRule, "empty" | "hidden">): Picked {
  const tracks = input.song.tracks;
  const all = [...input.selection, ...(input.wide ?? [])];
  if (all.length > 0) {
    const ids = new Set(all.map((n) => n.id));
    const every = collect(tracks, ids);
    if (rule.hidden === "keep" || !input.shown) return { from: "selection", ...every, hidden: 0 };
    const shown = new Set(input.shown);
    const seen = collect(
      tracks.filter((tr) => shown.has(tr.id)),
      ids,
    );
    return { from: "selection", ...seen, hidden: every.notes.length - seen.notes.length };
  }
  const at = input.place;
  if (!at) return NONE;
  if (rule.empty === "cursor") {
    if (input.view !== "tab" || !input.lineNote) return NONE;
    return { from: "place", ...collect(tracks, new Set([input.lineNote.id])), at, hidden: 0 };
  }
  if (rule.empty !== "place" && rule.empty !== "chord") return NONE;
  const here = placeTracks(input);
  const line = rule.empty === "place" && input.view === "tab" ? input.lineNote : undefined;
  const ids = new Set(line ? [line.id] : here.flatMap((tr) => tr.notes.filter((n) => cmp(n.start, at) === 0).map((n) => n.id)));
  if (ids.size === 0) return NONE;
  return { from: "place", ...collect(here, ids), at, hidden: 0 };
}

/**
 * 만든 것 되돌리기·다시 고치기가 볼 음. 고른 음·자리의 음이 없으면 자리에서 울리는 만든 음까지 본다
 * (펼친 아르페지오의 칸 한가운데처럼 음 시작이 아닌 자리)
 */
export function pickedMade(input: PickedInput, rule: Pick<ToolRule, "empty" | "hidden">): Picked {
  const own = pickedNow(input, rule);
  const at = input.place;
  if (own.from !== "none" || !at) return own;
  const here = placeTracks(input);
  const ids = new Set(here.flatMap((tr) => tr.notes.filter((n) => n.made !== undefined && cmp(n.start, at) <= 0 && cmp(at, add(n.start, n.dur)) < 0).map((n) => n.id)));
  return ids.size === 0 ? NONE : { from: "place", ...collect(here, ids), at, hidden: 0 };
}

/**
 * 한 악보에서만 쓰는 도구(아르페지오)의 기준 트랙: 지금 트랙에 고른 음이 있으면 지금 트랙, 없으면 가장 먼저 시작하는 고른 음의 트랙.
 * 고른 음이 두 악보 이상에 걸치면 "scores" (도구가 열지 않고 알린다)
 */
export function oneScoreTrack(song: Pick<Song, "tracks">, activeTrackId: string | undefined, picked: Picked): string | "scores" | undefined {
  const first = picked.notes[0];
  if (!first) return undefined;
  const ids = new Set(picked.tracks.map((x) => x.trackId));
  if (new Set(song.tracks.filter((tr) => ids.has(tr.id)).map((tr) => tr.playerId)).size > 1) return "scores";
  if (activeTrackId !== undefined && ids.has(activeTrackId)) return activeTrackId;
  return picked.tracks.find((x) => x.notes.includes(first))?.trackId;
}
