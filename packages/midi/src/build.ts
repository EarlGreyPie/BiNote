import {
  soundingShift,
  velocityToVolume,
  add,
  charLimitAt,
  fitTempos,
  measureTempoFit,
  meterMap,
  tempoKeepPoints,
  pickupOf,
  playedEnd,
  playedOf,
  playedStart,
  withPlayed,
  cmp,
  holdsTone,
  keepHeardOf,
  withHeard,
  sub,
  emptySong,
  meterGrid,
  mul,
  normalizeTempo,
  shortestLength,
  STANDARD_TUNING,
  rat,
  toFloat,
  ZERO,
  type GameProfile,
  type InstrumentRef,
  type LengthLimit,
  type LossItem,
  type KeyEvent,
  type Marker,
  type Note,
  type Player,
  type PlayerTab,
  type Rat,
  type Song,
  type TempoEvent,
  type TimeSigEvent,
  type Track,
} from "@mmlce/core";
import { DRUM_KIT, drumKeepScore, INSTRUMENTS, instrumentInGame, isKit, pitchNameOf, staffBars, staffNoteNames } from "@mmlce/core";
import { trackColor } from "@mmlce/fileio";
import type { MidiAnalysis, MidiPart } from "./analyze.js";
import { fitGridNotes } from "./writable.js";
import { compressChords, type CompressOptions, type CompressOrder, type CompressPreset } from "./compress.js";
import { drumInstrument, drumKeyPitch, drumKitPitch, suggestionIn } from "./gm.js";
import { songImportance, type SongImportance } from "./importance.js";
import { prepareQuantize, tidy, type GridNote, type PreparedQuantize, type QuantizeOptions, type QuantizeResult } from "./quantize.js";
import { assignVoices } from "./voices.js";
import { prepareBeatQuantize, type BeatGridStats } from "./beatGrid.js";
import { fillRests } from "./fill.js";
import { applyGraces, applySlurs, type SlurMode, type SlurReport } from "./scoreMarks.js";
import { accentParts, applyTechniques, type GpConvert, type GpTechniqueResult } from "./gp/gpTechniques.js";
import { attenuateChords, fillVolume } from "./attenuate.js";
import { mmlPitchRange, canWriteExactly, gameTimeline, gameTimelineOf, measureTracks, mergeVoices, outgrown, timelineCovers, timelineText } from "@mmlce/mml";

/** 악기 지정 화면에서 정한 연주자 하나 */
export interface PlayerPlan {
  readonly name: string;
  readonly instrument: InstrumentRef;
  /** 이 연주자에게 모을 MIDI 파트 id. 드럼 파트는 타악기 연주자로만 넣는다 */
  readonly parts: readonly string[];
  /** 목표 화음 수 (트랙 수). maxChordsPerPlayer보다 크면 같은 악기 연주자를 여럿 만든다 */
  readonly chords: number;
  readonly preset?: CompressPreset;
  /** 먼저 뺄 손의 화음음 (outer 프리셋) */
  readonly dropFirst?: "both" | "right" | "left";
  /** 빼지 않을 파트 (멜로디 보호) */
  readonly protect?: readonly string[];
  /** 곡 전체 화음을 손실로 나눌 때(allocateByLoss) 0화음까지 줄여도 된다. 이 표시가 있고 chords가 0이면 그 연주자는 만들지 않는다 */
  readonly droppable?: boolean;
}

export interface ImportPlan {
  readonly players: readonly PlayerPlan[];
  readonly quantize?: QuantizeOptions;
  /** 압축으로 빠진 소리를 쉬는 채널에 다시 넣는다 (기본 켬) */
  readonly fill?: boolean;
  /** 화음 병합: 잠깐 늘어난 화음 음만 든 드문 트랙의 음을 쉬는 트랙으로 옮기고 빈 트랙은 뺀다 (기본 켬) */
  readonly merge?: boolean;
  /** 화음감쇠: 손마다 함께 치는 음 수만큼 v를 낮춘다 (기본 켬). 이미 감쇠한 v가 적힌 파일(BiNote가 쓴 MusicXML)은 끈다 */
  readonly attenuate?: boolean;
  /**
   * 서스테인 페달 (MIDI CC64, MusicXML 페달). 건반 녹음 줄의 "페달"과 같은 이름·뜻이다.
   * - keep (끝까지 살리기, 기본): 페달로 늘인 길이를 그대로 쓴다 (1.1.0-beta.8까지의 가져오기)
   * - trim (꼬리부터 줄이기): 화음 수가 넘치는 자리에서 새로 친 음을 빼기 전에 페달 꼬리(손을 뗀 뒤 부분)를 먼저 끊는다
   * - ignore (무시): 손을 뗀 자리에서 끝낸다
   */
  readonly pedal?: PedalMode;
  /** MIDI 채널 볼륨(CC7)·익스프레션(CC11)을 치는 순간 값으로 세기에 곱한다 (결정 6.3, 기본 켬). 끄면 세기만 */
  readonly controllers?: boolean;
  /**
   * 템포 받는 방식 (실험실 beatGrid). 없으면 지금처럼 템포마다 반올림하고 아무것도 재지 않는다.
   * - fit (오차 묶기): 지킬 자리(마디선·받은 템포 자리)가 허용 오차 안이 되게 정수 템포를 고른다 (@mmlce/core fitTempos)
   * - round (하나씩 반올림): 지금과 같은 템포에 어긋남만 잰다
   * 받은 템포가 모두 정수면 두 방식 결과가 같다 (반올림할 것이 없다)
   */
  readonly tempoFit?: { readonly mode: "fit" | "round"; readonly toleranceMs: number };
  /** Basic Scriptor 상태 글(kind=·pedal=)이 마커로 왔으면 곡 마커로 옮기지 않는다 (실험실 beatGrid) */
  readonly dropBsStatus?: boolean;
  /**
   * 연주 시각 남기기 (실험실 beatGrid, 설계 6장): 칸에 맞춘 음마다 받은 시작·끝을 Note.played(어긋난 양)로 남긴다.
   * 칸에 맞추지 않는 가져오기(exact·keepTiming)와 Basic Scriptor 상태 글이 grid=beat인 파일(이미 격자에 붙음)은 남기지 않는다
   */
  readonly keepPlayed?: boolean;
  /**
   * 원곡에서 받은 길이 남기기 (실험실 lengthFit): 손 길이와 페달이 따로 온 피아노 파트(MidiPart.heard)의 음마다 손 길이와
   * 페달 울림 끝을 Note.heard로 남긴다. 페달 설정(pedal)과 상관없이 받은 그대로 적는다
   */
  readonly keepHeard?: boolean;
  /**
   * 화음이 넘치는 자리에서 남기는 차례 (compress.ts, 기본 pitch). fresh(새 음 먼저)면 한 연주자에 모은 여러 MIDI 파트의 같은 음도 하나로 합치고,
   * 두 손 구분은 같은 악기 번호의 두 파트(또는 악보의 큰보표)일 때만 파트로 한다
   */
  readonly order?: CompressOrder;
  /** 여러 파트에 겹친 같은 음은 하나만: 같은 높이가 DOUBLE_SECONDS 안에 같은 게임 악기로 가는 다른 파트에도 있으면 가장 센 음만 남긴다 (드럼 제외, 기본 끔) */
  readonly dedupeAcrossParts?: boolean;
  /**
   * 악보(MusicXML)의 이음줄 (1.1.5, 기본 keep). exact 가져오기에서만 쓴다.
   * - keep (그대로): 음 길이를 바꾸지 않는다
   * - join (틈 없이 잇기): 이음줄 안의 음을 다음 음 시작까지 늘인다. 음마다 새로 친다
   * - tie (&로 잇기): 맞닿은 음을 &로 잇는다. 소리가 줄지 않는 악기에서만, 음색 경계를 넘지 않는 자리만
   */
  readonly slurs?: SlurMode;
  /** 악보의 꾸밈음을 본음 앞에 가장 짧은 음으로 넣는다 (1.1.5, 기본 끔). exact 가져오기에서만 쓴다 */
  readonly graces?: boolean;
  /** 기타 프로의 주법을 앱의 주법 도구로 옮긴다 (실험실 gpImport, 기본은 옮기지 않음). exact 가져오기에서만 쓴다 */
  readonly techniques?: readonly GpConvert[];
}

/** 템포 받기 결과 (ImportPlan.tempoFit이 있고 받은 템포에 소수가 있을 때) */
export interface TempoFitReport {
  readonly mode: "fit" | "round";
  /** 받은 템포 수 */
  readonly before: number;
  /** 곡에 넣은 템포 수 */
  readonly after: number;
  /** 지킬 자리가 가장 많이 어긋난 양(ms) */
  readonly maxErrorMs: number;
  /** 허용 오차를 넘은 지킬 자리 (손실 목록 한 줄, 없으면 count 0) */
  readonly over: LossItem;
}

/** 이 시간(초) 안에 시작한 같은 높이의 음은 파트가 달라도 같은 음으로 본다 (dedupeAcrossParts) */
const DOUBLE_SECONDS = 0.05;

/**
 * 여러 파트가 함께 가진 같은 음(한 소리를 스템마다 받아 적은 것 등)을 하나만 남긴다: 가장 센 음, 세기가 같으면 음이 더 많은 파트의 음.
 * 드럼은 그대로 둔다. 같은 파트 안의 되풀이는 지우지 않는다. groupOf가 같은 파트끼리만 견준다 (가져오기는 게임 악기: 다른 악기로 가는
 * 음까지 지우면 베이스 음이 현 음으로 바뀌는 것처럼 그 악기의 음이 사라진다). ignore는 곡에 넣지 않을 파트 (거기 있는 음 때문에 다른 파트 음을 지우지 않게)
 */
export function dedupeParts(parts: readonly MidiPart[], ignore: ReadonlySet<string> = new Set(), groupOf: (part: MidiPart) => string = () => ""): { parts: MidiPart[]; removed: number } {
  const byPitch = new Map<string, { readonly part: MidiPart; readonly note: MidiPart["notes"][number] }[]>();
  for (const part of parts) {
    if (part.drum || ignore.has(part.id)) continue;
    const group = groupOf(part);
    for (const note of part.notes) {
      const key = `${note.pitch}:${group}`;
      const list = byPitch.get(key);
      if (list) list.push({ part, note });
      else byPitch.set(key, [{ part, note }]);
    }
  }
  const drop = new Set<MidiPart["notes"][number]>();
  for (const list of byPitch.values()) {
    list.sort((a, b) => a.note.seconds - b.note.seconds);
    for (let i = 0; i < list.length; ) {
      let j = i + 1;
      let best = list[i]!;
      while (j < list.length && list[j]!.note.seconds - list[i]!.note.seconds <= DOUBLE_SECONDS + 1e-9) {
        const x = list[j++]!;
        const louder = x.note.velocity - best.note.velocity;
        if (louder > 0 || (louder === 0 && x.part.notes.length > best.part.notes.length)) best = x;
      }
      for (const x of list.slice(i, j)) if (x.part !== best.part) drop.add(x.note);
      i = j;
    }
  }
  if (drop.size === 0) return { parts: [...parts], removed: 0 };
  return { parts: parts.map((p) => (p.notes.some((n) => drop.has(n)) ? { ...p, notes: p.notes.filter((n) => !drop.has(n)) } : p)), removed: drop.size };
}

