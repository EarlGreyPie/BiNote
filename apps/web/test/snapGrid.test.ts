import { describe, expect, it } from "vitest";
import { rat, type Note, type Rat, type TimeSigEvent } from "@mmlce/core";
import { barSpanAt, fineGrid, planSnap, snapper, type SnapOptions } from "../src/lib/snapGrid";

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
