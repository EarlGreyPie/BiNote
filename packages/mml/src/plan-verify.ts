import { cmp, eq, trackInstrument, type GameProfile, type Rat, type Song, type Track } from "@mmlce/core";
import { textMatches } from "./compare.js";
import { soundGroups } from "./distribute.js";
import { mixKey } from "./mix-key.js";
import { parseMml } from "./parser.js";
import { songForOutput } from "./pitchless.js";
import { isCut, isGone, isMoved, isRevoiced, isSame, isShifted, ledgerOf, pitchChange, type Ledger, type LedgerLine } from "./plan-ledger.js";
import { isLoneScore, scoreEnds, sheetEnd, songEnd } from "./score-end.js";
import { measureTracks, outgrown, type TrackMeasure } from "./track-measure.js";
import { voiceDrops, type VoiceDropOptions } from "./voice-limit.js";
import { compareRisk, riskOf, RISK_RULES, type PlanEdit, type VoiceNames } from "./voice-risk.js";

/**
 * 끝 확인: 계획의 결과가 지켜야 할 조건을 받은 곡과 결과 곡을 직접 견줘 모두 본다. 앱은 계획을 보일 때마다, 무작위 곡 시험은 곡마다 같은 함수를 부른다.
 * 어기면 그 계획은 적용하지 않는다 (blockingFaults). 조건의 번호는 설계("누락음 고치기와 곡 전체 계획 재설계") 5장의 차례다.
 * 14번(보강 선율은 확실히 아홉 번째일 때만)은 고르는 쪽만 알 수 있어 claims로 받고, 17번부터 19번(되풀이, 실행 취소, 기준 묶음)은 시험이 본다
 */
export type PlanRule =
  | 1 // 받은 곡의 음은 모두 장부에 한 줄씩 있고, 하려던 일에 맞는 바뀜만 있다
  | 2 // 내력 없는 음이 없고 id가 겹치지 않는다
  | 3 // 범위 밖, 잠근 트랙, 만든 기록의 음은 바뀌지 않는다
  | 4 // 시작은 주선율 먼저 시작에서만, 높이는 한 옥타브 옮기기에서만 바뀐다
  | 5 // 정도 0은 음을 바꾸지 않는다
  | 6 // 악보 끝, 장의 끝, 템포, 박자가 그대로다
  | 7 // 게임 글을 다시 읽으면 결과 곡과 같다
  | 8 // 한도 안이던 트랙은 한도 안이다. 넘으면 막혔다고 알린다
  | 9 // 음이 있는 트랙 수가 목표를 넘지 않는다
  | 10 // 옮긴 음은 소리가 같은 트랙에만 있다
  | 11 // 들리던 주선율은 들린다
  | 12 // 빠지거나 아슬아슬한 주선율 수가 늘지 않는다
  | 13 // 고치기와 되살리기를 지나면 어느 음도 전보다 더 빠지지 않는다
  | 15 // 적힌 수가 직접 견준 수와 같다
  | 16; // 뺀 음으로 표시한 음은 결과에 없고, 결과에 있는 음은 뺀 음으로 표시되지 않는다

export interface PlanFault {
  readonly rule: PlanRule;
  /** 어디서 어긋났는지 (진단용. 음 id, 트랙 id 등) */
  readonly at: string;
}

export interface PlanCheck {
  readonly before: Song;
  readonly after: Song;
  readonly profile: GameProfile;
  readonly canonicalOf?: VoiceDropOptions["canonicalOf"] | undefined;
  /** 계획이 한 일들 */
  readonly edits: ReadonlySet<PlanEdit>;
  readonly locked?: ReadonlySet<string> | undefined;
  readonly within?: ((trackId: string, at: Rat) => boolean) | undefined;
  /** 주선율 트랙 (받은 곡의 트랙) */
  readonly melody?: ReadonlySet<string> | undefined;
  /** 트랙 수 목표 */
  readonly target?: number | undefined;
  /** 악보를 모았으면 없어진 악보 → 받은 악보 */
  readonly joined?: ReadonlyMap<string, string> | undefined;
  /** 누락음을 견줄 곡. 병합은 누가 어느 자리에서 나는지를 바꾸므로, 병합한 계획은 병합한 뒤의 곡과 견준다. 없으면 before */
  readonly heardFrom?: Song | undefined;
  /** 이미 잰 글자 수가 있으면 (없으면 새로 잰다) */
  readonly sizesOf?: ((song: Song) => ReadonlyMap<string, TrackMeasure>) | undefined;
  /** 화면에 적는 것 */
  readonly claims?: PlanClaims | undefined;
}

