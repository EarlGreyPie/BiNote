import { add, cmp, div, rat, sub, toFloat, type Rat } from "./rat.js";
import type { Note, Song } from "./model.js";
import type { MadeRecord, MadeTool } from "./made.js";
import { positionToSeconds, secondsToWhole } from "./time.js";
import { tieChains } from "./note-edit.js";
import { heardOf, withHeard } from "./heard.js";
import { soundPlacer, sustainEnd, type PedalSpan } from "./pedal.js";

/**
 * 원곡에 길이 맞추기 (실험실 lengthFit, 설계_원곡에_길이_맞추기.md 5장). 원곡을 다시 받아 적은 음과 지금 악보의 음을 짝지어
 * 음 길이만 가져온다: 손 뗀 자리까지(hand)와, 그 위에 페달 울림까지(pedal). 결과만 계산하고 곡은 바꾸지 않는다.
 * 음 높이·시작·음 수·볼륨은 바꾸지 않는다. 받은 시각만 실수(초)이고 곡 안의 자리는 분수로 다룬다
 */

/** 시작 값. 실제 곡으로 맞추기 전의 값이라 한곳에 모아 둔다. 게임 한도(가장 짧은 길이)는 여기 두지 않고 GameProfile에서 받는다 */
export const LENGTH_FIT = {
  /** 구간 뒤로 더 보내는 소리(초). 구간 끝에서 울리던 음의 손 끝과 페달 끝까지 받으려는 것이다 */
  padAfter: 8,
  /** 받은 끝이 보낸 소리의 끝에서 이만큼(초) 안이면 잘린 것으로 보고 쓰지 않는다 */
  edge: 0.05,
  /** 같은 음으로 볼 시작 차이(초) */
  matchWindow: 0.12,
  /** 짝지은 음이 이보다 적으면 적용을 막는다 */
  minMatched: 0.6,
  /** 조를 옮겨 적은 악보로 볼 간격의 한도 (반음) */
  transposeMost: 24,
  /** 옮긴 간격의 짝이 다른 간격보다 이만큼(트랙 음 수에 견준 비율, 적어도 2음) 많아야 옮긴 것으로 본다 */
  transposeLead: 0.2,
  /** 이보다 작은 차이(지금 길이에 견준 비율)는 바꾸지 않는다 */
  small: rat(1, 5),
  /** 새 길이가 지금의 이 배를 넘거나 이 분의 1보다 짧으면 짝이 잘못된 것으로 보고 쓰지 않는다 */
  most: 4,
  /** 마디의 원곡 차이가 이보다 크면(초) 받기 전에 멈추고 템포부터 맞추게 한다 */
  drift: 0.1,
} as const;

/** 받은 음 하나. 모두 곡 시각(초, 원곡 어긋남을 뺀 것)이다 */
export interface ReceivedSound {
  readonly start: number;
  readonly pitch: number;
  /** 손을 뗀 시각 */
  readonly hand: number;
}

/** 원곡의 한 구간에서 받은 것 (모두 곡 시각, 초) */
export interface ReceivedLengths {
  readonly sounds: readonly ReceivedSound[];
  /** 페달을 밟은 구간 */
  readonly pedals: readonly { readonly down: number; readonly up: number }[];
  /** 보낸 소리가 잘린 끝. 원곡이 끝나는 자리까지 보냈으면 undefined (그 끝에 닿은 음은 잘린 것이 아니다) */
  readonly cut?: number | undefined;
}

/** 소리 하나 (& 사슬 하나) */
export interface FitSound {
  readonly trackId: string;
  readonly notes: readonly Note[];
  /** 다른 도구가 만든 음이라 짝을 찾지 않는다 (그 도구의 기록이 어긋나지 않게) */
  readonly technique: boolean;
}

