import { cmp, eq, type GameProfile, type Note, type Rat, type Song } from "@mmlce/core";
import { keepTextEnd, padTrackEnd, setTracksNotes } from "./edit.js";
import { frontTracks } from "./distribute.js";
import { ledgerOf, unitsOf, type Ledger, type LedgerLine } from "./plan-ledger.js";
import { lineTest } from "./plan-verify.js";
import { scoreEnds, sheetEnd, songEnd } from "./score-end.js";
import { measureTracks, outgrown, type TrackMeasure } from "./track-measure.js";
import { voiceDrops, type VoiceDropOptions, type VoicePlace } from "./voice-limit.js";
import { compareRisk, riskOf, RISK_RULES, type PlanEdit, type RiskFault, type VoiceNames, type VoiceRisk } from "./voice-risk.js";

/**
 * 관문: 계획이 곡을 바꾸는 길은 여기 하나다. 단계는 바꾼 곡(후보)과 하려는 일(PlanEdit)만 내고, 받아들일지는 관문이 정한다.
 * 방법마다 확인을 따로 적으면 하나씩 빠뜨린다 (범위, 잠금, 악보 끝, 끝 맞추는 쉼표까지 센 글자 수, 트랙 수, 소리가 다른 트랙, 주선율).
 *
 * 차례: 바뀐 음을 id로 찾는다 (내력 없는 음과 겹친 id가 없는지) → 범위, 하려던 일에 맞는 바뀜, 소리가 같은 트랙 (lineTest) → 악보 끝과 템포 → 트랙 수 → 누락음(compareRisk) → 글자 수.
 * 장부는 받은 곡과 지금 곡을 견줘 만들므로 (ledgerOf) 결과 곡과 어긋날 수 없다
 */

export interface GateBasis extends VoiceDropOptions {
  readonly locked?: ReadonlySet<string> | undefined;
  /** 음을 바꿀 수 있는 범위 (트랙, 음 시작) */
  readonly within?: ((trackId: string, at: Rat) => boolean) | undefined;
  /** 주선율 트랙 (받은 곡의 트랙). 병합이나 분산으로 다른 트랙에 간 음도 주선율이다 */
  readonly melody?: ReadonlySet<string> | undefined;
  /** 음이 있는 트랙 수의 목표. 이미 넘으면 늘지만 않으면 된다 */
  readonly target?: number | undefined;
}

export interface GateEdit {
  readonly kind: PlanEdit;
  /** 글자 수 한도를 넘어도 된다 (뒤 단계가 맞춘다). 쓸 수 없는 글은 그래도 안 된다 */
  readonly mayGrow?: boolean | undefined;
  /** 악보를 모으면: 없어지는 악보 → 받는 악보 */
  readonly joined?: ReadonlyMap<string, string> | undefined;
}

export interface GateFault {
  /** stray = 내력 없는 음이나 겹친 id, line = 음의 조건, front = 앞자리 음이 뒤로 감, end = 악보 끝이나 템포, chars = 글자 수, tracks = 트랙 수, risk = 누락음 */
  readonly rule: "stray" | "line" | "front" | "end" | "chars" | "tracks" | "risk";
  readonly at: string;
  readonly risk?: RiskFault;
  /** chars: 한도를 새로 넘거나 쓸 수 없게 된 트랙 */
  readonly tracks?: ReadonlySet<string>;
}

/** 관문을 지난 곡. fault가 있으면 받아들이지 않은 까닭이고 song은 후보 그대로다 */
export interface Gated {
  readonly song: Song;
  readonly fault?: GateFault;
}

const sameList = (a: readonly object[], b: readonly object[]) => a === b || JSON.stringify(a) === JSON.stringify(b);
const filled = (song: Song) => song.tracks.reduce((n, t) => n + (t.notes.length > 0 ? 1 : 0), 0);

/** 트랙의 음을 바꾼 곡. 악보 끝이 달라지면 끝 쉼표로 지킨다 */
export function rewriteTracks(song: Song, profile: GameProfile, changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[]): Song {
  return keepEnds(song, setTracksNotes(changes).apply(song), profile);
}

