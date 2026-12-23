import { describe, expect, it } from "vitest";
import { History, replaceSong, restoreSong, retimed, withPromise, type Command, type EditSettle, type Song } from "@mmlce/core";
import { keepTrackComments, linkCommentMemos, madeCommand, newSong, setTrackNotes, setTrackText, settleCommentMemos, trackSource } from "../src/index.js";

/**
 * 버전 되살리기(restoreSong)는 남긴 곡 그대로다: 바꾸기 전 곡의 주석·줄바꿈·메모가 섞이지 않는다 (#404 리뷰).
 * 주석 지키기만 거는 기록과, 앱처럼 작업 메모까지 맞추는 기록 둘 다로 본다
 */
const appSettle: EditSettle = (b, a, c) => settleCommentMemos(b, keepTrackComments(b, a, c), c, { link: true });
const settles: [string, EditSettle][] = [
  ["주석 지키기만", keepTrackComments],
  ["앱(작업 메모까지)", appSettle],
];
const shown = (s: Song) => ({ text: trackSource(s, s.tracks[0]!).text, memos: s.markers.map((m) => m.label) });
const start = () => linkCommentMemos(newSong({ playerName: "p", trackName: "t" }), { link: true }).song;

describe.each(settles)("버전 되살리기와 주석: %s", (_name, settle) => {
  it.each([
    ["주석 없던 버전, 뒤에 주석", "cde", "c/* new */df"],
    ["주석 없던 버전, 뒤에 줄바꿈", "cde", "c\ndf"],
    ["주석 없던 버전, 뒤에 빈 주석", "cde", "c/**/df"],
    ["주석 있던 버전, 뒤에 다른 주석", "c/* old */de", "cd/* new */f"],
    ["주석 있던 버전, 뒤에 주석 지움", "c/* old */de", "cdf"],
    ["줄바꿈 있던 버전, 뒤에 줄바꿈 지움", "c\nde", "cdf"],
  ])("%s", (_case, saved, edited) => {
    for (const roll of [false, true]) {
      const h = new History(start(), undefined, settle);
      const id = h.song.tracks[0]!.id;
      h.run(setTrackText(id, saved));
      // 롤에서 고친 버전은 원문 글이 없고 주석을 Track.comments에 담아 둔다
      if (roll) h.run(setTrackNotes(id, h.song.tracks[0]!.notes.map((n) => ({ ...n, pitch: n.pitch + 1 }))));
      const snap = h.song;
      if (!roll) expect(shown(snap).text).toBe(saved);
      const changed = h.run(setTrackText(id, edited));
      const back = h.run(retimed(restoreSong("되살리기", { ...snap })));
      expect(shown(back)).toEqual(shown(snap));
      expect(back.tracks).toEqual(snap.tracks);
      expect(shown(h.undo())).toEqual(shown(changed));
      expect(shown(h.redo())).toEqual(shown(snap));
    }
  });
});

describe("버전 되살리기 명령", () => {
  it("아직 메모로 옮기지 않은 버전을 되살리면 글은 그대로 두고 그 버전의 주석만 메모가 된다", () => {
    for (const [saved, memos] of [["cde", []], ["c/* old */de", [" old "]]] as const) {
      const plain = new History(newSong({ playerName: "p", trackName: "t" }));
      const id = plain.song.tracks[0]!.id;
      const snap = plain.run(setTrackText(id, saved));
      const h = new History(linkCommentMemos(snap, { link: true }).song, undefined, appSettle);
      h.run(setTrackText(id, "cd/* new */f"));
      expect(shown(h.run(restoreSong("되살리기", { ...snap })))).toEqual({ text: saved, memos });
    }
  });

  it("감싸는 명령도 되살리기 표시를 넘긴다", () => {
    const command: Command = restoreSong("x", start());
    expect(retimed(command).asSaved).toBe(true);
    expect(withPromise(command, {}).asSaved).toBe(true);
    expect(madeCommand(command, {} as never).asSaved).toBe(true);
    expect(replaceSong("x", start()).asSaved).toBeUndefined();
  });

  it("보통 곡 바꾸기(replaceSong)는 전처럼 주석을 지킨다", () => {
    const h = new History(start(), undefined, appSettle);
    const id = h.song.tracks[0]!.id;
    const plain = h.run(setTrackText(id, "cde"));
    h.run(setTrackText(id, "c\nde"));
    expect(shown(h.run(replaceSong("x", { ...plain }))).text).toBe("c\nde");
  });
});
