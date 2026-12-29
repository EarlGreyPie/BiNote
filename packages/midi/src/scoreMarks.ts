import {
  add,
  cmp,
  crossesTimbre,
  foldPitch,
  holdsTone,
  mul,
  planLegato,
  rat,
  recordMade,
  roomBefore,
  shortestLength,
  soundingRangeOf,
  sub,
  trackIndex,
  trackInstrument,
  type GameProfile,
  type Note,
  type Rat,
  type Song,
} from "@mmlce/core";
import { canWriteExactly } from "@mmlce/mml";
import type { GridNote } from "./quantize.js";

/**
 * 악보(MusicXML)에서 고른 것만 굽는 기호 (악상기호 설계 묶음 D·F, 1.1.5): 이음줄과 꾸밈음.
 * 화음 압축·성부 나누기·채우기까지 끝난 곡에 건다. 그래야 이어질 음이 어느 트랙에 갔는지 알고, 게임 길이로 쓸 수 있는지 잴 수 있다.
 * sources: 곡의 음 id → 그 음이 된 악보 음 (이음줄·꾸밈음이 달린 것만)
 */
export type SlurMode = "keep" | "join" | "tie";

export interface SlurReport {
  /** 늘여 이은 음 수(join) 또는 넣은 & 수(tie) */
  readonly made: number;
  /** 잇지 않은 음 수 (join: 게임 길이로 쓸 수 없음, tie: 아래 까닭) */
  readonly skipped: number;
  /** tie: 소리가 줄어드는 악기라 잇지 않은 음 수 */
  readonly fading: number;
}

type Sources = ReadonlyMap<string, GridNote>;
const end = (n: { readonly start: Rat; readonly dur: Rat }) => add(n.start, n.dur);

export function applySlurs(song: Song, sources: Sources, mode: "join" | "tie", profile: GameProfile): { song: Song; report: SlurReport } {
  return mode === "join" ? joinSlurs(song, sources, profile) : tieSlurs(song, sources, profile);
}

/** 이음줄 안의 음을 다음 음 시작까지 늘인다. "다음 음까지 늘이기"와 같은 계산이고 틈 길이는 가리지 않는다 */
function joinSlurs(song: Song, sources: Sources, profile: GameProfile): { song: Song; report: SlurReport } {
  const picked = song.tracks.flatMap((t) => t.notes.filter((n) => sources.get(n.id)?.slurTo));
  const plan = planLegato(song, picked, {
    canWrite: (d) => canWriteExactly(d, profile.length),
    until: (tail) => sources.get(tail.id)?.slurTo,
  });
  const changed = new Map(plan.changes.map((c) => [c.trackId, c.notes]));
  return {
    song: changed.size === 0 ? song : { ...song, tracks: song.tracks.map((t) => ({ ...t, notes: changed.get(t.id) ?? t.notes })) },
    report: { made: plan.made, skipped: plan.skipped.unwritable, fading: 0 },
  };
}

/**
 * 이음줄 안의 맞닿은 음을 &로 잇는다. 게임은 &로 이은 뒤 음을 다시 치지 않으므로 소리가 줄어드는 악기에서는 잇지 않고,
 * 음색 경계를 넘거나 사슬 첫 음과 너무 멀면(tieBendLimit) 거기서 끊는다. 같은 높이도 잇지 않는다: 이음줄 안의 되풀이한 음은 다시 치는 음이다
 */
