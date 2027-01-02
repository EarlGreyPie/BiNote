import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, History, gameNotes, MOBILE_PROFILE, PC_PROFILE, rat, songProfile, type Note, type Player, type Song } from "@mmlce/core";
import { canWriteExactly, parseTrackText, planTuplets, promiseGuard, restoreTuplets, restoreTupletsSong, trackEnd, songProfileChange, unwritableNotes } from "../src/index.js";

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const note = (id: string, start: [number, number], dur: [number, number], pitch = 60): Note => ({ id, start: rat(...start), dur: rat(...dur), pitch, vol: 8, tie: "none" });

/** 4분음표 c, 4분 5잇단(l20) 다섯, 8분 셋잇단(l12) 셋, 2분음표 */
function mobileSong(): Song {
  const notes: Note[] = [note("a", [0, 1], [1, 4])];
  for (let k = 0; k < 5; k++) notes.push(note(`q${k}`, [5 + k, 20], [1, 20], 62 + k));
  for (let k = 0; k < 3; k++) notes.push(note(`t${k}`, [6 + k, 12], [1, 12], 67));
  notes.push(note("z", [3, 4], [1, 2], 72));
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [piano],
    tracks: [{ id: "t1", playerId: "p1", name: "t1", color: "#000", role: "free", mute: false, solo: false, notes, spelling: {} }],
    tempo: [{ at: rat(0), bpm: 120 }],
  };
}
/** 같은 곡을 PC 글로 읽은 곡 (잇단음이 19·19·20·19·19틱 자리에 있는 PC 곡) */
function pcRead(): Song {
  const s = mobileSong();
  return { ...s, meta: { ...s.meta, profileId: "pc" }, tracks: [{ ...s.tracks[0]!, notes: [...gameNotes(s.tracks[0]!.notes, PC_PROFILE.length).notes] }] };
}
const shape = (s: Song) => [...s.tracks[0]!.notes].sort((a, b) => cmp(a.start, b.start)).map((n) => `${n.id}:${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}`);

describe("잇단음 되살리기 (PC → 모바일)", () => {
  it("틱 칸에 남은 19/384 길이는 모바일 출력이 정확히 쓸 수 없다 (곡 검사가 알릴 근거)", () => {
    expect(canWriteExactly(rat(19, 384), MOBILE_PROFILE.length)).toBe(false);
    expect(canWriteExactly(rat(20, 384), MOBILE_PROFILE.length)).toBe(true);
  });

  it("모바일 → PC → 모바일은 음이 처음 곡 그대로다 (게임 바꾸기는 음을 옮기지 않는다)", () => {
    const start = mobileSong();
    const pc = songProfileChange(start, "pc").song;
    expect(pc.tracks[0]!.notes).toBe(start.tracks[0]!.notes);
    const back = songProfileChange(pc, "mobile").song;
    expect(songProfile(back).id).toBe("mobile");
    expect(back.tracks[0]!.notes).toBe(start.tracks[0]!.notes);
    expect(restoreTuplets(back).song).toBe(back);
  });

  it("PC 글로 읽은 곡(19·19·20·19·19틱) → 모바일: 음은 그대로, 쓸 수 없는 음 검사에 걸리고 되살리면 처음 곡 (2-19)", () => {
    const pc = pcRead();
    const back = songProfileChange(pc, "mobile").song;
    expect(back.tracks[0]!.notes).toBe(pc.tracks[0]!.notes);
    expect(unwritableNotes(back.tracks[0]!, MOBILE_PROFILE.length).length).toBeGreaterThan(0);
    const r = restoreTuplets(back);
    expect(r.tracks.map((x) => x.trackId)).toEqual(["t1"]);
    expect(r.left).toBe(0);
    expect(shape(r.song)).toEqual(shape(mobileSong()));
  });

  it("틱 셈 글로 적으면 틀어지는 정확한 분수 음(잇단음 밖)은 되살리면서 바꾸지 않는다 (2-20)", () => {
    const back = songProfileChange(pcRead(), "mobile").song;
    // 되살릴 잇단음 곁에, 틱 칸 밖이지만 모바일에서는 정확히 쓸 수 있는 음 (1/5 길이)
    const odd = note("x", [2, 1], [1, 5], 50);
    const s: Song = { ...back, tracks: [{ ...back.tracks[0]!, notes: [...back.tracks[0]!.notes, odd] }] };
    const r = restoreTuplets(s);
    expect(r.tracks.map((x) => x.trackId)).toEqual(["t1"]);
    const x = r.song.tracks[0]!.notes.find((n) => n.id === "x")!;
    expect(x.start).toEqual(rat(2));
    expect(x.dur).toEqual(rat(1, 5));
    expect(shape(r.song).filter((t) => !t.startsWith("x:"))).toEqual(shape(mobileSong()));
  });

  it("되살릴 것이 없으면 곡 그대로", () => {
    const s = mobileSong();
    const r = restoreTuplets(s);
    expect(r.song).toBe(s);
    expect(r.moved).toBe(0);
  });

  it("잠근 트랙은 그대로", () => {
    const back = songProfileChange(pcRead(), "mobile").song;
    expect(restoreTuplets(back, new Set(["t1"])).song).toBe(back);
  });

});

