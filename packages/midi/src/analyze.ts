import { clampFifths, cmp, LossCollector, rat, ZERO, type KeyEvent, type LossItem, type PlayerTab, type Rat, type TempoEvent, type TimeSigEvent } from "@mmlce/core";
import type { Smf } from "./smf.js";
import { suggestInstrument, suggestInstrumentByName, type DrumStroke, type InstrumentSuggestion } from "./gm.js";
import { isClipLabel, parseClip, type BsClip } from "./bsClip.js";

/** MIDI에서 읽은 음. 위치·길이는 tick을 그대로 옮긴 정확한 분수(온음표 단위) */
export interface RawNote {
  readonly start: Rat;
  readonly dur: Rat;
  /** 시작 시각(초). 화음 묶기에 쓴다 */
  readonly seconds: number;
  readonly pitch: number;
  readonly velocity: number;
  /** 타브 줄 번호 (1 = 가장 높은 줄). MusicXML에서 읽었을 때만 */
  readonly string?: number;
  /** 악보에 적힌 음 이름 ("db", "c##". MusicXML에서 읽었을 때만). 가져온 곡에는 자동 이름과 다를 때만 남긴다 */
  readonly name?: string;
  /** 악보 성부 (MusicXML에서 읽었을 때만). 칸 맞춤 없이 가져올 때 다른 성부의 같은 높이 음을 자르지 않는다 */
  readonly voice?: string;
  /**
   * 손으로 친 길이 (dur보다 짧다). 서스테인 페달로 늘었을 때만 있고, 그 뒤(dur까지)는 페달 꼬리다.
   * 가져오기 창의 페달 설정(꼬리부터 줄이기·무시)이 쓴다
   */
  readonly hand?: Rat;
  /**
   * 받은 손 끝과 페달 울림 끝의 자리 (곡 자리, 온음표 단위). 가져오기가 페달 설정을 입히기 전에 채운다 (ImportPlan.keepHeard).
   * 파일을 읽었을 때는 비어 있다
   */
  readonly heard?: { readonly hand: Rat; readonly pedal?: Rat };
  /**
   * 음을 치는 순간의 채널 볼륨(CC7)·익스프레션(CC11) 배율 (0~1). 1이면 없다.
   * CC7은 파일에서 가장 큰 CC7 값을 1로 본다 (모든 채널을 100으로 둔 파일은 바뀌지 않게), CC11은 127을 1로.
   * 세기와 같은 40·log10 곡선이라 세기에 곱하면 된다. 가져오기 창 "채널 볼륨·익스프레션을 세기에 반영"이 쓴다
   */
  readonly gain?: number;
  /** 이음줄로 이어질 같은 성부 다음 음의 시작 (MusicXML에서 읽었을 때만). 가져오기 창의 "이음줄"이 쓴다 (ImportPlan.slurs) */
  readonly slurTo?: Rat;
  /** 이 음 앞에 붙은 꾸밈음 (MusicXML에서 읽었을 때만). 가져오기 창의 "꾸밈음 넣기"가 쓴다 (ImportPlan.graces) */
  readonly grace?: RawGrace;
  /** 드럼을 치는 방법 (기타 프로 드럼 트랙만). PC 드럼으로 가져올 때 림숏, 고스트, 초크를 가른다 */
  readonly stroke?: DrumStroke;
  /** 음에 붙은 주법 (기타 프로에서 읽었을 때만). 가져오기 창의 "주법 옮기기"가 쓴다 (ImportPlan.techniques) */
  readonly tech?: RawTech;
}

