import { describe, expect, it } from "vitest";
import { chordName, chordRoman, jazzSeventh, rat, suggestChords, type KeyEvent, type Note, type TimeSigEvent } from "../src/index.js";

/** "음높이:박" 글로 적은 멜로디 (c4=60, r = 쉼) */
const STEP: Readonly<Record<string, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function tune(text: string): { notes: Note[]; beats: number } {
  let at = 0;
  const notes: Note[] = [];
  for (const [i, word] of text.trim().split(/\s+/).entries()) {
    const m = /^([a-gr])([#b]?)(\d?):(\d+(?:\.\d+)?)$/.exec(word);
    if (!m) throw new Error(word);
    const len = Number(m[4]);
    const r = (x: number) => rat(Math.round(x * 4), 16);
    if (m[1] !== "r") notes.push({ id: `m${i}`, start: r(at), dur: r(len), pitch: (Number(m[3]) + 1) * 12 + STEP[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0), vol: 12, tie: "none" });
    at += len;
  }
  return { notes, beats: at };
}

interface Song {
  readonly name: string;
  readonly beats: number;
  readonly key: "C" | "Am";
  readonly melody: string;
  /** 마디마다 손으로 붙인 화음. 그 마디에 쓸 수 있는 것을 |로 적는다 (마디 안에서 화음이 바뀌는 곡은 두 화음 모두) */
  readonly chart: string;
}

// 권리가 끝난 멜로디 (모두 1900년 이전 또는 전래 곡)를 C장조나 A단조로 옮겨 적고, 화음은 손으로 붙였다
const SONGS: readonly Song[] = [
  { name: "환희의 송가", beats: 4, key: "C", chart: "CM7|C6 G7|Dm7 CM7|C6|Am7 G7 CM7|C6 G7|Dm7 CM7|C6|Am7 CM7|C6", melody: "e4:1 e4:1 f4:1 g4:1 g4:1 f4:1 e4:1 d4:1 c4:1 c4:1 d4:1 e4:1 e4:1.5 d4:0.5 d4:2 e4:1 e4:1 f4:1 g4:1 g4:1 f4:1 e4:1 d4:1 c4:1 c4:1 d4:1 e4:1 d4:1.5 c4:0.5 c4:2" },
  { name: "반짝반짝 작은 별", beats: 4, key: "C", chart: "CM7|C6 CM7|C6|FM7|Am7 CM7|C6|FM7|Dm7 CM7|C6|G7|Dm7 CM7|C6|FM7|Dm7 CM7|C6|G7|Dm7 CM7|C6|FM7|Dm7 CM7|C6|G7|Dm7", melody: "c4:1 c4:1 g4:1 g4:1 a4:1 a4:1 g4:2 f4:1 f4:1 e4:1 e4:1 d4:1 d4:1 c4:2 g4:1 g4:1 f4:1 f4:1 e4:1 e4:1 d4:2 g4:1 g4:1 f4:1 f4:1 e4:1 e4:1 d4:2" },
  { name: "런던 다리", beats: 4, key: "C", chart: "CM7|C6 CM7|C6 G7|Dm7 CM7|C6 CM7|C6 CM7|C6 G7|Dm7 CM7|C6|Am7", melody: "g4:1.5 a4:0.5 g4:1 f4:1 e4:1 f4:1 g4:2 d4:1 e4:1 f4:2 e4:1 f4:1 g4:2 g4:1.5 a4:0.5 g4:1 f4:1 e4:1 f4:1 g4:2 d4:2 g4:2 e4:1 c4:3" },
  { name: "고요한 밤", beats: 3, key: "C", chart: "CM7|C6 CM7|C6|Am7 CM7|C6 CM7|C6|Am7 G7|Dm7 G7 CM7|C6 CM7|C6", melody: "g4:1.5 a4:0.5 g4:1 e4:3 g4:1.5 a4:0.5 g4:1 e4:3 d5:2 d5:1 b4:3 c5:2 c5:1 g4:3" },
  { name: "올드 랭 사인", beats: 4, key: "C", chart: "CM7|C6|Am7 G7|Dm7 CM7|C6 FM7|Dm7 CM7|C6|Am7 G7|Dm7 FM7|Dm7|Am7|G7 CM7|C6", melody: "c4:1.5 c4:0.5 c4:1 e4:1 d4:1.5 c4:0.5 d4:1 e4:1 c4:1.5 c4:0.5 e4:1 g4:1 a4:3 a4:1 g4:1.5 e4:0.5 e4:1 c4:1 d4:1.5 c4:0.5 d4:1 e4:1 c4:1.5 a3:0.5 a3:1 g3:1 c4:4" },
  { name: "메리의 어린 양", beats: 4, key: "C", chart: "CM7|C6 CM7|C6 G7|Dm7 CM7|C6 CM7|C6 CM7|C6 G7|Dm7 CM7|C6", melody: "e4:1 d4:1 c4:1 d4:1 e4:1 e4:1 e4:2 d4:1 d4:1 d4:2 e4:1 g4:1 g4:2 e4:1 d4:1 c4:1 d4:1 e4:1 e4:1 e4:1 e4:1 d4:1 d4:1 e4:1 d4:1 c4:4" },
  { name: "징글벨", beats: 4, key: "C", chart: "CM7|C6 CM7|C6 CM7|C6 CM7|C6 FM7|Dm7 CM7|C6|FM7 G7|Dm7 G7", melody: "e4:1 e4:1 e4:2 e4:1 e4:1 e4:2 e4:1 g4:1 c4:1.5 d4:0.5 e4:4 f4:1 f4:1 f4:1.5 f4:0.5 f4:1 e4:1 e4:1 e4:1 e4:1 d4:1 d4:1 e4:1 d4:2 g4:2" },
  { name: "오 수재나", beats: 4, key: "C", chart: "CM7|C6 CM7|C6|Am7 CM7|C6 G7|Dm7 CM7|C6 CM7|C6|Am7 CM7|C6|G7 CM7|C6", melody: "c4:0.5 d4:0.5 e4:1 g4:1 g4:1 a4:1 g4:1 e4:1 c4:1 d4:0.5 e4:1 e4:1 d4:1 c4:0.5 d4:3 c4:0.5 d4:0.5 e4:1 g4:1 g4:1 a4:0.5 g4:0.5 g4:1 e4:1 c4:1 d4:1 e4:1 e4:0.5 d4:0.5 d4:1 d4:1 c4:4" },
  { name: "그린슬리브스", beats: 3, key: "Am", chart: "Am7|Am6|CM7 CM7|Am7|C6 G7 Bm7♭5|Em7|G7|E7 Am7|FM7 Am7|Am6|FM7 E7|Bm7♭5 E7", melody: "c5:2 d5:1 e5:1.5 f5:0.5 e5:1 d5:2 b4:1 g4:1.5 a4:0.5 b4:1 c5:2 a4:1 a4:1.5 g#4:0.5 a4:1 b4:2 g#4:1 e4:3" },
  { name: "세 마리 눈먼 쥐", beats: 3, key: "C", chart: "CM7|C6 CM7|C6|G7 CM7|C6 CM7|C6 G7|Em7|CM7 CM7|C6|G7 CM7|C6 CM7|C6", melody: "e4:1 d4:1 c4:1 c4:3 e4:1 d4:1 c4:1 c4:3 g4:1.5 f4:0.5 f4:1 e4:3 g4:1.5 f4:0.5 f4:1 e4:3" },
];

const sig = (beats: number): TimeSigEvent[] => [{ at: rat(0), beats, unit: 4 }];
const KEYS: Readonly<Record<Song["key"], { tonic: number; mode: "major" | "minor" }>> = { C: { tonic: 0, mode: "major" }, Am: { tonic: 9, mode: "minor" } };
const suggest = (melody: readonly Note[], beats: number, total: number, width: "easy" | "full" | "jazz", key: Song["key"] = "C") =>
  suggestChords(melody, { timeSig: sig(beats), range: [rat(0), rat(total, 4)], span: "bar", width, key: KEYS[key] });

describe("화음 폭 재즈", () => {
  const line = tune("d4:1 f4:1 a4:1 c5:1 g4:1 f4:1 d4:1 b3:1 e4:1 g4:1 b4:2");
  const of = (width: "easy" | "full" | "jazz") => suggest(line.notes, 4, line.beats, width).map((s) => chordName(s.choice!));

  it("D F A C / G F D B / E G B 멜로디는 재즈에서 Dm7 G7 CM7", () => {
    expect(of("jazz")).toEqual(["Dm7", "G7", "CM7"]);
    for (const name of of("full")) expect(["C", "Dm", "Em", "F", "G", "Am", "G7", "Bdim"]).toContain(name);
    for (const name of of("easy")) expect(["C", "F", "G"]).toContain(name);
  });

  it("열두 조에서 같은 화음 진행", () => {
    for (let k = 0; k < 12; k++) {
      const moved = line.notes.map((n) => ({ ...n, pitch: n.pitch + k }));
      const s = suggestChords(moved, { timeSig: sig(4), range: [rat(0), rat(3)], span: "bar", width: "jazz", key: { tonic: k, mode: "major" } });
      expect(s.map((c) => `${(c.choice!.root - k + 12) % 12} ${c.choice!.kind}`)).toEqual(["2 m7", "7 7", "0 M7"]);
      expect(s.map((c) => chordRoman(c.choice!, c.key))).toEqual(["ii", "V7", "I"]);
    }
  });

  it("3화음을 조 안의 7화음으로 올린다. 조 밖 화음은 그대로", () => {
    const up = (root: number, kind: "major" | "minor" | "dim") => chordName(jazzSeventh({ root, kind }, KEYS.C));
    expect([up(0, "major"), up(2, "minor"), up(7, "major"), up(11, "dim"), up(2, "major")]).toEqual(["CM7", "Dm7", "G7", "Bm7♭5", "D"]);
  });

  it("손으로 붙인 화음 표와 열에 여덟 마디 넘게 맞는다", () => {
    let hit = 0;
    let all = 0;
    const report: string[] = [];
    for (const song of SONGS) {
      const { notes, beats } = tune(song.melody);
      const chart = song.chart.split(" ").map((x) => x.split("|"));
      const got = suggest(notes, song.beats, beats, "jazz", song.key).map((s) => chordName(s.choice!));
      expect(got.length, song.name).toBe(chart.length);
      const ok = got.filter((name, i) => chart[i]!.includes(name)).length;
      hit += ok;
      all += got.length;
      report.push(`${song.name} ${ok}/${got.length}: ${got.join(" ")}`);
    }
    expect(hit / all, report.join("\n")).toBeGreaterThan(0.8);
  });
});
