import { describe, expect, it } from "vitest";
import { rat, type Note, type Rat, type Song } from "@mmlce/core";
import { spanText, type SpanSource } from "@mmlce/mml";
import { liveSource, marksAfter, marksOfRow, namedSections, onlyTracks, sourceFrom, spanRows, workSpans } from "../src/lib/similarSpans";
import { spanSong } from "./spanSongs";

// 비슷한 구간 찾기 (실험실 similarSpans): 패널의 화면 없는 부분

const song = spanSong();
const bar = (n: number): Rat => rat(n - 1);
const src = (a = 1, b = 4, ids = ["t1"]): SpanSource => ({ from: bar(a), to: bar(b + 1), trackIds: ids });
const at = (s: Song, id: string, start: Rat): Note => s.tracks.find((t) => t.id === id)!.notes.find((n) => n.start.n * start.d === start.n * n.start.d)!;
const near = { far: false, manual: [], volumes: false } as const;
const text = (s: SpanSource | undefined) => s && `${spanText(song, s.from, s.to)} ${s.trackIds.join("+")}`;

describe("원본 정하기", () => {
  const base = { picked: [], loop: undefined, cursor: undefined, activeTrackId: "t1" };
  it("선택한 음이 있으면 그 음들의 마디와 트랙", () => {
    expect(text(sourceFrom(song, { ...base, picked: [at(song, "t1", rat(1, 4)), at(song, "t2", rat(2))], loop: [bar(9), bar(11)] }))).toBe("1-3 t1+t2");
    // 음이 다음 마디로 울려도 시작한 마디까지만
    expect(text(sourceFrom(song, { ...base, picked: [at(song, "t2", rat(1))] }))).toBe("2 t2");
  });
  it("선택한 음이 없으면 반복 구간이 걸친 마디와 지금 트랙, 그것도 없으면 커서 마디", () => {
    expect(text(sourceFrom(song, { ...base, loop: [bar(9), bar(11)] }))).toBe("9-10 t1");
    expect(text(sourceFrom(song, { ...base, loop: [rat(33, 4), rat(41, 4)] }))).toBe("9-11 t1");
    expect(text(sourceFrom(song, { ...base, cursor: rat(9, 2), activeTrackId: "t2" }))).toBe("5 t2");
    expect(text(sourceFrom(song, base))).toBe("1 t1");
  });
  it("트랙이 없어지면 남은 트랙만, 다 없어지면 원본이 없다", () => {
    const less = onlyTracks(song, ["t2"]);
    expect(liveSource(less, src(1, 4, ["t1", "t2"]))?.trackIds).toEqual(["t2"]);
    expect(liveSource(less, src())).toBeUndefined();
  });
});

describe("목록", () => {
  it("마디 순서로, 구분과 구간 이름을 붙인다", () => {
    const list = spanRows(song, src(), near);
    expect(list.rows.map((r) => `${spanText(song, r.at, r.end)} ${r.kind} ${r.section} ${r.diff.unchanged}`)).toEqual(["5-8 similar 2절 false", "9-12 same 2절 true", "17-20 same 간주 true"]);
    expect(list.rows[0]!.diff).toMatchObject({ pitch: 1, onlyHere: 1, onlySource: 0 });
    expect(list.rows[1]!.diff.volume).toBeGreaterThan(0);
    // 볼륨도 옮기면 볼륨만 다른 곳도 옮길 수 있다
    expect(spanRows(song, src(), { ...near, volumes: true }).rows.map((r) => r.diff.unchanged)).toEqual([false, false, true]);
  });
  it("직접 더한 곳은 비슷하지 않아도 들어가고, 원본이나 찾은 곳과 겹치면 들어가지 않는다", () => {
    const list = spanRows(song, src(), { ...near, manual: [bar(13), bar(2)] });
    expect(list.rows.map((r) => [spanText(song, r.at, r.end), r.kind])).toEqual([["5-8", "similar"], ["9-12", "same"], ["13-16", "manual"], ["17-20", "same"]]);
  });
  it("음이 적거나 범위가 틀리면 까닭을 준다", () => {
    expect(spanRows(song, src(14, 14), near).problem).toBe("few-notes");
    expect(spanRows(song, { ...src(), to: bar(1) }, near).problem).toBe("bad-range");
  });
  it("이름 있는 구간만 원본으로 고른다", () => {
    expect(namedSections(song).map((s) => `${s.label} ${spanText(song, s.from, s.to)}`)).toEqual(["1절 1-4", "2절 5-12", "간주 13-20"]);
  });
});

describe("세 보기의 표시와 옮긴 곡", () => {
  const rows = spanRows(song, src(), near).rows;
  it("들어올 음은 원본 음을 가리키고, 볼륨은 옮길 때만 표시한다", () => {
    const marks = marksOfRow(song, src(), rows[0]!, false);
    expect(marks.incoming).toHaveLength(1);
    expect(marks.incoming[0]!.sourceId).toBe(at(song, "t1", rat(7, 4)).id);
    expect(marks.removed.size).toBe(2);
    expect(marks.volumes.size).toBe(0);
    const loud = spanRows(song, src(), { ...near, volumes: true }).rows[1]!;
    expect(marksOfRow(song, src(), loud, true).volumes.size).toBe(loud.diff.volume);
  });
  it("체크한 곳만 옮기고, 보고 있는 곳은 옮긴 모습에만 더한다. 글자 수는 바뀐 곡에서 잰다", () => {
    const all = rows.filter((r) => !r.diff.unchanged).map((r) => r.at);
    const none = workSpans({ song, source: src(), places: [], focus: bar(5), rows: all, volumes: false });
    expect(none.plan.song).toBe(song);
    expect(none.chars).toEqual([]);
    expect(none.shown).not.toBe(song);
    const done = workSpans({ song, source: src(), places: [bar(5)], focus: bar(5), rows: all, volumes: false });
    expect(done.shown).toBe(done.plan.song);
    expect(done.refused).toEqual([]);
    expect(done.chars.map((c) => c.id)).toEqual(["t1"]);
    expect(done.chars[0]!.limit).toBe(2400);
    expect(spanRows(done.plan.song, src(), near).rows[0]!.diff.unchanged).toBe(true);
    // 옮긴 모습: 들어온 음과 길이가 달라진 음만, 범위 밖은 표시하지 않는다
    const after = marksAfter(song, done.shown, src(), rows[0]!);
    const changed = done.shown.tracks[0]!.notes.filter((n) => after.changed.has(n.id));
    expect(changed.length).toBe(rows[0]!.diff.pitch + rows[0]!.diff.onlySource + rows[0]!.diff.length);
    expect(changed.every((n) => n.start.n / n.start.d >= 4 && n.start.n / n.start.d < 8)).toBe(true);
  });
});
