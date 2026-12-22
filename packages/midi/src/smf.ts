/**
 * 표준 MIDI 파일(SMF) 읽기·쓰기. 가져오기에 필요한 이벤트만 다룬다:
 * 음 켜기·끄기, 프로그램 변경, 컨트롤(서스테인 등), 템포, 박자, 트랙 이름, 마커, 텍스트.
 * 시간은 파일의 tick 그대로 둔다(분수 변환은 가져오기 단계에서).
 */
export type SmfEvent =
  | { readonly tick: number; readonly type: "noteOn"; readonly channel: number; readonly pitch: number; readonly velocity: number }
  | { readonly tick: number; readonly type: "noteOff"; readonly channel: number; readonly pitch: number }
  | { readonly tick: number; readonly type: "program"; readonly channel: number; readonly program: number }
  | { readonly tick: number; readonly type: "control"; readonly channel: number; readonly control: number; readonly value: number }
  /** 4분음표 하나의 마이크로초 */
  | { readonly tick: number; readonly type: "tempo"; readonly usPerQuarter: number }
  | { readonly tick: number; readonly type: "timeSig"; readonly beats: number; readonly unit: number }
  /** 조표 (FF 59). fifths = 올림표 개수(내림표면 음수), minor = 단조 */
  | { readonly tick: number; readonly type: "keySig"; readonly fifths: number; readonly minor: boolean }
  | { readonly tick: number; readonly type: "name"; readonly text: string }
  /** 마커 (FF 06). 곡 마커로 가져온다 */
  | { readonly tick: number; readonly type: "marker"; readonly text: string }
  /** 텍스트 (FF 01). 곡에는 옮기지 않고, 0번 트랙의 약속 글(Basic Scriptor 상태 글 kind=variable 등)만 읽는다 */
  | { readonly tick: number; readonly type: "text"; readonly text: string }
  /** 피치 벤드 (-8192-8191). 가져오지 않고 개수만 알린다 */
  | { readonly tick: number; readonly type: "bend"; readonly channel: number; readonly value: number };

export interface SmfTrack {
  readonly events: SmfEvent[];
  /** End-of-Track 이벤트의 tick. 끝 음 없이 길게 이어지는 페달 음을 여기서 닫는다 */
  readonly endTick?: number;
}

export interface Smf {
  readonly format: number;
  /** 4분음표 하나의 tick 수 */
  readonly ppq: number;
  readonly tracks: SmfTrack[];
}

/** 읽을 수 없는 MIDI. code는 화면 글(diag.smf-*)을 고르는 열쇠 */
export type SmfErrorCode = "smf-not-midi" | "smf-header" | "smf-format" | "smf-no-tracks" | "smf-smpte" | "smf-ppq-zero" | "smf-truncated" | "smf-broken";

export class SmfError extends Error {
  constructor(
    readonly code: SmfErrorCode,
    readonly params: Readonly<Record<string, string | number>> = {},
    message: string = code,
  ) {
    super(message);
    this.name = "SmfError";
  }
}

export function readSmf(bytes: Uint8Array): Smf {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 0;
  const tag = () => String.fromCharCode(...bytes.subarray(pos, pos + 4));
  if (bytes.length < 14 || tag() !== "MThd") throw new SmfError("smf-not-midi", {}, "MIDI 파일이 아닙니다");
  const headerLength = view.getUint32(4);
  if (headerLength < 6 || 8 + headerLength > bytes.length) throw new SmfError("smf-header", {}, "MIDI 머리 길이가 맞지 않습니다");
  const format = view.getUint16(8);
  if (format > 2) throw new SmfError("smf-format", { format }, `읽을 수 없는 MIDI 형식입니다: ${format}`);
  const count = view.getUint16(10);
  if (count === 0) throw new SmfError("smf-no-tracks", {}, "MIDI 트랙이 없습니다");
  const division = view.getUint16(12);
  // SMPTE 시간 단위(최상위 비트)는 드물어서 받지 않는다
  if (division & 0x8000) throw new SmfError("smf-smpte", {}, "SMPTE 시간 단위 MIDI는 읽을 수 없습니다");
  // 4분음표 하나의 tick 수가 0이면 위치를 셀 수 없다
  if (division === 0) throw new SmfError("smf-ppq-zero", {}, "MIDI 머리의 박 단위(PPQ)가 0입니다");
  pos = 8 + headerLength;

  const tracks: SmfTrack[] = [];
  while (tracks.length < count) {
    // 트랙 수를 실제보다 크게 적은 파일이 있다. 청크 경계에서 깔끔히 끝났으면 있는 트랙만 읽는다
    if (pos === bytes.length && tracks.length > 0) break;
    if (pos + 8 > bytes.length) throw new SmfError("smf-truncated", { track: tracks.length + 1 }, `MIDI 파일이 잘렸습니다: 트랙 ${count}개 가운데 ${tracks.length}개만 있습니다`);
    const name = tag();
    const length = view.getUint32(pos + 4);
    const start = pos + 8;
    const end = start + length;
    if (end > bytes.length) throw new SmfError("smf-truncated", { track: tracks.length + 1 }, `MIDI 파일이 잘렸습니다: ${tracks.length + 1}번째 트랙이 파일 끝을 넘습니다`);
    pos = end;
    // 모르는 청크는 건너뛴다 (표준이 허용한다)
    if (name !== "MTrk") continue;
    tracks.push(readTrack(bytes, start, end, tracks.length + 1));
  }
  return { format, ppq: division, tracks };
}

