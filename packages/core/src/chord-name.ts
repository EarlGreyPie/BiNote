import { add, cmp, div, mul, rat, sub, toFloat, ZERO, type Rat } from "./rat.js";
import { recordChords, type AccompRecordChord, type ChordChange } from "./accomp-record.js";
import type { ChordKind } from "./arpeggio.js";
import { chordPitchClasses, flatKey, ratKey, type AccompChord, type ChordCell } from "./chord-suggest.js";
import { INSTRUMENTS } from "./instruments.js";
import { keyAt, keyScale, keyTonic } from "./key.js";
import { barAt, barBounds, meterAt, meterGrid, pickupOf } from "./meter.js";
import { trackInstrument, type KeyEvent, type Note, type Song, type TimeSigEvent, type Track } from "./model.js";

/**
 * 화음 이름 줄 (1.1.5 실험실 chordRow, 설계_화음이름_줄.md): 그 자리에서 울리는 음을 읽어 화음 이름을 짚는다.
 * 멜로디에 어울리는 화음을 권하는 suggestChords와 달리, 실제로 울리는 음만 본다.
 * AI·학습 모델 없이 정해진 규칙만 쓰고, 같은 입력이면 늘 같은 결과다. 곡은 바꾸지 않는다.
 * 칸 경계는 박자표에서 나온 Rat 그대로이고, 실수는 무게와 점수에만 쓴다 (시간 값이 아니므로)
 */

/** 이름을 붙인 칸 하나 [start, end). 알 수 없는 칸은 목록에 넣지 않는다 */
export interface NamedChord {
  readonly start: Rat;
  readonly end: Rat;
  /** start가 든 마디 번호 (못갖춘마디는 0) */
  readonly bar: number;
  /** start가 마디 첫 박인지, 반 마디 자리인지, 그 밖의 박인지 (자리가 모자랄 때 남길 순서) */
  readonly place: "bar" | "half" | "beat";
  readonly chord: AccompChord;
  /** 근음이 다른 다음 후보 (애매한 칸의 도움말에 쓴다) */
  readonly other?: AccompChord | undefined;
  /** weak = 다음 후보와 점수가 비슷하거나 울리는 음이름이 둘 이하 */
  readonly sure: "sure" | "weak";
  /** 내림표로 적는지 (조표, 없으면 짐작한 조) */
  readonly flat: boolean;
  /** 화음 반주 넣기의 기록에서 읽은 화음이면 true (울리는 음으로 짚은 것이 아니다) */
  readonly made?: true | undefined;
  /** 그 기록의 id와 종류 */
  readonly record?: string | undefined;
  readonly tool?: "accomp" | "reharm" | undefined;
  /** 화음 바꾸기로 바꾼 자리면 원래 화음과 함께 바꾼 구간 */
  readonly changed?: ChordChange | undefined;
}

/** 점수 표. 공개 피아노 편곡 묶음과 화음 반주 넣기 되짚기를 반씩 놓고 맞춘 값이다 (설계 3, 4절) */
export const CHORD_NAME_SCORE = {
  kinds: ["major", "minor", "7", "M7", "m7", "dim", "aug", "sus4"],
  /** 박 안에서 새로 친 음은 (1 + onset)배로 센다 */
  onset: 1,
  /** 화음 밖 음의 벌점 */
  other: 0.2,
  /** 가장 낮은 음이 근음일 때, 다른 화음 음일 때 */
  bassRoot: 0.3,
  bassTone: 0.05,
  /** 칸에 안 나온 화음 음 하나마다 */
  missing: 0.06,
  /** 종류 값: 3화음보다 드문 화음은 그만큼 뚜렷해야 나온다 */
  kindCost: { "7": 0.15, m7: 0.15, M7: 0.17, dim: 0.5, sus4: 0.5, aug: 0.55 },
  /** 조 안 화음 */
  inKey: 0.05,
  /** 칸을 새로 여는 값 */
  open: { bar: 0.15, half: 0.2, beat: 0.5 },
  /** 한 칸의 최대 길이 (박) */
  maxBeats: 8,
  /** 울린 길이가 칸의 이만큼이 안 되면 화음 없음 */
  minSound: 0.15,
  /** 전체 무게의 이만큼이 안 되는 음이름은 없는 것으로 본다 */
  present: 0.04,
  /** 근음이 다른 다음 후보와 점수 차가 이보다 작으면 애매 */
  margin: 0.15,
  /** 음이름이 이보다 적으면 애매 */
  minPitchClasses: 3,
  /** 겹쳐 울린 시간이 칸의 이만큼이 안 되는 칸(선율 한 줄)은, 화음 음이 다 나오고 비율이 melodyShare 이상일 때만 적는다 */
  melodyOverlap: 0.25,
  melodyShare: 0.9,
} as const satisfies { readonly kinds: readonly ChordKind[]; readonly kindCost: Partial<Record<ChordKind, number>> } & Record<string, unknown>;

