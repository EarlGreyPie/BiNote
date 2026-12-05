import { describe, expect, it } from "vitest";
import { rat, type Song } from "@mmlce/core";
import { parseMml, setTracksNotes } from "@mmlce/mml";
import { decodeText, encode3mle, encodeCp949, read3mle, readMmi, write3mle, writeMmi } from "../src/index.js";
import { joinSpacedValues } from "../src/threemle.js";

const SAMPLE = [
  "[Settings]",
  "Encoding=ks_c_5601-1987",
  "Title=시험곡",
  "Source=EarlGreyPie",
  "TimeBase=960",
  "TimeSignatureNN=3",
  "TimeSignatureDD=4",
  "[ChannelProperty2]",
  "Name=왼손",
  "Patch=21",
  "[Channel2]",
  "o3 l2 c r",
  "/* 메모 */ e",
  "[ChannelProperty1]",
  "Name=오른손",
  "Patch=21",
  "[Channel1]",
  "t100 l8 cdef t120 g4",
  "[ChannelProperty3]",
  "Name=류트",
  "Patch=0",
  "[Channel3]",
  "r1 c1",
].join("\r\n");

describe("read3mle", () => {
  it("채널 번호 순으로 트랙을 만들고, 화음 수(6)씩 한 악보로 묶어 Patch가 다른 채널은 트랙 악기로 둔다", () => {
    const { song, diagnostics } = read3mle(SAMPLE);
    expect(diagnostics).toEqual([]);
    expect(song.meta).toMatchObject({ title: "시험곡", author: "EarlGreyPie" });
    expect(song.tracks.map((t) => t.name)).toEqual(["오른손", "왼손", "류트"]);
    expect(song.players).toHaveLength(1);
    expect(song.players[0]!.instrument).toMatchObject({ canonical: "piano", program: 21 });
    expect(song.tracks.map((t) => t.instrument?.canonical)).toEqual([undefined, undefined, "lute"]);
    // 화음 수를 2로 주면 2채널씩 악보가 나뉜다
    expect(read3mle(SAMPLE, { chordsPerScore: 2 }).song.tracks.map((t) => t.playerId)).toEqual(["p1", "p1", "p2"]);
    expect(song.timeSig).toEqual([{ at: rat(0), beats: 3, unit: 4 }]);
  });

  it("채널 안의 템포를 곡 템포 지도로 모은다", () => {
    const { song } = read3mle(SAMPLE);
    expect(song.tempo).toEqual([
      { at: rat(0), bpm: 100 },
      { at: rat(1, 2), bpm: 120 },
    ]);
  });

  it("주석과 여러 줄 본문", () => {
    const { song } = read3mle(SAMPLE);
    expect(song.tracks[1]!.notes.map((n) => n.pitch)).toEqual([48, 52]);
  });

  it("원문이 있으면 원문을 그대로 저장한다", () => {
    const a = read3mle(SAMPLE).song;
    const b = read3mle(write3mle(a).text).song;
    expect(b.tracks.map((t) => t.mml?.text)).toEqual(a.tracks.map((t) => t.mml?.text.replace(/\r?\n/g, "\n")));
  });

  it("쓰고 다시 읽으면 같은 곡 (원문 없이 출력기로)", () => {
    const read = read3mle(SAMPLE).song;
    const a = { ...read, tracks: read.tracks.map(({ mml: _mml, ...t }) => t) };
    const { text, diagnostics } = write3mle(a);
    expect(diagnostics).toEqual([]);
    const b = read3mle(text).song;
    const shape = (s: Song) =>
      s.tracks.map((t) => t.notes.map((n) => [n.start, n.dur, n.pitch, n.vol, n.tie]));
    expect(shape(b)).toEqual(shape(a));
    expect(b.tempo).toEqual(a.tempo);
    expect(b.tracks.map((t) => t.name)).toEqual(a.tracks.map((t) => t.name));
  });

  it("원문 없이 쓸 때 악보(연주자)마다 곡 템포를 넣는다", () => {
    const read = read3mle(SAMPLE).song;
    const second = { id: "p2", name: "둘째", instrument: read.players[0]!.instrument };
    const a = { ...read, players: [...read.players, second], tracks: read.tracks.map(({ mml: _mml, ...t }, k) => (k === 2 ? { ...t, playerId: "p2" } : t)) };
    const b = read3mle(write3mle(a).text).song;
    const bpms = (k: number) => [...b.tracks[k]!.mml!.text.matchAll(/t(\d+)/g)].map((m) => Number(m[1]));
    expect([...bpms(0), ...bpms(1)].sort()).toEqual([100, 120]);
    expect(bpms(2).sort()).toEqual([100, 120]);
    expect(b.tempo).toEqual(a.tempo);
  });

  it("메모와 채널 볼륨·팬은 편집기가 안 써도 저장할 때 돌려준다", () => {
    const text = SAMPLE.replace("TimeBase=960", "Memo=keep\r\nTimeBase=960").replace("Name=왼손", "Name=왼손\r\nVolume=50\r\nPanpot=96");
    const a = read3mle(text).song;
    expect(a.meta.memo).toBe("keep");
    const out = write3mle(a).text;
    expect(out).toContain("Memo=keep");
    expect(out).toContain("Volume=50\r\nPanpot=96");
    expect(out).toContain("Volume=100\r\nPanpot=64");
  });
});

