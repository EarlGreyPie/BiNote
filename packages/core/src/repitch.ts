import { cmp, toFloat } from "./rat.js";
import type { Note } from "./model.js";
import { tieChains } from "./note-edit.js";
import { keyAlter } from "./staff-name.js";

/**
 * 높이만 다시 넣기 (오선보 입력 2단계)의 셈. 리듬(자리·길이)·v·&는 그대로 두고 음 높이만 바꾼다.
 * 같은 높이를 &로 이은 음(붙임줄)은 한 덩어리로 함께 바꾼다: 하나만 바꾸면 게임에서 높이가 미끄러지는 이음줄로 소리가 바뀐다.
 * 다른 높이를 &로 이은 음(이음줄)은 음마다 따로 바꾼다
 */

/** 음 이름 글자 → 제자리 음 번호 % 12 */
const NATURAL: Readonly<Record<string, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/**
 * 한 트랙에서 함께 바꿀 덩어리들 (시작 순): &로 맞닿아 이어진 같은 높이 음들. 덩어리 하나가 "바꿀 음" 한 칸이다
 */
export function repitchGroups(notes: readonly Note[]): Note[][] {
  const out: Note[][] = [];
  for (const chain of tieChains(notes)) {
    let run: Note[] = [];
    for (const n of chain) {
      if (run.length > 0 && run[run.length - 1]!.pitch !== n.pitch) {
        out.push(run);
        run = [];
      }
      run.push(n);
    }
    if (run.length > 0) out.push(run);
  }
  return out;
}

/** 이 음이 든 덩어리 (없으면 undefined) */
export function repitchGroupOf(notes: readonly Note[], id: string): Note[] | undefined {
  return repitchGroups(notes).find((g) => g.some((n) => n.id === id));
}

/**
 * 바꿀 차례: 덩어리마다 대표 음 하나(그 덩어리에서 처음 그린 음). 쉼표는 음이 아니라 없고,
 * 너무 짧아 오선보에 안 그린 음만 있는 덩어리는 건너뛴다 (보이지 않는 음을 모르고 바꾸지 않게)
 */
export function repitchOrder(notes: readonly Note[], drawn: ReadonlySet<string>): Note[] {
  const out: Note[] = [];
  for (const g of repitchGroups(notes)) {
    const shown = g.find((n) => drawn.has(n.id));
    if (shown) out.push(shown);
  }
  return out;
}

/**
 * 차례에서 from 음(의 덩어리) 다음(dir 1)·앞(dir -1) 대표 음. from이 차례에 없으면(안 그린 음 등) 그 음 시작 기준.
 * skipped = 사이에서 건너뛴 안 그린 덩어리 수 (알림용)
 */
export function repitchStep(
  notes: readonly Note[],
  drawn: ReadonlySet<string>,
  fromId: string,
  dir: 1 | -1,
  groups: readonly (readonly Note[])[] = repitchGroups(notes),
): { note: Note | undefined; skipped: number } {
  const gi = groups.findIndex((g) => g.some((n) => n.id === fromId));
  if (gi < 0) return { note: undefined, skipped: 0 };
  let skipped = 0;
  for (let i = gi + dir; i >= 0 && i < groups.length; i += dir) {
    const shown = groups[i]!.find((n) => drawn.has(n.id));
    if (shown) return { note: shown, skipped };
    skipped++;
  }
  return { note: undefined, skipped };
}

/** at 자리 또는 그 뒤에서 시작하는 첫 대표 음 (없으면 마지막 대표 음) */
export function repitchStart(notes: readonly Note[], drawn: ReadonlySet<string>, at: number | undefined): Note | undefined {
  const order = repitchOrder(notes, drawn);
  if (at === undefined) return order[0];
  return order.find((n) => toFloat(n.start) >= at - 1e-9) ?? order[order.length - 1];
}

/**
 * 음 이름 글자(a-g) + 조표(fifths) → 높이. 옥타브는 near에 가장 가까운 쪽, 정확히 6반음이면 낮은 쪽.
 * 0-127 밖이면 다른 쪽, 둘 다 밖이면 undefined. fifths가 undefined면(조표를 따르지 않는 트랙) 제자리음
 */
export function pitchForLetter(letter: string, near: number, fifths: number | undefined): number | undefined {
  const l = letter.toLowerCase();
  const base = NATURAL[l];
  if (base === undefined) return undefined;
  const pc = (((base + keyAlter(l, fifths ?? 0)) % 12) + 12) % 12;
  // near 둘레 두 후보: 아래(near 이하) 와 위
  const below = near - ((((near - pc) % 12) + 12) % 12);
  const above = below + 12;
  const pick = near - below <= above - near ? [below, above] : [above, below];
  return pick.find((p) => p >= 0 && p <= 127);
}

/**
 * 그 음(과 같은 덩어리, 위 repitchGroups)의 높이만 pitch로 바꾼 새 음 목록. 자리·길이·v·&는 그대로.
 * groups를 주면 덩어리를 그것으로 정한다 (입력을 켤 때의 덩어리: 입력 도중 높이가 같아져 새로 붙은 음을 함께 바꾸지 않게).
 * 음이 없거나 pitch가 0-127 밖이면 undefined, 이미 그 높이면 같은 목록을 돌려준다 (ids 비움)
 */
export function repitch(
  notes: readonly Note[],
  id: string,
  pitch: number,
  groups: readonly (readonly Note[])[] = repitchGroups(notes),
): { notes: Note[]; ids: string[] } | undefined {
  if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) return undefined;
  const ids0 = groups.find((g) => g.some((n) => n.id === id))?.map((n) => n.id);
  const group = ids0 ? notes.filter((n) => ids0.includes(n.id)) : undefined;
  if (!group || !group.some((n) => n.id === id)) return undefined;
  if (group.every((n) => n.pitch === pitch)) return { notes: [...notes], ids: [] };
  const ids = new Set(group.map((n) => n.id));
  return { notes: notes.map((n) => (ids.has(n.id) ? { ...n, pitch } : n)), ids: [...ids] };
}

/**
 * 입력을 켤 때의 덩어리(base)를 지금 음 목록에 맞춘다: 없어진 음은 빼고, base에 없던 음은 지금 높이로 덩어리를 나눠 더한다 (시작 순).
 * 입력 도중 높이가 같아져 이어진 음도 켤 때 따로였으면 따로 남는다
 */
export function repitchGroupsFrom(base: readonly (readonly Note[])[], notes: readonly Note[]): Note[][] {
  const byId = new Map(notes.map((n) => [n.id, n]));
  const kept = base.map((g) => g.flatMap((n) => byId.get(n.id) ?? [])).filter((g) => g.length > 0);
  const known = new Set(kept.flat().map((n) => n.id));
  const extra = repitchGroups(notes.filter((n) => !known.has(n.id)));
  return [...kept, ...extra].sort((a, b) => cmp(a[0]!.start, b[0]!.start) || (a[0]!.id < b[0]!.id ? -1 : a[0]!.id > b[0]!.id ? 1 : 0));
}
