import { describe, expect, it } from "vitest";
import { History, rat, type Command, type Note, type Song } from "@mmlce/core";
import { newSong } from "@mmlce/mml";
import { compareVersions, planTakeTrack } from "../src/lib/versionCompare";

const base = (): Song => newSong({ playerName: "p", trackName: "t" });
const note = (id: string, start: number, pitch = 60, extra: Partial<Note> = {}): Note => ({ id, start: rat(start, 4), dur: rat(1, 4), pitch, vol: 10, tie: "none", ...extra });
const withNotes = (song: Song, notes: Note[], k = 0): Song => ({ ...song, tracks: song.tracks.map((t, i) => (i === k ? { ...t, notes } : t)) });
const noChars = () => new Map<string, number>();

describe("버전 견주기", () => {
  it("같은 트랙은 같음, 음이 다른 마디만 알린다 (마디 번호는 지금 곡 박자표)", () => {
    const old = withNotes(base(), [note("a", 0), note("b", 4), note("c", 8)]);
    const now = withNotes(old, [note("a", 0), note("x", 4, 62), note("c", 8)]);
    const d = compareVersions(old, now, noChars);
    expect(d.tracks).toHaveLength(1);
    expect(d.tracks[0]!.status).toBe("changed");
    expect(d.tracks[0]!.bars).toEqual([2]);
    expect(d.tracks[0]!.firstAt).toEqual(rat(1));
    expect(compareVersions(old, old, noChars).tracks[0]!.status).toBe("same");
  });

  it("음은 같고 이름만 바뀐 트랙도 바뀜으로 보고 가져올 수 있다 (Codex #430)", () => {
    const old = withNotes(base(), [note("a", 0)]);
    const now = { ...old, tracks: old.tracks.map((t) => ({ ...t, name: "새 이름" })) };
    const d = compareVersions(old, now, noChars).tracks[0]!;
    expect(d.status).toBe("changed");
    expect(d.settingsDiffer).toBe(true);
    expect(d.bars).toEqual([]);
    expect(planTakeTrack(old, now, old.tracks[0]!.id, "x").ok).toBe(true);
  });

  it("id만 다른 같은 음은 같음으로 본다", () => {
    const old = withNotes(base(), [note("a", 0)]);
    const now = withNotes(old, [note("zz", 0)]);
    expect(compareVersions(old, now, noChars).tracks[0]!.status).toBe("same");
  });

  it("지금만 있는 트랙·옛 판에만 있는 트랙", () => {
    const old = base();
    const t = old.tracks[0]!;
    const now = { ...old, tracks: [{ ...t, id: "new", name: "n", notes: [note("q", 0)] }] };
    const d = compareVersions(old, now, noChars);
    expect(d.tracks.map((x) => [x.id, x.status])).toEqual([
      ["new", "added"],
      [t.id, "removed"],
    ]);
  });

  it("글자 수를 세다 실패해도 견주기는 된다", () => {
    const old = base();
    const d = compareVersions(old, old, () => {
      throw new Error("x");
    });
    expect(d.tracks[0]!.charsOld).toBeUndefined();
  });

  it("박자표·템포·게임 차이를 알린다", () => {
    const old = base();
    const now = { ...old, timeSig: [{ at: rat(0), beats: 3, unit: 4 }], tempo: [{ at: rat(0), bpm: 90 }] };
    const d = compareVersions(old, now, noChars);
    expect(d.meterDiffers).toBe(true);
    expect(d.tempoDiffers).toBe(true);
    expect(d.gameDiffers).toBe(false);
  });
});

describe("이 트랙만 가져오기", () => {
  it("옛 판 트랙의 음으로 바꾸고, 실행 취소 한 번으로 돌아온다. 듣기 상태는 지금 것", () => {
    const old = withNotes(base(), [note("a", 0), note("b", 4)]);
    const tid = old.tracks[0]!.id;
    const now0 = withNotes(old, [note("a", 0)]);
    const now = { ...now0, tracks: now0.tracks.map((t) => ({ ...t, mute: true })) };
    const plan = planTakeTrack(old, now, tid, "take");
    if (!plan.ok) throw new Error(plan.reason);
    const h = new History(now);
    const after = h.run(plan.command);
    expect(after.tracks[0]!.notes.map((n) => n.id)).toEqual(["a", "b"]);
    expect(after.tracks[0]!.mute).toBe(true);
    expect(h.undoLabels).toEqual(["take"]);
    const back = h.undo();
    expect(back.tracks[0]!.notes.map((n) => n.id)).toEqual(["a"]);
    expect(h.redoLabels).toEqual(["take"]);
  });

  it("만든 기록 표시는 떼고, 다른 트랙과 겹치는 음 id는 새로 붙인다. 원문 글은 가져오지 않는다", () => {
    const s = base();
    const t = s.tracks[0]!;
    const old: Song = { ...s, tracks: [{ ...t, notes: [note("dup", 0, 60, { made: "mk1" })], mml: { text: "c4", start: rat(0) } as never }] };
    const now: Song = { ...s, tracks: [{ ...t, notes: [] }, { ...t, id: "other", notes: [note("dup", 0, 70)] }] };
    const plan = planTakeTrack(old, now, t.id, "take");
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan.unmarked).toBe(1);
    expect(plan.renamed).toBe(1);
    const after = plan.command.apply(now);
    const took = after.tracks[0]!;
    expect(took.notes[0]!.made).toBeUndefined();
    expect(took.notes[0]!.id).not.toBe("dup");
    expect(took.mml).toBeUndefined();
    expect(after.tracks[1]!.notes[0]!.id).toBe("dup");
  });

  it("지금 곡에 없는 트랙·같은 트랙은 가져오지 않는다", () => {
    const old = base();
    const now = { ...old, tracks: [] };
    expect(planTakeTrack(old, now, old.tracks[0]!.id, "x")).toEqual({ ok: false, reason: "missing" });
    expect(planTakeTrack(old, old, old.tracks[0]!.id, "x")).toEqual({ ok: false, reason: "same" });
  });
});

describe("되돌리기 기록 이름", () => {
  it("실행 취소 칸은 오래된 것부터, 다시 실행 칸은 다음 것부터", () => {
    const s = base();
    const h = new History(s);
    const cmd = (label: string, k: number): Command => ({ label, apply: (x) => withNotes(x, [note(`n${k}`, k)]), invert: (b): Command => ({ label, apply: () => b, invert: () => cmd(label, k) }) });
    const step = (label: string, k: number) => h.run(cmd(label, k));
    step("one", 0);
    step("two", 1);
    step("three", 2);
    expect(h.undoLabels).toEqual(["one", "two", "three"]);
    h.undo();
    h.undo();
    expect(h.undoLabels).toEqual(["one"]);
    expect(h.redoLabels).toEqual(["two", "three"]);
  });
});
