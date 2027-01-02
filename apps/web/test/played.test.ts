import { describe, expect, it } from "vitest";
import { add, clearPlayed, replaceSong, defaultLengthLimit, glueNotes, History, pasteClip, playedCount, playedEnd, playedOf, playedStart, MOBILE_PROFILE, rat, scaleNotes, splitNote, type Command, type Note, type Song } from "@mmlce/core";
import { readProject, writeProject } from "@mmlce/fileio";
import { analyzeMidi, instrumentRef, midiToSong, readSmf, writeSmf, type SmfEvent } from "@mmlce/midi";
import { addTrack, convertTempo, unwritableNotes, deleteTime, duplicateTrack, insertTime, newSong, setTracksNotes, setTrackText } from "@mmlce/mml";
import { planSnap } from "../src/lib/snapGrid";
import { plainCopy } from "../src/lib/workerJob";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * 연주 시각 (Note.played, 설계 "마디별 템포 받기와 격자 맞추기" 6장·7장). 약속: 명령 뒤 played가 있는 음은 명령 전에도 같은 id로
 * played가 있었거나 붙여넣기로 생긴 음이다. 기록(History) 한 곳이 지키므로 어떤 명령이든 이 약속을 깨지 못한다
 */
const limit = defaultLengthLimit();
const note = (id: string, start: [number, number], dur: [number, number], pitch = 60, played?: [[number, number], [number, number]]): Note => ({
  id,
  start: rat(...start),
  dur: rat(...dur),
  pitch,
  vol: 8,
  tie: "none",
  ...(played ? { played: { dStart: rat(...played[0]), dEnd: rat(...played[1]), of: id } } : {}),
});
function song(t1: Note[], t2: Note[] = []): Song {
  const s = addTrack("p1", "트랙 2").apply(newSong({ playerName: "피아노", trackName: "트랙 1" }));
  // 원문(mml) 없이 음만 (출력기가 음에서 글을 쓴다)
  return { ...s, tracks: s.tracks.map(({ mml: _mml, ...tr }) => ({ ...tr, notes: tr.id === "t1" ? t1 : t2 })) };
}
const notesOf = (s: Song) => s.tracks.flatMap((t) => t.notes);
/** 유효한 연주 시각의 어긋난 양만 (주인 표시는 뺀다) */
const pl = (n: Note) => {
  const p = playedOf(n);
  return p ? { dStart: p.dStart, dEnd: p.dEnd } : undefined;
};
const byId = (s: Song, id: string) => notesOf(s).find((n) => n.id === id)!;
/** 약속: after에서 played가 있는 음 id는 before에서도 played가 있었다 (붙여넣기 id는 allowed) */
function keepsPromise(before: Song, after: Song, allowed: ReadonlySet<string> = new Set()) {
  const had = new Set(notesOf(before).filter((n) => playedOf(n)).map((n) => n.id));
  for (const n of notesOf(after)) if (playedOf(n)) expect(had.has(n.id) || allowed.has(n.id), n.id).toBe(true);
}

// 음 셋: a는 조금 늦게(1/96 뒤) 친 음, b는 조금 일찍, c는 연주 시각 없음
const base = () => song([note("a", [0, 1], [1, 4], 60, [[1, 96], [-1, 96]]), note("b", [1, 4], [1, 4], 62, [[-1, 64], [0, 1]]), note("c", [1, 2], [1, 4], 64)]);

