import { CUT_DIM, CUT_LINE, cutIconWidth, drawBooks, drawCutIcons } from "./bookMarkDraw";
import type { TechniqueBand } from "./mergeTechnique";
import { drawRecordBands, type RecordBand } from "./record/bands";
import type { BookMark } from "./splitView";
import { DEFAULT_APPEARANCE, type NoteLook } from "./appearance";
import { chainVolumes } from "./scores";
import { drawVolumeLane, type LaneDraw } from "./laneDraw";
import { type Peaks } from "./waveform";
import type { CutPlan } from "./referenceCut";
import { drawWaveStrip, noteStarts } from "./waveDraw";
import { drawSoundMap, type MapLayer } from "./soundMapDraw";
import { trackSoundingInstrument, type CanonicalOf } from "./instrumentRange";
import { foldAreas, foldShift, trackFoldRange } from "./foldView";
import { KEY_NAME_FONT, KEY_NAME_PAD, KIT_NAME_MIN_ROW } from "./kitStrip";
import { zoneRows } from "./timbreZones";
import { isDarkColor, rimColor } from "./staffColor";
import { labelFits, volumeLabelNotes, type VolumeLabelMode } from "./volumeLabels";
import {
  add,
  playedOf,
  playedStart,
  cmp,
  tieCrosses,
  tieOffset,
  joinsPitches,
  gridLines,
  inKey,
  soundingRangeOf,
  timbreBoundaries,
  toFloat,
  songProfile,
  type KeyEvent,
  type Note,
  type PlaceLoss,
  type Rat,
  type Song,
} from "@mmlce/core";
import {
  barFontSize,
  barRowSize,
  barBottom,
  barTop,
  memoFontSize,
  memoLabels,
  memoRowSize,
  chordRowSize,
  type MemoLabel,
  BLACK_KEY_LENGTH,
  eventFontSize,
  eventLabels,
  eventRowSize,
  isBlackKey,
  noteRect,
  octaveOf,
  timeToScreen,
  visiblePitch,
  visibleTime,
  whiteKeyEdges,
  sameEvent,
  type EventLabel,
  type EventRef,
  type RollView,
} from "./roll";
import { memoDotSplit, TRACK_DOT } from "./memoRow";
import { drawChordRow, type ChordFit } from "./chordRow";
import { sharpContext } from "./sharpCanvas";
import { drawLaneSpans, drawRollSpans } from "./spanDraw";
import { cutSpan, drawVoiceCut, drawVoiceEarly, drawVoiceMark, earlyText, type VoiceMarks } from "./voiceMarks";
import type { SpanMarks } from "./similarSpans";

/**
 * 녹음 중 미리 보이는 음 (아직 곡에 넣지 않았다). kind: placed = 넣을 음(color = 들어갈 트랙 색),
 * dropped = 트랙이 모자라 빠질 음, cleared = 바꿔 녹음으로 비울 원래 음,
 * other = 마우스를 올려 본 다른 녹음의 음. 없으면 placed
 */
export interface GhostNote {
  readonly start: Rat;
  readonly dur: Rat;
  readonly pitch: number;
  readonly kind?: "placed" | "dropped" | "cleared" | "other";
  readonly color?: string | undefined;
  /** dropped 테를 흐린 색 대신 경고 색으로 (화음 병합 칸에서 빠질 음) */
  readonly alert?: boolean;
  /** dropped를 테 대신 ×로 (두드려 넣기에서 있던 음과 겹쳐 넣지 못한 두드림) */
  readonly miss?: boolean | undefined;
  /** 페달로 늘어난 음이면 꼬리가 시작하는 자리. 꼬리는 같은 색으로 조금 옅게 채운다 */
  readonly tailFrom?: Rat | undefined;
}

/** 펜 도구를 올린 자리에 놓일 음 (실험실 staffClick) */
export type LandingNote = Pick<GhostNote, "start" | "dur" | "pitch" | "color"> & { readonly kind: "landing" };

/** 피아노롤 한 장을 그릴 때 필요한 것 (PianoRoll.svelte가 넘긴다) */
export interface RollDrawOptions {
  /** 드럼 트랙을 선택했을 때 건반에 옥타브 이름 대신 적을 소리 이름 (음 → 글, 실험실 drumNames) */
  readonly keyNames?: ReadonlyMap<number, string> | undefined;
  /** 드럼 트랙을 선택했을 때 소리가 나는 음. 나머지 줄을 흐리게 한다. 없으면 흐리게 하지 않는다 */
  readonly kitPitches?: ReadonlyMap<number, unknown> | undefined;
  readonly view: RollView;
  readonly song: Song;
  readonly activeId: string | undefined;
  /** 끌고 있는 음들 (원래 자리 대신 끄는 자리에 그린다) */
  readonly dragNotes: readonly Note[];
  /** 끄는 음을 놓으면 고르는 트랙에서 잘리거나 지워질 음 (placeLoss). 경고 색 사선으로 미리 보여 준다 */
  readonly loss?: PlaceLoss | undefined;
  /** 여러 트랙을 함께 끄는 중: 다른 트랙에서 같이 끄는 음 (음 id → 끄는 자리의 음). 그 트랙의 원래 음 대신 그린다 */
  readonly dragOthers?: ReadonlyMap<string, Note> | undefined;
  /** 여러 트랙을 함께 끄는 중: 지금 놓으면 다른 트랙에서 잘리거나 지워질 음 */
  readonly lossOthers?: PlaceLoss | undefined;
  /** MIDI 건반 녹음 중 친 음 (트랙과 상관없이 높이대로 녹음 색 테두리로) */
  readonly ghost?: readonly (GhostNote | LandingNote)[] | undefined;
  /** 두드려 넣고 높이를 아직 채우지 않은 음 (점선 테두리) */
  readonly unfilled?: ReadonlySet<string> | undefined;
  /** 높이만 다시 넣기에서 바꿀 음 (굵은 테두리) */
  readonly target?: ReadonlySet<string> | undefined;
  /** 비슷한 구간 찾기: 들어올 음, 없어질 음, 길이가 바뀔 음 (실험실) */
  readonly spans?: SpanMarks | undefined;
  /** 볼륨 레인이 펴져 있다 (바뀔 볼륨을 레인에 그리고, 접혔으면 음 옆에 숫자로) */
  readonly laneOpen?: boolean | undefined;
  readonly selected: ReadonlySet<string>;
  /** 여러 트랙을 함께 고를 때 다른 트랙에서 고른 음 (고른 트랙 음과 같은 고리로 그린다) */
  readonly wide?: ReadonlySet<string> | undefined;
  /** Ctrl+끌기 고르기 상자 (시간·높이) */
  readonly box: { readonly t0: number; readonly p0: number; readonly t1: number; readonly p1: number } | undefined;
  readonly head: number | undefined;
  readonly division: number;
  /** 배경 영상이 있으면 바탕을 비운다 */
  readonly overVideo: boolean;
  readonly cursorAt: number | undefined;
  readonly range: readonly [number, number] | undefined;
  /** 건반 녹음 구간 띠 (마디 번호 줄) */
  readonly bands?: readonly RecordBand[] | undefined;
  /** 화음 병합 칸이 열려 있는 동안 바뀔 주법 묶음 */
  readonly techniqueBands?: readonly TechniqueBand[] | undefined;
  /** 연주 누락음 표시 (녹화에는 넣지 않는다) */
  readonly voiceMarks?: VoiceMarks | undefined;
  /** 악보책 예상 분할 위치 (drawBooks). 권 이름은 BookLabels가 위에 겹친다 */
  readonly books?: readonly BookMark[] | undefined;
  /** 쓸 수 없는 나눌 자리 마커 id (흐리게) */
  readonly deadCuts?: ReadonlySet<string> | undefined;
  readonly colors: ReadonlyMap<string, string> | undefined;
  /** 마디 번호 줄 두께 */
  readonly ruler: number;
  readonly showEvents: boolean;
  /** 화음 이름 줄 (view.chordRow가 있을 때 눈금 줄 끝에 그린다) */
  readonly chords?: ChordFit | undefined;
  /** 이벤트·메모가 바뀌는 자리를 롤 전체에 점선으로 긋는다 (처음 값 켬). 끄면 위 줄 안에만 짧은 표시 (롤 녹화 "위 줄에만") */
  readonly eventLines?: boolean | undefined;
  /** 소리 지도 (실험실): 바탕 위, 격자와 음 아래 */
  readonly soundMap?: MapLayer | undefined;
  /** 파형 띠에서 끄는 마디선: 원래 자리와 놓을 자리(온음표 단위) */
  /** 끄는 마디선: 원래 자리, 놓을 자리, 옆에 보여 줄 글 (바뀔 템포) */
  readonly barDrag?: { readonly bar: number; readonly to: number; readonly text?: string | undefined } | undefined;
  /** 끌어서 옮기는 중인 이벤트 라벨과 갈 자리(온음표 단위) */
  readonly eventDrag?: { readonly label: EventLabel; readonly to: number } | undefined;
  /** 고른 이벤트 라벨 (휠로 템포 바꾸기·Del로 지우기) */
  readonly pickedEvent?: EventRef | undefined;
  /** 메모 줄에서 끌어 옮기는 중인 메모와 갈 자리(온음표 단위) */
  readonly memoDrag?: { readonly label: MemoLabel; readonly to: number } | undefined;
  /** 음 모양 (둥근 모서리·테두리·v 진하기·음 이름) */
  readonly look?: NoteLook | undefined;
  /**
   * 원곡 파형 띠: 마디 줄 안 [at, at + size) 자리에 그린다. offset = 원곡 어긋남(초, 원곡이 늦으면 양수):
   * 곡 시간 s초에 원곡 s + offset초가 들린다
   */
  readonly wave?: { readonly peaks: Peaks; readonly offset: number; readonly at: number; readonly size: number; readonly cuts?: CutPlan | undefined } | undefined;
  /** 음량 레인 (view.lane이 있을 때 그린다) */
  readonly lane?: LaneDraw | undefined;
  /** 재생 중 지금 울리는 음의 건반에 트랙 색 불 켜기 */
  readonly lightKeys?: boolean;
  /** 누르거나 고른 음의 건반 (높이 → 색, selectKeys.ts). 재생 중 울리는 건반이 위에 덮는다 */
  readonly heldKeys?: ReadonlyMap<number, string> | undefined;
  /** 번호로만 아는 악기의 실제 악기 (접힘 표식을 재생과 같은 음역으로) */
  readonly canonicalOf?: CanonicalOf | undefined;
  /** 음표 볼륨 숫자 (설정 → 화면). 고르는 트랙 음 옆에 v12처럼 쓴다. 없으면 끔 */
  readonly volumeLabels?: VolumeLabelMode | undefined;
  /** 음색 경계 표시 (설정 → 화면). 고르는 트랙 악기의 경계선·구간 바탕, 경계를 넘는 & 선을 경고 색으로 */
  readonly timbreZones?: boolean | undefined;
  /** 접힘 구간 이름표 (음색 경계 표시를 켰을 때): 아래 구간(위로 접힘)과 위 구간(아래로 접힘) */
  readonly foldLabels?: { readonly up: string; readonly down: string } | undefined;
  /** 조표 맞춤 입력을 켰으면 조표 (조 밖 줄을 어둡게 칠한다). 끄면 undefined */
  readonly keyLock?: readonly KeyEvent[] | undefined;
  /** CSS 변수 값 (테마 색) */
  /** 연주 시각 눈금 (실험실 beatGrid, 기본 끔) */
  readonly playedTicks?: boolean | undefined;
  readonly css: (name: string) => string;
  /** 화면에 보이는 롤: 기기 배율(screenRatio). 기기 픽셀에 맞춰 또렷하게 그린다 (sharpContext) */
  readonly screen?: number | undefined;
  /** 롤 녹화: 출력 크기에 맞춘 캔버스 배율 (화면 1px = 캔버스 몇 px). 부드럽게 흘러가게 자리를 맞추지 않는다 */
  readonly ratio?: number | undefined;
  /** 모든 트랙을 고른 트랙처럼 진하게 (롤 녹화: 영상에서 트랙마다 진하기가 다르지 않게) */
  readonly allActive?: boolean | undefined;
}

