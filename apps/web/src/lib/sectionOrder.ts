import { add, barAt, barBeatAt, barBeatStart, barBounds, cmp, firstBarNumber, measureStart, meterAt, parseBarBeatList, pickupOf, positionToSeconds, rat, ratKey, songChordNames, songProfile, sub, toFloat, type NamedChord, type Rat, type Song } from "@mmlce/core";
import { holdsPickup, jointRest, measureTracks, planSectionOrder, songEndLine, songSections, type JointChoice, type JointSpan, type OrderPiece, type SectionOrderResult } from "@mmlce/mml";

/**
 * 구간 순서 바꾸기 창의 상태와 동작 (실험실 sectionOrder). 화면 없이 셈만 한다.
 *
 * 새 순서는 원본의 구간 [from, to) 조각을 늘어놓은 목록이다. 뺀 구간은 따로 적지 않고 "어느 조각에도 없는 자리"로 셈한다.
 * 그래서 조각을 자르거나 끝을 한 박 옮겨도 빠진 만큼이 저절로 뺀 구간이 된다. 상태는 바꾸지 않고 늘 새로 만든다
 */

const ZERO = rat(0);
const eq = (a: Rat, b: Rat) => cmp(a, b) === 0;
const later = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);
const sooner = (a: Rat, b: Rat) => (cmp(a, b) <= 0 ? a : b);

export type RestSize = "beat" | "half" | "bar";
export const REST_SIZES: readonly RestSize[] = ["beat", "half", "bar"];

/** 새 순서의 조각 하나: 원본 [from, to) */
export interface OrderItem {
  readonly uid: number;
  readonly from: Rat;
  readonly to: Rat;
  /** 이 조각 앞 연결 지점에 넣을 쉼. 앞 조각이 after일 때만 쓴다 (조각을 옮기면 저절로 없어진다) */
  readonly rest?: { readonly size: RestSize; readonly after: number } | undefined;
}

export interface OrderState {
  /** 구조 마커와 박자표가 달라졌는지 보는 열쇠. 다르면 기억한 순서를 쓰지 않는다 */
  readonly key: string;
  /** 구간이 시작하는 자리 (0부터 순서대로): 구조 마커와 창에서 나눈 자리 */
  readonly bounds: readonly Rat[];
  /** 곡이 끝나는 마디선 */
  readonly end: Rat;
  readonly items: readonly OrderItem[];
  readonly next: number;
}

/** 원본의 구간 [from, to) */
export interface Part {
  readonly from: Rat;
  readonly to: Rat;
}

/** 새 순서의 길이는 지금 곡의 이만큼까지, 조각 수는 이만큼까지 */
export const ORDER_LIMIT = { times: 4, pieces: 400 } as const;

function songKey(song: Song): string {
  return JSON.stringify([songSections(song).map((s) => [ratKey(s.from), ratKey(s.to), s.label ?? null]), song.timeSig.map((s) => [ratKey(s.at), s.beats, s.unit, !!s.pickup])]);
}

function partsOf(bounds: readonly Rat[], end: Rat): Part[] {
  return bounds.map((from, k) => ({ from, to: bounds[k + 1] ?? end }));
}

/** 구간을 지금 곡 순서대로 놓은 상태. cuts는 창에서 나눈 자리 */
export function freshOrder(song: Song, cuts: readonly Rat[] = []): OrderState {
  const bounds = songSections(song, cuts).map((s) => s.from);
  const end = songEndLine(song);
  const items = partsOf(bounds, end).map((p, k) => ({ uid: k + 1, ...p }));
  return { key: songKey(song), bounds, end, items, next: items.length + 1 };
}

/** 창을 다시 열 때: 구간이 그대로면 기억한 순서를 이어 쓴다 */
export function reopenOrder(song: Song, kept: OrderState | undefined): OrderState {
  return kept && kept.key === songKey(song) ? kept : freshOrder(song);
}

/** 지금 곡의 구간 (위 줄) */
export const sourceParts = (s: OrderState): Part[] => partsOf(s.bounds, s.end);

/** 두 조각이 원래 붙어 있던 자리에서 쉼 없이 만나는지. 아니면 새 연결 지점이다 */
export function joined(left: OrderItem, right: OrderItem): boolean {
  return eq(left.to, right.from) && restOf(left, right) === undefined;
}

