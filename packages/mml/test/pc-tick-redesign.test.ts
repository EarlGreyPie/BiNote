import { describe, expect, it } from "vitest";
import {
  add,
  cmp,
  emptySong,
  eq,
  frozenByEdit,
  gameAt,
  gameNotes,
  History,
  retimed,
  MOBILE_PROFILE,
  PC_PROFILE,
  rat,
  songProfile,
  sub,
  textIn,
  toGame,
  type Command,
  type Note,
  type Player,
  type Rat,
  type Song,
  type Track,
  soundedSong,
} from "@mmlce/core";
import {
  appendSong,
  compactResult,
  gamePaste,
  gameScores,
  insertTime,
  mergeTies,
  optimizeMml,
  parseMml,
  parseTrackText,
  readEdit,
  setSongProfile,
  setTrackNotes,
  setTrackText,
  setTracksNotes,
  songProfileChange,
  textEnd,
  textMatches,
  trackEnd,
  trackSource,
} from "../src/index.js";

/**
 * PC 게임 틱 처리 다시 설계 (1.1.0-beta.3): 설계 문서의 가장자리 경우와 무작위 묶음.
 * 곡은 늘 정확한 분수, 원문은 자기 셈(TrackText.count), 게임 바꾸기는 이름표만, 글 고치기는 readEdit 하나, 모든 편집 뒤 굳음 검사
 */
const PC = PC_PROFILE.length;
const MOBILE = MOBILE_PROFILE.length;
const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const tick = (n: number): Rat => rat(n, 384);

function note(id: string, start: Rat, dur: Rat, pitch = 60, tie: Note["tie"] = "none"): Note {
  return { id, start, dur, pitch, vol: 8, tie };
}
function track(id: string, notes: Note[], mml?: Track["mml"]): Track {
  return { id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {}, ...(mml ? { mml } : {}) };
}
function song(tracks: Track[], profileId = "pc", tempo = [{ at: rat(0), bpm: 120 }]): Song {
  return { ...emptySong({ title: "", author: "", profileId }), players: [piano], tracks, tempo };
}
/** 원문 글로 읽은 트랙 (그 게임 셈으로, 셈 표시를 붙여) */
function textTrack(id: string, text: string, profileId: string, offset?: Rat): Track {
  const lengths = profileId === "pc" ? PC : MOBILE;
  const mml = textIn(text, lengths, offset);
  return track(id, parseTrackText(id, mml, lengths).notes, mml);
}
const quintuplet = (from: Rat = rat(0), pitch = 60) => Array.from({ length: 5 }, (_, k) => note(`q${k}`, add(from, rat(k, 20)), rat(1, 20), pitch));
const firstText = (s: Song) => gameScores(s, 6)[0]!.texts[0]!.text;
/** History로 돌린다 (굳음 검사가 돈다). 거절되면 실패 */
function run(s: Song, command: Command, unchecked = true): Song {
  const h = new History(s);
  const out = h.run(command, { unchecked });
  expect(h.refusal).toBeUndefined();
  return out;
}
const values = (notes: readonly Note[]) => notes.map((n) => [n.start, n.dur, n.pitch]);

