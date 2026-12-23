import { describe, expect, it } from "vitest";
import { History, rat, type Song } from "@mmlce/core";
import { readMmlAt } from "@mmlce/fileio";
import { planSectionCopy, parseSectionBars, sectionCopyCommand } from "../src/lib/sectionCopy";

const song = (text: string): Song => readMmlAt(text).song;
const pitches = (s: Song, k = 0) => s.tracks[k]!.notes.map((n) => n.pitch);

describe("구간 복제", () => {
  it("마디 구간 글 읽기", () => {
    expect(parseSectionBars("12-16")).toEqual([12, 16]);
    expect(parseSectionBars(" 3 ")).toEqual([3, 3]);
    expect(parseSectionBars("16~12")).toEqual([12, 16]);
    expect(parseSectionBars("0")).toBeUndefined();
    expect(parseSectionBars("a")).toBeUndefined();
  });

  it("2마디를 바로 뒤에 한 번 더: 모든 트랙째 끼워 넣고 뒤를 민다", () => {
    const s = song("MML@t120l1cdef,l1efga;");
    const r = planSectionCopy(s, { fromBar: 1, toBar: 2, place: "after", times: 1, markers: false });
    if (!r.ok) throw new Error(r.problem);
    expect(pitches(r.song)).toEqual([...pitches(s).slice(0, 2), ...pitches(s).slice(0, 2), ...pitches(s).slice(2)]);
    expect(pitches(r.song, 1)).toEqual([...pitches(s, 1).slice(0, 2), ...pitches(s, 1).slice(0, 2), ...pitches(s, 1).slice(2)]);
    expect(r.song.tracks[0]!.notes[4]!.start).toEqual(rat(4));
    expect(r.stats.total).toEqual(rat(2));
  });

  it("여러 번, 고른 마디 앞에", () => {
    const s = song("MML@t120l1cdef;");
    const r = planSectionCopy(s, { fromBar: 2, toBar: 2, place: 1, times: 3, markers: false });
    if (!r.ok) throw new Error(r.problem);
    const [c, d, e, f] = pitches(s);
    expect(pitches(r.song)).toEqual([d, d, d, c, d, e, f]);
  });

  it("구간 안 템포를 가져가고 구간 끝에서 원래 템포로 되돌린다", () => {
    const s = song("MML@t120l1c t90 d t120 ef;");
    const r = planSectionCopy(s, { fromBar: 2, toBar: 2, place: "after", times: 1, markers: false });
    if (!r.ok) throw new Error(r.problem);
    const at = (w: number) => r.song.tempo.filter((e) => e.at.n / e.at.d <= w).at(-1)?.bpm;
    expect(at(2.5)).toBe(90);
    expect(at(3.5)).toBe(120);
  });

  it("작업 메모는 복제하지 않고, 구조 마커는 고를 때만", () => {
    const base = song("MML@t120l1cdef;");
    const s: Song = { ...base, markers: [{ id: "m1", at: rat(1), label: "A" }, { id: "m2", at: rat(1), label: "할 일", kind: "memo" }] };
    const no = planSectionCopy(s, { fromBar: 2, toBar: 2, place: "after", times: 1, markers: false });
    const yes = planSectionCopy(s, { fromBar: 2, toBar: 2, place: "after", times: 1, markers: true });
    if (!no.ok || !yes.ok) throw new Error();
    expect(no.song.markers.filter((m) => m.label === "A")).toHaveLength(1);
    expect(yes.song.markers.filter((m) => m.label === "A")).toHaveLength(2);
    expect(yes.song.markers.filter((m) => m.kind === "memo")).toHaveLength(1);
  });

  it("횟수·마디가 잘못되면 거절, 명령은 실행 취소 한 번으로 돌아온다", () => {
    const s = song("MML@t120l1cdef;");
    expect(planSectionCopy(s, { fromBar: 1, toBar: 1, place: "after", times: 0, markers: false })).toEqual({ ok: false, problem: "bad-times" });
    expect(planSectionCopy(s, { fromBar: 3, toBar: 2, place: "after", times: 1, markers: false })).toEqual({ ok: false, problem: "bad-bars" });
    const h = new History(s);
    const after = h.run(sectionCopyCommand({ fromBar: 1, toBar: 1, place: "after", times: 2, markers: false }, "copy"));
    expect(after.tracks[0]!.notes).toHaveLength(6);
    expect(h.undo().tracks[0]!.notes).toHaveLength(4);
  });
});
