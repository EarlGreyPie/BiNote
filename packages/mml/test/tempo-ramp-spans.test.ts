import { describe, expect, it } from "vitest";
import { emptySong, History, MOBILE_PROFILE, normalizeTempo, parseBarBeatList, rat, type Song } from "@mmlce/core";
import { barBeatSpans, gameScores, parseMml, parseTrackText, rampTemposInSpans, rampTemposInSpansResult, rampTemposResult, tempoMismatch, type TempoRamp } from "../src/index.js";

function songOf(texts: string[], players: number[] = texts.map((_, k) => k)): Song {
  const tracks = texts.map((text, k) => {
    const parsed = parseTrackText(`t${k + 1}`, { text });
    return {
      id: `t${k + 1}`,
      playerId: `p${players[k]! + 1}`,
      name: `t${k + 1}`,
      color: "#000",
      role: "free" as const,
      mute: false,
      solo: false,
      notes: parsed.notes,
      spelling: {},
      mml: { text },
      tempo: parsed.tempo,
    };
  });
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo: normalizeTempo(tracks.flatMap((t) => t.tempo)),
    players: [...new Set(players)].map((p) => ({ id: `p${p + 1}`, name: "피아노", instrument: { canonical: "piano" as const } })),
    tracks: tracks.map(({ tempo: _t, ...t }) => t),
  };
}
/** 실제로 울리는 템포 지도 (처음 t120과 앞과 같은 값은 뺀다) */
const heard = (tempo: Song["tempo"]) =>
  normalizeTempo(tempo).filter((e, k, all) => (k === 0 ? e.bpm !== 120 || e.at.n !== 0 : all[k - 1]!.bpm !== e.bpm) && !(k === 0 && e.bpm === 120));
const texts = (s: Song) => s.tracks.map((t) => t.mml?.text);
const range = MOBILE_PROFILE.tempo;
const ramp = (r: Partial<TempoRamp>): TempoRamp => ({ startBpm: 120, endBpm: 60, step: rat(1, 4), curve: "linear", restore: true, ...r });
const spansOf = (s: Song, text: string) => barBeatSpans(s, parseBarBeatList(text)!);
/** 4/4 한 마디에 4분음표 넷씩, bars마디 */
const quarters = (bars: number, head = "t120 ") => head + Array.from({ length: bars }, () => "c4d4e4f4").join(" ");

describe("parseBarBeatList: 박까지 적은 마디", () => {
  it("마디만 적으면 parseBarList와 같다", () => {
    expect(parseBarBeatList("12-16, 20")).toEqual([{ bar: 12, end: 16 }, { bar: 20, end: 20 }]);
    expect(parseBarBeatList("16-12")).toEqual([{ bar: 12, end: 16 }]);
    expect(parseBarBeatList("20-")).toEqual([{ bar: 20, end: Infinity }]);
  });
  it("앞쪽에 박을 적는다 (반 박도)", () => {
    expect(parseBarBeatList("16:3-17")).toEqual([{ bar: 16, beat: rat(3), end: 17 }]);
    expect(parseBarBeatList("16:2.5")).toEqual([{ bar: 16, beat: rat(5, 2), end: 16 }]);
    expect(parseBarBeatList("16 : 3 ~ 17")).toEqual([{ bar: 16, beat: rat(3), end: 17 }]);
    expect(parseBarBeatList("16:1-17")).toEqual([{ bar: 16, end: 17 }]);
  });
  it("읽을 수 없는 글", () => {
    for (const bad of ["", "16:", "16:0", "16-17:2", "16:3-12", "a", "16:3.", "16::3"]) expect(parseBarBeatList(bad)).toBeUndefined();
  });
});

