import { add, cmp, div, rat, sub, type Rat } from "./rat.js";
import { trackInstrument, type Note, type Song } from "./model.js";
import { measureStart, meterAt, meterGrid } from "./meter.js";
import { tieChains } from "./note-edit.js";

/**
 * 서스테인 페달 규칙 (가져오기·편집 도구 공통, 악상기호 설계 4.1·4.8).
 * 밟은 구간 [down, up) 안에서(밟은 자리 뒤, 떼는 자리 앞) 끝나는 음은 뗄 때까지, 또는 같은 높이를 다시 칠 때까지 늘인다.
 * 밟는 바로 그 자리에서 끝나는 음은 늘이지 않는다 (페달 바꿈 앞 화음이 깨끗이 끝나게).
 * end: 음 끝, again: 같은 높이를 다시 치는 자리들(시작 순). 늘일 끝을 돌려주고, 늘이지 않으면 undefined
 */
export function sustainEnd(start: Rat, end: Rat, again: readonly Rat[], spans: readonly PedalSpan[]): Rat | undefined {
  const span = spans.find((s) => cmp(s.down, end) < 0 && cmp(end, s.up) < 0);
  if (!span) return undefined;
  let stop = span.up;
  const next = again.find((at) => cmp(at, start) > 0 && cmp(at, end) >= 0);
  if (next && cmp(next, stop) < 0) stop = next;
  return cmp(stop, end) > 0 ? stop : undefined;
}

/** 밟은 구간 [down, up) */
export interface PedalSpan {
  readonly down: Rat;
  readonly up: Rat;
}

/**
 * 편집 도구 "페달 넣기" (실험실, 1.1.0-beta.9). 이미 있는 음에 나중에 서스테인을 건다 (마비컴포즈 강의 4장의 편법 1·2·3).
 * 게임에는 페달이 없어 음 길이로 굽는다. 결과만 계산하고 곡은 바꾸지 않는다 (만든 기록 tool "pedal"로 넣는다).
 * - 떼는 자리: 마디마다 / 반 마디마다 / 범위 끝 한 번 / 같은 줄(타브)을 다시 칠 때까지
 * - 늘일 음: 페달 구간마다 모두 / 맨 아래음과 맨 위음 / 맨 아래음만 (EarlGreyPie 방식: 베이스 쪽만 길게)
 * - 같은 트랙 다음 음과 겹치게 되면 같은 연주자의 빈 트랙으로 옮기고(강의 3번), 빈 트랙이 없으면 다음 음 앞까지만 늘인다
 * - 이미 들리지 않게 줄어든 뒤로는 늘이지 않는다 (fadeEnd, GameProfile.sampleDecay). 길이·쉼표는 출력기가 정확히 쓸 수 있는 것만
 * - &로 이은 사슬은 한 소리로 보고 마지막 토막을 늘인다. 음을 빼지 않는다
 */
export type PedalRelease = "bar" | "half" | "end" | "string";
export type PedalKeep = "all" | "outer" | "lowest";

export interface PedalOptions {
  readonly release: PedalRelease;
  readonly keep: PedalKeep;
  /** 페달을 거는 범위 [from, to). 페달은 from에서 밟고 늦어도 to에서 뗀다 */
  readonly range: readonly [Rat, Rat];
  /** 걸지 않을 트랙 (트랙 고르기에서 끈 줄) */
  readonly excluded?: ReadonlySet<string>;
  readonly locked?: ReadonlySet<string>;
  readonly canWrite: (dur: Rat) => boolean;
  /**
   * 이 음(트랙, 높이, 시작)이 가장 클 때보다 충분히 작아져 거의 들리지 않게 되는 자리 (곡 위치). 그 뒤로는 늘이지 않는다.
   * 모르면 undefined (제한 없음)
   */
  readonly fadeEnd?: (trackId: string, pitch: number, start: Rat) => Rat | undefined;
  /**
   * 타브 화면이 음에 놓은 줄 (음 id → 줄). 줄을 직접 고정하지 않은 음(tabString 없음)도 화면과 같은 줄로 본다.
   * 없으면 tabString만 쓴다
   */
  readonly strings?: ReadonlyMap<string, number> | undefined;
}

