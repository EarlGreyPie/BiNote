import { describe, expect, it } from "vitest";
import {
  add, cmp, DRUM_CELLS, drumCellsFor, drumPitchOf, drumPlace, drumSteps, EMPTY_DRUM_PATTERN, emptySong, eq, fillDrumRow, gameLengths, History, levelDrumPattern, meterMap, PC_PROFILE, rat, readDrumPattern,
  setDrumCell, setDrumHit, songProfile, sub, toFloat, DRUM_KIT_LANES, type DrumLevel, type DrumPart, type DrumPattern, type Note, type Rat, type Song, type TimeSigEvent, type Track,
} from "@mmlce/core";
import { drumBarsThatFit, drumBoard, drumChars, drumLoop, firstDrumTrack, measureTracks, parseMml, parseTrackText, planDrumPattern, scoreEnd, textMatches, type DrumPlanOptions, type GoodDrumPlan } from "../src/index.js";

// 드럼 무늬 넣기 (실험실 drumPattern): 무늬 펼치기, 트랙 나누기, 넣기. 무늬는 시험용으로 새로 지었다

const at = (n: number, d = 1) => rat(n, d);
const LENGTHS = PC_PROFILE.length;
function make(texts: readonly string[], extra: Partial<Song> = {}): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "pc" }),
    timeSig: [{ at: at(0), beats: 4, unit: 4 }],
    tempo: [{ at: at(0), bpm: 120 }],
    players: [{ id: "p1", name: "드럼", instrument: { canonical: "drum" } }],
    tracks: texts.map((text, k): Track => track(`t${k + 1}`, "p1", text)),
    ...extra,
  };
}
const track = (id: string, playerId: string, text: string, more: Partial<Track> = {}): Track => ({ id, playerId, name: id, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }, LENGTHS).notes, spelling: {}, ...more });
/** "x..o" 같은 글로 무늬를 만든다 (x 중, o 약, X 강). 줄 이름 뒤에 :8, :8t로 칸 길이. |로 둘째 마디 */
function pat(rows: Readonly<Record<string, string>>, bars: 1 | 2 = 1): DrumPattern {
  const level: Record<string, DrumLevel> = { x: "mid", o: "soft", X: "strong" };
  return {
    bars,
    rows: Object.fromEntries(Object.entries(rows).map(([key, text]) => {
      const [part, cell = "16"] = key.split(":");
      const step = { "16": at(1, 16), "8": at(1, 8), "8t": at(1, 12) }[cell]!;
      const hits = text.split("|").flatMap((bar, b) => [...bar].flatMap((c, k) => (level[c] ? [{ bar: b as 0 | 1, at: at(step.n * k, step.d), level: level[c] }] : [])));
      return [part!, { cell: cell as "16", hits }];
    })),
  };
}
const options = (pattern: DrumPattern, o: Partial<DrumPlanOptions> = {}): DrumPlanOptions => ({ at: at(0), trackId: "t1", pattern, bars: 1, length: "next", clear: "all", locked: new Set(), ...o });
function good(song: Song, pattern: DrumPattern, o: Partial<DrumPlanOptions> = {}): GoodDrumPlan {
  const r = planDrumPattern(song, options(pattern, o));
  if (!r.ok) throw new Error(r.problem);
  return r;
}
const show = (notes: readonly Note[]) => notes.map((n) => `${n.pitch}@${toFloat(n.start) * 16}+${toFloat(n.dur) * 16}v${n.vol}${n.tie === "next" ? "&" : ""}`);
const notesOf = (song: Song, id: string) => song.tracks.find((t) => t.id === id)!.notes;
const starts = (song: Song, part: DrumPart) => song.tracks.flatMap((t) => t.notes.filter((n) => n.pitch === drumPitchOf(part)).map((n) => toFloat(n.start) * 16)).sort((a, b) => a - b);
const endOf = (n: Note) => add(n.start, n.dur);

