import { describe, expect, it } from "vitest";
import { History, rat, type Note, type Rat, type Song, type TimeSigEvent } from "@mmlce/core";
import { setTracksNotes } from "@mmlce/mml";
import { barSpanAt, fineGrid, planSnap, snapper, type SnapOptions } from "../src/lib/snapGrid";
import { songOf } from "./reharmSongs";

let seq = 0;
const note = (start: Rat, dur: Rat, pitch = 60, tie: Note["tie"] = "none"): Note => ({ id: `n${++seq}`, start, dur, pitch, vol: 10, tie });
const sig = (at: Rat, beats: number, unit: number): TimeSigEvent => ({ at, beats, unit });
const key = (r: Rat) => `${r.n}/${r.d}`;
const opts = (o: Partial<SnapOptions> = {}): SnapOptions => ({ grid: rat(1, 16), what: "move", strength: 100, ...o });
const song = (tracks: { id: string; notes: Note[] }[], timeSig: TimeSigEvent[] = [sig(rat(0), 4, 4)]) => ({
  tracks: tracks.map((t) => ({ ...t, playerId: "p", name: "", color: "", role: "free" as const, mute: false, solo: false, spelling: {} })),
  timeSig,
  tempo: [{ at: rat(0), bpm: 120 }],
});

describe("자리 옮기기", () => {
  it("가장 가까운 격자로, 가운데면 앞 자리로", () => {
    const s = snapper([], { grid: rat(1, 16), strength: 100 });
    expect(key(s(rat(1, 64)))).toBe("0/1");
    expect(key(s(rat(1, 32)))).toBe("0/1");
    expect(key(s(rat(3, 64)))).toBe("1/16");
    expect(key(s(rat(1, 16)))).toBe("1/16");
  });

  it("자리 순서를 지킨다 (뒤로 가지 않음)", () => {
    for (const o of [{ grid: rat(1, 8), strength: 100 as const }, { grid: rat(1, 12), strength: 50 as const }, { grid: rat(1, 8), strength: 75 as const, swing: { unit: 8 as const, ratio: "3:2" as const } }]) {
      const s = snapper([sig(rat(0), 5, 8)], o);
      let prev = -1;
      for (let k = 0; k < 400; k++) {
        const v = s(rat(k, 192));
        const f = v.n / v.d;
        expect(f).toBeGreaterThanOrEqual(prev);
        prev = f;
      }
    }
  });

  it("격자는 마디 처음부터 세고, 마디 끝도 맞출 자리다 (5/8에 4분 격자)", () => {
    const s = snapper([sig(rat(0), 5, 8)], { grid: rat(1, 4), strength: 100 });
    // 마디 [0, 5/8): 자리 0, 1/4, 1/2, 5/8. 9/16은 1/2와 5/8 사이에서 가까운 쪽
    expect(key(s(rat(9, 16)))).toBe("1/2");
    expect(key(s(rat(19, 32)))).toBe("5/8");
    // 둘째 마디는 5/8부터 센다
    expect(key(s(rat(7, 8)))).toBe("7/8");
  });

  it("박자표가 바뀌는 자리는 마디 끝", () => {
    const bar = barSpanAt([sig(rat(0), 4, 4), sig(rat(3, 2), 3, 4)]);
    expect(bar(rat(5, 4)).map(key)).toEqual(["1/1", "3/2"]);
    expect(bar(rat(3, 2)).map(key)).toEqual(["3/2", "9/4"]);
  });

  it("스윙: 8분 쌍의 뒤 음을 2:1(셋잇단)·3:1(점음표)·3:2(5잇단) 자리로", () => {
    const at = rat(1, 8) ;
    expect(key(snapper([], { grid: rat(1, 8), strength: 100, swing: { unit: 8, ratio: "2:1" } })(at))).toBe("1/6");
    expect(key(snapper([], { grid: rat(1, 8), strength: 100, swing: { unit: 8, ratio: "3:1" } })(at))).toBe("3/16");
    expect(key(snapper([], { grid: rat(1, 8), strength: 100, swing: { unit: 8, ratio: "3:2" } })(at))).toBe("3/20");
    // 16분 스윙 2:1: 쌍 1/8의 뒤 자리 1/12
    expect(key(snapper([], { grid: rat(1, 16), strength: 100, swing: { unit: 16, ratio: "2:1" } })(rat(1, 16)))).toBe("1/12");
  });

  it("세기 50%: 반만 옮기고 가장 촘촘한 격자로 다시 반올림", () => {
    // 1/8 격자로 3/64 → 0이 목표, 반 = 3/128 → 64분 격자로 1/64 (가운데 자리 2/128 vs 4/128: 3/128은 가운데라 앞)
    const s = snapper([], { grid: rat(1, 8), strength: 50 });
    expect(key(s(rat(3, 64)))).toBe("1/64");
    expect(key(fineGrid({ grid: rat(1, 12) }))).toBe("1/48");
    expect(key(fineGrid({ grid: rat(1, 8), swing: { unit: 8, ratio: "3:2" } }))).toBe("1/40");
  });
});

