import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, MOBILE_PROFILE, rat, type Note, type Player, type Song, type TempoEvent, type Track } from "@mmlce/core";
import {
  autoSpreadSpans,
  chordsPerScore,
  distributeChords,
  distributeSong,
  findSpreadSpans,
  fitOneBook,
  gameCharCounts,
  gameTimeline,
  measureChanges,
  measureTracks,
  mergeResult,
  mergeTracksResult,
  optimizeMml,
  outgrown,
  parseTrackText,
  planBooks,
  scoresMissingTempo,
  settleMove,
  spreadResult,
  tempoMismatch,
  trackSource,
  widestLimit,
} from "../src/index.js";

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const flute: Player = { id: "p2", name: "플루트", instrument: { canonical: "flute" } };

function track(id: string, text: string, playerId = "p1"): Track {
  return { id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, spelling: {}, ...parseTrackText(id, { text }), mml: { text } };
}
/** 원문 없이 음만 있는 트랙. 음 하나의 길이는 게임이 못 쓰는 1/240 */
function stuck(id: string, playerId = "p1"): Track {
  const { mml: _mml, ...bare } = track(id, "r1c4", playerId);
  return { ...bare, notes: bare.notes.map((n) => ({ ...n, dur: rat(1, 240) })) };
}
const song = (tracks: Track[], tempo: TempoEvent[] = [{ at: rat(0), bpm: 120 }]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [piano, flute],
  tracks,
  tempo,
});
const limited = (charLimitPerScore: number) => ({ ...MOBILE_PROFILE, charLimitPerScore });
const end = (n: Note) => add(n.start, n.dur);

describe("settleMove (옮긴 곡 마무리)", () => {
  it("바뀐 트랙만 다시 쓰고, 음이 그대로인 트랙은 원문 표기까지 그대로 둔다", () => {
    const s = song([track("a", "c4 d4"), track("b", "r1 c4"), track("c", "/* 메모 */ v12 v12 c4 d4 e4")]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["b"], remove: ["a"], level: 1 });
    expect(r.kept).toBeUndefined();
    expect(r.song.tracks.map((t) => t.id)).toEqual(["b", "c"]);
    expect(r.song.tracks[1]).toBe(s.tracks[2]);
    expect(gameTimeline(r.song, MOBILE_PROFILE)).toBe(gameTimeline(s, MOBILE_PROFILE));
  });

  it("상관없는 트랙에 못 쓰는 길이가 있어도 자동 병합·병합 창·분산 창이 모두 받아들인다", () => {
    for (const player of ["p1", "p2"]) {
      const s = song([track("a", "c4"), track("b", "r1 c4 d4 e4"), stuck("u", player)]);
      const keepU = (x: Song) => expect(x.tracks.find((t) => t.id === "u")!.notes).toEqual(s.tracks[2]!.notes);
      const window = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["b"], remove: ["a"], level: 1 });
      expect(window.kept).toBeUndefined();
      expect(window.moved).toBe(1);
      keepU(window.song);
      const spans = findSpreadSpans(s, "b", ["a"]);
      const spread = spreadResult(s, MOBILE_PROFILE, "b", spans.slice(0, 1));
      expect(spread.kept).toBeUndefined();
      expect(spread.moved).toBeGreaterThan(0);
      keepU(spread.song);
    }
    // 자동 병합은 같은 소리 트랙끼리라 못 쓰는 트랙은 다른 연주자에 둔다
    const s = song([track("a", "c4"), track("b", "r1 c4 d4 e4"), stuck("u", "p2")]);
    const auto = mergeResult(s, MOBILE_PROFILE);
    expect(auto.removed).toEqual(["a"]);
  });

  it("템포를 싣던 트랙이 바뀌거나 지워져도 화면 글과 게임 글에 템포가 모두 남는다", () => {
    const tempo = [
      { at: rat(0), bpm: 100 },
      { at: rat(1, 2), bpm: 140 },
      { at: rat(3, 2), bpm: 90 },
    ];
    // a가 템포를 모두 싣고, b가 그 음을 받는다. c는 음이 그대로다
    const s = song([track("a", "t100c4d4t140e4"), track("b", "r1 c2 t90 d2"), track("c", "l1 cdc")], tempo);
    expect(scoresMissingTempo(s)).toEqual([]);
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["b"], remove: ["a"], level: 1 });
    expect(r.kept).toBeUndefined();
    expect(r.emptied).toEqual(["a"]);
    expect(r.song.tracks.find((t) => t.id === "c")).toBe(s.tracks[2]);
    expect(scoresMissingTempo(r.song)).toEqual([]);
    expect(tempoMismatch(r.song)).toEqual(tempoMismatch(s));
    expect(gameTimeline(r.song, MOBILE_PROFILE)).toBe(gameTimeline(s, MOBILE_PROFILE));
  });

  it("바뀐 트랙끼리 템포를 다시 실을 수 없으면 그 악보 전체를 다시 쓴다", () => {
    // t140 자리(1/240)를 정확히 쓸 수 있는 것은 그 자리에 음 경계가 있는 c뿐인데, 원문에는 a가 적고 있었다
    const at = rat(1, 3);
    const s = song([track("a", "l3 c t140 r r"), track("b", "r1 c1"), track("c", "l3 c d e")], [
      { at: rat(0), bpm: 120 },
      { at, bpm: 140 },
    ]);
    const a = s.tracks[0]!;
    const b = s.tracks[1]!;
    const { mml: _a, ...bareA } = a;
    const { mml: _b, ...bareB } = b;
    const long = { ...a.notes[0]!, dur: rat(1, 64) };
    const base = { ...s, tracks: [{ ...a, notes: [long], mml: { text: "c64" } }, b, s.tracks[2]!] };
    const moved = { ...base, tracks: [{ ...bareA, notes: [] }, { ...bareB, notes: [long, ...b.notes] }, s.tracks[2]!] };
    const r = settleMove(base, moved, MOBILE_PROFILE);
    expect(r.kept).toBeUndefined();
    expect(scoresMissingTempo(r.song)).toEqual([]);
    expect(gameTimeline(r.song, MOBILE_PROFILE)).toBe(gameTimeline(base, MOBILE_PROFILE));
  });

  it("음을 모두 빼고 트랙을 지워 받은 트랙이 없어도 지운 트랙의 템포를 남은 트랙이 넘겨받는다", () => {
    const s = song([track("a", "t100 c4 t140 c4"), track("b", "l4 cde")], [
      { at: rat(0), bpm: 100 },
      { at: rat(1, 4), bpm: 140 },
    ]);
    const moved = { ...s, tracks: [s.tracks[1]!] };
    const r = settleMove(s, moved, MOBILE_PROFILE, { expected: { ...s, tracks: [{ ...s.tracks[0]!, notes: [] }, s.tracks[1]!] } });
    expect(r.kept).toBeUndefined();
    expect(scoresMissingTempo(r.song)).toEqual([]);
    expect(trackSource(r.song, r.song.tracks[0]!).text).toContain("t140");
  });
});

