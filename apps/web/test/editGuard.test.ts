import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { attenuateChordVolumes, defaultLengthLimit, History, MOBILE_PROFILE, planGhost, planHarmonic, planLabClear, planReverbBatch, planReverbStamp, rat, type Command, type Note, type Rat, type Song } from "@mmlce/core";
import { addPlayer, addTrack, applyPlan, barSpans, breath, changeTemposAt, fermata, removeSameTempos, canWriteExactly, changeTemposInSpans, changeTemposKeepTimeInSpans, deleteBars, deleteTime, distributeSong, duplicateTrack, findOffgrid, findSpreadSpans, fixOffgrid, insertTime, mergeTracksSong, newSong, parseTrackText, pasteSongAt, planMergeTracks, planMoveNotes, rampTempos, rampTemposInSpans, referenceShiftForDelete, referenceShiftForInsert, removeTrack, setMeter, setPickup, setNotesAndKeys, setTempoAt, setTempos, setTracksNotes, setTrackText, spreadSong } from "@mmlce/mml";
import { pairBarTempo, tapTempos } from "../src/lib/tempoSync";
import { newOutOfRangeTrack, newUnwritableTrack } from "../src/lib/writable";
import { attenuationOptions, CHORD_ATT_DEFAULTS } from "../src/lib/chordAttPrefs";
import { retuneCommand, retuneKeepingTab } from "../src/lib/retune";
import { shiftStrings, TUNINGS } from "../src/lib/tunings";
import { shiftMs, shiftVideoOffset, stepHistory, withReferenceShift } from "../src/lib/referenceShift";

const limit = defaultLengthLimit();
const note = (id: string, start: [number, number], dur: [number, number], pitch = 60): Note => ({ id, start: rat(...start), dur: rat(...dur), pitch, vol: 8, tie: "none" });
/** 앱과 같은 검사를 건 실행 취소 기록 */
const guarded = (song: Song) => new History(song, (before, after) => newUnwritableTrack(before, after, limit) === undefined);
/** 트랙 두 개(t1, t2)에 음을 넣은 곡 */
function song(t1: Note[], t2: Note[] = []): Song {
  const s = addTrack("p1", "트랙 2").apply(newSong({ playerName: "피아노", trackName: "트랙 1" }));
  return { ...s, tracks: s.tracks.map((tr) => ({ ...tr, notes: tr.id === "t1" ? t1 : t2 })) };
}

