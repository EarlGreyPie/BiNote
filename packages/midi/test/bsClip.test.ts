import { describe, expect, it } from "vitest";
import { analyzeMidi, isClipLabel, parseClip, readSmf, writeSmf, type SmfEvent } from "../src/index.js";

const PPQ = 480;
const on = (tick: number, pitch: number): SmfEvent => ({ tick, type: "noteOn", channel: 0, pitch, velocity: 100 });
const off = (tick: number, pitch: number): SmfEvent => ({ tick, type: "noteOff", channel: 0, pitch });
const smf = (...tracks: SmfEvent[][]) => readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: tracks.map((events) => ({ events })) }));
const marker = (tick: number, text: string): SmfEvent => ({ tick, type: "marker", text });
const body = [on(0, 60), off(480, 60)];

describe("BS:clip 글 읽기", () => {
  it("src·start·end를 읽는다 (이름에 빈칸·한글·'start='이 있어도 마지막 start= 앞까지)", () => {
    expect(parseClip("BS:clip src=song.wav start=83.250 end=165.000")).toEqual({ src: "song.wav", start: 83.25, end: 165 });
    expect(parseClip("BS:clip src=내 노래 start=1 (live).mp3 start=0.500 end=2.000")).toEqual({ src: "내 노래 start=1 (live).mp3", start: 0.5, end: 2 });
    expect(parseClip("  BS:clip src=a.wav start=0.000 end=1.000  ")).toEqual({ src: "a.wav", start: 0, end: 1 });
  });

  it("숫자가 아니거나 start ≥ end면 버린다", () => {
    for (const bad of [
      "BS:clip src=a.wav start=abc end=2.000",
      "BS:clip src=a.wav start=-1.000 end=2.000",
      "BS:clip src=a.wav start=2.000 end=2.000",
      "BS:clip src=a.wav start=3.000 end=2.000",
      "BS:clip src=a.wav start=1.000",
      "BS:clip start=1.000 end=2.000",
      "BS:clip",
      "BS:clipper src=a.wav start=1.000 end=2.000",
    ]) expect(parseClip(bad), bad).toBeUndefined();
    expect(isClipLabel("BS:clip src=a.wav start=x end=y")).toBe(true);
    expect(isClipLabel("BS:clipper")).toBe(false);
    expect(isClipLabel("BS:pickup")).toBe(false);
  });
});

describe("BS:clip 마커가 든 MIDI 가져오기", () => {
  it("0의 구간 마커를 읽고 곡 마커로 옮기지 않는다 (BS:pickup과 함께여도)", () => {
    const a = analyzeMidi(smf([marker(0, "BS:clip src=원곡 1.wav start=83.250 end=165.000"), marker(0, "BS:pickup"), marker(960, "A")], body));
    expect(a.clip).toEqual({ src: "원곡 1.wav", start: 83.25, end: 165 });
    expect(a.markers?.map((m) => m.label)).toEqual(["A"]);
  });

  it("틀린 글은 마커를 버리고 보통 MIDI로 연다", () => {
    const a = analyzeMidi(smf([marker(0, "BS:clip src=a.wav start=5.000 end=1.000")], body));
    expect(a.clip).toBeUndefined();
    expect(a.markers).toBeUndefined();
    expect(a.parts[0]?.notes.length).toBe(1);
  });

  it("0이 아닌 자리의 구간 마커는 뜻이 없고 곡 마커에도 넣지 않는다", () => {
    const a = analyzeMidi(smf([marker(480, "BS:clip src=a.wav start=1.000 end=2.000")], body));
    expect(a.clip).toBeUndefined();
    expect(a.markers).toBeUndefined();
  });

  it("마커가 없으면 clip이 없다", () => {
    expect(analyzeMidi(smf([], body)).clip).toBeUndefined();
  });
});