/** 채널 볼륨·익스프레션 배율(gain)을 세기에 곱한다. 끄면 그대로 */
export function applyControllers(parts: readonly MidiPart[], on: boolean): MidiPart[] {
  if (!on) return [...parts];
  return parts.map((p) =>
    p.notes.some((n) => n.gain !== undefined)
      ? { ...p, notes: p.notes.map((n) => (n.gain === undefined ? n : { ...n, velocity: Math.max(1, Math.round(n.velocity * n.gain)) })) }
      : p,
  );
}

export type PedalMode = "trim" | "keep" | "ignore";

/** 받은 손 끝·페달 끝을 음에 달아 둔다 (페달 설정이 길이를 바꾸기 전에) */
function markHeard(parts: readonly MidiPart[], on: boolean): readonly MidiPart[] {
  if (!on) return parts;
  return parts.map((p) =>
    p.heard
      ? { ...p, notes: p.notes.map((n) => ({ ...n, heard: n.hand ? { hand: add(n.start, n.hand), pedal: add(n.start, n.dur) } : { hand: add(n.start, n.dur) } })) }
      : p,
  );
}

/** 페달 설정대로 파트 음의 길이를 정한다. trim만 손 길이(hand)를 넘겨 화음 압축이 꼬리를 먼저 자르게 한다 */
export function applyPedal(parts: readonly MidiPart[], mode: PedalMode): MidiPart[] {
  if (mode === "trim") return [...parts];
  return parts.map((p) =>
    p.notes.some((n) => n.hand)
      ? {
          ...p,
          notes: p.notes.map((n) => {
            if (!n.hand) return n;
            const { hand, ...rest } = n;
            return mode === "ignore" ? { ...rest, dur: hand } : rest;
          }),
        }
      : p,
  );
}

export interface ImportResult {
  readonly song: Song;
  readonly grid: number;
  readonly tripletBeats: number;
  /**
   * 같은 자리의 같은 음이 되어 하나로 합쳐진 음 수. 칸에 맞추며 모인 음과,
   * 연주자 악기로 바꾼 뒤(드럼의 여러 높이를 타악기 한 높이로 등) 모인 음을 함께 센다
   */
  readonly merged: number;
  /**
   * 계획의 연주자(plan 순번)별로 압축에서 뺀 음 수와 끝을 자른 음 수. notes: 압축 전 음 수, lost: 그 가운데 끝까지 만든 곡에서
   * 제자리에 치지 않는 음 수 (채우기가 제자리에 되살린 음은 빠진다). 0화음으로 뺀 연주자는 player가 빈 글이고 모두 lost다
   */
  readonly compressed: readonly { readonly plan: number; readonly player: string; readonly dropped: number; readonly shortened: number; readonly filled: number; readonly merged: number; readonly tailsTrimmed: number; readonly notes: number; readonly lost: number }[];
  /** 마비노기 타악기로 바꿀 수 없어 뺀 드럼 음 수 */
  readonly unmappedDrums: number;
  /** 여러 파트에 겹쳐 지운 같은 음 수 (ImportPlan.dedupeAcrossParts) */
  readonly doubled?: number;
  /** 칸 맞춤 없이(exact) 가져올 때 게임 길이로 적을 수 없어 자리·길이를 가장 가까운 적을 수 있는 값으로 맞춘 음 수 */
  readonly fitted?: number;
  /** exact로 가져올 때 프로필 옥타브 범위 밖이라 옥타브째 접어 넣은 음 수 */
  readonly folded?: number;
  /** exact로 가져올 때 소수라 반올림한 템포 수와 게임 범위 밖이라 범위 끝으로 맞춘 템포 수 */
  readonly tempoFixed?: { readonly rounded: number; readonly clamped: number };
  /** 템포 받기 결과 (실험실 beatGrid, 받은 템포에 소수가 있을 때만) */
  readonly tempoFit?: TempoFitReport;
  /** 이음줄을 이은 결과 (ImportPlan.slurs가 join·tie일 때) */
  readonly slurs?: SlurReport;
  /** 넣은 꾸밈음 묶음 (ImportPlan.graces). RawGrace.id 목록이고, 나머지는 자리가 없거나 음이 빠져 넣지 못했다 */
  readonly graces?: ReadonlySet<string>;
  /** 옮긴 주법 (ImportPlan.techniques) */
  readonly techniques?: GpTechniqueResult;
  /** 박마다 격자로 맞췄을 때 칸별 박 수와 음이 옮겨진 거리 */
  readonly beatGrid?: BeatGridStats;
}

/** 곡에서 박자가 바뀌는 자리 (첫 박자표와 못갖춘마디 뒤 본 박자표는 빼고). 가져오기 뒤 손볼 자리 목록에 쓴다 */
export function meterChanges(song: Pick<Song, "timeSig">): LossItem {
  const sigs = [...song.timeSig].sort((a, b) => cmp(a.at, b.at));
  const pickup = pickupOf(sigs);
  const at = sigs.slice(1).filter((s) => !(pickup && cmp(s.at, pickup.length) === 0)).map((s) => s.at);
  return { kind: "midi-meter-change", count: at.length, at };
}

/**
 * 기본 계획: 드럼이 아닌 파트는 GM 악기 번호와 추천 악기가 같으면 한 연주자로 묶고(MIDI 오른손·왼손 트랙 등),
 * MusicXML 파트(group)는 같은 파트의 보표끼리만 묶는다. 드럼은 큰북·심벌즈 연주자로 나누고, 드럼이 있는 PC 곡에서는 드럼 연주자 하나로 둔다. 화음 수는 프로필의 연주자당 최대.
 * mergeSameInstrument: GM 번호가 달라도 추천 악기가 같으면 한 연주자로 묶는다 (화음 자리를 나눠 갖지 않게)
 */
export function suggestPlan(analysis: MidiAnalysis, profile: GameProfile, options: { readonly mergeSameInstrument?: boolean } = {}): ImportPlan {
  const players: PlayerPlan[] = [];
  // MIDI: 악기 번호와 추천 악기가 모두 같은 파트끼리. MusicXML: 같은 파트(큰보표 두 손)끼리만 (group)
  const byProgram = new Map<string, MidiPart[]>();
  for (const part of analysis.parts) {
    if (part.drum) continue;
    const key = part.group !== undefined ? `g:${part.group}` : `${options.mergeSameInstrument ? "" : part.program}:${suggestionIn(profile, part).canonical}`;
    const list = byProgram.get(key) ?? [];
    list.push(part);
    byProgram.set(key, list);
  }
  for (const parts of byProgram.values()) {
    const s = suggestionIn(profile, parts[0]!);
    players.push({
      name: parts.map((p) => p.name).filter((v, i, a) => a.indexOf(v) === i).join(" + "),
      instrument: instrumentRef(s.canonical),
      parts: parts.map((p) => p.id),
      chords: profile.maxChordsPerPlayer,
    });
  }
  const drums = analysis.parts.filter((p) => p.drum).map((p) => p.id);
  if (drums.length > 0) {
    // 드럼이 있는 게임(PC)에서는 드럼 하나가 모두 친다. 한꺼번에 치는 부위가 있어 화음을 쓴다
    if (instrumentInGame(profile, DRUM_KIT)) players.push({ name: DRUM_KIT, instrument: instrumentRef(DRUM_KIT), parts: drums, chords: profile.maxChordsPerPlayer });
    else for (const canonical of ["bass-drum", "cymbal"] as const) {
      players.push({ name: canonical, instrument: instrumentRef(canonical), parts: drums, chords: 1 });
    }
  }
  return { players };
}

export function instrumentRef(canonical: string): InstrumentRef {
  const info = INSTRUMENTS.find((i) => i.id === canonical);
  return info?.program !== undefined ? { canonical, program: info.program } : { canonical };
}

/**
 * 화음 병합 (mergeVoices). 옮길 때 센 글자 수에는 템포가 빠져 있으므로 게임 글자 수로 다시 재고,
 * 한도를 새로 넘은 트랙은 받지 않게 하고 다시 병합한다 (곡 메뉴 화음 병합과 같다). 더 막을 트랙이 없으면 병합하지 않는다
 */
function mergeWithinLimit(voices: readonly Note[][], limit: readonly number[], tempo: readonly TempoEvent[], songOf: (list: readonly (readonly Note[])[]) => Song, profile: GameProfile): ReturnType<typeof mergeVoices> {
  const before = measureTracks(songOf(voices), profile);
  const closed = new Set<number>();
  for (;;) {
    const m = mergeVoices(voices, { limit, tempo: tempo.map((e) => e.at), profile, closed });
    if (m.moved === 0) return m;
    // 비운 트랙도 자리에 둔 채 잰다 (트랙 번호가 그대로 맞게)
    const grown = outgrown(before, measureTracks(songOf(m.tracks), profile)).map((id) => Number(id.slice(1)) - 1);
    if (grown.length === 0) return m;
    const size = closed.size;
    for (const k of grown) {
      const had = new Set(voices[k]);
      if (m.tracks[k]!.some((n) => !had.has(n))) closed.add(k);
    }
    if (closed.size === size) return { tracks: voices.map((v) => [...v]), moved: 0 };
  }
}

export function midiToSong(analysis: MidiAnalysis, plan: ImportPlan, profile: GameProfile, title = ""): ImportResult {
  const bar = pickupBar(analysis);
  return bar ? withPickup(analysis, bar, plan, profile, title) : midiToSongPlain(analysis, plan, profile, title);
}

/** 못갖춘마디 곡이면 그 첫 박자표와 본 박자표 */
function pickupBar(analysis: MidiAnalysis): { first: TimeSigEvent; main: TimeSigEvent } | undefined {
  const sigs = [...analysis.timeSig].sort((a, b) => cmp(a.at, b.at));
  const first = sigs[0];
  const main = sigs.find((s) => cmp(s.at, ZERO) > 0);
  if (!analysis.pickup || !first || cmp(first.at, ZERO) !== 0 || !main) return undefined;
  return { first, main };
}

