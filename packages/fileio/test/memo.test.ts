import { describe, expect, it } from "vitest";
import { printBreaks, rat, type Song } from "@mmlce/core";
import { readMmlAt, readMmi, readProject, writeMmi, writeProject } from "../src/index.js";

/** 구조 마커 하나와 작업 메모 둘(한 자리·끝낸 범위 메모)을 둔 곡 */
function sample(): Song {
  const { song } = readMmlAt("MML@t120cdefgab>c,;");
  return {
    ...song,
    markers: [
      { id: "m1", at: rat(0), label: "A" },
      { id: "m2", at: rat(1, 4), label: "여기부터 다시 확인", kind: "memo" },
      { id: "m3", at: rat(1, 2), end: rat(3, 2), label: "17마디 볼륨 +1(일괄)", kind: "memo", done: true },
    ],
  };
}

describe("작업 메모 저장", () => {
  it("프로젝트 파일(.mme)에 저장했다 다시 열면 그대로 (글·끝냄·범위 끝)", () => {
    const song = sample();
    const back = readProject(writeProject(song)).song;
    expect(back.markers).toEqual(song.markers);
  });

  it("나눌 자리 표시(cut)를 저장했다 다시 연다. 메모에 붙은 것과 true가 아닌 값은 버리고, 마비꼬 파일에는 이름만 적는다", () => {
    const song: Song = { ...sample(), markers: [{ id: "m1", at: rat(1), label: "나눌 자리", cut: true }] };
    const text = writeProject(song);
    expect(readProject(text).song.markers).toEqual(song.markers);
    const raw = JSON.parse(text);
    raw.song.markers[0].cut = "yes";
    expect(readProject(JSON.stringify(raw)).song.markers[0]!.cut).toBeUndefined();
    raw.song.markers[0] = { ...raw.song.markers[0], cut: true, kind: "memo" };
    expect(readProject(JSON.stringify(raw)).song.markers[0]!.cut).toBeUndefined();
    expect(readMmi(writeMmi(song).text).song.markers).toEqual([{ id: "m1", at: rat(1), label: "나눌 자리" }]);
  });

  it("넘어가는 방법(pause)은 나눌 자리에만 읽고, 모르는 이전 버전에서는 나눌 자리만 남는다", () => {
    const song: Song = { ...sample(), markers: [{ id: "m1", at: rat(1), label: "나눌 자리", cut: true, pause: true }] };
    const text = writeProject(song);
    expect(readProject(text).song.markers).toEqual(song.markers);
    const raw = JSON.parse(text);
    // cut은 그대로 true라 pause를 모르는 버전도 같은 자리에서 나눈다
    expect(raw.song.markers[0]).toMatchObject({ cut: true, pause: true });
    raw.song.markers[0].cut = undefined;
    expect(readProject(JSON.stringify(raw)).song.markers[0]!.pause).toBeUndefined();
  });

  it("예전 파일의 마커(kind 없음)는 구조 마커로 읽고, 메모가 아닌 마커의 done·end는 버린다", () => {
    const text = writeProject(sample()).replace('"kind": "memo"', '"kind": "section"');
    const back = readProject(text).song;
    expect(back.markers[1]).toEqual({ id: "m2", at: rat(1, 4), label: "여기부터 다시 확인" });
    const raw = JSON.parse(writeProject(sample()));
    raw.song.markers[2].kind = undefined;
    const plain = readProject(JSON.stringify(raw)).song.markers[2]!;
    expect(plain).toEqual({ id: "m3", at: rat(1, 2), label: "17마디 볼륨 +1(일괄)" });
  });

  it("끝이 시작보다 앞이거나 잘못된 값이면 끝을 버린다", () => {
    const raw = JSON.parse(writeProject(sample()));
    raw.song.markers[2].end = { n: 1, d: 4 };
    expect(readProject(JSON.stringify(raw)).song.markers[2]!.end).toBeUndefined();
    raw.song.markers[2].end = "x";
    expect(readProject(JSON.stringify(raw)).song.markers[2]!.end).toBeUndefined();
  });

  it("옛 앱처럼 kind·done·end를 모르는 칸으로 들고 다시 써도 메모가 남는다 (extras 왕복)", () => {
    // 옛 앱은 모르는 칸을 extras로 지켜 맨 뒤에 다시 쓴다. 같은 모양의 글을 새 앱이 읽으면 메모로 돌아온다
    const raw = JSON.parse(writeProject(sample()));
    const m = raw.song.markers[2];
    raw.song.markers[2] = { id: m.id, at: m.at, label: m.label, kind: m.kind, done: m.done, end: m.end };
    expect(readProject(JSON.stringify(raw)).song.markers).toEqual(sample().markers);
  });
});

describe("작업 메모는 내보내기에 나가지 않는다", () => {
  it("마비꼬(.mmi)에는 구조 마커만", () => {
    const { text } = writeMmi(sample());
    expect(text).toContain("[marker]");
    expect(text).toContain("=A");
    expect(text).not.toContain("다시 확인");
    expect(text).not.toContain("볼륨 +1");
    expect(readMmi(text).song.markers.map((m) => m.label)).toEqual(["A"]);
  });

  it("메모만 있으면 마비꼬 [marker] 칸을 쓰지 않는다", () => {
    const s = sample();
    const { text } = writeMmi({ ...s, markers: s.markers.filter((m) => m.kind === "memo") });
    expect(text).not.toContain("[marker]");
  });

  it("오선보에 적는 방법(음 이름, 8va)과 인쇄 줄바꿈도 저장했다 다시 연다. 모르는 값은 버리고, 마비꼬 파일의 음은 없을 때와 같다", () => {
    const base = sample();
    const song: Song = {
      ...base,
      tracks: base.tracks.map((t) => ({ ...t, notes: t.notes.map((n, i) => ({ ...n, ...(i === 0 ? { pitchName: "b#" } : {}), ...(i === 1 ? { ottava: 1 as const } : {}) })) })),
      markers: [...base.markers, { id: "m4", at: rat(1), label: "쪽 바꿈", kind: "memo", print: "page" }],
    };
    const text = writeProject(song);
    const back = readProject(text).song;
    expect(back.markers).toEqual(song.markers);
    expect(back.tracks[0]!.notes.slice(0, 3).map((n) => [n.pitchName, n.ottava])).toEqual([["b#", undefined], [undefined, 1], [undefined, undefined]]);
    const raw = JSON.parse(text);
    raw.song.markers[3].print = "column";
    expect(printBreaks(readProject(JSON.stringify(raw)).song.markers)).toEqual([]);
    expect(writeMmi(song).text).toBe(writeMmi(base).text);
  });
});
