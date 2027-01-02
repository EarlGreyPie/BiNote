import { add, cmp, restoreMade, type MadeNotes, type MadeRecord, type Note, type Song } from "@mmlce/core";

/**
 * 트랙 사이에서 음을 옮긴 뒤의 만든 기록 (Song.made). 기록은 원래 음이 있던 트랙을 적어 두므로, 음을 옮기고 트랙을 지우면
 * 원래대로 되돌리기와 다시 고치기가 끊긴다
 */

/**
 * 지운 트랙을 가리키는 기록을 옮긴 트랙으로 고쳐 적는다: 그 트랙에 있던 그 기록의 음이 모두 한 트랙으로 옮겨졌을 때만.
 * 여러 트랙으로 흩어졌거나, 함께 울리던 원래 음이 한 트랙에 모이면(굴린 화음을 접어 넣었을 때. 한 트랙은 한 번에 한 음)
 * 그대로 둔다 (되돌리기 창이 원래 트랙이 없다고 알린다). moved의 음은 before의 음 id를 그대로 쓴다
 */
export function keepMadeTracks(before: Song, moved: Song): Song {
  const records = moved.made ?? [];
  const left = new Set(moved.tracks.map((t) => t.id));
  const cleared = before.tracks.filter((t) => !left.has(t.id));
  if (records.length === 0 || cleared.length === 0) return moved;
  /** 기록 id → 음 id → 지금 트랙 */
  const now = new Map<string, Map<string, string>>();
  for (const t of moved.tracks)
    for (const n of t.notes) {
      if (n.made === undefined) continue;
      if (!now.has(n.made)) now.set(n.made, new Map());
      now.get(n.made)!.set(n.id, t.id);
    }
  /** 기록 id → 지운 트랙 → 그 트랙의 음이 옮겨 간 트랙들 */
  const went = new Map<string, Map<string, Set<string>>>();
  for (const t of cleared)
    for (const n of t.notes) {
      const to = n.made === undefined ? undefined : now.get(n.made)?.get(n.id);
      if (n.made === undefined || to === undefined) continue;
      if (!went.has(n.made)) went.set(n.made, new Map());
      const byTrack = went.get(n.made)!;
      byTrack.set(t.id, (byTrack.get(t.id) ?? new Set()).add(to));
    }
  if (went.size === 0) return moved;
  const made = records.map((r): MadeRecord => {
    const to = new Map([...(went.get(r.id) ?? [])].flatMap(([from, set]) => (set.size === 1 ? [[from, [...set][0]!] as const] : [])));
    if (to.size === 0) return r;
    const original = renamed(r.before, to);
    if (original.some((g) => overlapping(g.notes))) return r;
    const { addedTracks, ...rest } = r;
    const added = addedTracks?.filter((id) => !to.has(id)) ?? [];
    return {
      ...rest,
      before: original,
      after: renamed(r.after, to),
      ...(r.trackId !== undefined ? { trackId: to.get(r.trackId) ?? r.trackId } : {}),
      ...(added.length > 0 ? { addedTracks: added } : {}),
    };
  });
  return { ...moved, made };
}

/** 동시에 울리는 음이 있는지 */
function overlapping(notes: readonly Note[]): boolean {
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  return sorted.some((n, i) => i > 0 && cmp(add(sorted[i - 1]!.start, sorted[i - 1]!.dur), n.start) > 0);
}

/** 트랙 이름을 바꾸고 같은 트랙끼리 합친다 */
function renamed(groups: readonly MadeNotes[], to: ReadonlyMap<string, string>): MadeNotes[] {
  const out = new Map<string, MadeNotes>();
  for (const g of groups) {
    const trackId = to.get(g.trackId) ?? g.trackId;
    out.set(trackId, { trackId, notes: [...(out.get(trackId)?.notes ?? []), ...g.notes] });
  }
  return [...out.values()];
}

/** before에서는 원래대로 되돌릴 수 있었는데 after에서는 못 하는 만든 기록 수 (붙은 음이 모두 빠진 기록도 센다) */
export function brokenByMerge(before: Song, after: Song): number {
  const records = before.made ?? [];
  if (records.length === 0 || before === after) return 0;
  const marked = (song: Song) => new Set(song.tracks.flatMap((t) => t.notes.flatMap((n) => (n.made === undefined ? [] : [n.made]))));
  const had = marked(before);
  const has = marked(after);
  return records.filter((r) => had.has(r.id) && restoreMade(before, [r.id]).ok && !(has.has(r.id) && restoreMade(after, [r.id]).ok)).length;
}