describe("기록 한 곳이 연주 시각 약속을 지킨다", () => {
  it("새 id 음에 연주 시각을 붙여 넣는 명령은 그 played를 뺀다. 같은 id면 둔다. 다시 실행도 같다", () => {
    const s = base();
    const h = new History(s);
    // 지금 음 a를 펼쳐 복사해 새 id로 만드는 도구 (트릴·아르페지오 같은): a의 played 객체를 그대로 물려받는다
    const a = s.tracks[0]!.notes[0]!;
    const sneaky: Command = setTracksNotes([{ trackId: "t1", notes: [...s.tracks[0]!.notes, { ...a, id: "z", start: rat(3, 4), pitch: 65 }] }]);
    h.run(sneaky);
    expect(pl(byId(h.song, "z"))).toBeUndefined();
    expect(pl(byId(h.song, "a"))).toEqual({ dStart: rat(1, 96), dEnd: rat(-1, 96) });
    h.undo();
    h.redo();
    expect(pl(byId(h.song, "z"))).toBeUndefined();
    keepsPromise(s, h.song);
  });

  it("자르기: 앞 음은 연주 시작을 지키고 끝은 자른 자리, 뒤 음(새 id)은 받지 않는다. 붙이기는 앞 음 연주 시작과 뒤 음 연주 끝", () => {
    const s = base();
    const [notes, head, tail] = splitNote(s.tracks[0]!.notes, "a", rat(1, 8), "a2", true)!;
    expect(playedStart(head)).toEqual(rat(1, 96));
    expect(playedEnd(head)).toEqual(rat(1, 8));
    expect(pl(tail)).toBeUndefined();
    const h = new History(s);
    h.run(setTracksNotes([{ trackId: "t1", notes }]));
    keepsPromise(s, h.song);
    const glued = glueNotes(notes, new Set(["a", "a2"]))![1][0]!;
    expect(playedStart(glued)).toEqual(rat(1, 96));
    expect(playedEnd(glued)).toEqual(rat(1, 4));
  });

  it("붙여넣기로 생긴 음은 복사해 온 음의 연주 시각을 가져간다", () => {
    const s = base();
    let k = 0;
    const pasted = pasteClip({ notes: s.tracks[0]!.notes.slice(0, 2).map((n) => ({ ...n })) } as never, rat(1), () => `p${++k}`);
    const h = new History(s);
    h.run(setTracksNotes([{ trackId: "t2", notes: pasted }]));
    expect(pl(byId(h.song, "p1"))).toEqual({ dStart: rat(1, 96), dEnd: rat(-1, 96) });
    expect(pl(byId(h.song, "p2"))).toEqual({ dStart: rat(-1, 64), dEnd: rat(0) });
  });

  it("마디 넣기·빼기는 어긋난 양이라 음을 따라간다", () => {
    const s = base();
    const h = new History(s);
    h.run(insertTime(rat(0), rat(1)));
    expect(byId(h.song, "a").start).toEqual(rat(1));
    expect(playedStart(byId(h.song, "a"))).toEqual(add(rat(1), rat(1, 96)));
    h.run(deleteTime(rat(0), rat(1)));
    expect(pl(byId(h.song, "b"))).toEqual({ dStart: rat(-1, 64), dEnd: rat(0) });
    keepsPromise(s, h.song);
  });

  it("음 길이 ×2·½과 실제 시간 지키기 템포 변환은 연주 시각도 같은 배율", () => {
    const s = base();
    const doubled = scaleNotes(s.tracks[0]!.notes, rat(2));
    expect(pl(doubled[0]!)).toEqual({ dStart: rat(1, 48), dEnd: rat(-1, 48) });
    const h = new History(s);
    h.run(convertTempo(rat(2)));
    expect(pl(byId(h.song, "a"))).toEqual({ dStart: rat(1, 48), dEnd: rat(-1, 48) });
    expect(pl(byId(h.song, "c"))).toBeUndefined();
  });

  it("MML 글을 고쳐 다시 읽어도 자리·길이가 그대로인 음은 연주 시각을 지킨다", () => {
    const s = base();
    const h = new History(s);
    h.run(setTrackText("t1", "l4 c d e f"));
    const t1 = h.song.tracks[0]!.notes;
    expect(pl(t1.find((n) => n.pitch === 60)!)).toEqual({ dStart: rat(1, 96), dEnd: rat(-1, 96) });
    expect(pl(t1.find((n) => n.pitch === 65)!)).toBeUndefined();
  });

  it("버전 되돌리기는 저장된 연주 시각을 살린다 (지운 뒤에도, 음을 지운 뒤에도). 실행 취소·다시 실행도 같다", () => {
    const saved = base();
    const h = new History(saved);
    h.run(replaceSong("연주 시각 지우기", clearPlayed(h.song)));
    h.run(setTracksNotes([{ trackId: "t1", notes: [] }]));
    expect(playedCount(h.song)).toBe(0);
    // 저장해 둔 판은 파일에서 다시 읽은 것처럼 새 객체
    const snapshot: Song = JSON.parse(JSON.stringify(saved));
    h.run(replaceSong("판 되돌리기", snapshot));
    expect(playedCount(h.song)).toBe(2);
    h.undo();
    expect(playedCount(h.song)).toBe(0);
    h.redo();
    expect(playedCount(h.song)).toBe(2);
  });

  it("트랙 복제로 생긴 음은 연주 시각을 가져간다", () => {
    const s = base();
    const h = new History(s);
    h.run(duplicateTrack("t1", "복제"));
    expect(playedCount(h.song)).toBe(4);
  });

  it("지우기: 고른 음만 / 곡 전체, 없으면 같은 곡", () => {
    const s = base();
    expect(playedCount(clearPlayed(s, new Set(["a"])))).toBe(1);
    expect(playedCount(clearPlayed(s))).toBe(0);
    const none = clearPlayed(s);
    expect(clearPlayed(none)).toBe(none);
  });
});

