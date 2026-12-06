import { describe, expect, it } from "vitest";
import { changeVolumes, cmp, emptySong, MOBILE_PROFILE, planLegato, rat, scatterStep, type Note, type Rat, type Song } from "../src/index.js";

/** 1/192 칸이면서 1/64 이상이면 쓸 수 있다고 본다 (모바일 출력기를 간단히) */
function canWrite(r: Rat): boolean {
  return (r.n * 192) % r.d === 0 && cmp(r, rat(1, 64)) >= 0;
}

/** 8분음표 단위 */
const n = (id: string, at: number, len: number, pitch: number, extra: Partial<Note> = {}): Note => ({ id, start: rat(at, 8), dur: rat(len, 8), pitch, vol: 10, tie: "none", ...extra });

function songOf(notes: Note[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "folk-guitar" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "t", color: "", role: "free", mute: false, solo: false, notes, spelling: {} }],
  };
}
const len = (x: Note | undefined) => (x ? `${x.dur.n}/${x.dur.d}` : "-");

describe("다음 음까지 늘이기", () => {
  it("고른 음 끝을 다음 음 시작까지, 다음 음 자리는 그대로", () => {
    const s = songOf([n("a", 0, 1, 60), n("b", 4, 2, 62)]);
    const r = planLegato(s, [s.tracks[0]!.notes[0]!], { canWrite });
    expect(r.made).toBe(1);
    const out = r.changes[0]!.notes;
    expect(len(out.find((x) => x.id === "a"))).toBe("1/2");
    expect(out.find((x) => x.id === "b")).toBe(s.tracks[0]!.notes[1]);
    expect(r.ids).toEqual(["a"]);
  });

  it("트랙 마지막 음·이미 붙은 음은 건너뛰고 까닭을 센다", () => {
    const s = songOf([n("a", 0, 2, 60), n("b", 2, 1, 62)]);
    const r = planLegato(s, s.tracks[0]!.notes, { canWrite });
    expect(r.made).toBe(0);
    expect(r.changes).toEqual([]);
    expect(r.skipped).toMatchObject({ touching: 1, last: 1 });
  });

  it("& 사슬은 한 소리: 첫 음만 골라도 마지막 토막을 늘인다", () => {
    const s = songOf([n("a", 0, 1, 60, { tie: "next" }), n("a2", 1, 1, 60), n("c", 6, 1, 64)]);
    const r = planLegato(s, [s.tracks[0]!.notes[0]!], { canWrite });
    expect(r.made).toBe(1);
    const out = r.changes[0]!.notes;
    expect(len(out.find((x) => x.id === "a"))).toBe("1/8");
    expect(len(out.find((x) => x.id === "a2"))).toBe("5/8");
    expect(r.ids).toEqual(["a", "a2"]);
  });

  it("정확히 쓸 수 없는 길이와 잠긴 트랙은 건너뛴다", () => {
    const odd = songOf([{ ...n("a", 0, 1, 60) }, { ...n("b", 0, 1, 62), start: rat(1, 7) }]);
    expect(planLegato(odd, [odd.tracks[0]!.notes[0]!], { canWrite }).skipped.unwritable).toBe(1);
    const s = songOf([n("a", 0, 1, 60), n("b", 4, 1, 62)]);
    const r = planLegato(s, s.tracks[0]!.notes, { canWrite, locked: new Set(["t1"]) });
    expect(r.made).toBe(0);
    expect(r.skipped.locked).toBe(2);
  });
});

describe("세기 흩뜨리기", () => {
  it("같은 씨앗이면 같은 결과, 옮기는 양은 ±단계 안", () => {
    for (const id of ["a", "b", "c", "dd", "note-17"]) {
      const k = scatterStep(42, id, 2);
      expect(Math.abs(k)).toBeLessThanOrEqual(2);
      expect(scatterStep(42, id, 2)).toBe(k);
    }
    expect(scatterStep(1, "a", 0)).toBe(0);
  });

  it("여러 음에 고르게 퍼지고, v 범위 밖으로 나가지 않으며 & 사슬은 첫 음 v로 함께", () => {
    const notes = Array.from({ length: 60 }, (_, i) => n(`n${i}`, i, 1, 60, { vol: i % 2 === 0 ? 15 : 0 }));
    const r = changeVolumes(notes, { kind: "scatter", range: 3, seed: 7 }, MOBILE_PROFILE);
    const steps = new Set(notes.map((x) => scatterStep(7, x.id, 3)));
    expect(steps.size).toBeGreaterThanOrEqual(5);
    for (const x of r.notes) expect(x.vol >= MOBILE_PROFILE.volume.min && x.vol <= MOBILE_PROFILE.volume.max).toBe(true);
    expect(r.clamped).toBeGreaterThan(0);
    const chain = [n("h", 0, 1, 60, { tie: "next", vol: 8 }), n("t", 1, 1, 60, { vol: 8 })];
    const c = changeVolumes(chain, { kind: "scatter", range: 3, seed: 7 }, MOBILE_PROFILE);
    expect(c.notes[1]!.vol).toBe(c.notes[0]!.vol);
  });
});
