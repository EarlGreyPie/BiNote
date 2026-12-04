import { describe, expect, it } from "vitest";
import { rat, type Song } from "@mmlce/core";
import { newSong, parseTrackText } from "@mmlce/mml";
import type { RollView } from "../src/lib/roll";
import {
  canRecordRoll,
  captureClock,
  pickRecordFormat,
  recordBytes,
  recordFileName,
  recordPageStart,
  recordSeconds,
  recordSize,
  recordSpan,
  recordView,
  songUntil,
  recordPhase,
  RECORD_END_TRACK,
  RECORD_STALL_MS,
  RECORD_TAIL,
  RECORD_TRIM,
  StallWatch,
} from "../src/lib/rollRecord";

/** t120 4/4, c1 네 개 = 4마디(8초) */
function song(): Song {
  const s = newSong({ playerName: "피아노", trackName: "트랙 1" });
  return { ...s, tracks: s.tracks.map(({ mml: _mml, ...t }) => ({ ...t, notes: parseTrackText(t.id, { text: "o4 c1 d1 e1 f1" }).notes })) };
}

describe("롤 녹화 구간", () => {
  it("반복 구간이 없으면 곡 처음부터 마지막 음 끝까지", () => {
    const span = recordSpan(song(), undefined)!;
    expect(span.from).toBe(0);
    expect(span.to).toBe(4);
    expect(span.fromSeconds).toBeCloseTo(0);
    expect(span.toSeconds).toBeCloseTo(8);
    expect(span.bars).toBeUndefined();
    expect(recordSeconds(span)).toBeCloseTo(8 + RECORD_TAIL);
  });

  it("반복 구간이 있으면 그 구간과 마디 번호", () => {
    const span = recordSpan(song(), [1, 3])!;
    expect(span.fromSeconds).toBeCloseTo(2);
    expect(span.toSeconds).toBeCloseTo(6);
    expect(span.bars).toEqual([2, 3]);
  });

  it("길이 0인 구간·빈 곡은 찍지 않는다", () => {
    expect(recordSpan(song(), [2, 2])?.bars).toBeUndefined(); // 구간이 비면 곡 전체
    const empty = { ...song(), tracks: song().tracks.map((t) => ({ ...t, notes: [] })) };
    expect(recordSpan(empty, undefined)).toBeUndefined();
  });
});

describe("롤 녹화 재생 곡", () => {
  it("구간 끝 뒤에 시작하는 음은 빼고, 끝을 넘는 음은 끝에서 자른다. 원래 곡은 그대로", () => {
    const s = song();
    const cut = songUntil(s, rat(5, 2));
    expect(cut.tracks[0]!.notes.map((n) => [n.pitch, n.dur.n / n.dur.d])).toEqual([
      [60, 1],
      [62, 1],
      [64, 0.5],
    ]);
    expect(s.tracks[0]!.notes).toHaveLength(4);
    expect(songUntil(s, rat(4)).tracks[0]!.notes).toEqual(s.tracks[0]!.notes);
    expect(songUntil(s, rat(4)).tracks).toHaveLength(1);
  });

  it("구간이 쉼표로 끝나면 소리 없는 음 하나로 재생 길이를 구간 끝까지 늘린다", () => {
    const s = song();
    const cut = songUntil(s, rat(6));
    expect(cut.tracks).toHaveLength(2);
    const end = cut.tracks[1]!;
    expect(end.id).toBe(RECORD_END_TRACK);
    expect(end.notes).toHaveLength(1);
    expect(end.notes[0]!.vol).toBe(0);
    const n = end.notes[0]!;
    expect((n.start.n / n.start.d) + n.dur.n / n.dur.d).toBeCloseTo(6);
  });
});

