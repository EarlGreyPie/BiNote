import { describe, expect, it } from "vitest";
import { sameSound, setTrackNotes } from "@mmlce/mml";
import type { Song } from "@mmlce/core";
import { read3mle, readMmi, readMmlAt, write3mle, writeMmi } from "../src/index.js";

const TEXT = "c4r128d4e4c128d128e128f128g4";
const song = (text: string): Song => readMmlAt(`MML@${text};`).song;
const edited = (s: Song): Song => {
  const t = s.tracks[0]!;
  return setTrackNotes(t.id, t.notes.map((n, k) => (k === t.notes.length - 1 ? { ...n, pitch: n.pitch + 2 } : n)), "").apply(s);
};
const notices = (d: readonly { code: string; params?: unknown }[]) => d.filter((x) => x.code === "file-outside-length" || x.code === "unrepresentable-length").map((x) => [x.code, x.params]);

describe("게임 길이로 쓸 수 없는 음이 든 곡의 파일 저장", () => {
  it(".mml과 .mmi에 음이 모두 들어가고, 트랙마다 한 번만 알린다", () => {
    for (const s of [song(TEXT), edited(song(TEXT))]) {
      const mml = write3mle(s);
      const mmi = writeMmi(s);
      for (const [back, diagnostics] of [[read3mle(mml.text).song, mml.diagnostics], [readMmi(mmi.text).song, mmi.diagnostics]] as const) {
        expect(back.tracks[0]!.notes).toHaveLength(8);
        expect(sameSound(back.tracks[0]!.notes, s.tracks[0]!.notes)).toBe(true);
        expect(notices(diagnostics)).toEqual([["file-outside-length", { count: 5, max: 64 }]]);
      }
    }
  });

  it("앞뒤와 합쳐 게임 길이가 되는 128이나 보통 곡은 알리지 않는다", () => {
    for (const s of [song("c4r64r128d4"), edited(song("c4r64r128d4")), song("c4d4")]) {
      expect(notices(write3mle(s).diagnostics)).toEqual([]);
      expect(notices(writeMmi(s).diagnostics)).toEqual([]);
    }
  });
});