/** 마비노기 코드를 읽은 곡의 이름표를 모바일로 바꾼 곡 (원문은 384틱 셈 그대로) */
function read(texts: readonly string[], keepText = true): Song {
  const pc: Song = {
    ...emptySong({ title: "", author: "", profileId: "pc" }),
    players: [piano],
    tempo: [{ at: rat(0), bpm: 120 }],
    tracks: texts.map((text, k) => {
      const mml = { text, count: 384 };
      const { notes } = parseTrackText(`t${k + 1}`, mml, PC_PROFILE.length);
      return { id: `t${k + 1}`, playerId: "p1", name: "", color: "#000", role: "free" as const, mute: false, solo: false, spelling: {}, notes, ...(keepText ? { mml } : {}) };
    }),
  };
  return songProfileChange(pc, "mobile").song;
}
const at = (s: Song, k: number, track = 0) => {
  const n = s.tracks[track]!.notes[k]!;
  return [`${n.start.n}/${n.start.d}`, `${n.dur.n}/${n.dur.d}`];
};
const endOf = (s: Song, k = 0) => trackEnd(s.tracks[k]!, MOBILE_PROFILE.length);

describe("길이 되살리기의 네 경우 (설계 6.3)", () => {
  it.each([true, false])("나. 모자란 만큼 뒤 쉼표가 있으면 되살리고 다음 음의 시작은 그대로 (원문 %s)", (text) => {
    const s = read(["o4l7cdefgabr64l4c"], text);
    const p = planTuplets(s);
    expect(p.runs.map((r) => [r.kind, r.division, r.pushes, r.restored])).toEqual([["rest", 7, 0, true]]);
    expect(at(p.song, 1)).toEqual(["1/7", "1/7"]);
    expect(at(p.song, 6)).toEqual(["6/7", "1/7"]);
    expect(p.song.tracks[0]!.notes[7]).toBe(s.tracks[0]!.notes[7]);
    expect(p.pushed).toBe(0);
    expect(p.left).toBe(0);
  });

  it.each([true, false])("다. 여유가 없고 쓸 수 있는 길이면 한 틱도 바꾸지 않고, 고르면 다음 쉼표까지 민다 (원문 %s)", (text) => {
    const s = read(["o4l7cdefgabl4cdr4e"], text);
    const p = planTuplets(s);
    expect(p.song).toBe(s);
    expect(p.runs.map((r) => [r.kind, r.pushes, r.can, r.restored])).toEqual([["tight", 2, true, false]]);
    const q = planTuplets(s, { choose: { [p.runs[0]!.id]: true } });
    expect(at(q.song, 7)).toEqual(["1/1", "1/4"]);
    expect(at(q.song, 8)).toEqual(["5/4", "1/4"]);
    // 쉼표가 받아 준 뒤 음은 그대로다
    expect(q.song.tracks[0]!.notes[9]).toBe(s.tracks[0]!.notes[9]);
    expect(q.pushed).toBe(2);
    expect(q.maxShift?.by).toEqual(rat(6, 384));
    expect(q.left).toBe(0);
  });

  it.each([true, false])("라. 쓸 수 없는 길이(l28 = 13틱)는 처음에는 두고, 고르면 되살린다 (원문 %s)", (text) => {
    const s = read(["o4l28cdefgabl4cr4e"], text);
    const p = planTuplets(s);
    expect(p.runs.map((r) => [r.kind, r.division, r.can])).toEqual([["stuck", 28, true]]);
    expect(p.song).toBe(s);
    expect(p.left).toBeGreaterThan(0);
    const q = planTuplets(s, { choose: { [p.runs[0]!.id]: true } });
    expect(q.left).toBe(0);
    expect(q.song.tracks[0]!.notes[8]).toBe(s.tracks[0]!.notes[8]);
  });

  it("라. 받아 줄 쉼표가 없으면 되살릴 수 없다고 알린다", () => {
    const s = read(["o4l28cdefgabl4cde"]);
    const p = planTuplets(s);
    expect(p.runs[0]).toMatchObject({ kind: "stuck", can: false });
    expect(planTuplets(s, { choose: { [p.runs[0]!.id]: true } }).song).toBe(s);
  });

  it("트랙의 마지막 묶음은 모자랐던 틱만큼 길어지고, 끝 쉼표가 있으면 끝이 그대로다", () => {
    const last = planTuplets(read(["o4l7cdefgab"]));
    expect(last.runs[0]!.kind).toBe("rest");
    expect(endOf(last.song)).toEqual(rat(1));
    const tail = read(["o4l7cdefgabr64r1t120"]);
    const p = planTuplets(tail);
    expect(p.runs[0]!.restored).toBe(true);
    expect(endOf(tail)).toEqual(rat(2));
    expect(endOf(p.song)).toEqual(rat(2));
  });

  it("쉼표가 든 잇단음도 한 묶음이다", () => {
    const p = planTuplets(read(["o4l7crcrcrcr64l4c", "o4l7cdefgarr64l4c"]));
    expect(p.runs.map((r) => r.kind)).toEqual(["rest", "rest"]);
    expect(at(p.song, 2)).toEqual(["4/7", "1/7"]);
    expect(at(p.song, 5, 1)).toEqual(["5/7", "1/7"]);
    expect(at(p.song, 6, 1)).toEqual(["1/1", "1/4"]);
  });
});

