import { describe, expect, it } from "vitest";
import { add, clipNotes, cmp, defaultLengthLimit, glueNotes, History, pasteClip, placeLoss, rat, replaceNotes, scaleNotesIn, splitNote, toggleTie, type Note, type Song } from "@mmlce/core";
import { newSong, setTrackNotes } from "@mmlce/mml";
import { editPickedNotes, gluePickedNotes, hiddenLoss, keepsRhythm, placeClipNotes, scalePickedNotes, splitTrackAt, tiePickedNotes } from "../src/lib/selectionEdit";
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
  return { notes: replaceNotes(track, changes, undefined, true), loss: placeLoss(track, changes) };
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
      const done = editPickedNotes(notes, picked, change, true);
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
    const done = editPickedNotes(notes, [notes[1]!], () => null, true);
    expect(done !== undefined && done !== "same" && done.removed).toEqual(["b"]);
    expect(editPickedNotes(notes, [], () => null, true)).toBeUndefined();
    expect(editPickedNotes(notes, [notes[0]!], (x) => x, true)).toBe("same");
  });
  it("높이·v·지우기 뒤 남은 음의 시작과 길이는 분수 그대로 (1/7 잇단음 포함)", () => {
    for (const change of [(x: Note) => ({ ...x, pitch: x.pitch + 1 }), (x: Note) => ({ ...x, vol: 3 }), () => null]) {
      const done = editPickedNotes(notes, [notes[2]!], change, true);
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
    const done = editPickedNotes(notes, [notes[1]!], () => null, true);
    if (done === undefined || done === "same") throw new Error("결과 없음");
    expect(keepsRhythm(notes, done.notes)).toBe(false);
  });
  it("실행 취소 기록(쓸 수 없는 길이 검사)을 지나고 실행 취소 한 번에 돌아간다", () => {
    const base = newSong({ playerName: "피아노", trackName: "트랙 1" });
    const s: Song = { ...base, tracks: base.tracks.map((tr) => ({ ...tr, notes })) };
    const limit = defaultLengthLimit();
    const h = new History(s, (before, after) => newUnwritableTrack(before, after, limit) === undefined);
    const done = editPickedNotes(notes, [notes[2]!, notes[3]!], (x) => ({ ...x, pitch: x.pitch + 12 }), true);
    if (done === undefined || done === "same") throw new Error("결과 없음");
    h.run(setTrackNotes("t1", done.notes, "옥타브 올리기"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.notes.map((x) => x.pitch)).toEqual([60, 62, 76, 77]);
    h.undo();
    expect(h.song.tracks[0]!.notes).toEqual(notes);
  });
});

