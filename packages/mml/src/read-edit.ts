import { add, carryTabStrings, cmp, countOf, eq, gameAt, gameNotes, sub, textLimit, type LengthLimit, type Note, type Rat, type TempoEvent, type TrackText } from "@mmlce/core";
import { textMatches } from "./compare.js";
import { parseMml, type ParsedNote } from "./parser.js";
import { tempoTokens } from "./tempo-text.js";

/**
 * 글을 고쳐 곡에 적는 문 (readEdit). 이미 있는 트랙에 글에서 읽은 음을 적는 곳은 여기 하나다
 * (파일을 여는 읽기는 새 트랙을 만드는 것이라 따로다).
 *
 * 틱 셈 글(PC 마비노기)은 곡의 정확한 분수 음을 틱으로 옮겨 쓴 것이라, 글을 다시 읽으면 곡 값이 틱 값으로 굳는다.
 * 그래서 다시 읽지 않고 "고친 글자에 걸린 음"만 글에서 받는다.
 * 1. 옛 글의 음 토막을 곡 음과 차례로 맞춘다 (출처 표: 같은 높이로 &로 이은 토막들 = 곡 음 덩어리 하나).
 * 2. 옛 글과 새 글의 음 토막을 차례로 견줘(가장 긴 공통 부분) 글자·길이·높이·볼륨·이음이 같은 토막끼리 짝짓는다. 짝이 없는 토막이 고친 곳이다.
 * 3. 덩어리의 토막이 모두 짝이 있고, 모두 같은 만큼(D)만 밀렸고, 새 글에서도 한 덩어리면 손대지 않은 음이다:
 *    id와 정확한 길이를 그대로 두고 시작에 D만 더한다 (D는 틱의 배수라 게임 모양이 새 글과 정확히 맞는다).
 * 4. 나머지(손댄 음)만 글에서 읽은 값을 받는다. 손대지 않은 이웃과 맞닿은 자리는 이웃의 정확한 자리로 잇는다 (높이만 고친 음은 길이도 그대로).
 * 5. 결과의 게임 모양이 새 글을 읽은 것과 같은지 확인한다. 다르면 트랙 전체를 글에서 읽고 틱 값이 된 음 수를 돌려준다 (조용히 굳지 않는다).
 * 글에서 받은 음은 늘 새 id를 받는다 (편집 검사가 "같은 음이 틱으로 굳었다"와 "새로 쓴 음"을 가를 수 있게).
 * 분수 셈 글(모바일)은 다시 읽어도 잃는 것이 없어 글 그대로 읽는다 (지금과 같다).
 */

export interface ReadEditResult {
  /** 트랙의 새 음 (시작 자리 순) */
  readonly notes: Note[];
  /** 새 글의 템포 (곡 위치). 손대지 않은 t는 곡의 정확한 자리를 지킨다 */
  readonly tempo: TempoEvent[];
  /** 확인이 맞지 않아 트랙 전체를 글에서 읽었을 때, 틱 값이 된(틱 밖에 있던) 음 수. 그렇지 않으면 0 */
  readonly frozen: number;
}

export interface ReadEditInput {
  readonly trackId: string;
  /** 고치기 전에 보이던 글 (원문, 또는 곡에서 쓴 글). 셈은 after와 같다 */
  readonly before: TrackText;
  readonly after: TrackText;
  /** 트랙의 지금 음 (정확한 분수) */
  readonly notes: readonly Note[];
  /** 곡 템포 지도 (정확한 분수) */
  readonly tempo: readonly TempoEvent[];
  /** 곡 프로필의 길이 한도 (틱 말고 나머지 값) */
  readonly lengths: LengthLimit | undefined;
  /** 새 id를 만들 때 피할 id (곡 전체 음 id) */
  readonly taken?: ReadonlySet<string>;
}

interface Fragment extends ParsedNote {
  /** 곡 위치 (offset 더함) */
  readonly at: Rat;
}

/** 같은 높이로 &로 맞닿아 이은 토막 덩어리 (mergeTies와 같은 규칙). 정렬된 번호 목록들 */
function unitsOf<T extends { readonly start: Rat; readonly dur: Rat; readonly pitch: number; readonly tie: "none" | "next" }>(notes: readonly T[], order: readonly number[]): number[][] {
  const out: number[][] = [];
  for (const k of order) {
    const n = notes[k]!;
    const unit = out[out.length - 1];
    const prev = unit ? notes[unit[unit.length - 1]!]! : undefined;
    if (prev && prev.tie === "next" && eq(add(prev.start, prev.dur), n.start) && prev.pitch === n.pitch) unit!.push(k);
    else out.push([k]);
  }
  return out;
}

