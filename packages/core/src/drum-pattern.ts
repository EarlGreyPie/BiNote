import type { Bar, MeterMap } from "./meter.js";
import { gameLengths, shortestLength } from "./note-length.js";
import { DRUM_PARTS, type DrumPart } from "./pc-drum.js";
import type { GameProfile } from "./profile.js";
import { add, cmp, div, eq, mul, rat, sub, toFloat, ZERO, type Rat } from "./rat.js";

/**
 * 드럼 무늬 넣기 (실험실 drumPattern)의 계산: 소리마다 한 줄인 칸에서 1마디나 2마디 무늬를 만들어 여러 마디에 펼치고, 트랙에 나누고, 음 길이를 정한다.
 * 곡에 넣는 일은 @mmlce/mml의 planDrumPattern이 악구 넣기(planPhrase)로 한다. 무작위가 없어 같은 무늬와 같은 선택이면 결과가 같다
 */

/** 줄마다 고르는 칸 길이: 16분음표, 8분음표, 8분 셋잇단 */
export const DRUM_CELLS = ["16", "8", "8t"] as const;
export type DrumCell = (typeof DRUM_CELLS)[number];
const CELL_LENGTH: Readonly<Record<DrumCell, Rat>> = { "16": rat(1, 16), "8": rat(1, 8), "8t": rat(1, 12) };
export const drumCellLength = (cell: DrumCell): Rat => CELL_LENGTH[cell];

/** 켠 칸의 볼륨: 약, 중, 강 (EarlGreyPie 2027-01-01. 들어 보고 고친다) */
export const DRUM_LEVELS = ["soft", "mid", "strong"] as const;
export type DrumLevel = (typeof DRUM_LEVELS)[number];
/** 켤 때의 볼륨(v). 값은 게임마다 GameProfile에서 정한다 */
export const drumVolume = (level: DrumLevel, profile: GameProfile): number => (level === "mid" ? profile.hitVolumes.medium : profile.hitVolumes[level]);

/** 켠 칸 하나: 무늬의 몇째 마디(0, 1)와 그 마디 안 자리 */
export interface DrumHit {
  readonly bar: 0 | 1;
  readonly at: Rat;
  readonly level: DrumLevel;
}
export interface DrumRow {
  readonly cell: DrumCell;
  readonly hits: readonly DrumHit[];
}
export interface DrumPattern {
  /** 무늬 길이(마디). 1이어도 둘째 마디의 칸은 지우지 않고 들고 있다 (다시 2로 바꾸면 돌아온다) */
  readonly bars: 1 | 2;
  /** 줄 이름(DrumLane.id) → 켠 칸 */
  readonly rows: Readonly<Record<string, DrumRow>>;
}
export const EMPTY_DRUM_PATTERN: DrumPattern = { bars: 1, rows: {} };
const EMPTY_ROW: DrumRow = { cell: "16", hits: [] };
export const drumRow = (pattern: DrumPattern, part: string): DrumRow => pattern.rows[part] ?? EMPTY_ROW;

/**
 * 줄 하나: 무늬 안에서 쓰는 이름과 치는 음. 드럼 키트는 부위마다 한 줄이다.
 * 어느 곡에 어떤 줄이 있는지는 @mmlce/mml의 drumBoard가 정하고, 여기의 계산은 받은 줄만 본다
 */
export interface DrumLane {
  readonly id: string;
  readonly pitch: number;
}
/** 드럼 키트의 줄. 높은 음이 위 (피아노롤과 같다) */
export const DRUM_KIT_LANES: readonly (DrumLane & { readonly id: DrumPart })[] = [...DRUM_PARTS].reverse().map((x) => ({ id: x.part, pitch: x.pitch }));
/** 먼저 보이는 줄 */
export const DRUM_FIRST_LANES: ReadonlySet<string> = new Set<DrumPart>(["ride", "crash", "closed-hat", "open-hat", "snare", "bass"]);
/** 한 번에 넣는 마디 수의 한도 */
export const DRUM_BARS_MAX = 512;