describe("measureTracks (글자 수를 재는 곳)", () => {
  const tempo = Array.from({ length: 12 }, (_, k) => ({ at: rat(k, 4), bpm: 100 + k }));
  const s = song([track("a", "l4" + "cdef".repeat(3)), track("b", "l1ccc")], tempo);

  it("내보내기 글자 수와 같고, 템포가 든 만큼 출력기 글보다 길다", () => {
    const m = measureTracks(s, MOBILE_PROFILE);
    const game = gameCharCounts(s, chordsPerScore(s, MOBILE_PROFILE), MOBILE_PROFILE.maxChordsPerPlayer, widestLimit(MOBILE_PROFILE));
    expect(new Map([...m].map(([id, x]) => [id, x.chars]))).toEqual(game);
    expect([...m.values()].reduce((n, x) => n + x.chars, 0)).toBeGreaterThan(s.tracks.reduce((n, t) => n + optimizeMml(t.notes).text.length, 0) + 11 * 4 - 1);
    expect([...m.values()].every((x) => x.writable && x.limit === MOBILE_PROFILE.charLimitPerScore)).toBe(true);
  });

  it("못 쓰는 길이가 있는 트랙만 writable이 아니다", () => {
    const m = measureTracks(song([track("a", "c4"), stuck("u", "p2")]), MOBILE_PROFILE);
    expect([m.get("a")!.writable, m.get("u")!.writable]).toEqual([true, false]);
    expect([...measureTracks(song([track("a", "c4"), stuck("u", "p2")]), MOBILE_PROFILE, new Set(["p1"])).keys()]).toEqual(["a"]);
  });

  it("음을 고치는 창의 경고는 템포까지 센 글자 수로 넘침을 본다", () => {
    const notes = s.tracks[0]!.notes.map((n) => ({ ...n, vol: 9 }));
    const plain = optimizeMml(notes).text.length;
    const profile = limited(plain + 10);
    const r = measureChanges(s, [{ trackId: "a", notes }], profile);
    expect(r.over).toBe(true);
    expect(r.limit).toBe(plain + 10);
    const c = r.tracks.find((t) => t.trackId === "a")!;
    expect(c.after - c.before).toBe(r.delta);
  });

  it("outgrown: 새로 넘거나 권 수가 느는 트랙만", () => {
    const m = (chars: number) => new Map([["a", { chars, limit: 100, writable: true }]]);
    expect(outgrown(m(90), m(100))).toEqual([]);
    expect(outgrown(m(90), m(101))).toEqual(["a"]);
    expect(outgrown(m(110), m(190))).toEqual([]);
    expect(outgrown(m(110), m(210))).toEqual(["a"]);
  });

  it("자동 병합은 템포까지 세어 한도를 새로 넘게 되는 트랙에 음을 넣지 않는다", () => {
    const many = Array.from({ length: 24 }, (_, k) => ({ at: rat(k, 4), bpm: 100 + k }));
    // b는 앞 3마디를 쉬고, a가 그 앞을 친다. 템포는 모두 이 악보에 실린다
    const base = song([track("a", "l4cdefgab"), track("b", "r1r1r1l4" + "cdef".repeat(3))], many);
    const free = mergeResult(base, MOBILE_PROFILE);
    expect(free.removed).toEqual(["a"]);
    const merged = measureTracks(free.song, MOBILE_PROFILE).get("b")!.chars;
    const plain = optimizeMml(free.song.tracks[0]!.notes).text.length;
    expect(merged - 1).toBeGreaterThan(plain);
    // 출력기 글로는 들어가지만 템포까지 세면 한 자 넘치는 한도
    const profile = limited(merged - 1);
    const r = mergeResult(base, profile);
    expect(r.moved).toBe(0);
    expect(r.song).toBe(base);
  });
});

