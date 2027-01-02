import { add, barBounds, barsOfRange, cmp, firstBarNumber, positionToSeconds, rat, sub, toFloat, ZERO, type Note, type Rat, type Song } from "@mmlce/core";
import { isTouchWebKit } from "./audioHealth";
import { songEnd } from "./editNav";
import type { RollView } from "./roll";
import type { SceneFrame } from "./recordScene";

/**
 * "롤 녹화": 피아노롤(또는 타브) 영역만 재생하면서 그대로 영상 파일로 찍는다 (실시간 방식).
 * 화면에 안 보이는 녹화용 캔버스(고정 크기)에 프레임마다 그림 공급자(RecordSource)가 그리고,
 * canvas.captureStream + 소리 갈래(Engine.captureAudio)를 MediaRecorder에 넣는다.
 * 곡 자료는 건드리지 않는다 (History 길목과 무관). 이 파일은 셈과 녹화기만 갖고, 창·재생은 App이 맡는다
 */

/** 녹화 프레임 수(초당). 60은 크기가 두 배라 넣지 않는다 */
export const RECORD_FPS = 30;
/** 끝에 붙이는 소리 꼬리(초) */
export const RECORD_TAIL = 1.5;
/** "앞에 1초 여유 두기": 구간 첫 장면을 소리 없이 이만큼(초) 찍은 뒤 흐른다. 처음 잡은 값 (써 보고 고친다) */
export const RECORD_LEAD = 1;
/** 구간이 곡 가운데서 끝날 때 녹음 갈래의 원곡 소리를 구간 끝까지 줄여 끄는 길이(초). 처음 잡은 값 */
export const RECORD_REFERENCE_FADE = 0.3;
/** 화면이 넘길 때 재생선 앞에 남기는 몫 (화면 롤의 따라가기와 같다) */
const PAGE_LEAD = 0.1;

/** 출력 크기 */
export interface RecordSize {
  readonly id: "720p" | "1080p" | "720v" | "1080v";
  readonly width: number;
  readonly height: number;
}

export const RECORD_SIZES: readonly RecordSize[] = [
  { id: "720p", width: 1280, height: 720 },
  { id: "1080p", width: 1920, height: 1080 },
  // 세로 영상 (세로 롤의 떨어지는 음 영상)
  { id: "720v", width: 720, height: 1280 },
  { id: "1080v", width: 1080, height: 1920 },
];

export function recordSize(id: RecordSize["id"]): RecordSize {
  return RECORD_SIZES.find((s) => s.id === id) ?? RECORD_SIZES[0]!;
}

/** 영상 비트레이트(초당 비트). 실측 전 값: PC에서 재 본 뒤 굳힌다 (롤 그림은 단색 면이 많고, 배경 영상(실사)이 있으면 올린다) */
export function recordBitrate(size: RecordSize, withVideo: boolean): number {
  const big = Math.max(size.width, size.height) >= 1920;
  return (big ? 4_000_000 : 2_500_000) * (withVideo ? 1.5 : 1);
}

/** 소리 비트레이트 */
export const RECORD_AUDIO_BITRATE = 128_000;

/** 예상 파일 크기(바이트) */
export function recordBytes(seconds: number, size: RecordSize, withVideo: boolean): number {
  return Math.max(0, seconds) * ((recordBitrate(size, withVideo) + RECORD_AUDIO_BITRATE) / 8);
}

/** 녹화할 구간: 반복 구간·고른 마디·곡 전체 가운데 하나 (온음표 단위와 곡 초) */
export interface RecordSpan {
  readonly from: number;
  readonly to: number;
  /** 구간 끝 (분수 그대로, songUntil에 쓴다) */
  readonly end: Rat;
  readonly fromSeconds: number;
  readonly toSeconds: number;
  /** 반복 구간·고른 마디면 마디 [첫, 끝] (파일 이름에 쓴다). 곡 전체면 undefined */
  readonly bars: readonly [number, number] | undefined;
}

const asRat = (time: number): Rat => rat(Math.round(time * 960), 960);

