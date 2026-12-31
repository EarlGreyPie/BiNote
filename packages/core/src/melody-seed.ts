import { CHORD_KINDS } from "./arpeggio.js";
import type { AccompChord, CellChoice } from "./chord-suggest.js";
import type { ModeKey } from "./mode.js";
import type { Note } from "./model.js";
import { SEED_CONTOURS, SEED_FORMS, SEED_RHYTHMS, SEED_SCORE, SEED_TRIPLETS, type SeedBar, type SeedDensity } from "./melody-seed-values.js";
import type { PitchRange } from "./profile.js";
import { add, mul, rat, sub, type Rat } from "./rat.js";
import { swingOffset, type SwingRatio } from "./swing.js";

/**
 * 화음으로 시작의 멜로디 후보 (1.1.5 실험실 chordStart). 4/4에서 마디마다 정해진 화음을 읽어 고쳐 쓸 시작점이 되는 멜로디를 만든다.
 * AI와 무작위 없이 정해진 규칙만 쓰고, 같은 화음·설정·후보 번호면 늘 같은 멜로디다. 점수와 표는 melody-seed-values.ts에 모아 두었다.
 *
 * 리듬을 먼저 정하고(네 마디 한 악구, 되풀이 가·가'), 악구마다 벌점이 가장 적은 높이의 길 하나를 찾는다.
 * 앞의 두 음을 함께 보는 동적 계획법이고, 벌점이 같으면 먼저 나온 길을 쓴다. 곡은 바꾸지 않는다
 */

export interface SeedInput {
  /** 마디마다 화음 (쉼이면 null: 앞 화음을 잇는다). 반으로 나눈 마디면 half에 뒤 절반의 화음 */
  readonly bars: readonly { readonly chord: CellChoice; readonly half?: CellChoice | undefined }[];
  readonly key: ModeKey;
  readonly density: SeedDensity;
  /** 스윙 리듬이면 그 비율: 박 사이의 8분음표를 반주와 같이 늦춘다 */
  readonly swing?: SwingRatio | undefined;
  /** 셋잇단 넣기: 악구마다 SEED_TRIPLETS번, 2박이나 4박을 셋잇단 세 음으로 바꾼다 */
  readonly triplet?: boolean | undefined;
  /** 멜로디 악기가 소리 내는 음역 (GameProfile) */
  readonly range?: PitchRange | undefined;
  /** v의 범위 (GameProfile.volume) */
  readonly volume?: { readonly min: number; readonly max: number } | undefined;
  /** 게임 글로 정확히 쓸 수 있는 길이인지. 스윙이나 셋잇단의 길이를 쓸 수 없으면 둘 다 넣지 않는다 */
  readonly canWrite?: ((dur: Rat) => boolean) | undefined;
}

export interface SeedCandidate {
  /** 후보 번호 (1부터) */
  readonly number: number;
  /** 변형 번호. 음이 모두 같은 변형은 건너뛰므로 후보 번호보다 클 수 있다 */
  readonly variant: number;
  /** 음 (id는 비어 있다. 넣을 때 새로 짓는다) */
  readonly notes: readonly Note[];
}

const S = SEED_SCORE;
const pc = (x: number) => ((x % 12) + 12) % 12;
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] } as const;
const PHRASE = 4;
/** 한 마디의 8분음표 수 (4/4) */
const EIGHTHS = 8;
const EPS = 1e-9;

/** 악구 하나: 종류(가 0, 나 1, 다 2)와 되풀이할 본보기 악구 */
interface Phrase {
  readonly kind: 0 | 1 | 2;
  readonly like?: number;
}
const LONG_FORM: readonly Phrase[] = [{ kind: 0 }, { kind: 0, like: 0 }, { kind: 1 }, { kind: 0, like: 0 }, { kind: 2 }, { kind: 2, like: 4 }, { kind: 1, like: 2 }, { kind: 0, like: 0 }];

/** 곡의 짜임. 4마디 가 / 8 가 가' / 16 가 가' 나 가' / 32 가 가' 나 가' 다 다' 나 가' */
const phrasesOf = (bars: number): Phrase[] => Array.from({ length: Math.ceil(bars / PHRASE) }, (_, i) => LONG_FORM[i % LONG_FORM.length]!);

/** 변형 번호와 악구 종류 → 높낮이 모양, 리듬 차례, 리듬 셋, 악구 끝, 곡 끝 */
function recipeOf(density: SeedDensity, variant: number, kind: number) {
  const { body, rest, end } = SEED_RHYTHMS[density];
  const v = variant + kind * 2;
  const n = body.length;
  const first = (v * 2) % n;
  return {
    contour: SEED_CONTOURS[v % SEED_CONTOURS.length]!,
    form: SEED_FORMS[(variant + Math.floor(variant / SEED_CONTOURS.length) + kind) % SEED_FORMS.length]!,
    picks: [body[first]!, body[(first + 1 + (Math.floor(v / n) % Math.max(1, n - 1))) % n]!, body[(first + 3) % n]!],
    rest: rest[v % rest.length]!,
    end: end[v % end.length]!,
  };
}