describe("명령과 숫자 사이 빈칸 (3MLE는 붙여 읽음)", () => {
  it("f 4는 f4: 뒤 음이 앞당겨지지 않는다 (Count on me 114마디)", () => {
    const file = ["[Settings]", "TimeBase=960", "[ChannelProperty1]", "Name=알토", "Patch=21", "[Channel1]", "l12g6f 4v13c&c2. d"].join("\r\n");
    const { song, diagnostics } = read3mle(file);
    const notes = song.tracks[0]!.notes;
    expect(notes[1]!.dur).toEqual(rat(1, 4));
    // g6(1/6) + f4(1/4) + c(1/12) + c2.(3/4) = 5/4
    expect(notes[notes.length - 1]!.start).toEqual(rat(5, 4));
    expect(song.tracks[0]!.mml?.text).toBe("l12g6f4v13c&c2. d");
    expect(diagnostics).toEqual([{ level: "info", code: "spaced-value-joined", params: { count: 1 }, span: [0, 0], where: "알토" }]);
  });

  it("l·o·v·t·쉼표·반음 기호 뒤 빈칸과 줄바꿈도 붙이고, 주석과 숫자를 쓴 뒤 빈칸은 그대로", () => {
    expect(joinSpacedValues("l 8 o\n5 v 10 t 120 r 4 c+ 8 n 60").text).toBe("l8 o5 v10 t120 r4 c+8 n60");
    expect(joinSpacedValues("c4 8 d4 /* a 4 */ e").text).toBe("c4 8 d4 /* a 4 */ e");
    expect(joinSpacedValues("c d e").joined).toBe(0);
  });
});

describe("길이 뒤 빈칸·줄바꿈 다음 점 (3MLE는 붙여 읽음)", () => {
  const read = (body: string) => read3mle(["[Settings]", "TimeBase=960", "[ChannelProperty1]", "Name=멜로디", "Patch=0", "[Channel1]", body].join("\r\n"));

  it("l8c4⏎.de: c는 점4분음표, 뒤 음이 앞당겨지지 않는다", () => {
    const { song, diagnostics } = read("l8c4\r\n.de");
    const notes = song.tracks[0]!.notes;
    expect(notes.map((n) => n.dur)).toEqual([rat(3, 8), rat(1, 8), rat(1, 8)]);
    expect(notes[2]!.start).toEqual(rat(1, 2));
    expect(song.tracks[0]!.mml?.text).toBe("l8c4.\nde");
    expect(diagnostics).toEqual([{ level: "info", code: "spaced-value-joined", params: { count: 1 }, span: [0, 0], where: "멜로디" }]);
  });

  it("빈칸 뒤 점, 쉼표·l 뒤 점, 숫자 없는 음, 이미 점이 있는 음", () => {
    expect(joinSpacedValues("c4 .de").text).toBe("c4. de");
    expect(joinSpacedValues("l4\n.c").text).toBe("l4.\nc");
    expect(joinSpacedValues("r4\n.c").text).toBe("r4.\nc");
    expect(joinSpacedValues("c\n.d").text).toBe("c.\nd");
    expect(joinSpacedValues("c+ 4 \n . . d").text).toBe("c+4.. \n   d");
    expect(joinSpacedValues("c4.\n.d").joined).toBe(1);
    expect(joinSpacedValues("c4 .\n. d").joined).toBe(2);
  });

  it("주석 안과 o·v·t 뒤 점은 건드리지 않는다", () => {
    expect(joinSpacedValues("c4 /* d4 . */ e").text).toBe("c4 /* d4 . */ e");
    expect(joinSpacedValues("v10 .c").joined).toBe(0);
    expect(joinSpacedValues("c4 d8").joined).toBe(0);
  });

  it("쉼표 길이도 바르게: r4⏎.c는 c가 3/8에서 시작", () => {
    const notes = read("r4\n.c4").song.tracks[0]!.notes;
    expect(notes[0]!.start).toEqual(rat(3, 8));
  });
});