/** 기타 프로 음 하나에 적힌 주법. 자리는 온음표 단위 */
export interface RawTech {
  readonly id: string;
  /** 벤딩 곡선. at: 음 시작부터의 거리(소수), semitones: 올린 높이 */
  readonly bend?: readonly { readonly at: number; readonly semitones: number }[];
  readonly slideIn?: "below" | "above";
  readonly slideOut?: "next" | "up" | "down" | "pick";
  readonly hammer?: boolean;
  /** 악보에 적힌 프렛 */
  readonly fret?: number;
  /** 같은 줄 다음 음의 시작 (슬라이드·해머링이 이을 음) */
  readonly nextAt?: Rat;
  /** pitch: 실제로 울리는 높이, fret: 누른(짚은) 프렛 */
  readonly harmonic?: { readonly type: "natural" | "artificial" | "pinch" | "tap" | "semi" | "feedback"; readonly pitch: number; readonly fret?: number };
  readonly palmMute?: boolean;
  readonly staccato?: boolean;
  readonly ghost?: boolean;
  readonly accent?: "normal" | "heavy";
  /** pitch: 번갈아 칠 높이, length: 음 하나 길이 (16 = 16분음표) */
  readonly trill?: { readonly pitch: number; readonly length: number };
  /** 트레몰로 피킹 음 하나 길이 (32 = 32분음표) */
  readonly tremolo?: number;
}

/** 악보에서 읽은 꾸밈음 묶음: 치는 순서대로. 길이는 적혀 있지 않다 */
export interface RawGrace {
  readonly id: string;
  readonly notes: readonly { readonly pitch: number; readonly string?: number }[];
}

/** MIDI 파트 = (트랙, 채널, 악기 번호) 하나. 악기 지정 화면의 한 줄. 곡 중간에 악기를 바꾼 채널은 악기마다 파트가 따로 생긴다 */
export interface MidiPart {
  readonly id: string;
  readonly track: number;
  readonly channel: number;
  readonly name: string;
  readonly program: number;
  /** 10번 채널(드럼) */
  readonly drum: boolean;
  readonly notes: RawNote[];
  readonly low: number;
  readonly high: number;
  /** 동시에 울리는 음 수의 최대 */
  readonly polyphony: number;
  readonly suggestion: InstrumentSuggestion;
  /**
   * 음 길이가 손으로 친 길이이고 페달이 따로 온 피아노 파트다 (Basic Scriptor 상태 글이 pedal=cc64). 가져오면 음마다
   * 손 길이와 페달 울림 끝을 남긴다 (Note.heard, ImportPlan.keepHeard)
   */
  readonly heard?: true;
  /** 서스테인 페달을 밟은 구간 (곡 자리). 밟은 적이 없으면 없다. 음 길이에는 이미 풀려 있다 */
  readonly pedals?: readonly { readonly down: Rat; readonly up: Rat }[];
  /** 기본 배정에서 한 연주자로 묶을 단위 (MusicXML 파트 id). 없으면 GM 번호·추천 악기가 같은 파트끼리 묶는다 */
  readonly group?: string;
  /** 타브 튜닝·카포 (기타 프로에서 읽었을 때만). 이 파트를 받은 연주자의 튜닝(Player.tab)이 된다 */
  readonly tab?: PlayerTab;
  /** tab의 개방현 높이 (1번 줄부터). tab이 튜닝 이름만 적었을 때도 있다 */
  readonly tabStrings?: readonly number[];
}

