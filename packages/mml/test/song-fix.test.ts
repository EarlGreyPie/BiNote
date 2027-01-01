import { describe, expect, it } from "vitest";
import { add, maxChordsOf, chainSampleEnd, cmp, emptySong, eq, History, MOBILE_PROFILE, PC_PROFILE, rat, tempoClock, type Player, type Rat, type Song, type Track } from "@mmlce/core";
import { widestLimit, canWriteExactly, gameCharCounts, parseTrackText, planSongFix, promiseGuard, scoreEnd, songFixCommand, soundingNoteCount, type SongFixItem, type SongFixOptions } from "../src/index.js";

/** 곡 교정 (설계_곡_다듬기_창.md 6장 "테스트로 둘 약속"). 손으로 쓴 짧은 MML만 쓰고 감쇠는 프로필 값 */

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const guitar: Player = { id: "p1", name: "기타", instrument: { canonical: "folk-guitar" } };
const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);

function track(id: string, text: string, playerId = "p1"): Track {
  return { id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} };
}
function song(tracks: Track[], players: Player[] = [piano]): Song {
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks };
}
const on = (...items: SongFixItem[]) => new Set(items);
const plan = (s: Song, items: SongFixItem[], options: SongFixOptions = {}) => planSongFix(s, MOBILE_PROFILE, on(...items), options);
const passOf = (p: ReturnType<typeof plan>, item: SongFixItem) => p.passes.find((x) => x.item === item)!;

/** 울리는 음: 같은 높이 붙임은 하나로, (시작, 높이, v) */
function onsets(s: Song): string[] {
  return s.tracks.flatMap((t) => {
    const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    return sorted
      .filter((n, k) => {
        const prev = sorted[k - 1];
        return !(prev && prev.tie === "next" && prev.pitch === n.pitch && eq(end(prev), n.start));
      })
      .map((n) => `${t.id}:${n.start.n}/${n.start.d}:${n.pitch}:${n.vol}`);
  });
}

/** 공통 약속: 울리는 음이 같고, 템포·박자·마커가 같고, 악보 길이가 같다 */
function keepsSound(before: Song, after: Song) {
  expect(onsets(after)).toEqual(onsets(before));
  expect(soundingNoteCount(after)).toBe(soundingNoteCount(before));
  expect(after.tempo).toEqual(before.tempo);
  expect(after.timeSig).toEqual(before.timeSig);
  expect(after.markers).toEqual(before.markers);
  expect(scoreEnd(after.tracks, undefined, MOBILE_PROFILE.length)).toEqual(scoreEnd(before.tracks, undefined, MOBILE_PROFILE.length));
}

