import { emptySong, MOBILE_PROFILE, rat, type InstrumentRef, type Note, type Song } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { instrumentRows, sameInstrumentIds, scopeGroup, scoreScope } from "../src/lib/paneScope";
import { PRESET_BINDINGS } from "../src/lib/keymap";
import { scoreGroups } from "../src/lib/scores";
import { planVolumeStep } from "../src/lib/trackVolumeStep";
import { viewAllows } from "../src/lib/viewRules";

const note = (id: string, start: number, vol: number, tie: Note["tie"] = "none"): Note => ({ id, start: rat(start, 4), dur: rat(1, 4), pitch: 60, vol, tie });

/** 악보마다 악기와 트랙들 (트랙이 자기 악기를 가지면 적는다) */
function song(scores: readonly { inst: InstrumentRef; tracks: readonly { own?: InstrumentRef; notes?: Note[] }[] }[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: scores.map((s, i) => ({ id: `p${i}`, name: `P${i}`, instrument: s.inst })),
    tracks: scores.flatMap((s, i) =>
      s.tracks.map((tr, k) => ({
        id: `p${i}t${k}`, playerId: `p${i}`, name: "", color: "", role: "free" as const, mute: false, solo: false, notes: tr.notes ?? [], spelling: {},
        ...(tr.own ? { instrument: tr.own } : {}),
      })),
    ),
  };
}
const lute = { canonical: "lute" };
const flute = { canonical: "flute" };

describe("악기마다 줄", () => {
  const s = song([
    { inst: lute, tracks: [{ notes: [note("a", 0, 7, "next"), note("b", 1, 7), note("c", 2, 0)] }, { own: flute, notes: [note("d", 0, 9)] }] },
    { inst: flute, tracks: [{ notes: [note("e", 0, 12)] }, {}] },
    { inst: { canonical: "lute", packId: "my.dls" }, tracks: [{ notes: [note("f", 0, 4)] }] },
  ]);
  const groups = scoreGroups(s, 6);

  it("트랙이 실제로 내는 악기로 묶고, 악보가 달라도 한 줄이며, 고른 사운드팩은 가르지 않는다", () => {
    expect(instrumentRows(s, groups).map((r) => [r.key, r.scores, r.trackIds])).toEqual([
      ["lute", [1, 3], ["p0t0", "p2t0"]],
      ["flute", [1, 2], ["p0t1", "p1t0", "p1t1"]],
    ]);
    expect(sameInstrumentIds(s, "p1t0")).toEqual(["p0t1", "p1t0", "p1t1"]);
    expect(sameInstrumentIds(s, "없음")).toEqual([]);
  });

  it("화면 이름이 다른 팩 번호 악기(하프, 하프(24.2))는 다른 줄이다", () => {
    const h = song([{ inst: { canonical: "harp" }, tracks: [{}] }, { inst: { canonical: "harp", program: 2 * 512 + 24 }, tracks: [{}] }, { inst: { canonical: "harp", program: 24 }, tracks: [{}] }]);
    expect(instrumentRows(h, scoreGroups(h, 6)).map((r) => r.trackIds)).toEqual([["p0t0", "p2t0"], ["p1t0"]]);
  });

  it("악기 +1은 두 악보의 v를 함께 올리고 &로 이은 음과 v0, 빈 트랙을 지킨다", () => {
    const ids = new Set(sameInstrumentIds(s, "p0t0"));
    const { changes } = planVolumeStep(s.tracks.filter((tr) => ids.has(tr.id)), 1, MOBILE_PROFILE);
    expect(changes.map((c) => [c.trackId, c.notes.map((n) => n.vol)])).toEqual([["p0t0", [8, 8, 0]], ["p2t0", [5]]]);
  });
});

describe("고른 악보", () => {
  it("앞 악보가 없어져 번호가 바뀌어도 같은 악보를 가리키고, 그 악보가 없어지면 undefined", () => {
    const three = song([{ inst: lute, tracks: [{}] }, { inst: flute, tracks: [{}, {}, {}, {}] }]);
    const groups = scoreGroups(three, 3);
    const scope = scoreScope(groups, 3);
    expect(scopeGroup(groups, scope)?.trackIds).toEqual(["p1t3"]);
    const less: Song = { ...three, players: three.players.slice(1), tracks: three.tracks.slice(1) };
    expect(scopeGroup(scoreGroups(less, 3), scope)).toMatchObject({ number: 2, trackIds: ["p1t3"] });
    expect(scopeGroup(scoreGroups(less, 6), scope)).toBeUndefined();
    expect(scoreScope(groups, 9)).toBeUndefined();
  });
});

describe("곡·악보 볼륨 명령", () => {
  it("세 보기에서 되고, 어느 기본 키 설정에도 키가 없다", () => {
    for (const c of ["score.volumeUp", "score.volumeDown", "song.volumeUp", "song.volumeDown", "bars.volumeUp", "bars.volumeDown", "song.volumeSheet"] as const) {
      for (const v of ["roll", "tab", "staff"] as const) expect(viewAllows(v, c)).toBe(true);
      for (const b of Object.values(PRESET_BINDINGS)) expect(b[c] ?? []).toEqual([]);
    }
  });
});