describe("모든 편집은 실행 취소 기록 한 곳에서 쓸 수 없는 길이 검사를 지난다", () => {
  it("마디 빼기: 1/20 음 가운데를 1/28 자리부터 빼서 1/70 음이 남으면 거절", () => {
    const s = song([note("a", [1, 1], [1, 20])]);
    const h = guarded(s);
    expect(h.run(deleteTime(rat(1, 28), rat(1)))).toBe(s);
    expect(h.refused).toBe(true);
    // 칸에 맞는 자리(마디 처음)에서 빼면 된다
    h.run(deleteTime(rat(0), rat(1)));
    expect(h.refused).toBe(false);
  });

  it("고른 마디 지우기: 두 트랙을 실행 한 번에 지우고 당기며, 1/70 조각이 남는 박자에서는 거절, 실행 취소 한 번에 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 1]), note("b", [1, 1], [1, 1]), note("c", [2, 1], [1, 1])], [note("d", [2, 1], [1, 1], 64)]);
    const h = guarded(s);
    h.run(deleteBars([[2, 2]]));
    expect(h.refused).toBe(false);
    expect(h.song.tracks.map((tr) => tr.notes.map((n) => n.start))).toEqual([[rat(0), rat(1)], [rat(1)]]);
    h.undo();
    expect(h.song).toBe(s);
    // 1/20 음 가운데(1/28 자리)에서 마디가 끝나는 박자로 마디를 지우면 1/70 조각이 남으므로 거절 (마디 빼기와 같은 검사)
    const odd = { ...song([note("e", [0, 1], [1, 20])]), timeSig: [{ at: rat(0), beats: 1, unit: 28 }, { at: rat(1, 28), beats: 4, unit: 4 }] };
    const g = guarded(odd);
    expect(g.run(deleteBars([[1, 1]]))).toBe(odd);
    expect(g.refused).toBe(true);
  });

  it("다른 곡 이어 붙이기: 1/70 쉼표가 생기는 원본은 거절하고 곡이 그대로, 되는 원본은 실행 취소 한 번에 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 1])]);
    const opts = { at: rat(1), from: rat(0), to: rat(1), mode: "overwrite" as const, map: new Map([["t1", { kind: "track" as const, trackId: "t1" }]]), tempo: false, markers: false };
    const h = guarded(s);
    const good = song([note("x", [1, 4], [1, 4])]);
    expect(h.run(pasteSongAt(good, opts)).tracks[0]!.notes.map((n) => n.start)).toEqual([rat(0), rat(5, 4)]);
    expect(h.refused).toBe(false);
    h.undo();
    expect(h.song).toBe(s);
    // 1/28 음 뒤 1/20 자리 음: 사이가 1/70 쉼표라 게임에 쓸 수 없다
    const odd = song([note("p", [0, 1], [1, 28]), note("q", [1, 20], [1, 20])]);
    expect(h.run(pasteSongAt(odd, opts))).toBe(s);
    expect(h.refused).toBe(true);
  });

  it("마디 넣기: 원래 있던 쓸 수 없는 조각은 밀기만 하면 막지 않는다", () => {
    const s = song([note("a", [0, 1], [1, 70]), note("b", [1, 1], [1, 4])]);
    const h = guarded(s);
    h.run(insertTime(rat(1, 2), rat(1)));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.notes[1]!.start).toEqual(rat(2));
  });

  it("화음↔트랙 정리 합치기: 1/28 음 사이에 1/70 쉼표가 생기면 거절", () => {
    const s = song([note("a", [0, 1], [1, 28])], [note("b", [1, 20], [1, 28], 64)]);
    const h = guarded(s);
    expect(h.run(applyPlan(planMergeTracks(s, ["t2"], "t1"), "합치기"))).toBe(s);
    expect(h.refused).toBe(true);
    // 같은 격자 음끼리는 합칠 수 있다
    const ok = song([note("a", [0, 1], [1, 28])], [note("b", [1, 28], [1, 28], 64)]);
    const g = guarded(ok);
    g.run(applyPlan(planMergeTracks(ok, ["t2"], "t1"), "합치기"));
    expect(g.refused).toBe(false);
  });

  it("화음↔트랙 정리 음 옮기기: 다른 트랙으로 옮겨 1/70 쉼표가 생기면 거절", () => {
    const s = song([note("b", [1, 20], [1, 20], 64)], [note("c", [0, 1], [1, 28], 67)]);
    const h = guarded(s);
    // b를 t2로 옮기면 t2의 c(끝 1/28)와 b(1/20) 사이가 1/70
    h.run(applyPlan(planMoveNotes(s, "t1", new Set(["b"]), "t2"), "옮기기"));
    expect(h.refused).toBe(true);
    expect(h.song).toBe(s);
  });

  it("원래 있던 쓸 수 없는 음을 다른 트랙으로 옮기는 것(합치기·나누기)은 막지 않는다", () => {
    const s = song([note("a", [0, 1], [1, 4])], [note("b", [1, 1], [1, 128], 64)]);
    const h = guarded(s);
    h.run(applyPlan(planMergeTracks(s, ["t2"], "t1"), "합치기"));
    expect(h.refused).toBe(false);
  });

  it("개수가 같아도 다른 쓸 수 없는 길이로 바꾸면 거절 (지난 writable.ts:30)", () => {
    const s = song([note("a", [0, 1], [1, 70])]);
    const h = guarded(s);
    h.run(setTracksNotes([{ trackId: "t1", notes: [note("a", [0, 1], [1, 168])] }], "길이"));
    expect(h.refused).toBe(true);
  });

  it("장조·단조 바꾸기(높이와 조표만 바꿈)은 1/28 같은 잇단음 길이가 있는 곡에서도 검사를 지나고, 실행 취소 한 번에 음과 조표가 함께 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 28], 64), note("b", [1, 28], [1, 28], 69)], [note("c", [0, 1], [1, 4], 71)]);
    const h = guarded(s);
    h.run(
      setNotesAndKeys(
        [
          { trackId: "t1", notes: [{ ...s.tracks[0]!.notes[0]!, pitch: 63 }, { ...s.tracks[0]!.notes[1]!, pitch: 68 }] },
          { trackId: "t2", notes: [{ ...s.tracks[1]!.notes[0]!, pitch: 70 }] },
        ],
        [{ at: rat(0), fifths: -3 }],
        "장조·단조 바꾸기",
      ),
    );
    expect(h.refused).toBe(false);
    expect(h.song.keys).toEqual([{ at: rat(0), fifths: -3 }]);
    expect(h.undo()).toEqual(s);
  });

  it("음 시간을 바꾸지 않는 템포·박자 편집, 화음 분산은 그대로 된다", () => {
    const s = song([note("a", [0, 1], [1, 20]), note("b", [1, 20], [1, 20], 64), note("c", [1, 20], [1, 20], 67)]);
    const h = guarded(s);
    for (const command of [setTempoAt(rat(1, 20), 90), setMeter(rat(1), 3, 4), setPickup({ beats: 1, unit: 4 }), setPickup(undefined), distributeSong(MOBILE_PROFILE)]) {
      h.run(command);
      expect(h.refused, command.label).toBe(false);
    }
  });

  it("탭 템포(이어 찍기·파형 맞추기)와 양옆 마디선 끌기는 템포만 바꾸고 음은 그대로 둔다", () => {
    const s = song([note("a", [0, 1], [1, 1]), note("b", [1, 1], [1, 1], 64), note("c", [2, 1], [1, 1], 67)]);
    const h = guarded(s);
    const tap = tapTempos(h.song.tempo, h.song.timeSig, rat(1), [2, 4.4, 6.5])!;
    const pair = pairBarTempo(h.song.tempo, h.song.timeSig, rat(2), 4.3)!;
    for (const plan of [tap, pair]) {
      h.run(setTempos(plan.set, plan.remove));
      expect(h.refused).toBe(false);
      expect(h.song.tracks.map((tr) => tr.notes)).toEqual(s.tracks.map((tr) => tr.notes));
    }
  });

  it("고른 마디만 템포 바꾸기는 검사를 지나고, 실제 시간 지키기에서 쓸 수 없는 길이가 생기면 거절, 실행 취소 한 번에 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 1]), note("b", [1, 1], [1, 1], 64), note("c", [2, 1], [1, 1], 67)], [note("d", [1, 1], [1, 48], 60)]);
    const h = guarded(s);
    const spans = barSpans(s, [[2, 2]]);
    h.run(changeTemposInSpans({ mode: "set", value: 90 }, spans));
    expect(h.refused).toBe(false);
    expect(h.song.tracks.map((tr) => tr.notes)).toEqual(s.tracks.map((tr) => tr.notes));
    expect(h.song.tempo.map((e) => e.bpm)).toEqual([90, 120]);
    h.undo();
    expect(h.song).toBe(s);
    // 2마디를 반 템포로 + 실제 시간: 1/48 음이 1/96이 되어 쓸 수 없으니 곡은 그대로다
    const g = guarded(s);
    g.run(setTrackText("t1", "t120 c1 d1 e1"));
    g.run(setTrackText("t2", "r1 c48"));
    const odd = g.song;
    expect(g.run(changeTemposKeepTimeInSpans({ mode: "scale", value: 50 }, barSpans(odd, [[2, 2]])))).toBe(odd);
    // 1/48 음이 없으면 같은 곡이 바뀐다 (위 거절이 그 음 때문임을 확인)
    const plain = g.run(setTrackText("t2", "r1"));
    expect(g.run(changeTemposKeepTimeInSpans({ mode: "scale", value: 50 }, barSpans(plain, [[2, 2]])))).not.toBe(plain);
    // 4분음표 격자 곡(원문 있는 트랙)은 된다
    const k = guarded(s);
    k.run(setTrackText("t1", "t120 c1 d1 e1"));
    k.run(setTrackText("t2", "r1"));
    const ok = k.song;
    k.run(changeTemposKeepTimeInSpans({ mode: "scale", value: 50 }, barSpans(ok, [[2, 2]])));
    expect(k.refused).toBe(false);
    expect(k.song.tracks[0]!.notes.map((n) => n.dur)).toEqual([rat(1), rat(1, 2), rat(1)]);
    k.undo();
    expect(k.song).toBe(ok);
  });

  it("점점 느리게·빠르게는 템포만 바꾸고(음 가운데면 &로 나눠도 소리는 같다) 검사를 지나며, 실행 취소 한 번에 돌아간다", () => {
    const ramp = { startBpm: 120, endBpm: 80, step: rat(1, 4), curve: "linear" as const, restore: true };
    // 원문 없는 트랙: 템포만 바뀐다
    const s = song([note("a", [0, 1], [1, 20]), note("b", [1, 20], [3, 4], 64), note("c", [1, 1], [1, 4], 67)]);
    const h = guarded(s);
    h.run(rampTempos(ramp, rat(0), rat(1)));
    expect(h.refused).toBe(false);
    expect(h.song.tracks.map((tr) => tr.notes)).toEqual(s.tracks.map((tr) => tr.notes));
    expect(h.song.tempo.map((e) => e.bpm)).toEqual([120, 107, 93, 80, 120]);
    // 원문 있는 트랙: 걸친 음을 &로 나눈다
    const g = guarded(s);
    g.run(setTrackText("t1", "t120 c1 d4"));
    const before = g.song;
    g.run(rampTempos(ramp, rat(0), rat(1)));
    expect(g.refused).toBe(false);
    expect(g.song.tracks[0]!.mml!.text).toBe("t120 c4&t107c4&t93c4&t80c4 t120d4");
    g.undo();
    expect(g.song).toBe(before);
  });

  it("여러 마디 점점 느리게·빠르게(음을 쪼개지 않기)는 템포만 바꾸고 검사를 지나며, 실행 취소 한 번에 모든 구간이 돌아간다", () => {
    const ramp = { startBpm: 0, endBpm: 0, step: rat(1, 4), curve: "linear" as const, restore: true, startFrom: "here" as const, endPercent: 75, noSplit: true };
    const g = guarded(song([]));
    g.run(setTrackText("t1", "t120 c1 d4e4f4g4 c2e2 a4b4>c4d4"));
    const before = g.song;
    g.run(rampTemposInSpans(ramp, barSpans(before, [[1, 1], [3, 4]])));
    expect(g.refused).toBe(false);
    expect(g.song.tracks[0]!.mml!.text).not.toContain("&");
    expect(g.song.tracks[0]!.notes.map((n) => [n.start, n.dur])).toEqual(before.tracks[0]!.notes.map((n) => [n.start, n.dur]));
    expect(g.song.tempo.map((e) => e.bpm)).toEqual([120, 120, 111, 103, 99, 94, 90]);
    g.undo();
    expect(g.song).toBe(before);
  });

  it("늘임표·숨표는 템포만 바꾸고 검사를 지나며, 음 자리·길이는 그대로, 실행 취소 한 번에 돌아간다", () => {
    const g = guarded(song([]));
    g.run(setTrackText("t1", "t120 c4d4e2 f4g4a2"));
    const before = g.song;
    g.run(fermata(1.5, rat(1, 2), rat(1), "늘임표", MOBILE_PROFILE.tempo));
    expect(g.refused).toBe(false);
    expect(g.song.tracks[0]!.mml!.text).toBe("t120 c4d4t80e2 t120f4g4a2");
    g.run(breath(0.25, rat(3, 2), rat(2), "숨표", { range: MOBILE_PROFILE.tempo }));
    expect(g.refused).toBe(false);
    expect(g.song.tempo.length).toBeGreaterThan(3);
    g.undo();
    g.undo();
    expect(g.song).toBe(before);
  });

  it("템포 목록 창의 여러 줄 바꾸기·같은 값 지우기는 검사를 지나고 실행 취소 한 번에 돌아간다", () => {
    const g = guarded(song([]));
    g.run(setTrackText("t1", "t120 c4 t120 d4 t90 e4 f4"));
    const before = g.song;
    g.run(removeSameTempos());
    expect(g.refused).toBe(false);
    expect(g.song.tracks[0]!.mml!.text).toBe("t120 c4 d4 t90 e4 f4");
    g.run(changeTemposAt([rat(0), rat(1, 2)], { mode: "scale", value: 50 }));
    expect(g.refused).toBe(false);
    expect(g.song.tempo.map((e) => e.bpm)).toEqual([60, 45]);
    g.undo();
    g.undo();
    expect(g.song).toBe(before);
  });

  it("어긋난 길이 고치기: 쓸 수 있는 길이로만 바꾸므로 검사를 지나고, 뒤 음이 칸에 맞는다", () => {
    const text = "l64c4r21cdefgg8b+4b19.abcd4";
    const base = song([]);
    const s: Song = { ...base, tracks: base.tracks.map((tr) => (tr.id === "t1" ? { ...tr, notes: parseTrackText("t1", { text }).notes, mml: { text } } : tr)) };
    const h = guarded(s);
    h.run(fixOffgrid(findOffgrid(s)));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.mml!.text).toBe("l64c4r32.cdefgg8b+4b16&b64abcd4");
    expect(h.song.tracks[0]!.notes.at(-1)!.start).toEqual(rat(7, 8));
  });

  it("어긋난 길이 고치기 (마비꼬 .mmi 트랙): 잇단음 묶음·템포 사이 쉼표를 고쳐도 검사를 지나고 한 번에 되돌아간다", () => {
    const text = "t120l42cc+d20l10fgfg c4r21t100r16.r21r16c2";
    const base = song([]);
    const s: Song = {
      ...base,
      tempo: [{ at: rat(0), bpm: 120 }, ...parseTrackText("t1", { text }).tempo.slice(1)],
      tracks: base.tracks.map((tr) => (tr.id === "t1" ? { ...tr, notes: parseTrackText("t1", { text }).notes, mml: { text }, mmlDialect: "mabiicco" as const } : tr)),
    };
    const h = guarded(s);
    h.run(fixOffgrid(findOffgrid(s)));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.mml!.text).toBe("t120l42c40c+40d20l10fgfg c4r32.t100r16.r32.r16c2");
    // 템포는 고친 글 자리로 (c4 뒤 r32. 다음: 2분 + 4분 + 32분 점)
    expect(h.song.tempo.map((e) => [e.bpm, e.at])).toEqual([
      [120, rat(0)],
      [100, rat(51, 64)],
    ]);
    h.undo();
    expect(h.song).toBe(s);
  });
});

