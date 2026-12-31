import { add, clampFifths, cmp, div, INSTRUMENTS, LossCollector, sustainEnd, mul, normalizeTempo, positionToSeconds, rat, spellingName, sub, toFloat, ZERO, type StaffAlter, type KeyEvent, type Rat, type TempoEvent, type TimeSigEvent } from "@mmlce/core";
import { polyphony, type MidiAnalysis, type MidiPart, type RawGrace, type RawNote } from "./analyze.js";
import { suggestInstrument, suggestInstrumentByName } from "./gm.js";
import { child, childrenOf, numberAt, parseXml, textAt, type XmlElement } from "./xml.js";

/**
 * MusicXML 가져오기 (실험실). 악보를 MIDI 가져오기와 같은 파트 목록(MidiAnalysis)으로 바꿔, 같은 악기 지정·화음 압축 창을 쓴다.
 * 위치·길이는 divisions를 그대로 옮긴 정확한 분수라 칸에 맞추지 않는다 (midiToSong의 quantize.exact).
 * 옮기는 것: 음·쉼표(빈자리)·붙임줄(한 음으로 합침)·잇단음표(길이 그대로)·템포·셈여림(세기 → v)·박자표·타브 줄 번호.
 * 굽는 것 (악상기호 설계 2026-12-09, 묶음 A): 서스테인 페달(길이를 늘임, 손으로 친 길이는 hand로 함께), cresc./dim. 쐐기(세기를 자리에 비례해 이음),
 * 스타카토·악센트(길이 줄임·세기 올림, 가져오기 창 스위치로 끌 수 있음).
 * 고른 것만 굽는 것 (1.1.5, 묶음 D·F): 이음줄과 꾸밈음. 여기서는 음에 표시(RawNote.slurTo·grace)만 달고, 가져오기 계획(ImportPlan.slurs·graces)이 정한다.
 * 옮기지 않는 것: 큐 음·꾸밈 기호·반복 기호(한 번만 친다) 등. 꾸밈음·이음줄·트릴·아르페지오·글리산도·늘임표·소스테누토 페달은
 * 자리와 함께 analysis.losses로 알린다 (기존 도구로 손으로 넣게)
 */
export interface MusicXmlReport {
  readonly title: string;
  /** encoding/software (예: "MuseScore 4.4.2", "BiNote") */
  readonly software: string;
  /** BiNote가 쓴 파일인지. 그러면 v가 이미 화음 감쇠를 거친 값이라 다시 감쇠하지 않는 것이 좋다 */
  readonly fromBiNote: boolean;
  /** 건너뛴 꾸밈음(grace) 수 */
  readonly grace: number;
  /** 건너뛴 큐 음 수 */
  readonly cue: number;
  /** 반복 기호(도돌이표·괄호·D.C.·D.S.·Coda 등) 수. 펼치지 않고 적힌 대로 한 번만 친다 */
  readonly repeats: number;
  /** 줄 번호(technical/string)를 받은 음 수 */
  readonly tabStrings: number;
  /** 세기 0이라 소리가 나지 않아 뺀 음 수 */
  readonly silent: number;
  /** 반음이 아닌 alter(미분음)라 가장 가까운 반음으로 반올림한 음 수 */
  readonly microtones: number;
  /** identification/creator type="composer" */
  readonly composer: string;
  /** 서스테인 페달로 끝을 늘인 음 수 */
  readonly pedalNotes: number;
  /** 스타카토로 줄이거나 악센트로 세기를 올린 음 수 (articulations를 끄면 0) */
  readonly articulated: number;
  /** 세기를 이어 준 cresc./dim. 쐐기 수 */
  readonly wedges: number;
  /** 이음줄 수 (음 둘 이상을 잇는 것만) */
  readonly slurs: number;
  /** 굽지 않은 기호와 그 자리 (이음줄은 빼고, 자리 순). 작업 메모로 남길 때 쓴다 */
  readonly marks: readonly ScoreMark[];
}

/** 악보에서 읽었지만 굽지 않은 기호 하나 */
export interface ScoreMark {
  readonly at: Rat;
  readonly kind: MarkKind;
  /** 꾸밈 기호(xml-ornament)의 갈래 */
  readonly ornament?: OrnamentKind;
  /** 꾸밈음(xml-grace)이 붙은 묶음 (RawNote.grace의 id). 모두 넣었으면 알리지 않는다. 붙을 음을 찾지 못한 꾸밈음은 빈 목록 */
  readonly graces?: readonly string[];
}
export type OrnamentKind = "trill" | "mordent" | "turn" | "tremolo" | "other";

/** 읽기 설정 */
export interface MusicXmlReadOptions {
  /** 스타카토·악센트를 길이·세기로 굽는다 (기본 켬). 끄면 적힌 길이·세기 그대로 */
  readonly articulations?: boolean;
  /** 스타카토로 줄여도 이보다 짧게 하지 않는다 (프로필의 가장 짧은 길이). 없으면 줄인 길이 그대로 */
  readonly shortest?: Rat;
}

/** 스타카토류가 남기는 길이 비율 (결정 6.5) */
const STACCATO = rat(1, 2);
const STACCATISSIMO = rat(1, 4);
const PORTATO = rat(3, 4);
/** 악센트·마르카토가 더하는 세기 (결정 6.5). 셈여림 한 단계쯤 */
const ACCENT = 16;
const MARCATO = 32;
/** 뒤에 목표 셈여림이 없는 쐐기가 올리거나 내리는 세기 (셈여림 한 단계) */
const WEDGE_STEP = 16;

export interface MusicXmlImport {
  readonly analysis: MidiAnalysis;
  readonly report: MusicXmlReport;
}

export class MusicXmlError extends Error {}

/** MuseScore 등이 셈여림 기호에 쓰는 세기 */
const DYNAMIC_VELOCITY: Readonly<Record<string, number>> = {
  pppppp: 5,
  ppppp: 8,
  pppp: 10,
  ppp: 16,
  pp: 33,
  p: 49,
  mp: 64,
  mf: 80,
  f: 96,
  ff: 112,
  fff: 126,
  ffff: 127,
  fffff: 127,
  ffffff: 127,
  fp: 49,
  pf: 96,
  sf: 112,
  sfz: 112,
  sffz: 126,
  sfp: 49,
  sfpp: 33,
  fz: 112,
  rf: 112,
  rfz: 112,
  sfzp: 49,
};
const DEFAULT_VELOCITY = 80;

const STEPS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 음표 모양 → 온음표 단위 길이 */
const NOTE_TYPES: Readonly<Record<string, Rat>> = {
  maxima: rat(8),
  long: rat(4),
  breve: rat(2),
  whole: rat(1),
  half: rat(1, 2),
  quarter: rat(1, 4),
  eighth: rat(1, 8),
  "16th": rat(1, 16),
  "32nd": rat(1, 32),
  "64th": rat(1, 64),
  "128th": rat(1, 128),
  "256th": rat(1, 256),
};

/** 파트 이름·소리 이름에서 GM 악기 번호를 짐작한다 (midi-program이 없을 때) */
const NAME_PROGRAMS: readonly [RegExp, number][] = [
  [/music.?box|オルゴール|오르골|八音盒/i, 10],
  [/xylo|marimba|vibra|glock|실로폰|木琴/i, 13],
  [/harmonica|하모니카|ハーモニカ|口琴/i, 22],
  [/bass\s*guitar|e\.?\s*bass|electric bass|베이스 기타/i, 33],
  [/guitar|기타|ギター|吉他/i, 24],
  [/\blute|류트|リュート|鲁特|魯特/i, 25],
  [/mandolin|만돌린|マンドリン|曼陀林/i, 105],
  [/violin|viola|cello|fiddle|strings|바이올린|첼로|ヴァイオリン|バイオリン|小提琴/i, 40],
  [/harp|하프|ハープ|竖琴|豎琴/i, 46],
  [/clarinet|oboe|chalumeau|bassoon|샬루모|클라리넷|クラリネット|单簧管|單簧管/i, 71],
  // 국악기: 원래 소리(GM)는 가까운 악기로. 추천은 이름으로 따로 한다 (gm.ts suggestInstrumentByName)
  [/대금|daegeum|daegum|taegum|テグム|大笒/i, 77],
  [/거문고|geomungo|komungo|gomungo|コムンゴ|玄琴/i, 107],
  [/flute|piccolo|recorder|플루트|フルート|长笛|長笛/i, 73],
  [/piano|keyboard|피아노|ピアノ|钢琴|鋼琴/i, 0],
];