/** 못갖춘마디를 본 박자 한 마디로 채운 분석 (withPickup의 앞 절반). pad = 앞에 넣은 빈자리 */
function padPickup(analysis: MidiAnalysis, main: TimeSigEvent, plan: ImportPlan): { analysis: MidiAnalysis; pad: Rat } {
  const length = main.at;
  const measure = meterGrid(main).measure;
  const shiftable = !plan.quantize?.exact && !analysis.keepTiming;
  const bars = Math.ceil(toFloat(length) / toFloat(measure) - 1e-9);
  const pad = shiftable ? sub(mul(measure, rat(Math.max(1, bars))), length) : ZERO;
  if (pad.n === 0) return { analysis: { ...analysis, pickup: false }, pad };
  const later = (at: Rat) => add(at, pad);
  const shifted: MidiAnalysis = {
    ...analysis,
    pickup: false,
    parts: analysis.parts.map((p) => ({ ...p, notes: p.notes.map((n) => ({ ...n, start: later(n.start) })) })),
    tempo: analysis.tempo.map((t) => (cmp(t.at, ZERO) === 0 ? t : { ...t, at: later(t.at) })),
    timeSig: [{ at: ZERO, beats: main.beats, unit: main.unit }, ...analysis.timeSig.filter((s) => cmp(s.at, ZERO) > 0).map((s) => ({ ...s, at: later(s.at) }))],
    ...(analysis.markers ? { markers: analysis.markers.map((m) => ({ ...m, at: later(m.at) })) } : {}),
    ...(analysis.keys ? { keys: analysis.keys.map((k) => (cmp(k.at, ZERO) === 0 ? k : { ...k, at: later(k.at) })) } : {}),
  };
  return { analysis: shifted, pad };
}

/**
 * 못갖춘마디 곡 가져오기. 칸 맞춤은 0이 아니라 본 마디 시작(main.at)에 맞춰야 박이 칸에 맞는다(첫 마디가 59/64처럼 칸 수가
 * 딱 떨어지지 않아도). 그래서 못갖춘마디를 본 박자 한 마디로 채우도록 앞에 빈자리(pad)를 넣어 가져온 뒤 그만큼 다시 당긴다.
 * 곡의 박자표는 [0: 못갖춘마디 박자표(pickup), main.at: 본 박자표, 그 뒤 바뀜]이다. exact·keepTiming은 칸에 맞추지 않으니 당기지 않는다
 */
function withPickup(
  analysis: MidiAnalysis,
  { first, main }: { first: TimeSigEvent; main: TimeSigEvent },
  plan: ImportPlan,
  profile: GameProfile,
  title: string,
): ImportResult {
  const length = main.at;
  const { analysis: padded, pad } = padPickup(analysis, main, plan);
  const result = midiToSongPlain(padded, plan, profile, title);
  const song = result.song;
  const back = (at: Rat) => (cmp(at, pad) <= 0 ? ZERO : sub(at, pad));
  const tracks = song.tracks.map((t) => ({
    ...t,
    notes: t.notes.map((n) => {
      const start = back(n.start);
      const end = sub(add(n.start, n.dur), pad);
      const moved = { ...n, start, dur: cmp(end, start) > 0 ? sub(end, start) : n.dur };
      // 연주 시각도 같이 당긴다 (어긋난 양을 당긴 자리 기준으로 다시 적는다)
      return playedOf(n) ? withPlayed(moved, sub(playedStart(n), pad), sub(playedEnd(n), pad)) : moved;
    }),
  }));
  const tempo: TempoEvent[] = [];
  for (const t of song.tempo) {
    const at = back(t.at);
    if (tempo.length > 0 && cmp(tempo.at(-1)!.at, at) === 0) tempo[tempo.length - 1] = { ...t, at };
    else tempo.push({ ...t, at });
  }
  const timeSig: TimeSigEvent[] = [
    { at: ZERO, beats: first.beats, unit: first.unit, pickup: true },
    { at: length, beats: main.beats, unit: main.unit },
    ...song.timeSig.map((s) => ({ ...s, at: back(s.at) })).filter((s) => cmp(s.at, length) > 0),
  ];
  const markers = song.markers.map((m) => ({ ...m, at: back(m.at) }));
  const keys = song.keys?.map((k) => ({ ...k, at: back(k.at) }));
  const fit = result.tempoFit;
  const tempoFit = fit ? { ...fit, over: { ...fit.over, at: fit.over.at.map(back) } } : undefined;
  return { ...result, ...(tempoFit ? { tempoFit } : {}), song: { ...song, tempo: normalizeTempo(tempo), timeSig, markers, ...(keys ? { keys } : {}), tracks } };
}

function midiToSongPlain(analysis: MidiAnalysis, plan: ImportPlan, profile: GameProfile, title: string): ImportResult {
  const { parts, partOf, doubled } = planParts(analysis, plan);
  const result = buildPlain(analysis, plan, profile, title, parts, partOf);
  return doubled > 0 ? { ...result, doubled } : result;
}

/** 계획이 쓰는 파트를 페달·채널 볼륨·겹친 음 설정대로 고친 것. doubled: 겹쳐 지운 음 수 */
function planParts(analysis: MidiAnalysis, plan: ImportPlan): { parts: MidiPart[]; partOf: Map<string, MidiPart>; doubled: number } {
  const used = new Set(plan.players.flatMap((p) => p.parts));
  let parts = applyControllers(
    applyPedal(
      markHeard(analysis.parts.filter((p) => used.has(p.id)), !!plan.keepHeard),
      plan.pedal ?? "keep",
    ),
    plan.controllers ?? true,
  );
  let doubled = 0;
  if (plan.dedupeAcrossParts) {
    const kept = new Set(plan.players.filter((p) => !isDropped(p)).flatMap((p) => p.parts));
    const instrument = new Map(plan.players.flatMap((p) => p.parts.map((id) => [id, p.instrument.canonical] as const)));
    const out = dedupeParts(parts, new Set([...used].filter((id) => !kept.has(id))), (p) => instrument.get(p.id) ?? "");
    parts = out.parts;
    doubled = out.removed;
  }
  return { parts, partOf: new Map(parts.map((p) => [p.id, p])), doubled };
}

/** "빼도 됨" 표시가 있고 0화음이라 만들지 않는 연주자 */
const isDropped = (pp: PlayerPlan) => !!pp.droppable && pp.chords < 1;

/**
 * 프로필 옥타브 밖 높이를 옥타브째 접은 파트들 (exact 가져오기). 드럼은 타악기 높이로 바뀌니 그대로.
 * 내려 적는 악기(writtenBy)가 받는 파트는 그만큼 높은 음까지 적을 수 있다
 */
function foldParts(parts: readonly MidiPart[], profile: GameProfile, players: readonly PlayerPlan[]): { parts: MidiPart[]; folded: number } {
  const low = (profile.octave.min + 1) * 12;
  const high = Math.min(127, (profile.octave.max + 1) * 12 + 11);
  const roomOf = new Map(parts.map((p) => [p.id, Math.min(...players.filter((pp) => pp.parts.includes(p.id)).map((pp) => soundingShift(profile, pp.instrument.canonical)))]));
  let folded = 0;
  const fold = (pitch: number, top: number) => {
    let p = pitch;
    while (p < low) p += 12;
    while (p > top) p -= 12;
    if (p !== pitch) folded++;
    return p;
  };
  /** 꾸밈음은 본음을 접은 만큼 함께 옮긴 뒤, 그래도 밖이면 따로 접는다 */
  const foldNote = (n: MidiPart["notes"][number], top: number) => {
    const moved = movedNote(n, fold(n.pitch, top) - n.pitch);
    return moved.grace ? { ...moved, grace: { ...moved.grace, notes: moved.grace.notes.map((g) => ({ ...g, pitch: fold(g.pitch, top) })) } } : moved;
  };
  const out = parts.map((p) => {
    if (p.drum) return p;
    const top = high + roomOf.get(p.id)!;
    return { ...p, notes: p.notes.map((n) => (n.pitch < low || n.pitch > top || n.grace ? foldNote(n, top) : n)) };
  });
  return { parts: out, folded };
}

function buildPlain(
  analysis: MidiAnalysis,
  plan: ImportPlan,
  profile: GameProfile,
  title: string,
  parts: readonly MidiPart[],
  partOf: ReadonlyMap<string, MidiPart>,
): ImportResult {
  if (plan.quantize?.exact) {
    // 프로필 옥타브(o0~o9 등)로 적을 수 없는 높이는 옥타브째 접는다 (o-1로 잘못 쓰이거나 버려지지 않게). 드럼은 타악기 높이로 바뀌니 그대로
    const techniques = plan.techniques?.length ? plan.techniques : undefined;
    const { parts: inRange, folded } = foldParts(techniques?.includes("accent") ? accentParts(parts) : parts, profile, plan.players);
    const exactPartOf = new Map(inRange.map((p) => [p.id, p]));
    const sources = new Map<string, GridNote>();
    const result = assemble(analysis, plan, profile, title, exactPartOf, exactPlace(inRange), true, sources);
    let fitted = 0;
    const tracks = result.song.tracks.map((t) => {
      const f = fitWritable(t.notes, profile.length);
      fitted += f.moved;
      return f.moved > 0 ? { ...t, notes: f.notes } : t;
    });
    // 악보 기호는 자리·길이를 다 정한 뒤에. 꾸밈음이 나중이다: 늘인 음의 꼬리를 깎아 들어가고, 되돌리면 이은 음이 돌아온다
    let song: Song = { ...result.song, tracks };
    const slurred = plan.slurs && plan.slurs !== "keep" ? applySlurs(song, sources, plan.slurs, profile) : undefined;
    song = slurred?.song ?? song;
    const graced = plan.graces ? applyGraces(song, sources, profile) : undefined;
    song = graced?.song ?? song;
    const technique = techniques && applyTechniques(song, sources, techniques, profile);
    song = technique?.song ?? song;
    return { ...result, song, fitted, folded, ...(technique ? { techniques: technique.result } : {}), ...(slurred ? { slurs: plan.slurs === "tie" ? { ...slurred.report, made: song.tracks.reduce((s, t) => s + t.notes.filter((n) => n.tie === "next").length, 0) } : slurred.report } : {}), ...(graced ? { graces: graced.placed } : {}) };
  }
  const beat = beatQuantizer(analysis, parts, plan);
  if (beat) {
    const result = assemble(analysis, plan, profile, title, partOf, beat.place());
    return { ...result, beatGrid: beat.stats() };
  }
  const prepared = prepareQuantize(parts, analysis.tempo, plan.quantize);
  const build = (q: QuantizeResult) => assemble(analysis, plan, profile, title, partOf, q);
  const result = !plan.quantize?.straighten || prepared.suspect.length === 0 ? build(prepared.place()) : straighten(prepared, build);
  // 박마다 칸이 달라 한 트랙에서 이웃한 음 사이에 생긴, 게임에 없는 길이를 없앤다
  const keep = keepsPlayed(analysis, plan);
  const tracks = result.song.tracks.map((t) => {
    const fitted = fitGridNotes(t.notes, profile.length) ?? fitWritable(t.notes, profile.length);
    const placed = new Map(t.notes.map((n) => [n.id, n]));
    // 받은 손 끝·페달 끝은 제자리에 두고, 다듬으며 옮긴 시작에서 다시 잰다
    const notes = fitted.notes.map((n) => keepHeardOf(placed.get(n.id) ?? n, n));
    if (!keep) return { ...t, notes };
    // 연주 시각은 어긋난 양으로 적혀 있으니, 자리를 다듬은 음은 받은 시작·끝(절대 자리)으로 다시 적는다.
    // 칸에 딱 맞아 적지 않았던 음도 다듬으며 옮겼으면 받은 자리가 남게 한다
    const before = new Map(t.notes.map((n) => [n.id, n]));
    return { ...t, notes: notes.map((n) => {
      const was = before.get(n.id);
      return !was || was === n ? n : withPlayed(n, playedStart(was), playedEnd(was));
    }) };
  });
  return { ...result, song: { ...result.song, tracks } };
}