/** 넣은 결과가 지켜야 할 것: 치는 자리, 겹치지 않음, 적을 수 있는 길이, & 없음, 구간 밖 음과 악보 끝, 글로 다시 읽기, 실행 취소 */
function check(song: Song, done: GoodDrumPlan, wanted: ReadonlyMap<string, readonly number[]> | undefined, label: string) {
  const { from, to } = done.place;
  const values = gameLengths(LENGTHS).map((l) => l.value);
  const fresh = new Set(done.plan.incoming.flatMap((x) => x.notes.map((n) => n.id)));
  for (const t of done.plan.song.tracks) {
    const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    sorted.forEach((n, k) => {
      if (k > 0) expect(cmp(endOf(sorted[k - 1]!), n.start), `${label} 겹침`).toBeLessThanOrEqual(0);
      if (!fresh.has(n.id)) return;
      expect(n.tie, label).toBe("none");
      expect(values.some((v) => eq(v, n.dur)), `${label} 길이 ${n.dur.n}/${n.dur.d}`).toBe(true);
      expect(cmp(endOf(n), to), label).toBeLessThanOrEqual(0);
    });
    const was = song.tracks.find((x) => x.id === t.id);
    if (was) {
      // 구간 밖에서 울리는 자리 (걸친 음은 밖의 조각만)
      const out = (list: readonly Note[]) => list.flatMap((n) => [[n.start, cmp(endOf(n), from) < 0 ? endOf(n) : from], [cmp(n.start, to) > 0 ? n.start : to, endOf(n)]].flatMap(([a, b]) => (cmp(a!, b!) < 0 ? [`${n.pitch}@${toFloat(a!)}-${toFloat(b!)}v${n.vol}`] : [])));
      expect(out(t.notes), label).toEqual(out(was.notes));
    }
  }
  expect(cmp(scoreEnd(done.plan.song.tracks, undefined, LENGTHS), scoreEnd(song.tracks, undefined, LENGTHS)), `${label} 악보 끝`).toBeGreaterThanOrEqual(0);
  if (wanted) for (const [part, list] of wanted) expect(starts({ ...done.plan.song, tracks: done.plan.song.tracks.map((t) => ({ ...t, notes: t.notes.filter((n) => fresh.has(n.id)) })) }, part as DrumPart), `${label} ${part}`).toEqual(list);
  for (const [id, m] of measureTracks(done.plan.song, PC_PROFILE)) {
    expect(m.writable, label).toBe(true);
    const read = parseMml(m.text, { lengths: LENGTHS }).notes;
    expect(textMatches(read, notesOf(done.plan.song, id), LENGTHS), `${label} 다시 읽기`).toBe(true);
  }
  const history = new History(song);
  history.run(done.plan.command("드럼 무늬 넣기"));
  expect(history.song.tracks.map((t) => show(t.notes)), label).toEqual(done.plan.song.tracks.map((t) => show(t.notes)));
  history.undo();
  expect(history.song, `${label} 실행 취소`).toEqual(song);
}

const HAT8 = "x.x.x.x.x.x.x.x.";
const BEAT = pat({ "closed-hat": HAT8, snare: "....X.......X...", bass: "x.......x.x....." });

describe("무늬 펼치기와 음 길이", () => {
  it("흔한 무늬: 겹치지 않는 소리는 한 트랙, 글자 수가 많은 쪽이 한도가 큰 자리", () => {
    const song = make(["", "", ""]);
    const done = good(song, BEAT, { bars: 2 });
    expect(show(notesOf(done.plan.song, "t2"))[0]).toBe("57@0+2v11");
    expect(show(notesOf(done.plan.song, "t1")).slice(0, 5)).toEqual(["41@0+4v11", "45@4+4v15", "41@8+2v11", "41@10+2v11", "45@12+4v15"]);
    expect([...done.parts].sort()).toEqual([["t1", ["snare", "bass"]], ["t2", ["closed-hat"]]]);
    check(song, done, new Map([["bass", [0, 8, 10, 16, 24, 26]], ["snare", [4, 12, 20, 28]]]), "흔한 무늬");
  });
  it("한 길이로 적을 수 없는 틈은 가장 긴 길이와 쉼표로 적고 &를 쓰지 않는다", () => {
    const done = good(make([""]), pat({ snare: "x....x......x..." }));
    expect(show(notesOf(done.plan.song, "t1"))).toEqual(["45@0+4v11", "45@5+6v11", "45@12+4v11"]);
  });
  it("한 칸: 칸 길이만큼만. 셋잇단과 16분이 가까우면 다음 소리 앞에서 멈춘다", () => {
    const done = good(make([""]), pat({ "ride:8t": "x...........", bass: ".x.............." }), { length: "cell" });
    expect(notesOf(done.plan.song, "t1").map((n) => `${n.pitch}@${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}`)).toEqual(["64@0/1+1/16", "41@1/16+1/16"]);
  });
  it("전달받은 표의 글자 수 (4/4 64마디, 템포 글자 빼고)", () => {
    const chars = (pattern: DrumPattern, length: "next" | "cell") => {
      const song = make([""], { tempo: [] });
      return drumChars(song, good(song, pattern, { bars: 64, length }))[0]!.after;
    };
    expect(chars(pat({ "closed-hat": HAT8 }), "next")).toBe(518);
    expect(chars(pat({ "closed-hat": HAT8 }), "cell")).toBe(1030);
    expect(chars(pat({ "closed-hat": "X.x.X.x.X.x.X.x." }), "next")).toBe(2051);
    expect(chars(pat({ "closed-hat": "x".repeat(16) }), "cell")).toBe(1031);
    expect(chars(pat({ "closed-hat": "XxxxXxxxXxxxXxxx" }), "cell")).toBe(2564);
  });
  it("2마디 무늬에 홀수 마디면 마지막은 첫 마디", () => {
    const done = good(make([""]), pat({ bass: "x...............|........x......." }, 2), { bars: 3 });
    expect(starts(done.plan.song, "bass")).toEqual([0, 24, 32]);
  });
});