function tieSlurs(song: Song, sources: Sources, profile: GameProfile): { song: Song; report: SlurReport } {
  let made = 0;
  let skipped = 0;
  let fading = 0;
  const tracks = song.tracks.map((t) => {
    const instrument = trackInstrument(song, t).canonical;
    const slurred = t.notes.filter((n) => sources.get(n.id)?.slurTo).length;
    if (slurred === 0) return t;
    if (!holdsTone(profile, instrument)) {
      fading += slurred;
      return t;
    }
    const range = soundingRangeOf(profile, instrument);
    const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    let head: number | undefined;
    const notes = sorted.map((n, i): Note => {
      const first = head ?? foldPitch(n.pitch, range);
      head = undefined;
      const to = sources.get(n.id)?.slurTo;
      if (!to) return n;
      const next = sorted[i + 1];
      const joined =
        !!next &&
        cmp(end(n), next.start) === 0 &&
        cmp(next.start, to) === 0 &&
        next.pitch !== n.pitch &&
        !crossesTimbre(profile, instrument, n.pitch, next.pitch) &&
        Math.abs(foldPitch(next.pitch, range) - first) <= profile.tieBendLimit;
      if (!joined) {
        skipped++;
        return n;
      }
      made++;
      head = first;
      return { ...n, tie: "next" };
    });
    return { ...t, notes };
  });
  return { song: made > 0 ? { ...song, tracks } : song, report: { made, skipped, fading } };
}

/**
 * 악보의 꾸밈음을 "박 앞에서" 방식으로 넣는다 (꾸밈음 창과 같은 자리 판정): 게임에서 가장 짧은 음으로, 앞 음이나 앞 쉼표의 꼬리를 깎는다.
 * 본음은 제자리다. 자리가 모자라거나 남는 길이를 쓸 수 없으면 그 묶음은 넣지 않는다.
 * 묶음마다 만든 기록(grace)을 남겨 꾸밈음 창으로 만든 것처럼 되돌리거나 다시 고칠 수 있다
 */
/** keepTies: 앞 음에서 &로 이어 받은 본음에는 넣지 않는다 (먼저 옮긴 슬라이드·해머링이 끊기지 않게) */
export function applyGraces(song: Song, sources: Sources, profile: GameProfile, options: { readonly keepTies?: boolean } = {}): { song: Song; placed: Set<string> } {
  const placed = new Set<string>();
  const shortest = shortestLength(profile.length);
  const canWrite = (d: Rat) => canWriteExactly(d, profile.length);
  let count = 0;
  let out = song;
  for (const track of song.tracks) {
    // 본음은 제자리이고 깎는 음은 바로 앞 음 하나뿐이라, 한 트랙의 꾸밈음끼리는 서로 자리를 바꾸지 않는다
    const index = trackIndex(track.notes);
    for (const main of index.sorted) {
      const grace = sources.get(main.id)?.grace;
      // 이음줄로 &가 걸린 본음도 받는다: 꾸밈음이 사이에 들어가면 그 &는 풀리고 본음을 새로 친다
      if (!grace || (options.keepTies && index.isHeld(main))) continue;
      const total = mul(shortest, rat(grace.notes.length));
      const room = roomBefore(index, main, total, canWrite, shortest);
      if (!room.ok) continue;
      const from = sub(main.start, total);
      const added = grace.notes.map((g, i): Note => ({
        id: `g${++count}`,
        start: add(from, mul(shortest, rat(i))),
        dur: shortest,
        pitch: g.pitch,
        vol: main.vol,
        tie: "none",
        ...(g.string !== undefined ? { tabString: g.string } : {}),
      }));
      placed.add(grace.id);
      out = withGrace(out, track.id, main, added, room.prev, shortest);
    }
  }
  return { song: out, placed };
}

/** 꾸밈음 묶음 하나를 넣고 만든 기록을 남긴다. 기록의 설정은 꾸밈음 창이 읽는 모양이다 (apps/web graceOptions.ts GraceMade) */
function withGrace(song: Song, trackId: string, main: Note, added: readonly Note[], prev: Note | undefined, length: Rat): Song {
  const tracks = song.tracks.map((t) => {
    if (t.id !== trackId) return t;
    const kept = prev ? t.notes.map((n) => (n.id === prev.id ? { ...n, dur: prev.dur, tie: prev.tie } : n)) : t.notes;
    return { ...t, notes: [...kept, ...added].sort((a, b) => cmp(a.start, b.start)) };
  });
  return recordMade(song, { ...song, tracks }, {
    tool: "grace",
    options: { choice: { offsets: added.map((g) => g.pitch - main.pitch), length: String(length.d), timing: "before", tie: false }, strings: [], excluded: [] },
    trackId,
    picked: [main.id],
  });
}