/** 칸에 맞춘 음에 받은 시작·끝을 연주 시각으로 남기는 가져오기인가 (이미 격자에 붙은 파일은 남기지 않는다) */
const keepsPlayed = (analysis: MidiAnalysis, plan: ImportPlan) => !!plan.keepPlayed && !analysis.keepTiming && analysis.bs?.grid !== "beat";

/**
 * 박마다 고르기로 가져오면 그 박 격자 (아니면 undefined). 가져오기(midiToSongPlain)와 화음 손실 어림(lossCurves)이 같이 부른다.
 * 박은 곡에 넣을 박자표(32분 칸에 맞춘 것)의 마디선에서 센다. 박 길이는 받은 소수 템포로 잰다
 */
function beatQuantizer(analysis: MidiAnalysis, parts: readonly MidiPart[], plan: ImportPlan): ReturnType<typeof prepareBeatQuantize> | undefined {
  if (plan.quantize?.grid !== "beat" || analysis.keepTiming) return undefined;
  return prepareBeatQuantize(parts, analysis.tempo, songTimeSig(analysis.timeSig, (at) => rat(Math.round(toFloat(at) * 32), 32)), plan.quantize);
}

/**
 * 칸에 맞추지 않고 적힌 위치·길이 그대로 (MusicXML). 같은 파트의 같은 음 겹침만 정리한다.
 * grid는 빈 채널 채우기의 가장 짧은 길이(16분음표)에만 쓰인다
 */
function exactPlace(parts: readonly MidiPart[]): QuantizeResult {
  const notes = parts.flatMap((p) =>
    p.notes.map(
      (n): GridNote => ({
        start: n.start,
        dur: n.dur,
        pitch: n.pitch,
        velocity: n.velocity,
        part: p.id,
        ...(n.string !== undefined ? { string: n.string } : {}),
        ...(n.name !== undefined ? { name: n.name } : {}),
        ...(n.voice !== undefined ? { voice: n.voice } : {}),
        ...(n.hand !== undefined ? { hand: n.hand } : {}),
        ...(n.slurTo !== undefined ? { slurTo: n.slurTo } : {}),
        ...(n.grace !== undefined ? { grace: n.grace } : {}),
        ...(n.stroke !== undefined ? { stroke: n.stroke } : {}),
        ...(n.tech !== undefined ? { tech: n.tech } : {}),
      }),
    ),
  );
  const out = tidy(notes);
  return { notes: out, grid: 16, tripletBeats: 0, quintupletBeats: 0, septupletBeats: 0, nonupletBeats: 0, eighthQuintuplets: 0, barQuintuplets: 0, merged: notes.length - out.length, suspect: [] };
}

/**
 * x에 가장 가까운, 그 길이 한도로 적을 수 있는 값: 가장 짧은 음표(지금 1/64)의 배수, 또는 그 셋잇단(지금 1/48)의 배수 가운데
 * 실제로 적을 수 있는 것 (가장 짧은 음표의 배수는 늘 적을 수 있다)
 */
function nearestWritable(x: Rat, limit: LengthLimit): Rat {
  const max = limit.max;
  const a = rat(Math.round(toFloat(x) * max), max);
  const tri = (max * 3) / 4;
  if (!Number.isInteger(tri)) return a;
  const b = rat(Math.round(toFloat(x) * tri), tri);
  const gap = (y: Rat) => Math.abs(toFloat(sub(y, x)));
  return gap(b) < gap(a) && canWriteExactly(b, limit) ? b : a;
}

/**
 * 한 트랙 음의 자리·길이를 게임 MML로 정확히 적을 수 있게 맞춘다 (칸 맞춤 없이 가져온 악보용).
 * 앞 음 끝에서 이 음까지의 쉼과 음 길이를 적을 수 없으면(1/128 같은 길이) 가장 가까운 가장 짧은 음표(1/64)·그 셋잇단(1/48) 배수로 옮긴다.
 * 그대로 두면 출력기가 그 음을 쓰지 못해 음과 자리가 사라진다. 음은 빼지 않는다. moved: 자리나 길이가 바뀐 음 수
 */
export function fitWritable(notes: readonly Note[], limit: LengthLimit): { notes: Note[]; moved: number } {
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  const out: Note[] = [];
  const shortest = shortestLength(limit);
  let at: Rat = ZERO;
  let moved = 0;
  sorted.forEach((n, i) => {
    const end = add(n.start, n.dur);
    let start = cmp(n.start, at) < 0 ? at : n.start;
    const gap = sub(start, at);
    if (gap.n > 0 && !canWriteExactly(gap, limit)) start = add(at, nearestWritable(gap, limit));
    let dur = sub(end, start);
    // 앞 음에 밀려 시작이 제 끝을 넘은 음은 가장 짧은 음으로 (음의 길이는 물어볼 수 없다)
    if (cmp(dur, shortest) < 0) dur = shortest;
    else if (!canWriteExactly(dur, limit)) dur = later(nearestWritable(dur, limit), shortest);
    // 늘린 끝이 다음 음을 덮으면 다음 음 시작까지만 (그것도 적을 수 없으면 다음 음을 뒤로 민다)
    const next = sorted[i + 1];
    if (next && cmp(next.start, start) > 0 && cmp(add(start, dur), next.start) > 0) {
      const room = sub(next.start, start);
      if (canWriteExactly(room, limit)) dur = room;
    }
    if (cmp(start, n.start) !== 0 || cmp(dur, n.dur) !== 0) {
      moved++;
      out.push({ ...n, start, dur });
    } else out.push(n);
    at = add(start, dur);
  });
  return { notes: out, moved };
}

/** 곡 전체를 다시 만들어 맞대 보는 횟수의 한도. 넘으면 main 판정으로 둔다 */
const STRAIGHTEN_ROUNDS = 8;

/**
 * 밀린 음 곧게 맞추기: 셋잇단이 의심스러운 박을 정규 칸으로 맞춘다. 정규 칸으로 맞추면 글자가 준다. 다만 음 시작·끝이
 * 바뀌어 다른 음과 합쳐지거나 화음 한도·채우기·음량이 달라질 수 있으니, 바꾼 곡을 끝까지(압축·성부·채우기·음량) 만든 뒤
 * main 판정으로 만든 곡과 음 하나하나 맞대어(noteChanges) 하나도 달라지지 않을 때만 받아들인다.
 * 박마다 그 둘레만 먼저 만들어 거르고, 남은 박을 모두 바꾼 곡을 맞대어 달라진 음 둘레의 박을 빼고 다시 맞댄다.
 * 정해진 횟수 안에 맞지 않으면 main 판정 그대로 둔다
 */
function straighten(prepared: PreparedQuantize, build: (q: QuantizeResult) => ImportResult): ImportResult {
  const grid = prepared.grid;
  const main = build(prepared.place());
  const beats = new Set(
    prepared.suspect.filter((beat) => {
      const window = [(beat - 1) / 4, (beat + 2) / 4] as const;
      return noteChanges(build(prepared.place(new Set([beat]), window)), build(prepared.place(undefined, window)), grid)?.length === 0;
    }),
  );
  for (let round = 0; round < STRAIGHTEN_ROUNDS && beats.size > 0; round++) {
    const next = build(prepared.place(beats));
    const changed = noteChanges(next, main, grid);
    if (changed === undefined) break;
    if (changed.length === 0) return next;
    const before = beats.size;
    for (const beat of changed) for (const b of [beat - 1, beat, beat + 1]) beats.delete(b);
    if (beats.size === before) break;
  }
  return main;
}

/**
 * next가 main과 달라진 음이 있는 박(4분음표 순번) 목록. 연주자·트랙 구성이나 연주자별 음 수가 다르면 undefined.
 * 연주자마다 모든 트랙의 음을 시작·높이·트랙 순으로 맞대어 트랙·높이·v·붙임이 같고, 시작은 격자 한 칸 안에서만 옮겨졌고,
 * 바로 앞 음과의 앞뒤·같은 자리 관계가 같고, 끝도 격자 한 칸 안에서만 옮겨져야 한다(같은 트랙 다음 음에 바로 이어지던 음이
 * 계속 이어지면 더 앞당겨져도 괜찮다). 따로 치던 음이 한 자리 화음으로 모이거나, 다른 음으로 바뀌거나, 다른 트랙으로 옮겨 가거나,
 * 짧아지거나 음량이 바뀌면 그 음이 걸린다
 */