describe("가장자리 경우 (설계 문서 28가지 가운데 코드로 보는 것)", () => {
  it("1·2 5잇단 + 1/10 자리 템포: 게임 글과 클립보드 모두 템포가 38틱", () => {
    const s = song([track("a", quintuplet())], "pc", [
      { at: rat(0), bpm: 120 },
      { at: rat(1, 10), bpm: 100 },
    ]);
    expect(parseMml(firstText(s), { lengths: PC }).tempo.map((t) => t.at)).toContainEqual(tick(38));
    const paste = gamePaste(s, ["a"], 6, 6, { tempo: true });
    expect(parseMml(paste.texts[0]!.text, { lengths: PC }).tempo.map((t) => t.at)).toContainEqual(tick(38));
  });

  it("3 같은 곡 글자 수 줄이기: 줄여지고 곡 음은 분수 그대로", () => {
    const s = song([track("a", quintuplet())], "pc", [
      { at: rat(0), bpm: 120 },
      { at: rat(1, 10), bpm: 100 },
    ]);
    const r = compactResult(s);
    expect(r.kept).toBeUndefined();
    expect(r.song.tracks[0]!.notes).toBe(s.tracks[0]!.notes);
    expect(r.song.tracks[0]!.mml?.count).toBe(384);
    expect(r.song.tempo).toEqual(s.tempo);
  });

  it("4 모바일 c5r1t120을 PC로 바꾸고 높이만 올리면 끝 쉼표 마디가 남는다 (옛 원문 셈으로 다시 씀)", () => {
    const pc = songProfileChange(song([textTrack("a", "c5r1t120", "mobile")], "mobile"), "pc").song;
    const t = pc.tracks[0]!;
    const up = run(pc, setTrackNotes("a", t.notes.map((n) => ({ ...n, pitch: n.pitch + 1 }))), false);
    const mml = up.tracks[0]!.mml!;
    expect(mml.count).toBeUndefined();
    expect(textEnd(mml, undefined, PC)).toEqual(rat(6, 5));
    expect(trackEnd(up.tracks[0]!, PC)).toEqual(gameAt(rat(6, 5), PC));
  });

  it("5 원문 없는 트랙 글에도 템포가 38틱", () => {
    const s = song([track("a", quintuplet())], "pc", [
      { at: rat(0), bpm: 120 },
      { at: rat(1, 10), bpm: 100 },
    ]);
    const src = trackSource(s, s.tracks[0]!);
    expect(src.count).toBe(384);
    expect(parseMml(src.text, { lengths: PC }).tempo.map((t) => t.at)).toContainEqual(tick(38));
  });

  it("6 모바일 l5ccccc를 PC로 바꾸고 글 끝에 빈칸 하나: 곡 음이 그대로, 모바일로 돌아가면 1/5 다섯 음", () => {
    const mobile = song([textTrack("a", "l5ccccc", "mobile")], "mobile");
    const pc = run(mobile, setSongProfile("pc"), false);
    const shown = trackSource(pc, pc.tracks[0]!).text;
    const edited = run(pc, setTrackText("a", shown + " "));
    expect(values(edited.tracks[0]!.notes)).toEqual(values(mobile.tracks[0]!.notes));
    expect(edited.tracks[0]!.notes.map((n) => n.id)).toEqual(mobile.tracks[0]!.notes.map((n) => n.id));
    const back = run(edited, setSongProfile("mobile"), false);
    expect(back.tracks[0]!.notes.map((n) => n.dur)).toEqual(Array(5).fill(rat(1, 5)));
  });

  it("7 PC에서 화면 글을 그대로 다시 넣으면 곡이 완전히 같다 (기록되지도 않음)", () => {
    const s = song([track("a", quintuplet())]);
    const h = new History(s);
    h.run(setTrackText("a", trackSource(s, s.tracks[0]!).text), { unchecked: true });
    // 원문 없던 트랙은 보이던 글이 원문이 되지만 음은 그대로
    expect(values(h.song.tracks[0]!.notes)).toEqual(values(s.tracks[0]!.notes));
    const again = new History(h.song);
    expect(again.run(setTrackText("a", h.song.tracks[0]!.mml!.text), { unchecked: true })).toBe(h.song);
    expect(again.canUndo).toBe(false);
  });

  it("8 원문이 남은 PC 곡을 악보 더하기: 더한 트랙의 음이 분수 그대로", () => {
    const s = song([track("a", quintuplet())]);
    const withText = run(s, setTrackText("a", trackSource(s, s.tracks[0]!).text));
    const other = song([track("b", [note("x", rat(0), rat(1, 4))])]);
    const added = run(other, appendSong(withText));
    const t = added.tracks[added.tracks.length - 1]!;
    expect(t.notes.map((n) => n.dur)).toEqual(Array(5).fill(rat(1, 20)));
    expect(t.mml).toEqual(withText.tracks[0]!.mml);
  });

  it("9 모바일 l5ccccc r1r5t120 왕복: 끝 11/5, 원문 글자 그대로", () => {
    const s = song([textTrack("a", "l5ccccc r1r5t120", "mobile")], "mobile");
    const back = songProfileChange(songProfileChange(s, "pc").song, "mobile").song;
    expect(back).toEqual(s);
    expect(trackEnd(back.tracks[0]!, MOBILE)).toEqual(rat(11, 5));
    expect(back.tracks[0]!.mml!.text).toBe("l5ccccc r1r5t120");
  });

  it("10 PC에서 5잇단 가운데 음 하나의 높이를 글로 고치면 그 음만 바뀌고 길이는 분수 그대로", () => {
    const s = song([track("a", quintuplet())]);
    const text = trackSource(s, s.tracks[0]!).text;
    const out = run(s, setTrackText("a", text.replace(/c(?=19cc$)/, "d"))).tracks[0]!.notes;
    expect(out.map((n) => n.dur)).toEqual(Array(5).fill(rat(1, 20)));
    expect(out.map((n) => n.pitch)).toEqual([60, 60, 62, 60, 60]);
  });

  it("11 PC에서 5잇단 앞에 c4를 글로 넣으면 뒤 음은 96틱만큼 밀리고 길이는 분수 그대로", () => {
    const s = song([track("a", quintuplet())], "pc", []);
    const text = trackSource(s, s.tracks[0]!).text;
    const out = run(s, setTrackText("a", "c4" + text)).tracks[0]!.notes;
    const q = quintuplet();
    expect(out.slice(1).map((n) => n.start)).toEqual(q.map((n) => add(n.start, tick(96))));
    expect(out.slice(1).map((n) => n.dur)).toEqual(q.map((n) => n.dur));
    expect(out.slice(1).map((n) => n.id)).toEqual(q.map((n) => n.id));
  });

  it("12 PC에서 글 맨 앞 l8을 l4로 고치면 길이가 달라진 음은 글 값(틱), 길이를 적은 음은 그대로", () => {
    const t = textTrack("a", "l8cd e4", "pc");
    const s = song([t], "pc", []);
    const out = run(s, setTrackText("a", "l4cd e4")).tracks[0]!.notes;
    expect(out.map((n) => n.dur)).toEqual([rat(1, 4), rat(1, 4), rat(1, 4)]);
    expect(out[2]!.id).toBe(t.notes[2]!.id);
  });

  it("13 한 음이 & 세 토막인데 가운데 토막만 고치면 그 음 전체가 손댄 음, 이웃 음은 그대로", () => {
    const t = textTrack("a", "g4 c4&c8&c16 g4", "pc");
    const s = song([t], "pc", []);
    const out = run(s, setTrackText("a", "g4 c4&c32&c16 g4")).tracks[0]!.notes;
    expect(out[0]).toBe(t.notes[0]);
    expect(out.at(-1)!.id).toBe(t.notes.at(-1)!.id);
    expect(out.slice(1, -1).every((n) => !t.notes.some((m) => m.id === n.id))).toBe(true);
  });

  it("14 0틱이 되는 아주 짧은 음(붐빔)이 있는 트랙: 확인이 안 맞으면 트랙 전체를 글에서 읽고 굳은 음 수를 알린다", () => {
    const notes = [note("a", rat(0), rat(1, 1000)), note("b", rat(1, 1000), rat(1, 1000)), note("c", rat(2, 1000), rat(1, 4))];
    const before = textIn(optimizeMml(notes, { profile: PC_PROFILE }).text, PC);
    const r = readEdit({ trackId: "a", before, after: { ...before, text: before.text + "c4" }, notes, tempo: [], lengths: PC });
    // 정확히 맞으면 0, 맞지 않으면 틱 값이 된 음 수를 센다. 어느 쪽이든 결과의 게임 모양은 새 글과 같다
    expect(textMatches(parseMml(before.text + "c4", { lengths: PC }).notes, r.notes, PC)).toBe(true);
    if (r.frozen === 0) expect(r.notes.filter((n) => ["a", "b", "c"].includes(n.id)).length).toBeGreaterThan(0);
  });

  it("15 가장 짧은 길이(l64, 6틱)보다 짧은 음은 곡에 그대로, 게임 모양 문제로 적힌다", () => {
    const s = song([track("a", [note("a", rat(0), rat(1, 192)), note("b", rat(1, 192), rat(1, 4))])]);
    const g = toGame(s);
    expect(s.tracks[0]!.notes[0]!.dur).toEqual(rat(1, 192));
    expect(g.issues.get("a")?.map((i) => i.kind)).toContain("short-note");
  });

  it("16 처음부터 겹친 음이 있는 트랙: 빈칸만 넣으면 그대로", () => {
    const t = track("a", [note("a", rat(0), rat(1, 4)), note("b", rat(0), rat(1, 5), 64), note("c", rat(1, 4), rat(1, 20))]);
    const s = song([t], "pc", []);
    const text = trackSource(s, t).text;
    const out = run(s, setTrackText("a", text + " ")).tracks[0]!.notes;
    if (out.every((n) => t.notes.some((m) => m.id === n.id))) expect(values(out)).toEqual(values([...t.notes].sort((x, y) => cmp(x.start, y.start))));
    expect(textMatches(parseMml(text, { lengths: PC }).notes, out, PC)).toBe(true);
  });

  it("18 끝 쉼표 사이에 템포가 있는 모바일 원문을 PC에서 음만 고치면 원문의 셈(분수)으로 다시 쓰고 끝이 그대로", () => {
    const pc = songProfileChange(song([textTrack("a", "l5c r4t80r4", "mobile")], "mobile", [{ at: rat(0), bpm: 120 }, { at: rat(9, 20), bpm: 80 }]), "pc").song;
    const t = pc.tracks[0]!;
    const up = run(pc, setTrackNotes("a", t.notes.map((n) => ({ ...n, pitch: n.pitch + 2 }))), false);
    const mml = up.tracks[0]!.mml!;
    expect(mml.count).toBeUndefined();
    expect(mml.text).toContain("d5");
    expect(textEnd(mml, undefined, PC)).toEqual(textEnd(t.mml!, undefined, PC));
  });

  it("19 시작 위치(offset)가 있는 원문: 빈칸을 넣어도 시작 위치는 정확한 값 그대로", () => {
    const pc = songProfileChange(song([textTrack("a", "l5ccc", "mobile", rat(1, 7))], "mobile"), "pc").song;
    const shown = trackSource(pc, pc.tracks[0]!);
    const out = run(pc, setTrackText("a", shown.text + " "));
    expect(values(out.tracks[0]!.notes)).toEqual(values(pc.tracks[0]!.notes));
  });

  it("20 PC에서 만든 곡(틱 원문)을 모바일로: 원문은 그대로 남고 화면 글만 모바일 셈", () => {
    const s = song([textTrack("a", "l20ccc19cc", "pc")]);
    const m = songProfileChange(s, "mobile").song;
    expect(m.tracks[0]).toBe(s.tracks[0]);
    const shown = trackSource(m, m.tracks[0]!);
    expect(shown.count).toBeUndefined();
    expect(shown).not.toBe(m.tracks[0]!.mml);
  });

  it("21 한 곡 안에 분수 셈 원문 트랙과 틱 셈 원문 트랙이 섞이면 트랙마다 자기 셈으로 읽는다", () => {
    const s = song([textTrack("a", "l5ccccc", "mobile"), textTrack("b", "l5ccccc", "pc")]);
    expect(textEnd(s.tracks[0]!.mml!, undefined, PC)).toEqual(rat(1));
    expect(textEnd(s.tracks[1]!.mml!, undefined, PC)).toEqual(tick(380));
  });

  it("25 실행 취소·다시 실행: 곡이 값까지 똑같이 돌아온다", () => {
    const s = song([track("a", quintuplet())]);
    const h = new History(s);
    const after = h.run(setTrackText("a", trackSource(s, s.tracks[0]!).text.replace(/c(?=19cc$)/, "d")), { unchecked: true });
    expect(h.undo()).toEqual(s);
    expect(h.redo()).toEqual(after);
  });

  it("27 타브 줄이 있는 음을 글로 고쳐도 손대지 않은 음은 줄이 그대로", () => {
    const notes = quintuplet().map((n, k) => ({ ...n, tabString: k }));
    const s = song([track("a", notes)], "pc", []);
    const out = run(s, setTrackText("a", trackSource(s, s.tracks[0]!).text.replace(/c(?=19cc$)/, "d"))).tracks[0]!.notes;
    expect(out[0]!.tabString).toBe(0);
    expect(out[4]!.tabString).toBe(4);
  });
});

