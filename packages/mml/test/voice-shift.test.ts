import { describe, expect, it } from "vitest";
import { add, cmp, MOBILE_PROFILE, rat, sub, tempoClock, toFloat, type GameProfile, type Note, type Song } from "@mmlce/core";
import { guessMelody, measureTracks, planVoiceShift, voiceDrops, voiceShiftCommand, type VoiceShiftOptions } from "../src/index.js";
import { crowded, player, song, track } from "./voice-songs.js";

const LEAD = MOBILE_PROFILE.voiceLimit!.leadMs;
const CHORD = ["o5d", "o5d+", "o5e", "o5f", "o5f+", "o5g+", "o5a"];
/** 바이올린 9트랙이 쉼표 뒤 한 순간에 함께 치는 곡: 주선율과 보강 선율, 화음 7개 */
const full = (lead = "r4", tail = "") =>
  song(
    [track("m", "p1", `v15${lead}o5g4${tail}`), track("s", "p1", `v12${lead}o5g4${tail}`), ...CHORD.map((p, k) => track(`c${k}`, k < 4 ? "p2" : "p3", `v8${lead}${p}4${tail}`))],
    [player("p1"), player("p2"), player("p3")],
  );
const plan = (s: Song, options: Partial<VoiceShiftOptions> = {}, profile: GameProfile = MOBILE_PROFILE) => planVoiceShift(s, profile, { melody: new Set(["m"]), ...options });
const notesOf = (s: Song, id: string): readonly Note[] => s.tracks.find((t) => t.id === id)!.notes;
const drops = (s: Song) => voiceDrops(s, MOBILE_PROFILE).filter((p) => p.level === "drop");

