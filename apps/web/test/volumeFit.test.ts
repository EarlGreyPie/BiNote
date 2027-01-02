import { describe, expect, it } from "vitest";
import { dbOfVolume, MOBILE_PROFILE, quietestVolume, rat, type Note, type Song } from "@mmlce/core";
import { newSong, parseTrackText } from "@mmlce/mml";
import type { BarLoudness } from "../src/lib/loudnessCompare";
import { fitVolumes, volumeStep } from "../src/lib/volumeFit";

const P = MOBILE_PROFILE;
/** 마디 칸 하나 (4/4). diff는 원곡을 따르려면 더해야 할 dB */
const cell = (bar: number, baseVol: number, diff: number, suggest?: number): BarLoudness => ({ bar, start: rat(bar - 1), end: rat(bar), seconds: 0, refSeconds: 0, drift: 0, current: 0, target: diff, diff, baseVol, ...(suggest === undefined ? {} : { suggest }) });
/** v를 by만큼 옮길 때의 dB 차 */
const db = (vol: number, by: number) => dbOfVolume(P, vol + by) - dbOfVolume(P, vol);

function tracks(...texts: string[]): Song["tracks"] {
  const s = newSong({ playerName: "피아노", trackName: "트랙 1" });
  const { mml: _mml, ...base } = s.tracks[0]!;
  return texts.map((text, i) => ({ ...base, id: `t${i}`, notes: parseTrackText(`t${i}`, { text }).notes }));
}
const vols = (notes: readonly Note[]) => notes.map((n) => n.vol);
const all = new Set(["t0", "t1"]);

describe("원곡에 볼륨 맞추기", () => {
  it("칸 안의 차이는 지키고 칸마다 다른 만큼 옮긴다", () => {
    const r = fitVolumes(tracks("l4 v8c v10c v8c v8c v8cccc"), [cell(1, 8, db(8, 2)), cell(2, 8, db(8, -1))], P, "all", all);
    expect(vols(r.changes[0]!.notes)).toEqual([10, 12, 10, 10, 7, 7, 7, 7]);
    expect(r).toMatchObject({ cells: 2, notes: 8, by: [-1, 2], clamped: 0 });
  });

  it("큰 차이만 고르면 제안이 달린 칸만 그 제안대로 옮긴다", () => {
    const cells = [cell(1, 8, db(8, 1)), cell(2, 8, 6, 4)];
    expect(cells.map((c) => volumeStep(c, P, "big"))).toEqual([0, 4]);
    expect(cells.map((c) => volumeStep(c, P, "all"))).toEqual([1, 4]);
    const r = fitVolumes(tracks("l4 v8cccccccc"), cells, P, "big", all);
    expect(vols(r.changes[0]!.notes)).toEqual([8, 8, 8, 8, 12, 12, 12, 12]);
  });

  it("앞 칸에서 이어 온 & 사슬은 첫 음이 시작한 칸을 따르고 한 소리로 센다", () => {
    const r = fitVolumes(tracks("v8 l2 c c&c c"), [cell(1, 8, db(8, 1)), cell(2, 8, db(8, -2))], P, "all", all);
    expect(vols(r.changes[0]!.notes)).toEqual([9, 9, 9, 6]);
    expect(r.notes).toBe(3);
  });

  it("v0은 살리지 않고, 끝에 닿은 음은 세어 알린다", () => {
    const low = quietestVolume(P);
    const r = fitVolumes(tracks(`l4 v0c v15c v14c v8c v${low}c v8c v8c v8c`), [cell(1, 8, db(8, 3)), cell(2, 8, db(8, -3))], P, "all", all);
    expect(vols(r.changes[0]!.notes)).toEqual([0, 15, 15, 11, low, 5, 5, 5]);
    expect(r.clamped).toBe(3);
    expect(r.notes).toBe(5);
  });

  it("뺀 트랙은 그대로이고, 바뀔 음이 없으면 빈 결과다", () => {
    const two = tracks("v8 l1 c", "v8 l1 e");
    expect(fitVolumes(two, [cell(1, 8, db(8, 1))], P, "all", new Set(["t1"])).changes.map((c) => c.trackId)).toEqual(["t1"]);
    expect(fitVolumes(two, [cell(1, 8, 0.01)], P, "all", all)).toEqual({ changes: [], cells: 0, notes: 0, by: [0, 0], clamped: 0 });
  });
});