describe(".mme에 남기고 다시 읽는다", () => {
  it("왕복: 음수 어긋남까지 그대로, 연주 시각이 없는 음은 칸이 없다", () => {
    const s = base();
    const text = writeProject(s);
    expect(text).toContain("dStart");
    // 주인 표시는 파일에 적지 않는다 (읽을 때 음 id로 채운다)
    expect(text).not.toMatch(/"of"/);
    const back = readProject(text).song;
    expect(pl(byId(back, "a"))).toEqual({ dStart: rat(1, 96), dEnd: rat(-1, 96) });
    expect(pl(byId(back, "b"))).toEqual({ dStart: rat(-1, 64), dEnd: rat(0) });
    expect(pl(byId(back, "c"))).toBeUndefined();
  });

  it("뜻이 없는 값(둘 다 0, 연주 길이 0 이하, 모양이 틀림)은 버리고 연다", () => {
    const s = base();
    const doc = JSON.parse(writeProject(s));
    const notes = doc.song?.tracks?.[0]?.notes ?? doc.tracks?.[0]?.notes;
    notes[0].played = { dStart: { n: 0, d: 1 }, dEnd: { n: 0, d: 1 } };
    notes[1].played = { dStart: { n: 1, d: 2 }, dEnd: { n: 0, d: 1 } };
    notes[2].played = "늦게";
    const back = readProject(JSON.stringify(doc)).song;
    expect(playedCount(back)).toBe(0);
  });
});