export interface MidiAnalysis {
  readonly ppq: number;
  readonly parts: MidiPart[];
  /** 정확한 빠르기(소수). 곡에 넣을 때 반올림한다 (keepTiming이면 소수 그대로) */
  readonly tempo: TempoEvent[];
  readonly timeSig: TimeSigEvent[];
  /** 조표 (MIDI FF 59, MusicXML key). 곡 조표(Song.keys)로 가져온다. 소리·MML과는 상관없다. 없으면 조표 없이 */
  readonly keys?: readonly KeyEvent[];
  /** 마커 (FF 06, 모든 트랙에서 모아 위치 순). 곡 마커로 가져온다. 없으면 마커 없이 */
  readonly markers?: readonly MidiMarker[];
  /**
   * 첫 마디가 못갖춘마디다 (0에 BS:pickup 마커가 있고, 0의 박자표 뒤에 본 박자표가 있을 때). 그 박자표 자리까지가 못갖춘마디이고,
   * 가져오기 격자는 그 자리(본 마디 시작)에 맞춘다. 그 마커는 곡 마커로 옮기지 않는다
   */
  readonly pickup?: boolean;
  /**
   * Basic Scriptor가 원본 소리의 한 구간만 받아 적은 파일이다 (0에 BS:clip 마커). MIDI 0 = 원본의 start초.
   * 가져오면 원곡 어긋남을 맞추는 데 쓰고, 그 마커는 곡 마커로 옮기지 않는다. 글이 틀렸으면 없다(마커는 버린다)
   */
  readonly clip?: BsClip;
  /**
   * 템포·박자 위치를 그대로 쓴다 (가져오기 격자에 맞추지 않음). 받아 적은 음을 지금 곡의 템포에 놓을 때, 곡의 분수 위치를 지킨다
   */
  readonly keepTiming?: boolean;
  /**
   * Basic Scriptor 상태 글 (0번 트랙의 텍스트·마커에서 읽은 kind=·pedal= 값). 없으면 그런 글이 없다.
   * kind=variable이면 마디마다 소수 템포가 바뀌고 음 시각을 격자에 붙이지 않은 파일이다 (실험실 beatGrid가 처음 값을 바꾼다)
   */
  readonly bs?: BsStatus;
  /** 읽었지만 곡에 반영하지 않은 것. 가져오기 창에 개수를 알린다. 없으면 모두 반영 */
  readonly ignored?: MidiIgnored;
  /** ignored를 공통 손실 목록으로 (자리 포함, 온음표 단위). 없으면 모두 반영 */
  readonly losses?: readonly LossItem[];
}

/** 가져오지 않은 MIDI 이벤트 수 (0인 것은 빠진다) */
export interface MidiIgnored {
  /** 피치 벤드 */
  readonly bend?: number;
  /** 채널 볼륨 (CC7) */
  readonly volume?: number;
  /** 익스프레션 (CC11) */
  readonly expression?: number;
  /** 뱅크 선택 (CC0·CC32) */
  readonly bank?: number;
  /** 곡 중간 악기 바꿈. 파트를 나눠 반영하지만 몇 군데인지 알린다 */
  readonly programChange?: number;
}

/** MIDI 마커. 위치는 tick을 그대로 옮긴 정확한 분수(온음표 단위) */
/** 첫 마디가 못갖춘마디라는 표시 (Basic Scriptor와 정한 약속: 0번 트랙 tick 0의 마커) */
export const PICKUP_MARKER = "BS:pickup";

export interface MidiMarker {
  readonly at: Rat;
  readonly label: string;
}

/**
 * Basic Scriptor 상태 글에서 읽은 값 (BS 템포·박 계약 1.5 §7.4). 글은 0번 트랙 tick 0의 텍스트(FF 01) 한 줄
 * "basic_scriptor:timing contract=1.5 kind=variable … bars=beats pedal=cc64 grid=none"이다. 키 순서·모르는 키는 따지지 않고 낱말만 본다
 */
export interface BsStatus {
  /** steady · reference · variable · score */
  readonly kind?: string;
  /** baked · cc64 */
  readonly pedal?: string;
  /** 마디선을 어디서 얻었나: beats(검출한 박) · score(악보) · none */
  readonly bars?: string;
  /** 음 시각: none(연주 시각 그대로) · beat(BS 임시 격자에 붙임) */
  readonly grid?: string;
  /** 상태 글이 마커(FF 06)로 왔을 때 그 글. 곡 마커로 옮길지 가져오기에서 고른다 (실험실 beatGrid는 옮기지 않는다) */
  readonly markerLabels?: readonly string[];
}

