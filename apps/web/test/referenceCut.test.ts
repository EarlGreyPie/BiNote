import { describe, expect, it } from "vitest";
import {
  addGap,
  addSource,
  bakedOffset,
  bakedToSource,
  bakeProblem,
  clipsOf,
  createWav,
  decodeCutList,
  duplicateRow,
  encodeCutList,
  fadeFrames,
  fadeGain,
  finishWav,
  frameLayout,
  matchesSource,
  mixMatrix,
  moveRow,
  outputChannels,
  planLength,
  readCutList,
  removeSource,
  seamPlan,
  setClipEnd,
  setClipStart,
  setGapLength,
  sourceProblem,
  sourceToBaked,
  toInt16,
  writeClip,
  writeClipFloat,
  EMPTY_PLAN,
  type CutClip,
  type CutPlan,
  type CutSource,
} from "../src/lib/referenceCut";
import { MAX_CUT_ROWS, MAX_CUT_SOURCES, MOBILE_CUT_LIMITS, PC_CUT_LIMITS, referenceCutLimits } from "../src/lib/referenceCutLimits";

const A: CutSource = { id: "a", name: "A.mp3", duration: 10, channels: 2, size: 100, lastModified: 1 };
const B: CutSource = { id: "b", name: "B.wav", duration: 8, channels: 1, size: 200, lastModified: 2 };

function plan(...pieces: CutPlan["pieces"]): CutPlan {
  return { sources: [A, B], pieces };
}
const clip = (id: string, source: string, start: number, end: number): CutClip => ({ kind: "clip", id, source, start, end });

/** 1초 = rate 프레임, 값이 모두 v인 채널 */
function constant(rate: number, seconds: number, v: number, channels = 1): Float32Array[] {
  return Array.from({ length: channels }, () => new Float32Array(Math.round(rate * seconds)).fill(v));
}

describe("원곡 다듬기 목록", () => {
  it("원본을 더하면 전체가 한 조각이고, 같은 파일은 원본 하나에 조각만 는다", () => {
    let p = addSource(EMPTY_PLAN, A);
    p = addSource(p, { ...A, id: "a2" });
    expect(p.sources).toHaveLength(1);
    expect(p.pieces).toHaveLength(2);
    expect(p.pieces.every((x) => x.kind === "clip" && x.source === "a" && x.start === 0 && x.end === 10)).toBe(true);
    // 이름만 같은 다른 파일은 따로
    p = addSource(p, { ...A, id: "a3", size: 999 });
    expect(p.sources).toHaveLength(2);
  });

  it("원본을 빼면 그 조각도 빠지고 쉬는 구간은 남는다", () => {
    const p = removeSource(plan(clip("1", "a", 0, 1), { kind: "gap", id: "g", length: 1 }, clip("2", "b", 0, 1)), "a");
    expect(p.pieces.map((x) => x.id)).toEqual(["g", "2"]);
    expect(clipsOf(p, "b")).toBe(1);
  });

  it("순서 바꾸기·복제·쉬는 구간", () => {
    let p = plan(clip("1", "a", 0, 1), clip("2", "b", 0, 2));
    p = moveRow(p, 1, -1);
    expect(p.pieces.map((x) => x.id)).toEqual(["2", "1"]);
    expect(moveRow(p, 0, -1)).toBe(p);
    p = duplicateRow(p, 0);
    expect(p.pieces).toHaveLength(3);
    expect(p.pieces[1]).toMatchObject({ source: "b", start: 0, end: 2 });
    expect(p.pieces[1]!.id).not.toBe("2");
    p = addGap(p, 1.5, 1);
    expect(p.pieces[1]).toMatchObject({ kind: "gap", length: 1.5 });
    p = setGapLength(p, p.pieces[1]!.id, 999);
    expect(p.pieces[1]).toMatchObject({ length: 60 });
    p = setGapLength(p, p.pieces[1]!.id, 0);
    expect(p.pieces[1]).toMatchObject({ length: 0.1 });
  });

  it("시작·끝은 0.1초 간격에서 멈추고 원본 밖으로 나가지 않는다", () => {
    let p = plan(clip("1", "a", 2, 5));
    p = setClipStart(p, "1", 4.95);
    expect((p.pieces[0] as CutClip).start).toBeCloseTo(4.9);
    p = setClipStart(p, "1", -3);
    expect((p.pieces[0] as CutClip).start).toBe(0);
    p = setClipEnd(p, "1", 0.01);
    expect((p.pieces[0] as CutClip).end).toBeCloseTo(0.1);
    p = setClipEnd(p, "1", 100);
    expect((p.pieces[0] as CutClip).end).toBe(10);
  });
});

