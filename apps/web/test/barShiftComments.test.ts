import { cmp, History, rat, type Song } from "@mmlce/core";
import { deleteTime, insertTime, keepTrackComments, newSong, setTrackNotes, setTrackText } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { withReferenceShift } from "../src/lib/referenceShift";

/** 셋째 마디 앞(쉼표 가운데)에 주석이 있는 곡. 롤에서 고쳐 원문이 없고 주석을 Track.comments에 담아 둔 모양 */
function start(): { h: History; at: (s: Song) => { n: number; d: number } } {
  const h = new History(newSong({ playerName: "p", trackName: "t" }), undefined, keepTrackComments);
  const id = h.song.tracks[0]!.id;
  h.run(setTrackText(id, "l1cr/*A*/rc"));
  h.run(setTrackNotes(id, h.song.tracks[0]!.notes.map((n) => ({ ...n, pitch: n.pitch + 1 }))));
  return { h, at: (s) => s.tracks[0]!.comments![0]!.at };
}

// 원곡이나 배경 영상의 위치도 함께 옮기는 마디 편집은 명령을 감싼다. 감싼 명령이 곡 위치 옮김(moveTime)을 잃으면 주석 자리를 둘레 음으로 짐작해 어긋났다
describe("원곡 위치도 옮기는 마디 넣기·빼기와 주석 자리", () => {
  for (const ms of [0, 2000]) {
    it(`원곡 옮김 ${ms}ms: 넣기는 한 마디 뒤, 빼기는 한 마디 앞`, () => {
      const a = start();
      expect(cmp(a.at(a.h.song), rat(2))).toBe(0);
      expect(a.at(a.h.run(withReferenceShift(insertTime(rat(1), rat(1)), ms, "원곡.wav")))).toEqual(rat(3));
      const b = start();
      expect(b.at(b.h.run(withReferenceShift(deleteTime(rat(1), rat(1)), ms, "원곡.wav")))).toEqual(rat(1));
    });
  }
});