const S = CHORD_NAME_SCORE;
const pc = (x: number) => ((x % 12) + 12) % 12;
const EPS = 1e-9;

/** 박마다 겹침과 가장 낮은 음을 재는 눈 (박의 1/4) */
const SLICES = 4;

/** 후보 화음 (근음 12 × 종류). 점수 셈에서 거듭 쓰므로 한 번만 만든다 */
const CANDIDATES = Array.from({ length: 12 }, (_, root) =>
  S.kinds.map((kind) => {
    const chord: AccompChord = { root, kind };
    return { chord, tones: chordPitchClasses(chord), cost: (S.kindCost as Partial<Record<ChordKind, number>>)[kind] ?? 0 };
  }),
).flat();

interface Beat {
  readonly start: Rat;
  readonly end: Rat;
  readonly bar: number;
  readonly place: NamedChord["place"];
}

/** 곡 처음부터 end까지의 박. 못갖춘마디는 끝(첫 마디선)에 맞춰 나누고, 박자가 바뀌기 전 덜 찬 박은 짧은 박으로 둔다 */
function beatsUntil(timeSig: readonly TimeSigEvent[], end: Rat): Beat[] {
  const out: Beat[] = [];
  const pickup = pickupOf(timeSig) !== undefined;
  for (let bar = barAt(timeSig, ZERO); ; bar++) {
    const [from, to] = barBounds(timeSig, bar);
    if (cmp(from, end) >= 0) return out;
    const { beat, measure } = meterGrid(meterAt(timeSig, from));
    // 못갖춘마디의 첫 조각: 마디 길이를 박으로 나눈 나머지
    let at = from;
    let next = add(from, beat);
    if (pickup && bar === 0) {
      const q = div(sub(to, from), beat);
      const rest = q.n % q.d;
      if (rest > 0) next = add(from, mul(beat, rat(rest, q.d)));
    }
    const half = add(from, mul(measure, rat(1, 2)));
    while (cmp(at, to) < 0) {
      if (cmp(at, end) >= 0) return out;
      const stop = cmp(next, to) < 0 ? next : to;
      out.push({ start: at, end: stop, bar, place: cmp(at, from) === 0 ? "bar" : cmp(at, half) === 0 ? "half" : "beat" });
      at = stop;
      next = add(at, beat);
    }
  }
}

interface Profile {
  /** 음이름마다 울린 무게 */
  readonly weight: Float64Array;
  /** 가장 낮은 음이 그 음이름이던 시간 */
  readonly bass: Float64Array;
  /** 서로 다른 음이름이 둘 이상 겹친 시간 */
  overlap: number;
}

/** 박마다 음이름 무게 (박 길이 = 1) */
function profilesOf(notes: readonly Note[], beats: readonly Beat[]): Profile[] {
  const n = beats.length;
  const out: Profile[] = beats.map(() => ({ weight: new Float64Array(12), bass: new Float64Array(12), overlap: 0 }));
  const starts = beats.map((b) => toFloat(b.start));
  const ends = beats.map((b) => toFloat(b.end));
  const lowest = new Float64Array(n * SLICES).fill(Infinity);
  const classes = new Uint16Array(n * SLICES);
  for (const note of notes) {
    const from = toFloat(note.start);
    const to = toFloat(add(note.start, note.dur));
    // from이 든 박 (이분 찾기)
    let lo = 0;
    let hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (starts[mid]! <= from + EPS) lo = mid;
      else hi = mid;
    }
    for (let b = lo; b < n && starts[b]! < to - EPS; b++) {
      const len = ends[b]! - starts[b]!;
      const a = Math.max(0, (from - starts[b]!) / len);
      const z = Math.min(1, (to - starts[b]!) / len);
      if (z - a <= EPS) continue;
      out[b]!.weight[pc(note.pitch)]! += (z - a) * (from >= starts[b]! - EPS ? 1 + S.onset : 1);
      for (let q = Math.floor(a * SLICES + EPS); q < Math.ceil(z * SLICES - EPS); q++) {
        const k = b * SLICES + q;
        if (note.pitch < lowest[k]!) lowest[k] = note.pitch;
        classes[k]! |= 1 << pc(note.pitch);
      }
    }
  }
  for (let k = 0; k < n * SLICES; k++) {
    const p = out[Math.floor(k / SLICES)]!;
    if (lowest[k]! < Infinity) p.bass[pc(lowest[k]!)]! += 1 / SLICES;
    // 비트가 둘 이상
    if ((classes[k]! & (classes[k]! - 1)) !== 0) p.overlap += 1 / SLICES;
  }
  return out;
}

