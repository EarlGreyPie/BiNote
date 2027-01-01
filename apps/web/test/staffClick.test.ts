import { describe, expect, it } from "vitest";
import { emptySong, History, MOBILE_PROFILE, rat, type Note, type Song, type Track } from "@mmlce/core";
import { staffBars, staffOttava } from "@mmlce/core";
import { readProject, writeProject } from "@mmlce/fileio";
import { parseTrackText, setNoteMarks } from "@mmlce/mml";
import { linePitch, ottavaForInput, ownsRow, rowOttava, staffLine } from "../src/lib/staffClick";
import { planOttava, planRename } from "../src/lib/staffMarks";
import { staffGeom } from "../src/lib/staffLayout";
import { inputNote } from "../src/lib/staffInput";
import { drawnNoteIds } from "../src/lib/staffSelect";
import { staffMates, staffRows } from "../src/lib/staffRows";

const note = (id: string, at: number, pitch: number, more: Partial<Note> = {}): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch, vol: 10, tie: "none", ...more });
const songOf = (parts: readonly { instrument: string; notes: Note[]; player?: string }[], fifths = 0): Song => {
  const players = [...new Map(parts.map((p, i) => [p.player ?? `p${i}`, p.instrument]))];
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    keys: [{ at: rat(0), fifths }],
    players: players.map(([id, canonical]) => ({ id, name: id, instrument: { canonical } })),
    tracks: parts.map((p, i) => ({ id: `t${i}`, playerId: p.player ?? `p${i}`, name: `t${i}`, color: "", role: "free", mute: false, solo: false, notes: p.notes, spelling: {} }) as Track),
  };
};
const rowsOf = (song: Song) => staffRows(song, song.tracks.map((t) => t.id), staffBars(song), new Map(), { min: 0, max: 15 }, {});

describe("오선 눌러 넣기: 누른 자리의 높이", () => {
  it("조표를 따르고, 올려 적은 악기는 그만큼 되돌리며, 건반 밖은 없다", () => {
    const c5 = 5 * 7;
    expect(linePitch(c5, 0, 0)).toBe(72);
    expect(linePitch(c5 + 3, 1, 0)).toBe(78); // 사장조의 파는 파♯
    expect(linePitch(c5 + 3, undefined, 0)).toBe(77); // 조표를 따르지 않는 트랙(드럼)
    expect(linePitch(c5 + 6, -1, 0)).toBe(82); // 바장조의 시는 시♭
    expect(linePitch(c5, 0, 12)).toBe(60);
    expect(linePitch(-20, 0, 0)).toBeUndefined();
  });

  it("보이는 머리 자리의 y를 다시 읽으면 같은 줄이다 (모든 줄, 덧줄 셋까지). 타악기 단과 먼 곳은 없다", () => {
    const song = songOf([{ instrument: "flute", notes: [note("a", 0, 72)] }]);
    const rows = rowsOf(song);
    const geom = staffGeom(rows, false, false);
    const seen = new Set<number>();
    for (let y = 0; y < geom.height; y++) {
      const line = staffLine(rows, geom, y);
      if (!line) continue;
      expect(staffLine(rows, geom, line.y)).toMatchObject({ row: line.row, step: line.step });
      expect(line.ledgers.length).toBeLessThanOrEqual(3);
      seen.add(line.step);
    }
    expect(seen.size).toBeGreaterThan(9);
    expect(staffLine(rows, geom, geom.staveY[0]! + 5000)).toBeUndefined();
    const drums = rowsOf(songOf([{ instrument: "bass-drum", notes: [note("a", 0, 60)] }]));
    if (drums[0]!.clef === "percussion") expect(staffLine(drums, staffGeom(drums, false, false), 60)).toBeUndefined();
  });

  it("다른 트랙의 단은 이 트랙의 자리가 아니고, 음이 없는 피아노 트랙은 두 단 모두다", () => {
    const song = songOf([{ instrument: "piano", notes: [note("a", 0, 72), note("b", 1, 40)] }, { instrument: "flute", notes: [note("c", 0, 72)] }]);
    const rows = rowsOf(song);
    expect(rows.map((_, r) => ownsRow(song, rows, r, "t0"))).toEqual([true, true, false]);
    expect(rows.map((_, r) => ownsRow(song, rows, r, "t1"))).toEqual([false, false, true]);
  });
});

