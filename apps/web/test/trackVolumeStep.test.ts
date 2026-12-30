import { MOBILE_PROFILE, rat, type Note, type Track } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { commandFor, PRESET_BINDINGS } from "../src/lib/keymap";
import { planVolumeStep, tracksVolumeSpan, volumeSpanText } from "../src/lib/trackVolumeStep";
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
