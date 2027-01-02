import { describe, expect, it } from "vitest";
import {
  add, barAt, cmp, emptySong, eq, History, measureStart, mul, normalizeTempo, PC_PROFILE, playedStart, rat, sub, withPlayed,
  type MadeRecord, type Note, type Rat, type Song, type TimeSigEvent,
} from "@mmlce/core";
import { convertTempoResult, gameScores, mergeTies, parseMml, parseTrackText, songChordsPerScore, timeScale, timeScalePlan, type TimeScaleFactor } from "../src/index.js";

/** 원문마다 연주자를 따로 둔 곡 */
function songOf(texts: string[], more: Partial<Song> = {}, profileId = "mobile"): Song {
  const parsed = texts.map((text, k) => parseTrackText(`t${k + 1}`, { text }));
  return {
    ...emptySong({ title: "", author: "", profileId }),
    tempo: normalizeTempo(parsed.flatMap((p) => p.tempo)),
    players: texts.map((_, k) => ({ id: `p${k + 1}`, name: "피아노", instrument: { canonical: "piano" as const } })),
    tracks: texts.map((text, k) => ({
      id: `t${k + 1}`, playerId: `p${k + 1}`, name: `t${k + 1}`, color: "#000", role: "free" as const, mute: false, solo: false,
      notes: parsed[k]!.notes, spelling: {}, mml: { text },
    })),
    ...more,
  };
}

const ALL = [[rat(0), undefined]] as const;
const plan = (song: Song, factor: TimeScaleFactor, spans: readonly (readonly [Rat, Rat | undefined])[] = ALL, loose = false) => timeScalePlan(song, factor, spans, { loose });
const done = (song: Song, factor: TimeScaleFactor, spans?: readonly (readonly [Rat, Rat | undefined])[]) => {
  const p = plan(song, factor, spans);
  expect(p.failed).toEqual([]);
  expect(p.short).toEqual([]);
  return p.song!;
};
/** 원문을 뺀 곡 (원문은 출력기가 다시 쓴다) */
const bare = (song: Song) => ({ ...song, tracks: song.tracks.map(({ mml: _m, ...t }) => t) });

/** 곡 위치 → 실제 초 (분수 그대로) */
function secondsAt(tempo: Song["tempo"], at: Rat): Rat {
  let sec = rat(0);
  let pos = rat(0);
  let bpm = 120;
  for (const e of normalizeTempo(tempo)) {
    if (cmp(e.at, at) >= 0) break;
    sec = add(sec, mul(sub(e.at, pos), rat(240, bpm)));
    pos = e.at;
    bpm = e.bpm;
  }
  return add(sec, mul(sub(at, pos), rat(240, bpm)));
}
const heard = (song: Song) => song.tracks.map((t) => t.notes.map((n) => [n.pitch, secondsAt(song.tempo, n.start), secondsAt(song.tempo, add(n.start, n.dur))]));
/** 게임에 넣을 글을 다시 읽은 소리 (초). 이은 음은 하나로 */
const gameHeard = (song: Song) =>
  gameScores(song, songChordsPerScore(song)).flatMap((score) => {
    const channels = score.texts.map((x) => parseMml(x.text));
    const tempo = channels.flatMap((c) => c.tempo);
    return channels.map((c) => mergeTies(c.notes).map((n) => [n.pitch, secondsAt(tempo, n.start), secondsAt(tempo, add(n.start, n.dur))]));
  });
/** 음마다 마디 안 자리 */
const inBar = (song: Song, notes: readonly Note[]) => notes.map((n) => sub(n.start, measureStart(song.timeSig, n.start)));

/**
 * 셋잇단음표 시험 곡: 못갖춘마디 1/4, 8분(1/12)·16분(1/24)·4분(1/6) 셋잇단, 점음표, 이은 음, 가운데 템포, 4/4 → 3/4, 범위 메모, 연주 시각, 만든 기록.
 * 짧은 음(1/48, 1/64)은 짧은 음 시험에서 따로 더한다
 */
