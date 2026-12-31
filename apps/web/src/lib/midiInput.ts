import { PRESET_BINDINGS, scopedCommand, STEP_LENGTHS, type Bindings, type CommandId, type StepLength } from "./keymap";
import { songJoins, add, cmp, noteBefore, placeNote, rat, type Note, type Rat, type Song } from "@mmlce/core";
import type { ScoreGroup } from "./scores";

/**
 * MIDI 건반으로 음 넣기(스텝 입력). 동시에 누른 건반은 화음 하나로 모아,
 * 높은 음부터 고른 트랙과 같은 악보의 다음 트랙들에 하나씩 넣는다(트랙은 한 번에 한 음, 모자라면 트랙을 더한다).
 */

export interface ChordInput {
  readonly pitches: readonly number[];
  /** 가장 센 건반 세기 */
  readonly velocity: number;
}

/** 화음을 어디에 넣을지 */
export interface ChordPlan {
  /** 이미 있는 트랙과 바뀐 뒤 음 전체 */
  readonly changes: { trackId: string; notes: Note[] }[];
  /** 고른 트랙의 악보(연주자)에 더할 트랙마다 넣을 음 */
  readonly newTracks: Note[][];
  /** 악보 트랙 한도에 걸려 넣지 못한 음 수 */
  readonly dropped: number;
}

/**
 * 화음을 넣을 트랙을 고른다. 가장 높은 음은 고른 트랙에, 나머지는 높은 음부터 같은 악보의 다음 트랙들에 하나씩 (트랙은 한 번에 한 음).
 * 잠긴 트랙은 건너뛰고, 다음 트랙이 모자라면 악보 트랙이 maxTracks보다 적은 동안 트랙을 더해 넣는다
 * (고른 악보가 그 연주자의 마지막 악보일 때만: 앞 악보에 트랙을 더하면 뒤 악보로 넘어가서).
 * 예전에는 트랙을 더하지 않아, 트랙 하나인 악보에서는 화음의 가장 높은 음만 들어갔다
 */
export function placeChord(
  song: Song,
  groups: readonly ScoreGroup[],
  activeTrackId: string,
  at: Rat,
  dur: Rat,
  chord: ChordInput,
  volumeOf: (track: Note[] | readonly Note[], at: Rat, velocity: number) => number,
  maxTracks = Infinity,
  locked: ReadonlySet<string> = new Set(),
): ChordPlan {
  const active = song.tracks.find((t) => t.id === activeTrackId);
  if (!active) return { changes: [], newTracks: [], dropped: 0 };
  const group = groups.find((g) => g.trackIds.includes(activeTrackId));
  const after = group ? group.trackIds.slice(group.trackIds.indexOf(activeTrackId) + 1) : [];
  const order = [activeTrackId, ...after.filter((id) => !locked.has(id))];
  const lastOfPlayer = !group || groups.filter((g) => g.playerId === group.playerId).at(-1) === group;
  const room = lastOfPlayer ? Math.max(0, maxTracks - (group?.trackIds.length ?? 1)) : 0;
  const pitches = [...new Set(chord.pitches)].sort((a, b) => b - a);
  const stamp = Date.now().toString(36);
  const changes: { trackId: string; notes: Note[] }[] = [];
  const newTracks: Note[][] = [];
  let dropped = 0;
  pitches.forEach((pitch, k) => {
    const track = k < order.length ? song.tracks.find((t) => t.id === order[k]) : undefined;
    const base = track ?? active;
    const note: Note = {
      id: `${track ? track.id : `${active.playerId}.n${newTracks.length}`}.k${stamp}${k}`,
      start: at,
      dur,
      pitch,
      vol: volumeOf(base.notes, at, chord.velocity),
      tie: "none",
    };
    if (track) changes.push({ trackId: track.id, notes: placeNote(track.notes, note, undefined, songJoins(song)) });
    else if (k >= order.length && newTracks.length < room) newTracks.push([note]);
    else dropped++;
  });
  return { changes, newTracks, dropped };
}

/** 화음 한 음 더하기(오선보 Shift+A-G)를 어디에 넣을지. 넣을 곳이 없으면(트랙 한도) dropped */
export type StackPlan =
  | { readonly kind: "track"; readonly trackId: string; readonly notes: Note[]; readonly note: Note }
  | { readonly kind: "new"; readonly note: Note }
  | { readonly kind: "dropped" };

/**
 * 화음 한 음 더하기 (오선보 음 넣기의 Shift+A-G, 입력 5단계). base와 같은 자리·길이로 pitch 음을 더한다.
 * 같은 악보의 트랙 가운데(악보 순서, 잠긴 트랙 건너뜀) 그 자리가 비어 있는 첫 트랙에 넣고, 없으면 악보 트랙이 maxTracks보다 적은 동안
 * 새 트랙에 넣는다 (그 연주자의 마지막 악보일 때만, placeChord와 같은 규칙). 있던 음을 다른 트랙으로 옮기지 않는다
 */
