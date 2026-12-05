import { describe, expect, it } from "vitest";
import { bendMarks, bendTabText, emptySong, MOBILE_PROFILE, planBends, rat, recordMade, type BendOptions, type Note, type Rat, type Song } from "../src/index.js";

const n = (id: string, start: Rat, dur: Rat, pitch: number, extra: Partial<Note> = {}): Note => ({ id, start, dur, pitch, vol: 10, tie: "none", ...extra });

function songOf(notes: Note[], bpm = 120): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo: [{ at: rat(0), bpm }],
    players: [{ id: "p1", name: "p", instrument: { canonical: "folk-guitar" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "t", color: "", role: "free", mute: false, solo: false, notes, spelling: {} }],
  };
}

type Opts = Omit<BendOptions, "instrument"> & { instrumentOf: (id: string) => string | undefined };
const base: Opts = { shape: "up", semitones: 2, picked: "bent", speed: rat(1, 32), release: { fraction: rat(1, 2) }, zones: "keep", instrumentOf: () => "folk-guitar" };
let k = 0;
const run = (notes: Note[], picked: string[], options: Partial<Opts> = {}, bpm = 120) => {
  const s = songOf(notes, bpm);
  return { song: s, r: planBends(s, notes.filter((x) => picked.includes(x.id)), { ...base, ...options }, MOBILE_PROFILE, () => `b${++k}`) };
};
const shape = (notes: readonly Note[] | undefined) => (notes ?? []).map((x) => `${x.pitch}@${x.start.n}/${x.start.d}+${x.dur.n}/${x.dur.d}${x.tie === "next" ? "&" : ""}`);

describe("벤딩 모양", () => {
  it("온음 올리기, 걸음 32분, 고른 음이 벤딩한 높이: a4 → g32&g+32&a8.", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69)], ["a"]);
    expect(r.made).toBe(1);
    expect(shape(r.changes[0]!.notes)).toEqual(["67@0/1+1/32&", "68@1/32+1/32&", "69@1/16+3/16"]);
    // 첫 조각은 원래 음 id를 이어 받는다
    expect(r.changes[0]!.notes[0]!.id).toBe("a");
    expect(r.chain).toHaveLength(3);
  });

  it("고른 음이 벤딩 전 높이면 그 위로 올린다", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 67)], ["a"], { picked: "base" });
    expect(shape(r.changes[0]!.notes)).toEqual(["67@0/1+1/32&", "68@1/32+1/32&", "69@1/16+3/16"]);
  });

  it("반음 올리기는 걸음 없이 머묾 다음 바로 위 음", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69)], ["a"], { semitones: 1 });
    expect(shape(r.changes[0]!.notes)).toEqual(["68@0/1+1/32&", "69@1/32+7/32"]);
  });

  it("늦은 벤딩: 8분 머문 뒤 올린다", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69)], ["a"], { hold: rat(1, 8) });
    expect(shape(r.changes[0]!.notes)).toEqual(["67@0/1+1/8&", "68@1/8+1/32&", "69@5/32+3/32"]);
  });

  it("올렸다 내리기 (2분음표, 절반에서 내린다)", () => {
    const { r } = run([n("a", rat(0), rat(1, 2), 69)], ["a"], { shape: "release" });
    expect(shape(r.changes[0]!.notes)).toEqual(["67@0/1+1/32&", "68@1/32+1/32&", "69@1/16+3/16&", "68@1/4+1/32&", "67@9/32+7/32"]);
  });

  it("미리 올려 내리기 (2분음표): 벤딩한 높이에서 시작해 내린다", () => {
    const { r } = run([n("a", rat(0), rat(1, 2), 67)], ["a"], { shape: "prebend", picked: "base" });
    expect(shape(r.changes[0]!.notes)).toEqual(["69@0/1+1/4&", "68@1/4+1/32&", "67@9/32+7/32"]);
  });

  it("4분음표의 1/3처럼 안 떨어지는 내리는 자리는 최단 길이 눈금으로 맞춘다", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69)], ["a"], { shape: "release", release: { fraction: rat(1, 3) } });
    expect(r.made).toBe(1);
    const notes = r.changes[0]!.notes;
    expect(notes.map((x) => x.pitch)).toEqual([67, 68, 69, 68, 67]);
    // 전체 길이는 그대로
    const last = notes.at(-1)!;
    expect(last.start.n / last.start.d + last.dur.n / last.dur.d).toBeCloseTo(0.25);
  });
});

describe("빠르기 프리셋은 템포를 본다", () => {
  it("t120 보통(약 60ms) → 32분(62.5ms)", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69)], ["a"], { speed: "normal" });
    expect(shape(r.changes[0]!.notes)[0]).toBe("67@0/1+1/32&");
    expect(r.stepMs!.min).toBeCloseTo(62.5);
    expect(r.atFloor).toBe(0);
  });

  it("t60 빠르게(약 30ms)는 64분(62.5ms)이 한계라고 알린다", () => {
    const { r } = run([n("a", rat(0), rat(1, 2), 69)], ["a"], { speed: "fast" }, 60);
    expect(shape(r.changes[0]!.notes)[0]).toBe("67@0/1+1/64&");
    expect(r.atFloor).toBe(1);
  });

  it("t60 느리게는 한 걸음이 100ms를 넘어 계단이 들린다고 센다", () => {
    const { r } = run([n("a", rat(0), rat(1, 2), 69)], ["a"], { speed: "slow" }, 60);
    expect(r.slow).toBe(1);
  });
});