export function noteChanges(next: ImportResult, main: ImportResult, grid: number): number[] | undefined {
  const a = main.song;
  const b = next.song;
  if (a.tracks.length !== b.tracks.length || a.players.length !== b.players.length) return undefined;
  if (a.players.some((p, i) => p.id !== b.players[i]!.id || p.name !== b.players[i]!.name)) return undefined;
  if (a.tracks.some((t, i) => t.playerId !== b.tracks[i]!.playerId)) return undefined;
  const cell = rat(1, grid);
  const notesOf = (song: Song, playerId: string) =>
    song.tracks
      .flatMap((t, track) => (t.playerId === playerId ? t.notes.map((note) => ({ note, track })) : []))
      .sort((x, y) => cmp(x.note.start, y.note.start) || x.note.pitch - y.note.pitch || x.track - y.track);
  const changed: number[] = [];
  const beatsOf = (n: Note) => [Math.floor(toFloat(n.start) * 4 + 1e-9), Math.floor(toFloat(add(n.start, n.dur)) * 4 + 1e-9)];
  for (const player of a.players) {
    const na = notesOf(a, player.id);
    const nb = notesOf(b, player.id);
    if (na.length !== nb.length) return undefined;
    // 같은 트랙의 다음 음에 바로 이어지던 음은, 다음 음이 앞당겨진 만큼 끝이 당겨져도 소리가 끊기지 않는다
    const legatoBoth = (i: number) => {
      let j = i + 1;
      while (j < na.length && na[j]!.track !== na[i]!.track) j++;
      if (j >= na.length) return false;
      const meets = (list: typeof na) => cmp(add(list[i]!.note.start, list[i]!.note.dur), list[j]!.note.start) === 0;
      return meets(na) && meets(nb);
    };
    for (let i = 0; i < na.length; i++) {
      const { note: x, track: tx } = na[i]!;
      const { note: y, track: ty } = nb[i]!;
      const same =
        tx === ty &&
        x.pitch === y.pitch &&
        x.vol === y.vol &&
        x.tie === y.tie &&
        cmp(sub(y.start, x.start), cell) < 0 &&
        cmp(sub(x.start, y.start), cell) < 0 &&
        (cmp(sub(add(x.start, x.dur), add(y.start, y.dur)), cell) < 0 || legatoBoth(i)) &&
        cmp(sub(add(y.start, y.dur), add(x.start, x.dur)), cell) < 0 &&
        (i === 0 || cmp(na[i - 1]!.note.start, x.start) === cmp(nb[i - 1]!.note.start, y.start));
      if (!same) changed.push(...beatsOf(x), ...beatsOf(y), ...(i > 0 ? beatsOf(nb[i - 1]!.note) : []));
    }
  }
  return changed;
}

function groupByPart(notes: readonly GridNote[]): Map<string, GridNote[]> {
  const byPart = new Map<string, GridNote[]>();
  for (const n of notes) {
    const list = byPart.get(n.part);
    if (list) list.push(n);
    else byPart.set(n.part, [n]);
  }
  return byPart;
}

const drumKindOf = (pp: PlayerPlan) => {
  const { canonical } = pp.instrument;
  return canonical === "bass-drum" || canonical === "cymbal" || canonical === "snare-drum" || isKit(canonical) ? canonical : undefined;
};
/** 큰북·심벌즈: 소리가 하나뿐이라 한 화음이면 된다 */
const singleDrum = (pp: PlayerPlan) => drumKindOf(pp) !== undefined && !isKit(pp.instrument.canonical);
/** 드럼 파트의 음을 이 타악기로 칠 때의 높이. 이 타악기에 없는 소리면 undefined */
const drumPitchFor = (kind: string, n: Pick<GridNote, "pitch" | "stroke">, profile: GameProfile) =>
  isKit(kind) ? drumKitPitch(n.pitch, n.stroke) : drumKeyPitch(kind, n.pitch, profile);

/**
 * 드럼 파트의 음을 이 타악기로 칠 음으로 바꾼다. 꾸밈음과 트릴 상대 음도 같은 표로 바꾼다(GM 건반 그대로 두면 소리가 없거나 다른 부위가 난다).
 * 이 타악기에 없는 소리의 꾸밈음과 트릴은 뗀다. 어느 타악기에도 없는 꾸밈음은 본음처럼 unmappedDrums가 센다. 하모닉스는 타악기에 없다
 */
function drumNote(kind: string, n: GridNote, profile: GameProfile): GridNote | undefined {
  const at = (x: Pick<GridNote, "pitch" | "stroke">) => drumPitchFor(kind, x, profile);
  const pitch = at(n);
  if (pitch === undefined) return undefined;
  const { grace, tech, ...rest } = n;
  const graces = grace?.notes.flatMap((g) => {
    const p = at(g);
    return p === undefined ? [] : [{ ...g, pitch: p }];
  });
  const other = tech?.trill && at(tech.trill);
  const { trill, harmonic: _, ...plain } = tech ?? {};
  return {
    ...rest,
    pitch,
    ...(grace && graces!.length > 0 ? { grace: { ...grace, notes: graces! } } : {}),
    ...(tech ? { tech: { ...plain, id: tech.id, ...(trill && other !== undefined ? { trill: { ...trill, pitch: other } } : {}) } } : {}),
  };
}

/** 음을 by 반음 옮긴다. 꾸밈음과 주법에 적힌 높이(트릴 상대 음, 하모닉스)도 함께 옮겨 본음과의 간격을 지킨다 */
function movedNote<N extends Pick<GridNote, "pitch" | "grace" | "tech">>(n: N, by: number): N {
  if (by === 0) return n;
  const up = <T extends { readonly pitch: number }>(x: T): T => ({ ...x, pitch: x.pitch + by });
  const { grace, tech } = n;
  return {
    ...up(n),
    ...(grace ? { grace: { ...grace, notes: grace.notes.map(up) } } : {}),
    ...(tech ? { tech: { ...tech, ...(tech.trill ? { trill: up(tech.trill) } : {}), ...(tech.harmonic ? { harmonic: up(tech.harmonic) } : {}) } } : {}),
  };
}

/**
 * 파일의 음(들리는 높이)을 이 악기로 적을 음으로 바꾸는 함수. PC에서 적은 음보다 옥타브 위로 나는 악기(피아노, 바이올린 등)는 그만큼 내려 적는다.
 * 적을 수 없게 낮아지는 음은 그대로 두고, 꾸밈음만 낮아지면 꾸밈음만 옥타브를 올린다.
 * 음을 고르고 줄이는 계산은 들리는 높이로 하고(악기끼리 견주고 두 손을 가른다) 곡에 적을 때 바꾼다
 */
function writtenBy(pp: PlayerPlan, profile: GameProfile): (n: GridNote) => GridNote {
  const shift = drumKindOf(pp) ? 0 : soundingShift(profile, pp.instrument.canonical);
  if (shift === 0) return (n) => n;
  const { low } = mmlPitchRange(profile.octave);
  return (n) => {
    if (n.pitch - shift < low) return n;
    const moved = movedNote(n, -shift);
    if (!moved.grace) return moved;
    return { ...moved, grace: { ...moved.grace, notes: moved.grace.notes.map((g) => ({ ...g, pitch: g.pitch < low ? g.pitch + 12 * Math.ceil((low - g.pitch) / 12) : g.pitch })) } };
  };
}

/** 이 연주자의 타브 튜닝. 내려 적는 악기는 줄 높이도 그만큼 내려야 파일에 적힌 줄과 프렛이 그대로 맞는다 */
function writtenTab(pp: PlayerPlan, partOf: ReadonlyMap<string, MidiPart>, profile: GameProfile): PlayerTab | undefined {
  const parts = pp.parts.map((id) => partOf.get(id)).filter((p): p is MidiPart => p !== undefined);
  // 튜닝이 다른 파트를 한 연주자에 모으면 첫 파트의 튜닝을 쓴다 (가져오기 창이 알린다)
  const from = parts.find((p) => p.tab !== undefined);
  const shift = drumKindOf(pp) ? 0 : soundingShift(profile, pp.instrument.canonical);
  if (shift === 0) return from?.tab;
  // 튜닝이 적혀 있지 않은 타브(MusicXML)는 앱이 표준 튜닝으로 보이므로 그것을 내린다
  if (!from && !parts.some((p) => p.notes.some((n) => n.string !== undefined))) return undefined;
  const strings = (from ? (from.tabStrings ?? from.tab!.strings ?? STANDARD_TUNING.strings) : STANDARD_TUNING.strings).map((p) => p - shift);
  return strings.every((p) => p >= 0) ? { tuning: "custom", capo: from?.tab?.capo ?? 0, strings } : undefined;
}

/**
 * 연주자에게 모을 음 (높이는 들리는 높이. writtenBy가 적을 높이로 바꾼다). 드럼 파트는 이 연주자의 타악기에 해당하는 음만 골라 정해진 높이(PC 드럼은 부위마다 정해진 음)로 친다.
 * merged: 그렇게 바꾼 뒤 같은 자리의 같은 음이 되어 하나로 합쳐진 음 수 (tidy는 같은 자리 음만 빼고, 겹친 음은 끝만 자른다)
 */
function playerNotes(pp: PlayerPlan, byPart: ReadonlyMap<string, GridNote[]>, partOf: ReadonlyMap<string, MidiPart>, profile: GameProfile, order?: CompressOrder): { notes: GridNote[]; merged: number } {
  const drumKind = drumKindOf(pp);
  // 악보(MusicXML) 파트는 성부마다 이음이 따로라 합치지 않는다
  const across = order === "fresh" && pp.parts.length > 1 && !pp.parts.some((id) => partOf.get(id)?.group !== undefined);
  const notes: GridNote[] = [];
  for (const id of pp.parts) {
    const list = byPart.get(id) ?? [];
    if (partOf.get(id)?.drum) {
      if (!drumKind) continue;
      // 음이 아주 많은 파트(받아 적기 결과 등)도 되게 펼치기(push(...)) 대신 하나씩 넣는다
      for (const n of list) {
        const hit = drumNote(drumKind, n, profile);
        if (hit) notes.push(hit);
      }
    } else for (const n of list) notes.push(n);
  }
  if (across && !drumKind) {
    // 새 음 먼저: 파트가 달라도 한 악기의 같은 음이니 하나로 (같은 자리면 보호한 파트의 음으로 남긴다)
    const guarded = new Set(pp.protect);
    const one = tidy([...notes.filter((n) => guarded.has(n.part)), ...notes.filter((n) => !guarded.has(n.part))], () => "");
    return { notes: one, merged: notes.length - one.length };
  }
  const out = tidy(notes.map((n) => ({ ...n, part: drumKind ? "drum" : n.part })));
  return { notes: out, merged: notes.length - out.length };
}

/** 연주자의 파트로 두 손을 가를 수 있으면 파트 → 손 */
function playerHands(pp: PlayerPlan, partOf: ReadonlyMap<string, MidiPart>, order: CompressOrder | undefined) {
  const parts = pp.parts.map((id) => partOf.get(id)).filter((p): p is MidiPart => !!p && !p.drum);
  // 새 음 먼저: 서로 다른 악기를 한 연주자에 모았으면 파트가 손이 아니다. 그 자리 화음의 틈으로 가른다
  if (order === "fresh" && !(parts.length === 2 && parts[0]!.program === parts[1]!.program && parts[0]!.group === parts[1]!.group)) return undefined;
  return handsOf(parts);
}

