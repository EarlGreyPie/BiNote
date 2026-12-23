import { add, cmp, sub } from "./rat.js";
import type { Note, Song } from "./model.js";
import type { MadeNotes } from "./made.js";
import { tieChains } from "./note-edit.js";

/**
 * 한 소리 (1.1.0-beta.13): 같은 트랙에서 높이가 같고 &로 이어졌고 맞닿은 조각들. 게임에서도 귀에도 긴 음 하나와 같다.
 * 주법·꾸밈 도구는 조각을 한 음으로 붙인 곡에서 계산하고(fuseSounds), 결과를 곡에 넣기 전에 손대지 않은 조각을 도로 나눈다.
 * 그래서 긴 음 하나로 적었든 조각으로 적었든 결과 소리가 같다. 높이가 다른 &(슬러, 슬라이드)는 서로 다른 소리다
 */

const end = (n: Note) => add(n.start, n.dur);

/** 트랙의 소리들 (시작 순). 조각이 하나뿐인 보통 음도 소리 하나 */
export function soundsOf(notes: readonly Note[]): Note[][] {
  const out: Note[][] = [];
  for (const chain of tieChains(notes)) {
    let run: Note[] = [];
    for (const n of chain) {
      if (run.length > 0 && run[0]!.pitch !== n.pitch) {
        out.push(run);
        run = [];
      }
      run.push(n);
    }
    out.push(run);
  }
  return out;
}

interface FusedTrack {
  readonly notes: readonly Note[];
  /** 붙인 음 → 원래 조각 */
  readonly joined: readonly { readonly one: Note; readonly pieces: readonly Note[] }[];
}

/** 음 목록은 바뀌지 않는 값이라 목록마다 한 번만 센다 (창을 연 동안 거듭 부른다) */
const cache = new WeakMap<readonly Note[], FusedTrack>();

function fuseTrack(notes: readonly Note[]): FusedTrack {
  const known = cache.get(notes);
  if (known) return known;
  // &가 없으면 볼 것이 없다 (음 목록을 그대로 돌려주어 곡 참조도 그대로)
  const sounds = notes.some((n) => n.tie === "next") ? soundsOf(notes) : [];
  const joined = sounds
    .filter((s) => s.length > 1)
    .map((pieces) => {
      const last = pieces[pieces.length - 1]!;
      // 첫 조각의 id·v와 마지막 조각의 &를 물려받는다 (뒤 조각의 v는 게임에서 나지 않는다)
      return { one: { ...pieces[0]!, dur: sub(end(last), pieces[0]!.start), tie: last.tie }, pieces };
    });
  const oneOf = new Map(joined.map((j) => [j.pieces[0]!, j.one]));
  const out: FusedTrack = joined.length === 0 ? { notes, joined } : { notes: sounds.map((s) => oneOf.get(s[0]!) ?? s[0]!), joined };
  cache.set(notes, out);
  return out;
}

export interface FusedSounds {
  /** 조각을 붙인 곡. 도구는 이 곡에서 계산한다. 이은 조각이 없으면 원래 곡 그대로 */
  readonly song: Song;
  /** 고른 음을 소리로 바꾼 것 (조각 하나만 골라도 그 소리 전체. 붙인 곡의 음, 시작 순) */
  readonly picked: readonly Note[];
  /** 고른 소리에서 한 음으로 붙인 조각 수 (보통 음은 세지 않는다) */
  readonly joined: number;
  /** 도구 결과를 원래 곡에 넣을 모양으로: 자리·길이가 그대로인 소리는 조각으로 도로 나눈다 */
  changes(changes: readonly MadeNotes[]): { trackId: string; notes: Note[] }[];
  /** 새 트랙에 넣을 음 */
  notes(notes: readonly Note[]): Note[];
  /** 도구가 알려 준 음 id를 위 결과의 id로 (도로 나눈 소리는 조각 모두). changes·notes를 부른 뒤에 부른다 */
  ids(ids: readonly string[]): string[];
}

