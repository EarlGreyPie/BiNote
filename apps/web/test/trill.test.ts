import { describe, expect, it } from "vitest";
import { add, defaultLengthLimit, MOBILE_PROFILE, planTrill, rat, type Note, type Rat, type Song, type TrillOptions } from "@mmlce/core";
import { addPlayer, addTrack, canWriteExactly, newSong } from "@mmlce/mml";
import { parseTrillChoice, parseTrillInput, parseTrillMade, formatTrillInput } from "../src/lib/trillOptions";

const limit = defaultLengthLimit();
const canWrite = (r: Rat) => canWriteExactly(r, limit);
const n = (id: string, start: Rat, dur: Rat, pitch = 60, extra: Partial<Note> = {}): Note => ({ id, start, dur, pitch, vol: 10, tie: "none", ...extra });
/** 연주자 p1(트랙 t1·t2)과 p2(트랙 하나) */
function songOf(t1: Note[], t2: Note[] = [], t3: Note[] = []): Song {
  let s = addTrack("p1", "트랙 2").apply(newSong({ playerName: "기타", trackName: "트랙 1" }));
  s = addPlayer("piano", "피아노", "트랙 3").apply(s);
  const other = s.tracks.find((tr) => tr.playerId !== "p1")!.id;
  return { ...s, tracks: s.tracks.map((tr) => ({ ...tr, notes: tr.id === "t1" ? t1 : tr.id === "t2" ? t2 : tr.id === other ? t3 : tr.notes })) };
}
const base: TrillOptions = { kind: "trill", offset: 2, length: rat(1, 32), startOther: false, endOnMain: false, tie: false, canWrite };
let k = 0;
const newId = () => `r${++k}`;
const run = (s: Song, picked: string[], options: Partial<TrillOptions> = {}) => {
  const all = s.tracks.flatMap((tr) => tr.notes);
  return planTrill(s, all.filter((x) => picked.includes(x.id)), { ...base, ...options }, MOBILE_PROFILE, newId);
};
const shape = (notes: readonly Note[] | undefined) => (notes ?? []).map((x) => `${x.pitch}@${x.start.n}/${x.start.d}+${x.dur.n}/${x.dur.d}${x.tie === "next" ? "&" : ""}`);
const pitches = (notes: readonly Note[] | undefined) => (notes ?? []).map((x) => x.pitch);
const notesOf = (r: ReturnType<typeof run>, trackId: string) => r.changes.find((c) => c.trackId === trackId)?.notes;

