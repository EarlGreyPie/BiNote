import { describe, expect, it } from "vitest";
import { emptySong, heardPitch, INSTRUMENTS, instrumentInGame, isKit, MOBILE_PROFILE as MOBILE, PC_PROFILE as PC, rat, type Player, type Song, type Track } from "@mmlce/core";
import { gameCheckCount, gameChecks, setSongProfile, trackSource, validateSong } from "../src/index.js";

interface Part { readonly instrument: string; readonly tracks: readonly (readonly number[])[] }
const songOf = (profileId: string, parts: readonly Part[], dur = rat(1, 8)): Song => {
  const players = parts.map((p, i): Player => ({ id: `p${i}`, name: p.instrument, instrument: { canonical: p.instrument } }));
  const tracks = parts.flatMap((p, i) =>
    p.tracks.map((pitches, k): Track => ({
      id: `t${i}-${k}`, playerId: `p${i}`, name: "t", color: "#000", role: "free", mute: false, solo: false, spelling: {},
      notes: pitches.map((pitch, n) => ({ id: `${i}-${k}-${n}`, start: rat(n * dur.n, dur.d), dur, pitch, vol: 8, tie: "none" as const })),
    })),
  );
  return { ...emptySong({ title: "", author: "", profileId }), players, tracks };
};
const none = { missing: { scores: 0, instruments: [] }, silent: 0, moved: { scores: 0, instruments: [] }, crowded: { scores: 0, limit: 3 }, long: 0, lengths: 0 };

describe("게임을 바꾼 곡에서 확인할 것 (gameChecks)", () => {
  it("두 게임에서 똑같이 들리는 짧은 곡은 확인할 것이 없다", () => {
    const c = gameChecks(songOf("pc", [{ instrument: "lute", tracks: [[60, 62, 64]] }]), MOBILE, PC);
    expect(c).toEqual(none);
    expect(gameCheckCount(c)).toBe(0);
  });

  it("없는 악기, 소리 나지 않는 음, 트랙 수, 글자 수를 센다", () => {
    const long = Array.from({ length: 900 }, (_, i) => 48 + (i * 7) % 12);
    const c = gameChecks(songOf("pc", [
      { instrument: "folk-guitar", tracks: [[60], [62]] },
      { instrument: "violin", tracks: [[60, 72, 80, 90]] },
      { instrument: "lute", tracks: [[60], long, [64], [65]] },
    ]), MOBILE, PC);
    expect(c.missing).toEqual({ scores: 1, instruments: ["folk-guitar"] });
    expect(c.silent).toBe(3);
    expect(c.crowded).toEqual({ scores: 1, limit: 3 });
    expect(c.long).toBe(1);
    expect(gameCheckCount(c)).toBeGreaterThanOrEqual(4);
  });

  it("다르게 들리는 악기는 몇 옥타브인지, 음마다 다르면 악기만 알린다", () => {
    for (const { id: canonical } of INSTRUMENTS) {
      if (isKit(canonical) || !instrumentInGame(PC, canonical) || !instrumentInGame(MOBILE, canonical)) continue;
      const pitches = Array.from({ length: 84 }, (_, i) => i + 12);
      const by = new Set(pitches.flatMap((p) => {
        const [a, b] = [heardPitch(MOBILE, canonical, p), heardPitch(PC, canonical, p)];
        return a === undefined || b === undefined ? [] : [b - a];
      }));
      const c = gameChecks(songOf("pc", [{ instrument: canonical, tracks: [pitches] }]), MOBILE, PC);
      const same = [...by].every((x) => x === 0);
      expect(c.moved.scores, canonical).toBe(same ? 0 : 1);
      if (!same) expect(c.moved.instruments[0], canonical).toEqual(by.size === 1 ? { instrument: canonical, octaves: [...by][0]! / 12 } : { instrument: canonical });
      expect(c.silent, canonical).toBe(pitches.filter((p) => heardPitch(PC, canonical, p) === undefined).length);
    }
  });

  it("마비노기에서 모바일로 바꾸면 틱으로 나눈 길이를 쓸 수 없는 자리로 센다", () => {
    const s = songOf("mobile", [{ instrument: "lute", tracks: [[60, 62]] }], rat(7, 384));
    expect(gameChecks(s, PC, MOBILE).lengths).toBeGreaterThan(0);
    expect(gameChecks({ ...s, meta: { ...s.meta, profileId: "pc" } }, MOBILE, PC).lengths).toBe(0);
  });

  it("센 수는 곡 검사의 진단 수와 같다", () => {
    const s = songOf("pc", INSTRUMENTS.map(({ id: canonical }) => ({ instrument: canonical, tracks: [[12, 24, 39, 42, 60, 72, 84, 95], [60], [60], [60]] })));
    const found = validateSong(s, PC);
    const c = gameChecks(s, MOBILE, PC);
    const scores = (code: string) => new Set(found.filter((d) => d.code === code).map((d) => d.playerId)).size;
    expect(c.missing.scores).toBe(scores("instrument-not-in-game"));
    expect(c.crowded.scores).toBe(scores("player-channel-limit"));
    expect(c.silent).toBe(found.filter((d) => d.code === "silent-pitch" || d.code === "drum-other-pitch").length);
    expect(c.missing.scores).toBeGreaterThan(0);
    expect(c.silent).toBeGreaterThan(0);
  });
});

describe("게임 바꾸기는 곡의 게임 말고 아무것도 바꾸지 않는다", () => {
  it("모바일에서 마비노기로, 다시 모바일로", () => {
    const s = songOf("mobile", [{ instrument: "violin", tracks: [[60, 72, 90], [61]] }, { instrument: "xylophone", tracks: [[60, 61]] }], rat(1, 12));
    const pc = setSongProfile("pc", "게임").apply(s);
    expect({ ...pc, meta: { ...pc.meta, profileId: "mobile" } }).toEqual(s);
    expect(pc.tracks).toBe(s.tracks);
    expect(pc.players).toBe(s.players);
    const back = setSongProfile("mobile", "게임").apply(pc);
    expect(back).toEqual(s);
    expect(back.tracks.map((t) => trackSource(back, t).text)).toEqual(s.tracks.map((t) => trackSource(s, t).text));
  });
});
