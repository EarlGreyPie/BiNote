import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE, PC_PROFILE, type Song } from "@mmlce/core";
import { findOffgrid, fixOffgrid, gameMovePlan } from "@mmlce/mml";
import { readMmi } from "../src/index.js";

/**
 * 마비꼬 파일을 마비노기 곡으로 열어 모바일용으로 옮긴 곡과, 모바일 곡으로 열어 "어긋난 길이 찾기"로 모두 고친 곡 (#289, #594).
 * 두 길 모두 트랙끼리 함께 시작하던 음이 함께 시작해야 한다
 */
const mmi = (...tracks: string[]) =>
  ["[mml-score]", "version=1", "title=t", "time=4/4", "tempo=0T120", ...tracks.flatMap((x, i) => [`mml-track=MML@${x},,;`, `name=T${i}`, "program=2", "songProgram=-1"])].join("\n");
const starts = (s: Song) =>
  s.tracks.map((t) => t.notes.filter((n, i, all) => !(i > 0 && all[i - 1]!.tie === "next" && all[i - 1]!.pitch === n.pitch)).map((n) => (n.start.n * 384) / n.start.d));
const moved = (text: string) => gameMovePlan(readMmi(text, undefined, { profileId: "pc" }).song, PC_PROFILE, MOBILE_PROFILE).song!;
const fixed = (text: string) => {
  const s = readMmi(text).song;
  return fixOffgrid(findOffgrid(s)).apply(s);
};

describe("마비꼬 .mmi를 마비노기 곡으로 열어 모바일용으로 옮기기", () => {
  it("한 박이 95.4틱쯤인 곡: 모든 음이 마비꼬 틱 자리이고, 모바일 곡으로 열어 고친 것과 같다", () => {
    const text = mmi("c5&c20d4e5&e20".repeat(12) + "v12c4d8e8", "g4&g5.&g5".repeat(12) + "v12c4d8e8", "r1r1r5r27a4&a5.&a5".repeat(3) + "v12c4d8e8");
    expect(starts(moved(text))[0]!.slice(0, 4)).toEqual([0, 95, 191, 286]);
    expect(starts(moved(text))).toEqual(starts(fixed(text)));
  });

  it("뒤에 쉼표가 있어도 마비꼬가 적은 숫자(c7 = 54틱)를 잇단음으로 되살리지 않는다", () => {
    const text = mmi("c5&c20d5&d20c7d19r4".repeat(6), "g5&g20a5&a20r4r7r19".repeat(6));
    const song = readMmi(text, undefined, { profileId: "pc" }).song;
    expect(starts(moved(text))).toEqual(starts(song));
  });
});