describe("샘플이 끝난 뒤의 꼬리 줄이기", () => {
  // t120 피아노 o4c: 샘플 약 3.3초 (= 온음표 1.65개)
  const long = "t120o4c1&c1&c1&c1&c1c4";

  it("들리는 끝 이상의 쓸 수 있는 가장 이른 자리로 줄이고 음은 빼지 않는다", () => {
    const s = song([track("t1", long)]);
    const p = plan(s, ["sampleTail"]);
    const pass = passOf(p, "sampleTail");
    expect(pass.hits.map((h) => h.noteId)).toEqual(["t1.1"]);
    keepsSound(s, p.after);
    const notes = [...p.after.tracks[0]!.notes].sort((a, b) => cmp(a.start, b.start));
    // c1&c2. 로 줄고 뒤 c4는 제자리
    const chainEnd = end(notes[1]!);
    expect(chainEnd).toEqual(rat(7, 4));
    expect(notes[1]!.tie).toBe("none");
    expect(notes[2]!.start).toEqual(rat(5));
    // 새 끝은 들리는 끝 이상, 원래 끝 이하, 쓸 수 있는 길이
    const secondsAt = tempoClock(s.tempo);
    const heard = chainSampleEnd(MOBILE_PROFILE, "piano", [{ at: 0, pitch: notes[0]!.pitch }]);
    expect(secondsAt(chainEnd)).toBeGreaterThanOrEqual(heard);
    expect(cmp(chainEnd, rat(5))).toBeLessThanOrEqual(0);
    expect(canWriteExactly(notes[1]!.dur, MOBILE_PROFILE.length)).toBe(true);
    // 글자가 줄었다 (긴 붙임 사슬)
    expect(p.sounding).toEqual({ before: 2, after: 2 });
    expect(pass.chars.after).toBeLessThanOrEqual(pass.chars.before);
  });

  it("두 번 걸면 두 번째는 0곳", () => {
    const s = song([track("t1", long)]);
    const once = plan(s, ["sampleTail"]).after;
    expect(passOf(plan(once, ["sampleTail"]), "sampleTail").hits).toEqual([]);
  });

  it("글자가 늘어나는 자리는 그대로 둔다 (기본)", () => {
    // c1&c1 + 뒤 음: 줄이면 c1&c2.r4 꼴로 글자가 늘어난다
    const s = song([track("t1", "t120o4c1&c1c4")]);
    const kept = plan(s, ["sampleTail"]);
    expect(passOf(kept, "sampleTail").hits).toEqual([]);
    expect(passOf(kept, "sampleTail").skipped.grow).toBe(1);
    expect(kept.after).toBe(s);
    // 끄면 줄인다
    const grown = plan(s, ["sampleTail"], { keepGrow: false });
    expect(passOf(grown, "sampleTail").hits.length).toBe(1);
    keepsSound(s, grown.after);
  });

  it("트랙 맨 끝 음, 다른 높이로 이은 사슬, 만든 기록의 음은 건너뛴다", () => {
    const last = plan(song([track("t1", "t120o4c1&c1&c1")]), ["sampleTail"]);
    expect(passOf(last, "sampleTail").skipped.trackEnd).toBe(1);
    const slide = plan(song([track("t1", "t120o4c1&c+1&c+1c4")]), ["sampleTail"]);
    expect(passOf(slide, "sampleTail").skipped.slide).toBe(1);
    const base = track("t1", long);
    const made: Track = { ...base, notes: base.notes.map((n, k) => (k === 0 ? { ...n, made: "m1" } : n)) };
    const p = plan(song([made]), ["sampleTail"]);
    expect(passOf(p, "sampleTail").skipped.made).toBe(1);
    expect(p.after.tracks[0]!.notes).toBe(made.notes);
  });

  it("잠근 트랙과 범위 밖 트랙·마디는 음 목록이 그대로다", () => {
    const s = song([track("t1", long), track("t2", long)]);
    const locked = plan(s, ["sampleTail"], { scope: { locked: new Set(["t1"]) } });
    expect(locked.after.tracks[0]!.notes).toBe(s.tracks[0]!.notes);
    expect(locked.after.tracks[1]!.notes).not.toBe(s.tracks[1]!.notes);
    expect(passOf(locked, "sampleTail").skipped.locked).toBe(1);
    const picked = plan(s, ["sampleTail"], { scope: { trackIds: new Set(["t2"]) } });
    expect(picked.after.tracks[0]!.notes).toBe(s.tracks[0]!.notes);
    // 사슬 첫 음(0)이 구간 밖이면 대상 아님
    const bars = plan(s, ["sampleTail"], { scope: { spans: [[rat(1), rat(2)]] } });
    expect(bars.after).toBe(s);
  });
});

