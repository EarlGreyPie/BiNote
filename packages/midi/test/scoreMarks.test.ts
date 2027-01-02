import { describe, expect, it } from "vitest";
import { cmp, emptySong, MOBILE_PROFILE, rat, type Note, type Rat, type Song, restoreMade } from "@mmlce/core";
import { canWriteExactly } from "@mmlce/mml";
import { midiToSong, readMusicXml, songToMusicXml, suggestPlan, type ImportPlan, type ImportResult } from "../src/index.js";

// 악상기호 묶음 D·F (1.1.5): 이음줄 세 가지, 꾸밈음 넣기, 굽지 않은 기호의 자리
const key = (r: Rat) => `${r.n}/${r.d}`;
const head = `<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>`;
const score = (measures: string, name = "Flute") => `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>${name}</part-name></score-part></part-list><part id="P1">${measures}</part></score-partwise>`;
interface Opt {
  voice?: number;
  staff?: number;
  n?: string;
  chord?: boolean;
}
const note = (p: string, dur: number, { voice = 1, staff, n = "", chord }: Opt = {}) =>
  `<note>${chord ? "<chord/>" : ""}<pitch><step>${p[0]}</step><octave>${p[1]}</octave></pitch><duration>${dur}</duration><voice>${voice}</voice>${staff ? `<staff>${staff}</staff>` : ""}${n ? `<notations>${n}</notations>` : ""}</note>`;
const grace = (p: string, { voice = 1, chord, n = "" }: Opt = {}) =>
  `<note><grace/>${chord ? "<chord/>" : ""}<pitch><step>${p[0]}</step><octave>${p[1]}</octave></pitch><voice>${voice}</voice>${n ? `<notations>${n}</notations>` : ""}</note>`;
const rest = (dur: number, voice = 1) => `<note><rest/><duration>${dur}</duration><voice>${voice}</voice></note>`;
const slur = (type: string, number = 1) => `<slur type="${type}" number="${number}"/>`;
const bar = (n: number, body: string) => `<measure number="${n}">${n === 1 ? head : ""}${body}</measure>`;

function load(xml: string, more: Partial<ImportPlan> = {}, canonical?: string): ImportResult & { read: ReturnType<typeof readMusicXml> } {
  const read = readMusicXml(xml, { shortest: rat(1, 64) });
  const base = suggestPlan(read.analysis, MOBILE_PROFILE);
  const players = canonical ? base.players.map((p) => ({ ...p, instrument: { canonical } })) : base.players;
  return { ...midiToSong(read.analysis, { ...base, players, quantize: { exact: true }, attenuate: false, ...more }, MOBILE_PROFILE), read };
}
const text = (song: Song) =>
  song.tracks
    .flatMap((t) => t.notes)
    .sort((a, b) => cmp(a.start, b.start) || b.pitch - a.pitch)
    .map((n) => `${key(n.start)} ${key(n.dur)} ${n.pitch}${n.tie === "next" ? "&" : ""}`);

