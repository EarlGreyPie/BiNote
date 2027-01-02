import type { ViewMode } from "./viewRules";

/**
 * 고르기 범위 (1.1.0-beta.8). 모두 고르기(Ctrl+A)를 한 번 더 누르면 한 단계 넓힌다:
 * 지금 트랙 → 이 악보 → 보이는 모든 트랙. 세 보기가 이 함수들로 범위를 센다.
 *
 * - 피아노 롤·오선보: 첫 단계는 지금 트랙. 오선보는 롤 레이어를 따라 트랙을 그리므로 셈도 같다. 롤 레이어가 "트랙만"이면 보이는 것이 지금 트랙뿐이라 첫 단계에서 끝난다
 * - 타브: 악보 하나(화음을 트랙에 나눠 담은 것)를 한 줄로 보이므로 첫 단계가 악보이고 거기서 끝난다
 */
export type ScopeLevel = "track" | "score" | "shown";

/** 곡의 트랙 (범위 셈에 쓰는 것만) */
export interface ScopeTrack {
  readonly id: string;
  readonly playerId: string;
  readonly notes: readonly { readonly id: string }[];
  /** 실제 악보 묶음 번호 (scoreGroups). 같은 연주자도 화음 한도마다 다른 악보다. 없으면 연주자로 묶는다 */
  readonly score?: number | undefined;
}

/** 이 보기의 첫 단계 */
export function firstLevel(view: ViewMode): ScopeLevel {
  return view === "tab" ? "score" : "track";
}

/** 그 단계에 드는 트랙 id. shown = 이 보기에 보이는 트랙 (롤 레이어·눈 끈 트랙을 뺀 것) */
export function scopeTracks(shown: readonly ScopeTrack[], activeTrackId: string, level: ScopeLevel): string[] {
  const active = shown.find((t) => t.id === activeTrackId);
  if (!active) return [];
  if (level === "track") return [active.id];
  if (level === "score") {
    const same = (t: ScopeTrack) => (active.score !== undefined ? t.score === active.score : t.playerId === active.playerId);
    return shown.filter(same).map((t) => t.id);
  }
  return shown.map((t) => t.id);
}

/** 그 단계의 모든 음 id */
export function scopeIds(shown: readonly ScopeTrack[], activeTrackId: string, level: ScopeLevel): Set<string> {
  const keep = new Set(scopeTracks(shown, activeTrackId, level));
  return new Set(shown.filter((t) => keep.has(t.id)).flatMap((t) => t.notes.map((n) => n.id)));
}

/**
 * 이 보기에서 쓰는 단계들 (차례대로). 단계는 고르게 되는 음으로 가른다: 음이 없는 단계는 건너뛰고,
 * 앞 단계와 같은 음을 고르게 되는 단계는 하나로 친다 (빈 트랙·빈 악보에서도 Ctrl+A를 거듭 누르면 넓어지게).
 * 모든 단계가 비었으면 첫 단계 하나
 */
export function levelsOf(view: ViewMode, shown: readonly ScopeTrack[], activeTrackId: string): ScopeLevel[] {
  if (view === "tab") return ["score"];
  const out: ScopeLevel[] = [];
  let seen = "";
  for (const level of ["track", "score", "shown"] as const) {
    const ids = scopeIds(shown, activeTrackId, level);
    if (ids.size === 0) continue;
    const key = [...ids].sort().join(",");
    if (key !== seen) out.push(level);
    seen = key;
  }
  return out.length > 0 ? out : [firstLevel(view)];
}

/** 지금 고른 음이 정확히 어느 단계 전부인지 (빈 단계는 세지 않는다). 아니면 undefined */
export function levelOfPicked(view: ViewMode, shown: readonly ScopeTrack[], activeTrackId: string, picked: ReadonlySet<string>): ScopeLevel | undefined {
  if (picked.size === 0) return undefined;
  for (const level of levelsOf(view, shown, activeTrackId)) {
    const ids = scopeIds(shown, activeTrackId, level);
    if (ids.size === picked.size && [...picked].every((id) => ids.has(id))) return level;
  }
  return undefined;
}

