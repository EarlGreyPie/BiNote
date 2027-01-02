import { add, cmp, eq, fromLength, sub, tempoClock, ZERO, type Command, type GameProfile, type Note, type Rat, type Song } from "@mmlce/core";
import { restoreSong } from "./edit.js";
import { canWriteExactly } from "./printer.js";
import { verifyPlan, type PlanFault } from "./plan-verify.js";
import { PlanGate, rewriteTracks } from "./plan-gate.js";
import { pairsOf } from "./voice-fix.js";
import { type VoiceDropOptions, type VoicePlace } from "./voice-limit.js";
import { riskOf } from "./voice-risk.js";
import { trackSounds, zonesFrom } from "./voice-zones.js";

/**
 * 연주 누락음: 남은 자리에서 주선율 먼저 시작 (틱밀기). 음을 빼지 않고 주선율과 보강 선율을 조금 앞으로 옮겨, 자리가 모자랄 때 늦게 시작한 반주가 빠지게 한다.
 * 자리를 비우지는 못한다: 빠지는 음 수는 거의 그대로이고 누가 빠지는지만 바뀐다. 먼저 시작해도 늘 지켜지지는 않고, 한 연주자의 트랙끼리는 효과가 없었다 (게임 녹화 2027-01-01, profile.voiceLimit.leadMs).
 *
 * - "phrase": 쉼표에서 쉼표까지의 악구 가운데 남은 자리가 든 것만 민다. 앞 쉼표가 미는 길이보다 짧으면 밀지 않는다.
 * - "track": 주선율 트랙을 통째로 민다. 곡 맨 앞의 음은 제자리에서 시작하고 짧아진다. 글자가 덜 늘지만 넘치지 않는 곳의 겹친 음도 모두 벌어진다.
 * 보강 선율은 겹쳐 치는 주선율과 함께 민다 (둘 사이가 벌어지지 않게). 셈으로 주선율이 빠질 후보에서 벗어나지 않으면 밀지 않는다.
 * 트랙 메모와 주석은 음을 따라가고(실행 취소 기록이 맞춘다), 만든 기록은 그 음이 모두 함께 움직일 때만 민다. 악보 끝은 끝 쉼표로 지킨다
 * 설계: 설계_연주누락음_덜빼기_종합.md 7장
 */

export type VoiceShiftUnit = "phrase" | "track";

export interface VoiceShiftOptions extends VoiceDropOptions {
  readonly unit?: VoiceShiftUnit;
  readonly melody: ReadonlySet<string>;
  /** 보강 선율로 정한 트랙. 음의 절반 넘게 주선율에 겹친 트랙은 정하지 않아도 보강 선율로 본다 */
  readonly support?: ReadonlySet<string>;
  readonly locked?: ReadonlySet<string>;
  /** 꽉 찬 자리도 본다 (고치는 정도 2) */
  readonly near?: boolean;
  readonly within?: (trackId: string, at: Rat) => boolean;
}

/** 함께 미는 음들 */
export interface VoiceShift {
  readonly trackIds: readonly string[];
  readonly noteIds: readonly string[];
  /** 쉼표 뒤에 시작하는 첫 음들 (미리 보기 표시를 붙인다) */
  readonly heads: readonly string[];
  /** 밀기 전의 처음과 끝 */
  readonly from: Rat;
  readonly to: Rat;
  /** 마지막 음의 시작 */
  readonly last: Rat;
  readonly by: Rat;
  /** 가장 짧게 느껴지는 곳에서 미는 시간 */
  readonly ms: number;
  /** 이 음들 때문에 민 남은 자리 */
  readonly places: readonly VoicePlace[];
}

/** 밀지 못한 이유마다 자리 수 */
export interface VoiceShiftSkipped {
  /** 앞 쉼표가 짧음 */
  readonly rest: number;
  /** 글자 수 한도를 넘음 */
  readonly limit: number;
  /** 밀어도 빠질 후보에서 벗어나지 않음 */
  readonly useless: number;
  /** 잠갔거나 만든 기록이거나 쓸 수 없는 길이 */
  readonly blocked: number;
}

/** 자리가 모자랄 때 빠질 수 있는 음 수 */
export interface VoiceShiftRisk {
  readonly melody: number;
  readonly support: number;
}