/** 음 하나의 자리 */
interface Slot {
  readonly bar: number;
  /** 마디 안 자리와 길이 (8분음표 수) */
  readonly at: number;
  readonly len: number;
  /** 셋잇단의 몇째 음인지 (0부터). at은 그 박의 처음이고 len은 한 박의 1/3이다 */
  readonly third?: 0 | 1 | 2;
  /** 이 자리의 화음 음 이름 */
  readonly chord: ReadonlySet<number>;
  /** 높낮이 모양이 바라는 높이 */
  readonly aim: number;
  /** 되풀이할 본보기 음의 순서 */
  readonly like?: number | undefined;
}
interface PhraseSlots {
  readonly from: number;
  readonly to: number;
}

/** 셋잇단으로 바꿀 수 있는 박: 2박과 4박 (8분음표 자리) */
const TRIPLET_BEATS = [2, 6] as const;
/** 그 박이 4분음표 하나이거나 8분음표 둘인지 */
function wholeBeat(rhythm: SeedBar, beat: number): boolean {
  let at = 0;
  for (const [i, len] of rhythm.entries()) {
    if (at === beat) return len === 2 || (len === 1 && rhythm[i + 1] === 1);
    at += Math.abs(len);
  }
  return false;
}

/**
 * 악구에서 셋잇단으로 바꿀 박 (마디 순서 × 8 + 자리). bars는 악구 끝 마디를 뺀 마디들의 리듬이고, third는 되풀이 악구와 본보기 악구의 셋째 마디 리듬이다.
 * 되풀이 악구가 본보기와 같은 자리를 바꾸도록, 셋째 마디에서는 두 리듬 모두 바꿀 수 있는 박을 먼저 쓴다
 */
function tripletBeats(bars: readonly SeedBar[], third: readonly SeedBar[], turn: number, count: number): ReadonlySet<number> {
  const all = bars.flatMap((rhythm, b) => TRIPLET_BEATS.filter((at) => wholeBeat(rhythm, at)).map((at) => ({ b, at })));
  const shared = all.filter(({ b, at }) => b < 2 || third.every((rhythm) => wholeBeat(rhythm, at)));
  const list = shared.length > 0 ? shared : all;
  const out = new Set<number>();
  if (list.length === 0 || count === 0) return out;
  const order = list.map((_, i) => list[(turn + i) % list.length]!);
  const first = order[0]!;
  // 둘째부터는 다른 마디를 먼저 고른다
  for (const s of [first, ...order.filter((x) => x.b !== first.b), ...order.filter((x) => x.b === first.b)]) {
    if (out.size < count) out.add(s.b * EIGHTHS + s.at);
  }
  return out;
}

function layOut(input: SeedInput, variant: number, center: number): { slots: Slot[]; phrases: PhraseSlots[] } {
  const tonic: AccompChord = { root: input.key.tonic, kind: input.key.mode === "major" ? "major" : "minor" };
  let last: AccompChord = tonic;
  const chords = input.bars.map((b) => {
    const first = (last = b.chord ?? last);
    const second = (last = b.half === undefined ? first : b.half ?? first);
    return [first, second].map((c) => new Set(CHORD_KINDS[c.kind].map((s) => pc(c.root + s))));
  });
  const slots: Slot[] = [];
  const phrases: PhraseSlots[] = [];
  const count = input.bars.length;
  const form = phrasesOf(count);
  form.forEach((phrase, p) => {
    const recipe = recipeOf(input.density, variant, phrase.kind);
    const from = slots.length;
    const bars = Math.min(PHRASE, count - p * PHRASE);
    const span = Math.max(1, (bars - 1) * EIGHTHS);
    const rhythmAt = (b: number, repeats: boolean): SeedBar => recipe.picks[repeats && b === 2 ? recipe.form[1] : recipe.form[b]!]!;
    const repeats = phrase.like !== undefined;
    const triplets = tripletBeats(
      input.triplet ? Array.from({ length: bars - 1 }, (_, b) => rhythmAt(b, repeats)) : [],
      [rhythmAt(2, false), rhythmAt(2, true)],
      variant + phrase.kind,
      SEED_TRIPLETS[input.density],
    );
    for (let b = 0; b < bars; b++) {
      const ends = b === bars - 1;
      // 되풀이 악구는 첫 두 마디를 본보기 그대로, 셋째 마디는 본보기의 둘째 리듬으로 조금 바꾼다
      const rhythm: SeedBar = ends ? (p === form.length - 1 ? recipe.end : recipe.rest) : rhythmAt(b, repeats);
      const bar = p * PHRASE + b;
      const model = phrase.like !== undefined && b < 2 && !ends ? slots.findIndex((s) => s.bar === phrase.like! * PHRASE + b) : -1;
      let at = 0;
      let k = 0;
      const put = (at: number, len: number, third?: 0 | 1 | 2) => {
        const t = Math.min(1, (b * EIGHTHS + at + (third ?? 0) * len) / span);
        slots.push({ bar, at, len, ...(third !== undefined ? { third } : {}), chord: chords[bar]![at < EIGHTHS / 2 ? 0 : 1]!, aim: center + (phrase.kind === 1 ? S.centerLift : 0) + recipe.contour(t), ...(model >= 0 ? { like: model + k } : {}) });
        k++;
      };
      for (const len of rhythm) {
        const beat = at - (at % 2);
        if (triplets.has(b * EIGHTHS + beat)) {
          // 이 박은 음표 하나(4분)나 둘(8분)이 채운다. 첫 음표에서 세 음을 넣고 나머지는 건너뛴다
          if (at === beat) for (const third of [0, 1, 2] as const) put(beat, 2 / 3, third);
        } else if (len > 0) put(at, len);
        at += Math.abs(len);
      }
    }
    phrases.push({ from, to: slots.length });
  });
  return { slots, phrases };
}