describe("칸 켜고 끄기", () => {
  const room = { length: at(1), lanes: DRUM_KIT_LANES.map((l) => l.id), voices: 3 };
  it("같은 시각의 네 번째 소리는 켜지지 않는다. 칸 길이가 달라도 같은 자리면 같은 시각이다", () => {
    const three = pat({ crash: "x", "closed-hat:8t": "x..x", "bass:8": "x.x" });
    expect(setDrumHit(three, "snare", 0, at(0), "mid", room)).toBeUndefined();
    expect(setDrumHit(three, "bass", 0, at(0), "strong", room)?.rows["bass"]?.hits.find((h) => h.at.n === 0)?.level).toBe("strong");
    // 셋잇단의 넷째 칸과 8분의 셋째 칸은 둘 다 둘째 박
    const two = { ...room, voices: 2 };
    expect(setDrumHit(three, "snare", 0, at(1, 4), "mid", two)).toBeUndefined();
    expect(setDrumHit(three, "snare", 0, at(1, 8), "mid", two)).toBeDefined();
    expect(setDrumHit(three, "crash", 0, at(0), undefined, room)?.rows["crash"]?.hits).toEqual([]);
  });
  it("채우기는 한도에 걸린 칸을 건너뛰고 센다", () => {
    const full = pat({ crash: "x", ride: "x", bass: "x" });
    const { pattern, skipped } = fillDrumRow(full, "closed-hat", 2, "mid", room);
    expect([pattern.rows["closed-hat"]!.hits.length, skipped]).toEqual([7, 1]);
    expect(fillDrumRow(EMPTY_DRUM_PATTERN, "snare", [at(0), at(3, 8)], "mid", { ...room, length: at(3, 4) }).pattern.rows["snare"]!.hits.map((h) => h.at)).toEqual([at(0), at(3, 8)]);
  });
  it("칸 길이를 바꾸면 자리가 맞지 않는 칸만 꺼진다. 1마디로 줄인 둘째 마디의 칸은 남는다", () => {
    expect(setDrumCell(pat({ snare: "xx..x" }), "snare", "8t", at(1))).toMatchObject({ dropped: 1 });
    const two = pat({ bass: "x|x" }, 2);
    const one = fillDrumRow({ ...two, bars: 1 }, "bass", 4, "mid", room).pattern;
    expect({ ...one, bars: 2 }.rows["bass"]!.hits.filter((h) => h.bar === 1)).toHaveLength(1);
  });
  it("저장 칸을 다시 읽으면 같고, 깨진 값은 버린다", () => {
    const p = pat({ "ride:8t": "xoX", bass: "x|.o" }, 2);
    expect(readDrumPattern(JSON.parse(JSON.stringify(p)))).toEqual(p);
    for (const bad of [null, 3, {}, { rows: [] }, { rows: { bass: null, snare: { cell: "x", hits: [null, { bar: 0, at: { n: 1, d: 0 }, level: "mid" }, { bar: 5, at: at(0), level: "mid" }, { bar: 0, at: at(1, 7), level: "mid" }] } } }]) {
      expect(Object.values(readDrumPattern(bad).rows).flatMap((r) => r.hits)).toEqual([]);
    }
  });
});