function readTrack(bytes: Uint8Array, start: number, end: number, index: number): SmfTrack {
  const events: SmfEvent[] = [];
  let pos = start;
  let tick = 0;
  let running = 0;
  const broken = (what: string): never => {
    throw new SmfError("smf-broken", { track: index }, `MIDI 파일이 깨졌습니다: ${index}번째 트랙의 ${what}`);
  };
  /** 남은 바이트가 n개 이상인지. 모자라면 까닭을 말하고 멈춘다 (없는 바이트를 0으로 읽어 가짜 음을 만들지 않게) */
  const need = (n: number, what: string) => {
    if (pos + n > end) broken(what);
  };
  const vlq = (what: string) => {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      need(1, what);
      const b = bytes[pos++]!;
      value = value * 128 + (b & 0x7f);
      if (!(b & 0x80)) return value;
    }
    return broken(what);
  };
  const text = (from: number, length: number) => {
    const raw = bytes.subarray(from, from + length);
    // 트랙 이름은 Shift-JIS·CP949 등 제각각이라, UTF-8로 안 읽히면 latin1로 둔다
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(raw);
    } catch {
      return new TextDecoder("latin1").decode(raw);
    }
  };

  while (pos < end) {
    tick += vlq("시간 간격");
    need(1, "이벤트");
    let status = bytes[pos]!;
    if (status & 0x80) pos++;
    else if (running) status = running; // 러닝 스테이터스
    else broken("첫 이벤트 상태 바이트");
    if (status === 0xff) {
      need(1, "메타 이벤트");
      const type = bytes[pos++]!;
      const length = vlq("메타 이벤트 길이");
      need(length, "메타 이벤트 데이터");
      const data = pos;
      pos += length;
      if (type === 0x2f) return { events, endTick: tick };
      if (type === 0x51 && length >= 3) {
        events.push({ tick, type: "tempo", usPerQuarter: (bytes[data]! << 16) | (bytes[data + 1]! << 8) | bytes[data + 2]! });
      } else if (type === 0x58 && length >= 2) {
        events.push({ tick, type: "timeSig", beats: bytes[data]!, unit: 2 ** bytes[data + 1]! });
      } else if (type === 0x59 && length >= 2) {
        const sf = bytes[data]!;
        events.push({ tick, type: "keySig", fifths: sf > 127 ? sf - 256 : sf, minor: bytes[data + 1] === 1 });
      } else if (type === 0x03) {
        events.push({ tick, type: "name", text: text(data, length) });
      } else if (type === 0x06) {
        events.push({ tick, type: "marker", text: text(data, length) });
      } else if (type === 0x01) {
        events.push({ tick, type: "text", text: text(data, length) });
      }
      continue;
    }
    if (status === 0xf0 || status === 0xf7) {
      // 길이를 먼저 읽어야 길이 필드 자체를 건너뛴 만큼이 반영된다
      const length = vlq("SysEx 길이");
      need(length, "SysEx 데이터");
      pos += length;
      continue;
    }
    // 그 밖의 시스템 메시지(F1-FE)는 SMF에 나오면 안 된다. 길이를 모르므로 더 읽을 수 없다
    if (status > 0xf0) broken(`알 수 없는 상태 바이트 ${status.toString(16)}`);
    running = status;
    const kind = status & 0xf0;
    const channel = status & 0x0f;
    const twoBytes = kind !== 0xc0 && kind !== 0xd0;
    need(twoBytes ? 2 : 1, "음 이벤트 데이터");
    const a = bytes[pos++]! & 0x7f;
    const b = twoBytes ? bytes[pos++]! & 0x7f : 0;
    if (kind === 0x90 && b > 0) events.push({ tick, type: "noteOn", channel, pitch: a, velocity: b });
    else if (kind === 0x80 || kind === 0x90) events.push({ tick, type: "noteOff", channel, pitch: a });
    else if (kind === 0xc0) events.push({ tick, type: "program", channel, program: a });
    else if (kind === 0xb0) events.push({ tick, type: "control", channel, control: a, value: b });
    // 피치 벤드는 가져오지 않지만 몇 개인지 알리려고 남긴다 (-8192-8191)
    else if (kind === 0xe0) events.push({ tick, type: "bend", channel, value: ((b << 7) | a) - 8192 });
  }
  return { events, endTick: tick };
}