describe("굳음 검사 (History, 모든 편집 뒤)", () => {
  const snap: Command = {
    label: "틱으로 굳히기 (시험)",
    apply: (s) => ({ ...s, tracks: s.tracks.map((t) => ({ ...t, notes: gameNotes(t.notes, songProfile(s).length).notes.map((n) => ({ ...n })) })) }),
    invert: () => snap,
  };
  it("PC 곡에서 틱 밖 음이 자기 틱 값으로 바뀌면 검사를 건너뛰는 편집이어도 거절한다", () => {
    const s = song([track("a", quintuplet())]);
    const h = new History(s);
    h.run(snap, { unchecked: true });
    expect(h.refusal).toBe("frozen");
    expect(h.song).toBe(s);
  });
  it("모바일 곡에서는 볼 것이 없다", () => {
    const s = song([track("a", quintuplet())], "mobile");
    expect(frozenByEdit(s, snap.apply(s))).toBe(false);
  });
  it("틱 밖 템포가 자기 틱 자리로 옮겨지면 굳음", () => {
    const s = song([track("a", quintuplet())], "pc", [{ at: rat(0), bpm: 120 }, { at: rat(1, 10), bpm: 90 }]);
    expect(frozenByEdit(s, { ...s, tempo: [{ at: rat(0), bpm: 120 }, { at: tick(38), bpm: 90 }] })).toBe(true);
  });
});