function tripletSong(): Song {
  const song = songOf(["t140 c4 l12cdefga l24cdefga l6cde c8.d16 e4&e8f8 t100 l12cde f2 g2. a2.", "r4 c1 d1 e2. f2."], {
    timeSig: [
      { at: rat(0), beats: 1, unit: 4, pickup: true },
      { at: rat(1, 4), beats: 4, unit: 4 },
      { at: rat(9, 4), beats: 3, unit: 4 },
    ],
    markers: [{ id: "m1", at: rat(1, 4), end: rat(5, 4), label: "여기" } as Song["markers"][number]],
    keys: [{ at: rat(1, 4), fifths: 2, mode: "major" } as NonNullable<Song["keys"]>[number]],
  });
  const [t, u] = song.tracks;
  const played = withPlayed(t!.notes[3]!, add(t!.notes[3]!.start, rat(1, 192)), add(t!.notes[3]!.start, rat(1, 12)));
  const notes = t!.notes.map((n, k) => (k === 3 ? played : n));
  const record = { id: "made1", tool: "arpeggio", before: [{ trackId: "t1", notes: [{ ...notes[1]!, dur: rat(1, 4) }] }], after: [{ trackId: "t1", notes: notes.slice(1, 4) }] } as unknown as MadeRecord;
  return { ...song, tracks: [{ ...t!, notes }, u!], made: [record] };
}

describe("timeScalePlan: 박자 두 배·반", () => {
  it("t120 8분음표 4마디: 두 배는 t240 4분음표 8마디, 반은 t60 16분음표 2마디, 박자표는 4/4 그대로", () => {
    const song = songOf(["t120 l8" + "cdefgab>c<".repeat(4)]);
    const twice = plan(song, "double");
    expect(twice.song!.tempo).toEqual([{ at: rat(0), bpm: 240 }]);
    expect(new Set(twice.song!.tracks[0]!.notes.map((n) => `${n.dur.n}/${n.dur.d}`))).toEqual(new Set(["1/4"]));
    expect(twice.song!.timeSig).toEqual(song.timeSig);
    expect(twice.bars).toEqual({ before: 4, after: 8, partial: [] });
    expect(twice.shift).toBeUndefined();
    const half = plan(song, "half");
    expect(half.song!.tempo).toEqual([{ at: rat(0), bpm: 60 }]);
    expect(half.song!.timeSig).toEqual(song.timeSig);
    expect(half.bars).toEqual({ before: 4, after: 2, partial: [] });
  });

  it("왕복: 두 배 뒤 반이면 처음과 같다 (음·템포·박자표·메모·조표·만든 기록·연주 시각)", () => {
    const song = tripletSong();
    expect(bare(done(done(song, "double"), "half"))).toEqual(bare(song));
    expect(bare(done(done(song, "half"), "double"))).toEqual(bare(song));
  });

  it.each(["double", "half"] as const)("셋잇단음표 곡 %s: 모든 음의 실제 시각이 그대로이고 게임 글을 다시 읽어도 같다", (factor) => {
    const song = tripletSong();
    const next = done(song, factor);
    expect(heard(next)).toEqual(heard(song));
    expect(gameHeard(next)).toEqual(gameHeard(song));
    expect(next.tracks[0]!.notes[1]!.dur).toEqual(factor === "double" ? rat(1, 6) : rat(1, 24));
    // 연주 시각과 만든 기록, 메모, 조표도 같은 배율로
    const scale = factor === "double" ? rat(2) : rat(1, 2);
    expect(playedStart(next.tracks[0]!.notes[3]!)).toEqual(mul(playedStart(song.tracks[0]!.notes[3]!), scale));
    expect(next.made![0]!.before[0]!.notes[0]!.start).toEqual(mul(rat(1, 4), scale));
    expect(next.markers[0]).toMatchObject({ at: mul(rat(1, 4), scale), end: mul(rat(5, 4), scale) });
    expect(next.keys![0]!.at).toEqual(mul(rat(1, 4), scale));
  });

  it("못갖춘마디만 길이가 음을 따라간다 (1/4 → 2/4 · 1/8)", () => {
    const first = (s: Song) => s.timeSig[0];
    expect(mul(rat(1), rat(first(done(tripletSong(), "double"))!.beats, first(done(tripletSong(), "double"))!.unit))).toEqual(rat(1, 2));
    expect(first(done(tripletSong(), "half"))).toMatchObject({ beats: 1, unit: 8, pickup: true });
    expect(done(tripletSong(), "half").timeSig[1]).toMatchObject({ at: rat(1, 8), beats: 4, unit: 4 });
  });

  it("4분 셋잇단이 두 배에서 마디를 넘어도 음 수·길이가 그대로이고 게임 글은 l3이다", () => {
    const song = songOf(["t100 c4 l6def g4"]);
    const next = done(song, "double");
    const triplet = next.tracks[0]!.notes.slice(1, 4);
    expect(triplet.map((n) => n.dur)).toEqual([rat(1, 3), rat(1, 3), rat(1, 3)]);
    expect([barAt(next.timeSig, triplet[0]!.start), barAt(next.timeSig, triplet[2]!.start)]).toEqual([1, 2]);
    expect(gameScores(next, songChordsPerScore(next))[0]!.text).toMatch(/l3|d3/);
    expect(gameHeard(next)).toEqual(gameHeard(song));
  });

  it("구간 시각: 구간만 바꿔도 구간 뒤 음까지 실제 시각이 같다", () => {
    const song = songOf(["t120 " + "l8cdefgab>c< ".repeat(6), "l1cdefga"]);
    const p = plan(song, "double", [[rat(1), rat(3)]]);
    expect(heard(p.song!)).toEqual(heard(song));
    expect(p.shift).toEqual(rat(2));
    expect(p.bars).toEqual({ before: 2, after: 4, partial: [] });
    expect(p.song!.tempo).toEqual([{ at: rat(0), bpm: 120 }, { at: rat(1), bpm: 240 }, { at: rat(5), bpm: 120 }]);
  });
});