export function restOf(left: OrderItem | undefined, right: OrderItem): RestSize | undefined {
  return left && right.rest?.after === left.uid ? right.rest.size : undefined;
}

/** 새 순서가 지금 곡과 같은지 (나누기만 한 것도 같다) */
export function sameOrder(s: OrderState): boolean {
  const first = s.items[0];
  const last = s.items.at(-1);
  return !!first && !!last && eq(first.from, ZERO) && eq(last.to, s.end) && s.items.every((x, k) => k === 0 || joined(s.items[k - 1]!, x));
}

/** 뺀 구간: 어느 조각에도 없는 자리를 구간 경계에서 나눈 것 */
export function removedParts(s: OrderState): Part[] {
  const used = [...s.items].sort((a, b) => cmp(a.from, b.from));
  const out: Part[] = [];
  const push = (from: Rat, to: Rat) => {
    for (const p of sourceParts(s)) {
      const a = later(p.from, from);
      const b = sooner(p.to, to);
      if (cmp(a, b) < 0) out.push({ from: a, to: b });
    }
  };
  let at = ZERO;
  for (const x of used) {
    if (cmp(at, x.from) < 0) push(at, x.from);
    at = later(at, x.to);
  }
  if (cmp(at, s.end) < 0) push(at, s.end);
  return out;
}

const indexOf = (s: OrderState, uid: number) => s.items.findIndex((x) => x.uid === uid);
/** 못갖춘마디가 든 조각은 맨 앞에만 둔다 */
export const pinned = (song: Song, item: Pick<Part, "from">) => holdsPickup(song, item);

/** 조각을 새 자리(그 조각을 뺀 목록의 to번째)로 옮긴다. 못갖춘마디가 든 조각은 움직이지 않고, 그 앞으로도 가지 않는다 */
export function moveTo(song: Song, s: OrderState, uid: number, to: number): OrderState {
  const from = indexOf(s, uid);
  const item = s.items[from];
  if (!item || pinned(song, item)) return s;
  const rest = s.items.filter((x) => x.uid !== uid);
  const place = Math.max(rest[0] && pinned(song, rest[0]) ? 1 : 0, Math.min(rest.length, to));
  if (place === from) return s;
  return { ...s, items: [...rest.slice(0, place), item, ...rest.slice(place)] };
}
export const canMove = (song: Song, s: OrderState, uid: number, step: -1 | 1) => moveBy(song, s, uid, step) !== s;
export function moveBy(song: Song, s: OrderState, uid: number, step: -1 | 1): OrderState {
  const k = indexOf(s, uid);
  return k < 0 ? s : moveTo(song, s, uid, k + step);
}

/** 한 번 더 넣어도 되는지: 못갖춘마디가 아니고 길이와 조각 수가 한도 안 */
export function canRepeat(song: Song, s: OrderState, uid: number): boolean {
  const item = s.items[indexOf(s, uid)];
  return !!item && !pinned(song, item) && fits(s, sub(item.to, item.from));
}
function fits(s: OrderState, more: Rat): boolean {
  const total = s.items.reduce((sum, x) => sum + toFloat(sub(x.to, x.from)), toFloat(more));
  return s.items.length < ORDER_LIMIT.pieces && total <= toFloat(s.end) * ORDER_LIMIT.times + 1e-9;
}
/** 바로 뒤에 한 번 더 넣는다 */
export function repeatItem(song: Song, s: OrderState, uid: number): OrderState {
  if (!canRepeat(song, s, uid)) return s;
  const k = indexOf(s, uid);
  const { from, to } = s.items[k]!;
  return { ...s, items: [...s.items.slice(0, k + 1), { uid: s.next, from, to }, ...s.items.slice(k + 1)], next: s.next + 1 };
}

export function dropItem(s: OrderState, uid: number): OrderState {
  return { ...s, items: s.items.filter((x) => x.uid !== uid) };
}