describe("한도", () => {
  it("기기마다 두 벌: PC 30분·1GB, 그 밖 10분·300MB", () => {
    expect(referenceCutLimits(true)).toBe(PC_CUT_LIMITS);
    expect(referenceCutLimits(false)).toBe(MOBILE_CUT_LIMITS);
    expect(MOBILE_CUT_LIMITS).toMatchObject({ sourceSeconds: 600, resultSeconds: 600, sourceBytes: 300 * 1024 * 1024 });
    expect(PC_CUT_LIMITS).toMatchObject({ sourceSeconds: 1800, resultSeconds: 1800, sourceBytes: 1024 * 1024 * 1024 });
  });

  it("원본 파일: 수·크기·길이 (길이를 모르면 크기만)", () => {
    const m = MOBILE_CUT_LIMITS;
    expect(sourceProblem(m, { bytes: 1, seconds: 60 }, MAX_CUT_SOURCES)).toBe("count");
    expect(sourceProblem(m, { bytes: 301 * 1024 * 1024, seconds: 60 }, 0)).toBe("bytes");
    expect(sourceProblem(m, { bytes: 1, seconds: 601 }, 0)).toBe("seconds");
    expect(sourceProblem(PC_CUT_LIMITS, { bytes: 1, seconds: 601 }, 0)).toBeUndefined();
    expect(sourceProblem(PC_CUT_LIMITS, { bytes: 1, seconds: 1801 }, 0)).toBe("seconds");
    expect(sourceProblem(PC_CUT_LIMITS, { bytes: 301 * 1024 * 1024 }, 0)).toBeUndefined();
    expect(sourceProblem(m, { bytes: 1, seconds: undefined }, 0)).toBeUndefined();
  });

  it("굽기: 조각 없음·쉬는 구간뿐·결과 길이·줄 수·원본 없음", () => {
    const ok = () => true;
    const m = MOBILE_CUT_LIMITS;
    expect(bakeProblem(EMPTY_PLAN, m, ok)).toBe("empty");
    expect(bakeProblem(plan({ kind: "gap", id: "g", length: 1 }), m, ok)).toBe("gapsOnly");
    const long = { sources: [{ ...A, duration: 700 }], pieces: [clip("1", "a", 0, 601)] };
    expect(bakeProblem(long, m, ok)).toBe("tooLong");
    expect(bakeProblem(long, PC_CUT_LIMITS, ok)).toBeUndefined();
    const many = plan(...Array.from({ length: MAX_CUT_ROWS + 1 }, (_, i) => clip(String(i), "a", 0, 0.1)));
    expect(bakeProblem(many, m, ok)).toBe("rows");
    expect(bakeProblem(plan(clip("1", "a", 0, 1)), m, () => false)).toBe("missing");
    const seven = { sources: Array.from({ length: MAX_CUT_SOURCES + 1 }, (_, i) => ({ ...A, id: `s${i}` })), pieces: [clip("1", "s0", 0, 1)] };
    expect(bakeProblem(seven, m, ok)).toBe("sources");
    expect(bakeProblem(plan(clip("1", "a", 0, 1)), m, ok)).toBeUndefined();
  });
});