export interface PedalSkipped {
  readonly locked: number;
  /** 이미 뗄 자리까지 울리거나 그보다 김 (또는 다음 음과 붙어 있어 옮길 트랙도 없음) */
  readonly long: number;
  /** 늘여도 이미 거의 들리지 않을 자리 뒤라 늘이지 않음 */
  readonly faded: number;
  /** 늘인 길이나 남는 쉼표를 정확히 쓸 수 없음 */
  readonly unwritable: number;
}

export interface PedalResult {
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 늘인 소리 수 (& 사슬은 하나) */
  readonly made: number;
  /** 빈 트랙으로 옮겨 늘인 소리 수 */
  readonly moved: number;
  /** 다음 음 앞까지만 늘인 소리 수 (옮길 빈 트랙이 없음) */
  readonly partial: number;
  /** 늘인 소리의 음 id (적용 뒤 고른 음으로) */
  readonly ids: readonly string[];
  /** 밟은 구간 (표기·MusicXML 쓰기용으로 만든 기록에 남긴다). string이면 범위 하나 */
  readonly spans: readonly PedalSpan[];
  readonly skipped: PedalSkipped;
}

const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);

/** 떼는 자리로 나눈 밟은 구간들 (범위 안). string은 범위 전체 한 구간 */
export function pedalSpansOf(song: Pick<Song, "timeSig">, range: readonly [Rat, Rat], release: PedalRelease): PedalSpan[] {
  const [from, to] = range;
  if (cmp(to, from) <= 0) return [];
  const cuts: Rat[] = [];
  if (release === "bar" || release === "half") {
    let bar = measureStart(song.timeSig, from);
    while (cmp(bar, to) < 0) {
      const { measure } = meterGrid(meterAt(song.timeSig, bar));
      // 박자가 마디 중간에 바뀌어도 다음 마디 시작을 넘지 않게
      const next = measureStart(song.timeSig, add(bar, measure));
      const nextBar = cmp(next, bar) > 0 ? next : add(bar, measure);
      if (cmp(bar, from) > 0) cuts.push(bar);
      if (release === "half") {
        const mid = add(bar, div(sub(nextBar, bar), rat(2)));
        if (cmp(mid, from) > 0 && cmp(mid, to) < 0) cuts.push(mid);
      }
      bar = nextBar;
    }
  }
  const points = [from, ...cuts, to];
  const spans: PedalSpan[] = [];
  for (let i = 0; i + 1 < points.length; i++) if (cmp(points[i + 1]!, points[i]!) > 0) spans.push({ down: points[i]!, up: points[i + 1]! });
  return spans;
}

interface Chain {
  readonly trackId: string;
  readonly notes: Note[];
  readonly start: Rat;
  readonly end: Rat;
  readonly pitch: number;
  readonly string: number | undefined;
}