/* ───────────── 무작위 묶음 ───────────── */

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const DENS = [3, 4, 5, 6, 7, 8, 10, 12, 16, 20, 28];
function randomNotes(next: () => number, id: string): Note[] {
  const out: Note[] = [];
  let at: Rat = rat(0);
  const count = 3 + Math.floor(next() * 10);
  for (let k = 0; k < count; k++) {
    const pick = () => rat(1 + Math.floor(next() * 3), DENS[Math.floor(next() * DENS.length)]!);
    if (next() < 0.2) at = add(at, pick());
    const dur = pick();
    const tie = next() < 0.1 && k < count - 1 ? "next" : "none";
    out.push(note(`${id}.n${k}`, at, dur, 52 + Math.floor(next() * 16), tie));
    at = add(at, dur);
  }
  return out;
}
/** 무작위 곡: 원문 없는 트랙, 모바일 셈 원문 트랙, PC 셈 원문 트랙을 섞는다 (끝 쉼표·템포도 조금) */
function randomSong(seed: number, profileId: "pc" | "mobile"): Song {
  const next = random(seed);
  const tracks: Track[] = [];
  const n = 1 + Math.floor(next() * 3);
  for (let k = 0; k < n; k++) {
    const id = `t${k + 1}`;
    const notes = randomNotes(next, id);
    const kind = next();
    if (kind < 0.34) tracks.push(track(id, notes));
    else {
      const lengths = kind < 0.67 ? MOBILE : PC;
      const tail = next() < 0.4 ? "r4t120" : "";
      const text = optimizeMml(notes, { profile: lengths === PC ? PC_PROFILE : MOBILE_PROFILE }).text + tail;
      const mml = textIn(text, lengths);
      // 모바일 셈 원문은 분수 그대로, PC 셈 원문은 PC 글로 읽은 음 (PC에서 만든 트랙)
      tracks.push(track(id, lengths === PC ? parseTrackText(id, mml, PC).notes : notes, mml));
    }
  }
  const tempo = next() < 0.5 ? [{ at: rat(0), bpm: 120 }] : [{ at: rat(0), bpm: 120 }, { at: rat(Math.floor(next() * 7) + 1, 10), bpm: 90 }];
  return song(tracks, profileId, tempo);
}
/** 원문 약속(약속 4): 원문이 있으면 자기 셈으로 읽은 것과 트랙 음의 그 셈 게임 모양이 소리로 같다 */
function sourcePromise(s: Song): boolean {
  return s.tracks.every((t) => {
    if (!t.mml) return true;
    const lim = t.mml.count ? PC : MOBILE;
    return textMatches(parseTrackText(t.id, t.mml, songProfile(s).length).notes, t.notes, lim) || gameNotes(t.notes, lim).issues.length > 0;
  });
}

