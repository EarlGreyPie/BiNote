import { describe, expect, it } from "vitest";
import { cmp, emptySong, MOBILE_PROFILE, rat, ZERO, type Note, type Player, type Rat, type Song, type Track } from "@mmlce/core";
import { chordsPerScore, gamePaste, gameScores, parseMml, playerScores, splitSong } from "../src/index.js";

/** 4분음표 count개짜리 트랙 (높이와 볼륨을 바꿔 글자 수를 늘린다) */
function track(k: number, count: number): Track {
  const notes: Note[] = Array.from({ length: count }, (_, i) => ({ id: `n${k}-${i}`, start: rat(i, 4), dur: rat(1, 4), pitch: 48 + ((i * 7 + k * 5) % 24), vol: 8 + (i % 3), tie: "none" }));
  return { id: `t${k}`, playerId: "p1", name: `${k}`, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {} };
}
function song(instrument: string, counts: readonly number[]): Song {
  const player: Player = { id: "p1", name: "연주자", instrument: { canonical: instrument } };
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [player], tracks: counts.map((n, k) => track(k + 1, n)), tempo: [{ at: ZERO, bpm: 140 }, { at: rat(5), bpm: 100 }] };
}
const channels = (text: string) => text.slice(4, -1).split(",");
const read = (text: string) => parseMml(text, { lengths: MOBILE_PROFILE.length });
/** 게임처럼 빈 채널(맨 끝 쉼표를 뺀 길이가 0)을 빼고 당긴다 */
const pulled = (text: string) => channels(text).filter((c) => cmp(read(c).gameEnd, ZERO) > 0);
const scoreLength = (text: string) => channels(text).reduce<Rat>((m, c) => (cmp(read(c).gameEnd, m) > 0 ? read(c).gameEnd : m), ZERO);
/** 음이 있는 채널이 게임에서도 제자리에 있다 */
function keepsPlaces(text: string) {
  const all = channels(text);
  const game = pulled(text);
  all.forEach((c, k) => {
    if (read(c).notes.length > 0) expect(game[k]).toBe(c);
  });
}

describe("붙여넣는 글에 가운데 빈 채널이 나가지 않는다", () => {
  for (const instrument of ["music-box", "gramophone"])
    for (const counts of [[8, 8, 8, 8], [8, 6, 4, 2, 8], [3, 30, 8, 5]])
      it(`${instrument} ${counts.length}트랙 (${counts.join("·")}): 두 장 모두 제자리, 길이도 같다`, () => {
        const s = song(instrument, counts);
        const scores = gameScores(s, chordsPerScore(s, MOBILE_PROFILE), 6);
        expect(scores.length).toBe(2);
        scores.forEach((x) => keepsPlaces(x.text));
        expect(scoreLength(scores[0]!.text)).toEqual(scoreLength(scores[1]!.text));
        // 두 번째 장의 소리 칸에는 그 장 트랙의 음만
        const heard = pulled(scores[1]!.text).slice(0, 3).filter((c) => read(c).notes.length > 0);
        expect(heard.length).toBe(counts.length - 3);
        // 내보내기 창에서 그 악보를 통째로 골라도 같다
        const paste = gamePaste(s, scores[1]!.trackIds, chordsPerScore(s, MOBILE_PROFILE), 6, { tempo: true });
        keepsPlaces(paste.text);
        expect(scoreLength(paste.text)).toEqual(scoreLength(scores[1]!.text));
      });

  for (const instrument of ["piano", "lute", "music-box"])
    it(`${instrument} 여러 권: 앞 권에서 끝난 트랙이 있어도 권마다 제자리, 짝이 되는 장은 길이가 같다`, () => {
      const s = song(instrument, [120, 120, 10, 120, 20, 120]);
      const chords = chordsPerScore(s, MOBILE_PROFILE);
      const { parts } = splitSong(s, { ...MOBILE_PROFILE, charLimitPerScore: 200 }, { exactBudget: 0 }); // 한도를 줄여 짧은 곡으로 빨리 본다
      expect(parts.length).toBeGreaterThan(1);
      let filled = 0;
      for (const part of parts) {
        const scores = playerScores(s, part.texts, chords, MOBILE_PROFILE.maxChordsPerPlayer);
        for (const score of scores) {
          keepsPlaces(score.text);
          expect(scoreLength(score.text)).toEqual(scoreLength(scores[0]!.text));
          for (const c of channels(score.text)) {
            expect(c.length).toBeLessThanOrEqual(MOBILE_PROFILE.charLimitPerScore);
            if (read(c).notes.length === 0) filled++;
          }
        }
      }
      expect(filled).toBeGreaterThan(0);
    });

  it("보통 악기도 가운데 트랙이 비어 있으면 뒤 트랙이 당겨지지 않는다", () => {
    const s = song("piano", [8, 0, 8, 8]);
    const [score] = gameScores(s, 6, 6);
    keepsPlaces(score!.text);
    keepsPlaces(gamePaste(s, ["t1", "t2", "t4"], 6, 6, { tempo: false }).text);
  });
});