describe("decodeText", () => {
  it("Encoding 표기를 보고 CP949로 읽는다", () => {
    // "가" = CP949 0xB0 0xA1
    const bytes = new Uint8Array([
      ...new TextEncoder().encode("[Settings]\r\nEncoding=ks_c_5601-1987\r\nTitle="),
      0xb0, 0xa1,
    ]);
    expect(decodeText(bytes).endsWith("Title=가")).toBe(true);
  });

  it("표기가 없으면 UTF-8", () => {
    expect(decodeText(new TextEncoder().encode("﻿Title=가"))).toBe("Title=가");
  });
});

describe("encode3mle", () => {
  it("기본은 CP949, 다시 읽으면 한글 이름 그대로", () => {
    const a = read3mle(SAMPLE).song;
    const r = encode3mle(a);
    expect(r.encoding).toBe("cp949");
    expect(r.unencodable).toEqual([]);
    const text = decodeText(r.bytes);
    expect(text).toContain("Encoding=ks_c_5601-1987");
    expect(read3mle(text).song.tracks.map((t) => t.name)).toEqual(["오른손", "왼손", "류트"]);
  });

  it("CP949에 없는 글자는 알려주고, UTF-8로 다시 쓸 수 있다", () => {
    const a = read3mle(SAMPLE).song;
    const song = { ...a, meta: { ...a.meta, title: "龢 테스트 😀" } };
    const r = encode3mle(song);
    expect(r.unencodable).toContain("😀");
    expect(r.diagnostics.some((d) => d.code === "cp949-unencodable")).toBe(true);
    const u = encode3mle(song, { encoding: "utf-8" });
    expect(decodeText(u.bytes)).toContain("Title=龢 테스트 😀");
  });

  it("일본어 가나는 CP949로 쓸 수 있다", () => {
    expect(encodeCp949("かなカナ").unencodable).toEqual([]);
  });
});

describe("트랙별 악기 저장", () => {
  it("3MLE는 채널마다 트랙 악기 Patch, mmi는 악기가 바뀌는 자리에서 mml-track을 나눈다", () => {
    const a = read3mle(SAMPLE).song;
    const flute = { canonical: "flute", program: 5 };
    const song = { ...a, tracks: a.tracks.map((t, i) => (i === 1 ? { ...t, instrument: flute } : t)) };
    expect(write3mle(song).text).toMatch(/\[ChannelProperty2\]\r\nName=왼손\r\nPatch=5/);
    const mmi = writeMmi(song).text;
    expect(mmi.match(/program=\d+/g)).toEqual(["program=21", "program=5", "program=0"]);
    expect(readMmi(mmi).song.players.map((p) => p.instrument.program)).toEqual([21, 5, 0]);
  });
});

describe("번호 없는 악기 저장", () => {
  it("모바일 전용 악기(포크 기타)는 악보 악기 번호로 쓰고 경고한다", () => {
    const a = read3mle(SAMPLE).song;
    const song = { ...a, tracks: a.tracks.map((t, i) => (i === 1 ? { ...t, instrument: { canonical: "folk-guitar" } } : t)) };
    const out = write3mle(song);
    expect(out.diagnostics).toMatchObject([{ code: "instrument-no-program", where: "왼손" }]);
    expect(writeMmi(song).diagnostics.some((d) => d.code === "instrument-no-program")).toBe(true);
  });
});

describe("write3mle: 악보마다 템포 (공개 전 점검)", () => {
  /** 원문 둘을 서로 다른 연주자(악보)로 */
  function twoPlayers(a: string, b: string): Song {
    const { song } = read3mle(["[Settings]", "[Channel1]", a, "[Channel2]", b].join("\r\n"), { chordsPerScore: 1 });
    return song;
  }

  it("원문 보존 경로도 악보마다 템포가 다 적혔는지 보고, 빠진 악보가 있으면 출력기로 다시 쓴다 (#6)", () => {
    const s = twoPlayers("t150 c4", "e4");
    const { text } = write3mle(s);
    const second = text.split("[Channel2]")[1]!;
    expect(second).toContain("t150");
  });

  it("음 가운데 템포를 옮겨 적은 파일을 다시 열어도 템포 지도는 그대로 (#2)", () => {
    const s = twoPlayers("t150 c48 t90 e48", "c64 d64 e64");
    // 원문 없는 트랙: 출력기가 쓴다
    const loose: Song = { ...s, tracks: s.tracks.map((t, k) => (k === 1 ? (({ mml: _m, ...rest }) => rest)(t) : t)) };
    const { text, diagnostics } = write3mle(loose);
    expect(diagnostics.map((d) => d.code)).toContain("tempo-moved");
    const back = read3mle(text, { chordsPerScore: 1 }).song;
    expect(back.tempo).toEqual(loose.tempo);
    expect(back.tracks[1]!.notes.map((n) => n.pitch)).toEqual([60, 62, 64]);
  });

  it("출력기로 다시 써도 원문 끝 쉼표 길이(뒤에 템포가 있는 r1)를 지킨다", () => {
    const s = twoPlayers("t120a4r1t120", "c4");
    const loose: Song = { ...s, tracks: s.tracks.map((t, k) => (k === 1 ? (({ mml: _m, ...rest }) => rest)(t) : t)) };
    const first = write3mle(loose).text.split("[Channel1]")[1]!.split("[ChannelProperty2]")[0]!.trim();
    expect(parseMml(first).gameEnd).toEqual(rat(5, 4));
  });

  it("한 채널에서 같은 빠르기를 다시 적은 t는 지도에 남긴다 (재점검 #2)", () => {
    const s = twoPlayers("t150 c4 t150 d4 t90 e4", "e4");
    expect(s.tempo.map((e) => e.bpm)).toEqual([150, 150, 90]);
  });
});