describe("무작위 묶음", { timeout: 60_000 }, () => {
  it("나. 왕복: 모바일→PC→모바일, PC→모바일→PC는 곡이 통째로 같다 (2000)", () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const m = randomSong(seed, "mobile");
      expect(songProfileChange(songProfileChange(m, "pc").song, "mobile").song, `seed ${seed}`).toEqual(m);
      const p = randomSong(seed, "pc");
      expect(songProfileChange(songProfileChange(p, "mobile").song, "pc").song, `seed ${seed}`).toEqual(p);
    }
  });

  it("라. 글 고치기: 화면 글 그대로·빈칸·주석은 곡 음이 완전히 같고, 토막 하나 고치기는 다른 음이 정확한 값 그대로 (1000)", () => {
    let fallback = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const s = randomSong(seed, "pc");
      const t = s.tracks[0]!;
      const shown = trackSource(s, t).text;
      const next = random(seed * 7 + 3);
      // 빈칸 또는 주석을 무작위 자리(음 글자 사이 말고 끝)에
      const blank = run(s, setTrackText(t.id, next() < 0.5 ? shown + " " : shown + " /* 메모 */"));
      const same = blank.tracks[0]!.notes;
      expect(values(same), `seed ${seed}`).toEqual(values([...t.notes].sort((a, b) => cmp(a.start, b.start))));
      // 음 높이 하나 고치기 (첫 음 글자)
      const m = /[a-g]/.exec(shown);
      if (!m) continue;
      const letter = shown[m.index]!;
      const swapped = shown.slice(0, m.index) + (letter === "c" ? "d" : "c") + shown.slice(m.index + 1);
      const h = new History(s);
      const out = h.run(setTrackText(t.id, swapped), { unchecked: true });
      expect(h.refusal, `seed ${seed}`).toBeUndefined();
      const kept = out.tracks[0]!.notes.filter((n) => t.notes.some((o) => o.id === n.id));
      for (const n of kept) {
        const o = t.notes.find((x) => x.id === n.id)!;
        expect([n.start, n.dur], `seed ${seed}`).toEqual([o.start, o.dur]);
      }
      if (kept.length === 0 && t.notes.length > 1) fallback++;
    }
    // 높이 하나 고치기가 트랙 전체 다시 읽기로 물러서는 일은 드물어야 한다
    expect(fallback).toBeLessThan(50);
  });

  it("다. 왕복 사이 편집: PC로 바꾸고 명령 몇 개 뒤 모바일로. 손대지 않은 음은 처음과 정확히 같고 굳음 검사에 걸리지 않는다 (300)", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const m = randomSong(seed, "mobile");
      const next = random(seed * 13 + 1);
      const h = new History(m);
      h.run(setSongProfile("pc"));
      expect(h.refusal).toBeUndefined();
      const steps = 1 + Math.floor(next() * 4);
      for (let k = 0; k < steps; k++) {
        const s = h.song;
        const t = s.tracks[Math.floor(next() * s.tracks.length)]!;
        const r = next();
        const command =
          r < 0.3
            ? setTrackText(t.id, trackSource(s, t).text + " ")
            : r < 0.55
              ? insertTime(rat(Math.floor(next() * 4), 4), rat(1, 4))
              : r < 0.8
                ? setTrackNotes(t.id, t.notes.map((n, i) => (i === 0 ? { ...n, pitch: n.pitch + 1 } : n)))
                : appendSong(song([track("x", [note("x1", rat(0), rat(1, 5))])], "mobile"));
        h.run(command, { unchecked: true });
        expect(h.refusal, `seed ${seed} step ${k}`).not.toBe("frozen");
        expect(sourcePromise(h.song), `seed ${seed} step ${k}`).toBe(true);
      }
      h.run(setSongProfile("mobile"));
      const back = h.song;
      // 처음 곡의 음 가운데 id가 남은 음은 길이가 분수 그대로다 (틱 값으로 바뀌지 않았다)
      for (const t of m.tracks) {
        for (const n of t.notes) {
          const now = back.tracks.flatMap((x) => x.notes).find((x) => x.id === n.id);
          if (now) expect(now.dur, `seed ${seed}`).toEqual(n.dur);
        }
      }
    }
  });

  it("마. 출력 일치: 게임 글·클립보드·글자 수 줄인 글을 다시 읽으면 게임 모양 곡(toGame)과 같은 음이다 (300)", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = randomSong(seed, "pc");
      // 게임 글은 높이가 다른 음의 &를 적지 않는다
      const g = soundedSong(toGame(s).song);
      if (s.tracks.some((t) => (toGame(s).issues.get(t.id) ?? []).length > 0)) continue;
      const scores = gameScores(s, 6);
      for (const score of scores) {
        for (const { trackId, text } of score.texts) {
          const want = g.tracks.find((t) => t.id === trackId)!;
          expect(textMatches(parseMml(text, { lengths: PC }).notes, want.notes, PC), `seed ${seed} ${trackId}`).toBe(true);
        }
      }
      const ids = s.tracks.map((t) => t.id);
      const paste = gamePaste(s, ids, 6, 6, { tempo: true });
      for (const { trackId, text } of paste.texts) {
        expect(textMatches(parseMml(text, { lengths: PC }).notes, g.tracks.find((t) => t.id === trackId)!.notes, PC), `seed ${seed}`).toBe(true);
      }
      const c = compactResult(s);
      if (c.kept) continue;
      for (const t of c.song.tracks) {
        const orig = s.tracks.find((x) => x.id === t.id)!;
        // 틱 밖 음이 있는 트랙은 곡 음을 그대로 둔다 (틱 위 음뿐이면 줄인 글로 다시 읽은 음을 쓰는 원래 동작)
        if (gameNotes(orig.notes, PC).notes !== orig.notes) expect(t.notes, `seed ${seed}`).toBe(orig.notes);
        expect(textMatches(parseTrackText(t.id, t.mml!, PC).notes, orig.notes, PC), `seed ${seed}`).toBe(true);
      }
    }
  });

  it("바. 게임 바꾸기는 편집 검사를 지나고 이름표 말고 모두 같다 (약속 3)", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const m = randomSong(seed, "mobile");
      const pc = songProfileChange(m, "pc").song;
      expect({ ...pc, meta: m.meta }).toEqual(m);
      expect(pc.tracks).toBe(m.tracks);
    }
  });
});

