import { describe, expect, it } from "vitest";
import { emptySong, rat, type Note, type Song } from "@mmlce/core";
import { legatoAcross, legatoListenRange, legatoMaxGap, parseLegatoGap, parseLegatoMade } from "../src/lib/legatoOptions";

const n = (id: string, start: number): Note => ({ id, start: rat(start, 4), dur: rat(1, 8), pitch: 60, vol: 10, tie: "none" });
function songOf(notes: Note[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "t", color: "", role: "free", mute: false, solo: false, notes, spelling: {} }],
  };
}

describe("다음 음까지 늘이기 설정", () => {
  it("메울 틈은 처음과 모르는 값이면 16분음표까지", () => {
    expect(parseLegatoGap(null)).toBe("16");
    expect(parseLegatoGap("x")).toBe("16");
    expect(parseLegatoGap("all")).toBe("all");
    expect([legatoMaxGap("16"), legatoMaxGap("8"), legatoMaxGap("all")]).toEqual([rat(1, 16), rat(1, 8), undefined]);
  });

  it("옛 기록(options가 빈 것)은 틈을 모두, 트랙마다 따로로 읽어 다시 고쳐도 결과가 같다", () => {
    const old = parseLegatoMade({});
    expect(old.gap).toBe("all");
    expect(legatoAcross(old.scope)).toBe(false);
    expect(parseLegatoMade({ gap: "8", scope: "bars" })).toEqual({ gap: "8", scope: "bars" });
  });

  it("고른 음과 반복 구간만 여러 트랙을 한 가락으로 본다", () => {
    expect((["picked", "bars", "track", "song"] as const).map(legatoAcross)).toEqual([true, true, false, false]);
  });
});

describe("들어 보기 구간", () => {
  const song = songOf(Array.from({ length: 40 }, (_, i) => n(`n${i}`, i)));
  const notes = song.tracks[0]!.notes;

  it("네 마디 안이면 전부와 앞뒤 한 박", () => {
    expect(legatoListenRange(song, notes.slice(4, 8), ["n4"], rat(0))).toEqual([rat(3, 4), rat(17, 8)]);
  });

  it("길면 커서 뒤 처음 바뀌는 음이 든 마디부터 네 마디, 뒤에 없으면 맨 처음 바뀌는 음부터", () => {
    expect(legatoListenRange(song, notes, ["n9", "n21"], rat(0))).toEqual([rat(2), rat(6)]);
    expect(legatoListenRange(song, notes, ["n9", "n21"], rat(3))).toEqual([rat(5), rat(9)]);
    expect(legatoListenRange(song, notes, ["n9", "n21"], rat(8))).toEqual([rat(2), rat(6)]);
  });

  it("음이 없으면 들려주지 않는다", () => expect(legatoListenRange(song, [], [], rat(0))).toBeUndefined());
});