export function stackNote(
  song: Song,
  groups: readonly ScoreGroup[],
  baseTrackId: string,
  base: Note,
  pitch: number,
  volumeOf: (track: readonly Note[], at: Rat) => number,
  maxTracks = Infinity,
  locked: ReadonlySet<string> = new Set(),
): StackPlan {
  const group = groups.find((g) => g.trackIds.includes(baseTrackId));
  const order = (group?.trackIds ?? [baseTrackId]).filter((id) => !locked.has(id));
  const end = add(base.start, base.dur);
  const stamp = Date.now().toString(36);
  for (const id of order) {
    const track = song.tracks.find((t) => t.id === id);
    if (!track) continue;
    const busy = track.notes.some((n) => cmp(n.start, end) < 0 && cmp(base.start, add(n.start, n.dur)) < 0);
    if (busy) continue;
    const note: Note = { id: `${id}.h${stamp}`, start: base.start, dur: base.dur, pitch, vol: volumeOf(track.notes, base.start), tie: "none" };
    return { kind: "track", trackId: id, notes: placeNote(track.notes, note, undefined, songJoins(song)), note };
  }
  const lastOfPlayer = !group || groups.filter((g) => g.playerId === group.playerId).at(-1) === group;
  const room = lastOfPlayer ? maxTracks - (group?.trackIds.length ?? 1) : 0;
  if (room <= 0) return { kind: "dropped" };
  const active = song.tracks.find((t) => t.id === baseTrackId);
  return { kind: "new", note: { id: `${active?.playerId ?? "p"}.h${stamp}`, start: base.start, dur: base.dur, pitch, vol: base.vol, tie: "none" } };
}

/**
 * 동시에 누른 건반을 화음 하나로 모은다. 첫 건반부터 화음을 열고, 화음의 건반 하나를 떼는 순간 닫는다.
 * 그래서 건반을 조금씩 어긋나게 눌러도 다 누른 채로 떼면 화음 하나가 되고, 떼고 누르는 단음은 하나씩 들어간다.
 * 예전에는 첫 건반부터 60ms 안에 누른 건반만 모아, 손으로 누른 화음이 여러 음으로 나뉘어 차례로 들어갔다
 */
export class ChordCollector {
  private pending: { pitches: number[]; velocity: number } | undefined;

  /** 건반을 눌렀다 */
  down(pitch: number, velocity: number): void {
    if (!this.pending) this.pending = { pitches: [pitch], velocity };
    else if (!this.pending.pitches.includes(pitch))
      this.pending = { pitches: [...this.pending.pitches, pitch], velocity: Math.max(this.pending.velocity, velocity) };
  }

  /** 건반을 뗐다. 모으던 화음의 건반이면 그 화음을 돌려준다 */
  up(pitch: number): ChordInput | undefined {
    if (!this.pending?.pitches.includes(pitch)) return undefined;
    return this.take();
  }

  /** 모으던 화음을 지금 꺼낸다 (저장 직전 등) */
  take(): ChordInput | undefined {
    const chord = this.pending;
    this.pending = undefined;
    return chord;
  }
}

/**
 * 스텝 입력(MIDI 건반을 켰을 때, 오선보 음 넣기)에서 키가 고르는 새 음 길이. "rest"는 쉼표, 다른 키는 undefined.
 * 키는 단축키 표의 스텝 입력 범위를 따른다 (기본 1 온, 2 2분, 3 4분, 4 8분, 5 16분, 6 32분, 7 12분, 8 24분, 0 쉼표)
 */
export function midiStepLength(key: string, bindings: Bindings = PRESET_BINDINGS.mmlce): StepLength | "rest" | undefined {
  return stepLengthOf(scopedCommand(bindings, "step", key));
}

/** 스텝 입력 명령 → 새 음 길이 ("rest"는 쉼표) */
export function stepLengthOf(command: CommandId | undefined): StepLength | "rest" | undefined {
  if (command === "step.rest") return "rest";
  const m = /^step\.(\d+)$/.exec(command ?? "");
  return m && (STEP_LENGTHS as readonly string[]).includes(m[1]!) ? (m[1] as StepLength) : undefined;
}

/** 이 트랙에서 넣을 자리의 기본 v (세기를 쓰지 않을 때): 앞 음 v, 없으면 8 */
export function previousVolume(notes: readonly Note[], at: Rat): number {
  return noteBefore(notes, at)?.vol ?? 8;
}