/** 음이 가장 많이 드는 장음계의 으뜸음 (조표가 없는 곡). 으뜸음·딸림음 길이는 비겼을 때만 가른다 */
function guessTonic(notes: readonly Note[]): number {
  const h = new Float64Array(12);
  for (const n of notes) h[pc(n.pitch)]! += toFloat(n.dur);
  const major = keyScale(0);
  let best = 0;
  let top = -1;
  for (let t = 0; t < 12; t++) {
    const s = major.reduce((sum, m) => sum + h[pc(t + m)]!, 0) + 0.001 * (h[t]! + h[pc(t + 7)]!);
    if (s > top + EPS) {
      top = s;
      best = t;
    }
  }
  return best;
}

interface KeyView {
  readonly flat: boolean;
  /** 후보마다 조 안 화음인지 (CANDIDATES 순서) */
  readonly inside: readonly boolean[];
}

function keyView(tonic: number, flat: boolean): KeyView {
  const scale = new Set(keyScale(0).map((s) => pc(s + tonic)));
  return {
    flat,
    // 나란한 단조의 딸림화음(III, III7)도 조 안으로 본다
    inside: CANDIDATES.map(({ chord, tones }) => tones.every((t) => scale.has(t)) || (chord.root === pc(tonic + 4) && (chord.kind === "major" || chord.kind === "7"))),
  };
}

interface Best {
  readonly chord: AccompChord | undefined;
  readonly other: AccompChord | undefined;
  readonly score: number;
  readonly margin: number;
}
const SILENT: Best = { chord: undefined, other: undefined, score: 0, margin: 0 };

/** 칸 하나에 가장 맞는 화음과 근음이 다른 다음 후보 */
function bestChord(weight: Float64Array, bass: Float64Array, beats: number, key: KeyView): Best {
  let total = 0;
  let low = 0;
  for (let i = 0; i < 12; i++) {
    total += weight[i]!;
    low += bass[i]!;
  }
  if (total < S.minSound * beats || total <= 0) return SILENT;
  let first = -1;
  let score = -Infinity;
  let second = -1;
  let secondScore = -Infinity;
  for (let c = 0; c < CANDIDATES.length; c++) {
    const { chord, tones, cost } = CANDIDATES[c]!;
    let inside = 0;
    let missing = 0;
    let under = 0;
    for (let k = 0; k < tones.length; k++) {
      const w = weight[tones[k]!]!;
      inside += w;
      if (w < S.present * total) missing++;
      under += (k === 0 ? S.bassRoot : S.bassTone) * bass[tones[k]!]!;
    }
    const s = (inside - S.other * (total - inside)) / total + (low > 0 ? under / low : 0) + (key.inside[c] ? S.inKey : 0) - S.missing * missing - cost;
    const sameRoot = first >= 0 && CANDIDATES[first]!.chord.root === chord.root;
    if (s > score + 1e-12) {
      if (first >= 0 && !sameRoot) {
        second = first;
        secondScore = score;
      }
      first = c;
      score = s;
    } else if (s > secondScore && !sameRoot) {
      second = c;
      secondScore = s;
    }
  }
  return { chord: CANDIDATES[first]!.chord, other: CANDIDATES[second]?.chord, score, margin: score - secondScore };
}

const same = (a: AccompChord | undefined, b: AccompChord | undefined) => (a && b ? a.root === b.root && a.kind === b.kind && String(a.tensions ?? "") === String(b.tensions ?? "") : a === b);