const divides = (length: Rat, step: Rat) => div(length, step).d === 1;
/** 이 길이의 마디에서 쓸 수 있는 칸 길이 (마디가 칸으로 나누어떨어지는 것) */
export const drumCellsFor = (bar: Rat): DrumCell[] => DRUM_CELLS.filter((c) => divides(bar, CELL_LENGTH[c]));
/** 이 마디에서 줄이 쓰는 칸 길이. 줄에 정한 것이 맞지 않으면 맞는 첫 것. 하나도 없으면 undefined */
export function drumCellIn(row: DrumRow, bar: Rat): DrumCell | undefined {
  const fits = drumCellsFor(bar);
  return fits.includes(row.cell) ? row.cell : fits[0];
}
/** 마디 안의 칸 자리 */
export function drumSteps(bar: Rat, cell: DrumCell): Rat[] {
  const n = div(bar, CELL_LENGTH[cell]);
  return Array.from({ length: Math.floor(n.n / n.d) }, (_, k) => mul(CELL_LENGTH[cell], rat(k)));
}

/** 이 길이의 마디에서 실제로 보이고 들어가는 칸. 짧은 마디 밖이거나 칸 자리에 맞지 않는 것은 들고만 있다 */
export function activeDrumHits(pattern: DrumPattern, part: string, bar: Rat): DrumHit[] {
  const row = drumRow(pattern, part);
  const cell = drumCellIn(row, bar);
  if (!cell) return [];
  return row.hits.filter((h) => h.bar < pattern.bars && cmp(h.at, bar) < 0 && divides(h.at, CELL_LENGTH[cell]));
}
export const drumHitAt = (row: DrumRow, bar: number, at: Rat): DrumHit | undefined => row.hits.find((h) => h.bar === bar && eq(h.at, at));
/** lanes 가운데 같은 시각에 켠 줄 */
export const drumPartsAt = (pattern: DrumPattern, lanes: readonly string[], length: Rat, bar: number, at: Rat): string[] =>
  lanes.filter((p) => activeDrumHits(pattern, p, length).some((h) => h.bar === bar && eq(h.at, at)));

const withRow = (pattern: DrumPattern, part: string, row: DrumRow): DrumPattern => ({ ...pattern, rows: { ...pattern.rows, [part]: row } });

/** 칸을 켤 때 볼 것: 마디 길이와, 트랙을 나눠 쓰는 줄들과 그 줄들이 한 번에 낼 수 있는 소리 수 */
export interface DrumRoom {
  readonly length: Rat;
  readonly lanes: readonly string[];
  readonly voices: number;
}

/**
 * 칸 하나를 level로 켜거나(볼륨 바꾸기도) undefined로 끈다. 같은 시각에 켠 소리가 voices개를 넘게 되면 undefined.
 * 칸 길이가 다른 줄끼리도 분수 자리가 같으면 같은 시각이다
 */
export function setDrumHit(pattern: DrumPattern, part: string, bar: 0 | 1, at: Rat, level: DrumLevel | undefined, o: DrumRoom): DrumPattern | undefined {
  const row = drumRow(pattern, part);
  const others = row.hits.filter((h) => !(h.bar === bar && eq(h.at, at)));
  if (level === undefined) return others.length === row.hits.length ? pattern : withRow(pattern, part, { ...row, hits: others });
  if (drumPartsAt(pattern, o.lanes, o.length, bar, at).filter((p) => p !== part).length >= o.voices) return undefined;
  return withRow(pattern, part, { ...row, hits: [...others, { bar, at, level }] });
}