describe("barBeatSpans: 마디·박을 구간으로", () => {
  const song = songOf([quarters(4)]);
  it("박은 그 마디 처음부터 박자표의 박만큼, 끝은 끝 마디 끝", () => {
    expect(spansOf(song, "2:3-3")).toEqual([[rat(3, 2), rat(3)]]);
    expect(spansOf(song, "2:2.5")).toEqual([[rat(11, 8), rat(2)]]);
  });
  it("없는 박이면 undefined", () => {
    expect(spansOf(song, "2:5")).toBeUndefined();
    expect(spansOf(song, "2:4.5")).toEqual([[rat(15, 8), rat(2)]]);
  });
  it("붙거나 겹친 범위는 하나로, 곡 끝 뒤는 빼고 곡 끝에 걸치면 곡 끝 마디까지", () => {
    expect(spansOf(song, "1, 2")).toEqual([[rat(0), rat(2)]]);
    expect(spansOf(song, "1-2, 2:3-3")).toEqual([[rat(0), rat(3)]]);
    expect(spansOf(song, "1, 3")).toEqual([[rat(0), rat(1)], [rat(2), rat(3)]]);
    expect(spansOf(song, "3-10")).toEqual([[rat(2), rat(4)]]);
    expect(spansOf(song, "3-")).toEqual([[rat(2), rat(4)]]);
    expect(spansOf(song, "9-10")).toEqual([]);
  });
  it("6/8에서 박은 8분음표", () => {
    const s: Song = { ...songOf(["t120 c8d8e8f8g8a8 c8d8e8f8g8a8"]), timeSig: [{ at: rat(0), beats: 6, unit: 8 }] };
    expect(spansOf(s, "1:4-2")).toEqual([[rat(3, 8), rat(3, 2)]]);
    expect(spansOf(s, "1:7")).toBeUndefined();
  });
  it("박자표가 바뀌는 곡: 마디 번호는 박자표 지도로 센다", () => {
    const s: Song = { ...songOf([quarters(1) + " c4d4e4 c4d4e4"]), timeSig: [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(1), beats: 3, unit: 4 }] };
    expect(spansOf(s, "2:2-3")).toEqual([[rat(5, 4), rat(10, 4)]]);
    expect(spansOf(s, "2:4")).toBeUndefined();
  });
});

describe("rampTemposInSpans: 여러 구간 점점 느리게·빠르게", () => {
  it("구간 하나면 rampTemposResult와 글자 하나까지 같다", () => {
    for (const text of [quarters(2), "t100 c4 t140 d4 e4 f4 t80 g4", "t120 c1 d4"]) {
      const song = songOf([text, text.replace(/c/g, "e")]);
      for (const r of [ramp({ startBpm: 120, endBpm: 90 }), ramp({ startBpm: 100, endBpm: 70, step: rat(1, 2), restore: false }), ramp({ curve: "in", step: rat(1, 8) })]) {
        const one = rampTemposResult(song, r, rat(0), rat(1), range);
        const many = rampTemposInSpansResult(song, r, [[rat(0), rat(1)]], range);
        expect(texts(many.song)).toEqual(texts(one.song));
        expect(many.song.tempo).toEqual(one.song.tempo);
        expect(many.steps).toEqual(one.steps);
        expect(many.failed).toEqual(one.failed);
      }
    }
  });

  it("범위 하나가 한 번: 앞에서부터 넣고 실행 취소 한 번에 모두 돌아온다", () => {
    const song = songOf([quarters(4)]);
    const spans = spansOf(song, "1, 3")!;
    const h = new History(song);
    h.run(rampTemposInSpans(ramp({ startBpm: 120, endBpm: 90 }), spans, "x", range));
    expect(texts(h.song)).toEqual(["t120 c4t110d4t100e4t90f4 t120c4d4e4f4 c4t110d4t100e4t90f4 t120c4d4e4f4"]);
    expect(tempoMismatch(h.song)).toBe(false);
    h.undo();
    expect(texts(h.song)).toEqual(texts(song));
    expect(h.song.tempo).toEqual(song.tempo);
  });

  it("처음 = 그 자리 템포, 끝 = %: 구간마다 시작 템포가 다르다", () => {
    const song = songOf(["t120 c4d4e4f4 c4d4e4f4 t200 c4d4e4f4 c4d4e4f4"]);
    const r = rampTemposInSpansResult(song, ramp({ startFrom: "here", endPercent: 50 }), spansOf(song, "1, 3")!, range);
    expect(r.spans.map((x) => [x.startBpm, x.endBpm])).toEqual([[120, 60], [200, 100]]);
    expect(texts(r.song)).toEqual(["t120 c4t100d4t80e4t60f4 t120c4d4e4f4 t200 c4t167d4t133e4t100f4 t200c4d4e4f4"]);
  });

  it("돌아가기를 끄면 뒷구간의 그 자리 템포는 앞 구간의 끝 값", () => {
    const song = songOf([quarters(4)]);
    const r = rampTemposInSpansResult(song, ramp({ startFrom: "here", endPercent: 75, restore: false }), spansOf(song, "1, 3")!, range);
    expect(r.spans.map((x) => [x.startBpm, x.endBpm])).toEqual([[120, 90], [90, 68]]);
  });

  it("%로 계산한 끝 값이 범위 밖이면 범위 끝으로 맞추고 그 구간을 알린다", () => {
    const song = songOf(["t40 c4d4e4f4 c4d4e4f4 t200 c4d4e4f4"]);
    const r = rampTemposInSpansResult(song, ramp({ startFrom: "here", endPercent: 50 }), spansOf(song, "1, 3")!, range);
    expect(r.spans.map((x) => [x.startBpm, x.endBpm, x.clamped])).toEqual([[40, range.min, true], [200, 100, false]]);
    const up = rampTemposInSpansResult(song, ramp({ startFrom: "here", endPercent: 150 }), spansOf(song, "3")!, range);
    expect(up.spans[0]).toMatchObject({ startBpm: 200, endBpm: range.max, clamped: true });
  });

  it("처음과 끝이 같으면 그 구간은 건너뛰고 구간 안 템포도 지우지 않는다", () => {
    const song = songOf(["t120 c4 t100 d4 e4 f4 g4"]);
    const r = rampTemposInSpansResult(song, ramp({ startFrom: "here", endPercent: 100 }), [[rat(0), rat(1)]], range);
    expect(r.song).toBe(song);
    expect(r.spans[0]!.skipped).toBe("same");
    // 반올림해서 같아진 경우도
    const r2 = rampTemposInSpansResult(song, ramp({ startFrom: "here", endPercent: 100.2 }), [[rat(0), rat(1)]], range);
    expect(r2.spans[0]!.skipped).toBe("same");
  });

  it("구간 안에 음이 없으면 건너뛰고 까닭을 적는다", () => {
    const song = songOf(["t120 c1 r1 d1"]);
    const r = rampTemposInSpansResult(song, ramp({}), [[rat(0), rat(1)], [rat(1), rat(2)], [rat(2), rat(3)]], range);
    // 붙은 구간은 하나로 합친다
    expect(r.spans.length).toBe(1);
    // 음이 모두 끝난 뒤는 적을 것이 없다
    const apart = rampTemposInSpansResult(songOf(["t120 c1 d1"]), ramp({ step: rat(1, 2) }), [[rat(0), rat(1)], [rat(2), rat(3)]], range);
    expect(apart.spans.map((x) => x.skipped)).toEqual([undefined, "empty"]);
  });

  it("간격이 구간보다 길면 계단이 하나뿐이고 곧바로 끝 값", () => {
    const song = songOf([quarters(2)]);
    const r = rampTemposInSpansResult(song, ramp({ startBpm: 120, endBpm: 80, step: rat(1) }), spansOf(song, "1:3")!, range);
    expect(r.spans[0]).toMatchObject({ grid: 1, steps: 1 });
    expect(r.steps.map((e) => e.bpm)).toEqual([80]);
  });
});