describe("시간 표와 어긋남", () => {
  const p = plan(clip("1", "a", 2, 5), { kind: "gap", id: "g", length: 1 }, clip("2", "b", 1, 3));

  it("구운 시간 ↔ 원본 시간", () => {
    expect(planLength(p)).toBeCloseTo(6);
    expect(bakedToSource(p, 0)).toEqual({ source: "a", at: 2 });
    expect(bakedToSource(p, 3.5)).toEqual({ gap: true });
    expect(bakedToSource(p, 4.5)).toEqual({ source: "b", at: 1.5 });
    expect(bakedToSource(p, 6)).toBeUndefined();
    expect(sourceToBaked(p, "b", 2)).toBeCloseTo(5);
    expect(sourceToBaked(p, "a", 9)).toBeUndefined();
  });

  it("첫 조각이 지금 원곡이면 자른 앞 길이만큼 어긋남을 옮기고, 다른 파일이면 그대로", () => {
    const fromA = (s: string, at: number) => (s === "a" ? at : undefined);
    // 곡 0초에 원곡 0.5초(+500ms). 앞 2초를 자르면 -1.5초
    expect(bakedOffset(p, 0.5, fromA)).toBeCloseTo(-1.5);
    // 앞에 쉬는 구간 1초가 있으면 그만큼 늦게 온다
    expect(bakedOffset(addGap(p, 1, 0), 0.5, fromA)).toBeCloseTo(-0.5);
    expect(bakedOffset(p, 0.5, () => undefined)).toBe(0.5);
    // 지금 원곡이 이미 구운 소리이면 그 표로 옛 자리를 찾는다
    const again = plan(clip("3", "b", 1.5, 3));
    expect(bakedOffset(again, 0, (s, at) => sourceToBaked(p, s, at))).toBeCloseTo(-4.5);
  });

  it("맞닿은 두 조각 사이에 쉬는 구간이 있으면 뒤 조각의 시작은 뒤 조각 자리다", () => {
    // a 0-2, 쉼 1초, a 2-4로 구운 뒤, 앞 조각과 쉼을 빼고 a 2-4만 남긴다
    const base = plan(clip("1", "a", 0, 2), { kind: "gap", id: "g", length: 1 }, clip("2", "a", 2, 4));
    expect(sourceToBaked(base, "a", 2)).toBeCloseTo(3);
    // 품는 조각이 없을 때만 끝 자리에 맞춘다
    expect(sourceToBaked(base, "a", 4)).toBeCloseTo(5);
    const after = plan(clip("2", "a", 2, 4));
    expect(bakedOffset(after, 0, (s, at) => sourceToBaked(base, s, at))).toBeCloseTo(-3);
  });
});