describe("롤 녹화 파일", () => {
  it("이름: 곡 전체는 곡이름.mp4, 구간은 마디 글을 붙인다. 파일 이름에 못 쓰는 글자는 바꾼다", () => {
    const bars = (a: number, b: number) => `${a}-${b}마디`;
    expect(recordFileName("곡", "mp4", undefined, bars)).toBe("곡.mp4");
    expect(recordFileName("곡", "webm", [12, 24], bars)).toBe("곡_12-24마디.webm");
    expect(recordFileName("a/b:c", "mp4", undefined, bars)).toBe("a_b_c.mp4");
  });

  it("형식: MP4를 먼저 고르고, 없으면 WebM, 둘 다 없으면 undefined", () => {
    expect(pickRecordFormat((m) => m.startsWith("video/mp4"))?.ext).toBe("mp4");
    expect(pickRecordFormat((m) => m === "video/webm;codecs=vp9,opus")).toEqual({ mime: "video/webm;codecs=vp9,opus", ext: "webm" });
    expect(pickRecordFormat(() => false)).toBeUndefined();
    // 모르는 문자열에 예외를 던지는 브라우저도 다음 형식으로 넘어간다
    expect(pickRecordFormat((m) => (m.includes("avc1") ? (() => { throw new Error("x"); })() : m === "video/mp4"))?.mime).toBe("video/mp4");
  });

  it("예상 크기: 720p 1분 약 20MB, 1080p가 더 크고, 배경 영상이 있으면 더 크다", () => {
    const a = recordBytes(60, recordSize("720p"), false);
    expect(a / 1e6).toBeGreaterThan(18);
    expect(a / 1e6).toBeLessThan(21);
    expect(recordBytes(60, recordSize("1080p"), false)).toBeGreaterThan(a);
    expect(recordBytes(60, recordSize("720p"), true)).toBeGreaterThan(a);
    expect(recordBytes(-1, recordSize("720p"), false)).toBe(0);
  });
});

describe("롤 녹화 보기", () => {
  const screen: RollView = { orientation: "horizontal", width: 1000, height: 400, start: 2, pxPerWhole: 160, edgePitch: 84, pxPerKey: 12, keyboard: 44, lane: 60 };

  it("가로 롤은 화면 높이(음 축)를 출력 높이에 맞추고 시간 축 길이를 출력 비율로 바꾼다. 음량 레인은 뺀다", () => {
    const { view, scale } = recordView(screen, { width: 1280, height: 720 });
    expect(scale).toBeCloseTo(1.8);
    expect(view.height).toBeCloseTo(400);
    expect(view.width).toBeCloseTo(1280 / 1.8);
    expect(view.lane).toBe(0);
    expect(view.pxPerKey).toBe(12);
    expect(view.edgePitch).toBe(84);
  });

  it("세로 롤은 화면 폭(음 축)을 출력 폭에 맞춘다", () => {
    const { view, scale } = recordView({ ...screen, orientation: "vertical", width: 600, height: 900 }, { width: 1080, height: 1920 });
    expect(scale).toBeCloseTo(1.8);
    expect(view.width).toBeCloseTo(600);
    expect(view.height).toBeCloseTo(1920 / 1.8);
  });

  it("화면 넘김: 흐르기면 늘 재생선, 아니면 끝 10%에 닿을 때 넘긴다", () => {
    expect(recordPageStart(0, 3, 4, true)).toBe(3);
    expect(recordPageStart(0, 3, 4, false)).toBe(0);
    expect(recordPageStart(0, 3.7, 4, false)).toBeCloseTo(3.3);
    expect(recordPageStart(5, 1, 4, false)).toBeCloseTo(0.6);
    // 꼬리 동안(재생선 없음)은 그대로
    expect(recordPageStart(2, undefined, 4, false)).toBe(2);
  });
});

describe("롤 녹화 소리", () => {
  it("녹화 시계 = 구간 처음 + (오디오 시각 − 리미터 지연 − 시작 오디오 시각) + trim, 싱크 보정·기기 지연과 무관", () => {
    const limiter = 0.003;
    const run = { from: 12, origin: 5 };
    for (const syncMs of [-1000, -377, 0, 300, 1000]) {
      for (const device of [0, 0.2, 1.2]) {
        // 화면 재생선(들리는 시각)은 이 값들에 따라 달라지지만, 파일 속 소리(리미터 바로 뒤에서 뽑음)의 곡 시각은 같다
        const outputLag = device + limiter + syncMs / 1000;
        const audio = 7.5;
        const screen = run.from + (audio - outputLag - run.origin);
        const file = run.from + (audio - limiter - run.origin);
        expect(captureClock(run, audio, limiter)).toBeCloseTo(file + RECORD_TRIM, 9);
        if (syncMs !== 0 || device !== 0) expect(screen).not.toBeCloseTo(file, 3);
      }
    }
  });

  it("녹화 시계는 자르지 않는다: 구간 끝·재생기 끝을 지나도 계속 는다", () => {
    const run = { from: 0, origin: 1 };
    const values = [1, 4.9, 5.0, 5.5, 7, 30].map((t) => captureClock(run, t, 0.003));
    for (let i = 1; i < values.length; i++) expect(values[i]!).toBeGreaterThan(values[i - 1]!);
    expect(values.at(-1)).toBeCloseTo(29 - 0.003 + RECORD_TRIM);
  });

  it("녹화할 수 있는지: MediaRecorder·캔버스 캡처·소리 갈래가 모두 있어야", () => {
    const ok = { MediaRecorder: function () {}, HTMLCanvasElement: { prototype: { captureStream() {} } }, AudioContext: { prototype: { createMediaStreamDestination() {} } } };
    expect(canRecordRoll(ok)).toBe(true);
    expect(canRecordRoll({ ...ok, MediaRecorder: undefined })).toBe(false);
    expect(canRecordRoll({ ...ok, HTMLCanvasElement: { prototype: {} } })).toBe(false);
    expect(canRecordRoll({ ...ok, AudioContext: { prototype: {} } })).toBe(false);
  });
});

