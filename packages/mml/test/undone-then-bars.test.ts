import { describe, expect, it } from "vitest";
import { History, rat, type Command } from "@mmlce/core";
import { deleteTime, insertTime, keepTrackComments, setKeyAt, setMarker, setMarkerCut, setMemo, setMeter, setTempoAt, settleCommentMemos } from "../src/index.js";
import { make } from "./paste-helpers.js";

// 앱과 같은 다듬기를 건 기록에서, 되돌린 편집이 다음 마디 넣기·빼기에 되살아나지 않는지 본다
const at = rat(1);
const edits: readonly (readonly [string, Command])[] = [
  ["마커", setMarker(undefined, at, "후렴")],
  ["나눌 자리 마커", setMarkerCut(undefined, at, true, ["나눌 자리"])],
  ["작업 메모", setMemo(undefined, { at, end: rat(2), text: "다시 확인" })],
  ["템포", setTempoAt(at, 90)],
  ["박자", setMeter(at, 3, 4)],
  ["조표", setKeyAt(at, 2)],
];
const bars: readonly (readonly [string, () => Command])[] = [
  ["마디 넣기", () => insertTime(at, rat(1))],
  ["마디 빼기", () => deleteTime(at, rat(1))],
];

describe("되돌린 편집은 마디를 넣고 빼도 되살아나지 않는다", () => {
  const song = make([["piano", "/*처음*/t120c1d1/*가운데*/e1f1"], ["flute", "g1a1b1"]], { tempo: [{ at: rat(0), bpm: 120 }], markers: [{ id: "m1", at: rat(2), label: "A" }] });
  const open = () => new History(song, undefined, (before, after, command) => settleCommentMemos(before, keepTrackComments(before, after, command), command, { link: true }));
  for (const [name, edit] of edits)
    for (const [barName, bar] of bars)
      it(`${name} → 실행 취소 → ${barName}`, () => {
        const plain = open().run(bar());
        const history = open();
        expect(history.run(edit)).not.toBe(song);
        expect(history.undo()).toEqual(song);
        expect(history.run(bar())).toEqual(plain);
      });
});