/**
 * 박마다 격자·오차 묶기를 처음부터 켤 파일인가: 마디별 템포(kind=variable)이고 마디선을 검출한 박에서 얻은 파일 (BS 제안: bars=beats일 때만.
 * bars=score는 악보 마디라 음이 그 박에 맞춰 정리된 것이 아니다). bars가 없는 옛 글(계약 1.4 이전)은 켠다
 */
export function beatGridByDefault(bs: BsStatus | undefined): boolean {
  return bs?.kind === "variable" && (bs.bars === undefined || bs.bars === "beats");
}

/** 글 하나에서 key=값 낱말을 찾는다 (대소문자 무시, 값은 영문·숫자·_·-) */
function statusValue(text: string, key: string): string | undefined {
  const m = new RegExp(`(?:^|[^A-Za-z0-9_])${key}\\s*=\\s*([A-Za-z0-9_-]+)`, "i").exec(text);
  return m ? m[1]!.toLowerCase() : undefined;
}

/**
 * 0번 트랙의 텍스트·마커에서 Basic Scriptor 상태 글을 읽는다. kind=나 pedal=이 낱말로 들어 있으면 그 값.
 * 여럿이면 앞 것. 그런 글이 없으면 undefined
 */
export function readBsStatus(smf: Smf): BsStatus | undefined {
  const track = smf.tracks[0];
  if (!track) return undefined;
  const keys = ["kind", "pedal", "bars", "grid"] as const;
  const found: Partial<Record<(typeof keys)[number], string>> = {};
  const markerLabels: string[] = [];
  for (const e of [...track.events].sort((a, b) => a.tick - b.tick)) {
    if (e.type !== "text" && e.type !== "marker") continue;
    // 상태 글은 kind=나 pedal=이 있는 글이다 (bars=·grid=만 있는 다른 글은 보지 않는다)
    if (statusValue(e.text, "kind") === undefined && statusValue(e.text, "pedal") === undefined) continue;
    for (const key of keys) {
      const v = statusValue(e.text, key);
      if (found[key] === undefined && v !== undefined) found[key] = v;
    }
    if (e.type === "marker" && !markerLabels.includes(e.text)) markerLabels.push(e.text);
  }
  const values = Object.fromEntries(Object.entries(found).filter(([, v]) => v !== undefined)) as Omit<BsStatus, "markerLabels">;
  if (Object.keys(values).length === 0) return undefined;
  return { ...values, ...(markerLabels.length > 0 ? { markerLabels } : {}) };
}

/** GM 피아노 파트인가 (1~8번: 그랜드부터 클라비까지) */
export function isPianoPart(part: { readonly program: number; readonly drum?: boolean; readonly channel: number }): boolean {
  return !part.drum && part.channel !== DRUM_CHANNEL && part.program >= 0 && part.program < 8;
}

const SUSTAIN = 64;
/** 페달 밟음·뗌 문턱 (건반 녹음과 같음): 64 이상이면 밟음, 48 아래면 뗌, 그 사이는 앞 상태 그대로 (반쯤 밟은 값이 떨려도 음이 잘게 끊기지 않게) */
const PEDAL_DOWN = 64;
const PEDAL_UP = 48;
const DRUM_CHANNEL = 9;
const VOLUME = 7;
const EXPRESSION = 11;
const BANK_MSB = 0;
const BANK_LSB = 32;

/**
 * SMF를 파트별 음 목록으로. 서스테인 페달은 음 길이로 푼다:
 * 페달을 밟은 동안 끈 음은 페달을 뗄 때(또는 같은 음을 다시 칠 때)까지 늘린다.
 * 곡 중간 악기 바꿈(프로그램 변경)은 채널을 악기마다 파트로 나눈다. 바꿈을 가로질러 울리는 음은 칠 때의 악기 파트에 둔다.
 */