describe("롤 녹화 구간 표", () => {
  const span = { fromSeconds: 2, toSeconds: 6 };
  const total = 4 + RECORD_TAIL;

  it("앞머리: 시계가 없거나 구간 처음 전이면 재생선을 구간 처음에", () => {
    expect(recordPhase(undefined, span)).toEqual({ kind: "lead", seconds: 2, progress: 0 });
    expect(recordPhase(1.9, span)).toEqual({ kind: "lead", seconds: 2, progress: 0 });
    expect(recordPhase(-3, span)).toEqual({ kind: "lead", seconds: 2, progress: 0 });
    expect(recordPhase(Number.NaN, span).kind).toBe("lead");
  });

  it("본 구간: 구간 처음부터 끝 바로 앞까지 재생선 = 시계", () => {
    expect(recordPhase(2, span)).toEqual({ kind: "body", seconds: 2, progress: 0 });
    expect(recordPhase(4, span)).toMatchObject({ kind: "body", seconds: 4 });
    expect(recordPhase(4, span).progress).toBeCloseTo(2 / total);
    expect(recordPhase(5.999, span)).toMatchObject({ kind: "body", seconds: 5.999 });
  });

  it("꼬리: 구간 끝부터 1.5초 동안 재생선을 구간 끝에 세운다", () => {
    expect(recordPhase(6, span)).toMatchObject({ kind: "tail", seconds: 6 });
    expect(recordPhase(6 + RECORD_TAIL - 0.001, span)).toMatchObject({ kind: "tail", seconds: 6 });
    expect(recordPhase(7, span).progress).toBeCloseTo(5 / total);
  });

  it("끝: 구간 끝 + 꼬리부터", () => {
    expect(recordPhase(6 + RECORD_TAIL, span)).toEqual({ kind: "end", seconds: 6, progress: 1 });
    expect(recordPhase(100, span)).toEqual({ kind: "end", seconds: 6, progress: 1 });
  });

  it("Codex 지적 1의 예(4초 구간): 마지막 0.4초 동안에도 재생선이 시계를 따라 나아가 구간 끝에 닿는다", () => {
    const s4 = { fromSeconds: 0, toSeconds: 4 };
    const shown = [3.6, 3.7, 3.8, 3.9, 3.99].map((t) => recordPhase(t, s4).seconds);
    for (let i = 1; i < shown.length; i++) expect(shown[i]!).toBeGreaterThan(shown[i - 1]!);
    expect(recordPhase(4, s4)).toMatchObject({ kind: "tail", seconds: 4 });
  });
});

describe("롤 녹화 시계 멈춤 감시", () => {
  it("시계 값이 벽시계 2초 동안 늘지 않으면 멈춤", () => {
    const w = new StallWatch();
    expect(w.stalled(undefined, 0)).toBe(false);
    expect(w.stalled(1, 0)).toBe(false);
    expect(w.stalled(1, RECORD_STALL_MS - 1)).toBe(false);
    expect(w.stalled(1.01, RECORD_STALL_MS - 1)).toBe(false);
    expect(w.stalled(1.01, 2 * RECORD_STALL_MS - 2)).toBe(false);
    expect(w.stalled(1.01, 2 * RECORD_STALL_MS - 1)).toBe(true);
  });
});
