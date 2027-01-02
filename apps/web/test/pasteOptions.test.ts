import { describe, expect, it } from "vitest";
import { INSTRUMENTS, instrumentsOf, MOBILE_PROFILE, PC_PROFILE } from "@mmlce/core";
import { findMmlAtBlocks, readMmlAt } from "@mmlce/fileio";
import { pasteChoices, pasteInstrumentNames, pasteInstrumentRef, replaceSources } from "../src/lib/pasteOptions";

const CHOICES = pasteChoices(MOBILE_PROFILE);

describe("MML@ 붙여넣기 창: 고를 수 있는 악기", () => {
  it("악보 더하기와 같은 전체 악기(모바일 전용·타악기 포함)를 고를 수 있다", () => {
    expect(CHOICES.map((i) => i.id)).toEqual(instrumentsOf(MOBILE_PROFILE).map((i) => i.id));
    // 드럼은 PC 곡이거나 글을 PC로 읽을 때만
    expect(CHOICES.some((i) => i.id === "drum")).toBe(false);
    expect(pasteChoices(MOBILE_PROFILE, PC_PROFILE).map((i) => i.id)).toEqual(INSTRUMENTS.map((i) => i.id));
    // 모바일 전용(번호 없음)·타악기도 빠짐없이 (악기를 더하면 저절로 따라온다)
    const special = CHOICES.filter((i) => i.program === undefined || i.percussion).map((i) => i.id);
    expect(special.length).toBeGreaterThanOrEqual(6);
    for (const id of special) expect(CHOICES.some((i) => i.id === id), id).toBe(true);
  });

  it("번호가 알려진 악기는 번호를, 모바일 전용 악기는 공통 ID만 적는다", () => {
    expect(pasteInstrumentRef("piano", CHOICES)).toEqual({ canonical: "piano", program: 21 });
    expect(pasteInstrumentRef("folk-guitar", CHOICES)).toEqual({ canonical: "folk-guitar" });
    expect(pasteInstrumentRef("bass-drum", CHOICES)).toEqual({ canonical: "bass-drum", program: 66 });
    expect(pasteInstrumentRef("없는 악기", CHOICES)).toEqual({ canonical: "lute", program: 0 });
    for (const inst of CHOICES) expect(pasteInstrumentRef(inst.id, CHOICES), inst.id).toEqual(inst.program === undefined ? { canonical: inst.id } : { canonical: inst.id, program: inst.program });
  });

  it("모바일 전용 악기를 기본 악기로 고르면 붙여넣은 연주자가 그 악기를 쓴다", () => {
    const { song } = readMmlAt("MML@c;", { instrumentNames: pasteInstrumentNames(CHOICES), instrument: pasteInstrumentRef("harmonica", CHOICES) });
    expect(song.players.map((p) => p.instrument)).toEqual([{ canonical: "harmonica" }]);
  });
});

describe("MML@ 붙여넣기 창: 머리줄 악기 이름", () => {
  it("5개 언어 이름과 공통 ID로 악기를 알아본다", () => {
    const names = pasteInstrumentNames(CHOICES);
    const text = "류트 1권\nMML@c;\nフルート\nMML@d;\nViolin (1/2)\nMML@e;\nmusic box\nMML@f;";
    expect(findMmlAtBlocks(text, names).map((b) => b.instrument?.canonical)).toEqual(["lute", "flute", "violin", "music-box"]);
  });

  it("모바일 전용 악기와 타악기 이름도 알아보고, 겹치는 이름은 긴 쪽을 쓴다", () => {
    const names = pasteInstrumentNames(CHOICES);
    const text = "포크 기타\nMML@c;\n냥모니카\nMML@d;\n하모니카 2권\nMML@e;\n축음기\nMML@f;\n큰북\nMML@g;\nCat harmonica\nMML@a;";
    expect(findMmlAtBlocks(text, names).map((b) => b.instrument)).toEqual([
      { canonical: "folk-guitar" },
      { canonical: "cat-harmonica" },
      { canonical: "harmonica" },
      { canonical: "gramophone" },
      { canonical: "bass-drum", program: 66 },
      { canonical: "cat-harmonica" },
    ]);
  });

  it("악기를 읽은 연주자는 고른 기본 악기 대신 그 악기를 쓴다", () => {
    const { song } = readMmlAt("하프\nMML@c;\nMML@d;", { instrumentNames: pasteInstrumentNames(CHOICES), instrument: { canonical: "flute", program: 4 } });
    expect(song.players.map((p) => p.instrument.canonical)).toEqual(["harp", "flute"]);
  });
});

describe("MML@ 붙여넣기 창: 지금 트랙 덮어쓰기", () => {
  it("글 안 모든 악보의 트랙을 하나씩 고를 수 있게 늘어놓는다", () => {
    expect(replaceSources(findMmlAtBlocks("MML@cde,o3c;\nMML@efg;"))).toEqual([
      { score: 1, track: 1, text: "cde" },
      { score: 1, track: 2, text: "o3c" },
      { score: 2, track: 1, text: "efg" },
    ]);
  });
});