/** 줄을 every칸마다(또는 준 박 자리마다) 채운다. 그 줄에 켠 칸은 지우고 새로 채우며, 한도에 걸린 칸은 건너뛰고 수를 센다 */
export function fillDrumRow(
  pattern: DrumPattern,
  part: string,
  every: number | readonly Rat[],
  level: DrumLevel,
  o: DrumRoom,
): { readonly pattern: DrumPattern; readonly skipped: number } {
  const row = drumRow(pattern, part);
  const cell = drumCellIn(row, o.length);
  if (!cell) return { pattern, skipped: 0 };
  const steps = drumSteps(o.length, cell);
  const spots = typeof every === "number" ? steps.filter((_, k) => k % every === 0) : steps.filter((s) => every.some((b) => eq(b, s)));
  let next = clearDrumRow(pattern, part);
  let skipped = 0;
  for (let bar = 0; bar < pattern.bars; bar++) {
    for (const at of spots) {
      const made = setDrumHit(next, part, bar as 0 | 1, at, level, o);
      if (made) next = made;
      else skipped++;
    }
  }
  return { pattern: next, skipped };
}
/** 보이는 마디의 칸만 지운다 (1마디로 줄여 둔 동안 둘째 마디는 그대로) */
export function clearDrumRow(pattern: DrumPattern, part: string): DrumPattern {
  const row = drumRow(pattern, part);
  return withRow(pattern, part, { ...row, hits: row.hits.filter((h) => h.bar >= pattern.bars) });
}
/** 칸 길이를 바꾼다. 새 칸 자리에 없는 켠 칸은 꺼지고 그 수를 센다 (보이지 않는 둘째 마디의 칸도 끄지만 세지 않는다) */
export function setDrumCell(pattern: DrumPattern, part: string, cell: DrumCell, length: Rat): { readonly pattern: DrumPattern; readonly dropped: number } {
  const row = drumRow(pattern, part);
  const hits = row.hits.filter((h) => divides(h.at, CELL_LENGTH[cell]));
  const next = withRow(pattern, part, { cell, hits });
  return { pattern: next, dropped: activeDrumHits(pattern, part, length).length - activeDrumHits(next, part, length).length };
}
/** 켠 칸의 볼륨을 모두 중으로 */
export function levelDrumPattern(pattern: DrumPattern): DrumPattern {
  return { ...pattern, rows: Object.fromEntries(Object.entries(pattern.rows).map(([part, row]) => [part, { ...row, hits: row.hits.map((h) => ({ ...h, level: "mid" as const })) }])) };
}