/**
 * 소리 나는 음 목록에서 화음 칸을 짚는다. 박 경계에서만 바뀌고, 같은 화음이 이어지면 한 칸으로 합친다.
 * 칸 나눔은 동적 계획법: Σ(칸 길이 × 가장 좋은 화음 점수) − Σ(칸을 새로 여는 값)이 가장 큰 것
 */
export function nameChords(notes: readonly Note[], options: { readonly timeSig: readonly TimeSigEvent[]; readonly keys?: readonly KeyEvent[] | undefined }): NamedChord[] {
  const heard = notes.filter((n) => n.vol > 0 && n.dur.n > 0);
  if (heard.length === 0) return [];
  const end = heard.reduce((e, n) => (cmp(add(n.start, n.dur), e) > 0 ? add(n.start, n.dur) : e), ZERO);
  const beats = beatsUntil(options.timeSig, end);
  const count = beats.length;
  const profile = profilesOf(heard, beats);

  // 박마다 조: 조표가 있으면 그 자리 조표, 없으면 곡 전체에서 짐작한 조 하나
  const views = new Map<number, KeyView>();
  const keys = options.keys;
  const guess = keys && keys.length > 0 ? undefined : guessTonic(heard);
  const keyOf = (b: number): KeyView => {
    const fifths = guess === undefined ? keyAt(keys!, beats[b]!.start) : 0;
    let view = views.get(fifths);
    if (!view) views.set(fifths, (view = guess === undefined ? keyView(keyTonic(fifths), fifths < 0) : keyView(guess, flatKey({ tonic: guess, mode: "major" }))));
    return view;
  };

  const total = new Float64Array(count + 1).fill(-Infinity);
  total[0] = 0;
  const from = new Int32Array(count + 1);
  const pick: Best[] = new Array<Best>(count + 1).fill(SILENT);
  for (let a = 0; a < count; a++) {
    const cost = S.open[beats[a]!.place];
    const key = keyOf(a);
    const weight = new Float64Array(12);
    const bass = new Float64Array(12);
    for (let z = a + 1; z <= Math.min(count, a + S.maxBeats); z++) {
      for (let i = 0; i < 12; i++) {
        weight[i]! += profile[z - 1]!.weight[i]!;
        bass[i]! += profile[z - 1]!.bass[i]!;
      }
      const best = bestChord(weight, bass, z - a, key);
      const sum = total[a]! + best.score * (z - a) - cost;
      if (sum > total[z]! + 1e-12) {
        total[z] = sum;
        from[z] = a;
        pick[z] = best;
      }
    }
  }

  // 뒤에서부터 칸을 모으고 같은 화음이 이어지면 합친다
  const cells: { from: number; to: number; best: Best }[] = [];
  for (let z = count; z > 0; z = from[z]!) cells.push({ from: from[z]!, to: z, best: pick[z]! });
  cells.reverse();
  const out: NamedChord[] = [];
  for (let k = 0; k < cells.length; ) {
    const head = cells[k]!;
    const chord = head.best.chord;
    let stop = k + 1;
    while (stop < cells.length && same(cells[stop]!.best.chord, chord)) stop++;
    const run = cells.slice(k, stop);
    k = stop;
    if (!chord) continue;
    // 합친 칸은 조각 가운데 하나라도 뚜렷하면 뚜렷한 것으로 본다
    const tones = chordPitchClasses(chord);
    let overlap = 0;
    let beatsIn = 0;
    let sure = false;
    let melodyOk = true;
    for (const c of run) {
      const w = new Float64Array(12);
      for (let b = c.from; b < c.to; b++) {
        overlap += profile[b]!.overlap;
        for (let i = 0; i < 12; i++) w[i]! += profile[b]!.weight[i]!;
      }
      beatsIn += c.to - c.from;
      const sum = w.reduce((x, y) => x + y, 0);
      const present = w.reduce((x, y) => x + (y > 0 && y >= S.present * sum ? 1 : 0), 0);
      if (c.best.margin >= S.margin && present >= S.minPitchClasses) sure = true;
      if (tones.some((t) => w[t]! < S.present * sum) || tones.reduce((x, t) => x + w[t]!, 0) / sum < S.melodyShare) melodyOk = false;
    }
    if (overlap / beatsIn < S.melodyOverlap && !melodyOk) continue;
    const last = run[run.length - 1]!;
    const b = beats[head.from]!;
    out.push({ start: b.start, end: beats[last.to - 1]!.end, bar: b.bar, place: b.place, chord, other: head.best.other, sure: sure ? "sure" : "weak", flat: keyOf(head.from).flat });
  }
  return out;
}