/** 뺀 구간을 원래 자리 가까이에 다시 넣는다. 잘려 나갔던 조각이면 그 조각에 이어 붙인다 */
export function putBack(song: Song, s: OrderState, part: Part): OrderState {
  const isBound = (at: Rat) => s.bounds.some((b) => eq(b, at));
  const items = [...s.items];
  let left = items.findIndex((x) => eq(x.to, part.from));
  let right = left >= 0 && items[left + 1] && eq(items[left + 1]!.from, part.to) ? left + 1 : left < 0 ? items.findIndex((x) => eq(x.from, part.to)) : -1;
  // 구간 가운데서 잘렸던 자리면 한 조각으로 되돌린다
  const glueLeft = left >= 0 && !isBound(part.from);
  const glueRight = right >= 0 && !isBound(part.to);
  if (glueLeft || glueRight) {
    const l = glueLeft ? items[left]! : undefined;
    const r = glueRight ? items[right]! : undefined;
    const merged: OrderItem = { uid: (l ?? r)!.uid, from: l?.from ?? part.from, to: r?.to ?? part.to, ...(l?.rest ? { rest: l.rest } : {}) };
    items.splice(l ? left : right, l && r ? 2 : 1, merged);
    return { ...s, items };
  }
  if (!fits(s, sub(part.to, part.from))) return s;
  const at = pinned(song, part) ? 0 : left >= 0 ? left + 1 : right >= 0 ? right : items.findIndex((x) => cmp(x.from, part.from) > 0);
  let place = at < 0 ? items.length : at;
  if (place === 0 && !pinned(song, part) && items[0] && pinned(song, items[0])) place = 1;
  items.splice(place, 0, { uid: s.next, from: part.from, to: part.to });
  return { ...s, items, next: s.next + 1 };
}

/** 자리마다 나눈다: 그 자리가 안에 든 조각을 둘로. only를 주면 그 조각만 */
export function splitAt(s: OrderState, places: readonly Rat[], only?: number): OrderState {
  const cuts = [...places].filter((p) => cmp(p, ZERO) > 0 && cmp(p, s.end) < 0).sort(cmp);
  let next = s.next;
  const items = s.items.flatMap((x): OrderItem[] => {
    if (only !== undefined && x.uid !== only) return [x];
    const inside = cuts.filter((c, k) => cmp(c, x.from) > 0 && cmp(c, x.to) < 0 && (k === 0 || !eq(c, cuts[k - 1]!)));
    if (inside.length === 0) return [x];
    return [x.from, ...inside].map((from, k) => ({ uid: k === 0 ? x.uid : next++, from, to: inside[k] ?? x.to, ...(k === 0 && x.rest ? { rest: x.rest } : {}) }));
  });
  // 뒤 조각이 가리키던 앞 조각은 이제 나눈 조각 가운데 마지막이다
  const last = new Map<number, number>();
  let owner: number | undefined;
  const old = new Set(s.items.map((x) => x.uid));
  for (const x of items) {
    if (old.has(x.uid)) owner = x.uid;
    if (owner !== undefined) last.set(owner, x.uid);
  }
  const bounds = [...s.bounds];
  for (const c of cuts) if (!bounds.some((b) => eq(b, c)) && (only === undefined || items.some((x) => eq(x.from, c)))) bounds.push(c);
  return { ...s, bounds: bounds.sort(cmp), items: items.map((x) => (x.rest ? { ...x, rest: { ...x.rest, after: last.get(x.rest.after) ?? x.rest.after } } : x)), next };
}

/** 곡 전체를 나눈다. 순서를 아직 바꾸지 않았으면 전에 나눈 자리를 이것으로 바꾸고, 바꾼 뒤면 그 위에 더 나눈다 */
export function divide(song: Song, s: OrderState, places: readonly Rat[]): OrderState {
  const next = sameOrder(s) ? freshOrder(song, places) : splitAt(s, places);
  return next.items.length > ORDER_LIMIT.pieces ? s : next;
}

/** N마디마다 나누는 자리 (첫 마디부터 센다. 못갖춘마디는 첫 구간에 넣는다) */
export function everyBars(song: Song, end: Rat, n: number): Rat[] {
  const out: Rat[] = [];
  if (!Number.isInteger(n) || n < 1) return out;
  for (let bar = 1 + n; ; bar += n) {
    const [at] = barBounds(song.timeSig, bar);
    if (cmp(at, end) >= 0) return out;
    out.push(at);
  }
}

