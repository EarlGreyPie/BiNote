import { describe, expect, it } from "vitest";
import { cmp, duoPlayBlock, duoPlays, emptySong, History, MOBILE_PROFILE as M, PC_PROFILE, rat, songProfile, type Song } from "@mmlce/core";
import {
  bookWay, duoWay, ensembleSummary, gamePaste, gameScores, movedToBack, parseMml, parseTrackText, planBooks, playerScores, scoreSheets, setDuoPlay, splitSong, widestLimit,
} from "../src/index.js";

const chords = () => 6;
const song = (texts: readonly string[], instrument = "piano"): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [{ id: "p1", name: instrument, instrument: { canonical: instrument } }],
  tempo: [{ at: rat(0), bpm: 100 }, { at: rat(1), bpm: 90 }],
  tracks: texts.map((text, i) => ({ id: `t${i + 1}`, playerId: "p1", name: `${i + 1}`, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(`t${i + 1}`, { text }).notes, spelling: {}, mml: { text } })),
});
const PARTS = ["c4r1", "r4e4r2.", "r2g4r2", "r2.>c4r4", "r1>e4", "r1<c4"];
const on = (s: Song) => setDuoPlay(s.players[0]!.id, true).apply(s);
const channels = (text: string) => text.replace(/^MML@|;$/g, "").split(",");
const endOf = (text: string) => channels(text).map((c) => parseMml(c).gameEnd).reduce((a, b) => (cmp(a, b) > 0 ? a : b));
const temposOf = (text: string) => channels(text).flatMap((c) => parseMml(c).tempo.map((e) => `${e.at.n}/${e.at.d}:${e.bpm}`)).sort();
const sheetsOf = (s: Song) => gameScores(s, chords, 6, widestLimit(M)).flatMap((x) => scoreSheets(s, x, M));