describe("트릴", () => {
  it("4분음표 c를 l32 온음 위 트릴로: 8개를 번갈아, 원래 음은 없어진다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 4))]), ["a"]);
    expect(pitches(notesOf(r, "t1"))).toEqual([60, 62, 60, 62, 60, 62, 60, 62]);
    expect(notesOf(r, "t1")!.every((x) => x.dur.n === 1 && x.dur.d === 32 && x.id !== "a")).toBe(true);
    expect(r.made).toBe(1);
    expect(r.pieces).toBe(8);
    expect(r.ids).toHaveLength(8);
  });

  it("상대 음부터 치기, 아래 음 트릴", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 8))]), ["a"], { startOther: true, offset: -1 });
    expect(pitches(notesOf(r, "t1"))).toEqual([59, 60, 59, 60]);
  });

  it("본음으로 끝내기: 마지막 상대 음을 앞 본음에 합친다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 4))]), ["a"], { endOnMain: true });
    expect(shape(notesOf(r, "t1")).at(-1)).toBe("60@3/16+1/16");
    expect(pitches(notesOf(r, "t1"))).toEqual([60, 62, 60, 62, 60, 62, 60]);
    // 이미 본음으로 끝나면 그대로
    const r2 = run(songOf([n("a", rat(0), rat(1, 4))]), ["a"], { endOnMain: true, startOther: true });
    expect(pitches(notesOf(r2, "t1"))).toHaveLength(8);
  });

  it("나누어떨어지지 않으면 남는 길이를 마지막 음에 붙인다 (셋잇단 4분 = 1/6 → l32 넷 + l24)", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 6))]), ["a"]);
    expect(shape(notesOf(r, "t1"))).toEqual(["60@0/1+1/32", "62@1/32+1/32", "60@1/16+1/32", "62@3/32+1/32", "60@1/8+1/24"]);
  });

  it("마지막 음 길이를 정확히 쓸 수 없으면 건너뛴다 (반올림하지 않음)", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 6))]), ["a"], { canWrite: (x) => x.d === 32 });
    expect(r.changes).toEqual([]);
    expect(r.skipped.unwritable).toBe(1);
  });

  it("음 하나 길이의 두 배보다 짧으면 건너뛴다", () => {
    const r = run(songOf([n("a", rat(0), rat(3, 64))]), ["a"]);
    expect(r.made).toBe(0);
    expect(r.skipped.short).toBe(1);
  });

  it("&로 잇기: 마지막 음 앞까지 모두 &, 마지막 음은 본음의 &를 따른다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 8))]), ["a"], { tie: true });
    expect(shape(notesOf(r, "t1"))).toEqual(["60@0/1+1/32&", "62@1/32+1/32&", "60@1/16+1/32&", "62@3/32+1/32"]);
    const r2 = run(songOf([n("a", rat(0), rat(1, 8), 60, { tie: "next" }), n("b", rat(1, 8), rat(1, 4))]), ["a"]);
    expect(shape(notesOf(r2, "t1"))).toEqual(["60@0/1+1/32", "62@1/32+1/32", "60@1/16+1/32", "62@3/32+1/32&", "60@1/8+1/4"]);
  });

  it("&로 이어 받은 음(새로 치지 않는 음)은 건너뛴다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 4), 60, { tie: "next" }), n("b", rat(1, 4), rat(1, 4))]), ["b"]);
    expect(r.made).toBe(0);
    expect(r.skipped.tied).toBe(1);
  });

  it("뒤로 이어지는 & 사슬 높이 차가 너무 크면 건너뛴다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 4), 40, { tie: "next" }), n("b", rat(1, 4), rat(1, 4), 70)]), ["a"]);
    expect(r.skipped.bend).toBe(1);
  });

  it("& 사슬 높이 차 한도는 프로필(tieBendLimit)에서 읽는다", () => {
    const s = songOf([n("a", rat(0), rat(1, 4), 60, { tie: "next" }), n("b", rat(1, 4), rat(1, 4), 64)]);
    const picked = s.tracks.flatMap((tr) => tr.notes).filter((x) => x.id === "a");
    expect(planTrill(s, picked, base, MOBILE_PROFILE, newId).skipped.bend).toBe(0);
    // 트릴 끝 음(62)에서 뒤에 이어진 e(64)까지 2반음: 한도가 1이면 건너뛴다
    expect(planTrill(s, picked, base, { ...MOBILE_PROFILE, tieBendLimit: 1 }, newId).skipped.bend).toBe(1);
  });

  it("상대 음이 악기 음역 밖이라 접히면 간격이 달라지므로 건너뛴다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 4), 70)]), ["a"], { offset: -2, instrumentOf: () => "cat-harmonica" });
    expect(r.skipped.range).toBe(1);
    expect(run(songOf([n("a", rat(0), rat(1, 4), 70)]), ["a"], { offset: 2, instrumentOf: () => "cat-harmonica" }).made).toBe(1);
  });

  it("화음을 함께 고르면 같은 연주자 두 트랙에도 저마다 건다 (다른 연주자도 따로)", () => {
    const s = songOf([n("a", rat(0), rat(1, 4), 60)], [n("b", rat(0), rat(1, 4), 64)], [n("c", rat(0), rat(1, 4), 48)]);
    const r = run(s, ["a", "b", "c"]);
    expect(pitches(notesOf(r, "t1"))).toEqual([60, 62, 60, 62, 60, 62, 60, 62]);
    expect(pitches(notesOf(r, "t2"))).toEqual([64, 66, 64, 66, 64, 66, 64, 66]);
    expect(r.made).toBe(3);
  });

  it("같은 연주자 두 트랙 트릴 하나가 건너뛰어도 다른 트랙은 걸린다", () => {
    const s = songOf([n("a", rat(0), rat(1, 4), 60)], [n("b", rat(0), rat(1, 4), 127)]);
    const r = run(s, ["a", "b"]);
    expect(r.made).toBe(1);
    expect(r.skipped.range).toBe(1);
    expect(notesOf(r, "t2")).toBeUndefined();
  });

  it("잠근 트랙은 건너뛴다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 4))]), ["a"], { locked: new Set(["t1"]) });
    expect(r.changes).toEqual([]);
    expect(r.skipped.locked).toBe(1);
  });

  it("타브 줄과 v를 지키고, 실험실 표시는 본음 높이 음에만 남긴다", () => {
    const lab = { kind: "ghost", vol: 12 } as const;
    const r = run(songOf([n("a", rat(0), rat(1, 8), 60, { vol: 7, lab, made: "mk9" })]), ["a"], { stringOf: () => 3 });
    const out = notesOf(r, "t1")!;
    expect(out.every((x) => x.tabString === 3 && x.vol === 7 && x.made === undefined)).toBe(true);
    expect(out.map((x) => x.lab !== undefined)).toEqual([true, false, true, false]);
  });
});

