import { describe, expect, it } from "vitest";
import { add, DEFAULT_PROFILE, emptySong, rat, ZERO, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { canWriteExactly, gamePaste, gameScores, lengthsInRange, mergeTies, optimizeMml, outsidePieces, parseMml, parseTrackText, printMml, sameSound, setTrackNotes, setTrackText, splitSong, trackSource, unwritableSpots } from "../src/index.js";

const limit = DEFAULT_PROFILE.length;
const songOf = (text: string): Song => {
  const { notes } = parseTrackText("a", { text });
  const track: Track = { id: "a", playerId: "p1", name: "a", color: "#000", role: "free", mute: false, solo: false, notes, mml: { text }, spelling: {} };
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [{ id: "p1", name: "p1", instrument: { canonical: "piano", program: 0 } }], tracks: [track], tempo: [{ at: ZERO, bpm: 120 }] };
};
/** 롤에서 고쳐 원문이 없어진 트랙 */
const rolled = ({ mml: _mml, ...track }: Track): Track => track;
/** 롤에서 마지막 음 높이를 바꾼 곡 (트랙 원문이 없어진다) */
const editLast = (song: Song): Song => {
  const notes = song.tracks[0]!.notes;
  return setTrackNotes("a", notes.map((n, k) => (k === notes.length - 1 ? { ...n, pitch: n.pitch + 2 } : n)), "").apply(song);
};
function random(seed: number) {
  let x = seed;
  return () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
}

