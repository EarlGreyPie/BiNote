import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assignTab, MOBILE_PROFILE, toFloat } from "@mmlce/core";
import { analyzeGp, midiToSong, suggestPlan, type GpScore } from "@mmlce/midi";
import { gpFormat, legacyText, readGpFile } from "../src/lib/gpRead";
import { TUNINGS } from "../src/lib/tunings";

const fixture = (name: string) => {
  const b = readFileSync(new URL(`../../../packages/midi/test/fixtures/gp/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
async function read(name: string): Promise<GpScore> {
  const r = await readGpFile(fixture(name));
  if (!r.ok) throw new Error(r.reason);
  return r.score;
}
const tuningName = (s: readonly number[]) => Object.entries(TUNINGS).find(([, t]) => t.strings.join() === s.join())?.[0];

describe("기타 프로 파일 읽기", () => {
  it.each([["t.gp3", "Guitar Pro 3"], ["t.gp4", "Guitar Pro 4"], ["t.gp5", "Guitar Pro 5"]])("%s: 줄, 프렛, 카포, 되돌이", async (file, format) => {
    const score = await read(file);
    expect(score.format).toBe(format);
    expect(score.tracks).toHaveLength(1);
    const t = score.tracks[0]!;
    expect([t.name, t.capo, t.strings]).toEqual(["Guitar", 2, [64, 59, 55, 50, 45, 40]]);
    // 만든 파일: 마디 m의 b번째 음은 (m+b)%6 + 1번 줄 m+b 프렛
    const got = t.bars.map((voices) => voices[0]!.map((b) => `${b.notes[0]!.string}/${b.notes[0]!.fret}/${b.notes[0]!.pitch}`));
    const want = [0, 1, 2, 3].map((m) => [0, 1, 2, 3].map((b) => `${((m + b) % 6) + 1}/${m + b}/${t.strings[(m + b) % 6]! + 2 + m + b}`));
    expect(got).toEqual(want);
    // 해머링은 같은 줄 다음 음이 없어 잇는 음이 아니다
    expect(t.bars[0]![0]!.map((b) => [!!b.notes[0]!.bend, b.notes[0]!.slideOut, b.notes[0]!.hammer])).toEqual([[false, undefined, undefined], [true, undefined, undefined], [false, "next", undefined], [false, undefined, undefined]]);
    const { report, analysis } = analyzeGp(score);
    expect([report.barsWritten, report.barsPlayed]).toEqual([4, 5]);
    expect(analysis.tempo[0]!.bpm).toBe(90);
  });

  it("demo.gp: 트랙, 튜닝, 구간, 템포를 읽고 줄·프렛이 타브에 그대로 놓인다", async () => {
    const score = await read("demo.gp");
    expect(score.format).toBe("Guitar Pro 7");
    const { analysis, report } = analyzeGp(score, { tuningName });
    expect(analysis.parts.map((p) => [p.name, p.tab, p.notes.length])).toEqual([
      ["Acoustic", { tuning: "dropD", capo: 2 }, 68],
      ["Lead", { tuning: "standard", capo: 0 }, 9],
      ["Bass", { tuning: "bass4", capo: 0 }, 20],
    ]);
    expect(report).toMatchObject({ barsWritten: 6, barsPlayed: 8, sections: 2, unresolved: 0 });
    expect(analysis.tempo.map((t) => t.bpm)).toEqual([96, 112]);
    const { song } = midiToSong(analysis, { ...suggestPlan(analysis, MOBILE_PROFILE), quantize: { exact: true } }, MOBILE_PROFILE);
    let same = 0;
    analysis.parts.forEach((part, k) => {
      const player = song.players[k]!;
      const strings = player.tab!.strings ?? TUNINGS[player.tab!.tuning as keyof typeof TUNINGS].strings;
      const notes = song.tracks.filter((t) => t.playerId === player.id).flatMap((t) => t.notes);
      const shown = new Set(assignTab(notes, { strings, capo: player.tab!.capo, maxFret: 24 }).flatMap((e) => e.notes.map((n) => `${toFloat(e.start)}:${n.at?.string}/${n.at?.fret}`)));
      for (const n of part.notes) if (shown.has(`${toFloat(n.start)}:${n.string}/${n.pitch - strings[n.string! - 1]! - player.tab!.capo}`)) same++;
    });
    expect(same).toBe(97);
  });

  it("기타 프로가 아니거나 깨진 파일, 받지 못함을 가린다", async () => {
    const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
    expect(await readGpFile(bytes("hello"))).toEqual({ ok: false, reason: "file" });
    expect(await readGpFile(bytes("PK\u0003\u0004broken"))).toEqual({ ok: false, reason: "file" });
    expect(await readGpFile(fixture("demo.gp").slice(0, 900))).toEqual({ ok: false, reason: "file" });
    expect(await readGpFile(fixture("t.gp5").slice(0, 900))).toEqual({ ok: false, reason: "file" });
    expect(await readGpFile(fixture("t.gp5"), () => Promise.reject(new Error("offline")))).toEqual({ ok: false, reason: "download" });
    expect(await gpFormat(new TextEncoder().encode("BCFZ...."))).toMatchObject({ name: "Guitar Pro 6" });
  });

  it("3·4·5의 글: 한국어, 일본어, UTF-8, 서유럽", () => {
    const latin = (...b: number[]) => new TextDecoder("windows-1252").decode(Uint8Array.from(b));
    expect(legacyText(latin(0xb1, 0xe2, 0xc5, 0xb8))).toBe("기타");
    expect(legacyText(latin(0x83, 0x4d, 0x83, 0x5e, 0x81, 0x5b))).toBe("ギター");
    expect(legacyText(latin(...new TextEncoder().encode("기타")))).toBe("기타");
    expect(legacyText("Café")).toBe("Café");
    expect(legacyText("Guitar")).toBe("Guitar");
  });
});