describe("짧아지는 음 세기", () => {
  const halves = (text: string) => plan(songOf([text]), "half").short.map((s) => s.kind).join("");
  it.each([
    ["c64c64c32", "nn"],
    ["c64&c64c32", ""],
    ["c64r64c32", "nr"],
    ["c32d64e64f32g8", "nn"],
    ["l48cdeg4", "nnn"],
    ["c64.d64.", "nn"],
    ["l24cdel32fgab", ""],
  ])("%s 반으로 → %s", (text, kinds) => expect(halves(text)).toBe(kinds));

  it("두 배에서는 0", () => {
    expect(plan(songOf(["c64r64c64&c64l48cdec64.d64."]), "double").short).toEqual([]);
    expect(plan(songOf([`c1${"&c1".repeat(40)}&c64`]), "double")).toMatchObject({ short: [], failed: [] });
  });

  it("t로 지키던 원문 끝 쉼표도 센다", () => expect(halves("c4r64t120")).toBe("r"));

  it("자리와 길이는 바꾸기 전 곡 기준이고 음 id를 함께 준다. 전부터 못 쓰던 조각은 세지 않는다", () => {
    const song = songOf(["c4c64c64d2"]);
    const [s] = plan(song, "half").short;
    expect(s).toEqual({ trackId: "t1", kind: "n", at: rat(1, 4), was: rat(1, 64), len: rat(1, 128), noteIds: [song.tracks[0]!.notes[1]!.id] });
    const { mml: _m, ...t } = song.tracks[0]!;
    const loose = { ...song, tracks: [{ ...t, notes: [{ ...t.notes[0]!, dur: rat(1, 128), start: rat(0) }, { ...t.notes[1]!, start: rat(1, 4) }] }] };
    // 처음 음(1/128)은 전부터 못 쓰던 길이라 빠지고, 그 뒤 쉼표(31/128)는 반이 되면서 새로 걸린다
    expect(plan(loose, "half").short.map((x) => [x.kind, x.at])).toEqual([["r", rat(1, 128)], ["n", rat(1, 4)]]);
  });

  it("끄면 곡이 그대로고, 게임 밖 길이로 두면 음 수 그대로 1/128로 남는다", () => {
    const song = songOf(["t120 c4c64c64d32e4"]);
    expect(plan(song, "half").song).toBeUndefined();
    expect(timeScale("half", ALL).apply(song)).toBe(song);
    const p = plan(song, "half", ALL, true);
    expect(p.failed).toEqual([]);
    expect(p.short).toHaveLength(2);
    expect(p.song!.tracks[0]!.notes.map((n) => n.dur)).toEqual([rat(1, 8), rat(1, 128), rat(1, 128), rat(1, 64), rat(1, 8)]);
    expect(heard(p.song!)).toEqual(heard(song));
  });

  it("짧은 음 때문에 다른 까닭(템포 자리)을 헛되이 더하지 않는다", () => {
    const song = songOf(["t120 l64cdefl48cdet90l64cdefc2", "l16ccccl2c"]);
    expect(plan(song, "half", ALL, true).failed).toEqual([]);
  });

  it("PC 게임은 틱으로 세어 0이다", () => {
    expect(plan(songOf(["c64c64c32"], {}, PC_PROFILE.id), "half").short).toEqual([]);
  });
});

