import { describe, expect, it } from "vitest";
import { History, rat, replaceSong, type Song, type Track } from "@mmlce/core";
import {
  compactSong,
  convertTempo,
  deleteSpansTime,
  deleteTime,
  insertTime,
  keepTrackComments,
  optimizeMml,
  parseMml,
  sameSound,
  setTrackNotes,
  setTrackText,
  trackSource,
} from "@mmlce/mml";
import { read3mle, readMmlAt, readProject, write3mle, writeProject } from "../src/index.js";

/** 3MLE 파일 글 (채널마다 본문 한 덩어리) */
function file(...bodies: string[]): string {
  return ["[Settings]", ...bodies.flatMap((b, k) => [`[Channel${k + 1}]`, b])].join("\r\n");
}

/** 파일 글에서 [ChannelN] 본문만 (줄바꿈은 \n으로) */
function body(text: string, n: number): string {
  return text.split(`[Channel${n}]\r\n`)[1]!.split("\r\n\r\n[ChannelProperty")[0]!.replace(/\r\n$/, "").replace(/\r\n/g, "\n");
}

/** 트랙 하나의 음 하나 높이를 올린 롤 편집 (원문을 버린다) */
function bump(song: Song, trackId: string, index: number) {
  const track = song.tracks.find((t) => t.id === trackId)!;
  return setTrackNotes(trackId, track.notes.map((n, k) => (k === index ? { ...n, pitch: n.pitch + 1 } : n)));
}

const shown = (song: Song, k: number) => trackSource(song, song.tracks[k]!).text;