/** 적은 자리("43, 84:3")를 읽는다. 박은 정수만. 읽지 못했거나 곡 안에 없는 자리가 있으면 undefined */
export function parsePlaces(song: Song, end: Rat, text: string): Rat[] | undefined {
  const list = parseBarBeatList(text);
  if (!list || /[-~–—〜～]/.test(text)) return undefined;
  const out: Rat[] = [];
  for (const r of list) {
    if (r.beat && r.beat.d !== 1) return undefined;
    const at = barBeatStart(song.timeSig, r.bar, r.beat ?? rat(1));
    if (!at || cmp(at, ZERO) <= 0 || cmp(at, end) >= 0) return undefined;
    out.push(at);
  }
  return out;
}

/** 창에서 나눈 자리가 있는지 (구조 마커가 아닌 경계) */
export function hasCuts(song: Song, s: OrderState): boolean {
  return s.bounds.length > songSections(song).length;
}
/** 처음 순서로. 나눈 자리는 남긴다 */
export function resetOrder(s: OrderState): OrderState {
  const items = sourceParts(s).map((p, k) => ({ uid: s.next + k, ...p }));
  return { ...s, items, next: s.next + items.length };
}

// ── 연결 지점 ──

/** 연결 지점(뒤 조각의 번호로 가리킨다)의 앞뒤 조각 */
export function jointItems(s: OrderState, right: number): readonly [OrderItem, OrderItem] | undefined {
  const k = indexOf(s, right);
  const l = s.items[k - 1];
  const r = s.items[k];
  return l && r && !joined(l, r) ? [l, r] : undefined;
}
/** 새로 생긴 연결 지점들 (뒤 조각의 번호) */
export const jointIds = (s: OrderState): number[] => s.items.filter((x, k) => k > 0 && !joined(s.items[k - 1]!, x)).map((x) => x.uid);

/** 연결 지점 앞뒤로 원래대로 이어진 부분. 추천은 이 안에서 더 자를 자리를 찾는다 */
export function jointSpan(s: OrderState, right: number): JointSpan | undefined {
  if (!jointItems(s, right)) return undefined;
  const k = indexOf(s, right);
  let a = k - 1;
  while (a > 0 && joined(s.items[a - 1]!, s.items[a]!)) a--;
  let b = k;
  while (b + 1 < s.items.length && joined(s.items[b]!, s.items[b + 1]!)) b++;
  return { left: { from: s.items[a]!.from, to: s.items[k - 1]!.to }, right: { from: s.items[k]!.from, to: s.items[b]!.to } };
}

/** 추천한 자리로 정한다: 앞 부분은 choice.left에서 끝나고 뒤 부분은 choice.right에서 시작한다. 연결 지점의 새 번호도 준다 */
export function takeChoice(s: OrderState, right: number, choice: Pick<JointChoice, "left" | "right">): { state: OrderState; right: number } {
  const span = jointSpan(s, right);
  const pair = jointItems(s, right);
  if (!span || !pair) return { state: s, right };
  const k = indexOf(s, right);
  let a = k - 1;
  while (a > 0 && cmp(s.items[a]!.from, choice.left) >= 0) a--;
  let b = k;
  while (b + 1 < s.items.length && cmp(s.items[b]!.to, choice.right) <= 0) b++;
  const left: OrderItem = { ...s.items[a]!, to: choice.left };
  const { rest: _rest, ...bare } = s.items[b]!;
  const size = restOf(pair[0], pair[1]);
  const start: OrderItem = { ...bare, from: choice.right, ...(size ? { rest: { size, after: left.uid } } : {}) };
  return { state: { ...s, items: [...s.items.slice(0, a), left, start, ...s.items.slice(b + 1)] }, right: start.uid };
}

export function setRest(s: OrderState, right: number, size: RestSize | undefined): OrderState {
  const k = indexOf(s, right);
  const left = s.items[k - 1];
  if (!left) return s;
  return { ...s, items: s.items.map((x) => (x.uid === right ? { uid: x.uid, from: x.from, to: x.to, ...(size ? { rest: { size, after: left.uid } } : {}) } : x)) };
}

