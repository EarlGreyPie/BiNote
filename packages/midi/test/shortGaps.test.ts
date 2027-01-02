import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, type Note, type Song } from "@mmlce/core";
import { shortGaps } from "../src/index.js";

// MIDI 가져오기의 짧은 틈 알림과 이어 붙이기 (1.1.5-beta.1)

/** 8분음표마다 len/32 길이의 음 count개 */
const line = (id: string, count: number, len: number): Note[] =>
  Array.from({ length: count }, (_, k) => ({ id: `${id}${k}`, start: rat(k, 8), dur: rat(len, 32), pitch: 60, vol: 10, tie: "none" as const }));
function songOf(tracks: readonly { notes: Note[]; canonical?: string }[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: tracks.map((t, k) => ({ id: `p${k}`, name: "p", instrument: { canonical: t.canonical ?? "piano" } })),
    tracks: tracks.map((t, k) => ({ id: `t${k}`, playerId: `p${k}`, name: "t", color: "", role: "free" as const, mute: false, solo: false, notes: t.notes, spelling: {} })),
  };
}

describe("짧은 틈", () => {
  it("16분음표 이하의 틈만 세고 잇는다. 원래 곡은 그대로", () => {
    // 틈이 정확히 16분음표 / 32분음표 / 16분음표보다 긺(3/32)
    const song = songOf([{ notes: line("a", 9, 2) }, { notes: line("b", 9, 3) }, { notes: line("c", 9, 1) }]);
    const before = JSON.stringify(song);
    const r = shortGaps(song, MOBILE_PROFILE);
    expect(r).toMatchObject({ count: 16, many: true });
    expect(r.joined.tracks.map((t) => t.notes.slice(0, 2).map((n) => n.dur))).toEqual([
      [rat(1, 8), rat(1, 8)],
      [rat(1, 8), rat(1, 8)],
      [rat(1, 32), rat(1, 32)],
    ]);
    // 트랙 마지막 음은 늘이지 않는다
    expect(r.joined.tracks[0]!.notes.at(-1)!.dur).toEqual(rat(1, 16));
    expect(JSON.stringify(song)).toBe(before);
  });

  it("몇 곳뿐이거나 음 수에 견줘 적으면 많다고 하지 않는다", () => {
    expect(shortGaps(songOf([{ notes: line("a", 8, 2) }]), MOBILE_PROFILE)).toMatchObject({ count: 7, many: false });
    expect(shortGaps(songOf([{ notes: line("a", 9, 2) }, { notes: line("b", 171, 4) }]), MOBILE_PROFILE)).toMatchObject({ count: 8, many: false });
    expect(shortGaps(songOf([{ notes: line("a", 9, 2) }, { notes: line("b", 151, 4) }]), MOBILE_PROFILE)).toMatchObject({ count: 8, many: true });
  });

  it("높이 없는 타악기의 틈은 세지 않고 그대로 둔다", () => {
    const song = songOf([{ notes: line("a", 20, 2), canonical: "bass-drum" }]);
    expect(shortGaps(song, MOBILE_PROFILE)).toEqual({ count: 0, many: false, joined: song });
  });
});
