import { add, clampFifths, cmp, mul, rat, sub, tempoClock, toFloat, ZERO, type KeyEvent, type PlayerTab, type Rat, type TempoEvent, type TimeSigEvent } from "@mmlce/core";
import { polyphony, type MidiAnalysis, type MidiMarker, type MidiPart, type RawNote, type RawTech } from "../analyze.js";
import { suggestInstrument, suggestInstrumentByName, type DrumStroke } from "../gm.js";
import type { GpBar, GpBeat, GpBeatEffect, GpDuration, GpDynamic, GpNote, GpScore, GpTrack } from "./gpScore.js";
import { GP_BAR_LIMIT, unrollGp } from "./gpUnroll.js";

/**
 * 기타 프로 악보(GpScore)를 가져오기 계산이 받는 모양(MidiAnalysis)으로. 도돌이표를 펼친 순서대로 음을 놓고, 줄·튜닝·카포를 함께 넘긴다.
 * 자리·길이는 적힌 음표 그대로의 분수다 (midiToSong의 quantize.exact로 넘긴다)
 */

/** 음마다 붙는 주법과, 옮기며 알릴 것 */
export type GpMarkKind =
  | "bend" | "slide" | "hammer" | "harmonic" | "palmMute" | "staccato" | "ghost" | "grace" | "trill" | "tremolo" | "accent"
  | GpBeatEffect
  /** 뮤트 음(x): 높이가 없어 넣지 않는다 */
  | "dead"
  /** 마디 길이를 넘게 적혀 넣지 않았거나 줄인 음 */
  | "overfull"
  /** 타브가 그 자리에 보이지 못하는 높은 프렛 */
  | "highFret";

/** 주법이 아니라 읽으며 알릴 것 */
const NOTICES: ReadonlySet<GpMarkKind> = new Set(["overfull", "highFret"]);
export const isGpTechnique = (kind: GpMarkKind) => !NOTICES.has(kind);

/** 악보에 적힌 것 하나 (펼친 곡의 자리) */
export interface GpMark {
  /** 옮긴 주법과 맞대는 이름: 음의 주법은 RawTech.id + ":" + kind, 꾸밈음은 RawGrace.id */
  readonly id: string;
  readonly kind: GpMarkKind;
  readonly at: Rat;
  /** MidiPart.id */
  readonly part: string;
}

export interface GpReport {
  readonly format: string;
  readonly title: string;
  /** 적힌 마디 수와 펼친 마디 수 */
  readonly barsWritten: number;
  readonly barsPlayed: number;
  /** 해석하지 못한 반복 표시 수 */
  readonly unresolved: number;
  /** 펼치면 마디 수가 이 값을 넘어 적힌 대로 한 번만 친다 */
  readonly tooLong?: number;
  readonly sections: number;
  /** 서서히 바뀌는 템포 (바뀌는 자리의 값만 넣음) */
  readonly linearTempos: number;
  /** 스윙 표시가 있다 (적힌 길이대로 넣음) */
  readonly swing: boolean;
  readonly marks: readonly GpMark[];
}

export interface GpAnalyzeOptions {
  /** 줄 높이가 앱이 아는 튜닝이면 그 이름 */
  readonly tuningName?: (strings: readonly number[]) => string | undefined;
  /** 타브가 보이는 가장 높은 프렛 (tab.ts) */
  readonly maxFret?: number;
  readonly barLimit?: number;
}

/** 셈여림 → 세기 (MusicXML 가져오기와 같은 값) */
const VELOCITY: Readonly<Record<GpDynamic, number>> = { ppp: 16, pp: 33, p: 49, mp: 64, mf: 80, f: 96, ff: 112, fff: 126 };

/** 직접 입력 튜닝이 받는 줄 수 (프로젝트 파일의 tabString 1~12) */
const MAX_STRINGS = 12;

/** 적힌 음표 길이를 온음표 단위 분수로 */
export function gpLength(d: GpDuration): Rat {
  let out = d.type < 0 ? rat(-d.type) : rat(1, d.type);
  if (d.dots > 0) out = mul(out, rat(2 ** (d.dots + 1) - 1, 2 ** d.dots));
  if (d.tuplet) out = mul(out, rat(d.tuplet.normal, d.tuplet.actual));
  return out;
}

