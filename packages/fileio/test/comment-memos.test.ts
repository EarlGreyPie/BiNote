import { describe, expect, it } from "vitest";
import { History, memoText, type Command, type Song } from "@mmlce/core";
import {
  keepTrackComments,
  linkCommentMemos,
  removeMarker,
  setMemoDone,
  setTrackMemoText,
  setTrackNotes,
  setTrackText,
  settleCommentMemos,
  trackMemos,
  trackSource,
} from "@mmlce/mml";
import { read3mle, readProject, writeProject } from "../src/index.js";

function file(...bodies: string[]): string {
  return ["[Settings]", ...bodies.flatMap((b, k) => [`[Channel${k + 1}]`, b])].join("\r\n");
}

/** 앱과 같은 다듬기 (주석 지키기 → 메모 맞추기) */
function history(song: Song, link = true): History {
  const opened = linkCommentMemos(song, { link }).song;
  return new History(opened, undefined, (b, a, c: Command) => settleCommentMemos(b, keepTrackComments(b, a, c), c, { link }));
}

const text = (song: Song, k = 0) => trackSource(song, song.tracks[k]!).text;
const memos = (song: Song, id = "t1") => trackMemos(song, id).map((m) => ({ text: memoText(m), done: !!m.done }));

function bump(song: Song, trackId: string, index: number) {
  const track = song.tracks.find((t) => t.id === trackId)!;
  return setTrackNotes(trackId, track.notes.map((n, k) => (k === index ? { ...n, pitch: n.pitch + 1 } : n)));
}

describe("작업 메모가 주석 원본 (처음 한 번 옮기기)", () => {
  const TEXT = "/* intro */\nt120cdef /*  [x] 볼륨 */ g /* 여러\n줄 */ /**/ /* cdef */a";

  it("모든 주석이 메모가 되고 글은 한 글자도 바뀌지 않는다 (빈 주석은 메모가 아님)", () => {
    const h = history(read3mle(file(TEXT)).song);
    expect(text(h.song)).toBe(TEXT);
    expect(memos(h.song)).toEqual([
      { text: "intro", done: false },
      { text: "볼륨", done: true },
      { text: "여러\n줄", done: false },
      { text: "cdef", done: false },
    ]);
    expect(h.song.tracks[0]!.commentMemos).toBe(true);
    // 글 속 주석 자리 = 바로 뒤 음 자리
    expect(trackMemos(h.song, "t1")[1]!.at).toEqual({ n: 1, d: 1 });
  });

  it("실험실을 껐으면 옮기지 않는다", () => {
    const h = history(read3mle(file(TEXT)).song, false);
    expect(trackMemos(h.song, "t1")).toEqual([]);
    expect(h.song.tracks[0]!.commentMemos).toBeUndefined();
  });

  it("닫히지 않은 주석이 있는 트랙은 옮기지 않는다", () => {
    const r = linkCommentMemos(read3mle(file("cde /* 열림", "c /* a */")).song, { link: true });
    expect(r.song.tracks[0]!.commentMemos).toBeUndefined();
    expect(r.failed).toEqual(["t1"]);
    expect(memos(r.song, "t2")).toEqual([{ text: "a", done: false }]);
  });

  it("한 번만: 메모를 지우면 주석도 지워지고 되살아나지 않는다", () => {
    const h = history(read3mle(file("c /* a */ d /* b */ e")).song);
    h.run(removeMarker(trackMemos(h.song, "t1")[0]!.id));
    expect(text(h.song)).toBe("c d /* b */ e");
    const again = linkCommentMemos(h.song, { link: true }).song;
    expect(memos(again)).toEqual([{ text: "b", done: false }]);
    h.undo();
    expect(text(h.song)).toBe("c /* a */ d /* b */ e");
    expect(memos(h.song).map((m) => m.text)).toEqual(["a", "b"]);
  });
});