describe("화음 분산·병합 창의 명령도 같은 검사를 지난다", () => {
  it("구간 맞바꾸기·트랙 비우기는 쓸 수 있는 길이만 만들면 그대로 된다", () => {
    const s = song(
      [note("a", [0, 1], [1, 4]), note("b", [1, 4], [1, 4], 62), note("c", [1, 1], [1, 4], 64), note("d", [5, 4], [1, 4], 65)],
      [note("x", [0, 1], [1, 1], 48)],
    );
    const h = guarded(s);
    const spans = findSpreadSpans(s, "t1", ["t2"]);
    expect(spans.length).toBeGreaterThan(0);
    h.run(spreadSong(MOBILE_PROFILE, "t1", spans));
    expect(h.refused).toBe(false);
    expect(h.song).not.toBe(s);
    const m = song([note("a", [0, 1], [1, 4]), note("b", [1, 2], [1, 4], 62)], [note("x", [1, 4], [1, 4], 48)]);
    const g = guarded(m);
    g.run(mergeTracksSong(MOBILE_PROFILE, { keep: ["t1"], remove: ["t2"], level: 1 }));
    expect(g.refused).toBe(false);
    expect(g.song.tracks).toHaveLength(1);
  });
});

describe("마디 지우기·빼기와 원곡 대조 위치는 실행 취소 한 칸에 함께 돌아간다", () => {
  /** 1~4마디에 한 음씩, t120(한 마디 2초) */
  const four = (): Song => ({
    ...song([note("a", [0, 1], [1, 1]), note("b", [1, 1], [1, 1], 62), note("c", [2, 1], [1, 1], 64), note("d", [3, 1], [1, 1], 65)]),
    tempo: [{ at: rat(0), bpm: 120 }],
  });
  /** 앱(commitDelete)처럼: 지우기 계획만큼 어긋남(ms)을 옮기고 그 옮김을 명령에 붙여 기록에 넣는다. 지운 뒤 어긋남 */
  function deleteWithReference(h: History, command: Command, spans: readonly (readonly [Rat, Rat])[], offsetMs: number): number {
    const ms = shiftMs(referenceShiftForDelete(h.song, spans, offsetMs / 1000).shiftSec);
    h.run(withReferenceShift(command, ms));
    return h.refused ? offsetMs : offsetMs + ms;
  }
  /** 앱의 undo·redo처럼 한 칸 움직이고 어긋남도 옮긴다 */
  const step = (h: History, way: "undo" | "redo", offsetMs: number) => offsetMs + stepHistory(h, way).referenceShiftMs;

  it("실행 취소·다시 실행은 지울 때 옮긴 원곡 파일 이름을 함께 돌려준다 (다른 원곡은 옮기지 않게)", () => {
    const s = four();
    const h = guarded(s);
    const ms = shiftMs(referenceShiftForDelete(h.song, barSpans(s, [[1, 1]]), -6).shiftSec);
    h.run(withReferenceShift(deleteBars([[1, 1]]), ms, "a.mp3"));
    const undo = stepHistory(h, "undo");
    expect(undo.referenceShiftMs).toBe(-2000);
    expect(undo.referenceName).toBe("a.mp3");
    const redo = stepHistory(h, "redo");
    expect(redo.referenceShiftMs).toBe(2000);
    expect(redo.referenceName).toBe("a.mp3");
  });

  it("원곡보다 앞 마디를 지우면 어긋남을 옮기고, 실행 취소 한 번에 곡과 어긋남이 함께 돌아가며, 다시 실행하면 다시 옮긴다", () => {
    const s = four();
    const h = guarded(s);
    // 원곡은 4마디 처음(6초)부터 울린다
    let offset = deleteWithReference(h, deleteBars([[2, 2]]), barSpans(s, [[2, 2]]), -6000);
    expect(offset).toBe(-4000);
    expect(h.song.tracks[0]!.notes.map((n) => n.start)).toEqual([rat(0), rat(1), rat(2)]);
    offset = step(h, "undo", offset);
    expect(h.song).toBe(s);
    expect(offset).toBe(-6000);
    offset = step(h, "redo", offset);
    expect(offset).toBe(-4000);
    expect(h.song.tracks[0]!.notes).toHaveLength(3);
    // 더 되돌릴 칸이 없으면 어긋남도 그대로
    offset = step(h, "undo", offset);
    expect(step(h, "undo", offset)).toBe(-6000);
  });

  it("원곡이 울리는 가운데를 지우면 어긋남은 그대로이고, 실행 취소·다른 편집의 되돌리기도 어긋남을 건드리지 않는다", () => {
    const s = four();
    const h = guarded(s);
    let offset = deleteWithReference(h, deleteBars([[3, 3]]), barSpans(s, [[3, 3]]), 0);
    expect(offset).toBe(0);
    expect(h.song.tracks[0]!.notes).toHaveLength(3);
    h.run(setTempoAt(rat(1), 90));
    offset = step(h, "undo", offset);
    offset = step(h, "undo", offset);
    expect(h.song).toBe(s);
    expect(offset).toBe(0);
  });

  it("마디 빼기(커서 자리 한 마디)도 같은 길: 곡 처음을 빼면 어긋남을 옮기고 실행 취소로 함께 돌아간다", () => {
    const s = four();
    const h = guarded(s);
    let offset = deleteWithReference(h, deleteTime(rat(0), rat(1)), [[rat(0), rat(1)]], 250);
    expect(offset).toBe(2250);
    offset = step(h, "undo", offset);
    expect(h.song).toBe(s);
    expect(offset).toBe(250);
  });

  it("템포가 바뀌는 곡: 지운 마디의 실제 초(구간 안 템포 변화 포함)를 정수 ms로 옮기고 실행 취소로 정확히 돌아온다", () => {
    // 2마디 가운데(3/2)부터 t90: 1~3/2는 1초, 3/2~2는 4/3초 → 2333ms
    const s = { ...four(), tempo: [{ at: rat(0), bpm: 120 }, { at: rat(3, 2), bpm: 90 }] };
    const h = guarded(s);
    let offset = deleteWithReference(h, deleteBars([[2, 2]]), barSpans(s, [[2, 2]]), -10_000);
    expect(offset).toBe(-10_000 + 2333);
    offset = step(h, "undo", offset);
    expect(offset).toBe(-10_000);
  });
});