describe("거의 안 들리는 꼬리 줄이기 (뚝 끊김 막기)", () => {
  // 기타 o5f(77)부터: 30dB는 약 1.65초. 다른 트랙이 함께 울리면 줄인다
  const busy = "t120o3c4c4c4c4c4c4c4c4c4c4c4c4";

  it("잰 감쇠 점이 있는 구간에서만, 다른 소리가 함께 울릴 때만 줄인다", () => {
    const s = song([track("t1", "t120o5f1&f1c4"), track("t2", busy)], [guitar]);
    const p = plan(s, ["fadedTail"]);
    const pass = passOf(p, "fadedTail");
    expect(pass.hits.length).toBe(1);
    keepsSound(s, p.after);
    // 혼자 울리면 남긴다
    const solo = plan(song([track("t1", "t120o5f1&f1c4")], [guitar]), ["fadedTail"]);
    expect(passOf(solo, "fadedTail").skipped.solo).toBe(1);
    expect(solo.after).toBe(solo.before);
    // 남기기를 끄면 줄인다
    expect(passOf(plan(song([track("t1", "t120o5f1&f1c4")], [guitar]), ["fadedTail"], { keepSolo: false }), "fadedTail").hits.length).toBe(1);
  });

  it("40dB를 재지 않은 구간(피아노 o5e 아래)은 기울기로 짐작하지 않고 건너뛴다", () => {
    // 피아노 o4c 구간은 db40이 없다: 30dB 시각을 이어 그어 짐작하던 곡 검사와 달리 교정은 대상이 아니다
    const s = song([track("t1", "t120o4c1c4"), track("t2", busy)]);
    expect(passOf(plan(s, ["fadedTail"], { keepSolo: false, keepGrow: false }), "fadedTail").hits).toEqual([]);
    // 피아노 o5f(77) 구간은 40dB까지 쟀다
    const hi = song([track("t1", "t120o5f1&f1c4"), track("t2", busy)]);
    expect(passOf(plan(hi, ["fadedTail"], { keepGrow: false }), "fadedTail").hits.length).toBe(1);
  });

  it("샘플 끝 뒤 꼬리를 먼저 건 곡에서는 그 사슬을 다시 세지 않는다", () => {
    const s = song([track("t1", "t120o5f1&f1&f1&f1c4"), track("t2", busy + busy)], [guitar]);
    const p = plan(s, ["sampleTail", "fadedTail"], { keepGrow: false });
    const twice = plan(p.after, ["sampleTail", "fadedTail"], { keepGrow: false });
    expect(passOf(twice, "sampleTail").hits).toEqual([]);
    expect(passOf(twice, "fadedTail").hits).toEqual([]);
    keepsSound(s, p.after);
  });
});

describe("음색 경계를 넘는 & 끊기", () => {
  it("범위 안 &만 끊고, 만든 기록의 음은 건너뛴다", () => {
    // 피아노 음색 경계 o4d+ | o4e: 곡 검사와 같은 함수로 찾는다
    const s = song([track("t1", "t120o4d+2&e2c4"), track("t2", "t120o4d+2&e2c4")]);
    const all = plan(s, ["timbreTie"]);
    expect(passOf(all, "timbreTie").hits.length).toBe(2);
    keepsSound(s, all.after);
    expect(all.after.tracks.every((t) => t.notes.every((n) => n.tie === "none"))).toBe(true);
    const one = plan(s, ["timbreTie"], { scope: { trackIds: new Set(["t2"]) } });
    expect(one.after.tracks[0]!.notes).toBe(s.tracks[0]!.notes);
    const base = s.tracks[0]!;
    const made: Track = { ...base, notes: base.notes.map((x) => ({ ...x, made: "m" })) };
    expect(passOf(plan(song([made]), ["timbreTie"]), "timbreTie").skipped.made).toBe(1);
  });
});