export function planPedal(song: Song, picked: readonly Note[], options: PedalOptions): PedalResult {
  const skipped = { locked: 0, long: 0, faded: 0, unwritable: 0 };
  const [from, to] = options.range;
  const spans = options.release === "string" ? (cmp(to, from) > 0 ? [{ down: from, up: to }] : []) : pedalSpansOf(song, options.range, options.release);
  const pickedIds = new Set(picked.map((n) => n.id));
  // 음의 줄: 직접 고정한 줄, 없으면 타브 화면의 자동 배정 (Codex 지적: 화면과 같은 줄로 판정)
  const stringOf = (n: Note) => n.tabString ?? options.strings?.get(n.id);
  const playerOf = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  const instrumentKey = (trackId: string) => {
    const tr = song.tracks.find((t) => t.id === trackId)!;
    const ref = trackInstrument(song, tr);
    return `${ref.canonical}|${ref.packId ?? ""}|${ref.program ?? ""}`;
  };
  // 고친 뒤의 트랙 음 (옮기고 늘이면서 바뀐다)
  const lanes = new Map(song.tracks.map((t) => [t.id, [...t.notes].sort((a, b) => cmp(a.start, b.start))]));
  const touched = new Set<string>();

  // 고른 소리 (& 사슬 하나 = 소리 하나). 범위 안에서 시작한 것만
  const chains: Chain[] = [];
  for (const tr of song.tracks) {
    if (!tr.notes.some((n) => pickedIds.has(n.id))) continue;
    if (options.excluded?.has(tr.id)) continue;
    const own = tieChains(tr.notes).filter((c) => c.some((n) => pickedIds.has(n.id)) && cmp(c[0]!.start, from) >= 0 && cmp(c[0]!.start, to) < 0);
    if (options.locked?.has(tr.id)) {
      skipped.locked += own.length;
      continue;
    }
    for (const c of own) chains.push({ trackId: tr.id, notes: c, start: c[0]!.start, end: end(c[c.length - 1]!), pitch: c[0]!.pitch, string: stringOf(c[c.length - 1]!) ?? stringOf(c[0]!) });
  }

  // 늘일 소리 고르기: 페달 구간마다(줄 모드는 같은 자리 화음마다) 맨 아래·맨 위
  const groupOf = (c: Chain) => (options.release === "string" ? `${c.start.n}/${c.start.d}` : String(spans.findIndex((s) => cmp(s.down, c.start) <= 0 && cmp(c.start, s.up) < 0)));
  const groups = new Map<string, Chain[]>();
  for (const c of chains) {
    const key = groupOf(c);
    const list = groups.get(key) ?? [];
    list.push(c);
    groups.set(key, list);
  }
  const chosen: Chain[] = [];
  for (const list of groups.values()) {
    const low = Math.min(...list.map((c) => c.pitch));
    const high = Math.max(...list.map((c) => c.pitch));
    for (const c of list) if (options.keep === "all" || c.pitch === low || (options.keep === "outer" && c.pitch === high)) chosen.push(c);
  }
  chosen.sort((a, b) => cmp(a.start, b.start) || a.pitch - b.pitch);

  // 같은 높이를 다시 치는 자리 (같은 연주자 모든 트랙): 그 자리에서 앞 소리가 끝난다
  const againOf = (player: string, pitch: number) =>
    song.tracks
      .filter((t) => t.playerId === player)
      .flatMap((t) => t.notes.filter((n) => n.pitch === pitch).map((n) => n.start))
      .sort(cmp);
  // 같은 줄을 다시 치는 자리 (줄 모드)
  // &로 이어진 뒷토막은 새로 치는 것이 아니다 (Codex 지적: 사슬 자신의 둘째 토막을 다음 타격으로 보던 것)
  const tiedOn = new Set(song.tracks.flatMap((t) => tieChains(t.notes).flatMap((c) => c.slice(1).map((n) => n.id))));
  const stringAgain = (player: string, string: number, after: Rat) =>
    song.tracks
      .filter((t) => t.playerId === player)
      .flatMap((t) => t.notes.filter((n) => !tiedOn.has(n.id) && stringOf(n) === string && cmp(n.start, after) > 0).map((n) => n.start))
      .sort(cmp)[0];

  /** 트랙에서 [start, stop)이 비었고 앞뒤 쉼표를 쓸 수 있는지 (그 사슬 자신은 빼고) */
  const fits = (lane: readonly Note[], skip: ReadonlySet<string>, start: Rat, stop: Rat): boolean => {
    let before: Rat | undefined;
    let after: Rat | undefined;
    for (const n of lane) {
      if (skip.has(n.id)) continue;
      if (cmp(n.start, stop) < 0 && cmp(end(n), start) > 0) return false;
      if (cmp(end(n), start) <= 0 && (!before || cmp(end(n), before) > 0)) before = end(n);
      if (cmp(n.start, stop) >= 0 && (!after || cmp(n.start, after) < 0)) after = n.start;
    }
    const gapOk = (g: Rat) => g.n === 0 || options.canWrite(g);
    return (!before || gapOk(sub(start, before))) && (!after || gapOk(sub(after, stop)));
  };

  const ids: string[] = [];
  let made = 0;
  let moved = 0;
  let partial = 0;
  for (const c of chosen) {
    const player = playerOf.get(c.trackId)!;
    let target: Rat | undefined;
    if (options.release === "string" && c.string !== undefined) {
      const next = stringAgain(player, c.string, c.start);
      const stop = next && cmp(next, to) < 0 ? next : to;
      target = cmp(stop, c.end) > 0 ? stop : undefined;
    } else target = sustainEnd(c.start, c.end, againOf(player, c.pitch), spans);
    if (!target) {
      skipped.long++;
      continue;
    }
    const fade = options.fadeEnd?.(c.trackId, c.notes[c.notes.length - 1]!.pitch, c.start);
    if (fade && cmp(fade, target) < 0) {
      if (cmp(fade, c.end) <= 0) {
        skipped.faded++;
        continue;
      }
      target = fade;
    }
    const last = c.notes[c.notes.length - 1]!;
    const own = new Set(c.notes.map((n) => n.id));
    // 늘인 끝이 쓸 수 있는 길이가 되도록: 안 되면 이 소리는 건너뛴다
    const extend = (stop: Rat) => (options.canWrite(sub(stop, last.start)) ? stop : undefined);
    const lane = lanes.get(c.trackId)!;
    let placed: { trackId: string; stop: Rat } | undefined;
    let wanted = extend(target);
    if (!wanted && fade && cmp(fade, target) === 0) {
      // 줄어듦 한도로 자른 끝이 쓸 수 없는 길이면 원래 끝은 두고 넘어간다
      skipped.faded++;
      continue;
    }
    if (!wanted) {
      skipped.unwritable++;
      continue;
    }
    if (fits(lane, own, c.start, wanted)) placed = { trackId: c.trackId, stop: wanted };
    else {
      // 같은 연주자의 다른 트랙 가운데 그 자리가 빈 트랙 (잠긴 트랙은 빼고, 앞 트랙부터)
      // 트랙 악기가 따로 있으면 들리는 악기가 같은 트랙으로만 (Codex 지적: 옮기면 그 음의 악기가 바뀐다)
      // 끄기·솔로도 같은 트랙으로만 (Codex 지적: 꺼진 트랙으로 옮기면 들리던 음이 재생에서 사라진다)
      const sound = instrumentKey(c.trackId);
      const src = song.tracks.find((t) => t.id === c.trackId)!;
      const free = song.tracks.find(
        (t) => t.id !== c.trackId && t.playerId === player && instrumentKey(t.id) === sound && t.mute === src.mute && t.solo === src.solo && !options.locked?.has(t.id) && fits(lanes.get(t.id)!, own, c.start, wanted!),
      );
      if (free) {
        placed = { trackId: free.id, stop: wanted };
        moved++;
      } else {
        // 옮길 데가 없으면 같은 트랙 다음 음 앞까지만
        // 늘인 끝은 계산한 끝(범위 끝·떼는 자리·줄어듦 한도)을 넘지 않는다 (Codex 지적: 남는 쉼표를 못 써 여기로 오면
        // 다음 음이 그 끝보다 뒤일 수 있다). 다음 음이 그 끝 뒤면 늘일 자리가 없다
        const next = lane.find((n) => !own.has(n.id) && cmp(n.start, c.end) >= 0);
        const stop = next && cmp(next.start, wanted) < 0 ? extend(next.start) : undefined;
        if (!next || !stop || cmp(stop, c.end) <= 0 || cmp(stop, wanted) > 0) {
          skipped.long++;
          continue;
        }
        placed = { trackId: c.trackId, stop };
        partial++;
      }
    }
    const grown = c.notes.map((n) => (n.id === last.id ? { ...n, dur: sub(placed!.stop, n.start) } : n));
    if (placed.trackId === c.trackId) {
      lanes.set(c.trackId, lane.map((n) => (n.id === last.id ? grown[grown.length - 1]! : n)));
    } else {
      lanes.set(c.trackId, lane.filter((n) => !own.has(n.id)));
      lanes.set(placed.trackId, [...lanes.get(placed.trackId)!, ...grown].sort((a, b) => cmp(a.start, b.start)));
      touched.add(placed.trackId);
    }
    touched.add(c.trackId);
    ids.push(...c.notes.map((n) => n.id));
    made++;
  }
  const changes = song.tracks.filter((t) => touched.has(t.id)).map((t) => ({ trackId: t.id, notes: lanes.get(t.id)! }));
  return { changes, made, moved, partial, ids, spans, skipped };
}

