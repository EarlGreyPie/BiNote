import { History, MOBILE_PROFILE, rat, shiftFifths, emptySong, trackInstrument, type InstrumentRef, type KeyEvent, type Player, type Song, type Track } from "@mmlce/core";
import { describe, expect, test } from "vitest";
import {
  applyCase,
  bestOctave,
  canPlaySlot,
  caseSong,
  caseStats,
  countCase,
  heardOctave,
  instrumentAdvice,
  instrumentKey,
  instrumentSlots,
  KEY_SHIFTS,
  parseTrackText,
  pitchedInstruments,
  shiftKeys,
  toneOf,
  validateSong,
  type InstrumentCase,
  type InstrumentRow,
} from "../src/index.js";

const P = MOBILE_PROFILE;
const player = (id: string, canonical: string, extra: Partial<Player> = {}): Player => ({ id, name: canonical, instrument: { canonical }, ...extra });
const track = (id: string, playerId: string, text: string, instrument?: InstrumentRef): Track => ({ id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, mml: { text }, ...(instrument ? { instrument } : {}) });
const song = (players: Player[], tracks: Track[], keys?: KeyEvent[]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks, ...(keys ? { keys } : {}) });
const one = (canonical: string, text: string, keys?: KeyEvent[]) => song([player("p1", canonical)], [track("a", "p1", text)], keys);
const c = (semitones: number, instruments: InstrumentCase["instruments"] = {}, octaves: InstrumentCase["octaves"] = {}): InstrumentCase => ({ semitones, instruments, octaves });
const pitches = (s: Song, id = "a") => s.tracks.find((t) => t.id === id)!.notes.map((n) => n.pitch);
const slotOf = (s: Song) => instrumentSlots(s, P)[0]!;

describe("조표 옮기기", () => {
  test("반음마다 표가 적은 쪽으로 적는다", () => {
    expect(KEY_SHIFTS.map((s) => shiftFifths(0, s))).toEqual([6, 1, -4, 3, -2, 5, 0, -5, 2, -3, 4, -1, 6]);
  });
  test("올림표 6개와 내림표 6개는 원래 조표의 방향을 따른다", () => {
    expect(shiftFifths(1, -1)).toBe(6);
    expect(shiftFifths(-1, 1)).toBe(-6);
  });
  test("옥타브째 옮기면 적어 둔 조표 그대로다", () => {
    expect(shiftFifths(7, 12)).toBe(7);
    expect(shiftKeys({ keys: [{ at: rat(0), fifths: 7 }], timeSig: [] }, 12)).toBeUndefined();
  });
  test("곡 가운데의 조표도 함께 옮기고, 조표를 정하지 않은 곡은 그대로 둔다", () => {
    const keys = [{ at: rat(0), fifths: 1 }, { at: rat(2), fifths: -3 }];
    expect(caseSong(one("piano", "cdef", keys), P, c(2))!.keys).toEqual([{ at: rat(0), fifths: 3 }, { at: rat(2), fifths: -1 }]);
    expect(caseSong(one("piano", "cdef"), P, c(2))!.keys).toBeUndefined();
  });
  test("조표가 곡 가운데서 시작하면 그 앞의 다장조도 옮긴다", () => {
    expect(shiftKeys({ keys: [{ at: rat(4), fifths: 1 }], timeSig: [] }, 2)).toEqual([{ at: rat(0), fifths: 2 }, { at: rat(4), fifths: 3 }]);
  });
});

