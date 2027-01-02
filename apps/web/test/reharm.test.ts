import { describe, expect, it } from "vitest";
import { ACCOMP_PATTERNS, add, chordName, History, pruneMade, rat, restoreMade, songChordNames, sub, toFloat, type AccompPattern, type Note, type Song } from "@mmlce/core";
import { applyMadeRestore, parseTrackText, printMml, setTracksNotes } from "@mmlce/mml";
import { parseAccompMade, readPins, writePins } from "../src/lib/accompOptions";
import { reharmWork } from "../src/lib/reharmEdit";
import { BROKEN, context, MELODY, open, REF, songOf, unitsOf, withAccomp } from "./reharmSongs";

// 화음 바꾸기의 두 길 (실험실 reharm, 설계_화음_바꾸기.md 6절, 7절)

const base = songOf(MELODY);
const D7: { root: number; kind: "7" } = { root: 1, kind: "7" };
const text = (n: Note) => `${n.start.n}/${n.start.d} ${n.dur.n}/${n.dur.d} ${n.pitch} v${n.vol} ${n.tie}`;
const sound = (s: Song) => s.tracks.map((t) => t.notes.map(text));
const names = (s: Song) => unitsOf(s).map((u) => u.now.map((c) => chordName(c.chord, c.flat)).join("|"));
const barOf = (n: Note) => Math.floor(toFloat(n.start)) + 1;
/** 이 마디의 후보 가운데 이름이 같은 것을 적용한 곡 */
function change(song: Song, bar: number, name: string): Song {
  const { work, list } = open(song, bar);
  const c = list.find((x) => x.parts.map((p) => chordName(p.chord, p.flat)).join("|") === name);
  if (!c) throw new Error(`${bar}마디에 ${name} 없음: ${list.map((x) => chordName(x.parts[0]!.chord, x.parts[0]!.flat)).join()}`);
  return work.apply(c.parts, c.way)!.command.apply(song);
}
const back = (song: Song, bar: number): Song => open(song, bar).work.restore!()!.command.apply(song);

