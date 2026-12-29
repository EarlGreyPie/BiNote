import { MOBILE_PROFILE, type Song } from "@mmlce/core";
import { readProject } from "@mmlce/fileio";
import { bestOctave, countCase, instrumentAdvice, instrumentSlots, KEY_SHIFTS, pitchedInstruments, type CaseStats, type InstrumentRow } from "@mmlce/mml";
import { describe, expect, test } from "vitest";
import { EXAMPLE_FILES } from "../src/examples/index";
import type { ExampleId } from "../src/lib/examples";

/** 설계할 때 임시 시험으로 잰 값 (설계_악기와_조_비교 3장): 접히는 음, 음색 경계를 넘는 자리&그중 이은 자리, 먼저 끝나는 긴 음, 글자 수 */
const MEASURED: Record<ExampleId, { keys: string[]; instruments: string[] }> = {
  turkishMarch: {
    keys: [
      "-6: 0 55&0 0 1730",
      "-5: 0 49&0 0 1584",
      "-4: 0 43&0 0 1450",
      "-3: 0 34&0 0 1801",
      "-2: 0 20&0 0 1464",
      "-1: 0 21&0 0 1749",
      "0: 0 19&0 0 1545",
      "1: 0 10&0 0 1645",
      "2: 0 5&0 0 1709",
      "3: 0 11&0 0 1475",
      "4: 0 28&0 0 1774",
      "5: 0 42&0 0 1518",
      "6: 0 55&0 0 1728",
    ],
    instruments: [
      "lute 0: 0 19&0 0 1545",
      "mandolin 0: 0 19&0 0 1545",
      "flute 1: 0 5&0 0 1547",
      "chalumeau 1: 0 28&0 0 1547",
      "piano 0: 0 19&0 0 1545",
      "violin 0: 0 19&0 0 1545",
      "harp 0: 0 19&0 0 1545",
      "music-box 0: 0 18&0 0 1545",
      "folk-guitar 0: 0 19&0 0 1545",
      "harmonica 0: 0 19&0 0 1545",
      "cat-harmonica 1: 128 27&0 26 1547",
      "gramophone 0: 0 18&0 0 1545",
      "xylophone 0: 0 18&0 0 1545",
      "daegeum 0: 실측 전 1545",
      "geomungo 0: 실측 전 1545",
    ],
  },
  dannyBoy: {
    keys: [
      "-6: 0 20&1 2 433",
      "-5: 0 15&0 1 371",
      "-4: 0 15&0 2 404",
      "-3: 0 15&0 0 394",
      "-2: 0 13&0 0 367",
      "-1: 0 13&0 0 475",
      "0: 0 15&0 0 385",
      "1: 0 15&0 0 465",
      "2: 0 33&1 0 423",
      "3: 0 33&1 1 418",
      "4: 0 39&1 1 446",
      "5: 0 44&1 1 348",
      "6: 0 44&1 2 430",
    ],
    instruments: [
      "lute 0: 0 15&0 0 385",
      "mandolin 0: 0 15&0 0 385",
      "flute 1: 0 6&0 4 382",
      "chalumeau 1: 0 21&0 2 382",
      "piano 0: 0 15&0 0 385",
      "violin 0: 0 14&1 0 385",
      "harp 0: 0 15&0 0 385",
      "music-box -1: 0 6&0 8 387",
      "folk-guitar 0: 0 15&0 0 385",
      "harmonica 0: 0 15&0 0 385",
      "cat-harmonica 2: 20 44&1 89 382",
      "gramophone 0: 0 9&0 0 385",
      "xylophone -1: 0 6&0 7 387",
      "daegeum 0: 실측 전 385",
      "geomungo 0: 실측 전 385",
    ],
  },
  odeToJoy: {
    keys: [
      "-6: 0 2&0 0 264",
      "-5: 0 2&0 0 176",
      "-4: 0 2&0 0 258",
      "-3: 0 6&0 0 239",
      "-2: 0 6&0 0 227",
      "-1: 0 10&0 0 273",
      "0: 0 37&0 0 183",
      "1: 0 37&0 0 249",
      "2: 0 37&2 0 223",
      "3: 0 37&2 0 233",
      "4: 0 42&0 0 232",
      "5: 0 22&0 0 165",
      "6: 0 22&0 0 261",
    ],
    instruments: [
      "lute 0: 0 37&0 0 183",
      "mandolin 0: 0 37&0 0 183",
      "flute 0: 0 0&0 0 183",
      "chalumeau 0: 0 0&0 0 183",
      "piano 0: 0 37&0 0 183",
      "violin 0: 0 8&0 0 183",
      "harp 0: 0 37&0 0 183",
      "music-box -1: 0 17&0 0 186",
      "folk-guitar 0: 0 37&0 0 183",
      "harmonica 0: 0 37&0 0 183",
      "cat-harmonica 2: 14 22&0 119 185",
      "gramophone 0: 0 30&0 0 183",
      "xylophone -1: 0 17&0 0 186",
      "daegeum 0: 실측 전 183",
      "geomungo 0: 실측 전 183",
    ],
  },
};
const ADVICE: Record<ExampleId, string[]> = {
  turkishMarch: ["xylophone", "lute", "mandolin"],
  dannyBoy: ["lute", "mandolin", "piano"],
  odeToJoy: ["xylophone", "lute", "mandolin"],
};

const P = MOBILE_PROFILE;
const finalOf = (id: ExampleId): Song => readProject(EXAMPLE_FILES[id]).snapshots.find((s) => s.name === "lesson.final")!.song;
const text = (s: CaseStats) => (s.folded === undefined ? `실측 전 ${s.chars}` : `${s.folded} ${s.crossed}&${s.tied} ${s.cut} ${s.chars}`);

describe.each(Object.keys(MEASURED) as ExampleId[])("악기와 조 비교: 예제 %s", (id) => {
  const song = finalOf(id);
  const slot = instrumentSlots(song, P)[0]!;

  test("조 13가지의 값이 잰 값과 같다", () => {
    expect(KEY_SHIFTS.map((semitones) => `${semitones}: ${text(countCase(song, P, { semitones, instruments: {}, octaves: {} })!)}`)).toEqual(MEASURED[id].keys);
  });

  test("악기 15가지의 옥타브와 값이 잰 값과 같고, 추천이 정해져 있다", () => {
    const rows = pitchedInstruments(P).map((canonical): InstrumentRow => {
      const octave = bestOctave(song, P, slot, canonical, 0);
      return { canonical, octave, stats: countCase(song, P, { semitones: 0, instruments: { [slot.key]: canonical }, octaves: { [slot.key]: octave } }, { playerId: slot.playerId }) };
    });
    expect(rows.map((r) => `${r.canonical} ${r.octave}: ${text(r.stats!)}`)).toEqual(MEASURED[id].instruments);
    expect(instrumentAdvice(P, rows, slot.canonical)).toEqual(ADVICE[id]);
  });
});
