import { soundedNotes, songJoins, onDrumStaff, staffDrums, staffGrand, staffWithSymbols, staffJoins, staffKindOf, staffOctaveOf, staffTrack, toFloat, trackInstrument, type MadeSymbols, type Note, type PedalMark, type Song, type StaffBar, type StaffTrack, type Track } from "@mmlce/core";
import type { PartTag } from "./duoPlay";
import type { StaffPedal, StaffRow } from "./staffDraw";

/**
 * 오선보에 그릴 단 목록. 악기마다 모양이 다르다 (staffKindOf):
 * - 큰보표(건반·하프 계열): 한 악보에서 같은 악기를 쓰는 트랙을 모두 합쳐 위·아래 두 단.
 *   트랙이 둘 이상이면 트랙마다 단을 정하고(왼손·오른손 트랙), 하나뿐이면 음마다 가온 도로 나눈다
 * - 타악기: 트랙마다 음높이 없는 한 단. drums가 있으면(드럼보로 모아 보기) 악보가 달라도 모두 모아 한 단에, 맨 앞 타악기 트랙 자리에 놓는다
 * - 나머지: 트랙마다 한 단 (음역에 따라 높은/낮은음자리표)
 * 단 순서는 트랙 순서를 따르고, 큰보표는 그 악보의 첫 트랙 자리에 놓는다.
 * 옥타브 표시(staffOctaveOf): 기타는 한 옥타브 높여 적고 8vb, 한 옥타브 높게 소리 나는 악기(soundingOctave)는 8va, 두 옥타브면 15ma.
 * &로 이은 음(붙임줄·이음줄)은 트랙마다 따로 찾는다 (큰보표에서 다른 트랙 음과 잇지 않게).
 * 기호(symbols, madeSymbols): 있으면 song은 기호로 묶은 곡이고, 음에 붙은 기호를 조각에 붙인다.
 * 이름표(parts): 여러 명·여러 대가 나눠 맡는 악보면 단 이름 위에 누구 몫인지 적는다. 큰보표 한 단에 두 몫이 섞이면 몫끼리 모아 적는다.
 * 페달 표시(pedals, 만든 기록 pedal에서 읽은 것): 그 트랙이 든 단 아래에 그린다. 큰보표는 아래 단에 한 번
 */