/** 악기 음역에 맞춘 멜로디 음역과 옮긴 만큼. 겹치는 곳이 없으면 옥타브째 옮긴다 */
function windowOf(range: PitchRange | undefined): { low: number; high: number; shift: number } {
  let shift = 0;
  if (range) {
    while (S.range.low + shift < range.low && S.range.high + shift < range.high) shift += 12;
    while (S.range.high + shift > range.high && S.range.low + shift > range.low) shift -= 12;
  }
  return { low: Math.max(S.range.low + shift, range?.low ?? 0), high: Math.min(S.range.high + shift, range?.high ?? 127), shift };
}

/** 박 사이의 음인지 (셋잇단은 둘째와 셋째 음) */
const offBeat = (s: Slot) => (s.third !== undefined ? s.third > 0 : s.at % 2 === 1);

const leapCost = (from: number, to: number) => S.leap[Math.min(Math.abs(to - from), S.leap.length - 1)]!;

/** 악구 하나의 높이. 음역이 너무 좁아 둘 음이 없으면 undefined */
function pitchesOf(slots: readonly Slot[], { from, to }: PhraseSlots, done: readonly number[], input: SeedInput, window: PitchRange): number[] | undefined {
  const isLast = to === slots.length;
  const scale = new Set(SCALE[input.key.mode].map((s) => pc(s + input.key.tonic)));
  const tonic = pc(input.key.tonic);
  const here = slots.slice(from, to);
  const end = here.length - 1;
  const inChord = (k: number, x: number) => here[k]!.chord.has(pc(x));
  const lists = here.map((s, k) => {
    const out: number[] = [];
    for (let x = window.low; x <= window.high; x++) {
      const tone = inChord(k, x);
      if (!tone && !scale.has(pc(x))) continue;
      // 1박과 3박, 악구의 끝 음은 화음 음. 곡의 마지막 음은 으뜸음
      if (isLast && k === end) {
        if (pc(x) !== tonic) continue;
      } else if (!tone && (s.at % (EIGHTHS / 2) === 0 || k === end)) continue;
      out.push(x);
    }
    return out;
  });
  if (lists.some((l) => l.length === 0)) return undefined;

  const own = (k: number, x: number) => {
    const s = here[k]!;
    let cost = S.contour * Math.abs(x - s.aim);
    if (!inChord(k, x)) {
      cost += offBeat(s) ? S.offNonChord : S.weakNonChord;
      if (s.len >= 3) cost += S.longNonChord;
      if (s.len >= 2 && inChord(k, x - 1)) cost += S.avoidNote;
    }
    if (s.like !== undefined) cost += S.repeat * Math.abs(x - done[s.like]!);
    if (!isLast && k === end && pc(x) === tonic) cost += S.midTonic;
    return cost;
  };
  const step = (k: number, a: number, x: number) => {
    const wide = Math.abs(x - a) > 2;
    return leapCost(a, x) + (wide && !(inChord(k - 1, a) && inChord(k, x)) ? S.nonChordLeap : 0) + (wide && isLast && k === end ? S.finalStep : 0) + (here[k]!.third && Math.abs(x - a) > 5 ? S.tripletLeap : 0);
  };
  const turn = (z: number, a: number, x: number) => {
    let cost = 0;
    if (z === a && a === x) cost += S.threeSame;
    if (z === x && a !== x) cost += S.backAndForth;
    const recovers = Math.sign(x - a) === -Math.sign(a - z) && Math.abs(x - a) <= 2;
    if (Math.abs(a - z) >= 5 && !recovers) cost += S.noRecover;
    return cost;
  };

  // table[j][a]: 지금 음이 lists[k][j], 앞 음이 lists[k-1][a]인 길의 가장 적은 벌점 (첫 음은 앞이 없어 a = 0 하나)
  const before = done[from - 1];
  let table = lists[0]!.map((x) => [own(0, x) + (before !== undefined ? S.phraseLeap * leapCost(before, x) : 0)]);
  const backs: number[][][] = [];
  for (let k = 1; k < here.length; k++) {
    const [now, prev, older] = [lists[k]!, lists[k - 1]!, lists[k - 2]];
    const back: number[][] = now.map(() => new Array<number>(prev.length).fill(0));
    table = now.map((x, j) => {
      const base = own(k, x);
      return prev.map((a, i) => {
        const fixed = base + step(k, a, x);
        let best = Infinity;
        table[i]!.forEach((sum, z) => {
          const cost = sum + fixed + (older ? turn(older[z]!, a, x) : 0);
          if (cost < best - EPS) {
            best = cost;
            back[j]![i] = z;
          }
        });
        return best;
      });
    });
    backs.push(back);
  }
  let best = Infinity;
  let at: [number, number] = [0, 0];
  table.forEach((row, j) =>
    row.forEach((cost, a) => {
      if (cost < best - EPS) {
        best = cost;
        at = [j, a];
      }
    }),
  );
  const out = new Array<number>(here.length);
  let [j, a] = at;
  for (let k = end; k >= 0; k--) {
    out[k] = lists[k]![j]!;
    const z = k >= 1 ? backs[k - 1]![j]![a]! : 0;
    [j, a] = [a, z];
  }
  return out;
}