describe("주선율 먼저 시작 (틱밀기)", () => {
  it("넘친 자리의 악구를 보강 선율과 함께 밀고, 반주는 제자리에 둔다", () => {
    const s = full();
    expect(drops(s)[0]!.notes.some((n) => n.trackId === "m")).toBe(true);
    const p = plan(s);
    expect(p.shifts).toHaveLength(1);
    const { by, ms, trackIds, heads } = p.shifts[0]!;
    expect(trackIds).toEqual(["m", "s"]);
    expect(heads).toHaveLength(2);
    expect(ms).toBeGreaterThanOrEqual(LEAD);
    for (const id of ["m", "s"]) expect(notesOf(p.after, id)[0]!.start).toEqual(sub(rat(1, 4), by));
    for (const id of ["c0", "c6"]) expect(notesOf(p.after, id)).toEqual(notesOf(s, id));
    // 누가 빠지는지만 바뀐다. 빠지는 음 수는 그대로다
    expect(drops(p.after).map((x) => x.count)).toEqual([1]);
    expect(drops(p.after)[0]!.notes.every((n) => n.trackId.startsWith("c"))).toBe(true);
    expect(p.risk).toEqual({ before: { melody: 1, support: 1 }, after: { melody: 0, support: 0 } });
    expect(p.apart).toBe(0);
  });

  it("앞 쉼표가 없으면 악구는 밀지 않고, 트랙 전체는 첫 음을 줄여 민다", () => {
    const s = full("o5b4r4");
    // 첫 음도 겹쳐 있지만 쉼표가 앞에 없다
    const first = plan(s);
    expect(first.shifts.flatMap((x) => x.places).every((x) => x.at.n > 0)).toBe(true);
    const p = plan(s, { unit: "track" });
    const by = p.shifts[0]!.by;
    const [a, b] = notesOf(p.after, "m");
    expect([a!.start, a!.dur, b!.start]).toEqual([rat(0), sub(rat(1, 4), by), sub(rat(1, 2), by)]);
  });

  it("곡 맨 앞의 소리 나지 않는 음은 짧아지고, 음수 자리로 가지 않는다", () => {
    const s = full("v0o5c4v15");
    for (const unit of ["phrase", "track"] as const) {
      const p = plan(s, { unit });
      expect(p.shifts).toHaveLength(1);
      const [quiet, loud] = notesOf(p.after, "m");
      expect(quiet!.start).toEqual(rat(0));
      expect(add(quiet!.start, quiet!.dur)).toEqual(loud!.start);
      expect(measureTracks(p.after, MOBILE_PROFILE).get("m")!.writable).toBe(true);
    }
  });

  it("쉼표가 짧거나, 잠겼거나, 글자 수가 넘치면 밀지 않고 이유마다 센다", () => {
    expect(plan(full("o5b4r64"))).toMatchObject({ shifts: [], skipped: { rest: expect.any(Number) } });
    expect(plan(full("o5b4r64")).skipped.rest).toBeGreaterThan(0);
    expect(plan(full(), { locked: new Set(["s"]) })).toMatchObject({ shifts: [], skipped: { blocked: 1 } });
    const s = full();
    const chars = measureTracks(s, MOBILE_PROFILE).get("m")!.chars;
    expect(plan(s, {}, { ...MOBILE_PROFILE, charLimitPerScore: chars })).toMatchObject({ shifts: [], after: s, skipped: { limit: 1 } });
  });

  it("정한 마디 밖은 밀지 않고, 주선율이 없거나 마비노기면 아무것도 하지 않는다", () => {
    const s = full();
    expect(plan(s, { within: () => false }).shifts).toEqual([]);
    expect(plan(s, { unit: "track", within: (_, at) => at.n > 0 && cmp(at, rat(1, 2)) < 0 }).shifts).toHaveLength(1);
    // 앞의 소리 나지 않는 음은 짧아지므로, 그 음이 범위 밖이면 밀지 않는다
    const quiet = full("v0o5c4v15");
    expect(plan(quiet, { within: (_, at) => at.n > 0 })).toMatchObject({ shifts: [], after: quiet, skipped: { blocked: 1 } });
    expect(plan(s, { melody: new Set() }).after).toBe(s);
    expect(plan(s, {}, { ...MOBILE_PROFILE, voiceLimit: null } as GameProfile).after).toBe(s);
  });

  it("만든 기록의 음을 일부만 옮기지 않는다", () => {
    const s = full();
    const made = { ...s, tracks: s.tracks.map((t) => (t.id === "m" || t.id === "c0" ? { ...t, notes: t.notes.map((n) => ({ ...n, made: "x" })) } : t)) } as Song;
    expect(plan(made)).toMatchObject({ shifts: [], skipped: { blocked: 1 } });
    const q = full("v0o5c4v15");
    const quiet = { ...q, tracks: q.tracks.map((t) => (t.id === "m" || t.id === "c0" ? { ...t, notes: t.notes.map((n, k) => (k === 0 ? { ...n, made: "x" } : n)) } : t)) } as Song;
    expect(plan(quiet)).toMatchObject({ shifts: [], skipped: { blocked: 1 } });
  });

  it("실행 취소 한 칸이고, 곡이 바뀌었으면 다시 계획한다", () => {
    const s = full();
    const p = plan(s);
    const command = voiceShiftCommand(p, (now) => plan(now));
    expect(command.apply(s)).toBe(p.after);
    expect(command.invert(s).apply(p.after)).toEqual(s);
    expect(command.apply({ ...s, title: "x" } as Song).tracks).toEqual(p.after.tracks);
  });

  it.each(Array.from({ length: 40 }, (_, k) => k + 1))("무작위 곡 %i: 음과 악보 끝을 지키고, 겹치지 않고, 나빠지지 않는다", (seed) => {
    const s = crowded(seed);
    const melody = new Set([guessMelody(s, MOBILE_PROFILE) ?? s.tracks[0]!.id]);
    const was = measureTracks(s, MOBILE_PROFILE);
    for (const unit of ["phrase", "track"] as const) {
      for (const near of [false, true]) {
        const p = planVoiceShift(s, MOBILE_PROFILE, { unit, near, melody });
        const now = measureTracks(p.after, MOBILE_PROFILE);
        const seconds = tempoClock(s.tempo);
        for (const t of p.after.tracks) {
          const before = new Map(notesOf(s, t.id).map((n) => [n.id, n]));
          const loud = [...before.values()].filter((n) => n.vol > 0);
          expect(t.notes.filter((n) => before.has(n.id) && n.vol > 0)).toHaveLength(loud.length);
          const list = [...t.notes].sort((a, b) => cmp(a.start, b.start));
          list.forEach((n, i) => {
            expect(n.start.n).toBeGreaterThanOrEqual(0);
            if (i > 0) expect(cmp(add(list[i - 1]!.start, list[i - 1]!.dur), n.start)).toBeLessThanOrEqual(0);
          });
          if (was.get(t.id)!.chars <= MOBILE_PROFILE.charLimitPerScore) expect(now.get(t.id)!.chars).toBeLessThanOrEqual(MOBILE_PROFILE.charLimitPerScore);
        }
        for (const x of p.shifts) for (const place of x.places) if (toFloat(place.at) > toFloat(x.by)) expect((seconds(place.at) - seconds(sub(place.at, x.by))) * 1000).toBeGreaterThanOrEqual(LEAD - 1e-6);
        expect(p.risk.after.melody).toBeLessThanOrEqual(p.risk.before.melody);
        // 아슬아슬한 자리가 준 대신 빠지는 주선율이 늘지 않는다. 트랙 순으로 셌을 때 실제로 빠지는 수도 늘지 않는다
        const lostMelody = (x: Song, pick: "notes" | "dropped") => drops(x).reduce((n, y) => n + y[pick].filter((v) => melody.has(v.trackId)).length, 0);
        for (const pick of ["notes", "dropped"] as const) expect(lostMelody(p.after, pick), pick).toBeLessThanOrEqual(lostMelody(s, pick));
        const lost = (x: Song) => drops(x).reduce((n, y) => n + y.count, 0);
        expect(lost(p.after)).toBeLessThanOrEqual(lost(s));
        if (p.shifts.length === 0) expect(p.after).toBe(s);
      }
    }
  });
});