describe("트레몰로", () => {
  it("같은 음 되풀이, 고른 화음 음은 트랙마다 모두", () => {
    const s = songOf([n("a", rat(0), rat(1, 8), 60)], [n("b", rat(0), rat(1, 8), 64)]);
    const r = run(s, ["a", "b"], { kind: "tremolo", length: rat(1, 64), tie: true });
    expect(pitches(notesOf(r, "t1"))).toEqual(Array(8).fill(60));
    expect(pitches(notesOf(r, "t2"))).toEqual(Array(8).fill(64));
    // 트레몰로는 &로 잇지 않는다 (이으면 긴 음 하나가 된다)
    expect(notesOf(r, "t1")!.every((x) => x.tie === "none")).toBe(true);
    expect(r.made).toBe(2);
  });

  it("뒤 음과 떨어진 음 사이 쉼표·다른 음은 그대로", () => {
    const s = songOf([n("x", rat(0), rat(1, 8), 55), n("a", rat(1, 4), rat(1, 8)), n("y", rat(1, 2), rat(1, 8), 67)]);
    const r = run(s, ["a"], { kind: "tremolo" });
    expect(shape(notesOf(r, "t1"))).toEqual(["55@0/1+1/8", "60@1/4+1/32", "60@9/32+1/32", "60@5/16+1/32", "60@11/32+1/32", "67@1/2+1/8"]);
  });
});

describe("전체 낮추기 자동 (트레몰로 실측 권장값)", () => {
  const { single, chord } = MOBILE_PROFILE.ornamentRepeatLower;
  const auto = { pattern: "same", depth: 5, lower: "auto" } as const;

  it("한 음은 single, 같은 연주자 화음을 함께 되풀이하면 chord만큼", () => {
    const one = run(songOf([n("a", rat(0), rat(1, 8), 60, { vol: 12 })]), ["a"], { kind: "tremolo", volume: auto });
    expect(notesOf(one, "t1")!.every((x) => x.vol === 12 - single)).toBe(true);
    const s = songOf([n("a", rat(0), rat(1, 8), 60, { vol: 12 })], [n("b", rat(0), rat(1, 8), 64, { vol: 12 })], [n("c", rat(0), rat(1, 8), 48, { vol: 12 })]);
    const r = run(s, ["a", "b", "c"], { kind: "tremolo", volume: auto });
    expect(notesOf(r, "t1")!.every((x) => x.vol === 12 - chord)).toBe(true);
    expect(notesOf(r, "t2")!.every((x) => x.vol === 12 - chord)).toBe(true);
    // 다른 연주자 음은 혼자 되풀이하는 한 음
    const other = r.changes.find((c) => c.trackId !== "t1" && c.trackId !== "t2")!;
    expect(other.notes.filter((x) => x.made === undefined && x.pitch === 48).every((x) => x.vol === 12 - single)).toBe(true);
  });

  it("건너뛴(너무 짧은) 음은 함께 되풀이하는 음으로 세지 않는다 (beta.32 최종 점검 7)", () => {
    const s = songOf([n("a", rat(0), rat(1, 1), 60, { vol: 12 })], [n("b", rat(0), rat(1, 64), 64, { vol: 12 })]);
    const r = run(s, ["a", "b"], { kind: "tremolo", volume: auto });
    expect(r.skipped.short).toBe(1);
    expect(notesOf(r, "t1")!.every((x) => x.vol === 12 - single)).toBe(true);
  });

  it("실측값은 프로필에 있고 더는 pending이 아니다", () => {
    expect(MOBILE_PROFILE.ornamentFastRate).toBe(20);
    expect(MOBILE_PROFILE.ornamentFastRateByInstrument.violin).toBeLessThan(20);
    expect(MOBILE_PROFILE.pending.map((p) => p.key)).not.toContain("ornamentFastRate");
  });
});