describe("경우를 곡에 적용", () => {
  const band = song([player("p1", "piano"), player("p2", "bass-drum")], [track("a", "p1", "o4cde"), track("b", "p1", "o4g", { canonical: "lute" }), track("d", "p2", "o4cc")], [{ at: rat(0), fifths: 1 }]);

  test("타악기는 옮기지 않고, 악기가 섞인 악보는 악기마다 따로 바꾼다", () => {
    expect(instrumentSlots(band, P).map((s) => [s.key, s.pitchless])).toEqual([["p1:piano", false], ["p1:lute", false], ["p2:bass-drum", true]]);
    const next = caseSong(band, P, c(3, { "p1:piano": "flute" }, { "p1:piano": 1 }))!;
    expect(pitches(next)).toEqual([75, 77, 79]);
    expect(pitches(next, "b")).toEqual([70]);
    expect(pitches(next, "d")).toEqual([60, 60]);
    expect(next.players[0]!.instrument.canonical).toBe("flute");
    expect(next.tracks[1]!.instrument!.canonical).toBe("lute");
  });
  test.each([
    ["플루트가 앞 트랙", ["flute", undefined]],
    ["플루트가 뒤 트랙", [undefined, "flute"]],
  ] as const)("한 악보에 섞인 악기를 함께 바꿔도 저마다 고른 악기가 된다: %s", (_, own) => {
    const mixed = song([player("p1", "piano")], own.map((canonical, i) => track(`t${i}`, "p1", "o4cde", canonical && { canonical })));
    const heard = (choice: InstrumentCase["instruments"]) => {
      const next = caseSong(mixed, P, c(0, choice))!;
      return Object.fromEntries(next.tracks.map((t, i) => [own[i] ?? "piano", trackInstrument(next, t).canonical]));
    };
    expect(heard({ "p1:flute": "piano", "p1:piano": "violin" })).toEqual({ flute: "piano", piano: "violin" });
    expect(heard({ "p1:flute": "violin", "p1:piano": "violin" })).toEqual({ flute: "violin", piano: "violin" });
    expect(heard({ "p1:flute": "piano", "p1:piano": "flute" })).toEqual({ flute: "piano", piano: "flute" });
    expect(heard({ "p1:flute": "piano" })).toEqual({ flute: "piano", piano: "piano" });
  });
  test("바뀌는 것이 없으면 글도 그대로다", () => {
    expect(caseSong(band, P, c(0))).toBe(band);
    const only = caseSong(band, P, c(0, { "p1:lute": "harp" }))!;
    expect(only.tracks[0]).toBe(band.tracks[0]);
  });
  test("MIDI 범위를 넘으면 적용할 수 없다", () => {
    expect(caseSong(one("piano", "o9g"), P, c(1))).toBeUndefined();
    expect(countCase(one("piano", "o9g"), P, c(1))).toBeUndefined();
  });
  test("실행 취소 한 번으로 음, 악기, 조표가 함께 돌아온다", () => {
    const history = new History(band);
    const next = history.run(applyCase(P, c(2, { "p1:piano": "harp" }), "악기와 조"));
    expect([next.players[0]!.instrument.canonical, pitches(next)[0], next.keys![0]!.fifths]).toEqual(["harp", 62, 3]);
    const back = history.undo()!;
    expect([back.players[0]!.instrument.canonical, pitches(back)[0], back.keys![0]!.fifths]).toEqual(["piano", 60, 1]);
  });
  test("칠 수 없게 된 타브 줄만 지운다", () => {
    const s = one("folk-guitar", "o4cd");
    const tab: Song = { ...s, tracks: [{ ...s.tracks[0]!, notes: s.tracks[0]!.notes.map((n) => ({ ...n, tabString: 2 })) }] };
    const next = caseSong(tab, P, c(-1), { playable: (_p, string, pitch) => string === 2 && pitch >= 60 })!;
    expect(next.tracks[0]!.notes.map((n) => n.tabString)).toEqual([undefined, 2]);
  });
});

describe("값", () => {
  test("곡 검사의 알림 수와 같다", () => {
    const s = song([player("p1", "flute"), player("p2", "violin")], [track("a", "p1", "t60o2cdefgab>cl1&c&c&c&cd4&g4"), track("b", "p2", "t60o4l2b&>c+&c&<al1a&a&a")]);
    for (const semitones of KEY_SHIFTS) {
      const next = caseSong(s, P, c(semitones))!;
      const issues = validateSong(next, P);
      const stats = caseStats(next, P);
      const count = (code: string) => issues.filter((x) => x.code === code).length;
      expect([stats.cut, stats.tied]).toEqual([count("sample-cut"), count("tie-across-boundary") + count("tie-wrong-pitch") + count("tie-high-pitch")]);
    }
    const plain = one("flute", "o1cdefgab>c");
    expect(caseStats(plain, P).folded).toBe(validateSong(plain, P).filter((x) => x.code === "pitch-fold").length);
  });
  test("&로 이은 음은 접히는 음 하나로 세고, 쉼표가 있으면 경계를 넘는 자리로 세지 않는다", () => {
    expect(caseStats(one("flute", "o1c&c&cd"), P).folded).toBe(2);
    expect(caseStats(one("piano", "o4d+e"), P)).toMatchObject({ crossed: 1, tied: 0 });
    expect(caseStats(one("piano", "o4d+&e"), P)).toMatchObject({ crossed: 1, tied: 1 });
    expect(caseStats(one("piano", "o4d+re"), P)).toMatchObject({ crossed: 0, tied: 0 });
  });
  test("재지 않은 악기는 0이 아니라 모름이다", () => {
    for (const canonical of ["daegeum", "geomungo"]) {
      const stats = caseStats(one(canonical, "o1cde"), P);
      expect(stats).toMatchObject({ folded: undefined, crossed: undefined, cut: undefined, partial: true });
      expect(stats.chars).toBeGreaterThan(0);
      expect(toneOf(P, canonical)).toBeUndefined();
    }
    const mixed = song([player("p1", "piano"), player("p2", "daegeum")], [track("a", "p1", "o1c"), track("b", "p2", "o1c")]);
    expect(caseStats(mixed, P)).toMatchObject({ folded: 1, partial: true });
  });
  test("번호로만 아는 악기는 실제 악기로 세고, 악기를 바꾸면 새 악기로 센다", () => {
    const s = one("#42.3", "o1a");
    const scope = { sounding: { a: "flute" } };
    expect(countCase(s, P, c(0))!.folded).toBe(0);
    expect(countCase(s, P, c(0), scope)!.folded).toBe(1);
    expect(countCase(s, P, c(0, { [slotOf(s).key]: "piano" }), scope)!.folded).toBe(0);
  });
});