describe("넣을 곳", () => {
  const sig = (n: number, beats: number, unit: number, more: Partial<TimeSigEvent> = {}): TimeSigEvent => ({ at: at(n, 16), beats, unit, ...more });
  it("못갖춘마디면 다음 마디부터", () => {
    const place = drumPlace(meterMap([sig(0, 1, 4, { pickup: true }), sig(4, 3, 4)]), at(1, 8), 2);
    expect(place).toMatchObject({ afterPickup: true, bars: 2, from: at(1, 4), to: at(7, 4) });
  });
  it("박자가 바뀌거나 마디 가운데서 끊긴 짧은 마디 앞에서 멈춘다", () => {
    const meters = meterMap([sig(0, 4, 4), sig(40, 3, 4)]);
    expect(drumPlace(meters, at(1, 2), 8)).toMatchObject({ bars: 2, to: at(2), stop: { number: 3 } });
    // 짧은 마디에서 시작하면 그 마디 하나만
    const short = drumPlace(meters, at(2), 8);
    expect([short.bars, short.to, short.stop?.sig.beats]).toEqual([1, at(5, 2), 3]);
  });
  it("마디가 어느 칸으로도 나누어떨어지지 않으면 넣지 않는다", () => {
    const song = make([""], { timeSig: [sig(0, 21, 32)] });
    expect(planDrumPattern(song, options(BEAT))).toMatchObject({ ok: false, problem: "meter" });
  });
});

describe("이 구간에 있던 드럼", () => {
  const full = () => make(["l16v11" + "o2a".repeat(48), "l16v9" + "o2f".repeat(48), "l1o4crc"]);
  it("마지막 칸이 비어도 마디 끝까지 지우고, 앞뒤 마디는 그대로다", () => {
    const song = full();
    const done = good(song, pat({ snare: "....x....x......" }), { at: at(5, 4), length: "cell" });
    expect(starts(done.plan.song, "snare").filter((x) => x >= 16 && x < 32)).toEqual([20, 25]);
    expect(done.plan.stats.removed).toBe(32);
    expect(notesOf(done.plan.song, "t2")).toHaveLength(32);
    check(song, done, undefined, "덮어쓰기");
  });
  it("무늬가 쓰는 트랙만: 다른 트랙은 그대로", () => {
    const song = full();
    const done = good(song, pat({ snare: "....x" }), { at: at(1), clear: "used" });
    const kept = song.tracks.filter((t) => !done.parts.has(t.id));
    expect(kept).toHaveLength(2);
    for (const t of kept) expect(show(notesOf(done.plan.song, t.id))).toEqual(show(t.notes));
  });
  it("모두 지울 때 구간에 음이 없는 짧은 트랙의 끝은 늘리지 않는다", () => {
    const song = make(["l4o2ffffffff", "o2a4"]);
    const done = good(song, pat({ bass: "x" }), { at: at(1) });
    const other = song.tracks.find((t) => !done.parts.has(t.id))!;
    expect(done.plan.song.tracks.find((t) => t.id === other.id)).toBe(other);
  });
  it("구간 앞에서 걸쳐 들어온 음과 뒤로 나가는 음은 구간 밖 조각을 지킨다", () => {
    const song = make(["r2.o2a2.&a1"]);
    const done = good(song, pat({ bass: "x" }), { at: at(1) });
    expect(show(notesOf(done.plan.song, "t1"))[0]).toBe("45@12+4v8");
    expect(show(notesOf(done.plan.song, "t1")).at(-1)).toBe("45@32+8v8");
  });
});

