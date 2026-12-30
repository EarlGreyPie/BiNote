import { describe, expect, it } from "vitest";
import { emptySong, fallsSilent, MOBILE_PROFILE, PC_PROFILE, planBends, planGrace, planHarmonic, planSlide, planTrill, rat, soundingRangeOf, type GameProfile, type Note, type Song } from "../src/index.js";

// PC 바이올린은 71까지만 소리가 나고 그 위는 접히지 않고 사라진다: 도구가 소리 나지 않는 음을 만들면 안 된다
const n = (id: string, at: number, pitch: number): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch, vol: 10, tie: "none" });
const songOf = (profile: GameProfile, notes: Note[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: profile.id }),
  players: [{ id: "p1", name: "p", instrument: { canonical: "violin" } }],
  tracks: [{ id: "t1", playerId: "p1", name: "t", color: "", role: "free", mute: false, solo: false, notes, spelling: {} }],
});
let k = 0;
const newId = () => `x${++k}`;
const instrumentOf = () => "violin";

const tools: Record<string, (profile: GameProfile, pitch: number) => { made: number; range: number }> = {
  트릴: (p, pitch) => {
    const s = songOf(p, [n("a", 0, pitch)]);
    const r = planTrill(s, s.tracks[0]!.notes, { kind: "trill", offset: 2, length: rat(1, 32), startOther: false, endOnMain: false, tie: false, canWrite: () => true, instrumentOf }, p, newId);
    return { made: r.made, range: r.skipped.range };
  },
  꾸밈음: (p, pitch) => {
    const s = songOf(p, [n("a", 0, pitch)]);
    const r = planGrace(s, s.tracks[0]!.notes, { offsets: [2], length: rat(1, 64), timing: "on", tie: false, instrumentOf, canWrite: () => true }, p, newId);
    return { made: r.made, range: r.skipped.range };
  },
  벤딩: (p, pitch) => {
    const s = songOf(p, [n("a", 0, pitch)]);
    const r = planBends(s, s.tracks[0]!.notes, { shape: "up", semitones: 2, picked: "base", speed: rat(1, 32), release: { fraction: rat(1, 2) }, zones: "keep", instrumentOf }, p, newId);
    return { made: r.made, range: r.skipped.range };
  },
  "슬라이드 나가기": (p, pitch) => {
    const s = songOf(p, [n("a", 0, pitch)]);
    const r = planSlide(s, "t1", s.tracks[0]!.notes, { kind: "out", path: "chromatic", direction: "up", semitones: 2, length: rat(1, 16), instrument: "violin" }, p, newId);
    return { made: r.made, range: r.skipped.range };
  },
  "슬라이드 두 음 사이": (p, pitch) => {
    const s = songOf(p, [n("a", 0, pitch), n("b", 1, pitch + 3)]);
    const r = planSlide(s, "t1", s.tracks[0]!.notes, { kind: "between", path: "chromatic", direction: "up", semitones: 2, length: rat(1, 16), instrument: "violin" }, p, newId);
    return { made: r.made, range: r.skipped.range };
  },
  하모닉스: (p, pitch) => {
    const s = songOf(p, [n("a", 0, pitch)]);
    const r = planHarmonic(s, s.tracks[0]!.notes, { type: "artificial", quieter: 2 }, p);
    return { made: r.made, range: r.skipped.range };
  },
};

/** &로 다른 높이를 잇는 도구는 슬러가 먹지 않는 PC에서는 아예 만들지 않는다. 소리 나지 않는 음을 막는 규칙은 슬러가 이어지는 값으로 따로 본다 */
const slurTools = new Set(["벤딩", "슬라이드 나가기", "슬라이드 두 음 사이"]);
const SLUR_PC: GameProfile = { ...PC_PROFILE, tieBendLimit: MOBILE_PROFILE.tieBendLimit };

describe("음을 만드는 도구는 PC에서 소리 나지 않는 음을 만들지 않는다", () => {
  for (const [name, run] of Object.entries(tools)) {
    it(name, () => {
      const profile = slurTools.has(name) ? SLUR_PC : PC_PROFILE;
      expect(run(profile, 71)).toEqual({ made: 0, range: 1 });
      expect(run(profile, 50)).toEqual({ made: 1, range: 0 });
      if (slurTools.has(name)) expect(run(PC_PROFILE, 50).made).toBe(0);
      expect(run(MOBILE_PROFILE, 71)).toEqual({ made: 1, range: 0 });
    });
  }

  it("원래 소리 나지 않던 음은 막지 않는다", () => {
    const range = soundingRangeOf(PC_PROFILE, "violin");
    expect(fallsSilent(71, [73], range)).toBe(true);
    expect(fallsSilent(80, [82], range)).toBe(false);
  });
});