export interface PlanClaims {
  /** 뺀 음으로 표시한 음 (받은 곡의 첫 음 id)과 끝을 줄인 음 */
  readonly removed: readonly string[];
  readonly cut?: readonly string[] | undefined;
  /** 맞지 않는다고 알린 트랙 */
  readonly blocked?: ReadonlySet<string> | undefined;
}

const headOf = (l: LedgerLine) => l.unit.notes[0]!;

/** 받은 곡의 음으로 본 이름과 주선율 (받은 곡에서 주선율 트랙에 있던 음). 병합이나 분산으로 다른 트랙에 가도 따라간다 */
export function namesFrom(ledger: Pick<Ledger, "homeOf">, melody: ReadonlySet<string> | undefined): VoiceNames {
  return {
    nameOf: (id) => {
      const l = ledger.homeOf(id);
      return l ? headOf(l).id : id;
    },
    isMelody: (id) => melody !== undefined && melody.size > 0 && melody.has(ledger.homeOf(id)?.unit.trackId ?? ""),
  };
}

/** 이 일들로 생길 수 있는 바뀜인지 */
function unlike(l: LedgerLine, edits: ReadonlySet<PlanEdit>): PlanRule | undefined {
  // 병합과 한 권에 맞추기는 볼륨, 끝, 이어 붙이기를 저마다 바꾼다
  const free = isFree(edits);
  const removes = free || edits.has("voice");
  const silent = headOf(l).vol === 0;
  const pitch = isGone(l) ? 0 : pitchChange(l);
  if (pitch !== 0 && !(edits.has("octave") && Math.abs(pitch) === 12)) return 4;
  if (isGone(l)) return removes || (edits.has("shift") && silent) ? undefined : 1;
  // 앞당기기만 한다
  if (isShifted(l) && !edits.has("merge") && !(edits.has("shift") && cmp(l.now[0]!.note.start, headOf(l).start) < 0)) return 4;
  if (!free && (isRevoiced(l) || l.strikes > 1)) return 1;
  if (!free && !edits.has("revive") && l.endNow && cmp(l.endNow, l.end) > 0) return 1;
  if (isCut(l) && !removes && !edits.has("shift")) return 1;
  if (isMoved(l) && !free && !edits.has("spread") && !edits.has("revive")) return 1;
  return undefined;
}

/** 병합이나 한 권에 맞추기가 든 계획인지 */
const isFree = (edits: ReadonlySet<PlanEdit>) => edits.has("merge") || edits.has("fit");

/** 트랙이 어떤 소리로 나는지. 악보를 모으면 연주자는 달라진다 */
const soundKey = (song: Song, t: Track): string => {
  const inst = trackInstrument(song, t);
  return `${inst.canonical}|${inst.program ?? ""}|${t.mute}|${t.solo}|${mixKey(t)}`;
};

export interface LineRules extends Pick<PlanCheck, "edits" | "locked" | "within" | "joined"> {
  readonly before: Song;
  readonly after: Song;
  readonly profile: GameProfile;
}

/** 음 하나하나의 조건 (1, 3, 4, 5, 10). 관문은 바뀐 음마다, 끝 확인은 모든 음에 같은 함수를 쓴다 */
export function lineTest({ before, after, profile, edits, locked, within, joined }: LineRules): (l: LedgerLine) => PlanFault | undefined {
  const free = isFree(edits);
  const wholeRecords = edits.has("shift") || edits.has("octave");
  let groups: readonly [Map<string, string>, Map<string, string>] | undefined;
  const [was, now] = [new Map(before.tracks.map((t) => [t.id, t])), new Map(after.tracks.map((t) => [t.id, t]))];
  return (l) => {
    if (isSame(l)) return undefined;
    const { trackId, notes } = l.unit;
    const id = headOf(l).id;
    if (edits.size === 0) return { rule: 5, at: id };
    if (locked && locked.size > 0 && (locked.has(trackId) || l.now.some((x) => locked.has(x.trackId)))) return { rule: 3, at: `locked ${id}` };
    // 옥타브는 범위 안에서 시작하는 묶음을 통째로 옮긴다
    if (within && !(edits.has("octave") ? notes.slice(0, 1) : notes).every((n) => within(trackId, n.start))) return { rule: 3, at: `outside ${id}` };
    // 병합과 맞추기는 만든 기록을 저마다의 규칙으로 다루고 (merge-groups), 주선율 먼저 시작과 옥타브는 기록을 통째로 옮긴다
    if (!free && !wholeRecords && notes.some((n) => n.made !== undefined)) return { rule: 3, at: `made ${id}` };
    const wrong = unlike(l, edits);
    if (wrong) return { rule: wrong, at: id };
    for (const x of l.now) {
      if (x.trackId === trackId) continue;
      const [from, to] = [was.get(trackId)!, now.get(x.trackId)!];
      groups ??= [soundGroups(before, profile), soundGroups(after, profile)];
      const same = free ? soundKey(before, from) === soundKey(after, to) && (joined?.get(from.playerId) ?? from.playerId) === to.playerId : groups[0].get(trackId) === groups[1].get(x.trackId);
      if (!same) return { rule: 10, at: `${id} ${trackId}>${x.trackId}` };
    }
    return undefined;
  };
}

