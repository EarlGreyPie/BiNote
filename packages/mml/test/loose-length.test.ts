import { describe, expect, it } from "vitest";
import { add, cmp, DEFAULT_PROFILE, emptySong, History, rat, sub, ZERO, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { gameScores, looseFixCommand, parseTrackText, planLoose, promiseGuard, unwritableSpots, type LoosePick } from "../src/index.js";

const limit = DEFAULT_PROFILE.length;
const trackOf = (id: string, notes: readonly Note[]): Track => ({ id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {} });
const songWith = (tracks: Track[], profileId = "mobile"): Song => ({ ...emptySong({ title: "", author: "", profileId }), players: [{ id: "p1", name: "p1", instrument: { canonical: "piano", program: 0 } }], tracks, tempo: [{ at: ZERO, bpm: 120 }] });
const songOf = (text: string, profileId?: string): Song => songWith([trackOf("a", parseTrackText("a", { text }).notes)], profileId);
const shape = (song: Song, k = 0) => song.tracks[k]!.notes.map((n) => `${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}`);
const left = (song: Song) => song.tracks.reduce((n, t) => n + unwritableSpots(t.notes, limit).length, 0);
const kinds = (song: Song) => planLoose(song).rows.map((r) => [r.group, r.fixes.map((f) => f.kind)]);
const picked = (song: Song, pick: LoosePick) => planLoose(song, { picks: new Map(planLoose(song).rows.map((r) => [r.id, pick])) }).after;
function random(seed: number) {
  let x = seed;
  return (n: number) => Math.floor(((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * n) % n;
}

/** 고친 곡이 지킬 것: 음 수·차례·높이·볼륨·&가 같고, 겹치지 않고, 줄의 자리에서 먼 음은 그대로 */
function keeps(before: Song, after: Song) {
  before.tracks.forEach((t, k) => {
    const now = after.tracks[k]!.notes;
    expect(now.map((n) => [n.id, n.pitch, n.vol, n.tie])).toEqual(t.notes.map((n) => [n.id, n.pitch, n.vol, n.tie]));
    let pos: Rat = ZERO;
    for (const n of now) {
      expect(cmp(n.start, pos)).toBeGreaterThanOrEqual(0);
      expect(n.dur.n).toBeGreaterThan(0);
      pos = add(n.start, n.dur);
    }
  });
}

describe("게임 밖 길이 고치기", () => {
  it("쓸 수 있는 곡과 틱 셈 곡에는 할 일이 없다", () => {
    for (const s of [songOf("c4r64r128d8c64&c128e4"), songOf("c4r128d4", "pc")]) {
      const plan = planLoose(s);
      expect(plan.rows).toEqual([]);
      expect(plan.after).toBe(s);
    }
  });

  it("옆에 쉼이 있으면 음 끝만 옮기고 시작은 모두 그대로 둔다", () => {
    const short = songOf("c128r32.d4");
    expect(kinds(short)).toEqual([["end", ["end"]]]);
    expect(shape(planLoose(short).after)).toEqual(["0/1+1/64", "7/128+1/4"]);
    // 이은 음은 마지막 토막의 끝만
    expect(shape(planLoose(songOf("c4&c128r128d4")).after).slice(0, 2)).toEqual(["0/1+1/4", "1/4+1/64"]);
    // 거리가 같으면 긴 쪽 (빈틈이 없어지는 쪽)
    const tie = songOf("c8.&c32.r128d4");
    expect(planLoose(tie).rows[0]!.fixes[0]!.most).toEqual(rat(1, 128));
  });

  it("마지막 음은 늘리기만 한다", () => {
    expect(shape(planLoose(songOf("c4d128")).after)[1]).toBe("1/4+1/64");
    expect(shape(planLoose(songOf("d4&d128")).after).length).toBe(2);
    expect(left(planLoose(songOf("d4&d128")).after)).toBe(0);
  });

  it("붙은 짧은 음은 뒤 음이나 앞 음에서 빌리고, 이어진 짧은 음은 고르게도 나눈다", () => {
    const one = songOf("e4c128d4.f4");
    expect(kinds(one)).toEqual([["start", ["next", "prev"]]]);
    expect(shape(picked(one, "next"))).toEqual(["0/1+1/4", "1/4+1/64", "17/64+47/128", "81/128+1/4"]);
    expect(shape(picked(one, "prev"))[1]).toBe("31/128+1/64");
    const run = songOf("a4c128d128e128f128g4");
    const row = planLoose(run).rows[0]!;
    expect(row.spots).toHaveLength(4);
    expect(row.fixes[0]!.kind).toBe("spread");
    expect(row.fixes[0]!.most).toEqual(rat(1, 64));
    expect(row.fixes.map((f) => f.kind)).toContain("next");
    expect(left(planLoose(run).after)).toBe(0);
  });

  it("트랙 첫머리 빈틈은 첫 음을 당기거나 늦춘다", () => {
    const s = songOf("r128c4d4");
    expect(kinds(s)).toEqual([["start", ["pull", "push"]]]);
    expect(shape(picked(s, "pull"))[0]).toBe("0/1+33/128");
    expect(shape(picked(s, "push"))[0]).toBe("1/64+31/128");
  });

  it("만든 음·높이가 다른 & 사슬·잠근 트랙은 직접 고치기로 둔다", () => {
    const slide = songOf("c128&d128&e4");
    expect(planLoose(slide).rows.every((r) => r.pick === "hand" && r.fixes.length === 0)).toBe(true);
    expect(planLoose(slide).after).toBe(slide);
    const s = songOf("c128r4d4");
    const made = songWith([trackOf("a", s.tracks[0]!.notes.map((n) => ({ ...n, made: "m1" })))]);
    expect(planLoose(made).after).toBe(made);
    const locked = planLoose(s, { locked: new Set(["a"]) });
    expect(locked.rows[0]).toMatchObject({ locked: true, pick: "hand" });
    expect(locked.after).toBe(s);
  });

  it("둘레 어디로 옮겨도 게임 길이가 안 되는 자리는 직접 고치기로 남긴다", () => {
    // 3/256만큼 어긋난 뒤 음들은 뒤를 모두 밀지 않고는 맞출 수 없다
    const plan = planLoose(songOf("c4d128.e4f4g4a4b4"));
    expect(plan.rows[0]).toMatchObject({ fixes: [], pick: "hand" });
  });

  it("고른 줄만 고치고, 고른 트랙만 본다", () => {
    const s = songWith([trackOf("a", songOf("c128r32.d4r128e4").tracks[0]!.notes), trackOf("b", parseTrackText("b", { text: "c128r4" }).notes)]);
    expect(planLoose(s, { trackIds: new Set(["b"]) }).rows).toHaveLength(1);
    const rows = planLoose(s).rows;
    const first = planLoose(s, { only: (r) => r.id === rows[0]!.id }).after;
    expect(left(first)).toBe(left(s) - rows[0]!.spots.length);
  });

  it("명령은 약속 검사를 지나고 실행 취소 한 칸으로 돌아온다", () => {
    const s = songOf("a4c128d128e128f128g4r128a4c128r8d4");
    const h = new History(s, (b, a, c) => promiseGuard(b, a, c));
    const { after } = planLoose(s);
    h.run(looseFixCommand(s, after, "고치기")!);
    expect(h.refused).toBeFalsy();
    expect(shape(h.song)).toEqual(shape(after));
    expect(gameScores(h.song, 6)[0]!.blocked).toEqual([]);
    h.undo();
    expect(shape(h.song)).toEqual(shape(s));
    expect(looseFixCommand(s, s, "")).toBeUndefined();
  });

  it("무작위 곡: 모든 고침이 음을 지키고, 고칠 수 있는 자리는 모두 없어지며, 먼 음은 움직이지 않는다", { timeout: 60_000 }, () => {
    // 1/128·1/96 칸의 곡이면 고칠 방법이 거의 늘 있다. 점 둘·5잇단을 섞은 곡은 음을 지키는지만 본다
    const grid = ["c128", "d128", "e96", "f64", "g4", "a8.", "r128", "r96", "r16", "b16", "d4&d128", "r64.", "e8&e96", "g4&g128"];
    const wild = [...grid, "c64..", "f20", "g128."];
    let rows = 0;
    let stuck = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const next = random(seed * 7919);
      const words = seed % 2 === 0 ? grid : wild;
      const s = songOf(Array.from({ length: 24 }, () => words[next(words.length)]!).join(""));
      const base = planLoose(s);
      if (words === grid) {
        rows += base.rows.length;
        stuck += base.rows.filter((r) => r.fixes.length === 0).length;
      }
      for (const pick of [undefined, "next", "prev", "spread"] as const) {
        const plan = pick ? planLoose(s, { picks: new Map(base.rows.map((r) => [r.id, pick])) }) : base;
        keeps(s, plan.after);
        if (plan.rows.every((r) => r.fixes.length > 0)) expect(left(plan.after)).toBe(0);
        if (plan.after === s) continue;
        const h = new History(s, (b, a, c) => promiseGuard(b, a, c));
        h.run(looseFixCommand(s, plan.after, "")!);
        expect(h.refused, `${seed} ${pick}`).toBeFalsy();
        // 옮긴 음은 어느 줄의 고침에 적혀 있다
        const told = new Set(plan.rows.flatMap((r) => r.fixes.find((f) => f.kind === r.pick)?.moves.map((m) => m.noteId) ?? []));
        const now = plan.after.tracks[0]!.notes;
        s.tracks[0]!.notes.forEach((n, k) => {
          if (cmp(n.start, now[k]!.start) !== 0) expect(told.has(n.id)).toBe(true);
          expect(cmp(sub(n.start, now[k]!.start), rat(1, 8))).toBeLessThanOrEqual(0);
        });
      }
    }
    expect(rows).toBeGreaterThan(100);
    expect(stuck / rows).toBeLessThan(0.02);
  });
});