/** 변형 하나의 멜로디. 음역이 너무 좁아 만들 수 없으면 빈 목록 */
export function seedMelody(input: SeedInput, variant: number): Note[] {
  if (input.bars.length === 0) return [];
  const { shift, ...window } = windowOf(input.range);
  const { slots, phrases } = layOut(input, variant, S.center + shift);
  const pitches: number[] = [];
  for (const p of phrases) {
    const found = pitchesOf(slots, p, pitches, input, window);
    if (!found) return [];
    pitches.push(...found);
  }
  const quarter = rat(1, 4);
  const time = (bar: number, eighth: number, swing: SwingRatio | undefined): Rat => {
    const beat = add(rat(bar), mul(quarter, rat(Math.floor(eighth / 2))));
    return eighth % 2 === 0 ? beat : add(beat, swing ? swingOffset(quarter, swing) : rat(1, 8));
  };
  const spans = (swing: SwingRatio | undefined) =>
    slots.map((s) => {
      const start = time(s.bar, s.at, swing);
      if (s.third !== undefined) return { start: add(start, rat(s.third, 12)), dur: rat(1, 12) };
      return { start, dur: sub(time(s.bar, s.at + s.len, swing), start) };
    });
  const times = spans(input.swing);
  if ((input.swing || input.triplet) && input.canWrite && !times.every((t) => input.canWrite!(t.dur))) return seedMelody({ ...input, swing: undefined, triplet: false }, variant);
  const level = (v: number) => (input.volume ? Math.max(input.volume.min, Math.min(input.volume.max, v)) : v);
  return slots.map((s, i) => ({ id: "", ...times[i]!, pitch: pitches[i]!, vol: level(offBeat(s) && s.len <= 1 ? S.offVol : S.vol), tie: "none" }));
}

/** 후보 1번부터 count번까지. 앞의 후보와 음이 모두 같은 변형은 건너뛴다. 서로 다른 것이 모자라면 덜 나올 수 있다 */
export function seedCandidates(input: SeedInput, count: number): SeedCandidate[] {
  const out: SeedCandidate[] = [];
  const seen = new Set<string>();
  for (let variant = 0; out.length < count && variant < count * 6 + 12; variant++) {
    const notes = seedMelody(input, variant);
    if (notes.length === 0) break;
    const text = notes.map((n) => `${n.start.n}/${n.start.d} ${n.dur.n}/${n.dur.d} ${n.pitch}`).join();
    if (seen.has(text)) continue;
    seen.add(text);
    out.push({ number: out.length + 1, variant, notes });
  }
  return out;
}