describe("주석·줄바꿈 지키기 (원문을 버리는 편집)", () => {
  const TEXT = "/* intro */\nt120cdef\n/* B */\n\ngab>c";

  it("롤에서 음 하나를 고쳐도 그 트랙 주석과 줄바꿈(빈 줄 포함)이 화면 글에 제자리로 남는다", () => {
    const h = new History(read3mle(file(TEXT, "c1")).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 1));
    expect(h.song.tracks[0]!.mml).toBeUndefined();
    expect(h.song.tracks[0]!.comments?.map((c) => c.kind)).toEqual(["comment", "break", "break", "comment", "break"]);
    expect(shown(h.song, 0)).toBe("/* intro */\nt120v8cd+ef\n/* B */\n\ngab>c");
    // 화면 글은 음이 같다 (주석·줄바꿈은 소리와 상관없다)
    expect(parseMml(shown(h.song, 0)).notes.map((n) => n.pitch)).toEqual(h.song.tracks[0]!.notes.map((n) => n.pitch));
  });

  it("실행 취소 한 번에 원문과 주석이 같이 돌아오고, 다시 실행하면 다시 담긴다", () => {
    const h = new History(read3mle(file(TEXT)).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 1));
    h.undo();
    expect(h.song.tracks[0]!.mml?.text).toBe(TEXT);
    expect(h.song.tracks[0]!.comments).toBeUndefined();
    h.redo();
    expect(shown(h.song, 0)).toBe("/* intro */\nt120v8cd+ef\n/* B */\n\ngab>c");
  });

  it("마디 넣기·빼기는 담아 둔 주석 자리도 음과 같이 옮긴다", () => {
    const h = new History(read3mle(file(TEXT)).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 1));
    h.run(insertTime(rat(1), rat(1)));
    expect(h.song.tracks[0]!.comments!.filter((c) => c.kind === "comment").map((c) => c.at)).toEqual([rat(0), rat(2)]);
    expect(shown(h.song, 0)).toContain("r1\n/* B */\n\ng");
    h.run(deleteTime(rat(1), rat(1)));
    expect(shown(h.song, 0)).toBe("/* intro */\nt120v8cd+ef\n/* B */\n\ngab>c");
  });

  it("지운 음 자리의 주석은 그 자리(쉼표 앞)에 남는다", () => {
    const h = new History(read3mle(file("c d /* 여기 */ e f")).song, undefined, keepTrackComments);
    const t = h.song.tracks[0]!;
    h.run(setTrackNotes("t1", t.notes.filter((_, k) => k !== 2)));
    expect(shown(h.song, 0)).toBe("v8cd/* 여기 */rf");
  });

  it("마디째 지운 곳의 주석은 지운 구간 시작으로 간다", () => {
    const h = new History(read3mle(file("c1 d2 /* 지움 */ e2 f1")).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 0));
    h.run(deleteTime(rat(1), rat(1)));
    expect(h.song.tracks[0]!.comments).toEqual([{ kind: "comment", at: rat(1), text: " 지움 " }]);
    expect(shown(h.song, 0)).toBe("l1v8c+/* 지움 */f");
  });

  it("음 한가운데 주석은 그 음 앞에 적는다", () => {
    const h = new History(read3mle(file("c2&/* x */c2 d")).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 2));
    expect(shown(h.song, 0)).toMatch(/^\/\* x \*\/v8c/);
  });

  it("글자 수 줄이기는 다시 쓴 글에 주석·줄바꿈을 그대로 적는다", () => {
    const h = new History(read3mle(file(TEXT, "/* 둘째 */ c1 r1")).song, undefined, keepTrackComments);
    h.run(compactSong());
    expect(h.song.tracks[0]!.mml!.text).toBe("/* intro */\nv8cdef\n/* B */\n\ngab>c");
    expect(h.song.tracks[1]!.mml!.text.startsWith("/* 둘째 */")).toBe(true);
    expect(h.song.tracks.every((t) => t.comments === undefined)).toBe(true);
  });

  it("MML 칸에서 직접 지운 주석은 되살리지 않는다", () => {
    const h = new History(read3mle(file(TEXT)).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 1));
    h.run(setTrackText("t1", "cd+efgab>c"));
    expect(h.song.tracks[0]!.mml!.text).toBe("cd+efgab>c");
    expect(h.song.tracks[0]!.comments).toBeUndefined();
    // 그 뒤 롤 편집에도 지운 주석이 돌아오지 않는다
    h.run(bump(h.song, "t1", 0));
    expect(shown(h.song, 0)).not.toContain("/*");
  });

  it("화면 글을 MML 칸에서 고치면 글 속 주석이 원문이 되고 담아 둔 것은 비운다", () => {
    const h = new History(read3mle(file(TEXT)).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 1));
    h.run(setTrackText("t1", shown(h.song, 0).replace("/* B */", "/* B2 */")));
    expect(h.song.tracks[0]!.comments).toBeUndefined();
    expect(h.song.tracks[0]!.mml!.text).toContain("/* B2 */");
  });

  it(".mme에 담아 둔 주석을 저장하고 다시 읽는다", () => {
    const h = new History(read3mle(file(TEXT)).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 1));
    const back = readProject(writeProject(h.song)).song;
    expect(back.tracks[0]!.comments).toEqual(h.song.tracks[0]!.comments);
    expect(shown(back, 0)).toBe(shown(h.song, 0));
  });

  it("원문이 있는 트랙의 .mme 칸 comments는 읽지 않는다 (주석은 원문 안에 있다)", () => {
    const song = read3mle(file("c d")).song;
    const raw = JSON.parse(writeProject(song));
    raw.song.tracks[0].comments = [{ kind: "comment", at: { n: 0, d: 1 }, text: "x" }];
    expect(readProject(JSON.stringify(raw)).song.tracks[0]!.comments).toBeUndefined();
  });

  it("담아 둔 주석 글에 */가 있으면 * /로 적어 주석이 일찍 닫히지 않게 한다", () => {
    const base = read3mle(file("c d")).song;
    const { mml: _mml, ...rest } = base.tracks[0]!;
    const track: Track = { ...rest, comments: [{ kind: "comment", at: rat(1, 4), text: "a*/b" }] };
    const song: Song = { ...base, tracks: [track] };
    expect(shown(song, 0)).toBe("v8c/*a* /b*/d");
    expect(parseMml(shown(song, 0)).notes).toHaveLength(2);
  });
});

describe("주석·줄바꿈이 없는 곡은 그대로", () => {
  it("다듬기는 곡 객체를 그대로 돌려준다 (롤 편집·글자 수 줄이기)", () => {
    const song = read3mle(file("t120 l8 cdef g4", "o3 c2 e2")).song;
    for (const command of [bump(song, "t1", 0), compactSong(), insertTime(rat(1, 2), rat(1))]) {
      const after = command.apply(song);
      expect(keepTrackComments(song, after, command)).toBe(after);
    }
  });

  it("원문 없는 트랙의 화면 글은 출력기 글 그대로", () => {
    const h = new History(read3mle(file("cdef")).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 0));
    expect(h.song.tracks[0]!.comments).toBeUndefined();
    expect(shown(h.song, 0)).toBe(optimizeMml(h.song.tracks[0]!.notes).text);
  });

  it(".mml 저장: 원문 트랙은 원문 그대로, 모두 원문 없는 곡은 출력기 글 그대로", () => {
    const song = read3mle(file("t120 l8 cdef g4", "o3 c2 e2")).song;
    const text = write3mle(song).text;
    expect(body(text, 1)).toBe("t120 l8 cdef g4");
    expect(body(text, 2)).toBe("o3 c2 e2");
    const loose: Song = { ...song, tracks: song.tracks.map(({ mml: _mml, ...t }) => t) };
    const printed = write3mle(loose).text;
    expect(body(printed, 1)).toBe(optimizeMml(loose.tracks[0]!.notes, { tempo: song.tempo }).text);
    expect(body(printed, 2)).toBe(optimizeMml(loose.tracks[1]!.notes).text);
  });
});

