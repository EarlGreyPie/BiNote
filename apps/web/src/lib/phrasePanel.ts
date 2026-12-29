import { add, eq, meterMap, songProfile, sub, ZERO, type Rat, type Song } from "@mmlce/core";
import { measureTracks, type PhrasePlan } from "@mmlce/mml";
import type { SpanIncoming, SpanMarks } from "./similarSpans";

/** 악구 보관함 패널 (실험실 phraseBank)의 화면 없는 부분: 세 보기에 넘길 표시, 글자 수, 들어 볼 범위 */

export type GoodPlan = Extract<PhrasePlan, { ok: true }>;

/**
 * 넣기 전 표시. 비슷한 구간 찾기와 같은 모양(SpanMarks)이라 세 보기가 같은 코드로 그린다.
 * 아직 없는 새 트랙의 음은 보기가 모르는 트랙이므로 같은 악보의 받는 트랙(lead) 것으로 그린다
 */
export function phraseMarks(song: Song, plan: GoodPlan, lead: string | undefined): SpanMarks {
  const here = new Set(song.tracks.map((t) => t.id));
  const starts = new Map(song.tracks.flatMap((t) => t.notes.map((n) => [n.id, n.start] as const)));
  const now = new Map(plan.song.tracks.flatMap((t) => t.notes.map((n) => [n.id, n.start] as const)));
  return {
    from: plan.from,
    to: plan.to,
    incoming: plan.incoming.flatMap((x) =>
      x.notes.map((n): SpanIncoming => ({ trackId: here.has(x.trackId) ? x.trackId : (lead ?? x.trackId), start: n.start, dur: n.dur, pitch: n.pitch, tabString: n.tabString })),
    ),
    removed: plan.removed,
    // 뒤만 남아 시작이 옮겨지는 음은 길이 선으로 나타낼 수 없어 수로만 알린다
    lengths: new Map([...plan.shortened].filter(([id]) => eq(starts.get(id)!, now.get(id)!))),
    volumes: new Map(),
    changed: new Set(),
  };
}

export interface PhraseChars {
  readonly id: string;
  readonly fresh: boolean;
  readonly before: number;
  readonly after: number;
  readonly limit: number;
}
/** 받는 트랙마다의 글자 수 */
export function phraseChars(song: Song, plan: GoodPlan): PhraseChars[] {
  const ids = new Set(plan.incoming.map((x) => x.trackId));
  const players = new Set(plan.song.tracks.filter((t) => ids.has(t.id)).map((t) => t.playerId));
  const was = measureTracks(song, songProfile(song), players);
  const now = measureTracks(plan.song, songProfile(plan.song), players);
  return plan.incoming.flatMap(({ trackId, fresh }) => {
    const m = now.get(trackId);
    return m ? [{ id: trackId, fresh, before: was.get(trackId)?.chars ?? 0, after: m.chars, limit: m.limit }] : [];
  });
}

/** 넣은 소리를 들을 범위: 한 마디 앞부터 한 마디 뒤까지 */
export function heardRange(plan: GoodPlan): readonly [Rat, Rat] {
  const bars = meterMap(plan.song.timeSig);
  const first = bars.barAt(plan.from);
  const from = sub(plan.from, sub(first.end, first.start));
  const last = bars.barAt(plan.to);
  return [from.n < 0 ? ZERO : from, add(plan.to, sub(last.end, last.start))];
}