describe("선택한 음의 이름과 옥타브 표시", () => {
  const song = songOf([{ instrument: "flute", notes: [note("a", 0, 73), note("b", 1, 74)] }, { instrument: "bass-drum", notes: [note("z", 0, 61)] }]);
  const plain = (n: Note) => ({ ...n, pitchName: undefined, ottava: undefined });

  it("이름만 바뀌고 음은 그대로다. 타악기만 고르면 할 음이 없다", () => {
    const [made] = planRename(song, new Set(["a", "z"]), 1, false)!;
    expect(made!.trackId).toBe("t0");
    expect(made!.notes[0]!.pitchName).toBe("db");
    expect(made!.notes.map(plain)).toEqual(song.tracks[0]!.notes.map(plain));
    expect(planRename(song, new Set(["z"]), 1, false)).toBeUndefined();
    expect(planRename(song, new Set(), 1, false)).toBeUndefined();
    expect(planRename(song, new Set(["a"]), 0, false)).toEqual([]);
  });

  it("오선보에서는 큰보표의 같은 단에서 함께 울리는 다른 트랙 음에도 붙고, 다른 보기에서는 고른 음에만", () => {
    const piano = songOf([{ instrument: "piano", player: "p", notes: [note("a", 0, 84), note("b", 1, 86)] }, { instrument: "piano", player: "p", notes: [note("c", 0, 79), note("d", 1, 81)] }, { instrument: "piano", player: "p", notes: [note("e", 0, 40)] }]);
    const ids = (plan: ReturnType<typeof planOttava>) => plan!.flatMap((c) => c.notes.filter((n) => n.ottava === 1 || n.ottava !== undefined).map((n) => n.id));
    expect(ids(planOttava(piano, new Set(["a"]), "8va"))).toEqual(["a"]);
    expect(ids(planOttava(piano, new Set(["a"]), "8va", { trackIds: ["t0", "t1", "t2"] }))).toEqual(["a", "c"]);
    expect(planOttava(piano, new Set(["a"]), undefined)).toEqual([]);
  });

  it("꺾쇠가 덮는 자리에 넣는 음은 음 하나짜리나 마지막 음의 가운데에서도 꺾쇠를 따른다. 단마다 따로 본다", () => {
    const whole = { dur: rat(1, 1) };
    const piano = songOf([{ instrument: "piano", player: "p", notes: [note("a", 0, 84, { ...whole, ottava: 1 }), note("b", 0, 40, whole), note("c", 4, 86)] }]);
    const rows = staffRows(piano, ["t0"], staffBars(piano), new Map(), { min: 0, max: 15 }, {}, [], undefined, undefined, undefined, { noteMarks: true });
    expect(rows.map((r) => rowOttava(r, rat(1, 2)))).toEqual(["8va", undefined]);
    expect(ottavaForInput(piano, rows, "t0", 79, rat(1, 2))).toBe(1);
    expect(ottavaForInput(piano, rows, "t0", 79, rat(0))).toBe(1);
    expect(ottavaForInput(piano, rows, "t0", 45, rat(1, 2))).toBeUndefined();
    expect(ottavaForInput(piano, rows, "t0", 79, rat(1))).toBeUndefined();
    const notes = piano.tracks[0]!.notes;
    expect(inputNote([notes[0]!], rat(1, 2), rat(1, 4), 79, "x", true, 1).note.ottava).toBe(1);
    // 위 단의 8va 음 사이라도 아래 단에 넣는 음에는 붙지 않는다 (Codex #674)
    const gap = songOf([{ instrument: "piano", player: "p", notes: [note("a", 0, 84, { ottava: 1 }), note("c", 2, 84, { ottava: 1 })] }]);
    const gapRows = staffRows(gap, ["t0"], staffBars(gap), new Map(), { min: 0, max: 15 }, {}, [], undefined, undefined, undefined, { noteMarks: true });
    const put = (pitch: number) => inputNote(gap.tracks[0]!.notes, rat(1, 4), rat(1, 4), pitch, "x", true, ottavaForInput(gap, gapRows, "t0", pitch, rat(1, 4))).note.ottava;
    expect([put(48), put(84)]).toEqual([undefined, 1]);
  });

  it("올려 적는 큰보표(소리 나는 높이로 적는 오르골)는 적는 높이로 단을 나눈다", () => {
    const whole = { dur: rat(1, 1) };
    const box = songOf([{ instrument: "music-box", player: "p", notes: [note("a", 0, 55, whole)] }, { instrument: "music-box", player: "p", notes: [note("b", 0, 60, whole)] }]);
    const shown = { trackIds: ["t0", "t1"], soundingOctave: MOBILE_PROFILE.soundingOctave, style: { noteMarks: true, sounding: true } };
    const marked = (plan: ReturnType<typeof planOttava>) => plan!.flatMap((c) => c.notes.map((n) => n.id));
    // 둘 다 위 단에 그려진다. MML 높이로 적으면 다른 단이다
    expect(marked(planOttava(box, new Set(["a"]), "8va", shown))).toEqual(["a", "b"]);
    expect(marked(planOttava(box, new Set(["a"]), "8va", { ...shown, style: { noteMarks: true } }))).toEqual(["a"]);
    const one = songOf([{ instrument: "music-box", notes: [note("a", 0, 55, { ...whole, ottava: 1 })] }]);
    const rows = staffRows(one, ["t0"], staffBars(one), new Map(), { min: 0, max: 15 }, MOBILE_PROFILE.soundingOctave, [], undefined, undefined, undefined, shown.style);
    expect(rows.map((r) => rowOttava(r, rat(1, 2)))).toEqual(["8va", undefined]);
    expect(ottavaForInput(one, rows, "t0", 55, rat(1, 2), 12)).toBe(1);
    expect(ottavaForInput(one, rows, "t0", 47, rat(1, 2), 12)).toBeUndefined();
  });

  it("같은 단에 그려지는 음을 staffRows와 똑같이 센다 (큰보표, 모은 현악기, 올려 적기, 보기 정리)", () => {
    let seed = 7;
    const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let grands = 0;
    for (let k = 0; k < 300; k++) {
      const instrument = ["piano", "music-box", "violin"][k % 3]!;
      const song = songOf(Array.from({ length: 1 + r(3) }, (_, t) => ({ instrument, player: "p", notes: Array.from({ length: 6 }, (_, i) => note(`${t}.${i}`, i, 40 + 12 * r(2) + r(24), { dur: rat(1 + r(3), 4) })).map((n, i, all) => ({ ...n, dur: all[i + 1] ? rat(1, r(2) ? 4 : 8) : n.dur })) })));
      const bars = staffBars(song);
      const shown = { trackIds: song.tracks.map((t) => t.id), soundingOctave: MOBILE_PROFILE.soundingOctave, style: { noteMarks: true, clefs: true, ...(r(2) ? { sounding: true } : {}), ...(r(2) ? { oneStaff: true } : {}), ...(r(2) ? { tidy: { gap: rat(1, 8), overlap: true } } : {}) } };
      const rows = staffRows(song, shown.trackIds, bars, new Map(), { min: 0, max: 15 }, shown.soundingOctave, [], undefined, undefined, undefined, shown.style);
      const drawn = rows.map((row) => drawnNoteIds(row.voices));
      for (const t of song.tracks) {
        const sides = new Map(staffMates(song, t, shown, bars).flatMap((m) => m.track.notes.map((n) => [n.id, m.side(n)] as const)));
        const rowOf = (id: string) => drawn.findIndex((d) => d.has(id));
        const pairs = new Map<number, number>();
        for (const [id, side] of sides) {
          const row = rowOf(id);
          if (row < 0) continue;
          if (!pairs.has(side)) pairs.set(side, row);
          expect(pairs.get(side), `${k} ${instrument} ${id}`).toBe(row);
        }
        expect(new Set(pairs.values()).size).toBe(pairs.size);
        if (pairs.size > 1) grands++;
      }
    }
    expect(grands).toBeGreaterThan(50);
  });

  it("표기 명령은 쓴 MML 원문과 주석을 지키고, 저장하고 다시 열어도 표시와 원문이 함께 있다. 실행 취소하면 돌아온다", () => {
    const text = "/* 처음 */ l4 v8 o5 c+ d+ e+ f+";
    const made = parseTrackText("t0", { text });
    const base = songOf([{ instrument: "flute", notes: [...made.notes] }]);
    const written: Song = { ...base, tracks: base.tracks.map((t) => ({ ...t, mml: { text } })) };
    const h = new History(written);
    const first = made.notes[0]!.id;
    const next = h.run(setNoteMarks(planOttava(written, new Set([first]), "8va")!));
    expect(next.tracks[0]!.mml?.text).toBe(text);
    expect(next.tracks[0]!.notes.map((n) => n.ottava)).toEqual([1, undefined, undefined, undefined]);
    const again = readProject(writeProject(next)).song;
    expect(again.tracks[0]!.mml?.text).toBe(text);
    expect(again.tracks[0]!.notes.map((n) => n.ottava)).toEqual([1, undefined, undefined, undefined]);
    expect(h.undo()!.tracks[0]).toEqual(written.tracks[0]);
  });

  it("겹쳐 이어진 음에는 끝까지 함께 붙어 꺾쇠가 그려진다. 쉼 뒤의 음과 다른 단에는 붙지 않는다", () => {
    const len = (at: number, d: number) => ({ start: rat(at, 8), dur: rat(d, 8) });
    const piano = songOf([
      { instrument: "piano", player: "p", notes: [note("a", 0, 84, len(0, 2)), note("c", 0, 86, len(2, 2)), note("f", 0, 88, len(6, 2))] },
      { instrument: "piano", player: "p", notes: [note("b", 0, 79, len(1, 2)), note("d", 0, 81, len(3, 1)), note("d2", 0, 81, { ...len(4, 1) })] },
      { instrument: "piano", player: "p", notes: [note("e", 0, 40, len(0, 8))] },
    ]);
    const shown = { trackIds: ["t0", "t1", "t2"] };
    const marked = (picked: string[], song = piano, off = false) => {
      const plan = planOttava(song, new Set(picked), off ? undefined : "8va", shown)!;
      return { ...song, tracks: song.tracks.map((t) => ({ ...t, notes: plan.find((c) => c.trackId === t.id)?.notes ?? t.notes })) };
    };
    const ids = (song: Song) => song.tracks.flatMap((t) => t.notes.filter((n) => n.ottava !== undefined).map((n) => n.id));
    expect(ids(marked(["a"]))).toEqual(["a", "c", "b", "d"]);
    // 뒤에서 골라도 같다
    const from = marked(["d"]);
    expect(ids(from)).toEqual(["a", "c", "b", "d"]);
    const upper = from.tracks.slice(0, 2).flatMap((t) => t.notes);
    expect(staffOttava(upper)).toMatchObject({ missed: 0, spans: [{ mark: "8va", from: rat(0), to: rat(1, 2) }] });
    // &로 이은 음은 이은 뒤쪽까지
    const tied: Song = { ...piano, tracks: piano.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => (n.id === "d" ? { ...n, tie: "next" as const } : n)) })) };
    expect(ids(marked(["a"], tied))).toEqual(["a", "c", "b", "d", "d2"]);
    // 뗄 때도 함께 떼어 남는 표시가 없다
    expect(ids(marked(["c"], from, true))).toEqual([]);
  });
});
