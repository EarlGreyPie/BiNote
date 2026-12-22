import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, defaultLengthLimit, emptySong, PC_PROFILE, rat, type Note, type Song } from "@mmlce/core";
import { translate, type MessageKey } from "@mmlce/i18n";
import { planLoose } from "@mmlce/mml";
import { editLimit, fixText, looseCounts, loosePins, looseSpots, spotHint, spotText, sumOf } from "../src/lib/looseLength";
import { GRID_DIVISIONS } from "../src/lib/keymap";
import { lengthsFor } from "../src/lib/roll";
import { fitGridDivision, gridDivisions, stepGrid } from "../src/lib/tuplet";

const limit = defaultLengthLimit();
const t = (key: MessageKey, params?: Record<string, string | number>) => translate("ko", key, params);
const note = (id: string, start: [number, number], dur: [number, number], pitch = 60): Note => ({ id, start: rat(...start), dur: rat(...dur), pitch, vol: 8, tie: "none" });
const songOf = (...tracks: Note[][]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  tempo: [{ at: rat(0), bpm: 120 }],
  tracks: tracks.map((notes, k) => ({ id: `t${k + 1}`, playerId: "p1", name: `트랙 ${k + 1}`, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {} })),
});

describe("게임 밖 길이: 격자와 새 음 길이", () => {
  it("허용하면 1/96·1/128과 l128이 더해지고, 끄면 그대로다", () => {
    expect(gridDivisions(GRID_DIVISIONS, [], editLimit(limit, false)).at(-1)).toBe(64);
    expect(gridDivisions(GRID_DIVISIONS, [], editLimit(limit, true)).slice(-2)).toEqual([96, 128]);
    expect(lengthsFor(editLimit(limit, false))).not.toContain("128");
    expect(lengthsFor(editLimit(limit, true))).toContain("128");
    expect(stepGrid(64, "half", editLimit(limit, true))).toBe(128);
  });
  it("실험실을 끄면 고른 1/128·1/96은 쓸 수 있는 칸으로 돌아간다", () => {
    expect(fitGridDivision(128, editLimit(limit, false))).toBe(64);
    expect(fitGridDivision(96, editLimit(limit, false))).toBe(48);
  });
  it("틱 셈 게임(PC)의 한도는 바꾸지 않는다", () => {
    expect(editLimit(PC_PROFILE.length, true)).toBe(PC_PROFILE.length);
  });
});

describe("게임 밖 길이: 자리와 글", () => {
  const notes = [note("a", [0, 1], [1, 4]), note("b", [33, 128], [1, 4], 64), note("c", [65, 128], [1, 128], 67), note("d", [66, 128], [1, 4])];

  it("음 목록이 같으면 다시 세지 않고, 트랙마다 수를 센다", () => {
    expect(looseSpots(notes, limit)).toBe(looseSpots(notes, limit));
    const counts = looseCounts(songOf(notes, [note("x", [0, 1], [1, 4])]), limit);
    expect([...counts]).toEqual([["t1", 2]]);
    expect(sumOf(counts)).toBe(2);
    expect(sumOf(counts, new Set(["t2"]))).toBe(0);
    expect(looseCounts(songOf(notes), DEFAULT_PROFILE.length).get("t1")).toBe(2);
  });

  it("표시는 음이면 그 음, 빈틈이면 바로 앞 음에 기댄다", () => {
    expect(loosePins(notes, looseSpots(notes, limit)).map((p) => [p.spot.kind, p.noteId, p.pitch])).toEqual([
      ["r", "a", 60],
      ["n", "c", 67],
    ]);
    // 곡 처음 빈틈은 첫 음에
    const late = [note("a", [1, 128], [1, 4])];
    expect(loosePins(late, looseSpots(late, limit)).map((p) => [p.spot.kind, p.noteId])).toEqual([["r", "a"]]);
  });

  it("조각과 고침을 분수와 초로 적는다", () => {
    const [gap, short] = looseSpots(notes, limit);
    expect(spotText(gap!, t)).toBe("빈틈 1/128");
    expect(spotText(short!, t)).toBe("음 1/128");
    expect(spotHint(short!, t)).toContain("내보내기 전에");
    // c4 뒤 빈틈 1/128, 다음 음은 게임 칸 위: 끝만 맞춘다
    const song = songOf([note("a", [0, 1], [31, 128]), note("b", [1, 4], [1, 4])]);
    const row = planLoose(song).rows[0]!;
    expect(row.group).toBe("end");
    expect(fixText(song, row.fixes[0]!, t)).toBe("끝을 1/128 늘림 (0.016초)");
  });
});
