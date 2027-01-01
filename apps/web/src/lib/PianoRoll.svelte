<script lang="ts">
  import { drawAxes, NO_AXES, type DrawAxes } from "./drawDrag";
  import type { SpanMarks } from "./similarSpans";
  import type { TechniqueBand } from "./mergeTechnique";
  import type { RecordBand } from "./record/bands";
  import { scopeCommandOf } from "./activeKeys.svelte";
  import { editPickedNotes, gluePickedNotes, placeClipNotes, scalePickedNotes, splitTrackAt, tiePickedNotes, type PickedEdit } from "./selectionEdit";
  import { isDoubleTap } from "./memoRow";
  import { chordSpotAt, chordTextWidth, fitChordRow } from "./chordRow";
  import { chordDown, chordHover, type ChordRowView } from "./chordRow.svelte";
  import { type VoiceMark, type VoiceMarks } from "./voiceMarks";
  import { voiceTips } from "./voiceHover.svelte";
  import ChordRowHint from "./ChordRowHint.svelte";
  import { scopeIds, type ScopeLevel } from "./selectScope";
  import { scalePicked } from "./tabSelect";
  import { songJoins,
  bpmAt,
    add,
    dragInKey,
    snapToKey,
    stepNotesInKey,
    followsKey,
    inputKeyAt,
    keptPitches,
    keylessNotes,
    planGroupResize,
    gridLines,
    clipNotes,
    cmp,
    noteBefore,
    positionToSeconds,
    placeLoss,
    placeNote,
    rat,
    removeNotes,
    secondsToWhole,
    splitNote,
    replaceNotes,
    sub,
    toFloat,
    songProfile,
    type Note,
    type NoteClip,
    type PlaceLoss,
    type Rat,
    type Song,
  } from "@mmlce/core";
  import { onMount, untrack } from "svelte";
  import Icon from "./Icon.svelte";
  import { buttonName } from "./buttonName";
  import { movedTooFar } from "./longPress";
  import { buttonNamesOn } from "./labs.svelte";
  import { volumeLabels } from "./volumeLabels.svelte";
  import { timbreZones } from "./timbreZones.svelte";
  import { kitNamesFor } from "./drumNames.svelte";
  import { fonts } from "./fonts.svelte";
  import { trackSoundingInstrument } from "./instrumentRange";
  import { KEY_NAME_FONT, KIT_NAME_MIN_ROW, kitStripSize, type KitNames } from "./kitStrip";
  import { screenRatio } from "./screenRatio.svelte";
  import { noteClipboard, withGame } from "./noteClipboard.svelte";
  import { rollFlow } from "./rollFlow.svelte";
  import { rollKeySide, rollWheel } from "./rollHabit.svelte";
  import { pitchWheelKeys, wheelPan } from "./rollHabit";
  import { selectKeys } from "./selectKeys.svelte";
  import { heldKeys } from "./selectKeys";
  import { t } from "./i18n.svelte";
  import LooseMarks from "./LooseMarks.svelte";
  import { loosePins, type PlacedPin } from "./looseLength";
  import { looseView } from "./looseView.svelte";
  import { labs } from "./labs.svelte";
  import { drawRoll, type GhostNote, type LandingNote } from "./rollDraw";
  import { DEFAULT_MARKS, recordPageStart, recordView, type RecordMarks, type RecordSource } from "./rollRecord";
  import { bakeBackdrop, behindRoll, vizTint, drawBackdrop, vizScale, WIDE_SHARE, type SceneBackdrop, type SceneFrame, type SceneImage, type SceneVizInput } from "./recordScene";
  import { createVizState, drawCenterWave, drawViz, makePalette, stripHeight, vizDemoState, vizStep, VIZ_HEIGHT, type VizPalette } from "./visualizer/visualizer";
  import type { CanonicalOf } from "./instrumentRange";
  import { carryViewStart, type ViewMemory } from "./viewCarry";
  import { Pinch, pinchRatio, type PinchFrame } from "./pinch";
  import { touchLike } from "./pointerKind";
  import { penHover, touchRole } from "./penMode.svelte";
  import { wholeToSecondsFn, type Peaks } from "./waveform";
  import type { MapLayer } from "./soundMapDraw";
  import { pitchLabel } from "./chordTools";
  import type { NoteLook } from "./appearance";
  import { LANE_MAX, LANE_MIN, laneThickness, saveVolumeLane, volumeLane } from "./volumeLane.svelte";
  import LaneTrackPicker from "./LaneTrackPicker.svelte";
  import { laneItems, type LaneTrack } from "./volumeLaneEdit";
  import { LaneGesture } from "./laneGesture.svelte";
  import { tabEventPrefs } from "./tabEventPrefs.svelte";
  import { scaledPx } from "./uiScaleNow.svelte";
  import { clipTracks, idsInRange, moveInTracks, pasteTracks, removeFromTracks } from "./multiTrack";
  import { EDGE_SPEED, edgeScroll, freeDivision, notesBeside } from "./editNav";
  import { bookSpots, type BookMark } from "./splitView";
  import BookLabels from "./BookLabels.svelte";
  import type { CutPlan } from "./referenceCut";
  import { CUT_LABEL_BOX, cutLabelAt, labelMeasure, waveCuts } from "./referenceCutMarks";
  import { agreeSpeed, fallShift, fallSpeed, rowDiff, sameFrame, SPEED_FRAME_GAP, SPEED_FRAME_WIDTH, SPEED_PICK_GAP, SPEED_RETRY_AFTER, SPEED_ROW_SCALE, speedBand, speedPairTimes, speedPickLost, speedPickPress, speedPickWheel, toGray } from "./videoSpeed";
  import {
    clampEdge,
    clampPitchView,
    dragKeyLine,
    fillStretch,
    videoEndAt,
    videoKeyEdges,
    videoSpeedZoom,
    fitVideoKeys,
    videoSyncStep,
    fromScreen,
    keyAt,
    noteRect,
    pitchToScreen,
    snapDown,
    snapNearest,
    visiblePitch,
    clearPitch,
    centerPitch,
    fitPitch,
    openingPitch,
    trackPitch,
    headSize,
    visibleTime,
    videoMatrix,
    type BackgroundVideo,
    type Orientation,
    type RollView,
    type RollTool,
    noteNear,
    isResizeGrab,
    BAR_ROW,
    barRowSize,
    barBottom,
    barTop,
    timeToScreen,
    inMemoRow,
    memoLabelAt,
    memoLabels,
    type MemoLabel,
    chordRowSize,
    inChordRow,
    eventFontSize,
    eventRowFor,
    eventsBottom,
    eventAt,
    eventLabels,
    eventRow,
    sameEvent,
    type EventKind,
    type EventLabel,
    type EventRef,
    axes,
    inLane,
    LANE_GUTTER,
    clampKeyZoom,
    clampTimeZoom,
    zoomAnchor,
    zoomKeysAt,
    zoomTimeAt,
  } from "./roll";

  interface Props {
    /** 재생 시작 커서(온음표 단위). Shift+클릭으로 정한다 */
    cursor?: number | undefined;
    /** 반복 구간 [시작, 끝] (온음표 단위). Shift+끌기로 정한다 */
    loop?: readonly [number, number] | undefined;
    /** 악보책 예상 분할 위치 (보기 → 악보책 나눌 자리 보기) */
    books?: readonly BookMark[] | undefined;
    /** 자르는 자리의 이름표를 눌렀다 (악보책 나누기 칸을 그 자리로 연다) */
    onbook?: ((mark: BookMark) => void) | undefined;
    /** 쓸 수 없는 나눌 자리 마커 id (흐리게 그린다) */
    deadCuts?: ReadonlySet<string> | undefined;
    oncursor?: (time: number | undefined) => void;
    onloop?: (range: readonly [number, number] | undefined) => void;
    /** 반복 구간 긋기 단추를 켰는지: 켜면 마디 번호 줄을 끌어 반복 구간을 정한다 (펜·손가락은 Shift가 없다) */
    loopDraw?: boolean;
    /** 트랙 id → 화면 색. 없으면 트랙에 저장된 색 */
    colors?: ReadonlyMap<string, string>;
    song: Song;
    /** MIDI 건반 녹음 중 친 음 (격자에 맞춘 것). 넣기 전 미리 보기라 곡과 따로 그린다 */
    ghost?: readonly GhostNote[];
    /** 두드려 넣고 높이를 아직 채우지 않은 음 */
    unfilled?: ReadonlySet<string> | undefined;
    /** 높이만 다시 넣기가 켜져 있으면 바꿀 음. 켜져 있는 동안 음을 누르면 그 음이 바꿀 음이 된다 (onrepitchaim) */
    repitchTarget?: ReadonlySet<string> | undefined;
    onrepitchaim?: ((trackId: string, note: Note) => void) | undefined;
    /** 건반 띠(왼쪽 건반)의 건반을 눌렀다. 소리는 롤이 낸다 */
    onkey?: ((pitch: number) => void) | undefined;
    /** 비슷한 구간 찾기의 표시 (실험실) */
    spans?: SpanMarks | undefined;
    /** 건반 녹음 구간 띠 */
    bands?: readonly RecordBand[] | undefined;
    /** 화음 병합 칸이 열려 있는 동안 바뀔 주법 묶음의 자리 */
    techniqueBands?: readonly TechniqueBand[] | undefined;
    /** 연주 누락음 표시 (voiceMarks.ts) */
    voiceMarks?: VoiceMarks | undefined;
    activeTrackId: string | undefined;
    orientation: Orientation;
    /** 격자: 온음표의 1/division */
    division: number;
    /** 재생 위치(온음표 단위). 재생 중이 아니면 undefined */
    playhead: number | undefined;
    /** 한 번 부를 때마다 실행 취소 한 칸 */
    /** 곡에 넣지 못했으면 false를 돌려준다 (붙여넣기는 그때 고른 음을 그대로 둔다) */
    onnotes: (trackId: string, notes: Note[], label: string) => boolean | void;
    /** 여러 트랙을 한 번에 바꾼다 (실행 취소 한 칸). 여러 트랙 고르기의 잘라내기·지우기·붙여넣기가 쓴다. 넣지 못했으면 false */
    /** 여러 트랙에서 복사한 음을 붙이려는데 복사해 온 트랙이 지금 롤에 없을 때 */
    onmissingtracks?: () => void;
    onnotesmany?: (changes: readonly { trackId: string; notes: readonly Note[] }[], label: string) => boolean;
    onselecttrack: (trackId: string) => void;
    /** 음을 눌러 골랐을 때 (MML 글에서 그 자리를 보여 준다). 두 번 누르면 focus = true */
    onpicknote?: (trackId: string, note: Note, focus: boolean) => void;
    /** 음을 놓거나 옮겨서 겹친 다른 음이 잘리거나 지워졌을 때 (곡에 넣은 뒤에만 부른다) */
    ontrim?: (loss: PlaceLoss) => void;
    /** 건반 띠를 누르거나 음을 누르는 동안 그 높이를 미리 들려준다 (on = false면 끈다) */
    onpreview?: (pitch: number, on: boolean) => void;
    /** 마디 번호 줄을 누르면 그 자리로 (3MLE처럼 원하는 곳부터 재생) */
    onseek?: (time: number) => void;
    /** 마디 번호 줄을 오른쪽 클릭(터치·펜은 길게 누르기)했을 때: 누른 곡 위치(온음표)와 화면 자리. 없으면 메뉴가 없다 */
    onbarmenu?: ((time: number, clientX: number, clientY: number) => void) | undefined;
    /** 템포·박자·마커 바뀜을 마디 번호 줄 아래에 표시 */
    showEvents?: boolean;
    /** "꾸미기를 롤에도 보이기": 녹화 꾸미기의 배경 이미지와 시각화를 편집 화면 롤에도 깐다 (없으면 아무것도 만들지 않는다) */
    stage?: { readonly image?: SceneImage | undefined; readonly viz?: SceneVizInput | undefined } | undefined;
    /** 메모 줄: 마디 번호 줄 위(세로 롤은 왼쪽)에 작업 메모만 보이는 줄. 켜면 메모는 이벤트 줄에서 빠진다 */
    memoRow?: boolean;
    /** 화음 이름 줄 (실험실 chordRow): 눈금 줄의 맨 끝, 음 바로 앞에 화음 이름을 적는다. 없으면 줄도 없다 */
    chords?: ChordRowView | undefined;
    /** 메모 줄 빈 곳을 두 번 누르거나(터치는 길게) 오른쪽 클릭했을 때: 그 자리(격자에 맞춘 곡 위치)에 메모 넣기 */
    onmemoadd?: ((at: Rat) => void) | undefined;
    /** 배경에 깔아 둘 로컬 영상 (떨어지는 음 영상을 보고 찍을 때). 맞춤 손잡이를 끌면 바뀐다 */
    video?: BackgroundVideo | undefined;
    /** 곡 없이 영상만 재생 중 (음이 없어도 영상을 보며 찍을 때). 영상이 끝나면 false로 돌아온다 */
    videoPlay?: boolean;
    /** 영상 속도 직접 재기 단계: 0 아님, 1 첫 점 누르기, 2 "0.5초 앞으로" 누르기, 3 같은 음 다시 누르기 */
    speedStep?: 0 | 1 | 2 | 3;
    /** 직접 재기가 끝났을 때: 잰 속도(원본 영상 px/초), 두 점이 맞지 않으면 undefined */
    onspeedpicked?: ((speed: number | undefined) => void) | undefined;
    /**
     * 영상을 읽었을 때 롤을 영상 건반에 맞출지 (건반 맞춤이 켜져 있을 때). 새로 연 영상만 true:
     * 보기를 바꿔 롤을 다시 만들 때는 기억해 둔 확대·자리를 지킨다
     */
    fitOnLoad?: boolean;
    /** 영상을 읽어 크기를 알았을 때 (롤 맞춤 뒤). duration = 영상 길이(초) */
    onvideoready?: ((info: { duration: number }) => void) | undefined;
    /** 원곡 파형 (마디 줄 아래 띠). offset = 원곡 어긋남(초, 원곡이 늦으면 양수). cuts = 구운 원곡의 조각 목록 (실험실 원곡 다듬기) */
    wave?: { readonly peaks: Peaks; readonly offset: number; readonly cuts?: CutPlan | undefined } | undefined;
    /** 소리 지도 (실험실 soundMap): 음 뒤에 그리고, 선택 도구로 빈 자리를 누르면 그 음을 들려준다 */
    soundMap?: MapLayer | undefined;
    /** 파형 띠의 조각 이름을 눌렀을 때 (원곡 다듬기 창을 그 조각을 고른 채 연다) */
    oncutpiece?: ((id: string) => void) | undefined;
    /** 음 모양 */
    look?: NoteLook;
    /** 테마가 바뀔 때마다 달라지는 값 (색을 다시 읽어 그리게) */
    themeKey?: string;
    /** 롤에 보일 음 높이 범위 [낮은 음, 높은 음] (MIDI 번호) */
    pitchRange?: readonly [number, number];
    /** 재생 중 곡 시간(초). 배경 영상을 맞춘다 */
    seconds?: number | undefined;
    /** 곡 재생 속도 (탭 템포를 느리게 찍을 때). 배경 영상도 이 속도로 돌린다 */
    rate?: number;
    /**
     * 도구. pen = 빈 곳을 눌러 음 넣기(음을 누르면 고르고 옮김), select = 빈 곳을 끌어 상자로 고르기(음은 안 넣음),
     * eraser = 누르거나 문지르는 음 지우기 (터치·펜에서 오른쪽 클릭 대신), split = 누른 자리(격자)에서 음 자르기,
     * reverb = 실험실 울림 찍기 (누른 자리부터 꼬리를 쪼갠다. 계산은 onreverb를 받는 쪽이 한다)
     */
    tool?: RollTool;
    /** 울림 찍기 도구로 음을 눌렀다: 그 음과 누른 자리(격자) */
    onreverb?: (trackId: string, noteId: string, at: Rat) => void;
    /** 누르기만 해서 넣는 음 길이. 없으면 격자 한 칸 (끌면 끈 만큼) */
    noteDur?: Rat;
    /** 새로 넣는 음의 v. 없으면 앞 음 v를 이어받는다 */
    volume?: number | undefined;
    /** Alt+휠: 고른 음 v를 delta만큼 */
    onvolume?: (delta: number) => void;
    /** 재생 중 울리는 건반에 불 켜기 */
    lightKeys?: boolean;
    /**
     * 조표 맞춤 입력 (곡의 조표를 따른다). 켜면 새로 찍는 음은 조표대로 올림·내림을 붙이고(snapToKey),
     * 끌거나 ↑↓로 옮기는 음은 조 안 음계로 움직이며, 조 밖 줄을 어둡게 칠한다. 이미 있는 음은 건드리지 않는다
     */
    keyLock?: boolean;
    /** 번호로만 아는 악기의 실제 악기 (올린 팩이 바뀌면 새 함수를 넘겨 다시 그린다) */
    canonicalOf?: CanonicalOf | undefined;
    /** 보기를 바꾸기 전에 보던 자리와 지난번 롤 확대 (만들 때 한 번만 읽는다) */
    memory?: ViewMemory | undefined;
    /** 보던 자리·확대가 바뀔 때 (보기를 바꿨다 돌아와도 이어 보게 앱이 기억한다) */
    onmemory?: ((place: NonNullable<ViewMemory["place"]>, zoom: NonNullable<ViewMemory["roll"]>, work: number | undefined) => void) | undefined;
    /** 이 보기를 만든 보기 세대(곡을 열 때마다 늘어나는 번호). 만들 때 한 번 읽어 onmemory에 함께 돌려준다 (곡을 연 뒤 옛 보기의 알림을 앱이 버리게) */
    work?: number | undefined;
    /** 롤에 그릴 트랙 id. 없으면 곡의 모든 트랙. 고른 트랙은 항상 그린다 */
    visibleTrackIds?: readonly string[] | undefined;
    /** 고르기 도구에서 음을 끌어 옮길 수 있는지 (자물쇠 풀림). 길이 바꾸기·음 넣기는 여전히 안 한다 */
    selectMove?: boolean;
    /** 잠근 트랙: 음을 고칠 수 없고(고르기만 된다), 그 트랙 음을 눌러 트랙을 바꾸지도 않는다 */
    locked?: ReadonlySet<string> | undefined;
    /** 실험실 여러 음 끝 같이 끌기 (beta.7): 고른 음이 둘 이상일 때 그 가운데 하나의 끝을 끌면 고른 음 모두의 끝이 같은 만큼 움직인다 */
    groupResize?: boolean;
    /** 같이 끌기에서 잠근 트랙이라 뺀 소리 수를 알린다 */
    ongrouplocked?: (count: number) => void;
    /** 다른 트랙 음을 누르면 그 트랙으로 바꾼다 (보기 메뉴에서 끌 수 있다) */
    pickOthers?: boolean;
    /**
     * 이벤트 줄에서 템포·마커·박자를 고치려 할 때 (두 번 누르기·길게 누르기·오른쪽 클릭).
     * label이 있으면 그 라벨을 고치고, 없으면 kind를 at에 새로 넣는다
     */
    /** 템포·마커 창 열기. work는 이 보기를 만든 보기 세대 (곡을 다시 연 뒤 옛 보기가 늦게 보낸 요청을 앱이 버리게) */
    onevent?: (request: { label?: EventLabel; kind: EventKind; at: Rat; work?: number | undefined }) => void;
    /** 이벤트 라벨을 끌어 옮겼을 때 (템포·마커만) */
    oneventmove?: (label: EventLabel, to: Rat) => void;
    /** 원곡 파형 띠에서 마디선을 끌어 놓았을 때: 그 마디(bar)가 곡 위치 to(지금 템포로, 파형의 그 박 자리)에 오게 */
    onalignbar?: (bar: Rat, to: number) => void;
    /** 마디선을 끄는 동안 마디선 옆에 보여 줄 글 (바뀔 템포) */
    bardragtext?: (bar: number, to: number) => string;
    /** 고른 이벤트 라벨. 누르면 고르고(onpickevent), 이벤트 줄에서 휠을 굴리면 그 템포를 바꾼다(ontempowheel, ±1·Shift ±10) */
    pickedEvent?: EventRef | undefined;
    onpickevent?: (event: EventRef | undefined) => void;
    ontempowheel?: (at: Rat, step: number) => void;
    /** 파형 띠를 끌어 원곡 어긋남(초)을 바꾼다 */
    onwaveoffset?: ((seconds: number) => void) | undefined;
    /** 음량 레인에 고른 트랙과 같이 그릴 트랙 (트랙 목록 Ctrl+클릭) */
    laneTrackIds?: readonly string[] | undefined;
    /** 멜로디 트랙 (여러 트랙에 그릴 때 그은 값을 그대로 받는다) */
    melodyIds?: ReadonlySet<string> | undefined;
    /** 음량 레인 한 획이 여러 트랙을 바꿀 때 (실행 취소 한 칸) */
    onvolumes?: (changes: { trackId: string; notes: Note[] }[], label: string) => void;
    /** 같이 그리던 트랙을 모두 뺀다 */
    onclearlane?: () => void;
    /** 음량 레인에 같이 그릴 트랙 넣고 빼기 (레인의 트랙 고르기 판) */
    onlanetoggle?: ((trackId: string) => void) | undefined;
    /** 원곡 세기 안내선 (실험실, 원곡을 불러온 곡에서만 있다): 구간 [from, to)로 맞춘 사슬 첫 음 id → 목표 v. 없으면 안내선 단추도 숨는다 */
    loudnessGuide?: ((range: readonly [number, number]) => ReadonlyMap<string, number>) | undefined;
    /** 연주 시각 눈금 보기 (실험실 beatGrid) */
    playedTicks?: boolean;
    /** 볼륨 레인을 두지 않는다 (나란히 연 보기 전용 롤) */
    noLane?: boolean;
  }

  let { cursor, loop, loopDraw = false, books, onbook, deadCuts, oncursor, onloop, song: fullSong, ghost = [], unfilled, repitchTarget, onrepitchaim, onkey, spans, bands, techniqueBands, voiceMarks, activeTrackId, orientation, division, playhead, onnotes, onnotesmany, onmissingtracks, onselecttrack, onpicknote, ontrim, onpreview, onseek, onbarmenu, showEvents = false, stage, memoRow = false, chords, onmemoadd, video = $bindable(), videoPlay = $bindable(false), speedStep = $bindable(0), onspeedpicked, fitOnLoad = false, onvideoready, pitchRange = [12, 119], wave, soundMap, look, themeKey = "", seconds, rate = 1, colors, tool = "pen", onreverb, noteDur, volume, onvolume, lightKeys = false, keyLock = false, canonicalOf, memory, onmemory, work, visibleTrackIds, selectMove = false, locked, groupResize = false, ongrouplocked, pickOthers = true, onevent, oneventmove, onalignbar, bardragtext, onwaveoffset, oncutpiece, pickedEvent, onpickevent, ontempowheel, laneTrackIds, melodyIds, onvolumes, onclearlane, onlanetoggle, loudnessGuide, playedTicks = false, noLane = false }: Props =
    $props();

  /** 레이어: 고른 트랙이 든 보기만 그리고 다루는 곡 (나머지 트랙은 롤에서 보이지도 눌리지도 않는다) */
  const song = $derived.by(() => {
    if (!visibleTrackIds) return fullSong;
    const keep = new Set(visibleTrackIds);
    if (activeTrackId) keep.add(activeTrackId);
    return { ...fullSong, tracks: fullSong.tracks.filter((tr) => keep.has(tr.id)) };
  });

  let videoEl = $state<HTMLVideoElement | undefined>(undefined);
  let videoSize = $state<[number, number] | undefined>(undefined);

  /**
   * 배경 영상 맞추기: 곡 재생 중이면 곡 시간 + 어긋남, 영상만 재생 중이면 영상이 제 시계로 돌고
   * 롤이 따라간다, 멈춰 있으면 화면 시작 위치의 장면을 보여 준다
   */
  $effect(() => {
    const el = videoEl;
    if (!el || !video) return;
    if (seconds !== undefined) {
      // 곡을 느리게 재생하면 영상도 같은 속도로 (안 그러면 0.15초마다 되감겨 끊긴다)
      if (el.playbackRate !== rate) el.playbackRate = rate;
      const want = seconds + video.offset;
      // 영상 시작 전(어긋남이 음수라 want < 0)이면 첫 장면에 멈춰 기다린다 (0으로 되감으며 재생하면 첫 0.15초가 끊겨 되풀이된다)
      const step = videoSyncStep(el.currentTime, want, el.paused);
      if (step.seek !== undefined) el.currentTime = step.seek;
      if (!step.play) {
        if (!el.paused) el.pause();
      } else if (el.paused) void el.play().catch(() => {});
    } else if (videoPlay) {
      if (el.playbackRate !== 1) el.playbackRate = 1;
      if (el.paused) void el.play().catch(() => (videoPlay = false));
    } else {
      // 속도를 재는 동안에는 재기가 영상을 옮긴다 (여기서 화면 시작 장면으로 되돌리면 엉뚱한 두 프레임을 견준다)
      if (measuring) return;
      if (!el.paused) el.pause();
      const at = positionToSeconds(song.tempo, rat(Math.round(start * 960), 960)) + video.offset;
      if (Math.abs(el.currentTime - at) > 0.05) el.currentTime = Math.max(0, at);
    }
  });

  /** 영상만 재생할 때의 재생 위치 (온음표 단위, 영상 시간 − 어긋남) */
  let videoHead = $state<number | undefined>(undefined);
  $effect(() => {
    const el = videoEl;
    if (!el || !video || !videoPlay || seconds !== undefined) {
      videoHead = undefined;
      return;
    }
    const offset = video.offset;
    const tempo = song.tempo;
    let frame = 0;
    const tick = () => {
      videoHead = Math.max(0, secondsToWhole(tempo, Math.max(0, el.currentTime - offset)));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  });
  /** 그릴 재생선: 곡 재생 위치, 없으면 영상만 재생할 때의 위치 */
  const head = $derived(playhead ?? videoHead);

  /** 선택한 트랙이 드럼이면 건반에 적을 소리 이름 (실험실 drumNames) */
  const activeCanonical = $derived.by(() => (active ? trackSoundingInstrument(song, active, canonicalOf) : undefined));
  const kit = $derived(activeCanonical === undefined ? undefined : kitNamesFor(songProfile(song), activeCanonical));
  let nameRuler: CanvasRenderingContext2D | null | undefined;
  function keyNameWidth(text: string): number {
    nameRuler ??= document.createElement("canvas").getContext("2d");
    if (!nameRuler) return text.length * 10;
    nameRuler.font = KEY_NAME_FONT;
    return nameRuler.measureText(text).width;
  }
  /** 롤을 누르고 있는지. 다른 트랙의 음을 누르면 그 트랙이 선택되므로, 누르는 동안 건반 폭이 바뀌면 음이 손 밑에서 밀린다 */
  let pressing = $state(false);
  let stripKept: { readonly size: number; readonly names: KitNames | undefined } | undefined;
  /** 건반 띠의 두께와 적을 이름. 누르고 있는 동안에는 누르기 전 것을 지키고 손을 떼면 바꾼다 */
  const strip = $derived.by(() => {
    if (pressing && stripKept) return stripKept;
    void fonts.loaded;
    return (stripKept = { size: kitStripSize(kit?.shown.values(), pxPerKey, keyNameWidth), names: kit });
  });
  const KEYBOARD = $derived(strip.size);
  /** 건반에 마우스를 올리거나 누를 때 뜨는 소리의 전체 이름 (이름을 숨겼거나 약자로 적었을 때) */
  let kitTip = $state.raw<{ readonly x: number; readonly y: number; readonly text: string } | undefined>(undefined);
  function showKitTip(e: PointerEvent) {
    const [x, y] = canvasXY(e);
    const horizontal = orientation === "horizontal";
    const inStrip = horizontal ? x >= 0 && x < KEYBOARD && y >= rulerSize() && y < height - laneReserved : y >= height - KEYBOARD && y < height && x >= 0 && x < width - laneReserved;
    const key = kit && inStrip ? stripKey(e) : undefined;
    const text = key === undefined ? undefined : kit?.full.get(key);
    const written = pxPerKey >= KIT_NAME_MIN_ROW && key !== undefined ? strip.names?.shown.get(key) : undefined;
    if (!text || text === written) kitTip = undefined;
    else kitTip = horizontal ? { x: KEYBOARD - 6, y: Math.max(4, y - 12), text } : { x: Math.max(4, Math.min(x - 24, width - keyNameWidth(text) * 1.4 - 24)), y: height - KEYBOARD - 30, text };
  }
  /** 원곡 파형 줄 두께 */
  const WAVE = 32;
  const eraser = $derived(tool === "eraser");
  const DEFAULT_VOLUME = 8;

  let host: HTMLDivElement;
  // 롤 뒤가 비쳐야 할 때와 아닐 때 캔버스를 새로 만들므로 $state (아래 {#key seeThrough})
  let canvas: HTMLCanvasElement = $state()!;
  let width = $state(600);
  let height = $state(320);

  // 보기를 바꾸기 전 자리에서 시작한다 (만들 때 한 번만 읽는다). 시작 시간은 화면 크기를 안 뒤 재생 위치가 보이게 다시 맞춘다
  const carry = untrack(() => ({ place: memory?.place, zoom: memory?.roll, cursor, work }));
  let carryPending = !!carry.place;
  /** 크기를 알면 음이 있는 높이로 옮길지. 크기를 안 뒤에는 "sized" (기억한 높이가 있으면 옮기지 않는다) */
  let heightPending: boolean | "sized" = !carry.zoom;
  let start = $state(carry.place?.start ?? 0);
  let pxPerWhole = $state(carry.zoom?.pxPerWhole ?? 160);
  let pxPerKey = $state(carry.zoom?.pxPerKey ?? 12);
  let edgePitch = $state(carry.zoom?.edgePitch ?? 84);
  /** 고른 음 id. 고른 트랙의 음만 쓴다 (다른 트랙 id는 걸러진다) */
  let selected = $state.raw<ReadonlySet<string>>(new Set());
  /** Ctrl+끌기로 그리는 고르기 상자 (시간·높이) */
  /** 상자 고르기. from이 있으면 음 위에서 시작한 것: 문턱(x0·y0에서 8px)을 넘게 끌기 전에는 그 음 고르기를 지킨다 */
  let boxing = $state.raw<{ t0: number; p0: number; t1: number; p1: number; from?: { id: string; x0: number; y0: number }; all?: boolean } | undefined>(undefined);

  /**
   * 여러 트랙 고르기: 다른 트랙에서 함께 고른 음. wideFor가 지금 selected와 같은 Set일 때만 살아 있어,
   * 고르기를 바꾸는 다른 동작(누르기·상자·모두 고르기·트랙 바꾸기)을 하면 저절로 풀린다
   */
  let wide = $state.raw<ReadonlySet<string>>(new Set());
  let wideFor = $state.raw<ReadonlySet<string> | undefined>(undefined);
  const wideOn = $derived(wide.size > 0 && wideFor === selected);
  const wideShown = $derived(wideOn ? wide : undefined);

  function selectOnly(id: string | undefined) {
    selected = new Set(id ? [id] : []);
  }

  // 스크롤바: 음 높이(옥타브 이동)와 시간. 휠·Shift+휠과 같은 값을 움직인다
  const pitchSpan = $derived.by(() => {
    const [low, high] = visiblePitch(view);
    return high - low;
  });
  const timeSpan = $derived.by(() => {
    const [from, to] = visibleTime(view);
    return to - from;
  });
  const songEnd = $derived(
    Math.max(0, ...song.tracks.flatMap((tr) => tr.notes.map((n) => toFloat(n.start) + toFloat(n.dur)))),
  );
  const timeMax = $derived(Math.max(timeSpan, songEnd + timeSpan * 0.5));

  /**
   * 잡은 음 끌기. 누른 자리(t0·p0·화면 x0·y0)에서 얼마나 움직였는지로만 바꾼다: 격자에 안 맞는 음(셋잇단 등)을
   * 누르기만 해도 격자로 끌려가거나, 넓힌 누름 자리 때문에 다른 높이로 바뀌지 않게.
   * live는 손이 문턱(마우스 3px, 손가락·펜 8px)을 넘게 움직였는지. 넘기 전에는 아무것도 바꾸지 않는다
   */
  type Grab = { t0: number; p0: number; x0: number; y0: number; slop: number; live: boolean };
  type Drag =
    | ({
        mode: "create";
        note: Note;
        /** 손이 길이·높이 가운데 무엇을 바꾸는지와 지금까지 가장 멀리 간 거리 (drawDrag.ts) */
        axes: DrawAxes;
        farAlong: number;
        farAcross: number;
        touch: boolean;
      } & Grab)
    | ({
        mode: "move";
        /** 잡은 음 (끄는 자리)과 그 원래 음. 여러 트랙 끌기에서는 다른 트랙의 음일 수 있다 (anchorOther) */
        note: Note;
        original: Note;
        /** 고르는 트랙에서 함께 옮기는 음 (잡은 음 빼고): 원래 음과 끄는 자리 */
        group: readonly Note[];
        moved: readonly Note[];
        /** 여러 트랙 끌기: 다른 트랙에서 함께 옮기는 음 (잡은 음 빼고)의 원래 음과 끄는 자리. 보통 끌기는 비어 있다 */
        others: readonly Note[];
        movedOthers: readonly Note[];
        /** 잡은 음이 다른 트랙의 음이면 그 트랙 id */
        anchorOther?: string;
      } & Grab)
    | ({
        mode: "resize";
        note: Note;
        original: Note;
        /** 같이 끌기 (실험실): 함께 끝을 옮기는 고른 음 id와, 지금 끄는 자리로 바뀐 고르는 트랙 음·다른 트랙 음 */
        group?: { readonly ids: ReadonlySet<string>; readonly own: readonly Note[]; readonly others: readonly Note[]; readonly delta: Rat; readonly floor: Rat };
      } & Grab);
  let drag = $state.raw<Drag | undefined>(undefined);
  let newId = 0;
  /** 곡에 없는 새 음 id. 저장·복구한 곡은 이전 id를 그대로 가지고 오고 롤을 다시 만들면 카운터가 처음부터 시작하므로, 곡에 이미 있는 id는 건너뛴다 */
  function freshIds(kind: string): () => string {
    const used = new Set(fullSong.tracks.flatMap((tr) => tr.notes.map((n) => n.id)));
    return () => {
      let id: string;
      do id = `${active!.id}.${kind}${++newId}`;
      while (used.has(id));
      used.add(id);
      return id;
    };
  }

  /** 음량 레인이 차지하는 두께 (값 칸 + 시간 스크롤바 칸, 접으면 0) */
  const laneReserved = $derived.by(() => {
    if (noLane) return 0;
    let size = laneThickness();
    if (size <= 0) return 0;
    // 크게 키워도 음 칸이 120px은 남게 (설정에서 고른 높이가 이 화면에 너무 크면 줄여 보인다)
    if (volumeLane.state === "expanded") size = Math.max(LANE_MIN, Math.min(size, laneRoom()));
    return size + LANE_GUTTER;
  });
  /**
   * 확대 단추 자리. 가로 롤은 오른쪽 아래(음 높이 스크롤바 왼쪽, 시간 스크롤바 위), 세로 롤은 건반 띠 위 오른쪽(시간 스크롤바 왼쪽).
   * 음량 레인이 열려 있으면 레인과 높이 손잡이(레인 끝 ±6px) 바깥으로 비킨다
   */
  const zoomCornerStyle = $derived(
    orientation === "horizontal"
      ? `right:20px;bottom:${laneReserved > 0 ? laneReserved + 10 : 20}px`
      : `right:${laneReserved > 0 ? laneReserved + 10 : 20}px;bottom:${KEYBOARD + 4}px`,
  );
  /** 롤이 아주 좁으면(작은 휴대폰 세로 롤 등) 건반 높이 −/+는 접는다 (도구줄·더 보기 메뉴에 그대로 있다) */
  /** 실험실: 모서리 단추에 올리면 이름표 */
  const names = $derived(buttonNamesOn());
  const cornerNarrow = $derived((orientation === "horizontal" ? width - KEYBOARD : width - laneReserved) < 260);

  /** 이 화면에서 레인이 가질 수 있는 가장 큰 두께 */
  function laneRoom(): number {
    return Math.min(LANE_MAX, (orientation === "horizontal" ? height : width) - LANE_GUTTER - 120);
  }
  const bareView = $derived<RollView>({
    orientation,
    width,
    height,
    start,
    pxPerWhole,
    edgePitch,
    pxPerKey,
    keyboard: KEYBOARD,
    // 건반에 맞춘 배경 영상이 있으면 영상 속 건반처럼 검은건반을 음 쪽에 둔다
    blackKeysOutside: orientation === "horizontal" && !video?.fit && rollKeySide() === "mabiicco",
    lane: laneReserved,
    // 이벤트 줄 글자 크기 (설정 → 화면, 타브 변속 줄과 같은 설정) × 화면 배율. 마디 번호 줄도 화면 배율을 따른다
    eventRow: eventRowFor(scaledPx(tabEventPrefs.font)),
    barRow: scaledPx(BAR_ROW),
    // 메모 줄: 가로 롤은 이벤트 줄 한 칸 + 4px 높이, 세로 롤은 글이 몇 자 들어가게 다섯 칸 폭
    memoRow: memoRow ? (orientation === "horizontal" ? eventRowFor(scaledPx(tabEventPrefs.font)) + 4 : 5 * eventRowFor(scaledPx(tabEventPrefs.font))) : 0,
    // 화음 이름 줄: 가로 롤은 이벤트 줄 한 칸 높이, 세로 롤은 이름 하나(F#m7 ?)가 들어가는 폭
    chordRow: chords ? (orientation === "horizontal" ? 1 : 3.5) * eventRowFor(scaledPx(tabEventPrefs.font)) : 0,
  });
  /** 머리 줄 전체 두께는 여기 한 곳에서만 정한다 (그리기, 누르기, 곡 전체 보기, 음이 있는 높이로 옮기기가 모두 이 값) */
  const view = $derived<RollView>({ ...bareView, head: headSize(bareView, showEvents, wave ? WAVE : 0) });
  /** 화음 이름 놓은 자리 (곡 전체, 배율이 바뀔 때만 다시 셈한다). 세로 롤은 이름을 세로로 쌓으므로 글자 높이만 본다 */
  const chordFit = $derived.by(() => {
    if (!chords) return undefined;
    const font = eventFontSize(view);
    const version = fonts.loaded;
    return fitChordRow(chords.labels, pxPerWhole, orientation === "horizontal" ? (text) => chordTextWidth(text, font, version) : () => font, orientation === "horizontal" ? undefined : 3);
  });
  /** 화음 이름 줄의 누른 자리에 있는 이름 */
  function chordUnder(x: number, y: number) {
    const [from] = visibleTime(view);
    const along = orientation === "horizontal" ? x - view.keyboard - 3 : view.height - view.keyboard - y - 3;
    return chordFit && chordSpotAt(chordFit, from * pxPerWhole + along)?.label;
  }

  // 음 높이 범위 밖(o19 같은)이 보이지 않게: 넓은 화면이면 칸을 키워 범위를 꽉 채운다
  $effect(() => {
    const c = clampPitchView(view, pitchRange[0], pitchRange[1]);
    if (c.pxPerKey !== pxPerKey) pxPerKey = c.pxPerKey;
    if (c.edgePitch !== edgePitch) edgePitch = c.edgePitch;
  });

  /** 롤을 영상 건반 범위(왼쪽 끝 ~ 오른쪽 끝 건반)에 맞춰 옮기고 확대한다 */
  export function fitVideo() {
    if (!video) return;
    const f = fitVideoKeys(view, video);
    pxPerKey = f.pxPerKey;
    edgePitch = f.edgePitch;
  }

  /**
   * 새로 연 영상을 읽었을 때(fitOnLoad) 건반 맞춤이 켜져 있으면 롤을 영상 건반에 맞춘다 (세로·가로 롤 모두. 가로 롤은 칸이 작아지지만
   * 맞추지 않으면 영상이 롤 밖으로 크게 넘친다). 그다음 앱에 영상 길이를 알린다 (속도 자동 재기·마디 편집 어긋남)
   */
  function onVideoLoaded(el: HTMLVideoElement) {
    videoSize = [el.videoWidth, el.videoHeight];
    // 새로 연 영상일 때만 맞춘다 (타브에 갔다 돌아와 롤을 다시 만들면 기억해 둔 확대·자리를 그대로 둔다)
    if (video?.fit && fitOnLoad) fitVideo();
    onvideoready?.({ duration: el.duration });
  }

  // 맞춤 손잡이: 왼쪽·오른쪽 끝은 그 끝 건반 자리를, 건반 윗선 막대는 영상 전체를 (음 축·시간 축으로) 옮긴다
  type HandleKind = "low" | "high" | "move";
  let handleDrag:
    | { kind: HandleKind; id: number; x: number; y: number; video: BackgroundVideo }
    | undefined;
  const handles = $derived.by(() => {
    if (!video?.fit || !video.handles || !videoSize) return undefined;
    const edges = videoKeyEdges(video);
    const a = pitchToScreen(view, edges.left);
    const b = pitchToScreen(view, edges.right);
    return { low: a, high: b, from: Math.min(a, b), to: Math.max(a, b) };
  });

  function onHandleDown(e: PointerEvent, kind: HandleKind) {
    if (!video) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    handleDrag = { kind, id: e.pointerId, x: e.clientX, y: e.clientY, video: { ...video } };
  }

  function onHandleMove(e: PointerEvent) {
    const d = handleDrag;
    if (!d || e.pointerId !== d.id || !video || !videoSize) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const vertical = orientation === "vertical";
    // 음 축으로 끈 거리(음 단위, 높은 음 쪽이 +)
    const dp = (vertical ? dx : -dy) / pxPerKey;
    const v0 = d.video;
    // 손잡이는 영상 끝(videoKeyEdges)에 있으므로 끝 좌표를 끈 만큼 옮기고 끝 건반 값으로 되돌린다 (피아노 모양이면 직선이 아니다)
    const e0 = videoKeyEdges(v0);
    const lowAt = (edge: number) => videoEndAt(v0.keyShape, "low", edge);
    const highAt = (edge: number) => videoEndAt(v0.keyShape, "high", edge);
    if (d.kind === "low") video = { ...video, low: Math.min(lowAt(e0.left + dp), v0.high + 0.5) };
    else if (d.kind === "high") video = { ...video, high: Math.max(highAt(e0.right + dp), v0.low - 0.5) };
    else {
      const away = vertical ? -dy : dx;
      const keyLine = dragKeyLine(view, v0, videoSize[0], videoSize[1], away);
      video = { ...video, low: lowAt(e0.left + dp), high: highAt(e0.right + dp), keyLine };
    }
  }

  function onHandleUp(e: PointerEvent) {
    if (handleDrag?.id === e.pointerId) handleDrag = undefined;
  }

  // 화면 채우기: 건반 윗선부터 영상 위 끝까지가 롤 시간 축의 보이는 길이 전체를 덮게 시간 늘이기를 자동으로 정한다.
  // 롤 크기·방향·건반 맞춤 범위가 바뀌면 다시 계산한다 (늘이기 칸은 이 값을 보여 준다)
  $effect(() => {
    if (!video?.fit || video.fill === false || !videoSize) return;
    const stretch = fillStretch(view, video, videoSize[0], videoSize[1]);
    if (Math.abs(stretch - video.stretch) > 1e-6) untrack(() => video && (video = { ...video, stretch }));
  });

  /**
   * 속도 맞추기에 쓰는 템포: 지금 화면 시작 자리의 bpm. 템포 지도가 바뀌면(탭 템포·t 고치기) 다시 읽고,
   * 화면만 옮긴 것으로는 다시 읽지 않는다 (스크롤로 템포가 바뀌는 곳을 지날 때마다 확대가 튀지 않게).
   * 템포 배열만 따른다: 음 편집·레이어 트랙 바꾸기는 곡 객체를 새로 만들지만 템포 배열은 그대로라
   * tempoMap이 같은 값으로 남아 다시 읽지 않는다. 값이 같으면 아래 효과도 돌지 않는다
   */
  const tempoMap = $derived(fullSong.tempo);
  const speedBpm = $derived(bpmAt(tempoMap, untrack(() => start)));

  // 속도 맞추기: 잰 영상 속도(원본 px/초) × 시간 축 배율 = 화면에서 떨어지는 속도가 롤의 px/초가 되게 롤 가로 확대를 둔다.
  // 롤 크기(건반 칸)·늘이기 배율·템포(speedBpm)가 바뀌면 다시 맞춘다 (가로 확대·화면 자리가 바뀐 것으로는 돌지 않는다).
  // 속도를 재지 않았으면 아무것도 하지 않아 사용자가 정한 확대를 그대로 둔다
  $effect(() => {
    if (!video?.fit || !videoSize) return;
    const zoom = videoSpeedZoom({ pxPerKey }, video, videoSize[0], speedBpm);
    if (zoom === undefined) return;
    untrack(() => {
      if (Math.abs(zoom - pxPerWhole) > 1e-6) pxPerWhole = zoom;
    });
  });

  /** 옮긴 뒤 받은 프레임이 원하는 자리에서 이만큼(초) 안이면 그 자리 프레임으로 본다 (10fps 영상의 한 프레임) */
  const SEEK_FRAME_SLACK = 0.1;
  /**
   * 영상을 seconds초로 옮기고 그 프레임이 준비될 때까지 기다린다 (오래 걸리면 그냥 넘어간다).
   * 실제로 보이는 프레임의 시각을 돌려준다: 옮긴 시각은 프레임 사이일 수 있어(30fps면 0.25초 = 7.5프레임)
   * 브라우저가 알려 주면(requestVideoFrameCallback) 그 프레임 시각, 아니면 옮긴 시각
   */
  function seekVideo(el: HTMLVideoElement, seconds: number): Promise<number> {
    const want = Math.max(0, seconds);
    return new Promise((resolve) => {
      let shown: number | undefined;
      let finished = false;
      const frames = el as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number };
      const done = () => {
        finished = true;
        clearTimeout(timer);
        el.removeEventListener("seeked", onseeked);
        resolve(shown ?? want);
      };
      // 프레임 시각을 기다리되, 안 오면 seeked 뒤 잠깐만 기다린다
      const onseeked = () => {
        if (!frames.requestVideoFrameCallback || shown !== undefined) done();
        else setTimeout(done, 300);
      };
      const timer = setTimeout(done, 2000);
      // 영상을 막 연 때는 옮기기 전 첫 장면(0초)의 프레임 알림이 먼저 올 수 있다. 원하는 자리 근처 프레임이 올 때까지 기다린다
      const onframe = (_: number, meta: { mediaTime: number }) => {
        if (finished) return;
        if (Math.abs(meta.mediaTime - want) > SEEK_FRAME_SLACK && el.duration - meta.mediaTime > SEEK_FRAME_SLACK) {
          frames.requestVideoFrameCallback?.(onframe);
          return;
        }
        shown = meta.mediaTime;
        done();
      };
      frames.requestVideoFrameCallback?.(onframe);
      el.addEventListener("seeked", onseeked);
      el.currentTime = want;
    });
  }

  /**
   * 속도 맞추기(자동): 멈춘 영상의 프레임과 SPEED_FRAME_GAP초 뒤 프레임을 줄인 회색조로 그려, 건반 윗선 위쪽 구간이
   * 몇 px 내려왔는지 상호상관으로 찾는다. 한 자리에서 쌍 SPEED_PAIRS개를 재서 값이 모이면 받고, 흩어지면 SPEED_RETRY_AFTER초 뒤에서
   * 한 번 더 잰다(위쪽 제목·건반 선 바로 위 효과는 빼고 잰다: videoSpeed.ts). 받으면 영상 설정에 속도를 적고(롤 확대는 위 효과가 맞춘다) true.
   * 두 자리 모두 값이 안 모이면 false (직접 재기로 넘어간다). 다 재면 원래 장면으로 되돌린다.
   * 재는 사이 영상을 바꿨거나 재생(곡·영상)이 시작됐으면 그만두고 undefined (결과도, 되돌리기도 없다).
   * at: 지금 장면 대신 이 영상 시각(초)에서 잰다 (영상을 열자마자 재 볼 때. 첫 장면은 음이 없는 제목 화면이 많다)
   */
  /**
   * 자동 속도 재기가 영상을 옮기는 중 (겹쳐 재기·직접 재기 시작을 막는다).
   * 반응 값이라야 한다: 재는 동안 위 영상 맞추기 효과가 일찍 끝나 화면 시작 위치를 안 읽으므로,
   * 재기가 끝나 false가 되면 효과가 다시 돌아 그 뒤 스크롤도 영상 장면을 따라가게 한다
   */
  let measuring = $state(false);
  export async function measureVideoSpeed(at?: number): Promise<boolean | undefined> {
    const el = videoEl;
    // 이미 재는 중이면 겹쳐 재지 않는다 (같은 영상을 둘이 옮기면 잡은 프레임과 시각이 어긋난다)
    if (measuring || !el || !video?.fit || !videoSize || seconds !== undefined || speedStep !== 0) return false;
    videoPlay = false;
    const [vw, vh] = videoSize;
    const w = SPEED_FRAME_WIDTH;
    // 세로는 가로보다 SPEED_ROW_SCALE배 촘촘히 줄인다 (이동이 몇 줄뿐이면 소수 부분이 정수 쪽으로 쏠려 값이 흩어진다)
    const h = Math.max(8, Math.round((w * vh) / vw)) * SPEED_ROW_SCALE;
    // 위쪽(제목)과 건반 선 바로 위(효과)를 뺀 줄만, 세로 밝기 차로 맞댄다 (videoSpeed.ts speedBand·rowDiff)
    const band = speedBand(h, video.keyLine);
    if (!band) return false;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return false;
    const grab = () => {
      g.drawImage(el, 0, 0, w, h);
      return toGray(g.getImageData(0, band.top, w, band.rows).data, w, band.rows);
    };
    const t0 = el.currentTime;
    // 재는 사이에 다른 영상으로 바꾸면(같은 video 요소에 새 주소) 그 자리에서 그만둔다: 새 영상 프레임을 잡거나,
    // 앞 영상의 속도를 새 영상에 적거나, 새 영상을 앞 영상의 자리로 되돌리지 않게.
    // 재생이 시작돼도 그만둔다: 재생이 영상을 곡 위치로 계속 옮겨, 잡은 두 장면이 잰 시각의 장면이 아니게 된다
    const url = video.url;
    const same = () => video?.url === url && videoEl === el;
    const still = () => same() && seconds === undefined && !videoPlay;
    // 프레임 시각을 알려 주는 브라우저인지 (없으면 seekVideo가 옮겨 달라고 한 시각을 돌려준다)
    const frameTimes = typeof (el as HTMLVideoElement & { requestVideoFrameCallback?: unknown }).requestVideoFrameCallback === "function";
    // 30fps를 60fps로 담은 영상은 같은 그림이 두 번씩 나온다. 첫 쌍에서 같은 그림을 못 보면 그 뒤로는 앞 프레임을 보지 않는다.
    // 프레임 시각을 모르면 앞 프레임을 볼 수 없으므로(옮겨도 같은 그림) 처음부터 보지 않는다
    let repeats: boolean | undefined = frameTimes ? undefined : false;
    /** 잡은 그림 img(시각 at)가 앞 프레임에서부터 이어진 같은 그림이면 처음 나온 프레임 시각. 그만둬야 하면 undefined */
    const firstShown = async (at: number, img: Float32Array): Promise<number | undefined> => {
      if (repeats === false) return at;
      let t = at;
      for (let i = 0; i < 3; i++) {
        const prev = await seekVideo(el, t - 0.004);
        if (!still()) return undefined;
        if (!(prev < t) || !sameFrame(grab(), img)) break;
        t = prev;
        repeats = true;
      }
      return t;
    };
    /** 한 자리에서 프레임 쌍 여러 개를 재서 값이 모이면 그 속도, 흩어지면 undefined, 그만둬야 하면 null */
    const measureAt = async (from: number): Promise<number | undefined | null> => {
      const found: number[] = [];
      for (const t of speedPairTimes(from, el.duration)) {
        // 두 프레임 모두 옮긴 뒤 그 프레임 시각을 받아, 실제 두 그림 사이 시간으로 나눈다
        const at0 = await seekVideo(el, t);
        if (!still()) return null;
        const a = grab();
        const s0 = await firstShown(at0, a);
        if (s0 === undefined) return null;
        const at1 = await seekVideo(el, t + SPEED_FRAME_GAP);
        if (!still()) return null;
        const b = grab();
        const s1 = await firstShown(at1, b);
        if (s1 === undefined) return null;
        repeats ??= false;
        const shift = fallShift(rowDiff(a, w, band.rows), rowDiff(b, w, band.rows), w, band.rows - 1);
        if (shift && s1 > s0) found.push(fallSpeed(shift.shift, vh / h, s1 - s0));
      }
      return agreeSpeed(found, frameTimes);
    };
    measuring = true;
    try {
      if (!el.paused) el.pause();
      const from = at ?? t0;
      let speed = await measureAt(from);
      if (speed === undefined) speed = await measureAt(from + SPEED_RETRY_AFTER);
      if (speed === null) return undefined;
      // 재는 사이에 직접 재기가 시작됐으면 결과를 버린다
      if (speed === undefined || !video || speedStep !== 0) return false;
      video = { ...video, speed };
      return true;
    } catch {
      return false;
    } finally {
      if (still()) await seekVideo(el, t0);
      measuring = false;
    }
  }

  /** 직접 재기: 누른 화면 자리를 영상 원본의 세로 좌표(px, 위가 0)로 */
  function videoYAt(e: PointerEvent): number | undefined {
    if (!video || !videoSize) return undefined;
    const m = videoMatrix(view, video, videoSize[0], videoSize[1]);
    const rect = canvas.getBoundingClientRect();
    if (orientation === "horizontal") return m[2] === 0 ? undefined : (e.clientX - rect.left - m[4]) / m[2];
    return m[3] === 0 ? undefined : (e.clientY - rect.top - m[5]) / m[3];
  }
  /** 직접 재기를 시작한 화면 자리(끝나면 되돌린다)와 그때의 영상·곡, 첫 점 */
  let pickFrom: { start: number; url: string; song: Song; y?: number } | undefined;
  /** 직접 재기 시작: 멈춘 화면에서 영상 속 한 음의 앞 끝을 누른다 */
  export function startSpeedPick() {
    if (measuring || !video?.fit || !videoSize) return;
    // 하던 편집 동작(끌기·고르기 상자 등)은 끝내고 재기로 들어간다
    cancelGesture();
    videoPlay = false;
    pickFrom = { start, url: video.url, song: fullSong };
    speedStep = 1;
  }
  // 재는 중에 영상을 지우거나 다른 영상으로 바꾸거나 건반 맞춤을 끄면 재기를 그만둔다 (한 곳에서 지킨다).
  // 그러지 않으면 단계가 남아 롤 누르기가 계속 재기로만 가고, 취소 단추도 영상 칸과 함께 사라진다.
  // 곡이 바뀌어도 그만둔다: 곡을 바꾸는 입구는 재는 동안 닫지만, 닫지 못한 길로 바뀌었으면 재기를 남기지 않는다
  $effect(() => {
    if (speedPickLost(speedStep, pickFrom, video, fullSong)) untrack(() => cancelSpeedPick());
  });
  /** 직접 재기: 영상(과 롤)을 0.5초 앞으로 */
  export function speedPickForward() {
    if (speedStep !== 2) return;
    start = Math.max(0, secondsToWhole(song.tempo, positionToSeconds(song.tempo, rat(Math.round(start * 960), 960)) + SPEED_PICK_GAP));
    speedStep = 3;
  }
  export function cancelSpeedPick() {
    if (pickFrom) start = pickFrom.start;
    pickFrom = undefined;
    speedStep = 0;
  }
  /** 직접 재기 누름을 받은 때 (뒤따르는 두 번 누름을 편집으로 보내지 않게) */
  let lastPickPress = -Infinity;
  /** 직접 재기 중 롤을 누름: 첫 점, 0.5초 뒤 같은 음의 점 ("0.5초 앞으로"를 기다리는 동안의 누름은 아무것도 하지 않는다) */
  function speedPickDown(e: PointerEvent) {
    if (!pickFrom) return;
    const r = speedPickPress(speedStep, pickFrom.y, videoYAt(e));
    if (r.done) {
      cancelSpeedPick();
      const speed = r.done.speed;
      if (speed !== undefined && video) video = { ...video, speed };
      onspeedpicked?.(speed);
      return;
    }
    if (r.step !== speedStep) {
      pickFrom = { ...pickFrom, ...(r.firstY !== undefined ? { y: r.firstY } : {}) };
      speedStep = r.step;
    }
  }

  /** 건반 맞춤이 켜져 있고 영상 크기를 알면 원래 크기 + 행렬로 깐다 */
  const videoStyle = $derived.by(() => {
    if (!video?.fit || !videoSize) return undefined;
    const [w, h] = videoSize;
    return { width: `${w}px`, height: `${h}px`, transform: `matrix(${videoMatrix(view, video, w, h).join(",")})` };
  });

  const active = $derived(song.tracks.find((t) => t.id === activeTrackId));
  const activeLocked = $derived(!!active && !!locked?.has(active.id));
  // 트랙을 바꾸면 그 트랙에 없는 고르기(앞 트랙의 숨은 고르기)를 버린다
  let selectionTrack: string | undefined;
  $effect(() => {
    const id = activeTrackId;
    if (id === selectionTrack) return;
    selectionTrack = id;
    const own = new Set(active?.notes.map((n) => n.id) ?? []);
    const kept = [...selected].filter((x) => own.has(x));
    if (kept.length !== selected.size) selected = new Set(kept);
    // 여러 트랙 고르기는 트랙을 바꾸면 늘 푼다 (고른 트랙에 든 음이 없어 selected가 그대로여도)
    wide = new Set();
    wideFor = undefined;
  });
  /** 고른 트랙에서 고른 음들 (시작 순) */
  const selectedNotes = $derived(active ? active.notes.filter((n) => selected.has(n.id)) : []);

  // 음량 레인: 레인 트랙의 이음 사슬마다 막대 하나. 붓은 손이 지나간 막대마다 그 높이 값, 직선은 누른 자리에서 뗀 자리까지.
  // 여러 트랙을 같이 고르면(트랙 목록 Ctrl+클릭) 멜로디 트랙은 그은 값, 나머지는 그 순간 높이 자리마다 차이를 더한다
  const volumeRange = $derived(songProfile(song).volume);
  /** 게임에서 쓸 수 있는 가장 짧은 음 길이 (온음표의 1/n). 끄는 중 Alt로 격자를 끌 때 이 칸으로 움직인다 */
  const lengthMax = $derived(songProfile(song).length.max);
  /** 레인에 그리는 트랙: 고른 트랙이 먼저, 같이 고른 트랙(보이는 것만)이 뒤에 */
  const laneTracks = $derived.by((): LaneTrack[] => {
    if (!active) return [];
    const extra = (laneTrackIds ?? []).filter((id) => id !== active.id);
    const tracks = [active, ...extra.map((id) => song.tracks.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t)];
    return tracks.map((t) => ({ id: t.id, notes: t.notes, melody: !!melodyIds?.has(t.id), locked: !!locked?.has(t.id) }));
  });
  const laneList = $derived(laneItems(laneTracks, selected, songJoins(song)));
  const lane = new LaneGesture();
  /** 펼친 레인 높이 끌기 */
  let laneResize: { id: number; x0: number; y0: number; size: number } | undefined;

  function laneTime(x: number, y: number): number {
    const along = orientation === "horizontal" ? x - KEYBOARD : height - KEYBOARD - y;
    return Math.max(0, start + along / pxPerWhole);
  }

  function laneDown(e: PointerEvent, x: number, y: number) {
    if (e.button !== 0) return;
    if (!lane.start(view, x, y, laneTime(x, y), laneList, volumeRange, touchLike(e), e.shiftKey)) return;
    host.focus();
    canvas.setPointerCapture(e.pointerId);
  }

  function laneMove(e: PointerEvent) {
    const [x, y] = canvasXY(e);
    lane.move(view, x, y, laneTime(x, y), laneList, volumeRange, touchLike(e));
  }

  function laneUp() {
    const edits = lane.finish(song.tracks, songJoins(song));
    if (edits.length === 0) return;
    if (edits.length === 1 && !onvolumes) onnotes(edits[0]!.trackId, edits[0]!.notes, "볼륨 레인");
    else onvolumes?.(edits, "볼륨 레인");
  }

  function laneHoverAt(e: PointerEvent, x: number, y: number) {
    lane.hoverAt(laneTime(x, y), laneList, activeTrackId, pxPerWhole);
    const shape = laneList.some((it) => it.editable) ? "crosshair" : "not-allowed";
    if (e.pointerType === "mouse" && canvas.style.cursor !== shape) canvas.style.cursor = shape;
  }

  function onLaneResizeDown(e: PointerEvent) {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    // 얇은 띠에서 끌기 시작해도 그대로 크게 펼쳐진다
    laneResize = { id: e.pointerId, x0: e.clientX, y0: e.clientY, size: volumeLane.state === "expanded" ? laneReserved - LANE_GUTTER : laneThickness() };
  }

  function onLaneResizeMove(e: PointerEvent) {
    const r = laneResize;
    if (!r || r.id !== e.pointerId) return;
    // 음 칸 쪽으로 끌면 커진다 (가로 롤은 위, 세로 롤은 왼쪽)
    const grow = orientation === "horizontal" ? r.y0 - e.clientY : r.x0 - e.clientX;
    const want = r.size + grow;
    if (volumeLane.state !== "expanded") {
      if (want < LANE_MIN) return;
      volumeLane.state = "expanded";
    }
    volumeLane.size = Math.round(Math.min(Math.max(LANE_MIN, laneRoom()), Math.max(LANE_MIN, want)));
  }

  function onLaneResizeUp(e: PointerEvent) {
    if (laneResize?.id !== e.pointerId) return;
    laneResize = undefined;
    saveVolumeLane({ state: volumeLane.state, size: volumeLane.size });
  }

  /** 곡을 열거나 롤 방향을 바꾼 직후: 첫 화면에 있는 음의 높이에 맞춘다. 건반에 맞춘 배경 영상이 있으면 그 자리를 지킨다 */
  function openAtNotes() {
    if (video?.fit) return;
    edgePitch = openingPitch(view, song.tracks.flatMap((tr) => tr.notes), active?.notes ?? []) ?? edgePitch;
  }
  // 트랙을 바꾸면: 보이는 시간에 그 트랙 음이 있는데 높이 때문에 하나도 안 보일 때만 옮긴다 (재생, 녹음, 끌기 중에는 옮기지 않는다)
  let lastTrackId = untrack(() => activeTrackId);
  $effect(() => {
    if (activeTrackId === lastTrackId) return;
    lastTrackId = activeTrackId;
    untrack(() => {
      if (heightPending !== "sized" || head !== undefined || seconds !== undefined || drag || video?.fit || !active) return;
      edgePitch = trackPitch(view, active.notes) ?? edgePitch;
    });
  });

  // 방향을 바꾸면 음 축의 기준을 그 방향에 맞는 자리로 옮긴다. 실제로 바뀔 때만
  // (기억한 확대로 다시 만들었으면 그때 방향에서 시작해, 같은 방향이면 기억한 음 자리를 덮지 않는다)
  let lastOrientation: Orientation | undefined = carry.zoom?.orientation;
  $effect(() => {
    if (orientation === lastOrientation) return;
    lastOrientation = orientation;
    edgePitch = orientation === "horizontal" ? 84 : 36;
    if (heightPending === "sized") untrack(openAtNotes);
    else heightPending = true;
    // 건반에 맞춘 영상이 있으면 바꾼 방향에서도 롤을 영상 건반에 맞춘다 (영상을 열 때와 같게)
    if (video?.fit && videoSize) fitVideo();
  });

  // 보던 자리·확대를 앱에 알린다 (휠·스크롤바·확대·따라가기·reveal·fitAll 등 어느 길로 바뀌어도)
  $effect(() => {
    const [from, to] = visibleTime(view);
    const place = { start, span: to - from };
    const zoom = { pxPerWhole, pxPerKey, edgePitch, orientation };
    untrack(() => onmemory?.(place, zoom, carry.work));
  });

  // 재생 위치가 화면 밖으로 나가면 따라간다
  // 건반에 맞춘 배경 영상이 있거나 "계속 흐르기"를 골랐으면 계속 흘려 건반 선 = 지금 재생 위치로 둔다 (영상 속 음과 롤 음이 겹친다)
  $effect(() => {
    if (head === undefined) return;
    if (videoStyle || rollFlow.mode === "flow") {
      start = Math.max(0, head);
      return;
    }
    const [from, to] = visibleTime(view);
    if (head < from || head > to - (to - from) * 0.1) start = Math.max(0, head - (to - from) * 0.1);
  });

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      width = Math.max(100, Math.floor(entry.contentRect.width));
      height = Math.max(100, Math.floor(entry.contentRect.height));
      // 처음 크기를 알았을 때: 앞 보기에서 보이던 재생 위치가 이 화면에서도 보이게
      if (carryPending) {
        carryPending = false;
        const [from, to] = visibleTime(view);
        start = carryViewStart(carry.place, to - from, carry.cursor);
      }
      if (heightPending !== "sized") {
        const open = heightPending;
        heightPending = "sized";
        if (open) openAtNotes();
      }
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      // 사라질 때(곡을 다시 열거나 타브로 바꿀 때) 이벤트 줄 길게 누르기 타이머를 지운다 (옛 곡 자리로 창이 열리지 않게)
      endEventPress();
    };
  });

  /** 끄는 음 가운데 고르는 트랙의 음 (끄는 자리) */
  function dragOwn(d: Drag): readonly Note[] {
    if (d.mode === "resize" && d.group) return d.group.own;
    if (d.mode !== "move") return [d.note];
    return d.anchorOther === undefined ? [d.note, ...d.moved] : d.moved;
  }
  /** 여러 트랙 끌기에서 다른 트랙의 끄는 음 (끄는 자리). 보통 끌기는 빈 목록 */
  function dragElse(d: Drag): readonly Note[] {
    if (d.mode === "resize" && d.group) return d.group.others;
    if (d.mode !== "move") return [];
    return d.anchorOther === undefined ? d.movedOthers : [d.note, ...d.movedOthers];
  }

  /** 고른 음 높이. 끄는 중이면 원래 자리 대신 끄는 자리 높이 */
  function heldPitches(): number[] {
    if (selectKeys.mode !== "select") return [];
    const moving = drag ? dragOwn(drag) : [];
    const ids = new Set(moving.map((n) => n.id));
    return [...selectedNotes.filter((n) => !ids.has(n.id)), ...moving.filter((n) => drag?.mode !== "create" || selected.has(n.id))].map((n) => n.pitch);
  }

  function cssVar(name: string): string {
    return getComputedStyle(host).getPropertyValue(name).trim() || "#888";
  }

  /** CSS 색 변수를 캔버스가 읽은 꼴(#rrggbb 또는 rgba(...))로 (color-mix 같은 값도 숫자 색이 된다) */
  function cssColor(name: string): string {
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return cssVar(name);
    c.fillStyle = "#888888";
    c.fillStyle = cssVar(name);
    return String(c.fillStyle);
  }

  /** 끄는 음을 지금 놓으면 고르는 트랙에서 잘리거나 지워질 음 (놓을 때 placeNote·replaceNotes와 같은 규칙) */
  const dragLoss = $derived.by((): PlaceLoss | undefined => {
    if (!drag || !active) return undefined;
    const moving = dragOwn(drag);
    if (moving.length === 0) return undefined;
    const loss = placeLoss(active.notes, new Map(moving.map((n) => [n.id, n])));
    return loss.cut.size + loss.removed.size > 0 ? loss : undefined;
  });
  /** 여러 트랙 끌기: 다른 트랙에서 같이 끄는 음 (id → 끄는 자리) */
  const dragOthers = $derived.by((): ReadonlyMap<string, Note> | undefined => {
    const moving = drag ? dragElse(drag) : [];
    return moving.length > 0 ? new Map(moving.map((n) => [n.id, n])) : undefined;
  });
  /** 여러 트랙 끌기: 지금 놓으면 다른 트랙에서 잘리거나 지워질 음 */
  const dragLossOthers = $derived.by((): PlaceLoss | undefined => {
    if (!dragOthers || !active) return undefined;
    const loss = moveInTracks(song.tracks.filter((t) => t.id !== active.id), dragOthers, songJoins(song)).loss;
    return loss.cut.size + loss.removed.size > 0 ? loss : undefined;
  });

  /** 곡에 넣은 뒤, 넣기 전에 잰 손해(loss)가 있으면 알린다. onnotes가 거절했으면(false) 알리지 않는다 */
  function noteTrim(done: boolean | void, loss: PlaceLoss) {
    if (done !== false && loss.cut.size + loss.removed.size > 0) ontrim?.(loss);
  }

  // 휠로 화면을 움직일 때 페이지가 같이 스크롤되지 않게 (passive가 아닌 리스너가 필요)
  $effect(() => {
    const c = canvas;
    if (!c) return;
    c.addEventListener("wheel", onwheel, { passive: false });
    return () => c.removeEventListener("wheel", onwheel);
  });

  /** 악보책 이름표: 마디 줄의 자르는 선 바로 앞 (세로 롤은 선 바로 아래, 시간이 위로 흐르므로 앞쪽이다) */
  const bookLabels = $derived(
    !books?.length
      ? []
      : orientation === "horizontal"
        ? bookSpots(books, (time) => timeToScreen(view, time), KEYBOARD, width, (px) => `right:${width - px + 2}px;top:${barTop(view)}px`)
        : bookSpots(books, (time) => timeToScreen(view, time), height - KEYBOARD, 0, (px) => `left:${barTop(view) + 2}px;top:${px + 2}px`).map((b) => ({ ...b, room: b.room > 18 ? Infinity : 0 })),
  );

  /** 롤 뒤에 영상이나 배경이 있어 롤 바탕을 비우는지 */
  const seeThrough = $derived.by(() => !!video || stageBehind);

  $effect(() => {
    void fonts.loaded;
    void showEvents;
    void themeKey;
    if (!canvas) return;
    drawRoll(canvas, {
      view,
      keyNames: strip.names?.shown,
      kitPitches: kit?.full,
      song,
      activeId: active?.id,
      dragNotes: drag ? dragOwn(drag) : [],
      loss: dragLoss,
      dragOthers,
      lossOthers: dragLossOthers,
      ghost: ghosts,
      unfilled,
      target: repitchTarget,
      spans,
      laneOpen: laneReserved > 0 && volumeLane.state === "expanded",
      selected,
      wide: wideShown,
      box: boxing?.from ? undefined : boxing,
      head,
      division,
      overVideo: seeThrough,
      screen: screenRatio.value,
      cursorAt: cursor,
      range: marking ?? loop,
      bands,
      techniqueBands,
      voiceMarks,
      books,
      deadCuts,
      colors,
      ruler: rulerSize(),
      look,
      wave: wave ? { ...wave, offset: waveDrag?.live ? waveDrag.offset : wave.offset, at: eventsSize(), size: WAVE } : undefined,
      // 파형 띠를 끄는 동안에는 지도도 함께 움직인다
      soundMap: soundMap && waveDrag?.live ? { ...soundMap, offset: waveDrag.offset } : soundMap,
      showEvents,
      chords: chordFit,
      barDrag: barDrag?.live ? { bar: barDrag.bar, to: barDrag.to, text: bardragtext?.(barDrag.bar, barDrag.to) } : undefined,
      pickedEvent,
      eventDrag: eventPress?.live && eventPress.label && movable(eventPress.label) ? { label: eventPress.label, to: eventPress.to } : undefined,
      memoDrag: memoPress?.live && memoPress.label ? { label: memoPress.label, to: memoPress.to } : undefined,
      lightKeys,
      heldKeys: heldKeys(selectKeys.mode, sounding, heldPitches(), active ? (colors?.get(active.id) ?? active.color) : "#888"),
      canonicalOf,
      volumeLabels: volumeLabels.mode,
      timbreZones: timbreZones.on,
      foldLabels: timbreZones.on ? { up: t("ui.foldAreaUp"), down: t("ui.foldAreaDown") } : undefined,
      keyLock: keyLock && active && !followsKey(song, active) ? undefined : keyLock ? (song.keys ?? []) : undefined,
      // 안내선은 반복 구간이 있으면 그 안에서, 없으면 보이는 범위에서 원곡 세기를 맞춘다
      lane: laneReserved > 0 ? { ...lane.draw(laneList), guide: loudnessGuide && volumeLane.guide ? loudnessGuide(loop ?? visibleTime(view)) : undefined } : undefined,
      playedTicks,
      css: cssVar,
    });
  });


  // ---- 꾸미기를 롤에도 보이기 (실험실, 처음 꺼짐) ----
  let stageBack = $state<HTMLCanvasElement>();
  let stageFront = $state<HTMLCanvasElement>();
  /** 배경 영상이 열려 있으면 영상이 이기고 이미지는 쉰다 (녹화와 같다) */
  const stageImage = $derived(stage && !video ? stage.image : undefined);
  const stageViz = $derived(stage?.viz);
  const stageVizBehind = $derived(!!stageViz && stageViz.style === "ribbon" && behindRoll(stageViz.place));
  /** 롤 뒤에 그릴 것이 있으면 롤 바탕을 비운다 */
  const stageBehind = $derived(!!stageImage || stageVizBehind);
  const stageFrontOn = $derived(!!stageViz && !stageVizBehind);
  const stagePlaying = $derived(playhead !== undefined);
  /** 배경 이미지를 롤 크기로 구운 것 (크기·이미지·손잡이·테마가 바뀔 때만 다시 굽는다) */
  const stageBackdrop = $derived.by<SceneBackdrop | undefined>(() => {
    void themeKey;
    const image = stageImage;
    if (!image) return undefined;
    const ratio = screenRatio.value;
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    return { width: w, height: h, baked: bakeBackdrop(image.bitmap, { width: w, height: h }, image.look, cssVar("--bg")), zoom: false, focus: image.look.focus };
  });
  $effect(() => {
    const back = stageBack;
    const front = stageFront;
    if (!stage || (!back && !front)) return;
    void themeKey;
    const ratio = screenRatio.value;
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    const backdrop = stageBackdrop;
    const viz = stageViz;
    const behind = stageVizBehind;
    const playing = stagePlaying;
    const painter = vizPainter(viz, orientation);
    for (const c of [back, front]) {
      if (c && (c.width !== w || c.height !== h)) {
        c.width = w;
        c.height = h;
      }
    }
    const paint = () => {
      const clock = performance.now() / 1000;
      const at = untrack(() => head);
      const position = songEnd > 0 && at !== undefined ? Math.min(1, Math.max(0, at / songEnd)) : 0;
      const frame: SceneFrame = { progress: 0, cover: 0, clock, position };
      const bg = back?.getContext("2d");
      if (bg) {
        bg.clearRect(0, 0, w, h);
        if (backdrop) drawBackdrop(bg, backdrop, w, h, 0);
        else if (behind && !video) {
          bg.fillStyle = cssVar("--panel");
          bg.fillRect(0, 0, w, h);
        }
        painter(bg, w, h, frame, true);
      }
      const fg = front?.getContext("2d");
      if (fg) {
        fg.clearRect(0, 0, w, h);
        painter(fg, w, h, frame, false);
      }
    };
    paint();
    if (!viz) return;
    // 재생 중에만 프레임마다 그린다. 멈추면 물결이 가라앉도록 1초 더 그리고 쉰다 (멈춰 있는 동안은 아무 일도 하지 않는다)
    const until = playing ? Infinity : performance.now() + 1000;
    let raf = 0;
    const tick = () => {
      paint();
      if (performance.now() < until) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  /**
   * 녹화 꾸미기 시각화 한 층을 그리는 것 (녹화와 편집 화면 롤 미리 보기가 함께 쓴다). 상태는 이것 하나에 하나.
   * wide = 롤 뒤 층(넓게 깔기·가운데 물결), 아니면 롤 위 진행 띠 층. 한 장에 둘 중 한 층에서만 그리고 한 걸음 간다
   */
  function vizPainter(viz: SceneVizInput | undefined, orientation: RollView["orientation"]) {
    const vizState = createVizState();
    let palette: VizPalette | undefined;
    /** 불투명도를 낮추면 시각화를 따로 그린 뒤 그 알파로 한 번에 옮긴다 (모양마다 안에서 알파를 바꾸므로 곱하지 않고 덮어쓰지 않게) */
    const vizScratch = document.createElement("canvas");
    const vizLayer = (g: CanvasRenderingContext2D, outWidth: number, outHeight: number, frame: SceneFrame | undefined, wide: boolean) => {
      if (!viz) return;
      const place = viz.style === "ribbon" ? viz.place : "band";
      if (behindRoll(place) !== wide) return;
      const opacity = viz.opacity ?? 1;
      if (opacity >= 1) return vizPaint(g, outWidth, outHeight, frame, wide);
      if (vizScratch.width !== outWidth || vizScratch.height !== outHeight) {
        vizScratch.width = outWidth;
        vizScratch.height = outHeight;
      }
      const sg = vizScratch.getContext("2d");
      if (!sg) return;
      sg.clearRect(0, 0, outWidth, outHeight);
      vizPaint(sg, outWidth, outHeight, frame, wide);
      g.save();
      g.globalAlpha = Math.max(0, opacity);
      g.drawImage(vizScratch, 0, 0);
      g.restore();
    };
    const vizPaint = (g: CanvasRenderingContext2D, outWidth: number, outHeight: number, frame: SceneFrame | undefined, wide: boolean) => {
      if (!viz) return;
      const style = viz.style;
      const place = style === "ribbon" ? viz.place : "band";
      palette ??= makePalette({ accent: viz.color ? vizTint(viz.color, cssColor("--accent")) : cssColor("--accent"), canvas: cssColor("--bg"), track: cssColor("--line") });
      const u = vizScale(outWidth, outHeight);
      if (place === "center") {
        // 가운데 물결: 출력 전체에 가운데 선 위아래 대칭 (위치 막대 없음)
        const clock = frame?.clock ?? 0;
        const state = viz.demo ? vizDemoState(viz.demo.level, 1, 0) : vizState;
        if (!viz.demo) vizStep(state, { clock, peak: viz.peak(), position: 1, strength: viz.strength, style, width: outWidth / u });
        drawCenterWave(g, state, { palette, width: outWidth, height: outHeight, clock, unit: u });
        return;
      }
      const width = outWidth / u;
      const height = wide ? (outHeight * WIDE_SHARE) / u : VIZ_HEIGHT[style];
      const clock = frame?.clock ?? 0;
      const position = wide ? 1 : (viz.demo?.position ?? frame?.position ?? 0);
      const state = viz.demo ? vizDemoState(viz.demo.level, position, width) : vizState;
      if (!viz.demo) vizStep(state, { clock, peak: viz.peak(), position, strength: viz.strength, style, width });
      const total = (wide ? height : stripHeight(style)) * u;
      g.save();
      // 진행 띠: 가로 롤은 아래, 세로 롤(건반이 아래)은 위에 붙이고 위아래를 뒤집는다 (막대가 맨 위)
      if (!wide && orientation !== "horizontal") {
        g.translate(0, total);
        g.scale(u, -u);
      } else {
        g.translate(0, outHeight - total);
        g.scale(u, u);
      }
      drawViz(g, state, { style, palette, width, height, position, clock, bar: !wide });
      g.restore();
    };
    return vizLayer;
  }

  /**
   * 롤 녹화의 그림 공급자: 출력 크기 캔버스에 배경 영상 프레임 → 롤 순서로 그린다.
   * 롤은 지금 보기(보이는 트랙·확대·음역·방향·흐르기·음 색·테마)를 그대로 쓰되 선택·커서·끌기·손잡이·반복 구간 띠·
   * 음량 레인·파형 띠·편집 표시(볼륨 숫자·음색 경계·조표 맞춤·악보책 분할)는 뺀다. 화면 넘김은 녹화 보기의 시간 길이로 따로 센다
   */
  export function recordSource(
    scene: { readonly image?: SceneImage | undefined; readonly viz?: SceneVizInput | undefined; readonly marks?: RecordMarks | undefined } = {},
  ): RecordSource {
    const layer = document.createElement("canvas");
    // 녹화 보기는 시작할 때의 화면 보기(크기·확대·음역)로 고정한다. 녹화 중에 화면 롤 크기가 바뀌어도(창 크기, 아래 칸 열림 등)
    // 영상이 중간에 확대·축소되지 않게 (시작 위치만 녹화 시계로 따로 센다)
    const fixed = view;
    const recordNames = strip.names?.shown;
    // 작업 메모·템포 등 표시 (화면 보기는 그대로 두고 녹화에만)
    const marks = scene.marks ?? DEFAULT_MARKS;
    const recordEvents = showEvents && marks.events !== "off";
    const recordChords = marks.chords ? chordFit : undefined;
    const recordSong = marks.memos ? song : { ...song, markers: song.markers.filter((m) => m.kind !== "memo") };
    // 녹화 꾸미기의 배경 이미지: 배경 영상이 열려 있으면 영상이 이기고 이미지는 쉰다.
    // 어둡게·흐리게는 출력 크기를 처음 알 때(첫 장) 한 번만 굽는다
    const image = video && videoEl ? undefined : scene.image;
    let backdrop: SceneBackdrop | undefined;
    const backdropFor = (width: number, height: number): SceneBackdrop | undefined => {
      if (!image) return undefined;
      if (!backdrop || backdrop.width !== width || backdrop.height !== height)
        backdrop = { width, height, baked: bakeBackdrop(image.bitmap, { width, height }, image.look, cssVar("--bg")), zoom: image.look.zoom, focus: image.look.focus };
      return backdrop;
    };
    // 녹화 꾸미기의 시각화 (모비캣 여섯 모양, lib/visualizer). 상태는 이 녹화 하나에 하나, 시계는 녹화 시계 하나
    const viz = scene.viz;
    /** 넓게 깔기·가운데 물결은 롤 뒤에 깔리므로 롤 바탕을 비워야 보인다 (배경 그림이 없어도) */
    const wideViz = !!viz && viz.style === "ribbon" && behindRoll(viz.place);
    const vizLayer = vizPainter(viz, fixed.orientation);
    /** 마지막으로 그린 배경 영상 장면 */
    const still = document.createElement("canvas");
    let stillReady = false;
    let pageStart: number | undefined;
    return {
      withVideo: (!!video && !!videoEl) || !!image,
      draw(g, outWidth, outHeight, at, frozen, frame) {
        const { view: fixedBase, scale } = recordView(fixed, { width: outWidth, height: outHeight });
        // 메모를 빼면 메모 줄도 접는다
        const base = { ...fixedBase, ...(marks.memos ? {} : { memoRow: 0 }), ...(recordChords ? {} : { chordRow: 0 }) };
        const [from, to] = visibleTime(base);
        const span = to - from;
        const flow = !!videoStyle || rollFlow.mode === "flow";
        pageStart = recordPageStart(pageStart ?? (at !== undefined ? Math.max(0, at - span * 0.1) : start), at, span, flow);
        const rv = { ...base, start: pageStart };
        // 바탕: 배경 영상이 있으면 화면처럼 페이지 바탕 위에 영상(투명도), 그 위에 바탕을 비운 롤
        const backdrop = backdropFor(outWidth, outHeight);
        g.fillStyle = cssVar(video || backdrop ? "--bg" : "--panel");
        g.fillRect(0, 0, outWidth, outHeight);
        // 배경 이미지 (구워 둔 그림을 다가가기 배율로 옮기기만 한다)
        if (backdrop) drawBackdrop(g, backdrop, outWidth, outHeight, frame?.progress ?? 0);
        // 넓게 깔기 물결은 롤 뒤에 (배경 영상이 있으면 영상 위에 그린다)
        const wideAfterVideo = !!video;
        if (!wideAfterVideo) vizLayer(g, outWidth, outHeight, frame, true);
        // 배경 영상 장면은 still에 옮겨 두고 그것을 그린다. 꼬리(frozen) 동안은 재생선이 구간 끝에 서 있고 화면 영상은 구간 뒤로
        // 흘러가므로, 구간 끝의 마지막 장면을 그대로 남긴다. 영상이 끝났으면(곡보다 짧음) 장면을 비운다
        const el = videoEl;
        if (video && el && at !== undefined && !frozen) {
          if (el.readyState >= 2 && videoShowsFrame(el)) {
            const w = el.videoWidth || outWidth;
            const h = el.videoHeight || outHeight;
            if (still.width !== w || still.height !== h) {
              still.width = w;
              still.height = h;
            }
            still.getContext("2d")?.drawImage(el, 0, 0, w, h);
            stillReady = true;
          } else stillReady = false;
        }
        if (video && stillReady) {
          g.save();
          g.globalAlpha = video.opacity;
          if (videoStyle && videoSize) {
            const m = videoMatrix(rv, video, videoSize[0], videoSize[1]);
            g.setTransform(m[0] * scale, m[1] * scale, m[2] * scale, m[3] * scale, m[4] * scale, m[5] * scale);
            g.drawImage(still, 0, 0, videoSize[0], videoSize[1]);
          } else g.drawImage(still, 0, 0, outWidth, outHeight);
          g.restore();
        }
        if (wideAfterVideo) vizLayer(g, outWidth, outHeight, frame, true);
        drawRoll(layer, {
          view: rv,
          // 흐린 줄은 편집을 돕는 표시라 영상에는 넣지 않는다
          keyNames: recordNames,
          song: recordSong,
          activeId: active?.id,
          allActive: true,
          dragNotes: [],
          selected: new Set(),
          box: undefined,
          head: at,
          division,
          overVideo: !!video || !!backdrop || wideViz,
          cursorAt: undefined,
          range: undefined,
          colors,
          ruler: headSize(rv, recordEvents, wave ? WAVE : 0),
          chords: recordChords,
          look,
          showEvents: recordEvents,
          eventLines: marks.events === "lines",
          lightKeys,
          canonicalOf,
          css: cssVar,
          ratio: scale,
        });
        g.drawImage(layer, 0, 0, outWidth, outHeight);
        // 진행 띠는 롤 위 가장자리에 (롤의 눈금 줄·건반에 가리지 않게)
        vizLayer(g, outWidth, outHeight, frame, false);
        // 서서히 나타남·어두워짐: 배경 이미지를 깐 녹화만 맨 위에 --bg를 알파로 덮는다
        if (backdrop && frame && frame.cover > 0) {
          g.save();
          g.globalAlpha = Math.min(1, frame.cover);
          g.fillStyle = cssVar("--bg");
          g.fillRect(0, 0, outWidth, outHeight);
          g.restore();
        }
      },
    };
  }

  /** 배경 영상의 지금 프레임을 녹화에 그릴지: 영상이 끝났으면(곡보다 짧은 영상) 마지막 장면을 남기지 않는다 */
  function videoShowsFrame(el: HTMLVideoElement): boolean {
    if (el.ended) return false;
    const duration = Number.isFinite(el.duration) ? el.duration : Infinity;
    if (seconds !== undefined && video && seconds + video.offset >= duration) return false;
    return true;
  }

  // Shift+클릭 = 재생 커서, Shift+끌기 = 반복 구간
  let marking = $state.raw<[number, number] | undefined>(undefined);

  function pointer(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const at = fromScreen(view, e.clientX - rect.left, e.clientY - rect.top);
    // 화면 끝에 반쯤 보이는 칸이 있어도 음 높이 범위 밖에는 음을 만들지 않는다
    return { ...at, pitch: Math.max(pitchRange[0], Math.min(pitchRange[1], at.pitch)) };
  }

  /** 마디 번호 줄 두께 (이벤트를 켜면 두 줄) */
  function eventsSize(): number {
    return showEvents ? eventsBottom(view) : barBottom(view);
  }

  // 이벤트 줄 누르기: 라벨을 끌면 옮기고, 길게 누르면(터치·펜) 고치기 창, 그냥 떼면 그 자리로 커서
  type EventPress = { label?: EventLabel; row: 0 | 1; at: number; x0: number; y0: number; slop: number; live: boolean; to: number; timer?: ReturnType<typeof setTimeout> };
  let eventPress = $state.raw<EventPress | undefined>(undefined);
  const LONG_PRESS_MS = 500;
  /** 마디 번호 줄 길게 누르기 (터치·펜): 누른 자리와 타이머. 움직이거나 떼면 그만둔다 */
  let rulerHold: { timer: ReturnType<typeof setTimeout>; x: number; y: number } | undefined;
  function endRulerHold() {
    if (rulerHold) clearTimeout(rulerHold.timer);
    rulerHold = undefined;
  }

  function canvasXY(e: { clientX: number; clientY: number }): [number, number] {
    const rect = canvas.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }

  function labelUnder(e: PointerEvent | MouseEvent): EventLabel | undefined {
    if (!showEvents) return undefined;
    const [x, y] = canvasXY(e);
    return eventAt(eventLabels(view, song), x, y, "pointerType" in e && touchLike(e as PointerEvent));
  }

  /** 라벨 하나를 끌어 옮길 수 있는지: 템포·조표(곡 처음 것은 빼고)와 마커 */
  function movable(l: EventLabel): boolean {
    return ((l.kind === "tempo" || l.kind === "key") && cmp(l.at, rat(0)) > 0) || l.kind === "marker";
  }

  function openEvent(label: EventLabel | undefined, row: 0 | 1, at: number) {
    onevent?.(label ? { label, kind: label.kind, at: label.at, work: carry.work } : { kind: row === 0 ? "tempo" : "marker", at: snapNearest(at, division), work: carry.work });
  }

  // 파형 띠에서 마디선 끌기: 놓은 자리의 원곡 박에 그 마디가 오도록 템포를 맞춘다
  /** 파형 띠에서 마디선 끌기. grab: 누른 곡 위치 (잡은 자리와 마디선의 차이를 지킨다) */
  type BarDrag = { bar: number; grab: number; x0: number; y0: number; slop: number; live: boolean; to: number };
  let barDrag = $state.raw<BarDrag | undefined>(undefined);
  /** 파형 띠의 빈 곳을 끌어 원곡을 앞뒤로 옮기기 (영상 편집처럼). offset: 끄는 동안의 어긋남(초) */
  type WaveDrag = { grab: number; x0: number; y0: number; slop: number; live: boolean; offset: number };
  let waveDrag = $state.raw<WaveDrag | undefined>(undefined);
  /** 파형 띠의 조각 이름 누르기 (움직이지 않고 떼면 다듬기 창) */
  let cutTap: { id: string; x0: number; y0: number; slop: number } | undefined;

  /** 누른 자리(e)·곡 위치 time에 보이는 조각 이름 상자의 조각 id (구운 원곡이 아니면 undefined). 상자는 띠 위쪽 CUT_LABEL_BOX px만 */
  function cutPieceAt(e: PointerEvent, time: number): string | undefined {
    if (!wave?.cuts || !oncutpiece || !inWave(e)) return undefined;
    const [x, y] = canvasXY(e);
    if ((orientation === "horizontal" ? y : x) - eventsSize() >= CUT_LABEL_BOX) return undefined;
    const g = canvas?.getContext("2d");
    if (!g) return undefined;
    const [from, to] = visibleTime(view);
    return cutLabelAt(waveCuts(wave.cuts, waveDrag?.live ? waveDrag.offset : wave.offset, song.tempo, from, to, view.pxPerWhole, labelMeasure(g)).labels, time);
  }

  /** 파형 띠 안인지 */
  function inWave(e: PointerEvent): boolean {
    if (!wave) return false;
    const [x, y] = canvasXY(e);
    const along = orientation === "horizontal" ? y : x;
    return along >= eventsSize() && along < eventsSize() + WAVE;
  }

  /** 누른 자리 가까이의 마디선 (곡 처음 마디선은 빼고) */
  function barNear(e: PointerEvent, time: number): number | undefined {
    const [from, to] = visibleTime(view);
    const reach = (touchLike(e) ? 14 : 8) / pxPerWhole;
    let best: number | undefined;
    for (const gl of gridLines(song.timeSig, from, to)) {
      if (gl.kind !== "measure" || gl.at <= 0) continue;
      if (Math.abs(gl.at - time) <= reach && (best === undefined || Math.abs(gl.at - time) < Math.abs(best - time))) best = gl.at;
    }
    return best;
  }

  function endEventPress() {
    if (eventPress?.timer) clearTimeout(eventPress.timer);
    eventPress = undefined;
    if (memoPress?.timer) clearTimeout(memoPress.timer);
    memoPress = undefined;
  }

  // 메모 줄 누르기: 메모를 누르면 고치기 창, 끌면 옮기기, 빈 곳을 두 번 누르면(터치는 길게) 그 자리에 메모 넣기
  type MemoPress = { label?: MemoLabel; at: number; x0: number; y0: number; slop: number; live: boolean; to: number; timer?: ReturnType<typeof setTimeout> };
  let memoPress = $state.raw<MemoPress | undefined>(undefined);
  /** 메모 줄 빈 곳을 앞서 누른 때와 자리 (두 번 누르기) */
  let lastMemoTap: { t: number; x: number; y: number } | undefined;
  /** 마우스를 올린 메모의 전체 글 (캔버스 풀이로 보인다) */
  let memoHover = $state<string | undefined>(undefined);

  /** 게임 밖 길이 표시 (실험실 looseLength): 보이는 트랙의 조각마다 그 음(빈틈은 앞 음 높이) 자리에. 건반·눈금 줄·음량 레인 위는 뺀다 */
  const loosePlaced = $derived.by((): PlacedPin[] => {
    if (looseView.total === 0) return [];
    const [from, to] = visibleTime(view);
    const top = rulerSize();
    const out: PlacedPin[] = [];
    for (const track of song.tracks) {
      for (const pin of loosePins(track.notes, looseView.spots(track))) {
        const at = toFloat(pin.spot.at);
        const len = toFloat(pin.spot.len);
        if (at > to || at + len < from) continue;
        const r = noteRect(view, at, len, pin.pitch);
        const inside =
          orientation === "horizontal"
            ? r.x >= view.keyboard && r.y >= top && r.y + r.h <= height - laneReserved
            : r.x >= top && r.x + r.w <= width - laneReserved && r.y >= 0 && r.y + r.h <= height - view.keyboard;
        if (inside) out.push({ ...pin, x: r.x, y: r.y, w: r.w, h: r.h });
      }
    }
    return out;
  });

  /** 메모 줄 메모를 이벤트 라벨 모양으로 (이벤트 고치기·옮기기 콜백이 작업 메모를 알아본다) */
  function memoEvent(l: MemoLabel): EventLabel {
    return { kind: "marker", at: l.at, id: l.id, text: l.text, memo: l.done ? "done" : "open", ...(l.end ? { end: l.end } : {}), x: l.x, y: l.y, w: l.w, h: l.h };
  }
  function openMemo(l: MemoLabel) {
    onevent?.({ label: memoEvent(l), kind: "marker", at: l.at, work: carry.work });
  }
  function memoUnder(e: PointerEvent | MouseEvent): MemoLabel | undefined {
    const [x, y] = canvasXY(e);
    return memoLabelAt(view, memoLabels(view, song.markers), x, y, "pointerType" in e && touchLike(e as PointerEvent));
  }
  function memoDown(e: PointerEvent, x: number, y: number) {
    const time = fromScreen(view, x, y).time;
    if (time === undefined) return;
    const label = memoUnder(e);
    if (e.button === 2) {
      if (label) openMemo(label);
      else onmemoadd?.(snapNearest(time, division));
      return;
    }
    if (e.button !== 0) return;
    if (pickedEvent) onpickevent?.(undefined);
    const press: MemoPress = { at: time, x0: e.clientX, y0: e.clientY, slop: touchLike(e) ? 8 : 3, live: false, to: label ? toFloat(label.at) : time, ...(label ? { label } : {}) };
    if (touchLike(e))
      press.timer = setTimeout(() => {
        if (memoPress !== press || press.live) return;
        memoPress = undefined;
        if (label) openMemo(label);
        else onmemoadd?.(snapNearest(time, division));
      }, LONG_PRESS_MS);
    memoPress = press;
    canvas.setPointerCapture(e.pointerId);
  }
  function memoMove(e: PointerEvent) {
    const p = memoPress;
    if (!p || (!p.live && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < p.slop)) return;
    if (p.timer) clearTimeout(p.timer);
    const at = pointer(e);
    // 잡은 자리와 메모 시작의 차이를 지켜 옮긴다. 빈 곳 끌기는 아무것도 안 한다
    const to = p.label && at.time !== undefined ? toFloat(snapNearest(Math.max(0, toFloat(p.label.at) + at.time - p.at), division)) : p.to;
    const { timer: _timer, ...rest } = p;
    memoPress = { ...rest, live: true, to };
  }
  function memoUp(e: PointerEvent) {
    const p = memoPress;
    endEventPress();
    if (!p) return;
    if (p.live) {
      if (p.label) {
        const to = snapNearest(p.to, division);
        if (cmp(to, p.label.at) !== 0) oneventmove?.(memoEvent(p.label), to);
      }
      return;
    }
    if (p.label) {
      lastMemoTap = undefined;
      openMemo(p.label);
      return;
    }
    const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (isDoubleTap(lastMemoTap, tap, touchLike(e))) {
      lastMemoTap = undefined;
      onmemoadd?.(snapNearest(p.at, division));
    } else lastMemoTap = tap;
  }
  /** 누르면 그 자리로 가는 줄 전체: 마디 번호(+ 이벤트) + 원곡 파형 */
  function rulerSize(): number {
    return view.head ?? 0;
  }

  function stripKey(e: PointerEvent): number {
    const rect = canvas.getBoundingClientRect();
    return keyAt(view, e.clientX - rect.left, e.clientY - rect.top);
  }

  function inRuler(e: PointerEvent): boolean {
    const rect = canvas.getBoundingClientRect();
    return orientation === "horizontal" ? e.clientY - rect.top < rulerSize() : e.clientX - rect.left < rulerSize();
  }

  function hit(notes: readonly Note[], time: number, pitch: number): Note | undefined {
    return notes.find((n) => n.pitch === pitch && toFloat(n.start) <= time && time < toFloat(n.start) + toFloat(n.dur));
  }

  /** 연주 누락음 표시가 있는 음만 (표시 위 풍선이 찾는다) */
  const voiceNotes = $derived(voiceMarks ? song.tracks.flatMap((tr) => tr.notes.filter((n) => voiceMarks.has(n.id))) : []);
  function voiceMarkAt(e: PointerEvent): VoiceMark | undefined {
    if (voiceNotes.length === 0 || inRuler(e) || inWave(e)) return undefined;
    const at = pointer(e);
    const note = at.time === undefined ? undefined : hit(voiceNotes, at.time, at.pitch);
    return note && voiceMarks?.get(note.id);
  }

  /** 누르면 고르게 되는 다른 트랙 (설정에서 껐거나 잠근 트랙이면 없다) */
  function otherAt(time: number, pitch: number): Song["tracks"][number] | undefined {
    return pickOthers ? song.tracks.find((t) => t.id !== activeTrackId && !locked?.has(t.id) && hit(t.notes, time, pitch)) : undefined;
  }

  /** 다른 트랙의 음을 누르면 그 트랙과 그 음을 고른다. 골랐으면 true */
  function pickOtherAt(time: number, pitch: number): boolean {
    const other = otherAt(time, pitch);
    if (!other) return false;
    onselecttrack(other.id);
    const picked = hit(other.notes, time, pitch);
    selectOnly(picked?.id);
    if (picked) onpicknote?.(other.id, picked, false);
    return true;
  }

  /** 여러 트랙 고르기에서 다른 트랙(롤에 보이는 트랙)의 고른 음 */
  function wideNotes(): Note[] {
    return song.tracks.filter((t) => t.id !== active?.id).flatMap((t) => t.notes.filter((n) => wide.has(n.id)));
  }


  /** 누른 자리의 음 (아주 짧아 좁게 그려진 음은 누를 자리를 넓혀 찾는다) */
  function hitNear(notes: readonly Note[], time: number, pitch: number, e: PointerEvent): Note | undefined {
    return noteNear(notes, time, pitch, pxPerWhole, touchLike(e));
  }

  /** 음을 잡은 자리가 길이 바꾸기 자리인지 */
  function onResizeEdge(n: Note, time: number, e: PointerEvent): boolean {
    return isResizeGrab(n, time, pxPerWhole, touchLike(e));
  }

  // 롤이 사라질 때(타브 보기로 바꾸기 등) 울리던 미리듣기를 끈다
  $effect(() => () => {
    if (sounding !== undefined) onpreview?.(sounding, false);
    sounding = undefined;
  });

  /** 지금 미리듣기로 울리는 높이. 떼거나 다른 건반으로 옮기면 끈다 */
  /** 미리듣기로 지금 누르고 있는 음 높이 (고른 음 건반 불에도 쓴다) */
  let sounding = $state<number | undefined>(undefined);
  /** 건반 띠를 누르고 있는지 (끌면 건반을 따라 소리를 바꾼다) */
  let onKeys = false;

  function preview(pitch: number | undefined) {
    if (pitch === sounding) return;
    if (sounding !== undefined) onpreview?.(sounding, false);
    sounding = pitch;
    if (pitch !== undefined) onpreview?.(pitch, true);
  }

  // 소리 지도: 선택 도구로 빈 자리에 올리면 음 이름, 누르면 그 음을 잠깐 들려준다. 터치·펜은 길게 누르는 동안 이름과 소리
  /** 띄운 음 이름과 그 자리 (롤 안 px) */
  let mapNote = $state.raw<{ x: number; y: number; pitch: number; held: boolean } | undefined>(undefined);
  let mapPress: { x: number; y: number; pitch: number; slop: number; timer?: ReturnType<typeof setTimeout> } | undefined;
  function mapDown(e: PointerEvent, pitch: number) {
    if (!soundMap) return;
    const [x, y] = canvasXY(e);
    const press: NonNullable<typeof mapPress> = { x, y, pitch, slop: touchLike(e) ? 8 : 3 };
    if (touchLike(e))
      press.timer = setTimeout(() => {
        mapNote = { x, y, pitch, held: true };
        preview(pitch);
      }, LONG_PRESS_MS);
    mapPress = press;
  }
  /** 누른 채 움직이면 상자 고르기다: 들려주지 않는다 */
  function mapMove(e: PointerEvent) {
    if (!mapPress) return;
    const [x, y] = canvasXY(e);
    if (Math.hypot(x - mapPress.x, y - mapPress.y) >= mapPress.slop) endMapPress();
  }
  function endMapPress() {
    if (mapPress?.timer) clearTimeout(mapPress.timer);
    mapPress = undefined;
    if (mapNote?.held) {
      mapNote = undefined;
      preview(undefined);
    }
  }
  function mapUp(e: PointerEvent) {
    const press = mapPress;
    endMapPress();
    if (!press || touchLike(e) || e.type === "pointercancel") return;
    const { pitch } = press;
    preview(pitch);
    setTimeout(() => sounding === pitch && preview(undefined), 400);
  }

  // 두 손가락 집기(아이패드 등): 시간 축·음 축을 손가락 벌린 방향대로 확대·축소하고, 가운데를 따라 옮긴다
  const pinch = new Pinch();
  let pinchStart: { pxPerWhole: number; pxPerKey: number; start: number; edgePitch: number } | undefined;
  /**
   * 펜 모드(실험실 펜 입력)에서 손가락 하나로 화면을 옮기는 중: 그 손가락과 누른 자리.
   * 두 손가락 집기와 같은 셈(applyPinch)에 손가락 사이를 0으로 넣어 옮기기만 한다
   */
  let fingerPan: { id: number; at0: [number, number] } | undefined;
  /** 손바닥으로 보고 버린 터치 (떼기까지 움직임도 받지 않는다) */
  const dropped = new Set<number>();

  function canvasPoint(e: PointerEvent): [number, number] {
    const rect = canvas.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }

  /** 하던 한 손가락 동작을 끝낸다 (음을 넣거나 옮기던 것은 반영하지 않는다) */
  function cancelGesture() {
    endEventPress();
    lane.cancel();
    barDrag = undefined;
    waveDrag = undefined;
    cutTap = undefined;
    erasing = false;
    drag = undefined;
    marking = undefined;
    endMapPress();
    boxing = undefined;
    onKeys = false;
    preview(undefined);
  }

  function applyPinch(f: PinchFrame) {
    const s = pinchStart;
    if (!s) return;
    const horizontal = orientation === "horizontal";
    const [ti, pi] = horizontal ? [0, 1] : [1, 0];
    // 시간 축: 화면 시작에서 그 점까지 거리(px)
    const along = (pt: readonly [number, number]) => (horizontal ? pt[0] - KEYBOARD : height - KEYBOARD - pt[1]);
    const midTime = s.start + along(f.mid0) / s.pxPerWhole;
    pxPerWhole = clampTimeZoom(s.pxPerWhole * pinchRatio(f.gap0[ti]!, f.gap[ti]!));
    start = Math.max(0, midTime - along(f.mid) / pxPerWhole);
    const k = clampKeyZoom(s.pxPerKey * pinchRatio(f.gap0[pi]!, f.gap[pi]!));
    const next = horizontal
      ? s.edgePitch - f.mid0[1] / s.pxPerKey + f.mid[1] / k
      : s.edgePitch + f.mid0[0] / s.pxPerKey - f.mid[0] / k;
    pxPerKey = k;
    edgePitch = clampEdge(next);
  }

  /** 지우개로 문지르는 중 */
  let erasing = false;

  /** 지우개: 고른 트랙에서 그 자리의 음을 지운다 */
  function eraseAt(e: PointerEvent) {
    const at = pointer(e);
    if (!active || activeLocked || at.time === undefined) return;
    const own = hitNear(active.notes, at.time, at.pitch, e);
    if (!own) return;
    onnotes(active.id, removeNotes(active.notes, new Set([own.id]), songJoins(song)), "음 지우기");
    if (selected.has(own.id)) selected = new Set([...selected].filter((id) => id !== own.id));
  }

  function onpointerdown(e: PointerEvent) {
    pressing = true;
    showKitTip(e);
    landing = undefined;
    // 펜·터치: 길게 누르거나 끌 때 브라우저가 글자 고르기·복사를 하지 않게
    if (e.pointerType !== "mouse") e.preventDefault();
    // 영상 속도 직접 재기 중이면 누른 자리는 음을 찍지 않고 재기에 쓴다
    // 재는 중이면 어느 단계든 보통 편집(음 넣기·고르기)으로 가지 않는다
    if (speedStep !== 0) {
      lastPickPress = e.timeStamp;
      speedPickDown(e);
      return;
    }
    // 실험실 펜 입력: 펜이 닿아 있거나 막 뗀 때 닿은 터치는 손바닥으로 보고 버린다. 펜 모드면 손가락은 화면 옮기기만
    const role = touchRole(e);
    if (role === "drop") {
      dropped.add(e.pointerId);
      return;
    }
    // 손가락으로 화면을 옮기던 중 펜이 닿으면 옮기기를 끝내고 펜 동작을 한다
    // 옮기던 손가락은 뗄 때까지 버린다 (남은 움직임·떼기가 펜 끌기를 따라가거나 끝내지 않게, 집기에도 세지 않게)
    if (e.pointerType === "pen" && fingerPan) {
      dropped.add(fingerPan.id);
      pinch.forget(fingerPan.id);
      fingerPan = undefined;
      pinchStart = undefined;
    }
    if (pinch.down(e, canvasPoint(e))) {
      endRulerHold();
      cancelGesture();
      fingerPan = undefined;
      pinchStart = { pxPerWhole, pxPerKey, start, edgePitch };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (pinch.active) return;
    if (role === "pan" && !inRuler(e) && !inWave(e) && pointer(e).time !== undefined) {
      // 손가락 하나: 끌면 화면 옮기기, 톡 누르기는 아무 일 없음 (마디 번호 줄·파형 띠·건반 띠는 지금과 같다)
      fingerPan = { id: e.pointerId, at0: canvasPoint(e) };
      pinchStart = { pxPerWhole, pxPerKey, start, edgePitch };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    {
      // 음량 레인: 도구와 상관없이 늘 v 그리기 (지우개·가위도)
      const [lx, ly] = canvasXY(e);
      if (inLane(view, lx, ly)) {
        laneDown(e, lx, ly);
        return;
      }
    }
    {
      // 메모 줄 (마디 번호 줄 위): 메모 고치기·옮기기·넣기
      const [mx, my] = canvasXY(e);
      if (inMemoRow(view, mx, my)) {
        memoDown(e, mx, my);
        return;
      }
    }
    {
      // 화음 이름 줄: 보기만 한다 (오른쪽 클릭은 메뉴, 길게 누르면 화음 음)
      const [cx, cy] = canvasXY(e);
      if (inChordRow(view, cx, cy, rulerSize())) {
        chordDown(chordUnder(cx, cy), e);
        return;
      }
    }
    // 이벤트 라벨 오른쪽 클릭: 고치기 창 (지우기도 거기서)
    if (e.button === 2 && showEvents && inRuler(e)) {
      const label = labelUnder(e);
      const [x, y] = canvasXY(e);
      const row = eventRow(view, x, y);
      const at = pointer(e).time;
      if (label) openEvent(label, label.kind === "tempo" ? 0 : 1, toFloat(label.at));
      else if (row !== undefined && at !== undefined) openEvent(undefined, row, at);
      else if (at !== undefined) onbarmenu?.(at, e.clientX, e.clientY);
      return;
    }
    // 마디 번호 줄 오른쪽 클릭: 마디 메뉴
    if (e.button === 2 && onbarmenu && inRuler(e)) {
      const at = pointer(e).time;
      if (at !== undefined) onbarmenu(at, e.clientX, e.clientY);
      return;
    }
    // 오른쪽 클릭: 고른 트랙의 음을 지운다
    if (e.button === 2) {
      const at = pointer(e);
      const own = active && !activeLocked && at.time !== undefined ? hitNear(active.notes, at.time, at.pitch, e) : undefined;
      if (active && own) {
        onnotes(active.id, removeNotes(active.notes, new Set([own.id]), songJoins(song)), "음 지우기");
        if (selected.has(own.id)) selected = new Set([...selected].filter((id) => id !== own.id));
      }
      return;
    }
    if (e.button !== 0) return;
    const at = pointer(e);
    // Ctrl+Alt+끌기는 지우개에서도 여러 트랙 고르기 (지우지 않는다)
    if (eraser && at.time !== undefined && !inRuler(e) && !(e.altKey && (e.ctrlKey || e.metaKey))) {
      host.focus();
      erasing = true;
      eraseAt(e);
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (at.time !== undefined && onalignbar && inWave(e)) {
      const bar = barNear(e, at.time);
      if (bar !== undefined) {
        barDrag = { bar, grab: at.time, x0: e.clientX, y0: e.clientY, slop: touchLike(e) ? 8 : 3, live: false, to: bar };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // 조각 이름: 떼면 다듬기 창 (이름 밖의 띠는 지금처럼 끌기·누르기)
    const piece = at.time !== undefined ? cutPieceAt(e, at.time) : undefined;
    if (piece !== undefined) {
      cutTap = { id: piece, x0: e.clientX, y0: e.clientY, slop: touchLike(e) ? 8 : 3 };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (at.time !== undefined && wave && onwaveoffset && inWave(e)) {
      waveDrag = { grab: at.time, x0: e.clientX, y0: e.clientY, slop: touchLike(e) ? 8 : 3, live: false, offset: wave.offset };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    const [ex, ey] = canvasXY(e);
    const row = showEvents && at.time !== undefined ? eventRow(view, ex, ey) : undefined;
    // 이벤트 줄 밖을 누르면 고른 라벨을 놓는다
    if (row === undefined && pickedEvent) onpickevent?.(undefined);
    if (at.time !== undefined && row !== undefined) {
      // 이벤트 줄: 떼면 커서, 라벨을 끌면 옮기기, 길게 누르면 고치기 창
      const label = labelUnder(e);
      const time = at.time;
      const press: EventPress = { row, at: time, x0: e.clientX, y0: e.clientY, slop: touchLike(e) ? 8 : 3, live: false, to: time, ...(label ? { label } : {}) };
      if (touchLike(e))
        press.timer = setTimeout(() => {
          if (eventPress !== press || press.live) return;
          eventPress = undefined;
          openEvent(label, row, time);
        }, LONG_PRESS_MS);
      eventPress = press;
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (at.time !== undefined && inRuler(e) && loopDraw) {
      // 반복 구간 긋기 단추를 켰으면 마디 번호 줄을 끌어 반복 구간 (Shift+끌기와 같다)
      const t = toFloat(snapNearest(at.time, division));
      marking = [t, t];
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (at.time !== undefined && inRuler(e)) {
      // 마디 번호 줄: 그 자리로 커서, 재생 중이면 거기서부터. 터치·펜으로 길게 누르면 마디 메뉴
      onseek?.(toFloat(snapNearest(at.time, division)));
      endRulerHold();
      if (onbarmenu && touchLike(e)) {
        const time = at.time;
        const x = e.clientX;
        const y = e.clientY;
        rulerHold = { x, y, timer: setTimeout(() => ((rulerHold = undefined), onbarmenu?.(time, x, y)), LONG_PRESS_MS) };
      }
      return;
    }
    if (at.time === undefined) {
      // 건반 띠: 누르는 동안 그 음을 들려준다 (그린 건반 모양대로 판정)
      onKeys = true;
      const key = stripKey(e);
      preview(key);
      canvas.setPointerCapture(e.pointerId);
      if (key !== undefined) onkey?.(key);
      return;
    }
    host.focus();
    if (repitchTarget) {
      // 높이만 다시 넣기: 음을 누르면 그 음이 바꿀 음. 빈 곳을 눌러도 새 음을 넣지 않는다
      const own = active && hitNear(active.notes, at.time, at.pitch, e);
      if (own && active) onrepitchaim?.(active.id, own);
      else pickOtherAt(at.time, at.pitch);
      return;
    }
    if (tool === "split" && active && !activeLocked && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      // 가위: 누른 음을 가까운 격자에서 자른다. 음 밖을 누르면 아무것도 안 한다
      const own = hitNear(active.notes, at.time, at.pitch, e);
      if (own) splitNoteAt(own.id, snapNearest(at.time, division));
      return;
    }
    if (tool === "reverb" && active && !activeLocked && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      // 울림 찍기: 누른 음을 누른 자리(격자)부터 작아지는 조각으로 쪼갠다. 음 밖을 누르면 아무것도 안 한다
      const own = hitNear(active.notes, at.time, at.pitch, e);
      if (own) onreverb?.(active.id, own.id, snapNearest(at.time, division));
      return;
    }
    if (e.altKey && active && (tool === "select" || e.ctrlKey || e.metaKey) && !hitNear(active.notes, at.time, at.pitch, e)) {
      // 여러 트랙 고르기: 고르기 도구에서 Alt+끌기(다른 도구는 Ctrl+Alt+끌기). 높이와 상관없이 끈 시간 안의 모든 트랙 음
      boxing = { t0: at.time, p0: 0, t1: at.time, p1: 127, all: true };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && active) {
      // Ctrl+클릭: 음을 고르기에 넣거나 뺀다. 빈 곳에서 Ctrl+끌기: 상자 안의 음을 고른다
      const own = hitNear(active.notes, at.time, at.pitch, e);
      if (own) {
        const next = new Set(selectedNotes.map((n) => n.id));
        if (next.has(own.id)) next.delete(own.id);
        else next.add(own.id);
        selected = next;
        return;
      }
      boxing = { t0: at.time, p0: at.pitch, t1: at.time, p1: at.pitch };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (e.shiftKey) {
      const t = toFloat(snapNearest(at.time, division));
      marking = [t, t];
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (active && ((tool === "select" && !selectMove) || activeLocked)) {
      // 잠긴 고르기 도구·잠근 트랙은 음을 옮기거나 늘이지 않는다: 음을 누르면 그 음만 고르고, 끌면 상자로 고른다
      const own = hitNear(active.notes, at.time, at.pitch, e);
      if (own) {
        selectOnly(own.id);
        onpicknote?.(active.id, own, false);
        preview(own.pitch);
        boxing = { t0: at.time, p0: at.pitch, t1: at.time, p1: at.pitch, from: { id: own.id, x0: e.clientX, y0: e.clientY } };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (active && !activeLocked) {
      const own = hitNear(active.notes, at.time, at.pitch, e);
      if (own && e.altKey) {
        // Alt+클릭: 다음 음과 &로 잇거나 푼다
        selectOnly(own.id);
        tieSelected();
        return;
      }
      if (own) {
        // 고른 음 가운데 하나를 잡으면 고른 음을 모두 함께 옮긴다
        const group = selected.has(own.id) ? selectedNotes.filter((n) => n.id !== own.id) : [];
        if (!selected.has(own.id)) selectOnly(own.id);
        onpicknote?.(active.id, own, false);
        preview(own.pitch);
        const grab: Grab = { t0: at.time, p0: at.pitch, x0: e.clientX, y0: e.clientY, slop: touchLike(e) ? 8 : 3, live: false };
        // 고르기 도구(자물쇠 풀림)는 옮기기만 한다
        // 여러 트랙을 함께 고른 음 가운데 하나를 잡으면 다른 트랙의 고른 음도 함께 옮긴다
        const others = wideOn && selected.has(own.id) ? wideNotes() : [];
        // 실험실: 고른 음이 둘 이상이고 그 가운데 하나의 끝을 잡으면 고른 음 모두(여러 트랙 고르기면 다른 트랙 음도)의 끝을 같이 끈다
        const together = groupResize && selected.has(own.id) && selected.size + (wideOn ? wide.size : 0) >= 2;
        const groupOf = together ? { ids: wideOn ? wideIds() : new Set(selected), own: [], others: [], delta: rat(0), floor: rat(0) } : undefined;
        drag = tool !== "select" && onResizeEdge(own, at.time, e) ? { mode: "resize", note: own, original: own, ...(groupOf ? { group: groupOf } : {}), ...grab } : { mode: "move", note: own, original: own, group, moved: group, others, movedOthers: others, ...grab };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (active && !activeLocked && wideOn && !(tool === "select" && !selectMove)) {
      // 여러 트랙을 함께 고른 음 가운데 다른 트랙의 음을 잡아도 고른 음을 모두 함께 옮긴다.
      // 끌지 않고 누르기만 하면 전처럼 그 트랙·그 음을 고른다 (onpointerup)
      for (const t of song.tracks) {
        if (t.id === active.id) continue;
        const held = hit(t.notes, at.time, at.pitch);
        if (!held || !wide.has(held.id)) continue;
        const others = wideNotes().filter((n) => n.id !== held.id);
        drag = { mode: "move", note: held, original: held, group: selectedNotes, moved: selectedNotes, others, movedOthers: others, anchorOther: t.id, t0: at.time, p0: at.pitch, x0: e.clientX, y0: e.clientY, slop: touchLike(e) ? 8 : 3, live: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (pickOtherAt(at.time, at.pitch)) return;
    if (!active) return;
    if (tool === "select" || activeLocked) {
      // 고르기 도구: 빈 곳을 끌면 상자로 고르고, 그냥 누르면 고르기를 푼다 (음은 넣지 않는다)
      if (tool === "select") mapDown(e, at.pitch);
      boxing = { t0: at.time, p0: at.pitch, t1: at.time, p1: at.pitch };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    const noteStart = snapDown(at.time, division);
    const note: Note = {
      id: freshIds("r")(),
      start: noteStart,
      dur: noteDur ?? rat(1, division),
      pitch: placedPitch(at.pitch, noteStart),
      vol: volume ?? noteBefore(active.notes, noteStart)?.vol ?? DEFAULT_VOLUME,
      tie: "none",
    };
    selectOnly(note.id);
    preview(note.pitch);
    // 누르기만 하면 새 음 길이. 시간 쪽으로 끌면 끈 만큼 길이가, 음 쪽으로 끌면 높이가 바뀐다
    drag = { mode: "create", note, axes: NO_AXES, farAlong: 0, farAcross: 0, touch: touchLike(e), t0: at.time, p0: at.pitch, x0: e.clientX, y0: e.clientY, slop: touchLike(e) ? 8 : 3, live: false };
    canvas.setPointerCapture(e.pointerId);
  }

  function onpointermove(e: PointerEvent) {
    if (kit || kitTip) showKitTip(e);
    mapMove(e);
    if (rulerHold && movedTooFar({ clientX: rulerHold.x, clientY: rulerHold.y }, e)) endRulerHold();
    if (e.buttons === 0 && e.pointerType === "mouse") {
      const text = memoRow ? memoUnder(e)?.text : undefined;
      if (text !== memoHover) memoHover = text;
      if (chords) {
        const [cx, cy] = canvasXY(e);
        chordHover(inChordRow(view, cx, cy, rulerSize()) ? chordUnder(cx, cy) : undefined, e);
      }
    }
    if (dropped.has(e.pointerId)) return;
    const frame = pinch.move(e, canvasPoint(e));
    if (frame) {
      applyPinch(frame);
      return;
    }
    if (pinch.active) return;
    if (fingerPan) {
      if (e.pointerId === fingerPan.id) applyPinch({ mid0: fingerPan.at0, mid: canvasPoint(e), gap0: [0, 0], gap: [0, 0] });
      // 옮기는 손가락이 아닌 포인터는 아래 편집 끌기를 따라가지 않는다
      if (e.pointerType === "touch") return;
    }
    if (lane.drag) {
      laneMove(e);
      return;
    }
    if (cutTap) {
      // 이름을 누른 채 움직이면 그만둔다 (떼도 창을 열지 않는다)
      if (Math.hypot(e.clientX - cutTap.x0, e.clientY - cutTap.y0) >= cutTap.slop) cutTap = undefined;
      return;
    }
    if (waveDrag && wave) {
      const w = waveDrag;
      if (!w.live && Math.hypot(e.clientX - w.x0, e.clientY - w.y0) < w.slop) return;
      const at = pointer(e);
      if (at.time === undefined) return;
      // 누른 자리의 원곡 소리가 지금 손가락 자리에 오게: 곡 s초에 원곡 s + offset초가 들린다
      const secs = wholeToSecondsFn(song.tempo);
      waveDrag = { ...w, live: true, offset: wave.offset + secs(w.grab) - secs(Math.max(0, at.time)) };
      return;
    }
    if (barDrag) {
      const b = barDrag;
      if (!b.live && Math.hypot(e.clientX - b.x0, e.clientY - b.y0) < b.slop) return;
      const at = pointer(e);
      if (at.time !== undefined) barDrag = { ...b, live: true, to: Math.max(0, b.bar + at.time - b.grab) };
      return;
    }
    if (memoPress) {
      memoMove(e);
      return;
    }
    if (eventPress) {
      const p = eventPress;
      if (!p.live && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < p.slop) return;
      if (p.timer) clearTimeout(p.timer);
      const at = pointer(e);
      // 라벨이 없거나 못 옮기는 라벨이면 끌기는 아무것도 안 한다 (떼도 커서를 옮기지 않는다)
      // 잡은 자리와 라벨 시작의 차이를 지켜 옮긴다
      const to = p.label && movable(p.label) && at.time !== undefined ? toFloat(snapNearest(Math.max(0, toFloat(p.label.at) + at.time - p.at), division)) : p.to;
      const { timer: _timer, ...rest } = p;
      eventPress = { ...rest, live: true, to };
      return;
    }
    if (erasing) {
      // 누르지 않고 지나가는 펜·마우스로는 지우지 않는다
      if (e.buttons === 0) erasing = false;
      else eraseAt(e);
      return;
    }
    if (onKeys) {
      preview(stripKey(e));
      return;
    }
    if (!marking && !boxing && !drag) {
      hover(e);
      return;
    }
    followPointer(e);
    autoScroll(e);
  }

  /** 반복 구간 긋기·상자 고르기·음 끌기를 손 위치에 맞춘다 (가장자리 자동 넘김이 화면을 넘긴 뒤에도 부른다) */
  function followPointer(e: PointerEvent) {
    if (marking) {
      const at = pointer(e);
      if (at.time !== undefined) marking = [marking[0], toFloat(snapNearest(at.time, division))];
      return;
    }
    if (boxing) {
      const from = boxing.from;
      if (from && Math.hypot(e.clientX - from.x0, e.clientY - from.y0) < 8) return;
      const at = pointer(e);
      // 문턱을 넘겼으니 누르기 표시(from)는 떼어 상자 고르기로 (from이 남으면 놓을 때 상자를 무시한다)
      boxing = { t0: boxing.t0, p0: boxing.p0, t1: at.time ?? boxing.t1, p1: boxing.all ? boxing.p1 : at.pitch, ...(boxing.all ? { all: true } : {}) };
      return;
    }
    if (!drag) return;
    const at = pointer(e);
    const time = at.time ?? (orientation === "horizontal" ? start : visibleTime(view)[1]);
    // 끄는 중에 Alt를 누르고 있으면 격자를 끄고 게임 최단 길이 칸으로 (Alt+클릭은 &잇기라, 잡은 뒤에 누른다)
    const grid = e.altKey ? freeDivision(division, lengthMax) : division;
    const minimum = rat(1, grid);
    if (!drag.live) {
      // 누르기만 하거나 손이 조금 떨린 것은 끌기가 아니다
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < drag.slop) return;
      drag = { ...drag, live: true };
    }
    // 움직인 만큼을 격자 칸 단위로 (원래 자리가 격자 밖이면 그 어긋남을 그대로 둔다)
    const step = drag.mode === "create" ? rat(0) : rat(Math.round((time - drag.t0) * grid), grid);
    if (drag.mode === "move") {
      const o = drag.original;
      let dt = step;
      let dp = at.pitch - drag.p0;
      // 함께 옮기는 음이 0보다 앞이나 건반 밖으로 나가지 않게 막는다
      const all = [o, ...drag.group, ...drag.others];
      const first = all.reduce((m, n) => (cmp(n.start, m) < 0 ? n.start : m), o.start);
      if (cmp(add(first, dt), rat(0)) < 0) dt = sub(rat(0), first);
      // 가락과 함께 고른 드럼은 부위가 바뀌지 않게 시간만 옮긴다
      const held = keptPitches(song, all);
      const pitched = all.filter((n) => !held.has(n.id));
      const pitches = pitched.map((n) => n.pitch);
      dp = Math.min(127 - Math.max(...pitches), Math.max(-Math.min(...pitches), dp));
      let shift = (n: Note): Note => ({ ...n, start: add(n.start, dt), pitch: held.has(n.id) ? n.pitch : n.pitch + dp });
      // 조표 맞춤: 잡은 음은 조표대로 맞춘 줄로, 함께 옮기는 음은 같은 음계 칸 수만큼 (임시표는 같은 반음 수만큼).
      // 칸 수는 잡은 음 자리의 조로 한 번만 세고, 음마다 제 자리의 조에서 그 칸 수만큼 옮긴다 (조바꿈을 걸친 선택도 같은 칸 수).
      // 높이를 안 바꾸고 옆으로만 옮길 때는 높이를 그대로 둔다. 건반 밖으로 나가는 음이 있으면 높이는 그대로
      if (keyLock && dp !== 0) {
        const keyless = keylessNotes(song);
        const at = (n: Note) => ({ pitch: n.pitch, at: add(n.start, dt), keyless: keyless.has(n.id) });
        const keyed = dragInKey(pitched.map(at), at(o), dp, song.keys);
        const byId = new Map(pitched.map((n, i) => [n.id, keyed?.[i]]));
        shift = keyed
          ? (n) => ({ ...n, start: add(n.start, dt), pitch: byId.get(n.id) ?? n.pitch })
          : (n) => ({ ...n, start: add(n.start, dt) });
      }
      // 옮기는 높이를 들려준다
      preview(shift(o).pitch);
      drag = { ...drag, note: shift(o), moved: drag.group.map(shift), movedOthers: drag.others.map(shift) };
    } else if (drag.mode === "resize" && drag.group) {
      // 같이 끌기: 잡은 음의 끝을 격자에 맞춘 차이(step)를 모든 음에 같게 더하고, 음마다 바닥·다음 음에서 따로 멈춘다 (손을 되돌리면 같이 돌아온다)
      const done = planGroupResize(song, drag.group.ids, step, minimum, { locked });
      const ownId = active?.id;
      const own = done.changes.find((c) => c.trackId === ownId);
      const changedOwn = own ? done.notes.filter((n) => own.notes.includes(n)) : [];
      drag = { ...drag, group: { ids: drag.group.ids, own: changedOwn, others: done.notes.filter((n) => !changedOwn.includes(n)), delta: step, floor: minimum } };
    } else if (drag.mode === "resize") {
      // 격자 한 칸보다 짧던 음은 그 길이까지는 줄일 수 있다
      const floor = cmp(drag.original.dur, minimum) < 0 ? drag.original.dur : minimum;
      const dur = add(drag.original.dur, step);
      drag = { ...drag, note: { ...drag.note, dur: cmp(dur, floor) < 0 ? floor : dur } };
    } else {
      const [dx, dy] = [e.clientX - drag.x0, e.clientY - drag.y0];
      const [along, across] = orientation === "horizontal" ? [dx, dy] : [dy, dx];
      const farAlong = Math.max(drag.farAlong, Math.abs(along));
      const farAcross = Math.max(drag.farAcross, Math.abs(across));
      const axes = drawAxes(drag.axes, { along, across, farAlong, farAcross }, { cell: pxPerWhole / grid, row: pxPerKey, slop: drag.slop, touch: drag.touch });
      let note = drag.note;
      if (axes.length) {
        const dur = sub(snapNearest(time, grid), note.start);
        note = { ...note, dur: cmp(dur, minimum) < 0 ? minimum : dur };
      }
      if (axes.pitch) {
        // 누를 때와 같은 규칙: 손이 있는 줄, 조표 맞춤이면 그 자리 조표대로. 바뀐 높이를 들려준다
        note = { ...note, pitch: placedPitch(at.pitch, note.start) };
        preview(note.pitch);
      }
      drag = { ...drag, note, axes, farAlong, farAcross };
    }
  }

  /** 가장자리 자동 넘김: 마지막 손 위치와 기다리는 화면 틀 */
  let edgeEvent: PointerEvent | undefined;
  let edgeFrame = 0;
  /** 손이 시간 축 끝 띠에 얼마나 들어갔는지 (−1~1, 0이면 안 넘김) */
  function edgeFactor(e: PointerEvent): number {
    const [x, y] = canvasXY(e);
    const along = orientation === "horizontal" ? x - KEYBOARD : height - KEYBOARD - y;
    return edgeScroll(along, axes(view).time);
  }
  /** 끄는 손이 화면 끝에 닿으면 손을 멈춰 두어도 화면을 계속 넘긴다 (누르기만 한 것은 넘기지 않는다) */
  function autoScroll(e: PointerEvent) {
    edgeEvent = e;
    if (edgeFrame || (drag && !drag.live) || edgeFactor(e) === 0) return;
    // 새 음의 높이만 찾는 중이면 시간 축을 넘기지 않는다
    if (drag?.mode === "create" && !drag.axes.length) return;
    edgeFrame = requestAnimationFrame(edgeStep);
  }
  function edgeStep() {
    edgeFrame = 0;
    const e = edgeEvent;
    // 손을 뗐거나 끌기를 그만두었으면 멈춘다
    if (!e || !(marking || boxing || drag)) return;
    const f = edgeFactor(e);
    const next = Math.max(0, start + (f * EDGE_SPEED) / pxPerWhole);
    if (f === 0 || next === start) return;
    start = next;
    // 같은 손 위치라도 화면이 넘어갔으니 끌던 것을 다시 맞춘다
    followPointer(e);
    autoScroll(e);
  }

  // ── 놓을 자리 미리 보기 (실험실 staffClick, 오선보와 타브와 같은 뜻): 펜 도구로 누르면 들어갈 음을 흐리게 ──
  let landing = $state.raw<{ start: Rat; pitch: number } | undefined>(undefined);
  /** 그 자리를 펜 도구로 눌렀을 때 새로 들어갈 자리. 음을 잡거나 다른 트랙을 고르게 되는 자리면 undefined */
  function landingAt(e: PointerEvent): { start: Rat; pitch: number } | undefined {
    if (!labs.on || playhead !== undefined || tool !== "pen" || eraser || repitchTarget || !active || activeLocked || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return undefined;
    const [x, y] = canvasXY(e);
    const at = pointer(e);
    if (at.time === undefined || inRuler(e) || inWave(e) || (showEvents && eventRow(view, x, y) !== undefined) || (memoRow && memoUnder(e))) return undefined;
    if (hitNear(active.notes, at.time, at.pitch, e) || otherAt(at.time, at.pitch)) return undefined;
    const start = snapDown(at.time, division);
    return { start, pitch: placedPitch(at.pitch, start) };
  }
  /** 새 음의 높이 (조표 맞춤 입력이면 조 안으로. 드럼처럼 조표를 따르지 않는 트랙은 누른 줄 그대로) */
  const placedPitch = (pitch: number, at: Rat) => (keyLock && active ? snapToKey(pitch, inputKeyAt(song, active, at)) : pitch);
  function hoverLanding(e: PointerEvent) {
    const to = landingAt(e);
    if (to?.pitch !== landing?.pitch || !to !== !landing || (to && landing && cmp(to.start, landing.start) !== 0)) landing = to;
  }
  $effect(() => {
    void activeTrackId;
    if (playhead !== undefined || tool !== "pen" || activeLocked || repitchTarget) landing = undefined;
  });
  /** 녹음 중 친 음에 놓일 음을 더한 것 */
  const ghosts = $derived<readonly (GhostNote | LandingNote)[]>(landing && !drag ? [...ghost, { ...landing, dur: noteDur ?? rat(1, division), kind: "landing", color: active ? (colors?.get(active.id) ?? active.color) : undefined }] : ghost);

  /** 마우스를 음 위에 올리면 옮기기·길이 바꾸기 자리를 커서 모양으로 알려 준다 */
  function hover(e: PointerEvent) {
    // 펜을 띄운 채(실험실 펜 입력)면 음량 레인 미리 보기만 마우스처럼 띄운다. 펜에는 커서 모양이 없다
    const pen = penHover(e);
    if (!pen && (e.pointerType !== "mouse" || e.buttons !== 0)) return;
    const [hx, hy] = canvasXY(e);
    if (inLane(view, hx, hy)) {
      landing = undefined;
      laneHoverAt(e, hx, hy);
      return;
    }
    if (lane.hover) lane.hover = undefined;
    hoverLanding(e);
    if (pen) return;
    let shape = "";
    const at = pointer(e);
    const empty = soundMap && tool === "select" && at.time !== undefined && !inRuler(e) && !inWave(e) && !(active && hitNear(active.notes, at.time, at.pitch, e));
    mapNote = empty ? { x: hx, y: hy, pitch: at.pitch, held: false } : undefined;
    if (active && !eraser && at.time !== undefined && !inRuler(e)) {
      const own = hitNear(active.notes, at.time, at.pitch, e);
      if (activeLocked) shape = own ? "pointer" : "crosshair";
      else if (tool === "select") shape = own ? (selectMove ? "move" : "pointer") : "crosshair";
      else if (tool === "split" || tool === "reverb") shape = own ? (orientation === "horizontal" ? "col-resize" : "row-resize") : "";
      else if (own) shape = onResizeEdge(own, at.time, e) ? (orientation === "horizontal" ? "ew-resize" : "ns-resize") : "move";
    }
    else if (at.time !== undefined && inWave(e)) {
      // 파형 띠: 마디선 가까이는 마디선 끌기, 나머지는 파형 끌기
      const bar = onalignbar ? barNear(e, at.time) : undefined;
      shape = bar !== undefined ? (orientation === "horizontal" ? "col-resize" : "row-resize") : cutPieceAt(e, at.time) !== undefined ? "pointer" : onwaveoffset ? "grab" : "";
    }
    if (canvas.style.cursor !== shape) canvas.style.cursor = shape;
  }

  function onpointerup(e: PointerEvent) {
    if (e.pointerType !== "mouse") kitTip = undefined;
    endRulerHold();
    if (dropped.delete(e.pointerId)) return;
    const pinching = pinch.active;
    pinch.up(e);
    if (fingerPan?.id === e.pointerId) {
      fingerPan = undefined;
      pinchStart = undefined;
      return;
    }
    if (pinching) return;
    if (lane.drag) {
      laneUp();
      return;
    }
    if (cutTap) {
      const id = cutTap.id;
      cutTap = undefined;
      if (e.type !== "pointercancel") oncutpiece?.(id);
      return;
    }
    if (waveDrag) {
      const w = waveDrag;
      waveDrag = undefined;
      if (!w.live) onseek?.(toFloat(snapNearest(w.grab, division)));
      else onwaveoffset?.(w.offset);
      return;
    }
    if (barDrag) {
      const b = barDrag;
      barDrag = undefined;
      if (!b.live) onseek?.(b.bar);
      else if (Math.abs(b.to - b.bar) > 1e-6) onalignbar?.(rat(Math.round(b.bar * 3840), 3840), b.to);
      return;
    }
    if (memoPress) {
      memoUp(e);
      return;
    }
    if (eventPress) {
      const p = eventPress;
      endEventPress();
      if (!p.live) {
        onseek?.(toFloat(snapNearest(p.at, division)));
        onpickevent?.(p.label ? { kind: p.label.kind, at: p.label.at, ...(p.label.id ? { id: p.label.id } : {}) } : undefined);
      } else if (p.label && movable(p.label)) {
        const to = snapNearest(p.to, division);
        if (cmp(to, p.label.at) !== 0) oneventmove?.(p.label, to);
      }
      return;
    }
    erasing = false;
    preview(undefined);
    if (onKeys) {
      onKeys = false;
      return;
    }
    if (marking) {
      const [a, b] = marking;
      marking = undefined;
      if (a === b) {
        // 같은 자리에서 떼면 커서. 커서 위를 다시 누르면 지운다
        oncursor?.(cursor === a ? undefined : a);
        onloop?.(undefined);
      } else {
        const range: [number, number] = a < b ? [a, b] : [b, a];
        onloop?.(range);
        oncursor?.(range[0]);
      }
      return;
    }
    if (boxing) {
      const b = boxing;
      boxing = undefined;
      mapUp(e);
      // 음을 누르기만 했으면 그 음 고르기 그대로
      if (!active || b.from) return;
      const [t0, t1] = b.t0 < b.t1 ? [b.t0, b.t1] : [b.t1, b.t0];
      // 여러 트랙 고르기(Alt+끌기로 시작했거나 Alt를 누른 채 놓음): 높이와 상관없이 그 시간 안에서 시작하는 모든 트랙 음
      if (b.all || e.altKey) {
        selectRange(t0, t1);
        return;
      }
      const [p0, p1] = b.p0 < b.p1 ? [b.p0, b.p1] : [b.p1, b.p0];
      selected = new Set(
        active.notes
          .filter((n) => n.pitch >= p0 && n.pitch <= p1 && toFloat(n.start) < t1 && toFloat(n.start) + toFloat(n.dur) > t0)
          .map((n) => n.id),
      );
      return;
    }
    const d = drag;
    drag = undefined;
    if (!d || !active) return;
    if (d.mode === "move" && (d.others.length > 0 || d.anchorOther !== undefined)) {
      // 여러 트랙 끌기: 고른 음을 트랙마다 제 트랙에서 옮긴다 (실행 취소 한 칸). 잠근 트랙이 끼면 통째로 하지 않는다
      if (cmp(d.original.start, d.note.start) === 0 && d.original.pitch === d.note.pitch) {
        // 다른 트랙의 음을 끌지 않고 누르기만 했으면 전처럼 그 트랙·그 음을 고른다
        if (d.anchorOther !== undefined && !d.live) pickOtherAt(d.t0, d.p0);
        return;
      }
      const done = moveInTracks(song.tracks, new Map([d.note, ...d.moved, ...d.movedOthers].map((n) => [n.id, n])), songJoins(song));
      if (onnotesmany?.(done.changes, "음 옮기기")) noteTrim(true, done.loss);
      return;
    }
    if (d.mode === "resize" && d.group) {
      // 같이 끌기: 놓은 자리를 다시 셈해 여러 트랙을 한 번에 넣는다 (실행 취소 한 칸). 잠근 트랙 음은 빼고 알린다
      if (d.group.own.length + d.group.others.length === 0) return;
      const done = planGroupResize(song, d.group.ids, d.group.delta, d.group.floor, { locked });
      if (done.changes.length === 0) return;
      if (done.locked > 0) ongrouplocked?.(done.locked);
      if (onnotesmany) onnotesmany(done.changes, "음 길이 바꾸기");
      else if (done.changes.length === 1) onnotes(done.changes[0]!.trackId, [...done.changes[0]!.notes], "음 길이 바꾸기");
      return;
    }
    if (d.mode === "move" && d.group.length > 0) {
      if (cmp(d.original.start, d.note.start) === 0 && d.original.pitch === d.note.pitch) return;
      const changes = new Map<string, Note | null>([d.note, ...d.moved].map((n) => [n.id, n]));
      const loss = placeLoss(active.notes, changes);
      noteTrim(onnotes(active.id, replaceNotes(active.notes, changes, undefined, songJoins(song)), "음 옮기기"), loss);
      return;
    }
    if (d.mode !== "create") {
      const o = d.original;
      if (cmp(o.start, d.note.start) === 0 && cmp(o.dur, d.note.dur) === 0 && o.pitch === d.note.pitch) return;
    }
    const label = d.mode === "create" ? "음 넣기" : d.mode === "move" ? "음 옮기기" : "음 길이";
    const loss = placeLoss(active.notes, new Map([[d.note.id, d.note]]));
    noteTrim(onnotes(active.id, placeNote(active.notes, d.note, undefined, songJoins(song)), label), loss);
  }

  /**
   * 고른 음 바꾸기 (단축키 명령이 부른다). change가 null을 돌려주면 지운다.
   * 고른 음이 없으면 false.
   */
  /** 보이는 시작 시간만 옮긴다 (곡 전체 미니맵). 자리와 고른 음은 그대로 */
  export function showTime(time: number) {
    start = Math.max(0, time);
  }
  /** 곡 위치(와 높이)가 보이게 롤을 옮기고 그 음을 고른다 (곡 검사에서 누를 때) */
  export function reveal(time: number, pitch?: number, noteId?: string) {
    const [from, to] = visibleTime(view);
    if (time < from || time > to - (to - from) * 0.1) start = Math.max(0, time - (to - from) * 0.15);
    if (pitch !== undefined) {
      const [low, high] = clearPitch(view);
      if (pitch < low + 2 || pitch > high - 2) edgePitch = centerPitch(view, pitch);
    }
    if (noteId) selectOnly(noteId);
  }

  /** 고른 음 모두 바꾸기 (단축키·메뉴 명령이 부른다). change가 null을 돌려주면 지운다. 고른 음이 없으면 false */
  export function editSelected(change: (n: Note) => Note | null, label: string): boolean {
    if (!active || (selectedNotes.length === 0 && !wideOn)) return false;
    // 여러 트랙을 함께 골랐으면 함께 고른 모든 트랙 음에 (옥타브·볼륨·이조·지우기가 화면에 고른 음 그대로. 실행 취소 한 칸)
    if (wideOn && onnotesmany) return editWide((notes, picked) => editPickedNotes(notes, picked, change, songJoins(song)), label);
    // 셈은 오선보와 같은 함수 (selectionEdit.ts)
    const done = editPickedNotes(active.notes, selectedNotes, change, songJoins(song));
    if (done === undefined) return false;
    if (done === "same") return true;
    // 정보 칸에서 길이를 늘리는 것처럼 고르지 않은 뒤 음을 먹을 수 있으므로 알린다
    noteTrim(onnotes(active.id, done.notes, label), done.loss);
    if (done.removed.length > 0) selected = new Set([...selected].filter((id) => !done.removed.includes(id)));
    return true;
  }

  /**
   * 여러 트랙 고르기의 트랙마다 edit을 적용해 한 번에 넣는다 (실행 취소 한 칸). 하나도 못 바꾸면 false, 바뀐 것이 없으면 true.
   * 지운 음은 고르기에서 뺀다. 잠근 트랙이 끼면 앱(onnotesmany)이 알리고 바꾸지 않는다
   */
  function editWide(edit: (notes: readonly Note[], picked: readonly Note[]) => PickedEdit | "same" | undefined, label: string): boolean {
    if (!onnotesmany) return false;
    const ids = wideIds();
    const changes: { trackId: string; notes: Note[] }[] = [];
    const cut = new Map<string, Rat>();
    const removed = new Set<string>();
    const gone = new Set<string>();
    let any = false;
    for (const t of song.tracks) {
      const picked = t.notes.filter((n) => ids.has(n.id));
      if (picked.length === 0) continue;
      const done = edit(t.notes, picked);
      if (done === undefined) continue;
      any = true;
      if (done === "same") continue;
      changes.push({ trackId: t.id, notes: done.notes });
      for (const [id, d] of done.loss.cut) cut.set(id, d);
      for (const id of done.loss.removed) removed.add(id);
      for (const id of done.removed) gone.add(id);
    }
    if (!any) return false;
    if (changes.length === 0) return true;
    if (!onnotesmany(changes, label)) return true;
    noteTrim(true, { cut, removed });
    if (gone.size > 0) {
      selected = new Set([...selected].filter((id) => !gone.has(id)));
      wide = new Set([...wide].filter((id) => !gone.has(id)));
      wideFor = selected;
    }
    return true;
  }

  /** 여러 트랙 고르기에 든 모든 음 id (고른 트랙 음 + 다른 트랙 음) */
  function wideIds(): Set<string> {
    return new Set([...selected, ...wide]);
  }

  /**
   * 롤에 보이는 모든 트랙에서 [from, to) 안에 시작하는 음을 고른다 (화면 위치, 온음표 단위). 높이는 보지 않는다.
   * 고른 트랙 음은 보통 고르기로, 다른 트랙 음은 함께 고른 음으로 둔다. 고를 음이 없으면 false
   */
  export function selectRange(from: number, to: number): boolean {
    const ids = idsInRange(song.tracks, from, to);
    const own = new Set(active?.notes.map((n) => n.id) ?? []);
    const mine = new Set([...ids].filter((id) => own.has(id)));
    wide = new Set([...ids].filter((id) => !own.has(id)));
    selected = mine;
    wideFor = mine;
    return ids.size > 0;
  }

  /**
   * 여러 트랙의 음을 함께 고른다 (조건으로 음 고르기). 고른 트랙 음은 보통 고르기로, 다른 트랙 음은 함께 고른 음으로 둔다.
   * 곡에 없는 id는 버린다
   */
  export function selectIdsAcross(ids: readonly string[]): void {
    const own = new Set(active?.notes.map((n) => n.id) ?? []);
    const known = new Set(song.tracks.flatMap((t) => t.notes.map((n) => n.id)));
    const mine = new Set(ids.filter((id) => own.has(id)));
    wide = new Set(ids.filter((id) => !own.has(id) && known.has(id)));
    selected = mine;
    wideFor = mine;
  }

  /** Esc 한 겹(바이노트 단축키 v2): 고른 음(여러 트랙 고르기 포함)이 있으면 풀고 true */
  export function escapeSelection(): boolean {
    if (selected.size === 0 && !wideOn) return false;
    wide = new Set();
    selected = new Set();
    return true;
  }

  /** 함께 고른 다른 트랙의 음 (곡 트랙의 음 그대로). 여러 트랙 고르기가 아니면 빈 목록 */
  export function wideSelection(): readonly Note[] {
    if (!wideOn) return [];
    return song.tracks.flatMap((t) => t.notes.filter((n) => wide.has(n.id)));
  }

  /** 여러 트랙을 함께 고른 상태인지 */
  export function selectingTracks(): boolean {
    return wideOn;
  }

  /** 함께 고른 여러 트랙의 음을 모두 지운다 (실행 취소 한 칸). 여러 트랙 고르기가 아니면 false */
  export function deleteTracks(label: string): boolean {
    if (!wideOn || !onnotesmany) return false;
    const changes = removeFromTracks(song.tracks, wideIds(), songJoins(song));
    if (changes.length > 0 && onnotesmany(changes, label)) {
      wide = new Set();
      selected = new Set();
    }
    return true;
  }

  /** 고른 음을 앱 클립보드에 복사한다. 고른 음이 없으면 false */
  export function copySelection(): boolean {
    if (wideOn) {
      // 여러 트랙: 트랙 나눔과 트랙 id를 함께 담아, 붙일 때 제 트랙에 들어가게
      const many = clipTracks(song.tracks, wideIds());
      if (!many) return false;
      noteClipboard.clip = withGame(many, song, many.trackIds ?? []);
      return true;
    }
    const clip = clipNotes(selectedNotes);
    if (!clip) return false;
    noteClipboard.clip = active ? withGame(clip, song, [active.id]) : clip;
    return true;
  }

  /** 고른 음을 복사하고 지운다 */
  export function cutSelection(label: string): boolean {
    if (wideOn) return copySelection() && deleteTracks(label);
    return copySelection() && editSelected(() => null, label);
  }

  /**
   * 복사한 음을 고른 트랙의 at 위치(없으면 복사한 원래 자리)에 붙이고 붙인 음을 고른다.
   * at이 분수(Rat)면 그 자리 그대로, 소수(화면 커서)면 가까운 칸에 맞춘다.
   * 붙인 음 끝 위치를 분수로 돌려준다 (이어 붙일 때 반올림 없이 쓰게). 붙일 게 없으면 undefined
   */
  export function pasteAt(at: Rat | number | undefined, label: string): Rat | undefined {
    const clip = noteClipboard.take(song, (k) => (noteClipboard.clip?.trackIds ? song.tracks.find((tr) => tr.id === noteClipboard.clip?.trackIds?.[k]) : active));
    if (!clip) return undefined;
    const from = at === undefined ? clip.origin : typeof at === "number" ? snapNearest(at, 3840) : at;
    if (clip.trackIds) return placeTracks(clip, from, label);
    return placeClip(clip, from, "p", label);
  }

  /**
   * 여러 트랙에서 복사한 음을 층마다 복사해 온 제 트랙의 from에 놓고, 놓은 음을 여러 트랙 고르기로 고른다.
   * 복사해 온 트랙이 지금 없거나(지웠거나 레이어에 안 보임) 넣지 못하면 undefined
   */
  function placeTracks(clip: NoteClip, from: Rat, label: string): Rat | undefined {
    if (!onnotesmany) return undefined;
    const done = pasteTracks(song.tracks, clip, from, freshIds("p"), songJoins(song));
    if (!done) {
      onmissingtracks?.();
      return undefined;
    }
    if (!onnotesmany(done.changes, label)) return undefined;
    noteTrim(true, done.loss);
    const own = new Set(done.changes.find((c) => c.trackId === active?.id)?.notes.map((n) => n.id) ?? []);
    const mine = new Set([...done.pasted].filter((id) => own.has(id)));
    wide = new Set([...done.pasted].filter((id) => !own.has(id)));
    selected = mine;
    wideFor = mine;
    reveal(toFloat(from));
    return done.end;
  }

  /** 음 묶음을 고른 트랙의 from에 새 id로 놓고 놓은 음을 고른다. 놓은 끝 위치, 못 놓았으면 undefined */
  function placeClip(clip: NoteClip, from: Rat, kind: string, label: string): Rat | undefined {
    if (!active) return undefined;
    // 셈은 오선보와 같은 함수 (selectionEdit.ts)
    const done = placeClipNotes(active.notes, clip, from, freshIds(kind), songJoins(song));
    // 거절되면(잠근 트랙 등) 곡이 그대로이므로 고른 음도 그대로 둔다
    if (onnotes(active.id, done.notes, label) === false) return undefined;
    noteTrim(true, done.loss);
    selected = new Set(done.pasted.map((n) => n.id));
    reveal(toFloat(from));
    return done.end;
  }

  /**
   * 고른 음을 바로 뒤(고른 음의 첫 시작부터 마지막 끝까지 길이만큼 뒤)에 한 벌 더 놓고 새로 놓은 음을 고른다.
   * 한 번 더 누르면 그 뒤에 또 이어 놓인다. 앱 클립보드는 건드리지 않는다. 고른 음이 없으면 false
   */
  export function duplicateSelection(label: string): boolean {
    // 여러 트랙을 함께 골랐으면 트랙 나눔 그대로 모든 트랙에 한 벌 더 (붙여넣기와 같은 셈)
    if (wideOn) {
      const many = clipTracks(song.tracks, wideIds());
      if (!many) return false;
      placeTracks(many, add(many.origin, many.length), label);
      return true;
    }
    const clip = clipNotes(selectedNotes);
    if (!clip) return false;
    placeClip(clip, add(clip.origin, clip.length), "d", label);
    return true;
  }

  /** 고른 트랙에서 at 앞(시작이 at보다 앞) 또는 뒤(시작이 at이거나 그 뒤)의 음을 모두 고른다. 고를 음이 없어도 고르기는 바꾼다 */
  export function selectBeside(at: Rat, side: "before" | "after"): boolean {
    if (!active) return false;
    selected = new Set(notesBeside(active.notes, at, side));
    return true;
  }

  /**
   * 모두 고르기 (lib/selectScope.ts). track = 고른 트랙, score = 이 악보의 롤에 보이는 트랙, shown = 롤에 보이는 모든 트랙.
   * 여러 트랙이면 고른 트랙 음은 보통 고르기로, 다른 트랙 음은 함께 고른 음으로 둔다
   */
  export function selectAll(level: ScopeLevel = "track"): boolean {
    if (!active) return false;
    if (level === "track") {
      selected = new Set(active.notes.map((n) => n.id));
      return true;
    }
    selectIdsAcross([...scopeIds(song.tracks, active.id, level)]);
    return true;
  }

  /** 고른 음 id 모두 (여러 트랙 고르기면 다른 트랙 음도) */
  export function pickedIds(): ReadonlySet<string> {
    return wideOn ? wideIds() : selected;
  }

  /** 고른 트랙에서 이 id의 음들을 고른다 (슬라이드 적용 뒤 만든 사슬을 바로 다시 고칠 수 있게) */
  export function selectIds(ids: readonly string[]): void {
    if (!active) return;
    const own = new Set(active.notes.map((n) => n.id));
    selected = new Set(ids.filter((id) => own.has(id)));
  }

  /** 고른 트랙에서 고른 음들 (시작 순) */
  export function selection(): readonly Note[] {
    return selectedNotes;
  }

  /** 고른 음을 다음 음과 &로 잇거나 푼다 (단축키 명령·Alt+클릭). 하나도 못 바꾸면 false */
  export function tieSelected(): boolean {
    if (!active || (selectedNotes.length === 0 && !wideOn)) return false;
    if (wideOn && onnotesmany) {
      // 이름은 한 트랙과 같게: 가장 앞 고른 음이 이미 이어져 있으면 풀기
      const first = [...selectedNotes, ...wideNotes()].sort((a, b) => cmp(a.start, b.start))[0];
      const label = first?.tie === "next" ? "이음줄 풀기" : "이음줄";
      return editWide((notes, picked) => {
        const done = tiePickedNotes(notes, picked);
        return done && { notes: done.notes, loss: { cut: new Map(), removed: new Set() }, removed: [] };
      }, label);
    }
    const done = tiePickedNotes(active.notes, selectedNotes);
    if (!done) return false;
    onnotes(active.id, done.notes, done.label);
    return true;
  }

  /** 음 하나를 at에서 자르고 두 조각을 고른다. 못 자르면 false */
  function splitNoteAt(id: string, at: Rat): boolean {
    if (!active) return false;
    const done = splitNote(active.notes, id, at, freshIds("s")(), songJoins(song));
    if (!done) return false;
    const [notes, head, tail] = done;
    onnotes(active.id, notes, "음 자르기");
    selected = new Set([head.id, tail.id]);
    return true;
  }

  /**
   * 고른 트랙에서 at 위치에 걸린 음을 자른다 (단축키·편집 메뉴, at = 자리). 자를 음이 없으면 false. 셈은 오선보와 같은 함수.
   * 여러 트랙을 함께 골랐으면 고른 모든 트랙에서 at에 걸린 고른 음을 자른다 (실행 취소 한 칸)
   */
  export function splitAt(at: Rat): boolean {
    if (!active || activeLocked) return false;
    if (wideOn && onnotesmany) {
      const fresh = freshIds("s");
      const ids = wideIds();
      const changes: { trackId: string; notes: Note[] }[] = [];
      const pieces = new Set<string>();
      for (const t of song.tracks) {
        const target = t.notes.find((n) => ids.has(n.id) && cmp(n.start, at) < 0 && cmp(at, add(n.start, n.dur)) < 0);
        if (!target) continue;
        const done = splitNote(t.notes, target.id, at, fresh(), songJoins(song));
        if (!done) continue;
        changes.push({ trackId: t.id, notes: done[0] });
        pieces.add(done[1].id).add(done[2].id);
      }
      if (changes.length === 0 || !onnotesmany(changes, "음 자르기")) return false;
      selectIdsAcross([...pieces]);
      return true;
    }
    const done = splitTrackAt(active.notes, at, freshIds("s")(), songJoins(song));
    if (!done) return false;
    onnotes(active.id, done.notes, "음 자르기");
    selected = new Set([done.head.id, done.tail.id]);
    return true;
  }

  /**
   * 고른 음 길이 ×factor (첫 음 시작 기준으로 리듬 모양을 지킨다). 고르지 않은 음은 지우거나 줄이지 않는다:
   * 그 음 앞까지만 늘리고, 늘릴 자리가 없으면 바꾸지 않고 false
   */
  export function scaleSelected(factor: Rat, label: string, exact = false): boolean {
    if (!active || (selectedNotes.length === 0 && !wideOn)) return false;
    // 여러 트랙을 함께 골랐으면 모든 트랙이 같은 기준(가장 앞 음)으로, 하나라도 못 하면 전부 그대로 (타브와 같은 셈, 실행 취소 한 칸)
    if (wideOn && onnotesmany) {
      if (activeLocked) return false;
      const changes = scalePicked(song.tracks, wideIds(), factor, exact, songJoins(song));
      return !!changes && onnotesmany(changes, label);
    }
    // 셈은 오선보와 같은 함수 (selectionEdit.ts)
    const done = scalePickedNotes(active.notes, selectedNotes, factor, exact, songJoins(song));
    if (!done) return false;
    noteTrim(onnotes(active.id, done.notes, label), done.loss);
    if (done.removed.length > 0) selected = new Set([...selected].filter((id) => !done.removed.includes(id)));
    return true;
  }

  /** 고른 음 가운데 높이가 같고 맞닿은 음을 한 음으로 붙인다. 붙일 것이 없으면 false */
  export function glueSelected(): boolean {
    // 여러 트랙을 함께 골랐으면 트랙마다 따로 붙인다 (타브와 같다. 실행 취소 한 칸)
    if (active && !activeLocked && wideOn && onnotesmany) {
      return editWide((notes, picked) => {
        const done = gluePickedNotes(notes, new Set(picked.map((n) => n.id)));
        if (!done) return undefined;
        const kept = new Set(done.kept.map((n) => n.id));
        return { notes: done.notes, loss: { cut: new Map(), removed: new Set() }, removed: picked.filter((n) => !kept.has(n.id)).map((n) => n.id) };
      }, "음 붙이기");
    }
    if (!active || activeLocked || selectedNotes.length < 2) return false;
    const done = gluePickedNotes(active.notes, selected);
    if (!done) return false;
    onnotes(active.id, done.notes, "음 붙이기");
    selected = new Set(done.kept.map((n) => n.id));
    return true;
  }

  /** 음을 두 번 누르면 MML 글의 그 자리로 가서 바로 입력할 수 있게 한다 */
  function ondblclick(e: MouseEvent) {
    // 재는 중의 두 번 누름은 재기 누름이다: 이벤트 창·MML 편집기로 가지 않는다
    // (마지막 점을 눌러 재기가 막 끝난 뒤 따라오는 두 번 누름도 재기 누름으로 친다)
    if (speedStep !== 0 || e.timeStamp - lastPickPress < 1000) return;
    if (inLane(view, ...canvasXY(e))) return;
    // 메모 줄 두 번 누르기는 누르기 쪽(memoUp)에서 다룬다
    if (inMemoRow(view, ...canvasXY(e)) || inChordRow(view, ...canvasXY(e), rulerSize())) return;
    if (showEvents) {
      // 이벤트 줄 두 번 누르기: 라벨을 고치거나 그 자리에 새로
      const [x, y] = canvasXY(e);
      const row = eventRow(view, x, y);
      if (row !== undefined) {
        const label = labelUnder(e);
        const time = fromScreen(view, x, y).time;
        if (label) openEvent(label, row, toFloat(label.at));
        else if (time !== undefined) openEvent(undefined, row, time);
        return;
      }
    }
    if (!active || e.shiftKey || e.altKey || tool === "split" || tool === "reverb") return;
    const rect = canvas.getBoundingClientRect();
    const at = fromScreen(view, e.clientX - rect.left, e.clientY - rect.top);
    if (at.time === undefined) return;
    const own = hit(active.notes, at.time, at.pitch);
    if (own) onpicknote?.(active.id, own, true);
  }

  /**
   * 초점이 롤 밖(도구줄 단추 등, 글 칸은 아님)일 때 앱이 넘긴 방향키를 받는다 (보고 있는 보기가 받는다). 옮겼으면 true
   */
  export function arrowKey(e: KeyboardEvent): boolean {
    if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return false;
    onkeydown(e);
    return e.defaultPrevented;
  }

  function onkeydown(e: KeyboardEvent) {
    // 끄는 중의 Alt(격자 끄기)는 브라우저 메뉴 줄로 넘기지 않는다
    if (e.key === "Alt" && drag) {
      e.preventDefault();
      return;
    }
    // 높이만 다시 넣기: 화살표는 앱이 받는다 (바꿀 음 넘기기, 방금 바꾼 음 반음)
    if (repitchTarget) return;
    // 재는 중에는 화살표로 음을 옮기지 않는다 (Esc는 앱이 받아 재기를 그만둔다)
    if (speedStep !== 0) return;
    // 롤 범위 키 (keymap.ts VIEW_KEYS: ↑↓ 반음, ←→ 격자 한 칸). 세로 롤은 화면 방향대로 돌려 읽는다 (→가 높이).
    // 할 일이 없으면(고른 음 없음 등) 막지 않고 앱의 공통 키로 넘긴다
    const command = scopeCommandOf(orientation === "horizontal" ? e : { ...pick(e), code: rotateArrow(e.code) }, "roll");
    if (!command) return;
    if (command === "note.pitchUp" || command === "note.pitchDown") {
      if (nudgeSelected("pitch", command === "note.pitchUp" ? 1 : -1)) e.preventDefault();
    } else if (command === "note.nudgeLeft" || command === "note.nudgeRight") {
      if (nudgeSelected("time", command === "note.nudgeRight" ? 1 : -1)) e.preventDefault();
    }
  }

  /** 키 입력에서 keyName이 읽는 값만 */
  const pick = (e: KeyboardEvent) => ({ code: e.code, key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey });
  /** 세로 롤: 화면 ↑ = 시간 앞(→), ↓ = 뒤(←), → = 높이 위(↑), ← = 아래(↓) */
  function rotateArrow(code: string): string {
    return ({ ArrowUp: "ArrowRight", ArrowDown: "ArrowLeft", ArrowRight: "ArrowUp", ArrowLeft: "ArrowDown" } as Record<string, string>)[code] ?? code;
  }

  /**
   * 고른 음을 반음(조표 맞춤이면 음계 한 칸)·격자 한 칸씩 옮긴다. 여러 트랙을 함께 골랐으면 다른 트랙의 고른 음도 함께.
   * 고른 음이 없거나 옮길 수 없으면 false
   */
  export function nudgeSelected(axis: "pitch" | "time", dir: 1 | -1): boolean {
    if (!active || activeLocked || (selectedNotes.length === 0 && !wideOn)) return false;
    const notes = wideOn ? [...selectedNotes, ...wideNotes()] : selectedNotes;
    if (notes.length === 0) return false;
    const step = rat(1, division);
    const held = keptPitches(song, notes);
    const pitched = notes.filter((n) => !held.has(n.id));
    let shift: ((n: Note) => Note) | undefined;
    // 조표 맞춤: ↑↓는 조 안 음계 한 칸씩 (조 밖 음은 먼저 조표대로 맞춘 뒤 옮긴다. 드럼은 반음)
    const keyStep = (d: 1 | -1) => {
      const to = stepNotesInKey(song, notes, d);
      return to ? (n: Note) => ({ ...n, pitch: to.get(n.id) ?? n.pitch }) : undefined;
    };
    if (axis === "pitch" && keyLock) shift = keyStep(dir);
    else if (axis === "pitch" && dir === 1 && pitched.every((n) => n.pitch < 127)) shift = (n) => (held.has(n.id) ? n : { ...n, pitch: n.pitch + 1 });
    else if (axis === "pitch" && dir === -1 && pitched.every((n) => n.pitch > 0)) shift = (n) => (held.has(n.id) ? n : { ...n, pitch: n.pitch - 1 });
    else if (axis === "time" && dir === 1) shift = (n) => ({ ...n, start: add(n.start, step) });
    else if (axis === "time" && dir === -1 && notes.every((n) => cmp(n.start, step) >= 0)) shift = (n) => ({ ...n, start: sub(n.start, step) });
    // 옮길 수 없는 자리(맨 위·맨 앞)면 아무 일도 하지 않는다
    if (!shift) return false;
    if (wideOn) {
      // 여러 트랙: 트랙마다 제 트랙에서 옮긴다 (실행 취소 한 칸). 잠근 트랙이 끼면 통째로 하지 않는다
      const done = moveInTracks(song.tracks, new Map(notes.map((n) => [n.id, shift(n)])), songJoins(song));
      if (onnotesmany?.(done.changes, "음 옮기기")) noteTrim(true, done.loss);
      return true;
    }
    const changes = new Map(notes.map((n) => [n.id, shift(n)]));
    const loss = placeLoss(active.notes, changes);
    noteTrim(onnotes(active.id, replaceNotes(active.notes, changes, undefined, songJoins(song)), "음 옮기기"), loss);
    return true;
  }

  /**
   * 확대·축소. time = 가로(시간) 폭, pitch = 건반 한 칸 높이. factor > 1이면 확대.
   * at = 기준점(캔버스 좌표, 휠은 마우스 자리). 없으면 시간 축은 보이는 재생선·커서, 음 축은 가운데가 기준이다
   */
  export function zoom(axis: "time" | "pitch", factor: number, at?: readonly [number, number]) {
    const horizontal = orientation === "horizontal";
    if (axis === "time") {
      // 건반 띠 위처럼 곡 위치가 없는 자리면 단추와 같은 기준을 쓴다
      const anchor = (at && fromScreen(view, at[0], at[1]).time) ?? zoomAnchor(visibleTime(view), head, cursor);
      const next = zoomTimeAt(start, pxPerWhole, factor, anchor);
      start = next.start;
      pxPerWhole = next.pxPerWhole;
    } else {
      const along = at ? (horizontal ? at[1] : at[0]) : axes(view).pitch / 2;
      const next = zoomKeysAt(orientation, edgePitch, pxPerKey, factor, along);
      edgePitch = next.edgePitch;
      pxPerKey = next.pxPerKey;
    }
  }

  /** 곡 전체가 한눈에: 시간은 곡 길이에, 음 높이는 쓰인 음 범위에 맞춘다 */
  export function fitAll() {
    const notes = song.tracks.flatMap((tr) => tr.notes);
    if (notes.length === 0) return;
    const end = Math.max(...notes.map((n) => toFloat(n.start) + toFloat(n.dur)));
    const timeAxis = orientation === "horizontal" ? width - KEYBOARD : height - KEYBOARD;
    pxPerWhole = clampTimeZoom((timeAxis - 20) / Math.max(end, 0.25));
    start = 0;
    const low = Math.min(...notes.map((n) => n.pitch)) - 2;
    const high = Math.max(...notes.map((n) => n.pitch)) + 2;
    const fit = fitPitch(view, low, high);
    pxPerKey = fit.pxPerKey;
    edgePitch = fit.edgePitch;
  }

  /** 스크롤바 이름: 지금 휠 방향을 같이 적는다 */
  const wheelIsPitch = $derived(orientation === "horizontal" && rollWheel() === "mabiicco");
  const pitchScrollLabel = $derived(t(wheelIsPitch ? "ui.rollScrollPitchWheel" : "ui.rollScrollPitch"));
  const timeScrollLabel = $derived(t(wheelIsPitch ? "ui.rollScrollTimeShift" : "ui.rollScrollTime"));

  /** Alt+휠 볼륨: 잘게 오는 휠 값을 모은다 */
  let wheelVolume = 0;
  /** 이벤트 줄 휠 템포: 잘게 오는 휠 값을 모은다 */
  let wheelTempo = 0;
  /** 음 높이 이동: 잘게 오는 휠 값을 모은다 */
  let wheelPitch = 0;
  function onwheel(e: WheelEvent) {
    e.preventDefault();
    // 재는 중: 볼륨·템포 휠은 받지 않고, 첫 점 전에만 화면을 움직인다
    const wheel = speedPickWheel(speedStep);
    if (wheel === "none") return;
    if (wheel === "edit" && showEvents && ontempowheel && !e.altKey && !e.ctrlKey && !e.metaKey) {
      // 이벤트 줄(마디 번호 줄 포함) 위 휠: 마우스 아래 템포 라벨, 없으면 고른 템포를 ±1 (Shift ±10)
      const [x, y] = canvasXY(e);
      const along = orientation === "horizontal" ? y : x;
      const under = along < eventsSize() ? eventAt(eventLabels(view, song), x, y, false) : undefined;
      const target = along >= eventsSize() ? undefined : under?.kind === "tempo" ? under : pickedEvent?.kind === "tempo" ? pickedEvent : undefined;
      // 템포가 없으면 평소처럼 롤을 굴린다
      if (target) {
        if (under?.kind === "tempo" && !sameEvent(under, pickedEvent)) onpickevent?.({ kind: "tempo", at: under.at });
        // Shift+휠은 브라우저가 가로(deltaX)로 바꿔 보내기도 한다
        wheelTempo += e.deltaY || e.deltaX;
        if (Math.abs(wheelTempo) < 40) return;
        ontempowheel(target.at, (wheelTempo < 0 ? 1 : -1) * (e.shiftKey ? 10 : 1));
        wheelTempo = 0;
        return;
      }
    }
    if (e.altKey) {
      if (wheel !== "edit") return;
      // Alt+휠: 고른 음 볼륨 (마비꼬와 같은 손). 고른 음이 없으면 마우스 아래 음을 골라서
      if (!active || activeLocked || !onvolume) return;
      if (selectedNotes.length === 0) {
        const rect = canvas.getBoundingClientRect();
        const at = fromScreen(view, e.clientX - rect.left, e.clientY - rect.top);
        const own = at.time === undefined ? undefined : noteNear(active.notes, at.time, at.pitch, pxPerWhole, false);
        if (!own) return;
        selectOnly(own.id);
        onpicknote?.(active.id, own, false);
      }
      // 마우스 휠은 한 칸에 한 단계, 트랙패드처럼 잘게 오는 값은 모아서 한 단계
      wheelVolume += e.deltaY;
      if (Math.abs(wheelVolume) < 40) return;
      onvolume(wheelVolume < 0 ? 1 : -1);
      wheelVolume = 0;
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
      // Ctrl+Shift+휠: 건반 높이(음 축) 확대·축소. 마우스 아래 음이 그 자리에 머문다
      zoom("pitch", e.deltaY > 0 ? 0.85 : 1.18, canvasXY(e));
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      // Ctrl+휠: 시간 축 확대·축소. 마우스 아래 곡 위치가 그 자리에 머문다
      zoom("time", e.deltaY > 0 ? 0.85 : 1.18, canvasXY(e));
      return;
    }
    // 휠과 Shift+휠: 어느 쪽이 시간이고 어느 쪽이 음 높이인지는 설정을 따른다 (rollHabit.ts)
    const pan = wheelPan(e, rollWheel(), orientation);
    if (pan.time !== 0) start = Math.max(0, start + pan.time / pxPerWhole);
    if (pan.pitch !== 0) {
      const { keys, rest } = pitchWheelKeys(wheelPitch + pan.pitch);
      wheelPitch = rest;
      if (keys !== 0) edgePitch = clampEdge(edgePitch + (orientation === "horizontal" ? -keys : keys));
    }
  }
</script>

<svelte:window onpointerup={() => (pressing = false)} onpointercancel={() => (pressing = false)} />

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="roll {orientation}" class:eraser bind:this={host} tabindex="0" role="application" {onkeydown}>
  {#if video}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video
      bind:this={videoEl}
      src={video.url}
      muted={!video.sound}
      playsinline
      preload="auto"
      style:opacity={video.opacity}
      class:fit={!!videoStyle}
      style:width={videoStyle?.width}
      style:height={videoStyle?.height}
      style:transform={videoStyle?.transform}
      onloadedmetadata={(e) => onVideoLoaded(e.currentTarget)}
      onended={() => (videoPlay = false)}
    ></video>
  {/if}
  {#if stage && stageBehind}
    <canvas class="stage" bind:this={stageBack} data-testid="roll-stage" style:width="{width}px" style:height="{height}px"></canvas>
  {/if}
  <!-- data-testid: 화면 연기 시험(e2e)이 롤을 찾는 이름 -->
  {#key seeThrough}
  <canvas
    bind:this={canvas}
    data-testid="piano-roll"
    use:voiceTips={voiceMarkAt}
    title={memoHover}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    {ondblclick}
    oncontextmenu={(e) => e.preventDefault()}
    onpointerleave={() => {
      if (!lane.drag) lane.hover = undefined;
      memoHover = undefined;
      kitTip = undefined;
      mapNote = undefined;
      landing = undefined;
      chordHover(undefined);
    }}
    onpointercancel={(e) => {
      kitTip = undefined;
      // 버린 손바닥·옮기던 손가락의 취소는 그 포인터만 잊는다 (펜으로 하던 편집은 그대로 이어진다)
      if (dropped.delete(e.pointerId)) return;
      if (fingerPan?.id === e.pointerId) {
        fingerPan = undefined;
        pinchStart = undefined;
        pinch.up(e);
        return;
      }
      endRulerHold();
      endMapPress();
      pinch.up(e);
      endEventPress();
      lane.cancel();
      barDrag = undefined;
      waveDrag = undefined;
      cutTap = undefined;
      erasing = false;
      drag = undefined;
      // 긋던 반복 구간·상자도 버린다 (남아 있으면 가장자리 자동 넘김이 손을 뗀 뒤에도 화면을 계속 넘긴다)
      marking = undefined;
      boxing = undefined;
      onKeys = false;
      preview(undefined);
    }}
    onlostpointercapture={() => {
      // 끄는 도중 다른 곳에서 손을 떼도 미리듣기는 멈춘다
      if (onKeys) {
        onKeys = false;
        preview(undefined);
      }
    }}
  ></canvas>
  {/key}
  {#if kitTip}<div class="map-note kit-tip" style:left="{kitTip.x}px" style:top="{kitTip.y}px">{kitTip.text}</div>{/if}
  {#if mapNote && soundMap}
    {@const name = pitchLabel(mapNote.pitch)}
    <div class="map-note" class:left={mapNote.x > width - 170} style:left="{mapNote.x}px" style:top="{Math.max(4, mapNote.y - (mapNote.held ? 64 : 34))}px">{mapNote.held ? name : t("ui.soundMapPress", { name })}</div>
  {/if}
  {#if bookLabels.length > 0}
    <div class="book-labels" style={orientation === "horizontal" ? `left:${KEYBOARD}px;top:0;width:${Math.max(0, width - KEYBOARD)}px;height:${rulerSize()}px` : `left:0;top:0;width:${width}px;height:${Math.max(0, height - KEYBOARD)}px`}>
      <BookLabels spots={bookLabels} onopen={onbook} />
    </div>
  {/if}
  {#if loosePlaced.length > 0}<LooseMarks pins={loosePlaced} {width} />{/if}
  {#if chords?.sparse}
    {@const at = rulerSize() - chordRowSize(view)}
    <ChordRowHint style={orientation === "horizontal" ? `left:${KEYBOARD - 20}px;top:${at}px` : `left:${at + 2}px;bottom:${KEYBOARD - 20}px`} />
  {/if}
  {#if stage && stageFrontOn}
    <canvas class="stage front" bind:this={stageFront} style:width="{width}px" style:height="{height}px"></canvas>
  {/if}
  {#if handles}
    {@const keyLine = orientation === "vertical" ? height - KEYBOARD : KEYBOARD}
    {#each [["low", handles.low], ["high", handles.high]] as const as [kind, at] (kind)}
      <div
        class="vhandle edge"
        role="slider"
        aria-valuenow={kind === "low" ? video?.low : video?.high}
        tabindex="-1"
        aria-label={t(kind === "low" ? "ui.videoLow" : "ui.videoHigh")}
        title={t(kind === "low" ? "ui.videoLow" : "ui.videoHigh")}
        style={orientation === "vertical"
          ? `left:${at - 6}px;top:0;width:12px;height:${keyLine}px`
          : `top:${at - 6}px;left:${keyLine}px;height:12px;right:0`}
        onpointerdown={(e) => onHandleDown(e, kind)}
        onpointermove={onHandleMove}
        onpointerup={onHandleUp}
        onpointercancel={onHandleUp}
      ></div>
    {/each}
    <div
      class="vhandle move"
      role="slider"
      aria-valuenow={video?.keyLine}
      tabindex="-1"
      aria-label={t("ui.videoHandleMove")}
      title={t("ui.videoHandleMove")}
      style={orientation === "vertical"
        ? `left:${handles.from}px;width:${handles.to - handles.from}px;top:${keyLine - 6}px;height:12px`
        : `top:${handles.from}px;height:${handles.to - handles.from}px;left:${keyLine - 6}px;width:12px`}
      onpointerdown={(e) => onHandleDown(e, "move")}
      onpointermove={onHandleMove}
      onpointerup={onHandleUp}
      onpointercancel={onHandleUp}
    ></div>
  {/if}
  {#if laneReserved > 0 && laneTracks.length > 1}
    <!-- 여러 트랙에 그리는 중: 트랙 수와 높이 자리별 차이 (펼쳤을 때만 고친다). 레인을 가리지 않게 레인 바로 바깥에 -->
    <div
      class="lane-multi"
      title={t("ui.laneMultiHelp")}
      style={orientation === "horizontal" ? `left:${KEYBOARD + 4}px;top:${height - laneReserved - 24}px` : `right:${laneReserved + 2}px;top:20px`}
    >
      {#if onlanetoggle}
        <LaneTrackPicker tracks={song.tracks} players={song.players} activeId={activeTrackId} laneIds={laneTrackIds ?? []} ontoggle={onlanetoggle} onclear={onclearlane} label={t("ui.laneTracks", { n: laneTracks.length })} />
      {:else}
        <span>{t("ui.laneTracks", { n: laneTracks.length })}</span>
      {/if}
      {#if volumeLane.state === "expanded"}
        {#each [["top", "ui.laneTop"], ["middle", "ui.laneMiddle"], ["bottom", "ui.laneBottom"]] as const as [rank, label] (rank)}
          <label
            >{t(label)}
            <input
              type="number"
              min="-15"
              max="15"
              value={volumeLane.offsets[rank]}
              onchange={(e) => {
                const n = Math.round(Number(e.currentTarget.value));
                if (Number.isFinite(n)) saveVolumeLane({ offsets: { ...volumeLane.offsets, [rank]: Math.min(15, Math.max(-15, n)) } });
              }}
            /></label
          >
        {/each}
      {/if}
      {#if onclearlane}
        <button onclick={onclearlane} title={t("ui.laneClear")} aria-label={t("ui.laneClear")}>×</button>
      {/if}
    </div>
  {/if}
  <!-- 음량 레인 단추 (건반 띠 쪽 모서리). 접으면 단추 하나만 -->
  {#if noLane}<!-- 레인 없이 -->
  {:else if volumeLane.state === "collapsed"}
    <div class="lane-corner collapsed" title={t("ui.laneHelp")}>
      <button onclick={() => saveVolumeLane({ state: "compact" })} title={t("ui.laneOpen")} aria-label={t("ui.laneOpen")}>{t("ui.laneName")} ▲</button>
    </div>
  {:else}
    <div
      class="lane-corner"
      class:tight={laneReserved < (loudnessGuide ? 140 : 100)}
      title={t("ui.laneHelp")}
      style={orientation === "horizontal" ? `height:${laneReserved}px;width:${KEYBOARD}px` : `width:${laneReserved}px;height:${KEYBOARD}px`}
    >
      <div class="row">
        {#if orientation === "horizontal" || volumeLane.state === "expanded"}
          <!-- 이름표를 누르면 같이 그릴 트랙 고르기 (터치에는 Ctrl+클릭이 없다) -->
          {#if onlanetoggle}
            <LaneTrackPicker buttonClass="name" tracks={song.tracks} players={song.players} activeId={activeTrackId} laneIds={laneTrackIds ?? []} ontoggle={onlanetoggle} onclear={onclearlane} label={`${t("ui.laneName")} ▾`} />
          {:else}
            <span class="name">{t("ui.laneName")}</span>
          {/if}
        {/if}
        {#if volumeLane.state === "expanded"}
          <button onclick={() => saveVolumeLane({ state: "compact" })} title={t("ui.laneShrink")} aria-label={t("ui.laneShrink")}>▼</button>
        {:else}
          <button onclick={() => saveVolumeLane({ state: "expanded" })} title={t("ui.laneExpand")} aria-label={t("ui.laneExpand")}>▲</button>
        {/if}
        <button onclick={() => saveVolumeLane({ state: "collapsed" })} title={t("ui.laneCollapse")} aria-label={t("ui.laneCollapse")}>×</button>
      </div>
      {#if volumeLane.state === "expanded"}
        <div class="row">
          <button class="mode" class:on={volumeLane.mode === "brush"} onclick={() => saveVolumeLane({ mode: "brush" })}>{t("ui.laneBrush")}</button>
          <button class="mode" class:on={volumeLane.mode === "line"} onclick={() => saveVolumeLane({ mode: "line" })}>{t("ui.laneLine")}</button>
        </div>
        {#if loudnessGuide}
          <div class="row">
            <button class="mode guide" class:on={volumeLane.guide} aria-pressed={volumeLane.guide} title={t("ui.laneGuideHelp")} onclick={() => saveVolumeLane({ guide: !volumeLane.guide })}>{t("ui.laneGuide")}</button>
          </div>
        {/if}
      {/if}
    </div>
    <!-- 높이 손잡이: 얇은 띠에서도 끌면 크게 펼쳐진다. 펜·손가락으로 잡기 쉽게 12px -->
    <div
      class="lane-resize"
      role="separator"
      aria-orientation={orientation === "horizontal" ? "horizontal" : "vertical"}
      aria-label={t("ui.laneResize")}
      title={t("ui.laneResize")}
      style={orientation === "horizontal"
        ? `left:${KEYBOARD}px;right:18px;top:${height - laneReserved - 6}px;height:12px`
        : `top:18px;bottom:${KEYBOARD}px;left:${width - laneReserved - 6}px;width:12px`}
      onpointerdown={onLaneResizeDown}
      onpointermove={onLaneResizeMove}
      onpointerup={onLaneResizeUp}
      onpointercancel={onLaneResizeUp}
      ondblclick={() => saveVolumeLane({ state: volumeLane.state === "expanded" ? "compact" : "expanded" })}
    ><span class="grip"></span></div>
  {/if}
  <!-- 음 높이 스크롤 (가로 롤은 오른쪽 세로, 세로 롤은 위쪽 가로) -->
  <input
    class="scroll pitch"
    style={laneReserved > 0 ? (orientation === "horizontal" ? `bottom:${laneReserved + 4}px` : `right:${laneReserved + 4}px`) : undefined}
    type="range"
    aria-label={pitchScrollLabel}
    title={pitchScrollLabel}
    min={orientation === "horizontal" ? pitchRange[0] + pitchSpan : clampPitchView({ ...view, edgePitch: clampEdge(-Infinity) }, ...pitchRange).edgePitch}
    max={orientation === "horizontal" ? clampPitchView({ ...view, edgePitch: clampEdge(Infinity) }, ...pitchRange).edgePitch : pitchRange[1] - pitchSpan}
    step="1"
    value={edgePitch}
    oninput={(e) => (edgePitch = Number(e.currentTarget.value))}
    onpointerdown={(e) => e.stopPropagation()}
  />
  <!-- 시간 스크롤 (가로 롤은 아래 가로, 세로 롤은 오른쪽 세로) -->
  <input
    class="scroll time"
    type="range"
    aria-label={timeScrollLabel}
    title={timeScrollLabel}
    min="0"
    max={timeMax}
    step="0.0625"
    value={start}
    oninput={(e) => (start = Number(e.currentTarget.value))}
    onpointerdown={(e) => e.stopPropagation()}
  />
  <!-- 확대·축소 단추: 롤 안 시간 스크롤바 끝 모서리 (도구줄이 좁아 건반 높이가 메뉴로 들어가도 바로 누르게). 레인이 열려 있으면 그 위로 -->
  <div class="zoom-corner" class:named={names} style={zoomCornerStyle} role="group" aria-label={t("ui.fitAll")} onpointerdown={(e) => e.stopPropagation()}>
    <button class="icon" title={names ? undefined : t("ui.fitAllHelp")} aria-label={t("ui.fitAll")} use:buttonName={{ on: names, name: t("ui.fitAll") }} onclick={fitAll}>
      <Icon name="maximize" size={14} fixed />
    </button>
    <button class="icon" title={names ? undefined : t("ui.zoomTimeOut")} aria-label={t("ui.zoomTimeOut")} use:buttonName={{ on: names, name: t("ui.zoomOutTime") }} onclick={() => zoom("time", 1 / 1.25)}>
      <Icon name="arrows-h" size={14} fixed /><Icon name="minus" size={12} fixed />
    </button>
    <button class="icon" title={names ? undefined : t("ui.zoomTimeIn")} aria-label={t("ui.zoomTimeIn")} use:buttonName={{ on: names, name: t("ui.zoomInTime") }} onclick={() => zoom("time", 1.25)}>
      <Icon name="arrows-h" size={14} fixed /><Icon name="plus" size={12} fixed />
    </button>
    {#if !cornerNarrow}
      <button class="icon" title={names ? undefined : t("ui.zoomPitchOut")} aria-label={t("ui.zoomPitchOut")} use:buttonName={{ on: names, name: t("ui.keysSmaller") }} onclick={() => zoom("pitch", 1 / 1.25)}>
        <Icon name="arrows-v" size={14} fixed /><Icon name="minus" size={12} fixed />
      </button>
      <button class="icon" title={names ? undefined : t("ui.zoomPitchIn")} aria-label={t("ui.zoomPitchIn")} use:buttonName={{ on: names, name: t("ui.keysBigger") }} onclick={() => zoom("pitch", 1.25)}>
        <Icon name="arrows-v" size={14} fixed /><Icon name="plus" size={12} fixed />
      </button>
    {/if}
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
  /* 지우개 모드: 마우스 모양으로도 알 수 있게 */
  .roll.eraser canvas {
    cursor: not-allowed;
  }
  .roll {
    position: relative;
    /* 칸 높이를 다 쓴다 (캔버스 크기는 ResizeObserver가 따라간다) */
    flex: 1 1 0;
    min-height: 0;
    /* 펜·손가락으로 긋다가 글자가 골라지거나 복사 메뉴가 뜨지 않게 */
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    overflow: hidden;
    outline: none;
    touch-action: none;
  }
  .roll:focus-visible {
    border-color: var(--accent-focus);
  }
  /* 스크롤바: 롤 가장자리에 얇게 */
  .scroll {
    position: absolute;
    margin: 0;
    opacity: 0.55;
    accent-color: var(--accent);
    z-index: 2;
  }
  .scroll:hover,
  .scroll:focus-visible {
    opacity: 1;
  }
  /* 세로 막대: 위가 큰 값 (높은 음 / 나중 시간) */
  .horizontal .scroll.pitch,
  .vertical .scroll.time {
    writing-mode: vertical-lr;
    direction: rtl;
    right: 2px;
    top: 16px;
    bottom: 16px;
    width: 14px;
  }
  .horizontal .scroll.time {
    left: 60px;
    right: 20px;
    bottom: 2px;
    height: 14px;
  }
  .vertical .scroll.pitch {
    left: 16px;
    right: 20px;
    top: 2px;
    height: 14px;
  }

  /* 확대·축소 단추: 스크롤바처럼 평소 옅게, 올리면 진하게. 터치로도 누르게 28px */
  /* 음량 레인 단추: 건반 띠와 레인이 만나는 모서리 */
  .lane-corner {
    position: absolute;
    z-index: 3;
    display: flex;
    flex-direction: column;
    gap: 2px;
    /* 띠 경계의 파란 선(2px)과 이름표 사이를 띄운다 */
    padding: 5px 2px 2px;
    box-sizing: border-box;
  }
  .lane-corner.collapsed {
    padding: 2px;
  }
  .vertical .lane-corner:not(.collapsed) {
    padding: 2px 2px 2px 5px;
  }
  .lane-corner .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
  }
  /* 이름표: 이 띠가 음량을 그리는 곳이라는 걸 보이게 */
  .lane-corner .name,
  .lane-corner :global(button.name) {
    font-size: var(--size-caption);
    font-weight: 600;
    line-height: 12px;
    color: var(--accent-text);
    white-space: nowrap;
  }
  /* 이름표 단추: 글자는 이름표 그대로, 누를 수 있게 테두리만 옅게 */
  .lane-corner :global(button.name) {
    flex: 1 1 100%;
    height: auto;
    min-height: 14px;
    padding: 0 2px;
    background: transparent;
    border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
    border-radius: var(--radius-check);
    cursor: pointer;
  }
  .horizontal .lane-corner .name,
  .horizontal .lane-corner :global(button.name) {
    flex-basis: 100%;
    text-align: center;
  }
  .horizontal .lane-corner {
    left: 0;
    bottom: 0;
  }
  .vertical .lane-corner {
    right: 0;
    bottom: 0;
  }
  .lane-corner.collapsed {
    width: auto;
    height: auto;
  }
  .lane-corner button {
    flex: 1 1 auto;
    min-width: 0;
    height: 20px;
    padding: 0 1px;
    font-size: var(--size-caption);
    line-height: 1;
    white-space: nowrap;
  }
  /* 얇은 띠: 터치 기기의 버튼 최소 높이(--ctl-h)를 따르면 칸보다 커져 아래가 잘린다 */
  .lane-corner.tight button {
    min-height: 0;
    height: 18px;
  }
  .lane-corner.collapsed button {
    padding: 0 6px;
  }
  .lane-corner .mode {
    flex: 1 1 0;
    padding: 0;
    letter-spacing: -0.5px;
  }
  /* 원곡 세기 안내선 단추: 건반 띠 폭이 좁아 두 줄로 접힐 수 있게 */
  .lane-corner .mode.guide {
    height: auto;
    min-height: 20px;
    font-size: var(--size-caption);
    white-space: normal;
  }
  /* 칸 고르기(붓·직선)는 세그먼트처럼 고른 면, 켜고 끄는 안내선은 켜짐 표시라 옅은 강조색 (공통 UI 규격) */
  .lane-corner .mode.on:not(.guide) {
    background: var(--bg-active);
    color: var(--text-primary);
    font-weight: 600;
  }
  .lane-corner .mode.guide.on {
    background: var(--accent-soft);
    color: var(--text-primary);
    border-color: var(--accent-focus);
  }
  .lane-multi {
    position: absolute;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 1px 4px;
    font-size: var(--size-caption);
    background: color-mix(in srgb, var(--panel) 85%, transparent);
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
  }
  .lane-multi input {
    width: 3.4em;
    font-size: var(--size-caption);
    padding: 0 2px;
  }
  .lane-multi button,
  .lane-multi :global(button) {
    height: 16px;
    padding: 0 4px;
    font-size: var(--size-caption);
    line-height: 1;
  }
  .lane-resize {
    position: absolute;
    z-index: 3;
    touch-action: none;
  }
  .horizontal .lane-resize {
    cursor: ns-resize;
  }
  .vertical .lane-resize {
    cursor: ew-resize;
  }
  .lane-resize {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .lane-resize:hover {
    background: color-mix(in srgb, var(--accent) 25%, transparent);
  }
  /* 가운데 손잡이 눈금 */
  .lane-resize .grip {
    border-radius: var(--progress-radius);
    background: var(--accent);
    opacity: 0.7;
    pointer-events: none;
  }
  .horizontal .lane-resize .grip {
    width: 36px;
    height: 4px;
  }
  .vertical .lane-resize .grip {
    width: 4px;
    height: 36px;
  }

  canvas {
    position: relative;
    display: block;
    cursor: default;
  }
  /* 꾸미기를 롤에도 보이기: 롤 뒤(배경 이미지·넓게 깔기·가운데 물결)와 롤 위(진행 띠) 층. 누르기는 롤이 받는다 */
  canvas.stage {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
  }
  /* 소리 지도 위 음 이름. 누르기는 롤이 받는다 */
  .map-note {
    position: absolute;
    z-index: 2;
    margin-left: 12px;
    padding: 2px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: var(--panel);
    color: var(--text);
    font-size: var(--size-caption);
    white-space: nowrap;
    pointer-events: none;
  }
  .map-note.kit-tip {
    margin-left: 0;
  }
  .map-note.left {
    transform: translateX(calc(-100% - 24px));
  }
  canvas.stage.front {
    z-index: 1;
  }
  video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: fill;
    pointer-events: none;
  }
  /* 영상 맞춤 손잡이: 끝 건반은 세로(가로 롤은 가로) 선, 건반 윗선 막대는 영상 전체를 옮긴다 */
  .vhandle {
    position: absolute;
    z-index: 2;
    touch-action: none;
  }
  .vhandle::after {
    content: "";
    position: absolute;
    background: var(--accent);
    opacity: 0.85;
    border-radius: var(--progress-radius);
  }
  .vertical .vhandle.edge {
    cursor: ew-resize;
  }
  .vertical .vhandle.edge::after {
    left: 5px;
    width: 2px;
    top: 0;
    bottom: 0;
  }
  .horizontal .vhandle.edge {
    cursor: ns-resize;
  }
  .horizontal .vhandle.edge::after {
    top: 5px;
    height: 2px;
    left: 0;
    right: 0;
  }
  .vhandle.move {
    cursor: move;
  }
  .vertical .vhandle.move::after {
    left: 0;
    right: 0;
    top: 4px;
    height: 4px;
  }
  .horizontal .vhandle.move::after {
    top: 0;
    bottom: 0;
    left: 4px;
    width: 4px;
  }
  video.fit {
    inset: auto;
    left: 0;
    top: 0;
    max-width: none;
    transform-origin: 0 0;
  }
</style>