/** 저장 칸에서 읽은 값을 무늬로. 모르는 값은 버리고, 읽을 수 없으면 빈 무늬 */
export function readDrumPattern(value: unknown): DrumPattern {
  if (typeof value !== "object" || value === null) return EMPTY_DRUM_PATTERN;
  const { bars, rows } = value as { bars?: unknown; rows?: unknown };
  const out: Record<string, DrumRow> = {};
  if (typeof rows === "object" && rows !== null) {
    for (const [part, given] of Object.entries(rows).slice(0, 64)) {
      const row = given as { cell?: unknown; hits?: unknown } | null;
      if (!/^[a-z0-9#-]{1,40}$/.test(part) || typeof row !== "object" || row === null) continue;
      const cell = DRUM_CELLS.find((c) => c === row.cell) ?? "16";
      const hits = new Map<string, DrumHit>();
      for (const raw of Array.isArray(row.hits) ? row.hits.slice(0, 256) : []) {
        const h = raw as { bar?: unknown; at?: { n?: unknown; d?: unknown }; level?: unknown } | null;
        const level = DRUM_LEVELS.find((l) => l === h?.level);
        const { n, d } = h?.at ?? {};
        if (!level || (h?.bar !== 0 && h?.bar !== 1) || !Number.isSafeInteger(n) || !Number.isSafeInteger(d) || (n as number) < 0 || (d as number) < 1) continue;
        const at = rat(n as number, d as number);
        if (!divides(at, CELL_LENGTH[cell]) || at.n > at.d * 64) continue;
        hits.set(`${h.bar}|${at.n}/${at.d}`, { bar: h.bar, at, level });
      }
      out[part] = { cell, hits: [...hits.values()] };
    }
  }
  return { bars: bars === 2 ? 2 : 1, rows: out };
}

/** 넣을 곳: 시작 마디부터 박자와 길이가 같은 마디까지 */
export interface DrumPlace {
  readonly first: Bar;
  /** 실제로 넣는 마디 수와 끝 자리 */
  readonly bars: number;
  readonly from: Rat;
  readonly to: Rat;
  /** 커서가 못갖춘마디라 다음 마디부터 넣는다 */
  readonly afterPickup: boolean;
  /** 박자나 길이가 달라 멈춘 마디 */
  readonly stop: Bar | undefined;
}
export function drumPlace(meters: MeterMap, at: Rat, bars: number): DrumPlace {
  let first = meters.barAt(at);
  const afterPickup = first.number === 0;
  if (afterPickup) first = meters.barAt(first.end);
  const length = sub(first.end, first.start);
  const want = Math.min(DRUM_BARS_MAX, Math.max(1, Math.floor(bars)));
  let last = first;
  let count = 1;
  let stop: Bar | undefined;
  while (count < want) {
    const next = meters.barAt(last.end);
    if (next.sig.beats !== first.sig.beats || next.sig.unit !== first.sig.unit || !eq(sub(next.end, next.start), length)) {
      stop = next;
      break;
    }
    last = next;
    count++;
  }
  return { first, bars: count, from: first.start, to: last.end, afterPickup, stop };
}

/** 펼친 소리 하나 (구간 처음이 0) */
export interface DrumSound {
  readonly part: string;
  readonly pitch: number;
  readonly at: Rat;
  readonly vol: number;
  /** 그 줄의 칸 길이 */
  readonly cell: Rat;
}
/** 무늬를 bars마디만큼 펼친다. 2마디 무늬에 홀수를 주면 마지막은 무늬의 첫 마디다. 시각 순서, 같은 시각이면 위의 줄부터 */
export function spreadDrumPattern(pattern: DrumPattern, lanes: readonly DrumLane[], length: Rat, bars: number, profile: GameProfile): DrumSound[] {
  const one: DrumSound[][] = [[], []];
  for (const { id: part, pitch } of lanes) {
    const cell = drumCellIn(drumRow(pattern, part), length);
    if (cell) for (const h of activeDrumHits(pattern, part, length)) one[h.bar]!.push({ part, pitch, at: h.at, vol: drumVolume(h.level, profile), cell: CELL_LENGTH[cell] });
  }
  for (const list of one) list.sort((a, b) => cmp(a.at, b.at));
  const out: DrumSound[] = [];
  for (let k = 0; k < bars; k++) {
    const start = mul(length, rat(k));
    for (const s of one[k % pattern.bars]!) out.push({ ...s, at: add(start, s.at) });
  }
  return out;
}

/** 음 길이: 같은 트랙의 다음 소리까지, 또는 한 칸 */
export type DrumLength = "next" | "cell";
export interface DrumNote {
  readonly pitch: number;
  readonly start: Rat;
  readonly dur: Rat;
  readonly vol: number;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
/**
 * 한 트랙의 소리를 음으로. 드럼에서 &가 다시 치는지 몰라 &를 쓰지 않는다: 틈보다 길지 않은, 길이 하나로 적을 수 있는 가장 긴 값으로 하고 나머지는 쉼표로 둔다
 * (16분 5칸이면 4분음표와 16분쉼표). 나머지 쉼표도 적기 쉽게 무늬의 칸 격자 위에 있는 길이만 쓴다. 마지막 음은 end까지다
 */
export function drumNotes(sounds: readonly DrumSound[], end: Rat, mode: DrumLength, profile: GameProfile): DrumNote[] {
  const step = rat(1, [...sounds.map((s) => s.at), ...sounds.map((s) => s.cell), end].reduce((m, r) => (m / gcd(m, r.d)) * r.d, 1));
  const values = gameLengths(profile.length)
    .map((l) => l.value)
    .filter((v) => divides(v, step))
    .sort((a, b) => cmp(b, a));
  return sounds.map((s, k) => {
    const gap = sub(sounds[k + 1]?.at ?? end, s.at);
    const room = mode === "cell" && cmp(s.cell, gap) < 0 ? s.cell : gap;
    const dur = values.find((v) => cmp(v, room) <= 0) ?? (cmp(room, shortestLength(profile.length)) < 0 ? room : shortestLength(profile.length));
    return { pitch: s.pitch, start: s.at, dur, vol: s.vol };
  });
}

/** 트랙 자리: 구간 밖에 이미 적힌 글자 수와 한도. fresh면 새로 만들 트랙 */
export interface DrumSlot {
  readonly chars: number;
  readonly limit: number;
  readonly fresh: boolean;
}
export interface DrumSplit {
  /** 자리마다 들어갈 소리 (slots와 같은 차례) */
  readonly tracks: readonly (readonly DrumSound[])[];
  /** 같은 소리가 여러 트랙에 나뉘었다 */
  readonly divided: boolean;
}
/** 묶음 하나의 글자 수 어림 */
export type DrumCost = (sounds: readonly DrumSound[]) => number;

/** 줄이 이보다 많으면 모두 견주지 않고 하나씩 옮겨 보며 고친다 (묶음마다 출력기를 돌리므로) */
const SPLIT_ALL = 8;

/** 점수: 차례대로 작은 것이 낫다 */
type Score = readonly number[];
function better(a: Score, b: Score): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return false;
}

/** 묶음들을 자리에 놓는 가장 나은 방법. 새 트랙은 앞에서부터 쓴다 */
function placeGroups(sizes: readonly number[], slots: readonly DrumSlot[]): { readonly at: readonly number[]; readonly score: Score } | undefined {
  let best: { at: number[]; score: Score } | undefined;
  const at: number[] = [];
  const go = () => {
    if (at.length === sizes.length) {
      const fresh = slots.flatMap((s, i) => (s.fresh ? [at.includes(i)] : []));
      if (fresh.some((used, i) => used && i > 0 && !fresh[i - 1])) return;
      let over = 0;
      let fit = 0;
      sizes.forEach((c, g) => {
        const slot = slots[at[g]!]!;
        over += Math.max(0, slot.chars + c - slot.limit);
        fit -= c * slot.limit;
      });
      // 넘는 글자 수, 쓰는 트랙 수, 글자 수 합, 새 트랙 수, 긴 묶음이 한도가 큰 자리로, 높은 음의 묶음이 앞 자리로
      const score = [over, sizes.length, sizes.reduce((a, b) => a + b, 0), fresh.filter(Boolean).length, fit, ...at];
      if (!best || better(score, best.score)) best = { at: [...at], score };
      return;
    }
    for (let i = 0; i < slots.length; i++) {
      if (at.includes(i)) continue;
      at.push(i);
      go();
      at.pop();
    }
  };
  go();
  return best;
}

/**
 * 소리를 트랙에 나눈다. 같은 소리는 한 트랙에, 같은 시각의 소리는 다른 트랙에 둔다. 고르는 차례: 한도를 넘는 글자 수, 쓰는 트랙 수, 글자 수 합,
 * 위의 줄(높은 음)이 앞 트랙. 줄을 통째로 나눌 수 없으면 시각 순서대로, 그 소리를 두었던 트랙이 비어 있으면 거기에, 아니면 앞선 빈 트랙에 둔다.
 * 같은 시각의 소리가 자리보다 많으면 undefined
 */
export function splitDrumSounds(sounds: readonly DrumSound[], lanes: readonly DrumLane[], slots: readonly DrumSlot[], cost: DrumCost): DrumSplit | undefined {
  const times = new Map<string, string[]>();
  for (const s of sounds) times.set(`${s.at.n}/${s.at.d}`, [...(times.get(`${s.at.n}/${s.at.d}`) ?? []), s.part]);
  if ([...times.values()].some((list) => list.length > slots.length)) return undefined;
  const used = new Set(sounds.map((s) => s.part));
  const order = lanes.map((l) => l.id);
  const parts = order.filter((p) => used.has(p));
  if (parts.length === 0) return { tracks: slots.map(() => []), divided: false };
  const clash = new Set<string>();
  for (const list of times.values()) for (const a of list) for (const b of list) if (a !== b) clash.add(`${a}|${b}`);
  const collides = (group: readonly string[], p: string) => group.some((x) => clash.has(`${x}|${p}`));

  const sizes = new Map<string, number>();
  const sizeOf = (group: readonly string[]): number => {
    const key = group.join();
    let n = sizes.get(key);
    if (n === undefined) sizes.set(key, (n = cost(sounds.filter((s) => group.includes(s.part)))));
    return n;
  };
  interface Option { readonly groups: readonly (readonly string[])[]; readonly at: readonly number[]; readonly score: Score }
  const rate = (groups: readonly (readonly string[])[]): Option => {
    const placed = placeGroups(groups.map(sizeOf), slots)!;
    return { groups, ...placed };
  };

  let best: Option | undefined;
  const groups: string[][] = [];
  if (parts.length <= SPLIT_ALL) {
    const go = (k: number) => {
      if (k === parts.length) {
        const option = rate(groups.map((g) => [...g]));
        if (!best || better(option.score, best.score)) best = option;
        return;
      }
      const p = parts[k]!;
      for (const g of groups) {
        if (collides(g, p)) continue;
        g.push(p);
        go(k + 1);
        g.pop();
      }
      if (groups.length < slots.length) {
        groups.push([p]);
        go(k + 1);
        groups.pop();
      }
    };
    go(0);
  } else {
    // 되는 나눔 하나를 찾고, 줄 하나씩 다른 묶음으로 옮겨 나아지는 동안 되풀이한다
    const find = (k: number): boolean => {
      if (k === parts.length) return true;
      const p = parts[k]!;
      for (const g of groups) {
        if (collides(g, p)) continue;
        g.push(p);
        if (find(k + 1)) return true;
        g.pop();
      }
      if (groups.length >= slots.length) return false;
      groups.push([p]);
      if (find(k + 1)) return true;
      groups.pop();
      return false;
    };
    if (find(0)) {
      let now = rate(groups.map((g) => [...g]));
      for (;;) {
        let next: Option | undefined;
        for (const p of parts) {
          const home = now.groups.findIndex((g) => g.includes(p));
          for (let to = 0; to <= now.groups.length && to < slots.length; to++) {
            if (to === home || collides(now.groups[to] ?? [], p)) continue;
            const moved = [...now.groups, ...(to === now.groups.length ? [[]] : [])].map((g, i) => (i === home ? g.filter((x) => x !== p) : i === to ? order.filter((x) => x === p || g.includes(x)) : g));
            const option = rate(moved.filter((g) => g.length > 0));
            if (better(option.score, (next ?? now).score)) next = option;
          }
        }
        if (!next) break;
        now = next;
      }
      best = now;
    }
  }
  if (best) {
    const { groups: list, at } = best;
    return { tracks: slots.map((_, i) => (at.includes(i) ? sounds.filter((s) => list[at.indexOf(i)]!.includes(s.part)) : [])), divided: false };
  }

  // 줄을 통째로 나눌 수 없다 (줄 넷이 번갈아 셋씩 겹치는 등)
  const tracks: DrumSound[][] = slots.map(() => []);
  const last = new Map<string, number>();
  for (let i = 0; i < sounds.length; ) {
    let j = i;
    while (j < sounds.length && eq(sounds[j]!.at, sounds[i]!.at)) j++;
    const here = sounds.slice(i, j);
    const busy = new Set<number>();
    const put = (s: DrumSound, k: number) => (busy.add(k), tracks[k]!.push(s), last.set(s.part, k));
    const rest = here.filter((s) => {
      const k = last.get(s.part);
      if (k === undefined || busy.has(k)) return true;
      put(s, k);
      return false;
    });
    for (const s of rest) put(s, slots.findIndex((_, k) => !busy.has(k)));
    i = j;
  }
  // 글자가 가장 많은 묶음이 한도가 큰 자리로 간다
  const placed = placeGroups(tracks.map((list) => (list.length > 0 ? cost(list) : 0)), slots)!;
  return { tracks: slots.map((_, i) => tracks[placed.at.indexOf(i)]!), divided: true };
}

/** 한 마디에서 박이 시작하는 자리 (마디 처음이 0). 칸 사이 틈과 박마다 채우기에 쓴다 */
export function drumBeats(meters: MeterMap, bar: Bar): Rat[] {
  return meters.beats(bar.start, bar.end).map((b) => sub(b.start, bar.start));
}
/** 화면에서 자리를 견줄 때 쓰는 비율 (0부터 1) */
export const drumRatio = (at: Rat, length: Rat): number => toFloat(at) / toFloat(length);
