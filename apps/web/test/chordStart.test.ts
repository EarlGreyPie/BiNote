import { describe, expect, it } from "vitest";
import { chordName, eq, History, MOBILE_PROFILE, pickProgression, pressChord, rat, restoreMade, startCells, toFloat, type AccompChord, type Note, type Rat, type Song } from "@mmlce/core";
import { readProject, writeProject } from "@mmlce/fileio";
import { applyMadeRestore, canWriteExactly, madeCommands, setTracksNotes } from "@mmlce/mml";
import { accompMadeOptions, parseAccompMade } from "../src/lib/accompOptions";
import { FIRST_STATE, reopenStart, rhythmFor, START_METERS, startRecordOf, startResult, startRhythms, startSeeds, type StartChoice, type StartPlace } from "../src/lib/chordStart";
import { open, songOf } from "./reharmSongs";

// 화음으로 시작 (실험실 chordStart): 창의 상태 → 명령 → 기록 → 창의 상태

const names = { label: "화음으로 시작", bass: "베이스", fold: "반주", harmony: (n: number) => `화음 ${n}`, instrument: (c: string) => c };
const canWrite = (d: Rat) => canWriteExactly(d, MOBILE_PROFILE.length);
const room = (s: Song) => 3 - s.tracks.length;
const empty = songOf("");
const place = (song: Song = empty): StartPlace => ({ song, profile: MOBILE_PROFILE, trackId: "t1", origin: rat(0), fresh: true, room, canWrite });
const CHOICE: StartChoice = { state: pickProgression(FIRST_STATE, "wistful"), meter: [4, 4], tempo: 84, rhythm: "ballad", density: "normal", number: 2 };
const text = (n: Note) => `${n.start.n}/${n.start.d} ${n.dur.n}/${n.dur.d} ${n.pitch} v${n.vol} ${n.tie}`;
const sound = (s: Song) => s.tracks.map((t) => t.notes.map(text));
const cellNames = (c: StartChoice) => startCells(c.state).map((x) => (x.chord ? chordName(x.chord, false) : "-"));

function make(choice: StartChoice = CHOICE, song: Song = empty): Song {
  const at = place(song);
  const seed = choice.number === undefined ? undefined : startSeeds(choice, at, choice.number).at(-1);
  const r = startResult(choice, at, seed, names);
  if (!r.steps) throw new Error("반주를 만들 수 없음");
  return madeCommands(names.label, r.steps).apply(song);
}
const accompOf = (s: Song) => s.made!.find((r) => r.tool === "accomp")!;
function reopen(song: Song) {
  const record = accompOf(song);
  const plan = restoreMade(song, [record.id]);
  if (!plan.ok) throw new Error(plan.reason);
  const base = applyMadeRestore(song, plan);
  return { record, base, plan, back: reopenStart(song, record, parseAccompMade(record.options), { song: base, profile: MOBILE_PROFILE, trackId: "t1", room, canWrite })! };
}
const edit = (song: Song, id: string, change: (n: readonly Note[]) => readonly Note[]) => setTracksNotes([{ trackId: id, notes: change(song.tracks.find((t) => t.id === id)!.notes) }], "고치기").apply(song);