export function analyzeMidi(smf: Smf): MidiAnalysis {
  const quarter = smf.ppq;
  const toWhole = (tick: number) => rat(tick, quarter * 4);

  // 템포 지도는 모든 트랙의 템포 이벤트를 모은 것 (형식 1은 보통 첫 트랙에 있다)
  const tempoTicks: { tick: number; us: number }[] = [];
  const timeSig: TimeSigEvent[] = [];
  // 마커는 보통 첫 트랙에 있지만 다른 트랙 것도 모은다 (같은 자리 같은 글은 한 번만)
  const markerTicks: { tick: number; label: string }[] = [];
  const keyTicks: { tick: number; fifths: number }[] = [];
  for (const track of smf.tracks) {
    for (const e of track.events) {
      if (e.type === "tempo") tempoTicks.push({ tick: e.tick, us: e.usPerQuarter });
      else if (e.type === "timeSig") timeSig.push({ at: toWhole(e.tick), beats: e.beats, unit: e.unit });
      else if (e.type === "keySig") keyTicks.push({ tick: e.tick, fifths: clampFifths(e.fifths) });
      else if (e.type === "marker" && !markerTicks.some((m) => m.tick === e.tick && m.label === e.text)) markerTicks.push({ tick: e.tick, label: e.text });
    }
  }
  markerTicks.sort((a, b) => a.tick - b.tick);
  tempoTicks.sort((a, b) => a.tick - b.tick);
  const seconds = tickSeconds(tempoTicks, quarter);
  // 채널 볼륨·익스프레션은 채널에 걸리므로 모든 트랙에서 모은다 (형식 1은 다른 트랙에 적기도 한다)
  const levels = channelLevels(smf);
  const ignored = { bend: 0, volume: 0, expression: 0, bank: 0, programChange: 0 };
  const losses = new LossCollector();

  const parts: MidiPart[] = [];
  smf.tracks.forEach((track, trackIndex) => {
    const name = track.events.find((e) => e.type === "name")?.text ?? "";
    // (채널, 악기 번호) → 음. 같은 채널에서 악기를 바꿨다가 되돌리면 같은 파트로 모인다
    const byChannel = new Map<string, { channel: number; program: number; notes: RawNote[] }>();
    const program = new Map<number, number>();
    const slotOf = (channel: number, prog: number) => {
      // 드럼 채널의 프로그램 변경은 드럼 세트 바꿈이라 파트를 나누지 않는다
      const key = channel === DRUM_CHANNEL ? `${channel}` : `${channel}:${prog}`;
      let slot = byChannel.get(key);
      if (!slot) byChannel.set(key, (slot = { channel, program: prog, notes: [] }));
      return slot;
    };
    const pedal = new Map<number, boolean>();
    // 채널마다 밟은 구간 (tick). 아직 떼지 않은 마지막 구간은 up이 비어 있다
    const pedals = new Map<number, { down: number; up?: number }[]>();
    // (채널, 음) → 켜진 음들 (같은 음이 겹쳐 켜질 수 있다)
    const open = new Map<string, { tick: number; velocity: number; released: boolean; program: number; gain: number; hand?: number }[]>();
    const sorted = [...track.events].sort((a, b) => a.tick - b.tick);

    const close = (channel: number, pitch: number, tick: number, which: "first" | "released") => {
      const key = `${channel}:${pitch}`;
      const list = open.get(key);
      if (!list || list.length === 0) return;
      const i = which === "first" ? 0 : list.findIndex((n) => n.released);
      if (i < 0) return;
      const [n] = list.splice(i, 1);
      if (tick <= n!.tick) return;
      // 페달로 늘었으면 손을 뗀 자리까지가 손으로 친 길이 (그 뒤는 꼬리)
      const hand = n!.hand !== undefined && n!.hand > n!.tick && n!.hand < tick ? n!.hand : undefined;
      slotOf(channel, n!.program).notes.push({
        start: toWhole(n!.tick),
        dur: toWhole(tick - n!.tick),
        seconds: seconds(n!.tick),
        pitch,
        velocity: n!.velocity,
        ...(hand !== undefined ? { hand: toWhole(hand - n!.tick) } : {}),
        ...(n!.gain !== 1 ? { gain: n!.gain } : {}),
      });
    };

    for (const e of sorted) {
      if (e.type === "program") {
        // 그 채널에서 이미 음을 친 뒤 다른 악기로 바꾸면 곡 중간 바꿈으로 센다
        const before = program.get(e.channel) ?? 0;
        if (e.channel !== DRUM_CHANNEL && e.program !== before && [...byChannel.values()].some((s) => s.channel === e.channel)) {
          ignored.programChange++;
          losses.add("midi-program-change", toWhole(e.tick));
        }
        program.set(e.channel, e.program);
      } else if (e.type === "bend") {
        ignored.bend++;
        losses.add("midi-bend", toWhole(e.tick));
      } else if (e.type === "control" && e.control !== SUSTAIN) {
        const kind = e.control === VOLUME ? "volume" : e.control === EXPRESSION ? "expression" : e.control === BANK_MSB || e.control === BANK_LSB ? "bank" : undefined;
        if (kind) {
          ignored[kind]++;
          losses.add(`midi-${kind}`, toWhole(e.tick));
        }
      } else if (e.type === "control") {
        const was = pedal.get(e.channel) ?? false;
        const down = e.value >= PEDAL_DOWN ? true : e.value < PEDAL_UP ? false : was;
        pedal.set(e.channel, down);
        if (down !== was) {
          const list = pedals.get(e.channel) ?? [];
          if (down) list.push({ down: e.tick });
          else list[list.length - 1]!.up = e.tick;
          pedals.set(e.channel, list);
        }
        if (!down) {
          // 페달을 떼면 그동안 손을 뗀 음들을 끝낸다
          for (const [key, list] of open) {
            const [ch, p] = key.split(":").map(Number) as [number, number];
            if (ch !== e.channel) continue;
            while (list.some((n) => n.released)) close(ch, p, e.tick, "released");
          }
        }
      } else if (e.type === "noteOn") {
        const key = `${e.channel}:${e.pitch}`;
        // 페달로 늘어나던 같은 음은 새로 칠 때 끝난다
        const list = open.get(key) ?? [];
        while (list.some((n) => n.released)) close(e.channel, e.pitch, e.tick, "released");
        const prog = program.get(e.channel) ?? 0;
        list.push({ tick: e.tick, velocity: e.velocity, released: false, program: prog, gain: levels(e.channel, e.tick) });
        open.set(key, list);
        slotOf(e.channel, prog);
      } else if (e.type === "noteOff") {
        const list = open.get(`${e.channel}:${e.pitch}`);
        if (!list) continue;
        if (pedal.get(e.channel)) {
          const n = list.find((x) => !x.released);
          if (n) {
            n.released = true;
            n.hand = e.tick;
          }
        } else close(e.channel, e.pitch, e.tick, "first");
      }
    }
    // 끝까지 안 꺼진 음은 트랙 끝(End-of-Track, 없으면 마지막 이벤트)에서 끝낸다
    const lastTick = Math.max(track.endTick ?? 0, sorted.length > 0 ? sorted[sorted.length - 1]!.tick : 0);
    for (const [key, list] of open) {
      const [ch, p] = key.split(":").map(Number) as [number, number];
      while (list.length > 0) close(ch, p, lastTick, "first");
    }

    // 채널 순, 같은 채널 안에서는 먼저 친 악기 순 (Map은 처음 넣은 순서를 지킨다)
    const slots = [...byChannel.values()].filter((s) => s.notes.length > 0).sort((a, b) => a.channel - b.channel);
    for (const slot of slots) {
      const channel = slot.channel;
      const same = slots.filter((s) => s.channel === channel);
      // 악기를 바꾼 채널의 둘째 악기부터는 id 뒤에 악기 번호를 붙인다 (바꿈이 없는 파일은 id가 전과 같다)
      const extra = same.indexOf(slot) > 0 ? `p${slot.program}` : "";
      slot.notes.sort((a, b) => a.seconds - b.seconds || b.pitch - a.pitch);
      // 음이 아주 많아도(받아 적기 결과 수만 개) 인자 펼치기 한도에 걸리지 않게 하나씩 센다
      let low = 127;
      let high = 0;
      for (const n of slot.notes) {
        if (n.pitch < low) low = n.pitch;
        if (n.pitch > high) high = n.pitch;
      }
      const drum = channel === DRUM_CHANNEL;
      const held = (pedals.get(channel) ?? []).map((p) => ({ down: p.down, up: p.up ?? lastTick })).filter((p) => p.up > p.down);
      parts.push({
        id: `m${trackIndex + 1}c${channel + 1}${extra}`,
        track: trackIndex,
        channel,
        name: name || `Track ${trackIndex + 1}`,
        program: slot.program,
        drum,
        notes: slot.notes,
        low,
        high,
        polyphony: polyphony(slot.notes),
        ...(held.length > 0 ? { pedals: held.map((p) => ({ down: toWhole(p.down), up: toWhole(p.up) })) } : {}),
        suggestion: drum ? { canonical: "bass-drum", matched: true, alternatives: ["cymbal"] } : (suggestInstrumentByName(name) ?? suggestInstrument(slot.program)),
      });
    }
  });

  const tempo: TempoEvent[] = tempoTicks.map((t) => ({ at: toWhole(t.tick), bpm: 60_000_000 / t.us }));
  // 못갖춘마디 표시는 0의 박자표와 그 뒤 본 박자표가 있어야 뜻이 있다. 마커는 곡 마커로 옮기지 않는다
  const pickupMark = markerTicks.some((m) => m.tick === 0 && m.label.trim() === PICKUP_MARKER);
  const sigTicks = timeSig.map((s) => s.at);
  const pickup = pickupMark && sigTicks.some((at) => cmp(at, ZERO) === 0) && sigTicks.some((at) => cmp(at, ZERO) > 0);
  // 다른 자리에 있는 BS:pickup도 뜻이 없는 약속 글자라 곡 마커(구조 목록·작업 메모 목록)에 넣지 않는다
  // 구간 마커(BS:clip)는 0에 있는 맞는 글 하나만 뜻이 있다. 다른 자리·틀린 글도 약속 글자라 곡 마커에 넣지 않는다
  const clip = markerTicks.filter((m) => m.tick === 0).map((m) => parseClip(m.label)).find((c) => c !== undefined);
  const markers: MidiMarker[] = markerTicks.filter((m) => m.label.trim() !== PICKUP_MARKER && !isClipLabel(m.label)).map((m) => ({ at: toWhole(m.tick), label: m.label }));
  // 조표: 같은 자리는 나중 것, 앞과 같은 조는 뺀다
  keyTicks.sort((a, b) => a.tick - b.tick);
  const keys: KeyEvent[] = [];
  for (const k of keyTicks) {
    const prev = keys.at(-1);
    if (prev && cmp(prev.at, toWhole(k.tick)) === 0) keys[keys.length - 1] = { at: prev.at, fifths: k.fifths };
    else if (!prev || prev.fifths !== k.fifths) keys.push({ at: toWhole(k.tick), fifths: k.fifths });
  }
  const counted = Object.fromEntries(Object.entries(ignored).filter(([, v]) => v > 0)) as MidiIgnored;
  const bs = readBsStatus(smf);
  return {
    ppq: quarter,
    parts: bs?.pedal === "cc64" ? parts.map((p) => (isPianoPart(p) ? { ...p, heard: true } : p)) : parts,
    tempo,
    timeSig,
    ...(markers.length > 0 ? { markers } : {}),
    ...(clip ? { clip } : {}),
    // 다장조 하나뿐이면 조표가 없는 것과 같다
    ...(keys.length > 0 && !(keys.length === 1 && keys[0]!.fifths === 0) ? { keys } : {}),
    ...(pickup ? { pickup } : {}),
    ...(bs ? { bs } : {}),
    ...(Object.keys(counted).length > 0 ? { ignored: counted, losses: losses.items() } : {}),
  };
}