const signature = (b: GpBar) => rat(b.beats, b.unit);
const isPowerOfTwo = (n: number) => Number.isInteger(Math.log2(n));

/** 마디마다의 길이와 박자. 못갖춘마디(첫 마디만)는 든 음만큼이고, 그 길이를 박자로 적을 수 없으면 적힌 박자대로 */
function barShapes(score: GpScore): { length: Rat; beats: number; unit: number; pickup: boolean }[] {
  return score.bars.map((bar, i) => {
    const full = signature(bar);
    const shape = { length: full, beats: bar.beats, unit: bar.unit, pickup: false };
    if (i !== 0 || !bar.anacrusis || score.bars.length < 2) return shape;
    let content = ZERO;
    for (const t of score.tracks) for (const voice of t.bars[0] ?? []) {
      const sum = voice.reduce((s, b) => (b.grace ? s : add(s, gpLength(b.dur))), ZERO);
      if (cmp(sum, content) > 0) content = sum;
    }
    if (content.n === 0 || cmp(content, full) >= 0 || content.d > 64 || !isPowerOfTwo(content.d)) return shape;
    const unit = Math.max(content.d, 4);
    return { length: content, beats: (content.n * unit) / content.d, unit, pickup: true };
  });
}

/** 박 안에서 온 템포 자리를 그 마디에 적힌 박의 시작에 맞춘다 (파일은 비율을 소수로 적는다). 맞는 박이 없으면 1/192 칸 */
function tempoSpot(score: GpScore, bar: number, ratio: number): Rat {
  if (ratio <= 0) return ZERO;
  const x = ratio * toFloat(signature(score.bars[bar]!));
  for (const t of score.tracks)
    for (const voice of t.bars[bar] ?? []) {
      let at = ZERO;
      for (const b of voice) {
        if (Math.abs(toFloat(at) - x) < 1e-4) return at;
        if (!b.grace) at = add(at, gpLength(b.dur));
      }
    }
  return rat(Math.round(x * 192), 192);
}

/** 붙임줄·렛 링을 푸는 동안의 음 */
interface Draft {
  readonly id: string;
  readonly start: Rat;
  end: Rat;
  readonly pitch: number;
  readonly velocity: number;
  readonly voice: string;
  readonly string?: number;
  readonly fret?: number;
  readonly stroke?: DrumStroke;
  letRing: boolean;
  /** 렛 링이 걸렸을 때 울릴 수 있는 끝 (한 마디) */
  ringLimit: Rat;
  tech: Partial<Omit<RawTech, "id">>;
  graces: { pitch: number; string?: number }[];
}

/** 치는 순서로 놓은 마디 */
interface Played {
  readonly bar: number;
  readonly at: Rat;
  readonly length: Rat;
}