describe("고른 음 맞추기", () => {
  it("move: 음을 통째로 옮기고, 같은 자리 음(화음)은 같은 자리로", () => {
    const a = note(rat(1, 64), rat(1, 8), 60);
    const b = note(rat(1, 64), rat(1, 8), 64);
    const c = note(rat(1, 4), rat(1, 4), 67);
    const p = planSnap(song([{ id: "t1", notes: [a, c] }, { id: "t2", notes: [b] }]), new Set([a.id, b.id, c.id]), opts());
    expect(p.moved).toBe(2);
    const starts = p.changes.flatMap((ch) => ch.notes.map((n) => `${n.pitch}@${key(n.start)}+${key(n.dur)}`));
    expect(starts.sort()).toEqual(["60@0/1+1/8", "64@0/1+1/8", "67@1/4+1/4"].sort());
    expect(p.maxShiftMs).toBe(31);
  });

  it("start: 시작만 맞추고 끝은 그대로. 길이가 0 이하가 되면 끝을 한 칸 민다", () => {
    const a = note(rat(3, 64), rat(1, 64), 60);
    const b = note(rat(1, 2), rat(1, 4), 62);
    const p = planSnap(song([{ id: "t", notes: [a, b] }]), new Set([a.id]), opts({ what: "start", grid: rat(1, 8) }));
    // 3/64 → 1/16? 1/8 격자에서 3/64은 0이 가깝다: 시작 0, 끝 1/16 그대로
    const got = p.changes[0]!.notes.find((n) => n.id === a.id)!;
    expect([key(got.start), key(got.dur)]).toEqual(["0/1", "1/16"]);
    const c = note(rat(7, 128), rat(1, 128));
    const q = planSnap(song([{ id: "t", notes: [c] }]), new Set([c.id]), opts({ what: "start", grid: rat(1, 16) }));
    // 7/128 → 1/16 = 8/128인데 끝이 8/128이라 길이 0 → 한 칸 밀어 1/16 길이
    const moved = q.changes[0]!.notes[0]!;
    expect([key(moved.start), key(moved.dur), q.pushed]).toEqual(["1/16", "1/16", 1]);
  });

  it("end: 끝만 맞춘다", () => {
    const a = note(rat(0), rat(5, 64));
    const p = planSnap(song([{ id: "t", notes: [a] }]), new Set([a.id]), opts({ what: "end" }));
    expect(key(p.changes[0]!.notes[0]!.dur)).toBe("1/16");
  });

  it("붙임줄 사슬은 한 덩어리: move는 함께 옮기고 이음매를 지킨다", () => {
    const a = note(rat(1, 64), rat(1, 4), 60, "next");
    const b = note(rat(17, 64), rat(1, 8), 60);
    const p = planSnap(song([{ id: "t", notes: [a, b] }]), new Set([b.id]), opts());
    const [x, y] = p.changes[0]!.notes;
    expect([key(x!.start), key(y!.start), x!.tie]).toEqual(["0/1", "1/4", "next"]);
    expect(p.picked).toBe(2);
  });

  it("고르지 않은 음은 그대로이고, 옮긴 음에 잘리면 센다", () => {
    const a = note(rat(0), rat(1, 4));
    const b = note(rat(9, 32), rat(1, 4));
    // b를 1/4로 당기면 a 끝(1/4)에 닿기만 하고 자르지 않는다. a를 늘이지 않는 한 잘림 없음
    const p = planSnap(song([{ id: "t", notes: [a, b] }]), new Set([b.id]), opts({ grid: rat(1, 8) }));
    expect([p.cut, p.removed]).toEqual([0, 0]);
    const c = note(rat(0), rat(11, 32));
    const d = note(rat(11, 32), rat(1, 16));
    // c를 end로 3/8에 맞추면 고르지 않은 d를 덮는다
    const q = planSnap(song([{ id: "t", notes: [c, d] }]), new Set([c.id]), opts({ what: "end", grid: rat(1, 8) }));
    expect(q.cut + q.removed).toBe(1);
  });

  it("이미 격자 위면 바꾸지 않는다", () => {
    const a = note(rat(1, 4), rat(1, 8));
    const p = planSnap(song([{ id: "t", notes: [a] }]), new Set([a.id]), opts());
    expect(p.changes).toHaveLength(0);
    expect(p.moved).toBe(0);
  });

  it("옮긴 음끼리 겹치면 센다", () => {
    const a = note(rat(1, 128), rat(1, 64));
    const b = note(rat(3, 128), rat(1, 64), 62);
    // 둘 다 시작 0으로 (move): 한 트랙에서 겹쳐 하나가 잘린다
    const p = planSnap(song([{ id: "t", notes: [a, b] }]), new Set([a.id, b.id]), opts());
    expect(p.collided).toBeGreaterThan(0);
  });
});