/** "12.5" 같은 십진수를 정확한 분수로 */
function decimalRat(text: string | undefined): Rat | undefined {
  if (text === undefined) return undefined;
  const m = /^\s*(-?)(\d*)(?:\.(\d*))?\s*$/.exec(text);
  if (!m || (m[2] === "" && (m[3] ?? "") === "")) return undefined;
  // 안전한 정수 범위(15자리) 안에서 되도록 많은 소수 자리를 쓴다 (0.0000001 같은 divisions도 있다)
  const whole = (m[2] ?? "").replace(/^0+/, "");
  const frac = (m[3] ?? "").replace(/0+$/, "").slice(0, Math.max(0, 15 - whole.length));
  const scale = 10 ** frac.length;
  const n = Number(whole || "0") * scale + Number(frac || "0");
  if (!Number.isSafeInteger(n)) return undefined;
  return rat(m[1] === "-" ? -n : n, scale);
}

interface PartInfo {
  readonly id: string;
  readonly name: string;
  readonly program?: number;
  readonly channel?: number;
  /** score-instrument id → GM 드럼 건반 (midi-unpitched - 1) */
  readonly unpitched: ReadonlyMap<string, number>;
  readonly soundHint: string;
  /** 첫 score-instrument 이름 (BiNote가 쓴 파일은 악기 공통 ID) */
  readonly instrumentName: string;
}

function partList(root: XmlElement): Map<string, PartInfo> {
  const out = new Map<string, PartInfo>();
  for (const sp of childrenOf(child(root, "part-list"), "score-part")) {
    const id = sp.attrs["id"] ?? "";
    const midis = childrenOf(sp, "midi-instrument");
    const first = midis[0];
    const unpitched = new Map<string, number>();
    for (const m of midis) {
      const key = numberAt(m, "midi-unpitched");
      if (key !== undefined && m.attrs["id"]) unpitched.set(m.attrs["id"], Math.max(0, Math.min(127, Math.round(key) - 1)));
    }
    const program = numberAt(first, "midi-program");
    const channel = numberAt(first, "midi-channel");
    const instruments = childrenOf(sp, "score-instrument");
    const soundHint = instruments.map((i) => `${textAt(i, "instrument-name") ?? ""} ${textAt(i, "instrument-sound") ?? ""}`).join(" ");
    out.set(id, {
      id,
      name: textAt(sp, "part-name") || textAt(sp, "part-abbreviation") || id,
      ...(program !== undefined ? { program: Math.max(0, Math.min(127, Math.round(program) - 1)) } : {}),
      ...(channel !== undefined ? { channel: Math.round(channel) - 1 } : {}),
      unpitched,
      soundHint,
      instrumentName: textAt(instruments[0], "instrument-name") ?? "",
    });
  }
  return out;
}

/** score-timewise면 score-partwise 모양(파트 → 마디)으로 바꾼다 */
function measuresByPart(root: XmlElement): { id: string; measures: XmlElement[] }[] {
  if (root.name === "score-partwise") return childrenOf(root, "part").map((p) => ({ id: p.attrs["id"] ?? "", measures: childrenOf(p, "measure") }));
  const byPart = new Map<string, XmlElement[]>();
  for (const measure of childrenOf(root, "measure")) {
    for (const p of childrenOf(measure, "part")) {
      const id = p.attrs["id"] ?? "";
      const list = byPart.get(id) ?? [];
      list.push(p);
      byPart.set(id, list);
    }
  }
  return [...byPart].map(([id, measures]) => ({ id, measures }));
}

interface LocalNote {
  /** 마디 시작에서의 위치 */
  readonly at: Rat;
  readonly dur: Rat;
  /** 적힌 높이 (이조 전). 이조는 시각 순으로 나중에 더한다 */
  readonly pitch: number;
  /** 음에 적힌 세기(dynamics 속성). 없으면 셈여림 기호를 시각 순으로 따라 정한다 */
  readonly velocity?: number;
  readonly staff: number;
  /** 성부 (voice). 붙임줄과 같은 높이 겹침을 성부마다 따로 다룬다 */
  readonly voice: string;
  readonly tieStart: boolean;
  readonly tieStop: boolean;
  readonly string?: number;
  /** 적힌 음 이름 (글자와 올림·내림) */
  readonly name?: string;
  readonly drum: boolean;
  /** 스타카토류: 이 음(붙임줄이면 마지막 토막)에 남길 길이 비율 */
  readonly cut?: Rat;
  /** 악센트류: 더할 세기 */
  readonly accent?: number;
  /** 이 음 앞에 붙은 꾸밈음 묶음 */
  readonly grace?: RawGrace;
}

/** 이음줄 끝 하나. line = 보표:성부. grace면 꾸밈음에 적힌 것이라 끝이 그 자리의 본음을 품지 않는다 */
interface SlurEvent {
  readonly at: Rat;
  readonly line: string;
  readonly number: string;
  readonly type: "start" | "stop";
  readonly grace: boolean;
}

/** 읽는 중인 꾸밈음 묶음: 친 순서대로, 한 자리의 화음 꾸밈음은 함께 */
interface PendingGrace {
  readonly steps: { pitch: number; string?: number }[][];
  readonly marks: LocalMark[];
}
interface LocalMark {
  readonly at: Rat;
  readonly kind: MarkKind;
  readonly ornament?: OrnamentKind;
  graces?: string[];
}

/** 쐐기 표시 (cresc. = crescendo, dim. = diminuendo, stop). staff가 없으면 모든 보표 */
interface WedgeEvent {
  readonly at: Rat;
  readonly staff?: number;
  readonly type: "crescendo" | "diminuendo" | "stop";
  readonly number: string;
}

/** 페달 바뀜. change는 그 자리에서 뗐다가 다시 밟음 */
interface PedalEvent {
  readonly at: Rat;
  readonly type: "down" | "up" | "change";
}

/** 굽지 않고 자리와 함께 알릴 기호 (손실 목록 kind) */
export type MarkKind = "xml-grace" | "xml-ornament" | "xml-arpeggio" | "xml-glissando" | "xml-fermata" | "xml-sostenuto";

/** 셈여림 바뀜. staff가 없으면 모든 보표 */
interface DynamicEvent {
  readonly at: Rat;
  readonly staff?: number;
  readonly velocity: number;
}

/** 이조 바뀜. staff가 없으면 모든 보표 */
interface TransposeEvent {
  readonly at: Rat;
  readonly staff?: number;
  readonly semitones: number;
}

interface LocalMeasure {
  readonly notes: LocalNote[];
  readonly transposes: TransposeEvent[];
  readonly tempo: { at: Rat; bpm: number }[];
  readonly dynamics: DynamicEvent[];
  /** 박자표 (마디 안 자리 포함, 적힌 순서) */
  readonly times: { at: Rat; beats: number; unit: number }[];
  /** 이 마디에서 가장 멀리 간 위치 (마디 길이) */
  readonly length: Rat;
  readonly wedges: WedgeEvent[];
  readonly pedals: PedalEvent[];
  /** 조표 (마디 안 자리, 올림표 개수) */
  readonly keys: { at: Rat; fifths: number }[];
  /** 알릴 기호 (마디 안 자리) */
  readonly marks: LocalMark[];
  /** 이음줄 끝 (마디 안 자리, 적힌 순서) */
  readonly slurs: SlurEvent[];
}

interface PartRead {
  readonly id: string;
  readonly measures: LocalMeasure[];
  /** clef sign이 TAB인 보표 번호 */
  readonly tabStaves: ReadonlySet<number>;
}

interface Counts {
  grace: number;
  cue: number;
  repeats: number;
  silent: number;
  microtones: number;
}

function metronomeBpm(metronome: XmlElement): number | undefined {
  const unit = NOTE_TYPES[textAt(metronome, "beat-unit") ?? ""];
  const perMinute = decimalRat(textAt(metronome, "per-minute"));
  if (!unit || !perMinute || perMinute.n <= 0) return undefined;
  const dots = childrenOf(metronome, "beat-unit-dot").length;
  const len = (unit.n / unit.d) * (2 - 1 / 2 ** dots);
  return (perMinute.n / perMinute.d) * len * 4;
}