describe("마디 편집과 배경 영상 위치도 실행 취소 한 칸에 함께 돌아간다", () => {
  /** 1~4마디에 한 음씩, t120(한 마디 2초) */
  const four = (): Song => ({
    ...song([note("a", [0, 1], [1, 1]), note("b", [1, 1], [1, 1], 62), note("c", [2, 1], [1, 1], 64), note("d", [3, 1], [1, 1], 65)]),
    tempo: [{ at: rat(0), bpm: 120 }],
  });

  it("마디 지우기: 원곡과 영상을 함께 옮기고, 실행 취소·다시 실행이 두 위치를 정확히 되돌린다 (영상 이름도 함께)", () => {
    const s = four();
    const h = guarded(s);
    // 원곡은 4마디 처음(6초)부터, 영상은 3마디 처음(4초)부터 (영상 어긋남은 초 소수)
    let refMs = -6000;
    let videoOffset = -4.05;
    const spans = barSpans(s, [[1, 1]]);
    const ms = shiftMs(referenceShiftForDelete(h.song, spans, refMs / 1000).shiftSec);
    const vms = shiftMs(referenceShiftForDelete(h.song, spans, videoOffset).shiftSec);
    expect([ms, vms]).toEqual([2000, 2000]);
    h.run(withReferenceShift(deleteBars([[1, 1]]), ms, "a.mp3", { ms: vms, name: "v.mp4" }));
    refMs += ms;
    videoOffset = shiftVideoOffset(videoOffset, vms);
    expect(videoOffset).toBe(-2.05);
    const undo = stepHistory(h, "undo");
    expect(h.song).toBe(s);
    expect(undo).toMatchObject({ referenceShiftMs: -2000, referenceName: "a.mp3", videoShiftMs: -2000, videoName: "v.mp4" });
    refMs += undo.referenceShiftMs;
    videoOffset = shiftVideoOffset(videoOffset, undo.videoShiftMs);
    expect([refMs, videoOffset]).toEqual([-6000, -4.05]);
    const redo = stepHistory(h, "redo");
    expect(redo).toMatchObject({ referenceShiftMs: 2000, videoShiftMs: 2000, videoName: "v.mp4" });
    expect(shiftVideoOffset(videoOffset, redo.videoShiftMs)).toBe(-2.05);
  });

  it("마디 넣기: 영상만 있으면 영상만 옮기고(원곡 0), 실행 취소로 돌아온다. 옮길 것이 없으면 명령 그대로", () => {
    const s = four();
    const h = guarded(s);
    let videoOffset = -5.123;
    const vms = shiftMs(referenceShiftForInsert(h.song, rat(1), rat(1), videoOffset).shiftSec);
    expect(vms).toBe(-2000);
    h.run(withReferenceShift(insertTime(rat(1), rat(1)), 0, undefined, { ms: vms, name: "v.mp4" }));
    videoOffset = shiftVideoOffset(videoOffset, vms);
    expect(videoOffset).toBe(-7.123);
    const undo = stepHistory(h, "undo");
    expect(undo).toMatchObject({ referenceShiftMs: 0, referenceName: undefined, videoShiftMs: 2000, videoName: "v.mp4" });
    expect(shiftVideoOffset(videoOffset, undo.videoShiftMs)).toBe(-5.123);
    const plain = insertTime(rat(1), rat(1));
    expect(withReferenceShift(plain, 0, "a.mp3", { ms: 0, name: "v.mp4" })).toBe(plain);
  });

  it("영상 어긋남 옮기기는 여러 번 옮기고 되돌려도 처음 값으로 정확히 돌아온다", () => {
    let o = 0.35;
    const moves = [2333, -1777, 2667, 4000, -1];
    for (const m of moves) o = shiftVideoOffset(o, m);
    for (const m of [...moves].reverse()) o = shiftVideoOffset(o, -m);
    expect(o).toBe(0.35);
  });
});

