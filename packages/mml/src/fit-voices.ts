import { add, cmp, eq, sub, tempoClock, toFloat, type Note, type Rat, type Song } from "@mmlce/core";
import { soundGroups } from "./distribute.js";
import { noteChains } from "./merge.js";
import { fitOneBook } from "./one-book.js";
import { rewriteTracks, type PlanGate } from "./plan-gate.js";
import { isGone, sortedNotes, type Ledger } from "./plan-ledger.js";
import { putTracks, scoreAlone } from "./score-end.js";
import { fixVoices, type VoiceFixOptions } from "./voice-fix.js";
import type { VoicePlace } from "./voice-limit.js";

/**
 * 곡 전체 계획의 연주 누락음 단계. 고치는 규칙은 voice-fix.ts(fixVoices)이고, 받아들일지는 관문(plan-gate.ts)이 정한다. 여기서는 다른 단계와 잇는 일만 한다.
 * - 끝을 줄여 늘어난 글자는 화음 분산이 받아 줄 수 있을 때만 두고, 아니면 한도 안에서 고친다.
 * - 뒤 단계가 끝나면 다시 센다: 늘어난 자리는 한 번 더 고치고, 고치지 않아도 되게 된 음은 되돌린다.
 * 설계: 설계_연주누락음_덜빼기_종합.md 6장
 */

export type FitPlanVoiceFix = Omit<VoiceFixOptions, "locked" | "only" | "within" | "distribute" | "mayGrow" | "spots">;

/** 이 곡에서 이 악보를 맞출 때 목표 때문에 쓸 수 없는 빈 트랙. 뒤의 맞추기 단계와 같은 계산(fit-plan.ts의 seatsOf)을 받는다 */
export type ClosedSeats = (song: Song, playerId: string) => readonly string[];

/**
 * 늘어난 글자를 화음 분산이 받아 주는지. 넘친 악보를 맞추기 단계와 같은 차례(많이 넘친 것부터)와 같은 빈 트랙으로 나눠 본다.
 * 고치기 전부터 넘치던 악보는 맞지 않아도 되지만, 먼저 쓰는 빈 트랙은 센다
 */
function absorbed(gate: PlanGate, after: Song, locked: ReadonlySet<string>, closed: ClosedSeats): boolean {
  const grown = gate.overflow(after);
  if (grown.size === 0) return true;
  const sizes = gate.measure(after);
  const excess = new Map<string, number>();
  for (const t of after.tracks) {
    const m = sizes.get(t.id)!;
    if (m.chars > m.limit) excess.set(t.playerId, Math.max(excess.get(t.playerId) ?? 0, m.chars - m.limit));
  }
  let now = after;
  for (const [id] of [...excess].sort((a, b) => b[1] - a[1])) {
    const one = fitOneBook(scoreAlone(now, id), gate.profile, new Set([...locked, ...closed(now, id)]));
    if (one) now = putTracks(now, one.song);
    else if (after.tracks.some((t) => t.playerId === id && grown.has(t.id))) return false;
  }
  return true;
}

/**
 * 관문의 지금 곡에서 연주 누락음을 고치고, 고치려는 자리 가운데 남은 자리를 알려 준다. fix의 주선율과 보강 선율은 계획이 받은 곡의 트랙이고, 병합이나 분산으로 다른 트랙에 간 음도 따라간다.
 * closed를 주면 분산이 받아 줄 수 있을 때 글자가 늘어도 되고, 없으면 처음부터 한도 안에서 고친다 (뒤 단계가 끝난 뒤 한 번 더 고칠 때)
 */
export function voiceStage(gate: PlanGate, fix: FitPlanVoiceFix, locked: ReadonlySet<string>, closed?: ClosedSeats): readonly VoicePlace[] {
  const options: VoiceFixOptions = { ...fix, locked };
  if (closed) {
    const free = fixVoices(gate, { ...options, mayGrow: true });
    if (absorbed(gate, free.after, locked, closed) && !gate.commit(free.after, { kind: "voice", mayGrow: true })) return free.open;
  }
  const plan = fixVoices(gate, options);
  return gate.commit(plan.after, { kind: "voice" }) ? plan.targets : plan.open;
}

/** 되돌려 볼 고침 하나. 뺀 음이면 notes가 뺀 음들이고, 끝을 줄인 음이면 end가 옛 끝이다 */
interface Undo {
  readonly head: string;
  readonly trackId: string;
  readonly notes: readonly Note[];
  readonly end?: Rat;
}