describe("toGame", () => {
  it("모바일은 받은 곡 그대로, PC는 음·템포만 게임 모양이고 두 번 해도 같다", () => {
    const m = song([track("a", quintuplet())], "mobile");
    expect(toGame(m).song).toBe(m);
    const p = song([track("a", quintuplet())]);
    const g = toGame(p);
    expect(mergeTies(g.song.tracks[0]!.notes).map((n) => n.dur.n * (384 / n.dur.d))).toEqual([19, 19, 20, 19, 19]);
    expect(toGame(p)).toBe(g);
    expect(toGame(g.song).song.tracks[0]!.notes).toBe(g.song.tracks[0]!.notes);
    expect(eq(sub(rat(1, 4), rat(1, 4)), rat(0))).toBe(true);
  });
});

describe("PC 틱 Codex 1차: 높이·볼륨만 고친 음", () => {
  it("틱 밖 길이 음의 높이만 글로 고치면 정확한 시작·길이를 지킨다 (c20 → d20)", () => {
    const notes = [note("a", rat(0), rat(1, 20))];
    const before = textIn(optimizeMml(notes, { profile: PC_PROFILE }).text, PC);
    const after = { ...before, text: before.text.replace("c", "d") };
    expect(after.text).not.toBe(before.text);
    const r = readEdit({ trackId: "a", before, after, notes, tempo: [], lengths: PC });
    expect(r.frozen).toBe(0);
    expect(r.notes.map((n) => [n.start, n.dur, n.pitch])).toEqual([[rat(0), rat(1, 20), 62]]);
    expect(r.notes[0]!.id).not.toBe("a");
  });

  it("5잇단음 가운데 하나의 높이만 고치면 다섯 음 모두 정확한 자리를 지킨다", () => {
    const notes = quintuplet();
    const before = textIn(optimizeMml(notes, { profile: PC_PROFILE }).text, PC);
    const parsed = parseMml(before.text, { lengths: PC }).notes;
    const [s0, s1] = parsed[2]!.span;
    const ch = before.text.slice(s0, s1);
    const after = { ...before, text: before.text.slice(0, s0) + ch.replace(/^c/, "e") + before.text.slice(s1) };
    const r = readEdit({ trackId: "a", before, after, notes, tempo: [], lengths: PC });
    expect(r.frozen).toBe(0);
    expect(r.notes.map((n) => n.start)).toEqual(notes.map((n) => n.start));
    expect(r.notes.map((n) => n.dur)).toEqual(notes.map((n) => n.dur));
    expect(r.notes.map((n) => n.pitch)).toEqual([60, 60, 64, 60, 60]);
  });
});