/** 음량 레인 그리기 */
const NOTE_NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];
/** MML 이름 (o4c = 60). octave를 빼면 c+만 */
function noteName(pitch: number, octave: boolean): string {
  const name = NOTE_NAMES[((pitch % 12) + 12) % 12]!;
  return octave ? `o${Math.floor(pitch / 12) - 1}${name}` : name;
}

/** 격자·마디선·음·이음 선·건반 띠·마디 줄·이벤트·커서·재생선을 그린다 */
/** 피아노롤 격자·다른 트랙 진하기. CSS 값이 없거나 잘못되면 기본 화면 값 */
export interface RollTone {
  readonly blackRow: string;
  readonly subLine: string;
  readonly unitLine: string;
  readonly beatLine: string;
  /** 격자 한 칸이 이만큼(px) 넓어야 칸 선을 긋는다 */
  readonly subMinPx: number;
  /** 고르지 않은 트랙 음의 채움·테두리 진하기 */
  readonly otherFill: number;
  readonly otherEdge: number;
  /** 다른 트랙의 접혀 나는 음 회색 사선 진하기 */
  readonly otherFold: number;
  /** 고른 트랙 채움 진하기와, v 진하기를 켰을 때 채움 바닥 */
  readonly ownFill: number;
  readonly ownShadeFloor: number;
  /** 고른 트랙 음 테두리: 트랙 색을 바탕 반대쪽으로 섞는 양 (밝은 바탕·어두운 바탕) */
  readonly ownRimLight: number;
  readonly ownRimDark: number;
}

export const DEFAULT_ROLL_TONE: RollTone = {
  blackRow: "rgba(127,127,127,0.10)",
  subLine: "rgba(127,127,127,0.12)",
  unitLine: "rgba(127,127,127,0.18)",
  beatLine: "rgba(127,127,127,0.32)",
  subMinPx: 6,
  otherFill: 0.14,
  otherEdge: 0.5,
  otherFold: 0.5,
  ownFill: 1,
  ownShadeFloor: 0.45,
  ownRimLight: 0.4,
  ownRimDark: 0.55,
};

export function rollTone(css: (name: string) => string): RollTone {
  const color = (name: string, fallback: string) => {
    const v = css(name).trim();
    return v.startsWith("rgb") || v.startsWith("hsl") ? v : fallback;
  };
  const num = (name: string, fallback: number, max: number) => {
    const v = Number.parseFloat(css(name));
    return Number.isFinite(v) && v >= 0 && v <= max ? v : fallback;
  };
  const d = DEFAULT_ROLL_TONE;
  return {
    blackRow: color("--roll-black-row", d.blackRow),
    subLine: color("--roll-sub-line", d.subLine),
    unitLine: color("--roll-unit-line", d.unitLine),
    beatLine: color("--roll-beat-line", d.beatLine),
    subMinPx: num("--roll-sub-min-px", d.subMinPx, 100),
    otherFill: num("--roll-other-fill", d.otherFill, 1),
    otherEdge: num("--roll-other-edge", d.otherEdge, 1),
    otherFold: num("--roll-other-fold", d.otherFold, 1),
    ownFill: num("--roll-own-fill", d.ownFill, 1),
    ownShadeFloor: num("--roll-own-shade-floor", d.ownShadeFloor, 1),
    ownRimLight: num("--roll-own-rim-mix-light", d.ownRimLight, 1),
    ownRimDark: num("--roll-own-rim-mix-dark", d.ownRimDark, 1),
  };
}

function plainContext(canvas: HTMLCanvasElement, width: number, height: number, ratio: number): CanvasRenderingContext2D | null {
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const g = canvas.getContext("2d");
  g?.setTransform(ratio, 0, 0, ratio, 0, 0);
  return g;
}

/**
 * 접힘 구간 (음색 경계 표시를 켰을 때): 악기 범위 밖 줄에 회색 바탕과 성긴 사선, 범위 끝에 굵은 선, 오른쪽에 이름표.
 * 음색 경계(강조색 바탕과 얇은 선)와 모양으로 구별한다
 */
function drawFoldAreas(
  g: CanvasRenderingContext2D,
  v: RollView,
  areas: ReturnType<typeof foldAreas>,
  time: readonly [number, number],
  bg: string,
  o: Pick<RollDrawOptions, "css" | "foldLabels" | "overVideo" | "ruler">,
): void {
  if (!areas.below && !areas.above) return;
  const horizontal = v.orientation === "horizontal";
  const muted = o.css("--muted");
  const tile = document.createElement("canvas");
  tile.width = tile.height = 8;
  const c = tile.getContext("2d");
  if (c) {
    c.strokeStyle = muted;
    c.beginPath();
    c.moveTo(-1, 9);
    c.lineTo(9, -1);
    c.moveTo(-1, 1);
    c.lineTo(1, -1);
    c.moveTo(7, 9);
    c.lineTo(9, 7);
    c.stroke();
  }
  const pattern = c ? g.createPattern(tile, "repeat") : null;
  g.save();
  g.font = '11px "Pretendard GOV", Pretendard, sans-serif';
  const area = (rows: { readonly low: number; readonly high: number }, up: boolean) => {
    const a = noteRect(v, time[0], time[1] - time[0], rows.low);
    const b = noteRect(v, time[0], time[1] - time[0], rows.high);
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.max(a.x + a.w, b.x + b.w) - x;
    const h = Math.max(a.y + a.h, b.y + b.h) - y;
    g.fillStyle = muted;
    g.globalAlpha = 0.1;
    g.fillRect(x, y, w, h);
    if (pattern) {
      g.fillStyle = pattern;
      g.globalAlpha = 0.3;
      g.fillRect(x, y, w, h);
    }
    // 범위 끝 선: 가로 롤은 아래 구간의 위 끝·위 구간의 아래 끝, 세로 롤은 아래 구간의 오른쪽 끝·위 구간의 왼쪽 끝
    g.globalAlpha = 1;
    g.fillStyle = muted;
    if (horizontal) g.fillRect(x, (up ? y : y + h) - 1, w, 2);
    else g.fillRect((up ? x + w : x) - 1, y, 2, h);
    const label = up ? o.foldLabels?.up : o.foldLabels?.down;
    if (!label) return;
    const tw = g.measureText(label).width;
    // 이름표가 구간 안에 다 들어갈 때만 쓴다. 가로 롤 오른쪽 끝은 스크롤 막대 자리를 비운다
    // (세로 롤은 왼쪽 마디 줄과 오른쪽 볼륨 레인에 가리는 만큼 뺀다)
    const shown = Math.min(x + w, v.width - (v.lane ?? 0) - (v.laneGutter ?? 0)) - Math.max(x, o.ruler);
    if (horizontal ? h < 22 : shown < tw + 14) return;
    const lx = horizontal ? v.width - tw - 26 : up ? x + w - tw - 9 : x + 9;
    const ly = horizontal ? (up ? y + 4 : y + h - 20) : 26;
    if (!o.overVideo) {
      g.globalAlpha = 0.9;
      g.fillStyle = bg;
      g.fillRect(lx - 5, ly, tw + 10, 16);
      g.globalAlpha = 1;
    }
    g.fillStyle = muted;
    g.fillText(label, lx, ly + 12);
  };
  if (areas.below) area(areas.below, true);
  if (areas.above) area(areas.above, false);
  g.restore();
}