describe(".mml 저장: 손대지 않은 트랙은 화면 글 그대로", () => {
  it("한 트랙만 롤에서 고쳐도 다른 트랙 원문(주석·빈칸·l 습관)은 그대로, 고친 트랙도 주석이 남는다", () => {
    const h = new History(read3mle(file("t120 /* 멜로디 */\nl8 cdef", "/* 반주 */ o3 c2\ne2")).song, undefined, keepTrackComments);
    h.run(bump(h.song, "t1", 0));
    const text = write3mle(h.song).text;
    expect(body(text, 2)).toBe("/* 반주 */ o3 c2\ne2");
    expect(body(text, 1)).toBe(shown(h.song, 0));
    expect(body(text, 1)).toContain("/* 멜로디 */\n");
    const back = read3mle(text).song;
    back.tracks.forEach((t, k) => expect(t.notes.map((n) => [n.pitch, n.start, n.dur])).toEqual(h.song.tracks[k]!.notes.map((n) => [n.pitch, n.start, n.dur])));
    expect(back.tempo).toEqual(h.song.tempo);
  });

  it("모두 새로 써야 할 때(악보에 템포가 빠짐)도 주석·줄바꿈은 제자리에 적는다", () => {
    const song = read3mle(file("t150 /* 가 */ c4\nd4", "/* 나 */ e4"), { chordsPerScore: 1 }).song;
    const text = write3mle(song).text;
    expect(body(text, 1)).toBe("/* 가 */t150v8c\nd");
    expect(body(text, 2)).toMatch(/^\/\* 나 \*\/t150/);
  });
});

describe("작은 버그 2개", () => {
  it("3MLE: 주석 안에 [글자]만 있는 줄이 있어도 채널이 끊기지 않는다", () => {
    const { song } = read3mle(file("cde /* 메모\n[여기부터]\nfga */ b", "c"));
    expect(song.tracks).toHaveLength(2);
    expect(song.tracks[0]!.notes).toHaveLength(4);
    expect(song.tracks[0]!.mml!.text).toContain("[여기부터]");
  });

  it("3MLE: 닫히지 않은 주석은 3MLE 구역 이름에서 끝난다 (뒤 채널을 삼키지 않는다)", () => {
    const { song } = read3mle(file("cde /* 안 닫힘", "fga"));
    expect(song.tracks).toHaveLength(2);
    expect(song.tracks[1]!.notes).toHaveLength(3);
  });

  it("MML@: 주석 안 쉼표·세미콜론에서 트랙을 나누지 않는다", () => {
    const { song } = readMmlAt("MML@cde/* 1, 2; 3 */f,gab;");
    expect(song.tracks).toHaveLength(2);
    expect(song.tracks[0]!.notes).toHaveLength(4);
    expect(song.tracks[1]!.notes).toHaveLength(3);
  });

  it("MML@: 닫히지 않은 /*는 예전처럼 쉼표에서 나눈다", () => {
    const { song } = readMmlAt("MML@cd/*e,fg;");
    expect(song.tracks).toHaveLength(2);
  });
});

describe("Codex 1차", () => {
  it("MML 칸에서 쓴 & 이음을 글자 수 줄이기가 합쳐도 주석이 다음 음으로 밀리지 않는다", () => {
    const h = new History(read3mle(file("c")).song, undefined, keepTrackComments);
    h.run(setTrackText("t1", "c4&c4 /* D */ d4 e4"));
    h.run(compactSong());
    expect(h.song.tracks[0]!.mml!.text).toBe("v8c2/* D */de");
  });
});

describe("Codex 2차", () => {
  it("롤에서 음을 자리·높이 함께 옮기면 주석이 그 음을 따라간다", () => {
    const h = new History(read3mle(file("c4 /* D */ d8 r8 e4")).song, undefined, keepTrackComments);
    const t = h.song.tracks[0]!;
    h.run(setTrackNotes("t1", t.notes.map((n, k) => (k === 1 ? { ...n, start: rat(3, 8), pitch: n.pitch + 2 } : n))));
    expect(shown(h.song, 0)).toBe("v8cr8/* D */e8e");
  });

  it("원문 앞 자리(offset)가 있는 트랙을 모두 새로 써도 주석이 제자리에 간다", () => {
    const base = read3mle(file("c d")).song;
    const track: Track = { ...base.tracks[0]!, mml: { text: "c /* D */d", offset: rat(1) }, notes: base.tracks[0]!.notes.map((n) => ({ ...n, start: { n: n.start.n + n.start.d, d: n.start.d } })) };
    const text = write3mle({ ...base, tracks: [track] }).text;
    expect(body(text, 1)).toBe("r1v8c/* D */d");
  });
});