describe("길이를 짐작하지 않는 곳", () => {
  it("원문이 없으면 한 음짜리나 다 차지 않은 54틱은 건드리지 않는다", () => {
    expect(planTuplets(read(["o4l7cl4d", "o4l7cdl4r4e"], false)).runs).toEqual([]);
    // 원문이 있으면 l7로 적혀 있었다는 것을 안다
    expect(planTuplets(read(["o4l7cl4d"])).runs.map((r) => r.division)).toEqual([7]);
  });

  it("모바일에서 쓴 원문(분수 셈)은 쓴 그대로다", () => {
    const s = read(["o4c8&c64d8&d64e8&e64f8&f64g8&g64a8&a64b8&b64r64c4"]);
    const mobile: Song = { ...s, tracks: s.tracks.map((t) => ({ ...t, mml: { text: t.mml!.text } })) };
    expect(planTuplets(mobile).runs).toEqual([]);
  });

  it("원문이 곡의 음과 어긋나면 원문을 쓰지 않는다", () => {
    const s = read(["o4l7cdl4r4e"]);
    expect(planTuplets(s).runs.length).toBe(1);
    const edited: Song = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.map((n, k) => (k === 1 ? { ...n, pitch: 70 } : n)) })) };
    expect(planTuplets(edited).runs).toEqual([]);
  });

  it("마비노기 곡에서는 아무것도 하지 않는다", () => {
    const s = songProfileChange(read(["o4l7cdefgabr64l4c"]), "pc").song;
    expect(planTuplets(s)).toMatchObject({ runs: [], song: s });
  });
});

describe("트랙끼리 함께 시작하던 음은 어긋나지 않는다 (#289, #594)", () => {
  const starts = (s: Song, k: number) => s.tracks[k]!.notes.map((n) => `${n.start.n}/${n.start.d}`);
  const mabiicco = (s: Song): Song => ({ ...s, tracks: s.tracks.map((t) => ({ ...t, mmlDialect: "mabiicco" as const })) });

  it("화음이 모두 같은 잇단음이면 함께 되살린다", () => {
    const s = read(["o4l7cdefgabr64c4", "o4l7efgab>cdr64c4"]);
    const p = planTuplets(s);
    expect(p.runs.map((r) => [r.kind, r.apart, r.restored])).toEqual([["rest", false, true], ["rest", false, true]]);
    expect(starts(p.song, 0)).toEqual(starts(p.song, 1));
    expect(starts(p.song, 0)[6]).toBe("6/7");
  });

  it("한 트랙만 되살아나면 두 트랙 모두 그대로 두고, 고르면 되살린다", () => {
    // 둘째 트랙은 같은 틱 자리에 있지만 뒤에 쉼표가 없다 (처음 값은 두기)
    const s = read(["o4l7cdefgabr64c4", "o4l7efgab>cd<c4c4"]);
    const p = planTuplets(s);
    expect(p.song).toBe(s);
    expect(p.runs.map((r) => [r.kind, r.restored])).toEqual([["rest", false], ["tight", false]]);
    expect(p.runs[0]!.apart).toBe(true);
    expect(planTuplets(s, { choose: { [p.runs[0]!.id]: true } }).runs[0]!.restored).toBe(true);
  });

  it.each([true, false])("박이 틱 칸에서 밀려난 곡(한 박 95틱)은 모든 음이 틱 자리 그대로다 (마비꼬 파일 %s)", (file) => {
    const read2 = read(["c5&c20d5&d20e5&e20r4".repeat(8), "g5&g20a5&a20b5&b20r4".repeat(8), "c7d19e7f19r4".repeat(8)]);
    const s = file ? mabiicco(read2) : { ...read2, tracks: read2.tracks.slice(0, 2) };
    const p = planTuplets(s);
    expect(p.song).toBe(s);
    expect(p.runs.filter((r) => r.restored)).toEqual([]);
  });

  it("마비꼬 파일의 l7 일곱은 이어진 모양으로 찾는다", () => {
    const p = planTuplets(mabiicco(read(["o4l7cdefgabr64c4"])));
    expect(p.runs.map((r) => [r.kind, r.division, r.restored])).toEqual([["rest", 7, true]]);
  });
});