describe("음을 쪼개지 않기", () => {
  it("음 가운데인 계단은 건너뛰고 &가 늘지 않으며, 남은 계단 값은 자리 비율 그대로", () => {
    const song = songOf(["t120 c4d2e4 f4"]);
    const r = rampTemposInSpansResult(song, ramp({ startBpm: 120, endBpm: 60, noSplit: true }), [[rat(0), rat(1)]], range);
    expect(r.steps).toEqual([{ at: rat(0), bpm: 120 }, { at: rat(1, 4), bpm: 100 }, { at: rat(3, 4), bpm: 60 }]);
    expect(texts(r.song)[0]).not.toContain("&");
    expect(texts(r.song)).toEqual(["t120 c4t100d2t60e4 t120f4"]);
    expect(r.spans[0]).toMatchObject({ grid: 4, kept: 3 });
    // 끄면 지금처럼 &로 나눈다
    const split = rampTemposInSpansResult(song, ramp({ startBpm: 120, endBpm: 60 }), [[rat(0), rat(1)]], range);
    expect(texts(split.song)[0]).toContain("&");
  });

  it("악보가 여럿이면 모든 악보에서 음 가운데가 아닌 같은 자리에만", () => {
    const song = songOf(["t120 c4d4e4f4 g4", "t120 c2e4f4 g4"]);
    const r = rampTemposInSpansResult(song, ramp({ startBpm: 120, endBpm: 60, noSplit: true }), [[rat(0), rat(1)]], range);
    expect(r.steps.map((e) => e.at)).toEqual([rat(0), rat(1, 2), rat(3, 4)]);
    for (const text of texts(r.song)) expect(text).not.toContain("&");
    for (const text of texts(r.song)) expect(parseMml(text!).tempo.map((e) => e.bpm)).toEqual([120, 80, 60, 120]);
    expect(tempoMismatch(r.song)).toBe(false);
  });

  it("구간이 긴 음 하나뿐이면 적을 자리가 첫 자리뿐 (kept 1)", () => {
    const song = songOf(["t120 c1 d4"]);
    const r = rampTemposInSpansResult(song, ramp({ startBpm: 100, endBpm: 60, noSplit: true }), [[rat(0), rat(1)]], range);
    expect(r.spans[0]).toMatchObject({ grid: 4, kept: 1, steps: 1 });
    expect(texts(r.song)).toEqual(["t100c1 t120d4"]);
  });

  it("계단 자리가 모두 음 가운데면 noSpot, 적을 계단이 지금 템포와 같으면 unchanged로 건너뛴다", () => {
    const song = songOf(["t120l4cdefcdefcdef", "l1<cde"], [0, 0]);
    const r = rampTemposInSpansResult(song, ramp({ startFrom: "here", endPercent: 75, noSplit: true }), [[rat(0), rat(1)], [rat(5, 2), rat(3)]], range);
    expect(r.spans.map((x) => [x.skipped, x.kept])).toEqual([["unchanged", 1], ["noSpot", 0]]);
    expect(r.song).toBe(song);
  });

  it("돌아가는 자리가 음 가운데면 그 뒤 처음 쪼개지 않는 자리로 미룬다", () => {
    const song = songOf(["t120 c4d4e4f2 g4"]);
    const r = rampTemposInSpansResult(song, ramp({ startBpm: 120, endBpm: 90, noSplit: true }), [[rat(0), rat(1)]], range);
    expect(texts(r.song)).toEqual(["t120 c4t110d4t100e4t90f2 t120g4"]);
    // 그 사이에 다른 템포가 있으면 적지 않는다
    const other = songOf(["t120 c4d4e4f2 t80 g4"]);
    const o = rampTemposInSpansResult(other, ramp({ startBpm: 120, endBpm: 90, noSplit: true }), [[rat(0), rat(1)]], range);
    expect(o.song.tempo.map((e) => e.bpm)).toEqual([120, 110, 100, 90, 80]);
  });

  it("n 음표는 쪼개지 않으니 넣지 못하는 악보가 생기지 않는다", () => {
    const song = songOf(["t120 l1 n60 c4", "t120 c4d4e4f4 g4"]);
    const off = rampTemposInSpansResult(song, ramp({ startBpm: 120, endBpm: 60 }), [[rat(0), rat(1)]], range);
    expect(off.failed.map((f) => f.score)).toEqual([0]);
    const on = rampTemposInSpansResult(song, ramp({ startBpm: 120, endBpm: 60, noSplit: true }), [[rat(0), rat(1)]], range);
    expect(on.failed).toEqual([]);
  });
});