const PERCUSSION: ReadonlySet<string> = new Set(INSTRUMENTS.filter((i) => i.percussion || i.kit).map((i) => i.id));

/** 화음을 읽을 트랙: 지금 소리 나는 트랙(끈 트랙 빼고, 솔로가 있으면 솔로만)에서 타악기를 뺀다 */
export function chordTracks(song: Pick<Song, "players" | "tracks">): Track[] {
  const solo = song.tracks.some((t) => t.solo);
  return song.tracks.filter((t) => !t.mute && (!solo || t.solo) && !PERCUSSION.has(trackInstrument(song, t).canonical));
}

/** 곡에서 지금 울리는 화음 칸 */
export function songChordNames(song: Pick<Song, "players" | "tracks" | "timeSig" | "keys"> & Partial<Pick<Song, "made">>): NamedChord[] {
  const tracks = chordTracks(song);
  const heard = nameChords(
    tracks.flatMap((t) => t.notes),
    song,
  );
  const made = recordChords(song.made, tracks);
  return made.length > 0 ? withRecords(heard, made, song.timeSig) : heard;
}

/** 자리가 마디 첫 박인지, 반 마디인지, 그 밖의 박인지 */
function placeOf(timeSig: readonly TimeSigEvent[], at: Rat): Pick<NamedChord, "bar" | "place"> {
  const bar = barAt(timeSig, at);
  const [from] = barBounds(timeSig, bar);
  const half = add(from, mul(meterGrid(meterAt(timeSig, from)).measure, rat(1, 2)));
  return { bar, place: cmp(at, from) === 0 ? "bar" : cmp(at, half) === 0 ? "half" : "beat" };
}

/** 기록의 화음이 있는 구간은 그 화음을 쓰고, 나머지 구간만 울리는 음으로 짚은 화음을 남긴다 */
function withRecords(heard: readonly NamedChord[], made: readonly AccompRecordChord[], timeSig: readonly TimeSigEvent[]): NamedChord[] {
  const parts: NamedChord[] = [];
  let free = ZERO;
  for (const m of made) {
    // 같은 자리에 반주를 두 번 넣었으면 먼저 것만
    if (cmp(m.start, free) < 0) continue;
    free = m.end;
    parts.push({ start: m.start, end: m.end, ...placeOf(timeSig, m.start), chord: m.chord, sure: "sure", flat: m.flat, made: true, record: m.record, tool: m.tool, ...(m.changed ? { changed: m.changed } : {}) });
  }
  const covers = [...parts];
  for (const c of heard) {
    let at = c.start;
    for (const m of covers) {
      if (cmp(m.end, at) <= 0) continue;
      if (cmp(m.start, c.end) >= 0) break;
      if (cmp(m.start, at) > 0) parts.push({ ...c, start: at, end: m.start, ...placeOf(timeSig, at) });
      at = m.end;
    }
    if (cmp(at, c.end) < 0) parts.push(cmp(at, c.start) === 0 ? c : { ...c, start: at, ...placeOf(timeSig, at) });
  }
  parts.sort((a, b) => cmp(a.start, b.start));
  const out: NamedChord[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.made === p.made && last.record === p.record && sameChange(last.changed, p.changed) && cmp(last.end, p.start) === 0 && same(last.chord, p.chord)) out[out.length - 1] = { ...last, end: p.end };
    else out.push(p);
  }
  return out;
}

const sameChange = (a: ChordChange | undefined, b: ChordChange | undefined) => (a && b ? cmp(a.start, b.start) === 0 : a === b);

/** 화음 바꾸기의 한 칸: 그 화음이 울리는 구간 가운데 한 마디 안의 부분. 이미 바꾼 자리는 함께 바꾼 구간이 한 칸이다 */
export interface ChordUnit {
  readonly start: Rat;
  readonly end: Rat;
  readonly bar: number;
  /** 지금 화음 (반으로 나눈 자리는 둘). 이름을 읽지 못한 칸은 빈 목록 */
  readonly now: readonly NamedChord[];
  readonly changed?: ChordChange | undefined;
}