/**
 * Ctrl+A를 누르면 고를 단계. 지금 고른 것이 정확히 어느 단계 전부면 다음 단계, 아니면 첫 단계.
 * 맨 위 단계에서 또 누르면 "top" (그대로 두고 상태줄 글만 깜박인다)
 */
export function nextLevel(view: ViewMode, shown: readonly ScopeTrack[], activeTrackId: string, picked: ReadonlySet<string>): ScopeLevel | "top" {
  const levels = levelsOf(view, shown, activeTrackId);
  const now = levelOfPicked(view, shown, activeTrackId, picked);
  if (now === undefined) return levels[0] ?? firstLevel(view);
  const i = levels.indexOf(now);
  return levels[i + 1] ?? "top";
}

/** 상태줄 글에 쓰는 고른 범위: 음 수와 몇 트랙에 걸쳤는지, 정확히 어느 단계인지 */
export interface PickedScope {
  readonly notes: number;
  readonly tracks: number;
  readonly level: ScopeLevel | undefined;
}

export function scopeOf(view: ViewMode, shown: readonly ScopeTrack[], activeTrackId: string, picked: ReadonlySet<string>): PickedScope {
  const owners = new Set(shown.filter((t) => t.notes.some((n) => picked.has(n.id))).map((t) => t.id));
  return { notes: picked.size, tracks: owners.size, level: levelOfPicked(view, shown, activeTrackId, picked) };
}

/**
 * 고른 음에 하는 명령의 약속 (설계 약속 1: 고른 음 전부에 한다). 새 편집 명령(note.*, edit.*)을 더하면 여기 적어야
 * 시험(test/selectScope.test.ts)을 지난다. 피아노 롤에서 여러 트랙을 함께 고른 채 "all" 명령을 쓰면 모든 트랙의 고른 음이
 * 바뀌는지 e2e(e2e/selectScope.spec.ts)가 내보내기 글로 견준다.
 * - all: 고른 음 전부 (여러 트랙이면 모든 트랙)
 * - not: 고른 음에 하는 명령이 아님 (실행 취소·찾기·고르기 자체·시간 명령 등)
 * 창 도구(아르페지오·슬라이드·꾸밈음·트릴 등)까지 넣은 표는 toolRules.ts에 있다
 */
export const PICKED_COMMANDS = {
  "edit.undo": "not",
  "edit.redo": "not",
  "edit.selectAll": "not",
  "edit.selectScore": "not",
  "edit.selectShown": "not",
  "edit.selectBefore": "not",
  "edit.selectAfter": "not",
  "edit.selectTracks": "not",
  "edit.copy": "all",
  "edit.cut": "all",
  "edit.paste": "not",
  "edit.pasteInPlace": "not",
  "edit.duplicate": "all",
  "edit.lengthDouble": "all",
  "edit.lengthHalf": "all",
  "edit.dotToggle": "all",
  "edit.tripletToggle": "all",
  "edit.lengthSet": "all",
  "edit.legato": "all",
  "edit.find": "not",
  "edit.replace": "not",
  "edit.findNext": "not",
  "edit.findPrev": "not",
  "edit.transpose": "all",
  "edit.volume": "all",
  "edit.keyLock": "not",
  "edit.keyFit": "all",
  "note.delete": "all",
  "note.octaveUp": "all",
  "note.octaveDown": "all",
  "note.volumeUp": "all",
  "note.volumeDown": "all",
  "note.tie": "all",
  "note.split": "all",
  "note.glue": "all",
  "note.nameNext": "all",
  "note.namePrev": "all",
  "note.nameAuto": "all",
  "note.ottavaUp": "all",
  "note.ottavaDown": "all",
  "note.ottavaOff": "all",
  // 바이노트 단축키 v2·보기 키 명령 (1.1.0-beta.9): 고른 음 옮기기는 고른 음 전부, 고르기·자리·Esc는 고른 음에 하는 명령이 아님
  "note.pitchUp": "all",
  "note.pitchDown": "all",
  "note.nudgeLeft": "all",
  "note.nudgeRight": "all",
  "note.selectPrev": "not",
  "note.selectNext": "not",
  "edit.extendLeft": "not",
  "edit.extendRight": "not",
  "edit.escape": "not",
} as const satisfies Record<string, "all" | "not">;
