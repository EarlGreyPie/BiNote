import { describe, expect, it } from "vitest";
import { add, emptySong, fuseSounds, rat, type Note, type Song, type Track } from "@mmlce/core";
import { oneScoreTrack, pickedMade, pickedNow, type PickedInput } from "../src/lib/picked";
import { targetLines } from "../src/lib/pickedText";
import { soundPicks, unfuse } from "../src/lib/soundPicks";
import { TOOL_RULES } from "../src/lib/toolRules";
import { VIEW_MODES } from "../src/lib/viewRules";
import { translate, type MessageKey } from "@mmlce/i18n";

const n = (id: string, start: number, pitch: number, extra: Partial<Note> = {}): Note => ({ id, start: rat(start, 4), dur: rat(1, 4), pitch, vol: 8, tie: "none", ...extra });
const tr = (id: string, notes: Note[], playerId = "p1", mute = false): Track => ({ id, playerId, name: id, color: "", role: "free", mute, solo: false, notes, spelling: {} });
const song: Song = {
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  tracks: [tr("top", [n("t0", 0, 72), n("t1", 1, 74)]), tr("mid", [n("m1", 1, 67)]), tr("low", [n("l0", 0, 48), n("l2", 2, 50)]), tr("quiet", [n("q0", 0, 40)], "p1", true), tr("other", [n("o0", 0, 30)], "p2")],
};
const note = (id: string) => song.tracks.flatMap((x) => x.notes).find((x) => x.id === id)!;
const input = (over: Partial<PickedInput>): PickedInput => ({ view: "roll", song, activeTrackId: "top", selection: [], ...over });
const ids = (p: { notes: readonly Note[] }) => p.notes.map((x) => x.id);
const TECH = TOOL_RULES["edit.slide"];
const CHORD = TOOL_RULES["edit.arpeggio"];
const LENGTH = TOOL_RULES["edit.lengthSet"];
const DIRECT = TOOL_RULES["edit.snapNotes"];

describe("고른 음이 있으면 그 음 전부", () => {
  it("한 트랙만 골랐으면 세 보기 모두 그 음", () => {
    for (const view of VIEW_MODES)
      for (const rule of [TECH, CHORD, LENGTH, DIRECT]) {
        const p = pickedNow(input({ view, selection: [note("t0"), note("t1")], place: rat(2, 4) }), rule);
        expect([p.from, ids(p), p.tracks.length]).toEqual(["selection", ["t0", "t1"], 1]);
      }
  });
  it("여러 트랙: 롤·오선보의 함께 고른 음과 타브의 고른 음이 같은 차례로 같다", () => {
    const roll = pickedNow(input({ selection: [note("t0"), note("t1")], wide: [note("l0"), note("m1")] }), TECH);
    const staff = pickedNow(input({ view: "staff", activeTrackId: "mid", selection: [note("m1")], wide: [note("t0"), note("t1"), note("l0")] }), TECH);
    const tab = pickedNow(input({ view: "tab", activeTrackId: "low", selection: [note("t0"), note("l0"), note("t1"), note("m1")] }), TECH);
    expect(ids(roll)).toEqual(["t0", "l0", "t1", "m1"]);
    expect(roll.tracks.map((x) => x.trackId)).toEqual(["top", "mid", "low"]);
    expect(staff).toEqual(roll);
    expect(tab).toEqual(roll);
  });
  it("지금 트랙에 고른 음이 없어도 다른 트랙에서 고른 음을 쓴다", () => {
    expect(ids(pickedNow(input({ wide: [note("l0")], place: rat(1, 4) }), TECH))).toEqual(["l0"]);
  });
  it("보이지 않는 트랙의 음은 주법·꾸밈에서만 빼고 수를 센다", () => {
    const over = { selection: [note("t0")], wide: [note("l0"), note("o0")], shown: ["top", "mid", "low"] };
    const p = pickedNow(input(over), TECH);
    expect([ids(p), p.hidden]).toEqual([["t0", "l0"], 1]);
    const d = pickedNow(input(over), DIRECT);
    expect([ids(d), d.hidden]).toEqual([["t0", "l0", "o0"], 0]);
    // 모두 보이지 않으면 자리의 음으로 바꿔치지 않는다
    const none = pickedNow(input({ wide: [note("o0")], shown: ["top"], place: rat(0) }), TECH);
    expect([none.from, none.notes.length, none.hidden]).toEqual(["selection", 0, 1]);
  });
});