export interface VoiceShiftPlan {
  readonly before: Song;
  readonly after: Song;
  readonly shifts: readonly VoiceShift[];
  readonly skipped: VoiceShiftSkipped;
  readonly risk: { readonly before: VoiceShiftRisk; readonly after: VoiceShiftRisk };
  /** 함께 밀지 않은 트랙과 겹쳐 치다가 벌어지는 음 */
  readonly apart: number;
  readonly chars: { readonly before: number; readonly after: number };
  /** 끝 확인(verifyPlan)에서 어긋난 조건. 있으면 적용하지 않는다 */
  readonly faults?: readonly PlanFault[];
}

const NONE: VoiceShiftSkipped = { rest: 0, limit: 0, useless: 0, blocked: 0 };
const endOf = (n: Note) => add(n.start, n.dur);

/** 한 글자 묶음으로 쓰는 길이: 2의 거듭제곱 칸과 그 점 (짧은 것부터) */
function shiftLengths(profile: GameProfile): Rat[] {
  const out: Rat[] = [];
  for (let n = 1; n <= profile.length.max; n *= 2) for (let dots = 0; dots <= profile.length.dots; dots++) out.push(fromLength(n, dots));
  return out.sort(cmp);
}

/** 쉼표 사이의 음 덩어리. 소리 나지 않는 음은 쉼표로 본다 */
interface Phrase {
  readonly trackId: string;
  readonly notes: readonly Note[];
  /** 앞의 소리 나지 않는 음 (있으면 짧게 줄여 자리를 낸다) */
  readonly silent?: Note | undefined;
  /** 앞 소리의 끝 (없으면 곡 처음) */
  readonly room: Rat;
  /** 다음 음의 시작 (없으면 덩어리의 끝) */
  readonly next: Rat;
}

function phrasesOf(trackId: string, notes: readonly Note[], silent: ReadonlySet<string>): Phrase[] {
  const out: Phrase[] = [];
  for (let i = 0; i < notes.length; ) {
    if (silent.has(notes[i]!.id)) {
      i++;
      continue;
    }
    let j = i + 1;
    while (j < notes.length && !silent.has(notes[j]!.id) && eq(endOf(notes[j - 1]!), notes[j]!.start)) j++;
    const prev = notes[i - 1];
    const quiet = prev && silent.has(prev.id) && eq(endOf(prev), notes[i]!.start) ? prev : undefined;
    out.push({ trackId, notes: notes.slice(i, j), silent: quiet, room: quiet ? quiet.start : prev ? endOf(prev) : ZERO, next: notes[j]?.start ?? endOf(notes[j - 1]!) });
    i = j;
  }
  return out;
}

/** 덩어리들을 by만큼 앞당긴 음 목록 (트랙마다). 쉼표가 짧으면 "rest", 쓸 수 없는 길이가 생기면 "blocked" */
function pulled(notes: readonly Note[], phrases: readonly Phrase[], by: Rat, profile: GameProfile): Note[] | "rest" | "blocked" {
  const move = new Set(phrases.flatMap((p) => p.notes.map((n) => n.id)));
  const cut = new Map<string, Rat>();
  const canWrite = (r: Rat) => r.n === 0 || canWriteExactly(r, profile.length);
  for (const p of phrases) {
    const gap = sub(sub(p.notes[0]!.start, p.room), by);
    if (gap.n < 0) return "rest";
    if (p.silent) cut.set(p.silent.id, gap);
    const last = endOf(p.notes[p.notes.length - 1]!);
    if (!canWrite(gap) || !canWrite(add(sub(p.next, last), by))) return "blocked";
  }
  return notes.flatMap((n) => {
    if (move.has(n.id)) return [{ ...n, start: sub(n.start, by) }];
    const left = cut.get(n.id);
    return left === undefined ? [n] : left.n === 0 ? [] : [{ ...n, dur: left, tie: "none" as const }];
  });
}

/** 트랙 전체를 by만큼 앞당긴다. 곡 맨 앞에서 by 안에 시작하는 소리는 제자리에서 시작하고 그만큼 짧아진다 */
function pulledTrack(notes: readonly Note[], silent: ReadonlySet<string>, by: Rat, profile: GameProfile): Note[] | "rest" | "blocked" {
  const out: Note[] = [];
  for (const [k, n] of notes.entries()) {
    const start = sub(n.start, by);
    if (start.n >= 0) {
      out.push({ ...n, start });
      continue;
    }
    const dur = sub(endOf(n), by);
    if (silent.has(n.id)) {
      if (dur.n > 0) out.push({ ...n, start: ZERO, dur });
      continue;
    }
    // 짧은 음이 절반 넘게 잘리면 밀지 않는다
    if (k > 0 && !silent.has(notes[k - 1]!.id)) return "rest";
    if (cmp(dur, by) < 0) return "rest";
    out.push({ ...n, start: ZERO, dur });
  }
  let at = ZERO;
  for (const n of out) {
    const gap = sub(n.start, at);
    if ((gap.n !== 0 && !canWriteExactly(gap, profile.length)) || !canWriteExactly(n.dur, profile.length)) return "blocked";
    at = endOf(n);
  }
  return out;
}