describe("화음으로 시작: 넣기", () => {
  it("멜로디 1트랙과 반주 2트랙, 템포와 기록 둘이 들어가고 실행 취소 한 번으로 돌아온다", () => {
    const history = new History(empty);
    const at = place();
    const r = startResult(CHOICE, at, startSeeds(CHOICE, at, 2)[1], names);
    const song = history.run(madeCommands(names.label, r.steps!));
    expect(song.tracks.map((t) => t.name)).toEqual(["트랙 1", "베이스", "화음 1"]);
    expect(song.tracks.every((t) => t.notes.length > 0 && t.playerId === "p1")).toBe(true);
    expect(song.tempo).toMatchObject([{ bpm: 84 }]);
    expect(song.made!.map((x) => x.tool)).toEqual(["seed", "accomp"]);
    expect(sound(song)).toEqual(sound(r.preview));
    expect(history.undo()).toBe(empty);
  });

  it("고를 수 있는 박자마다 쓸 수 있는 리듬이 있고 모두 반주가 만들어진다", () => {
    for (const meter of START_METERS) {
      expect(startRhythms(meter).length, meter.join("/")).toBeGreaterThan(0);
      expect(startRhythms(meter).some((r) => r.id === rhythmFor(meter, "ballad"))).toBe(true);
      for (const { id } of startRhythms(meter)) {
        const c = { ...CHOICE, meter, rhythm: id };
        expect(startResult(c, place(), startSeeds(c, place(), 1)[0], names).steps, `${meter.join("/")} ${id}`).toBeDefined();
      }
    }
    expect(startSeeds({ ...CHOICE, meter: [3, 4] }, place(), 3)).toEqual([]);
  });

  it("멜로디 없이: 첫 트랙은 비고 기록은 반주 하나", () => {
    const song = make({ ...CHOICE, number: undefined });
    expect(song.tracks.map((t) => t.notes.length > 0)).toEqual([false, true, true]);
    expect(song.made!.map((x) => x.tool)).toEqual(["accomp"]);
  });

  it("같은 화음과 설정, 같은 번호면 같은 곡이 나온다", () => expect(sound(make())).toEqual(sound(make())));
});

describe("화음으로 시작: 되돌리기와 다시 고치기", () => {
  it("반주만 되돌리면 멜로디가 남고, 둘 다 되돌리면 빈다", () => {
    const song = make();
    const one = reopen(song).base;
    expect(one.tracks.length).toBe(1);
    expect(one.tracks[0]!.notes.map(text)).toEqual(song.tracks[0]!.notes.map(text));
    const both = restoreMade(song, song.made!.map((r) => r.id));
    if (!both.ok) throw new Error(both.reason);
    expect(applyMadeRestore(song, both).tracks.map((t) => t.notes.length)).toEqual([0]);
  });

  it("다시 열면 고른 것이 그대로이고, 그대로 넣으면 같은 소리다", () => {
    for (const prog of ["bright", "jazz", "minor"] as const)
      for (const rhythm of ["ballad", "shuffle"] as const) {
        const choice: StartChoice = { ...CHOICE, state: pickProgression(FIRST_STATE, prog), rhythm };
        const song = make(choice);
        const { back, base } = reopen(song);
        expect(back.melody, `${prog} ${rhythm}`).toBe("seed");
        expect(cellNames(back.choice)).toEqual(cellNames(choice));
        expect(back.choice).toMatchObject({ meter: [4, 4], tempo: 84, rhythm: choice.rhythm, density: "normal", number: 2 });
        expect(back.choice.state.prog).toBe(prog);
        expect(back.choice.state.picks.size).toBe(0);
        const r = startResult(back.choice, { ...place(base), fresh: false, old: back.old }, "keep", names, back.seedId);
        expect(sound(r.preview), `${prog} ${rhythm}`).toEqual(sound(song));
      }
  });

  it("멜로디의 음을 고치면 고친 멜로디로 보고, 그대로 둔 채 반주만 다시 만든다", () => {
    const song = make();
    const changed = edit(song, "t1", (n) => n.map((x, i) => (i === 1 ? { ...x, pitch: x.pitch + 2 } : x)));
    const { back, base, plan } = reopen(changed);
    expect(back.melody).toBe("edited");
    const next = { ...back.choice, state: pressChord(back.choice.state, 1, { root: 9, kind: "minor" } as AccompChord) };
    const r = startResult(next, { ...place(base), fresh: false, old: back.old }, "keep", names, back.seedId);
    const after = madeCommands(names.label, r.steps!, (s) => applyMadeRestore(s, plan)).apply(changed);
    expect(after.tracks[0]!.notes.map(text)).toEqual(changed.tracks[0]!.notes.map(text));
    expect(after.tracks.length).toBe(3);
    // 멜로디 후보의 기록과 이어진 채로 남는다
    expect(startRecordOf(after, after.made!.find((x) => x.tool === "seed"))?.tool).toBe("accomp");
    // 음을 지워도, 더해도 고친 멜로디다
    expect(reopen(edit(song, "t1", (n) => n.slice(1))).back.melody).toBe("edited");
    expect(reopen(edit(song, "t1", (n) => [...n, { id: "x", start: rat(20), dur: rat(1), pitch: 60, vol: 8, tie: "none" as const }])).back.melody).toBe("edited");
  });

  it("멜로디를 모두 지웠으면 멜로디 없이로 열린다", () => {
    const { back } = reopen(edit(make(), "t1", () => []));
    expect(back.melody).toBe("none");
    expect(back.choice.number).toBeUndefined();
  });

  it("한 마디 뒤로 옮기고 두 반음 올린 곡도 옮긴 자리와 조로 다시 열린다", () => {
    let song = make();
    for (const t of song.tracks) song = edit(song, t.id, (n) => n.map((x) => ({ ...x, pitch: x.pitch + 2, start: rat(x.start.n + x.start.d, x.start.d) })));
    const { back } = reopen(song);
    expect(toFloat(back.origin)).toBe(1);
    expect(back.choice.state.key.tonic).toBe(2);
    expect(cellNames(back.choice).slice(0, 4)).toEqual(["G", "A", "F#m", "Bm"]);
  });

  it("화음을 골라 정한 칸은 다시 열어도 그 화음이고, 부딪힘을 피해도 바뀌지 않는다", () => {
    const picked = { root: 1, kind: "7" } as AccompChord;
    const choice = { ...CHOICE, state: { ...CHOICE.state, picks: new Map([[2, { chord: picked }]]) } };
    const song = make(choice);
    const { back } = reopen(song);
    expect(back.choice.state.picks.get(2)?.chord).toMatchObject(picked);
    expect(parseAccompMade(accompOf(song).options).pinned.find(([at]) => at === "2/1")?.[1]).toMatchObject(picked);
  });
});

