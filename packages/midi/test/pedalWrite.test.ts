import { describe, expect, it } from "vitest";
import { emptySong, pedalSpansText, planPedal, rat, recordMade, type Note, type Rat, type Song } from "@mmlce/core";
import { readMusicXml, songToMusicXml } from "../src/index.js";

// 페달 넣기 G-2: MusicXML 내보내기에 페달 표시를 적고, BiNote가 다시 읽으면 다시 굽지 않는다 (왕복이 같은 곡)

const n = (id: string, at: number, len: number, pitch: number): Note => ({ id, start: rat(at, 8), dur: rat(len, 8), pitch, vol: 10, tie: "none" });
const canWrite = (r: Rat) => (r.n * 192) % r.d === 0;

function pedaled(): Song {
  const base: Song = {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "t1", color: "", role: "free", mute: false, solo: false, spelling: {}, notes: [n("c", 0, 1, 48), n("e", 0, 1, 64), n("g", 8, 1, 43)] }],
  };
  const r = planPedal(base, base.tracks[0]!.notes, { release: "bar", keep: "lowest", range: [rat(0), rat(2)], canWrite });
  // 베이스는 같은 트랙의 위 음과 같이 시작하므로 빈 트랙이 없으면 다음 음 앞까지만. 여기서는 위 음이 짧아 베이스가 마디 끝까지 간다
  const after = { ...base, tracks: base.tracks.map((t) => ({ ...t, notes: r.changes.find((c) => c.trackId === t.id)?.notes ?? t.notes })) };
  return recordMade(base, after, { tool: "pedal", options: { choice: { scope: "track" }, spans: pedalSpansText(r.spans) }, picked: ["c", "e", "g"] });
}

describe("MusicXML 페달 쓰기", () => {
  it("밟은 구간을 pedal start/stop으로 적고, 바로 이어 밟으면 같은 자리에 stop 다음 start", () => {
    const xml = songToMusicXml(pedaled());
    const pedals = [...xml.matchAll(/<pedal type="(\w+)"/g)].map((m) => m[1]);
    expect(pedals).toEqual(["start", "stop", "start", "stop"]);
    expect(xml).not.toContain("damper-pedal");
  });

  it("BiNote가 쓴 파일은 페달로 다시 늘이지 않는다 (다른 프로그램이 쓴 같은 파일은 늘인다)", () => {
    const song = pedaled();
    const xml = songToMusicXml(song);
    const { analysis, report } = readMusicXml(xml);
    expect(analysis.parts.flatMap((p) => p.notes)).toHaveLength(song.tracks[0]!.notes.length);
    expect(report.pedalNotes).toBe(0);
    // 위 음(e)은 늘이지 않았으므로 다른 프로그램 파일로 읽으면 페달로 늘어난다
    expect(readMusicXml(songToMusicXml(song, { software: "Other" })).report.pedalNotes).toBeGreaterThan(0);
  });

  it("페달 기록이 없는 곡은 전과 같다 (pedal 표시 없음)", () => {
    const song = pedaled();
    expect(songToMusicXml({ ...song, made: [] })).not.toContain("<pedal");
  });
});
