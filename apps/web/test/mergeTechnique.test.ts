import { describe, expect, it } from "vitest";
import { cmp, emptySong, MOBILE_PROFILE, planArpeggio, rat, recordMade, type Song } from "@mmlce/core";
import { mergeTracksResult, parseTrackText, type MergeTracksOptions } from "@mmlce/mml";
import { mergeListenSong } from "../src/lib/chordTools";
import { mergeLoss } from "../src/lib/mergeReport";
import { accompTracks, changedCounts, mergeGhosts, mergeMarksOf, parseMergeGroups, pulledHead, pulledUnits, reshapedNotes, staffBrackets, tagLabel, techniqueBands } from "../src/lib/mergeTechnique";

const ids = ["a", "b", "c", "d"];
/** 2분음표 4음 화음 (도 솔 미 도) */
const chord = (): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
  tracks: ["o3 c2", "o3 g2", "o4 e2", "o5 c2"].map((text, i) => ({ id: ids[i]!, playerId: "p1", name: ids[i]!, color: "#000", role: "free" as const, mute: false, solo: false, notes: parseTrackText(ids[i]!, { text }).notes, spelling: {} })),
});
/** 아르페지오 창의 굴려 치기 (위로, 32분음표) */
function rolled(): Song {
  const s = chord();
  let seq = 0;
  const options = { source: "together", chord: "major", style: "roll", order: "up", step: rat(1, 32), octaves: 1, repeat: false, clearChordTracks: false, range: { low: 0, high: 127 }, maxTracks: 6 } as const;
  const { changes } = planArpeggio(s, "a", s.tracks[0]!.notes, options, () => `x${++seq}`);
  const next = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: [...(changes.find((c) => c.trackId === t.id)?.notes ?? t.notes)] })) };
  return recordMade(s, next, { tool: "arpeggio", options: { choice: { style: "roll", order: "up", fold: 0 }, excluded: [] }, picked: [] });
}
const merge = (s: Song, options: Partial<MergeTracksOptions> = {}) => mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "c", "d"], remove: ["b"], level: 3, choose: "score", groups: true, ...options });

describe("병합 칸의 주법 묶음", () => {
  it("처음 값은 켬", () => {
    expect([null, "1", "0"].map(parseMergeGroups)).toEqual([true, true, false]);
  });

  it("간격을 다시 맞춘 굴린 화음: 묶음 띠, 당긴 시작 표시, 바뀐 묶음 수", () => {
    const s = rolled();
    const r = merge(s);
    expect(r.kept).toBeUndefined();
    expect(changedCounts(r.techniques!.changes)).toEqual([{ label: "ui.mergeGroupsSpaced", count: 1 }]);
    expect(techniqueBands(r)).toEqual([{ from: 0, to: 0.5, low: 48, high: 72, ids: expect.any(Array) }]);
    const pulled = pulledUnits(r);
    expect(pulled.length).toBeGreaterThan(0);
    for (const u of pulled) {
      const head = pulledHead(u);
      expect(cmp(head.start, u.notes[0]!.start)).toBeLessThan(0);
      expect(cmp(head.dur, rat(1, 32))).toBe(0);
    }
    const shown = { dropped: r.dropped, trimmed: r.trimmed, pulled, bands: techniqueBands(r) };
    const marks = mergeMarksOf(shown)!;
    expect(marks.dropped.size).toBe(1);
    expect(marks.pulled!.size).toBe(pulled.length);
    expect(marks.groups).toHaveLength(1);
    // 빠지는 음은 경고 색, 당겨질 자리는 흐린 점선
    expect(mergeGhosts(shown).map((g) => g.alert)).toEqual([true, ...pulled.map(() => false)]);
  });

  it("빠지는 음만 듣기에 당겨진 시작이 함께 들린다", () => {
    const s = rolled();
    const r = merge(s);
    const heard = mergeListenSong(s, r, ids, "dropped", true).tracks.flatMap((t) => t.notes);
    expect(heard).toHaveLength(r.dropped.length + pulledUnits(r).length);
    expect(reshapedNotes(r)).toHaveLength(pulledUnits(r).length);
  });

  it("굴린 화음의 가운데 음은 맨 위·맨 아래로 세지 않는다", () => {
    const s = rolled();
    const loss = mergeLoss(s, merge(s), ids);
    expect([loss.top, loss.bottom]).toEqual([0, 0]);
    expect([...loss.reasons.values()]).toEqual(["middle"]);
  });

  it("끄면 표시할 묶음이 없고, 표시할 것이 하나도 없으면 없음", () => {
    const r = merge(chord(), { groups: false });
    expect(techniqueBands(r)).toEqual([]);
    expect(pulledUnits(r)).toEqual([]);
    expect(mergeMarksOf({ dropped: [], trimmed: [], pulled: [], bands: [] })).toBeUndefined();
  });

  it("꼬리표: 기록이 없으면 그렇게 보인다고 적는다", () => {
    expect(tagLabel({ kind: "roll", recorded: true })).toBe("ui.mergeTagRoll");
    expect(tagLabel({ kind: "roll", recorded: false })).toBe("ui.mergeTagRollLike");
    expect(tagLabel({ kind: "extended", recorded: true })).toBe("ui.mergeTagExtended");
  });

  it("화음 반주로 만든 트랙만 알린다", () => {
    const s = chord();
    const next = { ...s, tracks: s.tracks.map((t) => (t.id === "b" ? { ...t, notes: t.notes.map((n) => ({ ...n, id: "new" })) } : t)) };
    const made = recordMade(s, next, { tool: "accomp", options: {}, picked: [] });
    expect(accompTracks(made, ids)).toEqual(["b"]);
    expect(accompTracks(made, ["a"])).toEqual([]);
    expect(accompTracks(s, ids)).toEqual([]);
  });

  it("오선보 꺾쇠는 줄마다 하나씩, 그 줄 음표 위에 놓인다", () => {
    const boxes = [{ x0: 100, x1: 110, y0: 40 }, { x0: 130, x1: 140, y0: 30 }, { x0: 20, x1: 30, y0: 260 }];
    expect(staffBrackets(boxes, 200)).toEqual([{ left: 98, top: 21, width: 44 }, { left: 18, top: 251, width: 14 }]);
    expect(staffBrackets([], 200)).toEqual([]);
  });
});