/** 자리 한 쌍(분수)으로 구간을 만든다. 길이가 0 이하면 undefined */
function spanOf(song: Song, from: Rat, to: Rat, bars: readonly [number, number] | undefined): RecordSpan | undefined {
  if (!(cmp(to, from) > 0)) return undefined;
  const fromSeconds = positionToSeconds(song.tempo, from);
  const toSeconds = positionToSeconds(song.tempo, to);
  return { from: toFloat(from), to: toFloat(to), end: to, fromSeconds, toSeconds, bars };
}

/** 반복 구간이 있으면 그 구간, 없으면 곡 처음부터 끝까지 */
export function recordSpan(song: Song, loop: readonly [number, number] | undefined): RecordSpan | undefined {
  const range = loop && loop[1] > loop[0] ? loop : undefined;
  // 반복 구간은 화면이 쓰는 온음표 수(재생과 같은 960 격자로 읽는다), 곡 끝은 음 끝 분수 그대로
  if (!range) return spanOf(song, ZERO, songEnd(song.tracks), undefined);
  const from = asRat(range[0]);
  const to = asRat(range[1]);
  return spanOf(song, from, to, barsOfRange(song.timeSig, from, to));
}

/**
 * 녹화 창 "마디 고르기"에 쓸 마디 범위: 첫 마디 번호(못갖춘마디면 0)와 곡 끝(마지막 음 끝)이 든 마디 번호.
 * 빈 곡이면 undefined
 */
export function songBars(song: Song): { readonly min: number; readonly max: number } | undefined {
  const end = songEnd(song.tracks);
  if (!(cmp(end, ZERO) > 0)) return undefined;
  return { min: firstBarNumber(song.timeSig), max: barsOfRange(song.timeSig, ZERO, end)[1] };
}

/**
 * 고른 마디 [첫, 끝]의 구간: 첫 마디 처음부터 끝 마디 끝까지 (박자표에서 분수로 센다. 960 격자로 읽지 않는다).
 * 거꾸로 적으면 바꿔 읽고, 끝 마디가 곡 끝을 넘으면 곡 끝 마디로 낮춘다. 첫 마디가 곡 끝보다 뒤면(또는 빈 곡) undefined
 */
export function barsSpan(song: Song, bars: readonly [number, number]): RecordSpan | undefined {
  const range = songBars(song);
  if (!range || !bars.every(Number.isSafeInteger)) return undefined;
  const lo = Math.max(range.min, Math.min(bars[0], bars[1]));
  const hi = Math.min(range.max, Math.max(bars[0], bars[1]));
  if (lo > hi) return undefined;
  return spanOf(song, barBounds(song.timeSig, lo)[0], barBounds(song.timeSig, hi)[1], [lo, hi]);
}

/** 녹음 갈래의 원곡 소리를 구간 끝에서 줄여 끌지: 원곡을 넣고, 구간이 곡 끝(마지막 음 끝)보다 앞에서 끝날 때 */
export function fadesReference(song: Song, span: RecordSpan, withReference: boolean): boolean {
  return withReference && cmp(span.end, songEnd(song.tracks)) < 0;
}

/**
 * 녹화로 재생할 곡: 구간 끝(to) 뒤에 시작하는 음은 빼고, 끝을 넘는 음은 끝에서 자른다.
 * 재생 일정이 구간 뒤 음을 미리 넣어(출력 지연만큼 앞서) 녹화에 새어 들어가지 않게 한다.
 * 구간이 쉼표로 끝나면 재생이 마지막 음에서 일찍 끝나므로(원곡·배경 영상도 함께 멈춤), 소리 없는(v0) 음 하나만 든
 * 트랙을 더해 재생 길이를 구간 끝까지 늘린다. 곡 자료는 바꾸지 않고 새 곡을 돌려준다
 */
export const RECORD_END_TRACK = "__rollRecordEnd";

