import { keepReceived, pedalSpansText, recordMade, withPromise, type Command, type HeardMatch, type LengthFit, type Note, type Song } from "@mmlce/core";
import { setTracksNotes } from "./edit.js";

/**
 * 원곡에 길이 맞추기를 곡에 넣는 명령 (실험실 lengthFit, 설계 8장). 실행 취소 한 칸이지만 만든 기록은 두 겹이다:
 * 손 뗀 자리까지는 lengthFit, 그 위에 페달로 늘인 부분은 페달 넣기와 같은 pedal 기록 (options.source = "reference").
 * 그래야 화음 병합과 오선보의 페달 표시가 고치지 않아도 맞고, 페달만 되돌려 손 길이로 둘 수도 있다
 */
export interface LengthFitChange {
  readonly fit: LengthFit;
  readonly pedal: boolean;
  /** 받은 길이를 음에 보관한다 (이미 보관된 것으로 맞췄으면 없음) */
  readonly keep?: HeardMatch | undefined;
  /** 창에서 고른 것 (두 기록에 같이 적는다) */
  readonly options: Readonly<Record<string, unknown>>;
  readonly picked: readonly string[];
}

/** 계획의 길이와 트랙만 지금 곡에 옮긴다: 음마다 붙은 표시(받은 길이, 만든 기록)는 지금 곡의 것을 지킨다 */
function patched(song: Song, changes: LengthFit["hand"]["changes"], label: string): Song {
  if (changes.length === 0) return song;
  const now = new Map(song.tracks.flatMap((t) => t.notes.map((n) => [n.id, n] as const)));
  const next = changes.map((c) => ({ trackId: c.trackId, notes: c.notes.map((n): Note => ({ ...(now.get(n.id) ?? n), dur: n.dur, tie: n.tie })) }));
  return setTracksNotes(next, label, "hold").apply(song);
}

/** 받은 길이만 음에 적는다. 음과 글은 그대로라 원문도 버리지 않는다 */
function withKept(song: Song, match: HeardMatch | undefined): Song {
  const kept = new Map(match ? keepReceived(song, match).map((c) => [c.trackId, c.notes]) : []);
  return kept.size === 0 ? song : { ...song, tracks: song.tracks.map((t) => (kept.has(t.id) ? { ...t, notes: kept.get(t.id)! } : t)) };
}

export function lengthFitCommand(change: LengthFitChange, label: string, base?: (song: Song) => Song): Command {
  const { fit, options } = change;
  const picked = [...change.picked];
  const self: Command = {
    label,
    apply(song) {
      const from = base ? base(song) : song;
      // 다시 고치기에서 옛 기록을 되돌리지 못했으면(창을 연 사이 곡이 바뀜) 아무것도 바꾸지 않는다
      if (base && from === song) return song;
      // 받은 길이를 먼저 적는다: 기록 속 원래 음에도 남아, 되돌린 뒤에도 다시 받지 않고 맞출 수 있다
      const start = withKept(from, change.keep);
      const hand = recordMade(start, patched(start, fit.hand.changes, label), { tool: "lengthFit", options, picked });
      if (!change.pedal || fit.sustained.length === 0) return hand;
      const under = hand.made?.at(-1);
      const pedal = { ...options, source: "reference", spans: pedalSpansText(fit.spans), ...(hand !== start && under?.tool === "lengthFit" ? { base: under.id } : {}) };
      return recordMade(hand, patched(hand, fit.pedal.changes, label), { tool: "pedal", options: pedal, picked });
    },
    invert: (before) => ({ label, apply: () => before, invert: () => self }),
    ...(base ? { promiseBase: base } : {}),
  };
  // 약속: 트랙 끝·악보 길이가 줄지 않고 템포·박자·조표·메모는 그대로 (길이만 바꾸고, 페달은 빈 트랙으로 옮기기도 한다)
  return withPromise(self, {});
}

/** 원곡에 길이 맞추기로 만든 기록인지 */
export function isLengthFitRecord(record: { readonly tool: string; readonly options: unknown }): boolean {
  return record.tool === "lengthFit" || (record.tool === "pedal" && !!record.options && typeof record.options === "object" && (record.options as Record<string, unknown>)["source"] === "reference");
}

/** 한 번에 만든 두 겹 기록의 id (손 길이, 페달 순). 한쪽만 남았으면 그것만. 길이 맞추기 기록이 아니면 빈 목록 */
export function lengthFitRecords(song: Song, recordId: string): string[] {
  const records = song.made ?? [];
  const record = records.find((r) => r.id === recordId);
  if (!record || !isLengthFitRecord(record)) return [];
  const baseOf = (r: typeof record) => (r.options as Record<string, unknown> | undefined)?.["base"];
  const hand = record.tool === "lengthFit" ? record : records.find((r) => r.tool === "lengthFit" && r.id === baseOf(record));
  const pedal = record.tool === "pedal" ? record : records.find((r) => r.tool === "pedal" && isLengthFitRecord(r) && baseOf(r) === record.id);
  return [hand, pedal].flatMap((r) => (r ? [r.id] : []));
}