const byStart = <T extends { readonly start: Rat }>(notes: readonly T[]) => notes.map((_, k) => k).sort((a, b) => cmp(notes[a]!.start, notes[b]!.start) || a - b);

export function readEdit(input: ReadEditInput): ReadEditResult {
  const limit = textLimit(input.after, input.lengths);
  const shift = (r: Rat) => (input.after.offset ? add(r, input.after.offset) : r);
  const taken = new Set(input.taken ?? input.notes.map((n) => n.id));
  let counter = 0;
  const freshId = () => {
    let id: string;
    do id = `${input.trackId}.e${++counter}`;
    while (taken.has(id));
    taken.add(id);
    return id;
  };
  const parsedNew = parseMml(input.after.text, { lengths: limit });
  const fromText = (n: ParsedNote, id: string): Note => ({ id, start: shift(n.start), dur: n.dur, pitch: n.pitch, vol: n.vol, tie: n.tie });
  const newTempo = parsedNew.tempo.map((t) => ({ at: shift(t.at), bpm: t.bpm }));
  // 분수 셈 글은 다시 읽어도 굳을 것이 없다 (모바일: 지금처럼 글 그대로, id는 트랙 id + 순번)
  if (countOf(limit) === undefined) {
    return { notes: carryTabStrings(input.notes, parsedNew.notes.map((n, k) => fromText(n, `${input.trackId}.${k + 1}`))), tempo: newTempo, frozen: 0 };
  }
  const whole = (): ReadEditResult => {
    const notes = carryTabStrings(input.notes, parsedNew.notes.map((n) => fromText(n, freshId())));
    const frozen = input.notes.filter((n) => !eq(gameAt(n.start, limit), n.start) || !eq(gameAt(add(n.start, n.dur), limit), add(n.start, n.dur))).length;
    return { notes, tempo: newTempo, frozen };
  };
  const sameOffset = (input.before.offset === undefined && input.after.offset === undefined) || (input.before.offset !== undefined && input.after.offset !== undefined && eq(input.before.offset, input.after.offset));
  if (!sameOffset) return whole();
  const parsedOld = parseMml(input.before.text, { lengths: limit });

  // 1. 출처 표: 옛 글 토막 덩어리 ↔ 곡 음 덩어리 (차례로). 소리가 덩어리마다 같아야 맞춘 것으로 본다
  const exact = input.notes;
  const exactOrder = byStart(exact);
  const shaped = gameNotes(exact, limit).notes;
  const exactUnits = unitsOf(shaped, exactOrder);
  const oldFrags: Fragment[] = parsedOld.notes.map((n) => ({ ...n, at: shift(n.start) }));
  const oldOrder = byStart(oldFrags.map((f) => ({ ...f, start: f.at })));
  const oldUnits = unitsOf(oldFrags.map((f) => ({ ...f, start: f.at })), oldOrder);
  const unitSpan = (ks: readonly number[], notes: readonly { readonly start: Rat; readonly dur: Rat }[]) => {
    const first = notes[ks[0]!]!;
    const last = notes[ks[ks.length - 1]!]!;
    return { start: first.start, end: add(last.start, last.dur) };
  };
  const aligned =
    exactUnits.length === oldUnits.length &&
    exactUnits.every((eu, i) => {
      const a = unitSpan(eu, shaped);
      const b = unitSpan(oldUnits[i]!, oldFrags.map((f) => ({ start: f.at, dur: f.dur })));
      const head = shaped[eu[0]!]!;
      const oh = oldFrags[oldUnits[i]![0]!]!;
      return eq(a.start, b.start) && eq(a.end, b.end) && head.pitch === oh.pitch && head.vol === oh.vol;
    });
  if (!aligned) return whole();

  // 2. 고친 곳: 옛 글과 새 글의 음 토막을 차례로 견줘(가장 긴 공통 부분) 글자·길이·높이·볼륨·이음이 같은 토막끼리 짝짓는다.
  // 짝이 없는 토막이 고친 토막이다 (빈칸·주석·t만 고치면 모든 토막이 짝을 찾는다)
  const a = input.before.text;
  const b = input.after.text;
  const newFrags: Fragment[] = parsedNew.notes.map((n) => ({ ...n, at: shift(n.start) }));
  const key = (text: string, f: Fragment) => `${text.slice(f.span[0], f.span[1])}|${f.dur.n}/${f.dur.d}|${f.pitch}|${f.vol}|${f.tie}`;
  const pair = matchSequences(oldFrags.map((f) => key(a, f)), newFrags.map((f) => key(b, f)));
  const newOrder = byStart(newFrags.map((f) => ({ ...f, start: f.at })));
  const newUnits = unitsOf(newFrags.map((f) => ({ ...f, start: f.at })), newOrder);
  const unitOfNew = new Map<number, number>();
  newUnits.forEach((u, i) => u.forEach((k) => unitOfNew.set(k, i)));

  // 3. 손대지 않은 덩어리: 토막이 모두 짝이 있고, 모두 같은 D만큼 밀렸고(앞의 고친 곳이 길이를 바꾸면 D는 그만큼의 틱), 새 글에서도 한 덩어리다
  const kept = new Map<number, { unit: number; d: Rat }>(); // 새 덩어리 번호 → 옛(=곡) 덩어리 번호, 민 길이
  oldUnits.forEach((ou, i) => {
    const ks = ou.map((k) => pair.get(k));
    if (ks.some((k) => k === undefined)) return;
    const d = sub(newFrags[ks[0]!]!.at, oldFrags[ou[0]!]!.at);
    if (ou.some((k, j) => !eq(sub(newFrags[ks[j]!]!.at, oldFrags[k]!.at), d))) return;
    const nu = unitOfNew.get(ks[0]!)!;
    const mapped = new Set(ks as number[]);
    if (newUnits[nu]!.length !== mapped.size || !newUnits[nu]!.every((k) => mapped.has(k))) return;
    kept.set(nu, { unit: i, d });
  });

  // 손대지 않은 덩어리가 쓰는 옛 덩어리 (높이만 고친 덩어리가 같은 옛 덩어리를 두 번 쓰지 않게)
  const usedOld = new Set([...kept.values()].map((k) => k.unit));
  /** 새 덩어리 i 바로 앞의 손대지 않은 덩어리가 민 길이 (없으면 0) */
  const shiftBefore = (i: number): Rat => {
    for (let j = i - 1; j >= 0; j--) {
      const k = kept.get(j);
      if (k) return k.d;
    }
    return { n: 0, d: 1 };
  };
  /**
   * 새 덩어리 i(토막 번호 nu)가 옛 덩어리 하나와 시간 모양이 같고 높이·볼륨만 다르면, 그 곡 음의 정확한 시작·길이에 새 높이·볼륨을 준다.
   * 새 id를 받는다 (고친 음이다). 곡 음의 볼륨이 덩어리 안에서 서로 다르면 어느 것을 바꿨는지 몰라 이어받지 않는다
   */
  const sameTiming = (i: number, nu: readonly number[]): { notes: Note[]; kept: false; exactTime: true; start: Rat; end: Rat } | undefined => {
    const d = shiftBefore(i);
    const head = newFrags[nu[0]!]!;
    const oi = oldUnits.findIndex((ou, j) => {
      if (usedOld.has(j) || ou.length !== nu.length) return false;
      return ou.every((k, m) => {
        const o = oldFrags[k]!;
        const n = newFrags[nu[m]!]!;
        return eq(add(o.at, d), n.at) && eq(o.dur, n.dur) && o.tie === n.tie && n.vol === head.vol;
      });
    });
    if (oi < 0) return undefined;
    const src = exactUnits[oi]!.map((x) => exact[x]!);
    if (src.some((n) => n.vol !== src[0]!.vol)) return undefined;
    usedOld.add(oi);
    const notes: Note[] = src.map((n) => ({ id: freshId(), start: add(n.start, d), dur: n.dur, pitch: head.pitch, vol: head.vol, tie: n.tie }));
    const span = unitSpan(exactUnits[oi]!, exact);
    return { notes, kept: false, exactTime: true, start: add(span.start, d), end: add(span.end, d) };
  };

  // 4. 새 음: 손대지 않은 덩어리는 곡 음 그대로(시작 + D), 손댄 덩어리는 글 값. 손대지 않은 이웃과 맞닿은 자리는 이웃의 정확한 자리로
  const built: { notes: Note[]; kept: boolean; exactTime?: true; start: Rat; end: Rat }[] = newUnits.map((nu, i) => {
    const k = kept.get(i);
    if (k) {
      const notes = exactUnits[k.unit]!.map((x) => {
        const n = exact[x]!;
        return k.d.n === 0 ? n : { ...n, start: add(n.start, k.d) };
      });
      const span = unitSpan(exactUnits[k.unit]!, exact);
      return { notes, kept: true, start: add(span.start, k.d), end: add(span.end, k.d) };
    }
    // 높이·볼륨만 고친 덩어리: 시간 모양(토막 수·길이·이음·자리)이 옛 덩어리와 같으면 곡의 정확한 시간을 이어받는다
    const same = sameTiming(i, nu);
    if (same) return same;
    const notes = nu.map((x) => fromText(parsedNew.notes[x]!, freshId()));
    return { notes, kept: false, start: notes[0]!.start, end: add(notes[notes.length - 1]!.start, notes[notes.length - 1]!.dur) };
  });
  for (let i = 0; i < built.length; i++) {
    const u = built[i]!;
    if (u.kept || u.exactTime) continue;
    const first = u.notes[0]!;
    const last = u.notes[u.notes.length - 1]!;
    // 앞 이웃(손대지 않은 음)의 끝이 이 음 시작의 게임 모양이면 정확한 끝에서 시작한다
    const prev = built.slice(0, i).reverse().find((x) => x.kept && eq(gameAt(x.end, limit), first.start));
    const next = built.slice(i + 1).find((x) => x.kept && eq(gameAt(x.start, limit), add(last.start, last.dur)));
    const start = prev ? prev.end : first.start;
    const end = next ? next.start : add(last.start, last.dur);
    if (u.notes.length === 1) {
      if (cmp(end, start) > 0) u.notes[0] = { ...first, start, dur: sub(end, start) };
      continue;
    }
    const headEnd = add(first.start, first.dur);
    if (cmp(headEnd, start) > 0) u.notes[0] = { ...first, start, dur: sub(headEnd, start) };
    if (cmp(end, last.start) > 0) u.notes[u.notes.length - 1] = { ...last, dur: sub(end, last.start) };
  }
  const touchedOld = exact.filter((n) => !built.some((u) => u.kept && u.notes.some((m) => m.id === n.id)));
  const fresh = built.flatMap((u) => (u.kept ? [] : u.notes));
  const notes = [...built.flatMap((u) => (u.kept ? u.notes : [])), ...carryTabStrings(touchedOld, fresh)].sort((x, y) => cmp(x.start, y.start));

  // 템포: 옛 글과 짝이 있는 t는 옛 글 자리의 곡 템포(정확한 자리)에 민 만큼 더한 자리로. 짝은 빠르기와 글자로 찾는다
  const oldTempo = tempoTokens(input.before, parsedOld, input.lengths);
  const newTokens = tempoTokens(input.after, parsedNew, input.lengths);
  const tempoPair = matchSequences(oldTempo.map((t) => a.slice(t.span[0], t.span[1])), newTokens.map((t) => b.slice(t.span[0], t.span[1])));
  const back = new Map([...tempoPair].map(([o, n]) => [n, o]));
  const tempo = newTokens.map((e, j) => {
    const plain = { at: e.at, bpm: e.bpm };
    const o = back.get(j);
    if (o === undefined) return plain;
    const before = oldTempo[o]!;
    const m = input.tempo.find((x) => x.bpm === e.bpm && eq(gameAt(x.at, limit), before.at));
    return m ? { at: add(m.at, sub(e.at, before.at)), bpm: e.bpm } : plain;
  });

  // 5. 확인: 결과의 게임 모양이 새 글을 읽은 것과 같아야 한다
  const read = parsedNew.notes.map((n) => ({ ...n, start: shift(n.start) }));
  // (겹침도 여기서 걸린다: 손대지 않은 음의 정확한 끝이 손댄 음 시작보다 뒤면 게임 모양이 새 글과 달라진다)
  if (!textMatches(read, notes, limit)) return whole();
  return { notes, tempo, frozen: 0 };
}