/** 남은 자리에서 주선율을 먼저 시작하게 미는 계획 (곡은 바꾸지 않는다) */
export function planVoiceShift(song: Song, profile: GameProfile, options: VoiceShiftOptions): VoiceShiftPlan {
  const rule = profile.voiceLimit;
  const { melody, within } = options;
  const none: VoiceShiftPlan = { before: song, after: song, shifts: [], skipped: NONE, risk: { before: { melody: 0, support: 0 }, after: { melody: 0, support: 0 } }, apart: 0, chars: { before: 0, after: 0 } };
  if (!rule || melody.size === 0) return none;

  const sounds = trackSounds(song, profile, options);
  const zones = zonesFrom(sounds, profile);
  // 음마다 겹쳐 치는 음, 트랙마다 주선율에 겹친 음 수
  const mates = new Map<string, { readonly trackId: string; readonly noteId: string }[]>();
  const doubled = new Map<string, number>();
  for (const z of zones) {
    pairsOf(z.sounds, rule).forEach((list, i) => {
      const { note } = z.sounds[i]!;
      if (list.length === 0) return;
      mates.set(note.noteId, list.map((k) => z.sounds[k]!.note));
      if (!melody.has(note.trackId) && list.some((k) => melody.has(z.sounds[k]!.note.trackId))) doubled.set(note.trackId, (doubled.get(note.trackId) ?? 0) + 1);
    });
  }
  const support = new Set([...(options.support ?? []), ...sounds.filter((t) => (doubled.get(t.trackId) ?? 0) * 2 > t.sounds.length).map((t) => t.trackId)].filter((id) => !melody.has(id)));
  const team = new Set([...melody, ...support]);
  const loud = new Set(sounds.flatMap((t) => t.sounds.flatMap((s) => s.note.noteIds)));

  const gate = new PlanGate(song, profile, options);
  /** 주선율이나 보강 선율이 빠질 수 있는 자리 (누가 빠지는지 모르면 후보에 든 것만으로 센다) */
  const riskIn = (places: readonly VoicePlace[]) => {
    const list = places.filter((p) => p.level === "drop" || options.near === true);
    const has = (ids: ReadonlySet<string>) => list.filter((p) => p.notes.some((n) => ids.has(n.trackId)));
    const own = (ids: ReadonlySet<string>) => riskOf(places, { nameOf: (id) => id, isMelody: (id) => gate.isFrom(ids, id) });
    return { melody: has(melody), support: has(support), own: own(melody), other: own(support), sounds: list.reduce((n, p) => n + p.count, 0) };
  };
  const count = (r: ReturnType<typeof riskIn>): VoiceShiftRisk => ({ melody: r.melody.length, support: r.support.length });
  /** 견주는 순서: 빠지는 주선율, 아슬아슬한 주선율, 보강 선율도 같은 순서 */
  const orderOf = (r: ReturnType<typeof riskIn>) => [r.own, r.other].flatMap((x) => [x.melodyDrop.size, options.near ? x.melodyRisk.size - x.melodyDrop.size : 0]);
  const first = riskIn(gate.places());
  const wanted = [...new Set([...first.melody, ...first.support])].filter((p) => !within || p.notes.some((n) => team.has(n.trackId) && within(n.trackId, p.at))).sort((a, b) => cmp(a.at, b.at));
  const result = { ...none, risk: { before: count(first), after: count(first) } };
  if (wanted.length === 0) return result;

  const secondsAt = tempoClock(song.tempo);
  const lengths = shiftLengths(profile);
  /** places 모두에서 leadMs 이상 앞서는 가장 짧은 길이들 (앞 것이 쓸 수 없는 쉼표를 만들면 다음 것) */
  const leadsFor = (places: readonly VoicePlace[]) => {
    const ms = (by: Rat) => Math.min(...places.map((p) => (cmp(p.at, by) < 0 ? secondsAt(by) - secondsAt(ZERO) : secondsAt(p.at) - secondsAt(sub(p.at, by))) * 1000));
    return lengths.filter((by) => ms(by) >= rule.leadMs - 1e-6).slice(0, 2).map((by) => ({ by, ms: Math.round(ms(by)) }));
  };
  const original = new Map(song.tracks.map((t) => [t.id, [...t.notes].sort((a, b) => cmp(a.start, b.start))]));
  const silentIn = (trackId: string) => new Set(original.get(trackId)!.filter((n) => !loud.has(n.id)).map((n) => n.id));
  const playerOf = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  const build = (changes: ReadonlyMap<string, readonly Note[]>): Song => rewriteTracks(song, profile, [...changes].map(([trackId, notes]) => ({ trackId, notes })));
  const recordOf = new Map(song.tracks.flatMap((t) => t.notes.flatMap((n) => (n.made === undefined ? [] : [[n.id, n.made] as const]))));
  const recordSize = new Map<string, number>();
  for (const id of recordOf.values()) recordSize.set(id, (recordSize.get(id) ?? 0) + 1);
  /** 만든 기록의 음을 일부만 옮기는지 */
  const splitsRecord = (noteIds: readonly string[]) => {
    const here = new Map<string, number>();
    for (const id of noteIds) {
      const made = recordOf.get(id);
      if (made !== undefined) here.set(made, (here.get(made) ?? 0) + 1);
    }
    return [...here].some(([made, n]) => n !== recordSize.get(made));
  };

  let edits = new Map<string, readonly Note[]>();
  let risk = first;
  const shifts: VoiceShift[] = [];
  const skipped = { ...NONE } as { -readonly [K in keyof VoiceShiftSkipped]: number };
  type Why = keyof VoiceShiftSkipped;

  const phrases = new Map([...team].filter((id) => original.has(id)).map((id) => [id, phrasesOf(id, original.get(id)!, silentIn(id))]));
  const headIds = new Set([...phrases.values()].flatMap((list) => list.map((p) => p.notes[0]!.id)));
  const shifted = new Set<string>();

  /** 쓸모가 있고(빠질 주선율이 줄고, 같으면 아슬아슬한 주선율, 그다음 보강 선율이 줄고) 관문을 지나면 받아들인다 */
  const accept = (changes: ReadonlyMap<string, readonly Note[]>): Why | undefined => {
    const next = build(new Map([...edits, ...changes]));
    const then = riskIn(gate.places(next));
    const [was, will] = [orderOf(risk), orderOf(then)];
    const k = will.findIndex((n, i) => n !== was[i]);
    if (k < 0 || will[k]! > was[k]! || then.melody.length > risk.melody.length || then.sounds > risk.sounds) return "useless";
    const fault = gate.commit(next, { kind: "shift" });
    if (fault) return fault.rule === "risk" ? "useless" : fault.rule === "chars" ? "limit" : "blocked";
    edits = new Map([...edits, ...changes]);
    risk = then;
    return undefined;
  };
  /** 길이 후보를 차례로 해 보고 마지막 이유를 돌려준다 */
  const attempt = (trackIds: readonly string[], places: readonly VoicePlace[], pull: (trackId: string, by: Rat) => Note[] | "rest" | "blocked"): Why | undefined => {
    if (trackIds.some((id) => options.locked?.has(id))) return "blocked";
    let why: Why = "blocked";
    for (const { by, ms } of leadsFor(places)) {
      const changes = new Map<string, readonly Note[]>();
      let failed: Why | undefined;
      for (const id of trackIds) {
        const notes = pull(id, by);
        if (typeof notes === "string") {
          failed = notes;
          break;
        }
        changes.set(id, notes);
      }
      failed ??= accept(changes);
      if (failed === undefined) {
        const was = new Map(trackIds.map((id) => [id, new Map(original.get(id)!.map((n) => [n.id, n]))]));
        const before = [...changes].flatMap(([id, notes]) => notes.flatMap((n) => (loud.has(n.id) && !eq(n.start, was.get(id)!.get(n.id)!.start) && !shifted.has(n.id) ? [was.get(id)!.get(n.id)!] : [])));
        for (const n of before) shifted.add(n.id);
        shifts.push({
          trackIds,
          noteIds: before.map((n) => n.id),
          heads: before.flatMap((n) => (headIds.has(n.id) ? [n.id] : [])),
          from: before.reduce((a, n) => (cmp(n.start, a) < 0 ? n.start : a), before[0]!.start),
          to: before.reduce((a, n) => (cmp(endOf(n), a) > 0 ? endOf(n) : a), ZERO),
          last: before.reduce((a, n) => (cmp(n.start, a) > 0 ? n.start : a), ZERO),
          by,
          ms,
          places,
        });
        return undefined;
      }
      why = failed;
    }
    return why;
  };
  if (options.unit === "track") {
    const tracks = song.tracks.filter((t) => team.has(t.id) && t.notes.length > 0).map((t) => t.id);
    const outside = within !== undefined && tracks.some((id) => original.get(id)!.some((n) => !within(id, n.start)));
    const why = outside || splitsRecord(tracks.flatMap((id) => original.get(id)!.map((n) => n.id))) ? "blocked" : attempt(tracks, wanted, (id, by) => pulledTrack(original.get(id)!, silentIn(id), by, profile));
    if (why) skipped[why] += wanted.length;
  } else {
    const phraseAt = new Map([...phrases.values()].flat().flatMap((p) => p.notes.map((n) => [n.id, p] as const)));
    /** 그 자리의 음에서 시작해, 서로 겹쳐 치는 주선율과 보강 선율의 악구를 모두 모은다 */
    const groupOf = (place: VoicePlace) => {
      const group = new Set<Phrase>();
      const todo = place.notes.flatMap((n) => (team.has(n.trackId) ? [phraseAt.get(n.noteId)!] : []));
      for (let p = todo.pop(); p; p = todo.pop()) {
        if (group.has(p)) continue;
        group.add(p);
        for (const n of p.notes) for (const m of mates.get(n.id) ?? []) if (team.has(m.trackId)) todo.push(phraseAt.get(m.noteId)!);
      }
      return group;
    };
    const seen = new Set<Phrase>();
    for (const place of wanted) {
      const group = groupOf(place);
      if ([...group].some((p) => seen.has(p))) continue;
      for (const p of group) seen.add(p);
      const inGroup = wanted.filter((w) => w.notes.some((n) => team.has(n.trackId) && group.has(phraseAt.get(n.noteId)!)));
      // 앞의 소리 나지 않는 음도 짧아지므로 함께 본다
      const touched = [...group].flatMap((p) => [...(p.silent ? [p.silent] : []), ...p.notes].map((n) => ({ trackId: p.trackId, note: n })));
      const tracks = song.tracks.filter((t) => [...group].some((p) => p.trackId === t.id)).map((t) => t.id);
      const outside = within !== undefined && touched.some(({ trackId, note }) => !within(trackId, note.start));
      const why = outside || splitsRecord(touched.map(({ note }) => note.id)) ? "blocked" : attempt(tracks, inGroup, (id, by) => pulled(edits.get(id) ?? original.get(id)!, [...group].filter((p) => p.trackId === id).map((p) => placed(p, edits.get(id))), by, profile));
      if (why) skipped[why] += inGroup.length;
    }
  }
  if (shifts.length === 0) return { ...result, skipped };
  const apart = [...shifted].reduce((n, id) => n + (mates.get(id) ?? []).filter((m) => !shifted.has(m.noteId)).length, 0);
  const players = new Set([...edits.keys()].map((id) => playerOf.get(id)!));
  const sum = (x: Song) => [...gate.measure(x)].reduce((n, [id, m]) => n + (players.has(playerOf.get(id)!) ? m.chars : 0), 0);
  const faults = verifyPlan({ before: song, after: gate.now, profile, canonicalOf: options.canonicalOf, edits: new Set(["shift"]), locked: options.locked, within, melody, sizesOf: (s) => gate.measure(s) });
  return { ...(faults.length > 0 ? { faults } : {}), before: song, after: gate.now, shifts, skipped, risk: { before: count(first), after: count(risk) }, apart, chars: { before: sum(song), after: sum(gate.now) } };
}

/** 앞의 악구가 이미 앞당겨졌으면 그만큼 넓어진 앞뒤 쉼표로 본다 */
function placed(p: Phrase, notes: readonly Note[] | undefined): Phrase {
  if (!notes) return p;
  const i = notes.findIndex((n) => n.id === p.notes[0]!.id);
  const prev = notes[i - 1];
  const next = notes[i + p.notes.length];
  const silent = p.silent && prev?.id === p.silent.id ? prev : undefined;
  return { ...p, silent, room: silent ? silent.start : prev ? endOf(prev) : ZERO, next: next?.start ?? p.next };
}

/** 틱밀기 명령 (실행 취소 한 칸). 계획한 곡이 그대로가 아니면 같은 기준으로 다시 계획한다 */
export function voiceShiftCommand(plan: VoiceShiftPlan, replan: (song: Song) => VoiceShiftPlan, label = "주선율 먼저 시작"): Command {
  return {
    label,
    apply: (song) => {
      const now = song === plan.before ? plan : replan(song);
      return now.faults ? song : now.after;
    },
    invert: (before) => restoreSong(before),
  };
}