describe("자동 분산의 거르기와 한 권에 넣기", () => {
  /** b의 빈자리로 옮기면 b에 못 쓰는 쉼표가 생기는 곡: b의 음은 1/240만큼 비껴 시작한다 */
  const profile = limited(60);
  const busy = track("a", "l16" + "cdefgab>c<".repeat(10));

  it("받는 트랙에 못 쓰는 쉼표가 생기는 이동은 하지 않고, 나머지는 옮긴다", () => {
    const { mml: _mml, ...bare } = track("b", "c4");
    // 5마디 끝에서 1/240 뒤에 시작하는 음: 5마디 끝에 닿는 음을 옮기면 사이 쉼표가 1/240이 된다
    const b = { ...bare, notes: [{ ...bare.notes[0]!, start: rat(1201, 240), dur: rat(239, 240) }] };
    const s = song([busy, b]);
    const r = distributeChords(s, profile);
    for (const t of r.song.tracks) {
      const sorted = [...t.notes].sort((x, y) => cmp(x.start, y.start));
      for (let k = 1; k < sorted.length; k++) {
        const gap = add(sorted[k]!.start, { n: -end(sorted[k - 1]!).n, d: end(sorted[k - 1]!).d });
        expect([1, 240]).not.toEqual([gap.n, gap.d]);
      }
    }
  });

  it("옮긴 음이 받는 트랙의 쉼표 앞 &와 새로 이어지는 이동은 하지 않는다", () => {
    const b = track("b", "c4&r1r1r1r1r1");
    const s = song([track("a", "r4l16" + "cdefgab>c<".repeat(10)), b]);
    const r = distributeChords(s, profile);
    const first = r.song.tracks[1]!.notes.filter((n) => cmp(n.start, rat(1, 4)) === 0);
    expect(first).toEqual([]);
    expect(settleMove(s, r.song, profile).kept).toBeUndefined();
  });

  it("자동 분산으로 안 되면 분산 창처럼 구간째 맞바꿔 한 권에 넣고, 적용한 곡도 같다", () => {
    // 받는 트랙이 마디마다 한 음씩 쳐서 빈자리로는 조금밖에 못 옮긴다. 구간째 맞바꾸면 들어간다
    const line = "cdefgab>c<".repeat(2);
    const s = song([track("a", "l16" + line.repeat(16)), track("b", "l1" + "o3c".repeat(16))]);
    let hit: number | undefined;
    for (let limit = 170; limit < 300 && hit === undefined; limit += 5) {
      const p = limited(limit);
      if (distributeChords(s, p).over.length === 0) continue;
      const spans = autoSpreadSpans(s, p, "a", findSpreadSpans(s, "a", ["b"]));
      const by = spreadResult(s, p, "a", spans);
      if (by.moved > 0 && [...measureTracks(by.song, p).values()].every((m) => m.chars <= limit)) hit = limit;
    }
    expect(hit).toBeDefined();
    const p = limited(hit!);
    const one = fitOneBook(s, p)!;
    expect(gameTimeline(one.song, p)).toBe(gameTimeline(s, p));
    const plan = planBooks(s, p);
    expect(plan.result.needed).toBe(false);
    expect(plan.spread).toEqual({ to: 1, moved: one.moved, toBack: { count: 0, seat: 0 } });
    expect(distributeSong(p).apply(s).tracks.map((t) => t.notes)).toEqual(plan.song.tracks.map((t) => t.notes));
  });
});