describe("쓸 트랙", () => {
  it("모자라면 악보 한도 안에서 트랙을 더하고, 새 트랙도 드럼이다", () => {
    const song = make([""]);
    const done = good(song, pat({ crash: "x", "closed-hat": HAT8, bass: "x" }));
    expect(done.plan.song.tracks).toHaveLength(3);
    expect(done.plan.stats.newTracks).toBe(2);
    expect(done.plan.song.players).toEqual(song.players);
    check(song, done, new Map([["crash", [0]], ["bass", [0]]]), "새 트랙");
  });
  it("잠근 트랙은 쓰지도 지우지도 않고, 한 번에 칠 수 있는 수가 준다", () => {
    const song = make(["l4o2ffff", "l4o2aaaa", "l4o3aaaa"]);
    const locked = new Set(["t2"]);
    expect(drumBoard(song, "t1", locked)[0]).toMatchObject({ tracks: ["t1", "t3"], locked: ["t2"], room: 0, voices: 2 });
    expect(planDrumPattern(song, options(pat({ crash: "x", snare: "x", bass: "x" }), { locked }))).toMatchObject({ ok: false, problem: "crowded" });
    const done = good(song, pat({ snare: "x", bass: "x" }), { locked });
    expect(done.plan.song.tracks[1]).toBe(song.tracks[1]);
    expect(planDrumPattern(song, options(BEAT, { locked: new Set(["t1", "t2", "t3"]) }))).toMatchObject({ ok: false, problem: "no-track" });
  });
  it("모든 트랙이 잠겨도 더할 자리가 있으면 새 트랙에 넣는다", () => {
    const song = make(["l4o2ffff"]);
    const done = good(song, pat({ snare: "x" }), { locked: new Set(["t1"]) });
    expect(done.plan.song.tracks[0]).toBe(song.tracks[0]);
    expect(notesOf(done.plan.song, done.plan.song.tracks[1]!.id)).toHaveLength(1);
  });
  it("다른 악기를 정한 트랙은 잠근 트랙처럼 두고, 다른 악보는 건드리지 않는다", () => {
    const song = make([], {
      players: [{ id: "p1", name: "", instrument: { canonical: "drum" } }, { id: "p2", name: "", instrument: { canonical: "lute" } }],
      tracks: [track("t1", "p1", "l1o2f"), track("t2", "p1", "l1o4c", { instrument: { canonical: "piano" } }), track("t3", "p2", "l1o4e")],
    });
    expect(drumBoard(song, "t1", new Set())[0]).toMatchObject({ tracks: ["t1"], other: ["t2"], room: 1, voices: 2 });
    const done = good(song, pat({ snare: "x", bass: "x" }));
    expect(done.plan.song.tracks.filter((t) => ["t2", "t3"].includes(t.id))).toEqual(song.tracks.slice(1));
    expect(drumBoard(song, "t3", new Set())).toEqual([]);
    expect(drumBoard({ ...song, meta: { ...song.meta, profileId: "mobile" } }, "t1", new Set())).toEqual([]);
  });
  it("트랙이 한도보다 많은 악보는 선택한 트랙이 든 장만", () => {
    const song = make(["", "", "", "", ""]);
    expect(drumBoard(song, "t1", new Set())[0]).toMatchObject({ tracks: ["t1", "t2", "t3"], room: 0 });
    expect(drumBoard(song, "t4", new Set())[0]).toMatchObject({ tracks: ["t4", "t5"], room: 1 });
    const done = good(song, pat({ snare: "x", bass: "x", crash: "x" }), { trackId: "t4" });
    expect(["t1", "t2", "t3"].map((id) => notesOf(done.plan.song, id).length)).toEqual([0, 0, 0]);
  });
});

describe("트랙 나누기", () => {
  it("한도를 넘지 않게 나눈다: 이미 글자가 찬 첫 트랙을 피한다", () => {
    const song = make(["r1" + "v1o2fv2o2f".repeat(195), "", ""]);
    const done = good(song, pat({ "closed-hat": "XxXxXxXxXxXxXxXx" }), { bars: 8, clear: "used", at: at(120) });
    expect([...done.parts.keys()]).toEqual(["t2"]);
  });
  it("줄을 통째로 나눌 수 없으면 소리를 나눠 두고 알린다", () => {
    // 줄 넷이 번갈아 셋씩 겹친다
    const song = make(["", "", ""]);
    const done = good(song, pat({ crash: "xxx.", snare: "xx.x", bass: "x.xx", ride: ".xxx" }));
    expect(done.divided).toBe(true);
    check(song, done, new Map([["crash", [0, 1, 2]], ["snare", [0, 1, 3]], ["bass", [0, 2, 3]], ["ride", [1, 2, 3]]]), "나뉜 줄");
  });
  it("15줄을 모두 써도 나누고 빨리 끝난다", () => {
    const rows = Object.fromEntries(DRUM_KIT_LANES.map((l, k) => [l.id, ".".repeat(k) + "x"]));
    const began = performance.now();
    const song = make([""]);
    const done = good(song, pat(rows), { bars: 64 });
    expect(performance.now() - began).toBeLessThan(5000);
    check(song, done, undefined, "15줄");
  });
  it("한도 안에 들어가는 마디 수와 볼륨을 하나로 했을 때", async () => {
    const song = make([""]);
    const loud = pat({ "closed-hat": "XxxxXxxxXxxxXxxx" });
    const o = options(loud, { bars: 64, length: "cell" });
    const n = (await drumBarsThatFit(song, o, 64, async () => true))!;
    expect(await drumBarsThatFit(song, o, 64, async () => false)).toBeUndefined();
    const over = (bars: number) => drumChars(song, good(song, loud, { bars, length: "cell" })).some((c) => c.after > c.limit);
    expect([over(n), over(n + 1)]).toEqual([false, true]);
    expect(drumChars(song, good(song, levelDrumPattern(loud), { bars: 64, length: "cell" }))[0]!.after).toBeLessThanOrEqual(1200);
  });
});

