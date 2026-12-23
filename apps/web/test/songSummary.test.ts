import { emptySong, rat, type Song, type Track } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { checkKinds, songSummary } from "../src/lib/songSummary";

const note = (start: [number, number], dur: [number, number]) => ({ id: `${start}`, start: rat(...start), dur: rat(...dur), pitch: 60, vol: 8 });
const track = (id: string, notes: ReturnType<typeof note>[]): Track => ({ id, name: id, playerId: "p", mml: "", notes }) as unknown as Track;
const base = (over: Partial<Song> = {}): Song => ({ ...emptySong({ title: "t", author: "", profileId: "x" }), players: [{ id: "p" } as never], ...over });

describe("살펴보기 칸 곡 요약", () => {
  it("빈 곡: 마디 0, 템포 기본 120, 박자 4/4", () => {
    const s = songSummary(base());
    expect(s).toMatchObject({ bars: 0, tempoMin: 120, tempoMax: 120, meter: { beats: 4, unit: 4 }, notes: 0, tracks: 0, scores: 1 });
  });

  it("마디 수는 끝 음이 든 마디까지 (마디 경계에서 끝나면 그 마디까지)", () => {
    expect(songSummary(base({ tracks: [track("a", [note([0, 1], [2, 1])])] })).bars).toBe(2);
    expect(songSummary(base({ tracks: [track("a", [note([0, 1], [9, 4])])] })).bars).toBe(3);
  });

  it("끝이 마디 경계 바로 뒤(1/3840)면 다음 마디까지 센다", () => {
    expect(songSummary(base({ tracks: [track("a", [note([0, 1], [3841, 3840])])] })).bars).toBe(2);
  });

  it("못갖춘마디: 박자는 본 박자, 바뀜으로 세지 않고, 마디는 0마디부터 센다", () => {
    const s = songSummary(base({ timeSig: [{ at: rat(0), beats: 3, unit: 8, pickup: true }, { at: rat(3, 8), beats: 4, unit: 4 }] as never, tracks: [track("a", [note([0, 1], [11, 8])])] }));
    expect(s).toMatchObject({ meter: { beats: 4, unit: 4 }, meterChanges: 0, bars: 2 });
  });

  it("0에 박자표가 없으면 처음은 4/4, 뒤의 박자표는 바뀜으로 센다", () => {
    expect(songSummary(base({ timeSig: [{ at: rat(4), beats: 3, unit: 4 }] }))).toMatchObject({ meter: { beats: 4, unit: 4 }, meterChanges: 1 });
  });

  it("템포 범위: 곡 처음에 t가 없으면 기본 120도 넣는다", () => {
    expect(songSummary(base({ tempo: [{ at: rat(0), bpm: 96 }, { at: rat(4), bpm: 115 }] }))).toMatchObject({ tempoMin: 96, tempoMax: 115 });
    expect(songSummary(base({ tempo: [{ at: rat(4), bpm: 140 }] }))).toMatchObject({ tempoMin: 120, tempoMax: 140 });
  });

  it("박자·조 바뀜은 곡 처음 뒤만 센다", () => {
    const s = songSummary(base({ timeSig: [{ at: rat(0), beats: 3, unit: 4 }, { at: rat(3), beats: 2, unit: 4 }], keys: [{ at: rat(0), fifths: 0 }, { at: rat(2), fifths: 2 }, { at: rat(5), fifths: 0 }] as never }));
    expect(s).toMatchObject({ meter: { beats: 3, unit: 4 }, meterChanges: 1, keyChanges: 2 });
  });

  it("짜임: 악보·트랙·음 수", () => {
    const s = songSummary(base({ tracks: [track("a", [note([0, 1], [1, 4]), note([1, 4], [1, 4])]), track("b", [note([0, 1], [1, 2])])] }));
    expect(s).toMatchObject({ scores: 1, tracks: 2, notes: 3 });
  });
});

describe("살펴보기 칸 검사 종류", () => {
  it("단계와 코드가 같으면 트랙·값이 달라도 한 줄, 값이 다르면 값 자리를 비운 글, 오류가 먼저", () => {
    const d = [
      { level: "warning", code: "a", v: 1 },
      { level: "error", code: "b", v: 1 },
      { level: "warning", code: "a", v: 2 },
      { level: "info", code: "c", v: 1 },
      { level: "info", code: "c", v: 1 },
    ];
    const kinds = checkKinds(d, (x) => `${x.code}${x.v}`, (x) => `${x.code}…`);
    expect(kinds.map((k) => [k.level, k.text, k.items.length])).toEqual([
      ["error", "b1", 1],
      ["warning", "a…", 2],
      ["info", "c1", 2],
    ]);
  });
});
