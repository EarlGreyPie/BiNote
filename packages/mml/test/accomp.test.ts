import { describe, expect, it } from "vitest";
import { emptySong, History, planAccomp, rat, restoreMade, sameNotes, suggestChords, type Note, type Song } from "@mmlce/core";
import { addAccompTracks, madeCommand, restoreMadeCommand } from "../src/index.js";

// 화음 반주 넣기 (실험실 accomp): 반주 트랙 더하기와 원래대로 되돌리기

const q = (i: number, len: number, pitch: number): Note => ({ id: `m${i}`, start: rat(i, 4), dur: rat(len, 4), pitch, vol: 12, tie: "none" });
const MELODY = [q(0, 1, 72), q(1, 1, 76), q(2, 1, 79), q(3, 1, 76), q(4, 2, 74), q(6, 2, 71), q(8, 4, 72)];

function songOf(): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "멜로디", color: "#000", role: "melody", mute: false, solo: false, notes: MELODY, spelling: {} }],
  };
}

function specs() {
  const s = suggestChords(MELODY, { timeSig: [{ at: rat(0), beats: 4, unit: 4 }], range: [rat(0), rat(3)], span: "bar", width: "easy" });
  let k = 0;
  const plan = planAccomp(
    { timeSig: [{ at: rat(0), beats: 4, unit: 4 }], cells: s.map((c) => ({ cell: c.cell, choice: c.choice })), melody: MELODY, pattern: "bassChord", thin: false, tie: false, range: { low: 28, high: 100 }, vol: 9, bassVol: 10, maxTracks: 5 },
    () => `a${++k}`,
  );
  if (!plan.ok) throw new Error("plan");
  return plan.tracks.map((notes, i) => ({ name: `반주 ${i + 1}`, role: plan.roles[i]!, notes }));
}

describe("반주 트랙 더하기", () => {
  it("같은 악보: 멜로디 악보 끝에 트랙을 더하고, 원래대로 하면 곡이 처음과 같다", () => {
    const song0 = songOf();
    const h = new History(song0);
    const command = madeCommand(addAccompTracks({ playerId: "p1" }, specs(), "화음 반주 넣기"), { tool: "accomp", options: {}, picked: MELODY.map((n) => n.id) });
    h.run(command);
    const after = h.song;
    expect(after.tracks.map((t) => t.playerId)).toEqual(["p1", "p1", "p1", "p1"]);
    expect(after.tracks.slice(1).map((t) => t.role)).toEqual(["bass", "harmony", "harmony"]);
    expect(after.tracks[0]!.notes).toBe(MELODY);
    const plan = restoreMade(after, [after.made![0]!.id]);
    if (!plan.ok) throw new Error("restore");
    h.run(restoreMadeCommand(plan, "원래대로"));
    expect(h.song.tracks.map((t) => t.id)).toEqual(["t1"]);
    expect(h.song.players.map((p) => p.id)).toEqual(["p1"]);
    expect(h.song.made).toBeUndefined();
    expect(sameNotes({ ...h.song }, song0)).toBe(true);
  });

  it("새 악보: 고른 악기로 악보를 만들고, 원래대로 하면 그 악보째 없어진다", () => {
    const h = new History(songOf());
    const command = madeCommand(addAccompTracks({ player: { canonical: "harp", name: "반주" } }, specs(), "화음 반주 넣기"), { tool: "accomp", options: {}, picked: MELODY.map((n) => n.id) });
    h.run(command);
    expect(h.song.players.map((p) => p.instrument.canonical)).toEqual(["piano", "harp"]);
    const added = h.song.tracks.filter((t) => t.playerId !== "p1");
    expect(added).toHaveLength(3);
    expect(added.every((t) => t.notes.length > 0 && t.notes.every((n) => n.made !== undefined))).toBe(true);
    const plan = restoreMade(h.song, [h.song.made![0]!.id]);
    if (!plan.ok) throw new Error("restore");
    expect(plan.removeTracks).toHaveLength(3);
    h.run(restoreMadeCommand(plan, "원래대로"));
    expect(h.song.players.map((p) => p.id)).toEqual(["p1"]);
    expect(h.song.tracks.map((t) => t.id)).toEqual(["t1"]);
    // 실행 취소로 반주가 돌아온다
    h.undo();
    expect(h.song.players).toHaveLength(2);
  });
});
