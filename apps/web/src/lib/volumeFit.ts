import { joinsPitches, changeVolumes, cmp, dbOfVolume, tieChains, volumeForDb, type GameProfile, type Note, type Song } from "@mmlce/core";
import { SUGGEST_DB, type BarLoudness } from "./loudnessCompare";

/**
 * 원곡에 볼륨 맞추기 (1.1.5 실험실 volumeFit, 설계_원곡에_템포_볼륨_맞추기.md 4-3): 원곡 대조의 칸마다 나온 차이를 한꺼번에 v로 옮긴다.
 * 칸 하나를 고치는 "고치기…"와 같은 규칙이다: 그 칸에서 시작하는 소리(& 사슬은 첫 음)를 같은 만큼 올리고 내려 칸 안의 차이를 지킨다.
 * 일부러 소리를 없앤 음(v0)은 그대로 두고, 내릴 때는 소리 나는 가장 작은 v에서 멈춘다
 */

type Volumes = Pick<GameProfile, "volume" | "volumeCurve"> & Partial<Pick<GameProfile, "tieBendLimit">>;

/** all: 차이 나는 모든 칸, big: 제안이 달린 칸만 (SUGGEST_DB 이상) */
export type VolumeFitScope = "all" | "big";

/** 이 칸의 음을 몇 v 옮길지 (0이면 그대로). 큰 차이는 표에 보이는 제안 값 그대로 */
export function volumeStep(cell: BarLoudness, profile: Volumes, scope: VolumeFitScope): number {
  if (cell.suggest !== undefined) return cell.suggest;
  if (scope === "big" && Math.abs(cell.diff) < SUGGEST_DB) return 0;
  const base = dbOfVolume(profile, cell.baseVol);
  return Number.isFinite(base) ? volumeForDb(profile, base + cell.diff) - cell.baseVol : 0;
}

export interface VolumeFit {
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** v가 바뀌는 칸 수와 소리 수 */
  readonly cells: number;
  readonly notes: number;
  /** 소리마다 v가 바뀐 양의 가장 작은 값과 가장 큰 값 */
  readonly by: readonly [number, number];
  /** v 끝에 닿아 덜 바뀐 소리 수 */
  readonly clamped: number;
}

/** 칸들의 차이를 trackIds 트랙에 한 번에 옮긴 결과 */
export function fitVolumes(tracks: Song["tracks"], cells: readonly BarLoudness[], profile: Volumes, scope: VolumeFitScope, trackIds: ReadonlySet<string>): VolumeFit {
  const steps = cells.map((cell) => ({ cell, by: volumeStep(cell, profile, scope) })).filter((x) => x.by !== 0);
  const changes: { trackId: string; notes: readonly Note[] }[] = [];
  const touched = new Set<BarLoudness>();
  const moves: number[] = [];
  let clamped = 0;
  for (const track of tracks) {
    if (!trackIds.has(track.id)) continue;
    // 소리(& 사슬 첫 음)가 시작하는 칸을 찾아, 같은 만큼 옮길 음끼리 모은다
    const heads: { index: number; cell: BarLoudness }[] = [];
    const picked = new Map<number, Set<string>>();
    const indexOf = new Map(track.notes.map((n, i) => [n.id, i]));
    let k = 0;
    for (const [head] of tieChains(track.notes, joinsPitches(profile))) {
      while (k < steps.length && cmp(steps[k]!.cell.end, head!.start) <= 0) k++;
      const step = steps[k];
      if (!step || cmp(step.cell.start, head!.start) > 0) continue;
      heads.push({ index: indexOf.get(head!.id)!, cell: step.cell });
      const ids = picked.get(step.by);
      if (ids) ids.add(head!.id);
      else picked.set(step.by, new Set([head!.id]));
    }
    let notes: readonly Note[] = track.notes;
    for (const [by, ids] of picked) {
      const r = changeVolumes(notes, { kind: "shift", by, keepSilent: true }, profile, ids);
      clamped += r.clamped;
      notes = r.notes;
    }
    const moved = heads.map((h) => ({ cell: h.cell, by: notes[h.index]!.vol - track.notes[h.index]!.vol })).filter((h) => h.by !== 0);
    if (moved.length === 0) continue;
    for (const m of moved) touched.add(m.cell);
    moves.push(...moved.map((m) => m.by));
    changes.push({ trackId: track.id, notes });
  }
  return { changes, cells: touched.size, notes: moves.length, by: moves.length > 0 ? [Math.min(...moves), Math.max(...moves)] : [0, 0], clamped };
}
