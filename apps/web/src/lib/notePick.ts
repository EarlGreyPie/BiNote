import { add, cmp, div, followsKey, meterGrid, rat, sub, ZERO, type Note, type Rat, type Song, type TimeSigEvent } from "@mmlce/core";

/**
 * 조건으로 음 고르기 (실험실). 곡을 바꾸지 않고 조건에 맞는 음 id만 돌려준다.
 * 고른 뒤에는 이미 있는 기능(볼륨 일괄 조정, 조옮김, 지우기 등)이 그 선택에 작용한다
 */

/** 같은 자리(같은 연주자의 트랙에서 같은 때 시작하는 음) 안에서의 위치 */
export type ChordPlace = "top" | "bottom" | "middle";

export interface PickRule {
  /** 음 높이 범위 (MIDI 번호, 양 끝 포함) */
  readonly pitch?: readonly [number, number];
  /** 볼륨 v 범위 (양 끝 포함) */
  readonly vol?: readonly [number, number];
  /** 이 길이 이상 (온음표 단위) */
  readonly minLength?: Rat;
  /** 이 길이 이하 (온음표 단위) */
  readonly maxLength?: Rat;
  /** 붙임줄(&)로 이어진 음만 / 이어지지 않은 음만 */
  readonly tie?: "tied" | "untied";
  /**
   * 같은 연주자의 트랙에서 같은 때 시작하는 음 가운데 가장 높은 음 / 가장 낮은 음 / 그 사이.
   * 혼자 시작하는 음은 가장 높은 음이자 가장 낮은 음이다 (그 사이는 아니다)
   */
  readonly chord?: ChordPlace;
  /** 박 위에서 시작하는 음 / 박 사이에서 시작하는 음 (6/8 같은 겹박자는 점4분이 한 박) */
  readonly beat?: "on" | "off";
}

export interface PickTrack {
  readonly id: string;
  readonly playerId: string;
  readonly notes: readonly Note[];
}

/**
 * 후보 음(candidates: 트랙 id → 고를 수 있는 음 id) 가운데 rule을 모두 만족하는 음 id. 화음 위치는 후보가 아닌 음까지
 * 같은 연주자의 모든 트랙 음으로 센다 (범위를 한 트랙으로 좁혀도 "가장 높은 음"이 악보에서의 뜻을 지키게)
 */
export function pickNotes(song: Song, candidates: ReadonlyMap<string, ReadonlySet<string> | "all">, rule: PickRule): string[] {
  const out: string[] = [];
  const places = rule.chord ? chordPlaces(song.tracks, (t) => !followsKey(song, t)) : undefined;
  const beatOf = rule.beat ? beatTester(song.timeSig) : undefined;
  for (const track of song.tracks) {
    const allowed = candidates.get(track.id);
    if (!allowed) continue;
    const tied = rule.tie ? tiedIds(track.notes) : undefined;
    for (const n of track.notes) {
      if (allowed !== "all" && !allowed.has(n.id)) continue;
      if (rule.pitch && (n.pitch < rule.pitch[0] || n.pitch > rule.pitch[1])) continue;
      if (rule.vol && (n.vol < rule.vol[0] || n.vol > rule.vol[1])) continue;
      if (rule.minLength && cmp(n.dur, rule.minLength) < 0) continue;
      if (rule.maxLength && cmp(n.dur, rule.maxLength) > 0) continue;
      if (tied && tied.has(n.id) !== (rule.tie === "tied")) continue;
      if (places && !places.get(n.id)?.has(rule.chord!)) continue;
      if (beatOf && beatOf(n.start) !== (rule.beat === "on")) continue;
      out.push(n.id);
    }
  }
  return out;
}

/** 붙임줄로 이어진 음: 다음 음과 잇는 음(tie next)과, 앞 음이 이어 오는 음 (같은 트랙에서 앞 음 끝이 이 음 시작) */
export function tiedIds(notes: readonly Note[]): Set<string> {
  const out = new Set<string>();
  const ends = new Set<string>();
  for (const n of notes) {
    if (n.tie !== "next") continue;
    out.add(n.id);
    const end = add(n.start, n.dur);
    ends.add(`${end.n}/${end.d}`);
  }
  for (const n of notes) if (ends.has(`${n.start.n}/${n.start.d}`)) out.add(n.id);
  return out;
}

/** 음 id → 그 음의 화음 위치들 (혼자면 top과 bottom 둘 다). 같은 연주자의 트랙끼리, 같은 시작끼리 센다. v0 음도 센다. 타악기는 가락과 따로 센다 */
export function chordPlaces<T extends PickTrack>(tracks: readonly T[], percussion: (track: T) => boolean = () => false): Map<string, Set<ChordPlace>> {
  const groups = new Map<string, Note[]>();
  for (const t of tracks) {
    const kind = percussion(t) ? "drum" : "";
    for (const n of t.notes) {
      const key = `${kind}${t.playerId}@${n.start.n}/${n.start.d}`;
      const list = groups.get(key);
      if (list) list.push(n);
      else groups.set(key, [n]);
    }
  }
  const out = new Map<string, Set<ChordPlace>>();
  for (const list of groups.values()) {
    let high = -Infinity;
    let low = Infinity;
    for (const n of list) {
      high = Math.max(high, n.pitch);
      low = Math.min(low, n.pitch);
    }
    for (const n of list) {
      const set = new Set<ChordPlace>();
      if (n.pitch === high) set.add("top");
      if (n.pitch === low) set.add("bottom");
      if (set.size === 0) set.add("middle");
      out.set(n.id, set);
    }
  }
  return out;
}