describe("건너뛰기와 잇기", () => {
  it("앞 음에서 &로 이어 받은 음은 건너뛴다", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69, { tie: "next" }), n("b", rat(1, 4), rat(1, 4), 69)], ["b"]);
    expect(r.made).toBe(0);
    expect(r.skipped.tied).toBe(1);
  });

  it("뒤로 이어지는 원래 &는 마지막 조각이 물려받는다 (올리기, 높이 그대로)", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69, { tie: "next" }), n("b", rat(1, 4), rat(1, 4), 69)], ["a"]);
    expect(shape(r.changes[0]!.notes)).toEqual(["67@0/1+1/32&", "68@1/32+1/32&", "69@1/16+3/16&", "69@1/4+1/4"]);
  });

  it("뒤로 이어지는데 마지막 높이가 바뀌는 모양이면 건너뛴다", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69, { tie: "next" }), n("b", rat(1, 4), rat(1, 4), 69)], ["a"], { shape: "release" });
    expect(r.made).toBe(0);
    expect(r.skipped.tied).toBe(1);
  });

  it("너무 짧은 음은 건너뛴다", () => {
    const { r } = run([n("a", rat(0), rat(1, 32), 69)], ["a"]);
    expect(r.skipped.short).toBe(1);
  });

  it("잠근 트랙은 바꾸지 않는다", () => {
    const { r } = run([n("a", rat(0), rat(1, 4), 69)], ["a"], { locked: new Set(["t1"]) });
    expect(r.made).toBe(0);
    expect(r.locked).toBe(1);
  });

  it("음색 경계: 그대로 이으면 세고, 건너뛰기를 고르면 건너뛴다", () => {
    // 접은 높이 기준 경계를 찾는다: 52·64 근처에서 하나는 걸린다
    const hit = [52, 53, 64, 65, 76, 77].find((p) => run([n("a", rat(0), rat(1, 4), p)], ["a"]).r.zoneCrossings > 0);
    expect(hit).toBeDefined();
    expect(run([n("a", rat(0), rat(1, 4), hit!)], ["a"], { zones: "skip" }).r.skipped.zone).toBe(1);
  });
});

describe("타브 글자 표기", () => {
  it("bendTabText", () => {
    expect(bendTabText("up", 7, 2)).toBe("7b9");
    expect(bendTabText("release", 7, 2)).toBe("7b9r7");
    expect(bendTabText("prebend", 7, 2)).toBe("7pb9r7");
  });

  const made = (notes: Note[], options: Partial<Opts>) => {
    const { song, r } = run(notes, ["a"], options);
    const after: Song = { ...song, tracks: song.tracks.map((t) => ({ ...t, notes: r.changes[0]!.notes })) };
    return recordMade(song, after, { tool: "bend", options: {}, picked: ["a"] });
  };

  it("기록 그대로인 사슬은 모양과 폭을 알아본다", () => {
    const up = bendMarks(made([n("a", rat(0), rat(1, 4), 69)], {}));
    expect([...up.values()][0]).toMatchObject({ shape: "up", baseOffset: 0, semitones: 2 });
    expect([...up.values()][0]!.ids).toHaveLength(3);
    const rel = bendMarks(made([n("a", rat(0), rat(1, 2), 69)], { shape: "release" }));
    expect([...rel.values()][0]).toMatchObject({ shape: "release", semitones: 2 });
    const pre = bendMarks(made([n("a", rat(0), rat(1, 2), 67)], { shape: "prebend", picked: "base" }));
    expect([...pre.values()][0]).toMatchObject({ shape: "prebend", baseOffset: -2, semitones: 2 });
  });

  it("걸음을 지우거나 안쪽 &를 떼어 사슬 일부만 남으면 (폭이 다른) 벤딩으로 보지 않는다", () => {
    const song = made([n("a", rat(0), rat(1, 4), 69)], {});
    const ids = song.tracks[0]!.notes.map((x) => x.id);
    // 마지막 음(69)을 지우면 67→68만 남는다
    const dropped: Song = { ...song, tracks: song.tracks.map((t) => ({ ...t, notes: t.notes.filter((x) => x.id !== ids[2]) })) };
    expect(bendMarks(dropped).size).toBe(0);
    // 첫 &를 떼면 68→69만 남는다
    const untied: Song = { ...song, tracks: song.tracks.map((t) => ({ ...t, notes: t.notes.map((x) => (x.id === ids[0] ? { ...x, tie: "none" as const } : x)) })) };
    expect(bendMarks(untied).size).toBe(0);
  });

  it("손으로 걸음을 고친 사슬은 벤딩 표기에서 빠진다", () => {
    const song = made([n("a", rat(0), rat(1, 4), 69)], {});
    const changed: Song = { ...song, tracks: song.tracks.map((t) => ({ ...t, notes: t.notes.map((x, i) => (i === 1 ? { ...x, pitch: x.pitch + 1 } : x)) })) };
    expect(bendMarks(changed).size).toBe(0);
  });
});
