import { describe, expect, it } from "vitest";
import { getProfile, rat, STANDARD_TUNING, staffBars, type Note, type Song } from "@mmlce/core";
import { planPrint, type PrintInput } from "../src/lib/printPages";
import type { StaffTab } from "../src/lib/staffTab";
import { tabEventsOf } from "../src/lib/tabMarks";

let next = 0;
const note = (start: [number, number], dur: [number, number], pitch: number, more: Partial<Note> = {}): Note => ({ id: `n${next++}`, start: rat(...start), dur: rat(...dur), pitch, vol: 8, tie: "none", ...more });
const track = (id: string, playerId: string, notes: Note[], more = {}) => ({ id, name: id, playerId, notes, mute: false, solo: false, ...more });
const songOf = (tracks: ReturnType<typeof track>[]): Song =>
  ({ meta: { title: "시험", author: "", profileId: "mobile" }, tempo: [], timeSig: [], markers: [], sources: [], players: [...new Set(tracks.map((t) => t.playerId))].map((id) => ({ id, name: id, instrument: { canonical: "lute" } })), tracks }) as unknown as Song;
const input = (song: Song, more: Partial<PrintInput> = {}): PrintInput => ({
  song,
  profile: getProfile("mobile"),
  scores: [{ trackIds: song.tracks.map((t) => t.id), lines: [] }],
  title: "시험",
  author: "",
  kind: "tab",
  size: "normal",
  tuningOf: () => ({ tuning: "standard", capo: 0 }),
  ...more,
});
const marks = (tab: StaffTab) => tab.measures.flatMap((m) => m.voices.flat().flatMap((x) => x.marks));
const tabs = (plan: ReturnType<typeof planPrint>) => plan.parts.flatMap((p) => p.rows.flatMap((r) => (r.tab ? [r.tab] : [])));

describe("악보 인쇄: 타브 단", () => {
  const melody = [note([0, 1], [1, 4], 64), note([1, 4], [1, 8], 67), note([3, 8], [5, 8], 69), note([1, 1], [1, 2], 72)];
  const bass = [note([0, 1], [1, 2], 40), note([1, 2], [1, 1], 45)];
  const song = songOf([track("a", "p1", melody), track("b", "p1", bass)]);

  it("프렛 숫자가 타브 보기의 줄 배정과 같고, 음마다 한 번만 적는다 (마디를 넘는 음도)", () => {
    const want = new Map(tabEventsOf(song.tracks, STANDARD_TUNING).flatMap((e) => e.notes.map((n) => [n.note.id, `${n.at!.string}:${n.at!.fret}`])));
    for (const kind of ["tab", "both"] as const) {
      const [tab] = tabs(planPrint(input(song, { kind })));
      const got = marks(tab!);
      expect(got).toHaveLength(want.size);
      for (const m of got) expect(`${m.string}:${m.text}`).toBe(want.get(m.noteId));
    }
  });

  it("타브만이면 한 줄의 리듬에 기둥을 그리고, 오선 아래 타브는 오선의 성부를 그대로 따른다", () => {
    const only = planPrint(input(song));
    expect(tabs(only)[0]!.measures.every((m) => m.stems && m.voices.length === 1)).toBe(true);
    expect(only.parts[0]!.rows.map((r) => !!r.tabOnly)).toEqual([true]);
    const both = planPrint(input(song, { kind: "both" }));
    const { rows } = both.parts[0]!;
    expect(rows.map((r) => !!r.tab)).toEqual([false, true]);
    expect(rows[1]!.tab!.measures.every((m) => !m.stems)).toBe(true);
    const starts = rows.flatMap((r) => r.voices.map((v) => v.measures[0]!.items.map((x) => x.start)));
    expect(rows[1]!.tab!.measures[0]!.voices.map((v) => v.map((x) => x.item.start))).toEqual(starts);
  });

  it("엇갈린 잇단음처럼 한 줄로 적을 수 없는 마디도 숫자를 잃지 않는다", () => {
    const three = [0, 1, 2].map((k) => note([k, 6], [1, 6], 64 + k));
    const four = [0, 1, 2, 3].map((k) => note([k, 8], [1, 8], 45 + k));
    const five = [0, 1, 2, 3, 4].map((k) => note([k, 10], [1, 10], 52 + k));
    const mixed = songOf([track("a", "p1", three), track("b", "p1", four), track("c", "p1", five)]);
    const plan = planPrint(input(mixed));
    expect(marks(tabs(plan)[0]!)).toHaveLength(12 - plan.hidden - plan.missing);
  });

  it("고스트 노트는 괄호로 적는다", () => {
    const ghost = note([0, 1], [1, 4], 64, { lab: { kind: "ghost" } as NonNullable<Note["lab"]> });
    const [tab] = tabs(planPrint(input(songOf([track("a", "p1", [ghost])]))));
    expect(marks(tab!).map((m) => m.text)).toEqual(["(0)"]);
  });

  it("칠 수 없는 음은 숫자 없이 세어 알린다", () => {
    const low = note([0, 1], [1, 4], 20);
    const plan = planPrint(input(songOf([track("a", "p1", [low, note([1, 4], [1, 4], 64)])])));
    expect(plan.missing).toBe(1);
    expect(marks(tabs(plan)[0]!)).toHaveLength(1);
    // 오선보만 인쇄하면 타브 알림도 없다
    expect(planPrint(input(songOf([track("a", "p1", [low])]), { kind: "staff" })).missing).toBe(0);
  });

  it("카포를 걸면 프렛이 그만큼 줄어든다", () => {
    const one = songOf([track("a", "p1", [note([0, 1], [1, 4], 67)])]);
    const fret = (capo: number) => Number(marks(tabs(planPrint(input(one, { tuningOf: () => ({ tuning: "standard", capo }) })))[0]!)[0]!.text);
    expect(fret(0) - fret(3)).toBe(3);
  });
});