export function songUntil(song: Song, to: Rat): Song {
  const tracks = song.tracks.map((t) => ({
    ...t,
    notes: t.notes.flatMap((n) => {
      if (cmp(n.start, to) >= 0) return [];
      const room = sub(to, n.start);
      return [cmp(n.dur, room) > 0 ? { ...n, dur: room } : n];
    }),
  }));
  const anySolo = tracks.some((t) => t.solo);
  const heard = tracks.filter((t) => !t.mute && (!anySolo || t.solo));
  const last = heard.reduce<Rat>((end, t) => t.notes.reduce((e, n) => (cmp(add(n.start, n.dur), e) > 0 ? add(n.start, n.dur) : e), end), rat(0));
  const base = heard[0] ?? tracks[0];
  if (!base || cmp(last, to) >= 0) return { ...song, tracks };
  // 아주 짧은 소리 없는 음 (구간 끝 바로 앞). 소리 지점 하나를 쓰지만 켜기 일정은 만들지 않는다 (v0)
  const tick = rat(1, 960);
  const start = cmp(to, tick) > 0 ? sub(to, tick) : rat(0);
  const end: Note = { id: `${RECORD_END_TRACK}:n`, start, dur: sub(to, start), pitch: 60, vol: 0, tie: "none" };
  return { ...song, tracks: [...tracks, { ...base, id: RECORD_END_TRACK, name: RECORD_END_TRACK, notes: [end], mute: false, solo: anySolo }] };
}

/** 녹화 길이(초): (앞 여유 +) 구간 + 소리 꼬리 */
export function recordSeconds(span: Pick<RecordSpan, "fromSeconds" | "toSeconds">, lead = 0): number {
  return lead + span.toSeconds - span.fromSeconds + RECORD_TAIL;
}

/** 파일 형식: MP4(H.264+AAC)를 먼저, 없으면 WebM. 둘 다 없으면 undefined */
export interface RecordFormat {
  readonly mime: string;
  readonly ext: "mp4" | "webm";
}