/**
 * 박자표 하나. beats·beat-type 쌍이 여럿이면(3/8 + 2/4) 가장 큰 분모로 맞춰 더한다 (7/8).
 * 한 beats 안의 "3+2"도 더한다. 분모가 2의 거듭제곱이 아니거나 읽을 수 없으면 undefined
 */
function timeOf(t: XmlElement | undefined): { beats: number; unit: number } | undefined {
  if (!t) return undefined;
  const pairs: { beats: number; unit: number }[] = [];
  let beats: number | undefined;
  for (const c of t.children) {
    if (c.name === "beats") beats = c.text.split("+").reduce((s, x) => s + (Number(x) || 0), 0);
    else if (c.name === "beat-type" && beats !== undefined) {
      const unit = Number(c.text.trim());
      if (Number.isInteger(unit) && unit > 0 && Number.isInteger(beats) && beats > 0) pairs.push({ beats, unit });
      beats = undefined;
    }
  }
  if (pairs.length === 0) return undefined;
  const unit = Math.max(...pairs.map((p) => p.unit));
  if (pairs.some((p) => unit % p.unit !== 0) || (unit & (unit - 1)) !== 0) return undefined;
  return { beats: pairs.reduce((s, p) => s + (p.beats * unit) / p.unit, 0), unit };
}

/**
 * 잇단음표의 모양(type·점·잇단)대로의 길이. 그 길이를 divisions 단위로 정확히 적을 수 없어 반올림한 파일(56·57처럼)이면
 * 한 division 안에서만 다를 때 모양대로를 쓴다. 그 밖에는 적힌 duration 그대로
 */
function nominal(el: XmlElement, written: Rat, divisions: Rat): Rat {
  const type = NOTE_TYPES[textAt(el, "type") ?? ""];
  if (!type || written.n <= 0) return written;
  const dots = childrenOf(el, "dot").length;
  let shown = type;
  for (let k = 1; k <= dots; k++) shown = add(shown, { n: type.n, d: type.d * 2 ** k });
  const tm = child(el, "time-modification");
  const actual = numberAt(tm, "actual-notes");
  const normal = numberAt(tm, "normal-notes");
  if (!tm || !actual || !normal || !Number.isInteger(actual) || !Number.isInteger(normal)) return written;
  const len = rat(shown.n * normal, shown.d * actual);
  // 모양대로의 길이(divisions 단위)가 정수가 아닐 때만 (반올림할 수밖에 없었던 파일)
  const inDivs = mul(len, mul(divisions, rat(4)));
  if (inDivs.d === 1) return written;
  const diff = mul(sub(len, written), mul(divisions, rat(4)));
  return Math.abs(diff.n / diff.d) < 1 ? len : written;
}

/** pitch 요소의 MIDI 높이 (이조 전). 반음이 아닌 alter는 반올림하고 센다. 읽을 수 없으면 undefined */
function pitchOf(el: XmlElement, counts: Counts): number | undefined {
  const p = child(el, "pitch");
  const step = STEPS[(textAt(p, "step") ?? "").toUpperCase()];
  const octave = numberAt(p, "octave");
  if (step === undefined || octave === undefined) return undefined;
  const alter = numberAt(p, "alter") ?? 0;
  if (!Number.isInteger(alter)) counts.microtones++;
  return (octave + 1) * 12 + step + Math.round(alter);
}

/** pitch 요소에 적힌 음 이름 (소문자 글자와 올림·내림, 겹올림표·겹내림표까지). 읽을 수 없으면 undefined */
function nameOf(el: XmlElement): string | undefined {
  const p = child(el, "pitch");
  const letter = (textAt(p, "step") ?? "").toLowerCase();
  const alter = numberAt(p, "alter") ?? 0;
  if (!/^[a-g]$/.test(letter) || !Number.isInteger(alter) || Math.abs(alter) > 2) return undefined;
  return spellingName({ letter, alter: alter as StaffAlter });
}

/** 꾸밈 기호 요소 이름들 → 갈래 (여럿이면 앞 차례가 이긴다) */
function ornamentKind(names: readonly string[]): OrnamentKind {
  if (names.includes("trill-mark")) return "trill";
  if (names.some((n) => n.endsWith("turn"))) return "turn";
  if (names.some((n) => n.endsWith("mordent") || n === "schleifer")) return "mordent";
  if (names.includes("tremolo")) return "tremolo";
  return names.includes("wavy-line") ? "trill" : "other";
}

/**
 * 꾸밈음 묶음을 본음에 단다. 한 음씩 치는 꾸밈음은 마지막 꾸밈음과 높이가 가장 가까운 본음 하나에.
 * 화음 꾸밈음은 높은 음부터 차례로 본음 화음의 높은 음부터 나눠 단다. 자리마다 음 수가 달라 남거나 본음이 모자란 줄은
 * 넣을 수 없으니, 그 묶음의 알림이 사라지지 않게 쓰지 않는 id를 남긴다
 */
function shareGraces({ group, line, at }: { group: PendingGrace; line: string; at: Rat }, notes: LocalNote[], newId: () => string): void {
  const mains = notes.map((n, i) => ({ n, i })).filter(({ n }) => `${n.staff}:${n.voice}` === line && cmp(n.at, at) === 0 && !n.drum);
  const steps = group.steps.map((s) => [...s].sort((a, b) => b.pitch - a.pitch));
  const wide = Math.max(...steps.map((s) => s.length));
  const even = Math.min(...steps.map((s) => s.length));
  mains.sort((a, b) => b.n.pitch - a.n.pitch);
  if (wide === 1 && even === 1) {
    const last = steps.at(-1)![0]!.pitch;
    mains.sort((a, b) => Math.abs(a.n.pitch - last) - Math.abs(b.n.pitch - last));
  }
  for (let row = 0; row < Math.max(1, wide); row++) {
    const id = newId();
    for (const m of group.marks) m.graces!.push(id);
    const main = mains[row];
    if (row < even && main) notes[main.i] = { ...main.n, grace: { id, notes: steps.map((s) => s[row]!) } };
  }
}