/** 연결 지점의 한쪽(앞 조각의 끝, 뒤 조각의 처음)을 한 박 옮긴다. 옮길 수 없으면 undefined */
export function nudge(song: Song, s: OrderState, right: number, side: "left" | "right", step: -1 | 1): OrderState | undefined {
  const pair = jointItems(s, right);
  if (!pair) return undefined;
  const at = side === "left" ? pair[0].to : pair[1].from;
  // 앞으로 갈 때는 지나갈 박의 박자를 쓴다 (박자가 바뀌는 마디선에서)
  const beat = rat(1, step < 0 ? meterBefore(song, at) : meterAt(song.timeSig, at).unit);
  return shift(song, s, right, side, step < 0 ? sub(at, beat) : add(at, beat));
}
function meterBefore(song: Song, at: Rat): number {
  const sigs = [...song.timeSig].sort((a, b) => cmp(a.at, b.at)).filter((x) => cmp(x.at, at) < 0);
  return sigs.at(-1)?.unit ?? 4;
}
function shift(song: Song, s: OrderState, right: number, side: "left" | "right", at: Rat): OrderState | undefined {
  const pair = jointItems(s, right);
  if (!pair) return undefined;
  const [l, r] = pair;
  // 못갖춘마디는 맨 앞에만 둘 수 있어, 뒤 조각이 그 안까지 가지 않는다
  const floor = pickupOf(song.timeSig)?.length ?? ZERO;
  if (side === "left" ? cmp(at, l.from) <= 0 || cmp(at, s.end) > 0 : cmp(at, floor) < 0 || cmp(at, r.to) >= 0) return undefined;
  const uid = side === "left" ? l.uid : r.uid;
  return { ...s, items: s.items.map((x) => (x.uid !== uid ? x : side === "left" ? { ...x, to: at } : { ...x, from: at })) };
}
/** 마디선이 맞도록 뒤 조각을 by만큼 늦게 시작한다 */
export function alignJoint(song: Song, s: OrderState, right: number, by: Rat): OrderState | undefined {
  const pair = jointItems(s, right);
  return pair && shift(song, s, right, "right", add(pair[1].from, by));
}

// ── 이름과 자리 ──

export type PartName = { readonly label: string } | { readonly head: true } | { readonly bar: number; readonly beat?: number | undefined };

/**
 * 조각의 이름: 구조 마커 구간의 처음이나 그 구간이 잘린 것이면 마커 이름, 창에서 나눈 구간이면 마디 번호.
 * 첫 마커 앞 부분은 head("처음"), 구조 마커가 없는 곡의 구간은 모두 마디 번호다
 */
export function partName(song: Song, s: OrderState, from: Rat): PartName {
  const base = songSections(song);
  const markers = base.some((x) => x.label !== undefined);
  const start = [...s.bounds].reverse().find((b) => cmp(b, from) <= 0) ?? ZERO;
  const section = base.find((x) => eq(x.from, start));
  if (section?.label) return { label: section.label };
  if (markers && eq(from, ZERO)) return { head: true };
  const { bar, beat } = barBeatAt(song.timeSig, from);
  return { bar, ...(eq(measureStart(song.timeSig, from), from) ? {} : { beat }) };
}

/** 조각이 걸친 마디: 처음과 끝(그 마디까지). 마디 가운데서 시작하거나 끝나면 박까지 */
export function partRange(song: Song, part: Part): { readonly from: string; readonly to: string } {
  const sig = song.timeSig;
  const a = barBeatAt(sig, part.from);
  const onLine = (at: Rat) => eq(measureStart(sig, at), at);
  const from = onLine(part.from) ? String(a.bar) : `${a.bar}:${a.beat}`;
  if (onLine(part.to)) return { from, to: String(barAt(sig, part.to) - 1) };
  const last = barBeatAt(sig, sub(part.to, rat(1, meterBefore(song, part.to))));
  return { from, to: `${last.bar}:${last.beat}` };
}
export const rangeText = (r: { from: string; to: string }) => (r.from === r.to ? r.from : `${r.from}-${r.to}`);

export const partSeconds = (song: Song, part: Part) => positionToSeconds(song.tempo, part.to) - positionToSeconds(song.tempo, part.from);
export const partNotes = (song: Song, part: Part) => song.tracks.reduce((sum, t) => sum + t.notes.filter((n) => cmp(n.start, part.from) >= 0 && cmp(n.start, part.to) < 0).length, 0);