/** 트랙 하나를 음으로 */
function trackNotes(track: GpTrack, part: string, played: readonly Played[], marks: GpMark[], maxFret: number): RawNote[] {
  const drafts: Draft[] = [];
  /** 줄마다 음이 시작하는 자리 (뮤트 음 포함): 렛 링이 끊기는 곳 */
  const onsets = new Map<string, Rat[]>();
  const keyOf = (n: { string?: number; pitch: number }) => (n.string !== undefined ? `s${n.string}` : `p${n.pitch}`);
  /** (성부, 줄) → 마지막 음. 붙임줄이 이을 음 */
  const last = new Map<string, Draft>();
  let count = 0;
  const mark = (id: string, kind: GpMarkKind, at: Rat) => {
    // 드럼은 주법이 없다 (넣지 못하는 음은 가져오기 계산이 센다)
    if (!track.drum || kind === "overfull") marks.push({ id, kind, at, part });
  };

  for (const { bar, at: offset, length } of played) {
    (track.bars[bar] ?? []).forEach((voice, v) => {
      let at = ZERO;
      let waiting: GpNote[] = [];
      for (const beat of voice) {
        if (beat.grace) {
          if (beat.grace === "bend") mark(`${part}b${++count}`, "bend", add(offset, at));
          else waiting.push(...beat.notes.filter((n) => !n.dead));
          continue;
        }
        const from = at;
        at = add(at, gpLength(beat.dur));
        if (beat.notes.length === 0 && waiting.length === 0 && !beat.effects) continue;
        const start = add(offset, from);
        if (cmp(from, length) >= 0) {
          for (const _ of beat.notes) mark(`${part}o${++count}`, "overfull", add(offset, length));
          continue;
        }
        const over = cmp(at, length) > 0;
        const end = add(offset, over ? length : at);
        if (beat.notes.length > 0) for (const e of beat.effects ?? []) mark(`${part}e${++count}`, e, start);
        const added = addBeat(beat, start, end, `${v + 1}`, length, over);
        placeGraces(waiting, added, start);
        waiting = [];
      }
      if (waiting.length > 0) mark(`${part}g${++count}`, "grace", add(offset, length));
    });
  }

  function addBeat(beat: GpBeat, start: Rat, end: Rat, voice: string, barLength: Rat, over: boolean): Draft[] {
    const fresh: Draft[] = [];
    for (const n of beat.notes) {
      const key = keyOf(n);
      const id = `${part}n${++count}`;
      if (over) mark(id, "overfull", start);
      if (n.dead) {
        mark(id, "dead", start);
        push(onsets, key, start);
        continue;
      }
      const before = n.tie ? (last.get(`${voice}|${key}`) ?? [...last.values()].find((d) => keyOf(d) === key && cmp(d.end, start) === 0)) : undefined;
      // 붙임줄은 앞 음이 바로 앞에서 끝나고 높이가 같을 때만. 아니면(되돌이로 앞이 바뀜) 새로 친다. 음을 잃지 않는다
      const tied = before && cmp(before.end, start) === 0 && before.pitch === n.pitch ? before : undefined;
      const note: Draft = tied ?? {
        id,
        start,
        end,
        pitch: n.pitch,
        velocity: VELOCITY[beat.dynamic ?? "f"],
        voice,
        ...(n.fret !== undefined ? { fret: n.fret } : {}),
        ...(n.string !== undefined ? { string: n.string } : {}),
        ...(track.drum && (n.stroke || n.ghost) ? { stroke: n.stroke ?? "ghost" } : {}),
        letRing: false,
        ringLimit: end,
        tech: {},
        graces: [],
      };
      if (tied) tied.end = end;
      else {
        drafts.push(note);
        fresh.push(note);
        push(onsets, key, start);
        if (n.fret !== undefined && n.fret > maxFret) mark(id, "highFret", start);
      }
      last.set(`${voice}|${key}`, note);
      if (n.letRing) note.letRing = true;
      if (note.letRing) note.ringLimit = add(start, barLength);
      techniques(note, n, beat, start, end, !tied);
    }
    return fresh;
  }

  /** 음에 붙은 주법을 적고 센다. 붙임줄 뒤 음의 벤딩·슬라이드·해머링은 이은 음 하나의 것으로 모은다 */
  function techniques(note: Draft, n: GpNote, beat: GpBeat, start: Rat, end: Rat, struck: boolean): void {
    const t = note.tech as { -readonly [K in keyof typeof note.tech]: (typeof note.tech)[K] };
    const add1 = (kind: GpMarkKind) => mark(`${note.id}:${kind}`, kind, note.start);
    if (n.bend && n.bend.length > 0) {
      if (!t.bend) add1("bend");
      const from = toFloat(sub(start, note.start));
      const span = toFloat(sub(end, start));
      t.bend = [...(t.bend ?? []), ...n.bend.map((p) => ({ at: from + p.at * span, semitones: p.semitones }))];
    }
    if (n.slideOut || n.slideIn) {
      if (!t.slideOut && !t.slideIn) add1("slide");
      if (n.slideIn && struck) t.slideIn = n.slideIn;
      if (n.slideOut) t.slideOut = n.slideOut;
    }
    if (n.hammer && !t.hammer) {
      add1("hammer");
      t.hammer = true;
    }
    if (n.vibrato) mark(`${note.id}:vibrato${toFloat(start)}`, "vibrato", start);
    // 아래는 치는 순간의 주법이라 이어 받은 음에는 다시 세지 않는다
    if (!struck) return;
    if (n.harmonic) {
      add1("harmonic");
      t.harmonic = { ...n.harmonic, ...(n.fret !== undefined ? { fret: n.fret } : {}) };
    }
    if (n.palmMute) {
      add1("palmMute");
      t.palmMute = true;
    }
    if (n.staccato) {
      add1("staccato");
      t.staccato = true;
    }
    if (n.ghost) {
      add1("ghost");
      t.ghost = true;
    }
    if (n.accent) {
      add1("accent");
      t.accent = n.accent;
    }
    if (n.trill) {
      add1("trill");
      t.trill = n.trill;
    }
    if (beat.tremolo) {
      add1("tremolo");
      t.tremolo = beat.tremolo;
    }
  }

  /** 꾸밈음을 본음에 붙인다: 같은 줄의 음, 없으면 가장 가까운 높이의 음 */
  function placeGraces(waiting: readonly GpNote[], mains: readonly Draft[], at: Rat): void {
    if (waiting.length === 0) return;
    if (mains.length === 0) {
      mark(`${part}g${++count}`, "grace", at);
      return;
    }
    for (const g of waiting) {
      const main =
        mains.find((m) => g.string !== undefined && m.string === g.string) ??
        mains.reduce((a, b) => (Math.abs(b.pitch - g.pitch) < Math.abs(a.pitch - g.pitch) ? b : a));
      if (main.graces.length === 0) mark(`${main.id}:grace`, "grace", main.start);
      main.graces.push({ pitch: g.pitch, ...(g.string !== undefined ? { string: g.string } : {}) });
    }
  }

  for (const list of onsets.values()) list.sort(cmp);
  return drafts.map((d): RawNote => {
    const next = nextAfter(onsets.get(keyOf(d)) ?? [], d.start);
    let end = d.end;
    if (d.letRing) {
      end = next && cmp(next, d.ringLimit) < 0 ? next : d.ringLimit;
      if (cmp(end, d.end) < 0) end = d.end;
    }
    const hasTech = Object.keys(d.tech).length > 0;
    return {
      start: d.start,
      dur: sub(end, d.start),
      seconds: 0,
      pitch: d.pitch,
      velocity: d.velocity,
      voice: d.voice,
      ...(d.string !== undefined ? { string: d.string } : {}),
      ...(d.stroke !== undefined ? { stroke: d.stroke } : {}),
      ...(cmp(end, d.end) > 0 ? { hand: sub(d.end, d.start) } : {}),
      ...(d.graces.length > 0 ? { grace: { id: `${d.id}:grace`, notes: d.graces } } : {}),
      ...(hasTech ? { tech: { id: d.id, ...d.tech, ...(d.fret !== undefined ? { fret: d.fret } : {}), ...(next ? { nextAt: next } : {}) } } : {}),
    };
  });
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** 정렬된 자리 목록에서 at 바로 뒤 */
function nextAfter(sorted: readonly Rat[], at: Rat): Rat | undefined {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(sorted[mid]!, at) <= 0) lo = mid + 1;
    else hi = mid;
  }
  return sorted[lo];
}

