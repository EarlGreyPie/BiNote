import { staffTidy, tidyGrand, type TidyResult, type TidyRule, clefOf, pickedNoteNames, staffOttava, writtenOttava, type StaffOttava, mergedStaff, mergesOnStaff, mergeStaves, GRAND_SPLIT, staffGrandSides, staffNoteNames, soundedNotes, songJoins, onDrumStaff, staffDrums, staffGrand, staffWithSymbols, staffJoins, staffKindOf, staffOctaveOf, staffTrack, toFloat, trackInstrument, type MadeSymbols, type Note, type PedalMark, type Song, type StaffBar, type StaffOctave, type StaffTrack, type Track } from "@mmlce/core";
import type { PartTag } from "./duoPlay";
import type { StaffPedal, StaffRow } from "./staffDraw";

/** 음 목록 → 그 음으로 센 단. 음·마디·규칙이 같으면 다시 세지 않는다 (트랙 하나를 고칠 때 나머지 트랙은 그대로 쓴다) */
const counted = new WeakMap<readonly Note[], { readonly lists: readonly (readonly Note[])[]; readonly bars: readonly StaffBar[]; readonly rule: string; readonly value: unknown }>();

function countOnce<T>(lists: readonly (readonly Note[])[], bars: readonly StaffBar[], rule: string, make: () => T): T {
  const was = counted.get(lists[0]!);
  if (was && was.bars === bars && was.rule === rule && was.lists.length === lists.length && was.lists.every((l, i) => l === lists[i])) return was.value as T;
  const value = make();
  counted.set(lists[0]!, { lists, bars, rule, value });
  return value;
}

/** 악보를 적는 방법 (staffStyle.svelte.ts). 화면과 인쇄가 같은 값을 넘긴다 */
export interface StaffStyle {
  /** 음 이름을 조표와 다음 음에 맞춰 적는다 (staffNoteNames). 끄면 조표만 보고 적는다 */
  readonly keyNames?: boolean;
  /** 음에 적어 둔 것을 따른다: 직접 고른 음 이름(Note.pitchName)과 구간 8va·8vb(Note.ottava). 실험실 staffPolish */
  readonly noteMarks?: boolean;
  /** 악기마다 관례대로 쓰는 음자리표와 트랙에서 고른 음자리표(Track.staffClef)를 따른다 */
  readonly clefs?: boolean;
  /** 소리 나는 높이로 적는다 (StaffWriting.sounding). 파트로 볼 때와 인쇄에서만 */
  readonly sounding?: boolean;
  /** 한 악보에서 같은 현악기를 쓰는 트랙을 한 단에 모은다 (mergeStaves). 파트로 볼 때와 파트마다 따로 인쇄할 때만 */
  readonly oneStaff?: boolean;
  /** 보기 정리: 그릴 길이만 다듬는다 (staffTidy). 실험실 staffPolish */
  readonly tidy?: TidyRule | undefined;
}

/** 트랙을 어느 음자리표에 얼마나 올려 적는지. 단, 입력, 겹쳐 보이는 음이 모두 이것으로 센다 */
export function trackWriting(song: Song, track: Track, soundingOctave: Readonly<Record<string, number>>, style: StaffStyle = {}): StaffOctave {
  const canonical = trackInstrument(song, track).canonical;
  // 큰보표는 두 음자리표를 정해 쓴다
  const clef = staffKindOf(canonical) === "single" ? track.staffClef : undefined;
  return staffOctaveOf(canonical, soundingOctave, { ...(style.clefs ? { clefs: true } : {}), ...(style.sounding ? { sounding: true } : {}), clef });
}

/** 큰보표나 모은 현악기 단에서 이 트랙과 함께 그리는 트랙: 같은 악보의 같은 악기 (그릴 범위 밖 트랙은 넣지 않는다) */
const groupOf = (song: Song, shown: ReadonlySet<string>, track: Track): Track[] => {
  const canonical = trackInstrument(song, track).canonical;
  return song.tracks.filter((t) => shown.has(t.id) && t.playerId === track.playerId && trackInstrument(song, t).canonical === canonical);
};

const raised = (notes: readonly Note[], shift: number): readonly Note[] => (shift === 0 ? notes : notes.map((n) => ({ ...n, pitch: n.pitch + shift })));