/**
 * (채널, tick) → 그 순간의 CC7×CC11 배율. 같은 tick의 CC는 그 tick에 치는 음에 걸린다 (보통 음 앞에 적는다).
 * CC7은 파일 안 가장 큰 값으로 나눈다. 적지 않은 채널은 1
 */
export function channelLevels(smf: Smf): (channel: number, tick: number) => number {
  const events = new Map<number, { tick: number; control: number; value: number }[]>();
  let maxVolume = 0;
  for (const track of smf.tracks) {
    for (const e of track.events) {
      if (e.type !== "control" || (e.control !== VOLUME && e.control !== EXPRESSION)) continue;
      const list = events.get(e.channel) ?? [];
      list.push({ tick: e.tick, control: e.control, value: e.value });
      events.set(e.channel, list);
      if (e.control === VOLUME) maxVolume = Math.max(maxVolume, e.value);
    }
  }
  for (const list of events.values()) list.sort((a, b) => a.tick - b.tick);
  return (channel, tick) => {
    const list = events.get(channel);
    if (!list) return 1;
    let volume = maxVolume;
    let expression = 127;
    for (const e of list) {
      if (e.tick > tick) break;
      if (e.control === VOLUME) volume = e.value;
      else expression = e.value;
    }
    return (maxVolume > 0 ? volume / maxVolume : 1) * (expression / 127);
  };
}

