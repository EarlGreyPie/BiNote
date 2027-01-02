import { describe, expect, it } from "vitest";
import { dbOfVolume, emptySong, MOBILE_PROFILE, rat, type Note, type Song } from "@mmlce/core";
import { clampListenDb, listenDbMap, listenDbText, moveToV, withListenDb } from "../src/lib/listenMix";
import { editorStateKey, parseEditorState } from "../src/lib/projectEditor";

const n = (id: string, at: number, vol: number, extra: Partial<Note> = {}): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch: 60, vol, tie: "none", ...extra });

describe("트랙별 볼륨", () => {
  it("손잡이 값은 -30…+6 dB, 0.5 칸. 0이면 표에서 빠진다", () => {
    expect(clampListenDb(-40)).toBe(-30);
    expect(clampListenDb(9)).toBe(6);
    expect(clampListenDb(-3.3)).toBe(-3.5);
    expect(clampListenDb("x")).toBeUndefined();
    const m = withListenDb({}, "t1", -6);
    expect(m).toEqual({ t1: -6 });
    expect(withListenDb(m, "t1", 0)).toEqual({});
    expect([...listenDbMap({ t1: -6, gone: 3 }, ["t1"], false)]).toEqual([["t1", -6]]);
    expect(listenDbMap({ t1: -6 }, ["t1"], true).size).toBe(0);
  });

  it("v로 옮기기: 음끼리 dB 차이를 지킨 채 옮기고, 끝값에서 멈춘 수를 센다", () => {
    const notes = [n("a", 0, 12), n("b", 1, 6), n("c", 2, 15), n("d", 3, 15, { tie: "next" }), n("e", 4, 3)];
    const r = moveToV(notes, -6, MOBILE_PROFILE);
    expect(r.count).toBe(4);
    const vol = (id: string) => r.notes.find((x) => x.id === id)!.vol;
    expect(vol("a")).toBeLessThan(12);
    expect(vol("b")).toBeLessThan(6);
    // & 사슬은 첫 음 v로 함께
    expect(vol("e")).toBe(vol("d"));
    expect(Math.abs(r.actual - -6)).toBeLessThan(1.5);
    const up = moveToV([n("x", 0, 15)], 6, MOBILE_PROFILE);
    expect(up.changed).toBe(0);
    expect(up.clamped).toBe(1);
    expect(dbOfVolume(MOBILE_PROFILE, 15)).toBe(0);
  });

  it("화면 상태에 남고, 곡에 없는 트랙과 범위 밖 값은 읽을 때 걸러진다", () => {
    const song: Song = {
      ...emptySong({ title: "", author: "", profileId: "mobile" }),
      players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
      tracks: [{ id: "t1", playerId: "p1", name: "", color: "", role: "free", mute: false, solo: false, notes: [], spelling: {} }],
    };
    const st = parseEditorState({ listenDb: { t1: -40, t9: -3 }, listenGame: true }, song);
    expect(st.listenDb).toEqual({ t1: -30 });
    expect(st.listenGame).toBe(true);
    expect(parseEditorState({ listenDb: { t1: 0 }, listenGame: "yes" }, song)).toEqual({});
    expect(editorStateKey({ listenDb: { t1: -3 } })).not.toBe(editorStateKey({}));
  });
});

describe("손잡이 값 글 (패널·믹서 탭)", () => {
  it("0, 올림, 내림", () => {
    expect(listenDbText(0)).toBe("0 dB");
    expect(listenDbText(2.5)).toBe("+2.5 dB");
    expect(listenDbText(-12)).toBe("−12.0 dB");
  });
});
