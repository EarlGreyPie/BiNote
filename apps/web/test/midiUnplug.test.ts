import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdsMidiPorts } from "../src/lib/midiInput";
import { MidiKeys } from "../src/lib/midiKeys.svelte";

/** MIDI 건반을 뽑을 때: 누르고 있던 건반·페달을 놓고, 윈도우 Chrome·Edge에서는 연결을 끊으면 장치도 놓는다 */

const EDGE = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36 Edg/156.0.0.0";
const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36";

type Input = { name: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null };
function keyboard() {
  const input: Input = { name: "건반", onmidimessage: null };
  const access = { inputs: new Map([["a", input]]), onstatechange: null as (() => void) | null };
  return {
    access,
    send: (...bytes: number[]) => input.onmidimessage?.({ data: new Uint8Array(bytes) }),
    unplug: () => {
      access.inputs = new Map();
      access.onstatechange?.();
    },
    plug: () => {
      access.inputs = new Map([["a", input]]);
      access.onstatechange?.();
    },
  };
}
function handlers() {
  return { previewOn: vi.fn(), previewOff: vi.fn(), chord: vi.fn(), unsupported: vi.fn(), askVelocity: async () => false };
}

beforeEach(() => {
  // Svelte 컴파일 없이 도는 시험이라 $state는 값을 그대로 돌려준다
  vi.stubGlobal("$state", (v: unknown) => v);
  vi.stubGlobal("localStorage", { getItem: () => "0", setItem: () => {} });
});
/** MIDI 접근 하나를 함께 쓰므로, 시험마다 연결을 모두 끊어야 다음 시험이 새로 얻는다 */
const made: MidiKeys[] = [];
function connectable(on: ConstructorParameters<typeof MidiKeys>[0]): MidiKeys {
  const keys = new MidiKeys(on);
  made.push(keys);
  return keys;
}
afterEach(() => {
  for (const keys of made.splice(0)) keys.stop();
  vi.unstubAllGlobals();
});

describe("건반을 뽑을 때", () => {
  const connect = async () => {
    const kb = keyboard();
    vi.stubGlobal("navigator", { platform: "Linux x86_64", userAgent: LINUX, requestMIDIAccess: async () => kb.access });
    const on = handlers();
    const keys = connectable(on);
    await keys.toggle();
    return { kb, on, keys };
  };

  it("누르고 있던 건반의 소리를 끄고 화음을 넣는다. 다시 꽂으면 새 음은 따로 들어간다", async () => {
    const { kb, on } = await connect();
    kb.send(0x90, 60, 90);
    kb.send(0x90, 64, 90);
    kb.unplug();
    expect(on.previewOff.mock.calls.flat().sort()).toEqual([60, 64]);
    expect(on.chord.mock.calls.map(([c]) => c.pitches)).toEqual([[60, 64]]);
    kb.plug();
    kb.send(0x90, 67, 90);
    kb.send(0x80, 67, 0);
    expect(on.chord.mock.calls.map(([c]) => c.pitches)).toEqual([[60, 64], [67]]);
  });

  it("페달을 밟고 있었어도 소리가 남지 않고, 녹음에는 페달 뗌과 건반 뗌을 알린다", async () => {
    const { kb, on, keys } = await connect();
    const heard: string[] = [];
    keys.capture = { on: (p) => heard.push(`on ${p}`), off: (p) => heard.push(`off ${p}`), pedal: (d) => heard.push(`pedal ${d}`) };
    kb.send(0xb0, 64, 127);
    kb.send(0x90, 60, 90);
    kb.unplug();
    expect(heard).toEqual(["pedal false", "pedal true", "on 60", "pedal false", "off 60"]);
    expect(on.previewOff).toHaveBeenCalledWith(60);
    expect(on.chord).not.toHaveBeenCalled();
  });
});

describe("윈도우 Chrome·Edge의 연결", () => {
  it("윈도우의 Chrome·Edge만 따로 다룬다", () => {
    expect(holdsMidiPorts("Win32", EDGE)).toBe(true);
    expect(holdsMidiPorts("Linux x86_64", LINUX)).toBe(false);
    expect(holdsMidiPorts("Win32", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0")).toBe(false);
  });

  const windows = (inner: () => Promise<unknown>, top = vi.fn()) => {
    const frame = { hidden: false, remove: vi.fn(), contentWindow: { navigator: { requestMIDIAccess: inner } } };
    vi.stubGlobal("document", { createElement: () => frame, body: { append: vi.fn() } });
    vi.stubGlobal("navigator", { platform: "Win32", userAgent: EDGE, requestMIDIAccess: top });
    return { frame, top };
  };

  it("숨은 iframe에서 연결하고, 끊으면 iframe을 지워 장치를 놓는다", async () => {
    const kb = keyboard();
    const { frame, top } = windows(async () => kb.access);
    const keys = connectable(handlers());
    await keys.toggle();
    expect(keys.status?.devices).toEqual(["건반"]);
    expect(frame.remove).not.toHaveBeenCalled();
    await keys.toggle();
    expect(frame.remove).toHaveBeenCalledOnce();
    expect(top).not.toHaveBeenCalled();
  });

  it("허용하지 않으면 다시 묻지 않고, 다른 까닭으로 실패하면 보통 방법으로 연결한다", async () => {
    const denied = windows(() => Promise.reject(Object.assign(new Error(), { name: "NotAllowedError" })));
    const on = handlers();
    await connectable(on).toggle();
    expect(on.unsupported).toHaveBeenCalledOnce();
    expect(denied.top).not.toHaveBeenCalled();
    expect(denied.frame.remove).toHaveBeenCalledOnce();

    const kb = keyboard();
    const other = windows(() => Promise.reject(new Error("frame")), vi.fn(async () => kb.access));
    const keys = connectable(handlers());
    await keys.toggle();
    expect(keys.status?.devices).toEqual(["건반"]);
    expect(other.frame.remove).toHaveBeenCalledOnce();
  });
});