/** 파일의 튜닝을 연주자 튜닝으로. 줄이 없거나 앱이 못 쓰는 줄 높이면 없음 */
function tabOf(track: GpTrack, tuningName: GpAnalyzeOptions["tuningName"]): PlayerTab | undefined {
  const s = track.strings;
  if (track.drum || s.length === 0 || s.length > MAX_STRINGS || s.some((p) => !Number.isInteger(p) || p < 0 || p > 127)) return undefined;
  const capo = Math.max(0, Math.round(track.capo));
  const name = tuningName?.(s);
  return name !== undefined ? { tuning: name, capo } : { tuning: "custom", capo, strings: [...s] };
}

export function analyzeGp(score: GpScore, options: GpAnalyzeOptions = {}): { analysis: MidiAnalysis; report: GpReport } {
  const shapes = barShapes(score);
  const limit = options.barLimit ?? GP_BAR_LIMIT;
  const unrolled = unrollGp(score.bars, limit);
  const played: Played[] = [];
  let end = ZERO;
  for (const bar of unrolled.order) {
    played.push({ bar, at: end, length: shapes[bar]!.length });
    end = add(end, shapes[bar]!.length);
  }

  // 적힌 순서로 그 마디 시작 전까지의 빠르기: 되돌아가면 그 자리에 적힌 빠르기로 친다
  const before: number[] = [];
  let bpm = 120;
  for (const bar of score.bars) {
    before.push(bpm);
    for (const t of bar.tempos ?? []) bpm = t.bpm;
  }
  const tempo: TempoEvent[] = [];
  const timeSig: TimeSigEvent[] = [];
  const keys: KeyEvent[] = [];
  const markers: MidiMarker[] = [];
  const passes = new Map<number, number>();
  const setTempo = (at: Rat, value: number) => {
    // 같은 자리에 다시 적으면(되돌아가며 넣은 빠르기 위에 그 마디의 빠르기) 나중 것. 앞과 같은 빠르기는 적지 않는다
    if (tempo.length > 0 && cmp(tempo.at(-1)!.at, at) === 0) tempo.pop();
    if (tempo.at(-1)?.bpm !== value) tempo.push({ at, bpm: value });
  };
  let sections = 0;
  let linearTempos = 0;
  played.forEach(({ bar, at, length }, k) => {
    const b = score.bars[bar]!;
    const shape = shapes[bar]!;
    if (k === 0 || played[k - 1]!.bar !== bar - 1) setTempo(at, before[bar]!);
    for (const t of b.tempos ?? []) {
      const spot = tempoSpot(score, bar, t.ratio);
      if (cmp(spot, length) < 0) setTempo(add(at, spot), t.bpm);
    }
    const sig = timeSig.at(-1);
    if (!sig || sig.beats !== shape.beats || sig.unit !== shape.unit) timeSig.push({ at, beats: shape.beats, unit: shape.unit });
    const fifths = clampFifths(b.fifths);
    if ((keys.at(-1)?.fifths ?? 0) !== fifths) keys.push({ at, fifths });
    const pass = (passes.get(bar) ?? 0) + 1;
    passes.set(bar, pass);
    const label = b.section?.trim();
    if (label) markers.push({ at, label: pass > 1 ? `${label} (${pass})` : label });
  });
  for (const b of score.bars) {
    if (b.section?.trim()) sections++;
    linearTempos += (b.tempos ?? []).filter((t) => t.linear).length;
  }

  const marks: GpMark[] = [];
  const clock = tempoClock(tempo);
  const parts: MidiPart[] = [];
  score.tracks.forEach((track, i) => {
    const id = `gp${i + 1}`;
    const notes = trackNotes(track, id, played, marks, options.maxFret ?? 24)
      .map((n) => ({ ...n, seconds: clock(n.start) }))
      .sort((a, b) => a.seconds - b.seconds || b.pitch - a.pitch);
    if (notes.length === 0) return;
    let low = 127;
    let high = 0;
    for (const n of notes) {
      low = Math.min(low, n.pitch);
      high = Math.max(high, n.pitch);
    }
    const tab = tabOf(track, options.tuningName);
    parts.push({
      id,
      track: i,
      channel: track.drum ? 9 : i % 9,
      name: track.name.trim() || `Track ${i + 1}`,
      program: track.program,
      drum: track.drum,
      notes,
      low,
      high,
      polyphony: polyphony(notes),
      suggestion: track.drum ? { canonical: "bass-drum", matched: true, alternatives: ["cymbal"] } : (suggestInstrumentByName(track.name) ?? suggestInstrument(track.program)),
      group: track.group,
      ...(tab ? { tab, tabStrings: [...track.strings] } : {}),
    });
  });

  // 못갖춘마디는 바로 뒤 마디부터가 본 박자다. 본 박자표가 있어야 하므로 되돌아 다시 쳐도 처음 것만 표시한다
  const pickup = shapes[0]?.pickup === true && timeSig.length > 1;
  const kept = new Set(parts.map((p) => p.id));
  return {
    analysis: {
      ppq: 480,
      parts,
      tempo,
      timeSig,
      ...(keys.length > 0 ? { keys } : {}),
      ...(markers.length > 0 ? { markers } : {}),
      ...(pickup ? { pickup } : {}),
    },
    report: {
      format: score.format,
      title: score.title,
      barsWritten: score.bars.length,
      barsPlayed: played.length,
      unresolved: unrolled.unresolved,
      ...(unrolled.tooLong ? { tooLong: limit } : {}),
      sections,
      linearTempos,
      swing: score.bars.some((b) => b.swing),
      marks: marks.filter((m) => kept.has(m.part)),
    },
  };
}
