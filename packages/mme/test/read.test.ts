import { describe, expect, it } from "vitest";
import { hexColor, isProjectFileName, looksLikeProject, mmeFromObject, ProjectError, rat, readMme, unfoldExtras, MME_FIELDS } from "../src/index.js";

/** 다른 프로그램이 설정 없이 읽는 모양 */
const file = {
  format: "mmlce",
  version: 1,
  minReader: 1,
  app: "1.1.0",
  song: {
    meta: { title: "시험", author: "", profileId: "mobile" },
    tempo: [{ at: { n: 0, d: 1 }, bpm: 120 }],
    timeSig: [{ at: { n: 0, d: 1 }, beats: 4, unit: 4 }],
    markers: [{ id: "m1", at: { n: 1, d: 1 }, label: "A" }],
    players: [{ id: "p1", name: "", instrument: { canonical: "lute", future: 1 } }],
    tracks: [
      {
        id: "t1",
        playerId: "p1",
        name: "멜로디",
        color: "red",
        role: "melody",
        mute: false,
        solo: false,
        notes: [
          { id: "n1", start: { n: 2, d: 8 }, dur: { n: 1, d: 4 }, pitch: 60, vol: 99, tie: "none", glow: true },
          { id: "n2", start: { n: 0, d: 1 }, dur: { n: 1, d: 4 }, pitch: 62, vol: 8.4, tie: "next" },
          { id: "n3", start: { n: 1, d: 8 }, dur: { n: 1, d: 4 }, pitch: 64, vol: 8, tie: "none" },
        ],
        spelling: {},
      },
    ],
    sources: [],
    made: [{ id: "r1", tool: "newtool", options: null, picked: [], before: [], after: [] }],
    newField: [1, 2],
  },
  editor: { grid: 16 },
  later: "x",
};

describe("@mmlce/mme 읽기", () => {
  it("설정 없이 읽는다: 분수는 약분, 음은 시작 순, 겹친 음은 빼고 알림, v는 반올림만", () => {
    const r = readMme(JSON.stringify(file));
    const t = r.song.tracks[0]!;
    expect(t.notes.map((n) => n.id)).toEqual(["n2", "n1"]);
    expect(t.notes[1]!.start).toEqual(rat(1, 4));
    expect(t.notes[0]!.vol).toBe(8);
    expect(t.notes[1]!.vol).toBe(99);
    expect(r.diagnostics.map((d) => d.code)).toEqual(expect.arrayContaining(["project-overlap", "project-volume-clamped"]));
    expect(r.song.made?.[0]?.tool).toBe("newtool");
    expect(r.editor).toEqual({ grid: 16 });
  });

  it("게임 값을 넘기면 v 범위를 맞추고, 도구 이름을 거르고, 모르는 프로필은 기본으로 연다", () => {
    const r = mmeFromObject(file, { profile: (id) => (id === "base" ? { volume: { min: 0, max: 15 } } : undefined), defaultProfileId: "base", madeTools: ["arpeggio"] });
    expect(r.song.meta.profileId).toBe("base");
    expect(r.diagnostics.map((d) => d.code)).toContain("project-unknown-profile");
    expect(r.song.tracks[0]!.notes[1]!.vol).toBe(15);
    expect(r.song.made).toBeUndefined();
  });

  it("모르는 필드는 extras로 들고, 파일 모양으로 되돌릴 수 있다", () => {
    const r = readMme(JSON.stringify(file));
    expect(r.extras).toEqual({ later: "x" });
    expect(unfoldExtras(r.song.players[0]!, MME_FIELDS.player)).toEqual({ id: "p1", name: "", instrument: { canonical: "lute", future: 1 } });
    expect(unfoldExtras(r.song.tracks[0]!.notes[1]!, MME_FIELDS.note)).toMatchObject({ glow: true });
    expect(r.song.extras).toEqual({ newField: [1, 2] });
  });

  it("트랙 색은 읽을 수 있는 꼴만", () => {
    expect(hexColor("red")).toBe("#ff0000");
    expect(hexColor("#abc")).toBe("#aabbcc");
    expect(hexColor("nope")).toBeUndefined();
  });

  it("열 수 없는 파일은 ProjectError", () => {
    expect(() => readMme("{")).toThrow(ProjectError);
    expect(() => readMme(JSON.stringify({ format: "x", version: 1 }))).toThrow(ProjectError);
    expect(() => readMme(JSON.stringify({ ...file, version: 9, minReader: undefined }))).toThrow(ProjectError);
    expect(readMme(JSON.stringify({ ...file, version: 9 })).diagnostics[0]!.code).toBe("project-newer-open");
  });

  it("확장자와 글 모양", () => {
    expect(isProjectFileName("곡.MME")).toBe(true);
    expect(isProjectFileName("곡.mmlce")).toBe(true);
    expect(isProjectFileName("곡.mml")).toBe(false);
    expect(looksLikeProject(JSON.stringify(file, null, 2))).toBe(true);
  });
});