/** 악보 끝이 달라졌으면 바뀐 트랙의 옛 끝까지 쉼표로 채운다 */
function keepEnds(before: Song, after: Song, profile: GameProfile): Song {
  if (sameEnds(before, after, profile)) return after;
  const was = new Map(before.tracks.map((t) => [t.id, t]));
  const changed = after.tracks.filter((t) => was.get(t.id) !== t).map((t) => t.id);
  // 옛 끝이 원문의 끝 쉼표면 원문을 지운 곡에서만 다시 적을 수 있다
  const bare: Song = {
    ...after,
    tracks: after.tracks.map((t) => {
      if (!changed.includes(t.id)) return t;
      const { mml: _mml, ...rest } = t;
      return rest;
    }),
  };
  return keepTextEnd(before, bare, changed, "hold");
}

/** 병합과 맞추기는 악보와 트랙이 없어지기도 하므로 곡의 끝(가장 긴 악보의 끝)만 지킨다. 짧은 악보는 게임 글이 모든 장이 함께 끝나는 자리까지 채운다 (sheetEnd) */
function keepSongEnd(before: Song, after: Song, profile: GameProfile): Song {
  const end = songEnd(before, profile);
  if (cmp(songEnd(after, profile), end) >= 0) return after;
  const held = keepEnds(before, after, profile);
  if (cmp(songEnd(held, profile), end) >= 0) return held;
  // 끝까지 가던 트랙이 없어졌으면 바뀐 트랙 가운데 쉼표로 채울 수 있는 첫 트랙이 끝을 지킨다
  const was = new Set(before.tracks);
  for (const t of after.tracks) {
    if (was.has(t)) continue;
    const { mml: _mml, ...bare } = t;
    const padded = padTrackEnd({ ...after, tracks: after.tracks.map((x) => (x === t ? bare : x)) }, t.id, end);
    if (cmp(songEnd(padded, profile), end) >= 0) return padded;
  }
  return after;
}

const endsMemo = new WeakMap<Song, readonly Rat[]>();
function endsOf(song: Song, profile: GameProfile): readonly Rat[] {
  let ends = endsMemo.get(song);
  if (!ends) endsMemo.set(song, (ends = scoreEnds(song, profile)));
  return ends;
}
function sameEnds(before: Song, after: Song, profile: GameProfile): boolean {
  const [a, b] = [endsOf(before, profile), endsOf(after, profile)];
  return a.length === b.length && a.every((e, k) => eq(e, b[k]!));
}

export class PlanGate {
  /** 지금 곡. commit만 바꾼다 */
  now: Song;
  /** 지금까지 받아들인 일 (commit) */
  done: ReadonlySet<PlanEdit> = new Set();
  /** 악보를 모았으면: 없어진 악보 → 받은 악보 */
  private joined: ReadonlyMap<string, string> = new Map();
  private readonly homes = new Map<string, { readonly head: string; readonly trackId: string }>();
  private readonly sizes = new WeakMap<Song, Map<string, TrackMeasure>>();
  private readonly risks = new WeakMap<Song, VoiceRisk>();
  private readonly ledgers = new WeakMap<Song, Ledger>();
  readonly names: VoiceNames;

  constructor(
    readonly origin: Song,
    readonly profile: GameProfile,
    readonly basis: GateBasis = {},
  ) {
    this.now = origin;
    for (const t of origin.tracks) for (const unit of unitsOf(t.notes)) for (const n of unit) this.homes.set(n.id, { head: unit[0]!.id, trackId: t.id });
    this.names = { nameOf: (id) => this.home(id)?.head ?? id, isMelody: (id) => this.isFrom(basis.melody, id) };
  }

  /** 받은 곡에서 이 음의 묶음과 트랙. 나뉜 조각은 앞 음의 id를 품는다 */
  home(noteId: string): { readonly head: string; readonly trackId: string } | undefined {
    for (let id = noteId; ; ) {
      const hit = this.homes.get(id);
      if (hit) return hit;
      const at = id.lastIndexOf("&");
      if (at < 0) return undefined;
      id = id.slice(0, at);
    }
  }

  /** 받은 곡에서 이 트랙들의 음이었는지 */
  isFrom(tracks: ReadonlySet<string> | undefined, noteId: string): boolean {
    return tracks !== undefined && tracks.size > 0 && tracks.has(this.home(noteId)?.trackId ?? "");
  }

  /** 받은 곡과 지금 곡을 견준 장부 */
  ledger(): Ledger {
    let ledger = this.ledgers.get(this.now);
    if (!ledger) this.ledgers.set(this.now, (ledger = ledgerOf(this.origin, this.now)));
    return ledger;
  }

