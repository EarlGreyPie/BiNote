import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, staffBars, type Note, type Song, type Track } from "@mmlce/core";
import { staffRows, withAllDrums } from "../src/lib/staffRows";
import { drumHeads, tieIndexes, type StaffRow } from "../src/lib/staffDraw";
import { staffGeom, staffHead } from "../src/lib/staffLayout";
import { staffGhosts } from "../src/lib/record/staffGhosts";

const VOL = { min: 0, max: 15 };
const note = (id: string, start: number, pitch: number): Note => ({ id, start: rat(start * 4, 4), dur: rat(1, 4), pitch, vol: 10, tie: "none" });
const track = (id: string, playerId: string, notes: Note[]): Track => ({ id, playerId, name: id, color: "#000", role: "melody", mute: false, solo: false, notes }) as unknown as Track;

function songWith(instrument: string, notes: Note[]): Song {
  const base = emptySong({ title: "", author: "" } as never);
  return { ...base, players: [{ id: "p", name: "악보", instrument: { canonical: instrument } }], tracks: [track("t", "p", notes)] } as Song;
}

/** 단마다 그릴 음 높이 (첫 성부, 쉼표 빼고) */
function writtenPitches(rows: ReturnType<typeof staffRows>): number[][] {
  return rows.map((r) => r.voices[0]!.measures.flatMap((m) => m.items.filter((i) => i.pitch !== undefined).map((i) => i.pitch!)));
}

describe("오선보 단의 옥타브 표시", () => {
  const notes = [note("a", 0, 40), note("b", 0.25, 52)];
  const bars = staffBars(songWith("piano", notes));

  it("기타: 한 옥타브 높여 8vb 높은음자리표에 (낮은 음이라도 낮은음자리표로 가지 않는다)", () => {
    const rows = staffRows(songWith("folk-guitar", notes), ["t"], bars, new Map(), VOL, MOBILE_PROFILE.soundingOctave);
    expect(rows.map((r) => [r.clef, r.octave])).toEqual([["treble", "8vb"]]);
    expect(writtenPitches(rows)).toEqual([[52, 64]]);
  });

  it("실로폰: MML 높이 그대로, 8va", () => {
    const rows = staffRows(songWith("xylophone", notes), ["t"], bars, new Map(), VOL, MOBILE_PROFILE.soundingOctave);
    expect(rows.map((r) => [r.clef, r.octave])).toEqual([["bass", "8va"]]);
    expect(writtenPitches(rows)).toEqual([[40, 52]]);
  });

  it("샬루모: MML 높이 그대로, 8vb. 소리 나는 높이로 적으면 한 옥타브 내려 적고 8vb를 뗀다", () => {
    const rowsOf = (style = {}) => staffRows(songWith("chalumeau", notes), ["t"], bars, new Map(), VOL, MOBILE_PROFILE.soundingOctave, [], undefined, undefined, undefined, style);
    expect(rowsOf().map((r) => r.octave)).toEqual(["8vb"]);
    expect(writtenPitches(rowsOf())).toEqual([[40, 52]]);
    expect(rowsOf({ sounding: true }).map((r) => r.octave)).toEqual([undefined]);
    expect(writtenPitches(rowsOf({ sounding: true }))).toEqual([[28, 40]]);
  });

  it("오르골: 큰보표 두 단 모두 8va", () => {
    const rows = staffRows(songWith("music-box", [note("a", 0, 72), note("b", 0.25, 48)]), ["t"], bars, new Map(), VOL, MOBILE_PROFILE.soundingOctave);
    expect(rows.map((r) => [r.clef, r.octave])).toEqual([
      ["treble", "8va"],
      ["bass", "8va"],
    ]);
  });

  it("다른 악기는 표시 없이 그대로", () => {
    const rows = staffRows(songWith("lute", notes), ["t"], bars, new Map(), VOL, MOBILE_PROFILE.soundingOctave);
    expect(rows.map((r) => r.octave)).toEqual([undefined]);
    expect(writtenPitches(rows)).toEqual([[40, 52]]);
  });
});

describe("큰보표 트랙 이름은 그 트랙을 그린 단에", () => {
  it("트랙대로 나누면 오른손 트랙은 위 단, 왼손 트랙은 아래 단 이름 목록에 (높은 트랙이 앞)", () => {
    const base = emptySong({ title: "", author: "" } as never);
    const song = {
      ...base,
      players: [{ id: "p", name: "악보1", instrument: { canonical: "piano" } }],
      tracks: [
        track("PL1", "p", [note("a1", 0, 76), note("a2", 0.25, 79)]),
        track("PL2", "p", [note("b1", 0, 67), note("b2", 0.25, 69)]),
        track("PR1", "p", [note("c1", 0, 43), note("c2", 0.25, 45)]),
        track("PR2", "p", [note("d1", 0, 50)]),
      ],
    } as Song;
    const rows = staffRows(song, ["PL1", "PL2", "PR1", "PR2"], staffBars(song), new Map(), VOL);
    expect(rows.map((r) => r.legend?.map((t) => t.name))).toEqual([
      ["PL1", "PL2"],
      ["PR2", "PR1"],
    ]);
  });
});