describe("이음줄 가져오기", () => {
  // C4 스타카토, 쉼표, D4, E4 | F4(끝) G4
  const xml = score(
    bar(1, note("C4", 4, { n: `${slur("start")}<articulations><staccato/></articulations>` }) + rest(4) + note("D4", 4) + note("E4", 4)) +
      bar(2, note("F4", 4, { n: slur("stop") }) + rest(4) + note("G4", 8)),
  );

  it("기본은 그대로: 길이가 바뀌지 않고, 수와 자리를 알린다", () => {
    const r = load(xml);
    expect(text(r.song)).toEqual(["0/1 1/8 60", "1/2 1/4 62", "3/4 1/4 64", "1/1 1/4 65", "3/2 1/2 67"]);
    expect(r.read.report.slurs).toBe(1);
    expect(r.read.analysis.losses).toEqual([{ kind: "xml-slur", count: 1, at: [rat(0)] }]);
    expect(r.slurs).toBeUndefined();
    expect(text(load(xml, { slurs: "keep", graces: false }).song)).toEqual(text(r.song));
  });

  it("틈 없이 잇기: 이음줄 안의 틈만 길이와 상관없이 메우고, 마지막 음은 늘이지 않는다", () => {
    const r = load(xml, { slurs: "join" });
    expect(text(r.song)).toEqual(["0/1 1/2 60", "1/2 1/4 62", "3/4 1/4 64", "1/1 1/4 65", "3/2 1/2 67"]);
    expect(r.slurs).toEqual({ made: 1, skipped: 0, fading: 0 });
  });

  it("틈 없이 잇기는 이어질 음이 다른 트랙에 가도 이음줄의 다음 음을 넘지 않는다", () => {
    // 성부 1의 이음줄 C5 → A4가 두 트랙으로 갈라질 수 있게 성부 2가 높은 음을 잡는다
    const two = score(
      bar(1, note("C5", 2, { n: slur("start") }) + rest(2) + note("C4", 4, { n: slur("stop") }) + rest(8) + `<backup><duration>16</duration></backup>` + rest(4, 2) + note("D5", 4, { voice: 2 }) + note("E5", 8, { voice: 2 })),
    );
    const c5 = load(two, { slurs: "join" }).song.tracks.flatMap((t) => t.notes).find((n) => n.pitch === 72)!;
    expect(key(c5.dur)).toBe("1/4");
  });

  it("&로 잇기: 맞닿은 음만 잇고, 소리가 줄어드는 악기에는 걸지 않는다", () => {
    const flute = load(xml, { slurs: "tie" }, "flute");
    expect(text(flute.song)).toEqual(["0/1 1/8 60", "1/2 1/4 62&", "3/4 1/4 64&", "1/1 1/4 65", "3/2 1/2 67"]);
    expect(flute.slurs).toEqual({ made: 2, skipped: 1, fading: 0 });
    const piano = load(xml, { slurs: "tie" }, "piano");
    expect(text(piano.song)).toEqual(text(load(xml).song));
    expect(piano.slurs).toEqual({ made: 0, skipped: 0, fading: 3 });
  });

  it("번호가 같은 이음줄을 성부마다 따로 읽고, 한 음에서 끝나고 다시 시작해도 된다", () => {
    const two = score(
      bar(
        1,
        note("C5", 4, { n: slur("start") }) + note("D5", 4, { n: slur("stop") + slur("start") }) + note("E5", 4, { n: slur("stop") }) + note("F5", 4) +
          `<backup><duration>16</duration></backup>` + note("C4", 8, { voice: 2, n: slur("start") }) + note("D4", 8, { voice: 2, n: slur("stop") }),
      ),
    );
    const { analysis, report } = readMusicXml(two);
    expect(report.slurs).toBe(3);
    expect(analysis.parts[0]!.notes.map((n) => [n.pitch, n.slurTo && key(n.slurTo)])).toEqual([[72, "1/4"], [60, "1/2"], [74, "1/2"], [76, undefined], [62, undefined], [77, undefined]]);
  });

  it("꾸밈음에서 본음까지만 걸린 이음줄은 세지 않는다", () => {
    const xml2 = score(bar(1, note("C4", 4) + grace("D4", { n: slur("start") }) + note("E4", 4, { n: slur("stop") }) + note("F4", 8)));
    expect(readMusicXml(xml2).report.slurs).toBe(0);
  });
});

describe("이음줄 내보내기", () => {
  const n = (id: string, at: number, pitch: number, tie: Note["tie"] = "none", made?: string): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch, vol: 10, tie, ...(made ? { made } : {}) });
  const song = (notes: Note[], made: Song["made"] = []): Song => ({
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "flute" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "t1", color: "", role: "free", mute: false, solo: false, spelling: {}, notes }],
    made,
  });
  const marks = (xml: string) => [...xml.matchAll(/<(slur|slide)(?: number="\d+")? type="(\w+)"/g)].map((m) => `${m[1]} ${m[2]}`);

  it("마디를 넘는 & 사슬 하나는 이음줄 하나이고, 다시 읽어 &로 이으면 같은 곡이다", () => {
    const notes = [n("a", 2, 60, "next"), n("b", 3, 62, "next"), n("c", 4, 64, "next"), n("d", 5, 65), n("e", 6, 67)];
    const xml = songToMusicXml(song(notes));
    expect(marks(xml)).toEqual(["slur start", "slur stop"]);
    expect(text(load(xml, { slurs: "tie" }).song)).toEqual(text(song(notes)));
  });

  it("슬라이드 창으로 만든 &는 slide로 둔다", () => {
    const record = { id: "mk1", tool: "slide" as const, options: {}, picked: [], before: [], after: [] };
    expect(marks(songToMusicXml(song([n("a", 0, 60, "next", "mk1"), n("b", 1, 62, "none", "mk1")], [record])))).toEqual(["slide start", "slide stop"]);
  });
});