/**
 * 음들 가운데 가장 늦게 끝나는 자리 (음이 없으면 0). 분수 그대로 더하고 견주어, 1/7 같은 길이도 반올림하지 않는다.
 * 커서 없이 MIDI 건반으로 넣을 때 "고른 트랙의 마지막 음 뒤" 자리로 쓴다 (MML 글 끝의 쉼표는 보지 않는다)
 */
export function notesEnd(notes: readonly Note[]): Rat {
  let end: Rat = rat(0);
  for (const n of notes) {
    const e = add(n.start, n.dur);
    if (cmp(e, end) > 0) end = e;
  }
  return end;
}

/** 다음 입력 자리 */
export function advance(at: Rat, dur: Rat): Rat {
  return add(at, dur);
}

/** 서스테인 페달(CC64)을 밟음으로 보는 값 (MIDI 파일 가져오기와 같은 기준) */
export const PEDAL_DOWN = 64;
/**
 * 밟은 뒤 이 값 아래로 내려가야 뗀 것으로 본다. 연속 값을 보내는 페달이 64 근처에서 떨려도 꼬리가 잘게 끊기지 않게.
 * 정해 둔 값이 아니라 제안이다 (실제 페달로 확인 필요)
 */
export const PEDAL_UP = 48;

/** 페달 값(0~127)이 들어온 뒤 밟은 상태. 하프 페달도 밟음·뗌 둘로만 본다 (게임에 반쯤 밟은 소리가 없다) */
export function pedalAfter(down: boolean, value: number): boolean {
  return down ? value >= PEDAL_UP : value >= PEDAL_DOWN;
}

/**
 * 윈도우의 Chrome·Edge인지. 여기서는 연결을 끊을 때 건반 장치까지 바로 놓아야 한다 (requestAccess).
 * 브라우저가 연 건반을 뽑으면 브라우저의 MIDI 처리가 막혀 브라우저가 통째로 멈출 수 있다
 */
export function holdsMidiPorts(platform: string | undefined, userAgent: string): boolean {
  // platform은 없어질 예정인 값이라 비어 있을 수 있다. 그때는 보통 방법으로 연결한다
  return !!platform?.startsWith("Win") && /Chrome\//.test(userAgent);
}

type MidiNavigator = Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };

/**
 * MIDI 접근을 얻고, 접근과 놓는 함수를 돌려준다. Chrome·Edge는 접근을 얻으면 모든 건반을 열어 두고, 포트를 닫아도(close) 놓지 않으며,
 * 접근을 얻은 문서가 사라져야 놓는다. 그래서 윈도우에서는 숨은 iframe에서 접근을 얻고, 끊을 때 iframe을 지운다
 */
async function requestAccess(): Promise<{ access: MIDIAccess; release: () => void; shiftMs: number }> {
  const nav = navigator as MidiNavigator;
  if (!nav.requestMIDIAccess) throw new Error("no-web-midi");
  if (holdsMidiPorts(nav.platform, nav.userAgent)) {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    document.body.append(frame);
    try {
      const inner = frame.contentWindow?.navigator as MidiNavigator | undefined;
      if (inner?.requestMIDIAccess) {
        const access = await inner.requestMIDIAccess();
        // 보낼 때 적는 시각은 접근을 얻은 문서의 performance.now()라, 이 화면의 시각을 그 문서의 시각으로 옮길 값을 함께 준다
        const origin = frame.contentWindow?.performance?.timeOrigin;
        return { access, release: () => frame.remove(), shiftMs: origin === undefined ? 0 : performance.timeOrigin - origin };
      }
    } catch (e) {
      // 사용자가 허용하지 않았으면 다시 묻지 않는다. 다른 까닭이면 아래에서 보통 방법으로 얻는다
      if ((e as { name?: string } | undefined)?.name === "NotAllowedError") {
        frame.remove();
        throw e;
      }
    }
    frame.remove();
  }
  return { access: await nav.requestMIDIAccess(), release: () => {}, shiftMs: 0 };
}

/** 이 기기의 브라우저가 Web MIDI를 지원하는지 (아이패드·아이폰과 맥 사파리는 없다) */
export const hasWebMidi = (): boolean => typeof navigator !== "undefined" && !!(navigator as MidiNavigator).requestMIDIAccess;

let shared: { ready: ReturnType<typeof requestAccess>; users: Set<() => void> } | undefined;
/**
 * MIDI 접근 하나를 건반 입력과 MIDI 출력이 함께 쓴다. 허용을 한 번만 묻고, 윈도우에서는 둘 다 끊어야 장치를 놓는다.
 * onchange는 장치가 꽂히거나 빠질 때마다 부른다
 */