/** 지금 오선보에 그리는 것: staffRows에 넘긴 트랙과 적는 방법 */
export interface ShownStaff {
  readonly trackIds: readonly string[];
  readonly soundingOctave?: Readonly<Record<string, number>>;
  readonly style?: StaffStyle;
}

/** 오선보에서 이 트랙 음과 한 단에 그려질 수 있는 트랙과, 음마다 그 단의 번호. staffRows와 같은 음(올려 적고 보기 정리한 것)으로 단을 나눈다 */
export function staffMates(song: Song, track: Track, shown: ShownStaff, bars: readonly StaffBar[]): { readonly track: Track; readonly side: (n: Note) => number }[] {
  const { soundingOctave = {}, style = {} } = shown;
  const canonical = trackInstrument(song, track).canonical;
  const strings = style.oneStaff === true && mergesOnStaff(canonical);
  if (staffKindOf(canonical) !== "grand" && !strings) return [{ track, side: () => 0 }];
  const group = groupOf(song, new Set(shown.trackIds), track);
  if (strings) {
    const lists = group.map((t) => t.notes);
    const staves = mergeStaves(staffTidy(lists, bars, style.tidy ?? {}).lists, bars, staffJoins(lists));
    return group.map((t, i) => ({ track: t, side: () => staves.findIndex((s) => s.tracks.includes(i)) }));
  }
  const { shift } = trackWriting(song, track, soundingOctave, style);
  const sides = staffGrandSides(tidyGrand(group.map((t) => raised(t.notes, shift)), bars, style.tidy ?? {}).lists);
  return group.map((t, i) => ({ track: t, side: sides ? () => (sides.lower.includes(i) ? 1 : 0) : (n) => (n.pitch + shift >= GRAND_SPLIT ? 0 : 1) }));
}