export function staffRows(
  song: Song,
  trackIds: readonly string[],
  bars: readonly StaffBar[],
  colors: ReadonlyMap<string, string>,
  volume: { readonly min: number; readonly max: number },
  soundingOctave: Readonly<Record<string, number>> = {},
  pedals: readonly PedalMark[] = [],
  symbols?: Pick<MadeSymbols, "marks">,
  parts?: ReadonlyMap<string, PartTag>,
  /** 드럼보로 모아 보기 (실험실 drumStaff). name = 여러 트랙을 모은 단의 이름 */
  drums?: { readonly name: string },
): StaffRow[] {
  const rows: StaffRow[] = [];
  /** 트랙들에 걸린 페달 구간 (같은 구간은 하나로) */
  const pedalOf = (ids: readonly string[]): { pedal?: readonly StaffPedal[] } => {
    const want = new Set(ids);
    const seen = new Set<string>();
    const out: StaffPedal[] = [];
    for (const m of pedals) {
      if (!m.trackIds.some((id) => want.has(id))) continue;
      for (const sp of m.spans) {
        const p = { from: toFloat(sp.down), to: toFloat(sp.up), dim: m.edited, ...(m.tab ? { ring: true } : {}) };
        const key = `${p.from}-${p.to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(p);
      }
    }
    return out.length > 0 ? { pedal: out.sort((a, b) => a.from - b.from) } : {};
  };
  const byPart = (ids: readonly string[]) => [...ids].sort((a, b) => (parts?.get(a)?.part ?? 0) - (parts?.get(b)?.part ?? 0));
  /** 그 단에 든 몫의 이름표들 */
  const tagsOf = (ids: readonly string[]): { tags?: readonly string[] } => {
    const tags = [...new Set(byPart(ids).flatMap((id) => parts?.get(id)?.text ?? []))];
    return tags.length > 0 ? { tags } : {};
  };
  /** 트랙마다 한 단이면 그 몫의 첫 트랙에만 적는다 (트랙 목록과 같다) */
  const firstTag = (id: string) => (parts?.get(id)?.first ? tagsOf([id]) : {});
  /** 한 단에 묶인 트랙 이름 (트랙 색을 켜면 맨 앞 칸에 각자 색으로 적어 범례로 쓴다) */
  const legendOf = (group: readonly Track[]) =>
    byPart(group.map((t) => t.id)).map((id, k, ids) => {
      const tag = parts?.get(id);
      const t = group.find((x) => x.id === id)!;
      return { trackId: id, name: t.name, color: colors.get(id) ?? "currentColor", ...(tag && tag.part !== parts!.get(ids[k - 1] ?? "")?.part ? { tag: tag.text } : {}) };
    });
  let drumsDone = false;
  /** 큰보표로 이미 그린 (악보, 악기) */
  const merged = new Set<string>();
  const picked = new Set(trackIds);
  for (const id of trackIds) {
    const tr = song.tracks.find((x) => x.id === id);
    if (!tr) continue;
    const canonical = trackInstrument(song, tr).canonical;
    const kind = staffKindOf(canonical);
    const color = colors.get(id) ?? "currentColor";
    const octave = staffOctaveOf(canonical, soundingOctave);
    const written = (notes: readonly Note[]): readonly Note[] => (octave.shift === 0 ? notes : notes.map((n) => ({ ...n, pitch: n.pitch + octave.shift })));
    const mark = octave.mark ? { octave: octave.mark } : {};
    if (drums && onDrumStaff(canonical)) {
      if (drumsDone) continue;
      drumsDone = true;
      const group = song.tracks.filter((t) => picked.has(t.id) && onDrumStaff(trackInstrument(song, t).canonical));
      const made = staffDrums(group.map((t) => ({ instrument: trackInstrument(song, t).canonical, notes: soundedNotes(t.notes, songJoins(song)) })), bars, volume);
      const voices = symbols ? made.map((view) => staffWithSymbols(view, symbols.marks)) : made;
      const many = group.length > 1;
      rows.push({ trackId: id, name: many ? drums.name : tr.name, color, clef: "percussion", voices, drum: true, ...(many ? { legend: legendOf(group), ...tagsOf(group.map((t) => t.id)) } : firstTag(id)) });
      continue;
    }
    const signed = (view: StaffTrack): StaffTrack => (symbols ? staffWithSymbols(view, symbols.marks, octave.shift) : view);
    if (kind === "grand") {
      const key = `${tr.playerId}\u0000${canonical}`;
      if (merged.has(key)) continue;
      merged.add(key);
      // 같은 악보·같은 악기로 고른 트랙의 음을 모두 합친다 (그릴 범위 밖 트랙은 넣지 않는다)
      const group = song.tracks.filter((t) => picked.has(t.id) && t.playerId === tr.playerId && trackInstrument(song, t).canonical === canonical);
      const perTrack = group.map((t) => written(t.notes));
      const player = song.players.find((p) => p.id === tr.playerId);
      // 트랙이 둘 이상이면 트랙마다 위·아래 단을 정한다 (트랙 음높이 가운데값, staffGrand)
      const g = staffGrand(perTrack.flat(), bars, volume, staffJoins(group.map((t) => t.notes)), perTrack);
      // 트랙대로 나눴으면 트랙 이름을 그 트랙이 그려진 단에 적는다
      const namesAt = (sides: readonly number[]) => legendOf(sides.map((i) => group[i]!));
      const tagsAt = (sides: readonly number[]) => tagsOf(sides.map((i) => group[i]!.id));
      rows.push({ trackId: id, name: player?.name ?? tr.name, color, clef: "treble", voices: g.upper.voices.map(signed), braceDown: true, legend: namesAt(g.trackSides.upper), ...tagsAt(g.trackSides.upper), split: g.split, ...mark });
      rows.push({ trackId: id, name: "", color, clef: "bass", voices: g.lower.voices.map(signed), legend: namesAt(g.trackSides.lower), ...tagsAt(g.trackSides.lower), ...mark, ...pedalOf(group.map((t) => t.id)) });
      continue;
    }
    if (kind === "percussion") {
      const view = staffTrack(tr.notes, bars, volume, { clef: "percussion" });
      rows.push({ trackId: id, name: tr.name, color, clef: view.clef, voices: [signed(view)], ...firstTag(id) });
      continue;
    }
    const view = staffTrack(written(tr.notes), bars, volume, octave.clef ? { clef: octave.clef } : {});
    rows.push({ trackId: id, name: tr.name, color, clef: view.clef, voices: [signed(view)], ...firstTag(id), ...mark, ...pedalOf([id]) });
  }
  return rows;
}

/** 음 id → 그 음의 트랙 id (그릴 트랙만). 큰보표는 트랙을 합쳐 그려서 음마다 트랙 색·누른 트랙을 여기서 찾는다 */
export function staffTrackOf(song: Song, trackIds: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  const picked = new Set(trackIds);
  for (const tr of song.tracks) if (picked.has(tr.id)) for (const n of tr.notes) out.set(n.id, tr.id);
  return out;
}

/**
 * 드럼보로 모아 보기의 범위는 곡 전체다. 그릴 트랙에 타악기가 하나라도 있으면 다른 악보의 타악기 트랙도 넣는다 (곡의 트랙 순서).
 * 타악기가 없으면(류트 악보만 볼 때) 그대로 둔다
 */
export function withAllDrums(song: Song, trackIds: readonly string[], hidden: ReadonlySet<string>): string[] {
  const picked = new Set(trackIds);
  const drum = (t: Track) => onDrumStaff(trackInstrument(song, t).canonical);
  if (!song.tracks.some((t) => picked.has(t.id) && drum(t))) return [...trackIds];
  return song.tracks.filter((t) => picked.has(t.id) || (drum(t) && !hidden.has(t.id))).map((t) => t.id);
}