describe("게임 출력", () => {
  it("내보낸 글을 다시 읽으면 같은 템포 지도", () => {
    const song = songOf([quarters(4), quarters(4).replace(/c/g, "e")]);
    const r = rampTemposInSpansResult(song, ramp({ startFrom: "here", endPercent: 75, noSplit: true }), spansOf(song, "1, 2:3-3")!, range);
    const out = gameScores(r.song, 3);
    for (const score of out) for (const tt of score.texts) expect(heard(parseMml(tt.text).tempo)).toEqual(heard(r.song.tempo));
  });

  it("넣지 못한 악보는 원문을 그대로 두지만, 게임 출력은 n 음표를 음으로 풀어 제 자리에 같은 템포를 적는다", () => {
    const song = songOf(["t120 l1 n60 c4", "t120 c4d4e4f4 g4"]);
    const r = rampTemposInSpansResult(song, ramp({ startBpm: 120, endBpm: 60 }), [[rat(0), rat(1)]], range);
    expect(r.failed).toEqual([{ score: 0, reasons: ["n-note"] }]);
    expect(texts(r.song)[0]).toBe("t120 l1 n60 c4");
    const out = gameScores(r.song, 3);
    const first = heard(parseMml(out[0]!.texts[0]!.text).tempo);
    const second = heard(parseMml(out[1]!.texts[0]!.text).tempo);
    expect(second.map((e) => e.bpm)).toEqual([100, 80, 60, 120]);
    expect(first).toEqual(second);
  });
});