const FORMATS: readonly RecordFormat[] = [
  { mime: "video/mp4;codecs=avc1.42E01F,mp4a.40.2", ext: "mp4" },
  { mime: "video/mp4;codecs=avc1,mp4a.40.2", ext: "mp4" },
  { mime: "video/mp4", ext: "mp4" },
  { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
  { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
  { mime: "video/webm", ext: "webm" },
];

export function pickRecordFormat(supported: (mime: string) => boolean): RecordFormat | undefined {
  for (const f of FORMATS) {
    try {
      if (supported(f.mime)) return f;
    } catch {
      // 모르는 형식 문자열에 예외를 던지는 브라우저
    }
  }
  return undefined;
}

/** 파일 이름: `곡이름.mp4`, 반복 구간·고른 마디면 `곡이름_12-24마디.mp4` (마디 글은 문구 함수가 만든다) */
export function recordFileName(base: string, ext: string, bars: readonly [number, number] | undefined, barsText: (from: number, to: number) => string): string {
  const safe = base.replace(/[\\/:*?"<>|]/g, "_");
  return bars ? `${safe}_${barsText(bars[0], bars[1])}.${ext}` : `${safe}.${ext}`;
}

/**
 * 녹화용 롤 보기: 지금 화면 보기의 음 축(음역·칸 크기)을 그대로 두고, 출력 크기 비율에 맞춰 시간 축 길이만 바꾼다.
 * 배율(scale)은 화면 1px이 출력 몇 px인지다. 음량 레인은 빼고(lane 0) 그 자리까지 음 칸이 된다
 */
export function recordView(screen: RollView, out: { readonly width: number; readonly height: number }): { view: RollView; scale: number } {
  const horizontal = screen.orientation === "horizontal";
  // 가로 롤은 음 축이 세로(화면 높이), 세로 롤은 가로(화면 폭)
  const scale = horizontal ? out.height / Math.max(1, screen.height) : out.width / Math.max(1, screen.width);
  const view: RollView = { ...screen, width: out.width / scale, height: out.height / scale, lane: 0 };
  return { view, scale };
}

/**
 * 녹화 화면의 시작 자리 (온음표 단위). flow면 늘 재생선 = 건반 선(흐르는 롤·건반에 맞춘 배경 영상),
 * 아니면 화면 롤처럼 재생선이 화면 끝(뒤 10%)에 닿거나 밖으로 나가면 한 쪽 넘긴다
 */
export function recordPageStart(start: number, head: number | undefined, span: number, flow: boolean): number {
  if (head === undefined) return start;
  if (flow) return Math.max(0, head);
  if (head < start || head > start + span - span * PAGE_LEAD) return Math.max(0, head - span * PAGE_LEAD);
  return start;
}

/** 이 브라우저에서 녹화할 수 있는지 (캔버스 캡처·MediaRecorder·소리 갈래) */
export function canRecordRoll(win: { MediaRecorder?: unknown; HTMLCanvasElement?: { prototype: object }; AudioContext?: { prototype: object } } = globalThis as never): boolean {
  return (
    typeof win.MediaRecorder === "function" &&
    !!win.HTMLCanvasElement &&
    "captureStream" in win.HTMLCanvasElement.prototype &&
    !!win.AudioContext &&
    "createMediaStreamDestination" in win.AudioContext.prototype
  );
}

/**
 * 롤 녹화 메뉴를 보일지: 녹화할 수 있는 브라우저일 때.
 * 아이패드·아이폰(WebKit)은 2D 캔버스 캡처가 멈추거나 검게 나온 전례가 있어 beta.8까지 숨겼다.
 * beta.9부터 기기 확인을 위해 시험으로 보이되 720p까지, 10분까지만 찍는다 (touchRecordTrial)
 */
export function rollRecordShown(): boolean {
  if (typeof navigator === "undefined") return false;
  return canRecordRoll();
}

/** 아이패드·아이폰(WebKit)에서 시험으로 찍는지 (크기·길이 한도를 건다) */
export function touchRecordTrial(): boolean {
  return typeof navigator !== "undefined" && isTouchWebKit(navigator.userAgent, navigator.maxTouchPoints ?? 0);
}

/** 아이패드·아이폰 시험 녹화의 가장 긴 길이(초). 실측 전 값: 기기 메모리에 영상 조각을 모으므로 짧게 둔다 */
export const TOUCH_RECORD_MAX_SECONDS = 600;

/** 고를 수 있는 출력 크기. 아이패드·아이폰 시험은 720p(가로·세로)만 */
export function recordSizesFor(trial: boolean): readonly RecordSize[] {
  return trial ? RECORD_SIZES.filter((s) => Math.max(s.width, s.height) <= 1280) : RECORD_SIZES;
}

/** 녹화용 캔버스에 한 장 그리는 것 (피아노롤·타브). head = 녹화 시계로 센 재생선 자리(온음표) */
export interface RecordSource {
  /**
   * head = 재생선 자리. frozen = 꼬리 (재생선은 구간 끝에 서 있고, 배경 영상은 마지막 장면을 쓴다).
   * frame = 녹화 시계에서 셈한 진행률·덮개 알파 (녹화 꾸미기의 다가가기·나타남·어두워짐). 없으면 움직임 없이 그린다
   */
  draw(g: CanvasRenderingContext2D, width: number, height: number, head: number | undefined, frozen?: boolean, frame?: SceneFrame): void;
  /** 배경 영상이나 배경 이미지(실사 그림)를 함께 그리는지 (비트레이트를 올린다) */
  readonly withVideo: boolean;
}

/** 녹화가 멈춘 까닭 */
export type RecordStop = "done" | "cancel" | "hidden" | "audio" | "error";

/**
 * 녹화기: 녹화용 캔버스 + 소리 스트림을 MediaRecorder로 묶는다. 프레임마다 draw()를 불러 주는 것은 부르는 쪽(App의 rAF)이다
 */
export class RollRecorder {
  readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private recorder: MediaRecorder | undefined;
  private chunks: Blob[] = [];
  private stream: MediaStream | undefined;
  private done: Promise<Blob> | undefined;
  /** 모은 바이트 (진행 표시·크기 확인용) */
  bytes = 0;

  constructor(
    readonly size: RecordSize,
    readonly format: RecordFormat,
    private readonly source: RecordSource,
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = size.width;
    this.canvas.height = size.height;
    const g = this.canvas.getContext("2d");
    if (!g) throw new Error("canvas 2d");
    this.g = g;
  }

  /** 한 장 그린다 */
  draw(head: number | undefined, frozen = false, frame?: SceneFrame): void {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.globalAlpha = 1;
    this.source.draw(this.g, this.size.width, this.size.height, head, frozen, frame);
  }

  /** 녹화를 시작한다. audio가 없으면 그림만. head = 첫 장의 재생선 자리 (구간 처음), frame = 첫 장의 꾸미기 시각 */
  start(audio: MediaStream | undefined, head: number, frame?: SceneFrame): void {
    // 첫 장을 그려 둔 뒤 캡처를 연다 (빈 첫 프레임이 들어가지 않게)
    this.draw(head, false, frame);
    const video = this.canvas.captureStream(RECORD_FPS);
    const tracks = [...video.getVideoTracks(), ...(audio?.getAudioTracks() ?? [])];
    const stream = new MediaStream(tracks);
    this.stream = stream;
    const recorder = new MediaRecorder(stream, {
      mimeType: this.format.mime,
      videoBitsPerSecond: recordBitrate(this.size, this.source.withVideo),
      ...(audio ? { audioBitsPerSecond: RECORD_AUDIO_BITRATE } : {}),
    });
    this.recorder = recorder;
    this.chunks = [];
    this.bytes = 0;
    this.done = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          this.chunks.push(e.data);
          this.bytes += e.data.size;
        }
      };
      recorder.onstop = () => resolve(new Blob(this.chunks, { type: this.format.mime.split(";")[0] ?? this.format.mime }));
      recorder.onerror = (e) => reject((e as unknown as { error?: unknown }).error ?? new Error("MediaRecorder"));
    });
    // 1초마다 조각을 받는다 (멈추면 그때까지가 남는다)
    recorder.start(1000);
  }

  /** 잠깐 멈춘다 (재생 준비 동안: 멈춘 화면·무음이 앞에 들어가지 않게) */
  pause(): void {
    if (this.recorder?.state === "recording") this.recorder.pause();
  }

  /** 멈춘 녹화를 잇는다 */
  resume(): void {
    if (this.recorder?.state === "paused") this.recorder.resume();
  }

  /** 멈추고 파일을 받는다 */
  async stop(): Promise<Blob | undefined> {
    const r = this.recorder;
    if (!r || !this.done) return undefined;
    if (r.state !== "inactive") r.stop();
    try {
      return await this.done;
    } finally {
      this.release();
    }
  }

  /** 버린다 (그만두기) */
  cancel(): void {
    const r = this.recorder;
    if (r) {
      r.ondataavailable = null;
      if (r.state !== "inactive") r.stop();
    }
    this.chunks = [];
    this.release();
  }

  private release(): void {
    for (const t of this.stream?.getVideoTracks() ?? []) t.stop();
    this.stream = undefined;
    this.recorder = undefined;
  }
}