/**
 * tick → 초 (템포 지도를 따라). 템포 구간마다 시작 tick·초를 미리 셈해 두고 이분 탐색으로 구간을 찾는다
 * (템포가 수백 개인 곡에서 음마다 템포 목록을 처음부터 훑지 않게). tempo는 tick 순으로 정렬돼 있어야 한다
 */
export function tickSeconds(tempo: readonly { tick: number; us: number }[], ppq: number): (tick: number) => number {
  // 구간 k: startTick[k]부터 us[k]. 첫 템포 앞은 기본 120 (500000us)
  const startTick = [0];
  const startSec = [0];
  const us = [500_000];
  for (const t of tempo) {
    const k = startTick.length - 1;
    // 같은 tick의 템포가 여럿이면 나중 것이 이긴다 (전과 같음)
    const tick = Math.max(t.tick, startTick[k]!);
    const sec = startSec[k]! + ((tick - startTick[k]!) * us[k]!) / ppq / 1e6;
    if (tick === startTick[k]) {
      us[k] = t.us;
    } else {
      startTick.push(tick);
      startSec.push(sec);
      us.push(t.us);
    }
  }
  return (tick) => {
    // tick보다 앞에서 시작한 마지막 구간 (tick과 같은 자리의 템포는 그 tick의 초에 영향을 주지 않는다)
    let lo = 0;
    let hi = startTick.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (startTick[mid]! < tick) lo = mid;
      else hi = mid - 1;
    }
    return startSec[lo]! + ((tick - startTick[lo]!) * us[lo]!) / ppq / 1e6;
  };
}

/** 동시에 울리는 음 수의 최대 */
export function polyphony(notes: readonly RawNote[]): number {
  const edges: [number, number][] = [];
  for (const n of notes) {
    edges.push([n.start.n / n.start.d, 1]);
    edges.push([(n.start.n * n.dur.d + n.dur.n * n.start.d) / (n.start.d * n.dur.d), -1]);
  }
  edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let now = 0;
  let max = 0;
  for (const [, d] of edges) max = Math.max(max, (now += d));
  return max;
}