describe("창 전체", () => {
  it("모든 항목을 끄면 곡이 그대로다", () => {
    const s = song([track("t1", "t120o4c1&c1&c1&c1&c1c4")]);
    const p = plan(s, []);
    expect(p.after).toBe(s);
    // 끈 항목도 곳 수는 센다
    expect(passOf(p, "sampleTail").hits.length).toBe(1);
  });

  it("적용은 실행 취소 한 칸이고, 되돌리면 앞 곡과 같다. 약속 검사를 지난다", () => {
    const s = song([track("t1", "t120o4c1&c1&c1c4"), track("t2", "t120o4c1&c1&c1c4")]);
    const p = plan(s, ["sampleTail", "timbreTie"]);
    const history = new History(s, promiseGuard);
    history.run(songFixCommand(p, (x) => plan(x, ["sampleTail", "timbreTie"])));
    expect(history.refused).toBe(false);
    expect(history.song).toBe(p.after);
    history.undo();
    expect(history.song).toEqual(s);
  });

  it("창의 글자 수는 내보내기 글자 수(gameCharCounts)와 같다", () => {
    const s = song([track("t1", "t120o4c1&c1&c1c4")]);
    const p = plan(s, ["sampleTail"]);
    expect(p.chars.after).toEqual(gameCharCounts(p.after, (id) => maxChordsOf(MOBILE_PROFILE, p.after.players.find((x) => x.id === id)?.instrument.canonical), MOBILE_PROFILE.maxChordsPerPlayer, widestLimit(MOBILE_PROFILE)));
  });

  it("같은 음 겹침·접히는 음은 알리기만 한다", () => {
    const s = song([track("t1", "t120o4c1"), track("t2", "t120o4c1"), track("t3", "o0c4")]);
    const p = plan(s, []);
    // 겹침은 동시에 나는 수를 재지 않은 게임에서만 알린다 (모바일은 연주 누락음이 대신한다)
    expect(p.notices.overlaps).toEqual([]);
    expect(planSongFix(s, PC_PROFILE, on()).notices.overlaps.length).toBeGreaterThan(0);
    expect(p.notices.folds.map((h) => h.trackId)).toEqual(["t3"]);
    expect(p.after).toBe(s);
  });
});

describe("어긋난 길이 바로잡기", () => {
  it("권장 고침만 걸고 곡 위치가 옮겨지므로 retimed로 넣는다", () => {
    const text = "l64c4r21cdefgg8";
    const s = song([{ ...track("t1", text), mml: { text } }]);
    const p = plan(s, ["offgrid"]);
    expect(passOf(p, "offgrid").hits.length).toBe(1);
    expect(p.retime).toBe(true);
    expect(soundingNoteCount(p.after)).toBe(soundingNoteCount(s));
    expect(songFixCommand(p, (x) => plan(x, ["offgrid"])).retime).toBe(true);
    // 끄면 곳 수만 센다
    const off = plan(s, []);
    expect(passOf(off, "offgrid").hits.length).toBe(1);
    expect(off.retime).toBe(false);
  });
});

describe("게임 밖 길이: 끝만 맞추기", () => {
  it("음 끝만 맞추면 되는 자리만 고치고, 시작이 움직이는 자리는 남긴다", () => {
    // 2박 자리의 d는 c의 끝만 맞추면 되고, 뒤의 f128은 뒤 음 시작이 움직여야 한다
    const s = song([track("t1", "c128r8r16r32r64.d4e4f128g4")]);
    const p = plan(s, ["looseEnd"]);
    expect(passOf(p, "looseEnd").hits.map((h) => h.noteId)).toEqual(["t1.1"]);
    expect(onsets(p.after)).toEqual(onsets(s));
    expect(planSongFix(p.after, MOBILE_PROFILE, on("looseEnd")).after).toBe(p.after);
    // 끄면 세기만 한다. 잠근 트랙은 건너뛴다
    expect(plan(s, []).after).toBe(s);
    expect(passOf(plan(s, ["looseEnd"], { scope: { locked: new Set(["t1"]) } }), "looseEnd")).toMatchObject({ hits: [], skipped: { locked: 1 } });
    // 실행 취소 한 칸
    const h = new History(s);
    h.run(songFixCommand(p, (x) => planSongFix(x, MOBILE_PROFILE, on("looseEnd"))));
    expect(onsets(h.song)).toEqual(onsets(s));
    expect(h.undo()).toBe(s);
  });
});