/** 붙인 음에서 도구가 바꾼 것(높이·v·표시 등)만 조각에 옮긴다. &는 마지막 조각에만 */
function spread(one: Note, changed: Note, pieces: readonly Note[]): readonly Note[] {
  const was = one as unknown as Record<string, unknown>;
  const now = changed as unknown as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(
    (k) => k !== "id" && k !== "start" && k !== "dur" && k !== "tie" && was[k] !== now[k] && JSON.stringify(was[k]) !== JSON.stringify(now[k]),
  );
  if (keys.length === 0 && one.tie === changed.tie) return pieces;
  return pieces.map((p, i) => {
    const out: Record<string, unknown> = { ...p };
    for (const k of keys) {
      if (now[k] === undefined) delete out[k];
      else out[k] = now[k];
    }
    if (i === pieces.length - 1) out.tie = changed.tie;
    return out as unknown as Note;
  });
}

/** 이은 조각을 한 음으로 붙인 곡과, 결과를 원래 조각으로 돌리는 길 */
export function fuseSounds(song: Song, picked: readonly Note[]): FusedSounds {
  const byHead = new Map<string, { readonly one: Note; readonly pieces: readonly Note[] }>();
  /** 조각 id → 붙인 음 */
  const headOf = new Map<string, Note>();
  /** 붙여서 보이지 않게 된 조각 id. 도구가 이것을 모르고 새 음에 같은 id를 지을 수 있다 */
  const hidden = new Set<string>();
  let any = false;
  const tracks = song.tracks.map((t) => {
    const f = fuseTrack(t.notes);
    if (f.joined.length === 0) return t;
    any = true;
    for (const j of f.joined) {
      byHead.set(j.one.id, j);
      j.pieces.forEach((p, i) => {
        headOf.set(p.id, j.one);
        if (i > 0) hidden.add(p.id);
      });
    }
    return { ...t, notes: f.notes };
  });
  if (!any) {
    return {
      song,
      picked,
      joined: 0,
      changes: (list) => list.map((c) => ({ trackId: c.trackId, notes: [...c.notes] })),
      notes: (list) => [...list],
      ids: (list) => [...list],
    };
  }
  const seen = new Set<string>();
  const sounds: Note[] = [];
  let joined = 0;
  for (const n of picked) {
    const one = headOf.get(n.id) ?? n;
    if (seen.has(one.id)) continue;
    seen.add(one.id);
    sounds.push(one);
    joined += byHead.get(one.id)?.pieces.length ?? 0;
  }
  sounds.sort((a, b) => cmp(a.start, b.start));

  const taken = new Set(song.tracks.flatMap((t) => t.notes.map((n) => n.id)));
  const renamed = new Map<string, string>();
  const idOf = (id: string): string => {
    if (!hidden.has(id)) return id;
    let to = renamed.get(id);
    if (to === undefined) {
      for (let k = 2; ; k++) if (!taken.has((to = `${id}~${k}`))) break;
      taken.add(to);
      renamed.set(id, to);
    }
    return to;
  };
  /** 도로 나눈 소리 (붙인 음 id) */
  const split = new Set<string>();
  const notes = (list: readonly Note[]): Note[] =>
    list.flatMap((n) => {
      const j = byHead.get(n.id);
      if (j && cmp(j.one.start, n.start) === 0 && cmp(j.one.dur, n.dur) === 0) {
        split.add(n.id);
        return spread(j.one, n, j.pieces);
      }
      split.delete(n.id);
      const id = idOf(n.id);
      return [id === n.id ? n : { ...n, id }];
    });
  return {
    song: { ...song, tracks },
    picked: sounds,
    joined,
    changes: (list) => list.map((c) => ({ trackId: c.trackId, notes: notes(c.notes) })),
    notes,
    ids: (list) => list.flatMap((id) => (split.has(id) ? byHead.get(id)!.pieces.map((p) => p.id) : [idOf(id)])),
  };
}

/** 고른 음이 든 소리의 조각 모두 (원래 곡의 음, 시작 순). 조각 하나에만 남은 표시(만든 기록)를 어느 조각을 골라도 찾게 */
export function soundPieces(song: Song, picked: readonly Note[]): readonly Note[] {
  const ids = new Set(picked.map((n) => n.id));
  const more = song.tracks.flatMap((t) => fuseTrack(t.notes).joined.filter((j) => j.pieces.some((p) => ids.has(p.id))).flatMap((j) => j.pieces.filter((p) => !ids.has(p.id))));
  return more.length === 0 ? picked : [...picked, ...more].sort((a, b) => cmp(a.start, b.start));
}
