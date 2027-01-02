import { describe, expect, it } from "vitest";
import { heardPitch, MOBILE_PROFILE, PC_PROFILE, type Song } from "@mmlce/core";
import { carryNotes, phraseOf, planPasteAt, planPhrase, type PasteTarget } from "../src/index.js";
import { rat } from "@mmlce/core";
import { make, opts } from "./paste-helpers.js";

const into = (id: string) => new Map<string, PasteTarget>([["xt1", { kind: "track", trackId: id }]]);
const pitches = (s: Song, id = "t1") => s.tracks.find((t) => t.id === id)!.notes.map((n) => n.pitch);
const heard = (s: Song, instrument: string, id = "t1") => pitches(s, id).map((p) => heardPitch(s.meta.profileId === "pc" ? PC_PROFILE : MOBILE_PROFILE, instrument, p));

describe("다른 게임 곡에서 가져온 음: 들리던 높이를 지킨다", () => {
  for (const instrument of ["piano", "violin", "lute"]) {
    it(`이어 붙이기: 모바일 ${instrument} → 마비노기`, () => {
      const away = make([[instrument, "l4 o5cego5b"]], {}, "x");
      const home = make([[instrument, ""]], {}, "", "pc");
      const r = planPasteAt(home, away, { ...opts(home, away, 1, 1, 2), map: into("t1") });
      if (!r.ok) throw new Error(r.problem);
      expect(heard(r.song, instrument)).toEqual(away.tracks[0]!.notes.map((n) => heardPitch(MOBILE_PROFILE, instrument, n.pitch)));
      expect(r.stats.octaves).toBe(0);
      // 거꾸로도
      const home2 = make([[instrument, ""]]);
      const back: Song = { ...r.song, tracks: r.song.tracks.map((t) => ({ ...t, id: "xt1" })) };
      const b = planPasteAt(home2, back, { ...opts(home2, back, 1, 1, 2), map: into("t1") });
      if (!b.ok) throw new Error(b.problem);
      expect(pitches(b.song)).toEqual(away.tracks[0]!.notes.map((n) => n.pitch));
    });
  }

  it("이어 붙이기: 새 악보로 넣어도 같고, 낼 수 없는 높이는 옥타브가 달라진 수로 알린다", () => {
    const away = make([["piano", "l4 o1co4c"]], {}, "x");
    const home = make([["piano", ""]], {}, "", "pc");
    const r = planPasteAt(home, away, { ...opts(home, away, 1, 1, 1), map: new Map<string, PasteTarget>([["xt1", { kind: "newScore" }]]) });
    if (!r.ok) throw new Error(r.problem);
    const got = heard(r.song, "piano", "t2");
    expect(got.every((p) => p !== undefined)).toBe(true);
    const was = away.tracks[0]!.notes.map((n) => heardPitch(MOBILE_PROFILE, "piano", n.pitch));
    expect(r.stats.octaves).toBe(got.filter((p, k) => p !== was[k]).length);
  });

  it("악구: 모바일에서 담아 마비노기 악보에 넣는다. 반음을 옮기면 들리는 높이도 그만큼이다", () => {
    const away = make([["violin", "l4 o5cegb"]]);
    const made = phraseOf(away, new Set(away.tracks[0]!.notes.map((n) => n.id)), { keepOffset: false });
    if (!made.ok) throw new Error(made.problem);
    const home = make([["piano", ""]], {}, "", "pc");
    for (const semitones of [0, 2]) {
      const p = planPhrase(home, made.song, { at: rat(0), sameBar: false, mode: "overwrite", map: new Map<string, PasteTarget>([["t1", { kind: "track", trackId: "t1" }]]), semitones, volume: "keep" });
      if (!p.ok) throw new Error(p.problem);
      expect(heard(p.song, "piano")).toEqual(away.tracks[0]!.notes.map((n) => heardPitch(MOBILE_PROFILE, "violin", n.pitch)! + semitones));
    }
  });

  it("같은 게임, 가락과 타악기 사이는 적은 그대로다. 드럼 부위도 그대로다", () => {
    const piano = make([["piano", "l4 o4ce"]]).tracks[0]!.notes;
    expect(carryNotes(piano, MOBILE_PROFILE, MOBILE_PROFILE, "piano", "xylophone").notes).toBe(piano);
    expect(carryNotes(piano, MOBILE_PROFILE, PC_PROFILE, "piano", "drum").notes).toBe(piano);
    expect(carryNotes(piano, MOBILE_PROFILE, PC_PROFILE, "piano", "bass-drum").notes).toBe(piano);
  });

  it("높이가 바뀐 음은 타브 줄을 뗀다", () => {
    const notes = make([["piano", "l4 o4ce"]]).tracks[0]!.notes.map((n) => ({ ...n, tabString: 2 }));
    expect(carryNotes(notes, MOBILE_PROFILE, PC_PROFILE, "piano", "piano").notes.every((n) => n.tabString === undefined)).toBe(true);
    expect(carryNotes(notes, MOBILE_PROFILE, PC_PROFILE, "lute", "lute").notes.every((n) => n.tabString === 2)).toBe(true);
  });
});
