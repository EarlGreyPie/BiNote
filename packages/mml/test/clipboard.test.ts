import { describe, expect, it } from "vitest";
import { add, cmp, DEFAULT_PROFILE, emptySong, PC_PROFILE, rat, ZERO, type Player, type Song, type Track } from "@mmlce/core";
import { mmlAt, parseMml, pasteTrackIds, playerScores, scoreChunks } from "../src/index.js";

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const flute: Player = { id: "p2", name: "플루트", instrument: { canonical: "flute" } };

function track(id: string, playerId: string): Track {
  return { id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes: [], spelling: {} };
}

describe("mmlAt", () => {
  it("MML@ 뒤에 트랙을 콤마로 잇고 ; 로 끝낸다", () => {
    expect(mmlAt(["cde", "g", "o3c"], DEFAULT_PROFILE)).toBe("MML@cde,g,o3c;");
  });

  // 게임은 빈 채널을 없는 것으로 보고 뒤 채널을 당긴다 (2026-12-25 오르골 실측)
  it("뒤에 음이 남은 빈 채널은 가장 긴 채널 길이만큼 쉼표로 채운다", () => {
    expect(mmlAt(["o5r2.c4r4", "o5r1e4", "", "o4c4r1"], DEFAULT_PROFILE)).toBe("MML@o5r2.c4r4,o5r1e4,r1r4,o4c4r1;");
    expect(mmlAt(["", "c1c1c1"], DEFAULT_PROFILE)).toBe("MML@r1r1r1,c1c1c1;");
  });

  it("쉼표 하나로 떨어지는 길이는 둘로 쓴다 (게임이 맨 끝 쉼표 하나를 버려도 비지 않게)", () => {
    expect(mmlAt(["", "c1"], DEFAULT_PROFILE)).toBe("MML@r2r2,c1;");
    expect(mmlAt(["", "c64"], DEFAULT_PROFILE)).toBe("MML@r64r64,c64;");
    expect(mmlAt(["r1", "c1"], DEFAULT_PROFILE)).toBe("MML@r1r64,c1;");
  });

  it("템포만 있는 채널도 채우고, 이미 끝까지 쉬는 채널과 뒤쪽 빈 채널은 그대로 둔다", () => {
    expect(mmlAt(["t90", "c1d4"], DEFAULT_PROFILE)).toBe("MML@t90r1r4,c1d4;");
    expect(mmlAt(["r1r4", "c1d4", "", ""], DEFAULT_PROFILE)).toBe("MML@r1r4,c1d4,,;");
    expect(mmlAt(["", ""], DEFAULT_PROFILE)).toBe("MML@,;");
  });

  it("악보 길이는 그대로이고 채운 채널에는 쉼표가 둘 이상 남는다", () => {
    for (const body of ["c64", "c64.", "c32c64", "c4.", "c3", "c1c5", "c1.c7", "c2r4t120", "l1ccccccc", "c12c20c28"]) {
      const channels = mmlAt([body, "", body], DEFAULT_PROFILE).slice(4, -1).split(",");
      const [one, fill] = channels.map((x) => parseMml(x, { lengths: DEFAULT_PROFILE.length }));
      expect(fill!.notes).toEqual([]);
      expect(cmp(fill!.gameEnd, ZERO)).toBe(1);
      expect(cmp(fill!.gameEnd, one!.gameEnd)).toBeLessThanOrEqual(0);
      expect(cmp(add(fill!.end, rat(1, 64)), one!.gameEnd)).toBeGreaterThanOrEqual(0);
    }
  });

  it("악보보다 긴 쉼표 하나뿐인 채널은 악보 길이에 맞춰 다시 써서 악보가 길어지지 않는다", () => {
    expect(mmlAt(["r1", "c4"], DEFAULT_PROFILE)).toBe("MML@r8r8,c4;");
    expect(mmlAt(["t90r1.", "c1"], DEFAULT_PROFILE)).toBe("MML@t90r2r2,c1;");
    expect(mmlAt(["l1r", "c4c4"], DEFAULT_PROFILE)).toBe("MML@l1r4r4,c4c4;");
  });

  it("글자 수 한도를 넘지 않는다", () => {
    const fill = mmlAt(["", `l1${"c".repeat(2300)}`], DEFAULT_PROFILE).slice(4, -1).split(",")[0]!;
    expect(fill.length).toBe(DEFAULT_PROFILE.charLimitPerScore);
    expect(fill).toMatch(/^(r1)+$/);
  });

  it("한도가 거의 찬 채널도 악보보다 길게 채우지 않는다", () => {
    const channels = mmlAt([`${"r64".repeat(798)}l4`, `${"c1".repeat(12)}c2c32.`], DEFAULT_PROFILE).slice(4, -1).split(",");
    const [fill, score] = channels.map((x) => parseMml(x, { lengths: DEFAULT_PROFILE.length }));
    expect(cmp(fill!.gameEnd, score!.gameEnd)).toBeLessThanOrEqual(0);
    expect(cmp(fill!.gameEnd, ZERO)).toBe(1);
  });

  it("PC는 재지 않았으므로 빈 채널을 그대로 둔다", () => {
    expect(mmlAt(["cde", "", "o3c"], PC_PROFILE)).toBe("MML@cde,,o3c;");
  });
});

