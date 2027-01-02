import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE, restoreMade, type Song } from "@mmlce/core";
import { analyzeGp, GP_CONVERTS, midiToSong, suggestPlan, type GpConvert, type GpScore } from "@mmlce/midi";
import { parseBendMade } from "../src/lib/bendOptions";
import { parseGateMade } from "../src/lib/gateOptions";
import { keptFrets } from "../src/lib/gpImport";
import { gpOpened } from "../src/lib/gpOpen";
import { readGpFile } from "../src/lib/gpRead";
import { parseGraceMade } from "../src/lib/graceOptions";
import { parseSlideMade } from "../src/lib/slideOptions";
import { parseTrillMade } from "../src/lib/trillOptions";

const PARSE = { bend: parseBendMade, slide: parseSlideMade, trill: parseTrillMade, gate: parseGateMade, grace: parseGraceMade } as const;

type Opened = ReturnType<typeof analyzeGp>["analysis"];
const convert = (analysis: Opened, techniques: readonly GpConvert[] = GP_CONVERTS): Song =>
  midiToSong(analysis, { ...suggestPlan(analysis, MOBILE_PROFILE), quantize: { exact: true }, techniques }, MOBILE_PROFILE).song;
async function file(name: string): Promise<Opened> {
  const b = readFileSync(new URL(`../../../packages/midi/test/fixtures/gp/${name}`, import.meta.url));
  const opened = gpOpened(await readGpFile(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
  if ("error" in opened) throw new Error(opened.error);
  return opened.analysis;
}
/** 트릴, 트레몰로 피킹, 꾸밈음이 든 악보 (시험 파일에는 없다) */
const ORNAMENTS: GpScore = {
  format: "Guitar Pro 7",
  title: "",
  bars: [{ beats: 4, unit: 4, fifths: 0 }],
  tracks: [{
    group: "1", name: "Guitar", program: 25, drum: false, strings: [64, 59, 55, 50, 45, 40], capo: 0,
    bars: [[[
      { dur: { type: 2, dots: 0 }, notes: [{ string: 1, fret: 0, pitch: 64, trill: { pitch: 66, length: 32 } }] },
      { dur: { type: 4, dots: 0 }, notes: [{ string: 1, fret: 3, pitch: 67 }], tremolo: 16 },
      { dur: { type: 8, dots: 0 }, notes: [{ string: 1, fret: 3, pitch: 67 }], grace: "before" },
      { dur: { type: 4, dots: 0 }, notes: [{ string: 1, fret: 5, pitch: 69 }] },
    ]]],
  }],
};

describe("옮긴 주법의 만든 기록", () => {
  // 창이 모르는 값이 기록에 있으면 "다시 고치기"가 처음 값으로 열려 소리가 달라진다
  it("창이 기록의 설정을 고치지 않고 그대로 읽는다", async () => {
    const seen = new Set<string>();
    for (const analysis of [await file("demo.gp"), await file("t.gp5"), analyzeGp(ORNAMENTS).analysis]) {
      for (const r of convert(analysis).made ?? []) {
        seen.add(r.tool);
        const { choice } = r.options as { choice: object };
        expect(PARSE[r.tool as keyof typeof PARSE](r.options).choice, r.tool).toMatchObject(choice);
      }
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(["bend", "gate", "grace", "slide", "trill"]));
  });

  it("기록을 모두 되돌리면 주법을 옮기지 않은 곡의 음이 된다", async () => {
    const analysis = await file("demo.gp");
    const song = convert(analysis, ["bend", "slide", "hammer", "palmMute", "staccato", "trill", "tremolo", "grace"]);
    // 주법이 더한 음은 "그대로 옮긴 줄·프렛"에 세지 않는다
    expect(keptFrets(song)).toBe(97);
    const back = restoreMade(song, song.made!.map((r) => r.id));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    const by = new Map(back.changes.map((c) => [c.trackId, c.notes]));
    const shown = (s: Song) => s.tracks.map((t) => (by.get(t.id) && s === song ? by.get(t.id)! : t.notes).map((n) => `${n.start.n}/${n.start.d} ${n.pitch} ${n.dur.n}/${n.dur.d} ${n.vol} ${n.tabString} ${n.tie}`).sort());
    expect(shown(song)).toEqual(shown(convert(analysis, [])));
  });
});
