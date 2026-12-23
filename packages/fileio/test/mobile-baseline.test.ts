import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emptySong, rat, type Note, type Player, type Rat, type Song, type Track } from "@mmlce/core";
import { compactSong, gameScores, optimizeMml, printMml, songChordsPerScore } from "@mmlce/mml";
import { writeMmi } from "../src/index.js";

/**
 * 모바일 출력 기준 글 (설계 묶음 4-1). PC 게임 바꾸기를 분수 저장으로 다시 만들기 전(1.1.0-beta.1)의 출력기로 떠 둔 글과
 * 지금 출력이 한 글자도 다르지 않은지 본다. 곡은 씨앗을 정한 무작위 모바일 곡이다 (잇단음·점·&·템포 바꿈·쉼표 섞음).
 * 기준 글을 다시 뜰 때만 BASELINE_WRITE=1 로 돌린다
 */
const FIXTURE = new URL("./fixtures/mobile-baseline.json", import.meta.url);
const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const LENGTHS: Rat[] = [rat(1, 4), rat(1, 8), rat(1, 16), rat(3, 16), rat(1, 2), rat(1, 12), rat(1, 20), rat(1, 6), rat(1, 28), rat(3, 8), rat(1, 5), rat(1, 64), rat(1, 1)];

function track(id: string, next: () => number, count: number): Track {
  const notes: Note[] = [];
  let at: Rat = rat(0);
  const add = (a: Rat, b: Rat) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
  for (let k = 0; k < count; k++) {
    if (next() < 0.2) at = add(at, LENGTHS[Math.floor(next() * LENGTHS.length)]!);
    const dur = LENGTHS[Math.floor(next() * LENGTHS.length)]!;
    notes.push({ id: `${id}.${k}`, start: at, dur, pitch: 48 + Math.floor(next() * 36), vol: 6 + Math.floor(next() * 7), tie: next() < 0.1 ? "next" : "none" });
    at = add(at, dur);
  }
  return { id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {} };
}

function corpus(): Song[] {
  return Array.from({ length: 30 }, (_, k) => {
    const next = random(1000 + k);
    const tracks = Array.from({ length: 1 + (k % 3) }, (_, t) => track(`t${t + 1}`, next, 10 + Math.floor(next() * 60)));
    const tempo = [{ at: rat(0), bpm: 80 + Math.floor(next() * 120) }, ...(k % 4 === 0 ? [{ at: rat(2), bpm: 150 }, { at: rat(7, 3), bpm: 100 }] : [])];
    return { ...emptySong({ title: `s${k}`, author: "", profileId: "mobile" }), players: [piano], tracks, tempo };
  });
}

function outputs(song: Song): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of song.tracks) {
    out[`${t.id}.print`] = printMml(t.notes, { tempo: song.tempo }).text;
    out[`${t.id}.opt`] = optimizeMml(t.notes, { tempo: song.tempo }).text;
  }
  out.scores = gameScores(song, songChordsPerScore(song))
    .map((s) => s.text)
    .join("\n");
  out.compact = compactSong()
    .apply(song)
    .tracks.map((t) => t.mml?.text ?? "")
    .join("\n");
  out.mmi = writeMmi(song).text;
  return out;
}

describe("모바일 출력이 그대로인지 (기준 글)", () => {
  it("무작위 모바일 곡 30개의 출력기·게임 글·글자 수 줄이기·마비꼬 저장(틱 셈 끔)이 기준 글과 같다", () => {
    const now = corpus().map(outputs);
    if (process.env.BASELINE_WRITE === "1") writeFileSync(FIXTURE, JSON.stringify(now, null, 1));
    expect(existsSync(FIXTURE)).toBe(true);
    const before = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<string, string>[];
    expect(now).toEqual(before);
  });
});