describe("playerScores", () => {
  it("연주자마다 악보 하나로 묶고, 한도보다 많은 트랙은 악보를 더 만든다", () => {
    const tracks = [track("a", "p1"), track("x", "p2"), track("b", "p1"), track("c", "p1")];
    const song: Song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [piano, flute], tracks };
    const texts = tracks.map((t) => ({ trackId: t.id, text: t.id.toUpperCase() }));
    expect(playerScores(song, texts, 6).map((s) => s.text)).toEqual(["MML@A,B,C;", "MML@X;"]);
    // 악기마다 다르게: 연주자 p1만 2개씩
    expect(playerScores(song, texts, (id) => (id === song.players[0]!.id ? 2 : 6)).length).toBe(3);
    const split = playerScores(song, texts, 2);
    expect(split.map((s) => [s.playerId, s.index, s.text])).toEqual([
      ["p1", 0, "MML@A,B;"],
      ["p1", 1, "MML@C;"],
      ["p2", 0, "MML@X;"],
    ]);
  });
});

describe("playerScores 오르골", () => {
  it("오르골 악보에는 소리 없는 나머지 트랙을 붙이고 그 수를 알려 준다", () => {
    const box: Player = { id: "p1", name: "오르골", instrument: { canonical: "music-box" } };
    const tracks = ["a", "b", "c", "d"].map((id) => track(id, "p1"));
    const song: Song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [box], tracks };
    const texts = tracks.map((t) => ({ trackId: t.id, text: t.id.toUpperCase() }));
    expect(playerScores(song, texts, 3, 6).map((s) => [s.trackIds, s.text, s.silent])).toEqual([
      [["a", "b", "c"], "MML@A,B,C,D;", 1],
      // 소리 칸(앞 3)에 다른 악보 트랙을 넣지 않는다: 두 대에서 겹쳐 나므로 쉼표로 채운다
      [["d"], "MML@D,r8r8,r8r8,A,B,C;", 3],
    ]);
  });
});

describe("오르골 6트랙 넘는 입력 (beta.8 점검)", () => {
  it("가장 늦게 끝나는 트랙이 빠진 악보는 마지막 붙임 자리를 그 트랙으로 바꿔 반복 길이를 맞춘다", () => {
    const box: Player = { id: "p1", name: "오르골", instrument: { canonical: "music-box" } };
    // 트랙 1만 온음표, 나머지는 4분음표 (점검 재현: 9트랙)
    const tracks = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => ({
      ...track(`t${k}`, "p1"),
      notes: [{ id: `n${k}`, start: rat(0), dur: k === 1 ? rat(1) : rat(1, 4), pitch: 60, vol: 8, tie: "none" as const }],
    }));
    const song: Song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [box], tracks };
    const pasted = scoreChunks(song, 3).map((c) => pasteTrackIds(song, c, 3, 6));
    expect(pasted).toEqual([
      ["t1", "t2", "t3", "t4", "t5", "t6"],
      ["t4", "t5", "t6", "t7", "t8", "t1"],
      ["t7", "t8", "t9", "t1", "t2", "t3"],
    ]);
    // 소리 칸(앞 3)은 그대로라 빠지는 음이 없다
    expect(pasted.flatMap((p) => p.slice(0, 3))).toEqual(tracks.map((t) => t.id));
  });
});