describe("v 모양", () => {
  const vols = (r: ReturnType<typeof run>, trackId = "t1") => (notesOf(r, trackId) ?? []).map((x) => x.vol);
  const tremolo = (options: Partial<TrillOptions>, dur = rat(1, 4), vol = 10) => run(songOf([n("a", rat(0), dur, 60, { vol })]), ["a"], { kind: "tremolo", ...options });

  it("번갈아 작게: 하나 건너 깊이만큼 낮게", () => {
    expect(vols(tremolo({ volume: { pattern: "alternate", depth: 3, lower: 0 } }))).toEqual([10, 7, 10, 7, 10, 7, 10, 7]);
  });

  it("첫 음만 세게 / 박마다 세게 (4분음표 자리에서 시작하는 음)", () => {
    expect(vols(tremolo({ volume: { pattern: "accentFirst", depth: 4, lower: 0 } }))).toEqual([10, 6, 6, 6, 6, 6, 6, 6]);
    const beat = tremolo({ length: rat(1, 16), volume: { pattern: "accentBeat", depth: 4, lower: 0 } }, rat(1, 2));
    expect(vols(beat)).toEqual([10, 6, 6, 6, 10, 6, 6, 6]);
  });

  it("점점 크게·작게: 낮은 v와 본음 v 사이를 고르게", () => {
    expect(vols(tremolo({ volume: { pattern: "crescendo", depth: 7, lower: 0 } }))).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
    expect(vols(tremolo({ volume: { pattern: "decrescendo", depth: 7, lower: 0 } }))).toEqual([10, 9, 8, 7, 6, 5, 4, 3]);
  });

  it("전체 낮추기와 v 범위 자르기", () => {
    expect(vols(tremolo({ volume: { pattern: "same", depth: 3, lower: 2 } }))).toEqual(Array(8).fill(8));
    expect(vols(tremolo({ volume: { pattern: "alternate", depth: 5, lower: 0 } }, rat(1, 8), 2))).toEqual([2, 0, 2, 0]);
  });

  it("&로 이으면 v 모양은 쓰지 않는다 (게임은 첫 음 v로만 울린다). 전체 낮추기는 쓴다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 8))]), ["a"], { tie: true, volume: { pattern: "alternate", depth: 3, lower: 1 } });
    expect(notesOf(r, "t1")!.map((x) => x.vol)).toEqual([9, 9, 9, 9]);
  });

  it("트릴에도 같은 v 모양", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 8))]), ["a"], { volume: { pattern: "alternate", depth: 2, lower: 0 } });
    expect(notesOf(r, "t1")!.map((x) => `${x.pitch}v${x.vol}`)).toEqual(["60v10", "62v8", "60v10", "62v8"]);
  });
});

describe("끊어 치기", () => {
  it("음마다 앞 절반만 소리, 뒤 절반은 쉼표 (&로 잇기는 쓰지 않음)", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 8)), n("b", rat(1, 4), rat(1, 4))]), ["a"], { kind: "trill", staccato: true, tie: true });
    expect(shape(notesOf(r, "t1"))).toEqual(["60@0/1+1/64", "62@1/32+1/64", "60@1/16+1/64", "62@3/32+1/64", "60@1/4+1/4"]);
  });

  it("트랙의 마지막 음이면 마지막 조각은 끊지 않는다 (곡 끝이 짧아지지 않게)", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 8))]), ["a"], { kind: "tremolo", staccato: true });
    expect(shape(notesOf(r, "t1"))).toEqual(["60@0/1+1/64", "60@1/32+1/64", "60@1/16+1/64", "60@3/32+1/32"]);
  });

  it("길어진 마지막 조각도 그 조각의 앞 절반을 소리 낸다", () => {
    // c4, l32 트릴, 본음으로 끝내기: 합쳐진 마지막 조각 1/16 → 소리 1/32
    const r = run(songOf([n("a", rat(0), rat(1, 4)), n("b", rat(1, 2), rat(1, 4))]), ["a"], { staccato: true, endOnMain: true });
    expect(shape(notesOf(r, "t1")).at(-2)).toBe("60@3/16+1/32");
  });

  it("절반이 게임 최단(l64)보다 짧으면 건너뛴다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 8))]), ["a"], { kind: "tremolo", staccato: true, length: rat(1, 64) });
    expect(r.made).toBe(0);
    expect(r.skipped.unwritable).toBe(1);
  });

  it("뒤 음과 &로 이어진 본음에는 쓰지 않는다", () => {
    const r = run(songOf([n("a", rat(0), rat(1, 8), 60, { tie: "next" }), n("b", rat(1, 8), rat(1, 4))]), ["a"], { kind: "tremolo", staccato: true });
    expect(r.made).toBe(0);
    expect(r.skipped.tied).toBe(1);
  });
});