const filled = (song: Song) => song.tracks.filter((t) => t.notes.length > 0).length;

/** 게임에 넣는 글로 보아 음이 있는 악보가 모두 한 자리에서 끝나는지 */
function endTogether(song: Song, sizes: ReadonlyMap<string, TrackMeasure>, profile: GameProfile): boolean {
  const ends = new Map<string, Rat>();
  const played = new Set(song.tracks.filter((t) => t.notes.length > 0).map((t) => t.playerId));
  for (const t of song.tracks) {
    if (!played.has(t.playerId)) continue;
    const end = parseMml(sizes.get(t.id)?.text ?? "", { lengths: profile.length }).gameEnd;
    const was = ends.get(t.playerId);
    if (!was || cmp(end, was) > 0) ends.set(t.playerId, end);
  }
  const [first, ...rest] = ends.values();
  return rest.every((e) => eq(e, first!));
}

/** 조건을 어긴 곳들. 없으면 빈 목록. 조건마다 처음 어긴 곳만 적는다 */
export function verifyPlan(check: PlanCheck, ledger: Ledger = ledgerOf(check.before, check.after)): PlanFault[] {
  const { before, after, profile, edits, claims } = check;
  const found = new Map<PlanRule, PlanFault>();
  const fault = (rule: PlanRule, at: string) => {
    if (!found.has(rule)) found.set(rule, { rule, at });
  };
  if (after === before) return claims && claims.removed.length + (claims.cut?.length ?? 0) > 0 ? [{ rule: 15, at: "same song" }] : [];
  const lines = [...ledger.lines.values()];
  // 떼어 낸 악보(scoreAlone)는 후보를 만들 때만 쓴다
  if (isLoneScore(after)) fault(6, "lone score");

  // ---- 음 ----
  if (ledger.strays.length > 0) fault(2, ledger.strays[0]!);
  if (ledger.repeats.length > 0) fault(2, ledger.repeats[0]!);
  const free = isFree(edits);
  const test = lineTest(check);
  for (const l of lines) {
    const wrong = test(l);
    if (wrong) fault(wrong.rule, wrong.at);
  }

  // ---- 악보 ----
  if (before.tempo !== after.tempo && JSON.stringify(before.tempo) !== JSON.stringify(after.tempo)) fault(6, "tempo");
  if (before.timeSig !== after.timeSig && JSON.stringify(before.timeSig) !== JSON.stringify(after.timeSig)) fault(6, "timeSig");
  if (!eq(songEnd(before, profile), songEnd(after, profile))) fault(6, "song");
  // 악보를 모으거나 트랙을 지우면 악보마다의 끝은 견줄 짝이 없고, 짧은 악보를 채우는 자리(sheetEnd)도 남은 악보에 따라 정해진다. 짧은 악보는 게임 글이 그 자리까지 채운다
  if (!free) {
    if (!eq(sheetEnd(before), sheetEnd(after))) fault(6, "sheet");
    const ends = scoreEnds(after, profile);
    scoreEnds(before, profile).forEach((e, k) => ends[k] && eq(e, ends[k]) || fault(6, `score ${k}`));
  }
  const sizesOf = check.sizesOf ?? ((song: Song) => measureTracks(song, profile));
  const sizes = sizesOf(after);
  const kept = new Set(before.tracks);
  const changed = new Set(after.tracks.filter((t) => !kept.has(t)).map((t) => t.id));
  for (const t of songForOutput(after, profile).tracks) {
    const m = changed.has(t.id) ? sizes.get(t.id) : undefined;
    if (!m || !m.writable) continue;
    if (!textMatches(parseMml(m.text, { lengths: profile.length }).notes, t.notes, profile.length)) fault(7, t.id);
  }
  // 합주에서 되풀이해도 어긋나지 않게, 함께 끝나던 악보들은 남은 악보끼리 여전히 함께 끝난다
  if (free && !endTogether(after, sizes, profile) && endTogether(before, sizesOf(before), profile)) fault(6, "together");
  const sizesWas = sizesOf(before);
  if (free) {
    for (const [id, m] of sizes) if (m.chars > m.limit && !claims?.blocked?.has(id)) fault(8, id);
  } else if (!edits.has("octave")) {
    for (const id of outgrown(sizesWas, sizes)) if (!claims?.blocked?.has(id)) fault(8, id);
  }
  for (const [id, m] of sizes) if (!m.writable && sizesWas.get(id)?.writable !== false) fault(8, `unwritable ${id}`);
  if (check.target !== undefined && filled(after) > Math.max(check.target, filled(before))) fault(9, `${filled(after)}`);

  // ---- 누락음 ----
  const heard = check.heardFrom ?? before;
  const rules = [...edits].filter((e) => RISK_RULES[e].melody);
  if (profile.voiceLimit && rules.length > 0) {
    const options = check.canonicalOf ? { canonicalOf: check.canonicalOf } : {};
    const names = namesFrom(ledger, check.melody);
    const base = heard === before ? names : namesFrom(ledgerOf(before, heard), check.melody);
    const [a, b] = [riskOf(voiceDrops(heard, profile, options), base), riskOf(voiceDrops(after, profile, options), names)];
    // 여러 일을 함께 했으면 가장 느슨한 것으로 본다 (주선율 먼저 시작은 반주가 대신 빠지게 하고, 한 권에 맞추기는 쉼표를 메워 음이 길어진다). 병합은 견줄 곡(heardFrom)에 이미 들었다
    const loose = [...edits].filter((e) => e !== "merge").map((e) => RISK_RULES[e]);
    const why = compareRisk(a, b, { melody: true, others: loose.every((r) => r.others), count: loose.some((r) => r.count) && !edits.has("fit") });
    if (why) fault(why === "newly" ? 11 : why === "melody" || why === "near" ? 12 : 13, why);
  }

  // ---- 적힌 것 ----
  if (claims) {
    const gone = new Set(lines.filter((l) => isGone(l) && (headOf(l).vol > 0 || !edits.has("shift"))).map((l) => headOf(l).id));
    const said = new Set(claims.removed);
    for (const id of said) if (!gone.has(id)) fault(16, id);
    for (const id of gone) if (!said.has(id)) fault(15, id);
    if (said.size !== claims.removed.length) fault(15, "twice");
    if (claims.cut) {
      const cut = new Set(lines.filter(isCut).map((l) => headOf(l).id));
      const told = new Set(claims.cut);
      for (const id of told) if (!cut.has(id)) fault(15, `cut ${id}`);
      for (const id of cut) if (!told.has(id)) fault(15, `not told ${id}`);
    }
  }
  return [...found.values()].sort((a, b) => a.rule - b.rule);
}

/**
 * 적용을 막을 어긋남: 장부와 구조의 조건. 누락음의 결과(11부터 13)는 계산이 틀린 것이 아니라 글자 수나 트랙 수와 맞바꾼 것일 수 있어, 곡 전체 계획은 막지 않고 자리를 알린다.
 * 단계 하나로 된 계획(누락음 고치기, 주선율 먼저 시작, 옥타브)은 관문이 바로 거절하므로 모든 조건이 막는다
 */
export const blockingFaults = (faults: readonly PlanFault[]): readonly PlanFault[] => faults.filter((f) => f.rule < 11 || f.rule > 13);

/** 진단에 적는 한 줄 */
export const faultText = (faults: readonly PlanFault[]): string => faults.map((f) => `${f.rule}: ${f.at}`).join(", ");

/** 화면에 보일 확인 번호 */
export const faultRules = (faults: readonly PlanFault[]): string => [...new Set(faults.map((f) => f.rule))].join(", ");
