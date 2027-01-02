import { cmp, MOBILE_PROFILE, positionToSeconds, rat, type Rat, type Song, type TempoEvent } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { chordsPerScore, gamePaste, gameScores, measureTracks, padScore, parseMml, parseTrackText, pasteTempoChoices, sheetEnd, splitSong, textMatches } from "../src/index.js";

/** 악보마다 트랙 글 목록으로 곡을 만든다. 템포는 곡에만 둔다 */
function songOf(scores: readonly (readonly string[])[], tempo: readonly TempoEvent[] = [{ at: rat(0), bpm: 120 }], instrument = "piano"): Song {
  return {
    meta: { title: "", author: "" },
    game: "mobile",
    timeSig: [],
    tempo: [...tempo],
    markers: [],
    players: scores.map((_, p) => ({ id: `p${p}`, name: `p${p}`, instrument: { canonical: instrument } })),
    tracks: scores.flatMap((tracks, p) => tracks.map((text, k) => ({ id: `p${p}t${k}`, name: "", playerId: `p${p}`, mute: false, solo: false, notes: parseTrackText(`p${p}t${k}`, { text }).notes }))),
  } as unknown as Song;
}
const profile = MOBILE_PROFILE;
const channels = (text: string) => text.replace(/^MML@/, "").replace(/;$/, "").split(",").map((x) => parseMml(x, { lengths: profile.length }));
/** 붙여넣는 글 하나가 게임에서 처음으로 돌아가는 자리와 시각 */
function loop(text: string): { end: Rat; seconds: number } {
  const all = channels(text);
  const end = all.reduce<Rat>((m, c) => (cmp(c.gameEnd, m) > 0 ? c.gameEnd : m), rat(0));
  return { end, seconds: positionToSeconds(all.flatMap((c) => c.tempo).sort((a, b) => cmp(a.at, b.at)), end) };
}
const scoresOf = (song: Song) => gameScores(song, chordsPerScore(song, profile), 6, 2400);
const pasteOf = (song: Song, ids: readonly string[], tempo = true) => gamePaste(song, ids, chordsPerScore(song, profile), 6, { tempo, charLimit: 2400 });