/** 연주자마다의 음으로 곡 전체 음 점수를 준비한다. 뺀 연주자의 음은 세지 않고, 타악기는 높이로 견주지 않는다 */
function importanceOf(plan: ImportPlan, notes: readonly (readonly GridNote[])[], timeSig: readonly TimeSigEvent[]): SongImportance {
  const playing = notes.map((list, k) => (isDropped(plan.players[k]!) ? [] : list));
  const drum = plan.players.map((pp) => !!drumKindOf(pp));
  return songImportance(playing.map((list, k) => (drum[k] ? [] : list)), playing.filter((_, k) => drum[k]).flat(), timeSig);
}

function compressOptions(
  pp: PlayerPlan,
  partOf: ReadonlyMap<string, MidiPart>,
  profile: GameProfile,
  order: CompressOrder | undefined,
  weigh?: CompressOptions["weigh"],
): CompressOptions {
  const hands = playerHands(pp, partOf, order);
  return {
    ...(weigh ? { weigh } : {}),
    ...(order ? { order, holds: holdsTone(profile, pp.instrument.canonical) } : {}),
    max: pp.chords,
    ...(pp.preset ? { preset: pp.preset } : {}),
    ...(pp.dropFirst ? { dropFirst: pp.dropFirst } : {}),
    ...(pp.protect ? { protect: new Set(pp.protect) } : {}),
    ...(hands ? { hands } : {}),
    // 드럼은 높이가 부위라 위아래로 고르면 스네어가 먼저 빠진다. 센 음·긴 음부터 남기기를 고른 것이 아니면 부위 차례로 남긴다.
    // 앞에서 친 부위의 남은 길이는 소리에 뜻이 없으므로 새로 치는 부위를 먼저 남긴다
    ...(isKit(pp.instrument.canonical) && pp.preset !== "strong" && pp.preset !== "long" ? { preset: "score" as const, order: "fresh" as const, weigh: (n: GridNote) => drumKeepScore(n.pitch) } : {}),
  };
}

function assemble(
  analysis: MidiAnalysis,
  plan: ImportPlan,
  profile: GameProfile,
  title: string,
  partOf: ReadonlyMap<string, MidiPart>,
  q: QuantizeResult,
  exact = false,
  /** 있으면 이음줄·꾸밈음이 달린 음을 곡의 음 id로 적어 둔다 (scoreMarks.ts). 주법을 옮길 때는 이을 음도 찾아야 해서 모든 음을 적는다 */
  sources?: Map<string, GridNote>,
): ImportResult {
  const byPart = groupByPart(q.notes);
  // 연주 시각 남기기: 칸에 맞춘 가져오기에서만. grid=beat 상태 글 파일은 이미 BS 격자에 붙어 있어 연주 시각이 아니다 (설계 16장)
  const keepPlayed = !exact && keepsPlayed(analysis, plan);

  // exact(MusicXML)·keepTiming(받아 적기, 곡에서 온 템포·박자)은 분수 위치를 그대로 둔다
  const snap = (at: Rat) => (exact || analysis.keepTiming ? at : rat(Math.round(toFloat(at) * q.grid), q.grid));
  const tempo: TempoEvent[] = [];
  const tempoFixed = { rounded: 0, clamped: 0 };
  // 템포 받기 (실험실 beatGrid): 받은 템포에 소수가 있을 때만 잰다. 지킬 자리는 받은 마디선(곡 끝까지)과 받은 템포 자리
  const fitWanted = !!plan.tempoFit && !exact && !analysis.keepTiming && analysis.tempo.some((t) => !Number.isInteger(t.bpm));
  let keep: Rat[] = [];
  let received: readonly TempoEvent[] = analysis.tempo;
  if (fitWanted) {
    let end = ZERO;
    for (const p of partOf.values()) for (const n of p.notes) if (cmp(add(n.start, n.dur), end) > 0) end = add(n.start, n.dur);
    keep = tempoKeepPoints(meterMap(analysis.timeSig), analysis.tempo, end);
    if (plan.tempoFit!.mode === "fit") received = fitTempos(analysis.tempo, keep, { tolerance: plan.tempoFit!.toleranceMs / 1000, range: profile.tempo }).tempo;
  }
  for (const t of received) {
    const at = snap(t.at);
    let bpm = analysis.keepTiming ? t.bpm : Math.round(t.bpm);
    if (exact) {
      // 악보 템포는 소수일 수 있고 게임 범위(t32~t255 등)를 넘을 수 있다: 맞추고 알린다
      if (bpm !== t.bpm) tempoFixed.rounded++;
      const clamped = Math.max(profile.tempo.min, Math.min(profile.tempo.max, bpm));
      if (clamped !== bpm) tempoFixed.clamped++;
      bpm = clamped;
    }
    const prev = tempo.at(-1);
    if (prev && cmp(prev.at, at) === 0) tempo[tempo.length - 1] = { at, bpm };
    else if (!prev || prev.bpm !== bpm) tempo.push({ at, bpm });
  }
  const songTempo = normalizeTempo(tempo);
  let tempoFit: TempoFitReport | undefined;
  if (fitWanted) {
    // 곡에 실제로 넣은 템포(자리 맞춤까지 친 것)로 잰다
    const measured = measureTempoFit(analysis.tempo, songTempo, keep, plan.tempoFit!.toleranceMs / 1000);
    const overAt = [...new Map(measured.over.map((at) => snap(at)).map((at) => [`${at.n}/${at.d}`, at])).values()].sort(cmp);
    tempoFit = {
      mode: plan.tempoFit!.mode,
      before: normalizeTempo(analysis.tempo).length,
      after: songTempo.length,
      maxErrorMs: measured.maxError * 1000,
      over: { kind: "midi-tempo-over", count: measured.over.length, at: overAt },
    };
  }
  const players: Player[] = [];
  const tracks: Track[] = [];
  const compressed: { plan: number; player: string; dropped: number; shortened: number; filled: number; merged: number; tailsTrimmed: number; notes: number; lost: number }[] = [];
  let noteId = 0;
  let unmappedDrums = 0;
  /** 꾸밈음도 넣는 가져오기인지 (넣지 않으면 빠진 드럼 소리로 세지 않는다) */
  const gracesIn = !!plan.graces || !!plan.techniques?.includes("grace");
  const countedDrums = new Set<string>();
  /** PC에만 있는 타악기(드럼, 작은북) 가운데 이 드럼 파트를 치는 것. 드럼이 있으면 표에 없는 소리만 센다 */
  const extraDrums = (id: string) => plan.players.filter((pp) => pp.parts.includes(id)).map((pp) => pp.instrument.canonical).filter((k) => isKit(k) || k === "snare-drum");

  // 연주자 악기로 바꾼 뒤 합쳐진 음 (드럼 높이를 타악기 한 높이로 바꾼 뒤 등)
  let instrumentMerged = 0;
  const gathered = plan.players.map((pp) => playerNotes(pp, byPart, partOf, profile, plan.order));
  const importance = importanceOf(plan, gathered.map((g) => g.notes), analysis.timeSig);
  plan.players.forEach((pp, planIndex) => {
    const drumKind = drumKindOf(pp);
    for (const id of pp.parts) {
      if (!partOf.get(id)?.drum || countedDrums.has(id)) continue;
      countedDrums.add(id);
      const extra = extraDrums(id);
      const hits = (byPart.get(id) ?? []).flatMap((n): Pick<GridNote, "pitch" | "stroke">[] => [n, ...(gracesIn ? (n.grace?.notes ?? []) : [])]);
      unmappedDrums += hits.filter((n) => (extra.some(isKit) || drumInstrument(n.pitch) === undefined) && !extra.some((k) => drumPitchFor(k, n, profile) !== undefined)).length;
    }
    const { notes, merged: mergedHere } = gathered[planIndex]!;
    if (isDropped(pp)) {
      if (notes.length > 0) compressed.push({ plan: planIndex, player: "", dropped: notes.length, shortened: 0, filled: 0, merged: 0, tailsTrimmed: 0, notes: notes.length, lost: notes.length });
      return;
    }
    instrumentMerged += mergedHere;
    if (notes.length === 0) return;

    const hands = playerHands(pp, partOf, plan.order);
    const result = compressChords(notes, compressOptions(pp, partOf, profile, plan.order, (n, sounding) => importance.within(n, planIndex, sounding)));
    importance.drop(result.dropped);
    // 화음감쇠: 손마다 함께 치는 음 수만큼 v를 낮춘다
    const volumeOf = (n: GridNote) => velocityToVolume(n.velocity, profile);
    const volumes = drumKind || plan.attenuate === false ? undefined : attenuateChords(result.notes, volumeOf, profile, hands);
    const written = writtenBy(pp, profile);
    const toNoteOnly = (n: GridNote): Note => ({
      id: `n${++noteId}`,
      start: n.start,
      dur: n.dur,
      pitch: written(n).pitch,
      vol: volumes?.get(n) ?? volumeOf(n),
      tie: "none",
      ...(n.string !== undefined ? { tabString: n.string } : {}),
      ...(n.name !== undefined ? { pitchName: n.name } : {}),
    });
    const toNote = (n: GridNote): Note => {
      const note = toNoteOnly(n);
      if (sources && (n.slurTo || n.grace || plan.techniques?.length)) sources.set(note.id, written(n));
      const heard = n.heard ? withHeard(note, sub(n.heard.hand, n.start), n.heard.pedal && sub(n.heard.pedal, n.start)) : note;
      return keepPlayed && n.received ? withPlayed(heard, n.received.start, n.received.end) : heard;
    };
    let voices: Note[][] = assignVoices(result.notes, pp.chords).map((voice) => voice.map(toNote));
    /** 이 연주자의 트랙만 든 곡 (아래에서 실제로 만드는 것과 같게 maxChordsPerPlayer 트랙마다 연주자를 나눈다) */
    const alone = (list: readonly (readonly Note[])[]): Song => {
      const size = profile.maxChordsPerPlayer;
      const ps: Player[] = [];
      const ts: Track[] = [];
      list.forEach((notes, k) => {
        if (k % size === 0) ps.push({ id: `q${ps.length + 1}`, name: "", instrument: pp.instrument });
        ts.push({ id: `v${k + 1}`, playerId: ps.at(-1)!.id, name: "", color: "", role: "free", mute: false, solo: false, notes, spelling: {} });
      });
      return { ...emptySong({ title: "", author: "", profileId: profile.id }), tempo: songTempo, players: ps, tracks: ts };
    };
    /** 연주자 안 k번째 트랙 = 자리 k (악보당 트랙 수로 나눈 나머지). 자리마다 글자 수 한도가 다를 수 있다 */
    const slotLimits = (count: number) => Array.from({ length: count }, (_, k) => charLimitAt(profile, k % Math.max(1, profile.maxChordsPerPlayer)));
    const fill = (list: Note[][]): { tracks: Note[][]; added: number } => {
      if (!(plan.fill ?? true) || drumKind || result.spare.length === 0) return { tracks: list, added: 0 };
      const minLength = later(rat(1, 16), rat(1, q.grid));
      // spare는 곡의 음과 견주려고 적은 높이로 바꿔 넘긴다. 손은 들리는 높이로 가른다
      const shift = soundingShift(profile, pp.instrument.canonical);
      const volumeAt = (n: GridNote, start: Rat, now: readonly (readonly Note[])[]) => fillVolume(volumeOf(n), n.pitch, start, now, profile, shift);
      const measure = (tracks: readonly (readonly Note[])[]) => {
        const measured = measureTracks(alone(tracks), profile);
        return tracks.map((_, k) => measured.get(`v${k + 1}`)?.chars ?? 0);
      };
      return fillRests(list, result.spare.map(written), volumeAt, () => `n${++noteId}`, { minLength, charLimit: slotLimits(list.length), measure });
    };
    // 화음 병합은 빈 채널 채우기보다 먼저: 드문 트랙을 비운 뒤 남은 트랙의 쉼을 채운다
    let merged = 0;
    let filled = 0;
    let done: Note[][] | undefined;
    if ((plan.merge ?? true) && voices.length > 1) {
      const m = mergeWithinLimit(voices, slotLimits(voices.length), songTempo, alone, profile);
      const next = m.tracks.filter((v) => v.length > 0);
      // 받아들이는 기준: 이 연주자만 든 곡을 게임 출력으로 다시 읽은 결과가 병합 전과 같아야 한다 (곡 메뉴 화음 병합과 같다)
      if (m.moved > 0) {
        const mergedLine = gameTimelineOf(alone(next), profile);
        if (timelineText(mergedLine) === gameTimeline(alone(voices), profile)) {
          // 채우기 뒤 최종 곡에서도 병합한 음이 그대로 울려야 한다 (채운 음만 더해짐). 아니면 병합 없이 채운다
          const f = fill(next);
          if (timelineCovers(gameTimelineOf(alone(f.tracks), profile), mergedLine)) {
            done = f.tracks;
            filled = f.added;
            merged = m.moved;
          }
        }
      }
    }
    if (!done) {
      const f = fill(voices);
      done = f.tracks;
      filled = f.added;
    }
    voices = done;
    const spot = (n: { readonly start: Rat; readonly pitch: number }) => `${n.start.n}/${n.start.d}:${n.pitch}`;
    const played = new Set(voices.flatMap((v) => v.map(spot)));
    const lost = notes.reduce((s, n) => s + (played.has(spot(written(n))) ? 0 : 1), 0);

    // 한 연주자는 maxChordsPerPlayer 트랙까지. 그보다 많이 주면 같은 악기 연주자를 더 만든다
    const size = profile.maxChordsPerPlayer;
    const groups = Math.ceil(voices.length / size);
    const tab = writtenTab(pp, partOf, profile);
    for (let g = 0; g < groups; g++) {
      const name = groups > 1 ? `${pp.name} (${g + 1})` : pp.name;
      const player: Player = { id: `p${players.length + 1}`, name, instrument: pp.instrument, ...(tab ? { tab } : {}) };
      players.push(player);
      const mine = voices.slice(g * size, (g + 1) * size);
      mine.forEach((voice, v) => {
        tracks.push({
          id: `t${tracks.length + 1}`,
          playerId: player.id,
          name: mine.length > 1 ? `${name} ${v + 1}` : name,
          color: trackColor(tracks.length),
          role: "free",
          mute: false,
          solo: false,
          notes: voice,
          spelling: {},
        });
      });
      if (g === 0) compressed.push({ plan: planIndex, player: player.id, dropped: result.dropped.length, shortened: result.shortened, filled, merged, tailsTrimmed: result.tailsTrimmed, notes: notes.length, lost });
    }
  });

  // 박자 변화는 모두 남긴다: 보통은 격자에 맞추고, keepTiming·exact면 자리 그대로. 같은 자리면 나중 것, 맨 앞이 0이 아니면 0으로 당긴다
  const timeSig = songTimeSig(analysis.timeSig, snap);
  // 마커는 템포·박자처럼 격자에 맞춰 둔다 (keepTiming·exact면 자리 그대로). Basic Scriptor 상태 글은 고르면 뺀다
  const status = plan.dropBsStatus ? (analysis.bs?.markerLabels ?? []) : [];
  const markers: Marker[] = (analysis.markers ?? []).filter((m) => !status.includes(m.label)).map((m, i) => ({ id: `m${i + 1}`, at: snap(m.at), label: m.label }));
  // 조표도 같은 자리 맞춤. 같은 자리로 모이면 나중 것
  const keys: KeyEvent[] = [];
  for (const k of analysis.keys ?? []) {
    const at = keys.length === 0 && cmp(k.at, ZERO) === 0 ? ZERO : snap(k.at);
    if (keys.length > 0 && cmp(keys.at(-1)!.at, at) === 0) keys[keys.length - 1] = { at, fifths: k.fifths };
    else keys.push({ at, fifths: k.fifths });
  }
  const song: Song = {
    ...emptySong({ title, author: "", profileId: profile.id }),
    tempo: songTempo,
    timeSig,
    markers,
    ...(keys.length > 0 ? { keys } : {}),
    players,
    tracks,
  };
  return {
    song: withoutPlainNames(song),
    grid: q.grid,
    tripletBeats: q.tripletBeats,
    merged: q.merged + instrumentMerged,
    compressed,
    unmappedDrums,
    ...(exact ? { tempoFixed } : {}),
    ...(tempoFit ? { tempoFit } : {}),
  };
}