function readPart(id: string, measures: readonly XmlElement[], info: PartInfo | undefined, counts: Counts): PartRead {
  // 4분음표 하나의 divisions. 소수일 수 있다
  let divisions: Rat = rat(1);
  const tabStaves = new Set<number>();
  const out: LocalMeasure[] = [];
  const whole = (divs: Rat) => div(divs, mul(divisions, rat(4)));
  /** 성부마다 아직 본음을 만나지 못한 꾸밈음 (마디 끝에 적힌 꾸밈음은 다음 마디 첫 음에 붙는다) */
  const pending = new Map<string, PendingGrace>();
  let graceId = 0;
  const durationOf = (el: XmlElement | undefined): Rat | undefined => {
    const r = decimalRat(textAt(el, "duration"));
    return r ? whole(r) : undefined;
  };
  for (const measure of measures) {
    const notes: LocalNote[] = [];
    const tempo: { at: Rat; bpm: number }[] = [];
    const dynamics: DynamicEvent[] = [];
    const transposes: TransposeEvent[] = [];
    const times: { at: Rat; beats: number; unit: number }[] = [];
    const wedges: WedgeEvent[] = [];
    const pedals: PedalEvent[] = [];
    const keys: { at: Rat; fifths: number }[] = [];
    const marks: LocalMark[] = [];
    const slurs: SlurEvent[] = [];
    /** 이 마디에서 본음을 만난 꾸밈음 묶음 */
    const headed: { group: PendingGrace; line: string; at: Rat }[] = [];
    let pos: Rat = ZERO;
    let far: Rat = ZERO;
    let lastStart: Rat = ZERO;
    const reach = () => {
      if (cmp(pos, far) > 0) far = pos;
    };
    const setVelocity = (at: Rat, v: number, staff: number | undefined) => {
      const velocity = Math.max(0, Math.min(127, v));
      dynamics.push({ at, velocity, ...(staff !== undefined ? { staff } : {}) });
    };
    const soundOf = (sound: XmlElement | undefined, at: Rat, staff: number | undefined) => {
      if (!sound) return;
      const bpm = decimalRat(sound.attrs["tempo"]);
      if (bpm && bpm.n > 0) tempo.push({ at, bpm: bpm.n / bpm.d });
      const dyn = decimalRat(sound.attrs["dynamics"]);
      if (dyn && dyn.n >= 0) setVelocity(at, Math.round((dyn.n / dyn.d) * 0.9), staff);
      for (const key of ["dacapo", "dalsegno", "tocoda", "coda", "segno", "fine"]) if (sound.attrs[key] !== undefined) counts.repeats++;
      // 페달 재생값: yes/no 또는 0-100 (반쯤 밟기). 절반 이상을 밟음으로 본다
      const damper = sound.attrs["damper-pedal"]?.trim();
      if (damper !== undefined) {
        const value = damper === "yes" ? 100 : damper === "no" ? 0 : Number(damper);
        if (Number.isFinite(value)) pedals.push({ at, type: value >= 50 ? "down" : "up" });
      }
      const sostenuto = sound.attrs["sostenuto-pedal"]?.trim();
      if (sostenuto !== undefined && sostenuto !== "no" && sostenuto !== "0") marks.push({ at, kind: "xml-sostenuto" });
    };
    for (const el of measure.children) {
      switch (el.name) {
        case "attributes": {
          const divText = decimalRat(textAt(el, "divisions"));
          if (divText && divText.n > 0) divisions = divText;
          const time = timeOf(child(el, "time"));
          if (time) times.push({ at: pos, ...time });
          // 조표는 첫 것만 (보표마다 적은 것은 보통 같다). 전통 조표(fifths)가 아닌 것은 건너뛴다
          const fifths = numberAt(child(el, "key"), "fifths");
          if (fifths !== undefined && Number.isInteger(fifths)) keys.push({ at: pos, fifths: clampFifths(fifths) });
          for (const tr of childrenOf(el, "transpose")) {
            const semis = (numberAt(tr, "chromatic") ?? 0) + 12 * (numberAt(tr, "octave-change") ?? 0);
            const number = tr.attrs["number"];
            transposes.push({ at: pos, semitones: semis, ...(number !== undefined ? { staff: Number(number) } : {}) });
          }
          for (const clef of childrenOf(el, "clef")) {
            const staff = Number(clef.attrs["number"] ?? "1");
            if ((textAt(clef, "sign") ?? "").toUpperCase() === "TAB") tabStaves.add(staff);
            else tabStaves.delete(staff);
          }
          break;
        }
        case "backup": {
          const d = durationOf(el);
          if (d) pos = cmp(d, pos) > 0 ? ZERO : sub(pos, d);
          break;
        }
        case "forward": {
          const d = durationOf(el);
          if (d) pos = add(pos, d);
          reach();
          break;
        }
        case "direction": {
          const offset = decimalRat(textAt(el, "offset"));
          const at = offset ? add(pos, whole(offset)) : pos;
          const staffNum = numberAt(el, "staff");
          for (const dt of childrenOf(el, "direction-type")) {
            const dyn = child(dt, "dynamics");
            const mark = dyn?.children.find((c) => DYNAMIC_VELOCITY[c.name] !== undefined)?.name;
            if (mark) setVelocity(at, DYNAMIC_VELOCITY[mark]!, staffNum);
            const metronome = child(dt, "metronome");
            const bpm = metronome && !child(el, "sound")?.attrs["tempo"] ? metronomeBpm(metronome) : undefined;
            if (bpm) tempo.push({ at, bpm });
            if (child(dt, "segno") || child(dt, "coda")) counts.repeats++;
            const wedge = child(dt, "wedge");
            const wedgeType = wedge?.attrs["type"];
            if (wedgeType === "crescendo" || wedgeType === "diminuendo" || wedgeType === "stop") {
              wedges.push({ at, type: wedgeType, number: wedge!.attrs["number"] ?? "1", ...(staffNum !== undefined ? { staff: staffNum } : {}) });
            }
            const pedal = child(dt, "pedal");
            const pedalType = pedal?.attrs["type"];
            // 소스테누토 페달 표시는 굽지 않고 알린다. continue는 줄 바꿈 이음 표시라 뜻이 없다
            if (pedalType === "sostenuto") marks.push({ at, kind: "xml-sostenuto" });
            else if (pedalType === "start" || pedalType === "resume") pedals.push({ at, type: "down" });
            else if (pedalType === "stop" || pedalType === "discontinue") pedals.push({ at, type: "up" });
            else if (pedalType === "change") pedals.push({ at, type: "change" });
          }
          soundOf(child(el, "sound"), at, staffNum);
          break;
        }
        case "sound":
          soundOf(el, pos, undefined);
          break;
        case "barline":
          if (child(el, "fermata")) marks.push({ at: pos, kind: "xml-fermata" });
          if (child(el, "repeat")) counts.repeats++;
          if (child(el, "ending")?.attrs["type"] === "start") counts.repeats++;
          break;
        case "note": {
          const isChord = !!child(el, "chord");
          const line = `${numberAt(el, "staff") ?? 1}:${textAt(el, "voice") || "1"}`;
          const readSlurs = (at: Rat, grace: boolean) => {
            // 끝을 먼저: 한 음에서 앞 이음줄이 끝나고 같은 번호로 새 이음줄이 시작하기도 한다
            const found = childrenOf(el, "notations").flatMap((n) => childrenOf(n, "slur"));
            for (const type of ["stop", "start"] as const)
              for (const sl of found) if (sl.attrs["type"] === type) slurs.push({ at, line, number: sl.attrs["number"] ?? "1", type, grace });
          };
          if (child(el, "grace")) {
            counts.grace++;
            readSlurs(pos, true);
            const found = pitchOf(el, counts);
            const group = pending.get(line) ?? { steps: [], marks: [] };
            // 화음 꾸밈음은 한 번만 알린다 (자리가 같으면 한 줄로 모인다)
            if (!isChord || group.steps.length === 0) {
              const mark: LocalMark = { at: pos, kind: "xml-grace", graces: [] };
              marks.push(mark);
              group.marks.push(mark);
              group.steps.push([]);
            }
            const string = numberAt(child(el, "notations"), "technical", "string");
            if (found !== undefined) group.steps.at(-1)!.push({ pitch: found, ...(string !== undefined && string >= 1 ? { string: Math.round(string) } : {}) });
            pending.set(line, group);
            break;
          }
          const d = nominal(el, durationOf(el) ?? ZERO, divisions);
          const start = isChord ? lastStart : pos;
          if (!isChord) {
            lastStart = pos;
            pos = add(pos, d);
            reach();
          }
          readSlurs(start, false);
          if (child(el, "rest") || child(el, "cue") || d.n <= 0) {
            // 꾸밈음 바로 뒤가 쉼표면 붙을 본음이 없다
            if (!isChord) pending.delete(line);
            if (child(el, "cue") && !child(el, "rest")) counts.cue++;
            break;
          }
          const staff = numberAt(el, "staff") ?? 1;
          let pitch: number | undefined;
          let spelled: string | undefined;
          let drum = false;
          const up = child(el, "unpitched");
          if (child(el, "pitch")) {
            pitch = pitchOf(el, counts);
            if (pitch === undefined) break;
            spelled = nameOf(el);
          } else if (up) {
            drum = true;
            const instrumentId = child(el, "instrument")?.attrs["id"];
            const mapped = instrumentId !== undefined ? info?.unpitched.get(instrumentId) : [...(info?.unpitched.values() ?? [])][0];
            if (mapped !== undefined) pitch = mapped;
            else {
              const step = STEPS[(textAt(up, "display-step") ?? "").toUpperCase()];
              const octave = numberAt(up, "display-octave");
              if (step === undefined || octave === undefined) break;
              pitch = (octave + 1) * 12 + step;
            }
          } else break;
          // 음역 밖 높이도 버리지 않는다: 가져오기(midiToSong)가 프로필 옥타브 범위로 접고 알린다
          const ties = childrenOf(el, "tie").map((t) => t.attrs["type"]);
          const tied = childrenOf(child(el, "notations"), "tied").map((t) => t.attrs["type"]);
          const kinds = ties.length > 0 ? ties : tied;
          const dynAttr = decimalRat(el.attrs["dynamics"]);
          const string = numberAt(child(el, "notations"), "technical", "string");
          const notations = childrenOf(el, "notations");
          const arts = new Set(notations.flatMap((n) => childrenOf(n, "articulations")).flatMap((a) => a.children.map((c) => c.name)));
          const cut = arts.has("staccatissimo") || arts.has("spiccato")
            ? STACCATISSIMO
            : arts.has("detached-legato") || (arts.has("staccato") && arts.has("tenuto"))
              ? PORTATO
              : arts.has("staccato")
                ? STACCATO
                : undefined;
          const accent = arts.has("strong-accent") ? MARCATO : arts.has("accent") ? ACCENT : undefined;
          for (const n of notations) {
            for (const o of n.children) {
              if (o.name === "ornaments") {
                // 물결 줄 끝·이음과 덧붙은 임시표만 있는 것은 새 꾸밈이 아니다
                const fresh = (c: XmlElement) =>
                  c.name !== "accidental-mark" && !((c.name === "wavy-line" || c.name === "tremolo") && (c.attrs["type"] === "stop" || c.attrs["type"] === "continue"));
                const found = o.children.find(fresh);
                if (found) marks.push({ at: start, kind: "xml-ornament", ornament: ornamentKind(o.children.filter(fresh).map((c) => c.name)) });
              } else if (o.name === "arpeggiate" || o.name === "non-arpeggiate") {
                if (o.name === "arpeggiate") marks.push({ at: start, kind: "xml-arpeggio" });
              } else if ((o.name === "glissando" || o.name === "slide") && o.attrs["type"] === "start") marks.push({ at: start, kind: "xml-glissando" });
              else if (o.name === "fermata") marks.push({ at: start, kind: "xml-fermata" });
            }
          }
          // 화음의 다른 음에도 같은 묶음을 나눈다: 첫 음에 달아 두고 화음이 다 모이면 나눈다 (shareGraces)
          const group = drum || isChord ? undefined : pending.get(line);
          if (!isChord) pending.delete(line);
          if (group) headed.push({ group, line, at: start });
          notes.push({
            at: start,
            dur: d,
            pitch,
            ...(dynAttr && dynAttr.n >= 0 ? { velocity: Math.max(0, Math.min(127, Math.round((dynAttr.n / dynAttr.d) * 0.9))) } : {}),
            staff,
            voice: textAt(el, "voice") || "1",
            tieStart: kinds.includes("start") || kinds.includes("continue"),
            tieStop: kinds.includes("stop") || kinds.includes("continue"),
            ...(string !== undefined && string >= 1 ? { string: Math.round(string) } : {}),
            ...(spelled !== undefined ? { name: spelled } : {}),
            drum,
            ...(cut ? { cut } : {}),
            ...(accent ? { accent } : {}),
          });
          break;
        }
      }
    }
    for (const h of headed) shareGraces(h, notes, () => `${id}g${++graceId}`);
    out.push({ notes, transposes, tempo, dynamics, times, length: far, wedges, pedals, marks, keys, slurs });
  }
  return { id, measures: out, tabStaves };
}

