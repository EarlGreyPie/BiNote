import { describe, expect, it } from "vitest";
import { History, rat, replaceSong, type Command } from "@mmlce/core";
import { deleteBars, deleteSpansTime, insertTime, keepTrackComments, newSong, setTrackNotes, setTrackText, trackSource } from "@mmlce/mml";
import { withReferenceShift } from "../src/lib/referenceShift";

/** 원곡이 있으면 마디 넣기·지우기를 withReferenceShift로 감싼다. 감싸도 주석·줄바꿈이 원곡 없는 곡과 같은 자리에 남아야 한다 */
describe("원곡 위치를 함께 옮기는 마디 편집과 MML 주석 자리", () => {
  /** 1-3마디 쉼표(2마디 앞에 주석, 3마디 앞에 줄바꿈), 4마디부터 음. 롤에서 고쳐 주석을 곡 위치로 담아 둔 트랙도 본다 */
  const run = (edit: (h: History) => Command, wrap: (c: Command) => Command, roll: boolean) => {
    const h = new History(newSong({ playerName: "p", trackName: "t" }), undefined, keepTrackComments);
    const id = h.song.tracks[0]!.id;
    h.run(setTrackText(id, "r1/* A */r1\nr1cdefg1/* B */r1a1"));
    if (roll) h.run(setTrackNotes(id, h.song.tracks[0]!.notes.map((n) => ({ ...n, pitch: n.pitch + 1 }))));
    h.run(wrap(edit(h)));
    return trackSource(h.song, h.song.tracks[0]!).text;
  };
  const edits: [string, (h: History) => Command][] = [
    ["곡 처음에 마디 넣기", () => insertTime(rat(0), rat(2))],
    ["3마디 앞에 마디 넣기", () => insertTime(rat(2), rat(2))],
    ["3마디 지우기", (h) => replaceSong("마디 지우기", deleteBars([[3, 3]]).apply(h.song), deleteSpansTime([[rat(2), rat(3)]]))],
  ];
  it.each(edits)("%s", (_name, edit) => {
    for (const roll of [false, true]) {
      const plain = run(edit, (c) => c, roll);
      expect(plain).toContain("/* A */");
      expect(run(edit, (c) => withReferenceShift(c, 1000, "원곡.mp3"), roll)).toBe(plain);
      expect(run(edit, (c) => withReferenceShift(c, 0, undefined, { ms: 1000, name: "영상.mp4" }), roll)).toBe(plain);
    }
  });
});
