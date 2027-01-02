import { describe, expect, it } from "vitest";
import { add, defaultLengthLimit, History, rat, type Note, type Song } from "@mmlce/core";
import { newSong, setTrackNotes } from "@mmlce/mml";
import { extendNote, inputNote, inputPitch, inputReference, inputStepCursor, staffCenterPitch, stepBoundary } from "../src/lib/staffInput";
import { newUnwritableTrack } from "../src/lib/writable";

const n = (id: string, start: [number, number], dur: [number, number], pitch = 60, vol = 8): Note => ({ id, start: rat(...start), dur: rat(...dur), pitch, vol, tie: "none" });

describe("오선보 음 넣기 셈 (입력 3-나)", () => {
  it("음 이름: 가까운 옥타브, 조표 7개 올림부터 7개 내림까지 따른다", () => {
    expect(inputPitch("C", 60, 0)).toBe(60);
    expect(inputPitch("B", 60, 0)).toBe(59);
    expect(inputPitch("G", 60, 0)).toBe(67 - 12);
    // 사장조 F → F# (가온 도에서 위·아래 6반음씩: 아래쪽)
    expect(inputPitch("F", 60, 1)).toBe(54);
    expect(inputPitch("F", 62, 1)).toBe(66);
    // 다장조 7올림: B → B# (= 다음 옥타브 C)
    expect(inputPitch("B", 71, 7)).toBe(72);
    // 7내림: C → Cb (= B)
    expect(inputPitch("C", 60, -7)).toBe(59);
    // 6반음 떨어진 경우는 아래쪽으로 고정 (B에서 F)
    expect(inputPitch("F", 66, 0)).toBe(65);
    expect(inputPitch("F", 59, 0)).toBe(53);
    // 0과 127 끝
    expect(inputPitch("C", 0, 0)).toBe(0);
    expect(inputPitch("G", 127, 0)).toBe(127);
  });
  it("기준 높이: 커서 앞에서 가장 늦게 시작한 음, 없으면 뒤 첫 음, 없으면 단 가운데", () => {
    const notes = [n("a", [0, 1], [1, 4], 64), n("b", [1, 4], [1, 4], 72), n("c", [1, 1], [1, 4], 48)];
    expect(inputReference(notes, rat(1, 2), 71)).toBe(72);
    expect(inputReference(notes, rat(0), 71)).toBe(64);
    expect(inputReference([], rat(0), 71)).toBe(71);
    expect(staffCenterPitch("treble")).toBe(71);
    expect(staffCenterPitch("bass")).toBe(50);
    // 기타(8vb): 적힌 높이보다 한 옥타브 낮은 MML 높이
    expect(staffCenterPitch("treble", 12)).toBe(59);
  });
  it("넣기는 덮어쓰기(placeNote): 뒤를 밀지 않고, 걸친 음은 자르거나 지우며 loss로 알린다. v는 앞 음", () => {
    const notes = [n("a", [0, 1], [1, 4], 60, 11), n("b", [1, 4], [1, 4], 62), n("c", [1, 2], [1, 4], 64)];
    const done = inputNote(notes, rat(1, 8), rat(1, 4), 67, "i1", true);
    expect(done.note).toEqual({ id: "i1", start: rat(1, 8), dur: rat(1, 4), pitch: 67, vol: 11, tie: "none" });
    expect(done.loss.cut.get("a")).toEqual(rat(1, 8));
    expect(done.notes.find((x) => x.id === "b")).toBeUndefined();
    expect(done.loss.removed.has("b")).toBe(true);
    // 뒤 음 c는 그대로
    expect(done.notes.find((x) => x.id === "c")!.start).toEqual(rat(1, 2));
  });
  it("셋잇단·l7 길이도 분수 그대로 넣고 이어 넣는다", () => {
    let notes: Note[] = [];
    let at = rat(0);
    for (const [i, dur] of [rat(1, 12), rat(1, 12), rat(1, 12), rat(1, 7)].entries()) {
      const done = inputNote(notes, at, dur, 60 + i, `i${i}`, true);
      notes = done.notes;
      at = add(at, dur);
    }
    expect(notes.map((x) => x.start)).toEqual([rat(0), rat(1, 12), rat(1, 6), rat(1, 4)]);
    expect(at).toEqual(add(rat(1, 4), rat(1, 7)));
  });
  it("+ 늘리기: 방금 넣은 음을 길이만큼 늘리고, 뒤 음을 자르면 알린다", () => {
    const notes = [n("a", [0, 1], [1, 4]), n("b", [3, 8], [1, 4], 62)];
    const done = extendNote(notes, "a", rat(1, 4), true)!;
    expect(done.note.dur).toEqual(rat(1, 2));
    expect(done.loss.cut.size + done.loss.removed.size).toBe(1);
    expect(extendNote(notes, "x", rat(1, 4), true)).toBeUndefined();
  });
  it("←→ 경계: 음 시작·끝과 격자 칸 가운데 가장 가까운 앞·뒤, 0 앞으로는 가지 않는다", () => {
    const notes = [n("a", [0, 1], [1, 7]), n("b", [1, 2], [1, 4])];
    // 16분 격자: 0 → 1/16 (음 끝 1/7보다 가깝다)
    expect(stepBoundary(notes, rat(0), 1, 16)).toEqual(rat(1, 16));
    // 1/8 → 1/7 (음 끝) 이 3/16보다 가깝다
    expect(stepBoundary(notes, rat(1, 8), 1, 16)).toEqual(rat(1, 7));
    // 1/7 → 앞은 1/8
    expect(stepBoundary(notes, rat(1, 7), -1, 16)).toEqual(rat(1, 8));
    expect(stepBoundary(notes, rat(0), -1, 16)).toBeUndefined();
    expect(stepBoundary([], rat(1, 4), -1, 4)).toEqual(rat(0));
  });
  it("되돌리기 커서: 넣은 걸음은 그 음 시작(실행 취소)·끝(다시 실행), 늘린 걸음은 늘리기 전·뒤 끝", () => {
    const before = [n("a", [0, 1], [1, 4])];
    const placed = [...before, n("i1", [1, 4], [1, 8], 64)];
    expect(inputStepCursor("undo", placed, before)).toEqual(rat(1, 4));
    expect(inputStepCursor("redo", before, placed)).toEqual(rat(3, 8));
    const longer = [n("a", [0, 1], [1, 2])];
    expect(inputStepCursor("undo", longer, before)).toEqual(rat(1, 4));
    expect(inputStepCursor("redo", before, longer)).toEqual(rat(1, 2));
    expect(inputStepCursor("undo", before, before)).toBeUndefined();
  });
  it("넣은 음도 실행 취소 기록 검사를 지난다: 쓸 수 없는 길이는 거절, 되는 것은 실행 취소 한 번에 돌아간다", () => {
    const base = newSong({ playerName: "피아노", trackName: "트랙 1" });
    const s: Song = { ...base, tracks: base.tracks.map((tr) => ({ ...tr, notes: [] })) };
    const h = new History(s, (b, a) => newUnwritableTrack(b, a, defaultLengthLimit()) === undefined);
    const bad = inputNote([], rat(0), rat(1, 70), 60, "i1", true);
    h.run(setTrackNotes("t1", bad.notes, "음 넣기"));
    expect(h.refused).toBe(true);
    expect(h.song).toBe(s);
    const ok = inputNote([], rat(0), rat(1, 7), 60, "i1", true);
    h.run(setTrackNotes("t1", ok.notes, "음 넣기"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.notes[0]!.dur).toEqual(rat(1, 7));
    h.undo();
    expect(h.song.tracks[0]!.notes).toEqual([]);
  });
});