describe("둘이 나눠 연주", () => {
  it("켤 수 있는 악보: 모바일, 보통 악기, 음이 있는 트랙 4개부터, 트랙 악기 없음", () => {
    const block = (s: Song, p = M) => duoPlayBlock(s, s.players[0]!.id, p);
    expect(block(song(PARTS))).toBeUndefined();
    expect(block(song(PARTS.slice(0, 4)))).toBeUndefined();
    expect(block(song(PARTS.slice(0, 3)))).toBe("few");
    expect(block(song(PARTS, "music-box"))).toBe("solo");
    expect(block(song(PARTS), PC_PROFILE)).toBe("game");
    // 혼자 연주하면 첫 트랙만 나는 악기는 나눠도 들리지 않는 트랙이 남는다. 켜 둔 곡도 나누지 않는다
    expect([block(song(PARTS, "bass-drum")), block(song(PARTS, "cymbal")), block(song(PARTS, "xylophone"))]).toEqual(["one", "one", "one"]);
    expect(duoPlays(on(song(PARTS, "cymbal")), "p1", M)).toBe(false);
    const own = song(PARTS);
    expect(block({ ...own, tracks: own.tracks.map((t, i) => (i === 4 ? { ...t, instrument: { canonical: "flute" } } : t)) })).toBe("instrument");
    const many = song(PARTS);
    expect(block({ ...many, tracks: [...many.tracks, { ...many.tracks[0]!, id: "extra" }] })).toBe("many");
  });

  it.each([4, 5, 6])("%i트랙: 두 장이 같은 글을 담고 앞 세 채널만 다르다", (n) => {
    const s = on(song(PARTS.slice(0, n)));
    const [plain] = gameScores(s, chords, 6, widestLimit(M));
    const sheets = sheetsOf(s);
    expect(sheets).toHaveLength(2);
    const ids = s.tracks.map((t) => t.id);
    expect(sheets[0]!.text).toBe(plain!.text);
    expect(sheets[1]!.pasted).toEqual([...ids.slice(3), ...Array(6 - n).fill(null), ...ids.slice(0, 3)]);
    // 빈 자리는 쉼표로 채워 상대 트랙이 앞으로 당겨지지 않는다
    expect(channels(sheets[1]!.text)).toHaveLength(6);
    expect(channels(sheets[1]!.text).every((c) => /[a-gr]/.test(c))).toBe(true);
    expect(endOf(sheets[1]!.text)).toEqual(endOf(sheets[0]!.text));
    expect(temposOf(sheets[1]!.text)).toEqual(temposOf(sheets[0]!.text));
    const e = ensembleSummary(s, M);
    expect(e.people).toBe(2);
    expect(e.seats.map((x) => x.tracks.map((t) => t.number))).toEqual([[1, 2, 3], [4, 5, 6].slice(0, n - 3)]);
    expect(new Set(e.seats.map((x) => x.id)).size).toBe(2);
    expect(e.notices).toEqual([]);
  });

  it("내보내기 창에서 한 사람 몫을 골라도 같은 글이다", () => {
    const s = on(song(PARTS.slice(0, 5)));
    for (const sheet of sheetsOf(s)) {
      const paste = gamePaste(s, sheet.trackIds, chords, 6, { tempo: true, charLimit: widestLimit(M) });
      expect(paste.text).toBe(sheet.text);
      expect(paste.pasted).toEqual(sheet.pasted);
    }
    // 맡은 트랙끼리 순서를 바꿔도 상대 트랙은 뒤에 그대로 있다
    const ids = s.tracks.map((t) => t.id);
    expect(gamePaste(s, ids.slice(3), chords, 6, { tempo: true, order: [ids[4]!, ids[3]!] }).pasted).toEqual([ids[4], ids[3], null, ...ids.slice(0, 3)]);
  });

  it("끄거나 조건이 안 맞으면 지금까지와 같다", () => {
    const s = song(PARTS);
    expect(sheetsOf(s)).toHaveLength(1);
    expect(ensembleSummary(s, M).people).toBe(4);
    const three = on(song(PARTS.slice(0, 3)));
    expect(sheetsOf(three)).toHaveLength(1);
    expect(duoPlays(three, three.players[0]!.id, M)).toBe(false);
    const pc = { ...on(s), meta: { ...s.meta, profileId: PC_PROFILE.id } };
    expect(duoPlays(pc, s.players[0]!.id, songProfile(pc))).toBe(false);
  });

  it("실행 취소 한 번으로 꺼지고, 끈 악보에는 칸이 남지 않는다", () => {
    const h = new History(song(PARTS));
    const before = h.song;
    h.run(setDuoPlay(before.players[0]!.id, true));
    expect(h.song.players[0]!.duoPlay).toBe(true);
    expect("duoPlay" in setDuoPlay(before.players[0]!.id, false).apply(h.song).players[0]!).toBe(false);
    h.undo();
    expect(h.song.players).toEqual(before.players);
  });

  // 한 장이 먼저 끝나면 그 사람의 다음 권이 일찍 시작해 어긋난다. 글자 수 한도를 줄여 짧은 곡으로 본다
  const small = { ...M, charLimitPerScore: 40 };
  const long = (n: number, tail: (k: number) => string) => Array.from({ length: n }, (_, k) => "cdefgab>c<".repeat(k > 2 ? 3 : 6) + tail(k));
  describe.each(["piano", "music-box"])("악보책: %s", (instrument) => {
    it.each([4, 5, 6].flatMap((n) => [["끝이 다름", n, () => ""], ["끝 쉼표가 김", n, (k: number) => (k === 1 ? "r1r1r1r4" : "")]] as const))("%s, %i트랙: 권마다 두 장의 길이와 템포가 같다", (_name, n, tail) => {
      const s = on(song(long(n, tail), instrument));
      const maxChords = instrument === "piano" ? 6 : 3;
      const parts = splitSong(s, small, { exactBudget: 0 }).parts;
      expect(parts.length).toBeGreaterThan(1);
      for (const part of parts) {
        const sheets = playerScores(s, part.texts, maxChords, 6);
        expect(sheets).toHaveLength(2);
        expect(endOf(sheets[1]!.text)).toEqual(endOf(sheets[0]!.text));
        expect(temposOf(sheets[1]!.text)).toEqual(temposOf(sheets[0]!.text));
      }
    });
  });

  it("나눠 연주 카드: 나누기 결과는 같고 인원만 준다. 4트랙은 카드가 없다", () => {
    const six = song(long(6, () => ""));
    const way = bookWay(six, planBooks(six, small, {}), small);
    const duo = duoWay(six, way, small)!;
    expect([way.people, duo.people, duo.books, duo.cut]).toEqual([4, 2, way.books, way.cut]);
    expect(duo.plan.result).toBe(way.plan.result);
    expect(duo.plan.song.players[0]!.duoPlay).toBe(true);
    expect(duoWay(six, duo, small)).toBeUndefined();
    const four = song(long(4, () => ""));
    expect(duoWay(four, bookWay(four, planBooks(four, small, {}), small), small)).toBeUndefined();
  });

  it("4번 이후로 옮긴 음도 둘째 사람이 소리 내므로 들리지 않는 음으로 세지 않는다", () => {
    const s = song(["c", "d", "e", "f", "g"]);
    const moved = { ...s, tracks: s.tracks.map((t, i) => (i === 0 ? { ...t, notes: [] } : i === 4 ? { ...t, notes: [...t.notes, ...s.tracks[0]!.notes] } : t)) };
    expect(movedToBack(s, moved, M).count).toBe(1);
    expect(movedToBack(on(s), on(moved), M).count).toBe(0);
  });
});
