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

describe("다음 음까지 늘이기: 메울 틈과 여러 트랙 (1.1.5-beta.1)", () => {
  /** 온음표 분수로 바로 적는 음 */
  const at = (id: string, start: Rat, dur: Rat, extra: Partial<Note> = {}): Note => ({ id, start, dur, pitch: 60, vol: 10, tie: "none", ...extra });
  const tracks = (...lists: Note[][]): Song => {
    const s = songOf([]);
    return { ...s, tracks: lists.map((notes, i) => ({ ...s.tracks[0]!, id: `t${i + 1}`, notes })) };
  };
  const all = (s: Song) => s.tracks.flatMap((t) => t.notes);
  const lenOf = (r: { changes: readonly { notes: readonly Note[] }[] }, id: string) => len(r.changes.flatMap((c) => c.notes).find((x) => x.id === id));

  it("틈이 한도와 같으면 잇고, 조금이라도 길면 쉼표로 남긴다", () => {
    const run = (gap: Rat, maxGap?: Rat) => {
      const s = tracks([at("a", rat(0), rat(1, 8)), at("b", rat(gap.n * 8 + gap.d, gap.d * 8), rat(1, 8))]);
      const r = planLegato(s, [s.tracks[0]!.notes[0]!], { canWrite, maxGap });
      return [r.made, r.skipped.gap];
    };
    expect(run(rat(1, 16), rat(1, 16))).toEqual([1, 0]);
    expect(run(rat(13, 192), rat(1, 16))).toEqual([0, 1]);
    expect(run(rat(1, 8), rat(1, 8))).toEqual([1, 0]);
    expect(run(rat(25, 192), rat(1, 8))).toEqual([0, 1]);
    expect(run(rat(4), undefined)).toEqual([1, 0]);
  });

  it("셋잇단음표의 틈도 정확히 견준다 (1/24은 16분음표보다 짧다)", () => {
    const s = tracks([at("a", rat(0), rat(1, 24)), at("b", rat(1, 12), rat(1, 24)), at("c", rat(1, 6), rat(1, 24))]);
    const r = planLegato(s, all(s), { canWrite, maxGap: rat(1, 16) });
    expect(r.made).toBe(2);
    expect([lenOf(r, "a"), lenOf(r, "b")]).toEqual(["1/12", "1/12"]);
  });

  it("& 사슬의 틈은 마지막 토막 끝부터 센다", () => {
    const s = tracks([at("a", rat(0), rat(1, 8), { tie: "next" }), at("a2", rat(1, 8), rat(1, 16)), at("b", rat(1, 4), rat(1, 8))]);
    const r = planLegato(s, [s.tracks[0]!.notes[0]!], { canWrite, maxGap: rat(1, 16) });
    expect(r.made).toBe(1);
    expect(lenOf(r, "a2")).toBe("1/8");
  });

  // 16분음표 가락이 세 트랙에 번갈아 놓였고 저마다 32분음표만큼 끊긴 모양
  const run16 = () => {
    const lists: Note[][] = [[], [], []];
    for (let i = 0; i < 9; i++) lists[i % 3]!.push(at(`r${i}`, rat(i, 16), rat(1, 32)));
    return tracks(...lists);
  };

  it("흩어진 가락: across면 고른 음 전체에서 다음에 시작하는 음까지, 트랙 끝 음도 다음 음까지 잇는다", () => {
    const s = run16();
    const r = planLegato(s, all(s), { canWrite, maxGap: rat(1, 16), across: true });
    expect(r.made).toBe(8);
    for (let i = 0; i < 8; i++) expect(lenOf(r, `r${i}`), `r${i}`).toBe("1/16");
    expect(r.skipped).toMatchObject({ last: 1, gap: 0 });
    expect(r.split).toBe(0);
  });

  it("같은 곡을 트랙마다 따로 세면 잇지 못하고, 나뉜 빠른 음이라고 센다", () => {
    const s = run16();
    const r = planLegato(s, all(s), { canWrite, maxGap: rat(1, 16) });
    expect(r.made).toBe(0);
    expect(r.skipped).toMatchObject({ gap: 6, last: 3 });
    expect(r.split).toBe(6);
  });

  it("across: 이미 겹친 음은 그대로, 함께 시작하는 화음은 서로 막지 않는다", () => {
    const s = tracks([at("hold", rat(0), rat(3, 16)), at("hold2", rat(1, 2), rat(1, 4))], [at("a", rat(0), rat(1, 16)), at("b", rat(1, 8), rat(1, 8)), at("c", rat(1, 4), rat(1, 8))]);
    const r = planLegato(s, all(s), { canWrite, across: true });
    expect(lenOf(r, "hold")).toBe("-"); // b가 울리는 동안 시작하므로 늘이지 않는다
    expect(lenOf(r, "a")).toBe("1/8");
    expect(lenOf(r, "c")).toBe("1/4");
    expect(r.made).toBe(2);
  });

  it("across라도 같은 트랙의 고르지 않은 다음 음을 넘지 않고, 뒤에 고른 음이 없으면 그 음까지 잇는다", () => {
    const s = tracks([at("a", rat(0), rat(1, 16)), at("x", rat(1, 8), rat(1, 8)), at("b", rat(1, 2), rat(1, 16)), at("y", rat(5, 8), rat(1, 8))], [at("c", rat(1, 4), rat(1, 4))]);
    const pick = all(s).filter((n) => ["a", "b", "c"].includes(n.id));
    const r = planLegato(s, pick, { canWrite, across: true });
    expect(lenOf(r, "a")).toBe("1/8");
    expect(lenOf(r, "b")).toBe("1/8");
  });

  it("모든 트랙: 오른손은 잇고 왼손의 8분쉼표는 남긴다", () => {
    const right = Array.from({ length: 8 }, (_, i) => at(`m${i}`, rat(i, 8), rat(3, 32)));
    const left = Array.from({ length: 4 }, (_, i) => at(`l${i}`, rat(i, 4), rat(1, 8)));
    const s = tracks(right, left);
    const r = planLegato(s, all(s), { canWrite, maxGap: rat(1, 16) });
    expect(r.made).toBe(7);
    expect(r.changes.map((c) => c.trackId)).toEqual(["t1"]);
    expect(r.skipped).toMatchObject({ gap: 3, last: 2 });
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
