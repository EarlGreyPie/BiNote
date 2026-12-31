import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE, trackInstrument } from "@mmlce/core";
import { ensembleSong } from "../e2e/fitPlanSong";
import { bestOctave, caseSong, guessMelody, instrumentKey, instrumentSlots, keySaving, soundStats, withInstruments, type SlotAdvice } from "@mmlce/mml";
import { adviseFit, boundPlan, FIT_PLAN_TARGET, fitInstruments, fitTargets, heardBy, heardRefs, joinsWith, otherTargets, parseFitTarget, planDropped, planFit, planMarks, widerCuts, type FitPlanRequest } from "../src/lib/fitPlanJob";

const song = ensembleSong(16);
const request = (extra: Partial<FitPlanRequest> = {}): FitPlanRequest => ({ song, profile: MOBILE_PROFILE, target: 12, cut: "inner", locked: [], keepHits: [], ...extra });

describe("곡 전체 계획 칸", () => {
  it("목표 단추는 프로필에서 읽고, 고른 목표는 바른 수일 때만 기억에서 읽는다", () => {
    expect(fitTargets(MOBILE_PROFILE)).toEqual([3, 6, 12, 18, 24]);
    expect([null, "18", "0", "x", "7.5", "100"].map(parseFitTarget)).toEqual([FIT_PLAN_TARGET, 18, FIT_PLAN_TARGET, FIT_PLAN_TARGET, FIT_PLAN_TARGET, FIT_PLAN_TARGET]);
  });

  it("다른 목표는 지금 목표보다 크고 음이 다 들어가는 첫 목표까지만 견준다", () => {
    const all = [3, 6, 12, 18, 24];
    expect(otherTargets(all, 6, 17)).toEqual([12, 18]);
    expect(otherTargets(all, 12, 30)).toEqual([18, 24]);
    expect(otherTargets(all, 18, 17)).toEqual([]);
  });

  it("목표에 못 닿으면 지금보다 음을 더 빼는 단계만 견준다", () => {
    expect([widerCuts("none"), widerCuts("double"), widerCuts("inner")]).toEqual([["double", "inner"], ["inner"], []]);
  });

  it("번호로만 아는 악기는 실제 악기로 연주 누락음을 센다", () => {
    const refs = heardRefs(song, { ...Object.fromEntries(song.tracks.map((t) => [t.id, trackInstrument(song, t).canonical])), v0: "piano" });
    expect(Object.values(refs)).toEqual(["piano"]);
    const open = (heard: typeof refs) => planFit(structuredClone(request({ target: 24, heard })), () => {}).voices!.open.map((p) => p.instrument);
    expect(open({})).not.toContain("violin");
    // 큰북처럼 세지 않는 악기로 들리면 자리가 없다
    expect(open(heardRefs(song, Object.fromEntries(song.tracks.map((t) => [t.id, "bass-drum"]))))).toEqual([]);
  });

  it("주선율도 실제 악기로 짐작한다: 이름이 다른 두 트랙이 같은 악기로 들리면 겹쳐 친 큰 쪽", () => {
    const [v, other] = [song.tracks.find((t) => t.id === "v0")!, song.tracks.find((t) => trackInstrument(song, t).canonical !== trackInstrument(song, song.tracks.find((x) => x.id === "v0")!).canonical)!];
    const pair = { ...song, tracks: [{ ...v, notes: v.notes.map((n) => ({ ...n, vol: 15 })) }, { ...other, notes: v.notes.map((n) => ({ ...n, id: `q${n.id}`, vol: 8 })) }] };
    const heard = heardRefs(pair, { [v.id]: "violin", [other.id]: "violin" });
    expect(guessMelody(pair, MOBILE_PROFILE)).toBeUndefined();
    expect(guessMelody(pair, MOBILE_PROFILE, { canonicalOf: heardBy(heard) })).toBe(v.id);
  });

  it("워커를 거친 결과의 음을 지금 곡의 음으로 되돌리고, 바뀌지 않은 트랙은 객체까지 그대로 둔다", () => {
    const sent = structuredClone(request());
    const plan = boundPlan(song, structuredClone(planFit(sent, () => {})));
    const own = new Set(song.tracks.flatMap((t) => t.notes));
    expect(plan.dropped).toBeGreaterThan(0);
    for (const d of planDropped(plan)) expect(own.has(d.note)).toBe(true);
    for (const m of plan.merges) for (const u of [...m.trimmed, ...m.reshaped]) for (const n of u.notes) expect(own.has(n)).toBe(true);
    expect(plan.song.tracks.find((t) => t.id === "v0")).toBe(song.tracks.find((t) => t.id === "v0"));
    const marks = planMarks(song, plan);
    expect(marks.marks!.dropped.size).toBe(planDropped(plan).length);
    expect(marks.ghosts.length).toBeGreaterThanOrEqual(marks.marks!.dropped.size);
  });

  it("바뀌는 것이 없으면 지금 곡을 그대로 돌려주고 표시도 없다", () => {
    const plan = boundPlan(song, structuredClone(planFit(request({ target: 18 }), () => {})));
    expect(plan.song).toBe(song);
    expect(planMarks(song, plan)).toEqual({ ghosts: [], marks: undefined, bands: [] });
  });
});