describe("선택값을 모두 곱해 훑기", () => {
  const meters: readonly (readonly [string, TimeSigEvent[]])[] = [
    ["2/4", [{ at: at(0), beats: 2, unit: 4 }]],
    ["3/4", [{ at: at(0), beats: 3, unit: 4 }]],
    ["4/4", [{ at: at(0), beats: 4, unit: 4 }]],
    ["6/8", [{ at: at(0), beats: 6, unit: 8 }]],
    ["못갖춘 3/4", [{ at: at(0), beats: 1, unit: 4, pickup: true }, { at: at(1, 4), beats: 3, unit: 4 }]],
    ["짧은 마디", [{ at: at(0), beats: 4, unit: 4 }, { at: at(5, 2), beats: 3, unit: 4 }]],
  ];
  it.each(meters)("%s", (name, timeSig) => {
    const song = make(["l8v12" + "o2f&fa".repeat(16) + "r1", "r4l12" + "o3a".repeat(30), "l2o4cr1c"], { timeSig, tempo: [{ at: at(0), bpm: 120 }, { at: at(3, 2), bpm: 90 }] });
    let seed = 7;
    const chance = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (const where of [at(0), at(1), at(2)]) for (const length of ["next", "cell"] as const) for (const clear of ["all", "used"] as const) for (const bars of [1, 2] as const) for (const count of [1, 3]) {
      const place = drumPlace(meterMap(timeSig), where, count);
      const bar = sub(place.first.end, place.first.start);
      const cells = drumCellsFor(bar);
      let pattern: DrumPattern = { bars, rows: {} };
      const room = { length: bar, lanes: DRUM_KIT_LANES.map((l) => l.id), voices: 3 };
      ["ride", "closed-hat", "snare", "bass"].forEach((part, k) => {
        const cell = cells[k % cells.length]!;
        pattern = setDrumCell(pattern, part, cell, bar).pattern;
        for (let b = 0; b < bars; b++) for (const s of drumSteps(bar, cell)) if (chance() < 0.4) pattern = setDrumHit(pattern, part, b as 0 | 1, s, (["soft", "mid", "strong"] as const)[Math.floor(chance() * 3)], room) ?? pattern;
      });
      const wanted = new Map(Object.entries(pattern.rows).map(([part, row]) => [part, Array.from({ length: place.bars }, (_, k) => row.hits.filter((h) => h.bar === k % bars).map((h): Rat => add(add(place.from, { ...rat(bar.n * k, bar.d) }), h.at))).flat().sort(cmp).map((r) => toFloat(r) * 16)]));
      const label = `${name} ${toFloat(where)} ${length} ${clear} ${bars}마디 무늬 x${count}`;
      if ([...wanted.values()].every((x) => x.length === 0)) continue;
      check(song, good(song, pattern, { at: where, bars: count, length, clear }), wanted, label);
    }
  });
  it("칸 길이는 셋이고 6/8은 16분 12칸, 8분 6칸", () => {
    expect(DRUM_CELLS).toHaveLength(3);
    expect([drumSteps(at(3, 4), "16").length, drumSteps(at(3, 4), "8").length]).toEqual([12, 6]);
  });
});