describe("옥타브", () => {
  test("접히는 음이 가장 적은 옥타브로 정하고 지금 악기는 그대로 둔다", () => {
    const s = one("piano", "o2cde>c");
    expect(bestOctave(s, P, slotOf(s), "flute", 0)).toBe(1);
    const low = one("flute", "o1cde");
    expect(bestOctave(low, P, slotOf(low), "flute", 0)).toBe(0);
  });
  test("오르골은 내려도 접히지 않을 때만 −1이고, 실제 높이를 알려 준다", () => {
    const mid = one("piano", "o4cde");
    const low = one("piano", "o1efg>g");
    expect(bestOctave(mid, P, slotOf(mid), "music-box", 0)).toBe(-1);
    expect(bestOctave(low, P, slotOf(low), "music-box", 0)).toBe(0);
    expect([heardOctave(P, "piano", "music-box", -1), heardOctave(P, "piano", "music-box", 0)]).toEqual([0, 1]);
  });
});

describe("추천과 고를 수 있는 악기", () => {
  const rowsOf = (s: Song): InstrumentRow[] => {
    const slot = slotOf(s);
    return pitchedInstruments(P).map((canonical) => {
      const octave = bestOctave(s, P, slot, canonical, 0);
      return { canonical, octave, stats: countCase(s, P, c(0, { [slot.key]: canonical }, { [slot.key]: octave })) };
    });
  };
  test("소리 종류가 같은 악기가 먼저이고, 재지 않은 악기와 장식품 악기는 없다", () => {
    const got = instrumentAdvice(P, rowsOf(one("violin", "o4cdefg")), "violin");
    expect(got).toHaveLength(3);
    expect(got.map((x) => toneOf(P, x))).toEqual(["holds", "holds", "holds"]);
    for (const from of pitchedInstruments(P)) for (const x of instrumentAdvice(P, rowsOf(one(from, "o4l1cdefg")), from)) expect(["daegeum", "geomungo", "music-box", "gramophone", from]).not.toContain(x);
  });
  test("지금보다 접히거나 먼저 끝나는 음이 많아지면 추천하지 않는다", () => {
    const got = instrumentAdvice(P, rowsOf(one("piano", "t60o4l1cde")), "piano");
    expect(got).not.toContain("xylophone");
    expect(got).not.toContain("cat-harmonica");
  });
  test("지금 악기의 값을 모르면 추천하지 않는다", () => {
    expect(instrumentAdvice(P, rowsOf(one("daegeum", "o4c")), "daegeum")).toEqual([]);
  });
  test("오르골은 악보가 하나이고 트랙이 셋까지일 때만", () => {
    const three = song([player("p1", "piano")], ["a", "b", "x"].map((id) => track(id, "p1", "c")));
    const four = { ...three, tracks: [...three.tracks, track("y", "p1", "c")] };
    const two = song([player("p1", "piano"), player("p2", "lute")], [track("a", "p1", "c"), track("b", "p2", "c")]);
    expect([three, four, two].map((s) => canPlaySlot(s, P, slotOf(s), "music-box"))).toEqual([true, false, false]);
    expect(canPlaySlot(four, P, slotOf(four), "lute")).toBe(true);
    expect(slotOf(three).key).toBe(instrumentKey("p1", "piano"));
  });
});