describe("격자 맞추기 창: 기준·박마다·되돌리기", () => {
  const ids = new Set(["a", "b", "c"]);
  const opts = { grid: rat(1, 16), what: "move" as const, strength: 100 as const };

  it("맞춰 옮겨도 연주 시각(절대 자리)은 그대로다", () => {
    const s = song([note("a", [1, 32], [1, 4], 60, [[1, 96], [0, 1]])]);
    const plan = planSnap(s, new Set(["a"]), opts);
    const moved = plan.changes[0]!.notes[0]!;
    expect(moved.start).toEqual(rat(0));
    expect(playedStart(moved)).toEqual(add(rat(1, 32), rat(1, 96)));
  });

  it("기준이 연주 시각이면 연주 시작에서 맞춘다 (연주 시각이 없는 음은 지금 자리)", () => {
    // a: 지금 0, 연주 시작 7/64 → 16분 칸으로 1/8
    const s = song([note("a", [0, 1], [1, 8], 60, [[7, 64], [7, 64]]), note("c", [1, 2], [1, 4], 64)]);
    const plan = planSnap(s, new Set(["a", "c"]), { ...opts, basis: "played" });
    const t1 = plan.changes[0]!.notes;
    expect(t1.find((n) => n.id === "a")!.start).toEqual(rat(1, 8));
    expect(t1.find((n) => n.id === "c")!.start).toEqual(rat(1, 2));
    expect(plan.moved).toBe(1);
  });

  it("연주 시각으로 되돌리기: 시작과 끝을 가장 가까운 1/64 자리로, 늘 게임에 쓸 수 있다", () => {
    const s = base();
    const plan = planSnap(s, ids, { ...opts, restore: limit });
    const a = plan.changes[0]!.notes.find((n) => n.id === "a")!;
    // 1/96 → 가장 가까운 1/64 (0.0104 → 1/64 = 0.0156, 0 = 0 가운데 1/64가 더 가깝다)
    expect(a.start).toEqual(rat(1, 64));
    expect(add(a.start, a.dur)).toEqual(rat(15, 64));
    // 연주 시각은 그대로
    expect(playedStart(a)).toEqual(rat(1, 96));
    for (const n of plan.changes[0]!.notes) {
      expect(64 % n.start.d).toBe(0);
      expect(64 % add(n.start, n.dur).d).toBe(0);
    }
  });

  it("박마다 고르기: 셋잇단으로 친 박은 셋잇단 칸, 곧게 친 박은 8분 칸으로", () => {
    const s = song([
      note("t1", [0, 1], [1, 12], 60),
      note("t2", [1, 12], [1, 12], 61),
      note("t3", [2, 12], [1, 12], 62),
      note("s1", [1, 4], [1, 8], 63),
      note("s2", [3, 8], [1, 8], 64),
    ]);
    // 모두 살짝 밀어 둔 지금 자리
    const nudged = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, start: add(n.start, rat(1, 192)) })) })) };
    const plan = planSnap(nudged, new Set(["t1", "t2", "t3", "s1", "s2"]), { ...opts, what: "move", beat: true });
    const starts = Object.fromEntries(plan.changes[0]!.notes.map((n) => [n.id, n.start]));
    expect(starts).toMatchObject({ t1: rat(0), t2: rat(1, 12), t3: rat(1, 6), s1: rat(1, 4), s2: rat(3, 8) });
  });

  it("스윙 펴기: 처음·2/3 자리만 있는 박은 2/3을 1/2로, 1/3 자리에 음이 있는 박은 그대로. 끄면 그대로", () => {
    const s = song([
      // 1박: 길게(2/3) + 짧게(1/3) 스윙
      note("l", [0, 1], [1, 6], 60),
      note("s", [1, 6], [1, 12], 62),
      // 2박: 셋잇단 셋 (1/3 자리에 음)
      note("t1", [1, 4], [1, 12], 64),
      note("t2", [1, 3], [1, 12], 65),
      note("t3", [5, 12], [1, 12], 67),
    ]);
    const all = new Set(["l", "s", "t1", "t2", "t3"]);
    const off = planSnap(s, all, { grid: rat(1, 12), what: "move", strength: 100 });
    expect(off.moved).toBe(0);
    const on = planSnap(s, all, { grid: rat(1, 12), what: "move", strength: 100, straighten: true });
    const got = Object.fromEntries(on.changes[0]!.notes.map((n) => [n.id, [n.start, n.dur]]));
    expect(got.l).toEqual([rat(0), rat(1, 8)]);
    expect(got.s).toEqual([rat(1, 8), rat(1, 8)]);
    expect(got.t2).toEqual([rat(1, 3), rat(1, 12)]);
    expect(on.moved).toBe(2);
  });
});