/**
 * 오선보에 그릴 단 목록. 악기마다 모양이 다르다 (staffKindOf):
 * - 큰보표(건반·하프 계열): 한 악보에서 같은 악기를 쓰는 트랙을 모두 합쳐 위·아래 두 단.
 *   트랙이 둘 이상이면 트랙마다 단을 정하고(왼손·오른손 트랙), 하나뿐이면 음마다 가온 도로 나눈다
 * - 타악기: 트랙마다 음높이 없는 한 단. drums가 있으면(드럼보로 모아 보기) 악보가 달라도 모두 모아 한 단에, 맨 앞 타악기 트랙 자리에 놓는다
 * - 현악기(style.oneStaff일 때만): 한 악보에서 같은 악기를 쓰는 트랙을 모두 모아 한 단, 많이 겹치면 가장 낮은 트랙은 아래 단
 * - 나머지: 트랙마다 한 단 (음역에 따라 높은/낮은음자리표)
 * 단 순서는 트랙 순서를 따르고, 큰보표는 그 악보의 첫 트랙 자리에 놓는다.
 * 구간 8va·8vb(style.noteMarks): 단을 소리 나는 높이로 정한 뒤, 그 단에서 적는 높이만 옮긴다 (staffOttava).
 * 옥타브 표시(staffOctaveOf): 기타는 한 옥타브 높여 적고 8vb, 한 옥타브 높게 소리 나는 악기(soundingOctave)는 8va, 두 옥타브면 15ma, 한 옥타브 낮으면 8vb.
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
  style: StaffStyle = {},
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
  const range = `${volume.min}-${volume.max}`;
  /** 트랙마다 음 이름 (다음 음을 봐야 하므로 트랙을 합치기 전에 정한다) */
  const namesOf = (tracks: readonly (readonly Note[])[]) =>
    style.keyNames || style.noteMarks ? { names: new Map(tracks.flatMap((notes) => [...(style.keyNames ? staffNoteNames(notes, bars, style.noteMarks === true) : pickedNoteNames(notes))])) } : {};
  const naming = `${style.keyNames ? "key" : ""}${style.noteMarks ? "own" : ""}`;
  const tidyRule = style.tidy ?? {};
  const tidying = style.tidy ? ` tidy ${style.tidy.gap ? toFloat(style.tidy.gap) : 0} ${style.tidy.overlap === true}` : "";
  const tidiedRow = (r: Pick<TidyResult, "gaps" | "overlaps">) => (r.gaps + r.overlaps > 0 ? { tidied: { gaps: r.gaps, overlaps: r.overlaps } } : {});
  /** 단에 그린 8va·8vb (없으면 빈 것) */
  const ottavaRow = (o: StaffOttava | undefined) =>
    o && (o.spans.length > 0 || o.missed > 0)
      ? { ...(o.spans.length > 0 ? { ottava: o.spans.map((s) => ({ mark: s.mark, from: toFloat(s.from), to: toFloat(s.to) })) } : {}), ...(o.missed > 0 ? { ottavaMissed: o.missed } : {}) }
      : {};
  /** 꾸밈음도 직접 고른 이름과 꺾쇠를 따른다 */
  const ownMarks = (ottava: StaffOttava | undefined) => (style.noteMarks ? { ottava: ottava?.shift, picked: true } : {});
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
    const octave = trackWriting(song, tr, soundingOctave, style);
    const written = (notes: readonly Note[]) => raised(notes, octave.shift);
    const mark = octave.mark ? { octave: octave.mark } : {};
    if (drums && onDrumStaff(canonical)) {
      if (drumsDone) continue;
      drumsDone = true;
      const group = song.tracks.filter((t) => picked.has(t.id) && onDrumStaff(trackInstrument(song, t).canonical));
      const hits = group.map((t) => ({ instrument: trackInstrument(song, t).canonical, notes: soundedNotes(t.notes, songJoins(song)) }));
      const made = countOnce(hits.map((t) => t.notes), bars, `drums ${range} ${hits.map((t) => t.instrument).join()}${tidying}`, () => {
        const tidy = staffTidy(hits.map((t) => t.notes), bars, tidyRule);
        return { views: staffDrums(hits.map((t, i) => ({ ...t, notes: tidy.lists[i]! })), bars, volume), tidy: tidiedRow(tidy) };
      });
      const { views, tidy } = made;
      const voices = symbols ? views.map((view) => staffWithSymbols(view, symbols.marks)) : views;
      const many = group.length > 1;
      rows.push({ trackId: id, name: many ? drums.name : tr.name, color, clef: "percussion", voices, drum: true, ...tidy, ...(many ? { legend: legendOf(group), ...tagsOf(group.map((t) => t.id)) } : firstTag(id)) });
      continue;
    }
    const signed = (view: StaffTrack, ottava?: StaffOttava): StaffTrack =>
      symbols ? staffWithSymbols(view, symbols.marks, octave.shift, style.keyNames ? bars : undefined, ownMarks(ottava)) : view;
    if (kind === "grand") {
      const key = `${tr.playerId}\u0000${canonical}`;
      if (merged.has(key)) continue;
      merged.add(key);
      // 같은 악보·같은 악기로 고른 트랙의 음을 모두 합친다 (그릴 범위 밖 트랙은 넣지 않는다)
      const group = groupOf(song, picked, tr);
      const player = song.players.find((p) => p.id === tr.playerId);
      // 트랙이 둘 이상이면 트랙마다 위·아래 단을 정한다 (트랙 음높이 가운데값, staffGrand)
      const g = countOnce(group.map((t) => t.notes), bars, `grand ${range} ${octave.shift} ${naming}${tidying}`, () => {
        const tidy = tidyGrand(group.map((t) => written(t.notes)), bars, tidyRule);
        const perTrack = tidy.lists;
        return { ...staffGrand(perTrack.flat(), bars, volume, staffJoins(group.map((t) => t.notes)), perTrack, namesOf(group.map((t) => t.notes)).names, style.noteMarks === true), tidy: tidiedRow(tidy) };
      });
      // 트랙대로 나눴으면 트랙 이름을 그 트랙이 그려진 단에 적는다
      const namesAt = (sides: readonly number[]) => legendOf(sides.map((i) => group[i]!));
      const tagsAt = (sides: readonly number[]) => tagsOf(sides.map((i) => group[i]!.id));
      rows.push({ trackId: id, name: player?.name ?? tr.name, color, clef: "treble", voices: g.upper.voices.map((v) => signed(v, g.upper.ottava)), ...ottavaRow(g.upper.ottava), braceDown: true, legend: namesAt(g.trackSides.upper), ...tagsAt(g.trackSides.upper), split: g.split, ...g.tidy, ...mark });
      rows.push({ trackId: id, name: "", color, clef: "bass", voices: g.lower.voices.map((v) => signed(v, g.lower.ottava)), ...ottavaRow(g.lower.ottava), legend: namesAt(g.trackSides.lower), ...tagsAt(g.trackSides.lower), ...mark, ...pedalOf(group.map((t) => t.id)) });
      continue;
    }
    if (style.oneStaff && mergesOnStaff(canonical)) {
      const key = `${tr.playerId}\u0000${canonical}`;
      if (merged.has(key)) continue;
      const group = groupOf(song, picked, tr);
      if (group.length > 1) {
        merged.add(key);
        const lists = group.map((t) => t.notes);
        // 음자리표와 올려 적는 높이는 단마다 음자리표를 고른 첫 트랙을, 없으면 첫 트랙을 따른다
        const writings = group.map((t) => trackWriting(song, t, soundingOctave, style));
        const leadOf = (tracks: readonly number[]) => writings[tracks.find((i) => group[i]!.staffClef) ?? tracks[0]!]!;
        const staves = countOnce(lists, bars, `strings ${range} ${writings.map((w, i) => `${w.shift}${w.clef ?? ""}${group[i]!.staffClef ?? ""}`).join()} ${naming}${tidying}`, () => {
          const joins = staffJoins(lists);
          const { names } = namesOf(lists);
          const tidy = staffTidy(lists, bars, tidyRule);
          const drawn = tidy.lists;
          return mergeStaves(drawn, bars, joins).map((stave) => {
            const { shift, clef } = leadOf(stave.tracks);
            const ottava = style.noteMarks ? staffOttava(stave.tracks.flatMap((i) => drawn[i]!)) : undefined;
            return { tracks: stave.tracks, ...mergedStaff(stave, drawn, bars, volume, joins, { shift, clef, names, ottava }), ottava, tidy: tidiedRow(tidy) };
          });
        });
        const player = song.players.find((p) => p.id === tr.playerId);
        for (const [k, stave] of staves.entries()) {
          const own = stave.tracks.map((i) => group[i]!);
          const ids = own.map((t) => t.id);
          const { shift, mark: at } = leadOf(stave.tracks);
          const voices = symbols ? stave.voices.map((v) => staffWithSymbols(v, symbols.marks, shift, style.keyNames ? bars : undefined, ownMarks(stave.ottava))) : stave.voices;
          rows.push({ trackId: ids[0]!, name: own.length > 1 ? (player?.name ?? own[0]!.name) : own[0]!.name, color: colors.get(ids[0]!) ?? "currentColor", clef: stave.clef, voices, shift, ...ottavaRow(stave.ottava), ...(k === 0 ? stave.tidy : {}), ...(own.length > 1 ? { legend: legendOf(own) } : {}), ...tagsOf(ids), ...(at ? { octave: at } : {}), ...pedalOf(ids) });
        }
        continue;
      }
    }
    if (kind === "percussion") {
      const view = countOnce([tr.notes], bars, `percussion ${range}${tidying}`, () => {
        const tidy = staffTidy([tr.notes], bars, tidyRule);
        return { ...staffTrack(tidy.lists[0]!, bars, volume, { clef: "percussion" }), tidy: tidiedRow(tidy) };
      });
      rows.push({ trackId: id, name: tr.name, color, clef: view.clef, voices: [signed(view)], ...view.tidy, ...firstTag(id) });
      continue;
    }
    const { view, ottava, tidy } = countOnce([tr.notes], bars, `single ${range} ${octave.shift} ${octave.clef ?? ""} ${naming}${tidying}`, () => {
      const tidy = staffTidy([tr.notes], bars, tidyRule);
      const ottava = style.noteMarks ? staffOttava(tidy.lists[0]!) : undefined;
      const notes = written(tidy.lists[0]!);
      return { view: staffTrack(ottava ? writtenOttava(notes, ottava) : notes, bars, volume, { clef: octave.clef ?? clefOf(notes), ...namesOf([tr.notes]) }), ottava, tidy: tidiedRow(tidy) };
    });
    rows.push({ trackId: id, name: tr.name, color, clef: view.clef, voices: [signed(view, ottava)], ...ottavaRow(ottava), ...tidy, ...firstTag(id), ...mark, ...pedalOf([id]) });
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
