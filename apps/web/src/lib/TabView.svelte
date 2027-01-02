<script lang="ts">
  import { CUT_DIM, CUT_LINE, cutIconWidth, drawBooks, drawCutIcons } from "./bookMarkDraw";
  import { bookSpots, type BookMark } from "./splitView";
  import BookLabels from "./BookLabels.svelte";
  import { drawRecordBands, type RecordBand } from "./record/bands";
  import { scopeCommandOf } from "./activeKeys.svelte";
  import { printBreakOf, songJoins, withMembers, add, assignTab, bendMarks, pedalMarks, bendTabText, clipLayers, cmp, gridLines, harmonicLabel, isGhost, keyShort, memoText, mul, pasteClip, rat, shownMeters, songProfile, splitNote, sub, toFloat, trackInstrument, type LengthLimit, type Note, type NoteClip, type Rat, type Song, type TabPosition, type TabTuning } from "@mmlce/core";
  import { foldedNotes, strokeFoldArrow } from "./foldView";
  import type { CanonicalOf } from "./instrumentRange";
  import { t } from "./i18n.svelte";
  import { Pinch, pinchRatio } from "./pinch";
  import { touchLike } from "./pointerKind";
  import { penHover, touchRole } from "./penMode.svelte";
  import { typeFretDigit, type DigitNote, pinShownStrings, placeTabNote, removeTabNote, setTabNoteLength, shownStrings, tieTabNote, type TabEdit } from "./tabInput";
  import { onMount, untrack } from "svelte";
  import { coarsePointer } from "./mmlPad.svelte";
  import { fonts } from "./fonts.svelte";
  import { screenRatio } from "./screenRatio.svelte";
  import { sharpContext } from "./sharpCanvas";
  import { cellColor } from "./staffColor";
  import { loadStored, saveStored } from "./persist";
  import VolumeBox from "./VolumeBox.svelte";
  import { lengthLabel } from "./Toolbar.svelte";
  import { NOTE_LENGTHS, noteLengthOf, stepNoteLength, type NoteLength } from "./roll";
  import { tabArrowPlace } from "./place";
  import { notesBeside } from "./editNav";
  import { clipTracks } from "./multiTrack";
  import Icon from "./Icon.svelte";
  import { drawVolumeLane } from "./laneDraw";
  import { drawLaneSpans, drawTabSpans, spanTab } from "./spanDraw";
  import type { SpanMarks } from "./similarSpans";
  import { LaneGesture } from "./laneGesture.svelte";
  import { laneItems, type LaneTrack } from "./volumeLaneEdit";
  import { LANE_MAX, LANE_MIN, laneThickness, saveVolumeLane, volumeLane } from "./volumeLane.svelte";
  import LaneTrackPicker from "./LaneTrackPicker.svelte";
  import type { RollView } from "./roll";
  import { tabTint } from "./tabTint.svelte";
  import { padLengths, padPressed } from "./lengthPad";
  import { fretPadPrefs } from "./fretPadPrefs.svelte";
  import { tabEventPrefs } from "./tabEventPrefs.svelte";
  import { scaledPx } from "./uiScaleNow.svelte";
  import { tupletPrefs } from "./tupletPrefs.svelte";
  import { TUPLET_PICK } from "./tuplet";
  import { nextTabAlign, parseTabAlign, TAB_ALIGN_ICON, TAB_ALIGN_LABEL, type TabAlign } from "./tabAlign";
  import { buttonName } from "./buttonName";
  import { buttonNamesOn } from "./labs.svelte";
  import { carryViewStart, type ViewMemory } from "./viewCarry";
  import { volumeLabels } from "./volumeLabels.svelte";
  import { labelFits, volumeLabelNotes } from "./volumeLabels";
  import { layoutTabMarks, tabEventsOf, tieLinks } from "./tabMarks";
  import { labs } from "./labs.svelte";
  import { noteSymbolsOn, symbolsOf } from "./noteSymbols.svelte";
  import { drawTabSymbols } from "./tabSymbols";
  import { fretBoxLeft, fretCenter, layoutTabEvents, rulerRelease, TAB_RULER, TAB_RULER_BASELINE, TAB_RULER_FONT, tabEventAction, tabEventBottom, tabEventRowH, tabEventAt, tabEventRow, tabEventText, tabMarkerText, tabTop, tabWaveTop, tabZone, type TabEventRow, type TabEventSpot } from "./tabEvents";
  import { chordSpotAt, chordTextWidth, drawChordRow, fitChordRow } from "./chordRow";
  import { chordDown, chordHover, type ChordRowView } from "./chordRow.svelte";
  import { drawVoiceEarly, drawVoiceMark, earlyText, shownVoiceMarks, type VoiceMark, type VoiceMarks } from "./voiceMarks";
  import { voiceTips } from "./voiceHover.svelte";
  import ChordRowHint from "./ChordRowHint.svelte";
  import { isDoubleTap, layoutMemoRow, memoDotSplit, memoSpotAt, TRACK_DOT, type MemoSpot } from "./memoRow";
  import { drawWaveStrip, noteStarts, WAVE_SIZE } from "./waveDraw";
  import type { CutPlan } from "./referenceCut";
  import { CUT_LABEL_BOX, cutLabelAt, labelMeasure, waveCuts } from "./referenceCutMarks";
  import { wholeToSecondsFn, type Peaks } from "./waveform";
  import { memoLabelText, shownTempo, snapNearest, visibleTime, type EventKind, type EventLabel } from "./roll";
  import { firstVisibleCell, followPlayhead, followStart, PLAYHEAD_FOLLOW_HOLD_MS, revealRowScroll, revealStart } from "./tabFollow";
  import { arrowGoesToApp, editPicked, gluePicked, notesInRange, placeLayers, pruneSelection, scalePicked, selectionRange, tiePicked, type TrackChanges } from "./tabSelect";
  import { carryLayer, noteClipboard, withGame } from "./noteClipboard.svelte";
  import type { MergeMarks } from "./mergeReport";
  import { drawTabBands } from "./mergeTechnique";
  import { rulerTicks, tabCellAt } from "./tabGrid";
  import LooseMarks from "./LooseMarks.svelte";
  import { loosePins, type PlacedPin } from "./looseLength";
  import { looseView } from "./looseView.svelte";
  import type { RecordSource } from "./rollRecord";

  interface Props {
    song: Song;
    /** MIDI 건반 녹음 중 친 음 (격자에 맞춘 것). 넣기 전 미리 보기라 곡과 따로 녹음 색 숫자로 그린다 */
    /** 화음 병합 칸이 열려 있는 동안: 빠질 음(경고 색 점선 테)과 끝이 줄어들 음(오른쪽 끝 경고 색 선) */
    mergeMarks?: MergeMarks | undefined;
    /** 연주 누락음 표시 (voiceMarks.ts) */
    voiceMarks?: VoiceMarks | undefined;
    /** 비슷한 구간 찾기의 표시 (실험실) */
    spans?: SpanMarks | undefined;
    /** 번호로만 아는 악기의 실제 악기 (접혀 나는 음 표시를 재생과 같은 음역으로) */
    canonicalOf?: CanonicalOf | undefined;
    ghost?: readonly { readonly start: Rat; readonly dur: Rat; readonly pitch: number; readonly kind?: "placed" | "dropped" | "cleared" | "other"; readonly miss?: boolean | undefined }[];
    /** 두드려 넣고 높이를 아직 채우지 않은 음 */
    unfilled?: ReadonlySet<string> | undefined;
    /** 높이만 다시 넣기가 켜져 있으면 바꿀 음. 켜져 있는 동안 음을 누르면 그 음이 바꿀 음이 된다 (onrepitchaim) */
    repitchTarget?: ReadonlySet<string> | undefined;
    onrepitchaim?: ((trackId: string, note: Note) => void) | undefined;
    /** 높이만 다시 넣기에서 프렛을 눌렀다: 바꿀 높이. replace는 두 자리 프렛의 둘째 숫자일 때 방금 바꾼 음, stamp는 줄을 적는다. 바꾼 음 id를 돌려준다 */
    onrepitch?: ((pitch: number, replace: string | undefined, stamp: (notes: Note[], ids: ReadonlySet<string>) => Note[]) => string | undefined) | undefined;
    /** 건반 녹음 구간 띠 */
    bands?: readonly RecordBand[] | undefined;
    /** 악보책 예상 분할 위치 (보기 메뉴, 피아노롤과 같은 표시) */
    books?: readonly BookMark[] | undefined;
    /** 자르는 자리의 이름표를 눌렀다 */
    onbook?: ((mark: BookMark) => void) | undefined;
    /** 쓸 수 없는 나눌 자리 마커 id (흐리게 그린다) */
    deadCuts?: ReadonlySet<string> | undefined;
    /** 이 키가 앱의 옥타브 올리기·내리기 명령인지 (키 설정을 따른다). 고른 음이 있으면 타브가 먹지 않고 앱에 넘긴다 */
    octaveKey?: (e: KeyboardEvent) => boolean;
    /** 원곡 파형 띠 (피아노롤과 같은 값). offset = 원곡 어긋남(초, 원곡이 늦으면 양수). cuts = 구운 원곡의 조각 목록 (실험실 원곡 다듬기) */
    wave?: { readonly peaks: Peaks; readonly offset: number; readonly cuts?: CutPlan | undefined } | undefined;
    /** 파형 띠의 조각 이름을 눌렀을 때 (원곡 다듬기 창을 그 조각을 고른 채 연다) */
    oncutpiece?: ((id: string) => void) | undefined;
    /** 파형 띠의 빈 곳을 끌어 원곡을 옮겼을 때 새 어긋남(초) */
    onwaveoffset?: ((seconds: number) => void) | undefined;
    /** 이 트랙의 연주자가 가진 트랙을 모두 모아 보여 준다 */
    activeTrackId: string | undefined;
    tuning: TabTuning;
    playhead: number | undefined;
    onunplayable?: (count: number) => void;
    /** 격자: 온음표의 1/division. 타브 커서가 이 칸씩 움직인다 */
    division: number;
    /** 넣는 음 길이. 없으면 격자 한 칸 */
    noteDur?: Rat;
    /** 새 음 길이 고르기 (숫자판에서도 바꿀 수 있게). noteDur은 이 값으로 정해진다 */
    noteLength?: NoteLength;
    /** 고를 수 있는 새 음 길이 (게임 한도로 거른 목록, lengthsFor). 게임 음길이 한도 (+/− 키) */
    noteLengths?: readonly NoteLength[];
    lengthLimit?: LengthLimit;
    onnotelength?: (length: NoteLength) => void;
    /** 정해 둔 잇단음 길이 ("20"). 설정에서 켜면 음표 입력판에 단추로 둔다 */
    tupletLength?: NoteLength | undefined;
    /** 새 음 → 잇단음…: 잇단음 정하기 창을 연다 */
    ontuplet?: () => void;
    /**
     * 타브에서 음을 넣거나 지울 때 (실행 취소 한 칸). digit: 프렛 숫자 입력이면 "first", 두 자리 프렛의 둘째 숫자가
     * 첫 숫자로 넣은 음을 바꾸는 것이면 "join" (앱이 앞 칸과 묶어 12 같은 두 자리 프렛도 실행 취소 한 번이 되게 한다)
     */
    onedit?: (changes: TabEdit["changes"], label: string, digit?: "first" | "join") => void;
    /** 빈 트랙이 없어 이 악보에 트랙을 더해 음을 넣을 때 (실행 취소 한 칸). digit은 onedit과 같다 */
    onnewtrack?: (track: NonNullable<TabEdit["newTrack"]>, label: string, digit?: "first" | "join") => void;
    /** 악보 트랙이 한도까지 차서 화음 음을 더 넣지 못했을 때 */
    onfull?: (limit: number) => void;
    /** 이 악보가 가질 수 있는 트랙 수 (게임 한도) */
    maxTracks?: number;
    /** 새로 넣는 음의 v (없으면 이어받기). 숫자판에서 바꾼다 */
    volume?: number | undefined;
    volumeRange: { readonly min: number; readonly max: number };
    /** 넣은 음 높이를 들려준다 */
    onpreview?: (pitch: number) => void;
    /** 트랙 id → 화면 색 (음량 레인) */
    colors?: ReadonlyMap<string, string> | undefined;
    /** 잠근 트랙 (음량 레인에서 바꾸지 않는다) */
    locked?: ReadonlySet<string> | undefined;
    /** 음량 레인에 고른 트랙과 같이 그릴 트랙, 멜로디 트랙 (피아노롤과 같다) */
    laneTrackIds?: readonly string[] | undefined;
    /** 음량 레인에 같이 그릴 트랙 넣고 빼기·모두 빼기 (레인의 트랙 고르기 판) */
    onlanetoggle?: ((trackId: string) => void) | undefined;
    onclearlane?: (() => void) | undefined;
    melodyIds?: ReadonlySet<string> | undefined;
    /** 보기 → 타브 숫자판: 켜면 마우스로 지판을 눌러도 프렛 숫자판을 연다 (끄면 터치·펜에서만) */
    padByMouse?: boolean;
    /** 위쪽 템포·박자 줄을 두 번 누르거나(터치·펜은 길게) 그 글자를 눌러 템포·박자 창을 연다 (피아노롤 이벤트 줄과 같은 모양) */
    /** 템포·마커 창 열기. work는 이 보기를 만든 보기 세대 (곡을 다시 연 뒤 옛 보기가 늦게 보낸 요청을 앱이 버리게) */
    onevent?: ((request: { label?: EventLabel; kind: EventKind; at: Rat; work?: number | undefined }) => void) | undefined;
    /** 메모 줄: 마디 번호 줄 위에 작업 메모만 보이는 줄. 켜면 메모는 변속 줄에서 빠진다 */
    memoRow?: boolean;
    /** 화음 이름 줄 (실험실 chordRow, 피아노롤과 같은 이름): 변속 줄과 파형 띠 아래, 첫 줄 위. 없으면 줄도 없다 */
    chords?: ChordRowView | undefined;
    /** 메모 줄에서 메모를 끌어 옮겼을 때 (피아노롤 이벤트 옮기기와 같은 콜백) */
    oneventmove?: ((label: EventLabel, to: Rat) => void) | undefined;
    /** 메모 줄 빈 곳을 두 번 누르거나(터치는 길게) 오른쪽 클릭했을 때: 그 자리에 메모 넣기 */
    onmemoadd?: ((at: Rat) => void) | undefined;
    /**
     * 앱의 자리 (자리 하나, lib/place.ts). 타브 커서의 시간은 늘 이 자리다: 앱이 자리를 옮기면(마디 번호 줄, 일시정지, MML 캐럿,
     * [그 자리로], 이동 명령) 타브 커서가 같은 줄에서 그 시간으로 간다. 없으면 커서 칸도 없다
     */
    place?: Rat | undefined;
    /** 타브에서 커서 자리를 옮겼을 때 (칸 누르기·화살표·숫자 넣고 넘어가기·숫자판 닫기): 앱이 자리로 삼는다. 커서를 지웠으면 undefined */
    oncursor?: ((at: Rat | undefined) => void) | undefined;
    /** 여러 트랙에 붙이기: 있는 트랙의 바뀐 음과 이 악보에 더할 새 트랙의 음 (실행 취소 한 칸) */
    /** 붙였으면 true (검사가 거절하거나 잠근 트랙이면 false: 고르기·커서를 옮기지 않는다) */
    onlayers?: ((changes: TrackChanges, added: Note[][], playerId: string, label: string) => boolean) | undefined;
    /** 붙여넣기·복제에서 층을 순서대로 놓지 못했을 때: 다른 트랙에 놓은 층 수, 더한 트랙 수, 잠근 트랙을 피했는지 */
    onpastenotice?: ((info: { moved: number; added: number; avoidedLocked: boolean }) => void) | undefined;
    /** 재생 위치 (온음표 단위, 피아노롤과 같은 값). 없으면 곡 처음부터 */
    playCursor?: number | undefined;
    /** 반복 구간 (피아노롤과 같은 값) */
    loop?: readonly [number, number] | undefined;
    /** 마디 번호 줄을 눌렀다 뗀 자리: 재생 위치 (재생 중이면 거기서 이어 재생) */
    onseek?: ((time: number) => void) | undefined;
    /** 재생 위치를 바꾸거나 지운다 (구간 앞, 재생 위치 위를 다시 누름) */
    onplaycursor?: ((time: number | undefined) => void) | undefined;
    /** 마디 번호 줄을 끌어 정한 반복 구간 */
    onloop?: ((range: readonly [number, number] | undefined) => void) | undefined;
    /** 반복 구간 긋기 단추를 켰는지: 펜·손가락은 이것을 켰을 때만 마디 번호 줄을 끌어 반복 구간을 정한다 (마우스는 늘) */
    loopDraw?: boolean;
    /** 보기 → 커서 따라가기: 키보드·숫자판으로 커서가 화면 밖으로 나가면 화면을 넘긴다 */
    followCursor?: boolean;
    /** 보기를 바꾸기 전에 보던 자리와 지난번 타브 확대·커서 (만들 때 한 번만 읽는다) */
    memory?: ViewMemory | undefined;
    /** 보던 자리·확대·커서가 바뀔 때 (보기를 바꿨다 돌아와도 이어 보게 앱이 기억한다) */
    onmemory?: ((place: NonNullable<ViewMemory["place"]>, tab: NonNullable<ViewMemory["tab"]>, work: number | undefined) => void) | undefined;
    /** 이 보기를 만든 보기 세대(곡을 열 때마다 늘어나는 번호). 만들 때 한 번 읽어 onmemory에 함께 돌려준다 (곡을 연 뒤 옛 보기의 알림을 앱이 버리게) */
    work?: number | undefined;
    /** 지판 위치(위·가운데·아래)가 바뀔 때 (PC 위 도구줄 단추가 쓴다) */
    onalign?: ((align: TabAlign) => void) | undefined;
    /** 알림 글 (기호로 묶인 음에 할 수 없는 일의 까닭) */
    onnotice?: ((text: string) => void) | undefined;
    /** 숫자판 점 단추 (앱의 점 붙이기·떼기 명령과 같다) */
    ondot?: (() => void) | undefined;
    /** 트랙 수 한도 때문에 붙이지 못했을 때 (아무것도 붙이지 않았다) */
    onpastefull?: ((limit: number) => void) | undefined;
    /** 테마·강조색이 바뀌면 달라지는 값. 캔버스는 그릴 때만 CSS 색을 읽으니 이것으로 다시 그린다 (피아노롤과 같다) */
    themeKey?: string;
    /** 원곡 세기 안내선 (실험실, 원곡을 불러온 곡에서만 있다): 구간 [from, to)로 맞춘 사슬 첫 음 id → 목표 v. 없으면 안내선 단추도 숨는다 */
    loudnessGuide?: ((range: readonly [number, number]) => ReadonlyMap<string, number>) | undefined;
    /** 롤 녹화 중: 커서·고르기·마우스 칸·반복 구간 띠·파형 띠를 그리지 않는다 (영상에 편집 표시가 들어가지 않게) */
    recording?: boolean;
    /** 고르기 켬 (숫자판·도구 줄 고르기 단추가 같은 값을 본다): 켜 두면 커서를 옮기는(지판을 누르는) 동안 범위가 넓어진다 */
    selecting?: boolean;
    /** 화음 입력 (숫자판·도구 줄 화음 단추): 켜 두면 프렛을 눌러도 다음 칸으로 넘어가지 않고 줄만 바꿔 같은 칸에 쌓는다 (→로 넘어간다) */
    padChord?: boolean;
  }

  let { song, canonicalOf, mergeMarks, voiceMarks, spans, ghost = [], unfilled, repitchTarget, onrepitchaim, onrepitch, bands, books, onbook, deadCuts, themeKey = "", octaveKey, wave, onwaveoffset, oncutpiece, activeTrackId, tuning, playhead, onunplayable, division, noteDur, noteLength, noteLengths = NOTE_LENGTHS, tupletLength, ontuplet, lengthLimit, onnotelength, onedit, onnewtrack, onfull, maxTracks = Infinity, onpreview, volume = $bindable(), volumeRange, colors, locked, laneTrackIds, onlanetoggle, onclearlane, melodyIds, padByMouse = false, onevent, chords, memoRow = false, oneventmove, onmemoadd, place, oncursor, onlayers, onpastenotice, onpastefull, onnotice, ondot, onalign, memory, onmemory, work, followCursor = true, playCursor, loop, loopDraw = false, onseek, onplaycursor, onloop, loudnessGuide, recording = false, selecting = $bindable(false), padChord = $bindable(false) }: Props = $props();

  // 위쪽에 마디 번호 줄과 변속 줄 두 칸(위 칸 템포, 아래 칸 박자·마커), 원곡이 있으면 그 아래 파형 띠를 두고 그 아래에 첫 줄
  // 숫자판을 띄운 동안은 지판 자리를 위해 띠를 숨긴다 (도구 띠를 숨기는 것과 같은 규칙)
  const waveShown = $derived.by(() => !!wave && !padOpen);
  /** 실험실: 확대·글자 크기 단추에 올리면 이름표 */
  const names = $derived(buttonNamesOn());
  /** 변속 줄 글자 크기 (설정 → 화면). 칸 높이와 그 아래 파형 띠·첫 줄 자리도 따라 바뀐다 */
  const eventFont = $derived(scaledPx(tabEventPrefs.font));
  /** 메모 줄 높이 (메모 줄, 끄면 0): 변속 줄 한 칸 + 2px. 마디 번호 줄은 그 아래부터 */
  const MEMO = $derived(memoRow ? tabEventRowH(eventFont) + 2 : 0);
  /** 마디 번호 줄 아래 끝 (메모 줄 + 마디 번호 줄 두께). 마디 번호 줄 두께는 변속 줄 글자처럼 화면 배율을 따른다 */
  const RULER = $derived(MEMO + scaledPx(TAB_RULER));
  const EVENT_BOTTOM = $derived(tabEventBottom(eventFont, RULER));
  const WAVE_TOP = $derived(tabWaveTop(eventFont, RULER));
  /** 화음 이름 줄 두께(끄면 0)와 위쪽 끝. 변속 줄 한 칸과 같은 두께 */
  const CHORD = $derived(chords ? tabEventRowH(eventFont) : 0);
  const CHORD_TOP = $derived.by(() => (waveShown ? WAVE_TOP + WAVE_SIZE : EVENT_BOTTOM));
  const TOP = $derived.by(() => tabTop(waveShown, eventFont, RULER) + CHORD);
  /** 화음 이름 놓은 자리 (곡 전체, 배율이 바뀔 때만 다시 셈한다) */
  const chordFit = $derived.by(() => {
    if (!chords) return undefined;
    const font = eventFont;
    const version = fonts.loaded;
    return fitChordRow(chords.labels, pxPerWhole, (text) => chordTextWidth(text, font, version));
  });
  const inChordRow = (px: number, py: number) => CHORD > 0 && px >= LEFT && py >= CHORD_TOP && py < CHORD_TOP + CHORD;
  const chordUnder = (px: number) => chordFit && chordSpotAt(chordFit, start * pxPerWhole + px - LEFT - 3)?.label;
  // 줄 간격(타브 크기). 숫자 글자 크기도 같이 커진다. 이 브라우저에 기억한다
  const GAP_KEY = "mmlce.tabGap";
  let gap = $state(loadStored(GAP_KEY, (raw) => {
    const v = Number(raw);
    return Number.isFinite(v) && v >= 14 && v <= 44 ? v : 18;
  }));
  const fontPx = $derived(Math.round(Math.min(20, Math.max(11, gap * 0.62))));
  /** 줄 이름 칸 너비. 글자가 커져도 맨 앞(0박) 숫자가 줄 이름에 닿지 않게 같이 넓힌다 */
  const LEFT = $derived(Math.max(28, Math.round(fontPx * 2.2) + 6));
  function setGap(next: number) {
    gap = Math.min(44, Math.max(14, Math.round(next)));
    saveStored(GAP_KEY, String(gap));
  }
  /** 타브 크기 한 단계 (A+ = 1, A− = −1). 위 도구줄(PC)과 아래 도구 띠(터치)가 같이 쓴다 */
  export function resizeTab(step: 1 | -1) {
    setGap(gap + 3 * step);
  }
  // 지판 세로 위치(위·가운데·아래). 세로로 긴 화면에서 남는 높이가 있을 때만 쓰인다. 이 브라우저에 기억한다
  const ALIGN_KEY = "mmlce.tabAlign";
  let align = $state<TabAlign>(loadStored(ALIGN_KEY, parseTabAlign));
  // 지금 지판 위치를 앱에 알린다 (PC는 위 도구줄 단추가 이 값으로 글자·안내를 쓴다)
  $effect(() => {
    const now = align;
    untrack(() => onalign?.(now));
  });
  export function cycleAlign() {
    align = nextTabAlign(align);
    saveStored(ALIGN_KEY, align);
  }
  /** 가로(시간) 확대·축소. factor > 1이면 확대, 화면 가운데를 기준으로 */
  export function zoomTime(factor: number) {
    const mid = start + (width - LEFT) / pxPerWhole / 2;
    pxPerWhole = Math.min(2000, Math.max(40, pxPerWhole * factor));
    start = Math.max(0, mid - (width - LEFT) / pxPerWhole / 2);
  }
  /** 전체 보기: 곡 전체가 한 화면에 들어오게 가로 확대를 맞추고 처음부터 (가장 작게 해도 넘치면 그만큼만) */
  export function fitAll() {
    pxPerWhole = Math.min(2000, Math.max(40, (width - LEFT - 20) / Math.max(songEnd, 0.25)));
    start = 0;
  }
  let host: HTMLDivElement;
  let wrap: HTMLDivElement;
  // 녹화를 시작하고 마칠 때 캔버스를 새로 만들므로 $state (아래 {#key recording})
  let canvas: HTMLCanvasElement = $state()!;
  let width = $state(600);
  // 보기를 바꾸기 전 자리에서 시작한다 (만들 때 한 번만 읽는다). 시작 시간은 화면 폭을 안 뒤 재생 위치가 보이게 다시 맞춘다
  const carry = untrack(() => ({ place: memory?.place, tab: memory?.tab, cursor: playCursor, at: place, work }));
  let carryPending = !!carry.place;
  let start = $state(carry.place?.start ?? 0);
  let pxPerWhole = $state(carry.tab?.pxPerWhole ?? 220);

  const player = $derived(song.tracks.find((t) => t.id === activeTrackId)?.playerId);
  const tracks = $derived(song.tracks.filter((t) => t.playerId === player && !t.mute));
  // 시간 스크롤바 범위: 곡 끝 뒤로 화면 반 폭만큼 더
  const span = $derived((width - LEFT) / pxPerWhole);
  const songEnd = $derived(Math.max(0, ...tracks.flatMap((tr) => tr.notes.map((n) => toFloat(n.start) + toFloat(n.dur)))));
  const timeMax = $derived(Math.max(span, songEnd + span * 0.5));
  /** &로 이은 음 (이음줄·슬라이드). 규칙은 tabMarks.tieLinks */
  /**
   * 기호로 묶어 보기 (실험실): 만든 음을 묶은 모습. 그리기와 줄 배정은 drawTracks로 하고, 편집은 늘 실제 음(tracks)에 한다.
   * 묶은 음은 실제 음의 id를 쓰므로 id로 오간다
   */
  const symbols = $derived(noteSymbolsOn() ? symbolsOf(song) : undefined);
  const drawTracks = $derived.by(() => {
    if (!symbols || symbols.song === song) return tracks;
    const by = new Map(symbols.song.tracks.map((t) => [t.id, t]));
    return tracks.map((t) => by.get(t.id) ?? t);
  });
  /** 기호로 묶인 음이면 그 기호를 그린 음 id */
  const shownId = (id: string) => symbols?.ownerOf.get(id) ?? id;
  /** 고를 음: 기호 하나를 고르면 그 기호로 묶인 실제 음을 모두 */
  const grouped = (ids: Iterable<string>): Set<string> => (symbols ? withMembers(symbols, ids) : new Set(ids));
  /** 묶은 모습의 음 → 곡에 있는 실제 음 */
  function realNote(id: string | undefined): Note | undefined {
    if (id === undefined) return undefined;
    for (const tr of tracks) for (const n of tr.notes) if (n.id === id) return n;
    return undefined;
  }
  /** 묶은 모습의 음 */
  function shownNote(id: string): Note | undefined {
    for (const tr of drawTracks) for (const n of tr.notes) if (n.id === id) return n;
    return undefined;
  }
  /** 길이나 &를 그 음 하나로 바꿀 수 없는 기호인지 (꾸밈음은 본음이 따로 있어 괜찮다). 알리고 true */
  function lockedSymbol(note: Note): boolean {
    const m = symbols?.marks.get(shownId(note.id));
    if (!m || !(m.staccato || m.trill || m.tremolo || m.arpeggio)) return false;
    onnotice?.(t("ui.symbolsLocked"));
    return true;
  }
  const links = $derived(tieLinks(drawTracks.map((t) => t.notes)));
  /**
   * 벤딩 기록이 붙은 사슬 (첫 음 id → 칸 글자). 숫자는 벤딩 전 프렛: 첫 음 프렛에서 첫 음과 벤딩 전 높이의 차를 뺀다.
   * 기록과 달라진 사슬은 빠져 예전처럼 슬라이드로 보인다 (core bendMarks)
   */
  const tabBends = $derived(
    new Map(
      [...bendMarks(song)].map(([head, b]) => [
        head,
        { ids: b.ids, text: (fret: number) => (fret + b.baseOffset >= 0 ? bendTabText(b.shape, fret + b.baseOffset, b.semitones) : undefined) },
      ]),
    ),
  );
  /** 음 id → 트랙 id (여러 트랙을 모아 보일 때 숫자에 트랙 색을 칠한다) */
  const trackOf = $derived(new Map(tracks.flatMap((t) => t.notes.map((n) => [n.id, t.id] as const))));
  /** 접혀 나는 음: 숫자 위에 화살표 */
  const folds = $derived(foldedNotes(songProfile(song), song, tracks, canonicalOf));
  const events = $derived(tabEventsOf(drawTracks, tuning, links));
  /** 녹음 중 친 음의 줄·프렛 (곡 음과 따로 배정한다) */
  // 넣을 음만 숫자로 (빠질 음·비울 음은 피아노롤에서만 보인다)
  const ghostTab = (kind: "placed" | "other" | "miss") => {
    const mine = ghost.filter((n) => (kind === "miss" ? n.kind === "dropped" && n.miss : (n.kind ?? "placed") === kind));
    return mine.length === 0 ? [] : assignTab(mine.map((n, i) => ({ id: `ghost${i}`, start: n.start, dur: n.dur, pitch: n.pitch, vol: 0, tie: "none" as const })), tuning);
  };
  const ghostEvents = $derived(ghostTab("placed"));
  /** 마우스를 올려 본 다른 녹음 (흐리게) */
  const otherEvents = $derived(ghostTab("other"));
  /** 두드려 넣기에서 있던 음과 겹쳐 넣지 못한 두드림 (그 자리에 ×) */
  const missEvents = $derived(ghostTab("miss"));
  /** 비슷한 구간 찾기에서 들어올 음의 줄·프렛: 원본 음이 그려진 줄을 따른다 */
  const spanNotes = $derived.by(() => {
    if (!spans || spans.incoming.length === 0) return [];
    const wanted = new Map(spans.incoming.flatMap((n) => (n.sourceId ? [[shownId(n.sourceId), n.sourceId] as const] : [])));
    const strings = new Map(events.flatMap((e) => e.notes.flatMap(({ note, at }) => (at && wanted.has(note.id) ? [[wanted.get(note.id)!, at.string] as const] : []))));
    return spanTab(spans, tuning, strings, new Set(tracks.map((tr) => tr.id)));
  });

  /**
   * 타브 커서: 시간과 줄(1 = 가장 높은 줄). 시간은 앱의 자리(place) 그대로이고, 타브가 따로 기억하는 것은 줄뿐이다.
   * 자리가 없으면 커서 없이 시작하고, 키를 누르면 그때 화면에 보이는 첫 칸에 만든다 (onkeydown. 그것이 곧 앱의 자리가 된다)
   */
  let cursor = $state.raw<{ at: Rat; string: number } | undefined>(carry.at ? { at: carry.at, string: carry.tab?.string ?? 1 } : undefined);
  /** 마지막으로 쓴 커서 줄 (자리가 잠깐 없어졌다 다시 생겨도 같은 줄에) */
  let lastString = untrack(() => cursor?.string ?? carry.tab?.string ?? 1);
  // 타브에서 옮긴 커서 자리를 앱에 알린다 (앱의 자리가 된다). 앱이 옮긴 자리를 따라온 것이면 앱은 그대로 둔다
  $effect(() => {
    const at = cursor?.at;
    if (cursor) lastString = cursor.string;
    untrack(() => oncursor?.(at));
  });
  // 앱이 자리를 옮기면 커서가 같은 줄에서 그 시간으로 간다. 자리가 없어지면 커서 칸도 없다
  $effect(() => {
    const at = place;
    untrack(() => {
      if (at === undefined) {
        if (cursor) cursor = undefined;
      } else if (!cursor || cmp(cursor.at, at) !== 0) cursor = { at, string: cursor?.string ?? lastString };
    });
  });
  // 사라질 때(곡을 다시 열거나 피아노롤로 바꿀 때) 길게 누르기 타이머를 지운다 (옛 곡 자리로 창이 열리지 않게). 자리는 앱의 것이라 그대로 둔다
  onMount(() => () => {
    cancelBandPress();
    dropPress();
    endPadGuard();
  });

  // 보던 자리·확대·커서를 앱에 알린다 (휠·스크롤바·확대·따라가기 등 어느 길로 바뀌어도)
  $effect(() => {
    const place = { start, span: (width - LEFT) / pxPerWhole };
    const tab = { pxPerWhole, string: cursor?.string ?? lastString };
    untrack(() => onmemory?.(place, tab, carry.work));
  });

  // 커서 따라가기: 커서 자리가 바뀔 때만 (휠·끌기로 굴린 화면은 되돌리지 않는다). 커서를 옮기는 모든 길(방향키·Shift+방향키·
  // 숫자판·프렛 입력 뒤 넘어가기·붙여넣기)이 이 한 곳을 지난다. 마우스로 누르거나 끌어 놓은 커서는 이미 보이는 자리이고,
  // 누르는 동안 화면이 움직이면 끌기·고르기가 어긋나므로 따라가지 않는다. 재생 중에는 재생선 따라가기가 먼저다
  // 되살린 커서로는 따라가지 않는다 (앞 보기에서 넘긴 자리를 지킨다)
  let followedAt: Rat | undefined = carry.at;
  /**
   * 규칙: 커서 자리에 쓰는 편집(숫자·지우기·잇기·길이·점·자르기·붙이기)이 적용되기 전에 커서 칸은 화면에 보여야 한다.
   * 안 보이면 화면을 바로 옮긴다. 커서를 만든 길과 커서 따라가기 설정·재생 중인지와 상관없이 지킨다
   */
  function ensureCursorVisible() {
    if (!cursor) return;
    const note = noteAtCursor();
    const from = toFloat(cursor.at);
    const to = note ? toFloat(note.start) + toFloat(note.dur) : from + 1 / division;
    const next = revealStart(from, to, start, (width - LEFT) / pxPerWhole, timeMax);
    // 편집으로 화면을 옮겼으면 재생선 따라가기를 잠깐 쉰다 (옮긴 화면을 바로 재생선 쪽으로 되돌리지 않게)
    if (next !== start) playheadHoldUntil = performance.now() + PLAYHEAD_FOLLOW_HOLD_MS;
    start = next;
    // 세로: 타브를 크게 해 지판이 칸보다 크면 커서 줄이 세로 스크롤 밖일 수 있다 (숫자판 열림과 상관없이)
    revealCursorRow();
  }
  /** 커서 줄이 지판 칸 안에 세로로 보이게 굴린다 */
  function revealCursorRow() {
    if (!cursor || !wrap) return;
    // 캔버스 위 여백(지판 위치)도 더한다
    const top = (canvas?.parentElement?.offsetTop ?? 0) + TOP + (cursor.string - 1) * gap - fontPx;
    wrap.scrollTop = revealRowScroll(top, top + fontPx * 2, wrap.scrollTop, wrap.clientHeight);
  }
  /** 앱 명령(템포·마커·박자·아르페지오)이 타브 커서 자리를 쓰기 전에 부른다: 커서 칸을 화면에 보이게 한다 */
  export function revealCursor() {
    ensureCursorVisible();
  }
  /** 타브 커서를 그 시각으로 옮긴다 (줄은 그대로, 커서가 없었으면 마지막에 쓴 줄). 앱이 자리를 옮긴 뒤 바로 보이게 할 때 */
  export function moveCursorTo(at: Rat) {
    cursor = { at, string: cursor?.string ?? lastString };
  }
  /** 보이는 시작 시간만 옮긴다 (곡 전체 미니맵). 커서와 고른 음은 그대로 */
  export function showTime(time: number) {
    start = Math.max(0, time);
  }
  /** 화면을 곡 처음으로 (⏮: 자리가 없어 커서 칸은 없다) */
  export function showSongStart() {
    start = 0;
  }
  /** 이 시각(performance.now, ms)까지 재생선 따라가기를 쉰다 */
  let playheadHoldUntil = 0;
  /** 마우스·손가락으로 커서를 놓았다 (다음 한 번은 따라가지 않는다) */
  let placedByPointer = false;
  $effect(() => {
    const at = cursor?.at;
    const on = followCursor;
    untrack(() => {
      const changed = at !== undefined && (followedAt === undefined || cmp(at, followedAt) !== 0);
      followedAt = at;
      const byPointer = placedByPointer;
      placedByPointer = false;
      if (!on || !changed || byPointer || playhead !== undefined || at === undefined) return;
      const note = noteAtCursor();
      const from = toFloat(at);
      const to = note ? toFloat(note.start) + toFloat(note.dur) : from + 1 / division;
      start = followStart(from, to, start, (width - LEFT) / pxPerWhole, timeMax);
    });
  });

  /** 고른 음 id (보이는 모든 트랙의 음). 편집 메뉴·단축키 명령이 이 음에 쓰인다 */
  let selected = $state.raw<ReadonlySet<string>>(new Set());
  /** 고르기 범위의 시작 자리 (Shift+←/→, Shift+누르기·끌기, 숫자판 고르기). 없으면 범위를 넓히는 중이 아니다 */
  let anchor: Rat | undefined;
  /** Shift+끌기로 고르는 중 */
  let dragSelect = false;
  /** 시작 자리에서 head 칸까지 시간 범위 안에 시작하는 음을 모두 고른다 */
  function selectTo(head: Rat) {
    anchor ??= head;
    const [from, to] = selectionRange(anchor, head, rat(1, division));
    selected = grouped(notesInRange(drawTracks, from, to));
  }
  function clearSelection() {
    anchor = undefined;
    selecting = false;
    if (selected.size > 0) selected = new Set();
  }
  // 곡이 바뀌어(지우기·실행 취소 등) 사라진 음은 고르기에서 뺀다
  $effect(() => {
    const now = untrack(() => selected);
    const pruned = pruneSelection(now, tracks);
    if (pruned !== now) selected = pruned;
  });
  /** 숫자판·도구 줄 고르기 단추. 커서가 없으면 켜만 두고, 처음 누른 칸부터 고른다 */
  export function toggleSelecting() {
    if (selecting) {
      // 끄면 범위 넓히기만 멈춘다 (고른 음은 남겨 지우기 등에 쓴다)
      selecting = false;
      anchor = undefined;
      return;
    }
    selecting = true;
    if (!cursor) return;
    anchor = cursor.at;
    selectTo(cursor.at);
  }
  let digits = "";
  /** 숫자 키로 마지막에 넣은(바꾼) 음. 두 자리 프렛의 둘째 숫자가 이 음을 바꾼다 (typeFretDigit) */
  let lastFretNote: DigitNote | undefined;
  let digitsTimer: ReturnType<typeof setTimeout> | undefined;

  /** 커서 자리에서 그 줄에 놓인 음 */
  function noteAtCursor(): Note | undefined {
    if (!cursor) return undefined;
    const c = cursor;
    const e = events.find((x) => cmp(x.start, c.at) === 0);
    return realNote(e?.notes.find((x) => x.at?.string === c.string)?.note.id);
  }

  /**
   * 커서 음, 없으면 그 줄에 괄호로 보이는 이어 울리는 음(같은 높이로 &로 이은 뒷음). 타브 배정은 이어 울리는 음을
   * 빼고 하므로 noteAtCursor로는 못 찾는다. 길이 바꾸기에 쓴다
   */
  function lengthNoteAtCursor(): Note | undefined {
    const direct = noteAtCursor();
    if (direct || !cursor) return direct;
    const c = cursor;
    for (const track of tracks) {
      const notes = [...track.notes].sort((a, b) => cmp(a.start, b.start));
      const k = notes.findIndex((n) => cmp(n.start, c.at) === 0);
      if (k < 0) continue;
      let j = k;
      while (j > 0) {
        const prev = notes[j - 1]!;
        if (prev.tie !== "next" || prev.pitch !== notes[j]!.pitch || cmp(add(prev.start, prev.dur), notes[j]!.start) !== 0) break;
        j--;
      }
      if (j === k) continue;
      const head = notes[j]!;
      const e = events.find((x) => cmp(x.start, head.start) === 0);
      if (e?.notes.some((x) => x.note.id === head.id && x.at?.string === c.string)) return notes[k];
    }
    return undefined;
  }

  function apply(edit: TabEdit, label: string, string?: number, digit?: "first" | "join") {
    if (edit.full) {
      onfull?.(maxTracks);
      return;
    }
    if (edit.changes.length === 0 && !edit.newTrack) return;
    // 고른 줄은 음에 적는다 (Note.tabString): 곡과 함께 저장되고, 되돌리기·보기 전환·다시 열기에도 남는다
    // 바뀌는 트랙의 다른 음은 지금 보이는 줄에 묶는다: 새 음 때문에 앞 음이 다른 줄로 옮겨 가지 않게
    const id = edit.noteId;
    const shown = shownStrings(events);
    const stamp = (notes: readonly Note[]): Note[] =>
      pinShownStrings(notes, shown).map((n) => (id && string !== undefined && n.id === id && n.tabString !== string ? { ...n, tabString: string } : n));
    if (edit.newTrack) onnewtrack?.({ ...edit.newTrack, notes: stamp(edit.newTrack.notes) }, label, digit);
    else onedit?.(edit.changes.map((c) => ({ ...c, notes: stamp(c.notes) })), label, digit);
  }

  /**
   * 커서 자리에 프렛 음을 넣는다. 돌려주는 값은 그 자리 음의 실제 길이(다음 칸으로 넘길 만큼),
   * 넣지 못했으면(한도 거절 등) undefined. 이미 있는 음 위에 치면 높이만 바꾸고 길이는 그대로다
   * (기타 프로처럼 프렛만 고친다. 길이는 새 음 고르기·+/−로 바꾼다)
   */
  function enterFret(fret: number, replaceId?: string): Rat | undefined {
    lastFretNote = undefined;
    if (!cursor || !activeTrackId || fret > tuning.maxFret || cursor.string > tuning.strings.length) return undefined;
    const pitch = tuning.strings[cursor.string - 1]! + tuning.capo + fret;
    // 트랙 수 한도는 음소거한 트랙도 센다 (타브에는 안 보여도 악보 자리는 차지한다)
    const scoreTracks = song.tracks.filter((t) => t.playerId === player).length;
    const room = Math.max(0, maxTracks - (scoreTracks - tracks.length));
    // 두 자리 프렛의 둘째 숫자면 첫 숫자로 만든 그 음을 바꾼다 (화음 배정으로 다른 줄에 그려져 있어도)
    const byId = replaceId ? tracks.flatMap((t) => t.notes).find((n) => n.id === replaceId) : undefined;
    const replace = byId ?? noteAtCursor();
    const dur = noteDur ?? rat(1, division);
    const group = replace && symbols?.members.get(replace.id);
    const symbol = replace && symbols?.marks.get(replace.id);
    if (group && replace && (symbol?.trill || symbol?.tremolo || symbol?.graces)) {
      // 트릴·트레몰로, 꾸밈음이 붙은 음: 묶인 음 모두를 같은 만큼 옮긴다 (하나만 옮기면 기호가 풀린다)
      const by = pitch - (shownNote(replace.id)?.pitch ?? replace.pitch);
      const ids = new Set(group);
      if (group.some((id) => (realNote(id)?.pitch ?? 0) + by > 127 || (realNote(id)?.pitch ?? 0) + by < 0)) return undefined;
      const string = cursor.string;
      const changes = editPicked(tracks, ids, (n) => ({ ...n, pitch: n.pitch + by, tabString: string }), tuning, songJoins(song));
      lastFretNote = { id: replace.id, at: cursor.at, string };
      apply({ changes, noteId: replace.id }, "타브 입력", undefined, byId ? "join" : "first");
      onpreview?.(pitch);
      if (changes.some((ch) => locked?.has(ch.trackId))) return undefined;
      return shownNote(replace.id)?.dur ?? replace.dur;
    }
    const edit = placeTabNote(song, tracks.map((t) => t.id), activeTrackId, cursor.at, dur, pitch, replace, volume, room);
    if (edit.full) {
      apply(edit, "타브 입력");
      return undefined;
    }
    // 둘째 숫자가 첫 숫자로 넣은 음을 바꾸는 것이면 앞 칸과 한 칸으로 묶게 알린다
    apply(edit, "타브 입력", cursor.string, byId ? "join" : "first");
    if (edit.noteId) lastFretNote = { id: edit.noteId, at: cursor.at, string: cursor.string };
    onpreview?.(pitch);
    // 잠근 트랙이면 앱이 곡을 바꾸지 않으므로 커서도 넘기지 않는다
    if (edit.changes.length > 0 && edit.changes.every((ch) => locked?.has(ch.trackId))) return undefined;
    return (replace && shownNote(replace.id)?.dur) ?? replace?.dur ?? dur;
  }

  // 두 손가락 집기(아이패드 등): 가로로 벌리면 확대·축소, 가운데를 따라 옮긴다
  const pinch = new Pinch();
  let pinchStart: { pxPerWhole: number; start: number } | undefined;
  /** 펜 모드(실험실 펜 입력)에서 손가락 하나로 시간 축을 옮기는 중 (세로는 브라우저 스크롤). 지판과 음량 레인이 같이 쓴다 */
  let fingerPan: { id: number; x0: number; start0: number } | undefined;
  /** 손바닥으로 보고 버린 터치 (떼기까지 움직임도 받지 않는다) */
  const dropped = new Set<number>();
  /** 옮기던 손가락을 뗄 때까지 버린다 (펜이 닿았을 때) */
  function dropPan() {
    if (!fingerPan) return;
    dropped.add(fingerPan.id);
    pinch.forget(fingerPan.id);
    fingerPan = undefined;
  }
  /** 손가락 옮기기: 누른 자리에서 가로로 옮긴 만큼 시간 축을 민다 */
  function panTo(e: PointerEvent): boolean {
    if (!fingerPan || fingerPan.id !== e.pointerId) return false;
    start = Math.max(0, fingerPan.start0 - (e.clientX - fingerPan.x0) / pxPerWhole);
    return true;
  }

  function point(e: PointerEvent): [number, number] {
    const rect = canvas.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }

  /** 그린 변속 글자 자리 (그릴 때마다 새로). 누를 때 이걸로 찾는다 */
  let eventSpots: TabEventSpot[] = [];
  /** 위쪽 변속 줄의 몇째 칸인지 (0 템포, 1 박자·마커. 첫 줄 숫자 칸과 겹치면 글자 위만. 첫 줄을 누르는 자리는 남긴다) */
  const eventRowAt = (px: number, py: number) => tabEventRow(eventSpots, px, py, TOP, fontPx, eventFont, RULER);
  /** 템포 글자 위에 올렸을 때 보이는 안내 */
  let eventHover = $state<TabEventSpot | undefined>(undefined);
  /** 마커 글자의 전체 이름 (줄여 쓴 글자 대신 안내에 보인다) */
  const markerName = (spot: TabEventSpot) => song.markers.find((m) => m.id === spot.id)?.label ?? spot.text;
  /** 변속 줄 빈 자리 위의 칸 (위 칸은 두 번 눌러 템포, 아래 칸은 마커를 넣는다는 안내) */
  let bandHover = $state<TabEventRow | undefined>(undefined);
  /** 마디 번호 줄 위인지 (누르는 곳 안내) */
  let rulerHover = $state(false);
  /** 마우스를 올린 지판 칸: 누르면 커서가 놓일 칸·줄 (옅은 점선 네모로 미리 보인다. 마우스만) */
  let hoverCell = $state.raw<{ at: Rat; string: number } | undefined>(undefined);
  /** 마디 번호 줄을 누르고 끄는 중: [누른 자리, 지금 자리] (격자에 맞춘 시간) */
  let marking = $state.raw<[number, number] | undefined>(undefined);
  /**
   * 이번 마디 번호 줄 누르기가 끌어서 반복 구간을 만들 수 있는지. 펜·손가락은 반복 구간 긋기 단추를 켰을 때만:
   * 아이패드에서 펜으로 누를 때 조금만 미끄러져도 반복 구간이 생겼다. 못 만들면 끌어도 누른 자리가 재생 위치
   */
  let markLoop = false;
  const rulerTime = (px: number) => toFloat(snapNearest(Math.max(0, start + (px - LEFT) / pxPerWhole), division));
  /**
   * 파형 띠의 빈 곳을 끌어 원곡을 앞뒤로 옮기기 (피아노롤과 같다). 문턱(마우스 3px·터치 8px)을 넘기 전에 떼면 그 자리가 재생 위치.
   * offset: 끄는 동안의 어긋남(초)
   */
  let waveDrag = $state.raw<{ grab: number; x0: number; y0: number; slop: number; live: boolean; offset: number } | undefined>(undefined);
  /** 파형 띠 위인지 (끌 수 있다는 손 모양) */
  let waveHover = $state(false);
  /** 파형 띠의 조각 이름 위 (누르면 다듬기 창) */
  let cutHover = $state(false);
  /** 파형 띠의 조각 이름 누르기 (움직이지 않고 떼면 다듬기 창) */
  let cutTap: { id: string; x0: number; y0: number; slop: number } | undefined;

  /** 화면 (px, py)에 보이는 조각 이름 상자의 조각 id (구운 원곡이 아니면 undefined). 상자는 띠 위쪽 CUT_LABEL_BOX px만 */
  function cutPieceAt(px: number, py: number): string | undefined {
    if (!wave?.cuts || !oncutpiece || recording || !waveShown || px < LEFT || py < WAVE_TOP || py >= WAVE_TOP + CUT_LABEL_BOX) return undefined;
    const g = canvas?.getContext("2d");
    if (!g) return undefined;
    const end = start + (width - LEFT) / pxPerWhole;
    return cutLabelAt(waveCuts(wave.cuts, waveDrag?.live ? waveDrag.offset : wave.offset, song.tempo, start, end, pxPerWhole, labelMeasure(g)).labels, start + (px - LEFT) / pxPerWhole);
  }
  /**
   * 변속 줄을 누르는 중 (피아노롤 이벤트 줄과 같다): 그냥 떼면 그 자리가 재생 위치, 터치·펜으로 길게 누르면 고치기 창.
   * slop을 넘게 움직이면 아무 일도 하지 않는다
   */
  let bandPress: { x: number; row: TabEventRow; x0: number; y0: number; slop: number; timer?: ReturnType<typeof setTimeout> } | undefined;
  const LONG_PRESS_MS = 500;

  function cancelBandPress() {
    if (bandPress?.timer) clearTimeout(bandPress.timer);
    bandPress = undefined;
    if (memoPress?.timer) clearTimeout(memoPress.timer);
    memoPress = undefined;
  }

  // 메모 줄 (마디 번호 줄 위): 메모를 누르면 고치기 창, 끌면 옮기기, 빈 곳을 두 번 누르면(터치는 길게) 그 자리에 메모 넣기
  /** 그린 메모 자리 (그릴 때마다 새로). 누를 때 이걸로 찾는다 */
  let memoSpots: MemoSpot[] = [];
  type MemoPress = { spot?: MemoSpot; at: number; x0: number; y0: number; slop: number; live: boolean; to: number; timer?: ReturnType<typeof setTimeout> };
  let memoPress = $state.raw<MemoPress | undefined>(undefined);
  let lastMemoTap: { t: number; x: number; y: number } | undefined;
  /** 마우스를 올린 메모 */
  /** 악보책 이름표: 마디 번호 줄의 자르는 선 바로 앞 */
  const bookLabels = $derived(!books?.length || recording ? [] : bookSpots(books, (whole) => LEFT + (whole - start) * pxPerWhole, LEFT, width, (px) => `right:${width - px + 2}px;bottom:1px`));
  /** 게임 밖 길이 표시 자리 (그리기가 채운다) */
  let loosePlaced: readonly PlacedPin[] = $state.raw([]);
  let memoHover = $state.raw<MemoSpot | undefined>(undefined);
  const pxTime = (px: number) => Math.max(0, start + (px - LEFT) / pxPerWhole);
  function memoEvent(spot: MemoSpot): EventLabel {
    return { kind: "marker", at: spot.at, id: spot.id, text: spot.text, memo: spot.done ? "done" : "open", ...(spot.end ? { end: spot.end } : {}), x: spot.left, y: 0, w: spot.right - spot.left, h: MEMO };
  }
  function openMemo(spot: MemoSpot) {
    onevent?.({ label: memoEvent(spot), kind: "marker", at: spot.at, work: carry.work });
  }
  /** 누른 자리가 메모 줄(맨 위)인지 */
  function memoRowAt(e: MouseEvent): boolean {
    if (MEMO <= 0) return false;
    const rect = canvas.getBoundingClientRect();
    return e.clientX - rect.left >= LEFT && e.clientY - rect.top < MEMO;
  }
  function memoDown(e: PointerEvent, px: number) {
    const touch = e.pointerType !== "mouse";
    const spot = memoSpotAt(memoSpots, px, touch ? 6 : 2);
    const time = pxTime(px);
    if (e.button === 2) {
      if (spot) openMemo(spot);
      else onmemoadd?.(snapNearest(time, division));
      return;
    }
    if (e.button !== 0) return;
    const press: MemoPress = { at: time, x0: e.clientX, y0: e.clientY, slop: touch ? 8 : 3, live: false, to: spot ? toFloat(spot.at) : time, ...(spot ? { spot } : {}) };
    if (touch)
      press.timer = setTimeout(() => {
        if (memoPress !== press || press.live) return;
        memoPress = undefined;
        if (spot) openMemo(spot);
        else onmemoadd?.(snapNearest(time, division));
      }, LONG_PRESS_MS);
    memoPress = press;
    canvas.setPointerCapture(e.pointerId);
  }
  function memoMove(e: PointerEvent) {
    const p = memoPress;
    if (!p || (!p.live && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < p.slop)) return;
    if (p.timer) clearTimeout(p.timer);
    const to = p.spot ? toFloat(snapNearest(Math.max(0, toFloat(p.spot.at) + pxTime(point(e)[0]) - p.at), division)) : p.to;
    const { timer: _timer, ...rest } = p;
    memoPress = { ...rest, live: true, to };
  }
  function memoUp(e: PointerEvent) {
    const p = memoPress;
    if (p?.timer) clearTimeout(p.timer);
    memoPress = undefined;
    if (!p || e.type === "pointercancel") return;
    if (p.live) {
      if (p.spot) {
        const to = snapNearest(p.to, division);
        if (cmp(to, p.spot.at) !== 0) oneventmove?.(memoEvent(p.spot), to);
      }
      return;
    }
    if (p.spot) {
      lastMemoTap = undefined;
      openMemo(p.spot);
      return;
    }
    const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (isDoubleTap(lastMemoTap, tap, e.pointerType !== "mouse")) {
      lastMemoTap = undefined;
      onmemoadd?.(snapNearest(p.at, division));
    } else lastMemoTap = tap;
  }

  /** 변속 줄 row 칸 px 자리: 글자가 있으면 그 템포·박자·마커를 고치고, 없으면 격자에 맞춘 자리에 새 템포(위 칸)·마커(아래 칸) */
  function openEventAt(px: number, row: TabEventRow) {
    if (!onevent) return;
    const act = tabEventAction(eventSpots, px, row);
    if ("edit" in act) {
      const spot = act.edit;
      const box = tabEventText(spot.row, eventFont, RULER);
      // 마커는 id로 찾아 고친다 (같은 자리에 마커가 여럿일 수 있다)
      const label: EventLabel = { kind: spot.kind, at: spot.at, text: spot.text, ...(spot.implicit ? { implicit: true } : {}), x: spot.left, y: box.top, w: spot.right - spot.left, h: box.bottom - box.top, ...(spot.id ? { id: spot.id } : {}) };
      onevent({ label, kind: spot.kind, at: spot.at, work: carry.work });
      return;
    }
    const time = start + (px - LEFT) / pxPerWhole;
    onevent({ kind: act.add, at: snapNearest(Math.max(0, time), division), work: carry.work });
  }

  function ondblclick(e: MouseEvent) {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    // 메모 줄 두 번 누르기는 누르기 쪽(memoUp)에서 다룬다
    if (e.clientY - rect.top < MEMO || inChordRow(px, e.clientY - rect.top)) return;
    const row = px >= LEFT ? eventRowAt(px, e.clientY - rect.top) : undefined;
    if (row !== undefined) openEventAt(px, row);
  }

  function onpointermove(e: PointerEvent) {
    if (dropped.has(e.pointerId)) return;
    if (!pinch.active && fingerPan?.id === e.pointerId) {
      // 집기가 둘째 손가락을 맞을 때 첫 손가락의 지금 자리로 시작하게 자리를 계속 알린다
      pinch.move(e, point(e));
      panTo(e);
      return;
    }
    if (memoPress) {
      memoMove(e);
      return;
    }
    if (bandPress && Math.hypot(e.clientX - bandPress.x0, e.clientY - bandPress.y0) > bandPress.slop) cancelBandPress();
    if (cutTap) {
      // 이름을 누른 채 움직이면 그만둔다 (떼도 창을 열지 않는다)
      if (Math.hypot(e.clientX - cutTap.x0, e.clientY - cutTap.y0) >= cutTap.slop) cutTap = undefined;
      return;
    }
    if (waveDrag && wave) {
      const w = waveDrag;
      if (!w.live && Math.hypot(e.clientX - w.x0, e.clientY - w.y0) < w.slop) return;
      // 누른 자리의 원곡 소리가 지금 손가락 자리에 오게: 곡 s초에 원곡 s + offset초가 들린다
      const secs = wholeToSecondsFn(song.tempo);
      const time = Math.max(0, start + (point(e)[0] - LEFT) / pxPerWhole);
      waveDrag = { ...w, live: true, offset: wave.offset + secs(w.grab) - secs(time) };
      return;
    }
    if (marking && e.buttons & 1) {
      if (!markLoop) return;
      const t = rulerTime(point(e)[0]);
      if (t !== marking[1]) marking = [marking[0], t];
      return;
    }
    if (dragSelect && cursor && e.buttons & 1) {
      const [px] = point(e);
      const at = rat(Math.max(0, Math.floor((start + (px - LEFT) / pxPerWhole) * division + 1e-9)), division);
      if (cmp(at, cursor.at) !== 0) {
        placedByPointer = true;
        cursor = { ...cursor, at };
        selectTo(at);
      }
    }
    // 펜을 띄운 채(실험실 펜 입력)도 마우스처럼 누를 칸을 미리 보인다
    if (e.pointerType === "mouse" || penHover(e)) {
      const [px, py] = point(e);
      const overMemo = px >= LEFT && py < MEMO ? memoSpotAt(memoSpots, px) : undefined;
      if (overMemo !== memoHover) memoHover = overMemo;
      rulerHover = !!onseek && px >= LEFT && py >= MEMO && py < RULER;
      const inWave = px >= LEFT && tabZone(eventSpots, px, py, TOP, fontPx, waveShown, eventFont, RULER) === "wave";
      cutHover = inWave && cutPieceAt(px, py) !== undefined;
      waveHover = !!onwaveoffset && inWave && !cutHover;
      const row = onevent && px >= LEFT && !rulerHover && py >= MEMO ? eventRowAt(px, py) : undefined;
      eventHover = row !== undefined ? tabEventAt(eventSpots, px, row) : undefined;
      bandHover = eventHover ? undefined : row;
      // 지판 칸 위면 누를 칸 미리보기 (누르기와 같은 tabCellAt). 끄는 중·변속 줄·파형 띠·마디 번호 줄 위에서는 숨긴다
      const onChords = inChordRow(px, py);
      chordHover(onChords ? chordUnder(px) : undefined, e);
      const fret = !onChords && px >= LEFT && py >= MEMO && !rulerHover && !waveHover && row === undefined && !marking && !waveDrag && !dragSelect && e.buttons === 0;
      const cell = fret ? tabCellAt(start + (px - LEFT) / pxPerWhole, py, TOP, gap, tuning.strings.length, division) : undefined;
      if (cell?.string !== hoverCell?.string || (cell && hoverCell && cmp(cell.at, hoverCell.at) !== 0) || !cell !== !hoverCell) hoverCell = cell;
    } else if (hoverCell) hoverCell = undefined;
    const f = pinch.move(e, point(e));
    const s = pinchStart;
    if (!f || !s) return;
    const midTime = s.start + (f.mid0[0] - LEFT) / s.pxPerWhole;
    pxPerWhole = Math.min(2000, Math.max(40, s.pxPerWhole * pinchRatio(f.gap0[0], f.gap[0])));
    start = Math.max(0, midTime - (f.mid[0] - LEFT) / pxPerWhole);
  }

  function onpointerup(e: PointerEvent) {
    if (dropped.delete(e.pointerId)) return;
    if (fingerPan?.id === e.pointerId) {
      fingerPan = undefined;
      pinch.up(e);
      return;
    }
    if (memoPress) {
      memoUp(e);
      return;
    }
    const press = bandPress;
    cancelBandPress();
    // 변속 줄을 그냥 눌렀다 떼면 그 자리가 재생 위치 (피아노롤 이벤트 줄과 같다)
    if (press && e.type !== "pointercancel") onseek?.(rulerTime(press.x));
    if (cutTap) {
      const id = cutTap.id;
      cutTap = undefined;
      if (e.type !== "pointercancel") oncutpiece?.(id);
    }
    if (waveDrag) {
      const w = waveDrag;
      waveDrag = undefined;
      if (e.type !== "pointercancel") {
        if (!w.live) onseek?.(toFloat(snapNearest(w.grab, division)));
        else onwaveoffset?.(w.offset);
      }
    }
    if (marking) {
      // 피아노롤 눈금자와 같다: 같은 자리 = 재생 위치(재생 위치 위를 다시 누르면 지우기), 끌었으면 반복 구간
      const [a, b] = marking;
      marking = undefined;
      if (e.type !== "pointercancel") {
        const r = rulerRelease(a, b, playCursor);
        if (r.kind === "seek") onseek?.(r.at);
        else if (r.kind === "clear") onplaycursor?.(undefined);
        else {
          onloop?.(r.range);
          onplaycursor?.(r.range[0]);
        }
      }
    }
    dragSelect = false;
    pinch.up(e);
  }

  /**
   * 손가락·펜으로 지판 칸을 누르는 동안: 누르기 바로 전의 커서·숫자판·고르기와, 이 누르기가 닫혀 있던 숫자판을 여는지.
   * 둘째 손가락이 닿아 두 손가락 확대가 되면 그대로 되돌린다 (확대만 했는데 커서가 찍히고 숫자판이 열리거나, 골라 둔 음이
   * 풀리지 않게). 숫자판은 누를 때가 아니라 손가락을 뗄 때 연다: 누르는 동안 지판이 밀려 올라가면 둘째 손가락이 지판을
   * 벗어나 확대가 되지 않았다
   */
  let pressUndo:
    | { pointerId: number; opens: boolean; cursor: typeof cursor; touchPad: boolean; anchor: Rat | undefined; selected: ReadonlySet<string>; selecting: boolean; digits: string }
    | undefined;
  /** 누르기가 지판 밖에서 끝나도(펜을 끌고 나가 뗌) 알 수 있게 창에서 듣는다 */
  function onPressEnd(e: PointerEvent) {
    if (e.pointerId === pressUndo?.pointerId) endPress();
  }
  /** 누르기를 잊는다 (숫자판은 열지 않는다) */
  function dropPress() {
    pressUndo = undefined;
    window.removeEventListener("pointerup", onPressEnd, true);
    window.removeEventListener("pointercancel", onPressEnd, true);
  }
  /** 손가락·펜을 뗐다: 닫혀 있던 숫자판을 이제 연다 */
  function endPress() {
    const press = pressUndo;
    if (!press) return;
    dropPress();
    if (!press.opens || !cursor) return;
    touchPad = true;
    padGuard = true;
    clearTimeout(padGuardTimer);
    window.addEventListener("click", onGuardClick, true);
    // 누르기(click)가 오지 않는 때(길게 누름·끌기)에도 풀리게
    padGuardTimer = setTimeout(endPadGuard, 350);
  }
  /**
   * 숫자판을 연 바로 그 누르기의 click이 지나갈 때까지 숫자판과 그 위 시간 스크롤이 누르기를 받지 않게 한다.
   * 숫자판이 손가락 아래에 그려지면 그 자리의 단추(지우기·닫기·시간 스크롤 등)가 같은 누르기로 눌렸다
   */
  let padGuard = $state(false);
  let padGuardTimer: ReturnType<typeof setTimeout> | undefined;
  function endPadGuard() {
    window.removeEventListener("click", onGuardClick, true);
    clearTimeout(padGuardTimer);
    padGuard = false;
  }
  /** 연 누르기의 click이 왔다: 이 click이 다 지나간 다음에 푼다 (곧바로 이어 누르는 숫자 단추는 받게) */
  function onGuardClick() {
    window.removeEventListener("click", onGuardClick, true);
    clearTimeout(padGuardTimer);
    padGuardTimer = setTimeout(endPadGuard, 0);
  }

  function onpointerdown(e: PointerEvent) {
    // 실험실 펜 입력: 펜이 닿아 있거나 막 뗀 때 닿은 터치는 손바닥으로 보고 버린다
    const role = touchRole(e);
    if (role === "drop") {
      dropped.add(e.pointerId);
      return;
    }
    // 손가락으로 옮기던 중 펜이 닿으면 옮기기를 끝내고 펜 동작을 한다. 옮기던 손가락은 뗄 때까지 버린다
    if (e.pointerType === "pen") dropPan();
    if (pinch.down(e, point(e))) {
      fingerPan = undefined;
      // 두 손가락이면 마디 번호 줄·파형 띠 끌기, 변속 줄 누르기는 그만두고 확대·축소
      marking = undefined;
      cancelBandPress();
      waveDrag = undefined;
      cutTap = undefined;
      // 첫 손가락이 지판 칸에 둔 커서·숫자판·고르기도 되돌린다
      if (pressUndo) {
        const was = pressUndo;
        dropPress();
        cursor = was.cursor;
        touchPad = was.touchPad;
        anchor = was.anchor;
        selected = was.selected;
        selecting = was.selecting;
        digits = was.digits;
        // 되돌린 커서로는 화면을 옮기지 않는다 (커서 따라가기가 키보드로 옮긴 것으로 보지 않게)
        followedAt = was.cursor?.at;
        placedByPointer = false;
      }
      pinchStart = { pxPerWhole, start };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // 메모 줄의 오른쪽 클릭: 메모 고치기·넣기 (피아노롤과 같다). 왼쪽 버튼만 받는 아래 검사보다 먼저
    if (!pinch.active && e.button === 2 && memoRowAt(e)) {
      cancelBandPress();
      memoDown(e, e.clientX - canvas.getBoundingClientRect().left);
      return;
    }
    if (!pinch.active && e.button === 2) {
      const [cx, cy] = point(e);
      if (inChordRow(cx, cy)) return chordDown(chordUnder(cx), e);
    }
    if (pinch.active || e.button !== 0) return;
    // 앞 누르기가 끝을 알리지 않고 사라졌으면 여기서 잊는다
    dropPress();
    host.focus();
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (px < LEFT) return;
    // 메모 줄 (맨 위): 메모 고치기·옮기기·넣기
    if (py < MEMO) {
      cancelBandPress();
      memoDown(e, px);
      return;
    }
    // 화음 이름 줄: 보기만 한다 (길게 누르면 화음 음)
    if (inChordRow(px, py)) return chordDown(chordUnder(px), e);
    // 맨 위 마디 번호 줄: 누르고 떼면 재생 위치, 끌면 반복 구간 (펜·손가락은 반복 구간 긋기 단추를 켰을 때만). 화면은 움직이지 않는다
    if (py < RULER && onseek) {
      const t = rulerTime(px);
      marking = [t, t];
      markLoop = e.pointerType === "mouse" || loopDraw;
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // 원곡 파형 띠: 마디 번호 줄과 같은 칸 (떼면 재생 위치). 빈 곳을 끌면 원곡을 앞뒤로 옮긴다 (피아노롤과 같다)
    if (tabZone(eventSpots, px, py, TOP, fontPx, waveShown, eventFont, RULER) === "wave") {
      // 조각 이름: 떼면 다듬기 창 (이름 밖의 띠는 지금처럼 끌기·누르기)
      const piece = cutPieceAt(px, py);
      if (piece !== undefined) {
        cutTap = { id: piece, x0: e.clientX, y0: e.clientY, slop: e.pointerType === "mouse" ? 3 : 8 };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      const grab = Math.max(0, start + (px - LEFT) / pxPerWhole);
      if (wave && onwaveoffset) {
        waveDrag = { grab, x0: e.clientX, y0: e.clientY, slop: e.pointerType === "mouse" ? 3 : 8, live: false, offset: wave.offset };
        canvas.setPointerCapture(e.pointerId);
      } else if (onseek) {
        const t = rulerTime(px);
        marking = [t, t];
        // 파형 띠(원곡 고정 등으로 끌 수 없을 때)는 누른 자리로 가기만 한다. 반복 구간은 긋기 단추를 켰을 때만
        markLoop = loopDraw;
        canvas.setPointerCapture(e.pointerId);
      }
      return;
    }
    // 위쪽 변속 줄: 한 번 눌렀다 떼면 그 자리가 재생 위치(지판 커서는 두지 않는다. 피아노롤 이벤트 줄과 같다).
    // 터치·펜은 길게 누르면 두 번 누르기와 같은 창
    const row = eventRowAt(px, py);
    if (row !== undefined) {
      cancelBandPress();
      const touch = e.pointerType === "touch" || e.pointerType === "pen";
      const press: NonNullable<typeof bandPress> = { x: px, row, x0: e.clientX, y0: e.clientY, slop: touch ? 8 : 3 };
      if (touch)
        press.timer = setTimeout(() => {
          if (bandPress !== press) return;
          bandPress = undefined;
          openEventAt(press.x, press.row);
        }, LONG_PRESS_MS);
      bandPress = press;
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // 펜 모드의 손가락 하나: 가로로 끌면 시간 축 옮기기, 톡 누르기는 아무 일 없음 (커서·숫자판을 두지 않는다)
    if (role === "pan") {
      fingerPan = { id: e.pointerId, x0: e.clientX, start0: start };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // 칸 미리보기(onpointermove)와 같은 계산
    const { at, string } = tabCellAt(start + (px - LEFT) / pxPerWhole, py, TOP, gap, tuning.strings.length, division);
    // Shift+누르기: 커서(없으면 누른 자리)에서 누른 자리까지 고르고, 끌면 범위를 넓힌다. 숫자판 고르기를 켰으면 Shift 없이도
    const extend = (e.shiftKey && e.pointerType === "mouse") || selecting;
    const anchorBefore = anchor;
    if (extend) {
      anchor ??= cursor?.at ?? at;
      if (e.shiftKey && e.pointerType === "mouse") {
        dragSelect = true;
        canvas.setPointerCapture(e.pointerId);
      }
    }
    const touch = e.pointerType === "touch" || e.pointerType === "pen";
    if (touch) {
      pressUndo = { pointerId: e.pointerId, opens: !padOpen, cursor, touchPad, anchor: anchorBefore, selected, selecting, digits };
      window.addEventListener("pointerup", onPressEnd, true);
      window.addEventListener("pointercancel", onPressEnd, true);
      // 닫혀 있던 숫자판은 손가락을 뗄 때 연다 (endPress)
      if (!padOpen) touchPad = false;
    } else touchPad = padByMouse || touchPad;
    if (!extend) clearSelection();
    placedByPointer = true;
    cursor = { at, string };
    if (extend) selectTo(at);
    digits = "";
    // 높이만 다시 넣기: 음을 누르면 그 음이 바꿀 음
    const aimed = repitchTarget && noteAtCursor();
    const owner = aimed && trackOf.get(aimed.id);
    if (aimed && owner) onrepitchaim?.(owner, aimed);
  }

  /** 커서 음을 다음 음과 &로 잇거나 푼다 (다른 높이면 슬라이드) */
  function tieAtCursor() {
    const note = noteAtCursor();
    if (!note || !cursor || lockedSymbol(note)) return;
    const edit = tieTabNote(song, note, noteDur ?? rat(1, division));
    const added = edit.changes[0]?.notes.find((n) => n.id === edit.noteId);
    apply(edit, note.tie === "next" ? "이음줄 풀기" : "이음줄", cursor.string);
    // 뒤가 비어 같은 음을 더해 이었으면 커서를 그 음 뒤로 (이어서 다음 음을 넣는다).
    // 잠근 트랙이면 앱이 바꾸지 않으므로 커서도 그대로 둔다
    const trackId = edit.changes[0]?.trackId;
    if (added && trackId && !locked?.has(trackId)) cursor = { ...cursor, at: add(added.start, added.dur) };
  }

  /**
   * 새 음 길이를 바꾼다. 길이를 콕 집어 고르면 커서 음 길이도 바꾼다 (기타 프로처럼 고른 박의 길이).
   * "격자대로"는 다음에 넣을 음의 방식만 바꾼다
   */
  function changeLength(length: NoteLength) {
    onnotelength?.(length);
    if (length === "grid") return;
    const note = lengthNoteAtCursor();
    if (note && lockedSymbol(note)) return;
    // 커서 음을 실제로 바꿀 때만 커서 칸을 먼저 보인다 (새 음 기본값만 바꿀 때는 그대로)
    if (note) ensureCursorVisible();
    if (note) apply(setTabNoteLength(song, note, noteLengthOf(length, division)), "음 길이", cursor?.string);
  }

  /** 숫자판 위 길이 고르기. 잇단음…이면 창을 열고 고르기 칸은 지금 길이로 되돌린다 */
  function pickLength(e: Event & { currentTarget: HTMLSelectElement }) {
    const value = e.currentTarget.value;
    if (value !== TUPLET_PICK) return changeLength(value as NoteLength);
    if (noteLength !== undefined) e.currentTarget.value = noteLength;
    ontuplet?.();
  }

  /** +/− 키: 커서 음(없으면 새 음) 길이를 두 배 / 반으로 (온음표 ~ 64분음표) */
  function stepLength(factor: 2 | 0.5) {
    const length = stepNoteLength(lengthNoteAtCursor()?.dur ?? noteDur ?? rat(1, division), factor, lengthLimit, noteLengths);
    if (length) changeLength(length);
  }

  /** 커서 음의 v (숫자판 볼륨 칸이 보여 준다) */
  const cursorVolume = $derived.by(() => {
    void events;
    const note = noteAtCursor();
    return note && (shownNote(note.id)?.vol ?? note.vol);
  });

  /** 커서 음의 v 바꾸기 (숫자판 볼륨 칸) */
  function setCursorVolume(vol: number) {
    const note = noteAtCursor();
    const track = note && tracks.find((tr) => tr.notes.some((n) => n.id === note.id));
    const by = note ? vol - (shownNote(note.id)?.vol ?? note.vol) : 0;
    if (!note || !track || by === 0) return;
    ensureCursorVisible();
    // 기호로 묶인 음이면 묶인 음 모두 같은 만큼 (한 음이면 그 값 그대로)
    const ids = grouped([note.id]);
    const clamp = (v: number) => Math.max(volumeRange.min, Math.min(volumeRange.max, v));
    onedit?.([{ trackId: track.id, notes: track.notes.map((n) => (ids.has(n.id) ? { ...n, vol: clamp(n.vol + by) } : n)) }], "음 볼륨");
  }

  function deleteAtCursor() {
    const note = noteAtCursor();
    if (!note) return;
    const ids = grouped([note.id]);
    if (ids.size > 1) apply({ changes: editPicked(tracks, ids, () => null, tuning, songJoins(song)), noteId: undefined }, "타브 지우기");
    else apply(removeTabNote(song, note), "타브 지우기");
  }

  // ── 고른 음 편집 (피아노롤과 같은 이름·같은 뜻. 앱의 편집 메뉴·단축키가 부른다) ──

  /** 고른 음들 (시작 순) */
  const selectedNotes = $derived(
    tracks
      .flatMap((t) => t.notes.filter((n) => selected.has(n.id)))
      .sort((a, b) => cmp(a.start, b.start)),
  );
  export function selection(): readonly Note[] {
    return selectedNotes;
  }
  export function pickedIds(): ReadonlySet<string> {
    return new Set(selectedNotes.map((n) => n.id));
  }
  /** 자리 앞(시작이 at보다 앞) 또는 뒤(at이거나 그 뒤)의 음을 이 악보의 보이는 모든 트랙에서 고른다 (Shift+Home·End) */
  export function selectBeside(at: Rat, side: "before" | "after"): boolean {
    anchor = undefined;
    selected = grouped(drawTracks.flatMap((t) => notesBeside(t.notes, at, side)));
    return true;
  }

  /** 이 id의 음들을 고른다 (꾸밈음을 넣은 뒤 만든 음과 본음을 바로 다시 고칠 수 있게). 곡이 바뀐 직후에도 부르므로 보이는 트랙으로 거르지 않는다 */
  export function selectIds(ids: readonly string[]): void {
    anchor = undefined;
    selected = new Set(ids);
  }

  /** 음이 지금 타브에 보이는 자리 (줄·프렛). 칠 수 없거나 이어 울리는 음이면 undefined (꾸밈음 창이 본음 줄을 읽는다) */
  export function positionOf(id: string): TabPosition | undefined {
    const own = shownId(id);
    for (const e of events) for (const x of e.notes) if (x.note.id === own) return x.at;
    return undefined;
  }

  /** 타브에 보이는 트랙의 음을 모두 고른다 */
  /** 모두 고르기: 타브는 늘 이 악보의 보이는 트랙 전부 (화음을 트랙에 나눠 담아, 트랙 하나만 고르면 화음이 쪼개진다) */
  export function selectAll(): boolean {
    if (tracks.length === 0) return false;
    anchor = undefined;
    selected = new Set(tracks.flatMap((t) => t.notes.map((n) => n.id)));
    return true;
  }

  /** 여러 트랙을 한 번에 바꾼다 (실행 취소 한 칸). 잠근 트랙이 끼면 앱이 알리고 바꾸지 않는다 */
  function commit(changes: TrackChanges, label: string): boolean {
    if (changes.length === 0) return false;
    // 바뀌는 트랙의 다른 음은 지금 보이는 줄에 묶는다 (apply와 같다)
    const shown = shownStrings(events);
    onedit?.(changes.map((c) => ({ ...c, notes: pinShownStrings(c.notes, shown) })), label);
    return true;
  }

  /** 고른 음 모두 바꾸기. change가 null이면 지운다. 높이가 바뀌어 적어 둔 줄에서 못 치면 줄을 다시 고른다. 고른 음이 없으면 false */
  export function editSelected(change: (n: Note) => Note | null, label: string): boolean {
    if (selected.size === 0) return false;
    commit(editPicked(tracks, selected, change, tuning, songJoins(song)), label);
    return true;
  }

  /** 고른 음을 앱 클립보드에 복사한다. 트랙 나눔(화음)을 원래 트랙 순서대로 층으로 담는다 */
  /**
   * 고른 음을 복사한다. 여러 트랙에 걸친 화음이면 층마다 트랙 이름표(trackIds)를 달아, 피아노롤에 붙일 때 제 트랙에 들어가게 한다
   * (설계 5절. 롤 여러 트랙 복사와 같은 꼴). 한 트랙이면 지금처럼 이름표 없이 (롤·오선보는 지금 트랙에 붙인다)
   */
  export function copySelection(): boolean {
    const clip = clipTracks(tracks, selected);
    if (!clip) return false;
    noteClipboard.clip = withGame((clip.layers?.length ?? 1) > 1 ? clip : { notes: clip.notes, origin: clip.origin, length: clip.length }, song, clip.trackIds ?? []);
    return true;
  }

  export function cutSelection(label: string): boolean {
    return copySelection() && editSelected(() => null, label);
  }

  let pasteCount = 0;
  /**
   * 복사한 음을 타브 커서 자리(없으면 복사한 원래 자리)에 붙인다. 층 k를 이 악보의 k번째 보이는 트랙에 먼저 넣고,
   * 겹치면 빈 트랙, 모자라면 한도 안에서 트랙을 더한다. 하나라도 못 넣으면 아무것도 붙이지 않는다.
   * 붙인 음을 고르고 커서를 붙인 끝으로 옮긴다. 붙인 끝 위치를 돌려준다 (못 붙이면 undefined)
   */
  export function pasteAt(at: Rat | number | undefined, label: string): Rat | undefined {
    const clip = noteClipboard.clip;
    if (!clip || !player || tracks.length === 0) return undefined;
    // 앱이 자리(재생바 자리)를 주면 그 자리, 아니면 타브 커서, 둘 다 없으면 복사한 원래 자리
    if (at !== undefined) return placeClip(clip, typeof at === "number" ? snapNearest(at, division) : at, label);
    ensureCursorVisible();
    return placeClip(clip, cursor?.at ?? clip.origin, label);
  }

  /** 복사한 음을 복사한 원래 자리에 트랙 나눔 그대로 붙인다 (제자리에 붙여넣기). 타브 커서는 보지 않는다 */
  export function pasteInPlace(label: string): Rat | undefined {
    const clip = noteClipboard.clip;
    if (!clip || !player || tracks.length === 0) return undefined;
    return placeClip(clip, clip.origin, label);
  }

  /**
   * 고른 음을 트랙 나눔 그대로 바로 뒤(고른 음의 첫 시작부터 마지막 끝까지 길이만큼 뒤)에 한 벌 더 놓는다.
   * 붙여넣기와 같이 놓은 음을 고르고 커서를 놓은 끝으로 옮긴다. 앱 클립보드는 건드리지 않는다. 고른 음이 없으면 false
   */
  export function duplicateSelection(label: string): boolean {
    const clip = clipLayers(tracks.map((t) => t.notes.filter((n) => selected.has(n.id))));
    if (!clip || !player) return false;
    placeClip(clip, add(clip.origin, clip.length), label);
    return true;
  }

  /**
   * 음 묶음을 from에 놓는다 (붙여넣기·복제). 놓은 끝 위치, 못 놓았으면 undefined.
   * 다른 게임에서 복사한 음은 실제로 들어갈 트랙의 악기에 맞춘다 (자리에 음이 있거나 잠겼으면 k번째가 아닌 트랙에 들어간다)
   */
  function placeClip(clip: NoteClip, from: Rat, label: string): Rat | undefined {
    noteClipboard.octaves = 0;
    if (!player) return undefined;
    const stamp = `${player}.tp${Date.now().toString(36)}${(pasteCount++).toString(36)}`;
    let k = 0;
    const newId = () => `${stamp}.${k++}`;
    const layers = (clip.layers ?? [clip.notes]).map((l) => pasteClip({ ...clip, notes: l }, from, newId));
    // 트랙 수 한도는 음소거한 트랙도 센다 (타브에는 안 보여도 악보 자리는 차지한다)
    const scoreTracks = song.tracks.filter((t) => t.playerId === player).length;
    // 새 트랙의 악기는 앱의 pasteLayers와 같다: 지금 트랙에 따로 정한 악기, 없으면 악보 악기
    const instrument = song.tracks.find((t) => t.id === activeTrackId && t.playerId === player)?.instrument;
    const fresh = { playerId: player, ...(instrument ? { instrument } : {}) };
    let octaves = 0;
    const placed = placeLayers(tracks, layers, Math.max(0, maxTracks - scoreTracks), locked, songJoins(song), (notes, layer, trackId) => {
      const carried = carryLayer(clip, song, notes, layer, trackInstrument(song, song.tracks.find((t) => t.id === trackId) ?? fresh).canonical);
      octaves += carried.octaves;
      return carried.notes;
    });
    if (!placed) {
      onpastefull?.(maxTracks);
      return undefined;
    }
    if (!onlayers?.(placed.changes, placed.added, player, label)) return undefined;
    noteClipboard.octaves = octaves;
    // 층을 순서대로 놓지 못했으면(음이 있는 자리·잠근 트랙·트랙 더하기) 알린다 (설계 약속 5)
    if (placed.moved > 0 || placed.added.length > 0 || placed.avoidedLocked) onpastenotice?.({ moved: placed.moved, added: placed.added.length, avoidedLocked: placed.avoidedLocked });
    selected = new Set(layers.flat().map((n) => n.id));
    anchor = undefined;
    const end = add(from, clip.length);
    if (cursor) cursor = { ...cursor, at: end };
    return end;
  }

  /** 고른 음을 다음 음과 &로 잇거나 푼다. 하나도 못 바꾸면 false */
  export function tieSelected(): boolean {
    if (selected.size === 0) return false;
    const changes = tiePicked(tracks, selected);
    const first = selectedNotes[0];
    return !!changes && commit(changes, first?.tie === "next" ? "이음줄 풀기" : "이음줄");
  }

  /**
   * 타브 커서 자리에서 음을 자른다 (at은 피아노롤과 모양을 맞춘 것이고, 타브는 늘 타브 커서 자리).
   * 고른 음이 있으면 그 가운데 커서 자리에 걸린 음, 없으면 커서 줄에서 커서 자리에 걸린 음. 자른 조각을 고른다
   */
  export function splitAt(_at?: Rat): boolean {
    if (!cursor) return false;
    ensureCursorVisible();
    const c = cursor;
    const inside = (n: Note) => cmp(n.start, c.at) < 0 && cmp(c.at, add(n.start, n.dur)) < 0;
    let targets: Note[];
    if (selected.size > 0) targets = selectedNotes.filter(inside);
    else {
      const onString = new Set(events.flatMap((e) => e.notes.filter((x) => x.at?.string === c.string).map((x) => x.note.id)));
      targets = tracks.flatMap((t) => t.notes).filter((n) => inside(n) && onString.has(n.id)).slice(0, 1);
    }
    if (targets.length === 0) return false;
    const changes: TrackChanges = [];
    const pieces = new Set<string>();
    for (const t of tracks) {
      let notes: Note[] = [...t.notes];
      for (const n of targets.filter((x) => t.notes.includes(x))) {
        const done = splitNote(notes, n.id, c.at, `${n.id}.s${Date.now().toString(36)}`, songJoins(song));
        if (!done) continue;
        notes = done[0];
        pieces.add(done[1].id).add(done[2].id);
      }
      if (notes.length !== t.notes.length) changes.push({ trackId: t.id, notes });
    }
    if (!commit(changes, "음 자르기")) return false;
    selected = pieces;
    return true;
  }

  /** 고른 음 가운데 같은 트랙에서 높이가 같고 맞닿은 음을 붙인다. 붙일 것이 없으면 false */
  export function glueSelected(): boolean {
    if (selected.size < 2) return false;
    const done = gluePicked(tracks, selected);
    if (!done || !commit(done.changes, "음 붙이기")) return false;
    selected = done.kept;
    return true;
  }

  /** 고른 음(ids를 주면 그 음) 길이 ×factor (트랙마다, 같은 기준). 늘릴 자리가 없으면(exact면 정확히 못 늘리면) 바꾸지 않고 false */
  export function scaleSelected(factor: Rat, label: string, ids?: readonly string[], exact = false): boolean {
    const changes = scalePicked(tracks, ids ? new Set(ids) : selected, factor, exact, songJoins(song));
    return !!changes && commit(changes, label);
  }

  /** 커서 줄에서 커서 자리에 시작하는 음 (이어 울려 괄호로 보이는 뒷음도). 도구가 고른 음 대신 쓸 음 (picked.ts). 없으면 undefined */
  export function lineNote(): Note | undefined {
    return lengthNoteAtCursor();
  }

  /** Delete 키·숫자판 지우기: 고른 음이 있으면 고른 음, 없으면 커서 음 */
  function deleteKey() {
    if (selected.size > 0) editSelected(() => null, "음 지우기");
    else deleteAtCursor();
  }
  /** 도구 줄 잇기(&): 숫자판 잇기와 같다 */
  export function tie(): void {
    ensureCursorVisible();
    tieKey();
  }
  /** L·& 키·숫자판 잇기 */
  function tieKey() {
    if (selected.size > 0) tieSelected();
    else tieAtCursor();
  }
  /** +/− 키: 고른 음이 있으면 고른 음 길이 ×2·½, 없으면 커서 음(또는 새 음) 길이 */
  function lengthKey(factor: 2 | 0.5) {
    if (selected.size > 0) scaleSelected(rat(factor === 2 ? 2 : 1, factor === 2 ? 1 : 2), factor === 2 ? "길이 ×2" : "길이 ½");
    else stepLength(factor);
  }

  /** 커서를 격자 한 칸(좌우, 또는 step만큼) 또는 한 줄(위 = 높은 줄) 옮긴다 */
  function moveCursor(dir: "left" | "right" | "up" | "down", step = rat(1, division), extend = selecting) {
    if (!cursor) return;
    if (extend) anchor ??= cursor.at;
    else clearSelection();
    moveCursorBy(dir, step);
    if (extend) selectTo(cursor.at);
  }

  function moveCursorBy(dir: "left" | "right" | "up" | "down", step: Rat) {
    if (!cursor) return;
    // 칸 밖 자리(붙여넣기 끝이 l7 자리 등)면 첫 누름은 옆 칸으로 맞춘다 (lib/place.ts)
    if (dir === "right" || dir === "left") cursor = { ...cursor, at: tabArrowPlace(cursor.at, dir, step, division) };
    else if (dir === "up") cursor = { ...cursor, string: Math.max(1, cursor.string - 1) };
    else cursor = { ...cursor, string: Math.min(tuning.strings.length, cursor.string + 1) };
  }

  /** 터치(아이패드 등)로 커서를 두면 키보드 대신 프렛 숫자판을 띄운다 */
  let touchPad = $state(false);
  /** 숫자판에서 프렛을 누른 뒤 다음 칸으로 넘어갈지 */
  let padAdvance = $state(true);

  const padOpen = $derived(touchPad && cursor !== undefined);

  // 줄 수가 다른 튜닝(베이스 4줄 등)으로 바꾸거나 다른 악보로 옮기면 커서를 마지막 줄 안으로 들인다
  $effect(() => {
    const n = tuning.strings.length;
    if (cursor && cursor.string > n) cursor = { ...cursor, string: n };
  });

  /** 앱 명령(바이노트 단축키 v2): 커서 한 칸 앞·뒤 (extend면 고르기 넓히기). 커서가 없으면 보이는 첫 칸에 만든다 */
  export function stepCursor(dir: "left" | "right", extend: boolean): void {
    cursor ??= { at: firstVisibleCell(start, division, (width - LEFT) / pxPerWhole), string: 1 };
    moveCursor(dir, undefined, extend || selecting);
  }
  /** Esc 한 겹(v2): 고른 것이 있으면 풀고 true */
  export function escapeSelection(): boolean {
    if (selected.size === 0 && !selecting) return false;
    clearSelection();
    return true;
  }
  /** Esc 한 겹(v2): 숫자판(또는 커서)이 있으면 닫고 true */
  export function escapePad(): boolean {
    if (!touchPad && !cursor) return false;
    closePad();
    return true;
  }

  /** 숫자판을 닫는다. 커서도 같이 지워 지판만 남긴다 (다시 누르면 다시 뜬다) */
  function closePad() {
    touchPad = false;
    selecting = false;
    anchor = undefined;
    cursor = undefined;
    digits = "";
  }

  /**
   * 숫자판을 다시 연다 (도구줄 단추). 커서가 없으면 지금 화면에 보이는 첫 칸·첫 줄에 둔다.
   * 지판을 손가락으로 누르기 어려울 때(트랙패드·마우스를 붙인 아이패드 등)도 닫은 숫자판을 되살릴 수 있게 한다
   */
  function openPad() {
    touchPad = true;
    cursor ??= { at: firstVisibleCell(start, division, (width - LEFT) / pxPerWhole), string: 1 };
    digits = "";
    host.focus();
  }

  // 보기 메뉴에서 타브 숫자판을 끄면 열려 있던 숫자판도 닫는다
  let padByMouseBefore = untrack(() => padByMouse);
  $effect(() => {
    const on = padByMouse;
    if (padByMouseBefore && !on && untrack(() => touchPad)) closePad();
    padByMouseBefore = on;
  });

  // 숫자판이 지판 칸을 줄이므로, 숫자판을 띄운 동안 커서가 움직이면 커서 줄이 보이게 지판 칸을 세로로 굴린다
  // (편집 직전의 세로 보이기는 숫자판과 상관없이 ensureCursorVisible이 한다. 계산은 같은 revealRowScroll)
  $effect(() => {
    if (!padOpen) return;
    void cursor;
    void TOP;
    revealCursorRow();
  });

  function padFret(fret: number) {
    if (repitchTarget) return repitchFret(fret);
    ensureCursorVisible();
    // 한도로 거절된 음이면 커서를 그 자리에 둔다. 넘어갈 때는 그 자리 음의 길이만큼 (4분음표면 다음 4분음표 자리).
    // 설정 → 화면에서 "아래 줄로"를 골랐으면 같은 자리 한 줄 아래로 내려가 화음을 쌓는다 (맨 아래 줄이면 그대로)
    const dur = enterFret(fret);
    if (!dur || !padAdvance || padChord) return;
    if (fretPadPrefs.advance === "down") moveCursor("down");
    else moveCursor("right", dur);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.defaultPrevented) return;
    // 숫자판의 볼륨 칸·버튼에서 친 키는 그 칸이 받는다
    if ((e.target as HTMLElement | null)?.closest?.("input, select, textarea, button")) return;
    takeKey(e);
  }

  /**
   * 초점이 타브 밖(도구줄 단추 등, 글 칸은 아님)일 때 앱이 넘긴 방향키를 타브 커서로 받는다 (보고 있는 보기가 받는다).
   * 받았으면 true
   */
  export function arrowKey(e: KeyboardEvent): boolean {
    if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return false;
    takeKey(e);
    return e.defaultPrevented;
  }

  // ── 높이만 다시 넣기 (상태와 차례는 앱의 repitchSession). 타브는 지금 줄의 프렛 숫자로 높이를 넣는다 ──

  /** 바꿀 음으로 커서를 옮긴다. first면 그 음이 보이는 줄로 (그 뒤에는 쓰던 줄을 지킨다), 터치 기기면 숫자판도 연다 */
  export function repitchAt(note: Note, first = false): void {
    const string = (first ? positionOf(note.id)?.string : undefined) ?? cursor?.string ?? lastString;
    cursor = { at: note.start, string };
    if (first && coarsePointer) touchPad = true;
    ensureCursorVisible();
  }

  /** 두 자리 프렛의 둘째 숫자를 기다리는 시간 */
  const REPITCH_DIGIT_MS = 350;
  function repitchFret(digit: string | number): void {
    const target = tracks.flatMap((tr) => tr.notes).find((n) => repitchTarget?.has(n.id));
    const spot = cursor ?? (target && { at: target.start, string: lastString });
    if (!spot || !onrepitch) return;
    let fret: number;
    let replace: string | undefined;
    if (typeof digit === "number") {
      fret = digit;
      digits = "";
      lastFretNote = undefined;
    } else {
      // 두 자리 프렛: 첫 숫자로 이미 다음 음에 가 있으므로, 이어 친 숫자는 방금 바꾼 음에 쓴다
      const memo = lastFretNote && lastFretNote.string === spot.string ? { ...lastFretNote, at: spot.at } : undefined;
      const typed = typeFretDigit(memo ? digits : "", memo, digit, spot, tuning.maxFret);
      fret = typed.fret;
      replace = typed.replaceId;
      digits = typed.buffer;
      clearTimeout(digitsTimer);
      // 다음 음으로 바로 넘어가므로 음 넣기(0.7초)보다 짧게 기다린다: 1, 2를 차례로 친 것이 12가 되지 않게
      if (digits) digitsTimer = setTimeout(() => (digits = ""), REPITCH_DIGIT_MS);
    }
    if (fret > tuning.maxFret) return;
    const shown = shownStrings(events);
    const id = onrepitch(tuning.strings[spot.string - 1]! + tuning.capo + fret, replace, (notes, ids) => pinShownStrings(notes, shown).map((n) => (ids.has(n.id) && n.tabString !== spot.string ? { ...n, tabString: spot.string } : n)));
    lastFretNote = id && typeof digit === "string" ? { id, at: spot.at, string: spot.string } : undefined;
  }

  /** 켜져 있는 동안의 타브 글쇠: 프렛 숫자와 ↑↓(줄 바꾸기). 나머지는 앱이 받는다. 받았으면 true */
  export function repitchKey(e: KeyboardEvent): boolean {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
    const digit = /^[0-9]$/.test(e.key) ? e.key : /^Numpad([0-9])$/.exec(e.code)?.[1];
    if (digit !== undefined) repitchFret(digit);
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const string = (cursor?.string ?? lastString) + (e.key === "ArrowUp" ? -1 : 1);
      if (cursor) cursor = { ...cursor, string: Math.min(tuning.strings.length, Math.max(1, string)) };
      digits = "";
    } else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  }

  function takeKey(e: KeyboardEvent) {
    if (e.defaultPrevented) return;
    if (repitchTarget) return void repitchKey(e);
    const key = e.key;
    // Ctrl·Cmd·Alt 조합도 타브 범위 키로 지정할 수 있다 (Codex 지적). 프렛 숫자만 수식 키 없이
    // 프렛 숫자(고정 키, 0-9·숫자판)는 Ctrl·Alt 없이만. 다른 키는 타브 범위 키 표(keymap.ts VIEW_KEYS)로 읽는다
    const digitKey = !e.ctrlKey && !e.metaKey && !e.altKey && (/^[0-9]$/.test(key) || /^Numpad[0-9]$/.test(e.code));
    const command = digitKey ? undefined : scopeCommandOf(e, "tab");
    if (!digitKey && !command) return;
    if (!cursor) {
      // 커서가 없을 때 숫자·방향키가 오면 지금 화면에 보이는 첫 칸·첫 줄에 커서를 만들고 그 키를 처리한다.
      // 키보드로 옮긴 커서와 똑같이 다룬다 (커서 따라가기도 평소대로)
      if (!digitKey && !(command && /^tab\.(cursor|extend)/.test(command))) return;
      cursor = { at: firstVisibleCell(start, division, (width - LEFT) / pxPerWhole), string: 1 };
    }
    // 편집 키는 적용하기 전에 커서 칸을 화면에 보이게 한다 (규칙은 ensureCursorVisible 한 곳)
    if (digitKey || command === "note.delete" || command === "note.tie" || command === "edit.lengthDouble" || command === "edit.lengthHalf") ensureCursorVisible();
    // 고른 음이 있으면 옥타브 키(기본 Shift+↑/↓)는 앱 명령으로 넘긴다 (막지 않고 그대로 올려 보낸다). 고르기는 남는다
    if (arrowGoesToApp(key, selected.size > 0, octaveKey?.(e) ?? false)) return;
    if (digitKey) {
      const digit = /^[0-9]$/.test(key) ? key : e.code.slice(6);
      const { fret, buffer, replaceId } = typeFretDigit(digits, lastFretNote, digit, cursor, tuning.maxFret);
      digits = buffer;
      clearTimeout(digitsTimer);
      if (buffer) digitsTimer = setTimeout(() => (digits = ""), 700);
      enterFret(fret, replaceId);
    } else if (command === "note.delete") deleteKey();
    else if (command === "note.tie") tieKey();
    else if (command === "edit.lengthDouble") lengthKey(2);
    else if (command === "edit.lengthHalf") lengthKey(0.5);
    // Shift+←/→: 커서 자리에서 시작해 시간 범위를 넓히고 좁힌다
    else if (command === "tab.cursorRight") moveCursor("right", undefined, selecting);
    else if (command === "tab.cursorLeft") moveCursor("left", undefined, selecting);
    else if (command === "tab.extendRight") moveCursor("right", undefined, true);
    else if (command === "tab.extendLeft") moveCursor("left", undefined, true);
    else if (command === "tab.cursorUp") moveCursor("up", undefined, selecting);
    else if (command === "tab.cursorDown") moveCursor("down", undefined, selecting);
    // Esc: 재생 중이면 앱으로 넘겨 재생을 멈춘다(설계 P1, 전에는 타브가 늘 먹어 멈출 수 없었다).
    // 멈춰 있으면 고르기를 먼저 풀고, 고른 것이 없으면 숫자판을 닫는다
    else if (command === "tab.escape") {
      if (playhead !== undefined) return;
      if (selected.size > 0 || selecting) clearSelection();
      else closePad();
    } else return;
    // 타브가 처리한 키는 앱 단축키(숫자 = 격자 등)로 넘기지 않는다
    e.preventDefault();
    e.stopPropagation();
    digits = digitKey ? digits : "";
  }

  /** 같은 음을 &로 이은 뒷부분은 다시 치는 음이 아니라 타브에 숫자를 또 쓰지 않는다 */
  const unplayable = $derived(events.reduce((sum, e) => sum + e.notes.filter((x) => !x.at).length, 0));
  /** 음표 볼륨 숫자를 켜면 지판 맨 아래(빠진 음 × 밑)에 더하는 볼륨 줄 높이. 끄면 0이라 지금과 같다 */
  const VOLUME_ROW = 14;
  const volumeRow = $derived(volumeLabels.mode === "off" ? 0 : VOLUME_ROW);
  /** 울리게 두기 표시 (페달 넣기 기록, 실험실을 켰을 때만): 보이는 트랙에 걸린 것. 있으면 지판 맨 아래에 줄 하나 */
  const letRing = $derived.by(() => {
    if (!labs.on) return [];
    const ids = new Set(tracks.map((t) => t.id));
    return pedalMarks(song).filter((m) => m.trackIds.some((id) => ids.has(id)));
  });
  const LET_RING_ROW = 14;
  const letRingRow = $derived(letRing.length > 0 ? LET_RING_ROW : 0);
  const height = $derived(TOP + fontPx + 8 + gap * (tuning.strings.length - 1) + 16 + volumeRow + letRingRow);

  $effect(() => onunplayable?.(unplayable));
  /** 상태줄 "칠 수 없는 음": 누를 때마다 다음 칠 수 없는 음을 고르고 그 자리를 보인다 (끝이면 처음부터) */
  let lastUnplayable: string | undefined;
  export function nextUnplayable(): void {
    const list = events.flatMap((e) => e.notes.filter((x) => !x.at).map((x) => ({ id: x.note.id, at: e.start })));
    if (list.length === 0) return;
    const last = list.findIndex((x) => x.id === lastUnplayable && !!cursor && cmp(x.at, cursor.at) === 0);
    const from = last >= 0 ? last + 1 : Math.max(0, list.findIndex((x) => !cursor || cmp(x.at, cursor.at) >= 0));
    const next = list[from % list.length]!;
    lastUnplayable = next.id;
    selectIds([next.id]);
    moveCursorTo(next.at);
    ensureCursorVisible();
  }

  // 재생선 따라가기: 재생선이 움직일 때만 돈다 (화면 start가 바뀐 것으로는 돌지 않는다). 편집으로 커서 쪽으로 옮긴 직후 잠깐은 쉰다
  $effect(() => {
    const at = playhead;
    if (at === undefined) return;
    untrack(() => {
      const next = followPlayhead(at, start, (width - LEFT) / pxPerWhole, performance.now(), playheadHoldUntil);
      if (next !== undefined) start = next;
    });
  });

  // 음량 레인: 타브 아래 띠. 피아노롤 레인과 같은 그리기·손 동작 (보기 설정도 같이 쓴다)
  let laneCanvas = $state<HTMLCanvasElement | undefined>(undefined);
  const lane = new LaneGesture();
  /** 레인 띠 높이 (값 칸 + 아래 여백 2px, 접으면 0) */
  const laneHeight = $derived.by(() => {
    const size = laneThickness();
    return size > 0 ? size + 2 : 0;
  });
  const laneView = $derived<RollView>({ orientation: "horizontal", width, height: laneHeight, start, pxPerWhole, edgePitch: 0, pxPerKey: 1, keyboard: LEFT, lane: laneHeight, laneGutter: 2 });
  const laneTracks = $derived.by((): LaneTrack[] => {
    const active = song.tracks.find((t) => t.id === activeTrackId);
    if (!active) return [];
    const extra = (laneTrackIds ?? []).filter((id) => id !== active.id).map((id) => song.tracks.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t);
    return [active, ...extra].map((t) => ({ id: t.id, notes: t.notes, melody: !!melodyIds?.has(t.id), locked: !!locked?.has(t.id) }));
  });
  const laneList = $derived(laneItems(laneTracks, new Set(), songJoins(song)));

  function laneXY(e: PointerEvent): [number, number, number] {
    const rect = laneCanvas!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    return [x, e.clientY - rect.top, Math.max(0, start + (x - LEFT) / pxPerWhole)];
  }

  function onlanedown(e: PointerEvent) {
    if (e.pointerType !== "mouse") e.preventDefault();
    if (e.button !== 0 || !laneCanvas) return;
    const role = touchRole(e);
    if (role === "drop") {
      dropped.add(e.pointerId);
      return;
    }
    if (e.pointerType === "pen") dropPan();
    const [x, y, t] = laneXY(e);
    if (x < LEFT) return;
    // 펜 모드의 손가락: 음량 레인에서도 시간 축 옮기기만
    if (role === "pan") {
      fingerPan = { id: e.pointerId, x0: e.clientX, start0: start };
      laneCanvas.setPointerCapture(e.pointerId);
      return;
    }
    if (lane.start(laneView, x, y, t, laneList, volumeRange, touchLike(e), e.shiftKey)) laneCanvas.setPointerCapture(e.pointerId);
  }

  function onlanemove(e: PointerEvent) {
    if (!laneCanvas || dropped.has(e.pointerId) || panTo(e)) return;
    const [x, y, t] = laneXY(e);
    if (lane.drag) lane.move(laneView, x, y, t, laneList, volumeRange, touchLike(e));
    else if ((e.pointerType === "mouse" && e.buttons === 0) || penHover(e)) {
      if (x < LEFT) lane.hover = undefined;
      else lane.hoverAt(t, laneList, activeTrackId, pxPerWhole);
    }
  }

  let resize: { id: number; y0: number; size: number } | undefined;
  function onresizedown(e: PointerEvent) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    resize = { id: e.pointerId, y0: e.clientY, size: laneThickness() };
  }
  function onresizemove(e: PointerEvent) {
    if (!resize || resize.id !== e.pointerId) return;
    const want = resize.size + resize.y0 - e.clientY;
    if (volumeLane.state !== "expanded") {
      if (want < LANE_MIN) return;
      volumeLane.state = "expanded";
    }
    volumeLane.size = Math.round(Math.min(LANE_MAX, Math.max(LANE_MIN, want)));
  }
  function onresizeup(e: PointerEvent) {
    if (resize?.id !== e.pointerId) return;
    resize = undefined;
    saveVolumeLane({ state: volumeLane.state, size: volumeLane.size });
  }

  function onlaneup(e: PointerEvent) {
    if (dropped.delete(e.pointerId)) return;
    if (fingerPan?.id === e.pointerId) {
      fingerPan = undefined;
      return;
    }
    const edits = lane.finish(song.tracks, songJoins(song));
    if (edits.length > 0) onedit?.(edits, "볼륨 레인");
  }

  $effect(() => {
    const c = laneCanvas;
    if (!c || laneHeight <= 0) return;
    void fonts.loaded;
    void themeKey;
    const g = sharpContext(c, width, laneHeight, screenRatio.value, !recording);
    if (!g) return;
    // 그 연주자 트랙만 옅은 선으로 같이 보인다 (타브에 나오는 트랙과 같게)
    drawVolumeLane(g, { view: laneView, song: { ...song, tracks: song.tracks.filter((t) => t.playerId === player || laneTracks.some((l) => l.id === t.id)) }, activeId: activeTrackId, selected: new Set(), colors, range: volumeRange, css }, { ...lane.draw(laneList), label: t("ui.laneName"), beatLines: true, guide: loudnessGuide && volumeLane.guide ? loudnessGuide(loop ?? visibleTime(laneView)) : undefined });
    if (spans) drawLaneSpans(g, { view: laneView, items: laneList, marks: spans, css, range: volumeRange });
    // 타브 커서 칸: 위 지판과 같은 세로 띠 (음량 막대와 커서 자리를 맞춰 보게)
    if (shownCursor) {
      g.fillStyle = css("--accent");
      g.globalAlpha = 0.14;
      g.fillRect(LEFT + (toFloat(shownCursor.at) - start) * pxPerWhole, 0, pxPerWhole / division, laneHeight);
      g.globalAlpha = 1;
    }
    if (playhead !== undefined) {
      g.fillStyle = css("--accent");
      g.fillRect(LEFT + (playhead - start) * pxPerWhole, 0, 2, laneHeight);
    }
  });

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      width = Math.max(100, Math.floor(entry.contentRect.width));
      // 처음 폭을 알았을 때: 앞 보기에서 보이던 재생 위치가 이 화면에서도 보이게
      if (carryPending) {
        carryPending = false;
        start = carryViewStart(carry.place, (width - LEFT) / pxPerWhole, carry.cursor);
      }
    });
    observer.observe(wrap);
    // 휠은 타브 줄 칸뿐 아니라 그 아래 빈 곳·음량 레인 위에서도 시간을 굴린다
    // (예전에는 줄 칸 위에서만 받아서, 빈 곳에서 굴리면 아무 일도 없었다)
    const onwheel = (e: WheelEvent) => {
      if (e.target instanceof Element && e.target.closest(".pad, .tools")) return;
      e.preventDefault();
      // 줄 단위(Firefox 등)·쪽 단위로 오는 휠 값도 픽셀로 바꾼다
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? width : 1;
      if (e.ctrlKey || e.metaKey) pxPerWhole = Math.min(2000, Math.max(40, pxPerWhole * (e.deltaY > 0 ? 0.85 : 1.18)));
      else start = Math.min(timeMax, Math.max(0, start + ((e.deltaY + e.deltaX) * unit) / pxPerWhole));
    };
    host.addEventListener("wheel", onwheel, { passive: false });
    return () => {
      observer.disconnect();
      host.removeEventListener("wheel", onwheel);
    };
  });

  function css(name: string): string {
    return getComputedStyle(host).getPropertyValue(name).trim() || "#888";
  }

  // 녹화 중에는 편집 표시를 비운 값으로 그린다 (recording)
  const NO_IDS: ReadonlySet<string> = new Set();
  const shownCursor = $derived(recording ? undefined : cursor);
  const shownHover = $derived(recording ? undefined : hoverCell);
  const voiceShown = $derived(recording ? undefined : shownVoiceMarks(voiceMarks, shownId));
  /** 마지막으로 그린 표시 칸 (표시 위 풍선이 찾는다) */
  let voiceCells: { readonly mark: VoiceMark; readonly x: number; readonly y: number; readonly w: number; readonly h: number }[] = [];
  function voiceMarkAt(e: PointerEvent): VoiceMark | undefined {
    const [px, py] = point(e);
    return voiceCells.find((c) => px >= c.x - 3 && px <= c.x + c.w + 3 && py >= c.y - 3 && py <= c.y + c.h + 3)?.mark;
  }
  const shownSelected = $derived(recording ? NO_IDS : symbols && symbols.ownerOf.size > 0 ? new Set([...selected].map(shownId)) : selected);
  const shownPlayCursor = $derived(recording ? undefined : playCursor);

  /**
   * 롤 녹화의 그림 공급자 (타브): 화면 캔버스(타브 줄 + 음량 레인)를 위아래로 이어 출력 크기에 비율을 지켜 가운데에 옮긴다.
   * 그리기를 함수로 빼지 않고 화면 그림을 복사하므로 선명도는 화면 크기를 따른다. 녹화 중 화면은 recording으로 편집 표시를 뺀다
   */
  export function recordSource(): RecordSource {
    return {
      withVideo: false,
      draw(g, outWidth, outHeight) {
        g.fillStyle = css("--panel");
        g.fillRect(0, 0, outWidth, outHeight);
        const parts = [canvas, laneHeight > 0 ? laneCanvas : undefined].filter((c): c is HTMLCanvasElement => !!c && c.width > 0 && c.height > 0);
        if (parts.length === 0) return;
        const w = Math.max(...parts.map((c) => c.width));
        const h = parts.reduce((sum, c) => sum + c.height, 0);
        const scale = Math.min(outWidth / w, outHeight / h);
        let y = (outHeight - h * scale) / 2;
        const x = (outWidth - w * scale) / 2;
        for (const c of parts) {
          g.drawImage(c, x, y, c.width * scale, c.height * scale);
          y += c.height * scale;
        }
      },
    };
  }

  $effect(() => {
    if (!canvas) return;
    const ratio = screenRatio.value;
    const g = sharpContext(canvas, width, height, ratio, !recording);
    if (!g) return;
    void fonts.loaded;
    void themeKey;
    g.fillStyle = css("--panel");
    g.fillRect(0, 0, width, height);
    // 기기 픽셀에 맞춘 자리: 점선으로 긋는 세로선도 번지지 않게
    const x = (t: number) => Math.round((LEFT + (t - start) * pxPerWhole) * ratio) / ratio;
    const y = (string: number) => TOP + (string - 1) * gap;
    const end = start + (width - LEFT) / pxPerWhole;

    // 마디 번호 줄 (누르는 곳): 피아노롤 눈금자와 같은 바탕색과 아래 경계선
    g.fillStyle = css("--bg");
    g.fillRect(LEFT, 0, width - LEFT, RULER);
    // 변속 줄도 같은 바탕색으로 칠해 타브 줄과 다른 칸임을 보인다 (바탕 없이 선만 있으면 줄이 하나 더 있는 것처럼 보인다).
    // 아래 끝에는 선을 긋지 않는다 (가로선은 첫 줄 바로 위에서 타브 줄처럼 보인다). 바탕색이 끝나는 곳이 경계다
    g.fillRect(LEFT, RULER, width - LEFT, EVENT_BOTTOM - RULER);
    g.fillStyle = css("--line");
    g.fillRect(LEFT, RULER - 1, width - LEFT, 1);
    // 원곡 파형 띠 (피아노롤과 같은 그리기): 변속 줄 아래, 첫 줄 위. 음 시작 눈금은 타브에 보이는 트랙 음으로
    // 바탕은 마디 번호 줄처럼 먼저 칠하고, 막대·눈금은 마디선 위에 그린다 (피아노롤 띠와 같은 순서)
    if (waveShown && wave && !recording) {
      g.fillStyle = css("--bg");
      g.fillRect(LEFT, WAVE_TOP, width - LEFT, WAVE_SIZE);
    }
    if (CHORD > 0) {
      g.fillStyle = css("--bg");
      g.fillRect(LEFT, CHORD_TOP, width - LEFT, CHORD);
    }
    // 마디선과 마디 번호
    g.font = `${scaledPx(TAB_RULER_FONT)}px "D2Coding", ui-monospace, Consolas, monospace`;
    for (const gl of gridLines(song.timeSig, start, end)) {
      if (gl.kind !== "measure") continue;
      g.fillStyle = css("--line");
      g.fillRect(x(gl.at), 4, 1, y(tuning.strings.length) - 4);
      g.fillStyle = css("--muted");
      g.fillText(String(gl.bar), x(gl.at) + 3, RULER - (TAB_RULER - TAB_RULER_BASELINE));
    }
    // 박·격자 칸 눈금: 마디 번호 줄 아래쪽에만 (타브 줄 위에는 선을 긋지 않아 타브 모양은 그대로). 박은 길게, 칸은 짧게
    g.fillStyle = css("--muted");
    for (const tick of rulerTicks(song.timeSig, division, start, end, pxPerWhole)) {
      const len = tick.kind === "beat" ? 6 : 3;
      g.globalAlpha = tick.kind === "beat" ? 0.9 : 0.6;
      g.fillRect(x(tick.at), RULER - 1 - len, 1, len);
    }
    g.globalAlpha = 1;
    // 커서 칸 세로 띠: 커서가 있는 격자 한 칸을 모든 줄에 옅게 (아래 음량 띠에도 같은 띠). 마디 번호 줄에는 조금 진하게
    const cellW = pxPerWhole / division;
    if (shownCursor) {
      const a = x(toFloat(shownCursor.at));
      g.fillStyle = css("--accent");
      g.globalAlpha = 0.1;
      g.fillRect(a, TOP - fontPx, cellW, y(tuning.strings.length) - TOP + fontPx * 2);
      g.globalAlpha = 0.45;
      g.fillRect(a, RULER - 4, cellW, 3);
      g.globalAlpha = 1;
    }
    // 마우스를 올린 칸도 마디 번호 줄에 옅게 (박 눈금과 맞춰 보게)
    if (shownHover) {
      g.fillStyle = css("--accent");
      g.globalAlpha = 0.25;
      g.fillRect(x(toFloat(shownHover.at)), RULER - 4, cellW, 3);
      g.globalAlpha = 1;
    }
    if (waveShown && wave && !recording) {
      drawWaveStrip(g, {
        peaks: wave.peaks,
        offset: waveDrag?.live ? waveDrag.offset : wave.offset,
        tempo: song.tempo,
        start,
        pxPerWhole,
        axisStart: LEFT,
        length: width - LEFT,
        at: WAVE_TOP,
        size: WAVE_SIZE,
        horizontal: true,
        starts: noteStarts(tracks, start, end),
        screenOf: x,
        css,
        cuts: wave.cuts,
      });
    }
    // 반복 구간 (끄는 중이면 그 범위): 타브 전체에 옅은 띠, 마디 번호 줄은 조금 진하게 (피아노롤과 같은 색)
    const range = recording ? undefined : marking ? ([Math.min(...marking), Math.max(...marking)] as const) : loop;
    if (range && range[1] > range[0]) {
      const a = x(range[0]);
      const b = x(range[1]);
      g.fillStyle = "rgba(127,127,255,0.14)";
      g.fillRect(a, 0, b - a, height);
      g.fillRect(a, 0, b - a, RULER);
    }
    if (bands && !recording) drawRecordBands(g, bands, { horizontal: true, at: x, min: LEFT, max: width, edge: RULER, font: scaledPx(TAB_RULER_FONT), css });
    // 재생 위치: 피아노롤과 같은 점선
    if (shownPlayCursor !== undefined && shownPlayCursor >= start - 0.01 && shownPlayCursor <= end) {
      g.strokeStyle = css("--accent");
      g.lineWidth = 1.5;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(x(shownPlayCursor), 0);
      g.lineTo(x(shownPlayCursor), height);
      g.stroke();
      g.setLineDash([]);
    }

    // 변속: 템포·박자가 바뀌는 자리와 마커를 위쪽 변속 줄에 글자로(위 칸 템포, 아래 칸 박자·마커. 피아노롤과 같다),
    // 타브 전체에 점선으로 (마커는 피아노롤과 같은 곡 데이터).
    // 글자 자리는 누를 때 찾을 수 있게 남긴다 (같은 칸에 여럿이 있으면 옆으로 이어 쓴다)
    const visible = (at: Rat) => toFloat(at) >= start - 0.01 && toFloat(at) < end;
    const changes = [
      ...shownTempo(song.tempo)
        .filter((e) => visible(e.at))
        .map((e) => ({ kind: "tempo" as const, at: e.at, text: `t${e.bpm}`, ...(e.implicit ? { implicit: true } : {}) })),
      ...shownMeters(song.timeSig).filter((e) => visible(e.at)).map((e) => ({ kind: "meter" as const, at: e.at, text: `${e.beats}/${e.unit}` })),
      ...song.markers
        // 메모 줄이 있으면 작업 메모는 메모 줄에만 (두 번 보이지 않게)
        .filter((e) => visible(e.at) && !(memoRow && e.kind === "memo"))
        .map((e) => ({ kind: "marker" as const, at: e.at, text: e.kind === "memo" ? memoLabelText(tabMarkerText(memoText(e)), !!e.done, printBreakOf(e)) : tabMarkerText(e.label), id: e.id, ...(e.kind === "memo" ? { memo: e.done ? ("done" as const) : ("open" as const) } : e.cut ? { cut: true as const, ...(e.pause ? { pause: true as const } : {}) } : {}) })),
      // 조표: 피아노롤 이벤트 줄과 같은 짧은 글자 (G장조 / e단조 → "G/e")
      ...(song.keys ?? []).filter((e) => visible(e.at)).map((e) => ({ kind: "key" as const, at: e.at, text: keyShort(e.fifths) })),
    ];
    g.font = `${eventFont}px "D2Coding", ui-monospace, Consolas, monospace`;
    eventSpots = layoutTabEvents(changes, (at) => x(toFloat(at)), (text) => g.measureText(text).width, (e) => cutIconWidth(eventFont, e.pause));
    const eventColor = { tempo: css("--ev-tempo"), meter: css("--ev-meter"), marker: css("--ev-marker"), key: css("--ev-key") };
    const memoColor = css("--ev-memo");
    // 두 칸 경계 (피아노롤 이벤트 줄처럼). 타브 줄과 헷갈리지 않게 점선으로
    g.strokeStyle = css("--line");
    g.lineWidth = 1;
    g.setLineDash([2, 3]);
    g.beginPath();
    g.moveTo(LEFT, tabEventText(1, eventFont, RULER).top + 0.5);
    g.lineTo(width, tabEventText(1, eventFont, RULER).top + 0.5);
    g.stroke();
    g.setLineDash([]);
    for (const e of eventSpots) {
      const box = tabEventText(e.row, eventFont, RULER);
      const px = x(toFloat(e.at));
      const color = e.memo ? memoColor : eventColor[e.kind];
      const dim = e.cut && e.id !== undefined && deadCuts?.has(e.id);
      if (dim) g.globalAlpha = CUT_DIM;
      g.strokeStyle = color;
      g.lineWidth = e.cut ? CUT_LINE : 1;
      if (!e.cut) g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(px + 0.5, box.top);
      g.lineTo(px + 0.5, y(tuning.strings.length));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = color;
      // 적지 않은 곡 처음 기본 템포는 옅게 (피아노롤과 같다)
      if (e.implicit) g.globalAlpha = 0.55;
      else if (e.memo === "done") g.globalAlpha = 0.4;
      if (e.cut) drawCutIcons(g, e.left, box.top + 1, eventFont, color, e.pause);
      g.fillText(e.text, e.left + (e.cut ? cutIconWidth(eventFont, e.pause) : 0), box.baseline);
      g.globalAlpha = 1;
    }

    if (chordFit && CHORD > 0)
      drawChordRow(g, { fit: chordFit, horizontal: true, axis: [LEFT, width], at: CHORD_TOP, size: CHORD, font: eventFont, screenOf: x, css });

    // 메모 줄: 마디 번호 줄 위 한 줄에 작업 메모만. 깃발과 글, 범위 메모는 띠, 끝낸 메모는 흐리게, 넘치면 말줄임
    if (MEMO > 0) {
      g.save();
      g.font = `${eventFont}px "D2Coding", ui-monospace, Consolas, monospace`;
      const measure = (text: string) => g.measureText(text).width;
      // 화면 앞쪽 밖에서 시작한 범위 메모의 띠도 보이게, 메모는 모두 놓고 그릴 때 자른다
      memoSpots = layoutMemoRow(song.markers, (at) => x(toFloat(at)), measure, width);
      g.fillStyle = css("--line");
      g.fillRect(LEFT, MEMO - 1, width - LEFT, 1);
      g.beginPath();
      g.rect(LEFT, 0, width - LEFT, height);
      g.clip();
      const color = css("--ev-memo");
      const baseline = Math.round((MEMO + eventFont) / 2) - 1;
      const drawMemo = (spot: MemoSpot, shift: number, dragging: boolean) => {
        g.fillStyle = color;
        g.strokeStyle = color;
        const alpha = g.globalAlpha;
        if (spot.endPos !== undefined) {
          g.globalAlpha = alpha * 0.45;
          g.fillRect(spot.pos + shift, MEMO - 4, Math.max(1, spot.endPos - spot.pos), 3);
        }
        g.globalAlpha = alpha;
        g.fillRect(spot.pos + shift, 0, dragging ? 2 : 1, MEMO);
        g.globalAlpha = alpha * (dragging ? 1 : 0.5);
        g.lineWidth = dragging ? 2 : 1;
        g.setLineDash([3, 3]);
        g.beginPath();
        g.moveTo(spot.pos + shift + 0.5, MEMO);
        g.lineTo(spot.pos + shift + 0.5, y(tuning.strings.length));
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = alpha;
        // 주석에서 온 트랙 메모: 점만 그 트랙 색으로
        const part = memoDotSplit(spot);
        if (part.dot) {
          g.fillStyle = (spot.trackId && (colors?.get(spot.trackId) ?? song.tracks.find((tr) => tr.id === spot.trackId)?.color)) || color;
          g.fillText(TRACK_DOT, spot.left + shift, baseline);
          g.fillStyle = color;
        }
        g.fillText(part.rest, spot.left + shift + (part.dot ? measure(part.prefix) : 0), baseline);
      };
      // 시간으로 거르지 않고 모두 그린다(자르기로 화면 밖은 안 보인다): 화면 앞쪽 밖에서 시작한 긴 글도 보이는 만큼 그려
      // 누르기(memoSpotAt)가 잡는 글 칸과 보이는 글 칸이 늘 같게
      for (const spot of memoSpots) {
        g.globalAlpha = memoPress?.live && memoPress.spot?.id === spot.id ? 0.35 : spot.done ? 0.4 : 1;
        drawMemo(spot, 0, false);
      }
      g.globalAlpha = 1;
      if (memoPress?.live && memoPress.spot) drawMemo(memoPress.spot, x(memoPress.to) - memoPress.spot.pos, true);
      g.restore();
    } else memoSpots = [];

    // 줄과 개방현 이름
    const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    g.font = `${fontPx}px "D2Coding", ui-monospace, Consolas, monospace`;
    tuning.strings.forEach((open, i) => {
      g.fillStyle = css("--line");
      g.fillRect(LEFT, y(i + 1), width - LEFT, 1);
      g.fillStyle = css("--muted");
      g.fillText(names[(open + tuning.capo) % 12]!, 6, y(i + 1) + fontPx * 0.36);
    });
    // 카포 꼬리표: 카포가 1 이상이면 줄 이름 칸 위(첫 줄 바로 위)에 "카포 2". 줄 이름은 카포를 더한 소리라 카포를 같이 보인다.
    // 도구 줄 튜닝 칩이 오른쪽 끝으로 갔으므로 눈이 자주 가는 이 자리에도 둔다 (설계_타브_상단_배치 6-4)
    if (tuning.capo > 0) {
      g.font = '10px "D2Coding", ui-monospace, Consolas, monospace';
      g.fillStyle = css("--accent");
      // 줄 이름 칸(LEFT)보다 길면 칸 안에 들어가게 글자 폭을 줄인다 (첫 마디선·박자표와 겹치지 않게)
      g.fillText(t("ui.capoN", { n: tuning.capo }), 2, y(1) - Math.max(fontPx * 0.75, 9), LEFT - 5);
      g.font = `${fontPx}px "D2Coding", ui-monospace, Consolas, monospace`;
    }
    // 볼륨 줄 이름: 줄 이름 칸에 작은 v (무슨 줄인지 알게)
    /** 볼륨 줄 글자 기준선: 맨 아래 줄 숫자와 그 아래 빠진 음 × 밑 */
    const volumeY = y(tuning.strings.length) + fontPx + 4 + VOLUME_ROW;
    if (volumeRow > 0) {
      g.font = '10px "D2Coding", ui-monospace, Consolas, monospace';
      g.fillStyle = css("--muted");
      g.fillText("v", 6, volumeY);
      g.font = `${fontPx}px "D2Coding", ui-monospace, Consolas, monospace`;
    }

    // 프렛 숫자·이음·슬라이드는 줄 이름 칸 오른쪽에만 그린다.
    // 왼쪽으로 스크롤되어 나간 음이 줄 이름(A, E…)을 덮어 "8"처럼 보이던 문제를 막는다
    const labelEdge = 8 + Math.max(...tuning.strings.map((open) => g.measureText(names[(open + tuning.capo) % 12]!).width));
    g.save();
    g.beginPath();
    g.rect(labelEdge, 0, width - labelEdge, height);
    g.clip();

    // 프렛 숫자·이음줄 괄호·× 자리 (tabMarks: 곡의 모든 음이 이 가운데 하나로 보인다).
    // 같은 줄에서 슬라이드로 이어진 음이 너무 붙어 있으면(48분음표 꾸밈음 등) "7\6\5"처럼 한 덩어리로 쓴다
    const tight = fontPx * 1.4;
    // 실험실을 켰으면 하모닉스 표시가 붙은 음을 "<12>"처럼 쓰고, 고스트 노트 숫자는 흐리게 쓴다
    const marks = layoutTabMarks(events, links, x, (text) => g.measureText(text).width, tight, start, end, harmonicLabel, tabBends);
    const ghosts = new Set(tracks.flatMap((tr) => tr.notes.filter(isGhost).map((n) => n.id)));
    const { placed, grouped } = marks;
    const box = (string: number, left: number, w: number) => g.fillRect(left, y(string) - fontPx / 2 - 1, w, fontPx + 2);
    // 이음줄: 숫자보다 먼저 그린다 (괄호가 넓어 뒤에 친 음 숫자를 덮지 않게 숫자가 위에 온다).
    // 앞 숫자와 너무 붙었으면 호 없이 앞 표시 바로 오른쪽에 쓴다 (예전에는 건너뛰어 &로 이은 긴 음이 안 보였다)
    g.textAlign = "left";
    g.strokeStyle = css("--text");
    g.lineWidth = 1.5;
    for (const h of marks.holds) {
      if (h.left + h.width < LEFT - 20 || h.left > width + 20) continue;
      if (h.arc) {
        const yy = y(h.string) - fontPx / 2 - 2;
        g.beginPath();
        g.moveTo(h.arc.from + 2, yy);
        g.quadraticCurveTo((h.arc.from + h.arc.to) / 2, yy - 7, h.arc.to - 2, yy);
        g.stroke();
      }
      g.fillStyle = css("--panel");
      box(h.string, h.left, h.width);
      g.fillStyle = css("--muted");
      g.fillText(h.text, h.left + 2, y(h.string) + fontPx * 0.36);
    }
    // 칸 색 진하기: 고른 트랙 칸 --tab-tint-own, 다른 트랙 칸 --tab-tint, 고른 트랙 숫자 굵기 --tab-own-weight (다른 트랙 진하기·차분하게 보기가 바꾼다).
    // 숫자마다 CSS를 읽지 않게 한 번만 읽는다
    const alphaOf = (name: string, fallback: number) => {
      const a = Number.parseFloat(css(name));
      return Number.isFinite(a) && a >= 0 && a <= 1 ? a : fallback;
    };
    const tintOwn = alphaOf("--tab-tint-own", 0.62);
    const tintOther = alphaOf("--tab-tint", 0.16);
    const ownBold = Number.parseFloat(css("--tab-own-weight")) >= 600;
    const panelColor = css("--panel");
    /** 고른 트랙 숫자 색. 어두운 화면에서는 밝은 칸에 검은 숫자 (--tab-own-ink) */
    const ownInk = css("--tab-own-ink");
    const inkFlipped = ownInk !== css("--text");
    /** 고른 트랙 칸 색 (트랙 색마다 한 번만 센다) */
    const ownCells = new Map<string, string>();
    const ownCell = (tint: string) => {
      let cell = ownCells.get(tint);
      if (cell === undefined) ownCells.set(tint, (cell = cellColor(tint, tintOwn, panelColor, ownInk)));
      return cell;
    };
    const fontNormal = `${fontPx}px "D2Coding", ui-monospace, Consolas, monospace`;
    const fontBold = `bold ${fontNormal}`;
    voiceCells = [];
    /** 먼저 시작하게 밀 악구의 글: 같은 자리의 여러 줄은 맨 윗줄 위에 하나만 (아랫줄 글이 숫자를 가리지 않게) */
    const early = new Map<string, { readonly text: string; readonly x: number; readonly y: number }>();
    for (const f of marks.frets) {
      g.fillStyle = panelColor;
      box(f.string, f.left, f.width);
      // 트랙 색 설정을 켰고 트랙이 둘 이상이면 숫자 칸을 그 트랙 색으로 옅게 칠하고, 고른 트랙이 아닌 숫자는 흐리게 쓴다
      const owner = trackOf.get(f.ids[0]!);
      const tint = tabTint.on && tracks.length > 1 && owner ? colors?.get(owner) : undefined;
      const own = owner === activeTrackId;
      if (tint) {
        g.globalAlpha = own ? 1 : tintOther;
        if (g.globalAlpha > 0) {
          g.fillStyle = own ? ownCell(tint) : tint;
          box(f.string, f.left, f.width);
        }
        g.globalAlpha = 1;
      }
      // 고른 음: 숫자 칸을 강조색으로 옅게 (트랙 색 위에 덧칠해 알아보게)
      if (f.ids.some((id) => shownSelected.has(id))) {
        g.globalAlpha = 0.38;
        g.fillStyle = css("--accent");
        box(f.string, f.left, f.width);
        g.globalAlpha = 1;
        // 칸이 이미 밝으면 덧칠이 잘 안 보이므로 테두리도 두른다
        if (tint && own && inkFlipped) {
          g.strokeStyle = css("--text");
          g.lineWidth = 1.5;
          g.strokeRect(f.left - 0.5, y(f.string) - fontPx / 2 - 1.5, f.width + 1, fontPx + 3);
        }
      }
      const isGhostCell = f.ids.every((id) => ghosts?.has(id));
      g.fillStyle = tint && own ? ownInk : css(tint || isGhostCell ? "--muted" : "--text");
      if (tint && own && isGhostCell) g.globalAlpha = 0.6;
      // 고른 트랙 숫자는 굵게 (--tab-own-weight. 트랙 색을 칠할 때만: 한 트랙만 보이면 모두 같은 굵기)
      const bold = !!tint && own && ownBold;
      if (bold) g.font = fontBold;
      g.fillText(f.text, f.left + 2, y(f.string) + fontPx * 0.36);
      if (bold) g.font = fontNormal;
      g.globalAlpha = 1;
      const voice = voiceShown && f.ids.map((id) => voiceShown.get(id)).find((m) => m);
      if (voice) {
        const cell = { x: f.left - 1, y: y(f.string) - fontPx / 2 - 1.5, w: f.width + 2, h: fontPx + 3 };
        drawVoiceMark(g, voice, cell, { warn: css("--state-stale"), bg: panelColor });
        voiceCells.push({ mark: voice, ...cell });
        // 고치기 창에서 끝을 줄일 음: 숫자 뒤로 새 길이만큼 선을 긋고 새 끝에 짧은 세로선
        if (voice.end !== undefined && !voice.remove) {
          const end = Math.max(f.left + f.width + 3, x(voice.end));
          const line = y(f.string) + fontPx / 2;
          g.fillStyle = css("--state-stale");
          g.fillRect(f.left, line - 1, end - f.left, 2);
          g.fillRect(end - 1, line - fontPx / 2 - 2, 2, fontPx / 2 + 3);
        }
        // 먼저 시작하게 밀 악구: 첫 음 위에 화살표와 ms
        if (voice.early !== undefined) {
          const label = { text: earlyText(voice.early), x: f.left, y: y(f.string) - fontPx / 2 - 4 };
          const was = early.get(`${label.text}@${label.x}`);
          if (!was || label.y < was.y) early.set(`${label.text}@${label.x}`, label);
        }
      }
      if (mergeMarks) {
        const top = y(f.string) - fontPx / 2 - 1;
        if (f.ids.some((id) => mergeMarks.dropped.has(id))) {
          g.strokeStyle = css("--danger");
          g.lineWidth = 2;
          g.setLineDash([3, 3]);
          g.strokeRect(f.left - 1, top - 1, f.width + 2, fontPx + 4);
          g.setLineDash([]);
        } else if (f.ids.some((id) => mergeMarks.trimmed.has(id))) {
          g.fillStyle = css("--danger");
          g.fillRect(f.left + f.width, top - 1, 2.5, fontPx + 4);
        }
        // 앞 음이 빠져 시작이 당겨질 음은 숫자 왼쪽에
        if (f.ids.some((id) => mergeMarks.pulled?.has(id))) {
          g.fillStyle = css("--accent");
          g.fillRect(f.left - 2.5, top - 1, 2.5, fontPx + 4);
        }
      }
    }
    for (const e of early.values()) drawVoiceEarly(g, e.text, e.x, e.y, { ink: css("--accent"), bg: panelColor });
    // 접혀 나는 음: 숫자 위에 옮겨 나는 쪽 화살표. 윗줄 숫자에 닿지 않게 줄 사이 빈 높이에 맞춘다 (녹화에는 넣지 않는다)
    if (folds.size > 0 && !recording) {
      const size = Math.min(fontPx * 0.6, Math.max(5, gap - fontPx - 3));
      g.strokeStyle = css("--text");
      g.lineWidth = 1.4;
      for (const f of marks.frets) {
        const shift = f.ids.map((id) => folds.get(id) ?? 0).find((d) => d !== 0);
        if (shift) strokeFoldArrow(g, f.left + f.width / 2, y(f.string) - fontPx / 2 - 2 - size / 2, size, shift > 0);
      }
    }
    if (mergeMarks?.groups) drawTabBands(g, mergeMarks.groups, { x, top: y(1) - fontPx / 2 - 5, min: labelEdge, max: width, color: css("--accent") });
    if (symbols) drawTabSymbols(g, { marks: symbols.marks, song: symbols.song, tuning, frets: marks.frets, x, y, fontPx, color: css("--text"), panel: panelColor });
    g.font = fontNormal;
    // 게임 밖 길이 (실험실 looseLength): 숫자 칸(빈틈은 앞 음 줄의 그 시간)에 겹쳐 그릴 자리. 타브로 못 치는 음이면 × 줄에
    const pins: PlacedPin[] = [];
    if (looseView.total > 0) {
      const cells = new Map(marks.frets.flatMap((f) => f.ids.map((id) => [id, f] as const)));
      for (const tr of tracks) {
        for (const pin of loosePins(tr.notes, looseView.spots(tr))) {
          const cell = cells.get(shownId(pin.noteId));
          const string = cell?.string ?? placed.get(shownId(pin.noteId))?.string ?? tuning.strings.length + 1;
          const onNote = pin.spot.kind === "n";
          const left = onNote && cell ? cell.left : x(toFloat(pin.spot.at));
          if (left < labelEdge || left > width) continue;
          pins.push({ ...pin, x: left, y: y(string) - fontPx / 2 - 1, w: onNote ? (cell?.width ?? fontPx) : toFloat(pin.spot.len) * pxPerWhole, h: fontPx + 2 });
        }
      }
    }
    if (pins.length > 0 || untrack(() => loosePlaced.length) > 0) loosePlaced = pins;
    g.textAlign = "center";
    for (const m of marks.missing) {
      const text = "×".repeat(m.count);
      g.fillStyle = css("--danger");
      g.fillText(text, fretCenter(x(m.t), g.measureText(text).width), y(tuning.strings.length) + fontPx + 4);
    }
    // 슬라이드: 숫자 사이에 선 (다른 줄로 갈 수밖에 없는 슬라이드는 흐리게). 너무 붙은 것은 덩어리 글자로 이미 썼다
    g.strokeStyle = css("--text");
    g.lineWidth = 1.5;
    for (const l of links) {
      if (l.kind !== "slide" || grouped.has(l.to)) continue;
      const a = placed.get(l.from);
      const b = placed.get(l.to);
      if (!a || !b || x(b.t) < LEFT - 20 || x(a.t) > width + 20) continue;
      g.globalAlpha = a.string === b.string ? 1 : 0.4;
      const tilt = (l.up ? 1 : -1) * Math.max(4, fontPx * 0.35);
      g.beginPath();
      // 앞 숫자 칸 오른쪽 끝에서 뒤 숫자 칸 왼쪽 끝까지
      const wa = g.measureText(String(a.fret)).width;
      g.moveTo(fretCenter(x(a.t), wa) + wa / 2 + 3, y(a.string) + tilt);
      g.lineTo(fretBoxLeft(x(b.t)) - 1, y(b.string) - tilt);
      g.stroke();
      g.globalAlpha = 1;
    }
    // 악보책 자르는 자리: 빗금 구간의 숫자도 흐려지게 숫자 뒤에 그린다
    if (books && !recording) drawBooks(g, books, { at: x, horizontal: true, min: LEFT, max: width, from: EVENT_BOTTOM, to: height, css });
    // 두드려 넣고 높이를 아직 채우지 않은 음: 숫자에 점선 칸 / 높이만 다시 넣기에서 바꿀 음: 강조색 굵은 칸
    if (unfilled?.size || repitchTarget?.size) {
      for (const f of marks.frets) {
        const top = y(f.string) - fontPx / 2 - 2;
        if (f.ids.some((id) => repitchTarget?.has(id))) {
          g.strokeStyle = css("--accent");
          g.lineWidth = 2.5;
          g.strokeRect(f.left - 2, top - 1, f.width + 4, fontPx + 6);
        } else if (f.ids.some((id) => unfilled?.has(id))) {
          g.strokeStyle = css("--text");
          g.lineWidth = 1.2;
          g.setLineDash([3, 2]);
          g.strokeRect(f.left - 1, top, f.width + 2, fontPx + 4);
          g.setLineDash([]);
        }
      }
    }
    g.strokeStyle = css("--danger");
    g.lineWidth = 2;
    for (const e of missEvents) {
      const left = fretBoxLeft(x(toFloat(e.start)));
      if (left > width + 20 || left < LEFT - 40) continue;
      for (const { at } of e.notes) {
        const [cx, cy] = [left + 6, y(at?.string ?? 1)];
        g.beginPath();
        g.moveTo(cx - 4, cy - 4);
        g.lineTo(cx + 4, cy + 4);
        g.moveTo(cx + 4, cy - 4);
        g.lineTo(cx - 4, cy + 4);
        g.stroke();
      }
    }
    // 녹음 중 친 음: 녹음 색 칸에 프렛 숫자 (곡 숫자 위에). 올려 본 다른 녹음은 흐린 칸
    g.textAlign = "left";
    for (const [e, fill] of [...otherEvents.map((e) => [e, "--muted"] as const), ...ghostEvents.map((e) => [e, "--danger"] as const)]) {
      const left = fretBoxLeft(x(toFloat(e.start)));
      if (left > width + 20 || left < LEFT - 40) continue;
      for (const { at } of e.notes) {
        if (!at) continue;
        const text = String(at.fret);
        const w = g.measureText(text).width + 4;
        g.fillStyle = css(fill);
        g.globalAlpha = fill === "--muted" ? 0.6 : 1;
        box(at.string, left, w);
        g.globalAlpha = 1;
        g.fillStyle = "#fff";
        g.fillText(text, left + 2, y(at.string) + fontPx * 0.36);
      }
    }
    if (spans) drawTabSpans(g, { marks: spans, song, incoming: spanNotes, frets: marks.frets, shownId, x, y, left: fretBoxLeft, fontPx, bottom: y(tuning.strings.length) + fontPx, minX: labelEdge, maxX: width, css, laneShown: laneHeight > 0 && volumeLane.state === "expanded" });
    // 볼륨 줄: 고르는 트랙 음의 v (피아노롤 볼륨 숫자와 같은 규칙). 프렛 숫자와 같은 왼쪽 끝에, 앞 숫자와 겹치면 건너뛴다.
    // 고른 음이면 진하게. 그리기만 한다 (누르기는 지판 칸 규칙 그대로)
    const own = drawTracks.find((t) => t.id === activeTrackId);
    if (volumeRow > 0 && own) {
      g.textAlign = "left";
      g.font = '11px "D2Coding", ui-monospace, Consolas, monospace';
      const labels = volumeLabelNotes(own.notes, volumeLabels.mode, start - 0.01, end, undefined, songJoins(song));
      let prevEnd: number | undefined;
      for (const n of [...own.notes].filter((m) => labels.has(m.id)).sort((a, b) => cmp(a.start, b.start))) {
        const text = `v${labels.get(n.id)}`;
        const left = fretBoxLeft(x(toFloat(n.start)));
        if (!labelFits(prevEnd, left, 2)) continue;
        prevEnd = left + g.measureText(text).width;
        g.fillStyle = css(shownSelected.has(n.id) ? "--text" : "--muted");
        g.fillText(text, left + 2, volumeY);
      }
      g.font = `${fontPx}px "D2Coding", ui-monospace, Consolas, monospace`;
    }
    // 울리게 두기 (페달 넣기 G-2, 실험실): 지판 맨 아래(볼륨 줄 밑)에 "let ring"과 점선 꺾쇠. 곡 전체에 걸었으면 "let ring throughout" 한 번
    if (letRingRow > 0) {
      const ringY = y(tuning.strings.length) + fontPx + 4 + volumeRow + LET_RING_ROW - 2;
      g.font = 'italic 11px "D2Coding", ui-monospace, Consolas, monospace';
      g.lineWidth = 1;
      for (const m of letRing) {
        g.fillStyle = css(m.edited ? "--muted" : "--text");
        g.strokeStyle = g.fillStyle;
        if (m.throughout) {
          const from = toFloat(m.spans[0]!.down);
          const to = toFloat(m.spans.at(-1)!.up);
          if (to < start || from > end) continue;
          g.fillText("let ring throughout", Math.max(labelEdge + 2, x(from)), ringY);
          continue;
        }
        for (const sp of m.spans) {
          const from = toFloat(sp.down);
          const to = toFloat(sp.up);
          if (to < start || from > end) continue;
          const a = Math.max(labelEdge + 2, x(from));
          const b = x(to);
          const label = from < start ? "(let ring)" : "let ring";
          g.fillText(label, a, ringY);
          const lineFrom = a + g.measureText(label).width + 4;
          const lineY = ringY - 4;
          g.setLineDash([3, 3]);
          g.beginPath();
          g.moveTo(lineFrom, lineY);
          g.lineTo(Math.max(lineFrom, b - 2), lineY);
          g.stroke();
          g.setLineDash([]);
          if (b - 2 > lineFrom) {
            g.beginPath();
            g.moveTo(b - 2, lineY);
            g.lineTo(b - 2, lineY - 6);
            g.stroke();
          }
        }
      }
      g.font = `${fontPx}px "D2Coding", ui-monospace, Consolas, monospace`;
    }
    g.textAlign = "left";
    g.restore();

    // 타브 커서: 그 줄·그 자리에 칸 표시
    if (shownCursor) {
      // 숫자 칸(한 자리 숫자)을 감싸게 숫자와 같은 만큼 오른쪽으로
      g.font = `${fontPx}px "D2Coding", ui-monospace, Consolas, monospace`;
      // 왼쪽 끝은 숫자 칸 왼쪽(마디선을 덮지 않게), 가운데는 숫자 가운데
      const at = x(toFloat(shownCursor.at));
      const cx = fretCenter(at, g.measureText("0").width);
      const left = fretBoxLeft(at);
      g.strokeStyle = css("--accent");
      g.lineWidth = 2;
      g.strokeRect(left, y(shownCursor.string) - fontPx * 0.7, Math.max((cx - left) * 2, fontPx * 1.2), fontPx * 1.4);
    }
    // 누를 칸 미리보기: 커서와 같은 모양의 옅은 점선 네모 (커서와 같은 칸이면 그리지 않는다)
    if (shownHover && !(shownCursor && shownCursor.string === shownHover.string && cmp(shownCursor.at, shownHover.at) === 0)) {
      g.font = `${fontPx}px "D2Coding", ui-monospace, Consolas, monospace`;
      const at = x(toFloat(shownHover.at));
      const cx = fretCenter(at, g.measureText("0").width);
      const left = fretBoxLeft(at);
      g.strokeStyle = css("--accent");
      g.lineWidth = 1.5;
      g.globalAlpha = 0.6;
      g.setLineDash([3, 2]);
      g.strokeRect(left, y(shownHover.string) - fontPx * 0.7, Math.max((cx - left) * 2, fontPx * 1.2), fontPx * 1.4);
      g.setLineDash([]);
      g.globalAlpha = 1;
    }

    if (playhead !== undefined) {
      g.fillStyle = css("--accent");
      g.fillRect(x(playhead), 0, 2, height);
    }
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="tab" bind:this={host} tabindex="0" role="application" {onkeydown}>
  <!-- 숫자판이 열리면 지판 칸이 줄어드니 위치와 상관없이 위에 붙인다 -->
  <div class="canvas-wrap" bind:this={wrap} data-align={align} style:min-height={padOpen ? `min(${height}px, 45%)` : undefined}>
    <!-- 캔버스와 그 위에 겹치는 게임 밖 길이 표시를 한 칸에 묶는다 (지판 위치를 옮겨도 같이 움직인다) -->
    <div class="sheet" style:width="{width}px" style:height="{height}px">
    <!-- 영상에는 ClearType의 색 번짐이 들어가지 않게, 녹화 중에는 글자를 회색조로 그리는 캔버스로 바꾼다 (sharpContext의 opaque) -->
    {#key recording}
    <canvas
      bind:this={canvas}
      use:voiceTips={voiceMarkAt}
      class:event-hover={!!eventHover || rulerHover || cutHover}
      class:wave-hover={waveHover || !!waveDrag}
      title={memoHover ? memoHover.text : cutHover ? t("ui.cutPieceOpen") : rulerHover ? t("ui.tabRulerHelp") : eventHover ? (eventHover.kind === "marker" ? t("ui.tabMarkerEdit", { name: markerName(eventHover) }) : t(eventHover.kind === "tempo" ? "ui.tabTempoEdit" : eventHover.kind === "key" ? "ui.tabKeyEdit" : "ui.tabMeterEdit")) : bandHover !== undefined ? t(bandHover === 0 ? "ui.tabTempoAdd" : "ui.tabMarkerAdd") : undefined}
      {ondblclick}
      onpointerleave={() => (chordHover(undefined), (memoHover = undefined), (eventHover = undefined), (bandHover = undefined), (rulerHover = false), (waveHover = false), (cutHover = false), (hoverCell = undefined))} {onpointerdown} {onpointermove} {onpointerup} onpointercancel={onpointerup} oncontextmenu={(e) => (memoRowAt(e) || inChordRow(e.offsetX, e.offsetY)) && e.preventDefault()}></canvas>
    {/key}
    {#if chords?.sparse}<ChordRowHint style="left:{LEFT - 20}px;top:{CHORD_TOP + 1}px" />{/if}
    {#if bookLabels.length > 0}
      <div class="book-labels" style="left:{LEFT}px;top:0;width:{Math.max(0, width - LEFT)}px;height:{RULER}px"><BookLabels spots={bookLabels} onopen={onbook} /></div>
    {/if}
    {#if loosePlaced.length > 0}<LooseMarks pins={loosePlaced} {width} />{/if}
    </div>
  </div>
  {#if laneHeight > 0 && !padOpen}
    <!-- 높이 손잡이: 위로 끌면 레인이 커진다 (얇은 띠에서 끌어도 크게 펼쳐진다) -->
    <div
      class="lane-resize"
      role="separator"
      aria-orientation="horizontal"
      aria-label={t("ui.laneResize")}
      title={t("ui.laneResize")}
      onpointerdown={onresizedown}
      onpointermove={onresizemove}
      onpointerup={onresizeup}
      onpointercancel={onresizeup}
      ondblclick={() => saveVolumeLane({ state: volumeLane.state === "expanded" ? "compact" : "expanded" })}
    ><span class="grip"></span></div>
    {#key recording}
    <canvas
      class="lane"
      bind:this={laneCanvas}
      title={t("ui.laneHelp")}
      onpointerdown={onlanedown}
      onpointermove={onlanemove}
      onpointerup={onlaneup}
      onpointercancel={(e) => {
        // 버린 손바닥·옮기던 손가락의 취소는 그 포인터만 잊는다 (펜으로 그리던 음량은 그대로)
        if (dropped.delete(e.pointerId)) return;
        if (fingerPan?.id === e.pointerId) {
          fingerPan = undefined;
          return;
        }
        lane.cancel();
      }}
      onpointerleave={() => {
        if (!lane.drag) lane.hover = undefined;
      }}
    ></canvas>
    {/key}
  {/if}
  {#if padOpen}
    <!-- 프렛 숫자판: 화면 키보드가 없는 터치 기기에서 타브 입력.
         좁은 화면에서도 지판이 보이게 높이를 줄이고, 닫기는 맨 윗줄 오른쪽에 늘 둔다 -->
    <div class="pad" class:guard={padGuard} role="group" aria-label={t("ui.fretPad")}>
      <div class="pad-top">
        <div class="moves">
          <button title={t("ui.fretPadLeft")} onclick={() => moveCursor("left")}><Icon name="chevron-left" fixed /></button>
          <button title={t("ui.fretPadRight")} onclick={() => moveCursor("right")}><Icon name="chevron-right" fixed /></button>
          <button title={t("ui.fretPadUp")} onclick={() => moveCursor("up")}><Icon name="chevron-up" fixed /></button>
          <button title={t("ui.fretPadDown")} onclick={() => moveCursor("down")}><Icon name="chevron-down" fixed /></button>
          <button data-guide="tab.padTie" title={t("ui.fretPadTieHelp")} onclick={() => (ensureCursorVisible(), tieKey())}>{t("ui.fretPadTie")}</button>
          <button onclick={() => (ensureCursorVisible(), deleteKey())}>{t("ui.fretPadDelete")}</button>
          <!-- 넣은 뒤: 옆으로(멜로디) | 쌓기(같은 시간 위아래). 두 칸 전환이라 지금 어느 쪽인지 늘 보인다 -->
          <span class="seg flow" role="group" aria-label={t("ui.inputFlow")}><button class:on={!(padChord)} aria-pressed={!(padChord)} title={t("ui.inputNextHelp")} onclick={() => (padChord = false)}>{t("ui.inputNext")}</button><button class:on={padChord} aria-pressed={padChord} title={t("ui.fretPadChordHelp")} onclick={() => (padChord = true)}>{t("ui.fretPadChord")}</button></span>
          <VolumeBox
            bind:value={volume}
            min={volumeRange.min}
            max={volumeRange.max}
            selected={cursorVolume}
            onselected={setCursorVolume}
            large
          />
          <label class="advance"><input type="checkbox" bind:checked={padAdvance} /> {t("ui.fretPadAdvance")}</label>
          <!-- 지판 위치: 숫자판이 열리면 아래 도구 띠가 숨고 좁은 창은 위 도구줄에서도 빠지므로 여기에도 둔다 -->
          <button
            class="tab-align"
            title={t("ui.tabAlign", { now: t(TAB_ALIGN_LABEL[align]), next: t(TAB_ALIGN_LABEL[nextTabAlign(align)]) })}
            aria-label={t("ui.tabAlign", { now: t(TAB_ALIGN_LABEL[align]), next: t(TAB_ALIGN_LABEL[nextTabAlign(align)]) })}
            onclick={cycleAlign}>{TAB_ALIGN_ICON[align]}</button
          >
        </div>
        <!-- 고르기: 옆으로 미는 줄 밖에 두어 좁은 화면에서도 늘 보인다 -->
        <button class="select" data-guide="tab.padSelect" class:on={selecting} aria-pressed={selecting} title={t("ui.fretPadSelectHelp")} onclick={toggleSelecting}>{t("ui.fretPadSelect")}</button>
        {#if noteLength !== undefined && onnotelength}
          <!-- 음 길이: 옆으로 미는 줄 밖에 두어 좁은 화면에서도 늘 보인다 -->
          <label class="length" title={t("ui.noteLengthHelp")}>
            {t("ui.noteLength")}
            <select value={noteLength} onchange={pickLength}>
              {#each noteLengths as l (l)}<option value={l}>{lengthLabel(l)}</option>{/each}
              {#if ontuplet}<option value={TUPLET_PICK}>{t("ui.noteLengthTupletPick")}</option>{/if}
            </select>
          </label>
        {/if}
        <button class="close" title={t("ui.fretPadClose")} aria-label={t("ui.fretPadClose")} onclick={closePad}>×</button>
      </div>
      {#if noteLength !== undefined && onnotelength}
        <!-- 음표 입력판: 한 줄로 깔고 넘치면 옆으로 민다. 눌린 단추가 새 음 길이이고, 커서 음이 있으면 그 음에도 적용한다 -->
        <div class="lengths" data-guide="tab.padLengths" role="group" aria-label={t("ui.lengthPad")}>
          {#each padLengths(noteLengths, fretPadPrefs.triplets, tupletPrefs.pad ? tupletLength : undefined) as l (l)}
            {@const on = padPressed(l, noteLength)}
            <button class:on class:loose={looseView.outside(l)} aria-pressed={on} title={lengthLabel(l)} onclick={() => changeLength(l)}>
              {l === "grid" ? t("ui.lengthPadGrid") : on && !l.endsWith(".") && noteLength.endsWith(".") ? `${l}.` : l}
            </button>
          {/each}
          <!-- 점 붙이기·떼기: 음 길이 단추 끝에 둔다 -->
          {#if ondot}<button class="dot" title={t("ui.dotToggleHelp")} aria-label={t("ui.dotToggle")} onclick={ondot}>.</button>{/if}
        </div>
      {/if}
      <!-- 좁으면 두 줄로 나눈다(24프렛이면 0~12, 13~24). 넓은 화면(아이패드 가로 전체화면 등)은 한 줄에 모두 -->
      <div class="frets" style:--fret-cols-2={Math.ceil((tuning.maxFret + 2) / 2)} style:--fret-cols-1={tuning.maxFret + 1 + (ondot && (noteLength === undefined || !onnotelength) ? 1 : 0)}>
        {#each Array.from({ length: tuning.maxFret + 1 }, (_, i) => i) as fret (fret)}
          <button onclick={() => padFret(fret)}>{fret}</button>
        {/each}
        <!-- 음표 입력판이 없을 때만 점 단추를 두 줄 끝의 빈 칸(마지막 프렛 다음)에 둔다 -->
        {#if ondot && (noteLength === undefined || !onnotelength)}<button class="dot" title={t("ui.dotToggleHelp")} aria-label={t("ui.dotToggle")} onclick={ondot}>.</button>{/if}
      </div>
    </div>
  {/if}
  <!-- 시간 스크롤 (휠과 같음)과 확대·축소. 숫자판을 띄운 동안은 지판 자리를 위해 시간 스크롤만 남겨 숫자판 위에 둔다
       (터치로는 휠이 없어, 숫자판을 내리지 않고도 곡을 옆으로 옮길 수 있어야 한다) -->
  <div class="tools" class:pad-open={padOpen} class:guard={padGuard}>
  <input
    class="scroll"
    type="range"
    aria-label={t("ui.rollScrollTime")}
    title={t("ui.rollScrollTime")}
    min="0"
    max={timeMax}
    step="0.0625"
    value={start}
    oninput={(e) => (start = Number(e.currentTarget.value))}
  />
    <span class="zoom lane-tools">
      {#if volumeLane.state === "collapsed"}
        <button class="small" title={t("ui.laneOpen")} onclick={() => saveVolumeLane({ state: "compact" })}>{t("ui.laneName")} ▲</button>
      {:else}
        {#if onlanetoggle}
          <!-- 같이 그릴 트랙 고르기 (터치에는 Ctrl+클릭이 없다) -->
          <LaneTrackPicker buttonClass="small" tracks={song.tracks} players={song.players} activeId={activeTrackId} laneIds={laneTrackIds ?? []} ontoggle={onlanetoggle} onclear={onclearlane} label={t("ui.laneTracks", { n: laneTracks.length })} />
        {:else if laneTracks.length > 1}<span class="muted" title={t("ui.laneMultiHelp")}>{t("ui.laneTracks", { n: laneTracks.length })}</span>{/if}
        {#if volumeLane.state === "expanded"}
          <button class="small" class:on={volumeLane.mode === "brush"} onclick={() => saveVolumeLane({ mode: "brush" })}>{t("ui.laneBrush")}</button>
          <button class="small" class:on={volumeLane.mode === "line"} onclick={() => saveVolumeLane({ mode: "line" })}>{t("ui.laneLine")}</button>
          {#if loudnessGuide}
            <button class="small" class:on={volumeLane.guide} aria-pressed={volumeLane.guide} title={t("ui.laneGuideHelp")} onclick={() => saveVolumeLane({ guide: !volumeLane.guide })}>{t("ui.laneGuide")}</button>
          {/if}
          <button class="small" title={t("ui.laneShrink")} onclick={() => saveVolumeLane({ state: "compact" })}>{t("ui.laneName")} ▼</button>
        {:else}
          <button class="small" title={t("ui.laneExpand")} onclick={() => saveVolumeLane({ state: "expanded" })}>{t("ui.laneName")} ▲</button>
        {/if}
        <button class="small" title={t("ui.laneCollapse")} onclick={() => saveVolumeLane({ state: "collapsed" })}>×</button>
      {/if}
    </span>
    <!-- 닫은 숫자판을 다시 연다 (숫자판이 떠 있는 동안은 이 줄이 숨는다) -->
    <button class="small open-pad" data-guide="tab.padOpen" title={t("ui.fretPadOpenHelp")} aria-label={t("ui.fretPadOpen")} onclick={openPad}>{t("ui.fretPadOpen")}</button>
    <!-- 확대·타브 크기·지판 위치: PC·터치 모두 여기 (보기 조절은 보기 안에. 위 도구 줄은 입력에 쓰는 것만, 설계_타브_상단_배치 3장 5) -->
      <span class="zoom">
        <button class="small" title={names ? undefined : t("ui.tabFitAllHelp")} aria-label={t("ui.fitAll")} use:buttonName={{ on: names, name: t("ui.fitAll") }} onclick={fitAll}><Icon name="maximize" size={14} fixed /></button>
        <button class="small" title={names ? undefined : t("ui.zoomOutTime")} aria-label={t("ui.zoomOutTime")} use:buttonName={{ on: names, name: t("ui.zoomOutTime") }} onclick={() => zoomTime(1 / 1.25)}><Icon name="arrows-h" size={14} fixed /><Icon name="minus" size={12} fixed /></button>
        <button class="small" title={names ? undefined : t("ui.zoomInTime")} aria-label={t("ui.zoomInTime")} use:buttonName={{ on: names, name: t("ui.zoomInTime") }} onclick={() => zoomTime(1.25)}><Icon name="arrows-h" size={14} fixed /><Icon name="plus" size={12} fixed /></button>
        <button class="small" title={names ? undefined : t("ui.tabSmaller")} aria-label={t("ui.tabSmaller")} use:buttonName={{ on: names, name: t("ui.tabSmaller") }} onclick={() => resizeTab(-1)}>A−</button>
        <button class="small" title={names ? undefined : t("ui.tabBigger")} aria-label={t("ui.tabBigger")} use:buttonName={{ on: names, name: t("ui.tabBigger") }} onclick={() => resizeTab(1)}>A+</button>
        <button
          class="small tab-align"
          title={t("ui.tabAlign", { now: t(TAB_ALIGN_LABEL[align]), next: t(TAB_ALIGN_LABEL[nextTabAlign(align)]) })}
          aria-label={t("ui.tabAlign", { now: t(TAB_ALIGN_LABEL[align]), next: t(TAB_ALIGN_LABEL[nextTabAlign(align)]) })}
          onclick={cycleAlign}>{TAB_ALIGN_ICON[align]}</button
        >
      </span>
  </div>
</div>

<style>
  /* 악보책 이름표가 건반·줄 이름 위로 넘어가지 않게 자르는 칸 (칸 자체는 눌림을 받지 않는다) */
  .book-labels {
    position: absolute;
    overflow: hidden;
    pointer-events: none;
  }
  /* ui-scale: fixed — 캔버스 그림과 자리를 맞추므로 화면 배율을 따르지 않는다 (lib/uiScale.ts). 안쪽은 롤·타브 확대로 키운다 */
  .tab {
    /* 칸 높이를 다 쓰고, 줄이 많으면 캔버스 칸 안에서 스크롤한다 */
    height: 100%;
    display: flex;
    flex-direction: column;
    outline: none;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    overflow: hidden;
  }
  .tab:focus-visible,
  .tab:focus-within {
    border-color: var(--accent-focus);
  }
  .lane-resize {
    flex: none;
    height: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-top: 1px solid var(--line);
    cursor: ns-resize;
    touch-action: none;
  }
  .lane-resize:hover {
    background: color-mix(in srgb, var(--accent) 25%, transparent);
  }
  .lane-resize .grip {
    width: 36px;
    height: 4px;
    border-radius: var(--progress-radius);
    background: var(--accent);
    opacity: 0.7;
    pointer-events: none;
  }
  canvas.lane {
    flex: none;
    /* 손가락·펜으로 그을 때 화면이 같이 움직이지 않게 */
    touch-action: none;
    cursor: crosshair;
  }
  /* 칸 고르기(붓·직선)는 세그먼트처럼 고른 면, 켜고 끄는 안내선(aria-pressed)은 켜짐 표시라 옅은 강조색 (공통 UI 규격) */
  .lane-tools button.on:not([aria-pressed]) {
    background: var(--bg-active);
    color: var(--text-primary);
    font-weight: 600;
  }
  .lane-tools button[aria-pressed="true"] {
    background: var(--accent-soft);
    border-color: var(--accent-focus);
    color: var(--text-primary);
  }
  .canvas-wrap {
    flex: 1 1 0;
    min-height: 0;
    overflow: auto;
    /* 지판 위치: 남는 높이가 있을 때만 위 여백으로 옮긴다. justify-content: center는 넘칠 때 위가 잘려 굴려도 안 보이므로 쓰지 않는다 */
    display: flex;
    flex-direction: column;
    /* 캔버스 칸(.sheet)의 offsetTop(숫자판 굴리기)을 이 칸 기준으로 */
    position: relative;
  }
  .canvas-wrap > .sheet {
    position: relative;
    flex: none;
  }
  .canvas-wrap[data-align="middle"] > .sheet {
    margin-block: auto;
  }
  .canvas-wrap[data-align="bottom"] > .sheet {
    margin-top: auto;
  }
  canvas.wave-hover {
    cursor: grab;
  }
  canvas.event-hover {
    cursor: pointer;
  }
  canvas {
    display: block;
    /* 세로 페이지 스크롤은 그대로 두고, 집기는 여기서 처리한다 */
    touch-action: pan-y;
  }
  .pad {
    /* 숫자판 폭으로 프렛 줄 수를 정한다 (아래 @container) */
    container-type: inline-size;
    /* 시간 스크롤 줄(.tools)보다 아래에 둔다 */
    order: 1;
    /* 남는 높이만 쓰고, 넘치면 숫자판 안에서 굴린다 (지판 칸은 canvas-wrap의 min-height로 지킨다) */
    flex: 0 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 0 8px 6px;
    border-top: 1px solid var(--line);
    background: var(--panel);
    display: grid;
    /* 칸이 내용 폭만큼 늘어나 닫기 버튼이 화면 밖으로 밀리지 않게 */
    grid-template-columns: minmax(0, 1fr);
    /* 높이가 모자라면 줄을 누르지 않고 숫자판 안에서 굴린다 (가로로 굴리는 음표 입력판 줄이 혼자 눌려 사라졌다) */
    grid-auto-rows: max-content;
    gap: 6px;
  }
  /* 숫자판을 연 바로 그 누르기는 받지 않는다 (padGuard) */
  .pad.guard,
  .tools.guard {
    pointer-events: none;
  }
  .pad-top {
    /* 숫자판을 굴려도 이동 버튼과 닫기는 늘 위에 보인다 */
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    padding-top: 6px;
    background: var(--panel);
  }
  .moves {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 4px 8px;
    align-items: center;
    /* 좁은 화면에서는 줄을 바꾸지 않고 옆으로 민다 (닫기 버튼 자리를 지킨다) */
    overflow-x: auto;
    scrollbar-width: none;
    white-space: nowrap;
  }
  /* scrollbar-width를 모르는 사파리(18.2 전)에서도 스크롤 막대를 숨긴다 */
  .moves::-webkit-scrollbar {
    display: none;
  }
  .moves > * {
    flex: none;
  }
  .length {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  .length select {
    min-height: 34px;
  }
  .select {
    flex: none;
    min-height: 34px;
    min-width: 44px;
    padding-inline: 8px;
  }
  /* 켜고 끄는 단추(화음·고르기)의 켜짐 표시: 옅은 강조색 바탕과 강조색 테두리 */
  .moves button.on,
  .select.on {
    background: var(--accent-soft);
    border-color: var(--accent-focus);
    color: var(--text-primary);
  }
  .close {
    flex: none;
    min-width: 44px;
    min-height: 36px;
    font-size: var(--size-title-large);
    line-height: 1;
  }
  .lengths {
    display: flex;
    gap: 3px;
    max-width: 760px;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .lengths button {
    flex: 1 0 auto;
    min-width: 40px;
    min-height: 34px;
    padding-inline: 6px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  /* 길이 고르기는 세그먼트: 고른 칸은 고른 면 + 주 글자색 (공통 UI 규격) */
  .lengths button.on {
    background: var(--bg-active);
    color: var(--text-primary);
    font-weight: 600;
  }
  /* 두 줄(칸 수는 위에서 최고 프렛으로 정한다): 폰 폭에서도 세 줄 이상 쌓이지 않는다 */
  .dot {
    font-weight: 600;
    font-size: var(--size-title);
  }
  .frets {
    display: grid;
    grid-template-columns: repeat(var(--fret-cols-2), minmax(0, 1fr));
    gap: 3px;
    max-width: 880px;
  }
  /* 넓은 숫자판: 프렛을 한 줄로 펴고 폭을 다 쓴다 (24프렛이면 칸 하나 약 34px 이상). 음표 입력판도 폭을 다 쓴다 */
  @container (min-width: 860px) {
    .frets {
      grid-template-columns: repeat(var(--fret-cols-1), minmax(0, 1fr));
      max-width: none;
    }
    .lengths {
      max-width: none;
    }
  }
  .frets button,
  .moves button {
    min-height: 34px;
    padding-inline: 0;
    font-variant-numeric: tabular-nums;
  }
  .moves button {
    min-width: 44px;
    padding-inline: 8px;
  }
  /* 숫자판이 떠 있으면 시간 스크롤만 남기고, 지판과 숫자판 사이(숫자판 위)에 둔다 */
  .tools.pad-open {
    padding: 2px 8px;
    border-top: 1px solid var(--line);
  }
  .tools.pad-open > :global(:not(.scroll)) {
    display: none;
  }
  .tools.pad-open .scroll {
    opacity: 1;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px 4px;
  }
  .zoom {
    display: inline-flex;
    gap: 2px;
  }
  .zoom button {
    display: inline-flex;
    align-items: center;
  }
  .scroll {
    flex: 1;
    min-width: 0;
    accent-color: var(--accent);
    opacity: 0.55;
  }
  .scroll:hover,
  .scroll:focus-visible {
    opacity: 1;
  }
</style>