describe("창 설정", () => {
  it("저장 값 읽기: 모르는 값은 기본", () => {
    expect(parseTrillChoice({ kind: "tremolo", offset: 0, length: "7", tie: 1, volumePattern: "loud", volumeDepth: 99, staccato: "y" })).toEqual({
      kind: "tremolo",
      offset: 2,
      length: "32",
      startOther: false,
      endOnMain: false,
      tie: false,
      volumePattern: "same",
      volumeDepth: 5,
      volumeLower: "auto",
      staccato: false,
    });
    // beta.29에 만든 기록(v·끊어 치기 없음)도 지금과 같은 결과로 읽힌다
    // beta.29에 만든 기록(전체 낮추기 없음)은 낮추지 않은 것으로 읽어 다시 고치기가 같은 결과로 열린다
    const old = { choice: { kind: "trill", offset: 1, length: "16", startOther: true, endOnMain: true, tie: true } };
    expect(parseTrillMade(old).choice).toMatchObject({ volumePattern: "same", volumeLower: 0, staccato: false });
    expect(parseTrillChoice({ volumeLower: "auto" }).volumeLower).toBe("auto");
    expect(parseTrillChoice({ volumeLower: 4 }).volumeLower).toBe(4);
  });

  it("상대 음 입력: 피아노롤은 0 아닌 반음 수, 타브는 본음과 다른 프렛", () => {
    expect(parseTrillInput("+1")).toBe(1);
    expect(parseTrillInput("-2")).toBe(-2);
    expect(parseTrillInput("0")).toBeUndefined();
    expect(parseTrillInput("13")).toBeUndefined();
    expect(parseTrillInput("1 2")).toBeUndefined();
    const tab = { fret: 5, maxFret: 22 };
    expect(parseTrillInput("7", tab)).toBe(2);
    expect(parseTrillInput("5", tab)).toBeUndefined();
    expect(parseTrillInput("23", tab)).toBeUndefined();
    expect(formatTrillInput(2, tab)).toBe("7");
    expect(formatTrillInput(-6, tab)).toBeUndefined();
    expect(formatTrillInput(1)).toBe("+1");
  });
});

describe("많은 음 (점검 S35: 트랙마다 한 번 정렬·한 번 넣기)", () => {
  /** 겹치지 않는 음 count개 (쉼표·&·여러 길이를 섞는다). 같은 시드면 같은 음 */
  const lineOf = (prefix: string, count: number, seed: number): Note[] => {
    let x = seed;
    const next = () => (x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const durs = [rat(1, 4), rat(1, 8), rat(3, 16), rat(1, 6), rat(1, 2), rat(1, 12)];
    const out: Note[] = [];
    let at = rat(0);
    for (let i = 0; i < count; i++) {
      const start = next() < 0.3 ? add(at, rat(1, 16)) : at;
      const dur = durs[Math.floor(next() * durs.length)]!;
      out.push(n(`${prefix}${i}`, start, dur, 48 + Math.floor(next() * 30), { vol: 1 + Math.floor(next() * 15), tie: next() < 0.3 ? "next" : "none" }));
      at = add(start, dur);
    }
    return out.reverse();
  };

  it("겹친 음이 있는 트랙이 곡에 있어(하나씩 넣기) 없어도(모아 넣기) 결과가 같다", () => {
    // 고르지 않은 다른 연주자 트랙에 겹친 음을 두면 예전처럼 본음마다 하나씩 넣는 길로 간다
    const messy = [n("z1", rat(0), rat(1, 2)), n("z2", rat(1, 4), rat(1, 2))];
    const kinds: Partial<TrillOptions>[] = [
      { kind: "tremolo" },
      { kind: "trill", tie: true, endOnMain: true },
      { kind: "trill", staccato: true, length: rat(1, 16) },
      { kind: "tremolo", volume: { pattern: "alternate", depth: 3, lower: "auto" } },
    ];
    for (let seed = 1; seed <= 12; seed++) {
      const t1 = lineOf("a", 40, seed);
      const t2 = lineOf("b", 40, seed * 7);
      const picked = [...t1, ...t2].filter((_, i) => i % 3 !== 1).map((x) => x.id);
      for (const options of kinds) {
        k = 0;
        const clean = run(songOf(t1, t2), picked, options);
        k = 0;
        const slow = run(songOf(t1, t2, messy), picked, options);
        expect(JSON.stringify(clean)).toBe(JSON.stringify(slow));
        expect(clean.made).toBeGreaterThan(0);
      }
    }
  });

  it("2000음 트레몰로도 금방 끝난다 (예전에는 본음마다 트랙 전체를 정렬·정리해 수십 초)", () => {
    const line = Array.from({ length: 2000 }, (_, i) => n(`a${i}`, rat(i, 4), rat(1, 4)));
    const t = performance.now();
    const r = run(songOf(line), line.map((x) => x.id), { kind: "tremolo" });
    expect(performance.now() - t).toBeLessThan(5000);
    expect(r.made).toBe(2000);
    expect(notesOf(r, "t1")).toHaveLength(16000);
  });
});
