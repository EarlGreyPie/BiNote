import { describe, expect, it } from "vitest";
import {
  add,
  cmp,
  emptySong,
  gameAt,
  gameNotes,
  gameTempo,
  History,
  textIn,
  MOBILE_PROFILE,
  PC_PROFILE,
  rat,
  songProfile,
  sub,
  withTicks,
  type Note,
  type Player,
  type Rat,
  type Song,
  type Track,
} from "@mmlce/core";
import {
  findOffgrid,
  gameScores,
  mergeTies,
  optimizeMml,
  parseMml,
  parseTrackText,
  printMml,
  sameSound,
  setSongProfile,
  setTrackText,
  songProfileChange,
  textMatches,
  trackEnd,
  validateSong,
} from "../src/index.js";

/**
 * PC 게임 바꾸기 다시 설계 (1.1.0-beta.2): 곡은 늘 정확한 분수, PC 틱 모양은 gameView가 글을 쓸 때만 계산한다.
 * 설계 문서의 시험 묶음 1(gameNotes 성질)과 묶음 2(정해진 사례)
 */
const PC = PC_PROFILE.length;
const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const tick = (n: number): Rat => rat(n, 384);
const ticksOf = (r: Rat) => (r.n * 384) / r.d;
const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);

function note(id: string, start: Rat, dur: Rat, pitch = 60, tie: Note["tie"] = "none"): Note {
  return { id, start, dur, pitch, vol: 8, tie };
}
function track(id: string, notes: Note[], mml?: Track["mml"]): Track {
  return { id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {}, ...(mml ? { mml } : {}) };
}
function song(tracks: Track[], profileId = "pc"): Song {
  return { ...emptySong({ title: "", author: "", profileId }), players: [piano], tracks, tempo: [{ at: rat(0), bpm: 120 }] };
}
/** 원문 글로 읽은 트랙 (곡의 게임 셈으로) */
function textTrack(id: string, text: string, profileId: string, offset?: Rat): Track {
  const lengths = profileId === "pc" ? PC : MOBILE_PROFILE.length;
  const mml = textIn(text, lengths, offset);
  return track(id, parseTrackText(id, mml, lengths).notes, mml);
}
const quintuplet = (from: Rat = rat(0), pitch = 60) => Array.from({ length: 5 }, (_, k) => note(`q${k}`, add(from, rat(k, 20)), rat(1, 20), pitch));
/** 게임에 넣을 첫 악보 첫 글 */
const firstText = (s: Song) => gameScores(s, 6)[0]!.texts[0]!.text;

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
/** 무작위 음 목록: 분모 3·5·7·1000 등 섞음, 겹친 음과 &도 조금 */
function randomNotes(seed: number, dens = [3, 4, 5, 7, 8, 12, 20, 28, 64, 96, 1000], overlaps = true): Note[] {
  const next = random(seed);
  const pick = () => rat(1 + Math.floor(next() * 6), dens[Math.floor(next() * dens.length)]!);
  const out: Note[] = [];
  let at: Rat = rat(0);
  for (let k = 0; k < 40; k++) {
    if (next() < 0.25) at = add(at, pick());
    const dur = pick();
    const overlap = overlaps && next() < 0.1 && out.length > 0;
    const start = overlap ? out[out.length - 1]!.start : at;
    out.push(note(`n${k}`, start, dur, 48 + Math.floor(next() * 24), next() < 0.1 ? "next" : "none"));
    if (!overlap) at = add(at, dur);
  }
  return out;
}