interface GlobalNote extends LocalNote {
  start: Rat;
  dur: Rat;
  velocity: number;
  voice: string;
  /** 음에 dynamics 속성이 적혀 있었는지 */
  explicit: boolean;
  string?: number;
  staff: number;
  cut?: Rat;
  /** 붙임줄로 이었을 때 마지막 토막 길이 (스타카토는 이 토막만 줄인다). 없으면 음 전체 */
  seg?: Rat;
  /** 페달로 늘였을 때 손으로 친 길이 */
  hand?: Rat;
  grace?: RawGrace;
  /** 보표:성부 (붙임줄로 다른 성부와 합쳐도 처음 것 그대로) */
  readonly line: string;
  slurTo?: Rat;
}

/**
 * 이음줄 끝(적힌 순서) → 이음줄마다 [시작, 끝]. 같은 번호를 같은 성부에서 먼저 찾고, 없으면 다른 성부에서 찾는다(보표·성부를 넘는 이음줄).
 * 꾸밈음에서 본음까지만 걸린 짧은 이음줄은 시작과 끝 자리가 같아 빠진다
 */
function slurSpans(events: readonly SlurEvent[]): { from: Rat; to: Rat; line: string; endLine: string; open: boolean }[] {
  const out: { from: Rat; to: Rat; line: string; endLine: string; open: boolean }[] = [];
  const started = new Map<string, SlurEvent>();
  for (const e of events) {
    const own = `${e.line}#${e.number}`;
    if (e.type === "start") {
      started.set(own, e);
      continue;
    }
    const key = started.has(own) ? own : [...started.keys()].find((k) => k.endsWith(`#${e.number}`));
    const start = key === undefined ? undefined : started.get(key);
    if (!start) continue;
    started.delete(key!);
    if (cmp(start.at, e.at) < 0) out.push({ from: start.at, to: e.at, line: start.line, endLine: e.line, open: e.grace });
  }
  return out;
}

/**
 * 이음줄 안의 음마다 같은 성부에서 이어질 다음 음의 시작(slurTo)을 단다. 이음줄의 마지막 음에는 달지 않는다.
 * 음 둘 이상을 이은 이음줄의 시작 자리들을 돌려준다
 */
function linkSlurs(notes: readonly GlobalNote[], spans: ReturnType<typeof slurSpans>): Rat[] {
  const at: Rat[] = [];
  const byLine = new Map<string, GlobalNote[]>();
  for (const n of notes) {
    const list = byLine.get(n.line);
    if (list) list.push(n);
    else byLine.set(n.line, [n]);
  }
  for (const list of byLine.values()) list.sort((a, b) => cmp(a.start, b.start));
  for (const sp of spans) {
    const inside = (byLine.get(sp.line) ?? []).filter((n) => cmp(n.start, sp.from) >= 0 && (cmp(n.start, sp.to) < 0 || (!sp.open && cmp(n.start, sp.to) === 0)));
    const starts = inside.map((n) => n.start).filter((s, i, all) => i === 0 || cmp(s, all[i - 1]!) !== 0);
    // 다른 성부에서 끝나는 이음줄은 그 성부의 끝 음까지
    if (sp.endLine !== sp.line && !sp.open && starts.length > 0 && cmp(starts.at(-1)!, sp.to) < 0 && (byLine.get(sp.endLine) ?? []).some((n) => cmp(n.start, sp.to) === 0)) starts.push(sp.to);
    if (starts.length < 2) continue;
    at.push(sp.from);
    let k = 0;
    for (const n of inside) {
      while (cmp(starts[k]!, n.start) < 0) k++;
      const next = starts[k + 1];
      if (next) n.slurTo = next;
    }
  }
  return at;
}

/** BiNote가 쓴 파일은 악기 이름이 공통 ID라 그 악기를 그대로 고른다 (GM 번호로는 고양이 하모니카가 하모니카가 되는 등) */
function ownCanonical(fromBiNote: boolean, info: PartInfo | undefined) {
  if (!fromBiNote || !info) return undefined;
  const found = INSTRUMENTS.find((i) => i.id === info.instrumentName && !i.percussion);
  return found ? { canonical: found.id, matched: true, alternatives: [] } : undefined;
}

/**
 * 붙임줄로 이은 같은 높이 음을 한 음으로 합친다. 성부마다 따로 잇고 (다른 성부의 같은 높이 음이 끊지 않게),
 * 같은 성부에 이을 음이 없으면 같은 보표의 다른 성부에서 바로 앞에 끝난 같은 높이 음을 찾는다 (성부를 넘는 붙임줄)
 */