export async function shareMidi(onchange: () => void): Promise<{ access: MIDIAccess; shiftMs: number; release: () => void }> {
  const mine = (shared ??= { ready: requestAccess(), users: new Set() });
  mine.users.add(onchange);
  let got: Awaited<typeof mine.ready>;
  try {
    got = await mine.ready;
  } catch (e) {
    if (shared === mine) shared = undefined;
    throw e;
  }
  got.access.onstatechange = () => {
    for (const fn of [...mine.users]) fn();
  };
  return {
    access: got.access,
    shiftMs: got.shiftMs,
    release: () => {
      if (!mine.users.delete(onchange) || mine.users.size > 0) return;
      if (shared === mine) shared = undefined;
      got.access.onstatechange = null;
      got.release();
    },
  };
}

/**
 * 되돌아오는 포트 알아보기. 가상 포트로 보낸 것은 입력으로 돌아온다. 그대로 두면 재생한 음이 건반 입력으로 찍힌다.
 * 돌아오는 입력의 이름은 출력과 같을 수도 있고(포트 하나짜리), 다를 수도 있다(윈도우 MIDI 설정의 (A)와 (B) 한 쌍: A로 보내면 B로 나온다).
 * 그래서 이름으로 가리지 않고, 출력을 연결할 때 뜻이 없는 신호(정해지지 않은 컨트롤러) 하나를 보내 그것이 돌아온 입력을 그때부터 무시한다.
 * 디지털 피아노처럼 치기도 하고 소리도 내는 악기는 신호가 돌아오지 않으므로 건반으로 쓸 수 있다
 */
export const LOOP_PROBE: readonly number[] = [0xbf, 119, 77];
const loops = { port: undefined as string | undefined, found: new Set<string | null | undefined>(), probe: undefined as (() => void) | undefined };
/**
 * 출력으로 쓰는 장치가 바뀌었다 (안 쓰면 undefined). probe는 그 장치에 LOOP_PROBE를 보내는 함수로, 지금 한 번 부르고
 * 그 뒤에 건반 입력이 연결될 때마다 다시 부른다 (출력을 먼저 연결했으면 처음 보낸 신호를 들은 입력이 없다)
 */
export function watchLoop(port: string | undefined, probe?: () => void): void {
  loops.port = port;
  loops.found.clear();
  loops.probe = probe;
  probe?.();
}
/** 입력을 듣기 시작하면 신호를 다시 보낸다. 입력이 다 열린 뒤에 보내야 돌아온 것을 놓치지 않는다 */
function probeInputs(inputs: MIDIInput[]): void {
  const port = loops.port;
  if (port === undefined) return;
  // 열지 못한 입력에서는 돌아올 것도 없으므로 실패는 넘긴다
  void Promise.allSettled(inputs.filter((i) => i.state !== "disconnected").map((i) => i.open?.())).then(() => {
    if (loops.port === port) loops.probe?.();
  });
}
/** 이 입력에서 온 것을 버릴지 */
function looped(name: string | null | undefined, data: Uint8Array): boolean {
  if (loops.port === undefined) return false;
  if (data[0] === LOOP_PROBE[0] && data[1] === LOOP_PROBE[1] && data[2] === LOOP_PROBE[2]) loops.found.add(name);
  return loops.found.has(name);
}

/** Web MIDI 연결. 건반 이벤트를 넘기고, 끊을 함수를 돌려준다 */
export async function connectMidi(handlers: {
  onNoteOn: (pitch: number, velocity: number) => void;
  onNoteOff: (pitch: number) => void;
  /** 서스테인 페달(CC64) 값. 채널은 가리지 않는다 (건반 한 대). 소스테누토·소프트 페달은 받지 않는다 */
  onPedal?: (value: number) => void;
  onDevices: (names: string[]) => void;
}): Promise<() => void> {
  let attach = () => {};
  const { access, release } = await shareMidi(() => attach());
  const listen = (name: string | null) => (e: MIDIMessageEvent) => {
    const data = e.data;
    if (!data || data.length < 3 || looped(name, data)) return;
    const kind = data[0]! & 0xf0;
    if (kind === 0x90 && data[2]! > 0) handlers.onNoteOn(data[1]!, data[2]!);
    else if (kind === 0x80 || (kind === 0x90 && data[2] === 0)) handlers.onNoteOff(data[1]!);
    else if (kind === 0xb0 && data[1] === 64) handlers.onPedal?.(data[2]!);
  };
  attach = () => {
    const names: string[] = [];
    const inputs: MIDIInput[] = [];
    access.inputs.forEach((input) => {
      input.onmidimessage = listen(input.name);
      inputs.push(input);
      names.push(input.name ?? "MIDI");
    });
    probeInputs(inputs);
    handlers.onDevices(names);
  };
  attach();
  return () => {
    access.inputs.forEach((input) => (input.onmidimessage = null));
    release();
  };
}