describe("박자표 유지", () => {
  const eighths = (bars: number) => "l8" + "cdefgab>c<".repeat(bars);

  it("홀수 마디를 반으로: 구간 끝에 박자표를 다시 적어 뒤 음의 마디 안 자리가 같다", () => {
    const song = songOf([`t120 ${eighths(8)}`]);
    const p = plan(song, "half", [[rat(1), rat(4)]]);
    expect(p.bars).toEqual({ before: 3, after: 2, partial: [3] });
    expect(p.shift).toEqual(rat(-3, 2));
    expect(p.song!.timeSig).toEqual([...song.timeSig, { at: rat(5, 2), beats: 4, unit: 4 }]);
    const tail = (s: Song, from: Rat) => inBar(s, s.tracks[0]!.notes.filter((n) => cmp(n.start, from) >= 0));
    expect(tail(p.song!, rat(5, 2))).toEqual(tail(song, rat(4)));
  });

  it("짝수 마디면 박자표를 더하지 않는다", () => {
    expect(plan(songOf([eighths(8)]), "half", [[rat(1), rat(3)]]).song!.timeSig).toHaveLength(1);
  });

  it("3/4 5마디 뒤 4/4: 3/4 2마디와 덜 찬 마디 뒤에 4/4", () => {
    const timeSig: TimeSigEvent[] = [{ at: rat(0), beats: 3, unit: 4 }, { at: rat(15, 4), beats: 4, unit: 4 }];
    const p = plan(songOf(["l4" + "c".repeat(23)], { timeSig }), "half");
    expect(p.song!.timeSig).toEqual([timeSig[0], { ...timeSig[1], at: rat(15, 8) }]);
    expect(p.bars).toEqual({ before: 7, after: 4, partial: [3] });
  });

  it("여러 구간: 뒤부터 바꾸고 알리는 자리는 바꾸기 전 곡 기준", () => {
    const song = songOf([`t120 ${eighths(3)}l64c${"c".repeat(63)}${eighths(3)}l64c${"c".repeat(63)}`]);
    const spans = [[rat(1), rat(3)], [rat(7), rat(8)]] as const;
    const p = plan(song, "half", spans);
    expect(eq(p.short[0]!.at, rat(7))).toBe(true);
    expect(p.short).toHaveLength(64);
    const twice = plan(song, "double", [[rat(1), rat(2)], [rat(4), rat(5)]]);
    expect(heard(twice.song!)).toEqual(heard(song));
    expect(twice.shift).toEqual(rat(2));
    expect(twice.move!(rat(6))).toEqual(rat(8));
  });
});