  places(song = this.now): readonly VoicePlace[] {
    return voiceDrops(song, this.profile, this.basis);
  }

  risk(song = this.now): VoiceRisk {
    let risk = this.risks.get(song);
    if (!risk) this.risks.set(song, (risk = riskOf(this.places(song), this.names)));
    return risk;
  }

  /** 트랙마다 게임 글자 수 (끝 맞추는 쉼표까지) */
  measure(song = this.now): ReadonlyMap<string, TrackMeasure> {
    let all = this.sizes.get(song);
    if (!all) this.sizes.set(song, (all = measureTracks(song, this.profile)));
    return all;
  }

  /** from을 song으로 바꾸면 한도를 새로 넘거나 쓸 수 없게 되는 트랙. 바뀐 악보만 다시 잰다 */
  overflow(song: Song, mayGrow = false, from = this.now): ReadonlySet<string> {
    const was = this.measure(from);
    const old = new Map(from.tracks.map((t) => [t.id, t]));
    const moved = eq(sheetEnd(from), sheetEnd(song)) ? new Set(song.tracks.filter((t) => old.get(t.id) !== t).map((t) => t.playerId)) : undefined;
    // 악보를 모아 없어진 악보가 있어도 남은 악보만 재면 된다
    const now = new Map([...was, ...measureTracks(song, this.profile, moved)].filter(([id]) => song.tracks.some((t) => t.id === id)));
    if (!this.sizes.has(song)) this.sizes.set(song, now);
    return new Set([...(mayGrow ? [] : outgrown(was, now)), ...[...now].filter(([id, m]) => !m.writable && was.get(id)?.writable !== false).map(([id]) => id)]);
  }

  /** 후보를 확인한다. 지금 곡은 바꾸지 않는다 (한 옥타브 옮기기의 미리 세기처럼 적용 없이 묻기도 한다) */
  check(next: Song, edit: GateEdit): Gated {
    const { now, profile, basis } = this;
    if (next === now) return { song: now };
    const refuse = (fault: GateFault, song = next): Gated => ({ song, fault });
    const was = new Map(now.tracks.map((t) => [t.id, t]));
    const left = new Set(next.tracks.map((t) => t.id));
    const changed = next.tracks.filter((t) => was.get(t.id) !== t);
    const free = edit.kind === "merge" || edit.kind === "fit";

    // 바뀐 음. 되살린 음은 지금 곡에 없으므로 받은 곡에서 찾는다
    const mine: Song = { ...now, tracks: now.tracks.filter((t) => !left.has(t.id) || changed.some((c) => c.id === t.id)) };
    const diff = ledgerOf(mine, { ...next, tracks: changed });
    if (diff.repeats.length > 0) return refuse({ rule: "stray", at: diff.repeats[0]! });
    const fresh = diff.strays.length > 0 && edit.kind === "revive" ? this.revived(diff.strays, changed.flatMap((t) => t.notes.map((note) => ({ trackId: t.id, note })))) : [];
    if (!fresh || (diff.strays.length > 0 && edit.kind !== "revive")) return refuse({ rule: "stray", at: diff.strays[0]! });
    // 새 id(나뉜 조각)가 바뀌지 않은 트랙의 id와 겹치지 않아야 한다
    const known = new Set(mine.tracks.flatMap((t) => t.notes.map((n) => n.id)));
    const added = new Set(changed.flatMap((t) => t.notes.flatMap((n) => (known.has(n.id) ? [] : [n.id]))));
    if (added.size > 0) for (const t of next.tracks) if (!changed.includes(t)) for (const n of t.notes) if (added.has(n.id)) return refuse({ rule: "stray", at: n.id });

    const lines: LedgerLine[] = [...diff.lines.values(), ...fresh];
    const test = lineTest({ before: fresh.length > 0 ? this.origin : now, after: next, profile, edits: new Set(fresh.length > 0 ? [...this.done, edit.kind] : [edit.kind]), locked: basis.locked, within: basis.within, joined: fresh.length > 0 ? this.joined : edit.joined });
    for (const l of lines) {
      const fault = test(l);
      if (fault) return refuse({ rule: "line", at: fault.at });
    }
    // 되살린 음은 앞자리(혼자 쳐도 들리는 자리)에 있었으면 앞자리로만 돌아온다
    if (edit.kind === "revive") {
      const front = frontTracks(next, profile);
      const home = frontTracks(this.origin, profile);
      const back = lines.find((l) => home.has(l.unit.trackId) && l.now.some((x) => x.trackId !== l.unit.trackId && !front.has(x.trackId)));
      if (back) return refuse({ rule: "front", at: back.unit.notes[0]!.id });
    }

    const song = free ? keepSongEnd(now, next, profile) : keepEnds(now, next, profile);
    if (free ? !eq(songEnd(now, profile), songEnd(song, profile)) : !sameEnds(now, song, profile)) return refuse({ rule: "end", at: `${songEnd(now, profile).n}/${songEnd(now, profile).d}` });
    if (!sameList(song.tempo, now.tempo) || !sameList(song.timeSig, now.timeSig)) return refuse({ rule: "end", at: "tempo" }, song);

    if (basis.target !== undefined && filled(song) > Math.max(basis.target, filled(now))) return refuse({ rule: "tracks", at: `${filled(song)}` }, song);

    const rule = RISK_RULES[edit.kind];
    if (profile.voiceLimit && (rule.melody || rule.others || rule.count)) {
      const risk = compareRisk(this.risk(), this.risk(song), edit.kind);
      if (risk) return refuse({ rule: "risk", at: risk, risk }, song);
    }
    // 글을 다시 써 재는 것이 가장 오래 걸리므로 맨 나중에 본다
    if (edit.kind !== "merge" && edit.kind !== "octave") {
      const over = this.overflow(song, edit.mayGrow || edit.kind === "fit");
      if (over.size > 0) return refuse({ rule: "chars", at: [...over][0]!, tracks: over }, song);
    }
    return { song };
  }