/** 만든 기록에 남길 밟은 구간 (분수 글 "n/d") */
export function pedalSpansText(spans: readonly PedalSpan[]): [string, string][] {
  return spans.map((s) => [`${s.down.n}/${s.down.d}`, `${s.up.n}/${s.up.d}`]);
}

/** 범위 [from, to)를 음들이 걸친 범위로 (고른 음 범위 등). 음이 없으면 undefined */
export function notesRange(notes: readonly Note[]): [Rat, Rat] | undefined {
  if (notes.length === 0) return undefined;
  let from = notes[0]!.start;
  let to = end(notes[0]!);
  for (const n of notes) {
    if (cmp(n.start, from) < 0) from = n.start;
    if (cmp(end(n), to) > 0) to = end(n);
  }
  return [from, to];
}

/** 그릴 페달 표시 하나 (만든 기록 tool "pedal" 하나) */
export interface PedalMark {
  readonly record: string;
  /** 지금 이 기록의 음이 있는 트랙 (곡 트랙 순서) */
  readonly trackIds: readonly string[];
  /** 밟은 구간. 만든 음이 모두 같은 만큼 옮겨졌으면(곡 앞에 마디 넣기 등) 그만큼 옮긴 자리 */
  readonly spans: readonly PedalSpan[];
  /** 타브에서 만들었나 (타브 쪽 이름 "울리게 두기") */
  readonly tab: boolean;
  /** 곡 전체에 걸었나 (타브는 let ring throughout 한 번) */
  readonly throughout: boolean;
  /** 만든 뒤 음을 손대 기록과 어긋남 (흐리게 그린다) */
  readonly edited: boolean;
}