/** 악보에서 읽은 음 이름(pitchName) 가운데 자동 이름과 다른 것만 남긴다 */
function withoutPlainNames(song: Song): Song {
  if (!song.tracks.some((t) => t.notes.some((n) => n.pitchName !== undefined))) return song;
  const bars = staffBars(song);
  return {
    ...song,
    tracks: song.tracks.map((t) => {
      const auto = staffNoteNames(t.notes, bars, false);
      return {
        ...t,
        notes: t.notes.map((n) => {
          if (n.pitchName === undefined) return n;
          const { pitchName, ...rest } = n;
          return pitchNameOf(n) === undefined || pitchName === auto.get(n.id) ? rest : n;
        }),
      };
    }),
  };
}

/** 받은 박자표를 곡 박자표로: 자리를 snap으로 맞추고, 같은 자리면 나중 것, 앞과 같은 박자는 빼고, 맨 앞은 0으로 당긴다 */
function songTimeSig(sigs: readonly TimeSigEvent[], snap: (at: Rat) => Rat): TimeSigEvent[] {
  const timeSig: TimeSigEvent[] = [];
  for (const sig of sigs) {
    const at = timeSig.length === 0 ? ZERO : snap(sig.at);
    const prev = timeSig.at(-1);
    if (prev && cmp(prev.at, at) === 0) timeSig[timeSig.length - 1] = { at, beats: sig.beats, unit: sig.unit };
    else if (!prev || prev.beats !== sig.beats || prev.unit !== sig.unit) timeSig.push({ at, beats: sig.beats, unit: sig.unit });
  }
  return timeSig;
}

/** 파트가 둘 이상이면 평균 음높이가 가장 높은 파트를 오른손, 나머지를 왼손으로 본다 */
function handsOf(parts: readonly MidiPart[]): Map<string, "right" | "left"> | undefined {
  if (parts.length < 2) return undefined;
  const mean = (p: MidiPart) => p.notes.reduce((s, n) => s + n.pitch, 0) / p.notes.length;
  const top = [...parts].sort((a, b) => mean(b) - mean(a))[0]!;
  return new Map(parts.map((p) => [p.id, p === top ? "right" : "left"]));
}

const later = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);

/**
 * 곡 전체 화음 예산(예: 12)을 연주자마다 나눈다. 모두 1부터 시작해, 남은 예산을 한 칸씩
 * "음 수 × 아직 못 낸 동시음 비율"이 가장 큰 연주자에게 준다. 자동으로는 악기당 maxChordsPerPlayer까지.
 */
export function allocateChords(analysis: MidiAnalysis, plan: ImportPlan, total: number, profile: GameProfile): ImportPlan {
  const partOf = new Map(analysis.parts.map((p) => [p.id, p]));
  const demand = plan.players.map((pp) => {
    const parts = pp.parts.map((id) => partOf.get(id)).filter((p): p is MidiPart => !!p);
    const notes = parts.reduce((s, p) => s + p.notes.length, 0);
    const poly = singleDrum(pp) ? 1 : Math.max(1, ...parts.map((p) => p.polyphony), parts.reduce((s, p) => s + Math.min(p.polyphony, 2), 0));
    return { notes, poly: Math.min(poly, profile.maxChordsPerPlayer) };
  });
  const given = demand.map(() => 1);
  let left = total - given.length;
  while (left > 0) {
    let best = -1;
    let score = 0;
    demand.forEach((d, k) => {
      if (given[k]! >= d.poly) return;
      const s = d.notes * (1 - given[k]! / d.poly);
      if (s > score) {
        score = s;
        best = k;
      }
    });
    if (best < 0) break;
    given[best]!++;
    left--;
  }
  return { ...plan, players: plan.players.map((pp, k) => ({ ...pp, chords: given[k]! })) };
}

/** 연주자 하나의 손실 곡선. 자리 k = 그 연주자에게 k화음을 줄 때 (0 = 연주자를 뺌) */
export interface LossCurve {
  /** 압축 전 음 수 */
  readonly notes: number;
  /** 손실: 빠진 음마다 세기 비중(0-1), 끝이 잘린 음은 잘린 비율 × CUT_WEIGHT만큼 */
  readonly loss: readonly number[];
  /** 시작을 잃는 음 수 */
  readonly lost: readonly number[];
  /** 잃는 음 점수 (importance.ts: 곡의 선율·베이스가 크고 다른 악기와 겹친 음이 작다). 화음을 나누는 데는 쓰지 않고, 빼도 괜찮은 악기를 견주는 데 쓴다 */
  readonly score: readonly number[];
  /** 이 연주자가 멜로디나 베이스를 맡는다 (leadOf). 빼라고 권하지 않는다 */
  readonly lead?: "melody" | "bass";
}