/** SMF 형식 1로 쓴다. 같은 tick의 이벤트는 끄기를 먼저 둔다 */
export function writeSmf(smf: Smf): Uint8Array {
  const out: number[] = [];
  const u32 = (v: number) => out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  const u16 = (v: number) => out.push((v >>> 8) & 255, v & 255);
  out.push(..."MThd".split("").map((c) => c.charCodeAt(0)));
  u32(6);
  u16(smf.tracks.length > 1 ? 1 : smf.format);
  u16(smf.tracks.length);
  u16(smf.ppq);
  for (const track of smf.tracks) {
    const body = encodeTrack(track.events, track.endTick);
    out.push(..."MTrk".split("").map((c) => c.charCodeAt(0)));
    u32(body.length);
    for (const b of body) out.push(b);
  }
  return Uint8Array.from(out);
}

const ORDER: Record<SmfEvent["type"], number> = { name: 0, text: 0, tempo: 1, timeSig: 2, keySig: 3, marker: 4, program: 5, control: 6, bend: 7, noteOff: 8, noteOn: 9 };

/** 트랙 하나를 바이트로. End-of-Track은 endTick에 둔다 (마지막 이벤트보다 앞이면 마지막 이벤트 자리) */
function encodeTrack(events: readonly SmfEvent[], endTick = 0): number[] {
  const out: number[] = [];
  const vlq = (v: number) => {
    const bytes = [v & 0x7f];
    while ((v >>= 7) > 0) bytes.unshift((v & 0x7f) | 0x80);
    out.push(...bytes);
  };
  const sorted = [...events].sort((a, b) => a.tick - b.tick || ORDER[a.type] - ORDER[b.type]);
  let last = 0;
  for (const e of sorted) {
    vlq(e.tick - last);
    last = e.tick;
    switch (e.type) {
      case "noteOn":
        out.push(0x90 | e.channel, e.pitch, e.velocity);
        break;
      case "noteOff":
        out.push(0x80 | e.channel, e.pitch, 0);
        break;
      case "program":
        out.push(0xc0 | e.channel, e.program);
        break;
      case "control":
        out.push(0xb0 | e.channel, e.control, e.value);
        break;
      case "bend": {
        const v = Math.max(0, Math.min(16383, e.value + 8192));
        out.push(0xe0 | e.channel, v & 0x7f, v >> 7);
        break;
      }
      case "tempo":
        out.push(0xff, 0x51, 3, (e.usPerQuarter >> 16) & 255, (e.usPerQuarter >> 8) & 255, e.usPerQuarter & 255);
        break;
      case "timeSig":
        out.push(0xff, 0x58, 4, e.beats, Math.round(Math.log2(e.unit)), 24, 8);
        break;
      case "keySig":
        out.push(0xff, 0x59, 2, (Math.max(-7, Math.min(7, Math.round(e.fifths))) + 256) & 255, e.minor ? 1 : 0);
        break;
      case "name":
      case "text":
      case "marker": {
        const text = new TextEncoder().encode(e.text);
        out.push(0xff, e.type === "name" ? 0x03 : e.type === "text" ? 0x01 : 0x06);
        vlq(text.length);
        out.push(...text);
        break;
      }
    }
  }
  vlq(Math.max(0, Math.round(endTick) - last));
  out.push(0xff, 0x2f, 0);
  return out;
}