const ratText = (v: unknown): Rat | undefined => {
  if (typeof v !== "string") return undefined;
  const m = /^(-?\d+)\/(\d+)$/.exec(v);
  return m && Number(m[2]) > 0 ? rat(Number(m[1]), Number(m[2])) : undefined;
};

/**
 * 곡의 페달 표시 (악상기호 설계 7.1 G-2). 만든 기록에서 읽기만 한다: 곡에 새 기호 목록을 두지 않는다.
 * 기록이 남긴 구간(options.spans)을 쓰고, 만든 음이 모두 같은 시간만큼 옮겨졌으면 구간도 그만큼 옮긴다.
 * 만든 음을 하나라도 다르게 고쳤으면(길이·높이·자리) edited. 기록의 음이 곡에 하나도 없으면 그리지 않는다
 */
export function pedalMarks(song: Song): PedalMark[] {
  const out: PedalMark[] = [];
  for (const r of song.made ?? []) {
    if (r.tool !== "pedal") continue;
    const o = (r.options && typeof r.options === "object" ? r.options : {}) as Record<string, unknown>;
    const raw = Array.isArray(o["spans"]) ? o["spans"] : [];
    const spans0: PedalSpan[] = [];
    for (const s of raw) {
      if (!Array.isArray(s)) continue;
      const down = ratText(s[0]);
      const up = ratText(s[1]);
      if (down && up && cmp(down, up) < 0) spans0.push({ down, up });
    }
    if (spans0.length === 0) continue;
    const trackIds = song.tracks.filter((t) => t.notes.some((n) => n.made === r.id)).map((t) => t.id);
    if (trackIds.length === 0) continue;
    const snapshot = new Map(r.after.flatMap((g) => g.notes.map((n) => [n.id, n] as const)));
    const marked = song.tracks.flatMap((t) => t.notes.filter((n) => n.made === r.id));
    let dt: Rat | undefined;
    let edited = false;
    for (const n of marked) {
      const s = snapshot.get(n.id);
      if (!s) {
        edited = true;
        continue;
      }
      const d = sub(n.start, s.start);
      if (dt === undefined) dt = d;
      else if (cmp(dt, d) !== 0) edited = true;
      if (cmp(n.dur, s.dur) !== 0 || n.pitch !== s.pitch) edited = true;
    }
    if (marked.length !== snapshot.size) edited = true;
    const shift = !edited && dt && cmp(dt, rat(0)) !== 0 ? dt : undefined;
    const spans = shift ? spans0.map((s) => ({ down: add(s.down, shift), up: add(s.up, shift) })) : spans0;
    const choice = (o["choice"] && typeof o["choice"] === "object" ? o["choice"] : {}) as Record<string, unknown>;
    out.push({ record: r.id, trackIds, spans, tab: o["tab"] === true, throughout: choice["scope"] === "song", edited });
  }
  return out;
}