export function drawRoll(canvas: HTMLCanvasElement, o: RollDrawOptions): void {
  const v = o.view;
  const s = o.song;
  const activeId = o.activeId;
  const selected = o.selected;
  const head = o.head;
  const div = o.division;
  const overVideo = o.overVideo;
  const cursorAt = o.cursorAt;
  const range = o.range;
  const g = o.screen !== undefined ? sharpContext(canvas, v.width, v.height, o.screen, !overVideo) : plainContext(canvas, v.width, v.height, o.ratio ?? 1);
  if (!g) return;
  const bg = o.css("--panel");
  const line = o.css("--line");
  // 격자·검은건반 줄·다른 트랙 음의 진하기 (app.css의 --roll-* 값, 차분하게 보기에서 옅어진다)
  const tone = rollTone(o.css);
  // 바탕이 어두운가 (고른 음 테두리를 섞는 쪽). 배경 영상 위는 바탕을 알 수 없어 어두운 쪽 규칙
  const darkBg = overVideo || (isDarkColor(bg) ?? false);
  // 배경 영상이 있으면 바탕을 비워 영상이 비치게 한다
  if (overVideo) g.clearRect(0, 0, v.width, v.height);
  else {
    g.fillStyle = bg;
    g.fillRect(0, 0, v.width, v.height);
  }

  const horizontal = v.orientation === "horizontal";
  const [low, high] = visiblePitch(v);
  const [from, to] = visibleTime(v);

  // 검은건반 줄은 살짝 어둡게, 도(C) 줄에는 선
  for (let p = low; p <= high; p++) {
    const r = noteRect(v, from, to - from, p);
    if (isBlackKey(p)) {
      g.fillStyle = tone.blackRow;
      g.fillRect(r.x, r.y, r.w, r.h);
    }
    if (p % 12 === 0) {
      g.fillStyle = line;
      if (horizontal) g.fillRect(r.x, r.y + r.h - 1, r.w, 1);
      else g.fillRect(r.x, r.y, 1, r.h);
    }
  }

  // 드럼: 소리가 나지 않는 음의 줄을 흐리게 (음은 그대로 넣을 수 있고 곡 검사가 알린다)
  if (o.kitPitches) {
    g.fillStyle = o.css("--roll-off-key");
    for (let p = low; p <= high; p++) {
      if (o.kitPitches.has(p)) continue;
      const r = noteRect(v, from, to - from, p);
      g.fillRect(r.x, r.y, r.w, r.h);
    }
  }

  // 조표 맞춤: 조표 구간마다 조 밖 줄을 어둡게 (곡 중간 조바꿈은 그 자리부터)
  if (o.keyLock) {
    const marks = [...o.keyLock].sort((a, b) => cmp(a.at, b.at));
    const starts = [{ at: 0, fifths: 0 }, ...marks.map((k) => ({ at: toFloat(k.at), fifths: k.fifths }))];
    g.fillStyle = o.css("--roll-off-key");
    starts.forEach((k, i) => {
      const a = Math.max(from, k.at);
      const b = Math.min(to, starts[i + 1]?.at ?? Infinity);
      if (b <= a) return;
      for (let p = low; p <= high; p++) {
        if (inKey(p, k.fifths)) continue;
        const r = noteRect(v, a, b - a, p);
        g.fillRect(r.x, r.y, r.w, r.h);
      }
    });
  }

  // 음색 경계: 고르는 트랙 악기의 샘플 구간을 한 칸 건너 옅게 칠하고, 바뀌는 자리에 강조색 선을 긋는다 (음보다 아래).
  // 범위 밖 줄은 접혀 나는 높이의 구간을 따르고, 그쪽 경계선은 옅은 점선 (접혀 되풀이되는 경계)
  const profile = songProfile(s);
  const activeTrack = activeId ? s.tracks.find((t) => t.id === activeId) : undefined;
  /** 악기 범위 안 음색 경계 (경계 바로 위 음). 건반 띠에도 짧게 표시한다 */
  const zoneEdges: number[] = [];
  if (o.timbreZones && activeTrack) {
    const instrument = trackSoundingInstrument(s, activeTrack, o.canonicalOf);
    const rows = zoneRows(timbreBoundaries(profile, instrument), soundingRangeOf(profile, instrument), low, high);
    const accent = o.css("--accent");
    g.fillStyle = accent;
    g.globalAlpha = 0.06;
    for (const [p, row] of rows) {
      if (row.zone % 2 === 0) continue;
      const r = noteRect(v, from, to - from, p);
      g.fillRect(r.x, r.y, r.w, r.h);
    }
    g.strokeStyle = accent;
    g.lineWidth = 1;
    for (const [p, row] of rows) {
      if (!row.edge) continue;
      if (row.inside) zoneEdges.push(p);
      const r = noteRect(v, from, to - from, p);
      g.globalAlpha = row.inside ? 0.5 : 0.25;
      g.setLineDash(row.inside ? [] : [4, 4]);
      g.beginPath();
      // 아래 줄(한 반음 아래)과의 사이: 가로 롤은 칸 아래 끝, 세로 롤은 칸 왼쪽 끝
      if (horizontal) {
        g.moveTo(r.x, r.y + r.h - 0.5);
        g.lineTo(r.x + r.w, r.y + r.h - 0.5);
      } else {
        g.moveTo(r.x + 0.5, r.y);
        g.lineTo(r.x + 0.5, r.y + r.h);
      }
      g.stroke();
    }
    g.setLineDash([]);
    g.globalAlpha = 1;
    const foldRange = trackFoldRange(profile, s, activeTrack, o.canonicalOf);
    if (foldRange) drawFoldAreas(g, v, foldAreas(foldRange, low, high), [from, to], bg, o);
  }

  // 소리 지도: 어두운 바탕은 흰색, 밝은 바탕은 먹색 한 가지로 (트랙 색과 섞이지 않게)
  if (o.soundMap) drawSoundMap(g, v, s.tempo, o.soundMap, darkBg ? "#fff" : o.css("--text"));

  // 격자·박·마디선 (박자표를 따르고, 곡 중간 박자 바뀜도 그 자리부터)
  const step = 1 / div;
  const drawTimeLine = (t: number, color: string, w: number) => {
    const p = timeToScreen(v, t);
    g.fillStyle = color;
    if (horizontal) g.fillRect(p, 0, w, v.height);
    else g.fillRect(0, p, v.width, w);
  };
  if (step * v.pxPerWhole >= tone.subMinPx) {
    for (let t = Math.ceil(from / step) * step; t < to; t += step) drawTimeLine(t, tone.subLine, 1);
  }
  g.font = '10px "D2Coding", ui-monospace, monospace';
  for (const gl of gridLines(s.timeSig, from, to)) {
    if (gl.kind === "unit") drawTimeLine(gl.at, tone.unitLine, 1);
    else if (gl.kind === "beat") drawTimeLine(gl.at, tone.beatLine, 1);
    else drawTimeLine(gl.at, line, 2);
  }

  // 음: 고르는 트랙은 진하게(맨 위), 다른 트랙은 채움만 옅게 하고 테두리는 남긴다.
  // 끈 트랙은 사선, v0(이음 사슬은 첫 음 v)은 테두리만, 악기 범위 밖이라 접혀 나는 음은 트랙 색 위에 사선
  // 접힘 표식: 고른 트랙은 바탕색 굵은 사선(얇은 막대에서도 줄무늬로 보이게), 채움이 옅은 다른 트랙·v0·롤 녹화는 글자 보조색(--muted) 사선
  const folded = o.css("--muted");
  const look = o.look ?? DEFAULT_APPEARANCE.note;
  // 이름 글자는 음 색 위에서 읽히게 흰 글자 + 어두운 그림자
  const noteText = "#fff";
  /** 사선 무늬: 색마다 한 번 만든다 */
  const hatches = new Map<string, CanvasPattern | null>();
  const hatch = (color: string, lineWidth = 1.5): CanvasPattern | null => {
    const key = `${color}|${lineWidth}`;
    if (!hatches.has(key)) {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 6;
      const c = tile.getContext("2d");
      if (c) {
        c.strokeStyle = color;
        c.lineWidth = lineWidth;
        c.beginPath();
        c.moveTo(-1, 7);
        c.lineTo(7, -1);
        c.moveTo(-1, 1);
        c.lineTo(1, -1);
        c.moveTo(5, 7);
        c.lineTo(7, 5);
        c.stroke();
      }
      hatches.set(key, c ? g.createPattern(tile, "repeat") : null);
    }
    return hatches.get(key) ?? null;
  };
  const early: { readonly text: string; readonly x: number; readonly y: number }[] = [];
  const tracks = [...s.tracks].sort((a, b) => Number(a.id === activeId) - Number(b.id === activeId));
  for (const track of tracks) {
    const range = trackFoldRange(profile, s, track, o.canonicalOf);
    const instrument = o.timbreZones ? trackSoundingInstrument(s, track, o.canonicalOf) : undefined;
    const isActive = track.id === activeId || !!o.allActive;
    let notes: readonly Note[] = track.notes;
    if (isActive && o.dragNotes.length > 0) {
      const dragged = new Set(o.dragNotes.map((n) => n.id));
      notes = [...notes.filter((n) => !dragged.has(n.id)), ...o.dragNotes];
    } else if (!isActive && o.dragOthers && o.dragOthers.size > 0 && notes.some((n) => o.dragOthers!.has(n.id))) {
      // 끄는 음은 목록 맨 뒤에 (먹힐 음의 경고 표시 위에 다시 그려지게, 고르는 트랙과 같다)
      const others = o.dragOthers;
      notes = [...notes.filter((n) => !others.has(n.id)), ...notes.flatMap((n) => others.get(n.id) ?? [])];
    }
    const color = o.colors?.get(track.id) ?? track.color;
    const vols = chainVolumes(notes, joinsPitches(profile));
    // 채움 농도와 테두리 농도를 따로: 다른 트랙도 테두리는 또렷하게 남겨 겹친 음을 셀 수 있게
    const fillAlpha = track.mute ? 0 : isActive ? tone.ownFill : tone.otherFill;
    // 고른 트랙 테두리: 검정 대신 제 색을 바탕 반대쪽으로 섞은 색 (어두운 바탕에서 음이 작아 보이지 않게)
    const rim = isActive ? rimColor(color, darkBg, darkBg ? tone.ownRimDark : tone.ownRimLight, overVideo ? undefined : bg) : color;
    const edgeAlpha = track.mute ? 0.45 : isActive ? 1 : tone.otherEdge;
    for (const n of notes) {
      const st = toFloat(n.start);
      const du = toFloat(n.dur);
      if (st > to || st + du < from || n.pitch < low || n.pitch > high) continue;
      const r = noteRect(v, st, du, n.pitch);
      const vol = vols.get(n.id) ?? n.vol;
      const silent = vol <= 0;
      const box = { x: r.x + 0.5, y: r.y + 0.5, w: Math.max(2, r.w - 1), h: Math.max(2, r.h - 1) };
      const radius = look.round ? Math.min(2, box.w / 3, box.h / 3) : 0;
      const shape = (inset: number) => {
        g.beginPath();
        if (radius > 0.5) g.roundRect(box.x + inset, box.y + inset, box.w - 2 * inset, box.h - 2 * inset, Math.max(0, radius - inset / 2));
        else g.rect(box.x + inset, box.y + inset, box.w - 2 * inset, box.h - 2 * inset);
      };
      // 채움 (v0은 채우지 않는다). v 진하기: v가 클수록 진하게, 작아도 바닥은 남긴다
      if (!silent && fillAlpha > 0) {
        const floor = isActive ? tone.ownShadeFloor : 0.3;
        g.globalAlpha = look.shade ? fillAlpha * (floor + (1 - floor) * Math.min(1, vol / profile.volume.max)) : fillAlpha;
        g.fillStyle = color;
        shape(0);
        g.fill();
      }
      // 끈 트랙: 트랙 색 사선
      if (track.mute) {
        const p = hatch(color);
        if (p) {
          g.globalAlpha = 0.4;
          g.fillStyle = p;
          shape(0);
          g.fill();
        }
      }
      // 접혀 나는 음: 트랙 색은 두고 사선을 덮는다
      const folds = foldShift(n.pitch, range) !== 0;
      const striped = folds && isActive && !o.allActive && !silent && !track.mute;
      if (folds) {
        const p = striped ? hatch(bg, 2.4) : hatch(folded);
        if (p) {
          g.globalAlpha = striped ? 1 : isActive ? 0.95 : tone.otherFold;
          g.fillStyle = p;
          shape(0);
          g.fill();
        }
      }
      // 테두리: 고르는 트랙은 "테두리" 모양을 켰을 때만 제 색을 바탕 반대쪽으로 섞은 선, 다른 트랙·v0·끈 트랙은 늘 트랙 색 선
      const ownEdge = isActive && !silent && !track.mute;
      if (!ownEdge || look.border) {
        g.globalAlpha = edgeAlpha;
        g.strokeStyle = ownEdge ? rim : color;
        g.lineWidth = silent && isActive ? 1.5 : 1;
        // 끈 트랙은 점선 테두리 (접힌 음의 회색 사선과 헷갈리지 않게)
        if (track.mute) g.setLineDash([3, 2]);
        shape(0.5);
        g.stroke();
        g.setLineDash([]);
      }
      g.globalAlpha = 1;
      // 음 이름: 칸이 넉넉할 때만 (가로 롤은 칸 높이, 세로 롤은 칸 폭을 본다)
      if (look.names && isActive && (horizontal ? r.h >= 11 && r.w >= 26 : r.w >= 22 && r.h >= 12)) {
        const label = noteName(n.pitch, horizontal ? r.w >= 34 : r.w >= 30);
        // 줄무늬 위에서는 글자가 안 읽히므로 이름 자리만 트랙 색으로 메운다
        if (striped) {
          g.fillStyle = color;
          const w = Math.min(g.measureText(label).width + 3, box.w - 3);
          if (horizontal) g.fillRect(r.x + 2, box.y + 1, w, box.h - 2);
          else g.fillRect(r.x + 1.5, r.y + r.h - 12, w, 10);
        }
        g.fillStyle = silent ? color : noteText;
        if (horizontal) g.fillText(label, r.x + 3, r.y + r.h / 2 + 3.5);
        else g.fillText(label, r.x + 2, r.y + r.h - 3);
      }
      // 게임에서 빠질 음(실선과 사선), 아슬아슬한 음(점선), 고치기 창에서 뺄 음(흐리게)
      const voice = o.voiceMarks?.get(n.id);
      if (voice) {
        const warn = o.css("--state-stale");
        drawVoiceMark(g, voice, { x: box.x + 0.5, y: box.y + 0.5, w: Math.max(1, box.w - 1), h: Math.max(1, box.h - 1) }, { warn, bg, hatch: hatch(warn) });
        // 고치기 창에서 끝을 줄일 음: 새 끝에 선, 없어지는 부분은 빗금
        const gone = voice.remove ? undefined : cutSpan(voice, st, du);
        if (gone) drawVoiceCut(g, noteRect(v, gone[0], gone[1] - gone[0], n.pitch), horizontal, { line: warn, bg, hatch: hatch(warn) });
        // 먼저 시작하게 밀 악구: 첫 음 위에 화살표와 ms (모든 음을 그린 뒤에)
        if (voice.early !== undefined) early.push({ text: earlyText(voice.early, horizontal), x: horizontal ? r.x : r.x + r.w + 3, y: horizontal ? r.y - 3 : r.y + r.h });
      }
      // 두드려 넣고 높이를 아직 채우지 않은 음: 바탕 위에 점선 테두리 / 높이만 다시 넣기에서 바꿀 음: 강조색 굵은 테두리
      if (o.unfilled?.has(n.id) && !o.target?.has(n.id)) {
        g.fillStyle = o.css("--panel");
        g.globalAlpha = 0.6;
        shape(0.5);
        g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = color;
        g.lineWidth = 1.5;
        g.setLineDash([4, 3]);
        shape(0.75);
        g.stroke();
        g.setLineDash([]);
      }
      if (o.target?.has(n.id)) {
        g.strokeStyle = o.css("--accent");
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(box.x - 2.5, box.y - 2.5, box.w + 5, box.h + 5, Math.max(radius, 2) + 2);
        g.stroke();
      }
      // 고른 음: 음 색은 그대로 두고, 음 밖으로 2px 띄운 얇은 둥근 고리 (글자색이라 어느 트랙 색에서나 보인다)
      if ((isActive && selected.has(n.id)) || o.wide?.has(n.id)) {
        const pad = 2;
        g.lineWidth = 1.5;
        g.strokeStyle = o.css("--text");
        g.beginPath();
        g.roundRect(box.x - pad, box.y - pad, box.w + 2 * pad, box.h + 2 * pad, Math.max(radius, 2) + pad);
        g.stroke();
      }
      // 끄는 음에 먹힐 음: 잘려 나갈 뒷부분(지워질 음은 통째로)에 경고 색 사선과 테두리.
      // 끄는 음은 이 트랙 음 목록 맨 뒤라 그 위에 다시 그려지므로 가리지 않는다
      const loss = isActive ? o.loss : o.lossOthers;
      if (loss && (loss.removed.has(n.id) || loss.cut.has(n.id))) {
        const keep = loss.removed.has(n.id) ? 0 : toFloat(loss.cut.get(n.id)!);
        const lost = noteRect(v, st + keep, du - keep, n.pitch);
        const danger = o.css("--danger");
        const p = hatch(danger);
        if (p) {
          g.globalAlpha = 0.9;
          g.fillStyle = p;
          g.fillRect(lost.x, lost.y, lost.w, lost.h);
        }
        g.globalAlpha = 1;
        g.strokeStyle = danger;
        g.lineWidth = 1.5;
        g.strokeRect(lost.x + 0.75, lost.y + 0.75, Math.max(1, lost.w - 1.5), Math.max(1, lost.h - 1.5));
      }
    }
    g.globalAlpha = isActive ? 0.95 : track.mute ? 0.3 : 0.5;
    // &로 이은 음: 앞 음 끝 가운데에서 뒤 음 시작 가운데로 선을 긋는다 (다른 음이면 비스듬히 = 슬라이딩)
    // 음색 경계 표시를 켜면 경계를 넘는 &(게임에서 높이가 어긋난다)는 경고 색으로, 이음 자리에 작은 점을 찍는다
    const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
    const tieColor = o.css("--text");
    const warnColor = o.css("--danger");
    /** &로 이어 온 사슬에서 마지막으로 새로 친 높이 (경계를 넘었다가 돌아온 자리는 맞게 나므로 경고하지 않는다) */
    let struck: number | undefined;
    sorted.forEach((n, i) => {
      const next = sorted[i + 1];
      const head = struck ?? n.pitch;
      struck = undefined;
      if (n.tie !== "next" || !next || cmp(add(n.start, n.dur), next.start) !== 0) return;
      struck = head;
      const at = toFloat(next.start);
      if (at < from || at > to) return;
      const a = noteRect(v, toFloat(n.start), toFloat(n.dur), n.pitch);
      const b = noteRect(v, at, toFloat(next.dur), next.pitch);
      const half = Math.min(6, (horizontal ? a.w : a.h) / 2);
      const warn = instrument !== undefined && n.pitch !== next.pitch && joinsPitches(profile) && tieCrosses(profile, instrument, n.pitch, next.pitch) && tieOffset(profile, instrument, head, next.pitch) !== 0;
      g.strokeStyle = warn ? warnColor : tieColor;
      g.lineWidth = isActive ? 2 : 1;
      g.beginPath();
      if (horizontal) {
        g.moveTo(a.x + a.w - half, a.y + a.h / 2);
        g.lineTo(b.x + Math.min(6, b.w / 2), b.y + b.h / 2);
      } else {
        g.moveTo(a.x + a.w / 2, a.y + half);
        g.lineTo(b.x + b.w / 2, b.y + b.h - Math.min(6, b.h / 2));
      }
      g.stroke();
      if (warn) {
        g.fillStyle = warnColor;
        g.beginPath();
        if (horizontal) g.arc(b.x, b.y + b.h / 2, isActive ? 3 : 2, 0, Math.PI * 2);
        else g.arc(b.x + b.w / 2, b.y + b.h, isActive ? 3 : 2, 0, Math.PI * 2);
        g.fill();
      }
    });
  }
  g.globalAlpha = 1;

  // 고치기 창에서 먼저 시작하게 밀 악구
  if (early.length > 0) {
    const font = g.font;
    g.font = '11px "Pretendard GOV", Pretendard, sans-serif';
    for (const e of early) drawVoiceEarly(g, e.text, e.x, e.y, { ink: o.css("--accent"), bg });
    g.font = font;
  }

  // 연주 시각 눈금 (실험실 beatGrid, 보기에서 켬): 연주 시각이 있는 음마다 연주 시작 자리에 가는 줄 하나 (음 높이만큼)
  if (o.playedTicks) {
    g.fillStyle = o.css("--accent");
    for (const t of o.song.tracks) {
      for (const n of t.notes) {
        if (n.pitch < low || n.pitch > high || !playedOf(n)) continue;
        const at = toFloat(playedStart(n));
        if (at < from || at > to) continue;
        const r = noteRect(v, at, 0, n.pitch);
        if (horizontal) g.fillRect(r.x - 0.5, r.y - 1, 1.5, r.h + 2);
        else g.fillRect(r.x - 1, r.y - 0.5, r.w + 2, 1.5);
      }
    }
  }

  // 화음 병합에서 바뀔 주법 묶음: 묶음 전체에 옅은 띠
  if (o.techniqueBands && o.techniqueBands.length > 0) {
    g.fillStyle = o.css("--accent");
    g.strokeStyle = o.css("--accent");
    g.lineWidth = 1;
    for (const band of o.techniqueBands) {
      if (band.from > to || band.to < from || band.low > high || band.high < low) continue;
      const a = noteRect(v, band.from, band.to - band.from, band.low);
      const b = noteRect(v, band.from, band.to - band.from, band.high);
      const [x, y] = [Math.min(a.x, b.x) - 2, Math.min(a.y, b.y) - 2];
      const [w, h] = [Math.max(a.x + a.w, b.x + b.w) + 2 - x, Math.max(a.y + a.h, b.y + b.h) + 2 - y];
      g.globalAlpha = 0.16;
      g.fillRect(x, y, w, h);
      g.globalAlpha = 0.6;
      g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
    g.globalAlpha = 1;
  }

  // 녹음 중 친 음 (곡 음 위에): 넣을 음은 들어갈 트랙 색으로 옅게 채우고 녹음 색 테두리,
  // 빠질 음은 흐린 점선, 바꿔 녹음으로 비울 원래 음은 흐린 점선에 가로줄
  if (o.ghost && o.ghost.length > 0) {
    const rec = o.css("--danger");
    const muted = o.css("--muted");
    for (const n of o.ghost) {
      const st = toFloat(n.start);
      const du = toFloat(n.dur);
      if (st > to || st + du < from || n.pitch < low || n.pitch > high) continue;
      const r = noteRect(v, st, du, n.pitch);
      if (n.kind === "landing") {
        // 펜 도구를 올린 자리에 놓일 음: 그 트랙 색으로 흐리게
        g.fillStyle = g.strokeStyle = n.color ?? muted;
        g.globalAlpha = 0.3;
        g.fillRect(r.x + 0.5, r.y + 0.5, Math.max(2, r.w - 1), Math.max(2, r.h - 1));
        g.globalAlpha = 0.8;
        g.lineWidth = 1;
        g.setLineDash([4, 3]);
        g.strokeRect(r.x + 0.5, r.y + 0.5, Math.max(1, r.w - 1), Math.max(1, r.h - 1));
        g.setLineDash([]);
        g.globalAlpha = 1;
        continue;
      }
      const kind = n.kind ?? "placed";
      if (kind === "dropped" && n.miss) {
        // 두드려 넣기: 있던 음과 겹쳐 넣지 못한 두드림은 그 자리에 ×
        const cx = horizontal ? r.x + 5 : r.x + r.w / 2;
        const cy = horizontal ? r.y + r.h / 2 : r.y + r.h - 5;
        g.strokeStyle = rec;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx - 4, cy - 4);
        g.lineTo(cx + 4, cy + 4);
        g.moveTo(cx + 4, cy - 4);
        g.lineTo(cx - 4, cy + 4);
        g.stroke();
        continue;
      }
      if (kind === "placed") {
        g.fillStyle = n.color ?? rec;
        const tail = n.tailFrom ? toFloat(n.tailFrom) - st : undefined;
        if (tail !== undefined && tail > 0 && tail < du) {
          // 손으로 친 부분은 지금처럼, 페달 꼬리는 옅게
          const h = noteRect(v, st, tail, n.pitch);
          const t = noteRect(v, st + tail, du - tail, n.pitch);
          g.globalAlpha = 0.45;
          g.fillRect(h.x + 0.5, h.y + 0.5, Math.max(2, h.w - 1), Math.max(2, h.h - 1));
          g.globalAlpha = 0.18;
          g.fillRect(t.x + 0.5, t.y + 0.5, Math.max(2, t.w - 1), Math.max(2, t.h - 1));
        } else {
          g.globalAlpha = 0.45;
          g.fillRect(r.x + 0.5, r.y + 0.5, Math.max(2, r.w - 1), Math.max(2, r.h - 1));
        }
        g.globalAlpha = 1;
        g.strokeStyle = rec;
        g.lineWidth = 1.5;
        g.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
        continue;
      }
      if (kind === "cleared") {
        // 비울 음은 바탕색으로 덮어 흐리게 (고른 트랙 음 위에서도 보이게)
        g.fillStyle = o.css("--panel");
        g.globalAlpha = 0.6;
        g.fillRect(r.x, r.y, r.w, r.h);
        g.globalAlpha = 1;
      }
      g.strokeStyle = n.alert ? rec : muted;
      g.lineWidth = n.alert ? 2 : 1.5;
      g.setLineDash([3, 3]);
      g.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
      g.setLineDash([]);
      if (kind === "cleared") {
        g.beginPath();
        g.moveTo(r.x + 1, r.y + r.h / 2);
        g.lineTo(r.x + r.w - 1, r.y + r.h / 2);
        g.stroke();
      }
    }
  }

  if (o.spans) drawRollSpans(g, { view: v, song: s, marks: o.spans, css: o.css, laneShown: !!o.laneOpen });

  // 음표 볼륨 숫자: 고르는 트랙 음을 다 그린 뒤(고른 음 고리 위)에. 가로 롤은 음 시작 위쪽 바깥, 세로 롤은 음 시작(아래 끝) 오른쪽 바깥.
  // 음을 그리는 영역 밖(마디 번호·이벤트 줄·파형 띠·건반·음량 레인)으로 넘어가지 않게 자른다
  const labelMode = o.volumeLabels ?? "off";
  if (labelMode !== "off" && activeTrack && (!horizontal || v.pxPerKey >= 8)) {
    let notes: readonly Note[] = activeTrack.notes;
    if (o.dragNotes.length > 0) {
      const dragged = new Set(o.dragNotes.map((n) => n.id));
      notes = [...notes.filter((n) => !dragged.has(n.id)), ...o.dragNotes];
    }
    const laneSize = v.lane ?? 0;
    // 숫자가 실제로 보이는 음만 "화면에서 처음 보이는 음"으로 친다 (이벤트 줄·마디 번호 뒤에 가린 음은 빼고)
    const labelShown = (n: Note) => {
      if (n.pitch < low || n.pitch > high) return false;
      const r = noteRect(v, toFloat(n.start), toFloat(n.dur), n.pitch);
      if (horizontal) return r.y - 11 >= o.ruler && r.y <= v.height - laneSize;
      // 세로 롤: 숫자는 음 오른쪽에 붙으므로 왼쪽 이벤트 줄(ruler) 뒤나 아래 건반 뒤면 안 보인다
      const x = r.x + r.w + 1;
      return x >= o.ruler && x < v.width - laneSize && r.y + r.h >= 0 && r.y + r.h - 11 < v.height - v.keyboard;
    };
    const labels = volumeLabelNotes(notes, labelMode, from, to, labelShown, joinsPitches(profile));
    g.save();
    g.beginPath();
    if (horizontal) g.rect(v.keyboard, o.ruler, v.width - v.keyboard, v.height - o.ruler - laneSize);
    else g.rect(o.ruler, 0, v.width - o.ruler - laneSize, v.height - v.keyboard);
    g.clip();
    g.font = '10px "D2Coding", ui-monospace, monospace';
    g.textAlign = "left";
    const panel = o.css("--panel");
    const text = o.css("--text");
    /** 앞 숫자가 차지한 시간 축 끝 (가로 롤은 x, 세로 롤은 위로 가는 거리) */
    let prevEnd: number | undefined;
    const ordered = notes.filter((n) => labels.has(n.id)).sort((a, b) => cmp(a.start, b.start));
    for (const n of ordered) {
      if (n.pitch < low || n.pitch > high) continue;
      const label = `v${labels.get(n.id)}`;
      const w = g.measureText(label).width;
      const r = noteRect(v, toFloat(n.start), toFloat(n.dur), n.pitch);
      // 글자 상자 (바탕 포함): 가로 롤은 음 칸 위 한 줄, 세로 롤은 음 칸 오른쪽에 아래 끝을 맞춘다
      const box = horizontal ? { x: r.x, y: r.y - 11, w: w + 2, h: 11 } : { x: r.x + r.w + 1, y: r.y + r.h - 11, w: w + 2, h: 11 };
      const along = horizontal ? box.x : v.height - (box.y + box.h);
      if (!labelFits(prevEnd, along)) continue;
      prevEnd = along + (horizontal ? box.w : box.h);
      g.globalAlpha = 0.8;
      g.fillStyle = panel;
      g.fillRect(box.x, box.y, box.w, box.h);
      g.globalAlpha = 1;
      g.fillStyle = text;
      g.fillText(label, box.x + 1, box.y + 9);
    }
    g.restore();
  }

  /** 원곡 파형 띠 (타브와 같은 그리기). 들리는 트랙(뮤트 빼고, 솔로가 있으면 솔로만)의 음 시작 자리를 눈금으로 */
  function drawWave(c: CanvasRenderingContext2D, w: NonNullable<RollDrawOptions["wave"]>) {
    const solo = s.tracks.some((t) => t.solo);
    drawWaveStrip(c, {
      peaks: w.peaks,
      offset: w.offset,
      tempo: s.tempo,
      start: v.start,
      pxPerWhole: v.pxPerWhole,
      // 가로 롤은 건반 오른쪽부터, 세로 롤은 위(0)부터 건반 위까지
      axisStart: horizontal ? v.keyboard : 0,
      length: horizontal ? v.width - v.keyboard : v.height - v.keyboard,
      at: w.at,
      size: w.size,
      horizontal,
      starts: noteStarts(s.tracks.filter((t) => !t.mute && (!solo || t.solo)), from, to),
      screenOf: (at) => timeToScreen(v, at),
      css: o.css,
      cuts: w.cuts,
    });
  }

  // 마디 번호 줄 (누르면 그 자리로). 이벤트를 켜면 그 아래에 템포·박자·마커
  const ruler = o.ruler;
  // 음 위에 불투명하게 덮어, 음을 찍는 칸이 아니라는 걸 보이게 한다 (아래 경계선 + 마디 눈금)
  g.fillStyle = o.css("--bg");
  if (horizontal) g.fillRect(v.keyboard, 0, v.width - v.keyboard, ruler);
  else g.fillRect(0, 0, ruler, v.height - v.keyboard);
  g.fillStyle = line;
  if (horizontal) g.fillRect(v.keyboard, ruler - 1, v.width - v.keyboard, 1);
  else g.fillRect(ruler - 1, 0, 1, v.height - v.keyboard);
  // 마디 번호: 화면 배율을 따라 줄 두께와 같이 커진다 (기본 10px)
  g.font = `${barFontSize(v)}px "D2Coding", ui-monospace, monospace`;
  // 메모 줄이 있으면 마디 번호 줄은 그 다음부터 (barTop)
  const top = barTop(v);
  for (const gl of gridLines(s.timeSig, from, to)) {
    if (gl.kind !== "measure") continue;
    const p = timeToScreen(v, gl.at);
    g.fillStyle = line;
    if (horizontal) g.fillRect(p, top, 1, ruler - top);
    else g.fillRect(top, p, ruler - top, 1);
    g.fillStyle = o.css("--muted");
    if (horizontal) g.fillText(String(gl.bar), p + 3, top + barFontSize(v));
    else g.fillText(String(gl.bar), top + 3, p - 3);
  }
  if (o.wave) drawWave(g, o.wave);
  if (o.barDrag) {
    // 마디선을 끄는 중: 원래 마디선(흐리게)에서 놓을 자리(진하게)까지
    const a = timeToScreen(v, o.barDrag.bar);
    const b = timeToScreen(v, o.barDrag.to);
    g.fillStyle = o.css("--accent");
    g.globalAlpha = 0.25;
    if (horizontal) g.fillRect(Math.min(a, b), 0, Math.abs(b - a), v.height);
    else g.fillRect(0, Math.min(a, b), v.width, Math.abs(b - a));
    g.globalAlpha = 1;
    if (horizontal) g.fillRect(b - 1, 0, 2, v.height);
    else g.fillRect(0, b - 1, v.width, 2);
    // 끄는 동안 바뀔 템포 (파형 띠 위에)
    if (o.barDrag.text && o.wave) {
      g.save();
      g.font = 'bold 11px "D2Coding", ui-monospace, monospace';
      const w = g.measureText(o.barDrag.text).width;
      const x = horizontal ? b + 4 : o.wave.at + 2;
      const y = horizontal ? o.wave.at + 12 : b - 4;
      g.fillStyle = o.css("--bg");
      g.fillRect(x - 2, y - 11, w + 4, 14);
      g.fillStyle = o.css("--accent");
      g.fillText(o.barDrag.text, x, y);
      g.restore();
    }
  }
  if (o.showEvents) {
    const colorOf = { tempo: o.css("--ev-tempo"), meter: o.css("--ev-meter"), marker: o.css("--ev-marker"), key: o.css("--ev-key") };
    const memoColor = o.css("--ev-memo");
    const lines = o.eventLines !== false;
    const dragged = o.eventDrag?.label;
    const labels = eventLabels(v, s).filter((l) => {
      const at = toFloat(l.at);
      return at >= from && at < to;
    });
    // 이벤트 줄 칸 경계 (가로 롤만 칸이 나뉜다)
    g.fillStyle = line;
    const row = eventRowSize(v);
    const font = eventFontSize(v);
    if (horizontal) g.fillRect(v.keyboard, barBottom(v) + row, v.width - v.keyboard, 1);
    const drawLabel = (l: EventLabel, p: number, dashed: boolean) => {
      const color = l.memo ? memoColor : colorOf[l.kind];
      // 범위 메모: 이벤트 줄 칸 아래쪽에 시작부터 끝까지 굵은 띠 (끄는 중이면 옮길 자리에)
      if (l.memo && l.end) {
        const q = timeToScreen(v, toFloat(l.end)) + (p - timeToScreen(v, toFloat(l.at)));
        g.fillStyle = color;
        const alpha = g.globalAlpha;
        g.globalAlpha = alpha * 0.45;
        if (horizontal) g.fillRect(p, l.y + row - 3, Math.max(1, q - p), 3);
        else g.fillRect(ruler - 3, Math.min(p, q), 3, Math.max(1, Math.abs(q - p)));
        g.globalAlpha = alpha;
      }
      // 바뀌는 자리를 롤 전체에 점선으로 (선을 끄면 라벨 칸 안에만 짧게)
      g.strokeStyle = color;
      g.lineWidth = dashed ? 2 : l.cut ? CUT_LINE : 1;
      // 롤 전체를 가로지르는 선은 옅게 (글자만 또렷이)
      const alpha = g.globalAlpha;
      if (lines) {
        // 나눌 자리 마커는 굵은 실선 (끄는 중에는 다른 라벨처럼 점선)
        if (!dashed && !l.cut) g.globalAlpha = alpha * 0.5;
        if (dashed || !l.cut) g.setLineDash([3, 3]);
      }
      g.beginPath();
      if (horizontal) {
        g.moveTo(p + 0.5, l.y);
        g.lineTo(p + 0.5, lines ? v.height : l.y + row);
      } else {
        g.moveTo(lines ? ruler : l.x - 2, p + 0.5);
        g.lineTo(lines ? v.width : ruler, p + 0.5);
      }
      g.stroke();
      g.globalAlpha = alpha;
      g.setLineDash([]);
      // 글자 자리: 라벨 자리(겹치면 밀어 쓴 자리)를 지금 그리는 시간 자리 p만큼 옮긴다 (끄는 중이면 p가 놓을 자리)
      const shift = p - timeToScreen(v, toFloat(l.at));
      const top = horizontal ? l.y : l.y + shift;
      const left = horizontal ? l.x + shift : l.x;
      if (!dashed && sameEvent(l, o.pickedEvent)) {
        // 고른 라벨: 바탕을 칠하고 테두리를 둘러 보인다
        g.fillStyle = color;
        g.globalAlpha = 0.22;
        g.fillRect(left, top + 1, l.w + 4, row - 2);
        g.globalAlpha = 1;
        g.lineWidth = 1;
        g.strokeRect(left + 0.5, top + 1.5, l.w + 3, row - 3);
      }
      g.fillStyle = color;
      // 기준선: 칸 위에서 글자 크기만큼 (기본 11px 글자·14px 칸에서 11)
      const from = left + (horizontal ? 3 : 1);
      if (l.cut) drawCutIcons(g, from, top + (row - font) / 2, font, color, l.pause);
      g.fillText(l.text, from + (l.cut ? cutIconWidth(font, l.pause) : 0), top + font);
    };
    // 라벨 글자는 조금 크고 굵게 (작은 글자에 옅은 색이면 안 읽힌다)
    const saved = g.font;
    g.font = `bold ${font}px "D2Coding", ui-monospace, monospace`;
    for (const l of labels) {
      const moving = dragged && dragged.kind === l.kind && cmp(dragged.at, l.at) === 0 && dragged.id === l.id;
      // 적지 않은 곡 처음 기본 템포는 옅게
      if (moving) g.globalAlpha = 0.35;
      else if (l.implicit) g.globalAlpha = 0.55;
      // 끝낸 작업 메모는 흐리게
      else if (l.memo === "done") g.globalAlpha = 0.4;
      else if (l.cut && l.id && o.deadCuts?.has(l.id)) g.globalAlpha = CUT_DIM;
      drawLabel(l, timeToScreen(v, toFloat(l.at)), false);
      g.globalAlpha = 1;
    }
    if (o.eventDrag) drawLabel(o.eventDrag.label, timeToScreen(v, o.eventDrag.to), true);
    g.font = saved;
  }

  if (memoRowSize(v) > 0) drawMemoRow(g, v, s, o);
  if (o.chords && chordRowSize(v) > 0) {
    drawChordRow(g, {
      fit: o.chords,
      horizontal,
      axis: horizontal ? [v.keyboard, v.width] : [0, v.height - v.keyboard],
      at: ruler - chordRowSize(v),
      size: chordRowSize(v) - 1,
      font: eventFontSize(v),
      screenOf: (at) => timeToScreen(v, at),
      css: o.css,
    });
  }

  // 건반 띠: 실제 피아노처럼 흰건반은 넓게, 검은건반은 짧고 좁게 (롤 쪽에 붙임, 가로 롤의 마비꼬 방식은 왼쪽 끝). 음 칸은 반음마다 같다
  const k = v.pxPerKey;
  const along = (u: number) => (horizontal ? (v.edgePitch + 1 - u) * k : (u - v.edgePitch) * k);
  const strip = horizontal ? { x: 0, y: 0, w: v.keyboard, h: v.height } : { x: 0, y: v.height - v.keyboard, w: v.width, h: v.keyboard };
  g.fillStyle = o.css("--roll-white-key") || "#f4f5f7";
  g.fillRect(strip.x, strip.y, strip.w, strip.h);
  // 재생 중 울리는 건반: 높이 → 트랙 색 (음소거 트랙 제외)
  const lit = new Map<number, string>(o.heldKeys);
  if (o.lightKeys && head !== undefined) {
    // 솔로가 있으면 솔로 트랙만, 끄기 트랙과 v0 음은 빼고 (실제로 들리는 음만)
    const solo = s.tracks.some((tr) => tr.solo);
    for (const track of s.tracks) {
      if (track.mute || (solo && !track.solo)) continue;
      for (const n of track.notes) {
        const st = toFloat(n.start);
        if (n.vol > 0 && st <= head && head < st + toFloat(n.dur)) lit.set(n.pitch, o.colors?.get(track.id) ?? track.color);
      }
    }
  }
  for (const [p, color] of lit) {
    if (isBlackKey(p) || p < low - 1 || p > high + 1) continue;
    // 흰건반 칸: 옆이 검은건반이면 그 반 칸까지
    const a = along(isBlackKey(p - 1) ? p - 0.5 : p);
    const b = along(isBlackKey(p + 1) ? p + 1.5 : p + 1);
    g.fillStyle = color;
    if (horizontal) g.fillRect(0, Math.min(a, b), v.keyboard, Math.abs(b - a));
    else g.fillRect(Math.min(a, b), strip.y, Math.abs(b - a), v.keyboard);
  }
  g.fillStyle = o.css("--roll-key-line") || "#b9bec7";
  for (const u of whiteKeyEdges(low - 1, high)) {
    const a = along(u);
    if (horizontal) g.fillRect(0, a, v.keyboard, 1);
    else g.fillRect(a, strip.y, 1, v.keyboard);
  }
  const blackLen = v.keyboard * BLACK_KEY_LENGTH;
  const outside = horizontal && !!v.blackKeysOutside;
  g.fillStyle = "#2a2f3a";
  for (let p = low; p <= high; p++) {
    if (!isBlackKey(p)) continue;
    // 검은건반 폭은 칸의 80%, 칸 가운데에
    const a = Math.min(along(p), along(p + 1)) + k * 0.1;
    g.fillStyle = lit.get(p) ?? "#2a2f3a";
    if (horizontal) g.fillRect(outside ? 0 : v.keyboard - blackLen, a, blackLen, k * 0.8);
    else g.fillRect(a, strip.y, k * 0.8, blackLen);
  }
  // 음색 경계: 건반 띠의 검은건반 쪽 끝에 강조색 짧은 선 (흰건반 이름 글자를 가리지 않게 띠 절반만)
  if (zoneEdges.length > 0) {
    g.fillStyle = o.css("--accent");
    for (const p of zoneEdges) {
      const a = along(p);
      if (horizontal) g.fillRect(outside ? 0 : v.keyboard / 2, a - 1, v.keyboard / 2, 2);
      else g.fillRect(a - 1, strip.y, 2, v.keyboard / 2);
    }
  }
  g.fillStyle = line;
  if (horizontal) g.fillRect(v.keyboard - 1, 0, 1, v.height);
  else g.fillRect(0, strip.y, v.width, 1);
  g.font = KEY_NAME_FONT;
  // 드럼 소리 이름: 줄 가운데에 맞춘다. 소리가 나는 음은 모두 흰건반이라 검은건반과 겹치지 않는다. 세로 롤은 이름을 세워 적는다
  if (o.keyNames && k >= KIT_NAME_MIN_ROW) {
    g.textBaseline = "middle";
    for (const [p, name] of o.keyNames) {
      if (p < low || p > high) continue;
      const mid = along(p + 0.5) + 0.5;
      const on = lit.get(p);
      g.fillStyle = on && isDarkColor(on) ? "#fff" : "#333";
      if (horizontal) g.fillText(name, outside ? v.keyboard - g.measureText(name).width - KEY_NAME_PAD : KEY_NAME_PAD, mid);
      else {
        g.save();
        g.translate(mid, v.height - KEY_NAME_PAD);
        g.rotate(-Math.PI / 2);
        g.fillText(name, 0, 0);
        g.restore();
      }
    }
    g.textBaseline = "alphabetic";
  }
  g.fillStyle = "#555";
  for (let p = low; p <= high && !o.kitPitches && !o.keyNames; p++) {
    if (p % 12 !== 0) continue;
    const name = `o${octaveOf(p)}c`;
    // 이름은 흰건반이 넓게 보이는 쪽에 쓴다
    if (horizontal) g.fillText(name, outside ? v.keyboard - g.measureText(name).width - KEY_NAME_PAD : KEY_NAME_PAD, along(p) - 2);
    else g.fillText(`o${octaveOf(p)}`, along(p) + 1, v.height - 4);
  }

  if (o.lane) drawVolumeLane(g, { view: v, song: s, activeId, selected, colors: o.colors, range: profile.volume, css: o.css }, o.lane);
  if (o.lane && o.laneOpen && o.spans) drawLaneSpans(g, { view: v, items: o.lane.items, marks: o.spans, css: o.css, range: profile.volume });

  // 반복 구간은 시간 축을 따라 옅게 칠하고, 커서는 점선
  if (o.box) {
    // 고르기 상자: 두 모서리 음 칸을 감싸는 네모
    const b = o.box;
    const t0 = Math.min(b.t0, b.t1);
    const t1 = Math.max(b.t0, b.t1);
    const r0 = noteRect(v, t0, t1 - t0, b.p0);
    const r1 = noteRect(v, t0, t1 - t0, b.p1);
    const x = Math.min(r0.x, r1.x);
    const y = Math.min(r0.y, r1.y);
    const w = Math.max(r0.x + r0.w, r1.x + r1.w) - x;
    const h = Math.max(r0.y + r0.h, r1.y + r1.h) - y;
    g.fillStyle = o.css("--accent");
    g.globalAlpha = 0.12;
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
    g.strokeStyle = o.css("--accent");
    g.lineWidth = 1;
    g.setLineDash([4, 3]);
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.setLineDash([]);
  }
  if (range) {
    const a = timeToScreen(v, range[0]);
    const b = timeToScreen(v, range[1]);
    g.fillStyle = "rgba(127,127,255,0.14)";
    if (horizontal) g.fillRect(Math.min(a, b), 0, Math.abs(b - a), v.height);
    else g.fillRect(0, Math.min(a, b), v.width, Math.abs(b - a));
  }
  if (o.bands && o.bands.length > 0) {
    drawRecordBands(g, o.bands, { horizontal, at: (time) => timeToScreen(v, time), min: horizontal ? v.keyboard : 0, max: horizontal ? v.width : v.height - v.keyboard, edge: barBottom(v), font: Math.min(10, barFontSize(v)), css: o.css });
  }
  if (o.books && o.books.length > 0) drawBooks(g, o.books, { at: (time) => timeToScreen(v, time), horizontal, min: horizontal ? v.keyboard : 0, max: horizontal ? v.width : v.height - v.keyboard, from: o.ruler, to: horizontal ? v.height : v.width, css: o.css });
  if (cursorAt !== undefined) {
    const p = timeToScreen(v, cursorAt);
    g.strokeStyle = o.css("--accent");
    g.lineWidth = 1.5;
    g.setLineDash([5, 4]);
    g.beginPath();
    if (horizontal) {
      g.moveTo(p, 0);
      g.lineTo(p, v.height);
    } else {
      g.moveTo(0, p);
      g.lineTo(v.width, p);
    }
    g.stroke();
    g.setLineDash([]);
  }
  if (head !== undefined) drawTimeLine(head, o.css("--accent"), 2);
}

