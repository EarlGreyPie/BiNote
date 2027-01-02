import { barBreaks, barRehearsals, soundedSong, songProfile, soundingShift, add, clampFifths, cmp, drumSeat, madeSymbols, meterGrid, mul, pedalMarks, rat, sub, trackInstrument, trillAccidental, accidentalMarker, clefOf, plainAccidental, staffOctaveOf, spellingName, spellOf, GRAND_SPLIT, staffGraceNames, staffGrandSides, staffKindOf, staffNoteNames, pickedNoteNames, pitchNameOf, staffOttava, staffSpell, ZERO, type NoteName, type TrackClef, type StaffAccidental, type StaffSpelling, type DrumHead, type DrumSeat, type InstrumentRef, type NoteSymbols, type OttavaSpan, type PedalSpan, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { heardHits, soundNotes, type SmfExportOptions } from "./export.js";
import { gmDrumKey, gmProgramOf } from "./gm.js";
import { escapeXml } from "./xml.js";

/**
 * 곡을 MusicXML(score-partwise 4.0, 압축 안 한 .musicxml)로 내보낸다 (실험실). 악보 프로그램에서 보고 인쇄하려는 것이다.
 * - 연주자(같은 악보 안에서도 악기가 다르면 따로)마다 파트 하나, 트랙마다 성부(voice) 하나
 * - 위치·길이는 정확하다: divisions를 곡의 모든 분모가 나누어떨어지는 값으로 잡고, 2의 거듭제곱이 아닌 길이는 잇단음표(time-modification)로 쓴다
 * - 마디선을 넘는 음은 붙임줄로 나눈다. 같은 높이 &는 붙임줄, 다른 높이 &는 따로 친 음에 이음줄(slur)을 건다 (오선보 보기와 같게, 1.1.5).
 *   슬라이드·벤딩 창으로 만든 &만 slide 기호로 적는다
 * - v는 음마다 dynamics 속성(세기 = v×127/최대, MIDI 내보내기와 같음)으로, 성부 1에는 셈여림 기호(pp~ff)도 바뀔 때마다 적는다
 * - v0 음은 소리가 나지 않으니 쉼표로 쓴다. 템포는 첫 파트에 metronome + sound tempo
 * - 타브 줄(Note.tabString)은 technical/string으로 적는다. 프렛·튜닝은 쓰지 않는다
 * - 페달 넣기(만든 기록 pedal)로 밟은 구간은 그 트랙이 든 파트에 pedal start/stop 표시로 적는다 (1.1.0-beta.9).
 *   음 길이는 이미 구운 그대로라 sound damper-pedal은 쓰지 않는다. BiNote가 다시 읽을 때는 페달을 다시 굽지 않는다
 * - symbols를 켜면 만든 기록(짧게 끊기·꾸밈음·트릴·트레몰로·아르페지오)을 오선보에 그리는 것과 같은 기호로 묶어 적는다 (1.1.5).
 *   묶은 음은 원래 길이로 적히므로 BiNote가 다시 읽으면 가져오기 창의 선택을 따라 음이 달라질 수 있다
 */
export interface MusicXmlExportOptions extends SmfExportOptions {
  /** v 최댓값 (프로필) */
  readonly volumeMax?: number;
  /** encoding-date (YYYY-MM-DD). 없으면 쓰지 않는다 */
  readonly date?: string;
  /** encoding/software. 기본 "BiNote" */
  readonly software?: string;
  /** 만든 음을 악보 기호로 묶어 적는다 (madeSymbols). 기본은 실제 음 그대로 */
  readonly symbols?: boolean;
  /** 큰북·심벌즈를 드럼 악보의 자리와 머리로 적는다 (드럼보로 모아 보기). 파트는 합치지 않는다. 기본은 모두 가운데 한 자리 */
  readonly drumStaff?: boolean;
  /** 음 이름을 조표와 다음 음에 맞춰 적는다 (오선보의 "임시표를 조에 맞게"와 같은 이름, staffNoteNames). 기본은 조표만 보고 적는다 */
  readonly keyNames?: boolean;
  /** 음에 적어 둔 것(직접 고른 음 이름, 8va·8vb)과 인쇄 줄바꿈(new-system, new-page), 마커 이름(rehearsal)을 적는다. 소리 나는 높이는 그대로 적고 8va·8vb는 octave-shift로 */
  readonly noteMarks?: boolean;
  /** 악기마다 관례대로 쓰는 음자리표와 트랙에서 고른 음자리표를 따른다 (오선보와 같게). 기본은 기타만 정하고 나머지는 음역으로 */
  readonly clefs?: boolean;
}

const TYPE_NAMES: readonly [number, string][] = [
  [1, "whole"],
  [2, "half"],
  [4, "quarter"],
  [8, "eighth"],
  [16, "16th"],
  [32, "32nd"],
  [64, "64th"],
  [128, "128th"],
  [256, "256th"],
  [512, "512th"],
  [1024, "1024th"],
];
const MARKS: readonly [number, string][] = [
  [16, "ppp"],
  [33, "pp"],
  [49, "p"],
  [64, "mp"],
  [80, "mf"],
  [96, "f"],
  [112, "ff"],
  [126, "fff"],
];

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/** 한 조각의 모양: 실제 길이와 그려 보일 음표(모양·점·잇단) */
interface Shape {
  readonly dur: Rat;
  readonly type: string;
  readonly dots: number;
  readonly tuplet?: { readonly actual: number; readonly normal: number };
}

/**
 * 길이를 그릴 수 있는 음표 조각으로 나눈다 (붙임줄로 이을 조각). 분모의 홀수 부분 m이 1보다 크면
 * m:normal 잇단(normal = m보다 작은 가장 큰 2의 거듭제곱)으로 보고, 보이는 길이(실제 × m/normal)를 점음표까지 써서 나눈다
 */
export function shapesOf(d: Rat): Shape[] {
  let odd = d.d;
  while (odd % 2 === 0) odd /= 2;
  const normal = odd > 1 ? 2 ** Math.floor(Math.log2(odd - 1)) : 1;
  const tuplet = odd > 1 ? { actual: odd, normal } : undefined;
  const toActual = (shown: Rat) => (tuplet ? mul(shown, rat(normal, odd)) : shown);
  let rest = tuplet ? mul(d, rat(odd, normal)) : d;
  const out: Shape[] = [];
  while (rest.n > 0) {
    // 온음표보다 길면 온음표씩
    let value = rat(1);
    let index = 0;
    while (cmp(value, rest) > 0 && index < TYPE_NAMES.length - 1) {
      index++;
      value = rat(1, TYPE_NAMES[index]![0]);
    }
    if (cmp(value, rest) > 0) {
      // 가장 작은 모양보다도 짧음: 길이는 그대로 두고 가장 작은 모양으로 보인다
      out.push({ dur: toActual(rest), type: TYPE_NAMES[index]![1], dots: 0, ...(tuplet ? { tuplet } : {}) });
      break;
    }
    let shown = value;
    let dots = 0;
    for (let k = 1; k <= 2 && index + k < TYPE_NAMES.length; k++) {
      const more = add(shown, rat(1, TYPE_NAMES[index + k]![0]));
      if (cmp(more, rest) > 0) break;
      shown = more;
      dots = k;
    }
    out.push({ dur: toActual(shown), type: TYPE_NAMES[index]![1], dots, ...(tuplet ? { tuplet } : {}) });
    rest = sub(rest, shown);
  }
  return out;
}

interface Measure {
  readonly start: Rat;
  readonly end: Rat;
  readonly beats: number;
  readonly unit: number;
}

/** 곡 끝까지의 마디. 박자가 마디 중간에 바뀌면 그 앞 마디는 짧게 끝난다 */
function measuresOf(song: Song, end: Rat): Measure[] {
  const sigs = [...song.timeSig].sort((a, b) => cmp(a.at, b.at));
  const segments = sigs.length === 0 || cmp(sigs[0]!.at, ZERO) > 0 ? [{ at: ZERO, beats: 4, unit: 4 }, ...sigs] : sigs;
  const out: Measure[] = [];
  let pos: Rat = ZERO;
  let seg = 0;
  while (out.length === 0 || cmp(pos, end) < 0) {
    while (seg + 1 < segments.length && cmp(segments[seg + 1]!.at, pos) <= 0) seg++;
    const sig = segments[seg]!;
    let stop = add(pos, meterGrid(sig).measure);
    const next = segments[seg + 1]?.at;
    if (next && cmp(stop, next) > 0) stop = next;
    out.push({ start: pos, end: stop, beats: sig.beats, unit: sig.unit });
    pos = stop;
  }
  return out;
}

interface Unit {
  readonly name: string;
  readonly instrument: InstrumentRef;
  readonly canonical: string;
  /** 타악기: 음 → GM 드럼 건반 (gmDrumKey) */
  readonly drumKey?: (pitch: number) => number;
  readonly program: number;
  /** 트랙마다 소리 나는 음 (같은 높이 & 합침, v0 뺌) */
  readonly voices: readonly Note[][];
  /** 성부마다 트랙 id (페달 기록이 어느 파트인지) */
  readonly trackIds: readonly string[];
}

/** 한 마디 한 성부 안의 조각 */
interface Piece {
  readonly start: Rat;
  readonly end: Rat;
  readonly note?: Note;
  readonly tieIn: boolean;
  readonly tieOut: boolean;
  readonly slideIn: boolean;
  readonly slideOut: boolean;
  /** 여기서 이음줄이 시작하거나 끝난다 */
  readonly slurIn: boolean;
  readonly slurOut: boolean;
}
const NO_MARKS = { tieIn: false, tieOut: false, slideIn: false, slideOut: false, slurIn: false, slurOut: false };

const pitchXml = (sp: StaffSpelling): string => `<pitch><step>${sp.letter.toUpperCase()}</step>${sp.alter ? `<alter>${sp.alter}</alter>` : ""}<octave>${sp.octave}</octave></pitch>`;
const CLEF_XML: Readonly<Record<TrackClef, string>> = { treble: "<sign>G</sign><line>2</line>", bass: "<sign>F</sign><line>4</line>", alto: "<sign>C</sign><line>3</line>", tenor: "<sign>C</sign><line>4</line>" };
const ACCIDENTAL_XML: Readonly<Record<StaffAccidental, string>> = { "#": "sharp", b: "flat", n: "natural", "##": "double-sharp", bb: "flat-flat" };
const accidentalXml = (acc: StaffAccidental | undefined) => (acc ? `<accidental>${ACCIDENTAL_XML[acc]}</accidental>` : "");
/**
 * 타악기 파트가 쓰는 건반마다 score-instrument 하나 (큰북·심벌즈는 하나, PC 드럼은 친 부위마다). 낮은 건반부터.
 * 기호로 묶은 꾸밈음(graces)도 세야 꾸밈음에만 나오는 건반이 다른 소리로 적히지 않는다. 파트에 음이 없어도 하나는 있어야 한다
 */
function drumKeysOf(u: Unit, symbolsOf: ReadonlyMap<string, NoteSymbols>): number[] {
  const keys = new Set(u.voices.flat().flatMap((n) => [n, ...(symbolsOf.get(n.id)?.graces ?? [])]).map((n) => u.drumKey!(n.pitch)));
  return keys.size > 0 ? [...keys].sort((a, b) => a - b) : [u.drumKey!(0)];
}

/** 타악기 음표: 줄은 하나로 두고, 어느 소리인지는 <instrument>가 가리킨다 */

/** 꾸밈음을 본음에 잇는 이음줄 번호 (음 사이 이음줄 1~6과 겹치지 않게) */
const graceSlur = (voice: number) => (voice % 6) + 7;

const DRUM_HEAD_XML: Readonly<Record<DrumHead, string>> = {
  normal: "",
  x: "<notehead>x</notehead>",
  slash: "<notehead>slashed</notehead>",
  diamond: "<notehead>diamond</notehead>",
  ghost: '<notehead parentheses="yes">normal</notehead>',
};
/** 높이 없는 타악기 음의 자리 */
const unpitchedXml = (seat: DrumSeat | undefined) => `<unpitched><display-step>${seat?.step.toUpperCase() ?? "E"}</display-step><display-octave>${seat?.octave ?? 4}</display-octave></unpitched>`;
const seatStem = (seat: DrumSeat | undefined) => (seat ? `<stem>${seat.voice === 0 ? "up" : "down"}</stem>` : "");
const seatHead = (seat: DrumSeat | undefined) => (seat ? DRUM_HEAD_XML[seat.head] : "");

/** 꾸밈음 하나 (박을 차지하지 않는 작은 음표). 하나뿐이면 빗금 친 8분음표 */
function graceNote(sp: StaffSpelling, fifths: number, index: number, symbols: NoteSymbols, voice: number, drumPart: string | undefined, seat: DrumSeat | undefined, staff: string): string {
  const count = symbols.graces!.length;
  const tone = drumPart === undefined ? pitchXml(sp) : unpitchedXml(seat);
  const slur = symbols.graceTied && index === 0 ? `<notations><slur number="${graceSlur(voice)}" type="start"/></notations>` : "";
  return `<note><grace${count === 1 ? ' slash="yes"' : ""}/>${tone}${drumPart === undefined ? "" : `<instrument id="${drumPart}"/>`}<voice>${voice + 1}</voice><type>${count === 1 ? "eighth" : count === 2 ? "16th" : "32nd"}</type>${drumPart === undefined ? accidentalXml(plainAccidental(sp, fifths)) : ""}${seatHead(seat)}${staff}${slur}</note>`;
}

/** 본음에 붙는 기호 (붙임줄로 나뉜 음은 첫 조각에. 스타카토 점은 부르는 쪽에서 마지막 조각에). fifths가 없으면 음높이 없는 타악기 */
function symbolNotations(symbols: NoteSymbols, shape: Shape, pitch: number, fifths: number | undefined, voice: number, name?: NoteName): string[] {
  const out: string[] = [];
  if (symbols.graceTied) out.push(`<slur number="${graceSlur(voice)}" type="stop"/>`);
  if (symbols.trill) {
    const acc = fifths === undefined ? undefined : trillAccidental(pitch, symbols.trill, fifths, name);
    out.push(`<ornaments><trill-mark/>${acc ? `<accidental-mark>${ACCIDENTAL_XML[acc]}</accidental-mark>` : ""}</ornaments>`);
  }
  if (symbols.tremolo) {
    // 음표 꼬리가 나타내는 만큼은 뺀다 (8분음표 = 꼬리 하나)
    const flags = Math.max(0, TYPE_NAMES.findIndex(([, name]) => name === shape.type) - 2);
    out.push(`<ornaments><tremolo type="single">${Math.max(1, symbols.tremolo - flags)}</tremolo></ornaments>`);
  }
  if (symbols.arpeggio) out.push(symbols.arpeggio === "down" ? '<arpeggiate direction="down"/>' : "<arpeggiate/>");
  return out;
}

/** 파트 하나를 적을 단들. 보통 하나이고, 단마다 음자리표와 8va·8vb 꺾쇠가 있다 */
interface PartStaves {
  readonly staves: readonly { readonly clef: string; readonly ottavas: readonly OttavaSpan[] }[];
  /** 성부(트랙) v의 음이 적히는 단 (0부터) */
  readonly staffOf: (v: number, n: Note) => number;
}

/**
 * 파트의 단. 보통은 모든 트랙을 한 단에 적는다. octave-shift는 단 전체에 걸리므로, 한 단에서는 다른 트랙의 음과 겹쳐 적지 못하는 8va·8vb가 있고
 * 오선보처럼 단을 나누면(큰보표는 위·아래, 나머지는 트랙마다) 적을 수 있을 때만 나눈다
 */
function partStaves(voices: readonly (readonly Note[])[], grand: boolean, shift: number, noteMarks: boolean, clefXml: (v: number | undefined, notes: readonly Note[]) => string): PartStaves {
  const all = voices.flat();
  const one = noteMarks ? staffOttava(all) : undefined;
  const single: PartStaves = { staves: [{ clef: clefXml(undefined, all), ottavas: one?.spans ?? [] }], staffOf: () => 0 };
  if (!one || one.missed === 0) return single;
  const raised = shift === 0 ? voices : voices.map((v) => v.map((n) => ({ ...n, pitch: n.pitch + shift })));
  const sides = grand ? staffGrandSides(raised) : undefined;
  const staffOf = (v: number, n: Note) => (!grand ? v : sides ? (sides.lower.includes(v) ? 1 : 0) : n.pitch + shift >= GRAND_SPLIT ? 0 : 1);
  const lists = Array.from({ length: grand ? 2 : voices.length }, (_, k) => voices.flatMap((notes, v) => notes.filter((n) => staffOf(v, n) === k)));
  const ottavas = lists.map((notes) => staffOttava(notes));
  if (ottavas.reduce((n, o) => n + o.shift.size, 0) <= one.shift.size) return single;
  return { staves: lists.map((notes, k) => ({ clef: grand ? CLEF_XML[k === 0 ? "treble" : "bass"] : clefXml(k, notes), ottavas: ottavas[k]!.spans })), staffOf };
}

export function songToMusicXml(source: Song, options: MusicXmlExportOptions = {}): string {
  const folded = options.symbols ? madeSymbols(source) : undefined;
  // 소리 나는 대로 내보낸다 (PC: 높이가 다른 음의 &는 새로 치는 음이라 이음줄도 없다)
  const song = soundedSong(folded?.song ?? source);
  const volumeMax = options.volumeMax ?? 15;
  const velocityOf = (vol: number) => Math.max(1, Math.min(127, Math.round((vol * 127) / volumeMax)));
  const units: Unit[] = song.players.flatMap((player) => {
    const byInstrument = new Map<string, { instrument: InstrumentRef; tracks: Track[] }>();
    for (const track of song.tracks.filter((t) => t.playerId === player.id)) {
      const instrument = trackInstrument(song, track);
      const key = `${instrument.canonical}#${instrument.program ?? ""}@${instrument.packId ?? ""}`;
      const unit = byInstrument.get(key) ?? { instrument, tracks: [] };
      unit.tracks.push(track);
      byInstrument.set(key, unit);
    }
    const several = byInstrument.size > 1;
    return [...byInstrument.values()].map(({ instrument, tracks }) => {
      const canonical = options.canonicalOf?.(instrument.canonical, instrument.program, instrument.packId) ?? instrument.canonical;
      const drumKey = gmDrumKey(canonical, songProfile(song));
      return {
        name: several ? `${player.name} (${canonical})` : player.name,
        instrument,
        canonical,
        ...(drumKey !== undefined ? { drumKey } : {}),
        program: gmProgramOf(canonical),
        voices: tracks.map((t) => (drumKey ? heardHits(song, canonical, soundNotes(t.notes)) : soundNotes(t.notes))),
        trackIds: tracks.map((t) => t.id),
      };
    });
  });

  // 보이는 음에 붙일 기호. 타악기에서 소리 나지 않는 꾸밈음은 실제 음처럼 적지 않는다
  const symbolsOf = new Map(folded?.marks);
  for (const u of units) {
    if (u.drumKey === undefined) continue;
    for (const n of u.voices.flat()) {
      const { graces, ...rest } = symbolsOf.get(n.id) ?? {};
      if (!graces) continue;
      const heard = heardHits(song, u.canonical, graces);
      symbolsOf.set(n.id, heard.length > 0 ? { ...rest, graces: heard } : rest);
    }
  }

  const tempo = [...song.tempo].sort((a, b) => cmp(a.at, b.at));
  let end: Rat = ZERO;
  for (const u of units) for (const v of u.voices) for (const n of v) if (cmp(add(n.start, n.dur), end) > 0) end = add(n.start, n.dur);
  for (const t of tempo) if (cmp(t.at, end) >= 0) end = add(t.at, rat(1, 4));
  // 파트마다 밟은 구간 (그 파트 트랙에 음이 있는 페달 기록). 같은 구간은 하나로, 시작 순
  const marks = pedalMarks(source);
  const pedalsOf = units.map((u): PedalSpan[] => {
    if (u.drumKey !== undefined) return [];
    const ids = new Set(u.trackIds);
    const list = marks.filter((m) => m.trackIds.some((id) => ids.has(id))).flatMap((m) => m.spans);
    const seen = new Set<string>();
    return list
      .filter((sp) => {
        const key = `${sp.down.n}/${sp.down.d}-${sp.up.n}/${sp.up.d}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => cmp(a.down, b.down) || cmp(a.up, b.up));
  });
  for (const list of pedalsOf) for (const sp of list) if (cmp(sp.up, end) > 0) end = sp.up;
  const measures = measuresOf(song, end);

  /** 슬라이드·벤딩 창으로 만든 기록 */
  const glides = new Set((song.made ?? []).filter((r) => r.tool === "slide" || r.tool === "bend").map((r) => r.id));
  /** 다른 높이로 이은 두 음 사이: 같은 슬라이드·벤딩 기록의 음끼리면 slide, 아니면 slur */
  const linkOf = (a: Note | undefined, b: Note | undefined): "slide" | "slur" | undefined => {
    if (!a || !b || a.tie !== "next" || cmp(add(a.start, a.dur), b.start) !== 0 || a.pitch === b.pitch) return undefined;
    const made = a.made ?? b.made;
    return made !== undefined && glides.has(made) && (a.made === undefined || b.made === undefined || a.made === b.made) ? "slide" : "slur";
  };

  // 마디·성부마다 조각
  const pieces = units.map((u) =>
    measures.map((m) =>
      u.voices.map((voice) => {
        const out: Piece[] = [];
        let at = m.start;
        voice.forEach((n, i) => {
          const nEnd = add(n.start, n.dur);
          if (cmp(nEnd, m.start) <= 0 || cmp(n.start, m.end) >= 0) return;
          const from = cmp(n.start, m.start) < 0 ? m.start : n.start;
          const to = cmp(nEnd, m.end) > 0 ? m.end : nEnd;
          if (cmp(from, at) > 0) out.push({ start: at, end: from, ...NO_MARKS });
          const before = linkOf(voice[i - 1], n);
          const after = linkOf(n, voice[i + 1]);
          const head = cmp(from, n.start) === 0;
          const tail = cmp(to, nEnd) === 0;
          out.push({
            start: from,
            end: to,
            note: n,
            tieIn: cmp(from, n.start) > 0,
            tieOut: cmp(to, nEnd) < 0,
            slideIn: head && before === "slide",
            slideOut: tail && after === "slide",
            slurIn: tail && before === "slur" && after !== "slur",
            slurOut: head && after === "slur" && before !== "slur",
          });
          at = to;
        });
        if (out.length > 0 && cmp(at, m.end) < 0) out.push({ start: at, end: m.end, ...NO_MARKS });
        return out;
      }),
    ),
  );

  // divisions: 모든 자리·조각 길이가 4분음표 단위 정수가 되게
  let divisions = 1;
  const need = (x: Rat) => {
    const q = rat(x.n * 4, x.d);
    divisions = lcm(divisions, q.d);
  };
  for (const m of measures) need(m.start);
  for (const t of tempo) need(t.at);
  for (const list of pedalsOf) for (const sp of list) (need(sp.down), need(sp.up));
  for (const byMeasure of pieces) for (const byVoice of byMeasure) for (const list of byVoice) for (const p of list) for (const s of shapesOf(sub(p.end, p.start))) need(s.dur);
  const divs = (x: Rat) => {
    const q = mul(x, rat(divisions * 4));
    return q.n / q.d;
  };

  const lines: string[] = [];
  const w = (s: string) => lines.push(s);
  w('<?xml version="1.0" encoding="UTF-8" standalone="no"?>');
  w('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
  w('<score-partwise version="4.0">');
  if (song.meta.title) w(`  <work><work-title>${escapeXml(song.meta.title)}</work-title></work>`);
  w("  <identification>");
  if (song.meta.author) w(`    <creator type="composer">${escapeXml(song.meta.author)}</creator>`);
  w("    <encoding>");
  w(`      <software>${escapeXml(options.software ?? "BiNote")}</software>`);
  if (options.date) w(`      <encoding-date>${escapeXml(options.date)}</encoding-date>`);
  w("    </encoding>");
  w("  </identification>");
  w("  <part-list>");
  let melodicChannel = 0;
  units.forEach((u, k) => {
    const id = `P${k + 1}`;
    let channel = 10;
    if (u.drumKey === undefined) {
      channel = (melodicChannel % 15) + 1;
      if (channel >= 10) channel++;
      melodicChannel++;
    }
    w(`    <score-part id="${id}">`);
    w(`      <part-name>${escapeXml(u.name)}</part-name>`);
    const sounds = u.drumKey === undefined ? [`<midi-program>${u.program + 1}</midi-program>`] : drumKeysOf(u, symbolsOf).map((key) => `<midi-unpitched>${key + 1}</midi-unpitched>`);
    sounds.forEach((_s, i) => w(`      <score-instrument id="${id}-I${i + 1}"><instrument-name>${escapeXml(u.canonical)}</instrument-name></score-instrument>`));
    sounds.forEach((sound, i) => w(`      <midi-instrument id="${id}-I${i + 1}"><midi-channel>${channel}</midi-channel>${sound}</midi-instrument>`));
    w("    </score-part>");
  });
  w("  </part-list>");

  const markOf = (vol: number) => {
    const v = velocityOf(vol);
    let best = MARKS[0]!;
    for (const m of MARKS) if (Math.abs(m[0] - v) < Math.abs(best[0] - v)) best = m;
    return best[1];
  };

  /** 그 자리에서 쓰는 곡 조표 (없으면 다장조) */
  const keys = [...(song.keys ?? [])].sort((a, b) => cmp(a.at, b.at));
  const keyAt = (at: Rat) => {
    let f = 0;
    for (const k of keys) if (cmp(k.at, at) <= 0) f = clampFifths(k.fifths);
    return f;
  };

  const breaks = options.noteMarks ? barBreaks(song.markers, measures) : new Map<number, never>();
  const rehearsals = options.noteMarks ? barRehearsals(song.markers, measures) : new Map<number, string>();

  /** 음 id → 적을 이름. 오선보와 같은 음 목록(기호로 묶은 곡)에서 정한다 */
  const names = new Map<string, NoteName>();
  if (!options.keyNames && options.noteMarks) for (const track of (folded?.song ?? source).tracks) for (const [noteId, name] of pickedNoteNames(track.notes)) names.set(noteId, name);
  if (options.keyNames) {
    const bars = measures.map((m) => ({ start: m.start, fifths: keyAt(m.start) }));
    for (const track of (folded?.song ?? source).tracks) for (const [noteId, name] of staffNoteNames(track.notes, bars, options.noteMarks === true)) names.set(noteId, name);
  }
  const spelled = (n: { readonly id: string; readonly pitch: number }, fifths: number) => {
    const name = names.get(n.id);
    return spellOf({ pitch: n.pitch, ...(name === undefined ? {} : { name }) }, fifths);
  };

  units.forEach((u, k) => {
    const id = `P${k + 1}`;
    w(`  <part id="${id}">`);
    // 음자리표는 오선보와 같은 규칙으로. 파트에 트랙이 여럿이면 앞 트랙에서 고른 것을 쓴다. 음 높이는 소리 그대로 적고 아래 8은 clef-octave-change로.
    // 한 옥타브 올려 적는 8vb(기타, shift 12)만 적는다. 적은 음과 다르게 나는 모바일 악기(실로폰·오르골·샬루모)는 MIDI 내보내기처럼 MML 높이 그대로 쓴다
    const pickedClefs = u.trackIds.map((t) => song.tracks.find((x) => x.id === t)?.staffClef);
    const writingOf = (clef: TrackClef | undefined) => staffOctaveOf(u.canonical, songProfile(song).soundingOctave, { ...(options.clefs ? { clefs: true } : {}), clef });
    const clefXml = (v: number | undefined, notes: readonly Note[]) => {
      if (u.drumKey !== undefined) return "<sign>percussion</sign>";
      const writing = writingOf(v === undefined ? pickedClefs.find((c) => c !== undefined) : pickedClefs[v]);
      return CLEF_XML[writing.clef ?? clefOf(notes)] + (writing.mark === "8vb" && writing.shift > 0 ? "<clef-octave-change>-1</clef-octave-change>" : "");
    };
    const grand = staffKindOf(u.canonical) === "grand";
    const { staves, staffOf } = partStaves(u.voices, grand, grand ? writingOf(undefined).shift : 0, options.noteMarks === true && u.drumKey === undefined, clefXml);
    const several = staves.length > 1;
    const staffXml = (staff: number) => (several ? `<staff>${staff + 1}</staff>` : "");
    const drumKeys = u.drumKey ? drumKeysOf(u, symbolsOf) : [];
    /** 이 음이 쓰는 score-instrument (타악기만) */
    const drumPartOf = (pitch: number) => (u.drumKey ? `${id}-I${Math.max(0, drumKeys.indexOf(u.drumKey(pitch))) + 1}` : undefined);
    let lastMark: string | undefined;
    const seatOf = (pitch: number) => (options.drumStaff && u.drumKey !== undefined ? drumSeat(u.canonical, pitch) : undefined);
    measures.forEach((m, mi) => {
      w(`    <measure number="${mi + 1}">`);
      const prev = measures[mi - 1];
      // 인쇄 줄바꿈과 연습 기호는 첫 파트에만 (악보 프로그램은 첫 파트의 것을 모든 파트에 쓴다)
      const pageBreak = k === 0 ? breaks.get(mi) : undefined;
      if (pageBreak) w(`      <print new-${pageBreak === "page" ? "page" : "system"}="yes"/>`);
      const timeChanged = !prev || prev.beats !== m.beats || prev.unit !== m.unit;
      // 조표는 마디 시작에서 쓰는 조 (마디 중간에 바뀐 조는 다음 마디 첫머리에 적힌다)
      const fifths = keyAt(m.start);
      const keyChanged = !prev || keyAt(prev.start) !== fifths;
      if (mi === 0) {
        w("      <attributes>");
        w(`        <divisions>${divisions}</divisions>`);
        w(`        <key><fifths>${fifths}</fifths></key>`);
        w(`        <time><beats>${m.beats}</beats><beat-type>${m.unit}</beat-type></time>`);
        if (several) w(`        <staves>${staves.length}</staves>`);
        staves.forEach(({ clef }, i) => w(`        <clef${several ? ` number="${i + 1}"` : ""}>${clef}</clef>`));
        // PC 악기: 적은 음은 그대로 두고 실제로 나는 옥타브를 이조로 적는다 (바이올린 2)
        const octaves = u.drumKey ? 0 : soundingShift(songProfile(song), u.canonical) / 12;
        if (octaves !== 0) w(`        <transpose><chromatic>0</chromatic><octave-change>${octaves}</octave-change></transpose>`);
        w("      </attributes>");
      } else if (timeChanged || keyChanged) {
        const key = keyChanged ? `<key><fifths>${fifths}</fifths></key>` : "";
        const time = timeChanged ? `<time><beats>${m.beats}</beats><beat-type>${m.unit}</beat-type></time>` : "";
        w(`      <attributes>${key}${time}</attributes>`);
      }
      const rehearsal = k === 0 ? rehearsals.get(mi) : undefined;
      if (rehearsal !== undefined) w(`      <direction placement="above"><direction-type><rehearsal>${escapeXml(rehearsal)}</rehearsal></direction-type></direction>`);
      // 템포: 첫 파트에만, 마디 안 자리는 offset으로
      if (k === 0) {
        const here = tempo.filter((t) => cmp(t.at, m.start) >= 0 && cmp(t.at, m.end) < 0);
        if (mi === 0 && !tempo.some((t) => cmp(t.at, ZERO) === 0)) here.unshift({ at: ZERO, bpm: 120 });
        for (const t of here) {
          const bpm = Math.round(t.bpm * 100) / 100;
          const offset = divs(sub(t.at, m.start));
          w('      <direction placement="above">');
          w(`        <direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type>`);
          if (offset > 0) w(`        <offset sound="yes">${offset}</offset>`);
          w(`        <sound tempo="${bpm}"/>`);
          w("      </direction>");
        }
      }
      // 페달: 이 마디 안에서 밟고 떼는 자리 (떼는 자리가 곡 끝이면 마지막 마디 끝에)
      const lastMeasure = mi === measures.length - 1;
      const inMeasure = (at: Rat) => cmp(at, m.start) >= 0 && (cmp(at, m.end) < 0 || (lastMeasure && cmp(at, m.end) === 0));
      const pedalHere = pedalsOf[k]!.flatMap((sp) => [
        ...(inMeasure(sp.up) ? [{ at: sp.up, type: "stop" as const }] : []),
        ...(inMeasure(sp.down) ? [{ at: sp.down, type: "start" as const }] : []),
      ]);
      pedalHere.sort((a, b) => cmp(a.at, b.at) || (a.type === b.type ? 0 : a.type === "stop" ? -1 : 1));
      for (const pe of pedalHere) {
        const offset = divs(sub(pe.at, m.start));
        w(`      <direction placement="below"><direction-type><pedal type="${pe.type}" line="yes"/></direction-type>${offset > 0 ? `<offset>${offset}</offset>` : ""}${staffXml(staves.length - 1)}</direction>`);
      }
      // 8va·8vb: 음 높이는 소리 그대로이고, 적힌 자리만 한 옥타브 아래(8va)·위(8vb)라는 표시
      const shiftHere = staves.flatMap(({ ottavas }, staff) => ottavas.flatMap((sp) => [
        ...(cmp(sp.to, m.start) > 0 && cmp(sp.to, m.end) <= 0 ? [{ at: sp.to, stop: true, mark: sp.mark, staff }] : []),
        ...(cmp(sp.from, m.start) >= 0 && cmp(sp.from, m.end) < 0 ? [{ at: sp.from, stop: false, mark: sp.mark, staff }] : []),
      ]));
      shiftHere.sort((a, b) => cmp(a.at, b.at) || Number(b.stop) - Number(a.stop));
      for (const s of shiftHere) {
        const offset = divs(sub(s.at, m.start));
        w(`      <direction placement="${s.mark === "8va" ? "above" : "below"}"><direction-type><octave-shift type="${s.stop ? "stop" : s.mark === "8va" ? "down" : "up"}" size="8"${several ? ` number="${(s.staff % 16) + 1}"` : ""}/></direction-type>${offset > 0 ? `<offset>${offset}</offset>` : ""}${staffXml(s.staff)}</direction>`);
      }
      const voices = pieces[k]![mi]!;
      const written = voices.map((list, v) => ({ list, v })).filter(({ list, v }) => v === 0 || list.some((p) => p.note));
      // 임시표는 한 단의 모든 성부가 함께 쓰므로 시간 순으로 먼저 정한다 (오선보의 여러 성부와 같게)
      const markers = staves.map(() => accidentalMarker(fifths));
      const accidentals = new Map<Piece, StaffAccidental>();
      if (u.drumKey === undefined) {
        const order = written.flatMap(({ list, v }) => list.map((p) => ({ p, v }))).filter(({ p }) => p.note && !p.tieIn);
        order.sort((a, b) => cmp(a.p.start, b.p.start) || a.v - b.v);
        for (const { p, v } of order) {
          const acc = markers[staffOf(v, p.note!)]!(spelled(p.note!, fifths));
          if (acc) accidentals.set(p, acc);
        }
      }
      written.forEach(({ list, v }, wi) => {
        if (wi > 0) w(`      <backup><duration>${divs(sub(m.end, m.start))}</duration></backup>`);
        if (list.length === 0 || list.every((p) => !p.note)) {
          w(`      <note><rest measure="yes"/><duration>${divs(sub(m.end, m.start))}</duration><voice>${v + 1}</voice>${staffXml(grand ? 0 : v)}</note>`);
          return;
        }
        /** 쉼표는 다음 음의 단에 (마디 끝이면 앞 음의 단에) */
        let staff = staffOf(v, list.find((p) => p.note)!.note!);
        for (const [pi, p] of list.entries()) {
          const n = p.note;
          const near = n ?? list[pi + 1]?.note;
          if (near) staff = staffOf(v, near);
          if (n && v === 0 && (!p.tieIn || lastMark === undefined)) {
            const mark = markOf(n.vol);
            if (mark !== lastMark) {
              w(`      <direction placement="below"><direction-type><dynamics><${mark}/></dynamics></direction-type><voice>1</voice>${staffXml(staff)}</direction>`);
              lastMark = mark;
            }
          }
          const shapes = shapesOf(sub(p.end, p.start));
          const marked = n ? symbolsOf.get(n.id) : undefined;
          const seat = n ? seatOf(n.pitch) : undefined;
          const symbols = p.tieIn ? undefined : marked;
          const graces = symbols?.graces ?? [];
          const autoNames = options.keyNames && n ? staffGraceNames(graces, n.pitch, fifths) : graces.map((g) => spellingName(staffSpell(g.pitch, fifths)));
          const graceNames = graces.map((g, gi) => (options.noteMarks ? pitchNameOf(g) : undefined) ?? autoNames[gi]!);
          for (const [gi, g] of graces.entries()) w(`      ${graceNote(spellOf({ pitch: g.pitch, name: graceNames[gi]! }, fifths), fifths, gi, symbols!, v, drumPartOf(g.pitch), seatOf(g.pitch), staffXml(staff))}`);
          shapes.forEach((s, si) => {
            const tieIn = si > 0 || (!!n && p.tieIn);
            const tieOut = si < shapes.length - 1 || (!!n && p.tieOut);
            const parts: string[] = [];
            if (!n) parts.push("<rest/>");
            else if (u.drumKey !== undefined) parts.push(unpitchedXml(seat));
            else parts.push(pitchXml(spelled(n, fifths)));
            parts.push(`<duration>${divs(s.dur)}</duration>`);
            if (n && tieIn) parts.push('<tie type="stop"/>');
            if (n && tieOut) parts.push('<tie type="start"/>');
            if (n && u.drumKey !== undefined) parts.push(`<instrument id="${drumPartOf(n.pitch)}"/>`);
            parts.push(`<voice>${v + 1}</voice>`);
            parts.push(`<type>${s.type}</type>`);
            for (let d = 0; d < s.dots; d++) parts.push("<dot/>");
            if (si === 0) parts.push(accidentalXml(accidentals.get(p)));
            if (s.tuplet) parts.push(`<time-modification><actual-notes>${s.tuplet.actual}</actual-notes><normal-notes>${s.tuplet.normal}</normal-notes></time-modification>`);
            if (seat) parts.push(seatStem(seat), seatHead(seat));
            parts.push(staffXml(staff));
            if (n) {
              const notations: string[] = [];
              if (tieIn) notations.push('<tied type="stop"/>');
              if (tieOut) notations.push('<tied type="start"/>');
              if (si === 0 && p.slideIn) notations.push('<slide type="stop"/>');
              // & 사슬 하나에 이음줄 하나. 번호는 성부마다 달리해 겹쳐도 섞이지 않게
              if (si === shapes.length - 1 && p.slurIn) notations.push(`<slur number="${(v % 6) + 1}" type="stop"/>`);
              if (si === 0 && p.slurOut) notations.push(`<slur number="${(v % 6) + 1}" type="start"/>`);
              if (si === shapes.length - 1 && p.slideOut) notations.push('<slide type="start" line-type="solid"/>');
              if (symbols && si === 0) notations.push(...symbolNotations(symbols, s, n.pitch, u.drumKey !== undefined ? undefined : fifths, v, names.get(n.id)));
              // 점은 오선보와 같이 붙임줄 마지막 조각에
              if (marked?.staccato && !tieOut) notations.push(`<articulations><${marked.staccato === "wedge" ? "staccatissimo" : "staccato"}/></articulations>`);
              if (n.tabString !== undefined && u.drumKey === undefined) notations.push(`<technical><string>${n.tabString}</string></technical>`);
              if (notations.length > 0) parts.push(`<notations>${notations.join("")}</notations>`);
            }
            const dynamics = n ? ` dynamics="${Math.round((velocityOf(n.vol) / 90) * 10000) / 100}"` : "";
            w(`      <note${dynamics}>${parts.join("")}</note>`);
          });
        }
      });
      w("    </measure>");
    });
    w("  </part>");
  });
  w("</score-partwise>");
  return lines.join("\n") + "\n";
}