describe("꾸밈음 넣기", () => {
  const xml = score(bar(1, note("C4", 4) + grace("D4") + grace("F4") + note("E4", 4) + rest(4) + grace("A4") + note("G4", 4)));

  it("기본은 건너뛰고 자리를 알린다", () => {
    const r = load(xml);
    expect(text(r.song)).toEqual(["0/1 1/4 60", "1/4 1/4 64", "3/4 1/4 67"]);
    expect(r.read.analysis.losses).toEqual([{ kind: "xml-grace", count: 3, at: [rat(1, 4), rat(3, 4)] }]);
    expect(r.graces).toBeUndefined();
  });

  it("켜면 가장 짧은 음으로 앞 음이나 쉼표의 꼬리를 깎아 넣고, 본음은 제자리다", () => {
    const r = load(xml, { graces: true });
    expect(text(r.song)).toEqual(["0/1 7/32 60", "7/32 1/64 62", "15/64 1/64 65", "1/4 1/4 64", "47/64 1/64 69", "3/4 1/4 67"]);
    expect(r.read.report.marks.every((m) => m.graces!.every((id) => r.graces!.has(id)))).toBe(true);
    for (const n of r.song.tracks.flatMap((t) => t.notes)) expect(canWriteExactly(n.dur, MOBILE_PROFILE.length)).toBe(true);
  });

  it("묶음마다 만든 기록이 남아 되돌리면 넣기 전 음이 된다", () => {
    const r = load(xml, { graces: true });
    expect(r.song.made?.map((m) => m.tool)).toEqual(["grace", "grace"]);
    let song = r.song;
    for (const m of r.song.made!) {
      const plan = restoreMade(song, [m.id]);
      if (!plan.ok) throw new Error(plan.reason);
      song = { ...song, made: [...plan.made], tracks: song.tracks.map((t) => ({ ...t, notes: plan.changes.find((c) => c.trackId === t.id)?.notes ?? t.notes })) };
    }
    expect(text(song)).toEqual(text(load(xml).song));
  });

  it("마디 끝에 적힌 꾸밈음은 다음 마디 첫 음에, 뒤가 쉼표면 넣지 않는다", () => {
    const r = load(score(bar(1, note("C4", 16) + grace("D4")) + bar(2, note("E4", 4) + grace("F4") + rest(4) + note("G4", 8))), { graces: true });
    expect(text(r.song)).toEqual(["0/1 63/64 60", "63/64 1/64 62", "1/1 1/4 64", "3/2 1/2 67"]);
    expect(r.read.report.marks.map((m) => m.graces!.length > 0 && m.graces!.every((id) => r.graces!.has(id)))).toEqual([true, false]);
  });

  it("화음 꾸밈음은 화음의 높은 음부터 나눠 단다. 곡 처음이라 자리가 없으면 넣지 않는다", () => {
    const chord = score(
      bar(1, grace("B4") + note("C5", 4) + grace("D4") + grace("F4", { chord: true }) + note("E4", 4) + note("G4", 4, { chord: true }) + rest(8)),
      "Piano",
    );
    const r = load(chord, { graces: true });
    expect(text(r.song)).toEqual(["0/1 15/64 72", "15/64 1/64 65", "15/64 1/64 62", "1/4 1/4 67", "1/4 1/4 64"]);
    expect(r.read.report.marks.map((m) => m.graces!.every((id) => r.graces!.has(id)))).toEqual([false, true]);
  });

  it("&로 잇기와 함께 쓰면 꾸밈음 자리에서 &가 풀린다", () => {
    const both = score(bar(1, note("D4", 4, { n: slur("start") }) + grace("F4") + note("E4", 4) + note("F4", 8, { n: slur("stop") })));
    const r = load(both, { graces: true, slurs: "tie" }, "flute");
    expect(text(r.song)).toEqual(["0/1 15/64 62", "15/64 1/64 65", "1/4 1/4 64&", "1/2 1/2 65"]);
    expect(r.slurs!.made).toBe(1);
  });
});

it("꾸밈 기호는 갈래와 함께 자리를 남긴다", () => {
  const o = (x: string) => `<ornaments>${x}</ornaments>`;
  const { report } = readMusicXml(score(bar(1, note("C4", 4, { n: o("<trill-mark/><wavy-line type=\"start\"/>") }) + note("D4", 4, { n: o("<inverted-turn/>") }) + note("E4", 4, { n: o("<mordent/>") }) + note("F4", 4, { n: `${o('<tremolo type="single">3</tremolo>')}<fermata/>` }))));
  expect(report.marks.map((m) => `${key(m.at)} ${m.ornament ?? m.kind}`)).toEqual(["0/1 trill", "1/4 turn", "1/2 mordent", "3/4 tremolo", "3/4 xml-fermata"]);
});
