import { describe, expect, it } from "vitest";
import { getProfile, rat, STANDARD_TUNING, staffBars, type Note, type Song } from "@mmlce/core";
import { planPrint, rehearsalText, shownRows, type PrintInput } from "../src/lib/printPages";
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
const tabs = (plan: ReturnType<typeof planPrint>) => plan.parts.flatMap((p) => p.shown[0]!.rows.flatMap((r) => (r.tab ? [r.tab] : [])));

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
    expect(only.parts[0]!.shown[0]!.rows.map((r) => !!r.tabOnly)).toEqual([true]);
    const both = planPrint(input(song, { kind: "both" }));
    const { rows } = both.parts[0]!.shown[0]!;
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

  const brk = (id: string, bar: number, print: "line" | "page") => ({ id, at: rat(bar), label: "줄 바꿈", kind: "memo" as const, print });
  it("줄바꿈과 쪽 바꿈을 넣은 마디가 줄과 쪽의 첫 마디가 되고, 나머지 마디도 빠지지 않는다", () => {
    const plain = planPrint(input(song, { kind: "staff" }));
    const at = plain.parts[0]!.wrapped.systems[0]!.last;
    const broken = planPrint(input({ ...song, markers: [brk("a", at, "line"), brk("b", at + 5, "page"), brk("c", 0, "page"), brk("d", 999, "page")] }, { kind: "staff" }));
    const { wrapped, pages } = broken.parts[0]!;
    expect(wrapped.systems[1]!.first).toBe(at);
    const k = wrapped.systems.findIndex((s) => s.first === at + 5);
    expect(pages.map(([a]) => a)).toContain(k);
    expect(wrapped.systems.map((s, i) => i === 0 || s.first === wrapped.systems[i - 1]!.last + 1).every(Boolean)).toBe(true);
    expect(wrapped.systems.at(-1)!.last).toBe(59);
    // 끝 마디 앞 줄바꿈
    expect(planPrint(input({ ...song, markers: [brk("a", 59, "line")] }, { kind: "staff" })).parts[0]!.wrapped.systems.at(-1)).toMatchObject({ first: 59, last: 59 });
  });

  it("연습 기호가 있는 줄만 높아지고, 끄면 그대로다", () => {
    const named = { ...song, markers: [{ id: "m", at: rat(20), label: "후렴" }] };
    const on = planPrint(input(named, { kind: "staff", rehearsals: true })).parts[0]!;
    const off = planPrint(input(named, { kind: "staff" })).parts[0]!;
    const k = on.wrapped.systems.findIndex((s) => s.first <= 20 && s.last >= 20);
    on.heights.forEach((h, i) => (i === k ? expect(h).toBeGreaterThan(off.heights[i]!) : expect(h).toBe(off.heights[i]!)));
    expect(rehearsalText("가나다라마바사아자차카타파")).toBe("가나다라마바사아자차카타…");
    expect(rehearsalText("후렴")).toBe("후렴");
  });

  it("쉬는 단 숨기기: 첫 줄은 모두, 그 뒤는 음이 있는 단만. 모두 쉬는 줄은 맨 위 단을 남긴다", () => {
    const late = { ...long("p2", 10), notes: long("p2", 10).notes.map((n) => ({ ...n, start: rat(n.start.n + 40 * n.start.d, n.start.d) })) };
    const quiet = songOf([track("p1", "p1", long("p1", 60).notes.filter((n) => n.start.n / n.start.d < 20 || n.start.n / n.start.d >= 50)), late]);
    const plan = planPrint(input(quiet, { kind: "staff", hideRests: true }));
    expect(plan.canHide).toBe(true);
    const part = plan.parts[0]!;
    part.wrapped.systems.forEach((sys, k) => {
      const ids = part.shown[k]!.rows.map((r) => r.trackId);
      const p1 = sys.first < 20 || sys.last >= 50;
      const p2 = sys.last >= 40 && sys.first < 50;
      expect(ids).toEqual(k === 0 ? ["p1", "p2"] : p1 || !p2 ? (p2 ? ["p1", "p2"] : ["p1"]) : ["p2"]);
    });
    expect(plan.pageCount).toBeLessThanOrEqual(planPrint(input(quiet, { kind: "staff" })).pageCount);
    expect(planPrint(input(quiet, { kind: "staff" })).parts[0]!.shown.every((x) => x.rows.length === 2)).toBe(true);
    // 오선과 타브를 같이 인쇄하면 붙은 타브의 음도 본다: 숨긴 줄에는 음이 없다
    const both = planPrint(input(quiet, { kind: "both", hideRests: true })).parts[0]!;
    both.wrapped.systems.forEach((sys, k) => {
      const kept = new Set(both.shown[k]!.rows.map((r) => r.trackId));
      for (const t of quiet.tracks) if (t.notes.some((n) => n.start.n / n.start.d >= sys.first && n.start.n / n.start.d < sys.last + 1)) expect(kept.has(t.id)).toBe(true);
    });
  });

  it("큰보표는 두 단이 함께 숨고, 단이 한 묶음뿐이면 숨길 것이 없다", () => {
    const row = (braceDown: boolean, busy: readonly number[]) => ({ braceDown, voices: [{ measures: [0, 1, 2, 3].map((i) => ({ items: busy.includes(i) ? [{ noteId: "n" }] : [{}] })) }] }) as never;
    const rows = [row(true, [0]), row(false, [2]), row(false, [1])];
    const systems = [0, 1, 2, 3].map((i) => ({ first: i, last: i }));
    expect(shownRows(rows, systems, true)).toEqual([[0, 1, 2], [2], [0, 1], [0, 1]]);
    expect(shownRows(rows, systems, false)).toEqual(systems.map(() => [0, 1, 2]));
    expect(planPrint(input(songOf([long("p1", 4)]), { kind: "staff" })).canHide).toBe(false);
  });

  it("보기 정리로 바꾼 음을 세고, 정리하지 않으면 0이다", () => {
    const gaps = songOf([track("p1", "p1", Array.from({ length: 8 }, (_, k) => note([k, 4], [3, 16], 64)))]);
    expect(planPrint(input(gaps, { kind: "staff" })).tidied).toEqual({ gaps: 0, overlaps: 0 });
    expect(planPrint(input(gaps, { kind: "staff", style: { tidy: { gap: rat(1, 16) } } })).tidied.gaps).toBeGreaterThan(0);
  });
});