describe("템포와 거절", () => {
  it("홀수 템포는 반올림, 범위 밖은 알린다 (범위는 프로필에서)", () => {
    const at = (text: string, factor: TimeScaleFactor, id?: string) => plan(songOf([text], {}, id), factor).tempo[0];
    expect(at("t121c4", "half")).toEqual({ at: rat(0), bpm: 121, to: 61, exact: false, inRange: true });
    expect(at("t140c4", "double")).toMatchObject({ to: 280, exact: true, inRange: false });
    expect(at("t60c4", "half")).toMatchObject({ to: 30, inRange: false });
    expect(at("t60c4", "half", PC_PROFILE.id)!.inRange).toBe(PC_PROFILE.tempo.min <= 30);
    // 템포를 적지 않은 곡은 기본 템포에서
    expect(at("c4", "double")).toMatchObject({ bpm: 120, to: 240 });
  });

  it("홀수 템포 곡도 거절하지 않는다", () => expect(plan(songOf(["t121c4d8"]), "half").song!.tempo[0]!.bpm).toBe(61));

  it.each([["o0l2<co3c", 0], ["o9l2>eo3c", 136], ["n127l2o3c", 139]])("원문에 옥타브 범위 밖 음이 있어도(%s) 템포 까닭으로 거절하지 않는다 (출력기가 옥타브째 옮겨 쓸 뿐 시각은 같다)", (text, pitch) => {
    const out = songOf([`t120 ${text}`]);
    expect(out.tracks[0]!.notes[0]!.pitch).toBe(pitch);
    const p = plan(out, "double");
    expect(p.failed).toEqual([]);
    expect(p.song!.tempo[0]!.bpm).toBe(240);
  });

  it("못갖춘마디를 박자표로 쓸 수 없으면 meter로 거절한다", () => {
    const timeSig: TimeSigEvent[] = [{ at: rat(0), beats: 1, unit: 32, pickup: true }, { at: rat(1, 32), beats: 4, unit: 4 }];
    const p = plan(songOf(["c32d1"], { timeSig }), "half");
    expect(p.song).toBeUndefined();
    expect(p.failed.map((f) => f.kind)).toEqual(["meter"]);
  });

  it("곡 끝 뒤 구간은 바꿀 것이 없다", () => {
    const p = plan(songOf(["c1"]), "double", [[rat(8), rat(9)]]);
    expect(p).toMatchObject({ tempo: [], failed: [], bars: { before: 0, after: 0 } });
    expect(p.song).toBeUndefined();
  });

  it("실행 취소하면 처음 곡이고 주석은 옮긴 자리에 남는다", () => {
    const song = songOf(["t120 c4/*가*/d4 e2"]);
    const history = new History(song);
    history.run(timeScale("double", ALL));
    expect(history.song.tempo[0]!.bpm).toBe(240);
    expect(history.undoCommand!.moveTime!(rat(1, 4))).toEqual(rat(1, 2));
    history.undo();
    expect(history.song).toEqual(song);
  });

  it("선택을 주지 않은 템포 변환은 전처럼 박자표를 바꾸고 이은 음을 따로 센다", () => {
    const r = convertTempoResult(songOf(["t120 c4d4e2"]), rat(1, 2));
    expect(r.song.timeSig[0]).toMatchObject({ beats: 4, unit: 8 });
    expect(r.short).toBeUndefined();
    expect(convertTempoResult(songOf(["c64&c64c4"]), rat(1, 2)).failed).toHaveLength(2);
  });
});

it("합주 안내에 적은 맡을 사람은 두 배·반으로 바꿔도 그대로다", () => {
  const roles = [{ seat: "p1", who: "가" }];
  const song = songOf(["t120l8cdef"], { roles });
  for (const factor of ["double", "half"] as const) expect(done(song, factor).roles).toEqual(roles);
});