function joinTies(notes: readonly GlobalNote[]): GlobalNote[] {
  // 같은 시각에는 붙임줄을 받는 음을 먼저 (붙임줄 없는 같은 높이 음이 열린 붙임줄을 먼저 닫지 않게)
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start) || Number(!!b.tieStop) - Number(!!a.tieStop) || b.pitch - a.pitch);
  const out: GlobalNote[] = [];
  const open = new Map<string, GlobalNote>();
  for (const n of sorted) {
    const key = `${n.staff}:${n.voice}:${n.pitch}`;
    let prevKey: string | undefined = key;
    let prev = open.get(key);
    const meets = (p: GlobalNote | undefined) => !!p && cmp(add(p.start, p.dur), n.start) === 0;
    if (n.tieStop && !meets(prev)) {
      prev = undefined;
      prevKey = undefined;
      // 같은 보표의 다른 성부를 먼저, 없으면 다른 보표에서 (보표를 넘는 붙임줄)
      const candidates = [...open].sort(([, a], [, b]) => Number(a.staff !== n.staff) - Number(b.staff !== n.staff));
      for (const [k, p] of candidates) {
        if (p.pitch === n.pitch && meets(p)) {
          prev = p;
          prevKey = k;
          break;
        }
      }
    }
    if (n.tieStop && prev && prevKey) {
      prev.dur = add(prev.dur, n.dur);
      // 스타카토는 붙임줄 마지막 음에 적힌 것을 그 토막에만 건다
      prev.seg = n.dur;
      if (n.cut) prev.cut = n.cut;
      else delete prev.cut;
      // 다른 성부·보표로 이어졌으면 합친 음은 어느 성부에도 속하지 않게 한다 (같은 성부의 다음 같은 높이 음에 잘리지 않게)
      if (prev.voice !== n.voice || prev.staff !== n.staff) prev.voice = `${prev.voice}~${n.staff}:${n.voice}`;
      if (prev.string === undefined && n.string !== undefined) prev.string = n.string;
      open.delete(prevKey);
      if (n.tieStart) open.set(key, prev);
      continue;
    }
    const copy: GlobalNote = { ...n };
    out.push(copy);
    if (n.tieStart) open.set(key, copy);
    else open.delete(key);
  }
  return out;
}

/**
 * 셈여림 바뀜과 cresc./dim. 쐐기 → 자리마다 세기 (한 보표 몫).
 * 쐐기 안에서 시작하는 음은 쐐기 시작의 세기에서 목표 세기까지 자리에 비례해 잇는다. 목표는 쐐기 시작 뒤 처음 나오는 셈여림 기호
 * (쐐기 방향과 맞을 때. 쐐기보다 앞에 나오면 거기서 잇기가 끝난다). 목표가 없거나 방향이 반대면 한 단계(WEDGE_STEP) 올리거나 내린다.
 * 쐐기 끝부터 다음 셈여림까지는 이어 준 세기를 그대로 둔다
 */
function wedgeRamps(
  dyns: readonly { at: Rat; velocity: number }[],
  wedges: readonly { at: Rat; type: "crescendo" | "diminuendo" | "stop"; number: string }[],
): { velocityAt: (start: Rat) => number } {
  // 시각 순 셈여림 (쐐기 끝에 만든 것 포함)
  const events: { at: Rat; velocity: number }[] = [...dyns];
  const plain = (start: Rat) => {
    let v = DEFAULT_VELOCITY;
    for (const d of events) {
      if (cmp(d.at, start) > 0) break;
      v = d.velocity;
    }
    return v;
  };
  const ramps: { from: Rat; to: Rat; v0: number; v1: number }[] = [];
  const open = new Map<string, { at: Rat; up: boolean }>();
  for (const w of wedges) {
    if (w.type !== "stop") {
      open.set(w.number, { at: w.at, up: w.type === "crescendo" });
      continue;
    }
    const start = open.get(w.number);
    open.delete(w.number);
    if (!start || cmp(w.at, start.at) <= 0) continue;
    const v0 = plain(start.at);
    const target = dyns.find((d) => cmp(d.at, start.at) > 0);
    const fits = target && (start.up ? target.velocity > v0 : target.velocity < v0);
    const v1 = fits ? target.velocity : Math.max(1, Math.min(127, v0 + (start.up ? WEDGE_STEP : -WEDGE_STEP)));
    const to = fits && cmp(target.at, w.at) < 0 ? target.at : w.at;
    ramps.push({ from: start.at, to, v0, v1 });
    // 쐐기 끝에 이른 세기를 남긴다 (그 자리에 셈여림 기호가 있으면 그것이 이긴다)
    if (!dyns.some((d) => cmp(d.at, to) === 0)) {
      const i = events.findIndex((d) => cmp(d.at, to) > 0);
      events.splice(i < 0 ? events.length : i, 0, { at: to, velocity: v1 });
    }
  }
  return {
    velocityAt: (start) => {
      const ramp = ramps.find((x) => cmp(x.from, start) <= 0 && cmp(start, x.to) < 0);
      if (!ramp) return plain(start);
      const f = toFloat(sub(start, ramp.from)) / toFloat(sub(ramp.to, ramp.from));
      return Math.round(ramp.v0 + (ramp.v1 - ramp.v0) * f);
    },
  };
}

/** 페달 바뀜(시각 순) → 밟은 구간 [밟음, 뗌). 끝까지 떼지 않으면 곡 끝(end)까지 */
function pedalSpans(events: readonly PedalEvent[], end: Rat): { down: Rat; up: Rat }[] {
  const spans: { down: Rat; up: Rat }[] = [];
  let down: Rat | undefined;
  for (const e of events) {
    if ((e.type === "up" || e.type === "change") && down) {
      if (cmp(e.at, down) > 0) spans.push({ down, up: e.at });
      down = undefined;
    }
    if (e.type === "down" || e.type === "change") down ??= e.at;
  }
  if (down && cmp(end, down) > 0) spans.push({ down, up: end });
  return spans;
}

/**
 * 서스테인 페달을 길이로 굽는다 (MIDI 가져오기와 같은 규칙): 밟은 동안(밟은 자리 뒤, 떼는 자리 앞) 끝나는 음은
 * 뗄 때까지, 또는 같은 높이를 다시 칠 때까지 늘린다. 밟는 바로 그 자리에서 끝나는 음은 늘이지 않는다 (페달 바꿈 앞 화음이 깨끗이 끝나게).
 * 늘인 음은 hand에 손으로 친 길이를 남긴다. 늘인 음 수를 돌려준다
 */
function sustainNotes(notes: GlobalNote[], spans: readonly { down: Rat; up: Rat }[]): number {
  if (spans.length === 0) return 0;
  const byPitch = new Map<number, Rat[]>();
  for (const n of notes) {
    const list = byPitch.get(n.pitch) ?? [];
    list.push(n.start);
    byPitch.set(n.pitch, list);
  }
  for (const list of byPitch.values()) list.sort(cmp);
  let count = 0;
  for (const n of notes) {
    // 편집 도구 "페달 넣기"와 같은 규칙 (core sustainEnd)
    const stop = sustainEnd(n.start, add(n.start, n.dur), byPitch.get(n.pitch)!, spans);
    if (!stop) continue;
    n.hand = n.dur;
    n.dur = sub(stop, n.start);
    count++;
  }
  return count;
}