describe("묶음 1: gameNotes 성질 (무작위 입력)", () => {
  const seeds = Array.from({ length: 40 }, (_, k) => 7 + k * 31);

  it("1-1 음 수·순서·높이·볼륨·이음이 같고, 1-2 모든 시작과 끝이 틱 위다", () => {
    for (const seed of seeds) {
      const input = randomNotes(seed);
      const { notes } = gameNotes(input, PC);
      expect(notes.map((n) => [n.id, n.pitch, n.vol, n.tie])).toEqual(input.map((n) => [n.id, n.pitch, n.vol, n.tie]));
      for (const n of notes) {
        expect(384 % n.start.d).toBe(0);
        expect(384 % end(n).d).toBe(0);
        expect(cmp(n.dur, rat(0))).toBeGreaterThan(0);
      }
    }
  });

  it("1-3 겹치지 않던 이웃 음은 겹치지 않고, 1-4 맞닿은 이웃은 맞닿는다", () => {
    for (const seed of seeds) {
      const input = randomNotes(seed);
      const out = gameNotes(input, PC).notes;
      const order = input.map((_, k) => k).sort((a, b) => cmp(input[a]!.start, input[b]!.start) || a - b);
      for (let i = 1; i < order.length; i++) {
        const a = order[i - 1]!;
        const b = order[i]!;
        const was = cmp(end(input[a]!), input[b]!.start);
        if (was <= 0) expect(cmp(end(out[a]!), out[b]!.start)).toBeLessThanOrEqual(0);
        if (was === 0 && cmp(input[b]!.start, input[a]!.start) > 0) {
          // 맞닿은 두 음: 뒤 음이 앞 음에 밀린 것이 아니면 그대로 맞닿는다
          expect(cmp(end(out[a]!), out[b]!.start)).toBe(0);
        }
      }
    }
  });

  it("1-5 모인 음이 없는 곳은 어느 자리도 반 틱보다 많이 옮겨지지 않는다", () => {
    const half = rat(1, 768);
    for (const seed of seeds) {
      const input = randomNotes(seed);
      const { notes, issues } = gameNotes(input, PC);
      if (issues.some((i) => i.kind === "crowded")) continue;
      notes.forEach((n, k) => {
        const abs = (r: Rat) => (r.n < 0 ? rat(-r.n, r.d) : r);
        expect(cmp(abs(sub(n.start, input[k]!.start)), half)).toBeLessThanOrEqual(0);
        expect(cmp(abs(sub(end(n), end(input[k]!))), half)).toBeLessThanOrEqual(0);
      });
    }
  });

  it("1-6 두 번 해도 같고 칸 위 입력은 같은 배열, 1-7 틱 없는 한도는 늘 같은 배열", () => {
    for (const seed of seeds) {
      const input = randomNotes(seed);
      const once = gameNotes(input, PC).notes;
      expect(gameNotes(once, PC).notes).toBe(once);
      expect(gameNotes(input, MOBILE_PROFILE.length).notes).toBe(input);
      expect(gameNotes(input, undefined).notes).toBe(input);
    }
  });

  it("1-8 문제가 없으면 출력기 글을 다시 읽은 음이 게임 모양과 같다 (textMatches)", () => {
    let checked = 0;
    for (const seed of seeds) {
      // 겹친 음은 한 트랙 글로 쓸 수 없으므로 겹치지 않는 음, 아주 짧은 음이 없는 분모만 (1/28 이상)
      const input = randomNotes(seed, [3, 5, 7, 8, 12, 20, 28], false);
      const { notes, issues } = gameNotes(input, PC);
      if (issues.length > 0 || notes.some((n, k) => k > 0 && cmp(end(notes[k - 1]!), n.start) > 0)) continue;
      const text = optimizeMml(input, { profile: PC_PROFILE }).text;
      expect(textMatches(parseMml(text, { lengths: PC }).notes, input, PC)).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("묶음 2: 정해진 사례", () => {
  it("2-1 4분 5잇단: 게임 모양 19·19·20·19·19틱, 글 l20ccc19cc, 끝 1/4. 곡의 음은 1/20 그대로", () => {
    const q = quintuplet();
    const shaped = gameNotes(q, PC).notes;
    expect(shaped.map((n) => ticksOf(n.dur))).toEqual([19, 19, 20, 19, 19]);
    const text = optimizeMml(q, { profile: PC_PROFILE }).text;
    expect(text).toBe("l20v8ccc19cc");
    expect(parseMml(text, { lengths: PC }).end).toEqual(rat(1, 4));
    expect(q[1]!.dur).toEqual(rat(1, 20));
    // 모바일은 그대로
    expect(optimizeMml(q, { profile: MOBILE_PROFILE }).text).toBe("l20v8ccccc");
  });

  it("2-2 8분 3잇단·2분 5잇단·4분 7잇단은 묶음이 박에서 끝난다", () => {
    for (const [count, span] of [
      [3, rat(1, 8)],
      [5, rat(1, 2)],
      [7, rat(1, 4)],
    ] as const) {
      const notes = Array.from({ length: count }, (_, k) => note(`n${k}`, rat(k * span.n, count * span.d), rat(span.n, count * span.d)));
      const shaped = gameNotes(notes, PC).notes;
      expect(end(shaped.at(-1)!)).toEqual(span);
      expect(shaped.reduce((s, n) => s + ticksOf(n.dur), 0)).toBe(ticksOf(span));
    }
  });

  it("2-3 아주 짧은 음 셋(0, 1/1000, 2/1000): 0·1·2틱에서 시작, 겹침 없음, 모인 음·짧은 음 알림. 곡의 음은 그대로", () => {
    const notes = [note("a", rat(0), rat(1, 1000)), note("b", rat(1, 1000), rat(1, 1000)), note("c", rat(2, 1000), rat(1, 4))];
    const { notes: out, issues } = gameNotes(notes, PC);
    expect(out.map((n) => ticksOf(n.start))).toEqual([0, 1, 2]);
    for (let k = 1; k < out.length; k++) expect(cmp(end(out[k - 1]!), out[k]!.start)).toBeLessThanOrEqual(0);
    expect(issues.some((i) => i.kind === "crowded")).toBe(true);
    expect(issues.filter((i) => i.kind === "short-note").map((i) => i.index)).toEqual([0, 1]);
    expect(notes[1]!.start).toEqual(rat(1, 1000));
  });

  it("2-4 2틱 음과 2틱 틈은 곡 검사에 짧은 음·짧은 틈으로 보인다 (PC만, 가장 짧은 l64가 6틱)", () => {
    const notes = [note("a", rat(0), tick(2)), note("b", tick(4), rat(1, 4))];
    const { issues } = gameNotes(notes, PC);
    expect(issues).toEqual([
      { kind: "short-note", index: 0 },
      { kind: "short-gap", index: 1 },
    ]);
    const codes = (profileId: string) => validateSong(song([track("a", notes)], profileId), profileId === "pc" ? PC_PROFILE : MOBILE_PROFILE).map((d) => d.code);
    expect(codes("pc")).toEqual(expect.arrayContaining(["game-short-note", "game-short-gap"]));
    expect(codes("mobile").filter((c) => c.startsWith("game-"))).toEqual([]);
  });

  it("2-4b PC도 모바일처럼 l64(6틱)·l64.(9틱)까지다. l128로 적힌 음은 읽어도 빠지지 않는다", () => {
    expect(PC_PROFILE.length.max).toBe(64);
    expect(MOBILE_PROFILE.length.max).toBe(64);
    const notes = [note("a", rat(0), tick(6)), note("b", tick(12), rat(1, 4)), note("c", tick(108), tick(9))];
    expect(gameNotes(notes, PC).issues).toEqual([]);
    expect(parseMml("c64.", { lengths: PC }).notes[0]!.dur).toEqual(tick(9));
    expect(parseMml("l128cc4", { lengths: PC }).notes.map((n) => n.dur)).toEqual([rat(1, 128), rat(1, 4)]);
  });

  it("2-5 &로 이은 3틱 + 3틱은 한 덩어리 6틱이라 문제 없음", () => {
    const notes = [note("a", rat(0), tick(3), 60, "next"), note("b", tick(3), tick(3))];
    expect(gameNotes(notes, PC).issues).toEqual([]);
  });

  it("2-6 처음부터 겹친 두 음은 밀지 않는다", () => {
    const notes = [note("a", rat(0), rat(1, 1000)), note("b", rat(0), rat(1, 4), 64)];
    expect(gameNotes(notes, PC).notes.map((n) => [ticksOf(n.start), ticksOf(n.dur)])).toEqual([
      [0, 1],
      [0, 96],
    ]);
  });

  it("2-7 한 틱에 모이는 템포 둘은 뒤 것만, 2-8 칸 밖 템포는 글에서 가장 가까운 틱에 적힌다 (곡의 템포는 그대로)", () => {
    const tempo = [
      { at: rat(0), bpm: 120 },
      { at: rat(1, 1000), bpm: 90 },
      { at: rat(1, 5), bpm: 100 },
    ];
    expect(gameTempo(tempo, PC)).toEqual([
      { at: rat(0), bpm: 90 },
      { at: tick(77), bpm: 100 },
    ]);
    expect(gameTempo(tempo, MOBILE_PROFILE.length)).toBe(tempo);
    const text = printMml([note("a", rat(0), rat(1, 4)), note("b", rat(1, 4), rat(1, 4))], { tempo: [{ at: rat(1, 5), bpm: 100 }], profile: PC_PROFILE }).text;
    expect(parseMml(text, { lengths: PC }).tempo).toEqual([{ at: tick(77), bpm: 100 }]);
    expect(tempo[2]!.at).toEqual(rat(1, 5));
  });

  it("2-9 모바일 c4r1t120, 원문 시작 1/5 → PC: 이름표만 바뀌고 트랙은 그대로, 게임 글 끝은 557/384 (원문 끝 29/20의 게임 모양)", () => {
    const s = song([textTrack("a", "c4r1t120", "mobile", rat(1, 5))], "mobile");
    const r = songProfileChange(s, "pc");
    expect(r.song.tracks[0]).toBe(s.tracks[0]);
    expect(trackEnd(r.song.tracks[0]!, PC)).toEqual(tick(557));
    expect(parseMml(firstText(r.song), { lengths: PC }).end).toEqual(tick(557));
  });

  it("2-10 쉼표만 있는 트랙 r1r1t120 → PC: 원문과 끝 그대로", () => {
    const s = song([textTrack("a", "r1r1t120", "mobile")], "mobile");
    const r = songProfileChange(s, "pc");
    expect(r.song.tracks[0]).toBe(s.tracks[0]);
    expect(trackEnd(r.song.tracks[0]!, PC)).toEqual(rat(2));
  });

  it("2-11 l5ccccc → PC: 음 그대로(1/5 다섯), 글은 77·77·76·77·77틱, 끝 1. 2-12 다시 모바일: 곡이 처음과 같다", () => {
    const s = song([textTrack("a", "l5ccccc", "mobile")], "mobile");
    const pc = songProfileChange(s, "pc");
    expect(pc.song.tracks[0]).toBe(s.tracks[0]);
    const read = parseMml(firstText(pc.song), { lengths: PC });
    expect(mergeTies(read.notes).map((n) => ticksOf(n.dur))).toEqual([77, 77, 76, 77, 77]);
    expect(read.end).toEqual(rat(1));
    const back = songProfileChange(pc.song, "mobile").song;
    expect(back).toEqual(s);
    expect(back.tracks[0]).toBe(s.tracks[0]);
  });

  it("2-13 2-9 왕복: 끝은 정확히 29/20, 원문 글자 그대로", () => {
    const s = song([textTrack("a", "c4r1t120", "mobile", rat(1, 5))], "mobile");
    const back = songProfileChange(songProfileChange(s, "pc").song, "mobile").song;
    expect(back).toEqual(s);
    expect(trackEnd(back.tracks[0]!, MOBILE_PROFILE.length)).toEqual(rat(29, 20));
  });

  it("2-14 짧은 음 때문에 글로 정확히 쓸 수 없는 트랙 + 끝 쉼표 → PC: 곡은 그대로, 곡 점검에 짧은 음이 적힌다", () => {
    // 1/192(2틱) 음은 PC 글로 쓸 수 없다 (가장 짧은 l64가 6틱)
    const t = textTrack("a", "c5c192c4r1t120", "mobile");
    const r = songProfileChange(song([t], "mobile"), "pc");
    expect(r.song.tracks[0]).toBe(t);
    expect(gameNotes(t.notes, PC).issues.map((i) => i.kind)).toContain("short-note");
  });

  it("2-15 PC를 고르고 가져온 5잇단(정확한 분수)도 곡은 1/20 다섯, 내보낸 글 끝 96틱", () => {
    const s = song([track("a", quintuplet())]);
    expect(s.tracks[0]!.notes[1]!.dur).toEqual(rat(1, 20));
    expect(parseMml(firstText(s), { lengths: PC }).end).toEqual(tick(96));
  });

  it("2-17 PC 곡 트랙 글에서 음 하나 높이만 고치면 그 음만 바뀌고 나머지는 정확한 자리 그대로 (readEdit)", () => {
    const s = song([track("a", quintuplet())]);
    const text = firstText(s);
    const edited = text.replace(/c(?=19cc$)/, "d");
    expect(edited).not.toBe(text);
    const out = setTrackText("a", edited).apply(s).tracks[0]!.notes;
    expect(out.map((n) => n.dur)).toEqual(quintuplet().map((n) => n.dur));
    expect(out.map((n) => n.start)).toEqual(quintuplet().map((n) => n.start));
    expect(out.map((n) => n.pitch)).toEqual([60, 60, 62, 60, 60]);
  });

  it("2-18 길이 숫자 하나를 고치면 그 음만 글 값, 뒤 음은 늘어난 만큼(5틱)만 밀리고 길이는 분수 그대로, 앞 음은 그대로", () => {
    const s = song([track("a", quintuplet())]);
    // l20ccc19cc → l20cc16c19cc: 둘째 음을 16분(24틱)으로
    const out = setTrackText("a", "l20cc16c19cc").apply(s).tracks[0]!.notes;
    const q = quintuplet();
    expect(out[0]).toEqual(q[0]);
    // 손댄 음: 앞 음의 정확한 끝에서 뒤 음의 정확한 시작까지
    expect(out[1]!.start).toEqual(rat(1, 20));
    expect(out[2]!.start).toEqual(add(rat(1, 10), tick(5)));
    expect(out[1]!.dur).toEqual(sub(out[2]!.start, rat(1, 20)));
    expect(out.slice(2).map((n) => n.dur)).toEqual(q.slice(2).map((n) => n.dur));
    expect(out.slice(2).map((n) => n.id)).toEqual(q.slice(2).map((n) => n.id));
  });

  it("2-21 잠근 트랙도 음은 그대로 (게임 바꾸기는 음을 옮기지 않는다)", () => {
    const s = song([track("a", quintuplet()), textTrack("b", "l5ccccc", "mobile")], "mobile");
    const r = songProfileChange(s, "pc");
    r.song.tracks.forEach((t, k) => expect(t.notes).toBe(s.tracks[k]!.notes));
  });

  it("2-22 게임 바꾸기는 실행 취소 한 칸이고, 되돌리면 원문 표기까지 그대로, 다시 실행도 같다", () => {
    const s = song([textTrack("a", "l5c c c c c ; 주석", "mobile")], "mobile");
    const h = new History(s);
    const after = h.run(setSongProfile("pc"));
    expect(songProfile(after).id).toBe("pc");
    expect(h.undo()).toBe(s);
    expect(h.redo()).toEqual(after);
    expect(songProfileChange(s, "mobile").song).toBe(s);
    expect(songProfileChange(s, "nope").song).toBe(s);
  });

  it("2-23 모르는 게임 이름의 곡은 모바일 셈으로 본다", () => {
    expect(songProfile(song([], "nope")).id).toBe("mobile");
  });

  it("게임 바꾸기는 원문을 건드리지 않는다: 셈이 다른 원문(l20ccccc)은 PC에서 곡에서 쓴 글(l20ccc19cc)로 보인다", () => {
    const s = song([textTrack("a", "l4cdef", "mobile"), textTrack("b", "l20ccccc", "mobile")], "mobile");
    const r = songProfileChange(s, "pc");
    r.song.tracks.forEach((t, k) => expect(t).toBe(s.tracks[k]));
    expect(firstText({ ...r.song, tracks: [r.song.tracks[1]!] })).toBe("l20v8ccc19cc");
  });

  it("gameAt: 한가운데는 뒤쪽, 틱 없는 한도는 그대로", () => {
    expect(gameAt(rat(1, 768), PC)).toEqual(tick(1));
    expect(gameAt(rat(1, 5), MOBILE_PROFILE.length)).toEqual(rat(1, 5));
    expect(withTicks(MOBILE_PROFILE.length).ticks).toEqual(PC.ticks);
  });
});

describe("PC 프로필", () => {
  it("길이 셈만 다르고(384틱 내림), 재지 않은 값은 실측 전으로 적혀 있다", () => {
    expect(PC.ticks).toEqual({ perWhole: 384, rounding: "floor" });
    expect(PC_PROFILE.pending.map((p) => p.key)).toEqual(expect.arrayContaining(["lengthTicks", "borrowedMeasurements"]));
    expect(songProfile(song([]))).toBe(PC_PROFILE);
  });

  it("PC 곡에서는 어긋난 길이 찾기를 하지 않는다 (잇단음을 일부러 틱으로 나눈 글)", () => {
    expect(findOffgrid(song([textTrack("a", "l20ccc19cc", "pc")]))).toEqual([]);
  });

  it("PC ↔ 노래 파트 제외는 셈이 같아 원문과 음을 그대로 둔다", () => {
    const s = song([textTrack("a", "l20ccc19cc", "pc")]);
    const r = songProfileChange(s, "pc-nosong");
    expect(r.song.tracks[0]).toBe(s.tracks[0]);
  });
});