describe("붙이기 한 벌 (재설계 4장 B)", () => {
  it("Codex 1차: t80, i/24 자리 1/48 길이 여섯 음에 박마다 고르기 \"시작과 끝\"을 적용해도 적을 수 있는 결과다 (최소 길이 = 그 박의 칸)", () => {
    const base = song(Array.from({ length: 6 }, (_, i) => note(`n${i}`, [i, 24], [1, 48], 60 + i)));
    const s: Song = { ...base, tempo: [{ at: rat(0), bpm: 80 }] };
    const ids = new Set(notesOf(s).map((n) => n.id));
    const plan = planSnap(s, ids, { grid: rat(1, 32), what: "both", strength: 100, beat: true });
    const notes = plan.changes[0]!.notes;
    expect(notes.map((n) => [n.start, n.dur])).toEqual(Array.from({ length: 6 }, (_, i) => [rat(i, 24), rat(1, 24)]));
    expect(unwritableNotes({ ...s.tracks[0]!, notes }, limit)).toEqual([]);
    expect(plan.removed + plan.cut).toBe(0);
  });

  it("같은 음을 가져오기로 맞춘 결과와, 연주 시각 기준으로 창에서 박마다 고르기로 다시 맞춘 결과가 같다", () => {
    // 4/4 t120, 박마다 곧은·셋잇단·16분 자리에 ±15 ms 흔들려 친 홑음 줄
    const PPQ = 480;
    const patterns = [[0, 1 / 2], [0, 1 / 3, 2 / 3], [0, 1 / 4, 1 / 2, 3 / 4]];
    const events: SmfEvent[] = [{ tick: 0, type: "timeSig", beats: 4, unit: 4 }, { tick: 0, type: "tempo", usPerQuarter: 500_000 }];
    let seed = 5;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    for (let beat = 0; beat < 32; beat++) {
      const pattern = patterns[beat % 3]!;
      pattern.forEach((f, k) => {
        const tick = Math.max(0, Math.round((beat + f) * PPQ + (rnd() * 2 - 1) * 0.015 * 2 * PPQ));
        const next = k + 1 < pattern.length ? pattern[k + 1]! : 1;
        const len = Math.round((next - f) * PPQ * 0.6);
        const pitch = 50 + ((beat * 4 + k) % 30);
        events.push({ tick, type: "noteOn", channel: 0, pitch, velocity: 90 }, { tick: tick + len, type: "noteOff", channel: 0, pitch });
      });
    }
    const analysis = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    const imported = midiToSong(
      analysis,
      { players: [{ name: "p", instrument: instrumentRef("piano"), parts: analysis.parts.map((p) => p.id), chords: 1, preset: "outer" }], quantize: { grid: "beat" }, fill: false, merge: false, attenuate: false, keepPlayed: true },
      MOBILE_PROFILE,
    ).song;
    const ids = new Set(notesOf(imported).map((n) => n.id));
    expect(ids.size).toBe(analysis.parts.reduce((s, p) => s + p.notes.length, 0));
    const plan = planSnap(imported, ids, { grid: rat(1, 16), what: "both", strength: 100, beat: true, basis: "played" });
    expect(plan.moved).toBe(0);
  });
});

describe("연주 시각 주인 표시 (재설계 5장 C)", () => {
  /** 곡을 바꾸는 명령 여럿 (복사해 새 id를 만드는 것과 아닌 것). carry = 연주 시각을 가져가는 네 길 가운데 하나 */
  const commands = (s: Song): { name: string; carry: boolean; command: Command }[] => {
    let k = 0;
    const [split] = splitNote(s.tracks[0]!.notes, "a", rat(1, 8), "a2", true)!;
    const a = s.tracks[0]!.notes[0]!;
    return [
      { name: "자르기", carry: false, command: setTracksNotes([{ trackId: "t1", notes: split }]) },
      { name: "펼쳐 복사 (트릴·아르페지오 같은)", carry: false, command: setTracksNotes([{ trackId: "t1", notes: [...s.tracks[0]!.notes, { ...a, id: "z", start: rat(3, 4), pitch: 65 }] }]) },
      { name: "붙여넣기", carry: true, command: setTracksNotes([{ trackId: "t2", notes: pasteClip({ notes: s.tracks[0]!.notes.map((n) => ({ ...n })) } as never, rat(2), () => `p${++k}`) }]) },
      { name: "트랙 복제", carry: true, command: duplicateTrack("t1", "복제") },
      { name: "MML 글 다시 읽기", carry: true, command: setTrackText("t1", "l4 c d e f") },
      { name: "마디 넣기", carry: false, command: insertTime(rat(0), rat(1)) },
      { name: "템포 2배 변환", carry: false, command: convertTempo(rat(2)) },
    ];
  };
  const owned = (s: Song) =>
    notesOf(s)
      .filter((n) => playedOf(n))
      .map((n) => `${n.id}@${n.start.n}/${n.start.d}:${n.pitch}`)
      .sort();

  it("(가) 유효한 연주 시각이 있는 새 id 음은 네 가지 가져가기 길에서만 나온다", () => {
    for (const { name, carry, command } of commands(base())) {
      const s = base();
      const h = new History(s);
      h.run(command);
      const had = new Set(notesOf(s).map((n) => n.id));
      const fresh = notesOf(h.song).filter((n) => !had.has(n.id) && playedOf(n));
      if (!carry) expect(fresh.map((n) => n.id), name).toEqual([]);
      // 무효인 연주 시각은 청소되어 곡에 남지 않는다
      for (const n of notesOf(h.song)) if (!playedOf(n)) expect(pl(n), name).toBeUndefined();
    }
  });

  it("(나) 곡을 plainCopy로 복사해 같은 명령을 돌려도 결과가 같다 (다) 다시 실행 결과가 처음 실행과 같다", () => {
    for (const { name, command } of commands(base())) {
      const first = new History(base());
      first.run(command);
      const copied = new History(plainCopy(base()));
      copied.run(command);
      expect(owned(copied.song), name).toEqual(owned(first.song));
      const again = owned(first.song);
      first.undo();
      first.redo();
      expect(owned(first.song), name).toEqual(again);
    }
  });

  it("(라) MML 글을 고쳐 id 순번이 밀려도 다른 음에 연주 시각이 붙지 않는다", () => {
    const h = new History(base());
    // 글에서 다시 읽은 곡: 음 id가 자리 순번(트랙.1, 트랙.2 …)
    h.run(setTrackText("t1", "l4 c d e"));
    expect(owned(h.song).length).toBe(2);
    const dBefore = notesOf(h.song).find((n) => n.pitch === 62)!;
    // 첫 4분음표를 8분음표 둘로: 뒤 음 d·e의 순번이 한 칸씩 밀린다
    h.run(setTrackText("t1", "l8 g g l4 d e"));
    const notes = notesOf(h.song);
    const d = notes.find((n) => n.pitch === 62)!;
    expect(d.id).not.toBe(dBefore.id);
    expect(pl(d)).toEqual({ dStart: rat(-1, 64), dEnd: rat(0) });
    // 다른 음(특히 d의 옛 id를 받은 음)에는 붙지 않는다
    expect(notes.filter((n) => n.pitch !== 62).every((n) => !playedOf(n))).toBe(true);
  });

  it("Codex 4차: 연주 시각이 든 버전을 저장하고, 지우고, 되돌리면 연주 시각이 돌아온다 (파일에서 다시 읽은 판도)", () => {
    const saved = base();
    const h = new History(saved);
    const version = readProject(writeProject(saved)).song;
    h.run(replaceSong("연주 시각 지우기", clearPlayed(h.song)));
    expect(playedCount(h.song)).toBe(0);
    h.run(replaceSong("판 되돌리기", version));
    expect(playedCount(h.song)).toBe(2);
    expect(pl(byId(h.song, "a"))).toEqual({ dStart: rat(1, 96), dEnd: rat(-1, 96) });
  });
});