describe("길 1: 화음 반주 넣기로 만든 반주", () => {
  it("혼자, 베이스와 화음: G7을 D♭7으로 바꾸면 F와 B는 남고 베이스만 D♭", () => {
    const song = withAccomp(base, REF, { rhythm: "bassChord" });
    const next = change(song, 4, "D♭7");
    // F와 B 가운데 어느 것을 베이스 트랙에 넣는지는 화음 반주 넣기의 규칙을 따르므로 마디 전체로 견준다
    const at = (s: Song, bar: number) => s.tracks.slice(1).flatMap((t) => t.notes.filter((n) => barOf(n) === bar).map((n) => `${toFloat(n.start)} ${n.pitch}`)).sort();
    expect(at(song, 4)).toEqual(["3 43", "3.25 59", "3.25 65", "3.5 43", "3.75 59", "3.75 65"]);
    expect(at(next, 4)).toEqual(["3 49", "3.25 59", "3.25 65", "3.5 49", "3.75 59", "3.75 65"]);
    const rest = (s: Song) => s.tracks.map((t) => t.notes.filter((n) => barOf(n) !== 4));
    expect(rest(next)).toEqual(rest(song));
    expect(names(next)).toEqual(["CM7", "Am7", "Dm7", "D♭7", "CM7", "FM7", "G7", "C6"]);
    expect(next.tracks[0]!.notes).toBe(song.tracks[0]!.notes);
    expect(next.tracks.length).toBe(song.tracks.length);
  });

  it("모든 리듬: 바꾼 칸과 그 앞뒤 밖의 음은 id까지 그대로이고, 원래 화음으로 돌리면 처음 음과 같다", () => {
    for (const rhythm of ACCOMP_PATTERNS) {
      // 4/4에서 쓸 수 있는 리듬만
      let song: Song;
      try {
        song = withAccomp(base, REF, { rhythm: rhythm as AccompPattern, width: "jazz", tension: "auto", avoid: true, push: true });
      } catch {
        continue;
      }
      for (const [bar, name] of [[6, "Fm6"], [4, "D♭7"], [7, "Dm7|G7"]] as const) {
        const { work, list } = open(song, bar);
        expect(work.route, rhythm).toBe("accomp");
        const c = list.find((x) => x.parts.map((p) => chordName(p.chord, p.flat)).join("|") === name || x.parts.map((p) => chordName({ root: p.chord.root, kind: p.chord.kind }, p.flat)).join("|") === name);
        expect(c, `${rhythm} ${bar} ${name}`).toBeDefined();
        const next = work.apply(c!.parts, c!.way)!.command.apply(song);
        const far = (s: Song) => s.tracks.slice(1).flatMap((t) => t.notes.filter((n) => barOf(n) < bar - 1 || barOf(n) > bar + 1).map((n) => `${t.id} ${n.id} ${text(n)}`));
        expect(far(next), `${rhythm} ${bar}`).toEqual(far(song));
        expect(unitsOf(next).find((u) => u.bar === bar)!.changed, `${rhythm} ${bar} ${name}`).toBeDefined();
        const all = next.tracks.flatMap((t) => t.notes.map((n) => n.id));
        expect(new Set(all).size, `${rhythm} ${bar} ${name}`).toBe(all.length);
        const again = back(next, bar);
        expect(sound(again), `${rhythm} ${bar} ${name}`).toEqual(sound(song));
        expect(again.made![0]!.options).toEqual(song.made![0]!.options);
      }
    }
  });

  it("여러 칸을 잇달아 바꿔도 만든 반주로 남고, 순서와 상관없이 하나씩 원래대로 돌아간다", () => {
    const song = withAccomp(base, REF, { rhythm: "bassChord", count: 3 });
    const steps = [change(song, 4, "D♭7")];
    for (const [bar, name] of [[6, "Fm6"], [5, "Em7"], [7, "Dm7|G7"], [2, "A7"]] as const) {
      expect(open(steps.at(-1)!, bar).work.route).toBe("accomp");
      steps.push(change(steps.at(-1)!, bar, name));
    }
    const all = steps.at(-1)!;
    expect(names(all)).toEqual(["CM7", "A7", "Dm7", "D♭7", "Em7", "Fm6", "Dm7|G7", "C6"]);
    let s = all;
    for (const bar of [7, 4, 2, 6, 5]) s = back(s, bar);
    expect(sound(s)).toEqual(sound(song));
    expect(s.made![0]!.options).toEqual(song.made![0]!.options);
    // 반주를 통째로 되돌리면 멜로디만 남는다
    const plan = restoreMade(all, [all.made![0]!.id]);
    expect(plan.ok && sound(applyMadeRestore(all, plan))).toEqual(sound(base));
  });

  it("바꾼 칸을 다시 바꾸면 원래 화음에서 셈하고 원래 화음을 계속 적는다", () => {
    const song = withAccomp(base, REF, { rhythm: "bassChord" });
    const once = change(song, 4, "Dm7|G7");
    const o = open(once, 4);
    expect(o.unit.now.map((c) => chordName(c.chord))).toEqual(["Dm7", "G7"]);
    expect(chordName(o.from)).toBe("G7");
    const twice = change(once, 4, "D♭7");
    expect(sound(twice)).toEqual(sound(change(song, 4, "D♭7")));
    expect(unitsOf(twice)[3]!.changed).toMatchObject({ before: { root: 7, kind: "7" }, way: "tritone" });
  });

  it("화음 간격이 반 마디여도 한 마디를 한 칸으로 바꾼다", () => {
    const song = withAccomp(base, REF, { rhythm: "bassChord", span: "half" });
    const next = change(song, 4, "Dm7|G7");
    expect(names(next)[3]).toBe("Dm7|G7");
    expect(sound(back(next, 4))).toEqual(sound(song));
  });

  it("다른 칸에서 손으로 고친 음은 남고, 손으로 고친 칸은 음을 옮긴다", () => {
    const song = withAccomp(base, REF, { rhythm: "bassChord" });
    const track = song.tracks[2]!;
    const edit = (bar: number) => {
      const hit = track.notes.find((n) => barOf(n) === bar)!;
      return { hit, song: setTracksNotes([{ trackId: track.id, notes: track.notes.map((n) => (n === hit ? { ...n, pitch: n.pitch + 2 } : n)) }]).apply(song) };
    };
    const other = edit(2);
    expect(open(other.song, 4).work.route).toBe("accomp");
    const next = change(other.song, 4, "D♭7");
    expect(next.tracks[2]!.notes.find((n) => n.id === other.hit.id)!.pitch).toBe(other.hit.pitch + 2);
    const own = edit(4);
    const o = open(own.song, 4, REF[3]);
    expect(o.work.route).toBe("move");
    const moved = o.work.apply([{ start: rat(3), end: rat(4), chord: D7, flat: true }], "tritone")!.command.apply(own.song);
    expect(moved.made!.map((r) => r.tool)).toEqual(["accomp", "reharm"]);
    // 길 2로 바꾼 음은 화음 반주를 되돌려도 남고, 먼저 되돌리면 고친 음까지 그대로 돌아온다
    const undo = restoreMade(moved, [moved.made![1]!.id]);
    expect(undo.ok && sound(applyMadeRestore(moved, undo))).toEqual(sound(own.song));
  });

  it("앞 마디의 손으로 고친 음은 건드리지 않고 센다 (워킹 베이스의 마지막 음)", () => {
    const song = withAccomp(base, REF, { rhythm: "walking", width: "jazz" });
    const bass = song.tracks.slice(1).find((t) => t.role === "bass") ?? song.tracks[1]!;
    const last = bass.notes.filter((n) => barOf(n) === 3).at(-1)!;
    const edited = setTracksNotes([{ trackId: bass.id, notes: bass.notes.map((n) => (n === last ? { ...n, pitch: n.pitch - 3 } : n)) }]).apply(song);
    const { work, list } = open(edited, 4);
    const c = list.find((x) => x.way === "tritone")!;
    const r = work.apply(c.parts, c.way)!;
    expect(work.route).toBe("accomp");
    expect(r.edited).toBe(1);
    expect(r.command.apply(edited).tracks.flatMap((t) => t.notes).find((n) => n.id === last.id)!.pitch).toBe(last.pitch - 3);
  });

  it("곡 전체를 옮기거나 조옮김한 뒤에도 그 칸만 바꾸고 되돌린다", () => {
    const song = withAccomp(base, REF, { rhythm: "bassChord" });
    const moved = setTracksNotes(song.tracks.map((t) => ({ trackId: t.id, notes: t.notes.map((n) => ({ ...n, start: add(n.start, rat(2)), pitch: n.pitch + 2 })) }))).apply(song);
    const { work, list } = open(moved, 6);
    expect(work.route).toBe("accomp");
    const c = list.find((x) => x.way === "tritone")!;
    expect(chordName(c.parts[0]!.chord, true)).toBe("E♭7");
    const next = work.apply(c.parts, c.way)!.command.apply(moved);
    const plain = change(song, 4, "D♭7");
    expect(next.tracks.map((t) => t.notes.map((n) => text({ ...n, start: sub(n.start, rat(2)), pitch: n.pitch - 2 })))).toEqual(sound(plain));
    expect(sound(back(next, 6))).toEqual(sound(moved));
  });

  it("베이스가 없는 리듬에서 화음 음 수가 2면 D♭7은 G7과 소리가 같다", () => {
    const song = withAccomp(base, REF, { rhythm: "hold", count: 2 });
    const { work, list } = open(song, 4);
    const c = list.find((x) => x.way === "tritone")!;
    expect(work.apply(c.parts, c.way)).toMatchObject({ same: true, bass: false });
  });

  it("실행 취소 한 번으로 돌아가고 다시 실행된다", () => {
    const song = withAccomp(base, REF, { rhythm: "bassChord" });
    const h = new History(song);
    const { work, list } = open(song, 4);
    const c = list.find((x) => x.way === "tritone")!;
    h.run(work.apply(c.parts, c.way)!.command);
    const after = h.song;
    h.undo();
    expect(h.song).toBe(song);
    h.redo();
    expect(sound(h.song)).toEqual(sound(after));
  });

  it("바꿀 반주 트랙에서 하나를 빼면 (잠근 트랙도 같다) 남은 트랙의 음만 옮기고, 원래대로 돌아간다", () => {
    const song = withAccomp(base, REF, { rhythm: "bassChord", count: 3 });
    const unit = unitsOf(song).find((u) => u.bar === 2)!;
    const from = { chord: unit.now[0]!.chord, flat: unit.now[0]!.flat };
    const kept = song.tracks[1]!;
    const only = song.tracks.slice(2).map((t) => t.id);
    const work = reharmWork(context(song), unit, from, "t1", only);
    expect(work.route).toBe("move");
    const next = work.apply([{ start: unit.start, end: unit.end, chord: { root: 9, kind: "7" }, flat: false }], "secondary")!.command.apply(song);
    expect(next.tracks[1]).toBe(kept);
    expect(sound(next)).not.toEqual(sound(song));
    expect(sound(back(next, 2))).toEqual(sound(song));
  });

  it("나눈 마디의 기록: 마디 시작에는 원래 화음이 남아 이전 버전은 한 칸으로 연다", () => {
    const next = change(withAccomp(base, REF, { rhythm: "bassChord" }), 4, "Dm7|G7");
    const made = parseAccompMade(JSON.parse(JSON.stringify(next.made![0]!.options)));
    expect(new Map(made.pinned).get("3/1")).toMatchObject({ root: 7, kind: "7" });
    expect(made.pinned.some(([at]) => at === "7/2")).toBe(false);
    expect(made.halves).toMatchObject([["3/1", { root: 2, kind: "m7" }, { root: 7, kind: "7" }]]);
    const state = readPins(made, next.timeSig);
    expect(state.pinned.get("7/2")).toMatchObject({ root: 7, kind: "7" });
    expect(writePins(state, next.timeSig)).toEqual({ pinned: expect.arrayContaining([...made.pinned]), halves: made.halves });
  });
});

