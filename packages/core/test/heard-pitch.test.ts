import { describe, expect, it } from "vitest";
import { foldPitch, heardPitch, INSTRUMENTS, isKit, isSilentPitch, MOBILE_PROFILE, PC_PROFILE, soundingRangeOf } from "../src/index.js";

const ALL = Array.from({ length: 128 }, (_, p) => p);

describe("적은 음이 게임에서 들리는 높이 (heardPitch)", () => {
  it("음역 안은 적은 그대로, 밖은 옥타브째 접고, 옥타브를 옮겨 내는 악기는 두 게임 모두 옮긴 높이다", () => {
    expect(heardPitch(MOBILE_PROFILE, "piano", 60)).toBe(60);
    expect(heardPitch(PC_PROFILE, "piano", 60)).toBe(60 + 12 * (PC_PROFILE.soundingOctave["piano"] ?? 0));
    for (const profile of [MOBILE_PROFILE, PC_PROFILE])
      for (const [name, octave] of Object.entries(profile.soundingOctave)) {
        const range = soundingRangeOf(profile, name);
        for (const pitch of ALL.filter((p) => !isSilentPitch(p, range))) expect(heardPitch(profile, name, pitch)).toBe(foldPitch(pitch, range) + 12 * octave);
      }
  });

  it("소리가 나지 않는 음은 어느 악기든 높이가 없다", () => {
    for (const profile of [MOBILE_PROFILE, PC_PROFILE])
      for (const { id: canonical } of INSTRUMENTS) {
        if (isKit(canonical)) continue;
        const range = soundingRangeOf(profile, canonical);
        for (const pitch of ALL) expect(heardPitch(profile, canonical, pitch) === undefined, `${profile.id} ${canonical} ${pitch}`).toBe(isSilentPitch(pitch, range));
      }
    expect(heardPitch(PC_PROFILE, "violin", 72)).toBeUndefined();
  });

  it("높이가 없는 타악기는 어느 음이든 한 높이이고, 다른 소리가 나는 음만 따로다", () => {
    expect(new Set([36, 50, 60].map((p) => heardPitch(PC_PROFILE, "snare-drum", p)))).toEqual(new Set([PC_PROFILE.percussionPitch]));
    expect(heardPitch(PC_PROFILE, "cymbal", 39)).toBe(39);
    expect(heardPitch(PC_PROFILE, "cymbal", 40)).toBe(PC_PROFILE.percussionPitch);
  });

  it("드럼은 부위가 있는 음만 적은 그대로 들린다", () => {
    expect(heardPitch(PC_PROFILE, "drum", 41)).toBe(41);
    expect(heardPitch(PC_PROFILE, "drum", 42)).toBeUndefined();
  });
});