describe("스윙 걸기", () => {
  const all = (s: Song) => new Set(s.tracks.flatMap((t) => t.notes.map((n) => n.id)));
  const lines = (s: Pick<Song, "tracks">) => s.tracks.map((t) => t.notes.map((n) => `${n.pitch}@${key(n.start)}+${key(n.dur)}${n.tie}`));
  const swing = (unit: 8 | 16, ratio: "2:1" | "3:1" | "3:2" = "2:1", what: SnapOptions["what"] = "both") => opts({ what, swing: { unit, ratio } });
  /** 스윙을 건 곡과 계획. ids를 주지 않으면 모든 음 */
  const run = (mml: string, options: SnapOptions, ids?: (s: Song) => ReadonlySet<string>) => {
    const before = songOf(...mml.split(","));
    const plan = planSnap(before, ids?.(before) ?? all(before), options);
    return { before, plan, after: setTracksNotes(plan.changes, "맞추기").apply(before) };
  };

  it.each([
    [8, "l8cdefgab>c", "l6cd12ef12ga12b>c12"],
    [16, "l16cdefgab>c", "l12cd24ef24ga24b>c24"],
    [8, "l4cl8c+dl2d+", "l4cl6c+l12dl2d+"],
  ] as const)("%i분 쌍 2:1: %s → %s", (unit, from, to) => {
    const { plan, after } = run(from, swing(unit));
    expect(lines(after)).toEqual(lines(songOf(to)));
    expect([plan.kept, plan.removed, plan.cut, plan.collided]).toEqual([0, 0, 0, 0]);
  });

  it.each([
    [8, "l16cdefgab>c", 2],
    [16, "l32cdefgab>c", 1],
    [8, "l12cdefga", 2],
    [16, "l24cdefga", 1],
  ] as const)("%i분 쌍: 뭉치는 박과 셋잇단이 있는 박은 그대로 둔다 (%s)", (unit, mml, kept) => {
    for (const ratio of ["2:1", "3:1", "3:2"] as const) {
      const { before, plan, after } = run(mml, swing(unit, ratio));
      expect(lines(after), ratio).toEqual(lines(before));
      expect(plan.kept, ratio).toBe(kept);
    }
  });

  it("다른 쌍으로 스윙이 걸린 박은 음이 뭉치거나 사라지지 않게 그대로 둔다", () => {
    for (const [unit, mml] of [[8, "l12cd24ef24"], [16, "l6cd12"]] as const) {
      const { before, plan, after } = run(mml, swing(unit));
      expect(lines(after), mml).toEqual(lines(before));
      expect(plan.kept, mml).toBe(1);
    }
  });

  it("이미 6-12, 12-24인 박은 그대로이고 그대로 둔 박으로 세지 않는다", () => {
    for (const [unit, mml] of [[8, "l6cd12ef12"], [16, "l12cd24ef24"]] as const) {
      const { plan } = run(mml, swing(unit));
      expect([plan.changes.length, plan.kept], mml).toEqual([0, 0]);
    }
  });

  it("그대로 둔 박 옆의 박에는 스윙이 걸리고, 음 수가 줄지 않는다", () => {
    const { plan, after } = run("l8cdl16efgal8b>cl12defl8gf", swing(8));
    expect(lines(after)).toEqual(lines(songOf("l6cd12l16efgal6b>c12l12defl6gf12")));
    expect(plan.kept).toBe(2);
  });

  it("화음: 한 트랙이 뭉치는 박은 다른 트랙도 함께 그대로 둔다", () => {
    const { plan, after } = run("l8cdef,o3l16cdefl8ga", swing(8));
    expect(lines(after)).toEqual(lines(songOf("l8cdl6ef12", "o3l16cdefl6ga12")));
    expect(plan.kept).toBe(1);
  });

  it("&로 이은 음: 첫 음의 시작과 끝 음의 끝만 옮기고 이음매는 그대로다", () => {
    const { plan, after } = run("l8cd&d4ef", swing(8));
    const notes = after.tracks[0]!.notes;
    expect(notes).toHaveLength(5);
    expect(notes.map((n) => key(n.start))).toEqual(["0/1", "1/6", "1/4", "1/2", "2/3"]);
    expect(plan.kept).toBe(0);
  });

  it("선택하지 않은 음은 바뀌지 않고, 옮긴 음이 자르거나 덮지 않는다", () => {
    for (const mml of ["l8cdefgab>c", "l16cdefgab>c", "l8cdl16efgal8b>c"])
      for (const unit of [8, 16] as const)
        for (const every of [2, 3]) {
          const rest = (s: Song) => s.tracks[0]!.notes.filter((_, i) => i % every !== 0);
          const { before, plan, after } = run(mml, swing(unit), (s) => new Set(s.tracks[0]!.notes.filter((_, i) => i % every === 0).map((n) => n.id)));
          const name = `${mml} ${unit} ${every}`;
          expect(after.tracks[0]!.notes.length, name).toBe(before.tracks[0]!.notes.length);
          expect(after.tracks[0]!.notes.filter((n) => rest(before).some((r) => r.id === n.id)), name).toEqual(rest(before));
          expect([plan.cut, plan.removed, plan.collided], name).toEqual([0, 0, 0]);
        }
  });

  it("끝만 맞추기: 시작은 제자리로 보고 견줘, 뒤 음을 덮지 않는 끝은 옮기고 덮는 끝은 그대로 둔다", () => {
    const second = (s: Song) => new Set([s.tracks[0]!.notes[1]!.id]);
    // 뒤 음만 고르면 시작이 모이지 않으므로 끝이 1/8에서 1/6으로 간다
    const alone = run("c16d16", swing(8, "2:1", "end"), second);
    expect(alone.after.tracks[0]!.notes.map((n) => `${key(n.start)}+${key(n.dur)}`)).toEqual(["0/1+1/16", "1/16+5/48"]);
    expect(alone.plan.kept).toBe(0);
    // 모두 골라도 뒤 음의 시작은 제자리라, 앞 음의 끝을 늘이면 뒤 음이 사라진다
    for (const mml of ["l8cdef", "l8cd16", "l16cdefgab>c", "l12cdefga"]) {
      for (const ratio of ["2:1", "3:1", "3:2"] as const) {
        const { before, plan, after } = run(mml, swing(8, ratio, "end"));
        const starts = (s: Pick<Song, "tracks">) => s.tracks[0]!.notes.map((n) => `${n.pitch}@${key(n.start)}`);
        expect(starts(after), `${mml} ${ratio}`).toEqual(starts(before));
        expect([plan.cut, plan.removed, plan.collided], `${mml} ${ratio}`).toEqual([0, 0, 0]);
      }
    }
    expect(run("l8crdr", swing(8, "2:1", "end")).after.tracks[0]!.notes.map((n) => key(n.dur))).toEqual(["1/6", "1/6"]);
  });

  it("실행 취소 한 번으로 돌아온다", () => {
    const { before, plan } = run("l8cdl16efga,o3l8cdef", swing(8));
    const history = new History(before);
    history.run(setTracksNotes(plan.changes, "맞추기"));
    expect(history.undo()).toBe(before);
  });

  it("스윙을 끄면 그대로 둔 박을 따지지 않는다", () => {
    const { plan } = run("l16cdefgab>c", opts({ grid: rat(1, 8), what: "both" }));
    expect(plan.kept).toBe(0);
    expect(plan.moved).toBeGreaterThan(0);
  });
});
