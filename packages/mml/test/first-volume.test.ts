import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, PC_PROFILE, type Player, type Song, type Track } from "@mmlce/core";
import { compactSong, distributeSong, gameChars, gamePaste, gameScores, mergeTies, optimizeMml, parseMml, parseTrackText, playerScores, printMml, songChordsPerScore, splitParts, splitSong, textMatches } from "../src/index.js";

/**
 * 게임은 v를 적지 않은 트랙을 v15로 친다 (모바일 피아노 1~3번 트랙, 2027-01-01 실측. 반복할 때도 같다).
 * 그래서 게임에 넣는 글은 어느 길로 나가든 트랙의 첫 음 앞에 v가 있어야 한다.
 */

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const box: Player = { id: "p2", name: "오르골", instrument: { canonical: "music-box" } };

function track(id: string, text: string, keep: boolean, playerId = "p1", profile = MOBILE_PROFILE): Track {
  const { notes } = parseTrackText(id, { text }, profile.length);
  return { id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {}, ...(keep ? { mml: { text, ...(profile.length.ticks ? { count: profile.length.ticks.perWhole } : {}) } } : {}) };
}

/** 첫 음 앞에 v가 없는 채널들 */
function bare(text: string, profile = MOBILE_PROFILE): string[] {
  return text
    .replace(/^MML@|;$/g, "")
    .split(",")
    .filter((channel) => {
      const p = parseMml(channel, { lengths: profile.length });
      return p.notes.length > 0 && !p.values.some((v) => v.kind === "volume" && v.span[0] < p.notes[0]!.span[0]);
    });
}

// v8로 시작하는 글, v 없는 글, 쉼표로 시작하는 글, 뒤에서 v를 바꾸는 글, 처음이 &로 이어진 글, 쉼표뿐인 글, n 명령
const TEXTS = ["v8l8cdefgab>c", "l8cdefgab>c", "/* 머리 */ r1 t120 c4 d4", "r2c4v12d4v8e4", "c4&c8d+8&e4r4", "r1r1", "l8n48n50n52c", "v8c4v8d4v8e4v10f4", "o2v12c1", "v0c4v8d2"];

function songOf(keep: boolean, profile = MOBILE_PROFILE, texts = TEXTS): Song {
  const tracks = [...texts.slice(0, 6).map((t, k) => track(`a${k}`, t, keep, "p1", profile)), ...texts.slice(6).map((t, k) => track(`b${k}`, t, keep, "p2", profile))];
  return { ...emptySong({ title: "", author: "", profileId: profile.id }), players: [piano, box], tracks, tempo: [{ at: { n: 0, d: 1 }, bpm: 150 }, { at: { n: 1, d: 2 }, bpm: 90 }] };
}

describe("게임에 넣는 글은 트랙 첫 음에 v를 적는다", () => {
  for (const profile of [MOBILE_PROFILE, PC_PROFILE])
    for (const keep of [false, true]) {
      it(`${profile.id}, 원문 ${keep ? "있음" : "없음"}: 악보 복사, 골라 복사, 악보책, 글자 수 줄이기, 분산`, () => {
        const s = songOf(keep, profile);
        const chords = songChordsPerScore(s);
        const limit = profile.charLimitPerScore;
        const scores = gameScores(s, chords, profile.maxChordsPerPlayer, limit);
        for (const x of scores) expect(bare(x.text, profile)).toEqual([]);
        for (const ids of [["a1"], ["a1", "a2", "b0"], ["b0", "b1", "b2"]]) expect(bare(gamePaste(s, ids, chords, profile.maxChordsPerPlayer, { tempo: true }).text, profile)).toEqual([]);
        for (const part of splitSong(s, { ...profile, charLimitPerScore: 34 }).parts) for (const x of playerScores(s, part.texts, chords, profile.maxChordsPerPlayer, part.tempoTracks, profile)) expect(bare(x.text, profile)).toEqual([]);
        for (const command of [compactSong(profile), distributeSong(profile)]) for (const x of gameScores(command.apply(s), chords)) expect(bare(x.text, profile)).toEqual([]);
        // 글자 수는 v까지 든 글의 길이다
        const { counts } = gameChars(s, chords, profile.maxChordsPerPlayer, limit);
        for (const x of scores.flatMap((y) => y.texts)) expect(counts.get(x.trackId)).toBe(x.text.length);
        // 소리는 그대로 (PC는 높이가 다른 &를 적지 않으므로 모바일만 견준다)
        if (profile === MOBILE_PROFILE) for (const x of scores.flatMap((y) => y.texts)) expect(textMatches(parseMml(x.text, { lengths: profile.length }).notes, mergeTies(s.tracks.find((t) => t.id === x.trackId)!.notes, profile.length), profile.length)).toBe(true);
      });
    }

  it("마비노기 악보집: 파트의 첫 장에 v가 있다", () => {
    const s = songOf(false, PC_PROFILE, ["cdef".repeat(400), "v8" + "efga".repeat(300)]);
    const split = splitParts(s, PC_PROFILE);
    expect(split.books.length).toBeGreaterThan(0);
    for (const book of split.books) expect(bare(book.scrolls[0]!.text, PC_PROFILE)).toEqual([]);
  });

  it("음이 겹쳐 화면의 글을 그대로 쓰는 트랙도 적는다", () => {
    const t = track("a", "l8cdef", true);
    const s = { ...songOf(false), tracks: [{ ...t, notes: [...t.notes, { ...t.notes[0]!, id: "x", pitch: 72 }] }] };
    const [score] = gameScores(s, 6);
    expect(score!.asIs).toEqual(["a"]);
    expect(bare(score!.text)).toEqual([]);
  });

  it("글자 수가 한도에 꼭 맞던 트랙은 v8 두 글자만큼 늘어 악보책으로 나뉜다", () => {
    const at = (notes: number) => ({ ...songOf(false), players: [piano], tracks: [track("a", "c".repeat(notes), false)], tempo: [] });
    expect(splitSong(at(2398), MOBILE_PROFILE).parts.length).toBe(1);
    const over = splitSong(at(2399), MOBILE_PROFILE);
    expect(over.parts.length).toBe(2);
    for (const p of over.parts) for (const x of p.texts) expect(x.text.length).toBeLessThanOrEqual(2400);
  });

  it("앞 글의 v를 넘겨주면(이어 쓰는 글) 같은 v는 다시 적지 않는다", () => {
    const notes = parseMml("v8cd").notes;
    expect(optimizeMml(notes).text).toBe("v8cd");
    expect(optimizeMml(notes, { volume: 8 }).text).toBe("cd");
    expect(printMml(notes, { volume: 10 }).text).toBe("v8cd");
  });
});