  /** 확인하고 받아들인다. 받아들이지 않았으면 까닭 */
  commit(next: Song, edit: GateEdit): GateFault | undefined {
    const { song, fault } = this.check(next, edit);
    if (fault) return fault;
    if (song === this.now) return undefined;
    this.accept(song);
    // 갈라져 나온 관문(fork)과 섞이지 않게 새로 만든다
    this.done = new Set([...this.done, edit.kind]);
    if (edit.joined && edit.joined.size > 0) this.joined = new Map([...this.joined, ...edit.joined]);
    return undefined;
  }

  /** check를 지난 곡을 받아들인다 */
  accept(song: Song): void {
    // 꾸밈음을 접은 묶음처럼 id만으로 찾을 수 없는 조각은 장부가 이어진 음에서 찾은 내력을 적어 둔다
    const loose = song.tracks.some((t) => t.notes.some((n) => !this.home(n.id)));
    if (loose) {
      const ledger = ledgerOf(this.now, song);
      for (const l of ledger.lines.values()) {
        const home = this.home(l.unit.notes[0]!.id);
        if (home) for (const { note } of l.now) if (!this.home(note.id)) this.homes.set(note.id, home);
      }
    }
    this.now = song;
  }

  /** 지금 곡에서 이어 가는 다른 관문. 해 보고 버릴 때 쓴다 (내력과 잰 값은 함께 쓴다) */
  fork(): PlanGate {
    return Object.assign(Object.create(this) as PlanGate, { now: this.now });
  }

  /** 지금 곡에 없던 음을 받은 곡의 줄로. 하나라도 받은 곡에 없으면 없음 */
  private revived(strays: readonly string[], here: readonly { readonly trackId: string; readonly note: Note }[]): LedgerLine[] | undefined {
    const heads = new Set<string>();
    for (const id of strays) {
      const home = this.home(id);
      if (!home) return undefined;
      heads.add(home.head);
    }
    const ids = new Set(strays);
    const back = ledgerOf(this.origin, { ...this.now, tracks: [...new Set(here.map((x) => x.trackId))].map((id) => ({ ...this.now.tracks.find((t) => t.id === id)!, notes: here.filter((x) => x.trackId === id && ids.has(x.note.id)).map((x) => x.note) })) });
    return [...heads].map((h) => back.lines.get(h)!);
  }
}

/** items 가운데 혼자서도 받아들일 수 없는 것들. 한꺼번에 낸 후보가 거절되면 반씩 나눠 범인을 찾는다 */
export function culpritsOf<T>(items: readonly T[], refused: (part: readonly T[]) => boolean): T[] {
  if (items.length === 0 || !refused(items)) return [];
  if (items.length === 1) return [...items];
  const half = items.length >> 1;
  return [...culpritsOf(items.slice(0, half), refused), ...culpritsOf(items.slice(half), refused)];
}
