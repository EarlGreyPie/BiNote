import { emptySong, History, rat, type Note, type Song } from "@mmlce/core";
import { setTrackNotes } from "@mmlce/mml";
import { beforeAll, describe, expect, it, vi } from "vitest";

/** 높이만 다시 넣기의 차례 (세 보기가 함께 쓴다) */
beforeAll(() => {
  vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
});

const note = (id: string, pitch: number, at: number, tie: Note["tie"] = "none"): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch, vol: 8, tie });
const song = (notes: Note[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
  tracks: [{ id: "t0", playerId: "p1", name: "", color: "", role: "free", mute: false, solo: false, notes, spelling: {} }],
});

async function setup(notes: Note[]) {
  const { RepitchSession } = await import("../src/lib/repitchSession.svelte");
  const history = new History(song(notes));
  const filled: string[] = [];
  let selected: readonly string[] = [];
  const track = () => history.song.tracks[0]!;
  const session = new RepitchSession({
    track,
    drawn: () => new Set(track().notes.map((n) => n.id)),
    cursor: () => undefined,
    fifthsAt: () => 0,
    put: (id, next, label) => (history.run(setTrackNotes(id, next, label)), true),
    preview: () => {},
    select: (ids) => (selected = ids),
    reveal: () => {},
    filled: (ids) => filled.push(...ids),
  });
  const step = (kind: "undo" | "redo") => {
    const label = (kind === "undo" ? history.undoCommand : history.redoCommand)?.label;
    const was = history.song;
    history[kind]();
    session.stepped(kind, label, was, history.song);
  };
  return { session, track, filled, step, selected: () => selected, pitches: () => track().notes.map((n) => n.pitch) };
}

describe("높이만 다시 넣기", () => {
  it("음 이름과 건반을 차례로 넣고, 실행 취소하면 그 음으로 돌아온다", async () => {
    const { session, pitches, step, filled, track, selected } = await setup([note("a", 60, 0), note("b", 60, 1), note("c", 60, 2)]);
    session.start();
    session.letter("E");
    session.midi([67, 70]);
    expect(pitches()).toEqual([64, 70, 60]);
    expect(filled).toEqual(["a", "b"]);
    expect(selected()).toEqual(["b"]);
    expect(session.place(track().notes)).toEqual({ at: 3, of: 3 });
    step("undo");
    expect(session.state!.target).toBe("b");
    step("redo");
    expect(session.state!.target).toBe("c");
  });
  it("&로 이은 음은 한 덩어리로 바뀐다", async () => {
    const { session, pitches } = await setup([note("a", 60, 0, "next"), note("b", 60, 1), note("c", 60, 2)]);
    session.start();
    session.put(65);
    expect(pitches()).toEqual([65, 65, 60]);
  });
  it("두 자리 프렛의 둘째 숫자는 방금 바꾼 음에 쓰고 다음 음에 그대로 남는다. 줄도 함께 적는다", async () => {
    const { session, track, pitches } = await setup([note("a", 60, 0), note("b", 60, 1)]);
    session.start();
    const stamp = (notes: Note[], ids: ReadonlySet<string>) => notes.map((n) => (ids.has(n.id) ? { ...n, tabString: 2 } : n));
    session.put(61, { stamp });
    session.put(72, { replace: "a", stamp });
    expect(pitches()).toEqual([72, 60]);
    expect(track().notes[0]!.tabString).toBe(2);
    expect(session.state!.target).toBe("b");
  });
  it("넣은 높이와 같은 높이를 정해도 채운 것으로 알린다", async () => {
    const { session, filled } = await setup([note("a", 60, 0), note("b", 60, 1)]);
    session.start();
    session.put(60);
    expect(filled).toEqual(["a"]);
  });
});