/**
 * 브라우저가 파일을 만들 때 그림과 소리 사이에 넣는 고정 차이(초)를 메우는 상수. 녹화 시계에 더한다 (+면 그림이 앞선다).
 * 실측 전 값 0: PC Chrome에서 재 보고 1프레임(33ms)을 넘으면 여기 한 군데에만 넣는다
 */
export const RECORD_TRIM = 0;

/** 녹화 시계가 기준으로 삼는 재생 한 번: 구간 처음의 곡 시각(초)과, 그 자리가 소리 나기 시작한 오디오 시각(초) */
export interface CaptureRun {
  readonly from: number;
  readonly origin: number;
}

/**
 * 녹화 시계: 지금 녹음 갈래를 지나는 소리의 곡 시각(초). 갈래는 리미터 뒤라 리미터 지연만 뺀다.
 * 파일 속 소리는 스피커를 거치지 않으므로 기기 출력 지연·잰 지연·싱크 보정은 식에 없다.
 * 녹화는 늘 1배속·반복 없음이라 속도와 회차 접기도 없다. 자르지 않는다 (재생기가 끝나도 계속 흐른다)
 */
export function captureClock(run: CaptureRun, currentTime: number, limiterLag: number): number {
  return run.from + (currentTime - limiterLag - run.origin) + RECORD_TRIM;
}