/** 음 하나의 받은 끝 (곡 자리) */
export interface HeardEnd {
  readonly hand: Rat;
  /** 페달 울림이 끝나는 자리. 페달로 늘지 않으면 없다 */
  readonly pedal?: Rat;
  /** 손 끝이나 페달 끝이 보낸 소리의 끝에서 잘렸다 */
  readonly cut?: "hand" | "pedal";
}

export interface HeardMatch {
  /** 소리 첫 음의 id → 받은 끝 */
  readonly found: ReadonlyMap<string, HeardEnd>;
  /** 밟은 구간 (곡 자리) */
  readonly spans: readonly PedalSpan[];
  /** 짝을 찾은 음 / 짝을 찾으려 한 음 */
  readonly matched: number;
  readonly eligible: number;
  /** 옮겨 적은 것으로 본 트랙 → 반음 (받은 음 + 이 값 = 악보 음) */
  readonly transposed: ReadonlyMap<string, number>;
}

/** 두 길이의 결과 하나 */
export interface FitPlan {
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 길이가 바뀐 소리의 음 id */
  readonly ids: readonly string[];
  readonly longer: number;
  readonly shorter: number;
  /** 그대로 둘 소리 (다른 도구가 만든 음 포함) */
  readonly same: number;
  readonly unmatched: number;
  /** 차이가 너무 커서 뺀 소리 */
  readonly big: number;
  /** 받은 소리 끝에 닿아 뺀 소리 */
  readonly cut: number;
  /** 다음 음 때문에 덜 늘인 소리 */
  readonly clipped: number;
  /** 빈 트랙으로 옮길 소리 */
  readonly moved: number;
}

export interface LengthFit {
  readonly hand: FitPlan;
  /** 손 길이를 먼저 맞춘 곡에서 늘인 결과. changes는 처음 곡에 넣을 것(손 길이까지)이다 */
  readonly pedal: FitPlan;
  /** 손 길이를 맞춘 곡에서 페달로 늘인 소리의 음 id */
  readonly sustained: readonly string[];
  /** 페달 기록에 남길 밟은 구간 (가장 짧은 길이 칸에 맞춘 것) */
  readonly spans: readonly PedalSpan[];
}

export interface LengthFitOptions {
  readonly canWrite: (dur: Rat) => boolean;
  /** 게임의 가장 짧은 길이 */
  readonly shortest: Rat;
  readonly locked?: ReadonlySet<string> | undefined;
  /** 가장 짧은 쉼표보다 짧은 틈은 다음 음까지 잇는다 */
  readonly join: boolean;
  /** 페달로 늘일 자리가 없으면 빈 트랙으로 옮긴다 */
  readonly move: boolean;
  readonly fadeEnd?: ((trackId: string, pitch: number, start: Rat) => Rat | undefined) | undefined;
}

const TECHNIQUES: ReadonlySet<MadeTool> = new Set<MadeTool>(["arpeggio", "grace", "slide", "trill", "gate", "bend"]);
/** 받은 시각(실수)을 분수로 옮길 때의 칸. 가져오기(ANALYSIS_PPQ)와 같은 온음표 2^20칸이다 */
const FINE = 2 ** 20;
const NONE = -1;

const end = (n: { readonly start: Rat; readonly dur: Rat }) => add(n.start, n.dur);
const stopOf = (s: Pick<FitSound, "notes">) => end(s.notes[s.notes.length - 1]!);
const fine = (whole: number) => rat(Math.round(whole * FINE), FINE);
const minOf = (a: Rat, b: Rat) => (cmp(a, b) < 0 ? a : b);
const abs = (r: Rat) => (r.n < 0 ? rat(-r.n, r.d) : r);