describe("굽기", () => {
  const rate = 1000;

  it("페이드: 코사인 반쪽, 처음·마지막 프레임 0, 페이드 밖 1", () => {
    expect(fadeFrames(1000, 48000)).toBe(480);
    expect(fadeFrames(100, 48000)).toBe(50);
    expect(fadeGain(0, 100, 10)).toBe(0);
    expect(fadeGain(99, 100, 10)).toBe(0);
    expect(fadeGain(10, 100, 10)).toBe(1);
    expect(fadeGain(5, 100, 10)).toBeCloseTo(0.5);
    expect(fadeGain(5, 100, 0)).toBe(1);
  });

  it("구운 길이 = 조각 길이의 합 (샘플 단위), 이음매 양쪽이 0에서 만나고 페이드 밖은 원본과 같다", () => {
    const p = plan(clip("1", "a", 0.5, 1.2345), { kind: "gap", id: "g", length: 0.25 }, clip("2", "b", 0, 0.5));
    const layout = frameLayout(p, rate);
    expect(layout.total).toBe(Math.round(1.2345 * rate) - 500 + 250 + 500);
    expect(layout.pieces.reduce((s, x) => s + x.count, 0)).toBe(layout.total);
    expect(outputChannels(p)).toBe(2);
    const wav = createWav(layout.total, 2, rate);
    const srcA = constant(rate, 10, 0.5, 2);
    const srcB = constant(rate, 8, -0.25, 1);
    writeClip(wav.data, 2, layout.pieces[0]!, srcA, rate);
    writeClip(wav.data, 2, layout.pieces[2]!, srcB, rate);
    finishWav(wav);
    const first = layout.pieces[0]!;
    const third = layout.pieces[2]!;
    // 첫 조각의 마지막 프레임과 둘째 조각의 첫 프레임이 0
    expect(wav.data[(first.count - 1) * 2]).toBe(0);
    expect(wav.data[third.at * 2]).toBe(0);
    expect(wav.data[third.at * 2 + 1]).toBe(0);
    // 페이드 밖은 원본 그대로 (모노는 양쪽에)
    expect(wav.data[100 * 2]).toBe(toInt16(0.5));
    expect(wav.data[(third.at + 100) * 2]).toBe(toInt16(-0.25));
    expect(wav.data[(third.at + 100) * 2 + 1]).toBe(toInt16(-0.25));
    // 쉬는 구간은 0
    expect(wav.data[(layout.pieces[1]!.at + 100) * 2]).toBe(0);
    // 머리
    const view = new DataView(wav.buffer);
    expect(view.getUint32(40, true)).toBe(layout.total * 4);
    expect(view.getUint16(22, true)).toBe(2);
  });

  it("모두 모노면 모노, 5.1은 가운데 채널을 넣어 스테레오로 내린다", () => {
    expect(outputChannels({ sources: [B], pieces: [clip("1", "b", 0, 1)] })).toBe(1);
    const m = mixMatrix(6, 2);
    expect(m[0]).toContainEqual([2, Math.SQRT1_2]);
    expect(m[1]).toContainEqual([5, Math.SQRT1_2]);
    expect(mixMatrix(2, 2)).toEqual([[[0, 1]], [[1, 1]]]);
  });

  it("원본이 조금 짧게 풀려도 넘치지 않고 남는 자리는 0", () => {
    const p = { sources: [A], pieces: [clip("1", "a", 0, 1)] };
    const layout = frameLayout(p, rate);
    const wav = createWav(layout.total, 2, rate);
    writeClip(wav.data, 2, layout.pieces[0]!, constant(rate, 0.5, 0.5, 2), rate);
    expect(wav.data[(layout.total - 10) * 2]).toBe(0);
  });

  it("이음매 듣기: 앞 줄 끝 2초 + 뒤 줄 처음 2초", () => {
    const p = plan(clip("1", "a", 0, 10), { kind: "gap", id: "g", length: 5 }, clip("2", "b", 1, 8));
    expect(seamPlan(p, 1)!.pieces).toMatchObject([{ start: 8, end: 10 }, { length: 2 }]);
    expect(seamPlan(p, 2)!.pieces).toMatchObject([{ length: 2 }, { start: 1, end: 3 }]);
    expect(seamPlan(p, 0)).toBeUndefined();
    const layout = frameLayout(seamPlan(p, 1)!, rate);
    const out = [new Float32Array(layout.total), new Float32Array(layout.total)];
    writeClipFloat(out, layout.pieces[0]!, constant(rate, 10, 0.5, 2), rate);
    expect(out[0]![100]).toBeCloseTo(0.5);
    expect(out[0]![layout.pieces[0]!.count - 1]).toBe(0);
  });
});