/** 색을 정하는 번호: 지금 곡의 몇째 구간에서 온 것인지 */
export function colorOf(s: OrderState, from: Rat): number {
  let k = 0;
  while (k + 1 < s.bounds.length && cmp(s.bounds[k + 1]!, from) <= 0) k++;
  return k;
}

// ── 계산으로 넘기기 ──

/** 계산에 넘길 조각들. name은 조각 이름을 글로 바꾼다 (화면 언어) */
export function orderPieces(song: Song, s: OrderState, name: (n: PartName) => string): OrderPiece[] {
  const marked = songSections(song).filter((x) => x.label !== undefined);
  return s.items.map((x, k): OrderPiece => {
    const before = s.items.slice(0, k);
    const copy = 1 + before.filter((o) => cmp(o.from, x.to) < 0 && cmp(x.from, o.to) < 0).length;
    const size = restOf(s.items[k - 1], x);
    const n = partName(song, s, x.from);
    return {
      from: x.from,
      to: x.to,
      // 구조 마커로 시작하는 조각은 그 마커가 함께 오고, 첫 마커 앞 부분이 맨 앞에 그대로 있으면 원래처럼 이름이 없다
      ...(marked.some((m) => eq(m.from, x.from)) || ("head" in n && k === 0) ? {} : { name: name(n) }),
      ...(copy > 1 ? { copy } : {}),
      ...(size ? { rest: jointRest(song, before.at(-1)!.to, size) } : {}),
    };
  });
}

/** 연결 지점 앞뒤 마디 (원본에서 앞 조각의 끝 bars마디, 뒤 조각의 처음 bars마디) */
export function aroundJoint(song: Song, span: JointSpan, left: Rat, right: Rat, bars = 2): readonly [Part, Part] {
  return [
    { from: later(span.left.from, barsBefore(song, left, bars)), to: left },
    { from: right, to: sooner(span.right.to, barsAfter(song, right, bars)) },
  ];
}
function barsBefore(song: Song, at: Rat, bars: number): Rat {
  const bar = barAt(song.timeSig, at) - (eq(measureStart(song.timeSig, at), at) ? 1 : 0);
  return barBounds(song.timeSig, Math.max(firstBarNumber(song.timeSig), bar - bars + 1))[0];
}
const barsAfter = (song: Song, at: Rat, bars: number) => barBounds(song.timeSig, barAt(song.timeSig, at) + bars - 1)[1];

/** 연결 지점 앞뒤 2마디만 이은 짧은 곡. 추천을 정하기 전에 들어 본다 */
export function jointExcerpt(song: Song, s: OrderState, right: number, choice?: Pick<JointChoice, "left" | "right">): Song | undefined {
  const span = jointSpan(s, right);
  const pair = jointItems(s, right);
  if (!span || !pair) return undefined;
  const [a, b] = aroundJoint(song, span, choice?.left ?? span.left.to, choice?.right ?? span.right.from);
  const size = restOf(pair[0], pair[1]);
  const plan = planSectionOrder(song, [a, { ...b, ...(size ? { rest: jointRest(song, a.to, size) } : {}) }]);
  return plan.ok ? plan.song : undefined;
}

export interface OrderRequest {
  readonly song: Song;
  readonly pieces: readonly OrderPiece[];
  /** 처음 한 번: 지금 곡의 글자 수와 화음 */
  readonly first: boolean;
}
export interface TrackChars {
  readonly id: string;
  readonly chars: number;
  readonly limit: number;
}
export interface OrderReply {
  readonly plan: SectionOrderResult;
  readonly after: readonly TrackChars[];
  readonly before?: readonly TrackChars[];
  readonly chords?: readonly NamedChord[];
}
/** 새 순서의 곡을 만들고 글자 수를 잰다 (웹 워커에서) */
export function workOrder(r: OrderRequest): OrderReply {
  const measure = (song: Song): TrackChars[] => [...measureTracks(song, songProfile(song))].map(([id, m]) => ({ id, chars: m.chars, limit: m.limit }));
  const plan = planSectionOrder(r.song, r.pieces);
  return { plan, after: plan.ok ? measure(plan.song) : [], ...(r.first ? { before: measure(r.song), chords: songChordNames(r.song) } : {}) };
}
