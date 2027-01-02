import { describe, expect, it } from "vitest";
import { add, assignTab, cmp, MOBILE_PROFILE, rat, toFloat, type Rat } from "@mmlce/core";
import { analyzeGp, gpLength, midiToSong, suggestPlan, type GpBar, type GpBeat, type GpNote, type GpScore, type GpTrack, type PedalMode } from "../src/index.js";

const profile = MOBILE_PROFILE;
const GUITAR = [64, 59, 55, 50, 45, 40];
const text = (r: Rat) => `${r.n}/${r.d}`;

/** 줄:프렛 */
const n = (string: number, fret: number, more: Partial<GpNote> = {}, open = GUITAR, capo = 0): GpNote => ({ string, fret, pitch: open[string - 1]! + capo + fret, ...more });
const beat = (type: number, notes: GpNote[] = [], more: Partial<GpBeat> = {}): GpBeat => ({ dur: { type, dots: 0 }, notes, ...more });
const bar = (more: Partial<GpBar> = {}): GpBar => ({ beats: 4, unit: 4, fifths: 0, ...more });
const track = (bars: GpTrack["bars"], more: Partial<GpTrack> = {}): GpTrack => ({ group: "1", name: "Guitar", program: 25, drum: false, strings: GUITAR, capo: 0, bars, ...more });
/** 성부 하나짜리 트랙 하나 */
const score = (voices: GpBeat[][], bars: GpBar[] = voices.map(() => bar()), more: Partial<GpTrack> = {}): GpScore => ({
  format: "Guitar Pro 5", title: "시험", bars, tracks: [track(voices.map((v) => [v]), more)],
});
const notesOf = (s: GpScore) => analyzeGp(s).analysis.parts[0]!.notes;
const toSong = (s: GpScore, pedal: PedalMode = "keep") => {
  const { analysis } = analyzeGp(s, { tuningName: (x) => (x.join() === GUITAR.join() ? "standard" : undefined) });
  return midiToSong(analysis, { ...suggestPlan(analysis, profile), quantize: { exact: true }, attenuate: false, pedal }, profile);
};
const kinds = (s: GpScore) => analyzeGp(s).report.marks.map((m) => m.kind);