describe("드럼보로 모아 보기", () => {
  const DRUMS = { name: "타악기" };
  /** 류트, 심벌즈(악보 둘째), 피아노, 큰북(악보 넷째) */
  const band = (extra: Track[] = []): Song => {
    const base = emptySong({ title: "", author: "" } as never);
    const players = [["p1", "lute"], ["p2", "cymbal"], ["p3", "flute"], ["p4", "bass-drum"], ["p5", "drum"]] as const;
    return {
      ...base,
      players: players.map(([id, canonical]) => ({ id, name: id, instrument: { canonical } })),
      tracks: [track("류트", "p1", [note("l", 0, 64)]), track("심벌즈", "p2", [note("c1", 0, 60), note("c2", 0.25, 60)]), track("플루트", "p3", [note("f", 0, 72)]), track("큰북", "p4", [note("b1", 0, 60)]), ...extra],
    } as Song;
  };
  const ids = (s: Song) => s.tracks.map((x) => x.id);
  const make = (s: Song, drums: { name: string } | undefined, pick = ids(s)): StaffRow[] => staffRows(s, pick, staffBars(s), new Map(), VOL, {}, [], undefined, undefined, drums);

  it("악보가 달라도 한 단에, 맨 앞 타악기 트랙 자리에 놓고 트랙 이름을 범례로 적는다", () => {
    const rows = make(band(), DRUMS);
    expect(rows.map((r) => [r.trackId, r.name, r.clef, r.voices.length])).toEqual([["류트", "류트", "treble", 1], ["심벌즈", "타악기", "percussion", 2], ["플루트", "플루트", "treble", 1]]);
    expect(rows[1]!.legend?.map((x) => x.name)).toEqual(["심벌즈", "큰북"]);
  });

  it("끄면 전과 같이 트랙마다 한 단이고, 그리지 않는 트랙은 모으지 않는다. 하나뿐이면 트랙 이름을 쓴다", () => {
    expect(make(band(), undefined).map((r) => [r.name, r.voices.length, r.drum])).toEqual([["류트", 1, undefined], ["심벌즈", 1, undefined], ["플루트", 1, undefined], ["큰북", 1, undefined]]);
    const rows = make(band(), DRUMS, ["큰북"]);
    expect(rows.map((r) => [r.name, r.legend, r.drum])).toEqual([["큰북", undefined, true]]);
  });

  it("타악기가 하나라도 보이면 다른 악보의 타악기도 넣되, 숨긴 트랙은 빼고 타악기가 없으면 그대로다", () => {
    const s = band();
    expect(withAllDrums(s, ["큰북"], new Set())).toEqual(["심벌즈", "큰북"]);
    expect(withAllDrums(s, ["큰북"], new Set(["심벌즈"]))).toEqual(["큰북"]);
    expect(withAllDrums(s, ["류트"], new Set())).toEqual(["류트"]);
  });

  it("같은 자리에 겹친 음은 머리 하나에 모으고, 다른 부위는 머리가 따로다 (낮은 자리부터)", () => {
    const s = band([track("심벌즈2", "p2", [note("c3", 0, 48)]), track("드럼", "p5", [note("sn", 0, 45), note("hh", 0.25, 55)])]);
    const items = make(s, DRUMS)[1]!.voices[0]!.measures[0]!.items;
    expect(drumHeads(items[0]!)!.map((h) => [h.seat.step, h.seat.head, h.ids])).toEqual([["c", "normal", ["sn"]], ["a", "x", ["c1", "c3"]]]);
    expect(drumHeads(items[1]!)!.map((h) => [h.seat.step, h.seat.mark, h.ids])).toEqual([["g", "open", ["hh"]], ["a", undefined, ["c2"]]]);
    // 붙임줄은 같은 자리·같은 모양 머리끼리만
    expect(tieIndexes(items[0]!, items[1]!, "percussion")).toEqual({ first: [1], last: [1] });
  });

  it("심벌즈의 기둥과 덧줄이 들어갈 만큼 단 위를 비운다", () => {
    const at = (rows: StaffRow[]) => staffGeom(rows.map((r) => ({ clef: r.clef, voices: r.voices }))).staveY[0]!;
    expect(at(make(band(), DRUMS, ["심벌즈"]))).toBeGreaterThan(at(make(band(), undefined, ["심벌즈"])));
  });

  it("흐리게 겹쳐 그리는 음도 그 악기 자리에 놓인다", () => {
    const s = band();
    const rows = make(s, DRUMS);
    const geom = staffGeom(rows);
    const ghost = (trackId: string) => staffGhosts(s, rows, geom, staffBars(s), [{ trackId, start: rat(1, 2), dur: rat(1, 4), pitch: 60 }])[0]!;
    const line0 = staffHead(geom.staveY[1]!, "treble", 77, 0).y;
    expect(ghost("심벌즈")).toMatchObject({ y: line0 - 10, ledgers: [line0 - 10], accidental: "" });
    expect(ghost("큰북")).toMatchObject({ y: line0 + 35, ledgers: [] });
  });
});
