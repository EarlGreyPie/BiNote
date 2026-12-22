import { describe, expect, it } from "vitest";
import { clipKeepsReference, clipOffsetMs, clipSeconds, planClipFit } from "../src/lib/bsClipFit";

const clip = { src: "원곡.wav", start: 83.25, end: 165 };

describe("BS 구간 마커로 원곡 맞추기", () => {
  it("구간 시작 초가 원곡 어긋남(원곡이 늦으면 +)이 된다", () => {
    expect(clipOffsetMs(clip)).toBe(83250);
    expect(clipOffsetMs({ src: "a", start: 0.0005, end: 1 })).toBe(1);
    expect(clipSeconds(83.25)).toBe("83.25");
    expect(clipSeconds(165)).toBe("165");
  });

  it("열린 원곡 이름이 같으면 바로 맞춘다", () => {
    expect(planClipFit(clip, { name: "원곡.wav", volume: 0.5 }, false)).toEqual({ kind: "apply", offsetMs: 83250 });
  });

  it("열린 원곡을 받아 적은 곡이면 이름이 달라도 바로 맞춘다", () => {
    expect(planClipFit(clip, { name: "다른.mp3", volume: 0.5 }, true)).toEqual({ kind: "apply", offsetMs: 83250 });
  });

  it("원곡이 없거나 이름이 다르면 맞춤값으로 적어 둔다 (열린 원곡 소리 크기는 지킨다)", () => {
    expect(planClipFit(clip, undefined, false)).toEqual({ kind: "wait", fit: { name: "원곡.wav", offsetMs: 83250, volume: 0.8 } });
    expect(planClipFit(clip, { name: "다른.mp3", volume: 0.5 }, false)).toEqual({ kind: "wait", fit: { name: "원곡.wav", offsetMs: 83250, volume: 0.5 } });
    // 이름 없는 마커는 같은 이름으로 치지 않는다
    expect(planClipFit({ ...clip, src: "" }, { name: "", volume: 0.5 }, false).kind).toBe("wait");
  });

  it("구간 마커의 원본이 열린 원곡이면 새 곡을 열어도 그 원곡을 둔다 (다른 이름·빈 이름·마커 없음은 닫는다)", () => {
    expect(clipKeepsReference(clip, "원곡.wav")).toBe("원곡.wav");
    expect(clipKeepsReference(clip, "다른.mp3")).toBeUndefined();
    expect(clipKeepsReference(clip, undefined)).toBeUndefined();
    expect(clipKeepsReference({ ...clip, src: "" }, "")).toBeUndefined();
    expect(clipKeepsReference(undefined, "원곡.wav")).toBeUndefined();
  });
});
