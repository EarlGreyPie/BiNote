import { add, cmp, keyAt, pickedNoteNames, renameNotes, setOttava, spellingName, staffBars, staffKindOf, staffNoteNames, staffSpell, toFloat, trackInstrument, type Note, type OttavaMark, type Rat, type Song, type StaffBar, type Track } from "@mmlce/core";
import { barIndexAt } from "./staffLayout";
import { staffMates, type ShownStaff } from "./staffRows";

/**
 * 오선보 다듬기 (실험실 staffPolish)의 곡 편집: 임시표 이름을 직접 바꾸기, 구간 8va·8vb.
 * 음에 적는 방법만 적어 두므로 소리와 MML 글자는 그대로다. 곡은 바꾸지 않고 바꿀 트랙과 음 목록만 돌려준다
 */
export interface NoteMarkChange {
  readonly trackId: string;
  readonly notes: Note[];
}

/** 음 높이를 적지 않는 단 (타악기)에는 이름도 옥타브 표시도 없다 */
const pitched = (song: Song, track: Track) => staffKindOf(trackInstrument(song, track).canonical) !== "percussion";

/**
 * 고른 음의 임시표 이름을 다음(1)·이전(-1)으로, 0이면 자동으로. keyNames는 "조표에 맞는 임시표"를 켰는지 (자동 이름이 달라진다).
 * 고른 음이 없거나 모두 타악기면 undefined, 바뀐 것이 없으면 빈 목록
 */
export function planRename(song: Song, ids: ReadonlySet<string>, dir: 1 | -1 | 0, keyNames: boolean): NoteMarkChange[] | undefined {
  const tracks = song.tracks.filter((t) => pitched(song, t) && t.notes.some((n) => ids.has(n.id)));
  if (tracks.length === 0) return undefined;
  const bars = staffBars(song);
  const plain = (n: Note) => spellingName(staffSpell(n.pitch, fifthsAt(song, bars, n.start)));
  const auto = new Map(keyNames ? tracks.flatMap((t) => [...staffNoteNames(t.notes, bars, false)]) : []);
  const own = new Map(tracks.flatMap((t) => [...pickedNoteNames(t.notes)]));
  const autoOf = (n: Note) => auto.get(n.id) ?? plain(n);
  const lists = renameNotes(tracks.map((t) => t.notes), ids, dir, (n) => own.get(n.id) ?? autoOf(n), autoOf);
  return tracks.flatMap((t, i) => (lists[i] ? [{ trackId: t.id, notes: lists[i] }] : []));
}

/** 그 자리를 적는 조표 (오선보와 같게 마디 시작의 조표) */
function fifthsAt(song: Song, bars: readonly StaffBar[], at: Rat): number {
  return bars.length === 0 ? keyAt(song.keys, at) : bars[barIndexAt(bars, toFloat(at))]!.fifths;
}

/**
 * 꺾쇠를 함께 받아야 하는 음: 단마다 고른 음의 처음부터 끝까지와, 거기에 겹쳐 울리며 이어진 음, &로 이은 음.
 * staffOttava는 겹쳐 이어진 음들의 표시가 모두 같아야 꺾쇠를 그리므로 더 늘지 않을 때까지 넓힌다
 */
function ottavaGroup(mates: ReturnType<typeof staffMates>, ids: ReadonlySet<string>): { readonly trackId: string; readonly id: string }[] {
  const items = mates
    .flatMap((m) => {
      const own = [...m.track.notes].sort((a, b) => cmp(a.start, b.start));
      const list = own.map((n) => ({ trackId: m.track.id, id: n.id, side: m.side(n), start: n.start, end: add(n.start, n.dur), tied: [] as number[] }));
      return list.map((it, i) => ({ ...it, next: own[i]!.tie === "next" && i + 1 < list.length && cmp(it.end, list[i + 1]!.start) === 0 ? list[i + 1]!.id : undefined }));
    })
    .sort((a, b) => cmp(a.start, b.start));
  const index = new Map(items.map((it, i) => [it.id, i]));
  items.forEach((it, i) => {
    const j = it.next === undefined ? undefined : index.get(it.next);
    if (j === undefined) return;
    it.tied.push(j);
    items[j]!.tied.push(i);
  });
  const range = new Map<number, { from: Rat; to: Rat }>();
  const picked = new Set<number>();
  const take = (i: number) => {
    const stack = [i];
    while (stack.length > 0) {
      const k = stack.pop()!;
      if (picked.has(k)) continue;
      picked.add(k);
      const it = items[k]!;
      const r = range.get(it.side);
      if (!r) range.set(it.side, { from: it.start, to: it.end });
      else {
        if (cmp(it.start, r.from) < 0) r.from = it.start;
        if (cmp(it.end, r.to) > 0) r.to = it.end;
      }
      stack.push(...it.tied);
    }
  };
  items.forEach((it, i) => ids.has(it.id) && take(i));
  // 앞에서 뒤로, 뒤에서 앞으로 번갈아 훑으면 이어진 음이 길어도 몇 번 만에 끝난다
  for (let size = -1, back = false; size !== picked.size || back; back = !back) {
    size = picked.size;
    for (let n = 0; n < items.length; n++) {
      const i = back ? items.length - 1 - n : n;
      const it = items[i]!;
      const r = range.get(it.side);
      if (r && !picked.has(i) && cmp(it.start, r.to) < 0 && cmp(it.end, r.from) > 0) take(i);
    }
  }
  return [...picked].map((i) => items[i]!);
}

/**
 * 고른 음에 8va·8vb를 붙이거나 뗀다(undefined). 꺾쇠는 단 하나에 걸리므로, 오선보에서 부르면(shown = 지금 그리는 것)
 * 고른 음이 걸친 시간 동안 같은 단에 그려진 음과, 거기에 겹쳐 이어진 음 모두에 붙인다 (ottavaGroup). 고른 음이 없거나 모두 타악기면 undefined, 바뀐 것이 없으면 빈 목록
 */
export function planOttava(song: Song, ids: ReadonlySet<string>, mark: OttavaMark | undefined, shown?: ShownStaff): NoteMarkChange[] | undefined {
  const tracks = song.tracks.filter((t) => pitched(song, t) && t.notes.some((n) => ids.has(n.id)));
  if (tracks.length === 0) return undefined;
  const bars = shown ? staffBars(song) : [];
  const want = new Map<string, Set<string>>();
  const put = (trackId: string, id: string) => {
    const set = want.get(trackId);
    if (set) set.add(id);
    else want.set(trackId, new Set([id]));
  };
  const done = new Set<string>();
  for (const t of tracks) {
    for (const n of t.notes) if (ids.has(n.id)) put(t.id, n.id);
    if (!shown || done.has(t.id)) continue;
    const mates = staffMates(song, t, shown, bars);
    for (const m of mates) done.add(m.track.id);
    for (const { trackId, id } of ottavaGroup(mates, ids)) put(trackId, id);
  }
  return song.tracks.flatMap((t) => {
    const set = want.get(t.id);
    const notes = set && setOttava(t.notes, set, mark);
    return notes ? [{ trackId: t.id, notes }] : [];
  });
}