describe("화음으로 시작: 화음 바꾸기, 다른 판과 함께", () => {
  it("화음 바꾸기로 바꾼 칸은 창에서 직접 선택한 칸으로 열린다", () => {
    const song = make();
    const { work, list } = open(song, 2);
    expect(work.route).toBe("accomp");
    const next = work.apply(list[0]!.parts, list[0]!.way)!.command.apply(song);
    const { back } = reopen(next);
    expect(back.choice.state.picks.get(1)?.chord).toMatchObject({ root: list[0]!.parts[0]!.chord.root, kind: list[0]!.parts[0]!.chord.kind });
    expect([...back.choice.state.picks.keys()]).toEqual([1]);
    // 화음이 달라져 같은 번호의 후보도 달라졌다: 화음 바꾸기가 지킨 멜로디를 그대로 둔다
    expect(back.melody).toBe("other");
  });

  it("start를 모르는 판이 기록을 다시 써도(start 없음) 칸의 화음은 모두 남아 있다", () => {
    const song = make();
    const made = parseAccompMade(accompOf(song).options);
    const { start, ...rest } = made;
    expect(start?.cells.length).toBe(8);
    const old = parseAccompMade(accompMadeOptions(rest));
    expect(old.start).toBeUndefined();
    expect(old.pinned.length).toBe(8);
    expect(old.pinned.map(([at]) => at)).toEqual(made.pinned.map(([at]) => at));
  });

  it(".mme로 저장했다가 읽어도 같은 상태로 열린다", () => {
    const song = make();
    const again = readProject(writeProject(song)).song;
    expect(cellNames(reopen(again).back.choice)).toEqual(cellNames(reopen(song).back.choice));
    expect(reopen(again).back.melody).toBe("seed");
    expect(eq(reopen(again).back.origin, rat(0))).toBe(true);
  });
});