describe("메모에서 고치기 → 글 속 주석", () => {
  it("끝냄을 켜고 끄면 주석 머리 [x]가 붙고 떨어진다", () => {
    const h = history(read3mle(file("c /* 볼륨 */ d")).song);
    const id = trackMemos(h.song, "t1")[0]!.id;
    h.run(setMemoDone(id, true));
    expect(text(h.song)).toBe("c /* [x] 볼륨 */ d");
    h.run(setMemoDone(id, false));
    expect(text(h.song)).toBe("c /* 볼륨 */ d");
  });

  it("메모 글을 고치면 그 주석만 제자리에서 바뀐다", () => {
    const h = history(read3mle(file("c /* a */ d /* b */")).song);
    h.run(setTrackMemoText(trackMemos(h.song, "t1")[1]!.id, "새 글", false));
    expect(text(h.song)).toBe("c /* a */ d /* 새 글 */");
  });

  it("원문이 버려진 뒤에도 메모를 고치면 화면 글 주석이 바뀐다", () => {
    const h = history(read3mle(file("c /* a */ d")).song);
    h.run(bump(h.song, "t1", 0));
    expect(h.song.tracks[0]!.mml).toBeUndefined();
    h.run(setTrackMemoText(trackMemos(h.song, "t1")[0]!.id, "b", true));
    expect(text(h.song)).toContain("/* [x] b */");
  });

  it("주석 안 */는 일찍 닫히지 않게 * /로 적는다", () => {
    const h = history(read3mle(file("c /* a */ d")).song);
    h.run(setTrackMemoText(trackMemos(h.song, "t1")[0]!.id, "x */ y", false));
    expect(text(h.song)).toBe("c /* x * / y */ d");
  });
});

describe("MML 칸에서 주석 쓰기 → 메모", () => {
  it("/**/에 글을 쓰면 메모 하나가 생기고, 이어 쓰면 같은 메모가 따라간다", () => {
    const h = history(read3mle(file("cde")).song);
    h.run(setTrackText("t1", "c/**/de"));
    expect(memos(h.song)).toEqual([]);
    h.run(setTrackText("t1", "c/*a*/de"));
    const id = trackMemos(h.song, "t1")[0]!.id;
    h.run(setTrackText("t1", "c/*ab*/de"));
    expect(trackMemos(h.song, "t1").map((m) => [m.id, memoText(m)])).toEqual([[id, "ab"]]);
    // 실행 취소는 글 입력과 같은 칸
    h.undo();
    expect(memos(h.song)).toEqual([{ text: "a", done: false }]);
  });

  it("*/를 지워 열린 채면 메모는 마지막 닫힌 글로 남고, 다시 닫으면 이어진다", () => {
    const h = history(read3mle(file("c/*a*/de")).song);
    const id = trackMemos(h.song, "t1")[0]!.id;
    h.run(setTrackText("t1", "c/*a de"));
    expect(memos(h.song)).toEqual([{ text: "a", done: false }]);
    h.run(setTrackText("t1", "c/*ax*/de"));
    expect(trackMemos(h.song, "t1").map((m) => [m.id, memoText(m)])).toEqual([[id, "ax"]]);
  });

  it("붙여넣은 주석 여러 개는 각각 메모, 지운 주석은 메모 지우기, 그대로인 주석의 끝냄은 유지", () => {
    const h = history(read3mle(file("c /* [x] a */ d")).song);
    h.run(setTrackText("t1", "/* p */ c /* [x] a */ d /* q */"));
    expect(memos(h.song)).toEqual([
      { text: "p", done: false },
      { text: "a", done: true },
      { text: "q", done: false },
    ]);
    h.run(setTrackText("t1", "c /* [x] a */ d"));
    expect(memos(h.song)).toEqual([{ text: "a", done: true }]);
  });

  it("트랙이 지워지면 메모는 곡 메모로 남는다", () => {
    const song = read3mle(file("c /* a */", "d")).song;
    const h = history(song);
    const drop: Command = { label: "x", apply: (s) => ({ ...s, tracks: s.tracks.filter((t) => t.id !== "t1") }), invert: () => drop };
    h.run(drop);
    const left = h.song.markers.filter((m) => m.kind === "memo");
    expect(left.map((m) => [m.trackId, m.label])).toEqual([[undefined, "a"]]);
  });
});