describe("PC 틱 Codex 2차: 일부러 격자에 맞추는 편집", () => {
  it("틱 밖 끝(239/960)을 1/4로 맞추기: 그냥 고치면 굳음으로 거절, retimed면 받는다", () => {
    const s = song([track("a", [note("a", rat(0), rat(239, 960))])], "pc", []);
    const command = setTracksNotes([{ trackId: "a", notes: [note("a", rat(0), rat(1, 4))] }], "격자");
    const plain = new History(s);
    plain.run(command);
    expect(plain.refusal).toBe("frozen");
    const h = new History(s);
    const out = h.run(retimed(command));
    expect(h.refused).toBe(false);
    expect(out.tracks[0]!.notes[0]!.dur).toEqual(rat(1, 4));
    // 실행 취소는 정확한 값으로 돌아간다
    expect(h.undo().tracks[0]!.notes[0]!.dur).toEqual(rat(239, 960));
  });
});

describe("PC 틱 Codex 4차: 모바일 원문이 남은 PC 곡에서 원문과 같은 글을 입력", () => {
  it("보이는 PC 글을 모바일 원문과 같은 글(l5ccccc)로 바꾸면 PC 셈으로 읽어 곡에 넣는다", () => {
    const pc = songProfileChange(song([textTrack("a", "l5ccccc", "mobile")], "mobile"), "pc").song;
    const shown = trackSource(pc, pc.tracks[0]!);
    expect(shown.text).not.toBe("l5ccccc");
    const out = run(pc, setTrackText("a", "l5ccccc"));
    expect(out.tracks[0]!.mml?.count).toBe(384);
    expect(out.tracks[0]!.notes[1]!.start).toEqual(tick(76));
  });
});