describe("되살리기 약속", () => {
  it("범위: 고른 음이 든 묶음만, 고른 트랙만 되살린다", () => {
    const s = read(["o4l7cdefgabr64l4cl7cdefgabr64", "o4l7cdefgabr64"]);
    const some = planTuplets(s, { notes: new Set([s.tracks[0]!.notes[9]!.id]) });
    expect(some.runs.length).toBe(1);
    expect(some.song.tracks[0]!.notes.slice(0, 8)).toEqual(s.tracks[0]!.notes.slice(0, 8));
    expect(some.song.tracks[1]).toBe(s.tracks[1]);
    expect(planTuplets(s, { tracks: new Set(["t2"]) }).tracks.map((t) => t.trackId)).toEqual(["t2"]);
    // 함께 시작하던 트랙이 잠겨 있으면 처음 값은 그대로 두기이고, 고르면 되살린다
    const locked = { locked: new Set(["t1"]) };
    const kept = planTuplets(s, locked);
    expect(kept.song).toBe(s);
    expect(kept.runs.map((r) => [r.trackId, r.kind, r.apart, r.restored])).toEqual([["t2", "rest", true, false]]);
    expect(planTuplets(s, { ...locked, choose: { [kept.runs[0]!.id]: true } }).tracks.map((t) => t.trackId)).toEqual(["t2"]);
  });

  it("무작위 글 500개: 기록의 검사를 지나고, 계획 밖의 음은 그대로이며, 겹치거나 빠지는 음이 없다", () => {
    let seed = 7;
    const r = (n: number) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % 65536 % n;
    let restored = 0;
    for (let k = 0; k < 500; k++) {
      let text = "o4";
      for (let g = 0; g < 2 + r(6); g++) {
        const l = [4, 8, 16, 5, 7, 9, 10, 14, 20, 28, 12][r(11)]!;
        text += `l${l}`;
        for (let i = 0; i < [1, 2, 5, 7, 9][r(5)]!; i++) text += r(7) === 0 ? "r" : "cdefgab"[r(7)]! + (r(9) === 0 ? "&" : "");
        if (r(3) === 0) text += ["r64", "r32", "r4", "r8", "r16"][r(5)]!;
      }
      text = text.replace(/&(?![a-g])/g, "");
      const s = read([text], r(2) === 0);
      const all = planTuplets(s);
      const choose = Object.fromEntries(all.runs.map((x) => [x.id, r(2) === 0 || x.kind === "fit" || x.kind === "rest"]));
      const p = planTuplets(s, { choose });
      const history = new History(s, promiseGuard);
      const next = history.run(restoreTupletsSong({ choose }));
      expect(history.refused, text).toBe(false);
      expect(next).toEqual(p.song);
      const notes = next.tracks[0]!.notes;
      expect(notes.map((n) => n.pitch).join(), text).toBe(s.tracks[0]!.notes.filter((n) => notes.some((m) => m.id === n.id)).map((n) => n.pitch).join());
      for (let i = 1; i < notes.length; i++) expect(cmp(add(notes[i - 1]!.start, notes[i - 1]!.dur), notes[i]!.start), text).toBeLessThanOrEqual(0);
      const touched = new Set(p.runs.filter((x) => x.restored).flatMap((x) => x.noteIds));
      const was = new Map(s.tracks[0]!.notes.map((n) => [n.id, n]));
      // 되살리지도 밀리지도 않은 음은 같은 객체다
      expect(notes.filter((n) => was.get(n.id) !== n && !touched.has(n.id)).length, text).toBeLessThanOrEqual(p.pushed * 4);
      expect(cmp(endOf(next), endOf(s)), text).toBeGreaterThanOrEqual(0);
      expect(p.left, text).toBeLessThanOrEqual(all.left);
      if (p.runs.some((x) => x.restored)) restored++;
    }
    expect(restored).toBeGreaterThan(100);
  });
});
