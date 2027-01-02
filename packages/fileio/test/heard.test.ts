import { describe, expect, it } from "vitest";
import { carryTabStrings, emptySong, glueNotes, heardOf, History, MOBILE_PROFILE, pasteClip, rat, splitNote, withHeard, type Note, type Song } from "@mmlce/core";
import { convertTempo, duplicateTrack } from "@mmlce/mml";
import { readMme } from "@mmlce/mme";
import { projectObject, readProject } from "../src/index.js";

// 원곡에서 받은 길이(Note.heard)의 주인 표시와 파일 (실험실 lengthFit, 설계 "원곡에 길이 맞추기" 7장)
const note = (id: string, start: number, pitch = 60, len = 1): Note => ({ id, start: rat(start, 4), dur: rat(len, 4), pitch, vol: 8, tie: "none" });
const song = (notes: readonly Note[]): Song => ({
  ...emptySong({ title: "t", author: "", profileId: MOBILE_PROFILE.id }),
  players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
  tracks: [{ id: "t1", playerId: "p1", name: "1", color: "#888", role: "free", mute: false, solo: false, notes, spelling: {} }],
});
const heard = withHeard(note("a", 0), rat(3, 16), rat(1, 2));

describe("받은 길이", () => {
  it(".mme에 hand와 pedal만 적고, 읽으면 주인을 채운다. MIT 읽기도 같은 값을 준다", () => {
    const text = JSON.stringify(projectObject(song([heard, note("b", 2)])));
    expect(JSON.parse(text).song.tracks[0].notes[0].heard).toEqual({ hand: { n: 3, d: 16 }, pedal: { n: 1, d: 2 } });
    expect(readProject(text).song.tracks[0]!.notes).toEqual([heard, note("b", 2)]);
    expect(readMme(text).song.tracks[0]!.notes[0]!.heard).toEqual({ hand: rat(3, 16), pedal: rat(1, 2) });
  });

  it("틀린 값은 버리고 음은 그대로 연다", () => {
    const file = JSON.parse(JSON.stringify(projectObject(song([heard, note("b", 2)]))));
    file.song.tracks[0].notes[0].heard = { hand: { n: 0, d: 1 } };
    file.song.tracks[0].notes[1].heard = { hand: { n: 1, d: 4 }, pedal: { n: 1, d: 8 } };
    const [a, b] = readProject(JSON.stringify(file)).song.tracks[0]!.notes;
    expect(a!.heard).toBeUndefined();
    expect(b!.heard).toEqual({ hand: rat(1, 4), of: "b" });
  });

  it("복사한 음은 가져가고, 자르기 뒤 음은 물려받지 않는다", () => {
    const [copy] = pasteClip({ notes: [heard], origin: rat(0), length: rat(1, 4), layers: [[heard]] }, rat(1), () => "x");
    expect(heardOf(copy!)).toEqual({ hand: rat(3, 16), pedal: rat(1, 2), of: "x" });
    const twin = duplicateTrack("t1", "복사").apply(song([heard])).tracks[1]!.notes[0]!;
    expect(heardOf(twin)?.hand).toEqual(rat(3, 16));
    const [, head, tail] = splitNote([heard], "a", rat(1, 8), "z", true)!;
    expect(heardOf(head)?.hand).toEqual(rat(3, 16));
    expect(heardOf(tail)).toBeUndefined();
    const h = new History(song([heard]));
    h.run({ label: "자르기", apply: (s) => ({ ...s, tracks: s.tracks.map((t) => ({ ...t, notes: [head, tail] })) }), invert: (s) => ({ label: "", apply: () => s, invert: () => { throw new Error(); } }) });
    expect(h.song.tracks[0]!.notes[1]!.heard).toBeUndefined();
  });

  it("붙인 음은 뒤 음이 끝나는 자리까지, 글을 다시 읽은 음은 시작이 같으면 가져간다", () => {
    const b = withHeard(note("b", 1), rat(1, 8));
    const [, [glued]] = glueNotes([heard, b], new Set(["a", "b"]))!;
    expect(heardOf(glued!)).toEqual({ hand: rat(3, 8), of: "a" });
    const [n] = carryTabStrings([heard], [{ ...note("n1", 0), dur: rat(1, 8) }]);
    expect(heardOf(n!)).toEqual({ hand: rat(3, 16), pedal: rat(1, 2), of: "n1" });
  });

  it("템포와 길이를 함께 두 배로 바꾸면 같은 배율로 늘어난다", () => {
    const out = convertTempo(rat(2)).apply(song([heard])).tracks[0]!.notes[0]!;
    expect(out.dur).toEqual(rat(1, 2));
    expect(heardOf(out)).toEqual({ hand: rat(3, 8), pedal: rat(1), of: "a" });
  });
});
