import { describe, expect, it } from "vitest";
import { defaultLengthLimit, History, placeLoss, rat, replaceNotes, toggleTie, type Note, type Song } from "@mmlce/core";
import { newSong, setTrackNotes } from "@mmlce/mml";
import { editPickedNotes, keepsRhythm, tiePickedNotes } from "../src/lib/selectionEdit";
import { newUnwritableTrack } from "../src/lib/writable";

const n = (id: string, start: [number, number], dur: [number, number], pitch = 60, tie: Note["tie"] = "none"): Note => ({ id, start: rat(...start), dur: rat(...dur), pitch, vol: 8, tie });
const notes = [n("a", [0, 1], [1, 4]), n("b", [1, 4], [1, 4], 62), n("c", [1, 2], [1, 7], 64), n("d", [9, 14], [1, 7], 65)];

/** 빼기 전 피아노 롤의 셈 (같은 결과인지 견주려고 그대로 옮겨 둔다) */
function oldEdit(track: readonly Note[], picked: readonly Note[], change: (x: Note) => Note | null) {
  const changes = new Map<string, Note | null>();
  for (const x of picked) {
    const next = change(x);
    if (next !== x) changes.set(x.id, next);
  }
  if (changes.size === 0) return "same";
  return { notes: replaceNotes(track, changes), loss: placeLoss(track, changes) };
}

describe("고른 음 고치는 셈 (피아노 롤·오선보가 함께 쓴다)", () => {
  const cases: [string, (x: Note) => Note | null][] = [
    ["지우기", () => null],
    ["옥타브 올리기", (x) => (x.pitch + 12 <= 127 ? { ...x, pitch: x.pitch + 12 } : x)],
    ["옥타브 내리기", (x) => (x.pitch - 12 >= 0 ? { ...x, pitch: x.pitch - 12 } : x)],
    ["v 올리기", (x) => ({ ...x, vol: Math.min(15, x.vol + 1) })],
    ["길이 늘리기 (뒤 음을 먹음)", (x) => ({ ...x, dur: rat(1, 2) })],
  ];
  for (const [name, change] of cases) {
    it(`${name}: 빼기 전 셈과 같은 결과`, () => {
      const picked = [notes[0]!, notes[2]!];
      const done = editPickedNotes(notes, picked, change);
      const old = oldEdit(notes, picked, change);
      if (old === "same") expect(done).toBe("same");
      else {
        expect(done).not.toBe("same");
        if (done === undefined || done === "same") throw new Error("결과 없음");
        expect(done.notes).toEqual(old.notes);
        expect(done.loss).toEqual(old.loss);
      }
    });
  }
  it("지운 음 id를 알려 준다, 고른 음이 없으면 undefined, 바뀐 게 없으면 same", () => {
    const done = editPickedNotes(notes, [notes[1]!], () => null);
    expect(done !== undefined && done !== "same" && done.removed).toEqual(["b"]);
    expect(editPickedNotes(notes, [], () => null)).toBeUndefined();
    expect(editPickedNotes(notes, [notes[0]!], (x) => x)).toBe("same");
  });
  it("높이·v·지우기 뒤 남은 음의 시작과 길이는 분수 그대로 (1/7 잇단음 포함)", () => {
    for (const change of [(x: Note) => ({ ...x, pitch: x.pitch + 1 }), (x: Note) => ({ ...x, vol: 3 }), () => null]) {
      const done = editPickedNotes(notes, [notes[2]!], change);
      if (done === undefined || done === "same") throw new Error("결과 없음");
      for (const x of done.notes) {
        const was = notes.find((y) => y.id === x.id)!;
        expect(x.start).toEqual(was.start);
        expect(x.dur).toEqual(was.dur);
      }
    }
  });
  it("이음줄 켜고 끄기: toggleTie를 고른 음마다 (빼기 전과 같다), 이름은 첫 음 기준", () => {
    const done = tiePickedNotes(notes, [notes[0]!, notes[1]!]);
    let expected: Note[] = [...notes];
    for (const id of ["a", "b"]) expected = toggleTie(expected, id) ?? expected;
    expect(done?.notes).toEqual(expected);
    expect(done?.label).toBe("이음줄");
    const tied = [n("a", [0, 1], [1, 4], 60, "next"), n("b", [1, 4], [1, 4], 62)];
    expect(tiePickedNotes(tied, [tied[0]!])?.label).toBe("이음줄 풀기");
    expect(tiePickedNotes(notes, [])).toBeUndefined();
  });
  it("오선보 이음줄: 맞닿은 음 잇기·풀기는 리듬 그대로, 쉼표를 건너 이으면 길이가 바뀌어 keepsRhythm이 false", () => {
    const touching = tiePickedNotes(notes, [notes[0]!])!;
    expect(keepsRhythm(notes, touching.notes)).toBe(true);
    const gap = [n("a", [0, 1], [1, 4]), n("b", [1, 2], [1, 4], 62)];
    const across = tiePickedNotes(gap, [gap[0]!])!;
    expect(across.notes[0]!.dur).toEqual(rat(1, 2));
    expect(keepsRhythm(gap, across.notes)).toBe(false);
    const done = editPickedNotes(notes, [notes[1]!], () => null);
    if (done === undefined || done === "same") throw new Error("결과 없음");
    expect(keepsRhythm(notes, done.notes)).toBe(false);
  });
  it("실행 취소 기록(쓸 수 없는 길이 검사)을 지나고 실행 취소 한 번에 돌아간다", () => {
    const base = newSong({ playerName: "피아노", trackName: "트랙 1" });
    const s: Song = { ...base, tracks: base.tracks.map((tr) => ({ ...tr, notes })) };
    const limit = defaultLengthLimit();
    const h = new History(s, (before, after) => newUnwritableTrack(before, after, limit) === undefined);
    const done = editPickedNotes(notes, [notes[2]!, notes[3]!], (x) => ({ ...x, pitch: x.pitch + 12 }));
    if (done === undefined || done === "same") throw new Error("결과 없음");
    h.run(setTrackNotes("t1", done.notes, "옥타브 올리기"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.notes.map((x) => x.pitch)).toEqual([60, 62, 76, 77]);
    h.undo();
    expect(h.song.tracks[0]!.notes).toEqual(notes);
  });
});