describe("곡 전체 계획: 악기 직접 바꾸기", () => {
  const name = (id: string) => ({ lute: "류트", harp: "하프", piano: "피아노", flute: "플루트", violin: "바이올린" })[id] ?? id;

  it("고른 악보의 악기만 바꾸고 음은 같은 객체로 둔다", () => {
    const next = withInstruments(song, { [instrumentKey("l", "lute")]: "piano" }, name);
    expect(next.players.map((p) => p.instrument.canonical)).toEqual(["piano", "piano", "piano", "violin", "bass-drum"]);
    expect(next.players.find((p) => p.id === "l")!.name).toBe("피아노");
    expect(next.tracks.every((t, i) => t.notes === song.tracks[i]!.notes)).toBe(true);
    expect(withInstruments(song, { [instrumentKey("l", "lute")]: "lute" }, name)).toBe(song);
    // 악기가 같아진 악보는 한 줄로 묶여 함께 병합할 수 있다
    expect(planFit(request({ song: next, target: 24 }), () => {}).rows.map((r) => r.players)).toEqual([["p1", "p2", "l"], ["v"], ["d"]]);
    // 다른 악기로 바꾼 악보는 줄이 나뉜다
    const apart = withInstruments(song, { [instrumentKey("p2", "piano")]: "harp" }, name);
    expect(planFit(request({ song: apart, target: 24 }), () => {}).rows.map((r) => [r.players, r.instrument])).toEqual([[["p1"], "piano"], [["p2"], "harp"], [["l"], "lute"], [["v"], "violin"], [["d"], "bass-drum"]]);
  });

  it("악기가 섞인 악보는 고른 악기의 트랙만 바꾼다", () => {
    const mixed = { ...song, tracks: song.tracks.map((t) => (t.id === "l2" ? { ...t, instrument: { canonical: "flute" } } : t)) };
    const next = withInstruments(mixed, { [instrumentKey("l", "flute")]: "violin" }, name);
    expect(next.players).toEqual(mixed.players);
    expect(next.tracks.find((t) => t.id === "l2")!.instrument!.canonical).toBe("violin");
    expect(next.tracks.find((t) => t.id === "l1")!.instrument).toBeUndefined();
  });

  it("새 악기의 음역을 벗어나는 음을 센다. 높이가 없는 타악기는 세지 않는다", () => {
    const bass = song.tracks.find((t) => t.id === "p15")!;
    const folded = (s: typeof song) => soundStats(s, MOBILE_PROFILE, s.tracks.filter((t) => t.id === "p15")).folded;
    expect(folded(song)).toBe(0);
    expect(folded(withInstruments(song, { [instrumentKey("p1", "piano")]: "flute" }, name))).toBe(bass.notes.filter((n) => n.pitch < 41).length);
    // 셀 것이 없거나 재지 않은 악기는 0이 아니라 모르는 값이다
    expect(folded(withInstruments(song, { [instrumentKey("p1", "piano")]: "bass-drum" }, name))).toBeUndefined();
    expect(folded(withInstruments(song, { [instrumentKey("p1", "piano")]: "daegeum" }, name))).toBeUndefined();
  });

  it("악보마다 악기의 옥타브와 접히는 음과 추천을 세고, 높이가 없는 타악기는 세지 않는다", () => {
    const got: SlotAdvice[] = [];
    adviseFit({ song, profile: MOBILE_PROFILE, sounding: {} }, (a) => got.push(a));
    expect(got.map((a) => a.key)).toEqual(["p1", "p2", "l", "v"].map((id) => instrumentKey(id, { p1: "piano", p2: "piano", l: "lute", v: "violin" }[id]!)));
    const slots = new Map(instrumentSlots(song, MOBILE_PROFILE).map((s) => [s.key, s]));
    for (const a of got) {
      const slot = slots.get(a.key)!;
      expect(a.rows.map((r) => r.canonical)).not.toContain("bass-drum");
      expect(a.rows.find((r) => r.canonical === slot.canonical)!.octave).toBe(0);
      expect(a.rows.find((r) => r.canonical === "daegeum")!.folded).toBeUndefined();
      expect(a.advice.length).toBeLessThanOrEqual(3);
      const now = a.rows.find((r) => r.canonical === slot.canonical)!.folded!;
      for (const id of a.advice) expect(a.rows.find((r) => r.canonical === id)!.folded!).toBeLessThanOrEqual(now);
      for (const r of a.rows) expect(r.octave).toBe(bestOctave(song, MOBILE_PROFILE, slot, r.canonical, 0));
    }
    expect(got.some((a) => a.advice.length > 0)).toBe(true);
  });

  it("옥타브까지 옮긴 곡으로 계획해도 빠지는 음은 지금 곡의 음이고, 결과에는 옮긴 높이가 들어간다", () => {
    const key = instrumentKey("p2", "piano");
    const base = caseSong(song, MOBILE_PROFILE, { semitones: 0, instruments: { [key]: "flute" }, octaves: { [key]: 1 } }, { nameOf: name })!;
    const plan = boundPlan(song, structuredClone(planFit(request({ song: base }), () => {})), base);
    const own = new Set(song.tracks.flatMap((t) => t.notes));
    const drops = planDropped(plan);
    expect(drops.some((d) => d.trackId.startsWith("p2"))).toBe(true);
    for (const d of drops) expect(own.has(d.note)).toBe(true);
    // 줄인 트랙은 음 id를 새로 받으므로 자리와 높이로 견준다
    const at = (n: { start: { n: number; d: number }; pitch: number }, by = 0) => `${n.start.n}/${n.start.d} ${n.pitch + by}`;
    const moved = new Set(song.tracks.filter((t) => t.playerId === "p2").flatMap((t) => t.notes.map((n) => at(n, 12))));
    const left = plan.song.tracks.filter((t) => t.playerId === "p2").flatMap((t) => t.notes);
    expect(left.length).toBeGreaterThan(0);
    expect(left.filter((n) => !moved.has(at(n)))).toEqual([]);
    // 바뀌는 것이 없는 계획은 악기와 옥타브만 바꾼 곡을 그대로 돌려준다
    expect(boundPlan(song, { ...plan, changed: false }, base).song).toBe(base);
  });

  it("같은 악기가 되어 함께 병합할 수 있는 악보를 찾는다. 잠근 트랙이 있으면 아니다", () => {
    const next = withInstruments(song, { [instrumentKey("l", "lute")]: "piano" }, name);
    expect(joinsWith(next, MOBILE_PROFILE, new Set(), "l", ["p1", "p2"])).toBe(true);
    expect(joinsWith(song, MOBILE_PROFILE, new Set(), "l", ["p1", "p2"])).toBe(false);
    expect(joinsWith(next, MOBILE_PROFILE, new Set(["l0"]), "l", ["p1", "p2"])).toBe(false);
  });

  it("조를 옮겨 글자 수가 3% 넘게 줄 때만, 가장 많이 주는 조를 알린다", () => {
    expect(keySaving([{ semitones: 0, chars: 1000 }, { semitones: -4, chars: 940 }, { semitones: 3, chars: 940 }, { semitones: 1, chars: 990 }])).toEqual({ semitones: 3, saved: 60 });
    expect(keySaving([{ semitones: 0, chars: 1000 }, { semitones: 2, chars: 970 }])).toBeUndefined();
    expect(keySaving([{ semitones: 2, chars: 500 }])).toBeUndefined();
  });

  it("오르골과 축음기는 고를 수 없다", () => {
    expect(fitInstruments(MOBILE_PROFILE)).not.toContain("music-box");
    expect(fitInstruments(MOBILE_PROFILE)).toContain("harp");
  });
});
