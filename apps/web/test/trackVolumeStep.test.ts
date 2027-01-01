import { headsInBars, MOBILE_PROFILE, PC_PROFILE, rat, volumeSpan, type Note, type Track } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { commandFor, PRESET_BINDINGS } from "../src/lib/keymap";
import { barSounds, planVolumeStep, tracksBarSounds, tracksVolumeSpan, volumeSpanText } from "../src/lib/trackVolumeStep";
import { viewAllows } from "../src/lib/viewRules";

const note = (id: string, start: number, vol: number, tie: Note["tie"] = "none"): Note => ({ id, start: rat(start, 4), dur: rat(1, 4), pitch: 60, vol, tie });
const track = (id: string, notes: Note[]) => ({ id, notes }) as unknown as Track;

describe("트랙 볼륨 −/+", () => {
  it("트랙마다 차이를 지킨 채 ±1, 안 바뀌는 트랙은 넣지 않고 멈춘 수를 모은다", () => {
    const tracks = [track("a", [note("1", 0, 7), note("2", 1, 9)]), track("b", [note("3", 0, 15)]), track("c", [note("4", 0, 0)]), track("d", [])];
    const up = planVolumeStep(tracks, 1, MOBILE_PROFILE);
    expect(up.changes.map((c) => [c.trackId, c.notes.map((n) => n.vol)])).toEqual([["a", [8, 10]]]);
    expect([up.clamped, up.edge]).toEqual([1, MOBILE_PROFILE.volume.max]);
    const low = planVolumeStep([track("a", [note("1", 0, 1), note("2", 1, 3)])], -1, MOBILE_PROFILE);
    expect(low.changes[0]!.notes.map((n) => n.vol)).toEqual([1, 2]);
    expect([low.clamped, low.edge]).toEqual([1, 1]);
  });

  it("범위 글: 섞이면 v7-v9, 같으면 v8, 음이 없으면 -", () => {
    expect(volumeSpanText(tracksVolumeSpan([track("a", [note("1", 0, 7)]), track("b", [note("2", 0, 9)])], true))).toBe("v7-v9");
    expect(volumeSpanText(tracksVolumeSpan([track("a", [note("1", 0, 8)])], true))).toBe("v8");
    expect(volumeSpanText(tracksVolumeSpan([track("a", [])], true))).toBe("-");
  });

  it("Ctrl+Shift+↑/↓는 모든 기본 키 설정에서 트랙 볼륨이고, 세 보기에서 된다", () => {
    for (const b of Object.values(PRESET_BINDINGS)) {
      expect(commandFor(b, "Ctrl+Shift+Up")).toBe("track.volumeUp");
      expect(commandFor(b, "Ctrl+Shift+Down")).toBe("track.volumeDown");
    }
    for (const v of ["roll", "tab", "staff"] as const) expect(viewAllows(v, "track.volumeUp")).toBe(true);
  });
});

describe("선택한 마디의 볼륨 −/+", () => {
  // 1마디: 1 2(v0) 3(&), 2마디: 4 5(&, 높이가 다르다), 3마디: 6 7
  const other = { ...note("6", 8, 5), pitch: 62 };
  const notes = [note("1", 0, 7), note("2", 1, 0), note("3", 3, 9, "next"), note("4", 4, 3), note("5", 7, 12, "next"), other, note("7", 9, 15)];

  it("볼륨 일괄 조정의 선택 마디만과 같은 소리를 세고 그 소리만 바꾼다", () => {
    for (const profile of [MOBILE_PROFILE, PC_PROFILE]) {
      const joins = profile === MOBILE_PROFILE;
      for (const range of [[1, 1], [2, 2], [2, 3], [1, 3], [4, 9]] as const) {
        const picked = headsInBars(notes, [], [range], joins);
        const got = barSounds(notes, [], range, joins);
        expect(got.count).toBe(picked.size);
        expect(got.span).toEqual(volumeSpan(notes, picked, joins));
      }
    }
    // 2마디에서 시작하는 소리는 5뿐이다. 4는 1마디에서 &로 이어졌고, 5에 이어진 6은 함께 바뀐다
    const { changes } = planVolumeStep([track("a", notes), track("b", notes)], -1, MOBILE_PROFILE, new Map([["a", headsInBars(notes, [], [[2, 2]], true)]]));
    expect(changes.map((c) => [c.trackId, c.notes.map((n) => n.vol)])).toEqual([["a", [7, 0, 9, 3, 11, 11, 15]]]);
  });

  it("큰 곡(음 10만 개)에서 마디 범위가 바뀔 때마다 다시 세어도 빠르다", () => {
    const tracks = Array.from({ length: 20 }, (_, k) => track(`t${k}`, Array.from({ length: 5000 }, (_, i) => note(`${k}-${i}`, i, i % 16))));
    const timeSig: never[] = [];
    tracksBarSounds(tracks, timeSig, [1, 1], true);
    const start = performance.now();
    for (let last = 1; last <= 100; last++) expect(tracksBarSounds(tracks, timeSig, [1, last], true).count).toBe(20 * 4 * last);
    // 마디 줄을 끌며 100번 바뀐 것과 같다. 여유를 크게 둔 값이다 (한 번에 20 ms)
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