describe("조각 목록 칸", () => {
  const p = plan(clip("1", "a", 0.5, 2.25), { kind: "gap", id: "g", length: 1.5 }, clip("2", "b", 0, 8));

  it("쓰고 읽으면 같다 (id만 새로)", () => {
    const back = decodeCutList(encodeCutList(p))!;
    expect(back.sources.map((s) => [s.name, s.duration])).toEqual([
      ["A.mp3", 10],
      ["B.wav", 8],
    ]);
    expect(back.pieces.map((x) => (x.kind === "gap" ? x.length : [back.sources.findIndex((s) => s.id === x.source), x.start, x.end]))).toEqual([[0, 0.5, 2.25], 1.5, [1, 0, 8]]);
  });

  it("깨진 칸·모르는 판은 무시한다", () => {
    const enc = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
    expect(decodeCutList(new TextEncoder().encode("{not json"))).toBeUndefined();
    expect(decodeCutList(enc({ v: 3, sources: [], pieces: [] }))).toBeUndefined();
    expect(decodeCutList(enc({ v: 1, sources: [{ name: "x", duration: 1 }], pieces: [{ s: 3, a: 0, b: 1 }] }))).toBeUndefined();
    expect(decodeCutList(enc({ v: 1, sources: [{ name: "x", duration: 1 }], pieces: [{ s: 0, a: 0.5, b: 2 }] }))).toBeUndefined();
    expect(decodeCutList(enc({ v: 1, sources: [{ name: "x", duration: -1 }], pieces: [] }))).toBeUndefined();
  });

  it("영상 원본 표시를 적고 읽는다. 표시가 없는 옛 목록(beta.4)은 이름의 확장자로 본다", () => {
    const enc = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
    const plan: CutPlan = { sources: [{ id: "v", name: "clip.MOV", duration: 3, video: true }, { id: "a", name: "song.mp3", duration: 3 }], pieces: [{ kind: "clip", id: "1", source: "v", start: 0, end: 1 }] };
    const back = decodeCutList(encodeCutList(plan))!;
    expect(back.sources.map((s) => s.video ?? false)).toEqual([true, false]);
    const old = decodeCutList(enc({ v: 1, app: "BiNote", sources: [{ name: "a.webm", duration: 2 }, { name: "b.wav", duration: 2 }], pieces: [{ s: 0, a: 0, b: 1 }] }))!;
    expect(old.sources.map((s) => s.video ?? false)).toEqual([true, false]);
  });

  it(".wav 끝의 칸을 필요한 곳만 읽어 찾는다", async () => {
    const list = encodeCutList(p);
    const wav = createWav(1001, 1, 1000, list);
    const bytes = new Uint8Array(wav.buffer);
    const reads: [number, number][] = [];
    const read = async (from: number, to: number) => {
      reads.push([from, to]);
      return bytes.slice(from, to);
    };
    const back = await readCutList(read, bytes.length);
    expect(back?.pieces).toHaveLength(3);
    // 소리 칸은 읽지 않는다
    expect(reads.every(([a, b]) => b - a <= list.length)).toBe(true);
    // RIFF 크기는 조각 목록 칸까지 센다
    expect(new DataView(wav.buffer).getUint32(4, true)).toBe(bytes.length - 8);
    // 칸이 없으면 undefined
    const plain = new Uint8Array(createWav(10, 1, 1000).buffer);
    expect(await readCutList(async (a, b) => plain.slice(a, b), plain.length)).toBeUndefined();
    expect(await readCutList(async (a, b) => new Uint8Array(16).slice(a, b), 16)).toBeUndefined();
  });

  it("다시 고른 파일은 이름이 같고 길이가 0.1초 안이면 그 원본", () => {
    expect(matchesSource(A, { name: "A.mp3", duration: 10.05 })).toBe(true);
    expect(matchesSource(A, { name: "A.mp3", duration: 10.5 })).toBe(false);
    expect(matchesSource(A, { name: "a.mp3", duration: 10 })).toBe(false);
  });
});

describe("마디선", () => {
  it("t120 4/4: 마디마다 2초, 어긋남만큼 밀리고 원곡 밖은 뺀다", async () => {
    const { referenceBarMarks } = await import("../src/lib/referenceCutBars");
    const { rat } = await import("@mmlce/core");
    const marks = referenceBarMarks({ tempo: [{ at: rat(0), bpm: 120 }], timeSig: [] }, 0.5, 7);
    expect(marks).toEqual([
      { bar: 1, at: 0.5 },
      { bar: 2, at: 2.5 },
      { bar: 3, at: 4.5 },
      { bar: 4, at: 6.5 },
    ]);
    // 원곡이 앞서면(음수) 원곡 0초 앞 마디는 뺀다
    expect(referenceBarMarks({ tempo: [{ at: rat(0), bpm: 120 }], timeSig: [] }, -3, 4)[0]).toEqual({ bar: 3, at: 1 });
  });
});