describe("저장하고 다시 열어도 같은 빠르기 템포가 늘지 않는다", () => {
  const file = (chs: string[]) => ["[Settings]", "Encoding=utf-8", "TimeBase=960", ...chs.flatMap((c, k) => [`[ChannelProperty${k + 1}]`, "Patch=0", `[Channel${k + 1}]`, c])].join("\r\n");
  it("끝 쉼표 길이를 지키려고 글 맨 끝에 붙인 같은 빠르기 t는 곡 템포 지도에 넣지 않는다", () => {
    for (const chs of [["t100c4r4r4", "e4"], ["t100c4d4t120e4r4r4", "e4"], ["t90c4", "t90e4r2r4"]]) {
      const a = read3mle(file(chs)).song;
      const t0 = a.tracks[0]!;
      const edited = setTracksNotes([{ trackId: t0.id, notes: t0.notes.map((n) => ({ ...n, vol: 9 })) }]).apply(a);
      let s = edited;
      for (let k = 0; k < 3; k++) s = read3mle(write3mle(s).text).song;
      expect(s.tempo, chs.join(",")).toEqual(a.tempo);
    }
  });

  it("글 가운데에 일부러 다시 적은 같은 빠르기 t는 그대로 둔다", () => {
    expect(read3mle(file(["t100c4t100d4"])).song.tempo.map((e) => e.bpm)).toEqual([100, 100]);
  });
});

describe("잇단음 (3MLE는 4분음표 960틱 정수로 셈함)", () => {
  const withBody = (body: string) => SAMPLE.replace("t100 l8 cdef t120 g4", body);
  it("960틱에 안 떨어지는 음을 트랙마다 세어 알리고, 길이는 정확히 쓴다", () => {
    const a = read3mle(withBody("l36 cdefgabcd c4")).song;
    const plain = { ...a, tracks: a.tracks.map(({ mml: _mml, ...t }) => t) };
    for (const song of [a, plain]) {
      const { text, diagnostics } = write3mle(song);
      expect(diagnostics.filter((d) => d.code === "3mle-off-grid")).toMatchObject([{ params: { count: 9 }, where: "오른손" }]);
      const back = read3mle(text).song;
      expect(back.tracks[0]!.notes.map((n) => [n.start, n.dur])).toEqual(a.tracks[0]!.notes.map((n) => [n.start, n.dur]));
    }
  });
  it("셋잇단·5잇단은 960틱에 떨어져 알리지 않는다", () => {
    const a = read3mle(withBody("l12 cdefga l20 cdefg l24 c")).song;
    expect(write3mle(a).diagnostics.filter((d) => d.code === "3mle-off-grid")).toEqual([]);
  });
});

describe("3MLE 파일에 들어가지 않는 것 알리기", () => {
  it("곡 중간 박자표 바뀜과 마커는 파일에 들어가지 않아 저장할 때 알린다", () => {
    const a = read3mle(SAMPLE).song;
    expect(write3mle(a).diagnostics.filter((d) => d.code.startsWith("3mle-") && d.code.endsWith("-dropped"))).toEqual([]);
    const first = a.timeSig[0] ?? { at: rat(0), beats: 4, unit: 4 };
    const song = {
      ...a,
      timeSig: [first, { at: rat(2), beats: 3, unit: 4 }, { at: rat(5), beats: 4, unit: 4 }],
      markers: [{ id: "m1", at: rat(1), label: "여기부터" }],
    };
    const out = write3mle(song);
    expect(out.diagnostics).toMatchObject([
      { code: "3mle-meter-dropped", params: { count: 2 } },
      { code: "3mle-markers-dropped", params: { count: 1 } },
    ]);
    // 파일에는 처음 박자표만
    expect(out.text).toContain(`TimeSignatureNN=${first.beats}`);
    expect(read3mle(out.text).song.timeSig).toHaveLength(1);
  });
});