describe("메모를 모르는 옛 판에서 고친 주석", () => {
  it("다시 열면 메모를 따라 글 속 주석을 다시 적는다", () => {
    const linked = history(read3mle(file("c /* a */ d")).song).song;
    // 옛 판: 원문 글만 고치고 메모는 그대로 저장
    const old = { ...linked, tracks: linked.tracks.map((t) => ({ ...t, mml: { text: "c /* 옛 판 */ d" } })) };
    const reopened = readProject(writeProject(old)).song;
    expect(trackMemos(reopened, "t1")[0]!.trackId).toBe("t1");
    const fixed = linkCommentMemos(reopened, { link: true }).song;
    expect(text(fixed)).toBe("c /* a */ d");
  });
});

describe("편집을 따라가기", () => {
  it("롤 편집으로 원문이 버려져도 메모와 화면 글 주석이 그대로, 실행 취소로 함께 돌아온다", () => {
    const h = history(read3mle(file("c /* a */ d e")).song);
    const before = h.song;
    h.run(bump(h.song, "t1", 2));
    expect(memos(h.song)).toEqual([{ text: "a", done: false }]);
    expect(text(h.song)).toContain("/* a */");
    h.undo();
    expect(h.song.markers).toBe(before.markers);
    expect(text(h.song)).toBe("c /* a */ d e");
  });

  it("마디 넣기는 메모 자리와 주석 자리를 같이 옮긴다", async () => {
    const { insertTime } = await import("@mmlce/mml");
    const { rat } = await import("@mmlce/core");
    const h = history(read3mle(file("c1 /* a */ d1")).song);
    h.run(insertTime(rat(1), rat(1)));
    const m = trackMemos(h.song, "t1")[0]!;
    expect(m.at).toEqual(rat(2));
    expect(text(h.song)).toBe("l1v8cr/* a */d");
  });

  it(".mme에 트랙 메모와 옮김 표시가 저장된다", () => {
    const h = history(read3mle(file("c /* [x] a */")).song);
    const back = readProject(writeProject(h.song)).song;
    expect(back.tracks[0]!.commentMemos).toBe(true);
    expect(memos(back)).toEqual([{ text: "a", done: true }]);
    expect(linkCommentMemos(back, { link: true }).song).toEqual(back);
  });
});

describe("짝짓기", () => {
  it("같은 글을 먼저 잡고 사이에 남은 것은 차례로 짝짓는다", async () => {
    const { pairInOrder } = await import("@mmlce/mml");
    expect(pairInOrder(["a", "b", "c"], ["a", "x", "c", "d"])).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [undefined, 3],
    ]);
    expect(pairInOrder(["a", "b"], ["b"])).toEqual([
      [0, undefined],
      [1, 0],
    ]);
  });
});

describe("Codex 1차", () => {
  it("메모 글을 다른 주석과 같게 고쳐도 그 주석 자리에서 바뀌고 메모 자리가 옮겨 가지 않는다", () => {
    const h = history(read3mle(file("c /* a */ d /* b */ e")).song);
    const first = trackMemos(h.song, "t1")[0]!;
    h.run(setTrackMemoText(first.id, "b", false));
    expect(text(h.song)).toBe("c /* b */ d /* b */ e");
    expect(trackMemos(h.song, "t1")[0]!.at).toEqual(first.at);
  });

  it("원문이 없을 때도 같은 글로 고친 메모가 제자리를 지킨다", () => {
    const h = history(read3mle(file("c /* a */ d /* b */ e")).song);
    h.run(bump(h.song, "t1", 2));
    const first = trackMemos(h.song, "t1")[0]!;
    h.run(setTrackMemoText(first.id, "b", false));
    expect(h.song.tracks[0]!.comments?.filter((c) => c.kind === "comment").map((c) => [c.text, c.at])).toEqual([
      [" b ", first.at],
      [" b ", trackMemos(h.song, "t1")[1]!.at],
    ]);
    expect(trackMemos(h.song, "t1")[0]!.at).toEqual(first.at);
  });

  it("PC 틱 셈 원문(count 384)의 주석 자리는 그 셈으로 읽은 음 자리다", async () => {
    const { parseTrackText } = await import("@mmlce/mml");
    const base = read3mle(file("c")).song;
    const mml = { text: "c7 /* a */ d7", count: 384 };
    const song = { ...base, tracks: base.tracks.map((t) => ({ ...t, mml, notes: parseTrackText(t.id, mml).notes })) };
    const linked = linkCommentMemos(song, { link: true }).song;
    const d = parseTrackText("t1", mml).notes[1]!;
    expect(trackMemos(linked, "t1")[0]!.at).toEqual(d.start);
  });
});