/**
 * 두 열의 가장 긴 공통 부분으로 짝짓기 (옛 번호 → 새 번호). 앞뒤로 같은 부분은 바로 짝짓고 가운데만 표로 견준다
 */
function matchSequences(x: readonly string[], y: readonly string[]): Map<number, number> {
  const out = new Map<number, number>();
  let lo = 0;
  while (lo < x.length && lo < y.length && x[lo] === y[lo]) out.set(lo, lo), lo++;
  let hx = x.length;
  let hy = y.length;
  while (hx > lo && hy > lo && x[hx - 1] === y[hy - 1]) hx--, hy--, out.set(hx, hy);
  const n = hx - lo;
  const m = hy - lo;
  if (n === 0 || m === 0) return out;
  // 표가 너무 크면(아주 긴 글을 통째로 바꿈) 가운데는 짝짓지 않는다 (모두 고친 토막. 확인이 맞으면 그대로 글 값)
  if (n * m > 4_000_000) return out;
  const table = new Uint32Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * (m + 1) + j] = x[lo + i] === y[lo + j] ? table[(i + 1) * (m + 1) + j + 1]! + 1 : Math.max(table[(i + 1) * (m + 1) + j]!, table[i * (m + 1) + j + 1]!);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[lo + i] === y[lo + j]) {
      out.set(lo + i, lo + j);
      i++;
      j++;
    } else if (table[(i + 1) * (m + 1) + j]! >= table[i * (m + 1) + j + 1]!) i++;
    else j++;
  }
  return out;
}