describe("고른 음이 없으면 자리의 음", () => {
  it("롤·오선보: 지금 트랙에서 자리에 시작하는 음", () => {
    for (const view of ["roll", "staff"] as const) {
      const p = pickedNow(input({ view, activeTrackId: "low", place: rat(0) }), TECH);
      expect([p.from, ids(p), p.at]).toEqual(["place", ["l0"], rat(0)]);
      expect(pickedNow(input({ view, activeTrackId: "low", place: rat(1, 4) }), TECH).from).toBe("none");
      expect(pickedNow(input({ view, activeTrackId: "low" }), TECH).from).toBe("none");
    }
  });
  it("타브: 커서 줄의 음, 그 줄에 없으면 화음 전체 (다른 악보와 소리 끈 트랙은 보지 않는다)", () => {
    expect(ids(pickedNow(input({ view: "tab", place: rat(0), lineNote: note("l0") }), TECH))).toEqual(["l0"]);
    expect(ids(pickedNow(input({ view: "tab", place: rat(0) }), TECH))).toEqual(["t0", "l0"]);
    expect(pickedNow(input({ view: "tab", place: rat(3, 4) }), TECH).from).toBe("none");
  });
  it("아르페지오는 타브에서 늘 화음 전체", () => {
    expect(ids(pickedNow(input({ view: "tab", place: rat(0), lineNote: note("l0") }), CHORD))).toEqual(["t0", "l0"]);
  });
  it("길이 키는 타브의 커서 음만, 롤·오선보는 없음", () => {
    expect(ids(pickedNow(input({ view: "tab", place: rat(0), lineNote: note("l0") }), LENGTH))).toEqual(["l0"]);
    expect(pickedNow(input({ view: "tab", place: rat(0) }), LENGTH).from).toBe("none");
    for (const view of ["roll", "staff"] as const) expect(pickedNow(input({ view, place: rat(0) }), LENGTH).from).toBe("none");
  });
  it("범위를 창에서 고르는 도구는 자리의 음으로 대신하지 않는다", () => {
    for (const view of VIEW_MODES) expect(pickedNow(input({ view, place: rat(0), lineNote: note("t0") }), TOOL_RULES["lab.pedal"]).from).toBe("none");
  });
});

describe("만든 음은 자리에서 울리기만 해도 찾는다", () => {
  const made = { tracks: [tr("a", [n("a0", 0, 60, { dur: rat(1, 2), made: "mk1" })]), tr("b", [n("b0", 0, 50, { dur: rat(1, 2) })])] };
  it("음 한가운데면 만든 음만", () => {
    expect(ids(pickedMade({ view: "roll", song: made, activeTrackId: "a", selection: [], place: rat(1, 4) }, CHORD))).toEqual(["a0"]);
    expect(ids(pickedMade({ view: "tab", song: made, activeTrackId: "b", selection: [], place: rat(1, 4) }, CHORD))).toEqual(["a0"]);
    expect(ids(pickedMade({ view: "roll", song: made, activeTrackId: "b", selection: [], place: rat(1, 4) }, CHORD))).toEqual([]);
  });
});

describe("아르페지오 기준 트랙", () => {
  const pick = (...list: string[]) => pickedNow(input({ view: "tab", selection: list.map(note) }), CHORD);
  it("지금 트랙에 고른 음이 있으면 지금 트랙, 없으면 가장 먼저 시작하는 음의 트랙", () => {
    expect(oneScoreTrack(song, "low", pick("t0", "l0"))).toBe("low");
    expect(oneScoreTrack(song, "mid", pick("t0", "l0"))).toBe("top");
    expect(oneScoreTrack(song, "top", pick("l2", "m1"))).toBe("mid");
    expect(oneScoreTrack(song, "top", pick())).toBeUndefined();
  });
  it("두 악보에 걸치면 쓰지 않는다", () => {
    expect(oneScoreTrack(song, "top", pick("t0", "o0"))).toBe("scores");
  });
});

describe("이은 조각은 한 소리 (soundPicks)", () => {
  it("조각 하나만 골라도 소리 하나로 세고, 결과를 넣을 때 손대지 않은 소리는 조각으로 돌린다", () => {
    const [a, b] = [note("t0"), note("l0")];
    const tail = { ...a, id: "tail", start: add(a.start, a.dur) };
    const tied: Song = { ...song, tracks: [{ ...song.tracks[0]!, notes: [{ ...a, tie: "next" }, tail] }, { ...song.tracks[1]!, notes: [b] }] };
    const got = soundPicks(tied, { from: "selection", tracks: [{ trackId: tied.tracks[0]!.id, notes: [tail] }], notes: [tail], hidden: 0 });
    expect([got.joined, got.notes.map((n) => n.id), got.tracks.map((x) => x.notes.map((n) => n.id))]).toEqual([2, ["t0"], [["t0"]]]);
    const fused = fuseSounds(tied, [tail]);
    const back = unfuse(fused, { changes: [{ trackId: tied.tracks[0]!.id, notes: fused.song.tracks[0]!.notes }], ids: ["t0"] });
    expect([back.changes[0]!.notes, back.ids]).toEqual([tied.tracks[0]!.notes, ["t0", "tail"]]);
  });
});

describe("창의 대상 줄", () => {
  const t = (key: MessageKey, params?: Record<string, string | number>) => translate("ko", key, params);
  const lines = (x: Parameters<typeof input>[0], joined = 0) => targetLines(t, [], { ...pickedNow(input(x), TECH), joined });
  it("음 수와 트랙 수, 자리의 음, 뺀 음, 한 음으로 이은 조각", () => {
    expect(lines({ selection: [note("t0")] })).toEqual(["대상: 음 1개"]);
    expect(lines({ selection: [note("t0")], wide: [note("l0"), note("o0")], shown: ["top", "low"] })).toEqual(["대상: 음 2개 · 트랙 2개", "보이지 않는 트랙에서 함께 선택한 음 1개는 뺐습니다"]);
    expect(lines({ place: rat(1, 4) })).toEqual(["대상: 1마디 2박의 음 1개 (선택한 음이 없어 자리의 음)"]);
    expect(lines({ selection: [note("t0")] }, 3)).toEqual(["대상: 음 1개", "&로 이은 조각 3개를 한 음으로 이어서 다룹니다"]);
  });
});