describe("길이·자리를 바꾸는 셈 (오선보 입력 3-가, 피아노 롤에서 빼냄)", () => {
  const ids = () => {
    let i = 0;
    return () => `new${++i}`;
  };
  it("길이 ×2·½·점: 빼기 전 롤의 셈(scaleNotesIn → 고른 음 바꾸기)과 같은 결과", () => {
    for (const factor of [rat(2), rat(1, 2), rat(3, 2)]) {
      for (const picked of [[notes[0]!], [notes[2]!, notes[3]!], [notes[1]!]]) {
        const done = scalePickedNotes(notes, picked, factor, undefined, true);
        const scaled = scaleNotesIn(notes, picked, factor);
        if (!scaled) {
          expect(done).toBeUndefined();
          continue;
        }
        const byId = new Map(scaled.map((x) => [x.id, x]));
        const old = oldEdit(notes, picked, (x) => byId.get(x.id) ?? x);
        if (old === "same") expect(done).toBeUndefined();
        else {
          expect(done?.notes).toEqual(old.notes);
          expect(done?.loss).toEqual(old.loss);
        }
      }
    }
  });
  it("늘릴 자리가 없으면(뒤 음에 맞닿음) 바꾸지 않고, 셋잇단·1/7 길이도 분수 그대로", () => {
    // a(1/4) 바로 뒤에 b가 있어 ×2는 늘릴 자리가 없다
    expect(scalePickedNotes(notes, [notes[0]!], rat(2), undefined, true)).toBeUndefined();
    const half = scalePickedNotes(notes, [notes[2]!, notes[3]!], rat(1, 2), undefined, true)!;
    const c = half.notes.find((x) => x.id === "c")!;
    const d = half.notes.find((x) => x.id === "d")!;
    expect(c.dur).toEqual(rat(1, 14));
    expect(d.start).toEqual(rat(4, 7));
    expect(d.dur).toEqual(rat(1, 14));
    expect(scalePickedNotes(notes, [], rat(2), undefined, true)).toBeUndefined();
  });
  it("점(exact): 다음 음 앞에서 잘리면 바꾸지 않는다", () => {
    expect(scalePickedNotes(notes, [notes[0]!], rat(3, 2), true, true)).toBeUndefined();
    const alone = [n("a", [0, 1], [1, 4]), n("b", [1, 2], [1, 4], 62)];
    expect(scalePickedNotes(alone, [alone[0]!], rat(3, 2), true, true)?.notes[0]!.dur).toEqual(rat(3, 8));
  });
  it("붙이기: glueNotes와 같고, 고른 음이 둘보다 적거나 붙일 것이 없으면 undefined", () => {
    const same = [n("a", [0, 1], [1, 4]), n("b", [1, 4], [1, 8]), n("c", [3, 8], [1, 8], 64)];
    const done = gluePickedNotes(same, new Set(["a", "b"]))!;
    const old = glueNotes(same, new Set(["a", "b"]))!;
    expect(done.notes).toEqual(old[0]);
    expect(done.kept).toEqual(old[1]);
    expect(done.kept[0]!.dur).toEqual(rat(3, 8));
    expect(gluePickedNotes(same, new Set(["a"]))).toBeUndefined();
    expect(gluePickedNotes(same, new Set(["b", "c"]))).toBeUndefined();
  });
  it("자르기: 커서에 걸린 음(시작·끝 제외)을 splitNote로, 걸린 음이 없으면 undefined", () => {
    const at = add(rat(1, 2), rat(1, 14));
    const done = splitTrackAt(notes, at, "s1", true)!;
    const old = splitNote(notes, "c", at, "s1", true)!;
    expect(done.notes).toEqual(old[0]);
    expect(done.head.dur).toEqual(rat(1, 14));
    expect(done.tail.start).toEqual(at);
    expect(splitTrackAt(notes, rat(1, 4), "s1", true)).toBeUndefined();
    expect(splitTrackAt(notes, rat(5), "s1", true)).toBeUndefined();
  });
  it("묶음 놓기(붙여넣기·복제): 빼기 전 롤의 셈과 같고, 끝 자리는 분수 그대로", () => {
    const clip = clipNotes([notes[2]!, notes[3]!])!;
    const from = rat(1, 4);
    const done = placeClipNotes(notes, clip, from, ids(), true);
    const pasted = pasteClip(clip, from, ids());
    const changes = new Map(pasted.map((x) => [x.id, x]));
    expect(done.pasted).toEqual(pasted);
    expect(done.notes).toEqual(replaceNotes(notes, changes, undefined, true));
    expect(done.loss).toEqual(placeLoss(notes, changes));
    expect(done.end).toEqual(add(from, clip.length));
    expect(cmp(done.end, add(rat(1, 4), rat(2, 7)))).toBe(0);
    // b(1/4부터)를 덮어써 지운다
    expect(done.loss.removed.has("b")).toBe(true);
  });
  it("보이지 않는 음 수: 잘리거나 지워지는 음 가운데 그리지 않은 음만 센다", () => {
    const loss = { cut: new Map([["a", rat(1, 8)]]), removed: new Set(["b", "c"]) };
    expect(hiddenLoss(loss, new Set(["a", "b", "c"]))).toBe(0);
    expect(hiddenLoss(loss, new Set(["a"]))).toBe(2);
    expect(hiddenLoss(loss, new Set())).toBe(3);
  });
  it("길이 명령도 실행 취소 기록 검사를 지난다: 반으로 줄여 쓸 수 없는 길이가 되면 거절, 되는 것은 한 번에 되돌아간다", () => {
    const base = newSong({ playerName: "피아노", trackName: "트랙 1" });
    const short = [n("a", [0, 1], [1, 64]), n("b", [1, 4], [1, 4], 62)];
    const s: Song = { ...base, tracks: base.tracks.map((tr) => ({ ...tr, notes: short })) };
    const h = new History(s, (before, after) => newUnwritableTrack(before, after, defaultLengthLimit()) === undefined);
    const tooShort = scalePickedNotes(short, [short[0]!], rat(1, 2), undefined, true)!;
    h.run(setTrackNotes("t1", tooShort.notes, "길이 ½"));
    expect(h.refused).toBe(true);
    expect(h.song).toBe(s);
    const ok = scalePickedNotes(short, [short[1]!], rat(1, 2), undefined, true)!;
    h.run(setTrackNotes("t1", ok.notes, "길이 ½"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.notes[1]!.dur).toEqual(rat(1, 8));
    h.undo();
    expect(h.song.tracks[0]!.notes).toEqual(short);
  });
});