describe("Codex 3차", () => {
  it("마지막 음 뒤 주석은 그 음 길이가 바뀌어도 음 뒤에 남는다 (실제 시간 템포 변환)", () => {
    const h = new History(read3mle(file("t60c1 /* END */")).song, undefined, keepTrackComments);
    h.run(convertTempo(rat(2)));
    const text = shown(h.song, 0);
    expect(text.endsWith("/* END */")).toBe(true);
    expect(sameSound(parseMml(text).notes, h.song.tracks[0]!.notes)).toBe(true);
  });
});

describe("Codex 4차", () => {
  it("실제 시간 템포 변환은 쉼표 안 주석·줄바꿈 자리도 같은 배율로 옮긴다", () => {
    const a = new History(read3mle(file("t120c4/* REST */r4d4")).song, undefined, keepTrackComments);
    a.run(convertTempo(rat(1, 2)));
    expect(shown(a.song, 0)).toMatch(/c\/\* REST \*\/rd$/);
    const b = new History(read3mle(file("t60c4\nr4d4")).song, undefined, keepTrackComments);
    b.run(convertTempo(rat(2)));
    expect(shown(b.song, 0)).toMatch(/c\nrd$/);
  });
});

describe("Codex 5차", () => {
  it("마디 넣기는 쉼표 안 주석도 명령의 시간 옮기기대로 민다", () => {
    const h = new History(read3mle(file("c4r4/* REST */t150r4d4")).song, undefined, keepTrackComments);
    h.run(insertTime(rat(1, 2), rat(1)));
    expect(h.song.tracks[0]!.comments).toEqual([{ kind: "comment", at: rat(3, 2), text: " REST " }]);
    expect(shown(h.song, 0)).toBe("v8cr1r/* REST */t150rd");
  });

  it("곡 전체를 바꿔 끼운 편집도 시간 옮기기를 받으면 그대로 쓴다 (고른 마디 지우기·템포 변환 창)", () => {
    const before = read3mle(file("c1 r2 /* 뒤 */ r2 d1")).song;
    const spans = [[rat(1), rat(3, 2)] as const];
    const after = deleteTime(rat(1), rat(1, 2)).apply(before);
    const h = new History(before, undefined, keepTrackComments);
    h.run(replaceSong("마디 지우기", after, deleteSpansTime(spans)));
    expect(h.song.tracks[0]!.comments?.[0]?.at).toEqual(rat(1));
  });
});

describe("Codex 6차", () => {
  it("템포 변환 명령(convertTempo)도 곡에 따라 정한 시간 옮기기를 넘긴다: 쉼표 일부만 늘려도 줄바꿈은 그 쉼표 앞", () => {
    const h = new History(read3mle(file("t60c4r4\nr4d4")).song, undefined, keepTrackComments);
    h.run(convertTempo(rat(2), rat(1, 2), rat(3, 4)));
    expect(h.song.tracks[0]!.comments).toEqual([{ kind: "break", at: rat(1, 2), lines: 1 }]);
    const text = shown(h.song, 0);
    expect(text).toMatch(/r\nt120r2/);
    expect(sameSound(parseMml(text).notes, h.song.tracks[0]!.notes)).toBe(true);
    h.undo();
    h.redo();
    expect(h.song.tracks[0]!.comments).toEqual([{ kind: "break", at: rat(1, 2), lines: 1 }]);
  });
});

describe("Codex 7차", () => {
  it("곡 위치를 옮긴 편집은 바뀌지 않은 트랙에 담아 둔 주석도 옮긴다 (마지막 음 뒤 주석)", () => {
    const h = new History(read3mle(file("c4r4/* END */")).song, undefined, keepTrackComments);
    h.run(bump(h.song, h.song.tracks[0]!.id, 0));
    expect(h.song.tracks[0]!.comments).toEqual([{ kind: "comment", at: rat(1, 2), text: " END " }]);
    h.run(insertTime(rat(1, 4), rat(1)));
    expect(h.song.tracks[0]!.comments).toEqual([{ kind: "comment", at: rat(3, 2), text: " END " }]);
    h.undo();
    expect(h.song.tracks[0]!.comments).toEqual([{ kind: "comment", at: rat(1, 2), text: " END " }]);
  });
});