describe("악보 인쇄: 쪽", () => {
  const long = (player: string, bars: number) => track(player, player, Array.from({ length: bars * 8 }, (_, k) => note([k, 8], [1, 8], 60 + (k % 12))));
  const song = songOf([long("p1", 60), long("p2", 60)]);

  it("같은 곡과 같은 설정이면 같은 쪽이고, 크게 하면 쪽이 늘어난다", () => {
    const pages = (size: PrintInput["size"]) => planPrint(input(song, { kind: "staff", size })).parts.map((p) => p.pages);
    expect(pages("normal")).toEqual(pages("normal"));
    expect(pages("small").flat().length).toBeLessThan(pages("large").flat().length);
  });

  it("악보마다 따로 인쇄하면 악보마다 새 쪽에서 시작하고 모든 마디가 들어간다", () => {
    const plan = planPrint(input(song, { kind: "staff", scores: [{ trackIds: ["p1"], lines: [] }, { trackIds: ["p2"], lines: [] }] }));
    expect(plan.parts).toHaveLength(2);
    expect(plan.pageCount).toBe(plan.parts[0]!.pages.length + plan.parts[1]!.pages.length);
    for (const p of plan.parts) {
      expect(p.pages[0]![0]).toBe(0);
      expect(p.wrapped.systems[p.pages.at(-1)![1]]!.last).toBe(staffBars(song).length - 1);
    }
  });

  it("음이 없거나 한 줄이 종이보다 높으면 쪽이 없다", () => {
    const none = planPrint(input(song, { scores: [] }));
    expect([none.empty, none.pageCount]).toEqual([true, 0]);
    const many = songOf(Array.from({ length: 24 }, (_, k) => long(`q${k}`, 1)));
    const tall = planPrint(input(many, { kind: "both", size: "large" }));
    expect([tall.tooTall, tall.pageCount]).toEqual([true, 0]);
  });
});
