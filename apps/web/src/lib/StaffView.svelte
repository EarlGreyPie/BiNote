<script lang="ts">
  import type { SpanMarks } from "./similarSpans";
  import type { RecordBand } from "./record/bands";
  import type { BookMark } from "./splitView";
  import BookLabels from "./BookLabels.svelte";
  import { lineKey, linePitch, ottavaForInput, ownsRow, rowOttava, staffLine, trackOfRow, type StaffLine } from "./staffClick";
  import { penHover } from "./penMode.svelte";
  import { staffGhosts } from "./record/staffGhosts";
  import type { RecordGhost } from "./recordPlan";
  import { scopeCommandOf } from "./activeKeys.svelte";
  import type { CommandId } from "./keymap";
  import { memoFlag } from "./memoRow";
  import { barBreaks, songJoins, type Marker, structureMarkers, ottavaShift, withMembers, add, clipNotes, cmp, rat, splitNote, type NoteClip, type PlaceLoss, followsKey, stepNotesInKey, keptPitches, staffBars, staffKindOf, staffTempoRuns, toFloat, pedalMarks, songProfile, trackInstrument, type Note, type Rat, type Song, sameStaffBars, type StaffBar } from "@mmlce/core";
  import { editPickedNotes, gluePickedNotes, hiddenLoss, placeClipNotes, scalePickedNotes, splitTrackAt, tiePickedNotes, type PickedEdit } from "./selectionEdit";
  import { scalePicked } from "./tabSelect";
  import { notesBeside } from "./editNav";
  import { clipTracks, idsInRange, moveInTracks, pasteTracks, removeFromTracks } from "./multiTrack";
  import { EXTEND_LABEL, extendNote, INPUT_LABEL, inputNote, inputPitch, inputReference, inputStepCursor, staffCenterPitch, stepBoundary } from "./staffInput";
  import { lengthText } from "./noteInfo";
  import StaffPad from "./StaffPad.svelte";
  import { RepitchSession } from "./repitchSession.svelte";
  import { coarsePointer } from "./mmlPad.svelte";
  import type { EventKind, EventLabel, NoteLength } from "./roll";
  import { snapDown, snapNearest } from "./roll";
  import { noteClipboard, withGame } from "./noteClipboard.svelte";
  import { boxHits, boxHitsAll, drawnNoteIds, drawnStandIn, hitBoxes, neighborNote, parseStaffTap, restSign, type PlacedHit, type StaffTap, type StaffTools } from "./staffSelect";
  import type { MergeMarks } from "./mergeReport";
  import { staffBrackets } from "./mergeTechnique";
  import { clearTop } from "./staffFloat";
  import { staffRows, staffTrackOf, type ShownStaff } from "./staffRows";
  import { drumRow } from "./drumStaff.svelte";
  import { setTidy, staffStyle, TIDY_LIMITS, tidyPrefs, tidyRule } from "./staffStyle.svelte";
  import Menu, { type MenuItem } from "./Menu.svelte";
  import { noteSymbolsOn, setNoteSymbols, symbolsOf } from "./noteSymbols.svelte";
  import { dimColor, readableColor } from "./staffColor";
  import { untrack } from "svelte";
  import { t } from "./i18n.svelte";
  import { loadStored, saveStored } from "./persist";
  import type { PartTag } from "./duoPlay";
  import { rowsWithin, SlicedJob, SLICE_MS, staffChunkKey } from "./staffChunks";
  import { drawGutter, drawStaffSteps, loadVexFlow, type StaffDrawn, type StaffHit, type StaffChordHit, type StaffRow, type StaffRunHit, type VexFlowModule } from "./staffDraw";
  import { foldedNotes } from "./foldView";
  import type { CanonicalOf } from "./instrumentRange";
  import { barIndexAt, barOffsets, barWidths, followSystem, keyLead, linePlace, STAFF_CHORD_ROW, STAFF_GUTTER, STAFF_TOP, STAFF_ZOOM, STAVE_LINE0, staffGeom, timeToX, visibleBars, wrapBars, xToTime, type BarPlace, type TimeAnchors } from "./staffLayout";
  import { parseStaffTempoMode, runLabel, tempoLead, tempoReserve, tempoTexts, type StaffTempoMode } from "./staffTempo";
  import { buttonName, LONG_PRESS_MS } from "./buttonName";
  import { movedTooFar } from "./longPress";
  import Icon from "./Icon.svelte";
  import { buttonNamesOn, labs } from "./labs.svelte";
  import LooseMarks from "./LooseMarks.svelte";
  import { chordDown, chordHover, type ChordRowView } from "./chordRow.svelte";
  import { cutSpan, earlyText, shownVoiceMarks, type VoiceMark, type VoiceMarks } from "./voiceMarks";
  import { voiceTips } from "./voiceHover.svelte";
  import ChordRowHint from "./ChordRowHint.svelte";
  import { loosePins, type PlacedPin } from "./looseLength";
  import { looseView } from "./looseView.svelte";
  import { carryStaffSystem, staffPlace, systemAt, type ViewMemory, type ViewPlace } from "./viewCarry";

  /**
   * 오선보 보기 (보기만). 편집기 위 칸(또는 full이면 편집 칸 전체)에 트랙마다 한 단씩 그린다. 곡은 읽기만 하고 바꾸지 않는다.
   * 위 칸은 한 줄로 이어 그려 가로로 넘기고, 편집 칸 전체(full)는 악보처럼 칸 폭에서 줄을 바꿔 세로로 넘긴다.
   * 보이는 마디(줄)만 그리고 스크롤하면 다시 그린다. 빈 곳을 누르면 커서만 옮긴다.
   * 편집 칸 전체(full)의 오선보 탭은 세 번째 편집기다: 음을 눌러·끌어 고르고, 한 트랙 안에서 높이·길이·자리를 고친다
   * (규칙은 viewRules.ts). 음을 누르면 "음을 누르면" 설정에 따라 고르거나 피아노 롤로 간다.
   * 위 칸(full 아님)은 지금처럼 누르면 피아노 롤로 가고, 아래 편집기에서 고른 음을 상자로 보여 주기만 한다
   */
  interface Props {
    song: Song;
    /** 화음 병합 칸이 열려 있는 동안: 빠질 음은 머리를 경고 색으로, 끝이 줄어들 음은 머리 오른쪽에 경고 색 선 */
    mergeMarks?: MergeMarks | undefined;
    /** 연주 누락음 표시 (voiceMarks.ts) */
    voiceMarks?: VoiceMarks | undefined;
    /** 비슷한 구간 찾기의 표시 (실험실) */
    spans?: SpanMarks | undefined;
    /** 번호로만 아는 악기의 실제 악기 (접혀 나는 음 표시를 재생과 같은 음역으로) */
    canonicalOf?: CanonicalOf | undefined;
    /** 그릴 트랙 (곡 트랙 순서) */
    trackIds: readonly string[];
    colors: ReadonlyMap<string, string>;
    volume: { readonly min: number; readonly max: number };
    /** 악기별로 MML 음보다 몇 옥타브 높게 소리 나는지 (GameProfile.soundingOctave). 음자리표 8va·8vb 표시 */
    soundingOctave?: Readonly<Record<string, number>>;
    /** 여러 명·여러 대가 나눠 맡는 악보의 이름표 (duoPlay.ts partTags). 단 이름 위에 적는다 */
    parts?: ReadonlyMap<string, PartTag> | undefined;
    /** 재생 중 재생선 (온음표 단위) */
    playhead: number | undefined;
    cursor: number | undefined;
    /** 테마가 바뀌면 다시 그린다 */
    themeKey: string;
    /** 피아노 롤로 가서 그 음을 고른다 (위 칸에서 누르기, 오선보 탭의 "피아노 롤에서 열기"·두 번 누르기) */
    onpick: (trackId: string, noteId: string) => void;
    onseek: (at: number) => void;
    onclose: () => void;
    /** 편집 칸 전체를 쓰는 오선보 보기 (피아노롤·타브와 나란한 보기). 높이 끌기 없이 칸을 채운다. 없으면 편집기 위 칸 */
    full?: boolean;
    /** 고른 트랙 (오선보 탭에서 고르는 트랙) */
    activeTrackId?: string | undefined;
    /** 트랙 하나의 음을 바꾼다 (앱의 editNotes → History 검사). 거절되면 false */
    onnotes?: (trackId: string, notes: Note[], label: string) => boolean | void;
    /** 다른 트랙 음을 누르면 그 트랙을 고른 트랙으로 */
    onselecttrack?: (trackId: string) => void;
    /** 편집 커서를 그 자리로 (누른 음의 시작) */
    oncursor?: (at: Rat) => void;
    /** 조표 맞춤 입력: ↑↓가 조 안 음계 한 칸씩 (피아노 롤과 같다) */
    keyLock?: boolean;
    /** 위 칸: 아래 편집기에서 고른 음 (상자로 보여 주기만) */
    highlight?: ReadonlySet<string>;
    /** 높이만 다시 넣기에서 넣은 높이를 짧게 들려 준다 (피아노 롤 미리 듣기와 같은 길) */
    onpreview?: (pitch: number, on: boolean) => void;
    /** 짧은 안내 (켤 수 없을 때 등) */
    onnotice?: (text: string) => void;
    /** 템포 묶음 표시를 누르면: 그 자리(묶음 처음)로 템포 목록 창을 연다. 없으면(템포 목록이 꺼져 있으면) 누르기 없음 */
    ontempo?: ((at: Rat) => void) | undefined;
    /** 늘리거나 붙여 넣은 음이 고르지 않은 음을 자르거나 지웠을 때 (피아노 롤과 같은 알림). hidden = 그 가운데 오선보에 그리지 않은 음 수 */
    ontrim?: (loss: PlaceLoss, hidden: number) => void;
    /** 음 넣기(3-나): 편집 커서 (분수 그대로) */
    cursorAt?: Rat | undefined;
    /** 음 넣기: 새 음 길이 (앱의 새 음 길이, 숫자 글쇠·점·Ctrl+[ ]로 바뀐다) */
    inputDur?: Rat;
    /** 음 넣기: 격자 칸 (온음표의 1/division). ←→가 커서를 옮길 칸 */
    division?: number;
    /** 음 넣기: 숫자 글쇠(1-8 길이, 0 쉼표)를 MIDI 스텝 입력과 같은 길로. 받았으면 true */
    /** 스텝 입력 명령 (step.4 = 4분음표, step.rest = 쉼표). 받았으면 true */
    onstepkey?: (command: CommandId) => boolean;
    /** 음 넣기: 한 걸음 되돌리기 (Backspace = 앱의 실행 취소) */
    onundo?: () => void;
    /** 오선보 음자리표 옥타브 표시 (기타 8vb는 12): 빈 트랙의 처음 기준 높이를 적힌 높이에서 MML 높이로 바꾼다 */
    writtenShift?: (trackId: string) => number;
    /** 선택한 트랙을 잠갔는지 (놓일 음 미리 보기를 띄우지 않는다. 넣기 거절은 onnotes가 한다) */
    lockedTrack?: boolean;
    /** 레이어가 "파트": 현악기를 한 단에 모으기와 소리 나는 높이로 적기를 쓴다 */
    partView?: boolean;
    /** 여러 트랙을 한 번에 바꾼다 (피아노 롤과 같은 앱의 길: 잠긴 트랙이 끼면 통째로 거절). 거절되면 false */
    onnotesmany?: (changes: readonly { trackId: string; notes: readonly Note[] }[], label: string) => boolean;
    /** 여러 트랙 묶음을 붙일 트랙이 지금 없을 때 */
    onmissingtracks?: () => void;
    /** 음 넣기 화음 쌓기(Shift+A-G, 5단계): base와 같은 자리·길이로 pitch를 같은 악보의 빈 트랙에 더한다. 넣은 음 자리, 못 넣었으면 undefined */
    onstack?: (baseTrackId: string, base: Note, pitch: number) => { trackId: string; id: string } | undefined;
    /** 화면 입력판(4단계): 길이 목록·지금 새 음 길이 (앱의 값) */
    noteLengths?: readonly NoteLength[];
    noteLength?: NoteLength;
    padTriplets?: boolean;
    onnotelength?: (l: NoteLength) => void;
    ondot?: () => void;
    /** 화면 건반 한 음: MIDI 건반 한 음과 같은 길 (앱의 placeMidiChord) */
    onpadkey?: (pitch: number) => void;
    /** 편집 도구 상태가 바뀔 때마다 알린다 (도구 줄 ① 자리가 같은 상태를 그린다. 설계_타브_상단_배치 6-3) */
    ontools?: (tools: StaffTools) => void;
    /** 앞 보기에서 보던 자리 (줄바꿈 배치만. 만들 때 한 번 읽는다. viewCarry.ts) */
    memory?: ViewMemory | undefined;
    /** 보던 자리가 바뀔 때마다 앱에 알린다 */
    onmemory?: (place: ViewPlace, work: number | undefined) => void;
    /** 지금 보이는 구간 (곡 전체 미니맵의 틀). onmemory와 달리 앞 보기에서 이어 온 자리를 넘기지 않았어도 알린다 */
    onshown?: ((place: ViewPlace, work: number | undefined) => void) | undefined;
    /** 화음 이름 줄 (실험실 chordRow, 피아노롤·타브와 같은 이름): 단마다 맨 위 보표 위, 템포 글자 아래. 없으면 줄도 없다 */
    chords?: ChordRowView | undefined;
    /** 건반 녹음 구간 띠와 반복 구간 (녹음 줄이 열려 있을 때) */
    bands?: readonly RecordBand[] | undefined;
    /** 악보책 예상 분할 위치 (보기 메뉴, 피아노롤과 같은 표시) */
    books?: readonly BookMark[] | undefined;
    /** 자르는 자리의 이름표를 눌렀다 */
    onbook?: ((mark: BookMark) => void) | undefined;
    /** 쓸 수 없는 나눌 자리 마커 id (흐리게 그린다) */
    deadCuts?: ReadonlySet<string> | undefined;
    /** 나눌 자리 마커를 두 번 누르거나(터치와 펜은 길게) 템포·박자·마커 창을 연다. 피아노롤·타브 이벤트 줄과 같은 창 */
    onevent?: ((request: { label: EventLabel; kind: EventKind; at: Rat; work?: number | undefined }) => void) | undefined;
    /** 흐리게 겹쳐 보일 음 (번호에 마우스를 올려 본 녹음, 두드려 넣기에서 들어갈 음과 넣지 못한 두드림) */
    ghosts?: readonly RecordGhost[] | undefined;
    /** 두드려 넣고 높이를 아직 채우지 않은 음: 아래에 점 */
    unfilled?: ReadonlySet<string> | undefined;
    /** 높이만 다시 넣기로 이 음들의 높이를 정했다 */
    onrepitched?: ((ids: readonly string[]) => void) | undefined;
    loop?: readonly [number, number] | undefined;
    /** 이 보기를 만든 보기 세대. 만들 때 한 번 읽어 onmemory에 함께 돌려준다 */
    work?: number | undefined;
  }

  let { song, canonicalOf, mergeMarks, voiceMarks, spans, trackIds, colors, volume, soundingOctave = {}, parts, playhead, cursor, themeKey, onpick, onseek, onclose, full = false, activeTrackId, onnotes, onselecttrack, oncursor, keyLock = false, highlight, onpreview, onnotice, ontempo, ontrim, cursorAt, inputDur, division = 16, onstepkey, onundo, writtenShift, lockedTrack = false, partView = false, onnotesmany, onmissingtracks, onstack, noteLengths, noteLength, padTriplets = false, onnotelength, ondot, onpadkey, ontools, memory, onmemory, onshown, chords, ghosts = [], unfilled, onrepitched, bands = [], books = [], onbook, deadCuts, onevent, loop, work }: Props = $props();

  /** 오선보 탭에서만 고른다 (위 칸은 보기만) */
  const editing = $derived(full && !!onnotes);
  /** "음을 누르면" 설정 (기기에 저장, 처음 값 고르기) */
  const TAP_KEY = "mmlce.staffTap";
  let tapMode = $state<StaffTap>(loadStored(TAP_KEY, parseStaffTap));
  function setTapMode(mode: StaffTap) {
    tapMode = mode;
    saveStored(TAP_KEY, mode);
  }
  /** 손가락으로 여럿을 고를 때: 누르는 음을 더하거나 뺀다 */
  let addMode = $state(false);
  /** 더해 고르기 켜기·끄기 (도구 줄) */
  export function toggleAdd(): void {
    addMode = !addMode;
  }
  /** "음을 누르면" 설정 (도구 줄 ⋯ 메뉴) */
  export function setTap(mode: StaffTap): void {
    setTapMode(mode);
  }

  // ── 고르기 (한 트랙 안에서만. 고른 음 id) ──
  let selected = $state.raw<ReadonlySet<string>>(new Set());
  const active = $derived(song.tracks.find((tr) => tr.id === activeTrackId));
  /** 고른 트랙에서 고른 음들 (시작 순). 실행 취소 등으로 없어진 음은 저절로 빠진다 */
  const selectedNotes = $derived(active ? active.notes.filter((n) => selected.has(n.id)).sort((a, b) => cmp(a.start, b.start)) : []);
  /**
   * 여러 트랙 고르기 (5단계, 피아노 롤의 wide와 같은 꼴): 다른 트랙에서 함께 고른 음 id. wideFor가 지금 selected와 같은 Set일 때만 살아 있어,
   * 한 트랙 고르기로 selected를 새로 만들면 저절로 풀린다
   */
  let wide = $state.raw<ReadonlySet<string>>(new Set());
  let wideFor = $state.raw<ReadonlySet<string> | undefined>(undefined);
  const wideOn = $derived(editing && wide.size > 0 && wideFor === selected);
  /** 오선보에 그리는 트랙들 (여러 트랙 고르기는 이 안에서) */
  const shownTracks = $derived(song.tracks.filter((tr) => trackIds.includes(tr.id)));
  /** ids를 고른 트랙 음(selected)과 다른 트랙 음(wide)으로 나눠 고른다 */
  function pickAcross(ids: Iterable<string>) {
    const own = new Set(active?.notes.map((n) => n.id) ?? []);
    const all = [...ids];
    const mine = new Set(all.filter((id) => own.has(id)));
    wide = new Set(all.filter((id) => !own.has(id)));
    selected = mine;
    wideFor = mine;
  }
  // 트랙을 바꾸면 그 트랙에 없는 고르기를 버린다 (다른 트랙 음을 눌러 트랙이 바뀐 때는 누른 음이 남는다)
  let selectionTrack: string | undefined;
  $effect(() => {
    const id = activeTrackId;
    if (id === selectionTrack) return;
    selectionTrack = id;
    untrack(() => {
      const own = new Set(active?.notes.map((n) => n.id) ?? []);
      const kept = [...selected].filter((x) => own.has(x));
      if (kept.length !== selected.size) selected = new Set(kept);
    });
  });

  // ── 앱이 부르는 편집기 약속 (NoteEditor, noteEditor.ts). 곡은 onnotes 한 길로만 바꾼다 ──
  export function selection(): readonly Note[] {
    // 음 넣기 동안은 고른 음이 없다 (길이 글쇠·점이 새 음 길이에 가게. 방금 넣은 음은 따로 표시한다)
    return editing && !entry ? selectedNotes : [];
  }
  export function pickedIds(): ReadonlySet<string> {
    // 여러 트랙 고르기(5단계)면 다른 트랙에서 함께 고른 음도 (상태줄 고른 범위 글)
    return new Set([...selection().map((n) => n.id), ...(wideOn ? wide : [])]);
  }
  export function selectIds(ids: readonly string[]): void {
    if (!editing) return;
    const own = new Set(active?.notes.map((n) => n.id) ?? []);
    selected = new Set(ids.filter((id) => own.has(id)));
  }
  export function selectAll(): boolean {
    if (!editing || !active) return false;
    selected = new Set(active.notes.map((n) => n.id));
    return true;
  }
  export function editSelected(change: (n: Note) => Note | null, label: string): boolean {
    if (!editing || !active || !onnotes) return false;
    // 여러 트랙을 함께 골랐으면 함께 고른 모든 트랙 음에 (피아노 롤과 같다. 실행 취소 한 칸)
    if (wideOn && onnotesmany) return editWide((notes, picked) => editPickedNotes(notes, picked, change, songJoins(song)), label);
    const done = editPickedNotes(active.notes, selectedNotes, change, songJoins(song));
    if (done === undefined) return false;
    if (done === "same") return true;
    onnotes(active.id, done.notes, label);
    if (done.removed.length > 0) selected = new Set([...selected].filter((id) => !done.removed.includes(id)));
    return true;
  }
  export function tieSelected(): boolean {
    if (!editing || !active || !onnotes) return false;
    if (wideOn && onnotesmany) {
      // 이름은 한 트랙과 같게: 가장 앞 고른 음이 이미 이어져 있으면 풀기 (피아노 롤과 같다)
      const first = [...selectedNotes, ...wideSelection()].sort((a, b) => cmp(a.start, b.start))[0];
      const label = first?.tie === "next" ? "이음줄 풀기" : "이음줄";
      return editWide((notes, picked) => {
        const done = tiePickedNotes(notes, picked);
        return done && { notes: done.notes, loss: { cut: new Map(), removed: new Set() }, removed: [] };
      }, label);
    }
    const done = tiePickedNotes(active.notes, selectedNotes);
    if (!done) return false;
    // 쉼표를 건너 잇는 이음줄은 앞 음을 다음 음 앞까지 늘린다 (3-가부터 피아노 롤과 같이 받는다. 다른 음을 자르지 않는다)
    onnotes(active.id, done.notes, done.label);
    return true;
  }
  export function copySelection(): boolean {
    if (!editing) return false;
    if (wideOn) {
      // 여러 트랙: 트랙 나눔과 트랙 id를 함께 담아, 붙일 때 제 트랙에 들어가게 (피아노 롤과 같다)
      const many = clipTracks(song.tracks, new Set([...selected, ...wide]));
      if (!many) return false;
      noteClipboard.clip = withGame(many, song, many.trackIds ?? []);
      return true;
    }
    const clip = clipNotes(selectedNotes);
    if (!clip) return false;
    noteClipboard.clip = active ? withGame(clip, song, [active.id]) : clip;
    return true;
  }
  /**
   * 여러 트랙 고르기의 트랙마다 edit을 적용해 한 번에 넣는다 (실행 취소 한 칸, 피아노 롤 editWide와 같다).
   * 하나도 못 바꾸면 false, 바뀐 것이 없으면 true. 지운 음은 고르기에서 뺀다. 잠근 트랙이 끼면 앱(onnotesmany)이 알리고 바꾸지 않는다
   */
  function editWide(edit: (notes: readonly Note[], picked: readonly Note[]) => PickedEdit | "same" | undefined, label: string): boolean {
    if (!onnotesmany) return false;
    const ids = new Set([...selected, ...wide]);
    const changes: { trackId: string; notes: Note[] }[] = [];
    const cut = new Map<string, Rat>();
    const removed = new Set<string>();
    const gone = new Set<string>();
    let any = false;
    for (const tr of song.tracks) {
      const picked = tr.notes.filter((n) => ids.has(n.id));
      if (picked.length === 0) continue;
      const done = edit(tr.notes, picked);
      if (done === undefined) continue;
      any = true;
      if (done === "same") continue;
      changes.push({ trackId: tr.id, notes: done.notes });
      for (const [id, d] of done.loss.cut) cut.set(id, d);
      for (const id of done.loss.removed) removed.add(id);
      for (const id of done.removed) gone.add(id);
    }
    if (!any) return false;
    if (changes.length === 0) return true;
    if (!onnotesmany(changes, label)) return true;
    noteTrim(true, { cut, removed });
    if (gone.size > 0) pickAcross([...selected, ...wide].filter((id) => !gone.has(id)));
    return true;
  }
  export function cutSelection(label: string): boolean {
    if (wideOn) return copySelection() && deleteTracks(label);
    return copySelection() && editSelected(() => null, label);
  }

  // ── 길이·자리를 바꾸는 편집 (입력 3-가). 셈은 피아노 롤과 같은 함수 (selectionEdit.ts), 곡은 onnotes 한 길로만 ──
  /** 새 음 id (곡 전체에서 겹치지 않게, 피아노 롤과 같은 꼴) */
  let newId = 0;
  function freshIds(kind: string): () => string {
    const used = new Set(song.tracks.flatMap((tr) => tr.notes.map((n) => n.id)));
    return () => {
      let id: string;
      do id = `${active!.id}.${kind}${++newId}`;
      while (used.has(id));
      used.add(id);
      return id;
    };
  }
  /** 곡이 바뀌었고 고르지 않은 음이 잘리거나 지워졌으면 알린다 (보이지 않는 음 수도 함께) */
  function noteTrim(done: boolean | void, loss: PlaceLoss) {
    if (done !== false && loss.cut.size + loss.removed.size > 0) ontrim?.(loss, hiddenLoss(loss, drawn));
  }
  export function scaleSelected(factor: Rat, label: string, exact = false): boolean {
    if (!editing || !active || !onnotes) return false;
    // 여러 트랙: 모든 트랙이 같은 기준(가장 앞 음)으로, 하나라도 못 하면 전부 그대로 (피아노 롤과 같은 셈, 실행 취소 한 칸)
    if (wideOn && onnotesmany) {
      const changes = scalePicked(song.tracks, new Set([...selected, ...wide]), factor, exact, songJoins(song));
      return !!changes && onnotesmany(changes, label);
    }
    if (selectedNotes.length === 0) return false;
    const done = scalePickedNotes(active.notes, selectedNotes, factor, exact, songJoins(song));
    if (!done) return false;
    noteTrim(onnotes(active.id, done.notes, label), done.loss);
    if (done.removed.length > 0) selected = new Set([...selected].filter((id) => !done.removed.includes(id)));
    return true;
  }
  export function glueSelected(): boolean {
    if (!editing || !active || !onnotes) return false;
    // 여러 트랙: 트랙마다 따로 붙인다 (피아노 롤과 같다)
    if (wideOn && onnotesmany) {
      return editWide((notes, picked) => {
        const done = gluePickedNotes(notes, new Set(picked.map((n) => n.id)));
        if (!done) return undefined;
        const kept = new Set(done.kept.map((n) => n.id));
        return { notes: done.notes, loss: { cut: new Map(), removed: new Set() }, removed: picked.filter((n) => !kept.has(n.id)).map((n) => n.id) };
      }, "음 붙이기");
    }
    const done = gluePickedNotes(active.notes, new Set(selectedNotes.map((n) => n.id)));
    if (!done) return false;
    if (onnotes(active.id, done.notes, "음 붙이기") === false) return true;
    selected = new Set(done.kept.map((n) => n.id));
    return true;
  }
  export function splitAt(at: Rat): boolean {
    if (!editing || !active || !onnotes) return false;
    // 여러 트랙: 고른 모든 트랙에서 at에 걸린 고른 음을 자른다 (피아노 롤과 같다. 실행 취소 한 칸)
    if (wideOn && onnotesmany) {
      const fresh = freshIds("s");
      const ids = new Set([...selected, ...wide]);
      const changes: { trackId: string; notes: Note[] }[] = [];
      const pieces = new Set<string>();
      for (const tr of song.tracks) {
        const target = tr.notes.find((n) => ids.has(n.id) && cmp(n.start, at) < 0 && cmp(at, add(n.start, n.dur)) < 0);
        if (!target) continue;
        const done = splitNote(tr.notes, target.id, at, fresh(), songJoins(song));
        if (!done) continue;
        changes.push({ trackId: tr.id, notes: done[0] });
        pieces.add(done[1].id).add(done[2].id);
      }
      if (changes.length === 0 || !onnotesmany(changes, "음 자르기")) return false;
      pickAcross(pieces);
      return true;
    }
    const done = splitTrackAt(active.notes, at, freshIds("s")(), songJoins(song));
    if (!done) return false;
    if (onnotes(active.id, done.notes, "음 자르기") === false) return true;
    selected = new Set([done.head.id, done.tail.id]);
    return true;
  }
  /** 음 묶음을 고른 트랙의 from에 새 id로 놓고 놓은 음을 고른다. 놓은 끝 자리, 못 놓았으면 undefined */
  function placeClip(clip: NoteClip, from: Rat, kind: string, label: string): Rat | undefined {
    if (!editing || !active || !onnotes) return undefined;
    const done = placeClipNotes(active.notes, clip, from, freshIds(kind), songJoins(song));
    // 거절되면(잠긴 트랙 등) 곡이 그대로이므로 고른 음도 그대로 둔다
    if (onnotes(active.id, done.notes, label) === false) return undefined;
    noteTrim(true, done.loss);
    selected = new Set(done.pasted.map((n) => n.id));
    revealAt(toFloat(from));
    return done.end;
  }
  /**
   * 복사한 음(한 트랙 묶음)을 고른 트랙의 at(없으면 복사한 원래 자리)에 붙인다. 여러 트랙 묶음과 겹친 화음 묶음은 앱이 먼저 거절한다.
   * at이 소수(화면 커서)면 가까운 칸에 맞춘다
   */
  export function pasteAt(at: Rat | number | undefined, label: string): Rat | undefined {
    const clip = noteClipboard.take(song, (k) => (noteClipboard.clip?.trackIds ? song.tracks.find((tr) => tr.id === noteClipboard.clip?.trackIds?.[k]) : active));
    if (!clip) return undefined;
    const from = at === undefined ? clip.origin : typeof at === "number" ? snapNearest(at, 3840) : at;
    if (clip.trackIds) return placeTracks(clip, from, label);
    return placeClip(clip, from, "p", label);
  }
  export function duplicateSelection(label: string): boolean {
    if (!editing) return false;
    // 여러 트랙: 트랙 나눔 그대로 모든 트랙에 한 벌 더 (붙여넣기와 같은 셈, 피아노 롤과 같다)
    if (wideOn) {
      const many = clipTracks(song.tracks, new Set([...selected, ...wide]));
      if (!many) return false;
      placeTracks(many, add(many.origin, many.length), label);
      return true;
    }
    const clip = clipNotes(selectedNotes);
    if (!clip) return false;
    placeClip(clip, add(clip.origin, clip.length), "d", label);
    return true;
  }
  export function selectBeside(at: Rat, side: "before" | "after"): boolean {
    if (!editing || !active) return false;
    selected = new Set(notesBeside(active.notes, at, side));
    return true;
  }

  // ── 여러 트랙 고르기 (5단계). 롤이 여러 트랙 고르기에서 받는 명령만 같은 함수(multiTrack.ts)로 ──
  /** 오선보에 그린 모든 트랙에서 [from, to) 안에 시작하는 음 (Alt+A: 반복 구간, 없으면 고른 음이 걸친 시간). 고를 음이 없으면 false */
  export function selectRange(from: number, to: number): boolean {
    if (!editing) return false;
    const ids = idsInRange(shownTracks, from, to);
    pickAcross(ids);
    return ids.size > 0;
  }
  /** 여러 트랙의 음을 함께 고른다 (조건으로 음 고르기). 그리지 않는 트랙의 음은 버린다 */
  export function selectIdsAcross(ids: readonly string[]): void {
    if (!editing) return;
    const known = new Set(shownTracks.flatMap((tr) => tr.notes.map((n) => n.id)));
    pickAcross(ids.filter((id) => known.has(id)));
  }
  /** 지금 그리는 트랙과 적는 방법 (함께 그려지는 음을 찾는 명령이 화면과 같게 센다) */
  export function shownStaff(): ShownStaff {
    return { trackIds, soundingOctave, style };
  }
  export function wideSelection(): readonly Note[] {
    if (!wideOn) return [];
    return song.tracks.flatMap((tr) => tr.notes.filter((n) => wide.has(n.id)));
  }
  export function selectingTracks(): boolean {
    return wideOn;
  }
  /** 함께 고른 여러 트랙의 음을 모두 지운다 (실행 취소 한 칸). 여러 트랙 고르기가 아니면 false */
  export function deleteTracks(label: string): boolean {
    if (!wideOn || !onnotesmany) return false;
    const changes = removeFromTracks(song.tracks, new Set([...selected, ...wide]), songJoins(song));
    if (changes.length > 0 && onnotesmany(changes, label)) {
      wide = new Set();
      selected = new Set();
    }
    return true;
  }
  /** 여러 트랙에서 복사한 묶음을 복사해 온 제 트랙들의 from에 놓고 놓은 음을 여러 트랙 고르기로 고른다 */
  function placeTracks(clip: NoteClip, from: Rat, label: string): Rat | undefined {
    if (!onnotesmany || !active) return undefined;
    const done = pasteTracks(song.tracks, clip, from, freshIds("p"), songJoins(song));
    if (!done) {
      onmissingtracks?.();
      return undefined;
    }
    if (!onnotesmany(done.changes, label)) return undefined;
    noteTrim(true, done.loss);
    pickAcross(done.pasted);
    revealAt(toFloat(from));
    return done.end;
  }

  // ── 높이만 다시 넣기 (2단계). 리듬·v·&는 그대로 두고 높이만 차례로 바꾼다. 셈은 core/repitch.ts ──
  /** 상태와 차례는 피아노롤·타브와 같은 것을 쓴다 (repitchSession.svelte.ts) */
  const session = new RepitchSession({
    track: () => active,
    drawn: () => drawn,
    cursor: () => cursor,
    // 오선보가 그 음을 적는 조표 (마디 시작의 조표)
    fifthsAt: (note) => writtenKeyAt(note.start),
    put: (id, notes, label) => (onnotes ? onnotes(id, notes, label) : false),
    preview: (pitch) => {
      onpreview?.(pitch, true);
      setTimeout(() => onpreview?.(pitch, false), 250);
    },
    select: (ids) => (selected = new Set(ids)),
    reveal: (note) => revealAt(toFloat(note.start)),
    filled: (ids) => onrepitched?.(ids),
  });
  const repitch = $derived(session.state);
  /**
   * 앱이 실행 취소·다시 실행한 뒤 부른다 (단추·단축키 모두). 음 넣기 걸음이면 커서를, 높이 다시 넣기면 바꿀 음을 맞춘다
   */
  export function historyStepped(kind: "undo" | "redo", label: string | undefined, before: Song, after: Song): void {
    if (entry && activeTrackId && (label === INPUT_LABEL || label === EXTEND_LABEL)) {
      // 음 넣기 걸음: 커서를 그 걸음 앞(실행 취소)·뒤(다시 실행)로. 방금 넣은 음 표시는 그 앞 음으로
      const was = before.tracks.find((tr) => tr.id === activeTrackId)?.notes ?? [];
      const now = after.tracks.find((tr) => tr.id === activeTrackId)?.notes ?? [];
      const at = inputStepCursor(kind, was, now);
      if (at !== undefined) {
        oncursor?.(at);
        const last = now.filter((n) => cmp(add(n.start, n.dur), at) === 0).sort((a, b) => b.pitch - a.pitch)[0];
        entry = { last: last?.id, note: "" };
        revealAt(toFloat(at));
      }
      return;
    }
    session.stepped(kind, label, before, after);
  }

  /** 음 이름과 줄로 넣는 음이 따르는 조표: 오선보가 그 마디에 적는 것. 드럼처럼 조표를 따르지 않는 트랙이면 undefined */
  const keyed = $derived(!active || followsKey(song, active));
  const writtenKeyAt = (at: Rat) => (keyed ? (bars[barIndexAt(bars, toFloat(at))]?.fifths ?? 0) : undefined);
  const activePercussion = $derived(!!active && staffKindOf(trackInstrument(song, active).canonical) === "percussion");
  export function repitching(): boolean {
    return !!repitch;
  }
  /** 이 음부터 켠다 (두드려 넣기의 높이 채우기) */
  export function repitchFrom(id: string): void {
    if (repitch) session.stop();
    selected = new Set([id]);
    toggleRepitch();
  }
  /** 켜기·끄기 (도구 줄 단추, 단축키). 켤 수 없으면 까닭을 알린다 */
  export function toggleRepitch(): void {
    if (repitch) {
      session.stop();
      return;
    }
    if (!editing || !active) return;
    if (playhead !== undefined) return onnotice?.(t("ui.staffRepitchPlaying"));
    if (activePercussion) return onnotice?.(t("ui.staffRepitchPercussion"));
    entry = undefined;
    // 고른 음이 있으면 그 첫 음, 없으면 커서 자리 또는 그 뒤의 첫 음
    const first = session.start(selectedNotes.find((n) => drawn.has(n.id)));
    if (first) {
      selected = new Set();
      revealAt(toFloat(first.start));
    }
  }
  // 재생을 시작하면 끈다 (재생선과 표시가 섞이지 않게)
  $effect(() => {
    if (playhead !== undefined && untrack(() => repitch)) session.stop();
    if (playhead !== undefined && untrack(() => entry)) entry = undefined;
  });
  // 트랙을 바꾸거나(새 트랙의 커서 자리 뒤 첫 음) 실행 취소 등으로 바꿀 음이 없어지면 다시 잡는다
  $effect(() => {
    void active?.notes;
    void activeTrackId;
    untrack(() => {
      if (!repitch || !active) return;
      // 타악기 트랙으로 옮기면 (음을 눌러 옮겨도) 끈다
      if (activePercussion) {
        session.stop();
        onnotice?.(t("ui.staffRepitchPercussion"));
        return;
      }
      session.follow();
    });
  });
  /** 바꿀 음 덩어리 (표시용) */
  const targetIds = $derived(session.targets(active?.notes));

  /** MIDI 건반 (앱이 함께 누른 건반을 화음 하나로 모아 넘긴다) */
  export function repitchMidi(pitches: readonly number[]): void {
    session.midi(pitches);
  }

  const TEXT_TARGET = ".cm-editor, input, select, textarea, [contenteditable]";
  /** 켜져 있는 동안의 글쇠 (창이 열려 있거나 글 칸에 초점이 있으면 가로채지 않는다) */
  function onrepitchkey(event: KeyboardEvent) {
    if (!repitch || !active) return;
    const el = event.target as HTMLElement | null;
    if (el?.closest?.(TEXT_TARGET) || document.querySelector("dialog[open]")) return;
    if (event.defaultPrevented) return;
    // 높이만 다시 넣기 범위 키 (keymap.ts VIEW_KEYS). A-G는 고정 키
    const command = scopeCommandOf(event, "staffRe");
    if (command === "staffRe.exit") {
      session.stop();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // 한글 입력 상태에서도 같게: 글자가 아니라 글쇠 자리로 읽는다
    const letter = /^Key([A-G])$/.exec(event.code)?.[1];
    if (letter && !event.shiftKey) {
      event.preventDefault();
      session.letter(letter);
      return;
    }
    if (command === "staffRe.prev" || command === "staffRe.next") {
      event.preventDefault();
      session.move(command === "staffRe.next" ? 1 : -1);
      return;
    }
    // ↑↓(반음)는 고른 음(방금 바꾼 음)에. Shift+↑↓(옥타브)는 앱 명령이 고른 음에 한다
    if (command === "staffRe.sharpen" || command === "staffRe.flatten") {
      event.preventDefault();
      nudgeSelected(command === "staffRe.sharpen" ? 1 : -1, true);
    }
  }

  // ── 음 넣기 (3-나). 편집 커서가 넣을 자리, 음 이름·건반마다 지금 길이의 음을 덮어써 넣고 커서를 넘긴다. 셈은 staffInput.ts ──
  /** 켜져 있으면 방금 넣은 음(고른 음과 따로 표시)과 알림 */
  let entry = $state.raw<{ last: string | undefined; note: string; stacked?: { trackId: string; id: string } } | undefined>(undefined);
  export function entering(): boolean {
    return !!entry;
  }
  /** 켜기·끄기 (도구 줄 단추, 단축키). 켤 수 없으면 까닭을 알린다 */
  export function toggleEntry(): void {
    if (entry) {
      entry = undefined;
      return;
    }
    if (!editing || !active) return;
    if (playhead !== undefined) return onnotice?.(t("ui.staffInputPlaying"));
    session.stop();
    selected = new Set();
    // 넣을 자리 = 편집 커서, 없으면 고른 트랙의 마지막 음 뒤
    if (cursorAt === undefined) oncursor?.(active.notes.reduce((m, n) => (cmp(add(n.start, n.dur), m) > 0 ? add(n.start, n.dur) : m), rat(0)));
    entry = { last: undefined, note: "" };
    if (onlyPitchSplit()) onnotice?.(t("ui.staffInputPitchSplit"));
  }
  /** 고른 트랙이 든 큰보표 위 단 (큰보표가 아니면 undefined) */
  function grandRow(): StaffRow | undefined {
    if (!active) return undefined;
    return rows.find((r) => r.braceDown && r.legend?.some((l) => l.trackId === active!.id));
  }
  /** 큰보표가 가온 도 나눔으로 돌아간 곡인지 (음은 고른 트랙에 들어가 높이에 따라 위·아래 단에 그려진다) */
  function onlyPitchSplit(): boolean {
    // 트랙이 하나인 큰보표는 늘 가온 도로 나누므로 알리지 않는다 (트랙마다 단을 정하는 것은 트랙이 둘 이상일 때)
    const row = grandRow();
    return row?.split === "pitch" && (row.legend?.length ?? 0) > 1;
  }
  /** 다른 보기로 가면(부품이 사라지면) 저절로 꺼진다. 트랙을 바꾸면 방금 넣은 음 표시만 푼다 */
  let entryTrack: string | undefined;
  $effect(() => {
    const id = activeTrackId;
    untrack(() => {
      if (id !== entryTrack && entry) entry = { last: undefined, note: "" };
      entryTrack = id;
    });
  });
  /** 방금 넣은 음 (곡에 없으면 undefined) */
  const lastNote = $derived(entry?.last && active ? active.notes.find((n) => n.id === entry!.last) : undefined);
  /** 빈 트랙의 처음 기준: 그 단의 가운데 줄 (큰보표에서 악보의 첫 트랙이 아니면 낮은음자리) */
  function centerPitch(): number {
    if (!active) return 71;
    const grand = grandRow();
    const row = grand ? undefined : rows.find((r) => r.trackId === active!.id || (r.shift !== undefined && r.legend?.some((l) => l.trackId === active!.id)));
    const own = row?.clef;
    const clef = grand ? (isLowerTrack(active.id) ? "bass" : "treble") : own === undefined || own === "percussion" ? "treble" : own;
    return staffCenterPitch(clef, row?.shift ?? writtenShift?.(active.id) ?? 0);
  }
  /** 큰보표에서 음이 없는 트랙의 단: 같은 악보에서 첫 트랙이 아니면 아래로 본다 (음이 없어 단을 정할 근거가 없다) */
  function isLowerTrack(id: string): boolean {
    const tr = song.tracks.find((x) => x.id === id);
    if (!tr) return false;
    return song.tracks.find((x) => x.playerId === tr.playerId)?.id !== id;
  }
  /** 넣을 자리 (분수). 없으면 고른 트랙 끝 */
  function inputAt(): Rat {
    if (cursorAt !== undefined) return cursorAt;
    return (active?.notes ?? []).reduce((m, n) => (cmp(add(n.start, n.dur), m) > 0 ? add(n.start, n.dur) : m), rat(0));
  }
  /** 짧게 들려 준다 */
  function previewPitch(pitch: number) {
    if (!onpreview) return;
    onpreview(pitch, true);
    setTimeout(() => onpreview(pitch, false), 250);
  }
  /** 음 하나 넣기 (덮어쓰기). 거절되면(잠긴 트랙 등) 커서는 제자리. at이 없으면 편집 커서 자리에 */
  function putNote(pitch: number, at: Rat = inputAt()) {
    if (!entry || !active || !onnotes || !inputDur) return;
    const done = inputNote(active.notes, at, inputDur, pitch, freshIds("i")(), songJoins(song), ottavaForInput(song, rows, active.id, pitch, at, writtenShift?.(active.id)));
    if (onnotes(active.id, done.notes, INPUT_LABEL) === false) return;
    noteTrim(true, done.loss);
    previewPitch(pitch);
    const end = add(at, inputDur);
    entry = { last: done.note.id, note: drawnAfter(done.note.id) };
    oncursor?.(end);
    revealAt(toFloat(end));
  }
  /** 넣은 음이 너무 짧아 오선보에 안 그려지면 알림 글 (그리기는 곡이 바뀐 뒤라 다음 틀에 본다) */
  function drawnAfter(id: string): string {
    queueMicrotask(() => {
      if (entry?.last === id && !drawn.has(id)) entry = { ...entry, note: t("ui.staffInputHidden") };
    });
    return "";
  }
  /** 방금 넣은 음을 지금 길이만큼 늘리고 커서를 넘긴다 (+ 글쇠) */
  function extendLast() {
    if (!entry || !active || !onnotes || !inputDur || !lastNote) return;
    const done = extendNote(active.notes, lastNote.id, inputDur, songJoins(song));
    if (!done) return;
    if (onnotes(active.id, done.notes, EXTEND_LABEL) === false) return;
    noteTrim(true, done.loss);
    const end = add(done.note.start, done.note.dur);
    oncursor?.(end);
    revealAt(toFloat(end));
  }
  /** 방금 넣은 음 높이 옮기기 (↑↓ 반음, Shift+↑↓ 옥타브). 임시표는 이것으로 넣는다 */
  function shiftLast(semitones: number) {
    if (entry?.stacked && onnotes) {
      // 화음을 쌓은 뒤: 마지막에 더한 한 음만 (그 음의 트랙에서)
      const { trackId, id } = entry.stacked;
      const track = song.tracks.find((tr) => tr.id === trackId);
      const n = track?.notes.find((x) => x.id === id);
      if (!track || !n || n.pitch + semitones < 0 || n.pitch + semitones > 127) return;
      const done = editPickedNotes(track.notes, [n], (x) => ({ ...x, pitch: x.pitch + semitones }), songJoins(song));
      if (done === undefined || done === "same") return;
      if (onnotes(trackId, done.notes, "음 옮기기") === false) return;
      previewPitch(n.pitch + semitones);
      return;
    }
    if (!entry || !active || !onnotes || !lastNote) return;
    const pitch = lastNote.pitch + semitones;
    if (pitch < 0 || pitch > 127) return;
    const done = editPickedNotes(active.notes, [lastNote], (n) => ({ ...n, pitch }), songJoins(song));
    if (done === undefined || done === "same") return;
    if (onnotes(active.id, done.notes, "음 옮기기") === false) return;
    previewPitch(pitch);
  }
  /** 그 자리가 보이게 넘긴다 (앱의 "그 자리 보기"가 부른다. 오선보는 편집 커서를 따라 저절로 넘기지 않는다) */
  export function revealPlace(at: Rat): void {
    const time = toFloat(at);
    // 아직 그리기 전이면(막 바꾼 보기) 그린 다음 그 자리를 보인다
    if (full && !ready) hold = { place: { start: time, span: 0 }, cursor: time, from: cursor };
    else revealAt(time);
  }
  /** MIDI 건반으로 넣은 뒤 (앱이 부른다): 그 자리에서 시작하는 고른 트랙 음을 방금 넣은 음으로 */
  export function markPlaced(at: Rat): void {
    if (!entry || !active) return;
    const placed = active.notes.filter((n) => cmp(n.start, at) === 0).sort((a, b) => b.pitch - a.pitch)[0];
    entry = { last: placed?.id, note: "" };
    // A-G 넣기처럼 넣은 끝(새 커서)이 보이게 넘긴다 (아래 줄로 넘어가도 화면 밖에서 이어 넣지 않게)
    revealAt(toFloat(placed ? add(placed.start, placed.dur) : at));
  }
  /**
   * 음 넣기 글쇠 (앱의 단축키보다 먼저 받는다). 받았으면 true. 창이 열려 있거나 글 칸에 초점이 있으면 받지 않는다.
   * 한글 입력 상태에서도 같게 글자가 아니라 글쇠 자리(code)로 읽는다
   */
  export function inputKey(event: KeyboardEvent): boolean {
    if (!entry || !active || event.isComposing) return false;
    const el = event.target as HTMLElement | null;
    if (el?.closest?.(TEXT_TARGET) || document.querySelector("dialog[open]")) return false;
    const done = () => {
      event.preventDefault();
      return true;
    };
    // 음 넣기 범위 키 (keymap.ts VIEW_KEYS). A-G·숫자는 고정 키와 스텝 입력 범위
    const command = scopeCommandOf(event, "staffIn");
    if (command === "staffIn.exit") {
      entry = undefined;
      return done();
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const letter = /^Key([A-G])$/.exec(event.code)?.[1];
    if (letter && event.shiftKey) {
      // 화음 쌓기: 방금 넣은 음과 같은 자리·길이로 한 음 더 (커서는 그대로). 옥타브는 마지막에 더한 음에 가장 가까운 쪽
      stackLetter(letter);
      return done();
    }
    if (letter && !event.shiftKey) {
      const at = inputAt();
      // 타악기 단: 높이가 소리를 바꾸지 않으므로 앞 음 높이 그대로
      const near = lastNote?.pitch ?? inputReference(active.notes, at, centerPitch());
      const pitch = activePercussion ? near : inputPitch(letter, near, writtenKeyAt(at));
      if (pitch !== undefined) putNote(pitch);
      return done();
    }
    // 스텝 입력 범위(1-8 새 음 길이, 0 쉼표: MIDI 스텝 입력과 같은 표. 쉼표는 커서만 넘긴다)
    const step = scopeCommandOf(event, "step");
    if (step) {
      if (onstepkey?.(step)) {
        if (step === "step.rest") entry = { last: undefined, note: "" };
        return done();
      }
      return false;
    }
    if (command === "staffIn.extend") {
      extendLast();
      return done();
    }
    if (command === "staffIn.cursorPrev" || command === "staffIn.cursorNext") {
      entryMove(command === "staffIn.cursorNext" ? 1 : -1);
      return done();
    }
    if (command === "staffIn.lastUp" || command === "staffIn.lastDown" || command === "staffIn.lastOctaveUp" || command === "staffIn.lastOctaveDown") {
      shiftLast((command === "staffIn.lastUp" || command === "staffIn.lastOctaveUp" ? 1 : -1) * (command.includes("Octave") ? 12 : 1));
      return done();
    }
    if (command === "staffIn.undo") {
      onundo?.();
      return done();
    }
    return false;
  }
  /** 마지막에 쌓은 음 (곡에 없으면 undefined) */
  const stackedNote = $derived.by(() => {
    const st = entry?.stacked;
    return st ? song.tracks.find((tr) => tr.id === st.trackId)?.notes.find((n) => n.id === st.id) : undefined;
  });
  /** Shift+A-G: 방금 넣은 음에 화음 한 음을 더한다. 방금 넣은 음이 없으면 알린다 */
  function stackLetter(letter: string) {
    if (!entry || !active || !onstack) return;
    if (!lastNote) return onnotice?.(t("ui.staffStackNoBase"));
    const near = stackedNote?.pitch ?? lastNote.pitch;
    const pitch = activePercussion ? near : inputPitch(letter, near, writtenKeyAt(lastNote.start));
    if (pitch === undefined) return;
    stackPitch(pitch);
  }
  /** 방금 넣은 음에 높이 pitch인 화음 한 음을 더한다 (Shift+A-G, 입력판 화음) */
  function stackPitch(pitch: number) {
    if (!entry || !active || !onstack || !lastNote) return;
    const placed = onstack(active.id, lastNote, pitch);
    if (!placed) return;
    previewPitch(pitch);
    entry = { ...entry, stacked: placed };
    // 더한 음이 오선보에 안 그리는 트랙(보기에서 끔)에 들어갔으면 트랙 이름을 알린다
    if (!trackIds.includes(placed.trackId)) {
      const name = song.tracks.find((tr) => tr.id === placed.trackId)?.name ?? "";
      onnotice?.(t("ui.staffStackHidden", { track: name }));
    }
  }
  /** 음 넣기: 넣지 않고 커서만 앞·뒤 경계로 (←→, 입력판) */
  function entryMove(dir: 1 | -1) {
    if (!entry || !active) return;
    const next = stepBoundary(active.notes, inputAt(), dir, division);
    if (!next) return;
    oncursor?.(next);
    revealAt(toFloat(next));
    entry = { last: undefined, note: "" };
  }

  // ── 화면 입력판 (4단계, StaffPad.svelte). 단추는 글쇠와 같은 함수, 건반은 MIDI 건반 한 음과 같은 길 ──
  const PAD_KEY = "mmlce.staffPad";
  /** 입력판을 띄울지: 터치·펜 기기는 처음 값 켬, 마우스는 끔 (기기에 저장) */
  let padPref = $state(loadStored(PAD_KEY, (raw) => (raw === "1" ? true : raw === "0" ? false : coarsePointer)));
  /** 입력판 켜기·끄기. 선택 도구면 음 넣기로 바꾸고 연다 (음 넣기를 켤 수 없으면 toggleEntry가 까닭을 알린다) */
  export function togglePad(): void {
    if (!entry && !repitch) {
      toggleEntry();
      if (!entry) return;
      padPref = false;
    }
    padPref = !padPref;
    saveStored(PAD_KEY, padPref ? "1" : "0");
  }
  const padShown = $derived(editing && padPref && (!!entry || !!repitch) && !!noteLengths && !!noteLength);
  $effect(() => {
    ontools?.({ editing, entry: !!entry, repitch: !!repitch, add: addMode, pad: padPref && (!!entry || !!repitch), tap: tapMode });
  });
  /** 입력판 건반을 맞출 높이 */
  const padAround = $derived.by(() => {
    if (!active) return 60;
    if (repitch?.target) return active.notes.find((n) => n.id === repitch!.target)?.pitch ?? 60;
    return lastNote?.pitch ?? inputReference(active.notes, cursorAt ?? rat(0), centerPitch());
  });
  function padShift(semitones: number) {
    if (entry) return shiftLast(semitones);
    if (!repitch) return;
    if (Math.abs(semitones) === 1) return nudgeSelected(semitones > 0 ? 1 : -1, true);
    if (selectedNotes.some((n) => n.pitch + semitones < 0 || n.pitch + semitones > 127)) return;
    editSelected((n) => ({ ...n, pitch: n.pitch + semitones }), semitones > 0 ? "옥타브 올리기" : "옥타브 내리기");
  }
  /** 입력판 화음 토글: 켜 두면 건반이 Shift+A-G처럼 방금 넣은 음에 쌓는다 (방금 넣은 음이 없으면 그 음을 넣는다) */
  let padChord = $state(false);
  function padKey(pitch: number) {
    if (repitch) return void session.put(pitch);
    if (!entry) return;
    if (padChord && lastNote) return stackPitch(pitch);
    onpadkey?.(pitch);
  }
  function padRest() {
    if (!entry) return;
    onstepkey?.("step.rest");
    entry = { last: undefined, note: "" };
  }

  /** 방금 넣은 음 상자 */
  const lastIds = $derived(new Set([...(lastNote ? [lastNote.id] : []), ...(stackedNote ? [stackedNote.id] : [])]));

  const ZOOM_KEY = "mmlce.staffZoom";
  /** 트랙 색 (기기에 저장, 처음 값 켬) */
  const COLOR_KEY = "mmlce.staffTrackColors";
  let trackColors = $state(loadStored(COLOR_KEY, (raw) => raw !== "0"));
  function toggleTrackColors() {
    trackColors = !trackColors;
    saveStored(COLOR_KEY, trackColors ? "1" : "0");
  }
  /** 템포 보기 (기기에 저장, 처음 값 간략히): 자주 바뀌는 구간을 묶어 적거나(brief) 다 적는다(all) */
  const TEMPO_KEY = "mmlce.staffTempo";
  let tempoMode = $state<StaffTempoMode>(loadStored(TEMPO_KEY, parseStaffTempoMode));
  function setTempoMode(mode: StaffTempoMode) {
    tempoMode = mode;
    saveStored(TEMPO_KEY, mode);
  }
  const HEIGHT_KEY = "mmlce.staffHeight";
  const names = $derived(buttonNamesOn());
  let zoom = $state(loadStored(ZOOM_KEY, (raw) => {
    const z = Number(raw);
    return raw !== null && Number.isFinite(z) ? Math.min(STAFF_ZOOM.max, Math.max(STAFF_ZOOM.min, z)) : 1;
  }));
  let height = $state(loadStored(HEIGHT_KEY, (raw) => {
    const h = Number(raw);
    return raw !== null && Number.isFinite(h) && h >= 120 ? h : 260;
  }));
  function setZoom(z: number) {
    zoom = Math.min(STAFF_ZOOM.max, Math.max(STAFF_ZOOM.min, Math.round(z * 100) / 100));
    saveStored(ZOOM_KEY, String(zoom));
  }

  let vf = $state.raw<VexFlowModule | undefined>(undefined);
  let failed = $state(false);
  $effect(() => {
    loadVexFlow().then(
      (m) => (vf = m),
      () => (failed = true),
    );
  });

  let lastBars: StaffBar[] = [];
  /** 마디가 그대로면 앞 목록을 그대로 쓴다: 고치지 않은 트랙을 다시 세지 않게 (staffRows) */
  const bars = $derived.by(() => {
    const now = staffBars(song);
    return sameStaffBars(lastBars, now) ? lastBars : (lastBars = now);
  });
  // 페달 넣기(실험실) 표시: 실험실을 끄면 그리지 않는다 (곡의 기록은 그대로)
  const pedals = $derived(labs.on ? pedalMarks(song) : []);
  /**
   * 기호로 묶어 보기 (실험실): 만든 음을 스타카토 점·작은 음표·tr·물결선으로. 음 넣기와 높이만 다시 넣기 동안은 실제 음을 그린다
   * (넣을 자리와 바꿀 음이 실제 음 하나하나라서)
   */
  const symbols = $derived(noteSymbolsOn() && !entry && !repitch ? symbolsOf(song) : undefined);
  /** 음 넣기와 높이만 다시 넣기 동안에는 보기 정리를 잠시 끈다 (방금 넣은 음의 길이가 다르게 보이지 않게) */
  const typing = $derived(!!entry || !!repitch);
  const style = $derived({ ...staffStyle({ oneStaff: partView, sounding: partView }), tidy: typing ? undefined : tidyRule() });
  const rows: StaffRow[] = $derived(staffRows(symbols?.song ?? song, trackIds, bars, colors, volume, soundingOctave, pedals, symbols, parts, drumRow(), style));
  const views = $derived(rows.flatMap((r) => r.voices));
  /** 그린 음 id (너무 짧아 안 그린 음은 누를 수도 화살표로 갈 수도 없다) */
  const drawn = $derived(drawnNoteIds(views));
  /** 고른 음 가운데 안 그린 음 수 ("모두 고르기"에는 든다) */
  const hiddenPicked = $derived(selectedNotes.filter((n) => !drawn.has(shownId(n.id))).length);
  /** 기호로 묶인 음이면 그 기호를 그린 음 id */
  function shownId(id: string): string {
    return symbols?.ownerOf.get(id) ?? id;
  }
  /** 고를 음: 기호 하나를 고르면 그 기호로 묶인 실제 음을 모두 */
  function grouped(ids: Iterable<string>): Set<string> {
    return symbols ? withMembers(symbols, ids) : new Set(ids);
  }
  /** 음이 보이는 시작 자리 (기호로 묶었으면 묶은 모습의 시작) */
  function shownStart(trackId: string, note: Note): Rat {
    const id = shownId(note.id);
    return symbols?.song.tracks.find((tr) => tr.id === trackId)?.notes.find((n) => n.id === id)?.start ?? note.start;
  }
  /** 음 id → 트랙 id (누른 음의 트랙, 음마다 트랙 색) */
  const trackOf = $derived(staffTrackOf(song, trackIds));
  /** 템포 묶음과 템포 글자 (곡 전체에서 한 번 센다. 조각은 이 결과만 읽는다) */
  const tempoRuns = $derived(staffTempoRuns(bars));
  const tempoLabels = $derived(tempoTexts(bars, tempoRuns, tempoMode));
  const tempoOptions = $derived({ mode: tempoMode, runs: tempoRuns, texts: tempoLabels });
  /** 단마다 높이 (곡 전체의 음역으로 한 번) */
  /** 접혀 나는 음: 머리 옆에 화살표 */
  const folds = $derived(foldedNotes(songProfile(song), song, song.tracks.filter((tr) => trackIds.includes(tr.id)), canonicalOf));
  const geom = $derived(staffGeom(rows, trackColors, !!chords, folds));
  /** 화음 이름과 든 마디 순서 */
  const staffChords = $derived(chords?.labels.filter((label) => bars.length > 0 && label.at < toFloat(bars[bars.length - 1]!.end)).map((label) => ({ label, bar: barIndexAt(bars, label.at) })));
  const widths = $derived(
    barWidths(
      bars,
      rows.map((r) => r.voices),
      zoom,
      tempoReserve(bars, tempoLabels),
    ),
  );
  const offsets = $derived(barOffsets(widths));
  const total = $derived(offsets[offsets.length - 1] ?? 0);
  const hidden = $derived(views.reduce((s, v) => s + v.hidden, 0));
  /** 보기 정리로 실제와 다른 길이로 그린 음 */
  const tidied = $derived(rows.reduce((s, r) => ({ gaps: s.gaps + (r.tidied?.gaps ?? 0), overlaps: s.overlaps + (r.tidied?.overlaps ?? 0) }), { gaps: 0, overlaps: 0 }));
  const tidyMenu = $derived<MenuItem[]>([
    { label: t("ui.tidyGap"), title: t("ui.tidyGapHelp"), checked: tidyPrefs.gap, run: () => setTidy({ gap: !tidyPrefs.gap }) },
    ...TIDY_LIMITS.map((n) => ({ label: t(n === 16 ? "ui.tidyLimit16" : "ui.tidyLimit8"), checked: tidyPrefs.limit === n, disabled: !tidyPrefs.gap, run: () => setTidy({ limit: n }) })),
    { separator: true },
    { label: t("ui.tidyOverlap"), title: t("ui.tidyOverlapHelp"), checked: tidyPrefs.overlap, run: () => setTidy({ overlap: !tidyPrefs.overlap }) },
  ]);
  /** 옥타브 표시를 달 수 없는 음 (함께 울리는 음과 표시가 다르다) */
  const ottavaMissed = $derived(rows.reduce((s, r) => s + (r.ottavaMissed ?? 0), 0));
  const approx = $derived(views.some((v) => v.measures.some((m) => m.items.some((i) => i.approx))));

  let scroller: HTMLDivElement;
  let content: HTMLDivElement = $state(undefined as unknown as HTMLDivElement);
  // 배치(한 줄·줄바꿈)마다 다른 칸에 묶이므로 $state로 둔다 (그리기는 untrack 안에서 읽어 이것으로 다시 그리지는 않는다)
  let paint: HTMLDivElement = $state(undefined as unknown as HTMLDivElement);
  let gutter: HTMLDivElement = $state(undefined as unknown as HTMLDivElement);
  let scrollLeft = $state(0);
  let scrollTop = $state(0);
  let viewWidth = $state(600);
  let viewHeight = $state(400);
  $effect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      viewWidth = entry.contentRect.width;
      viewHeight = entry.contentRect.height;
      measured = true;
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  });
  let frame = 0;
  function onscroll() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      // 다른 보기로 바꾼 직후면 이미 치워졌다
      if (!scroller) return;
      scrollLeft = scroller.scrollLeft;
      scrollTop = scroller.scrollTop;
      // 넘기면 이어 온 자리를 놓는다 (우리가 맞춘 스크롤은 heldTop과 같다)
      if (hold && ready && Math.abs(scrollTop - heldTop) > 1) hold = undefined;
    });
  }

  /** 줄바꿈 배치(full)의 줄 사이 여백과 오른쪽 여백 */
  const SYSTEM_GAP = 12;
  const RIGHT_PAD = 12;
  /** 줄 하나의 높이: 템포 자리 + 단들 + 줄 사이 */
  const systemHeight = $derived(geom.height + SYSTEM_GAP);
  /**
   * 줄바꿈 배치 (full일 때만). 칸 폭은 10px 단위로 내려 잡아, 스크롤 막대가 생기고 없어지는 작은 폭 변화로 다시 그리지 않게 한다
   */
  const lineWidth = $derived(Math.max(160, Math.floor((viewWidth - STAFF_GUTTER - RIGHT_PAD) / 10) * 10));
  /** 줄 첫 마디가 되면 더 드는 자리: 조표 + 이어지는 템포 묶음 "(rubato)" */
  const lead = $derived.by(() => {
    const key = keyLead(bars);
    const tempo = tempoLead(tempoRuns, tempoMode);
    return (i: number) => key(i) + tempo(i);
  });
  const wrapped = $derived(full ? wrapBars(widths, lineWidth, lead) : undefined);
  /** 마디마다 그릴 자리 (한 줄이면 이어 붙인 자리, 줄바꿈이면 줄 안 자리) */
  const place: BarPlace = $derived(wrapped ?? linePlace(widths));

  const range = $derived(visibleBars(offsets, scrollLeft, Math.max(0, viewWidth - STAFF_GUTTER), 0));
  /** 줄바꿈 배치에서 보이는 줄 [첫, 끝] */
  const systemRange = $derived.by((): readonly [number, number] | undefined => {
    const n = wrapped?.systems.length ?? 0;
    if (n === 0) return undefined;
    const first = Math.min(n - 1, Math.max(0, Math.floor(scrollTop / systemHeight)));
    const last = Math.min(n - 1, Math.max(first, Math.floor((scrollTop + viewHeight) / systemHeight)));
    return [first, last];
  });
  // ── 보던 자리 이어 보기 (줄바꿈 배치). 넘기거나 커서를 옮기기 전에는 받은 자리를 그대로 두어, 보기를 오가기만 해도 자리가 조금씩 밀리지 않게 한다 ──
  const carried = untrack(() => ({ work }));
  let measured = $state(false);
  const ready = $derived(measured && !!vf && rows.length > 0);
  /** 아직 넘기지 않은, 이어 온 자리나 그리기 전에 받은 이동. from = 그때의 편집 커서 (커서가 여기서 더 옮겨지면 놓는다) */
  let hold = $state.raw<{ place: ViewPlace; cursor: number | undefined; from: number | undefined } | undefined>(
    untrack(() => (full && memory?.place ? { place: memory.place, cursor: playhead ?? cursor, from: cursor } : undefined)),
  );
  let heldTop = 0;
  const systemTimes = $derived(wrapped?.systems.map((s) => ({ start: toFloat(bars[s.first]!.start), end: toFloat(bars[s.last]!.end) })));
  // 폭·글꼴이 정해지며 줄이 다시 나뉘면 다시 맞춘다
  $effect(() => {
    if (!hold || !ready || !systemTimes) return;
    const row = carryStaffSystem(hold.place, systemTimes, Math.floor(viewHeight / systemHeight), hold.cursor);
    scroller.scrollTop = row * systemHeight;
    heldTop = scroller.scrollTop;
  });
  $effect(() => {
    const now = cursor;
    untrack(() => {
      if (hold && now !== hold.from) hold = undefined;
    });
  });
  $effect(() => {
    if (hold || !systemTimes) return;
    const place = staffPlace(systemTimes, scrollTop, viewHeight, systemHeight);
    if (place) untrack(() => onmemory?.(place, carried.work));
  });
  $effect(() => {
    // 이어 온 자리로 스크롤이 닿기 전의 곡 처음은 알리지 않는다
    if (!ready || !systemTimes || (hold && Math.abs(scrollTop - heldTop) > 1)) return;
    const place = staffPlace(systemTimes, scrollTop, viewHeight, systemHeight);
    if (place) untrack(() => onshown?.(place, carried.work));
  });
  /** 그 시간이 든 줄을 맨 위로 (곡 전체 미니맵). 편집 커서와 고른 음은 그대로 */
  export function showTime(time: number) {
    if (!systemTimes) return;
    hold = undefined;
    scroller.scrollTop = systemAt(systemTimes, time) * systemHeight;
  }
  /** 세로로 px만큼 굴린다 (미니맵 위 휠) */
  export function scrollBy(px: number) {
    scroller.scrollTop += px;
  }

  /** 범위가 바뀔 때만 그리게 글로 (범위 배열은 스크롤마다 새로 만들어진다) */
  const rangeKey = $derived.by(() => {
    if (wrapped && !systemRange) return "";
    // 처음과 끝 줄에서 보이는 단까지 (줄이 화면보다 높으면 같은 줄 안에서 넘겨도 보이는 단이 바뀐다)
    const seenRows = (k: number) => rowsWithin(geom, ...rowWindow(k)).join();
    if (systemRange) return `s${systemRange[0]}-${systemRange[1]}:${seenRows(systemRange[0])}:${seenRows(systemRange[1])}`;
    return range ? `${range[0]}-${range[1]}:${seenRows(0)}` : "";
  });
  /** 조각 k 안에서 보이는 세로 범위 (위아래로 room만큼 더). 아직 안 보이는 조각은 처음 보일 자리: 뒤 줄은 위쪽, 앞 줄은 아래쪽 */
  function rowWindow(k: number, room = 0): [number, number] {
    if (!wrapped) return [scrollTop - room, scrollTop + viewHeight + room];
    const top = k * systemHeight;
    const at = scrollTop + viewHeight <= top ? top : scrollTop >= top + systemHeight ? top + systemHeight - viewHeight : scrollTop;
    return [at - top - room, at - top + viewHeight + room];
  }

  /**
   * 따로 그린 조각 (SVG 하나씩). 한 줄 배치는 마디 CHUNK개씩, 줄바꿈 배치는 줄 하나씩 (키 = 조각·줄 번호).
   * 스크롤하면 새로 보이는 조각만 그리고, 멀어진 조각은 버린다. 곡·트랙·배율·폭·테마가 바뀌면 그림이 달라지는 조각만 다시 그린다 (key).
   * 화면 밖 조각은 짧게 나눠 미리 그려, 재생이 다음 줄로 넘어가는 순간에 그리지 않게 한다 (jobs).
   * 조각 안에서도 세로로 보이는 단만 그리고, 위아래로 한 화면만큼은 틈날 때 채운다 (fill). 더 먼 단은 넘겨서 보일 때 그린다
   */
  const CHUNK = 4;
  const chunks = new Map<number, { el: HTMLDivElement; drawn: StaffDrawn; key: string }>();
  /** 그리고 있는 조각 (끝나면 chunks로 간다) */
  const jobs = new Map<number, { el: HTMLDivElement; job: SlicedJob<StaffDrawn> }>();
  /** 그려 둔 조각에 빠진 단을 채우는 일. 단 하나를 그리다 말면 반만 보이므로 멈추기만 하고 버리지 않는다 */
  let fill: SlicedJob<void> | undefined;
  let anchors = $state.raw<ReadonlyMap<number, TimeAnchors>>(new Map());

  function ink() {
    const css = getComputedStyle(scroller);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const num = (name: string) => {
      const x = Number.parseFloat(css.getPropertyValue(name));
      return Number.isFinite(x) && x >= 0 && x <= 1 ? x : 0;
    };
    return {
      text: v("--staff-ink", v("--text", "#1f2430")),
      muted: v("--muted", "#6b7280"),
      approx: v("--ev-marker", "#a47c12"),
      line: v("--staff-line", v("--muted", "#6b7280")),
      bg: v("--panel", "#ffffff"),
      danger: v("--danger", "#c0392b"),
      // 다른 트랙 진하기 (app.css, data-other-staff): 바탕 쪽으로 섞는 양과 회색으로 그릴지
      otherDim: num("--staff-other-dim"),
      otherGrey: num("--staff-other-grey") >= 0.5,
    };
  }

  /**
   * 다른 트랙 흐리게 (설계_고른트랙_시인성 4장): 고른 트랙이 보이는 단에 있고 트랙이 둘 이상일 때만.
   * 고른 트랙이 아닌 트랙의 색(트랙 색 또는 먹색)을 바탕 쪽으로 섞는다. "윤곽만"은 트랙 색 대신 회색에서 섞는다
   */
  function fadeOf(colorsInk: ReturnType<typeof ink>): ((trackId: string, color: string) => string) | undefined {
    const active = activeTrackId;
    if (active === undefined || !trackIds.includes(active) || trackIds.length < 2) return undefined;
    if (colorsInk.otherDim <= 0 && !colorsInk.otherGrey) return undefined;
    return (trackId, color) => (trackId === active ? color : dimColor(colorsInk.otherGrey ? colorsInk.muted : color, colorsInk.bg, colorsInk.otherDim));
  }

  /**
   * 그리기 선택: 누른 음의 트랙, 트랙 색(켰을 때). 트랙 색은 바탕과 대비가 모자라면 글자색 쪽으로 진하게 한다 (트랙마다 한 번만 셈)
   */
  function drawOptions(colorsInk: ReturnType<typeof ink>, repeatKey = false) {
    const fade = fadeOf(colorsInk);
    const marks = mergeMarks;
    const alert = marks && marks.dropped.size > 0 ? (noteId: string) => (marks.dropped.has(noteId) ? colorsInk.danger : undefined) : undefined;
    const base = { repeatKey, trackOf, geom, tempo: tempoOptions, chords: staffChords, fade, alert, folds };
    if (!trackColors) return base;
    const fixed = new Map<string, string>();
    const trackColor = (trackId: string) => {
      let c = fixed.get(trackId);
      if (c === undefined) fixed.set(trackId, (c = readableColor(colors.get(trackId) ?? colorsInk.text, colorsInk.bg, colorsInk.text)));
      return c;
    };
    return {
      ...base,
      trackColor,
      noteColor: (noteId: string) => {
        const tr = trackOf.get(noteId);
        return tr === undefined ? undefined : trackColor(tr);
      },
    };
  }

  function dropJobs(keep: (k: number) => boolean = () => false) {
    for (const [k, j] of jobs) {
      if (keep(k)) continue;
      j.job.cancel();
      j.el.remove();
      jobs.delete(k);
    }
  }
  function clearChunks() {
    dropJobs();
    fill?.cancel();
    fill = undefined;
    for (const c of chunks.values()) c.el.remove();
    chunks.clear();
  }

  /** 그린 조각의 누를 자리 (내용 칸 자리로 옮긴 것. 고른 음 상자·끌어 고르기에 쓴다) */
  let placedHits = $state.raw<readonly PlacedHit[]>([]);
  /** 그린 템포 묶음 표시 (내용 칸 자리) */
  let placedRuns = $state.raw<readonly StaffRunHit[]>([]);
  /** 그린 화음 이름 (내용 칸 자리) */
  let placedChords = $state.raw<readonly StaffChordHit[]>([]);
  /** 화음 이름 줄 위의 포인터가 가리키는 이름 */
  function chordUnder(event: PointerEvent) {
    const [x, y] = contentXY(event);
    return placedChords.find((h) => x >= h.x0 - 2 && x <= h.x1 + 2 && y >= h.y0 && y <= h.y1)?.label;
  }
  /** 화음 이름 줄 자리 (줄바꿈 배치는 그린 줄마다) */
  const chordBands = $derived.by(() => {
    if (!chords || rows.length === 0) return [];
    if (!wrapped) return [{ top: 0, width: total }];
    if (!systemRange) return [];
    const out: { top: number; width: number }[] = [];
    for (let k = Math.max(0, systemRange[0] - 1); k <= Math.min(wrapped.systems.length - 1, systemRange[1] + 1); k++) out.push({ top: k * systemHeight, width: wrapped.lineWidth });
    return out;
  });
  /** 그린 조각의 음표 자리와 누를 자리를 모은다 */
  function collectAnchors() {
    const all = new Map<number, TimeAnchors>();
    const hits: PlacedHit[] = [];
    const runs: StaffRunHit[] = [];
    const names: StaffChordHit[] = [];
    for (const [k, c] of chunks) {
      for (const [i, a] of c.drawn.anchors) all.set(i, a);
      // 한 줄 배치: 그림 칸이 음자리표 칸 오른쪽. 줄바꿈 배치: 줄 몸통이 줄 위치 + 음자리표 칸 오른쪽
      const dy = wrapped ? k * systemHeight : 0;
      for (const h of c.drawn.hits) hits.push({ ...h, part: k, x0: h.x0 + STAFF_GUTTER, x1: h.x1 + STAFF_GUTTER, ...(h.headX === undefined ? {} : { headX: h.headX + STAFF_GUTTER }), ...(h.headY === undefined ? {} : { headY: h.headY + dy }), y0: h.y0 + dy, y1: h.y1 + dy });
      for (const h of c.drawn.runHits) runs.push({ ...h, x0: h.x0 + STAFF_GUTTER, x1: h.x1 + STAFF_GUTTER, y0: h.y0 + dy, y1: h.y1 + dy });
      for (const h of c.drawn.chordHits) names.push({ ...h, x0: h.x0 + STAFF_GUTTER, x1: h.x1 + STAFF_GUTTER, y0: h.y0 + dy, y1: h.y1 + dy });
    }
    anchors = all;
    placedChords = names;
    placedHits = hits;
    placedRuns = runs;
  }

  /** 조각의 마디 [첫, 끝] */
  function chunkBars(k: number): readonly [number, number] {
    const sys = wrapped?.systems[k];
    return sys ? [sys.first, sys.last] : [k * CHUNK, Math.min(bars.length - 1, k * CHUNK + CHUNK - 1)];
  }
  /** 조각마다 같은 그리기 값 (색과 고른 트랙). 그릴 때 한 번 읽어 모든 조각이 함께 쓴다 */
  function drawLook() {
    const colorsInk = ink();
    const opts = drawOptions(colorsInk, !!wrapped);
    const look = JSON.stringify([!!wrapped, systemHeight, colorsInk, trackColors, activeTrackId, trackIds.length, tempoMode, [...colors]]);
    const key = (k: number) => staffChunkKey({ bars, place, rows, geom, texts: tempoLabels, runs: tempoRuns, chords: staffChords, trackOf, folds, dropped: mergeMarks?.dropped, look }, chunkBars(k));
    return { colorsInk, opts, key };
  }
  /** 조각 하나를 놓고 그리기 시작한다. 줄바꿈 배치는 줄마다 맨 앞에 음자리표·이름 칸 */
  function* chunkSteps(m: VexFlowModule, el: HTMLDivElement, k: number, { colorsInk, opts }: ReturnType<typeof drawLook>): Generator<void, StaffDrawn> {
    // 차례가 와서 그리기 시작할 때 놓는다 (빈 줄이 먼저 보이지 않게)
    paint.append(el);
    const lazy = { ...opts, lazy: true };
    if (!wrapped) return yield* seenRowSteps(k, yield* drawStaffSteps(m, el, bars, place, rows, chunkBars(k), colorsInk, lazy));
    const head = document.createElement("div");
    head.className = "system-gutter";
    const body = document.createElement("div");
    body.className = "chunk";
    body.style.left = `${STAFF_GUTTER}px`;
    el.append(head, body);
    drawGutter(m, head, rows, STAFF_GUTTER, colorsInk, "trackColor" in opts ? opts.trackColor : undefined, geom, opts.fade);
    yield;
    return yield* seenRowSteps(k, yield* drawStaffSteps(m, body, bars, place, rows, chunkBars(k), colorsInk, lazy));
  }
  /** 자리를 잡은 조각에서 보이는 단을 그린다 (그리는 사이에 넘겼으면 새로 보이는 단까지) */
  function* seenRowSteps(k: number, drawn: StaffDrawn): Generator<void, StaffDrawn> {
    for (;;) {
      const row = missingRow(drawn, k);
      if (row === undefined) return drawn;
      yield* drawn.paintRow(row);
    }
  }
  function missingRow(drawn: StaffDrawn, k: number, room = 0): number | undefined {
    return drawn.rest.size === 0 ? undefined : rowsWithin(geom, ...rowWindow(k, room)).find((r) => drawn.rest.has(r));
  }
  /** 보이는 조각 [첫, 끝] */
  function seenChunks(): readonly [number, number] | undefined {
    return wrapped ? systemRange : range && [Math.floor(range[0] / CHUNK), Math.floor(range[1] / CHUNK)];
  }
  /** 그려 둔 조각에서 다음에 채울 단. 보이는 단(urgent)이 먼저이고, 화면 밖 단은 그릴 조각이 남아 있지 않을 때만 */
  function nextRow(): { drawn: StaffDrawn; row: number; urgent: boolean } | undefined {
    const seen = seenChunks();
    if (!seen) return undefined;
    for (const urgent of jobs.size > 0 ? [true] : [true, false]) {
      for (let k = seen[0]; k <= seen[1]; k++) {
        const drawn = chunks.get(k)?.drawn;
        const row = drawn && missingRow(drawn, k, urgent ? 0 : viewHeight);
        if (row !== undefined) return { drawn: drawn!, row, urgent };
      }
    }
    return undefined;
  }
  function* fillSteps(): Generator<void, void> {
    const urgent = nextRow()?.urgent;
    // 보이는 단을 다 채우면 한 번 끝내 누를 자리를 새로 모은다
    for (let next = nextRow(); next && next.urgent === urgent; next = nextRow()) yield* next.drawn.paintRow(next.row);
  }
  function fillJob(): SlicedJob<void> {
    return (fill ??= new SlicedJob(
      fillSteps(),
      () => {
        fill = undefined;
        collectAnchors();
        nextJob();
      },
      (e) => {
        fill = undefined;
        console.error(e);
        failed = true;
      },
    ));
  }
  function startChunk(m: VexFlowModule, k: number, look: ReturnType<typeof drawLook>) {
    const el = document.createElement("div");
    if (wrapped) {
      el.className = "system";
      el.style.top = `${k * systemHeight}px`;
    } else {
      el.className = "chunk";
      el.style.left = `${offsets[k * CHUNK]}px`;
    }
    const job = new SlicedJob(
      chunkSteps(m, el, k, look),
      (drawn) => {
        jobs.delete(k);
        chunks.set(k, { el, drawn, key: look.key(k) });
        collectAnchors();
        // 이어서 다음 조각
        nextJob();
      },
      (e) => {
        jobs.delete(k);
        console.error(e);
        failed = true;
      },
    );
    jobs.set(k, { el, job });
    return job;
  }
  /** 한 번에 하나씩: 보이는 조각, 보이는 단, 화면 밖 조각, 화면 밖 단 */
  function nextJob() {
    const [first] = jobs;
    const seen = seenChunks();
    const row = nextRow();
    if (first && !(row?.urgent && seen && (first[0] < seen[0] || first[0] > seen[1]))) first[1].job.later();
    else if (fill || row) fillJob().later();
  }

  /**
   * 보이는 조각을 그리고, 앞뒤 조각을 나눠서 미리 그린다. 먼 조각은 버린다.
   * now면 보이는 조각을 바로 다 그린다 (고친 뒤). 아니면(스크롤) 보이는 조각도 나눠 그려, 재생 중에 악보를 넘겨도 화면이 멈추지 않게 한다
   */
  function ensureVisible(m: VexFlowModule, now: boolean) {
    const seen = seenChunks();
    if (!seen) return;
    const [from, to] = seen;
    const count = wrapped ? wrapped.systems.length : Math.ceil(bars.length / CHUNK);
    // 재생이 다음 줄로 넘어가면 한 화면이 통째로 바뀔 수 있어, 보이는 만큼 앞서 그린다
    const ahead = Math.min(count - 1, to + (to - from + 1));
    const near = (k: number) => k >= from - 1 && k <= ahead;
    for (const [k, c] of chunks) {
      if (k >= from - 2 && k <= ahead + 1) continue;
      c.el.remove();
      chunks.delete(k);
    }
    const want: number[] = [];
    for (let k = from; k <= ahead; k++) want.push(k);
    if (wrapped && from > 0) want.push(from - 1);
    // 이미 그리던 조각은 이어서 그린다
    dropJobs(near);
    const missing = want.filter((k) => !chunks.has(k) && !jobs.has(k));
    if (missing.length > 0) {
      const look = drawLook();
      for (const k of missing) startChunk(m, k, look);
    }
    // 보이는 조각이 먼저 오게 차례를 다시 놓는다
    const order = [...jobs].sort(([a], [b]) => want.indexOf(a) - want.indexOf(b));
    jobs.clear();
    for (const [k, j] of order) jobs.set(k, j);
    const until = performance.now() + (now ? Infinity : SLICE_MS);
    for (const [k, j] of order) {
      if (k < from || k > to) break;
      const left = until - performance.now();
      if (left <= 0) break;
      j.job.run(left);
    }
    const left = until - performance.now();
    if (left > 0 && nextRow()?.urgent) fillJob().run(left);
    for (const [, j] of jobs) j.job.pause();
    fill?.pause();
    nextJob();
  }

  $effect(() => {
    void themeKey;
    const m = vf;
    void [bars, place, rows, systemHeight, trackColors, trackOf, geom, tempoOptions, staffChords, activeTrackId, mergeMarks, folds];
    untrack(() => {
      dropJobs();
      if (!m || rows.length === 0) {
        clearChunks();
        anchors = new Map();
        return;
      }
      // 앞 그림에서 실패했어도 곡·배치가 바뀌면 다시 그려 본다 (한 번 실패하면 새로 고칠 때까지 안 보이던 것)
      failed = false;
      // 그림이 달라지지 않는 조각은 그대로 둔다 (한 음을 고치면 그 줄만 다시 그린다)
      const last = wrapped ? wrapped.systems.length : Math.ceil(bars.length / CHUNK);
      const { key } = drawLook();
      for (const [k, c] of chunks) {
        if (k < last && c.el.parentElement === paint && c.key === key(k)) continue;
        c.el.remove();
        chunks.delete(k);
      }
      collectAnchors();
      ensureVisible(m, true);
    });
  });
  $effect(() => {
    void rangeKey;
    untrack(() => {
      if (vf && rows.length > 0 && !failed) ensureVisible(vf, false);
    });
  });
  $effect(() => () => clearChunks());
  // 한 줄 배치의 왼쪽에 붙은 음자리표·이름 칸 (줄바꿈 배치는 줄마다 그린다)
  $effect(() => {
    void themeKey;
    const m = vf;
    const data = rows;
    void trackColors;
    void geom;
    void activeTrackId;
    void trackIds;
    if (!m || data.length === 0 || full) return;
    untrack(() => {
      const colorsInk = ink();
      const opts = drawOptions(colorsInk);
      drawGutter(m, gutter, data, STAFF_GUTTER, colorsInk, "trackColor" in opts ? opts.trackColor : undefined, geom, opts.fade);
    });
  });

  /** 곡 시간 → 그림 자리 (x: 내용 칸 기준, system: 줄 번호, top: 그 줄 위 끝. 한 줄 배치는 0) */
  function spotOf(at: number): { x: number; system: number; top: number } {
    const x = STAFF_GUTTER + timeToX(bars, place, anchors, at);
    if (!wrapped || bars.length === 0) return { x, system: 0, top: 0 };
    const system = wrapped.systemOf[barIndexAt(bars, at)] ?? 0;
    return { x, system, top: system * systemHeight };
  }
  /** 시간 구간 → 줄마다의 그림 칸 (줄바꿈하면 여러 줄에 걸친다) */
  function stretch(from: number, to: number): { left: number; width: number; top: number; last: boolean }[] {
    if (bars.length === 0) return [];
    const a = spotOf(from);
    // 구간 끝은 마디 줄이라 다음 줄 처음으로 넘어가지 않게 조금 앞을 본다
    const b = spotOf(Math.max(from, to - 1 / 3840));
    const line = STAFF_GUTTER + (wrapped ? wrapped.lineWidth : total);
    const out: { left: number; width: number; top: number; last: boolean }[] = [];
    for (let k = a.system; k <= b.system; k++) {
      const left = k === a.system ? a.x : STAFF_GUTTER;
      const right = k === b.system ? b.x : line;
      if (right > left) out.push({ left, width: right - left, top: k * systemHeight, last: k === b.system });
    }
    return out;
  }
  const bandBoxes = $derived(bands.flatMap((band) => stretch(band.from, band.to).map((box) => ({ ...box, label: band.label, active: band.active }))));
  /** 악보책 자르는 자리: 지연 구간 띠와, 그 끝의 줄 (줄이 바뀌면 띠를 줄마다 나눈다). 지연이 없으면 줄만 */
  const bookBoxes = $derived(
    bars.length === 0
      ? []
      : books.map((b) => {
          const gap = stretch(b.trimFrom, b.at);
          const end = gap[gap.length - 1];
          const spot = spotOf(b.at);
          return { mark: b, gap, x: end ? end.left + end.width : spot.x, top: end ? end.top : spot.top };
        }),
  );
  /** 인쇄 줄바꿈 표시: 화면 배치는 바꾸지 않고 마디 앞에 작은 표만 둔다 */
  const breakFlags = $derived(
    bars.length === 0 || !labs.on
      ? []
      : [...barBreaks(song.markers, bars)].map(([i, kind]) => {
          const at = toFloat(bars[i]!.start);
          return { kind, at, name: t(kind === "page" ? "ui.printBreakPage" : "ui.printBreakLine"), ...spotOf(at) };
        }),
  );
  /** 나눌 자리 마커와 표시 마커(연주 누락음): 오선보에는 이벤트 줄이 없어 보표 위에 이름을 깃발로 그린다. room은 다음 깃발까지의 폭 */
  const cutFlags = $derived.by(() => {
    if (bars.length === 0) return [];
    const flags = structureMarkers(song.markers)
      .filter((m) => m.cut || m.check)
      .sort((a, b) => cmp(a.at, b.at))
      .map((m) => ({ marker: m, ...spotOf(toFloat(m.at)), dead: deadCuts?.has(m.id) ?? false }));
    return flags.map((f, k) => {
      const next = flags[k + 1];
      return { ...f, room: f.marker.check && next && next.top === f.top ? Math.max(0, next.x - f.x - 3) : undefined };
    });
  });
  function openCut(m: Marker) {
    onevent?.({ label: { kind: "marker", at: m.at, id: m.id, text: m.label, ...(m.cut ? { cut: true as const } : {}), x: 0, y: 0, w: 0, h: 0 }, kind: "marker", at: m.at, work: carried.work });
  }
  /** 길게 누르기로 창을 열었으면 뒤따르는 click은 자리를 옮기지 않는다 */
  let cutPress: { timer: ReturnType<typeof setTimeout>; x: number; y: number; opened: boolean } | undefined;
  function cutDown(m: Marker, e: PointerEvent) {
    e.stopPropagation();
    dropCutPress();
    cutPress = undefined;
    if (e.pointerType === "mouse") return;
    const press = { x: e.clientX, y: e.clientY, opened: false, timer: setTimeout(() => ((press.opened = true), openCut(m)), LONG_PRESS_MS) };
    cutPress = press;
  }
  function cutMove(e: PointerEvent) {
    if (cutPress && movedTooFar({ clientX: cutPress.x, clientY: cutPress.y }, e)) dropCutPress();
  }
  function dropCutPress() {
    clearTimeout(cutPress?.timer);
  }
  $effect(() => dropCutPress);
  /** 올려 본 녹음의 음: 머리 자리와 길이를 나타내는 가로줄 (줄이 바뀌면 그 줄 끝까지) */
  const ghostSpots = $derived(
    staffGhosts(song, rows, geom, bars, ghosts, soundingOctave, style).map((g) => ({ ...g, ...spotOf(g.from), width: stretch(g.from, g.to)[0]?.width ?? 0 })),
  );
  // 비슷한 구간 찾기 (피아노롤·타브와 같은 색과 뜻)
  const spanSpots = $derived(
    spans ? staffGhosts(song, rows, geom, bars, spans.incoming, soundingOctave, style).map((g) => ({ ...g, ...spotOf(g.from), width: stretch(g.from, g.to)[0]?.width ?? 0 })) : [],
  );
  const spanEdges = $derived.by(() => {
    if (!spans) return [];
    const boxes = stretch(toFloat(spans.from), toFloat(spans.to));
    const last = boxes.at(-1);
    return last ? [{ x: boxes[0]!.left, top: boxes[0]!.top }, { x: last.left + last.width, top: last.top }] : [];
  });
  const loopBoxes = $derived(loop ? stretch(loop[0], loop[1]) : []);
  const playSpot = $derived(playhead === undefined ? undefined : spotOf(playhead));
  const cursorSpot = $derived(cursor === undefined ? undefined : spotOf(cursor));

  /** 줄바꿈 배치에서 마지막으로 따라간 줄 (재생이 멈추면 -1) */
  let followed = -1;
  // 재생선이 화면 밖으로 나가면 따라간다.
  // 줄바꿈 배치: 재생선이 다른 줄로 넘어갈 때 그 줄이 (칸에 들어가면 다) 보이게 세로로 넘기고, 같은 줄에 있는 동안은
  // 그 줄이 화면에서 완전히 사라졌을 때만 넘긴다. 줄이 칸보다 높아도 아래 단을 보려고 내린 스크롤을 되돌리지 않는다
  $effect(() => {
    const spot = playSpot;
    if (spot === undefined) {
      followed = -1;
      return;
    }
    untrack(() => {
      if (wrapped) {
        const to = followSystem(spot, systemHeight, scroller.scrollTop, scroller.clientHeight, followed);
        if (to !== undefined) scroller.scrollTop = to;
        followed = spot.system;
        return;
      }
      const view = scroller.clientWidth;
      if (spot.x < scroller.scrollLeft + STAFF_GUTTER || spot.x > scroller.scrollLeft + view - 24) scroller.scrollLeft = Math.max(0, spot.x - STAFF_GUTTER - 40);
    });
  });

  /** 누른 자리에 든 누를 자리 가운데 가운데가 가장 가까운 것 (화음은 머리마다 자리가 있다) */
  function nearest(hits: readonly StaffHit[], x: number, y: number): StaffHit | undefined {
    let best: StaffHit | undefined;
    let bestD = Infinity;
    for (const h of hits) {
      if (x < h.x0 || x > h.x1 || y < h.y0 || y > h.y1) continue;
      const d = Math.hypot(x - (h.x0 + h.x1) / 2, y - (h.y0 + h.y1) / 2);
      // 한 머리에 겹친 음(드럼보)은 거리가 같다: 선택한 트랙의 음이 있으면 그 음
      if (d < bestD || (d === bestD && h.trackId === activeTrackId && best?.trackId !== activeTrackId)) {
        best = h;
        bestD = d;
      }
    }
    return best;
  }

  /** 누른 자리의 음 (내용 칸 자리) */
  function hitAt(event: MouseEvent): StaffHit | undefined {
    const box = content.getBoundingClientRect();
    return nearest(placedHits, event.clientX - box.left, event.clientY - box.top);
  }

  /** 음 누르기: 설정이 고르기면 그 음을 고르고(Shift·Ctrl·더해 고르기면 더하거나 뺀다), 피아노 롤로 가기면 피아노 롤로 */
  function pressNote(hit: StaffHit, event: MouseEvent) {
    // 음 넣기 동안: 넣지 않고 커서만 그 음의 시작으로 (다른 트랙 음이면 그 트랙으로)
    if (entry && editing) {
      const note = song.tracks.find((tr) => tr.id === hit.trackId)?.notes.find((n) => n.id === hit.noteId);
      if (!note) return;
      if (hit.trackId !== activeTrackId) onselecttrack?.(hit.trackId);
      oncursor?.(note.start);
      entry = { last: undefined, note: "" };
      return;
    }
    // 높이만 다시 넣기 동안은 설정과 상관없이 누르기 = 바꿀 음 정하기 (입력 도중에 보기가 바뀌지 않게)
    if (repitch && editing) {
      const note = song.tracks.find((tr) => tr.id === hit.trackId)?.notes.find((n) => n.id === hit.noteId);
      if (!note) return;
      if (hit.trackId !== activeTrackId) {
        // 음을 눌러 다른 트랙으로 (타악기면 트랙 옮김 효과가 끈다)
        onselecttrack?.(hit.trackId);
      }
      session.aim(hit.trackId, song.tracks.find((tr) => tr.id === hit.trackId)?.notes ?? [], note);
      oncursor?.(note.start);
      return;
    }
    // Alt+누르기: 그 자리에서 함께 치는 모든 트랙의 음 (5단계)
    if (editing && event.altKey) {
      const note = song.tracks.find((tr) => tr.id === hit.trackId)?.notes.find((n) => n.id === hit.noteId);
      if (!note) return;
      if (hit.trackId !== activeTrackId) onselecttrack?.(hit.trackId);
      const at = shownStart(hit.trackId, note);
      const shownNotes = symbols?.song.tracks.filter((tr) => shownTracks.some((x) => x.id === tr.id)) ?? shownTracks;
      const ids = [...grouped(shownNotes.flatMap((tr) => tr.notes.filter((n) => cmp(n.start, at) === 0 && drawn.has(n.id)).map((n) => n.id)))];
      const own = new Set(ids.filter((id) => song.tracks.find((tr) => tr.id === hit.trackId)?.notes.some((n) => n.id === id)));
      selected = own;
      wide = new Set(ids.filter((id) => !own.has(id)));
      wideFor = own;
      oncursor?.(at);
      return;
    }
    const adding = event.shiftKey || event.ctrlKey || event.metaKey || addMode;
    if (!editing || (tapMode === "roll" && !adding)) {
      onpick(hit.trackId, hit.noteId);
      return;
    }
    const note = song.tracks.find((tr) => tr.id === hit.trackId)?.notes.find((n) => n.id === hit.noteId);
    if (!note) return;
    if (adding && hit.trackId === activeTrackId) {
      const next = new Set(selected);
      const drop = next.has(note.id);
      for (const id of grouped([note.id])) {
        if (drop) next.delete(id);
        else next.add(id);
      }
      selected = next;
    } else {
      // 다른 트랙 음이면 그 트랙이 고른 트랙이 된다 (한 번에 한 트랙만 고른다)
      if (hit.trackId !== activeTrackId) onselecttrack?.(hit.trackId);
      selected = grouped([note.id]);
    }
    oncursor?.(shownStart(hit.trackId, note));
  }

  /** 음 두 번 누르기: 피아노 롤로 가서 그 음을 고른다 (설정이 고르기일 때. 피아노 롤로 가기면 한 번 누르기로 이미 갔다) */
  function ondblclick(event: MouseEvent) {
    if (repitch || entry || !editing || tapMode !== "select" || addMode || event.shiftKey || event.ctrlKey || event.metaKey) return;
    const hit = hitAt(event);
    if (hit) onpick(hit.trackId, hit.noteId);
  }

  /** "피아노 롤에서 열기": 고른 첫 음으로 */
  function openInRoll() {
    const first = selectedNotes[0];
    if (first && activeTrackId) onpick(activeTrackId, first.id);
  }

  // 마우스·펜으로 빈 곳에서 끌어 네모로 고르기 (손가락 끌기는 스크롤)
  let boxFrom: { x: number; y: number; pointer: number; add: boolean } | undefined;
  let boxRect = $state.raw<{ x0: number; y0: number; x1: number; y1: number } | undefined>(undefined);
  /** 끌기가 끝난 뒤 따라오는 누르기(click)는 버린다 */
  let swallowClick = false;
  function contentXY(event: PointerEvent): [number, number] {
    const box = content.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }
  function onpaintdown(event: PointerEvent) {
    swallowClick = false;
    byFinger = event.pointerType === "touch";
    clearLanding();
    if (!editing || repitch || entry || event.pointerType === "touch" || event.button !== 0 || hitAt(event)) return;
    const [x, y] = contentXY(event);
    boxFrom = { x, y, pointer: event.pointerId, add: event.shiftKey || event.ctrlKey || event.metaKey || addMode };
  }
  function onpaintmove(event: PointerEvent) {
    if (entry) hoverLanding(event);
    if (!boxFrom || event.pointerId !== boxFrom.pointer) return;
    const [x, y] = contentXY(event);
    if (!boxRect && Math.hypot(x - boxFrom.x, y - boxFrom.y) < 5) return;
    if (!boxRect) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    boxRect = { x0: boxFrom.x, y0: boxFrom.y, x1: x, y1: y };
  }
  function onpaintup(event: PointerEvent) {
    const from = boxFrom;
    const rect = boxRect;
    boxFrom = undefined;
    boxRect = undefined;
    if (!from || !rect || event.pointerId !== from.pointer) return;
    swallowClick = true;
    const many = boxHitsAll(placedHits, rect);
    if (many.size > 1 && !from.add) {
      // 네모에 여러 트랙 음이 걸리면 모두 고른다 (고른 트랙이 걸렸으면 그 트랙, 아니면 처음 걸린 트랙이 고른 트랙)
      const got = boxHits(placedHits, rect, activeTrackId)!;
      if (got.trackId !== activeTrackId) onselecttrack?.(got.trackId);
      const own = grouped(got.ids);
      const others = grouped([...many.values()].flat().filter((id) => !own.has(id)));
      selected = own;
      wide = others;
      wideFor = own;
      return;
    }
    const got = boxHits(placedHits, rect, activeTrackId);
    if (!got) {
      if (!from.add) selected = new Set();
      return;
    }
    const sameTrack = got.trackId === activeTrackId;
    if (!sameTrack) onselecttrack?.(got.trackId);
    selected = grouped(from.add && sameTrack ? [...selected, ...got.ids] : got.ids);
  }

  /** 그 자리가 보이게 넘긴다 (화살표로 고른 음을 옮길 때) */
  function revealAt(at: number) {
    const spot = spotOf(at);
    if (wrapped) {
      if (spot.top < scroller.scrollTop || spot.top + systemHeight > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = Math.max(0, spot.top);
      return;
    }
    if (spot.x < scroller.scrollLeft + STAFF_GUTTER + 8 || spot.x > scroller.scrollLeft + scroller.clientWidth - 24) scroller.scrollLeft = Math.max(0, spot.x - STAFF_GUTTER - 40);
  }

  /** 화살표: ←→ 같은 트랙의 앞·뒤 음 고르기, ↑↓ 고른 음 반음 (조표 맞춤 입력이면 조 안 음계 한 칸). Shift·Alt 조합은 앱 명령 */
  function onkeydown(event: KeyboardEvent) {
    // 높이만 다시 넣기·음 넣기 동안은 창 전체 글쇠(onrepitchkey, inputKey)가 받는다
    if (repitch || entry) return;
    if (!editing || !active || event.isComposing) return;
    // 오선보 범위 키 (keymap.ts VIEW_KEYS: ←→ 앞·뒤 음 고르기, ↑↓ 반음). 할 일이 없으면 앱의 공통 키로 넘긴다
    const command = scopeCommandOf(event, "staff");
    if (command === "note.selectPrev" || command === "note.selectNext") {
      event.preventDefault();
      selectBesideNote(command === "note.selectNext" ? 1 : -1);
      return;
    }
    if ((command === "note.pitchUp" || command === "note.pitchDown") && wideOn) {
      // 여러 트랙: 트랙마다 제 트랙에서 반음 (실행 취소 한 칸, 피아노 롤과 같다). 잠긴 트랙이 끼면 앱이 통째로 거절
      event.preventDefault();
      const dir = command === "note.pitchUp" ? 1 : -1;
      const notes = [...selectedNotes, ...wideSelection()];
      // 조표 맞춤 입력이면 한 트랙과 같이 음마다 그 자리 조표의 음계 한 칸 (Codex 지적)
      const held = keptPitches(song, notes);
      const to = keyLock ? stepNotesInKey(song, notes, dir) : new Map(notes.map((n) => [n.id, held.has(n.id) ? n.pitch : n.pitch + dir]));
      if (!to || [...to.values()].some((p) => p < 0 || p > 127)) return;
      const done = moveInTracks(song.tracks, new Map(notes.map((n) => [n.id, { ...n, pitch: to.get(n.id)! }])), songJoins(song));
      if (onnotesmany?.(done.changes, "음 옮기기")) noteTrim(true, done.loss);
      return;
    }
    if ((command === "note.pitchUp" || command === "note.pitchDown") && selectedNotes.length > 0) {
      event.preventDefault();
      nudgeSelected(command === "note.pitchUp" ? 1 : -1);
    }
  }

  /** 고르기를 앞·뒤 음까지 넓힌다 (바이노트 단축키 v2의 Shift+←→). 고른 음이 없으면 앞·뒤 음 고르기와 같다 */
  export function extendSelection(dir: 1 | -1): boolean {
    if (!editing || !active) return false;
    if (selectedNotes.length === 0) return selectBesideNote(dir);
    const edge = selectedNotes[dir > 0 ? selectedNotes.length - 1 : 0]!;
    const next = neighborNote(active.notes, [edge], dir, drawn, undefined);
    if (!next) return false;
    selected = grouped([...selected, next.id]);
    revealAt(toFloat(next.start));
    return true;
  }
  /** Esc 한 겹(v2): 고른 음이 있으면 풀고 true */
  export function escapeSelection(): boolean {
    if (selected.size === 0) return false;
    selected = new Set();
    return true;
  }

  /** 같은 트랙의 앞·뒤 음을 고른다 (고른 음이 없으면 편집 커서에서). 고를 음이 없으면 false */
  export function selectBesideNote(dir: 1 | -1): boolean {
    if (!editing || !active) return false;
    const next = neighborNote(active.notes, selectedNotes, dir, drawn, selectedNotes.length === 0 ? cursor : undefined);
    if (!next) return false;
    selected = grouped([next.id]);
    const at = shownStart(active.id, next);
    oncursor?.(at);
    revealAt(toFloat(at));
    return true;
  }

  /**
   * 고른 음 반음 (조표 맞춤 입력이면 조 안 음계 한 칸, 피아노 롤과 같다). 0-127 밖으로 나가면 바꾸지 않는다.
   * semitone이면 조표 맞춤과 상관없이 반음 (높이 다시 넣기의 임시표 고침: A-G가 조표를 따르므로 ↑↓는 #·b 붙이기)
   */
  function nudgeSelected(dir: 1 | -1, semitone = false) {
    if (selectedNotes.length === 0) return;
    if (keyLock && !semitone) {
      const to = stepNotesInKey(song, selectedNotes, dir);
      if (!to) return;
      editSelected((n) => ({ ...n, pitch: to.get(n.id) ?? n.pitch }), "음 옮기기");
      return;
    }
    if (selectedNotes.some((n) => n.pitch + dir < 0 || n.pitch + dir > 127)) return;
    editSelected((n) => ({ ...n, pitch: n.pitch + dir }), "음 옮기기");
  }

  /** 고른 음 상자 (오선보 탭은 고른 음, 위 칸은 아래 편집기에서 고른 음) */
  const boxIds = $derived(editing ? new Set([...selectedNotes.map((n) => n.id), ...(wideOn ? wide : [])]) : (highlight ?? new Set<string>()));
  const pickBoxes = $derived(boxIds.size === 0 ? [] : hitBoxes(placedHits, new Set([...boxIds].map(shownId))));
  /** 음표 머리 상자 (붙임줄로 나뉜 음표는 첫 머리만) */
  function headBoxes(ids: ReadonlySet<string> | undefined): PlacedHit[] {
    if (!ids || ids.size === 0) return [];
    const first = new Map<string, PlacedHit>();
    for (const b of hitBoxes(placedHits, new Set([...ids].map(shownId)))) {
      const was = first.get(b.noteId);
      if (!was || b.part < was.part || (b.part === was.part && b.x0 < was.x0)) first.set(b.noteId, b);
    }
    return [...first.values()];
  }
  /** 병합에서 끝이 줄어들 음과 시작이 당겨질 음의 머리, 바뀌는 주법 묶음의 꺾쇠 */
  const trimBoxes = $derived(headBoxes(mergeMarks?.trimmed));
  const pullBoxes = $derived(headBoxes(mergeMarks?.pulled));
  /** 연주 누락음 표시: 음표 머리마다 (붙임줄로 나뉜 음표는 첫 머리만). 함께 친 같은 음은 머리 하나로 그리므로, 안 그린 음의 표시는 그 머리에 붙인다 */
  const voiceShown = $derived.by(() => {
    if (!voiceMarks) return undefined;
    const notes = shownTracks.flatMap((tr) => tr.notes);
    const stands = new Map<string, string>();
    for (const n of notes) {
      if (!voiceMarks.has(n.id) || drawn.has(shownId(n.id))) continue;
      const to = drawnStandIn(n, notes, (id) => drawn.has(shownId(id)));
      if (to !== undefined) stands.set(n.id, shownId(to));
    }
    // 대신 붙인 머리는 남을 음이라 흐리게 하지 않는다
    const marks = new Map([...voiceMarks].flatMap(([id, m]) => (!stands.has(id) ? [[id, m] as const] : m.level || m.early !== undefined ? [[id, { ...m, remove: false }] as const] : [])));
    return shownVoiceMarks(marks, (id) => stands.get(id) ?? shownId(id));
  });
  const voiceBoxes = $derived(
    voiceShown ? headBoxes(new Set(voiceShown.keys())).map((b) => ({ ...b, mark: voiceShown.get(b.noteId)! })).filter((b) => b.mark) : [],
  );
  /** 고치기 창에서 끝을 줄일 음 뒤에 생길 쉼표 (머리 높이에 흐리게). 줄어든 자리는 새 끝부터 지금 끝까지다 */
  const voiceRests = $derived.by(() => {
    if (!voiceShown) return [];
    const by = new Map<string, readonly [number, number, number]>();
    for (const n of shownTracks.flatMap((tr) => tr.notes)) {
      const mark = voiceMarks?.get(n.id);
      const gone = mark?.remove || !drawn.has(shownId(n.id)) ? undefined : cutSpan(mark, toFloat(n.start), toFloat(n.dur));
      if (!gone) continue;
      const was = by.get(shownId(n.id));
      by.set(shownId(n.id), was ? [Math.min(was[0], gone[0]), Math.max(was[1], gone[1]), was[2]] : [...gone, toFloat(n.start)]);
    }
    return headBoxes(new Set(by.keys())).flatMap((b) => {
      const [from, to, start] = by.get(b.noteId)!;
      // 줄이 바뀌면 새 끝이 있는 줄에 그린다
      const spot = spotOf(from);
      const row = spotOf(start).top;
      return [{ id: b.noteId, x: Math.max(spot.x, spot.top === row ? b.x1 + 4 : 0), y: (b.y0 + b.y1) / 2 + spot.top - row, sign: restSign(to - from) }];
    });
  });
  function voiceMarkAt(e: PointerEvent): VoiceMark | undefined {
    if (voiceBoxes.length === 0) return undefined;
    const rect = content.getBoundingClientRect();
    const [px, py] = [e.clientX - rect.left, e.clientY - rect.top];
    return voiceBoxes.find((b) => px >= (b.headX ?? b.x0) - 4 && px <= b.x1 + 4 && py >= b.y0 - 4 && py <= b.y1 + 4)?.mark;
  }
  const spanGone = $derived(headBoxes(spans?.removed));
  const spanChanged = $derived(headBoxes(spans?.changed));
  /** 길이가 바뀔 음의 머리 아래 선: 새 길이만큼 (줄이 바뀌면 그 줄 끝까지) */
  const spanLengths = $derived.by(() => {
    if (!spans || spans.lengths.size === 0) return [];
    const by = new Map(song.tracks.flatMap((tr) => tr.notes.filter((n) => spans.lengths.has(n.id)).map((n) => [shownId(n.id), n] as const)));
    return headBoxes(new Set(spans.lengths.keys())).flatMap((b) => {
      const n = by.get(b.noteId);
      if (!n) return [];
      const at = toFloat(n.start);
      return [{ ...b, width: Math.max(b.x1 - b.x0, stretch(at, at + toFloat(spans.lengths.get(n.id)!))[0]?.width ?? 0) }];
    });
  });
  const spanVolumes = $derived.by(() => {
    if (!spans || spans.volumes.size === 0) return [];
    const by = new Map([...spans.volumes].map(([id, vol]) => [shownId(id), vol] as const));
    return headBoxes(new Set(spans.volumes.keys())).map((b) => ({ ...b, vol: by.get(b.noteId) }));
  });
  const groupBrackets = $derived((mergeMarks?.groups ?? []).flatMap((band) => staffBrackets(hitBoxes(placedHits, new Set(band.ids.map(shownId))), systemHeight)));
  /** 높이만 다시 넣기의 바꿀 음 상자 */
  /** 높이를 아직 채우지 않은 음의 머리 (아래에 점). 바꿀 음은 표시가 따로 있다 */
  const unfilledBoxes = $derived(!unfilled || unfilled.size === 0 ? [] : hitBoxes(placedHits, unfilled).filter((b) => !targetIds.has(b.noteId)));
  const targetBoxes = $derived(targetIds.size === 0 ? [] : hitBoxes(placedHits, targetIds));
  /** 음 넣기의 방금 넣은 음 상자 */
  const lastBoxes = $derived(lastIds.size === 0 ? [] : hitBoxes(placedHits, lastIds));
  /** 게임 밖 길이 표시 (실험실 looseLength): 음표 머리에. 빈틈이면 그 시간 자리에 앞 음 높이로, 오선보에 못 그린 음이면 줄 위쪽에 */
  const loosePlaced = $derived.by((): PlacedPin[] => {
    if (looseView.total === 0 || placedHits.length === 0) return [];
    const pins = shownTracks.flatMap((tr) => loosePins(tr.notes, looseView.spots(tr)));
    const heads = new Map<string, PlacedHit>();
    for (const b of hitBoxes(placedHits, new Set(pins.map((p) => shownId(p.noteId))))) {
      const was = heads.get(b.noteId);
      if (!was || b.y0 < was.y0 || (b.y0 === was.y0 && b.x0 < was.x0)) heads.set(b.noteId, b);
    }
    const drawnTimes = wrapped ? systemRange : range;
    return pins.flatMap((pin): PlacedPin[] => {
      const head = heads.get(shownId(pin.noteId));
      if (pin.spot.kind === "n" && head) return [{ ...pin, x: head.x0, y: head.y0, w: head.x1 - head.x0, h: head.y1 - head.y0 }];
      const at = toFloat(pin.spot.at);
      const bar = barIndexAt(bars, at);
      const first = drawnTimes && (wrapped ? wrapped.systems[drawnTimes[0]]?.first : drawnTimes[0]);
      const last = drawnTimes && (wrapped ? wrapped.systems[drawnTimes[1]]?.last : drawnTimes[1]);
      if (first === undefined || last === undefined || bar < first || bar > last) return [];
      const spot = spotOf(at);
      const end = spotOf(at + toFloat(pin.spot.len));
      return [{ ...pin, x: head ? Math.max(spot.x, head.x1 + 2) : spot.x, y: head?.y0 ?? spot.top + STAFF_TOP, w: end.system === spot.system ? Math.max(6, end.x - spot.x) : 6, h: head ? head.y1 - head.y0 : 10 }];
    });
  });
  let openWidth = $state(150);
  let openHeight = $state(26);
  /** "피아노롤에서 열기" 버튼 자리: 고른 첫 음 위쪽, 보이는 칸 안으로 당긴다. 다른 음을 가리면 그 음을 누르다 피아노롤로 넘어가므로 음을 피한다 */
  const openSpot = $derived.by(() => {
    if (!editing || repitch || entry || tapMode !== "select" || selectedNotes.length === 0) return undefined;
    const id = shownId(selectedNotes[0]!.id);
    const box = pickBoxes.filter((b) => b.noteId === id).sort((a, b) => a.x0 - b.x0)[0];
    if (!box) return undefined;
    const left = Math.max(scrollLeft + 2, Math.min(box.x0, scrollLeft + viewWidth - openWidth - 2));
    const top = clearTop(placedHits, box, { left, width: openWidth, height: openHeight }, [scrollTop + 2, scrollTop + viewHeight - openHeight - 2]);
    return { left, top };
  });

  function onclick(event: MouseEvent) {
    if (swallowClick) {
      swallowClick = false;
      return;
    }
    const spot = pointAt(event);
    if (!spot) return;
    if (spot.hit && !(entry && !byFinger && labs.on && besideHead(spot.hit, spot))) pressNote(spot.hit, event);
    else if (!placeByClick(spot)) onseek(spot.time);
  }

  /** 누른 자리: 그 자리의 음, 곡 시간, 줄 안 y. 줄 밖이면 undefined */
  function pointAt(event: MouseEvent): { hit: StaffHit | undefined; time: number; x: number; y: number } | undefined {
    const box = paint.getBoundingClientRect();
    if (wrapped) {
      // 누른 줄 안에서 찾는다 (줄 칸 기준 자리)
      const k = Math.floor((event.clientY - box.top) / systemHeight);
      const sys = wrapped.systems[k];
      if (!sys) return undefined;
      const x = event.clientX - box.left - STAFF_GUTTER;
      const y = event.clientY - box.top - k * systemHeight;
      // 줄 끝 마디선 오른쪽(늘리지 않은 줄의 빈 곳)을 누르면 그 줄 끝 바로 앞으로 (마디 끝 = 다음 줄 처음이 되지 않게)
      const right = place.left[sys.last]! + place.width[sys.last]!;
      return {
        hit: nearest(chunks.get(k)?.drawn.hits ?? [], x, y),
        time: x <= 0 ? toFloat(bars[sys.first]!.start) : xToTime(bars, place, anchors, Math.min(x, right - 1), [sys.first, sys.last]),
        x,
        y,
      };
    }
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let hit: StaffHit | undefined;
    for (const c of chunks.values()) hit ??= nearest(c.drawn.hits, x, y);
    return { hit, time: xToTime(bars, place, anchors, x), x, y };
  }

  // ── 눌러 넣기와 놓을 자리 미리 보기 (실험실 staffClick). 음 넣기 동안 마우스와 펜으로만. 셈은 staffClick.ts ──
  /** 마지막으로 누른 것이 손가락인지 (손가락으로는 넣지 않고 커서만 옮긴다) */
  let byFinger = false;
  /** 누를 자리는 음표보다 넓다. 눌러 넣기에서는 머리를 벗어난 줄이나 칸이면 그 음을 누른 것으로 보지 않는다 */
  const besideHead = (hit: StaffHit, spot: { x: number; y: number }) => hit.headY === undefined || Math.abs(spot.y - hit.headY) > 2.5 || (hit.headX !== undefined && (spot.x < hit.headX - 3 || spot.x > hit.headX + 16));
  /** 놓일 음. 악보 위에 겹쳐 음표 하나만 그린다 (악보는 다시 그리지 않는다) */
  let landing = $state.raw<{ at: Rat; line: StaffLine; pitch: number } | undefined>(undefined);
  /** 그 자리에 놓일 음. 단 밖이거나 지금 넣을 수 없으면 undefined */
  function landingAt(spot: { time: number; y: number }): { at: Rat; line: StaffLine; pitch: number | undefined; own: boolean } | undefined {
    if (!labs.on || !entry || !active || !inputDur || !onnotes) return undefined;
    const line = staffLine(rows, geom, spot.y);
    if (!line) return undefined;
    const at = snapDown(spot.time, division);
    const row = rows[line.row]!;
    const own = ownsRow(song, rows, line.row, active.id);
    // 꺾쇠 안에 놓으면 그 음도 꺾쇠에 들어가므로 보이는 줄에서 꺾쇠만큼 되돌린다
    const shift = (row.shift ?? writtenShift?.(active.id) ?? 0) + ottavaShift(rowOttava(row, at));
    return { at, line, pitch: linePitch(line.step, writtenKeyAt(at), shift), own };
  }
  /** 음 넣기 동안 빈 오선을 눌렀으면 넣는다. 다른 트랙의 단이면 그 트랙만 선택한다. 할 일이 없으면 false (커서만 옮긴다) */
  function placeByClick(spot: { time: number; y: number }): boolean {
    if (byFinger) return false;
    const to = landingAt(spot);
    if (!to) return false;
    if (!to.own) {
      onselecttrack?.(trackOfRow(rows[to.line.row]!));
      return false;
    }
    if (to.pitch === undefined) return false;
    landing = undefined;
    putNote(to.pitch, to.at);
    return true;
  }
  let hoverFrame = 0;
  /** 마우스나 띄운 펜이 지나가는 자리에 놓일 음을 보인다. 한 화면에 한 번만 세고, 칸이나 줄이 바뀔 때만 옮긴다 */
  function hoverLanding(event: PointerEvent) {
    if (!labs.on || !entry || playhead !== undefined || lockedTrack || !(penHover(event) || (event.pointerType === "mouse" && event.buttons === 0))) return clearLanding();
    if (hoverFrame) cancelAnimationFrame(hoverFrame);
    hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0;
      const spot = entry ? pointAt(event) : undefined;
      const to = spot && (!spot.hit || besideHead(spot.hit, spot)) ? landingAt(spot) : undefined;
      if (!to || !to.own || to.pitch === undefined) landing = undefined;
      else if (!landing || lineKey(landing.at, landing.line) !== lineKey(to.at, to.line)) landing = { at: to.at, line: to.line, pitch: to.pitch };
    });
  }
  function clearLanding() {
    if (hoverFrame) cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    if (landing) landing = undefined;
  }
  // 음 넣기를 끄거나 재생하거나 트랙을 바꾸면 지운다
  $effect(() => {
    void activeTrackId;
    if (!entry || playhead !== undefined || lockedTrack) untrack(clearLanding);
  });
  $effect(() => clearLanding);
  const landingSpot = $derived.by(() => {
    if (!landing || !inputDur) return undefined;
    const from = toFloat(landing.at);
    const dur = toFloat(inputDur);
    return { ...spotOf(from), y: landing.line.y, ledgers: landing.line.ledgers, width: stretch(from, from + dur)[0]?.width ?? 0, hollow: dur >= 0.5, stem: dur < 1, up: (rows[landing.line.row]?.clef ?? "treble") !== "percussion" && landing.line.y > geom.staveY[landing.line.row]! + 60 };
  });

  // 칸 높이 끌기
  let drag: { y: number; h: number } | undefined;
  function ondown(event: PointerEvent) {
    drag = { y: event.clientY, h: height };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  function onmove(event: PointerEvent) {
    if (drag) height = Math.max(120, Math.min(900, drag.h + event.clientY - drag.y));
  }
  function onup() {
    if (!drag) return;
    drag = undefined;
    saveStored(HEIGHT_KEY, String(Math.round(height)));
  }
</script>

<svelte:window onkeydown={onrepitchkey} />

{#snippet overlay()}
  {#each loopBoxes as b (b.top)}
    <div class="loop-range" style:left="{b.left}px" style:top="{b.top}px" style:width="{b.width}px" style:height="{geom.height}px"></div>
  {/each}
  {#each bookBoxes as b (b.mark.book)}
    {#each b.gap as g (g.top)}
      <div class="book-gap" class:lost={!b.mark.clean} style:left="{g.left}px" style:top="{g.top}px" style:width="{g.width}px" style:height="{geom.height}px"></div>
    {/each}
    <div class="book-cut" class:fixed={b.mark.fixed} style:left="{b.x}px" style:top="{b.top}px" style:height="{geom.height}px"></div>
  {/each}
  <BookLabels spots={bookBoxes.map((b, k) => ({ mark: b.mark, place: `right:calc(100% - ${b.x - 1}px);top:${b.top}px`, room: b.x - (k > 0 && bookBoxes[k - 1]!.top === b.top ? bookBoxes[k - 1]!.x : STAFF_GUTTER) }))} onopen={onbook} />
  {#each breakFlags as f (f.at)}
    <button
      type="button"
      class="break-flag"
      class:beside={cutFlags.some((c) => c.top === f.top && Math.abs(c.x - f.x) < 2)}
      tabindex="-1"
      style:left="{f.x}px"
      style:top="{f.top}px"
      aria-label="{t('ui.printBreaks')} · {f.name}"
      title="{t('ui.printBreaks')} · {f.name}"
      onclick={(e) => {
        e.stopPropagation();
        onseek(f.at);
      }}>{memoFlag(false, f.kind)}</button>
  {/each}
  {#each cutFlags as f (f.marker.id)}
    <div class="cut-line" class:dead={f.dead} class:check={f.marker.check} style:left="{f.x}px" style:top="{f.top}px" style:height="{geom.height}px">
      <button
        type="button"
        class="cut-flag"
        tabindex="-1"
        style:max-width={f.room === undefined ? undefined : `${f.room}px`}
        title="{f.marker.label}{f.marker.cut ? ` · ${t('ui.cutMarkerCheck')}` : ''}{f.marker.pause ? ` · ${t('ui.bookTurnSound')}` : ''}"
        onclick={(e) => {
          e.stopPropagation();
          if (!cutPress?.opened) onseek(toFloat(f.marker.at));
        }}
        ondblclick={(e) => {
          e.stopPropagation();
          openCut(f.marker);
        }}
        onpointerdown={(e) => cutDown(f.marker, e)}
        onpointermove={cutMove}
        onpointerup={dropCutPress}
        onpointercancel={dropCutPress}
        oncontextmenu={(e) => e.preventDefault()}
      >{#if f.marker.cut}<Icon name="scissors" size={12} />{/if}{#if f.marker.pause}<Icon name="pause" size={12} />{/if}{f.marker.label}</button>
      {#if f.marker.pause}<svg class="caesura" viewBox="0 0 16 18" style:top="{(geom.staveY[0] ?? 0) + STAVE_LINE0 - 11}px" aria-hidden="true"><path d="M2 17 8 1M8 17 14 1" /></svg>{/if}
    </div>
  {/each}
  {#each bandBoxes as b, i (i)}
    <div class="record-band" class:active={b.active} style:left="{b.left}px" style:top="{b.top + 2}px" style:width="{b.width}px">
      {#if b.last}<span>{b.label}</span>{/if}
    </div>
  {/each}
  {#if ghostSpots.length > 0}
    <svg class="take-ghosts" aria-hidden="true">
      {#each ghostSpots as g, i (i)}
        <g class={g.mark} transform="translate({g.x} {g.top})">
          {#if g.mark === "miss"}
            <path d="M1 {g.y - 5}l10 10m0 -10l-10 10" />
          {:else}
          {#each g.ledgers as y (y)}<line x1="-4" x2="16" y1={y} y2={y} />{/each}
          <line class="length" x1="12" x2={Math.max(12, g.width - 2)} y1={g.y} y2={g.y} />
          <ellipse cx="6" cy={g.y} rx="6" ry="4.5" />
          {#if g.accidental}<text x="-4" y={g.y + 5} text-anchor="end">{g.accidental}</text>{/if}
          {/if}
        </g>
      {/each}
    </svg>
  {/if}
  {#if landingSpot}
    {@const g = landingSpot}
    <svg class="take-ghosts" aria-hidden="true" data-testid="staff-landing">
      <g class="landing" transform="translate({g.x} {g.top})">
        {#each g.ledgers as y (y)}<line x1="-4" x2="16" y1={y} y2={y} />{/each}
        <line class="length" x1="12" x2={Math.max(12, g.width - 2)} y1={g.y} y2={g.y} />
        {#if g.stem}<line class="stem" x1={g.up ? 11.5 : 0.5} x2={g.up ? 11.5 : 0.5} y1={g.y} y2={g.y + (g.up ? -30 : 30)} />{/if}
        <ellipse class:hollow={g.hollow} cx="6" cy={g.y} rx="6" ry="4.5" />
      </g>
    </svg>
  {/if}
  {#if spans}
    <svg class="take-ghosts spans" aria-hidden="true">
      {#each spanSpots as g, i (i)}
        <g class="incoming" transform="translate({g.x} {g.top})">
          {#each g.ledgers as y (y)}<line x1="-4" x2="16" y1={y} y2={y} />{/each}
          <line class="length" x1="12" x2={Math.max(12, g.width - 2)} y1={g.y} y2={g.y} />
          <ellipse cx="6" cy={g.y} rx="6" ry="4.5" />
          {#if g.accidental}<text x="-4" y={g.y + 5} text-anchor="end">{g.accidental}</text>{/if}
        </g>
      {/each}
      {#each spanGone as b, i (i)}
        {#each [0, 5] as d (d)}<line class="gone" x1={(b.headX ?? b.x0) - 5 + d} x2={b.x1 + d} y1={b.y1 + 3} y2={b.y0 - 3} />{/each}
      {/each}
      {#each spanLengths as b, i (i)}<line class="new-length" x1={b.headX ?? b.x0} x2={(b.headX ?? b.x0) + b.width} y1={b.y1 + 4} y2={b.y1 + 4} />{/each}
      {#each spanVolumes as b, i (i)}<text class="new-volume" x={b.x1 + 3} y={b.y0 - 2}>v{b.vol}</text>{/each}
      {#each spanChanged as b, i (i)}<rect class="changed" x={b.x0 - 2} y={b.y0 - 2} width={b.x1 - b.x0 + 4} height={b.y1 - b.y0 + 4} />{/each}
      {#each spanEdges as e, i (i)}<line class="edge" x1={e.x} x2={e.x} y1={e.top} y2={e.top + geom.height} />{/each}
    </svg>
  {/if}
  {#each pickBoxes as b (`${b.noteId}@${b.x0}@${b.y0}`)}
    <div class="pick" data-note={b.noteId} style:left="{b.x0}px" style:top="{b.y0}px" style:width="{b.x1 - b.x0}px" style:height="{b.y1 - b.y0}px"></div>
  {/each}
  {#each voiceRests as r (`${r.id}@${r.x}@${r.y}`)}
    <!-- 악보 글꼴의 기호라 글자 크기 단계가 아니라 오선 크기(VexFlow 30)를 따른다 -->
    <svg class="voice-rest" data-note={r.id} width="1" height="1" style:left="{r.x}px" style:top="{r.y}px" aria-hidden="true"><text font-size="30">{r.sign}</text></svg>
  {/each}
  {#each voiceBoxes as b (`${b.noteId}@${b.x0}@${b.y0}`)}
    <div
      class="voice-mark"
      class:drop={b.mark.level === "drop"}
      class:near={b.mark.level === "near"}
      class:remove={b.mark.remove}
      data-note={b.noteId}
      style:left="{(b.headX ?? b.x0) - 3}px"
      style:top="{b.y0 - 1}px"
      style:width="{b.x1 - (b.headX ?? b.x0) + 6}px"
      style:height="{b.y1 - b.y0 + 2}px"
    >{#if b.mark.early !== undefined}<span class="voice-early">{earlyText(b.mark.early)}</span>{/if}</div>
  {/each}
  {#each trimBoxes as b (`${b.noteId}@${b.x0}@${b.y0}`)}
    <div class="merge-trim" data-note={b.noteId} style:left="{b.x1 + 1}px" style:top="{b.y0}px" style:height="{b.y1 - b.y0}px"></div>
  {/each}
  {#each pullBoxes as b (`${b.noteId}@${b.x0}@${b.y0}`)}
    <div class="merge-trim pull" data-note={b.noteId} style:left="{(b.headX ?? b.x0) - 5}px" style:top="{b.y0}px" style:height="{b.y1 - b.y0}px"></div>
  {/each}
  {#each groupBrackets as b, i (i)}
    <div class="merge-group" style:left="{b.left}px" style:top="{b.top}px" style:width="{b.width}px"></div>
  {/each}
  {#each unfilledBoxes as b (`${b.noteId}@${b.x0}@${b.y0}`)}
    <div class="unfilled" data-note={b.noteId} style:left="{(b.headX ?? b.x0) + 3}px" style:top="{b.y1 + 3}px"></div>
  {/each}
  {#each targetBoxes as b, i (`${b.noteId}@${b.x0}@${b.y0}`)}
    <div class="target" style:left="{b.x0}px" style:top="{b.y0}px" style:width="{b.x1 - b.x0}px" style:height="{b.y1 - b.y0}px"></div>
    {#if i === 0}<div class="target-bar" style:left="{b.x0 - 5}px" style:top="{b.y0 - 8}px" style:height="{b.y1 - b.y0 + 16}px"></div>{/if}
  {/each}
  {#each lastBoxes as b (`${b.noteId}@${b.x0}@${b.y0}`)}
    <div class="entered" style:left="{b.x0}px" style:top="{b.y0}px" style:width="{b.x1 - b.x0}px" style:height="{b.y1 - b.y0}px"></div>
  {/each}
  {#if boxRect}
    <div class="boxing" style:left="{Math.min(boxRect.x0, boxRect.x1)}px" style:top="{Math.min(boxRect.y0, boxRect.y1)}px" style:width="{Math.abs(boxRect.x1 - boxRect.x0)}px" style:height="{Math.abs(boxRect.y1 - boxRect.y0)}px"></div>
  {/if}
  {#each chordBands as band (band.top)}
    <!-- 화음 이름 줄: 보기만 한다 (이름에 올리거나 길게 누르면 화음 음, 오른쪽 누르기는 메뉴). 여기서 시작한 끌기는 빈 곳처럼 네모로 고른다 -->
    <div
      class="chord-band"
      role="presentation"
      style:left="{STAFF_GUTTER}px"
      style:top="{band.top + STAFF_TOP}px"
      style:width="{band.width}px"
      style:height="{STAFF_CHORD_ROW - 1}px"
      onpointermove={(e) => {
        onpaintmove(e);
        chordHover(boxRect ? undefined : chordUnder(e), e);
      }}
      onpointerleave={() => chordHover(undefined)}
      onpointerdown={(e) => {
        chordDown(chordUnder(e), e);
        onpaintdown(e);
      }}
      onpointerup={onpaintup}
      onpointercancel={onpaintup}
      oncontextmenu={(e) => e.preventDefault()}
    ></div>
  {/each}
  {#if chords?.sparse}<ChordRowHint style="left:{STAFF_GUTTER - 20}px;top:{STAFF_TOP + 1}px;z-index:4" />{/if}
  {#each placedRuns as h (`${h.run}@${h.x0}@${h.y0}`)}
    {@const run = tempoRuns[h.run]}
    {#if run}
      {@const help = t("ui.staffTempoRunHelp", { n: run.marks.length, range: runLabel(run).slice(run.kind.length + 1) })}
      {#if ontempo}
        <button class="tempo-run" style:left="{h.x0}px" style:top="{h.y0}px" style:width="{h.x1 - h.x0}px" style:height="{h.y1 - h.y0}px" title={help} aria-label={help} onclick={() => ontempo(run.marks[0]!.at)}></button>
      {:else}
        <span class="tempo-run passive" style:left="{h.x0}px" style:top="{h.y0}px" style:width="{h.x1 - h.x0}px" style:height="{h.y1 - h.y0}px" title={help}></span>
      {/if}
    {/if}
  {/each}
  {#if loosePlaced.length > 0}<LooseMarks pins={loosePlaced} width={STAFF_GUTTER + (wrapped ? wrapped.lineWidth : total) + RIGHT_PAD} />{/if}
  {#if openSpot}
    <button class="small open-roll" bind:offsetWidth={openWidth} bind:offsetHeight={openHeight} style:left="{openSpot.left}px" style:top="{openSpot.top}px" onclick={openInRoll}>{t("ui.staffOpenRoll")}</button>
  {/if}
{/snippet}

<section class="staff" class:full style:height={full ? undefined : `${height}px`} aria-label={t("ui.staffView")}>
  <header>
    <strong>{t("ui.staffView")}</strong>
    {#if editing}<span class="muted note" title={t("ui.staffEditHelp")}>{t("ui.staffEditHint")}</span>
    {:else}<span class="muted note" title={t("ui.staffSlurHelp")}>{t("ui.staffViewOnly")}</span>{/if}
    {#if approx}
      {#if trackColors}<span class="approx-key dim" title={t("ui.staffApproxDimHelp")}>{t("ui.staffApproxDim")}</span>
      {:else}<span class="approx-key" title={t("ui.staffApproxHelp")}>{t("ui.staffApprox")}</span>{/if}
    {/if}
    {#if hidden > 0}<span class="muted" title={t("ui.staffHiddenHelp")}>{t("ui.staffHidden", { n: hidden })}</span>{/if}
    {#if ottavaMissed > 0}<span class="muted" title={t("ui.ottavaMissedHelp")}>{t("ui.ottavaMissed", { n: ottavaMissed })}</span>{/if}
    {#if labs.on && (tidyPrefs.gap || tidyPrefs.overlap)}
      <span class="muted" title={typing ? t("ui.tidyPausedHelp") : t("ui.tidiedHelp", { n: tidied.gaps + tidied.overlaps })}>{typing ? t("ui.tidyPaused") : [...(tidyPrefs.gap ? [t("ui.tidiedGap")] : []), ...(tidyPrefs.overlap ? [t("ui.tidiedOverlap")] : [])].join(" · ")}</span>
    {/if}
    {#if repitch}<span class="repitch-on state-name" role="status">{t("ui.staffRepitchOn")}{repitch.note ? ` · ${repitch.note}` : ""}</span>{/if}
    {#if entry}<span class="repitch-on state-name" role="status">{t("ui.staffInputOn", { len: inputDur ? lengthText(inputDur) : "" })}{entry.note ? ` · ${entry.note}` : ""}</span>{/if}
    {#if editing && hiddenPicked > 0}<span class="muted" title={t("ui.staffHiddenHelp")}>{t("ui.staffPickedHidden", { n: hiddenPicked })}</span>{/if}
    <span class="spacer"></span>
    <!-- 편집 도구(고르기·음 넣기·높이만 다시 넣기·더해 고르기·입력판)와 "음을 누르면"은 도구 줄로 옮겼다. 머리줄은 보기 조절만 -->
    <label class="tap-like" title={t("ui.staffTempoHelp")}>
      <span class="muted">{t("ui.staffTempo")}</span>
      <select value={tempoMode} onchange={(e) => setTempoMode(parseStaffTempoMode((e.currentTarget as HTMLSelectElement).value))}>
        <option value="brief">{t("ui.staffTempoBrief")}</option>
        <option value="all">{t("ui.staffTempoAll")}</option>
      </select>
    </label>
    {#if labs.on}<span class="tidy" class:on={tidyPrefs.gap || tidyPrefs.overlap} title={t("ui.tidyHelp")}><Menu label={t("ui.tidy")} caret align="right" items={tidyMenu} /></span>{/if}
    {#if labs.on}<button class="small" class:on={noteSymbolsOn()} aria-pressed={noteSymbolsOn()} title={t("ui.labNoteSymbolsHelp")} onclick={() => setNoteSymbols(!noteSymbolsOn())}>{t("ui.staffSymbols")}</button>{/if}
    <button class="small" class:on={trackColors} aria-pressed={trackColors} title={t("ui.staffTrackColorsHelp")} onclick={toggleTrackColors}>{t("ui.staffTrackColors")}</button>
    {#if !full}<button class="small" title={t("ui.close")} aria-label={t("ui.close")} onclick={onclose}>×</button>{/if}
  </header>
  {#if failed}
    <p class="muted msg">{t("ui.staffFailed")}</p>
  {:else if !vf}
    <p class="muted msg">{t("ui.staffLoading")}</p>
  {:else if rows.length === 0}
    <p class="muted msg">{t("ui.staffNoTracks")}</p>
  {/if}
  <div class="view" class:hide={failed || !vf || rows.length === 0}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="scroller" bind:this={scroller} {onscroll} onkeydown={editing ? onkeydown : undefined} tabindex={editing ? 0 : undefined} role={editing ? "application" : undefined}>
    {#if wrapped}
      <!-- 줄바꿈 배치: 줄마다 음자리표 칸 + 마디들, 세로로 넘긴다 -->
      <div class="content" bind:this={content} style:width="{STAFF_GUTTER + wrapped.lineWidth + RIGHT_PAD}px" style:height="{wrapped.systems.length * systemHeight}px">
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="paint wrapped" bind:this={paint} use:voiceTips={voiceMarkAt} {onclick} {ondblclick} onpointerdown={onpaintdown} onpointermove={onpaintmove} onpointerup={onpaintup} onpointercancel={onpaintup} onpointerleave={clearLanding}></div>
        {@render overlay()}
        {#if cursorSpot !== undefined && playSpot === undefined}<div class="line cursor" style:left="{cursorSpot.x}px" style:top="{cursorSpot.top}px" style:height="{systemHeight - SYSTEM_GAP}px"></div>{/if}
        {#if playSpot !== undefined}<div class="line play" style:left="{playSpot.x}px" style:top="{playSpot.top}px" style:height="{systemHeight - SYSTEM_GAP}px"></div>{/if}
      </div>
    {:else}
      <div class="content" bind:this={content} style:width="{STAFF_GUTTER + total + 24}px" style:height="{geom.height}px">
        <div class="gutter" bind:this={gutter} style:width="{STAFF_GUTTER}px"></div>
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="paint" bind:this={paint} use:voiceTips={voiceMarkAt} style:left="{STAFF_GUTTER}px" style:width="{total}px" {onclick} {ondblclick} onpointerdown={onpaintdown} onpointermove={onpaintmove} onpointerup={onpaintup} onpointercancel={onpaintup} onpointerleave={clearLanding}></div>
        {@render overlay()}
        {#if cursorSpot !== undefined && playSpot === undefined}<div class="line cursor full-height" style:left="{cursorSpot.x}px"></div>{/if}
        {#if playSpot !== undefined}<div class="line play full-height" style:left="{playSpot.x}px"></div>{/if}
      </div>
    {/if}
  </div>
  <!-- 폭 넓게·좁게: 피아노롤·타브와 같은 오른쪽 아래 자리, 같은 모양 -->
  <div class="zoom-corner" class:named={names} role="group" aria-label={t("ui.staffZoom")}>
    <button class="icon" title={names ? undefined : t("ui.staffZoomOut")} aria-label={t("ui.staffZoomOut")} use:buttonName={{ on: names, name: t("ui.staffZoomOut") }} disabled={zoom <= STAFF_ZOOM.min} onclick={() => setZoom(zoom / STAFF_ZOOM.step)}>
      <Icon name="arrows-h" size={14} fixed /><Icon name="minus" size={12} fixed />
    </button>
    <button class="icon" title={names ? undefined : t("ui.staffZoomIn")} aria-label={t("ui.staffZoomIn")} use:buttonName={{ on: names, name: t("ui.staffZoomIn") }} disabled={zoom >= STAFF_ZOOM.max} onclick={() => setZoom(zoom * STAFF_ZOOM.step)}>
      <Icon name="arrows-h" size={14} fixed /><Icon name="plus" size={12} fixed />
    </button>
  </div>
  </div>
  {#if !full}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="resize" title={t("ui.staffResize")} onpointerdown={ondown} onpointermove={onmove} onpointerup={onup} onpointercancel={onup}></div>
  {/if}
  {#if padShown && noteLengths && noteLength && onnotelength && ondot}
    <StaffPad
      mode={entry ? "entry" : "repitch"}
      {noteLengths}
      {noteLength}
      triplets={padTriplets}
      {onnotelength}
      {ondot}
      onrest={padRest}
      onextend={extendLast}
      onback={() => onundo?.()}
      onmove={(dir) => (entry ? entryMove(dir) : session.move(dir))}
      onshift={padShift}
      onkey={padKey}
      chord={entry ? padChord : undefined}
      onchord={() => (padChord = !padChord)}
      around={padAround}
    />
  {/if}
</section>

<style>
  .staff {
    flex: none;
    display: flex;
    flex-direction: column;
    min-height: 120px;
    /* 편집기 칸을 다 가리지 않게 */
    max-height: 65%;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: var(--panel);
    margin-bottom: 4px;
    overflow: hidden;
  }
  /* 오선보 보기: 편집 칸을 채운다 */
  .staff.full {
    flex: 1 1 0;
    height: 100%;
    max-height: none;
    min-height: 0;
    margin-bottom: 0;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 2px 6px;
    border-bottom: 1px solid var(--line);
    font-size: var(--size-label);
    flex-wrap: wrap;
  }
  .note {
    font-size: var(--size-label);
  }
  .approx-key {
    color: var(--ev-marker);
    font-size: var(--size-label);
  }
  .approx-key.dim {
    color: var(--muted);
    opacity: 0.7;
  }
  .spacer {
    flex: 1;
  }
  .small.on {
    border-color: var(--accent-focus);
    color: var(--accent-text);
  }

  .small {
    min-width: 28px;
    padding: 0 6px;
  }
  .tidy {
    flex: none;
    white-space: nowrap;
  }
  .tidy :global(.menu-button) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 28px;
    padding: 0 8px;
    font-size: var(--size-caption);
  }
  .tidy.on :global(.menu-button) {
    border-color: var(--accent-focus);
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  .msg {
    margin: 8px;
  }
  .scroller {
    flex: 1 1 0;
    min-height: 0;
    overflow: auto;
    position: relative;
  }
  /* 오선보와 그 위에 떠 있는 확대 버튼 */
  .view {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    position: relative;
  }
  .view.hide {
    display: none;
  }
  .content {
    position: relative;
  }
  .gutter {
    position: sticky;
    left: 0;
    z-index: 2;
    height: 100%;
    background: var(--panel);
  }
  .paint {
    position: absolute;
    top: 0;
    bottom: 0;
    cursor: pointer;
  }
  .paint :global(.chunk) {
    position: absolute;
    top: 0;
  }
  /* 줄바꿈 배치: 내용 칸 전체, 줄은 absolute로 쌓는다 */
  .paint.wrapped {
    left: 0;
    right: 0;
  }
  .paint :global(.system) {
    position: absolute;
    left: 0;
    right: 0;
  }
  .paint :global(.system-gutter) {
    position: absolute;
    left: 0;
    top: 0;
  }
  .line {
    position: absolute;
    top: 0;
    width: 0;
    pointer-events: none;
    z-index: 1;
  }
  .line.full-height {
    bottom: 0;
  }
  .line.play {
    border-left: 2px solid var(--accent);
  }
  .line.cursor {
    border-left: 1px dashed var(--accent);
  }
  .scroller:focus-visible {
    outline: 2px solid var(--accent-focus);
    outline-offset: -2px;
  }
  .tap-like {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .tap-like select {
    width: auto;
    min-width: 0;
  }
  .pick {
    position: absolute;
    border: 2px solid var(--accent-focus);
    border-radius: var(--radius-check);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    pointer-events: none;
    z-index: 1;
  }
  .merge-group {
    position: absolute;
    height: 6px;
    border: 2px solid var(--accent);
    border-bottom: 0;
    pointer-events: none;
    z-index: 1;
  }
  .merge-trim {
    position: absolute;
    width: 3px;
    background: var(--danger);
    pointer-events: none;
    z-index: 1;
  }
  /* 연주 누락음: 빠질 음은 실선, 아슬아슬한 음은 점선, 고치기 창에서 뺄 음은 흐리게 */
  .voice-mark {
    position: absolute;
    border: 2px solid transparent;
    border-radius: var(--radius-check);
    pointer-events: none;
    z-index: 1;
  }
  .voice-rest {
    position: absolute;
    overflow: visible;
    font-family: Bravura;
    fill: var(--state-stale);
    opacity: 0.75;
    pointer-events: none;
    z-index: 1;
  }
  /* 먼저 시작하게 밀 악구의 첫 음 위 */
  .voice-early {
    position: absolute;
    left: 0;
    bottom: calc(100% + 2px);
    padding: 0 2px;
    background: color-mix(in srgb, var(--panel) 85%, transparent);
    color: var(--accent);
    font-size: var(--size-label);
    white-space: nowrap;
  }
  .voice-mark.drop {
    border-color: var(--state-stale);
  }
  .voice-mark.near {
    border: 2px dashed var(--state-stale);
  }
  .voice-mark.remove {
    background: color-mix(in srgb, var(--panel) 65%, transparent);
  }
  .merge-trim.pull {
    background: var(--accent);
  }
  /* 음 넣기: 방금 넣은 음 (고른 음 상자와 다른 색) */
  .entered {
    position: absolute;
    border: 2px dashed var(--ev-tempo, var(--accent));
    border-radius: var(--radius-check);
    background: color-mix(in srgb, var(--ev-tempo, var(--accent)) 14%, transparent);
    pointer-events: none;
    z-index: 1;
  }
  .target {
    position: absolute;
    border: 2px solid var(--ev-marker);
    border-radius: var(--radius-check);
    background: color-mix(in srgb, var(--ev-marker) 16%, transparent);
    pointer-events: none;
    z-index: 1;
  }
  .target-bar {
    position: absolute;
    width: 3px;
    border-radius: var(--progress-radius);
    background: var(--ev-marker);
    pointer-events: none;
    z-index: 1;
  }
  .repitch-on {
    color: var(--text-primary);
    font-size: var(--size-label);
  }
  .boxing {
    position: absolute;
    border: 1px dashed var(--accent-focus);
    background: color-mix(in srgb, var(--accent) 8%, transparent);
    pointer-events: none;
    z-index: 1;
  }
  .chord-band {
    position: absolute;
    z-index: 1;
  }
  .tempo-run {
    position: absolute;
    z-index: 2;
    padding: 0;
    min-height: 0;
    border: none;
    border-radius: var(--radius-check);
    background: transparent;
    cursor: pointer;
  }
  .tempo-run:hover,
  .tempo-run:focus-visible {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .tempo-run.passive {
    cursor: default;
  }
  .tempo-run.passive:hover {
    background: transparent;
  }
  .open-roll {
    position: absolute;
    z-index: 3;
    white-space: nowrap;
    font-size: var(--size-caption);
    background: var(--panel);
  }
  .resize {
    flex: none;
    height: 8px;
    cursor: ns-resize;
    touch-action: none;
    background: linear-gradient(var(--muted), var(--muted)) center / 48px 2px no-repeat;
  }
  /* 반복 구간 */
  .loop-range {
    position: absolute;
    background: var(--accent);
    opacity: 0.12;
    pointer-events: none;
  }
  /* 번호에 마우스를 올려 본 녹음의 음: 점선 머리와 길이 줄 */
  .take-ghosts {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
    z-index: 3;
  }
  .take-ghosts ellipse {
    fill: var(--panel);
    stroke: var(--text);
    stroke-width: 1.5;
    stroke-dasharray: 3 2;
  }
  .take-ghosts line {
    stroke: var(--muted);
  }
  .take-ghosts .length {
    stroke-width: 2;
    stroke-dasharray: 3 3;
  }
  .take-ghosts text {
    fill: var(--text);
    font-size: var(--size-body);
  }
  /* 두드려 넣기: 들어갈 음은 녹음 색, 넣지 못한 두드림은 × */
  .take-ghosts .live ellipse {
    fill: var(--danger);
    fill-opacity: 0.45;
    stroke: var(--danger);
    stroke-dasharray: none;
  }
  .take-ghosts .live .length,
  .take-ghosts .miss path {
    stroke: var(--danger);
    stroke-dasharray: none;
  }
  .take-ghosts .miss path {
    fill: none;
    stroke-width: 2;
  }
  /* 눌러 넣기: 놓일 음 */
  .take-ghosts .landing {
    opacity: 0.55;
  }
  .take-ghosts .landing ellipse {
    fill: var(--accent);
    stroke: var(--accent);
    stroke-dasharray: none;
  }
  .take-ghosts .landing ellipse.hollow {
    fill: var(--panel);
  }
  .take-ghosts .landing .stem,
  .take-ghosts .landing .length {
    stroke: var(--accent);
  }
  .take-ghosts .landing .stem {
    stroke-width: 1.5;
  }
  /* 두드려 넣고 높이를 아직 채우지 않은 음 */
  .unfilled {
    position: absolute;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--accent);
    pointer-events: none;
    z-index: 3;
  }
  /* 비슷한 구간 찾기: 들어올 음, 없어질 음, 길이가 바뀔 음, 바뀐 음, 범위의 처음과 끝 */
  .spans ellipse {
    stroke: var(--state-live);
    stroke-width: 2;
  }
  .spans .incoming line {
    stroke: var(--state-live);
  }
  .spans .incoming text {
    fill: var(--state-live);
  }
  .spans .gone {
    stroke: var(--danger);
    stroke-width: 2;
  }
  .spans .new-length {
    stroke: var(--state-stale);
    stroke-width: 3;
  }
  .spans .new-volume {
    fill: var(--state-stale);
    font-size: var(--size-caption);
  }
  .spans .changed {
    fill: none;
    stroke: var(--state-live);
    stroke-width: 2;
  }
  .spans .edge {
    stroke: var(--accent);
    stroke-width: 2;
  }
  /* 건반 녹음 구간: 마디 위 붉은 띠, 끝에 고른 녹음 이름 */
  .book-gap,
  .book-cut {
    position: absolute;
    pointer-events: none;
    z-index: 3;
  }
  /* 앞 권의 코드에 들어가지 않는 구간: 선택 범위와 헷갈리지 않게 빗금 (피아노롤·타브의 drawBooks와 같은 모양) */
  .book-gap {
    background: repeating-linear-gradient(-45deg, var(--muted) 0 1.5px, transparent 1.5px 6px);
    opacity: 0.35;
  }
  .book-gap.lost {
    background: repeating-linear-gradient(-45deg, var(--danger) 0 1.5px, transparent 1.5px 6px);
    opacity: 0.6;
  }
  .book-cut {
    width: 2px;
    margin-left: -1px;
    background: var(--text);
  }
  .book-cut.fixed {
    width: 3px;
    background: var(--accent);
  }
  .break-flag {
    position: absolute;
    z-index: 2;
    min-width: 0;
    min-height: 0;
    margin: 0;
    padding: 0 3px;
    border: 0;
    background: var(--panel);
    color: var(--ev-memo);
    font-size: var(--size-caption);
    line-height: 1.1;
    transform: translateX(-50%);
  }
  /* 같은 마디 앞에 마커 이름이 있으면 가려지지 않게 선 왼쪽에 둔다 */
  .break-flag.beside {
    transform: translateX(-100%);
  }
  .cut-line {
    position: absolute;
    z-index: 3;
    width: 3px;
    margin-left: -1px;
    background: var(--ev-marker);
    pointer-events: none;
  }
  .cut-line.check {
    width: 1px;
    margin-left: 0;
  }
  .cut-line.dead {
    opacity: 0.4;
  }
  /* 끊어 쉬는 표(//): 소리 지키기로 넘어가는 자리의 맨 윗보표 첫 줄에 걸쳐 그린다 */
  .caesura {
    position: absolute;
    right: 5px;
    width: 16px;
    height: 18px;
    fill: none;
    stroke: var(--ev-marker);
    stroke-width: 2.2;
    stroke-linecap: round;
  }
  .cut-flag {
    position: absolute;
    left: 100%;
    top: 0;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
    min-height: 0;
    max-width: 14em;
    margin: 0;
    padding: 0 4px;
    border: 0;
    border-radius: 0;
    overflow: hidden;
    background: var(--panel);
    color: var(--ev-marker);
    font-size: var(--size-caption);
    font-weight: 600;
    line-height: 1.1;
    white-space: nowrap;
    pointer-events: auto;
    touch-action: manipulation;
    user-select: none;
    -webkit-touch-callout: none;
  }
  /* 손가락으로 누를 자리를 아래로 넓힌다 (화음 이름은 비쳐 보이게) */
  :global([data-density="roomy"]) .cut-flag {
    padding-bottom: 14px;
    background: transparent;
  }
  .record-band {
    position: absolute;
    height: 3px;
    background: var(--danger);
    opacity: 0.45;
    pointer-events: none;
    z-index: 3;
  }
  .record-band.active {
    opacity: 1;
  }
  .record-band span {
    position: absolute;
    right: 0;
    top: 3px;
    padding: 0 3px;
    background: var(--danger);
    color: var(--panel);
    font-size: var(--size-caption);
    font-weight: 600;
    line-height: 1.2;
    white-space: nowrap;
  }
</style>