/**
 * 메모 줄 (작업 메모): 마디 번호 줄 위(세로 롤은 왼쪽) 한 줄에 메모만. 깃발과 글, 범위 메모는 범위만큼 띠,
 * 끝낸 메모는 흐리게, 넘치는 글은 말줄임 (memoLabels). 걸린 자리는 롤 전체에 옅은 점선 (이벤트 줄 메모와 같다)
 */
function drawMemoRow(g: CanvasRenderingContext2D, v: RollView, s: Song, o: RollDrawOptions): void {
  const horizontal = v.orientation === "horizontal";
  const size = memoRowSize(v);
  const color = o.css("--ev-memo");
  const font = memoFontSize(v);
  g.save();
  // 메모 줄과 마디 번호 줄 사이 경계
  g.fillStyle = o.css("--line");
  if (horizontal) g.fillRect(v.keyboard, size - 1, v.width - v.keyboard, 1);
  else g.fillRect(size - 1, 0, 1, v.height - v.keyboard);
  g.font = `bold ${font}px "D2Coding", ui-monospace, monospace`;
  const dragged = o.memoDrag?.label;
  const draw = (l: MemoLabel, p: number, dashed: boolean) => {
    // p: 지금 그리는 시간 자리 (끄는 중이면 놓을 자리). 글 칸·띠는 그만큼 옮긴다
    const shift = p - l.pos;
    g.fillStyle = color;
    g.strokeStyle = color;
    const alpha = g.globalAlpha;
    if (l.endPos !== undefined) {
      const a = l.pos + shift;
      const b = l.endPos + shift;
      g.globalAlpha = alpha * 0.45;
      if (horizontal) g.fillRect(Math.min(a, b), size - 4, Math.max(1, Math.abs(b - a)), 3);
      else g.fillRect(size - 4, Math.min(a, b), 3, Math.max(1, Math.abs(b - a)));
    }
    // 걸린 자리: 메모 줄 안은 진하게, 롤 쪽은 옅은 점선
    g.globalAlpha = alpha;
    if (horizontal) g.fillRect(p, 0, dashed ? 2 : 1, size);
    else g.fillRect(0, p, size, dashed ? 2 : 1);
    if (o.eventLines !== false) {
      g.globalAlpha = alpha * (dashed ? 1 : 0.5);
      g.lineWidth = dashed ? 2 : 1;
      g.setLineDash([3, 3]);
      g.beginPath();
      if (horizontal) {
        g.moveTo(p + 0.5, size);
        g.lineTo(p + 0.5, v.height);
      } else {
        g.moveTo(size, p + 0.5);
        g.lineTo(v.width, p + 0.5);
      }
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = alpha;
    }
    const x = horizontal ? l.x + shift : l.x;
    const y = horizontal ? l.y : l.y + shift;
    if (!dashed && o.pickedEvent?.kind === "marker" && o.pickedEvent.id === l.id) {
      g.globalAlpha = alpha * 0.22;
      g.fillRect(x - 1, y, l.w + 3, l.h);
      g.globalAlpha = alpha;
      g.lineWidth = 1;
      g.strokeRect(x - 0.5, y + 0.5, l.w + 2, l.h - 1);
    }
    // 주석에서 온 트랙 메모: 점만 그 트랙 색으로
    const part = memoDotSplit(l);
    if (part.dot) {
      g.fillStyle = (l.trackId && (o.colors?.get(l.trackId) ?? s.tracks.find((t) => t.id === l.trackId)?.color)) || color;
      g.fillText(TRACK_DOT, x, y + font);
      g.fillStyle = color;
    }
    g.fillText(part.rest, x + (part.dot ? g.measureText(part.prefix).width : 0), y + font);
  };
  g.beginPath();
  if (horizontal) g.rect(v.keyboard, 0, v.width - v.keyboard, v.height);
  else g.rect(0, 0, v.width, v.height - v.keyboard);
  g.clip();
  // 시간으로 거르지 않고 모두 그린다(자르기로 화면 밖은 안 보인다): 화면 앞쪽 밖에서 시작한 긴 글도 보이는 만큼 그려
  // 누르기(memoLabelAt)가 잡는 글 칸과 보이는 글 칸이 늘 같게
  for (const l of memoLabels(v, s.markers)) {
    const moving = dragged?.id === l.id;
    g.globalAlpha = moving ? 0.35 : l.done ? 0.4 : 1;
    draw(l, l.pos, false);
  }
  g.globalAlpha = 1;
  if (o.memoDrag) draw(o.memoDrag.label, timeToScreen(v, o.memoDrag.to), true);
  g.restore();
}