/** 곡의 화음 이름을 화음 바꾸기의 칸으로 나눈다. 이름이 없는 자리도 마디마다 한 칸으로 넣는다 (songEnd까지) */
export function chordUnits(chords: readonly NamedChord[], timeSig: readonly TimeSigEvent[], songEnd: Rat): ChordUnit[] {
  const out: ChordUnit[] = [];
  /** 이름 없는 구간을 마디로 나눠 넣는다 */
  const blank = (from: Rat, to: Rat) => slice(timeSig, from, to, (start, end, bar) => out.push({ start, end, bar, now: [] }));
  const changes = new Map(chords.flatMap((c) => (c.changed ? [[ratKey(c.changed.start), c.changed] as const] : [])));
  const inside = (at: Rat) => [...changes.values()].find((x) => cmp(x.start, at) <= 0 && cmp(at, x.end) < 0);
  let at = ZERO;
  for (const c of chords) {
    if (cmp(c.start, at) > 0 && !inside(at)) blank(at, c.start);
    if (cmp(c.end, at) > 0) at = c.end;
    slice(timeSig, c.start, c.end, (start, end, bar) => {
      // 바꾼 자리 안에 든 화음은 그 자리 한 칸에 모은다
      const changed = inside(start);
      const last = out[out.length - 1];
      if (!changed) out.push({ start, end, bar, now: [c] });
      else if (last?.changed === changed) out[out.length - 1] = { ...last, now: [...last.now, c] };
      else out.push({ start: changed.start, end: changed.end, bar: barAt(timeSig, changed.start), now: [c], changed });
    });
  }
  if (cmp(songEnd, at) > 0) blank(at, songEnd);
  return out;
}

function slice(timeSig: readonly TimeSigEvent[], from: Rat, to: Rat, put: (start: Rat, end: Rat, bar: number) => void): void {
  for (let at = from; cmp(at, to) < 0; ) {
    const bar = barAt(timeSig, at);
    const edge = barBounds(timeSig, bar)[1];
    const end = cmp(edge, to) < 0 ? edge : to;
    put(at, end, bar);
    at = end;
  }
}

/** 화음 반주 넣기의 칸 하나에 쓸, 곡에서 찾은 화음 */
export interface CellChord {
  readonly chord: AccompChord;
  /** 내림표로 적는지 (화음 이름 줄과 같은 이름이 되게) */
  readonly flat: boolean;
  /** 이 칸에 다른 화음도 있다 (가장 오래 울린 것을 쓴다) */
  readonly mixed: boolean;
}

/**
 * 화음 칸을 반주 칸(마디·반 마디)에 맞춘다: 칸 시작(`n/d`) → 그 칸에서 가장 오래 이어진 화음, 같으면 먼저 나온 화음.
 * 이름 붙은 자리가 칸의 절반이 안 되는 칸과 못갖춘마디 칸은 넣지 않는다 (멜로디로 권하거나 쉼으로 둔다)
 */
export function chordsForCells(chords: readonly NamedChord[], cells: readonly ChordCell[]): Map<string, CellChord> {
  const out = new Map<string, CellChord>();
  for (const cell of cells) {
    if (cell.pickup) continue;
    const parts: { readonly from: NamedChord; length: Rat }[] = [];
    let named = ZERO;
    for (const c of chords) {
      if (cmp(c.end, cell.start) <= 0 || cmp(c.start, cell.end) >= 0) continue;
      const length = sub(cmp(c.end, cell.end) < 0 ? c.end : cell.end, cmp(c.start, cell.start) > 0 ? c.start : cell.start);
      named = add(named, length);
      const known = parts.find((p) => same(p.from.chord, c.chord));
      if (known) known.length = add(known.length, length);
      else parts.push({ from: c, length });
    }
    if (parts.length === 0 || cmp(mul(named, rat(2)), sub(cell.end, cell.start)) < 0) continue;
    const best = parts.reduce((a, b) => (cmp(b.length, a.length) > 0 ? b : a));
    out.set(ratKey(cell.start), { chord: best.from.chord, flat: best.from.flat, mixed: parts.length > 1 });
  }
  return out;
}