describe("합주 악보 끝 길이 맞추기", () => {
  it("짧은 악보도 가장 긴 악보와 같은 자리에서 반복한다", () => {
    const song = songOf([["l1cdef"], ["l1cd", "l1e"], ["l4c"]]);
    for (const s of scoresOf(song)) expect(loop(s.text).end).toEqual(rat(4));
    const paste = pasteOf(song, ["p2t0"]);
    expect(loop(paste.text).end).toEqual(rat(4));
    expect(paste.filled).toBe(true);
    expect(pasteOf(song, ["p0t0"]).filled).toBe(false);
  });

  it("짧은 악보가 끝난 뒤의 템포도 적어 시각까지 같다", () => {
    const song = songOf([["l1cdefga"], ["l1cd"], ["l4c"]], [{ at: rat(0), bpm: 100 }, { at: rat(3), bpm: 60 }, { at: rat(5), bpm: 180 }]);
    const want = positionToSeconds(song.tempo, rat(6));
    for (const s of scoresOf(song)) expect(loop(s.text).seconds).toBeCloseTo(want, 9);
    for (const id of ["p1t0", "p2t0"]) expect(loop(pasteOf(song, [id]).text).seconds).toBeCloseTo(want, 9);
    // 템포 없이 복사해도 길이는 같다
    expect(loop(pasteOf(song, ["p1t0"], false).text).end).toEqual(rat(6));
  });

  it("내보내기 창과 글자 수 계산이 같은 글을 쓴다", () => {
    const song = songOf([["l1cdef"], ["l1cd", "l1e"]], [{ at: rat(0), bpm: 100 }, { at: rat(3), bpm: 60 }]);
    const score = scoresOf(song)[1]!;
    expect(pasteOf(song, ["p1t0", "p1t1"]).text).toBe(score.text);
    const alone = measureTracks(song, profile, new Set(["p1"]));
    for (const x of score.texts) expect(alone.get(x.trackId)!.text).toBe(x.text);
  });

  it("음은 그대로이고, 길이가 같은 악보와 악보 하나인 곡의 글은 바뀌지 않는다", () => {
    const song = songOf([["l1cd"], ["l1ef"]]);
    for (const s of scoresOf(song)) expect(s.text).not.toMatch(/[rt]/);
    const short = songOf([["l1cdef"], ["l4c12d12e12"]]);
    const notes = channels(scoresOf(short)[1]!.text)[0]!.notes;
    expect(notes.map((n) => [n.start, n.dur, n.pitch])).toEqual(short.tracks[1]!.notes.map((n) => [n.start, n.dur, n.pitch]));
  });

  it("음이 없는 악보는 채우지 않는다", () => {
    expect(scoresOf(songOf([["l1cdef"], [""]]))[1]!.text).toBe("MML@;");
  });

  it("한도 안에서 정확히 채울 수 있는 트랙에 붙인다", () => {
    const song = songOf([["l1cd"], ["l12ccccc", "l4c"]]);
    expect(loop(scoresOf(song)[1]!.text).end).toEqual(rat(2));
  });

  it("오르골을 둘로 나눠도, 악보마다 셋잇단에서 끝나도 모두 같은 때에 돌아간다", () => {
    const song = songOf([["l12cde", "l1c", "l1d", "l1e", "l1f", "l12ccccc"], ["l1cd", "l12c"], ["l24c"]], undefined, "music box");
    for (const s of scoresOf(song)) expect(loop(s.text).end).toEqual(rat(2));
  });

  it("짧은 악보가 곡 끝까지 정확히 채울 수 없으면 모두 조금 뒤에서 함께 끝난다", () => {
    // 3/64 - 2/48 = 1/192은 쉼표로 쓸 수 없다
    const song = songOf([["l64ccc"], ["l48cc"]]);
    const ends = scoresOf(song).map((s) => loop(s.text).end);
    expect(ends).toEqual([rat(1, 16), rat(1, 16)]);
    expect(splitSong(song, profile).parts[0]!.lossy).toEqual([]);
  });

  it("정확히 채울 수 있는 글이 한도를 넘으면 짧게 끝내지 않고 그 글에 채워 넘침이 보이게 한다 (Codex #670)", () => {
    // 같은 끝(3/64)까지 l48cc는 1/192가 모자라 쓸 수 없고 c64는 쓸 수 있지만 한도(9자)를 넘는다
    const padded = padScore(["l48cc", "c64"], rat(3, 64), 120, profile.length, undefined, 9);
    expect(padded[0]).toBe("l48cc");
    expect(padded[1]!.length).toBeGreaterThan(9);
    expect(parseMml(padded[1]!, { lengths: profile.length }).gameEnd).toEqual(rat(3, 64));
  });

  it("악보의 일부 트랙만 골라 복사해도 같은 때에 끝난다 (Codex #670)", () => {
    const song = songOf([["l64ccc"], ["l48cc", "c64"], ["l32c", "l12c"]]);
    for (const t of song.tracks) {
      const paste = pasteOf(song, [t.id]);
      expect(loop(paste.text).end, t.id).toEqual(sheetEnd(song));
      expect(paste.short, t.id).toBe(false);
    }
  });

  it("이미 함께 끝나는 곡에서 고른 트랙이 끝에 닿지 못하면 채웠다고 하지 않고 알린다 (Codex #670)", () => {
    const song = songOf([["l64ccc", "l48cc"]]);
    expect(sheetEnd(song)).toEqual(rat(3, 64));
    const paste = pasteOf(song, ["p0t1"]);
    expect([paste.filled, paste.short]).toEqual([false, true]);
    const whole = pasteOf(song, ["p0t0", "p0t1"]);
    expect([whole.filled, whole.short]).toEqual([false, false]);
  });

  it("무작위 합주곡: 모든 악보의 끝과 시각이 같고 음은 그대로다", () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const lengths = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];
    for (let k = 0; k < 150; k++) {
      const scores = Array.from({ length: 2 + next(3) }, () => Array.from({ length: 1 + next(3) }, () => Array.from({ length: 1 + next(9) }, () => `${"cdefgabr"[next(8)]}${lengths[next(lengths.length)]}`).join("") + "c4"));
      const song = songOf(scores, [{ at: rat(0), bpm: 90 + next(60) }, { at: rat(1 + next(3), 2), bpm: 60 + next(90) }, { at: rat(3 + next(4)), bpm: 150 }]);
      const out = scoresOf(song);
      const loops = out.map((s) => loop(s.text));
      for (const l of loops) expect(l.end, JSON.stringify(scores)).toEqual(loops[0]!.end);
      // 템포를 음 경계로 옮겨 적은 악보(moved)는 전부터 시각이 조금 다르다. 음 끝에서 정확히 쓸 수 없는 자리의 템포는 가장 가까운 앞 자리에 적혀 드물게 10 ms쯤 어긋난다
      const exact = loops.filter((_, i) => out[i]!.moved.length === 0);
      for (const l of exact) expect(Math.abs(l.seconds - exact[0]!.seconds), JSON.stringify(scores)).toBeLessThan(0.02);
      for (const t of song.tracks) {
        const paste = pasteOf(song, [t.id]);
        if (!paste.short) expect(loop(paste.text).end, JSON.stringify(scores)).toEqual(loops[0]!.end);
      }
      for (const s of out) for (const x of s.texts) {
        const want = song.tracks.find((t) => t.id === x.trackId)!.notes;
        expect(textMatches(parseMml(x.text, { lengths: profile.length }).notes, want, profile.length)).toBe(true);
      }
    }
  });

  it("악보책의 마지막 권도 연주자마다 길이가 같다", () => {
    const long = "l64" + "cdefgab<cdefgab>".repeat(170);
    const song = songOf([[long], [long.slice(0, 900)], ["l1c"]], [{ at: rat(0), bpm: 130 }, { at: rat(25), bpm: 90 }]);
    const { parts } = splitSong(song, profile);
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      const ends = part.texts.map((x) => loop(`MML@${x.text};`));
      for (const e of ends) {
        expect(e.end).toEqual(ends[0]!.end);
        expect(e.seconds).toBeCloseTo(ends[0]!.seconds, 9);
      }
      expect(part.lossy).toEqual([]);
    }
  });

  it("짧은 악보에 적힌 템포가 곡 템포와 같으면 섞였다고 보지 않는다", () => {
    const song = songOf([["l1cdef"], ["l1cd"]], [{ at: rat(0), bpm: 100 }, { at: rat(3), bpm: 60 }]);
    const own = { ...song, tracks: song.tracks.map((t) => (t.id === "p1t0" ? { ...t, mml: { text: "t100l1cd" } } : t)) } as Song;
    expect(pasteTempoChoices(own, own.tracks.map((t) => t.id), chordsPerScore(own, profile))).toEqual([]);
    expect(sheetEnd(own)).toEqual(rat(4));
  });
});
