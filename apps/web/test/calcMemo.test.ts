import { describe, expect, it } from "vitest";
import { buildSchedule } from "@mmlce/audio";
import { add, emptySong, rat, songProfile, volumeBars, ZERO, type Note, type Player, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { deleteBars, gameScores, insertTime, optimizeMml, printedTrackText, setTempoAt, setTrackNotes, trackSource } from "@mmlce/mml";
import { analyzeSong } from "../src/lib/analysis";
import { peakPolyphony, soundingAt } from "../src/lib/scores";

/**
 * 앞서 셈한 것을 다시 쓰는 곳(화면 MML 글, 동시발음, 음량 막대)이 처음부터 셈한 것과 똑같은지.
 * 기억은 곡·음 목록 객체에 붙으므로, 깊은 복사본은 늘 기억 없이 처음부터 셈한다 = 기억을 두기 전의 결과다.
 * 고치기를 이어 가며(되돌리기처럼 옛 곡으로 돌아가기 포함) 걸음마다 견준다
 */

/** 씨앗이 같으면 늘 같은 수열 (실패를 다시 볼 수 있게) */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const players: Player[] = [
  { id: "p1", name: "피아노", instrument: { canonical: "piano" } },
  { id: "p2", name: "플루트", instrument: { canonical: "flute" } },
  { id: "p3", name: "류트", instrument: { canonical: "lute" } },
];
const LENGTHS: readonly Rat[] = [rat(1, 4), rat(1, 8), rat(1, 16), rat(1, 12), rat(3, 16), rat(1, 24), rat(3, 8), rat(1, 2), rat(5, 16)];

function randomSong(next: () => number, tracks: number, notes: number): Song {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const made = Array.from({ length: tracks }, (_, k): Track => {
    const list: Note[] = [];
    let at: Rat = ZERO;
    for (let i = 0; i < notes; i++) {
      if (next() < 0.2) at = add(at, pick(LENGTHS));
      const dur = pick(LENGTHS);
      list.push({ id: `t${k}.${i}`, start: at, dur, pitch: 48 + Math.floor(next() * 36), vol: Math.floor(next() * 16), tie: next() < 0.15 ? "next" : "none" });
      at = add(at, dur);
    }
    return { id: `t${k}`, playerId: players[k % players.length]!.id, name: `트랙${k}`, color: "#000", role: "free", mute: false, solo: false, notes: list, spelling: {} };
  });
  const tempo: TempoEvent[] = [{ at: ZERO, bpm: 100 + Math.floor(next() * 80) }];
  for (let k = 1; k < 5; k++) tempo.push({ at: rat(k * 3 + Math.floor(next() * 3), 1), bpm: 60 + Math.floor(next() * 120) });
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks: made, tempo };
}

/** 고치기 하나: 음, 템포, 마디, 음소거, 이름, 게임, 주석 */
function randomEdit(song: Song, next: () => number): Song {
  const k = Math.floor(next() * song.tracks.length);
  const track = song.tracks[k]!;
  const withTrack = (change: Partial<Track>): Song => ({ ...song, tracks: song.tracks.map((t, i) => (i === k ? { ...t, ...change } : t)) });
  const way = Math.floor(next() * 9);
  if (way <= 2 && track.notes.length > 0) {
    const i = Math.floor(next() * track.notes.length);
    const change: Partial<Note> = way === 0 ? { pitch: 48 + Math.floor(next() * 36) } : way === 1 ? { vol: Math.floor(next() * 16) } : { tie: track.notes[i]!.tie === "next" ? "none" : "next" };
    return setTrackNotes(track.id, track.notes.map((n, j) => (j === i ? { ...n, ...change } : n))).apply(song);
  }
  if (way === 3) return setTempoAt(rat(Math.floor(next() * 40), 4), 60 + Math.floor(next() * 120)).apply(song);
  if (way === 4) return insertTime(rat(Math.floor(next() * 6), 1), rat(1)).apply(song);
  if (way === 5) return deleteBars([[2, 2]]).apply(song);
  if (way === 6) return withTrack({ mute: !track.mute });
  if (way === 7) return { ...song, meta: { ...song.meta, profileId: song.meta.profileId === "pc" ? "mobile" : "pc" } };
  return withTrack({ name: `${track.name}'`, comments: [{ kind: "comment", at: ZERO, text: " 메모 " }] });
}

/** 화면·내보내기 글, 곡 검사, 재생 일정, 화면에 보이는 수까지 한 번에 */
function results(song: Song) {
  const profile = songProfile(song);
  return {
    printed: song.tracks.map((t) => printedTrackText(song, t)),
    source: song.tracks.map((t) => trackSource(song, t)),
    game: gameScores(song, 6).map((s) => s.text),
    check: analyzeSong(song, profile, { fastRunDrop: true }),
    schedule: buildSchedule(song, profile),
    peak: peakPolyphony(song),
    sounding: Array.from({ length: 60 }, (_, i) => soundingAt(song, i / 7)),
    bars: song.tracks.map((t) => volumeBars(t.notes, true)),
  };
}

describe("셈 기억: 처음부터 셈한 것과 같다", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`무작위 곡 ${seed}: 고치기 40번`, () => {
      const next = random(seed);
      const past = [randomSong(next, 3 + (seed % 4), 24)];
      let song = past[0]!;
      for (let step = 0; step < 40; step++) {
        // 가끔 옛 곡으로 돌아간다 (되돌리기)
        song = next() < 0.2 ? past[Math.floor(next() * past.length)]! : randomEdit(song, next);
        past.push(song);
        expect(results(song), `씨앗 ${seed}, 걸음 ${step}`).toEqual(results(structuredClone(song)));
      }
    });
  }

  it("큰 곡(18트랙 5,400음): 고치기 6번", () => {
    const next = random(99);
    let song = randomSong(next, 18, 300);
    results(song);
    for (let step = 0; step < 6; step++) {
      song = randomEdit(song, next);
      expect(results(song), `걸음 ${step}`).toEqual(results(structuredClone(song)));
    }
  }, 60_000);

  it("화면 글은 그 템포로 바로 쓴 출력기 글이다", () => {
    const song = { ...randomSong(random(7), 1, 40), tempo: [{ at: ZERO, bpm: 133 }] };
    const track = song.tracks[0]!;
    const direct = optimizeMml(track.notes, { tempo: song.tempo, profile: songProfile(song) }).text;
    expect(printedTrackText(song, track).text).toBe(direct);
    expect(printedTrackText(song, track).text).toBe(direct);
    const faster = { ...song, tempo: [{ at: ZERO, bpm: 134 }] };
    expect(printedTrackText(faster, track).text).toBe(direct.replace("t133", "t134"));
  });
});

describe("셈 기억: 고치지 않은 트랙은 다시 셈하지 않는다", () => {
  it("한 트랙을 고쳐도 다른 트랙은 앞서 쓴 결과 그대로다", () => {
    const song = randomSong(random(11), 4, 30);
    const last = song.tracks[3]!;
    const before = printedTrackText(song, last).diagnostics;
    const first = song.tracks[0]!;
    const edited = setTrackNotes(first.id, first.notes.map((n, i) => (i === 0 ? { ...n, pitch: n.pitch + 1 } : n))).apply(song);
    expect(printedTrackText(edited, edited.tracks[3]!).diagnostics).toBe(before);
    expect(volumeBars(last.notes, true)).toBe(volumeBars(edited.tracks[3]!.notes, true));
  });
});