describe("앱의 곡 바꾸기 길 목록 (새 길이 검사를 건너뛰지 않게)", () => {
  const dir = new URL("../src/", import.meta.url);
  const app = readFileSync(new URL("App.svelte", dir), "utf8");

  it("App.svelte는 실행 취소 기록을 newHistory로만 만들고 history.run은 commit 안에서만 부른다", () => {
    expect(app.match(/new History\(/g)).toHaveLength(1);
    expect(app).toContain("return new History(next, guardEdit, settleEdit);");
    expect(app.match(/history\.run\(/g)).toHaveLength(1);
    expect(app).toContain("const next = options?.replace ? history.replaceLast(options.replace, command) : history.run(command, options);");
    // 맨 위 칸을 바꿔 끼우는 길(건반 녹음을 바꿔 고르기)도 commit 하나고, History.replaceLast 안에서 같은 검사를 지난다
    expect(app.match(/history\.replaceLast\(/g)).toHaveLength(1);
    // 큰 작업의 자동 버전 관문(commitBig)도 commit을 지난다
    expect(app).toMatch(/function commitBig\([^]*?const next = commit\(command, options\);/);
  });

  it("검사를 일부러 건너뛰는 길은 MML 글 직접 입력, MML 글 붙여 더하기 둘뿐 (게임 바꾸기는 이름표만 바꿔 검사를 지난다)", () => {
    const skips = app.split("\n").filter((line) => line.includes("unchecked: true"));
    expect(skips.map((line) => line.trim())).toEqual([
      "if (!commitBig(task, setTrackText(trackId, text), { unchecked: true })) return;",
      "const next = commitBig(\"paste\", appendSong(other), { unchecked: true });",
    ]);
    expect(app).toMatch(/const command = setSongProfile\(profileId, t\("ui\.labGameProfile"\)\);\n\s*const switched = commit\(command\);\n\s*if \(!switched\) return;/);
  });

  it("오선보 탭은 피아노 롤과 같은 한 길(editNotes: 잠긴 트랙·고르기 중 검사 → commit)로만 곡을 바꾼다", () => {
    expect(app).toContain("onnotes={editNotes}");
    expect(app).toContain("return !!(history && editable(trackId) && !picking && commit(retimed(setTrackNotes(trackId, notes, label))));");
    const staff = readFileSync(new URL("lib/StaffView.svelte", dir), "utf8");
    // 오선보는 곡 명령을 직접 만들지 않고 onnotes만 부른다
    expect(staff).not.toMatch(/@mmlce\/mml/);
    expect(staff.match(/onnotes\(active\.id/g)?.length).toBeGreaterThan(0);
    // 높이 다시 넣기의 바꿀 음은 앱의 실제 실행 취소(되돌린 명령 이름)로만 되돌아간다
    expect(app).toMatch(/const command = history\.undoCommand;\s+const was = history\.song;\s+const step = stepHistory\(history, "undo"\);\s+sync\(step\.song, true\);\s+staff\?\.historyStepped\("undo", command\?\.label, was, step\.song\);/);
    expect(app).toContain('staff?.historyStepped("redo", command?.label, was, step.song);');
  });

  it("격자 맞추기는 세 보기 모두에서 열리고(설계 \"마디별 템포 받기와 격자 맞추기\" 11장), 다른 일괄 도구와 같은 한 길(commit)로 곡을 바꾼다", () => {
    expect(app).toContain("disabled: !song || pickedNotes().length === 0, run: () => (snapOpen = true)");
    expect(app).toMatch(/function applyNoteSnap\(options: SnapOptions\) \{[\s\S]{0,800}commit\(retimed\(setTracksNotes\(plan\.changes, t\("ui\.snapNotes"\)\)\)\);/);
  });

  it("자리·길이를 바꾸는 도구는 오선보에서도 롤과 같은 길을 지난다 (보기로 막는 곳이 없다)", () => {
    expect(app).not.toContain("noteToolsHere");
    expect(app).toMatch(/function applyNoteSnap\(options: SnapOptions\) \{[\s\S]{0,200}if \(!song\) return;/);
  });

  it("다른 화면 파일은 곡 기록을 직접 바꾸지 않는다", () => {
    const files = readdirSync(new URL("lib/", dir), { recursive: true, encoding: "utf8" }).filter((f) => /\.(svelte|ts)$/.test(f));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const text = readFileSync(new URL(`lib/${f}`, dir), "utf8");
      expect(/new History\(|\.run\(\s*(set|add|remove|insert|delete|apply|distribute|merge|move)/.test(text), f).toBe(false);
    }
  });

  it("타브 그대로 튜닝 바꾸기는 높이만 바꿔 검사를 지나고, 실행 취소 한 번에 음과 튜닝이 함께 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 4], 40), note("b", [1, 4], [1, 20], 45)], [note("c", [0, 1], [1, 4], 64)]);
    const h = guarded(s);
    const from = { strings: TUNINGS.standard.strings, capo: 0, maxFret: 24 };
    const to = { strings: TUNINGS.dropD.strings, capo: 1, maxFret: 24 };
    const r = retuneKeepingTab(s.tracks, from, to);
    h.run(retuneCommand("p1", { tuning: "dropD", capo: 1 }, r.changes, "튜닝"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks.flatMap((t) => t.notes.map((n) => n.pitch))).toEqual([39, 46, 65]);
    expect(h.song.players[0]!.tab).toEqual({ tuning: "dropD", capo: 1 });
    expect(h.undo()).toEqual(s);
  });

  it("타브 그대로 직접 입력 튜닝(반음 내린 부분 내슈빌 바리톤)으로 바꾸면 숫자가 그대로고, 실행 취소 한 번에 음과 튜닝이 함께 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 4], 33), note("b", [1, 4], [1, 4], 62)], [note("c", [0, 1], [1, 4], 57)]);
    const h = guarded(s);
    h.amend({ ...h.song, players: h.song.players.map((p) => ({ ...p, tab: { tuning: "nashvilleBaritone", capo: 0 } })) });
    const before = h.song;
    const strings = shiftStrings(TUNINGS.nashvilleBaritone.strings, -1)!;
    const from = { strings: TUNINGS.nashvilleBaritone.strings, capo: 0, maxFret: 24 };
    const r = retuneKeepingTab(s.tracks, from, { strings, capo: 0, maxFret: 24 });
    h.run(retuneCommand("p1", { tuning: "custom", capo: 0, strings }, r.changes, "튜닝"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks.flatMap((t) => t.notes.map((n) => n.pitch))).toEqual([32, 61, 56]);
    expect(h.song.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: [56, 51, 59, 54, 37, 32] });
    expect(h.undo()).toEqual(before);
  });

  it("타브 그대로 튜닝 바꾸기 뒤 보기 튜닝을 따로 고르면, 실행 취소·다시 실행은 음만 되돌리고 나중에 고른 보기 튜닝을 지킨다", () => {
    const s = song([note("a", [0, 1], [1, 4], 40)], [note("c", [0, 1], [1, 4], 64)]);
    const h = guarded(s);
    const r = retuneKeepingTab(s.tracks, { strings: TUNINGS.standard.strings, capo: 0, maxFret: 24 }, { strings: TUNINGS.dropD.strings, capo: 0, maxFret: 24 });
    h.run(retuneCommand("p1", { tuning: "dropD", capo: 0 }, r.changes, "튜닝"));
    const view = { tuning: "bass4", capo: 3 };
    h.amend({ ...h.song, players: h.song.players.map((p) => ({ ...p, tab: view })) });
    h.undo();
    expect(h.song.tracks.map((t) => t.notes.map((n) => n.pitch))).toEqual(s.tracks.map((t) => t.notes.map((n) => n.pitch)));
    expect(h.song.players[0]!.tab).toEqual(view);
    h.redo();
    expect(h.song.tracks[0]!.notes[0]!.pitch).toBe(38);
    expect(h.song.players[0]!.tab).toEqual(view);
  });

  it("쓸 수 있는 높이(o0c~o9g) 밖의 음을 새로 만드는 편집은 막고, 원래 있던 범위 밖 음은 막지 않는다", () => {
    const octave = MOBILE_PROFILE.octave;
    const s = song([note("a", [0, 1], [1, 4], 127)], [note("b", [0, 1], [1, 4], 12)]);
    const up = setTracksNotes([{ trackId: s.tracks[0]!.id, notes: [{ ...s.tracks[0]!.notes[0]!, pitch: 128 }] }], "높이").apply(s);
    expect(newOutOfRangeTrack(s, up, octave)).toBe(s.tracks[0]!.id);
    const down = setTracksNotes([{ trackId: s.tracks[1]!.id, notes: [{ ...s.tracks[1]!.notes[0]!, pitch: 11 }] }], "높이").apply(s);
    expect(newOutOfRangeTrack(s, down, octave)).toBe(s.tracks[1]!.id);
    // 이미 범위 밖이던 음을 옮기기만 하면 새로 만든 것이 아니다
    const moved = setTracksNotes([{ trackId: s.tracks[1]!.id, notes: [{ ...down.tracks[1]!.notes[0]!, start: rat(1, 4) }] }], "옮기기").apply(down);
    expect(newOutOfRangeTrack(down, moved, octave)).toBeUndefined();
    expect(newOutOfRangeTrack(s, s, octave)).toBeUndefined();
    // 범위 밖 음 수가 같아도 새로 범위 밖이 된 음은 막는다 (MIDI 11·127을 반음 올리면 12·128)
    const odd = song([note("x", [0, 1], [1, 4], 11), note("y", [1, 4], [1, 4], 127)]);
    const raised = setTracksNotes([{ trackId: odd.tracks[0]!.id, notes: odd.tracks[0]!.notes.map((n) => ({ ...n, pitch: n.pitch + 1 })) }], "높이").apply(odd);
    expect(newOutOfRangeTrack(odd, raised, octave)).toBe(odd.tracks[0]!.id);
    // 원래 있던 범위 밖 음을 다른 트랙으로 옮기기는 된다
    const low = odd.tracks[0]!.notes[0]!;
    const across = setTracksNotes(
      [
        { trackId: odd.tracks[0]!.id, notes: [odd.tracks[0]!.notes[1]!] },
        { trackId: odd.tracks[1]!.id, notes: [low] },
      ],
      "옮기기",
    ).apply(odd);
    expect(newOutOfRangeTrack(odd, across, octave)).toBeUndefined();
    // 원래 있던 범위 밖 음이라도 복제해 하나가 둘이 되면 막는다 (옛 파일의 MIDI 11 음이 든 트랙 복제)
    const copied = duplicateTrack(odd.tracks[0]!.id, "복제").apply(odd);
    expect(copied.tracks.length).toBe(odd.tracks.length + 1);
    expect(newOutOfRangeTrack(odd, copied, octave)).toBeDefined();
    // 같은 트랙 안에서 같은 음을 하나 더 만들어도 막는다
    const twice = setTracksNotes([{ trackId: odd.tracks[0]!.id, notes: [...odd.tracks[0]!.notes, { ...low, id: "x2" }] }], "붙여넣기").apply(odd);
    expect(newOutOfRangeTrack(odd, twice, octave)).toBe(odd.tracks[0]!.id);
  });

  it("반음 내림과 카포 1이 상쇄돼 높이가 그대로여도 튜닝은 바뀌고 실행 취소로 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 4], 40)], [note("c", [0, 1], [1, 4], 64)]);
    const h = guarded(s);
    const strings = shiftStrings(TUNINGS.standard.strings, -1)!;
    const r = retuneKeepingTab(s.tracks, { strings: TUNINGS.standard.strings, capo: 0, maxFret: 24 }, { strings, capo: 1, maxFret: 24 });
    expect(r.moved).toBe(0);
    h.run(retuneCommand("p1", { tuning: "custom", capo: 1, strings }, r.changes, "튜닝"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks.flatMap((t) => t.notes.map((n) => n.pitch))).toEqual([40, 64]);
    expect(h.song.players[0]!.tab).toEqual({ tuning: "custom", capo: 1, strings });
    expect(h.undo()).toEqual(s);
  });

  it("옮기면 o0c(12) 아래로 가는 음은 그대로 둔다", () => {
    const s = song([note("a", [0, 1], [1, 4], 13)]);
    const r = retuneKeepingTab(s.tracks, { strings: [13], capo: 0, maxFret: 24 }, { strings: [12], capo: 0, maxFret: 24 });
    expect(r.moved).toBe(1);
    const t = retuneKeepingTab(s.tracks, { strings: [13], capo: 0, maxFret: 24 }, { strings: [11], capo: 0, maxFret: 24 });
    expect(t.moved).toBe(0);
    expect(t.kept).toBe(1);
  });

  it("보기 튜닝을 원래와 같은 값으로 따로 골라도 나중 선택이다: 실행 취소·다시 실행이 덮지 않는다 (직접 입력 [64] → [63])", () => {
    const s = song([note("a", [0, 1], [1, 4], 64)]);
    const setView = (h: History, tab: { tuning: string; capo: number; strings?: number[] }) =>
      h.amend({ ...h.song, players: h.song.players.map((p) => ({ ...p, tab })) });
    const retune = (h: History, from: number[], to: number[]) => {
      const r = retuneKeepingTab(h.song.tracks, { strings: from, capo: 0, maxFret: 24 }, { strings: to, capo: 0, maxFret: 24 });
      h.run(retuneCommand("p1", { tuning: "custom", capo: 0, strings: to }, r.changes, "튜닝"));
    };
    // 바꾼 뒤 보기만 처음 값 [64]로 → 실행 취소 → 다시 실행: [64]를 지킨다
    const h = guarded(s);
    setView(h, { tuning: "custom", capo: 0, strings: [64] });
    retune(h, [64], [63]);
    setView(h, { tuning: "custom", capo: 0, strings: [64] });
    h.undo();
    expect(h.song.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: [64] });
    h.redo();
    expect(h.song.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: [64] });
    // 바꾼 뒤 보기를 [62] → [63]으로 다시 고름 → 실행 취소: 나중 선택 [63]을 지킨다
    const g = guarded(s);
    setView(g, { tuning: "custom", capo: 0, strings: [64] });
    retune(g, [64], [63]);
    setView(g, { tuning: "custom", capo: 0, strings: [62] });
    setView(g, { tuning: "custom", capo: 0, strings: [63] });
    g.undo();
    expect(g.song.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: [63] });
    // 따로 고르지 않았으면 실행 취소·다시 실행이 음과 튜닝을 함께 되돌린다
    const k = guarded(s);
    setView(k, { tuning: "custom", capo: 0, strings: [64] });
    retune(k, [64], [63]);
    k.undo();
    expect(k.song.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: [64] });
    k.redo();
    expect(k.song.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: [63] });
    k.undo();
    expect(k.song.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: [64] });
  });

  it("타브 그대로 튜닝 바꾸기를 두 번 한 뒤 실행 취소 두 번이면 음과 튜닝이 함께 처음으로, 다시 실행 두 번이면 끝으로 간다", () => {
    const s = song([note("a", [0, 1], [1, 4], 64)]);
    const h = guarded(s);
    const tab = (strings: number[]) => ({ tuning: "custom", capo: 0, strings });
    h.amend({ ...h.song, players: h.song.players.map((p) => ({ ...p, tab: tab([64]) })) });
    const start = h.song;
    for (const [from, to] of [[[64], [63]], [[63], [62]]] as const) {
      const r = retuneKeepingTab(h.song.tracks, { strings: [...from], capo: 0, maxFret: 24 }, { strings: [...to], capo: 0, maxFret: 24 });
      h.run(retuneCommand("p1", tab([...to]), r.changes, "튜닝"));
    }
    expect(h.song.players[0]!.tab).toEqual(tab([62]));
    expect(h.song.tracks[0]!.notes[0]!.pitch).toBe(62);
    h.undo();
    expect(h.song.players[0]!.tab).toEqual(tab([63]));
    expect(h.song.tracks[0]!.notes[0]!.pitch).toBe(63);
    h.undo();
    expect(h.song).toEqual(start);
    h.redo();
    h.redo();
    expect(h.song.players[0]!.tab).toEqual(tab([62]));
    expect(h.song.tracks[0]!.notes[0]!.pitch).toBe(62);
  });

  it("타브 그대로 바꾼 악보를 지우고 같은 id로 새 악보를 만든 뒤 실행 취소를 이어 하면 음과 튜닝이 함께 처음으로 간다", () => {
    const tab = (strings: number[]) => ({ tuning: "custom", capo: 0, strings });
    const h = guarded(song([]));
    h.run(addPlayer("piano", "기타", "트랙 3"));
    const p2 = h.song.players[1]!.id;
    const t3 = h.song.tracks.find((t) => t.playerId === p2)!.id;
    h.run(setTracksNotes([{ trackId: t3, notes: [note("g", [0, 1], [1, 4], 64)] }], "음"));
    h.amend({ ...h.song, players: h.song.players.map((p) => (p.id === p2 ? { ...p, tab: tab([64]) } : p)) });
    const r = retuneKeepingTab(h.song.tracks.filter((t) => t.playerId === p2), { strings: [64], capo: 0, maxFret: 24 }, { strings: [63], capo: 0, maxFret: 24 });
    h.run(retuneCommand(p2, tab([63]), r.changes, "튜닝"));
    h.run(removeTrack(t3));
    h.run(addPlayer("piano", "새 악보", "트랙 3"));
    expect(h.song.players[1]!.id).toBe(p2);
    h.undo();
    h.undo();
    h.undo();
    const back = h.song.players.find((p) => p.id === p2)!;
    expect(back.tab).toEqual(tab([64]));
    expect(h.song.tracks.find((t) => t.id === t3)!.notes[0]!.pitch).toBe(64);
    // 다시 실행도 음과 튜닝이 함께 간다
    h.redo();
    expect(h.song.players.find((p) => p.id === p2)!.tab).toEqual(tab([63]));
    expect(h.song.tracks.find((t) => t.id === t3)!.notes[0]!.pitch).toBe(63);
  });

  it("실험실 고스트 노트·하모닉스·풀기는 v·높이만 바꿔 검사를 지나고, 실행 취소 한 번에 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 4]), note("b", [1, 4], [1, 4], 64), note("c", [1, 2], [1, 4], 67)]);
    const h = guarded(s);
    const picked = [s.tracks[0]!.notes[1]!];
    for (const r of [planGhost(s, picked, { steps: 3 }, MOBILE_PROFILE), planHarmonic(s, picked, { type: "artificial", quieter: 1 }, MOBILE_PROFILE)]) {
      h.run(setTracksNotes(r.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), "실험실"));
      expect(h.refused).toBe(false);
      h.undo();
      expect(h.song).toBe(s);
    }
    const ghost = planGhost(s, picked, { steps: 3 }, MOBILE_PROFILE);
    h.run(setTracksNotes(ghost.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), "고스트"));
    const clear = planLabClear(h.song, [h.song.tracks[0]!.notes[1]!]);
    h.run(setTracksNotes(clear.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), "풀기"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.notes[1]).toEqual(s.tracks[0]!.notes[1]);
  });

  it("실험실 울림 찍기·넣기는 쓸 수 있는 조각만 만들어 검사를 지나고, 실행 취소 한 번에 돌아간다", () => {
    const s = song([note("a", [0, 1], [1, 1]), note("b", [1, 1], [1, 8], 64), note("c", [3, 2], [1, 8], 67)]);
    const h = guarded(s);
    let k = 0;
    const ctx = { canWrite: (d: ReturnType<typeof rat>) => canWriteExactly(d, limit), newId: () => `rv${++k}` };
    const tail = { levels: [6, 3, 2, 1], piece: rat(1, 8), keep: rat(1, 4) };
    const stamp = planReverbStamp(s, "t1", "a", rat(1, 2), tail, MOBILE_PROFILE, ctx);
    const batch = planReverbBatch(s, s.tracks[0]!.notes, { ...tail, minLength: rat(1, 2), beforeRest: false, fillLevel: 4, fillMaxNote: rat(1, 8) }, MOBILE_PROFILE, ctx);
    for (const r of [stamp, batch]) {
      expect(r.changes.length).toBe(1);
      h.run(setTracksNotes(r.changes.map((c) => ({ trackId: c.trackId, notes: c.notes })), "울림"));
      expect(h.refused).toBe(false);
      h.undo();
      expect(h.song).toBe(s);
    }
  });

  it("화음 감쇠는 v만 바꿔 검사를 지나고, 두 트랙이 실행 취소 한 번에 함께 돌아간다 (& 사슬은 첫 음 v로)", () => {
    const tied = { ...note("a", [0, 1], [1, 4]), tie: "next" as const };
    const s = song([tied, note("a2", [1, 4], [1, 4]), note("c", [1, 1], [1, 4])], [note("b", [1, 48], [1, 2], 64)]);
    const h = guarded(s);
    const r = attenuateChordVolumes(s.tracks, new Map(s.tracks.map((tr) => [tr.id, undefined])), attenuationOptions(CHORD_ATT_DEFAULTS), MOBILE_PROFILE);
    expect(r.changed).toBe(2);
    h.run(setTracksNotes([...r.tracks].map(([trackId, notes]) => ({ trackId, notes })), "화음 감쇠"));
    expect(h.refused).toBe(false);
    expect(h.song.tracks[0]!.notes.map((n) => n.vol)).toEqual([7, 7, 8]);
    expect(h.song.tracks[1]!.notes.map((n) => n.vol)).toEqual([7]);
    h.undo();
    expect(h.song).toBe(s);
  });
});