/** 음에 겹쳐 쌓인 기록 가운데 주법을 만든 것이 있는지 (늘이기·페달 넣기를 주법 위에 했어도 찾는다) */
function techniqueNotes(song: Song): (n: Note) => boolean {
  const records = new Map<string, MadeRecord>((song.made ?? []).map((r) => [r.id, r]));
  if (records.size === 0) return () => false;
  const before = new Map<string, ReadonlyMap<string, Note>>();
  const beforeOf = (r: MadeRecord) => {
    let map = before.get(r.id);
    if (!map) before.set(r.id, (map = new Map(r.before.flatMap((g) => g.notes.map((n) => [n.id, n] as const)))));
    return map;
  };
  return (n) => {
    const seen = new Set<string>();
    for (let made = n.made; made !== undefined && !seen.has(made); ) {
      seen.add(made);
      const r = records.get(made);
      if (!r) return false;
      if (TECHNIQUES.has(r.tool)) return true;
      made = beforeOf(r).get(n.id)?.made;
    }
    return false;
  };
}

/** 고른 트랙에서 범위 [from, to) 안에 시작하는 소리 (잠긴 트랙은 뺀다) */
export function fitSounds(song: Song, range: readonly [Rat, Rat], tracks: ReadonlySet<string>, locked?: ReadonlySet<string>): FitSound[] {
  const technique = techniqueNotes(song);
  return song.tracks
    .filter((t) => tracks.has(t.id) && !locked?.has(t.id))
    .flatMap((t) =>
      tieChains(t.notes)
        .filter((c) => cmp(c[0]!.start, range[0]) >= 0 && cmp(c[0]!.start, range[1]) < 0)
        .map((notes) => ({ trackId: t.id, notes, technique: notes.some(technique) })),
    );
}

/** 같은 연주자가 같은 높이를 다시 치는 자리들 (& 뒷토막은 새로 치는 것이 아니다) */
function restrikes(song: Song): (trackId: string, pitch: number) => readonly Rat[] {
  const player = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  const at = new Map<string, Rat[]>();
  for (const t of song.tracks)
    for (const c of tieChains(t.notes)) {
      const key = `${t.playerId}:${c[0]!.pitch}`;
      const list = at.get(key);
      if (list) list.push(c[0]!.start);
      else at.set(key, [c[0]!.start]);
    }
  for (const list of at.values()) list.sort(cmp);
  return (trackId, pitch) => at.get(`${player.get(trackId)}:${pitch}`) ?? [];
}

/** 시작이 가까운 것부터 일대일로 잇는다. want[i]의 짝이 되는 받은 음 번호 (없으면 -1) */
function pairUp(want: readonly { readonly at: number; readonly pitch: number }[], got: readonly ReceivedSound[], shift: number): number[] {
  const byPitch = new Map<number, number[]>();
  got.forEach((g, i) => {
    const list = byPitch.get(g.pitch);
    if (list) list.push(i);
    else byPitch.set(g.pitch, [i]);
  });
  for (const list of byPitch.values()) list.sort((a, b) => got[a]!.start - got[b]!.start);
  const near: { readonly w: number; readonly g: number; readonly gap: number }[] = [];
  want.forEach((w, i) => {
    const list = byPitch.get(w.pitch) ?? [];
    for (let k = lowerBound(list, (g) => got[g]!.start - shift >= w.at - LENGTH_FIT.matchWindow); k < list.length; k++) {
      const gap = got[list[k]!]!.start - shift - w.at;
      if (gap > LENGTH_FIT.matchWindow) break;
      near.push({ w: i, g: list[k]!, gap: Math.abs(gap) });
    }
  });
  near.sort((a, b) => a.gap - b.gap || a.w - b.w || a.g - b.g);
  const out = want.map(() => NONE);
  const used = new Set<number>();
  for (const { w, g } of near) {
    if (out[w] !== NONE || used.has(g)) continue;
    out[w] = g;
    used.add(g);
  }
  return out;
}

