import { describe, expect, it } from "vitest";
import { INSTRUMENTS } from "@mmlce/core";
import { analyzeMidi, readMusicXml, readSmf, suggestInstrument, suggestInstrumentByName, writeSmf, type SmfEvent } from "../src/index.js";

// 국악 악보의 두 파트를 이름으로 알아봐 새 악기 칸 대금·거문고로 권한다 (1.1.0-beta.11, 후보는 가까운 플루트·류트). 피아노로 떨어지지 않게
const DAEGEUM = ["대금", "Daegeum", "daegum 1", "Taegum", "テグム", "大笒"];
const GEOMUNGO = ["거문고", "Geomungo", "Komungo", "gomungo", "コムンゴ", "玄琴"];

describe("국악기 이름으로 가져오기 추천", () => {
  it("대금 → 대금, 거문고 → 거문고 (후보 플루트·류트)", () => {
    for (const name of DAEGEUM) expect(suggestInstrumentByName(name), name).toEqual({ canonical: "daegeum", matched: true, alternatives: ["flute", "chalumeau"] });
    for (const name of GEOMUNGO) expect(suggestInstrumentByName(name), name).toEqual({ canonical: "geomungo", matched: true, alternatives: ["lute", "harp"] });
    expect(suggestInstrumentByName("Flute")).toBeUndefined();
    expect(suggestInstrumentByName("가야금")).toBeUndefined();
  });

  it("추천과 후보는 모두 지금 악기 목록(INSTRUMENTS)에 있는 악기다", () => {
    const ids = new Set(INSTRUMENTS.map((i) => i.id));
    for (const name of [...DAEGEUM, ...GEOMUNGO]) {
      const s = suggestInstrumentByName(name)!;
      for (const id of [s.canonical, ...s.alternatives]) expect(ids.has(id), `${name} ${id}`).toBe(true);
    }
  });

  it("MIDI: 트랙 이름이 번호보다 앞선다 (대금 트랙이 피아노 0번이어도 대금)", () => {
    const track = (name: string, program: number, channel: number): SmfEvent[] => [
      { tick: 0, type: "name", text: name },
      { tick: 0, type: "program", channel, program },
      { tick: 0, type: "noteOn", channel, pitch: 72, velocity: 100 },
      { tick: 480, type: "noteOff", channel, pitch: 72 },
    ];
    const smf = readSmf(writeSmf({ format: 1, ppq: 480, tracks: [{ events: track("대금", 0, 0) }, { events: track("거문고", 0, 1) }, { events: track("Piano", 0, 2) }] }));
    const parts = analyzeMidi(smf).parts;
    expect(parts.map((p) => [p.name, p.suggestion.canonical, p.suggestion.matched])).toEqual([
      ["대금", "daegeum", true],
      ["거문고", "geomungo", true],
      ["Piano", "piano", true],
    ]);
    // 번호만 있는 MIDI(이름 없음)는 그대로 번호로 추천한다
    expect(suggestInstrument(0).canonical).toBe("piano");
  });

  it("MusicXML: 파트 이름으로 추천하고, 원래 소리(GM)는 샤쿠하치·고토로 짐작한다", () => {
    const part = (id: string) =>
      `<part id="${id}"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure></part>`;
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>대금</part-name></score-part><score-part id="P2"><part-name>Geomungo</part-name></score-part></part-list>${part("P1")}${part("P2")}</score-partwise>`;
    const { analysis } = readMusicXml(xml);
    expect(analysis.parts.map((p) => [p.name, p.program, p.suggestion.canonical, p.suggestion.matched])).toEqual([
      ["대금", 77, "daegeum", true],
      ["Geomungo", 107, "geomungo", true],
    ]);
  });
});
