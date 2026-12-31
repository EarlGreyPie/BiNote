import { afterEach, describe, expect, it, vi } from "vitest";
import { isMidiVoice, listenVoiceMap, midiVoices, packVoice, parseListenVoice, withMidi, type ListenVoices } from "../src/lib/listenVoice";
import { connectMidi, LOOP_PROBE, shareMidi, watchLoop } from "../src/lib/midiInput";

// MIDI 출력 (실험실 midiOut): 곡 파일의 외부 MIDI 값, 장치 함께 쓰기, 되돌아오는 포트
vi.stubGlobal("$state", Object.assign((v: unknown) => v, { raw: (v: unknown) => v }));
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
const { clampOffset, parseMidiOut } = await import("../src/lib/midiOut.svelte");

const LINUX = { platform: "Linux x86_64", userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/156.0.0.0" };
const EDGE = { platform: "Win32", userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/156.0.0.0 Edg/156.0.0.0" };
type Input = { name: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null };

afterEach(() => {
  watchLoop(undefined);
  vi.unstubAllGlobals();
});

describe("곡 파일의 외부 MIDI 값", () => {
  it("맞는 칸만 읽고, 틀린 칸은 자동이나 보내지 않음으로 둔다", () => {
    expect(parseListenVoice({ out: "midi" })).toEqual({ out: "midi" });
    expect(parseListenVoice({ out: "midi", channel: 16, program: 0, bankMsb: 1, bankLsb: 2, port: "내 신디" })).toEqual({ out: "midi", channel: 16, program: 0, bankMsb: 1, bankLsb: 2 });
    expect(parseListenVoice({ out: "midi", asWritten: true })).toEqual({ out: "midi", asWritten: true });
    expect(parseListenVoice({ out: "midi", asWritten: "yes" })).toEqual({ out: "midi" });
    expect(withMidi({ out: "midi", asWritten: true }, { channel: 10 })).toEqual({ out: "midi", channel: 10, asWritten: true });
    expect(withMidi({ out: "midi", asWritten: true }, { asWritten: undefined })).toEqual({ out: "midi" });
    expect(parseListenVoice({ out: "midi", channel: 0, program: 128, bankMsb: "1", bankLsb: 1.5 })).toEqual({ out: "midi" });
    expect(parseListenVoice({ out: "usb" })).toBeUndefined();
  });

  it("앱 소리 표에서는 빠지고, 지금 곡의 트랙만 곡 순서로 준다", () => {
    const map: ListenVoices = { b: { out: "midi", channel: 2 }, a: { out: "midi" }, gone: { out: "midi" }, p: { pack: "x.sf2", program: 0, name: "" } };
    expect(midiVoices(map, ["a", "p", "b"]).map(([id]) => id)).toEqual(["a", "b"]);
    const packs = [{ label: "x.sf2", instruments: [{ program: 0, name: "Piano" }], voices: [] }] as unknown as Parameters<typeof listenVoiceMap>[2];
    expect([...listenVoiceMap(map, ["a", "p", "b"], packs, false).keys()]).toEqual(["p"]);
    expect([isMidiVoice(map.a), packVoice(map.a), packVoice(map.p)]).toEqual([true, undefined, map.p]);
  });

  it("칸 하나를 바꾸고 비운다", () => {
    expect(withMidi({ out: "midi", channel: 3 }, { program: 33 })).toEqual({ out: "midi", channel: 3, program: 33 });
    expect(withMidi({ out: "midi", channel: 3 }, { channel: undefined })).toEqual({ out: "midi" });
  });
});

describe("이 기기의 설정", () => {
  it("망가진 값은 처음 값으로 읽고, 박자 값은 끝을 넘지 않는다", () => {
    const first = { on: false, port: undefined, split: "score", bendRange: 24, restrike: false, offsets: {}, skipFileNote: false };
    expect(parseMidiOut(null)).toEqual(first);
    expect(parseMidiOut("[1")).toEqual(first);
    expect(parseMidiOut(JSON.stringify({ on: 1, port: "", split: "x", bendRange: 7, offsets: { a: "3", b: 999 } }))).toEqual({ ...first, offsets: { b: 200 } });
    expect(parseMidiOut(JSON.stringify({ on: true, port: "P", split: "track", bendRange: 2, restrike: true, offsets: { P: -35.4 }, skipFileNote: true }))).toEqual({ on: true, port: "P", split: "track", bendRange: 2, restrike: true, offsets: { P: -35 }, skipFileNote: true });
    expect([clampOffset(Number.NaN), clampOffset(-500)]).toEqual([0, -200]);
  });
});

describe("장치 함께 쓰기", () => {
  it("건반과 출력이 접근 하나를 함께 쓰고, 둘 다 끊어야 놓는다. 장치가 바뀌면 둘 다 안다", async () => {
    const access = { inputs: new Map(), outputs: new Map(), onstatechange: null as (() => void) | null };
    const ask = vi.fn(async () => access);
    const frame = { hidden: false, contentWindow: { navigator: { requestMIDIAccess: ask }, performance: { timeOrigin: performance.timeOrigin + 5000 } }, remove: vi.fn() };
    vi.stubGlobal("navigator", { ...EDGE, requestMIDIAccess: vi.fn() });
    vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
    const [one, two] = [vi.fn(), vi.fn()];
    const [a, b] = await Promise.all([shareMidi(one), shareMidi(two)]);
    expect(ask).toHaveBeenCalledTimes(1);
    // 숨은 문서가 5초 늦게 생겼으므로, 이 화면의 시각에서 5초를 빼야 그 문서의 시각이다
    expect(a.shiftMs).toBeCloseTo(-5000, 3);
    access.onstatechange?.();
    expect([one.mock.calls.length, two.mock.calls.length]).toEqual([1, 1]);
    a.release();
    a.release();
    expect(frame.remove).not.toHaveBeenCalled();
    b.release();
    expect(frame.remove).toHaveBeenCalledTimes(1);
  });

  it("허용하지 않으면 다음에 다시 물을 수 있다", async () => {
    const ask = vi.fn().mockRejectedValueOnce(new Error("no")).mockResolvedValue({ inputs: new Map(), outputs: new Map(), onstatechange: null });
    vi.stubGlobal("navigator", { ...LINUX, requestMIDIAccess: ask });
    await expect(shareMidi(() => {})).rejects.toThrow();
    (await shareMidi(() => {})).release();
    expect(ask).toHaveBeenCalledTimes(2);
  });
});

describe("되돌아오는 포트", () => {
  it("입력에서 시험 신호가 돌아온 뒤에만 그 입력을 무시한다", async () => {
    const port = (name: string): Input => ({ name, onmidimessage: null });
    const [virtual, keys] = [port("가상 포트"), port("건반")];
    vi.stubGlobal("navigator", { ...LINUX, requestMIDIAccess: async () => ({ inputs: new Map([["v", virtual], ["k", keys]]), outputs: new Map(), onstatechange: null }) });
    const onNoteOn = vi.fn();
    const stop = await connectMidi({ onNoteOn, onNoteOff: () => {}, onDevices: () => {} });
    const send = (input: Input, bytes: readonly number[]) => input.onmidimessage?.({ data: new Uint8Array(bytes) });
    watchLoop("가상 포트");
    // 디지털 피아노처럼 건반이면서 출력인 장치: 돌아온 신호가 없으므로 그대로 받는다
    send(virtual, [0x90, 60, 80]);
    send(virtual, LOOP_PROBE);
    send(virtual, [0x90, 62, 80]);
    send(keys, [0x90, 64, 80]);
    expect(onNoteOn.mock.calls.map(([p]) => p)).toEqual([60, 64]);
    watchLoop(undefined);
    send(virtual, [0x90, 65, 80]);
    expect(onNoteOn.mock.calls.map(([p]) => p)).toEqual([60, 64, 65]);
    stop();
  });

  it("출력을 먼저 연결하고 건반 입력을 나중에 켜도, 그때 다시 보낸 신호로 되돌아오는 입력을 알아본다", async () => {
    const virtual: Input & { open?: () => Promise<void> } = { name: "가상 포트", onmidimessage: null };
    const keys: Input = { name: "건반", onmidimessage: null };
    let opened = false;
    virtual.open = async () => void (opened = true);
    // 보낸 것이 그대로 돌아오는 포트. 입력이 열리기 전에 보낸 것은 사라진다
    const loop = (bytes: readonly number[]) => opened && virtual.onmidimessage?.({ data: new Uint8Array(bytes) });
    const probe = vi.fn(() => void loop(LOOP_PROBE));
    watchLoop("가상 포트", probe);
    expect(probe).toHaveBeenCalledTimes(1);
    vi.stubGlobal("navigator", { ...LINUX, requestMIDIAccess: async () => ({ inputs: new Map([["v", virtual], ["k", keys]]), outputs: new Map(), onstatechange: null }) });
    const onNoteOn = vi.fn();
    const stop = await connectMidi({ onNoteOn, onNoteOff: () => {}, onDevices: () => {} });
    await vi.waitFor(() => expect(probe).toHaveBeenCalledTimes(2));
    loop([0x90, 60, 80]);
    keys.onmidimessage?.({ data: new Uint8Array([0x90, 64, 80]) });
    expect(onNoteOn.mock.calls.map(([p]) => p)).toEqual([64]);
    stop();
  });

  it("윈도우 MIDI 설정의 한 쌍처럼 A로 보낸 것이 이름이 다른 B로 돌아와도 B를 무시한다", async () => {
    const [a, b, keys]: Input[] = [{ name: "Loopback (A)", onmidimessage: null }, { name: "Loopback (B)", onmidimessage: null }, { name: "건반", onmidimessage: null }];
    vi.stubGlobal("navigator", { ...LINUX, requestMIDIAccess: async () => ({ inputs: new Map([["a", a!], ["b", b!], ["k", keys!]]), outputs: new Map(), onstatechange: null }) });
    const send = (input: Input, bytes: readonly number[]) => input.onmidimessage?.({ data: new Uint8Array(bytes) });
    const onNoteOn = vi.fn();
    const probe = vi.fn(() => send(b!, LOOP_PROBE));
    watchLoop("Loopback (A)", probe);
    const stop = await connectMidi({ onNoteOn, onNoteOff: () => {}, onDevices: () => {} });
    await vi.waitFor(() => expect(probe).toHaveBeenCalledTimes(2));
    send(b!, [0x90, 60, 80]);
    send(keys!, [0x90, 64, 80]);
    expect(onNoteOn.mock.calls.map(([p]) => p)).toEqual([64]);
    stop();
  });
});