describe("무늬만 되풀이해 듣기", () => {
  it("커서 자리의 템포로 무늬 한 번을 담고, 켠 칸이 바뀌어도 트랙 수와 이름이 같다", () => {
    const song = make(["l4o2ffff", "", ""], { tempo: [{ at: at(0), bpm: 120 }, { at: at(1), bpm: 90 }] });
    const of = (pattern: DrumPattern, where = at(0)) => drumLoop(song, { ...options(pattern), at: where })!;
    const loop = of(BEAT);
    expect(loop.to).toEqual(at(1));
    expect(loop.song.tempo).toEqual([{ at: at(0), bpm: 120 }]);
    expect(of(BEAT, at(5, 4)).song.tempo[0]!.bpm).toBe(90);
    // 듣기 소리를 트랙마다 정해 두었으면 그대로 따르게 있는 트랙의 id를 쓴다
    expect(loop.song.tracks.map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
    expect(of(pat({})).song.tracks.map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
    // 같은 시각의 소리는 서로 다른 트랙에, 모든 소리가 한 번씩
    for (const t of loop.song.tracks) t.notes.slice(1).forEach((n, k) => expect(toFloat(endOf(t.notes[k]!))).toBeLessThanOrEqual(toFloat(n.start)));
    expect(starts(loop.song, "closed-hat")).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
    expect(starts(loop.song, "bass")).toEqual([0, 8, 10]);
    expect(of(pat({ bass: "x...............x..............." }, 2)).to).toEqual(at(2));
  });
  it("드럼이 아니거나 모두 잠갔으면 없다", () => {
    const song = make(["l4o2ffff"]);
    expect(drumLoop({ ...song, players: song.players.map((p) => ({ ...p, instrument: { canonical: "lute" } })) }, options(BEAT))).toBeUndefined();
    expect(drumLoop(make(["", "", ""]), options(BEAT, { locked: new Set(["t1", "t2", "t3"]) }))).toBeUndefined();
  });
});

describe("소리가 하나인 타악기 악보 (모바일 큰북·심벌즈)", () => {
  /** 악보마다 악기 하나. 트랙은 "악기 번호-몇째"로 부른다 */
  const band = (scores: readonly (readonly [string, readonly string[]])[], profileId = "mobile"): Song => ({
    ...make([]),
    meta: { ...make([]).meta, profileId },
    players: scores.map(([canonical], k) => ({ id: `p${k + 1}`, name: canonical, instrument: { canonical } })),
    tracks: scores.flatMap(([, texts], k) => texts.map((text, j) => track(`${k + 1}-${j + 1}`, `p${k + 1}`, text))),
  });
  const duo = band([["lute", ["l4o4cdefgab>c"]], ["bass-drum", ["l4v9o3e4e4e4e4e4"]], ["cymbal", ["v9o4c1c1"]]]);
  const beat = pat({ "bass-drum": "x.......X.......", cymbal: "o..............." });

  it("혼자 연주해도 들리게 첫 트랙에만 넣고, 지우기는 모든 트랙에 적용한다. PC는 재지 않아 그대로 둔다", () => {
    const three = band([["bass-drum", ["l4cccc", "l8cccccccc", "r1"]]]);
    const next = good(three, pat({ "bass-drum": "x...x...x...x..." }), { trackId: "1-2", bars: 1 }).plan.song;
    expect(["1-1", "1-2", "1-3"].map((id) => notesOf(next, id).length)).toEqual([4, 0, 0]);
    const kept = good(three, pat({ "bass-drum": "x...x...x...x..." }), { trackId: "1-2", bars: 1, clear: "used" }).plan.song;
    expect(notesOf(kept, "1-2")).toEqual(notesOf(three, "1-2"));
    expect(drumBoard(band([["bass-drum", ["c", "c"]]], "pc"), "1-1", new Set()).map((g) => g.voices)).toEqual([2]);
  });

  it("줄은 악보마다 하나이고 곡 전체에서 모은다. 치는 음은 그 트랙에 적던 음이다", () => {
    const of = (song: Song, id: string, locked: readonly string[] = []) => drumBoard(song, id, new Set(locked)).map((g) => [g.playerId, g.lanes.map((l) => `${l.id}:${l.pitch}`).join(), g.tracks.join(), g.voices]);
    expect(of(duo, "2-1")).toEqual([["p3", "cymbal:60", "3-1", 1], ["p2", "bass-drum:52", "2-1", 1]]);
    expect(of(duo, "3-1")).toEqual(of(duo, "2-1"));
    expect(of(duo, "1-1")).toEqual([]);
    expect([firstDrumTrack(duo, new Set()), firstDrumTrack(duo, new Set(["2-1"])), firstDrumTrack(make(["l4c"], { players: [{ id: "p1", name: "", instrument: { canonical: "lute" } }] }), new Set())]).toEqual(["2-1", "3-1", undefined]);
    const two = band([["bass-drum", ["", ""]], ["bass-drum", [""]]]);
    expect(of(two, "1-1")).toEqual([["p1", "bass-drum:60", "1-1,1-2", 1], ["p2", "bass-drum#2:60", "2-1", 1]]);
    // 잠근 악보의 줄은 빠지지만 남은 줄의 이름은 그대로다
    expect(of(two, "1-1", ["1-1", "1-2"])).toEqual([["p1", "", "", 0], ["p2", "bass-drum#2:60", "2-1", 1]]);
    // 혼자 연주하면 첫 트랙만 소리가 나므로, 첫 트랙을 잠그면 남은 트랙에 대신 넣지 않는다
    expect(of(two, "1-1", ["1-1"])).toEqual([["p1", "", "", 0], ["p2", "bass-drum#2:60", "2-1", 1]]);
    expect(of(two, "1-1", ["1-2"])).toEqual([["p1", "bass-drum:60", "1-1", 1], ["p2", "bass-drum#2:60", "2-1", 1]]);
    // PC 심벌즈의 징(o2d+)은 다른 소리라 고르지 않는다
    expect(of(band([["cymbal", ["o2d+d+d+"]]], "pc"), "1-1")).toEqual([["p1", "cymbal:60", "1-1", 1]]);
  });

  it("두 악보에 한 번에 들어가고, 실행 취소 한 번으로 함께 돌아온다", () => {
    const done = good(duo, beat, { trackId: "2-1", bars: 2 });
    const next = done.plan.song;
    expect(show(notesOf(next, "2-1"))).toEqual(["52@0+8v7", "52@8+8v10", "52@16+8v7", "52@24+8v10"]);
    expect(show(notesOf(next, "3-1"))).toEqual(["60@0+16v5", "60@16+16v5"]);
    expect(next.tracks.length).toBe(3);
    expect(notesOf(next, "1-1")).toEqual(notesOf(duo, "1-1"));
    expect(new Set(done.parts)).toEqual(new Set([["2-1", ["bass-drum"]], ["3-1", ["cymbal"]]]));
    const history = new History(duo);
    history.run(done.plan.command("드럼 무늬 넣기"));
    expect(history.song.tracks.map((t) => show(t.notes))).toEqual(next.tracks.map((t) => show(t.notes)));
    history.undo();
    expect(history.song.tracks).toEqual(duo.tracks);
    expect(history.canUndo).toBe(false);
    expect(drumChars(duo, done).map((c) => c.id).sort()).toEqual(["2-1", "3-1"]);
  });

  it("같은 시각에 켜도 서로 막지 않고, 무늬가 쓰지 않는 악보는 고른 대로 비우거나 둔다", () => {
    const only = pat({ "bass-drum": "x...x...x...x..." });
    expect(notesOf(good(duo, only, { trackId: "2-1", bars: 1 }).plan.song, "3-1").length).toBe(1);
    expect(notesOf(good(duo, only, { trackId: "2-1", bars: 1, clear: "used" }).plan.song, "3-1")).toEqual(notesOf(duo, "3-1"));
    const locked = good(duo, beat, { trackId: "2-1", locked: new Set(["3-1"]) });
    expect(notesOf(locked.plan.song, "3-1")).toEqual(notesOf(duo, "3-1"));
    expect(planDrumPattern(duo, options(beat, { trackId: "2-1", locked: new Set(["2-1", "3-1"]) }))).toMatchObject({ ok: false, problem: "no-track" });
    const single = band([["bass-drum", ["c", "c"]]]);
    expect(planDrumPattern(single, options(beat, { trackId: "1-2", locked: new Set(["1-1"]) }))).toMatchObject({ ok: false, problem: "no-track" });
  });

  it("글자 수가 트랙마다 나오고, 무늬만 들을 때도 두 악보가 함께 울린다", () => {
    const next = good(duo, beat, { trackId: "3-1", bars: 2 }).plan.song;
    for (const id of ["2-1", "3-1"]) {
      const m = measureTracks(next, songProfile(next)).get(id)!;
      expect(m.chars).toBeGreaterThan(0);
      expect(m.chars).toBeLessThanOrEqual(m.limit);
    }
    const loop = drumLoop(duo, options(beat, { trackId: "2-1" }))!;
    expect(loop.song.tracks.map((t) => [t.id, t.notes.length])).toEqual([["3-1", 1], ["2-1", 2]]);
  });
});