/** 파트 이름과 GM 번호로 아는 베이스·노래 파트. bassoon·bass drum·bass clarinet은 베이스 파트로 보지 않는다 */
const BASS_NAME = /\bbass(?!\s*(?:drum|clarinet))(?![a-z])|contrabass|베이스|ベース(?!ドラム)|贝斯|貝斯/i;
const MELODY_NAME = /vocal|voice|melody|\blead\b|보컬|노래|멜로디|선율|ボーカル|メロディ|主旋律|人声|人聲/i;
const isBassPart = (p: MidiPart) => !p.drum && ((p.program >= 32 && p.program <= 39) || p.program === 43 || BASS_NAME.test(p.name.replace(/_/g, " ")));
const isMelodyPart = (p: MidiPart) => !p.drum && ((p.program >= 52 && p.program <= 54) || MELODY_NAME.test(p.name.replace(/_/g, " ")));
/** 치는 순간의 이 비율을 넘게 곡의 맨위음(맨아래음)을 치면 멜로디(베이스)로 본다. 화음 병합의 "선율로 보입니다"와 같은 문턱 */
const LEAD_SHARE = 0.5;

/** 연주자가 멜로디나 베이스를 맡는지: 그런 파트가 하나라도 섞였거나, 치는 순간의 절반 넘게 곡의 맨위음·맨아래음을 친다 */
function leadOf(pp: PlayerPlan, partOf: ReadonlyMap<string, MidiPart>, notes: readonly GridNote[], importance: SongImportance): "melody" | "bass" | undefined {
  if (drumKindOf(pp) || notes.length === 0) return undefined;
  const parts = pp.parts.flatMap((id) => partOf.get(id) ?? []);
  if (parts.some(isBassPart)) return "bass";
  if (parts.some(isMelodyPart)) return "melody";
  // 음 수가 아니라 치는 순간으로 센다: 화음으로 치는 악기는 끝 음 말고도 음이 많아 비율이 묽어진다
  const momentOf = (n: GridNote) => `${n.start.n}/${n.start.d}`;
  const moments = new Set(notes.map(momentOf)).size;
  const share = (side: "top" | "bottom") => new Set(notes.filter((n) => importance.edge(n)[side]).map(momentOf)).size / moments;
  if (share("top") > LEAD_SHARE) return "melody";
  return share("bottom") > LEAD_SHARE ? "bass" : undefined;
}

/** 끝이 잘린 음은 통째로 빠진 음보다 이만큼만 아프다 (음은 치지만 여운이 짧다) */
const CUT_WEIGHT = 0.4;
const NOTHING = 1e-9;

/**
 * 연주자마다 화음 수에 따른 손실을 실제 압축으로 잰다 (성부 나누기·채우기는 하지 않는다). 손실이 없어지는 화음 수나
 * 손으로 넣을 수 있는 최대(maxChordsPerPlayer의 두 배)까지. 큰북·심벌즈는 1화음까지. chords는 보지 않는다 ("빼도 됨"으로 0인 연주자만 겹친 음 지우기에서 뺀다)
 */
export function lossCurves(analysis: MidiAnalysis, plan: ImportPlan, profile: GameProfile): LossCurve[] {
  const bar = pickupBar(analysis);
  const base = bar ? padPickup(analysis, bar.main, plan).analysis : analysis;
  const { parts, partOf } = planParts(base, plan);
  // 칸 맞춤은 실제 가져오기와 같은 길로 (박마다 고르기면 박 격자)
  const placed = plan.quantize?.exact ? exactPlace(foldParts(parts, profile, plan.players).parts) : (beatQuantizer(base, parts, plan) ?? prepareQuantize(parts, base.tempo, plan.quantize)).place();
  const byPart = groupByPart(placed.notes);
  const gathered = plan.players.map((pp) => playerNotes(pp, byPart, partOf, profile, plan.order).notes);
  const importance = importanceOf(plan, gathered, base.timeSig);
  const loudness = (n: GridNote) => n.velocity / 127;
  return plan.players.map((pp, k) => {
    const notes = gathered[k]!;
    const loss = [notes.reduce((s, n) => s + loudness(n), 0)];
    const score = [notes.reduce((s, n) => s + importance.of(n), 0)];
    const lost = [notes.length];
    if (notes.length === 0) return { notes: 0, loss, lost, score };
    const options = compressOptions(pp, partOf, profile, plan.order, (n, sounding) => importance.within(n, k, sounding));
    const most = singleDrum(pp) ? 1 : profile.maxChordsPerPlayer * 2;
    for (let max = 1; max <= most; max++) {
      const r = compressChords(notes, { ...options, max });
      const sum = (worth: (n: GridNote) => number) => r.dropped.reduce((s, n) => s + worth(n), 0) + r.cuts.reduce((s, c) => s + worth(c.note) * c.ratio * CUT_WEIGHT, 0);
      loss.push(sum(loudness));
      score.push(sum(importance.of));
      lost.push(r.dropped.length);
      if (loss[max]! < NOTHING) break;
    }
    const lead = leadOf(pp, partOf, notes, importance);
    return { notes: notes.length, loss, lost, score, ...(lead ? { lead } : {}) };
  });
}

const at = (list: readonly number[], k: number) => list[Math.min(k, list.length - 1)]!;

/**
 * 곡 전체 화음을 손실이 가장 많이 주는 쪽에 한 칸씩 나눈다. 음이 있는 연주자는 모두 1부터("빼도 됨"은 0부터) 시작하고,
 * 줄일 손실이 없으면 예산을 남긴다. 음이 없는 연주자는 1로 두고 예산에서 세지 않는다
 */
export function shareChords(curves: readonly LossCurve[], players: readonly Pick<PlayerPlan, "droppable">[], total: number): number[] {
  const given: number[] = curves.map((c, k) => (c.notes > 0 && players[k]?.droppable ? 0 : 1));
  let left = total - given.reduce((s, n, k) => s + (curves[k]!.notes > 0 ? n : 0), 0);
  while (left > 0) {
    let best = -1;
    let gain = NOTHING;
    let step = 1;
    curves.forEach((c, k) => {
      const now = given[k]!;
      // 한 칸으로는 덜 줄지만 몇 칸이면 줄기도 한다: 한 칸당 가장 많이 주는 걸음을 본다
      for (let n = 1; n <= left && now + n < c.loss.length; n++) {
        const d = (c.loss[now]! - c.loss[now + n]!) / n;
        if (d > gain + NOTHING) {
          gain = d;
          best = k;
          step = n;
        }
      }
    });
    if (best < 0) break;
    given[best]! += step;
    left -= step;
  }
  return given;
}

/** 이 화음 수대로면 시작을 잃는 음 수 (곡 전체, 빈 채널 채우기 전) */
export function lostNotes(curves: readonly LossCurve[], chords: readonly number[]): number {
  return curves.reduce((s, c, k) => s + at(c.lost, chords[k] ?? 1), 0);
}

/** 악기를 빼서 곡 전체 음 점수의 이 비율은 더 살아나야 권한다 (몇 음 때문에 악기를 빼라고 하지 않게) */
const SUGGEST_SHARE = 0.01;
/** 한 번에 권하는 악기 수 */
const SUGGEST_MAX = 3;

export interface DropSuggestion {
  readonly player: number;
  /** 이 악기의 음이 곡 전체 음 점수에서 차지하는 비율 (0..1) */
  readonly share: number;
  /** 이 악기를 빼면 더 살아나는 다른 악기의 음 수 */
  readonly regained: number;
}

/**
 * 빼도 괜찮은 악기를 중요도(음 점수 합)가 낮은 순으로. 그 악기를 0화음으로 하고 다시 나누면 뺀 악기의 음을 모두 잃고도
 * 곡 전체로 잃는 점수가 주는 것만 든다. 자동으로 빼지는 않는다. 이미 "빼도 됨"인 연주자와
 * 멜로디·베이스를 맡은 연주자(lead)는 권하지 않는다
 */
export function suggestDrops(
  curves: readonly LossCurve[],
  players: readonly Pick<PlayerPlan, "droppable">[],
  chords: readonly number[],
  total: number,
): DropSuggestion[] {
  // 연주자가 하나뿐이면 뺄 것이 없다
  if (curves.filter((c, k) => c.notes > 0 && (chords[k] ?? 1) > 0).length < 2) return [];
  const sum = (given: readonly number[]) => curves.reduce((s, c, k) => s + at(c.score, given[k] ?? 1), 0);
  const whole = curves.reduce((s, c) => s + c.score[0]!, 0);
  const now = sum(chords);
  const found: DropSuggestion[] = [];
  curves.forEach((c, k) => {
    if (c.notes === 0 || c.lead || players[k]?.droppable || (chords[k] ?? 1) === 0) return;
    const given = shareChords(curves, players.map((p, i) => (i === k ? { droppable: true } : p)), total);
    // 빼도 된다고 해도 나누기가 화음을 주는 악기는 [빼기]를 눌러도 빠지지 않으므로 권하지 않는다
    if (given[k] !== 0 || now - sum(given) < Math.max(NOTHING, whole * SUGGEST_SHARE)) return;
    const others = (g: readonly number[]) => lostNotes(curves, g) - at(c.lost, g[k] ?? 1);
    found.push({ player: k, share: c.score[0]! / whole, regained: others(chords) - others(given) });
  });
  return found.sort((a, b) => a.share - b.share).slice(0, SUGGEST_MAX);
}

export interface LossAllocation {
  readonly plan: ImportPlan;
  /** plan 그대로 잰 손실 곡선 (연주자 순서대로) */
  readonly curves: readonly LossCurve[];
}

/**
 * 곡 전체 화음 나누기의 새 방식 (실험실 midiBudget): 실제로 덜 빠지는 쪽에 한 칸씩 (lossCurves + shareChords).
 * 악기가 빠지면 그 악기와 겹쳐서 지웠거나 덜 중요하게 본 다른 악기의 음이 달라지므로, 빠진 악기를 두고 한 번 더 재서 나눈다
 */
export function allocateByLoss(
  analysis: MidiAnalysis,
  plan: ImportPlan,
  total: number,
  profile: GameProfile,
  /** 손실 곡선 재기. 이미 잰 곡선을 기억해 두고 다시 쓰려면 바꿔 준다 (가져오기 창) */
  measure: (plan: ImportPlan) => readonly LossCurve[] = (p) => lossCurves(analysis, p, profile),
): LossAllocation {
  const start: ImportPlan = { ...plan, players: plan.players.map((p) => ({ ...p, chords: Math.max(1, p.chords) })) };
  const curves = measure(start);
  const chords = shareChords(curves, plan.players, total);
  const first: ImportPlan = { ...plan, players: plan.players.map((p, k) => ({ ...p, chords: chords[k]! })) };
  if (!first.players.some(isDropped)) return { plan: first, curves };
  const again = measure(first);
  // 이미 뺀 악기는 뺀 채로 둔다
  const rest = shareChords(again.map((c, k) => (isDropped(first.players[k]!) ? { ...c, notes: 0 } : c)), plan.players, total);
  return { plan: { ...first, players: first.players.map((p, k) => (isDropped(p) ? p : { ...p, chords: rest[k]! })) }, curves: again };
}
