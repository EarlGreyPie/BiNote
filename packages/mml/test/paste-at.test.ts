import { describe, expect, it } from "vitest";
import { emptySong, History, rat, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { autoMapTracks, barsSpan, parseTrackText, pasteDefaults, pasteSongAt, planPasteAt, scoreEnd, type PasteAtOptions, type PasteTarget } from "../src/index.js";

const f = (r: Rat) => r.n / r.d;

/** 악보(연주자)마다 [악기, 트랙 글...] 로 곡을 만든다. 트랙 id는 t1, t2..., 악보 id는 p1, p2... */
function make(scores: readonly (readonly [string, ...string[]])[], extra: Partial<Song> = {}, prefix = ""): Song {
  const base = emptySong({ title: "", author: "", profileId: "mobile" });
  let k = 0;
  const tracks: Track[] = [];
  const players = scores.map(([canonical, ...texts], p) => {
    const id = `${prefix}p${p + 1}`;
    for (const text of texts) {
      const tid = `${prefix}t${++k}`;
      tracks.push({ id: tid, playerId: id, name: `${canonical}${k}`, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(tid, { text }).notes, spelling: {}, mml: { text } });
    }
    return { id, name: canonical, instrument: { canonical } };
  });
  return { ...base, timeSig: [{ at: rat(0), beats: 4, unit: 4 }], players, tracks, ...extra };
}

const notes = (s: Song, id: string) => s.tracks.find((t) => t.id === id)!.notes.map((n) => [f(n.start), f(n.dur), n.pitch]);
const total = (s: Song) => s.tracks.reduce((sum, t) => sum + t.notes.length, 0);

function opts(song: Song, source: Song, at: number, from: number, to: number, more: Partial<PasteAtOptions> = {}): PasteAtOptions {
  const [a] = barsSpan(song.timeSig, at, at);
  const [s, e] = barsSpan(source.timeSig, from, to);
  return { at: a, from: s, to: e, mode: "overwrite", map: autoMapTracks(song, source, s, e), tempo: true, markers: true, ...more };
}

function ok(result: ReturnType<typeof planPasteAt>) {
  if (!result.ok) throw new Error(result.problem);
  return result;
}

describe("다른 곡 이어 붙이기", () => {
  it("빈 뒤에 이어 붙이면 덮어쓰기와 끼워 넣기 결과가 같고 음 수가 원본 구간 음 수만큼 는다", () => {
    const home = make([["piano", "c1 d1", "e1 f1"]]);
    const away = make([["piano", "g1 a1", "b1 >c1"]], {}, "x");
    const over = ok(planPasteAt(home, away, opts(home, away, 3, 1, 2)));
    const ins = ok(planPasteAt(home, away, opts(home, away, 3, 1, 2, { mode: "insert" })));
    expect(total(over.song)).toBe(total(home) + 4);
    expect(notes(over.song, "t1")).toEqual([[0, 1, 60], [1, 1, 62], [2, 1, 67], [3, 1, 69]]);
    expect(notes(ins.song, "t1")).toEqual(notes(over.song, "t1"));
    expect(notes(ins.song, "t2")).toEqual(notes(over.song, "t2"));
    expect(over.stats).toMatchObject({ incoming: 4, removed: 0, cut: 0, after: 0 });
  });

  it("앞 24마디가 빈 원본과 1마디부터 쓴 원본이 같은 결과를 낸다 (S 자동)", () => {
    const home = make([["piano", "c1 d1"]]);
    const early = make([["piano", "e1 f2"]], {}, "x");
    const late = make([["piano", "r1 r1 r1 e1 f2"]], {}, "x");
    const d1 = pasteDefaults(home, early);
    const d2 = pasteDefaults(home, late);
    expect(d1).toEqual({ atBar: 3, fromBar: 1, toBar: 2 });
    expect(d2).toEqual({ atBar: 3, fromBar: 4, toBar: 5 });
    const a = ok(planPasteAt(home, early, opts(home, early, d1.atBar, d1.fromBar!, d1.toBar!)));
    const b = ok(planPasteAt(home, late, opts(home, late, d2.atBar, d2.fromBar!, d2.toBar!)));
    expect(notes(a.song, "t1")).toEqual(notes(b.song, "t1"));
    expect(notes(a.song, "t1")).toEqual([[0, 1, 60], [1, 1, 62], [2, 1, 64], [3, 0.5, 65]]);
  });

  it("덮어쓰기: 구간 안 음을 지우고 걸친 음을 자르고 &를 푼다. 미리 본 수와 실제 수가 같다", () => {
    // c2.(0~0.75) d4&d1(0.75~2) e1(2~3): 1마디부터 붙이면 c는 잘리고 d·e는 지운다. 2마디 뒤 f1은 남는다
    const home = make([["piano", "c2.d4&d1e1f1"]]);
    const away = make([["piano", "r1 a1 b1"]], {}, "x");
    const o = opts(home, away, 2, 2, 3);
    const r = ok(planPasteAt(home, away, o));
    // c2.(0~3/4)는 1(마디 2 시작)에 걸치지 않는다. d4&d1(3/4~1, 1~2)에서 앞 d4는 남고 &는 풀린다
    expect(r.song.tracks[0]!.notes.map((n) => [f(n.start), f(n.dur), n.pitch, n.tie])).toEqual([
      [0, 0.75, 60, "none"],
      [0.75, 0.25, 62, "none"],
      [1, 1, 69, "none"],
      [2, 1, 71, "none"],
      [3, 1, 65, "none"],
    ]);
    expect(r.stats).toMatchObject({ removed: 2, cut: 0, incoming: 2 });
    expect(total(r.song)).toBe(total(home) - r.stats.removed + r.stats.incoming);
    // 걸친 음은 붙일 자리에서 자른다
    const long = make([["piano", "c1. d2"]]);
    const cut = ok(planPasteAt(long, away, opts(long, away, 2, 2, 2)));
    expect(notes(cut.song, "t1")).toEqual([[0, 1, 60], [1, 1, 69]]);
    expect(cut.stats).toMatchObject({ cut: 1, removed: 1 });
  });

  it("덮어쓰기: 구간을 통째로 덮는 긴 음은 앞뒤 조각을 모두 남긴다 (구간 밖 소리를 지우지 않는다)", () => {
    // 2/4 박자: c1.(0~1.5)이 2마디(0.5~1)를 덮고 그 뒤(1~1.5)까지 울린다
    const meter = { timeSig: [{ at: rat(0), beats: 2, unit: 4 }] };
    const home = make([["piano", "c1."]], meter);
    const away = make([["piano", "r2 a2"]], meter, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 2, 2)));
    expect(r.song.tracks[0]!.notes.map((n) => [f(n.start), f(n.dur), n.pitch, n.tie])).toEqual([
      [0, 0.5, 60, "none"],
      [0.5, 0.5, 69, "none"],
      [1, 0.5, 60, "none"],
    ]);
    // 두 조각은 다른 id
    const ids = r.song.tracks[0]!.notes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(r.stats).toMatchObject({ cut: 1, removed: 0, incoming: 1 });
  });

  it("덮어쓰기: 지우거나 자른 만든 기록은 끊는다", () => {
    const home = make([["piano", "c1 d1 e1"]]);
    const track = home.tracks[0]!;
    const marked: Song = {
      ...home,
      tracks: [{ ...track, notes: track.notes.map((n): Note => ({ ...n, made: "mk1" })) }],
      made: [{ id: "mk1", tool: "trill", trackIds: ["t1"], options: {}, before: [], after: [] } as never],
    };
    const away = make([["piano", "g1"]], {}, "x");
    const r = ok(planPasteAt(marked, away, opts(marked, away, 2, 1, 1)));
    expect(r.stats.made).toBe(1);
    expect(r.song.tracks[0]!.notes.every((n) => n.made === undefined)).toBe(true);
    expect(r.song.made ?? []).toEqual([]);
  });

  it("끼워 넣기: 뒤 음·템포·박자·조표·마커가 L만큼 밀리고, 걸친 음은 둘로 나뉘어 길이 합이 같다", () => {
    const home = make([["piano", "c1 d1.e2"]], {
      tempo: [{ at: rat(0), bpm: 100 }, { at: rat(2), bpm: 80 }],
      timeSig: [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(3), beats: 3, unit: 4 }],
      keys: [{ at: rat(2), fifths: 2 }],
      markers: [{ id: "m1", at: rat(2), label: "B" }],
    });
    const away = make([["piano", "g1"]], { tempo: [{ at: rat(0), bpm: 100 }] }, "x");
    // 1.5에 걸친 d1.(1~2.5)을 1.5가 아니라 마디선 2(3마디)에서 붙인다: d는 2에서 둘로 나뉜다
    const r = ok(planPasteAt(home, away, opts(home, away, 3, 1, 1, { mode: "insert" })));
    expect(r.stats).toMatchObject({ split: 1, pushed: 1, removed: 0, cut: 0, incoming: 1 });
    expect(notes(r.song, "t1")).toEqual([[0, 1, 60], [1, 1, 62], [2, 1, 67], [3, 0.5, 62], [3.5, 0.5, 64]]);
    expect(r.song.tempo.map((e) => [f(e.at), e.bpm])).toEqual([[0, 100], [3, 80]]);
    expect(r.song.timeSig.map((e) => [f(e.at), e.beats])).toEqual([[0, 4], [4, 3]]);
    expect(r.song.keys!.map((e) => [f(e.at), e.fifths])).toEqual([[3, 2]]);
    expect(r.song.markers.map((e) => [f(e.at), e.label])).toEqual([[3, "B"]]);
    expect(total(r.song)).toBe(total(home) + 1 + 1);
  });

  it("템포: N에 원본 값을 넣고 N+L에 원래 값을 되돌린다. 같은 값이면 넣지 않는다", () => {
    const home = make([["piano", "c1 d1 e1 f1"]], { tempo: [{ at: rat(0), bpm: 120 }] });
    const slow = make([["piano", "g1 a1"]], { tempo: [{ at: rat(0), bpm: 90 }, { at: rat(1), bpm: 100 }] }, "x");
    const r = ok(planPasteAt(home, slow, opts(home, slow, 2, 1, 2)));
    expect(r.song.tempo.map((e) => [f(e.at), e.bpm])).toEqual([[0, 120], [1, 90], [2, 100], [3, 120]]);
    const same = make([["piano", "g1"]], { tempo: [{ at: rat(0), bpm: 120 }] }, "x");
    const s = ok(planPasteAt(home, same, opts(home, same, 2, 1, 1)));
    expect(s.song.tempo.map((e) => [f(e.at), e.bpm])).toEqual([[0, 120]]);
    // 덮어쓰기: 구간 안의 이 곡 템포는 빼고 끝에 원래 값
    const mid = { ...home, tempo: [{ at: rat(0), bpm: 120 }, { at: rat(2), bpm: 70 }] };
    const m = ok(planPasteAt(mid, slow, opts(mid, slow, 2, 1, 2)));
    expect(m.song.tempo.map((e) => [f(e.at), e.bpm])).toEqual([[0, 120], [1, 90], [2, 100], [3, 70]]);
    // 가져오지 않으면 그대로 두고 빠르기 차이만 알린다
    const off = ok(planPasteAt(home, slow, opts(home, slow, 2, 1, 2, { tempo: false })));
    expect(off.song.tempo).toEqual(home.tempo);
    expect(off.stats.bpm).toEqual({ source: 90, here: 120 });
  });

  it("조표도 같은 규칙: N에 원본 조표, 끝에 원래 조표. 원본에 조표가 없으면 그대로", () => {
    const home = make([["piano", "c1 d1 e1"]]);
    const away = make([["piano", "g1"]], { keys: [{ at: rat(0), fifths: 3 }] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1)));
    expect(r.song.keys!.map((e) => [f(e.at), e.fifths])).toEqual([[1, 3], [2, 0]]);
    const plain = make([["piano", "g1"]], {}, "x");
    expect(ok(planPasteAt(home, plain, opts(home, plain, 2, 1, 1))).song.keys).toBeUndefined();
  });

  it("템포 없는 MML@ 원본은 이 곡 템포를 그대로 두고 t120을 넣지 않는다", () => {
    const home = make([["piano", "c1 d1"]], { tempo: [{ at: rat(0), bpm: 90 }] });
    const away = make([["piano", "g1"]], { tempo: [], timeSig: [] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 3, 1, 1)));
    expect(r.song.tempo.map((e) => [f(e.at), e.bpm])).toEqual([[0, 90]]);
    expect(r.stats.bpm.source).toBeUndefined();
  });

  it("N이 1마디면 곡 처음 템포를 원본 값으로 바꾸고, 끼워 넣기에서는 원래 처음 값이 L 자리로 간다", () => {
    const home = make([["piano", "c1 d1"]], { tempo: [{ at: rat(0), bpm: 90 }] });
    const away = make([["piano", "g1"]], { tempo: [{ at: rat(0), bpm: 150 }] }, "x");
    const over = ok(planPasteAt(home, away, opts(home, away, 1, 1, 1)));
    expect(over.song.tempo.map((e) => [f(e.at), e.bpm])).toEqual([[0, 150], [1, 90]]);
    const ins = ok(planPasteAt(home, away, opts(home, away, 1, 1, 1, { mode: "insert" })));
    expect(ins.song.tempo.map((e) => [f(e.at), e.bpm])).toEqual([[0, 150], [1, 90]]);
    expect(notes(ins.song, "t1")).toEqual([[0, 1, 67], [1, 1, 60], [2, 1, 62]]);
  });

  it("서로 다른 박자(4/4에 3/4)를 가져오면 N에 3/4, 끝에 4/4를 넣고 셋잇단은 분수 그대로", () => {
    const home = make([["piano", "c1 d1 e1"]]);
    const away = make([["piano", "l12 ccc ddd eee"]], { timeSig: [{ at: rat(0), beats: 3, unit: 4 }] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1, { mode: "insert" })));
    expect(f(r.stats.length)).toBe(0.75);
    expect(r.song.timeSig.map((e) => [f(e.at), e.beats, e.unit])).toEqual([[0, 4, 4], [1, 3, 4], [1.75, 4, 4]]);
    const t1 = r.song.tracks[0]!.notes;
    expect(t1.filter((n) => n.dur.d === 12)).toHaveLength(9);
    expect(t1.find((n) => n.pitch === 62 && n.dur.d === 1)?.start).toEqual(rat(7, 4));
    // 6/8도 같다 (한 마디 3/4 길이)
    const six = make([["piano", "l8 cdefga"]], { timeSig: [{ at: rat(0), beats: 6, unit: 8 }] }, "x");
    const s = ok(planPasteAt(home, six, opts(home, six, 4, 1, 1)));
    expect(s.song.timeSig.map((e) => [f(e.at), e.beats, e.unit])).toEqual([[0, 4, 4], [3, 6, 8]]);
    // 박자를 가져오지 않는 덮어쓰기는 뒤 마디선이 밀린다고 알린다
    const off = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1, { tempo: false })));
    expect(off.stats.offBar).toBe(true);
    // 박자를 가져오지 않는 끼워 넣기는 이 곡 마디로 올림해 뒤 마디선을 지킨다
    const roundUp = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1, { tempo: false, mode: "insert" })));
    expect(f(roundUp.stats.length)).toBe(1);
    expect(notes(roundUp.song, "t1").at(-2)).toEqual([2, 1, 62]);
  });

  it("E 마디 끝을 넘어 울리는 음: 끼워 넣기는 L을 그 마디까지 늘리고 덮어쓰기는 원래 음을 지운다", () => {
    const home = make([["piano", "c1 d1 e1 f1"]]);
    const away = make([["piano", "g1 & g1 a1"]], {}, "x");
    // 원본 1마디만 고르면 g1&g1의 앞 g1만 오고 &는 풀린다
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 1, { mode: "insert" })));
    expect(r.song.tracks[0]!.notes.find((n) => n.pitch === 67)?.tie).toBe("none");
    const ring = make([["piano", "g1. a2"]], {}, "x");
    const ins = ok(planPasteAt(home, ring, opts(home, ring, 2, 1, 1, { mode: "insert" })));
    expect(f(ins.stats.length)).toBe(2);
    expect(notes(ins.song, "t1")).toEqual([[0, 1, 60], [1, 1.5, 67], [3, 1, 62], [4, 1, 64], [5, 1, 65]]);
    const over = ok(planPasteAt(home, ring, opts(home, ring, 2, 1, 1)));
    expect(notes(over.song, "t1")).toEqual([[0, 1, 60], [1, 1.5, 67], [2.5, 0.5, 64], [3, 1, 65]]);
    expect(over.stats).toMatchObject({ removed: 1, cut: 1 });
  });

  it("Codex: 울리는 음 때문에 L이 늘어도 고른 원본 구간 밖 템포·조표 변화는 가져오지 않는다", () => {
    const home = make([["piano", "c1 d1 e1 f1"]], { tempo: [{ at: rat(0), bpm: 120 }] });
    const ring = make([["piano", "g1. a2"]], {
      tempo: [{ at: rat(0), bpm: 120 }, { at: rat(7, 4), bpm: 80 }],
      keys: [{ at: rat(7, 4), fifths: 3 }],
    }, "x");
    const ins = ok(planPasteAt(home, ring, opts(home, ring, 2, 1, 1, { mode: "insert" })));
    expect(f(ins.stats.length)).toBe(2);
    expect(ins.song.tempo.map((e) => e.bpm)).not.toContain(80);
    expect((ins.song.keys ?? []).map((e) => e.fifths)).not.toContain(3);
  });

  it("S 앞에서 걸쳐 들어오는 원본 음은 가져오지 않고 수를 센다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "g1. a2 b1"]], {}, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 2, 3)));
    expect(r.stats).toMatchObject({ straddle: 1, incoming: 2 });
  });

  it("트랙 맞춤: 새 트랙, 새 악보, 가져오지 않음, 같은 트랙 두 번은 거절, 오르골 악보", () => {
    const home = make([["piano", "c1"], ["lute", "e1"]]);
    const away = make([["lute", "g1", "b1"], ["flute", "a1"], ["piano", "r1"]], {}, "x");
    const [s, e] = barsSpan(away.timeSig, 1, 1);
    const map = autoMapTracks(home, away, s, e);
    expect(Object.fromEntries(map)).toEqual({
      xt1: { kind: "track", trackId: "t2" },
      xt2: { kind: "newTrack", playerId: "p2" },
      xt3: { kind: "track", trackId: "t1" },
      xt4: { kind: "skip" },
    });
    const r = ok(planPasteAt(home, away, { ...opts(home, away, 2, 1, 1), map }));
    expect(r.stats).toMatchObject({ newTracks: 1, newScores: 0, incoming: 3 });
    const added = r.song.tracks.find((t) => !home.tracks.some((x) => x.id === t.id))!;
    expect(added).toMatchObject({ playerId: "p2", name: "lute2" });
    expect(r.song.tracks.map((t) => t.id)).toEqual(["t1", "t2", added.id]);
    // 플루트 트랙을 피아노 악보에 넣었으니 그 트랙 악기는 원본 그대로? (이 곡 트랙에 넣을 때는 이 곡 악기)
    expect(r.song.tracks[0]!.instrument).toBeUndefined();

    const score = new Map<string, PasteTarget>([["xt3", { kind: "newScore" }], ["xt1", { kind: "newScore" }], ["xt2", { kind: "newScore" }]]);
    const n = ok(planPasteAt(home, away, { ...opts(home, away, 2, 1, 1), map: score }));
    expect(n.stats).toMatchObject({ newScores: 2, newTracks: 3 });
    expect(n.song.players.slice(2).map((p) => p.instrument.canonical)).toEqual(["lute", "flute"]);
    expect(n.song.tracks.filter((t) => t.playerId === n.song.players[2]!.id)).toHaveLength(2);

    const twice = new Map<string, PasteTarget>([["xt1", { kind: "track", trackId: "t1" }], ["xt2", { kind: "track", trackId: "t1" }]]);
    expect(planPasteAt(home, away, { ...opts(home, away, 2, 1, 1), map: twice })).toEqual({ ok: false, problem: "duplicate-target" });
    const skip = new Map<string, PasteTarget>([["xt1", { kind: "skip" }]]);
    expect(planPasteAt(home, away, { ...opts(home, away, 2, 1, 1), map: skip })).toEqual({ ok: false, problem: "no-notes" });

    const box = make([["music-box", "c1"]]);
    const into = new Map<string, PasteTarget>([["xt3", { kind: "newTrack", playerId: "p1" }]]);
    expect(planPasteAt(box, away, { ...opts(box, away, 2, 1, 1), map: into })).toEqual({ ok: false, problem: "solo-score" });
    // 자동 맞춤은 오르골 악보에 다른 악기를 짝짓지 않는다
    expect(autoMapTracks(box, away, s, e).get("xt3")).toEqual({ kind: "newScore" });
  });

  it("새 트랙은 원본 악기가 악보와 다르면 트랙 악기로 지킨다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["flute", "a1"]], {}, "x");
    const map = new Map<string, PasteTarget>([["xt1", { kind: "newTrack", playerId: "p1" }]]);
    const r = ok(planPasteAt(home, away, { ...opts(home, away, 2, 1, 1), map }));
    expect(r.song.tracks[1]!.instrument?.canonical).toBe("flute");
  });

  it("v는 이 곡 프로필 범위로 맞추고 수를 센다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "g1"]], {}, "x");
    const loud: Song = { ...away, tracks: [{ ...away.tracks[0]!, notes: away.tracks[0]!.notes.map((n) => ({ ...n, vol: 99 })) }] };
    const r = ok(planPasteAt(home, loud, opts(home, loud, 2, 1, 1)));
    expect(r.stats.clamped).toBe(1);
    expect(r.song.tracks[0]!.notes.at(-1)!.vol).toBe(15);
  });

  it("Codex: 받는 트랙의 끝 쉼표(곡 길이)를 지킨다. 끼워 넣기는 늘린 만큼 뒤로", () => {
    const home = make([["piano", "c1r1t120"]]);
    const away = make([["piano", "g2"]], {}, "x");
    const over = ok(planPasteAt(home, away, opts(home, away, 1, 1, 1)));
    expect(notes(over.song, "t1")).toEqual([[0, 0.5, 67]]);
    expect(f(scoreEnd(over.song.tracks))).toBe(2);
    const ins = ok(planPasteAt(home, away, opts(home, away, 1, 1, 1, { mode: "insert" })));
    expect(f(scoreEnd(ins.song.tracks))).toBe(3);
    // 원문 없는 트랙도 마지막 음을 덮어 짧아지지 않는다
    const plain = { ...home, tracks: home.tracks.map(({ mml: _m, ...t }) => ({ ...t, notes: parseTrackText(t.id, { text: "c1 d1" }).notes })) };
    const tail = ok(planPasteAt(plain, away, opts(plain, away, 2, 1, 1)));
    expect(f(scoreEnd(tail.song.tracks))).toBe(2);
  });

  it("Codex: 범위 메모는 끝도 같은 만큼 옮기고 고른 구간 끝에서 자른다", () => {
    const home = make([["piano", "c1 d1 e1 f1"]]);
    const memo = (id: string, at: Rat, end: Rat) => ({ id, at, end, label: id, kind: "memo" as const });
    const away = make([["piano", "g1 a1"]], { markers: [memo("a", rat(1, 4), rat(3, 4)), memo("b", rat(1, 2), rat(2))] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 5, 1, 1)));
    expect(r.song.markers.map((m) => [m.label, f(m.at), m.end && f(m.end)])).toEqual([["a", 4.25, 4.75], ["b", 4.5, 5]]);
  });

  it("마커는 새 id로 옮기고 같은 자리 같은 이름은 또 넣지 않는다", () => {
    const home = make([["piano", "c1"]], { markers: [{ id: "m1", at: rat(1), label: "B" }] });
    const away = make([["piano", "g1 a1"]], { markers: [{ id: "m1", at: rat(0), label: "B" }, { id: "m2", at: rat(1), label: "C", extras: { x: 1 } }] }, "x");
    const r = ok(planPasteAt(home, away, opts(home, away, 2, 1, 2)));
    expect(r.song.markers.map((m) => [m.id, f(m.at), m.label])).toEqual([["m1", 1, "B"], ["m2", 2, "C"]]);
    expect(r.song.markers[1]!.extras).toEqual({ x: 1 });
    // 복제된 마커는 나눌 자리 표시를 뗀다
    const cut = { ...away, markers: away.markers.map((m) => ({ ...m, cut: true as const, pause: true as const })) };
    expect(ok(planPasteAt(home, cut, opts(home, cut, 2, 1, 2))).song.markers.every((m) => m.cut === undefined && m.pause === undefined)).toBe(true);
    const none = ok(planPasteAt(home, away, opts(home, away, 2, 1, 2, { markers: false })));
    expect(none.song.markers).toEqual(home.markers);
  });

  it("실행 취소와 다시 실행 뒤 곡이 정확히 같고 새 악보의 타브 튜닝이 돌아온다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["guitar", "e1"]], {}, "x");
    const tabbed: Song = { ...away, players: [{ ...away.players[0]!, tab: { tuning: "drop-d", capo: 2 } }] };
    const map = new Map<string, PasteTarget>([["xt1", { kind: "newScore" }]]);
    const history = new History(home);
    const after = history.run(pasteSongAt(tabbed, { ...opts(home, tabbed, 2, 1, 1), map }));
    expect(after.players[1]!.tab).toEqual({ tuning: "drop-d", capo: 2 });
    expect(history.undo()).toEqual(home);
    const again = history.redo();
    expect(again).toEqual(after);
    expect(again.players[1]!.tab).toEqual({ tuning: "drop-d", capo: 2 });
  });

  it("검사가 거절하면 곡이 그대로다", () => {
    const home = make([["piano", "c1"]]);
    const away = make([["piano", "g1"]], {}, "x");
    const history = new History(home, () => false);
    expect(history.run(pasteSongAt(away, opts(home, away, 2, 1, 1)))).toBe(home);
    expect(history.refused).toBe(true);
  });

  it("뒤에 음이 있는지와 뒤 템포·마커가 있는지를 알린다", () => {
    const home = make([["piano", "c1 d1 e1"]], { markers: [{ id: "m1", at: rat(3), label: "끝" }] });
    const away = make([["piano", "g1"]], {}, "x");
    expect(ok(planPasteAt(home, away, opts(home, away, 2, 1, 1))).stats).toMatchObject({ after: 2, afterEvents: true });
    expect(ok(planPasteAt(home, away, opts(home, away, 4, 1, 1))).stats).toMatchObject({ after: 0, afterEvents: true });
    expect(ok(planPasteAt(home, away, opts(home, away, 5, 1, 1))).stats).toMatchObject({ after: 0, afterEvents: false });
  });
});