/** 저장소 안 .ts·.svelte 원본 (node_modules·dist·test 빼고) */
function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === "test" || name === "e2e" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(path));
    else if (/\.(ts|svelte)$/.test(name)) out.push(path);
  }
  return out;
}

describe("연주 시각 읽기는 played.ts 한 곳 (금지 시험)", () => {
  it("played.ts 밖 앱 코드가 .played를 읽지 않는다 (.mme 파일 모양을 읽는 packages/mme는 곡 모델이 아니라 뺀다)", () => {
    const root = join(__dirname, "..", "..", "..");
    const files = [...sources(join(root, "packages")), ...sources(join(root, "apps", "web", "src"))].filter((f) => !f.endsWith("core/src/played.ts") && !f.includes("/packages/mme/"));
    expect(files.length).toBeGreaterThan(100);
    const offenders = files.filter((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .some((line) => !/^\s*(\*|\/\/|\/\*)/.test(line) && /\.played\b/.test(line)),
    );
    expect(offenders).toEqual([]);
  });
});

describe("Codex beta.13 통합 1차 (#528)", () => {
  it("스윙 펴기는 고른 음이 든 이은 음(& 사슬) 전체를 함께 편다: c6&c12의 첫 조각만 골라도 이음이 끊기지 않는다", () => {
    const s = song([
      { ...note("a", [0, 1], [1, 6], 60), tie: "next" },
      note("b", [1, 6], [1, 12], 60),
      note("c", [1, 4], [1, 6], 62),
      note("d", [5, 12], [1, 12], 64),
    ]);
    const plan = planSnap(s, new Set(["a"]), { grid: rat(1, 12), what: "move", strength: 100, straighten: true });
    const got = Object.fromEntries(plan.changes[0]!.notes.map((n) => [n.id, [n.start, n.dur]]));
    expect(got.a).toEqual([rat(0), rat(1, 8)]);
    expect(got.b).toEqual([rat(1, 8), rat(1, 8)]);
    // 고르지 않은 사슬 밖 음은 그대로
    expect(got.c).toEqual([rat(1, 4), rat(1, 6)]);
  });
});