/** MusicXML 글 → 파트 목록. 읽을 수 없으면 MusicXmlError */
export function readMusicXml(source: string, options: MusicXmlReadOptions = {}): MusicXmlImport {
  const articulations = options.articulations ?? true;
  let root: XmlElement;
  try {
    root = parseXml(source);
  } catch (e) {
    throw new MusicXmlError(e instanceof Error ? e.message : String(e));
  }
  if (root.name !== "score-partwise" && root.name !== "score-timewise") throw new MusicXmlError(`MusicXML 악보가 아닙니다: ${root.name}`);
  const infos = partList(root);
  const counts: Counts = { grace: 0, cue: 0, repeats: 0, silent: 0, microtones: 0 };
  let pedalNotes = 0;
  let articulated = 0;
  let wedgeCount = 0;
  let slurCount = 0;
  const marks: LocalMark[] = [];
  const losses = new LossCollector();
  let reads: PartRead[];
  try {
    reads = measuresByPart(root).map(({ id, measures }) => readPart(id, measures, infos.get(id), counts));
  } catch (e) {
    // 분수가 안전한 정수 범위를 넘는 등
    throw new MusicXmlError(e instanceof Error ? e.message : String(e));
  }

  // 마디 시작: 마디 길이는 파트마다 가장 멀리 간 위치 가운데 가장 긴 것 (못갖춘마디도 그대로). 빈 마디는 그때 박자표 한 마디
  const count = Math.max(0, ...reads.map((r) => r.measures.length));
  const starts: Rat[] = [];
  const timeSig: TimeSigEvent[] = [];
  let sig = { beats: 4, unit: 4 };
  let at: Rat = ZERO;
  for (let m = 0; m < count; m++) {
    starts.push(at);
    // 박자표는 박자표를 적은 첫 파트의 것 (파트마다 같게 적는다). 마디 중간 바뀜도 그 자리에
    const times = reads.map((r) => r.measures[m]?.times ?? []).find((t) => t.length > 0) ?? [];
    for (const time of times) {
      const where = add(at, time.at);
      if (cmp(time.at, ZERO) === 0) sig = time;
      const prev = timeSig.at(-1);
      if (prev && cmp(prev.at, where) === 0) timeSig[timeSig.length - 1] = { at: where, beats: time.beats, unit: time.unit };
      else if (!prev || prev.beats !== time.beats || prev.unit !== time.unit) timeSig.push({ at: where, beats: time.beats, unit: time.unit });
    }
    let len: Rat = ZERO;
    for (const r of reads) {
      const l = r.measures[m]?.length;
      if (l && cmp(l, len) > 0) len = l;
    }
    if (len.n === 0) len = rat(sig.beats, sig.unit);
    const last = times.at(-1);
    if (last) sig = last;
    at = add(at, len);
  }
  if (timeSig.length > 0 && cmp(timeSig[0]!.at, ZERO) > 0) timeSig.unshift({ at: ZERO, beats: 4, unit: 4 });

  const tempoRaw: TempoEvent[] = [];
  for (const r of reads) {
    r.measures.forEach((m, k) => {
      for (const t of m.tempo) tempoRaw.push({ at: add(starts[k]!, t.at), bpm: t.bpm });
    });
  }
  // 같은 자리 템포는 여러 파트에 겹쳐 적히곤 한다: 하나만 남기고, 앞과 같은 빠르기는 뺀다
  const tempo: TempoEvent[] = [];
  for (const t of normalizeTempo(tempoRaw)) if (tempo.at(-1)?.bpm !== t.bpm) tempo.push(t);

  const software = childrenOf(child(child(root, "identification"), "encoding"), "software")
    .map((s) => s.text.trim())
    .join(", ");
  const fromBiNote = /\bBiNote\b/.test(software);
  const parts: MidiPart[] = [];
  let tabStrings = 0;
  for (const r of reads) {
    const info = infos.get(r.id);
    // 셈여림은 적힌 순서가 아니라 시각 순으로: 음 시작 시각까지 나온 마지막 셈여림 (같은 시각이면 나중에 적힌 것)
    const dyns = r.measures.flatMap((m, k) => m.dynamics.map((d, order) => ({ ...d, at: add(starts[k]!, d.at), k, order })));
    dyns.sort((a, b) => cmp(a.at, b.at) || a.k - b.k || a.order - b.order);
    const wedgeList = r.measures.flatMap((m, k) => m.wedges.map((w, order) => ({ ...w, at: add(starts[k]!, w.at), k, order })));
    wedgeList.sort((a, b) => cmp(a.at, b.at) || a.k - b.k || a.order - b.order);
    wedgeCount += wedgeList.filter((w) => w.type !== "stop").length;
    // 보표마다 셈여림을 따로 (쐐기가 만든 셈여림이 보표마다 다르다)
    const velocityAtOf = new Map<number, (start: Rat) => number>();
    const velocityAt = (start: Rat, staff: number) => {
      let f = velocityAtOf.get(staff);
      if (!f) {
        const own = wedgeRamps(dyns.filter((d) => d.staff === undefined || d.staff === staff), wedgeList.filter((w) => w.staff === undefined || w.staff === staff));
        f = own.velocityAt;
        velocityAtOf.set(staff, f);
      }
      return f(start);
    };
    // 이조도 적힌 순서가 아니라 시각 순으로 (마디 중간 이조 바뀜 뒤 backup으로 앞 성부를 적는 파일)
    const trs = r.measures.flatMap((m, k) => m.transposes.map((t, order) => ({ ...t, at: add(starts[k]!, t.at), k, order })));
    trs.sort((a, b) => cmp(a.at, b.at) || a.k - b.k || a.order - b.order);
    const transposeAt = (start: Rat, staff: number) => {
      let semis = 0;
      for (const t of trs) {
        if (cmp(t.at, start) > 0) break;
        if (t.staff === undefined || t.staff === staff) semis = t.semitones;
      }
      return semis;
    };
    const all: GlobalNote[] = [];
    r.measures.forEach((m, k) => {
      for (const n of m.notes) {
        const start = add(starts[k]!, n.at);
        all.push({
          ...n,
          start,
          dur: n.dur,
          pitch: n.drum ? n.pitch : n.pitch + transposeAt(start, n.staff),
          // 악센트는 음에 세기가 따로 적혀 있지 않을 때만 (적힌 재생값에는 이미 들어 있다)
          velocity: n.velocity ?? Math.min(127, velocityAt(start, n.staff) + (articulations && n.accent ? n.accent : 0)),
          explicit: n.velocity !== undefined,
          line: `${n.staff}:${n.voice}`,
          ...(n.grace ? { grace: { id: n.grace.id, notes: n.grace.notes.map((g) => ({ ...g, pitch: g.pitch + transposeAt(start, n.staff) })) } } : {}),
        });
        if (articulations && n.accent && n.velocity === undefined && !n.cut) articulated++;
      }
    });
    const own = r.measures.flatMap((m, k) => m.marks.map((x) => ({ ...x, at: add(starts[k]!, x.at) })));
    for (const m of own) losses.add(m.kind, m.at);
    marks.push(...own);
    // 세기 0(무음)으로 시작한 음은 소리가 나지 않으니 뺀다 (붙임줄로 이은 뒤 음도 함께)
    const joined = joinTies(all);
    let notes = joined.filter((n) => n.velocity > 0);
    counts.silent += joined.length - notes.length;
    // 이음줄: TAB 보표가 오선과 같은 이음줄을 되풀이해 적은 것은 한 번만 센다
    const spans = slurSpans(r.measures.flatMap((m, k) => m.slurs.map((x) => ({ ...x, at: add(starts[k]!, x.at) }))));
    const onTab = (sp: { line: string }) => r.tabStaves.has(Number(sp.line.split(":")[0]));
    const slurAt = linkSlurs(notes, spans.filter((sp) => !onTab(sp)));
    const seenSlurs = new Set(slurAt.map((x) => `${x.n}/${x.d}`));
    slurAt.push(...linkSlurs(notes, spans.filter(onTab)).filter((x) => !seenSlurs.has(`${x.n}/${x.d}`)));
    slurCount += slurAt.length;
    for (const x of slurAt) losses.add("xml-slur", x);
    // 오선 보표와 TAB 보표가 같은 음을 두 번 적은 파트: 오선에 같은 음이 있는 TAB 음은 줄 번호만 옮기고 빼며,
    // 오선에 없는 TAB 음은 첫 오선 보표의 음으로 남긴다 (음을 잃지 않게)
    const firstStaff = notes.find((n) => !r.tabStaves.has(n.staff))?.staff;
    if (r.tabStaves.size > 0 && firstStaff !== undefined) {
      const tabNotes = notes.filter((n) => r.tabStaves.has(n.staff));
      notes = notes.filter((n) => !r.tabStaves.has(n.staff));
      for (const tn of tabNotes) {
        // 같은 음을 두 번 적은 것: 같은 자리·높이·길이이고, 둘 다 세기를 적었다면 세기도 같아야 한다
        const target = notes.find(
          (n) =>
            !r.tabStaves.has(n.staff) &&
            n.pitch === tn.pitch &&
            cmp(n.start, tn.start) === 0 &&
            cmp(n.dur, tn.dur) === 0 &&
            (!n.explicit || !tn.explicit || n.velocity === tn.velocity) &&
            (n.string === undefined || n.string === tn.string),
        );
        if (target) {
          if (tn.string !== undefined) target.string = tn.string;
          if (tn.slurTo && !target.slurTo) target.slurTo = tn.slurTo;
          // 꾸밈음도 두 번 적혀 있다: 오선 것을 쓰고 줄 번호만 옮긴다. TAB에만 있으면 그것을 쓴다
          if (tn.grace) {
            const g = target.grace;
            if (!g) target.grace = tn.grace;
            else {
              const same = g.notes.length === tn.grace.notes.length && g.notes.every((x, i) => x.pitch === tn.grace!.notes[i]!.pitch);
              if (same) target.grace = { id: g.id, notes: g.notes.map((x, i) => ({ ...x, ...tn.grace!.notes[i]! })) };
              for (const m of marks) if (m.graces?.includes(tn.grace.id)) m.graces = m.graces.map((x) => (x === tn.grace!.id ? g.id : x));
            }
          }
          // 스타카토가 TAB 쪽에만 적혀 있어도 합친 음에 건다
          if (tn.cut && !target.cut) {
            target.cut = tn.cut;
            if (tn.seg) target.seg = tn.seg;
          }
        } else notes.push({ ...tn, staff: firstStaff, voice: `tab${tn.staff}:${tn.voice}` });
      }
    }
    // 스타카토류 (오선·TAB 중복음을 원래 기보 길이로 합친 뒤에, Codex 지적): 마지막 토막을 비율만큼 줄이고 남은 자리는 쉼표로 (가장 짧은 길이보다 짧게 하지 않는다)
    if (articulations) {
      for (const n of notes) {
        if (!n.cut) continue;
        const seg = n.seg ?? n.dur;
        let kept = mul(seg, n.cut);
        if (options.shortest && cmp(kept, options.shortest) < 0) kept = cmp(seg, options.shortest) < 0 ? seg : options.shortest;
        if (cmp(kept, seg) < 0) {
          n.dur = sub(n.dur, sub(seg, kept));
          articulated++;
        }
      }
    }
    tabStrings += notes.filter((n) => n.string !== undefined).length;
    // 서스테인 페달: 파트 전체(큰보표 두 보표)에 건다. 손으로 친 길이는 hand로 남겨 가져오기 창의 페달 설정이 쓴다.
    // BiNote가 쓴 파일의 페달 표시는 이미 구운 길이를 알리는 표시라 다시 굽지 않는다 (페달 넣기 G-2, 왕복이 같은 곡)
    const pedalEvents = fromBiNote ? [] : r.measures.flatMap((m, k) => m.pedals.map((p, order) => ({ ...p, at: add(starts[k]!, p.at), k, order })));
    if (pedalEvents.length > 0 && !(info?.channel === 9 || notes.some((n) => n.drum))) {
      pedalEvents.sort((a, b) => cmp(a.at, b.at) || a.k - b.k || a.order - b.order);
      pedalNotes += sustainNotes(notes, pedalSpans(pedalEvents, at));
    }
    const staves = [...new Set(notes.map((n) => n.staff))].sort((a, b) => a - b);
    const name = info?.name ?? r.id;
    let program = info?.program;
    if (program === undefined) {
      const hint = `${name} ${info?.soundHint ?? ""}`;
      program = NAME_PROGRAMS.find(([re]) => re.test(hint))?.[1] ?? 0;
    }
    for (const staff of staves) {
      const own = notes.filter((n) => n.staff === staff);
      const drum = info?.channel === 9 || own.some((n) => n.drum);
      const raw: RawNote[] = own
        .map((n) => ({
          start: n.start,
          dur: n.dur,
          seconds: positionToSeconds(tempo, n.start),
          pitch: n.pitch,
          velocity: n.velocity,
          voice: n.voice,
          ...(n.string !== undefined && !drum ? { string: n.string } : {}),
          ...(n.name !== undefined && !drum ? { name: n.name } : {}),
          ...(n.hand !== undefined ? { hand: n.hand } : {}),
          ...(n.slurTo && !drum ? { slurTo: n.slurTo } : {}),
          ...(n.grace && !drum ? { grace: n.grace } : {}),
        }))
        .sort((a, b) => a.seconds - b.seconds || b.pitch - a.pitch);
      const pitches = raw.map((n) => n.pitch);
      parts.push({
        id: staves.length > 1 ? `${r.id}s${staff}` : r.id,
        // 기본 배정은 MusicXML 파트(큰보표 두 손)끼리만 한 연주자로 묶는다
        group: r.id,
        track: parts.length,
        channel: info?.channel ?? 0,
        name: staves.length > 1 ? `${name} ${staff}` : name,
        program,
        drum,
        notes: raw,
        low: pitches.reduce((a, b) => Math.min(a, b), Infinity),
        high: pitches.reduce((a, b) => Math.max(a, b), -Infinity),
        polyphony: polyphony(raw),
        suggestion: drum
          ? { canonical: "bass-drum", matched: true, alternatives: ["cymbal"] }
          : ownCanonical(fromBiNote, info) ?? suggestInstrumentByName(`${name} ${info?.soundHint ?? ""}`) ?? suggestInstrument(program),
      });
    }
  }

  const lossItems = losses.items();
  // 조표: 이조하지 않는 파트(실음으로 적은 파트)에서 먼저 찾는다. 같은 자리는 나중 것, 앞과 같은 조는 뺀다
  const keyPart = reads.find((r) => r.measures.some((m) => m.keys.length > 0) && r.measures.every((m) => m.transposes.length === 0)) ?? reads.find((r) => r.measures.some((m) => m.keys.length > 0));
  const keys: KeyEvent[] = [];
  // 이조 파트밖에 없으면 기보 조표를 그 자리 이조만큼 실음 조표로 바꾼다 (음 높이와 같은 기준, Codex 지적).
  // 반음 s는 5도권 7s칸, 12칸이 한 바퀴라 -6..6(같으면 원래 쪽 부호)으로 맞춘다
  const keyTrs = (keyPart?.measures ?? []).flatMap((m, k) => m.transposes.filter((x) => x.staff === undefined || x.staff === 1).map((x, order) => ({ at: add(starts[k]!, x.at), semis: x.semitones, k, order })));
  keyTrs.sort((a, b) => cmp(a.at, b.at) || a.k - b.k || a.order - b.order);
  const concertFifths = (fifths: number, where: Rat) => {
    let semis = 0;
    for (const x of keyTrs) {
      if (cmp(x.at, where) > 0) break;
      semis = x.semis;
    }
    if (semis === 0) return fifths;
    let f = (((fifths + 7 * semis) % 12) + 12) % 12;
    if (f > 6) f -= 12;
    return f;
  };
  keyPart?.measures.forEach((m, k) => {
    for (const key of m.keys) {
      const where = add(starts[k]!, key.at);
      const fifths = concertFifths(key.fifths, where);
      const prev = keys.at(-1);
      if (prev && cmp(prev.at, where) === 0) keys[keys.length - 1] = { at: where, fifths };
      else if (!prev || prev.fifths !== fifths) keys.push({ at: where, fifths });
    }
  });
  // 다장조 하나뿐이면 조표가 없는 것과 같다
  const hasKeys = keys.length > 0 && !(keys.length === 1 && keys[0]!.fifths === 0);
  const title = textAt(root, "work", "work-title") || textAt(root, "movement-title") || "";
  const composer =
    childrenOf(child(root, "identification"), "creator")
      .find((c) => c.attrs["type"] === "composer")
      ?.text.trim() ?? "";
  return {
    analysis: { ppq: 480, parts, tempo, timeSig, ...(hasKeys ? { keys } : {}), ...(lossItems.length > 0 ? { losses: lossItems } : {}) },
    report: {
      title,
      software,
      fromBiNote,
      grace: counts.grace,
      cue: counts.cue,
      repeats: counts.repeats,
      tabStrings,
      silent: counts.silent,
      microtones: counts.microtones,
      composer,
      pedalNotes,
      articulated,
      wedges: wedgeCount,
      slurs: slurCount,
      marks: marks.sort((a, b) => cmp(a.at, b.at)),
    },
  };
}

/** 글이 MusicXML 악보처럼 보이는지 (.xml 확장자를 3MLE 글과 가를 때). 앞의 주석이 길어도 글 전체에서 찾는다 */
export function looksLikeMusicXml(text: string): boolean {
  return /<score-(partwise|timewise)[\s>]/.test(text);
}

/**
 * MusicXML 파일 바이트 → 글. BOM(UTF-8·UTF-16)과 XML 선언의 encoding을 따른다. 모르는 인코딩이면 UTF-8
 */
export function decodeXml(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder("utf-8").decode(bytes.subarray(3));
  // BOM 없는 UTF-16: 첫 글자 '<' 옆이 0
  if (bytes[0] === 0x3c && bytes[1] === 0) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0 && bytes[1] === 0x3c) return new TextDecoder("utf-16be").decode(bytes);
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
  const label = /^<\?xml[^>]*encoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(head)?.[1];
  if (label) {
    try {
      return new TextDecoder(label).decode(bytes);
    } catch {
      // 브라우저가 모르는 인코딩 이름
    }
  }
  return new TextDecoder("utf-8").decode(bytes);
}