describe("기타 프로 → 가져오기 분석", () => {
  it("길이: 점, 겹점, 잇단음, 겹온음표", () => {
    expect(text(gpLength({ type: 4, dots: 0 }))).toBe("1/4");
    expect(text(gpLength({ type: 4, dots: 1 }))).toBe("3/8");
    expect(text(gpLength({ type: 4, dots: 2 }))).toBe("7/16");
    expect(text(gpLength({ type: 8, dots: 0, tuplet: { actual: 3, normal: 2 } }))).toBe("1/12");
    expect(text(gpLength({ type: 16, dots: 0, tuplet: { actual: 5, normal: 4 } }))).toBe("1/20");
    expect(text(gpLength({ type: 16, dots: 0, tuplet: { actual: 7, normal: 4 } }))).toBe("1/28");
    expect(text(gpLength({ type: -2, dots: 0 }))).toBe("2/1");
  });

  it("자리와 줄, 셈여림", () => {
    const got = notesOf(score([[beat(4, [n(1, 3)], { dynamic: "p" }), beat(4), beat(2, [n(6, 0), n(5, 2)])]]));
    expect(got.map((x) => [text(x.start), text(x.dur), x.string, x.pitch, x.velocity])).toEqual([
      ["0/1", "1/4", 1, 67, 49],
      ["1/2", "1/2", 5, 47, 96],
      ["1/2", "1/2", 6, 40, 96],
    ]);
  });

  it("붙임줄은 마디를 넘어서도 한 음, 이을 음이 없으면 새로 친다", () => {
    expect(notesOf(score([[beat(1, [n(1, 0)])], [beat(2, [n(1, 0, { tie: true })]), beat(2)]])).map((x) => text(x.dur))).toEqual(["3/2"]);
    expect(notesOf(score([[beat(2, [n(1, 0)]), beat(4), beat(4, [n(1, 0, { tie: true })])]]))).toHaveLength(2);
  });

  it("되돌이로 앞 음이 바뀌면 붙임줄이 엉뚱한 음에 붙지 않는다", () => {
    // 2번 괄호 첫 음은 1번 괄호가 아니라 첫 마디 음에 이어진다
    const got = notesOf(
      score(
        [[beat(1, [n(1, 0)])], [beat(1, [n(1, 5)])], [beat(1, [n(1, 0, { tie: true })])]],
        [bar({ repeatStart: true }), bar({ endings: 1, repeatEnd: 2 }), bar({ endings: 2 })],
      ),
    );
    expect(got.map((x) => [text(x.start), text(x.dur), x.pitch])).toEqual([["0/1", "1/1", 64], ["1/1", "1/1", 69], ["2/1", "2/1", 64]]);
  });

  it("성부 둘", () => {
    const s: GpScore = { format: "", title: "", bars: [bar()], tracks: [track([[[beat(1, [n(6, 0)])], [beat(2), beat(2, [n(1, 0)])]]])] };
    expect(notesOf(s).map((x) => [x.voice, text(x.start)])).toEqual([["1", "0/1"], ["2", "1/2"]]);
  });

  it("렛 링: 같은 줄 다음 음까지, 없으면 한 마디까지. 설정 셋", () => {
    const s = score([[beat(8, [n(3, 0, { letRing: true })]), beat(8, [n(2, 1, { letRing: true })]), beat(4), beat(2, [n(3, 2)])], [beat(1)]]);
    const got = notesOf(s);
    expect(got.map((x) => [x.string, text(x.dur), x.hand && text(x.hand)])).toEqual([[3, "1/2", "1/8"], [2, "1/1", "1/8"], [3, "1/2", undefined]]);
    const lengths = (mode: PedalMode) => toSong(s, mode).song.tracks.flatMap((t) => t.notes).sort((a, b) => cmp(a.start, b.start)).map((x) => text(x.dur));
    expect(lengths("keep")).toEqual(["1/2", "1/1", "1/2"]);
    expect(lengths("ignore")).toEqual(["1/8", "1/8", "1/2"]);
    expect(lengths("trim")).toEqual(["1/2", "1/1", "1/2"]);
  });

  it("뮤트 음은 넣지 않고 세며, 같은 줄의 울림을 끊는다", () => {
    const s = score([[beat(4, [n(3, 0, { letRing: true })]), beat(4), beat(4, [n(3, 0, { dead: true })]), beat(4)]]);
    expect(notesOf(s).map((x) => text(x.dur))).toEqual(["1/2"]);
    expect(kinds(s)).toEqual(["dead"]);
  });

  it("마디를 넘게 적힌 음은 마디 끝에서 자르고 센다", () => {
    const s = score([[beat(1, [n(1, 0)]), beat(4, [n(1, 1)])], [beat(1, [n(1, 2)])]]);
    expect(notesOf(s).map((x) => [text(x.start), x.pitch])).toEqual([["0/1", 64], ["1/1", 66]]);
    expect(kinds(s)).toEqual(["overfull"]);
  });

  it("펼친 자리에 음·박자·조표·템포·구간 이름을 놓는다", () => {
    const s = score(
      [[beat(1, [n(1, 0)])], [beat(2, [n(1, 1)]), beat(4)], [beat(1, [n(1, 3)])]],
      [
        bar({ repeatStart: true, section: "A", tempos: [{ ratio: 0, bpm: 90 }] }),
        bar({ beats: 3, repeatEnd: 2, fifths: 2, tempos: [{ ratio: 0.6667, bpm: 120, linear: true }] }),
        bar({ section: "B", fifths: 2 }),
      ],
    );
    const { analysis, report } = analyzeGp(s);
    expect(analysis.parts[0]!.notes.map((x) => text(x.start))).toEqual(["0/1", "1/1", "7/4", "11/4", "7/2"]);
    expect(analysis.timeSig.map((x) => `${text(x.at)} ${x.beats}/${x.unit}`)).toEqual(["0/1 4/4", "1/1 3/4", "7/4 4/4", "11/4 3/4", "7/2 4/4"]);
    // 되돌아가면 그 자리에 적힌 빠르기로 돌아간다
    expect(analysis.tempo.map((x) => `${text(x.at)} ${x.bpm}`)).toEqual(["0/1 90", "3/2 120", "7/4 90", "13/4 120"]);
    expect(analysis.keys!.map((x) => `${text(x.at)} ${x.fifths}`)).toEqual(["1/1 2", "7/4 0", "11/4 2"]);
    expect(analysis.markers!.map((x) => `${text(x.at)} ${x.label}`)).toEqual(["0/1 A", "7/4 A (2)", "7/2 B"]);
    expect(report).toMatchObject({ barsWritten: 3, barsPlayed: 5, sections: 2, linearTempos: 1, unresolved: 0, swing: false });
  });

  it("되돌아간 자리의 빠르기는 그 앞에 적힌 것", () => {
    const s = score([[beat(1)], [beat(1, [n(1, 0)])], [beat(1)]], [bar({ tempos: [{ ratio: 0, bpm: 80 }] }), bar({ repeatStart: true }), bar({ repeatEnd: 2, tempos: [{ ratio: 0, bpm: 160 }] })]);
    expect(analyzeGp(s).analysis.tempo.map((x) => `${text(x.at)} ${x.bpm}`)).toEqual(["0/1 80", "2/1 160", "3/1 80", "4/1 160"]);
  });

  it("못갖춘마디", () => {
    const s = score([[beat(4, [n(1, 0)])], [beat(1, [n(1, 1)])]], [bar({ anacrusis: true }), bar()]);
    const { song } = toSong(s);
    expect(song.timeSig).toEqual([{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 4, unit: 4 }]);
    expect(song.tracks[0]!.notes.map((x) => text(x.start))).toEqual(["0/1", "1/4"]);
  });

  it("꾸밈음은 본음에 붙고 자리를 차지하지 않는다", () => {
    const s = score([[beat(4, [n(1, 0)]), beat(16, [n(2, 1)], { grace: "before" }), beat(16, [n(2, 2)], { grace: "before" }), beat(4, [n(1, 5), n(2, 3)]), beat(2)]]);
    const got = notesOf(s);
    expect(got.map((x) => [text(x.start), x.string, x.grace?.notes.map((g) => g.pitch)])).toEqual([["0/1", 1, undefined], ["1/4", 1, undefined], ["1/4", 2, [60, 61]]]);
    expect(kinds(s)).toEqual(["grace"]);
  });

  it("주법을 음에 적고 종류마다 센다. 붙임줄로 이은 벤딩은 한 음의 곡선", () => {
    const up = [{ at: 0, semitones: 0 }, { at: 1, semitones: 2 }];
    const down = [{ at: 0, semitones: 2 }, { at: 1, semitones: 0 }];
    const s = score([[beat(4, [n(2, 5, { bend: up })]), beat(4, [n(2, 5, { tie: true, bend: down })]), beat(4, [n(2, 5, { hammer: true, palmMute: true })], { effects: ["pick"] }), beat(4, [n(2, 7)])]]);
    const got = notesOf(s);
    expect(got[0]!.tech!.bend).toEqual([{ at: 0, semitones: 0 }, { at: 0.25, semitones: 2 }, { at: 0.25, semitones: 2 }, { at: 0.5, semitones: 0 }]);
    expect(got[1]!.tech).toMatchObject({ hammer: true, palmMute: true, nextAt: rat(3, 4) });
    expect(kinds(s).sort()).toEqual(["bend", "hammer", "palmMute", "pick"]);
  });

  it("드럼은 드럼 파트로, 줄 없는 트랙은 튜닝 없이, 빈 트랙은 뺀다", () => {
    const s: GpScore = {
      format: "", title: "", bars: [bar()],
      tracks: [
        track([[[beat(1)]]]),
        track([[[beat(1, [{ pitch: 36 }])]]], { drum: true, strings: [], group: "2" }),
        track([[[beat(1, [{ pitch: 60 }])]]], { strings: [], program: 0, group: "3" }),
      ],
    };
    const parts = analyzeGp(s).analysis.parts;
    expect(parts.map((p) => [p.id, p.drum, p.tab])).toEqual([["gp2", true, undefined], ["gp3", false, undefined]]);
  });
});