function lowerBound<T>(list: readonly T[], ok: (x: T) => boolean): number {
  let [lo, hi] = [0, list.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ok(list[mid]!)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** 트랙 하나가 몇 반음 옮겨 적은 것인지. 짝이 뚜렷하게 많은 간격이 없으면 0 */
function transposition(want: readonly { readonly at: number; readonly pitch: number }[], got: readonly ReceivedSound[]): number {
  const count = (by: number) => pairUp(want.map((w) => ({ at: w.at, pitch: w.pitch - by })), got, 0).filter((g) => g !== NONE).length;
  let [best, most, second] = [0, NONE, NONE];
  for (let by = -LENGTH_FIT.transposeMost; by <= LENGTH_FIT.transposeMost; by++) {
    const n = count(by);
    if (n > most) [best, most, second] = [by, n, most];
    else if (n > second) second = n;
  }
  return most - second >= Math.max(2, want.length * LENGTH_FIT.transposeLead) ? best : 0;
}

/** 악보의 소리와 받은 음을 짝짓는다 */
export function matchReceived(song: Song, sounds: readonly FitSound[], received: ReceivedLengths): HeardMatch {
  const eligible = sounds.filter((s) => !s.technique);
  const at = eligible.map((s) => positionToSeconds(song.tempo, s.notes[0]!.start));
  const transposed = new Map<string, number>();
  for (const id of new Set(eligible.map((s) => s.trackId))) {
    const by = transposition(eligible.flatMap((s, i) => (s.trackId === id ? [{ at: at[i]!, pitch: s.notes[0]!.pitch }] : [])), received.sounds);
    if (by !== 0) transposed.set(id, by);
  }
  const want = eligible.map((s, i) => ({ at: at[i]!, pitch: s.notes[0]!.pitch - (transposed.get(s.trackId) ?? 0) }));
  let pairs = pairUp(want, received.sounds, 0);
  // 시작이 한쪽으로 고르게 밀려 있으면(원곡 어긋남이 조금 틀림) 가운데 값만큼 당겨 한 번 더 짝짓는다
  const gaps = pairs.flatMap((g, i) => (g === NONE ? [] : [received.sounds[g]!.start - want[i]!.at])).sort((a, b) => a - b);
  const shift = gaps.length === 0 ? 0 : gaps[gaps.length >> 1]!;
  if (shift !== 0) pairs = pairUp(want, received.sounds, shift);

  const place = (seconds: number) => fine(Math.max(0, secondsToWhole(song.tempo, seconds - shift)));
  const spans = received.pedals.map((p) => ({ down: place(p.down), up: place(p.up) })).filter((p) => cmp(p.down, p.up) < 0);
  const isCut = (seconds: number) => received.cut !== undefined && seconds >= received.cut - LENGTH_FIT.edge;
  const cutSpan = received.pedals.find((p) => isCut(p.up));
  const cutFrom = cutSpan && place(cutSpan.up);
  const again = restrikes(song);
  const found = new Map<string, HeardEnd>();
  pairs.forEach((g, i) => {
    if (g === NONE) return;
    const s = eligible[i]!;
    const head = s.notes[0]!;
    const sound = received.sounds[g]!;
    const hand = place(sound.hand);
    const pedal = sustainEnd(head.start, hand, again(s.trackId, head.pitch), spans);
    const cut = isCut(sound.hand) ? ("hand" as const) : pedal && cutFrom && cmp(pedal, cutFrom) >= 0 ? ("pedal" as const) : undefined;
    found.set(head.id, { hand, ...(pedal ? { pedal } : {}), ...(cut ? { cut } : {}) });
  });
  return { found, spans, matched: found.size, eligible: eligible.length, transposed };
}

/** 음에 보관된 길이로 (다시 받아 적지 않고). 밟은 구간은 음마다 손 끝부터 울림 끝까지를 모은 것이다 */
export function storedMatch(sounds: readonly FitSound[]): HeardMatch {
  const found = new Map<string, HeardEnd>();
  const eligible = sounds.filter((s) => !s.technique);
  const held: PedalSpan[] = [];
  for (const s of eligible) {
    const head = s.notes[0]!;
    const h = heardOf(head);
    if (!h) continue;
    const hand = add(head.start, h.hand);
    const pedal = h.pedal && add(head.start, h.pedal);
    found.set(head.id, { hand, ...(pedal ? { pedal } : {}) });
    if (pedal) held.push({ down: hand, up: pedal });
  }
  held.sort((a, b) => cmp(a.down, b.down));
  const spans: { down: Rat; up: Rat }[] = [];
  for (const h of held) {
    const last = spans[spans.length - 1];
    if (last && cmp(h.down, last.up) < 0) last.up = cmp(h.up, last.up) > 0 ? h.up : last.up;
    else spans.push({ ...h });
  }
  return { found, spans, matched: found.size, eligible: eligible.length, transposed: new Map() };
}

/** 받은 길이를 짝지은 음에 보관한다 (다음부터는 다시 받아 적지 않게). 끝이 잘린 음은 두고, 바뀐 트랙만 돌려준다 */
export function keepReceived(song: Song, match: HeardMatch): { readonly trackId: string; readonly notes: readonly Note[] }[] {
  return song.tracks.flatMap((t) => {
    let changed = false;
    const notes = t.notes.map((n) => {
      const h = match.found.get(n.id);
      if (!h || h.cut) return n;
      changed = true;
      return withHeard(n, sub(h.hand, n.start), h.pedal && sub(h.pedal, n.start));
    });
    return changed ? [{ trackId: t.id, notes }] : [];
  });
}

/** 이 음의 끝을 놓을 칸: 음의 자리와 길이가 셋잇단이면 셋잇단 칸, 아니면 두 배씩 나눈 칸. 가장 짧은 길이보다 잘지 않다 */
function cellOf(n: Note, shortest: Rat): Rat {
  let odd = 1;
  for (const d of [n.start.d, n.dur.d]) {
    let x = d;
    while (x % 2 === 0) x /= 2;
    if (odd % x !== 0) odd = x % odd === 0 ? x : odd * x;
  }
  const finest = toFloat(div(rat(1), shortest));
  if (odd > finest) return shortest;
  let d = odd;
  while (d * 2 <= finest) d *= 2;
  return rat(1, d);
}

/** 받은 끝에 가까운 순서로, 길이를 정확히 쓸 수 있는 끝들. next가 있으면 그 앞에서 끝나고 남는 쉼표도 쓸 수 있는 것만 */
function endsNear(last: Note, wanted: Rat, next: Rat | undefined, options: Pick<LengthFitOptions, "canWrite" | "shortest">): Rat[] {
  const cell = cellOf(last, options.shortest);
  const k = Math.floor(toFloat(div(sub(wanted, last.start), cell)));
  const out: Rat[] = [];
  for (let i = Math.max(1, k - 3); i <= k + 4; i++) out.push(add(last.start, rat(cell.n * i, cell.d)));
  if (next && !out.some((e) => cmp(e, next) === 0)) out.push(next);
  return out
    .filter((e) => {
      if (!options.canWrite(sub(e, last.start))) return false;
      if (!next) return true;
      const gap = sub(next, e);
      return gap.n === 0 || (gap.n > 0 && options.canWrite(gap));
    })
    .sort((a, b) => cmp(abs(sub(a, wanted)), abs(sub(b, wanted))));
}

interface HandEnd {
  readonly stop?: Rat;
  readonly why?: "big" | "same";
  readonly clipped: boolean;
}

/** 손 뗀 자리까지: 소리 하나의 새 끝 */
function handEnd(s: FitSound, hand: Rat, next: Rat | undefined, options: LengthFitOptions): HandEnd {
  const last = s.notes[s.notes.length - 1]!;
  const now = stopOf(s);
  const start = s.notes[0]!.start;
  const wanted = next ? minOf(hand, next) : hand;
  const clipped = !!next && cmp(sub(hand, next), options.shortest) >= 0;
  const [length, was] = [sub(wanted, start), sub(now, start)];
  if (cmp(length, rat(was.n * LENGTH_FIT.most, was.d)) > 0 || cmp(rat(length.n * LENGTH_FIT.most, length.d), was) < 0) return { why: "big", clipped: false };
  // 마지막 토막보다 앞에서 끝나면 토막을 지워야 해서 음 수가 달라진다
  if (cmp(wanted, last.start) <= 0) return { why: "big", clipped: false };
  // 가장 짧은 쉼표보다 짧은 틈은 적을 수 없다: 다음 음까지 잇는다 (차이가 작아도)
  if (options.join && next && cmp(sub(next, wanted), options.shortest) < 0 && options.canWrite(sub(next, last.start))) return cmp(next, now) === 0 ? { why: "same", clipped } : { stop: next, clipped };
  const moved = abs(sub(wanted, now));
  if (cmp(moved, options.shortest) < 0 || cmp(moved, rat(was.n * LENGTH_FIT.small.n, was.d * LENGTH_FIT.small.d)) < 0) return { why: "same", clipped: clipped && cmp(wanted, now) > 0 };
  const stop = endsNear(last, wanted, next, options)[0];
  return stop && cmp(stop, now) !== 0 ? { stop, clipped } : { why: "same", clipped };
}

/** 두 길이를 한 번에 계산한다. 페달 울림은 손 뗀 자리까지 맞춘 곡 위에 더한다 */
export function planLengthFit(song: Song, sounds: readonly FitSound[], match: HeardMatch, options: LengthFitOptions): LengthFit {
  const nextOf = new Map<string, Rat>();
  for (const id of new Set(sounds.map((s) => s.trackId))) {
    const chains = tieChains(song.tracks.find((t) => t.id === id)!.notes);
    chains.forEach((c, i) => {
      const next = chains[i + 1]?.[0]!.start;
      if (next && cmp(next, c[c.length - 1]!.start) > 0) nextOf.set(c[0]!.id, next);
    });
  }

  const hands = new Map<string, HandEnd>();
  const stops = new Map<string, Rat>();
  for (const s of sounds) {
    const head = s.notes[0]!.id;
    const h = match.found.get(head);
    if (s.technique || !h || h.cut === "hand") continue;
    const r = handEnd(s, h.hand, nextOf.get(head), options);
    hands.set(head, r);
    if (r.stop) stops.set(s.notes[s.notes.length - 1]!.id, r.stop);
  }
  const handSong: Song = {
    ...song,
    tracks: song.tracks.map((t) => (t.notes.some((n) => stops.has(n.id)) ? { ...t, notes: t.notes.map((n) => (stops.has(n.id) ? { ...n, dur: sub(stops.get(n.id)!, n.start), tie: "none" as const } : n)) } : t)),
  };

  // 페달 울림까지
  const placer = soundPlacer(handSong, { canWrite: options.canWrite, locked: options.locked, move: options.move });
  const again = restrikes(song);
  const sustained: string[] = [];
  const placedAs = new Map<string, "moved" | "clipped" | "same">();
  const order = [...sounds].sort((a, b) => cmp(a.notes[0]!.start, b.notes[0]!.start) || a.notes[0]!.pitch - b.notes[0]!.pitch);
  for (const s of order) {
    const head = s.notes[0]!;
    const h = match.found.get(head.id);
    if (s.technique || !h?.pedal || h.cut || hands.get(head.id)?.why === "big") continue;
    const last = s.notes[s.notes.length - 1]!;
    const chain = s.notes.map((n) => (stops.has(n.id) ? { ...n, dur: sub(stops.get(n.id)!, n.start), tie: "none" as const } : n));
    const now = end(chain[chain.length - 1]!);
    let wanted = h.pedal;
    const struck = again(s.trackId, head.pitch).find((at) => cmp(at, head.start) > 0 && cmp(at, now) >= 0);
    if (struck) wanted = minOf(wanted, struck);
    const fade = options.fadeEnd?.(s.trackId, head.pitch, head.start);
    if (fade) wanted = minOf(wanted, fade);
    if (cmp(sub(wanted, now), options.shortest) < 0) continue;
    const next = nextOf.get(head.id);
    // 다음 음 앞에서 끝나면 제자리에서, 남는 쉼표까지 쓸 수 있는 끝으로
    if (!next || cmp(sub(wanted, next), options.shortest) < 0) {
      const stop = endsNear(last, next ? minOf(wanted, next) : wanted, next, options).find((e) => cmp(e, now) > 0 && (!struck || cmp(e, struck) <= 0));
      if (stop && placer.stretch(s.trackId, chain, stop, true) === "same") {
        placedAs.set(head.id, "same");
        sustained.push(...s.notes.map((n) => n.id));
      }
      continue;
    }
    const ends = endsNear(last, wanted, undefined, options).filter((e) => cmp(e, next) > 0 && (!struck || cmp(e, struck) <= 0));
    let how = undefined as ReturnType<typeof placer.stretch>;
    for (const e of ends) if ((how = placer.stretch(s.trackId, chain, e, true))) break;
    how ??= placer.stretch(s.trackId, chain, ends[0] ?? next);
    placedAs.set(head.id, how === "moved" ? "moved" : "clipped");
    if (how) sustained.push(...s.notes.map((n) => n.id));
  }
  const pedalNotes = new Map(placer.changes().map((c) => [c.trackId, c.notes]));
  const pedalSong: Song = { ...handSong, tracks: handSong.tracks.map((t) => (pedalNotes.has(t.id) ? { ...t, notes: pedalNotes.get(t.id)! } : t)) };

  const plan = (after: Song, pedal: boolean): FitPlan => {
    const n = { longer: 0, shorter: 0, same: 0, unmatched: 0, big: 0, cut: 0, clipped: 0, moved: 0 };
    const ends = new Map(after.tracks.flatMap((t) => t.notes.map((x) => [x.id, end(x)] as const)));
    const ids: string[] = [];
    for (const s of sounds) {
      const head = s.notes[0]!.id;
      const h = match.found.get(head);
      const by = cmp(ends.get(s.notes[s.notes.length - 1]!.id)!, stopOf(s));
      const how = pedal ? placedAs.get(head) : undefined;
      if (how === "moved") n.moved++;
      if (how === "clipped" || (how !== "moved" && hands.get(head)?.clipped)) n.clipped++;
      if (by !== 0) ids.push(...s.notes.map((x) => x.id));
      if (s.technique) n.same++;
      else if (!h) n.unmatched++;
      else if (h.cut === "hand" || (pedal && h.cut)) n.cut++;
      else if (hands.get(head)?.why === "big") n.big++;
      else if (by === 0) n.same++;
      else n[by > 0 ? "longer" : "shorter"]++;
    }
    return { ...n, ids, changes: after.tracks.filter((t, i) => t.notes !== song.tracks[i]!.notes).map((t) => ({ trackId: t.id, notes: t.notes })) };
  };

  // 표시할 밟은 구간은 가장 짧은 길이 칸에 맞춘다 (받은 시각 그대로면 악보에 적을 수 없다)
  const cell = (r: Rat) => {
    const k = Math.round(toFloat(div(r, options.shortest)));
    return rat(options.shortest.n * k, options.shortest.d);
  };
  const grown = new Set(sustained);
  const used = order.filter((s) => grown.has(s.notes[0]!.id)).map((s) => match.found.get(s.notes[0]!.id)!);
  const spans = match.spans
    .filter((p) => used.some((h) => cmp(p.down, h.pedal!) < 0 && cmp(h.hand, p.up) < 0))
    .map((p) => ({ down: cell(p.down), up: cell(p.up) }))
    .filter((p) => cmp(p.down, p.up) < 0);
  return { hand: plan(handSong, false), pedal: plan(pedalSong, true), sustained, spans };
}