/**
 * 뒤 단계에서 음이 더 빠지거나 짧아져 고치지 않아도 되게 된 음을 되돌린다. 뺀 음부터, 큰 음부터 하나씩 되돌려 관문에 묻는다. 되살린 음 수를 돌려준다.
 * 제 트랙에 자리가 없으면 소리가 같은 다른 트랙에 넣는다. 앞자리의 음은 앞자리에만, 새 트랙은 목표 안에서만 쓰는 것도 관문이 본다.
 * was = 고치기 전의 장부, voiced = 고친 바로 뒤의 장부. 그 뒤에 빠지거나 짧아진 음의 둘레만 해 본다.
 * near = 아슬아슬한 자리까지 고쳤으면 다시 꽉 차게 되는 음은 되돌리지 않는다
 */
export function reviveVoices(gate: PlanGate, was: Ledger, voiced: Ledger, locked: ReadonlySet<string>, near = false): number {
  const rule = gate.profile.voiceLimit;
  if (!rule) return 0;
  const now = gate.ledger();
  const undos: Undo[] = [];
  const freed: Rat[][] = [];
  for (const [head, l] of now.lines) {
    const [a, b] = [was.lines.get(head)!, voiced.lines.get(head)!];
    if (isGone(a)) continue;
    const trackId = a.now[0]!.trackId;
    if (isGone(b)) {
      if (isGone(l) && a.now.every((x) => x.trackId === trackId)) undos.push({ head, trackId, notes: a.now.map((x) => x.note) });
      continue;
    }
    if (isGone(l) || cmp(l.endNow!, b.endNow!) < 0) freed.push([b.now[0]!.note.start, b.endNow!]);
    else if (cmp(b.endNow!, a.endNow!) < 0 && eq(l.endNow!, b.endNow!) && l.strikes === a.strikes) undos.push({ head, trackId, notes: a.now.map((x) => x.note), end: a.endNow! });
  }
  if (undos.length === 0 || freed.length === 0) return 0;
  const secondsAt = tempoClock(gate.now.tempo);
  const gaps = freed.map(([from, to]) => [secondsAt(from!), secondsAt(to!) + rule.holdMs / 1000] as const);
  const endOf = (n: Note) => add(n.start, n.dur);
  const around = (u: Undo) => {
    const [from, to] = [secondsAt(u.notes[0]!.start), secondsAt(endOf(u.notes.at(-1)!)) + rule.holdMs / 1000];
    return gaps.some(([a, b]) => a < to && from < b);
  };
  const length = (u: Undo) => u.notes.reduce((n, x) => n + toFloat(x.dur), 0);
  const list = undos.filter(around).sort((a, b) => Number(!!a.end) - Number(!!b.end) || b.notes[0]!.vol - a.notes[0]!.vol || length(b) - length(a));
  let revived = 0;
  const risky = (song: Song) => new Set(gate.places(song).flatMap((p) => p.notes.map((n) => n.noteId)));
  /** 되돌려도 되는지 물어 받아들인다. full = 자리가 다시 꽉 찬다 */
  const take = (trackId: string, notes: readonly Note[]) => {
    const next = rewriteTracks(gate.now, gate.profile, [{ trackId, notes: sortedNotes(notes) }]);
    if (near) {
      const was = risky(gate.now);
      if ([...risky(next)].some((id) => !was.has(id))) return "full";
    }
    return gate.commit(next, { kind: "revive" })?.rule;
  };
  for (const u of list) {
    if (u.end) {
      const last = now.lines.get(u.head)!.now.at(-1)!;
      const t = gate.now.tracks.find((x) => x.id === last.trackId)!;
      if (locked.has(t.id) || t.notes.some((n) => n.id !== last.note.id && cmp(n.start, last.note.start) >= 0 && cmp(n.start, u.end!) < 0)) continue;
      take(t.id, t.notes.map((n) => (n.id === last.note.id ? { ...n, dur: sub(u.end!, n.start) } : n)));
      continue;
    }
    const home = gate.now.tracks.find((t) => t.id === u.trackId);
    if (!home) continue;
    const groups = soundGroups(gate.now, gate.profile);
    const [from, to] = [u.notes[0]!.start, endOf(u.notes.at(-1)!)];
    for (const seat of [home, ...gate.now.tracks.filter((t) => t !== home && groups.get(t.id) === groups.get(home.id))]) {
      if (locked.has(seat.id) || seat.notes.some((n) => cmp(n.start, to) < 0 && cmp(endOf(n), from) > 0)) continue;
      const notes = sortedNotes([...seat.notes, ...u.notes]);
      // 바로 앞 음의 &가 넣은 음에 이어지지 않아야 한다
      if (noteChains(notes).some((c) => c.includes(u.notes[0]!) && c.length > u.notes.length)) continue;
      const fault = take(seat.id, notes);
      if (!fault) revived++;
      // 누락음은 어느 트랙에 넣어도 거의 같다
      if (!fault || fault === "risk" || fault === "full") break;
    }
  }
  return revived;
}