/** 위치가 박 위인지. 박자표가 바뀐 자리부터 박을 센다 (박자표가 없으면 4/4) */
export function beatTester(timeSig: readonly TimeSigEvent[]): (at: Rat) => boolean {
  const sigs = [...timeSig].sort((a, b) => cmp(a.at, b.at));
  if (sigs.length === 0 || cmp(sigs[0]!.at, ZERO) > 0) sigs.unshift({ at: ZERO, beats: 4, unit: 4 });
  return (at) => {
    // at 앞(같은 자리 포함)의 마지막 박자표 (이분 탐색)
    let lo = 0;
    let hi = sigs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cmp(sigs[mid]!.at, at) <= 0) lo = mid;
      else hi = mid - 1;
    }
    const sig = sigs[lo]!;
    const q = div(sub(at, sig.at), meterGrid(sig).beat);
    return q.d === 1;
  };
}

/** 범위 고르기에 쓰는 후보: 잠근 트랙은 뺀다 */
export function candidatesOf(tracks: readonly PickTrack[], locked: ReadonlySet<string>, only?: (track: PickTrack) => ReadonlySet<string> | "all" | undefined): Map<string, ReadonlySet<string> | "all"> {
  const out = new Map<string, ReadonlySet<string> | "all">();
  for (const t of tracks) {
    if (locked.has(t.id)) continue;
    const allowed = only ? only(t) : "all";
    if (allowed && (allowed === "all" || allowed.size > 0)) out.set(t.id, allowed);
  }
  return out;
}

/** 창에 적은 조건 (이 브라우저에 마지막 값을 기억한다). 켠 조건만 쓴다 */
export interface PickForm {
  readonly pitchOn: boolean;
  readonly pitchLow: number;
  readonly pitchHigh: number;
  readonly volOn: boolean;
  readonly volLow: number;
  readonly volHigh: number;
  /** n분음표 이상 (0 = 조건 없음) */
  readonly minLength: number;
  /** n분음표 이하 (0 = 조건 없음) */
  readonly maxLength: number;
  readonly tie: "any" | "tied" | "untied";
  readonly chord: "any" | ChordPlace;
  readonly beat: "any" | "on" | "off";
}

export const PICK_FORM_KEY = "mmlce.notePick";
/** 고를 수 있는 길이 (n분음표) */
export const PICK_LENGTHS: readonly number[] = [1, 2, 4, 8, 16, 32, 64];

export const DEFAULT_PICK_FORM: PickForm = {
  pitchOn: false,
  pitchLow: 60,
  pitchHigh: 84,
  volOn: false,
  volLow: 0,
  volHigh: 15,
  minLength: 0,
  maxLength: 0,
  tie: "any",
  chord: "any",
  beat: "any",
};

/** 저장해 둔 값을 읽는다. 모르는 값은 기본으로 */
export function parsePickForm(raw: unknown, volumeMax: number): PickForm {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_PICK_FORM;
  const int = (x: unknown, min: number, max: number, fallback: number) => (Number.isInteger(x) && (x as number) >= min && (x as number) <= max ? (x as number) : fallback);
  const len = (x: unknown) => (x === 0 || PICK_LENGTHS.includes(x as number) ? (x as number) : 0);
  const pick = <T extends string>(x: unknown, list: readonly T[], fallback: T): T => (list.includes(x as T) ? (x as T) : fallback);
  return {
    pitchOn: v.pitchOn === true,
    pitchLow: int(v.pitchLow, 0, 127, d.pitchLow),
    pitchHigh: int(v.pitchHigh, 0, 127, d.pitchHigh),
    volOn: v.volOn === true,
    volLow: int(v.volLow, 0, volumeMax, d.volLow),
    volHigh: int(v.volHigh, 0, volumeMax, volumeMax),
    minLength: len(v.minLength),
    maxLength: len(v.maxLength),
    tie: pick(v.tie, ["any", "tied", "untied"], "any"),
    chord: pick(v.chord, ["any", "top", "bottom", "middle"], "any"),
    beat: pick(v.beat, ["any", "on", "off"], "any"),
  };
}

/** 창의 값 → 고르기 조건. 범위는 거꾸로 적어도 작은 쪽부터 */
export function ruleOf(form: PickForm): PickRule {
  const range = (a: number, b: number): readonly [number, number] => [Math.min(a, b), Math.max(a, b)];
  return {
    ...(form.pitchOn ? { pitch: range(form.pitchLow, form.pitchHigh) } : {}),
    ...(form.volOn ? { vol: range(form.volLow, form.volHigh) } : {}),
    ...(form.minLength > 0 ? { minLength: rat(1, form.minLength) } : {}),
    ...(form.maxLength > 0 ? { maxLength: rat(1, form.maxLength) } : {}),
    ...(form.tie !== "any" ? { tie: form.tie } : {}),
    ...(form.chord !== "any" ? { chord: form.chord } : {}),
    ...(form.beat !== "any" ? { beat: form.beat } : {}),
  };
}