describe("길 2: 이미 있는 반주", () => {
  const song = songOf(MELODY, ...BROKEN);
  const apply = (s: Song, bar: number, name: string) => {
    const { work, list } = open(s, bar, unitsOf(s).find((u) => u.bar === bar)!.changed ? undefined : REF[bar - 1]);
    const c = list.find((x) => x.parts.map((p) => chordName(p.chord, p.flat)).join("|") === name)!;
    expect(c, name).toBeDefined();
    return work.apply(c.parts, c.way)!;
  };

  it("펼침 반주: 리듬, 길이, 볼륨은 그대로이고 그 칸의 높이만 바뀐다", () => {
    for (const [bar, name] of [[2, "A7"], [4, "D♭7"], [6, "Fm6"], [7, "Dm7|G7"]] as const) {
      const r = apply(song, bar, name);
      const next = r.command.apply(song);
      expect(open(song, bar, REF[bar - 1]).work.route).toBe("move");
      const flat = (s: Song) => s.tracks.map((t) => t.notes.map((n) => [n.id, n.start, n.dur, n.vol, n.tie, barOf(n) === bar ? 0 : n.pitch]));
      expect(flat(next)).toEqual(flat(song));
      expect(r.moved).toBeGreaterThan(0);
      expect(r.stuck).toBe(0);
      expect(names(next)[unitsOf(next).findIndex((u) => u.bar === bar)]).toBe(name);
      // 같은 높이였던 음은 같은 높이로 (나누지 않는 후보)
      if (name.includes("|")) continue;
      const map = new Map<number, number>();
      song.tracks.slice(1).forEach((t, i) => t.notes.forEach((n, k) => barOf(n) === bar && map.set(n.pitch, map.get(n.pitch) ?? next.tracks[i + 1]!.notes[k]!.pitch)));
      song.tracks.slice(1).forEach((t, i) => t.notes.forEach((n, k) => barOf(n) === bar && expect(next.tracks[i + 1]!.notes[k]!.pitch).toBe(map.get(n.pitch))));
    }
  });

  it("멜로디와 같은 높이로 치던 화음 음은 남고, 화음 음이 베이스와 겹치지 않는다", () => {
    const at = (s: Song, bar: number) => s.tracks.slice(1).map((t) => t.notes.filter((n) => barOf(n) === bar).map((n) => n.pitch));
    expect(at(apply(song, 2, "A7").command.apply(song), 2)).toEqual([[57, 64], [67, 73, 76, 73, 67, 73, 76, 73]]);
    expect(at(apply(song, 4, "D♭7").command.apply(song), 4)).toEqual([[61, 65], [71, 73, 77, 73, 71, 73, 77, 73]]);
    expect(at(apply(song, 6, "Fm6").command.apply(song), 6)).toEqual([[53, 60], [68, 72, 77, 72, 68, 72, 77, 72]]);
  });

  it("다시 바꾸면 원래 음에서 셈하고, 원래 화음을 고르면 기록 없이 처음 곡으로", () => {
    const once = apply(song, 4, "D♭7").command.apply(song);
    const twice = apply(once, 4, "Dm7|G7").command.apply(once);
    expect(sound(twice)).toEqual(sound(apply(song, 4, "Dm7|G7").command.apply(song)));
    expect(twice.made).toHaveLength(1);
    const again = back(twice, 4);
    expect(sound(again)).toEqual(sound(song));
    expect(again.made).toBeUndefined();
  });

  it("바꾼 칸을 트랙 하나만 골라 다시 바꾸면 뺀 트랙의 음과 기록은 그대로이고, 고른 트랙은 원래 음에서 셈한다", () => {
    const once = apply(song, 4, "D♭7").command.apply(song);
    const unit = unitsOf(once).find((u) => u.bar === 4)!;
    const from = { chord: unit.changed!.before, flat: unit.changed!.beforeFlat };
    const parts = [{ start: unit.start, end: unit.end, chord: { root: 2, kind: "m7" as const }, flat: false }];
    for (const [pick, left] of [["t2", 2], ["t3", 1]] as const) {
      const work = reharmWork(context(once), unit, from, "t1", [pick]);
      const twice = work.apply(parts, "direct")!.command.apply(once);
      expect(twice.tracks[left]).toBe(once.tracks[left]);
      // 고른 트랙은 처음 곡에서 그 트랙만 바꾼 것과 같다
      const fresh = reharmWork(context(song), { ...unit, changed: undefined }, from, "t1", [pick]).apply(parts, "direct")!.command.apply(song);
      expect(sound(twice)[3 - left]).toEqual(sound(fresh)[3 - left]);
      // 원래 화음으로: 고른 트랙만 돌아간다
      const one = work.restore!()!.command.apply(once);
      expect(one.tracks[left]).toBe(once.tracks[left]);
      expect(sound(one)[3 - left]).toEqual(sound(song)[3 - left]);
      // 다시 모든 트랙을 고르면 나뉜 기록을 함께 되돌린다
      const all = (s: Song) => reharmWork(context(s), unit, from, "t1", ["t2", "t3"]);
      expect(sound(all(twice).restore!()!.command.apply(twice))).toEqual(sound(song));
      expect(sound(all(twice).apply(parts, "direct")!.command.apply(twice))).toEqual(sound(all(song).apply(parts, "direct")!.command.apply(song)));
    }
  });

  it("바꾼 음을 손으로 고치면 이름을 울리는 음으로 읽는다", () => {
    const next = apply(song, 4, "D♭7").command.apply(song);
    const own = songChordNames(next).find((c) => c.tool === "reharm")!;
    expect(chordName(own.chord, own.flat)).toBe("D♭7");
    const hit = next.tracks[1]!.notes.find((n) => n.made !== undefined)!;
    const edited = setTracksNotes([{ trackId: "t2", notes: next.tracks[1]!.notes.map((n) => (n === hit ? { ...n, pitch: n.pitch + 1 } : n)) }]).apply(next);
    expect(songChordNames(edited).some((c) => c.tool === "reharm")).toBe(false);
  });

  it("이 기록을 모르는 이전 버전에서도 음은 보통 음으로 열린다", () => {
    const next = apply(song, 4, "D♭7").command.apply(song);
    const { made, ...rest } = next;
    const older = pruneMade({ ...rest, made: made!.filter((r) => r.tool !== "reharm") });
    expect(sound(older)).toEqual(sound(next));
    expect(older.tracks.every((t) => t.notes.every((n) => n.made === undefined))).toBe(true);
  });
});

it("바꾼 반주를 MML 코드로 적었다가 다시 읽어도 높이, 자리, 길이, 볼륨이 같다", () => {
  const s = change(withAccomp(base, REF, { rhythm: "charleston", width: "jazz" }), 6, "FM7|F#dim7");
  const plain = (notes: readonly Note[]) => notes.map((n) => [toFloat(n.start), toFloat(n.dur), n.pitch, n.vol]);
  for (const t of s.tracks) {
    const { text } = printMml(t.notes);
    expect(plain(parseTrackText(t.id, { text }).notes), text).toEqual(plain(t.notes));
  }
});