describe("게임 길이로 쓸 수 없는 조각을 버리지 않는다", () => {
  it("128분음표가 든 트랙을 롤에서 고쳐도 화면 글에 음이 모두 남고, 그 글을 고쳐도 곡에서 빠지지 않는다", () => {
    const edited = editLast(songOf("c4r128d4e4c128d128e128f128g4"));
    expect(edited.tracks[0]!.mml).toBeUndefined();
    const text = trackSource(edited, edited.tracks[0]!).text;
    expect(sameSound(parseMml(text).notes, edited.tracks[0]!.notes)).toBe(true);
    const typed = setTrackText("a", `${text}c4`).apply(edited);
    expect(typed.tracks[0]!.notes).toHaveLength(9);
  });

  it("게임에 넣을 글은 막힌 자리를 돌려주고, 고치면 막히지 않는다", () => {
    const edited = editLast(songOf("c4r128d4e4c128d128e128f128g4"));
    const spots = unwritableSpots(edited.tracks[0]!.notes, limit);
    expect(spots.map((s) => s.kind)).toEqual(["r", "n", "n", "n", "n"]);
    expect(gameScores(edited, 6)[0]!.blocked).toEqual([{ trackId: "a", spots }]);
    expect(gamePaste(edited, ["a"], 6, 6, { tempo: true }).blocked).toEqual([{ trackId: "a", spots }]);
    expect(splitSong(edited, DEFAULT_PROFILE).parts[0]!.blocked).toEqual([{ trackId: "a", spots }]);
    const fine = editLast(songOf("c4r64d4e4c64d64e64f64g4"));
    expect(gameScores(fine, 6)[0]!.blocked).toEqual([]);
    expect(splitSong(fine, DEFAULT_PROFILE).parts[0]!.blocked).toEqual([]);
  });

  it("앞뒤와 합쳐 게임 길이가 되는 128은 막지 않고 게임 길이로 쓴다", () => {
    const tied = songOf("c64&c128r64r128d4");
    const book = splitSong(tied, DEFAULT_PROFILE).parts[0]!;
    expect(book.blocked).toEqual([]);
    expect(book.lossy).toEqual([]);
    expect(gamePaste(tied, ["a"], 6, 6, { tempo: true }).blocked).toEqual([]);
    const score = gameScores(tied, 6)[0]!;
    expect(score.blocked).toEqual([]);
    expect(lengthsInRange(score.text.slice(4, -1), limit)).toBe(true);
    expect(parseMml(score.texts[0]!.text).notes.map((n) => n.start)).toEqual([rat(0), rat(3, 64)]);
  });

  it("이은 음은 합친 길이로 쓰고, 합쳐도 못 쓰면 한 자리로 막는다", () => {
    const song = songOf("c4&c128d4");
    const only = songOf("c128&c256d4");
    for (const text of [gameScores(song, 6)[0]!.texts[0]!.text, splitSong(song, DEFAULT_PROFILE).parts[0]!.texts[0]!.text]) {
      expect(lengthsInRange(text, limit), text).toBe(true);
      expect(sameSound(parseMml(text).notes, song.tracks[0]!.notes), text).toBe(true);
    }
    expect(gameScores(song, 6)[0]!.blocked).toEqual([]);
    expect(splitSong(song, DEFAULT_PROFILE).parts[0]!).toMatchObject({ blocked: [], lossy: [] });
    for (const blocked of [gameScores(only, 6)[0]!.blocked, splitSong(only, DEFAULT_PROFILE).parts[0]!.blocked]) expect(blocked).toEqual([{ trackId: "a", spots: [{ kind: "n", at: ZERO, len: rat(3, 256) }] }]);
  });

  it("음 높이가 범위 밖이라 화면의 글을 그대로 쓰는 트랙도 못 읽는 길이가 있으면 막는다", () => {
    for (const text of ["c128r64.d4", "c64&c128r64r128d4"]) {
      const base = songOf(text);
      const track = base.tracks[0]!;
      const song: Song = { ...base, tracks: [{ ...rolled(track), notes: track.notes.map((n, k) => (k === track.notes.length - 1 ? { ...n, pitch: 1 } : n)) }] };
      const score = gameScores(song, 6)[0]!;
      expect(score.blocked.length > 0, score.text).toBe(!lengthsInRange(score.text.slice(4, -1), limit));
      const paste = gamePaste(song, ["a"], 6, 6, { tempo: true });
      expect(paste.blocked.length > 0, paste.text).toBe(!lengthsInRange(paste.text.slice(4, -1), limit));
    }
  });

  it("범위 밖 높이라 화면의 글을 쓰는데 그 글만 못 읽는 표기(점 둘, 끝 쉼표, 안 쓰는 l)면 게임 숫자로 다시 쓴다", () => {
    for (const text of ["o0<c4..d4", "o0<c4r128", "l128o0<c4d8", "o0<c64&c128r64r128d4", "o0<c4&c128d4"]) {
      const song = songOf(text);
      for (const out of [gameScores(song, 6)[0]!, gamePaste(song, ["a"], 6, 6, { tempo: true }), gamePaste(song, ["a"], 6, 6, { tempo: false })]) {
        expect(out.asIs, text).toEqual(["a"]);
        expect(out.blocked, text).toEqual([]);
        expect(lengthsInRange(out.texts[0]!.text, limit), `${text} → ${out.text}`).toBe(true);
        const read = mergeTies(parseMml(out.texts[0]!.text).notes);
        expect(read.map((n) => n.start), text).toEqual(mergeTies(song.tracks[0]!.notes).map((n) => n.start));
      }
    }
    // 못 읽는 표기가 없으면 전처럼 화면의 글 그대로
    expect(gameScores(songOf("o0<c4d4"), 6)[0]!.texts[0]!.text).toBe("o0<c4d4");
    // 정말 못 쓰는 길이면 막는다
    expect(gameScores(songOf("o0<c128r64.d4"), 6)[0]!.blocked).toHaveLength(1);
  });

  it("이은 조각·범위 밖 높이를 섞은 무작위 곡: 복사를 막는 것과 글에 못 읽는 숫자가 있는 것이 늘 같다", () => {
    const rnd = random(11);
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;
    const seen = { blocked: 0, open: 0, asIs: 0 };
    for (let k = 0; k < 200; k++) {
      const text = Array.from({ length: 6 }, () => pick(["c4", "d8", "r128", "c64&c128", "c4&c128", "c128&c128", "e128", "d64&d128&d16", "r64", "g4", "e4..", "l128f8"])).join("");
      const base = songOf(text);
      const track = base.tracks[0]!;
      const song: Song = k % 3 ? base : { ...base, tracks: [{ ...rolled(track), notes: track.notes.map((n, i) => (i === 1 ? { ...n, pitch: 0 } : n)) }] };
      const score = gameScores(song, 6)[0]!;
      const paste = gamePaste(song, ["a"], 6, 6, { tempo: true });
      for (const out of [score, paste]) expect(out.blocked.length > 0, `${text} → ${out.text}`).toBe(!lengthsInRange(out.texts[0]!.text, limit));
      const book = splitSong(song, DEFAULT_PROFILE).parts[0]!;
      expect(lengthsInRange(book.texts[0]!.text, limit), text).toBe(true);
      expect(book.blocked, text).toEqual(score.blocked);
      // 끝에 남은 쉼표의 못 쓰는 나머지는 버리고 알린다 (뒤에 밀릴 음이 없다)
      if (book.blocked.length === 0 && score.asIs.length === 0 && !/r\d+$/.test(text)) expect(book.lossy, text).toEqual([]);
      seen[score.asIs.length > 0 ? "asIs" : score.blocked.length > 0 ? "blocked" : "open"]++;
    }
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(5);
  });

  it("온음표를 먼저 떼면 못 쓰는 것으로 보이던 길이와 토막이 다섯 이상 드는 길이도 쓴다", () => {
    for (const d of [rat(129, 128), rat(199, 384), rat(257, 128), rat(97, 96)]) expect(canWriteExactly(d, limit), `${d.n}/${d.d}`).toBe(true);
    for (const n of [1, 2, 3, 4, 5, 7, 10, 11, 13, 19]) expect(canWriteExactly(rat(n, 384), limit), `${n}/384`).toBe(false);
    for (let n = 20; n <= 1000; n++) expect(canWriteExactly(rat(n, 384), limit), `${n}/384`).toBe(true);
    for (let n = 2; n <= 600; n++) expect(canWriteExactly(rat(n, 128), limit), `${n}/128`).toBe(true);
  });

  it("분모가 큰 나머지도 음은 남고, 토막 수가 끝없이 늘지 않는다", () => {
    for (const r of [rat(1, 128), rat(3, 256), rat(2, 255), rat(63, 8192), rat(9973, 1299709), rat(123456, 15485863)]) {
      const pieces = outsidePieces(r, limit);
      expect(pieces.length).toBeGreaterThan(0);
      expect(pieces.length).toBeLessThanOrEqual(64);
      if (r.n <= 64) expect(pieces.map((p) => p.value).reduce(add)).toEqual(r);
    }
  });

  it("음수 길이를 물어도 멈추지 않고 쓸 수 없다고 답한다", () => {
    expect(canWriteExactly(rat(-1, 96), limit)).toBe(false);
    expect(canWriteExactly(rat(-5, 4), limit)).toBe(false);
    expect(canWriteExactly(ZERO, limit)).toBe(true);
  });

  it("무작위 곡에 게임 밖 조각을 섞어도 다시 읽으면 같은 음이다. 쓸 수 있는 곡은 게임 범위 숫자로만 쓴다", () => {
    const rnd = random(7);
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;
    const good: Rat[] = [rat(1, 4), rat(1, 8), rat(3, 16), rat(1, 12), rat(1, 64), rat(1, 20)];
    const odd: Rat[] = [rat(1, 128), rat(1, 96), rat(3, 256), rat(7, 256), rat(5, 192), rat(1, 70), rat(19, 384), rat(1, 192)];
    let blocked = 0;
    for (let k = 0; k < 150; k++) {
      const notes: Note[] = [];
      const pool = k % 2 === 0 ? good : [...good, ...odd];
      let pos: Rat = ZERO;
      for (let i = 0; i < 12; i++) {
        if (rnd() < 0.4) pos = add(pos, pick(pool));
        const dur = pick(pool);
        notes.push({ id: `n${i}`, start: pos, dur, pitch: 55 + Math.floor(rnd() * 20), vol: pick([8, 10]), tie: "none" });
        pos = add(pos, dur);
      }
      // 촘촘한 템포가 음 가운데에 걸려도 음은 그대로다
      const tempo = Array.from({ length: 4 }, (_, i) => ({ at: rat(Math.floor(rnd() * 1000), 384), bpm: 100 + i })).sort((a, b) => a.at.n / a.at.d - b.at.n / b.at.d);
      for (const write of [printMml, optimizeMml]) {
        const text = write(notes, { tempo }).text;
        expect(sameSound(parseMml(text).notes, notes), text).toBe(true);
        expect(lengthsInRange(text, limit), text).toBe(unwritableSpots(notes, limit).length === 0);
      }
      if (unwritableSpots(notes, limit).length > 0) blocked++;
    }
    expect(blocked).toBeGreaterThan(40);
  });
});