describe("Codex 2차", () => {
  it("마디 넣기로 메모 자리만 바뀌어도 글 속 주석 자리로 다시 맞춘다", async () => {
    const { insertTime } = await import("@mmlce/mml");
    const { rat } = await import("@mmlce/core");
    const h = history(read3mle(file("c1/*end*/")).song);
    h.run(insertTime(rat(1), rat(1)));
    const m = trackMemos(h.song, "t1")[0]!;
    // 주석 자리(원문 그대로면 원문에서, 없으면 담아 둔 것)와 메모 자리가 같다
    const { memoComments } = await import("@mmlce/mml");
    expect(m.at).toEqual(memoComments(h.song.tracks[0]!)[0]!.at);
  });

  it("다른 곡 이어 붙이기: 원본 트랙 메모는 그 트랙이 들어간 이 곡 트랙에 붙고 그 글에 주석으로 적힌다", async () => {
    const { pasteSongAt, barsSpan } = await import("@mmlce/mml");
    const home = history(read3mle(file("c1 d1")).song);
    const away = linkCommentMemos(read3mle(file("c1 /* source memo */ d1")).song, { link: true }).song;
    const [from, to] = barsSpan(away.timeSig, 1, 2);
    const [at] = barsSpan(home.song.timeSig, 3, 3);
    const map = new Map([["t1", { kind: "newTrack" as const, playerId: home.song.tracks[0]!.playerId }]]);
    home.run(pasteSongAt(away, { at, from, to, mode: "overwrite", map, tempo: true, markers: true }));
    const added = home.song.tracks.find((t) => t.id !== "t1")!;
    const memos = home.song.markers.filter((m) => m.kind === "memo");
    expect(memos.map((m) => [m.trackId, memoText(m)])).toEqual([[added.id, "source memo"]]);
    expect(text(home.song, 0)).not.toContain("source memo");
    expect(trackSource(home.song, added).text).toContain("/* source memo */");
  });

  it("같은 자리에 같은 주석이 둘 있어도 붙이면 둘 다 들어온다 (트랙 메모는 하나로 줄이지 않는다)", async () => {
    const { pasteSongAt, barsSpan } = await import("@mmlce/mml");
    const home = history(read3mle(file("c1 d1")).song);
    const away = linkCommentMemos(read3mle(file("/* a *//* a */c1 d1")).song, { link: true }).song;
    expect(trackMemos(away, "t1")).toHaveLength(2);
    const [from, to] = barsSpan(away.timeSig, 1, 2);
    const [at] = barsSpan(home.song.timeSig, 3, 3);
    const map = new Map([["t1", { kind: "newTrack" as const, playerId: home.song.tracks[0]!.playerId }]]);
    home.run(pasteSongAt(away, { at, from, to, mode: "overwrite", map, tempo: true, markers: true }));
    const added = home.song.tracks.find((t) => t.id !== "t1")!;
    expect(trackMemos(home.song, added.id).map((m) => memoText(m))).toEqual(["a", "a"]);
    expect(trackSource(home.song, added).text.match(/\/\* a \*\//g)).toHaveLength(2);
  });

  it("원본 트랙을 가져오지 않으면 그 트랙 메모는 곡 메모로 들어온다", async () => {
    const { pasteSongAt, barsSpan } = await import("@mmlce/mml");
    const home = history(read3mle(file("c1 d1")).song);
    const away = linkCommentMemos(read3mle(file("c1 /* [x] memo */ d1", "e1 f1")).song, { link: true }).song;
    const [from, to] = barsSpan(away.timeSig, 1, 2);
    const [at] = barsSpan(home.song.timeSig, 3, 3);
    const map = new Map<string, { kind: "skip" } | { kind: "track"; trackId: string }>([
      ["t1", { kind: "skip" }],
      ["t2", { kind: "track", trackId: "t1" }],
    ]);
    home.run(pasteSongAt(away, { at, from, to, mode: "overwrite", map, tempo: true, markers: true }));
    const memos = home.song.markers.filter((m) => m.kind === "memo");
    expect(memos.map((m) => [m.trackId, m.label, !!m.done])).toEqual([[undefined, "memo", true]]);
  });
});

describe("Codex 3차", () => {
  it("쓰는 중인(닫히지 않은) 주석이 있는 트랙의 주석 메모는 고칠 수 없다고 알린다", async () => {
    const { commentMemoLocked } = await import("@mmlce/mml");
    const h = history(read3mle(file("c/*a*/d", "e")).song);
    const id = trackMemos(h.song, "t1")[0]!.id;
    expect(commentMemoLocked(h.song, id)).toBe(false);
    h.run(setTrackText(h.song.tracks[0]!.id, "c/*a*/d/*new"));
    expect(commentMemoLocked(h.song, id)).toBe(true);
    h.run(setTrackText(h.song.tracks[0]!.id, "c/*a*/d/*new*/"));
    expect(commentMemoLocked(h.song, id)).toBe(false);
    expect(memos(h.song).map((m) => m.text)).toEqual(["a", "new"]);
  });
});

describe("Codex 4차", () => {
  it("약속 있는 편집(음 끊기)이 끝 주석을 당겨 메모 자리가 따라가도 거절하지 않는다", async () => {
    const { setTracksNotes, promiseGuard } = await import("@mmlce/mml");
    const { rat, withPromise } = await import("@mmlce/core");
    const opened = linkCommentMemos(read3mle(file("c1/*end*/")).song, { link: true }).song;
    const h = new History(opened, promiseGuard, (b, a, c: Command) => settleCommentMemos(b, keepTrackComments(b, a, c), c, { link: true }));
    const t = h.song.tracks[0]!;
    const notes = t.notes.map((n) => ({ ...n, dur: rat(1, 2) }));
    h.run(withPromise(setTracksNotes([{ trackId: t.id, notes }], "끊기", "hold"), {}));
    expect(h.refused).toBe(false);
    expect(memos(h.song).map((m) => m.text)).toEqual(["end"]);
  });
});

describe("Codex 5차", () => {
  it("닫히지 않은 주석이 있는 동안 고친 다른 주석은 그 주석을 닫거나 지워도 옛 메모로 덮이지 않는다", () => {
    for (const end of ["c/*b*/d/**/", "c/*b*/d"]) {
      const h = history(read3mle(file("c/*a*/d")).song);
      const id = h.song.tracks[0]!.id;
      h.run(setTrackText(id, "c/*b*/d/*"));
      h.run(setTrackText(id, end));
      expect(text(h.song)).toBe(end);
      expect(memos(h.song).map((m) => m.text)).toEqual(["b"]);
    }
  });
});

describe("앞당겨 시작하는 트랙 (0보다 앞의 트랙 메모)", () => {
  it("0보다 앞에 있는 주석 메모도 .mme 저장·다시 열기에서 남고, 글 속 주석도 지워지지 않는다", () => {
    const TEXT = "/* intro */c4d4";
    const opened = read3mle(file(TEXT)).song;
    // 마비꼬 startDelta처럼 트랙이 한 박 앞당겨 시작한다
    const song: Song = { ...opened, tracks: opened.tracks.map((t, k) => (k === 0 && t.mml ? { ...t, mml: { ...t.mml, offset: { n: -1, d: 4 } } } : t)) };
    const linked = linkCommentMemos(song, { link: true }).song;
    const before = trackMemos(linked, "t1");
    expect(before.map((m) => m.label)).toEqual([" intro "]);
    expect(before[0]!.at.n).toBeLessThan(0);
    const back = linkCommentMemos(readProject(writeProject(linked)).song, { link: true }).song;
    expect(trackMemos(back, "t1").map((m) => [m.label, m.at])).toEqual(before.map((m) => [m.label, m.at]));
    expect(text(back)).toBe(TEXT);
  });

  it("트랙이 없어져 곡 메모가 되면 0 자리로 옮긴다 (곡 메모는 0보다 앞에 둘 수 없다)", () => {
    const linked = linkCommentMemos(read3mle(file("/* intro */c4d4", "e4")).song, { link: true }).song;
    const neg = { ...linked, markers: linked.markers.map((m) => (m.trackId === "t1" ? { ...m, at: { n: -1, d: 4 } } : m)) };
    const back = readProject(writeProject(neg)).song;
    expect(trackMemos(back, "t1").map((m) => m.at)).toEqual([{ n: -1, d: 4 }]);
    const h = history(back);
    const drop: Command = { label: "x", apply: (x) => ({ ...x, tracks: x.tracks.filter((t) => t.id !== "t1") }), invert: () => drop };
    h.run(drop);
    const orphan = h.song.markers.filter((m) => m.kind === "memo" && m.trackId === undefined);
    expect(orphan.map((m) => [memoText(m), m.at])).toEqual([["intro", { n: 0, d: 1 }]]);
  });
});

describe("짝 id (재설계: 순서가 아니라 고정 짝)", () => {
  const pairs = (song: Song, id = "t1") => trackMemos(song, id).map((m) => memoText(m));

  it("다른 곡 넣기로 주석 순서와 메모 자리 순서가 어긋나도 메모는 제 주석을 따른다 (Codex #411 4차)", async () => {
    const { pasteSongAt, barsSpan, memoComments } = await import("@mmlce/mml");
    const home = history(read3mle(file("c1d1/* old */")).song);
    const away = linkCommentMemos(read3mle(file("/* new */e1/* next */f1")).song, { link: true }).song;
    const [from, to] = barsSpan(away.timeSig, 1, 2);
    const [at] = barsSpan(home.song.timeSig, 3, 3);
    const map = new Map([["t1", { kind: "track" as const, trackId: "t1" }]]);
    // 끼워 넣기: 메모 자리순은 new, next, old인데 글 속 주석 순서는 old, new, next
    home.run(pasteSongAt(away, { at, from, to, mode: "insert", map, tempo: true, markers: true }));
    const track = home.song.tracks[0]!;
    const comments = memoComments(track);
    // 메모마다 같은 글의 주석 자리에 있다
    for (const m of trackMemos(home.song, "t1")) {
      const c = comments.find((x) => x.text.trim() === memoText(m))!;
      expect(m.at).toEqual(c.at);
      expect(c.memo).toBe(m.id);
    }
    // old 메모를 고치면 old 주석만 바뀐다
    const old = trackMemos(home.song, "t1").find((m) => memoText(m) === "old")!;
    home.run(setTrackMemoText(old.id, "OLD", false));
    const after = memoComments(home.song.tracks[0]!).map((c) => c.text.trim());
    expect(after.sort()).toEqual(["OLD", "new", "next"].sort());
    expect(pairs(home.song).sort()).toEqual(["OLD", "new", "next"].sort());
  });

  it("음을 옮겨 주석 순서가 바뀌어도 고친 메모는 제 주석만 바꾼다", async () => {
    const { rat } = await import("@mmlce/core");
    const { memoComments } = await import("@mmlce/mml");
    const h = history(read3mle(file("/* a */c4/* b */d4")).song);
    const [ma, mb] = trackMemos(h.song, "t1");
    const t = h.song.tracks[0]!;
    // c를 d 뒤로, d를 앞으로 (주석은 음을 따라간다)
    h.run(setTrackNotes("t1", t.notes.map((n, k) => ({ ...n, start: k === 0 ? rat(1, 4) : rat(0) }))));
    h.run(setTrackMemoText(ma!.id, "A", false));
    const byText = new Map(memoComments(h.song.tracks[0]!).map((c) => [c.text.trim(), c.at]));
    expect([...byText.keys()].sort()).toEqual(["A", "b"]);
    const now = trackMemos(h.song, "t1");
    expect(now.find((m) => m.id === ma!.id)!.at).toEqual(byText.get("A"));
    expect(now.find((m) => m.id === mb!.id)!.at).toEqual(byText.get("b"));
  });

  it("같은 글 주석이 둘이어도 고친 메모의 주석만 바뀐다", () => {
    const h = history(read3mle(file("/* x */c1/* x */d1")).song);
    const second = trackMemos(h.song, "t1")[1]!;
    h.run(setTrackMemoText(second.id, "y", false));
    expect(text(h.song)).toBe("/* x */c1/* y */d1");
  });

  it(".mme로 저장하고 다시 열어도 짝이 남는다 (원문 있는 트랙·원문 없는 트랙)", async () => {
    const { memoComments } = await import("@mmlce/mml");
    const h = history(read3mle(file("/* a */c1/* b */d1", "/* p */e1/* q */f1")).song);
    h.run(bump(h.song, "t2", 0));
    expect(h.song.tracks[1]!.mml).toBeUndefined();
    expect(memoComments(h.song.tracks[1]!).every((c) => c.memo)).toBe(true);
    const back = linkCommentMemos(readProject(writeProject(h.song)).song, { link: true }).song;
    expect(back.tracks[0]!.memoIds?.ids).toEqual(trackMemos(h.song, "t1").map((m) => m.id));
    expect(memoComments(back.tracks[1]!).map((c) => c.memo)).toEqual(trackMemos(h.song, "t2").map((m) => m.id));
    expect(text(back, 0)).toBe(text(h.song, 0));
    expect(text(back, 1)).toBe(text(h.song, 1));
  });
});

describe("짝 id 없는 옛 자료", () => {
  it("짝 id 없이 담아 둔 주석·원문도 열 때 글로 다시 짝지어 주석을 잃지 않는다", async () => {
    const { memoComments } = await import("@mmlce/mml");
    const h = history(read3mle(file("/* a */c1/* b */d1", "/* p */e1/* q */f1")).song);
    h.run(bump(h.song, "t2", 0));
    // 짝 id를 모두 뗀 옛 모양
    const old: Song = {
      ...h.song,
      tracks: h.song.tracks.map((t) => {
        const { memoIds: _i, ...rest } = t;
        return { ...rest, ...(t.comments ? { comments: t.comments.map((c) => (c.kind === "comment" ? { kind: c.kind, at: c.at, text: c.text } : c)) } : {}) };
      }),
    };
    const back = linkCommentMemos(old, { link: true }).song;
    expect(text(back, 0)).toBe(text(h.song, 0));
    expect(text(back, 1)).toBe(text(h.song, 1));
    expect(memoComments(back.tracks[1]!).map((c) => c.memo)).toEqual(trackMemos(h.song, "t2").map((m) => m.id));
  });
});

describe("재설계 뒤 Codex 1차", () => {
  it("메모에서 다시 적는 주석의 $&·$$ 글자는 그대로 들어간다", () => {
    const h = history(read3mle(file("c1d1")).song);
    // 원문 글에 새 트랙 메모 주석을 적는 길 (열 때 짝 없는 메모를 글에 적는다)
    const memo = { id: "m9", at: { n: 1, d: 1 }, label: " $& $$ $' ", kind: "memo" as const, trackId: "t1" };
    const song: Song = { ...h.song, markers: [...h.song.markers, memo] };
    const back = linkCommentMemos(song, { link: true }).song;
    expect(text(back)).toBe("c1/* $& $$ $' */d1");
  });
});