describe("기타 프로 → 곡", () => {
  it("범위 밖·소수 템포를 맞추고 센다", () => {
    const s = score([[beat(1, [n(1, 0)])], [beat(1, [n(1, 0)])]], [bar({ tempos: [{ ratio: 0, bpm: 92.5 }] }), bar({ tempos: [{ ratio: 0, bpm: 300 }] })]);
    const r = toSong(s);
    expect(r.song.tempo.map((t) => t.bpm)).toEqual([93, 255]);
    expect(r.tempoFixed).toEqual({ rounded: 1, clamped: 1 });
  });

  it("튜닝과 카포가 연주자에게 간다: 아는 튜닝은 이름, 모르면 줄 높이", () => {
    expect(toSong(score([[beat(1, [n(1, 0)])]])).song.players[0]!.tab).toEqual({ tuning: "standard", capo: 0 });
    const seven = [64, 59, 55, 50, 45, 40, 35];
    expect(toSong(score([[beat(1, [n(7, 0, {}, seven, 2)])]], undefined, { strings: seven, capo: 2 })).song.players[0]!.tab).toEqual({ tuning: "custom", capo: 2, strings: seven });
  });

  it("24프렛 넘는 음을 센다", () => {
    expect(kinds(score([[beat(1, [n(1, 25)])]]))).toEqual(["highFret"]);
  });

  /** 가져온 곡을 타브에 배정했을 때 줄과 프렛이 파일과 같은지 */
  function roundTrip(open: number[], capo: number) {
    // 손 자리가 여러 곳인 음형: 배정이 제멋대로 고르면 달라진다
    const frets = [0, 5, 7, 12, 3, 9, 2, 14];
    const voice = frets.flatMap((f, i) => {
      const s = (i % open.length) + 1;
      const other = ((i + 2) % open.length) + 1;
      return [beat(16, other === s ? [n(s, f, {}, open, capo)] : [n(s, f, {}, open, capo), n(other, f, {}, open, capo)])];
    });
    const s = score([[...voice, beat(2)]], undefined, { strings: open, capo });
    const { song } = toSong(s);
    const tab = assignTab(song.tracks.flatMap((t) => t.notes), { strings: open, capo, maxFret: 24 });
    const got = tab.flatMap((e) => e.notes.map((x) => `${toFloat(e.start)}:${x.at?.string}/${x.at?.fret}`)).sort();
    const want = notesOf(s).map((x) => `${toFloat(x.start)}:${x.string}/${x.pitch - open[x.string! - 1]! - capo}`).sort();
    expect(got).toEqual(want);
    expect(want.length).toBeGreaterThan(8);
  }
  it.each([
    ["표준", GUITAR, 0],
    ["드롭 D 카포 2", [64, 59, 55, 50, 45, 38], 2],
    ["베이스 4줄", [43, 38, 33, 28], 0],
    ["7줄", [64, 59, 55, 50, 45, 40, 35], 0],
  ] as const)("줄·프렛이 그대로 돌아온다: %s", (_, open, capo) => roundTrip([...open], capo));

  it("잇단음 길이를 분수 그대로 잇는다", () => {
    const trip = (f: number) => beat(8, [n(1, f)], { dur: { type: 8, dots: 0, tuplet: { actual: 3, normal: 2 } } });
    const r = toSong(score([[trip(0), trip(1), trip(2), beat(4), beat(2)]]));
    const notes = r.song.tracks[0]!.notes;
    expect(notes.map((x) => text(x.start))).toEqual(["0/1", "1/12", "1/6"]);
    expect(text(add(notes[2]!.start, notes[2]!.dur))).toBe("1/4");
    expect(r.fitted).toBe(0);
  });
});