/** 오디오 시계가 이만큼(ms, 벽시계) 늘지 않으면 소리가 끊긴 것으로 본다. 벽시계는 이 감시에만 쓴다 */
export const RECORD_STALL_MS = 2000;

/**
 * 녹화 한 번의 구간 (녹화 시계 값만으로 가른다):
 * lead = 앞머리(재생 준비·시작 늦춤·"앞에 1초 여유", 재생선을 구간 처음에), body = 본 구간(재생선 = 시계),
 * tail = 꼬리(구간 끝 뒤 RECORD_TAIL초, 재생선을 구간 끝에 세우고 배경 영상은 마지막 장면), end = 끝(녹화 멈춤).
 * seconds = 화면·녹화에 쓸 곡 시각, progress = 0-1
 */
export interface RecordPhase {
  readonly kind: "lead" | "body" | "tail" | "end";
  readonly seconds: number;
  readonly progress: number;
}

export function recordPhase(t: number | undefined, span: Pick<RecordSpan, "fromSeconds" | "toSeconds">): RecordPhase {
  const total = span.toSeconds - span.fromSeconds + RECORD_TAIL;
  const progress = t === undefined || !Number.isFinite(t) ? 0 : Math.min(1, Math.max(0, (t - span.fromSeconds) / total));
  if (t === undefined || !Number.isFinite(t) || t < span.fromSeconds) return { kind: "lead", seconds: span.fromSeconds, progress };
  if (t < span.toSeconds) return { kind: "body", seconds: t, progress };
  if (t < span.toSeconds + RECORD_TAIL) return { kind: "tail", seconds: span.toSeconds, progress };
  return { kind: "end", seconds: span.toSeconds, progress: 1 };
}

/**
 * 오디오 시계 멈춤 감시: 시계 값이 RECORD_STALL_MS 동안 늘지 않으면 true. wall = performance.now()(ms)
 */
export class StallWatch {
  private last: { readonly t: number; readonly wall: number } | undefined;

  stalled(t: number | undefined, wall: number): boolean {
    if (t === undefined || !Number.isFinite(t)) return false;
    if (!this.last || t > this.last.t) {
      this.last = { t, wall };
      return false;
    }
    return wall - this.last.wall >= RECORD_STALL_MS;
  }
}

/** 롤 녹화의 템포·박자·마커 표시: 롤 전체에 선 · 위 줄에만 · 숨기기 */
export type RecordEvents = "lines" | "row" | "off";
export const RECORD_EVENTS: readonly RecordEvents[] = ["lines", "row", "off"];

/** 롤 녹화에 넣을 편집 표시 (피아노롤만. 화면 보기는 바꾸지 않는다) */
export interface RecordMarks {
  /** 작업 메모(메모 줄·이벤트 줄 메모와 그 선)를 넣을지 */
  readonly memos: boolean;
  readonly events: RecordEvents;
  /** 화음 이름 줄을 넣을지 (화면에서 켰을 때만) */
  readonly chords: boolean;
}

/** 처음 값: 영상에는 작업 메모를 빼고, 템포 등은 위 줄에만 */
export const DEFAULT_MARKS: RecordMarks = { memos: false, events: "row", chords: false };

/** 기억해 둔 표시 값을 읽는다. 깨졌거나 없으면 처음 값 */
export function parseRecordMarks(raw: string | null): RecordMarks {
  try {
    const r: unknown = raw ? JSON.parse(raw) : undefined;
    if (typeof r !== "object" || r === null) return DEFAULT_MARKS;
    const o = r as Record<string, unknown>;
    return {
      memos: typeof o.memos === "boolean" ? o.memos : DEFAULT_MARKS.memos,
      events: RECORD_EVENTS.includes(o.events as RecordEvents) ? (o.events as RecordEvents) : DEFAULT_MARKS.events,
      chords: typeof o.chords === "boolean" ? o.chords : DEFAULT_MARKS.chords,
    };
  } catch {
    return DEFAULT_MARKS;
  }
}
