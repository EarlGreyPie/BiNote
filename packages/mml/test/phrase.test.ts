import { describe, expect, it } from "vitest";
import { eq, emptySong, History, MOBILE_PROFILE, PC_PROFILE, rat, toFloat, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { fixedPitch, keyShift, notesInRange, parseTrackText, phraseOf, phraseShape, phraseTargets, planPhrase, scoreEnd, shiftedPhrase, shiftRange, type PhraseOptions, type PhrasePlan } from "../src/index.js";

// 악구 보관함 (실험실 phraseBank): 담기와 넣기 계산. 가락은 시험용으로 새로 지었다

function make(texts: readonly string[], extra: Partial<Song> = {}, canonical = "lute"): Song {
  const tracks = texts.map((text, k): Track => ({ id: `t${k + 1}`, playerId: "p1", name: `화음${k}`, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(`t${k + 1}`, { text }).notes, spelling: {} }));
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
    tempo: [{ at: rat(0), bpm: 90 }],
    players: [{ id: "p1", name: "류트", instrument: { canonical } }],
    tracks,
    ...extra,
  };
}
const all = (s: Song) => new Set(s.tracks.flatMap((t) => t.notes.map((n) => n.id)));
const phrase = (s: Song, ids: ReadonlySet<string> = all(s), keepOffset = true): Song => {
  const r = phraseOf(s, ids, { keepOffset });
  if (!r.ok) throw new Error(r.problem);
  return r.song;
};
const plan = (song: Song, p: Song, o: Partial<PhraseOptions> & { from?: string; addTracks?: boolean } = {}): Extract<PhrasePlan, { ok: true }> => {
  const r = planPhrase(song, p, { at: rat(0), sameBar: false, mode: "overwrite", map: phraseTargets(song, p, o.from ?? "t1", o.addTracks ?? true).map, semitones: 0, volume: "keep", ...o });
  if (!r.ok) throw new Error(r.problem);
  return r;
};
const shape = (notes: readonly Note[]) => notes.map((n) => `${n.pitch}@${toFloat(n.start)}+${toFloat(n.dur)}v${n.vol}${n.tie === "next" ? "&" : ""}${n.tabString ? `s${n.tabString}` : ""}`);
const into = (p: Extract<PhrasePlan, { ok: true }>) => p.incoming.flatMap((x) => x.notes);
const strung = (s: Song, strings: readonly number[]): Song => ({ ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.map((n, k) => ({ ...n, tabString: strings[k % strings.length]! })) })) });

describe("타브 줄 번호", () => {
  const tab = { tuning: "standard", capo: 0 };
  const from = strung(make(["v10l8o4cegec1"], { players: [{ id: "p1", name: "", instrument: { canonical: "lute" }, tab }] }), [3, 2, 1]);
  const to = (t = tab) => make(["l4o3cdefgabb"], { players: [{ id: "p1", name: "", instrument: { canonical: "lute" }, tab: t }] });

  it("튜닝이 같고 높이를 그대로 두면 덮어쓰기와 끼워 넣기 모두 줄 번호가 지켜진다", () => {
    for (const mode of ["overwrite", "insert"] as const) {
      const done = plan(to(), phrase(from), { at: rat(1, 4), mode });
      expect(into(done).map((n) => n.tabString)).toEqual([3, 2, 1, 3, 2]);
      const history = new History(to());
      history.run(done.command("악구 넣기"));
      expect(history.song.tracks[0]!.notes.filter((n) => n.tabString).map((n) => n.tabString)).toEqual([3, 2, 1, 3, 2]);
    }
  });
  it("높이를 옮기거나 튜닝이나 카포가 다르면 줄 번호를 뗀다", () => {
    expect(into(plan(to(), phrase(from), { semitones: 12 })).every((n) => n.tabString === undefined)).toBe(true);
    expect(into(plan(to({ tuning: "standard", capo: 2 }), phrase(from))).every((n) => n.tabString === undefined)).toBe(true);
    expect(into(plan(to({ tuning: "dropD", capo: 0 }), phrase(from))).every((n) => n.tabString === undefined)).toBe(true);
  });
  it("악보에 튜닝을 고르지 않았으면 화면이 쓰는 튜닝끼리 견준다", () => {
    const plain = strung(make(["l4o4ce"]), [2, 1]);
    const r = phraseOf(plain, all(plain), { keepOffset: true, tab: { tuning: "standard", capo: 0 } });
    if (!r.ok) throw new Error(r.problem);
    expect(into(plan(make(["r1"]), r.song, { tab: { tuning: "standard", capo: 0 } })).map((n) => n.tabString)).toEqual([2, 1]);
    expect(into(plan(make(["r1"]), r.song, { tab: { tuning: "dropD", capo: 0 } })).map((n) => n.tabString)).toEqual([undefined, undefined]);
  });
});

describe("담기", () => {
  const song = make(["v12l4o4cd&d8e8f v9g&g2a4", "v8l2o3ceg1"], { keys: [{ at: rat(0), fifths: 1 }] });
  it("음, 길이, 볼륨과 트랙 나눔을 그대로 담고 자리의 템포, 박자, 조표를 적는다", () => {
    const p = phrase(song);
    expect(p.tracks.map((t) => shape(t.notes))).toEqual(song.tracks.map((t) => shape(t.notes)));
    expect(p.tempo).toEqual([{ at: rat(0), bpm: 90 }]);
    expect(p.keys).toEqual([{ at: rat(0), fifths: 1 }]);
    expect(phraseShape(p)).toMatchObject({ instrument: "lute", tracks: 2, notes: 11, meter: [4, 4], bars: 2 });
  });
  it("담지 않는 음으로 잇던 &는 풀고, 앞 음 없이 담은 이은 음은 들리던 볼륨을 적는다", () => {
    const notes = song.tracks[0]!.notes;
    expect(shape(phrase(song, new Set([notes[1]!.id])).tracks[0]!.notes)).toEqual(["62@0.25+0.25v12"]);
    const quiet = { ...song, tracks: song.tracks.map((t) => ({ ...t, notes: t.notes.map((n, k) => (k === 2 ? { ...n, vol: 3 } : n)) })) };
    expect(phrase(quiet, new Set([notes[2]!.id])).tracks[0]!.notes[0]!.vol).toBe(12);
  });
  it("만든 기록 표시를 뗀다", () => {
    const marked = { ...song, tracks: song.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, made: "mk1" })) })) };
    expect(phrase(marked).tracks.flatMap((t) => t.notes).some((n) => n.made !== undefined)).toBe(false);
  });
  it("첫 음이 마디 처음이 아니면 마디 안 자리를 기억하고, 끄면 첫 음에서 시작한다", () => {
    const ids = new Set([song.tracks[0]!.notes[3]!.id, song.tracks[0]!.notes[4]!.id]);
    expect(phraseShape(phrase(song, ids)).first).toEqual(rat(5, 8));
    expect(phraseShape(phrase(song, ids, false)).first).toEqual(rat(0));
  });
  it("못갖춘마디의 음은 온마디로 셌을 때의 자리를 기억한다", () => {
    const pickup = make(["l4o4gcdefg"], { timeSig: [{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 4, unit: 4 }] });
    const p = phrase(pickup);
    expect(phraseShape(p).first).toEqual(rat(3, 4));
    // 보통 곡의 2마디에 넣으면 4박에 온다
    expect(plan(make(["l1ccc"]), p, { at: rat(1), sameBar: true }).from).toEqual(rat(7, 4));
    // 못갖춘마디에 넣으면 못갖춘마디 처음에 온다
    expect(plan(pickup, p, { at: rat(0), sameBar: true }).from).toEqual(rat(0));
    expect(planPhrase(pickup, phrase(make(["l4o4cdef"])), { at: rat(0), sameBar: true, mode: "overwrite", map: new Map([["t1", { kind: "track", trackId: "t1" }]]), semitones: 0, volume: "keep" })).toEqual({ ok: false, problem: "no-place" });
  });
  it("담을 수 없는 선택은 까닭을 준다", () => {
    expect(phraseOf(song, new Set(), { keepOffset: true })).toEqual({ ok: false, problem: "no-notes" });
    const two = { ...song, players: [...song.players, { id: "p2", name: "", instrument: { canonical: "piano" } }], tracks: song.tracks.map((t, k) => (k === 1 ? { ...t, playerId: "p2" } : t)) };
    expect(phraseOf(two, all(two), { keepOffset: true })).toEqual({ ok: false, problem: "many-scores" });
    const many = make(Array.from({ length: 7 }, () => "c"));
    expect(phraseOf(many, all(many), { keepOffset: true })).toEqual({ ok: false, problem: "too-many-tracks" });
    const long = make([`l64${"c".repeat(2001)}`]);
    expect(phraseOf(long, all(long), { keepOffset: true })).toEqual({ ok: false, problem: "too-many-notes" });
  });
  it("범위 안에서 시작하는 음만 고른다", () => {
    expect([...notesInRange(song, ["t2"], rat(1, 2), rat(1))]).toEqual([song.tracks[1]!.notes[1]!.id]);
  });
});

describe("넣기", () => {
  const song = make(["v8l4o4cdefgab>c<l1cc", "v8l1o3cccc"]);
  const p = phrase(make(["v12l8o5cdef"]));
  it("마디선, 8분음표 뒤, 셋잇단 자리에 첫 음이 정확히 오고 다른 트랙과 곡 길이는 그대로다", () => {
    for (const at of [rat(1), rat(1, 8), rat(1, 12), rat(7, 6)]) {
      const done = plan(song, p, { at });
      expect(done.from).toEqual(at);
      expect(eq(into(done)[0]!.start, at)).toBe(true);
      expect(done.song.tracks[1]).toBe(song.tracks[1]);
      expect(eq(scoreEnd(done.song.tracks), scoreEnd(song.tracks))).toBe(true);
    }
  });
  it("덮어쓰기는 없어질 음과 잘리는 음을 알려 주고 실행 취소하면 처음 곡과 같다", () => {
    const done = plan(song, p, { at: rat(1, 8) });
    expect([...done.removed]).toEqual([song.tracks[0]!.notes[1]!.id]);
    // 첫 음은 앞이 남고, 셋째 음은 뒤가 남는다
    expect([...done.shortened.keys()]).toEqual([song.tracks[0]!.notes[0]!.id, song.tracks[0]!.notes[2]!.id]);
    const history = new History(song);
    history.run(done.command("악구 넣기"));
    expect(history.song.tracks.map((t) => shape(t.notes))).toEqual(done.song.tracks.map((t) => shape(t.notes)));
    history.undo();
    expect(history.song).toEqual(song);
  });
  it("끼워 넣기는 모든 트랙의 뒤를 마디 단위로 민다", () => {
    const done = plan(song, p, { at: rat(1), mode: "insert" });
    expect(done.stats.length).toEqual(rat(1));
    expect(done.stats.removed).toBe(0);
    expect(done.song.tracks[1]!.notes.map((n) => toFloat(n.start))).toEqual([0, 2, 3, 4]);
  });
  it("마디 안 같은 자리로: 커서 마디의 같은 박에 온다", () => {
    const src = make(["l4o4cdef"]);
    const back = phrase(src, new Set([src.tracks[0]!.notes[2]!.id]));
    expect(plan(song, back, { at: rat(5, 4), sameBar: true }).from).toEqual(rat(3, 2));
    expect(plan(song, back, { at: rat(5, 4) }).from).toEqual(rat(5, 4));
  });
});

describe("트랙", () => {
  const p = phrase(make(["l1c", "l1e", "l1g"], {}, "harp"));
  const kinds = (t: ReturnType<typeof phraseTargets>) => [...t.map.values()].map((x) => (x.kind === "track" ? x.trackId : x.kind));
  it("지금 트랙부터 차례로, 모자라면 새 트랙이나 있는 트랙까지만", () => {
    const song = make(["l1c", "l1c", "l1c"]);
    expect(kinds(phraseTargets(song, p, "t1", true))).toEqual(["t1", "t2", "t3"]);
    expect(phraseTargets(song, p, "t2", true)).toMatchObject({ short: 1, room: 1 });
    expect(kinds(phraseTargets(song, p, "t2", true))).toEqual(["t2", "t3", "newTrack"]);
    expect(kinds(phraseTargets(song, p, "t2", false))).toEqual(["t2", "t3", "skip"]);
    expect(kinds(phraseTargets(song, p, "t2", true, new Map([["t1", { kind: "track", trackId: "t1" }], ["t2", { kind: "skip" }]])))).toEqual(["t1", "skip", "newTrack"]);
  });
  it("악보의 화음 수 한도를 넘으면 만들지 않는다", () => {
    const full = make(["l1c", "l1c", "l1c", "l1c", "l1c", "l1c"]);
    expect(phraseTargets(full, p, "t5", true)).toMatchObject({ short: 1, room: 0 });
    expect(kinds(phraseTargets(full, p, "t5", true))).toEqual(["t5", "t6", "skip"]);
  });
  it("새 트랙은 받는 트랙의 악기로 만든다", () => {
    const done = plan(make(["l1c"]), p);
    expect(done.song.tracks).toHaveLength(3);
    expect(done.incoming.map((x) => x.fresh)).toEqual([false, true, true]);
    expect(done.song.tracks.every((t) => t.instrument === undefined && t.playerId === "p1")).toBe(true);
  });
});

describe("높이와 볼륨", () => {
  const keyed = (fifths: number, text = "l1c") => make([text], { keys: [{ at: rat(0), fifths }] });
  const shift = (from: number, to: number) => keyShift(phrase(keyed(from)), keyed(to), rat(0))?.semitones;
  it("조표 차이 가운데 덜 옮기는 쪽을 제안한다", () => {
    expect([shift(1, 0), shift(0, 1), shift(0, 2), shift(-3, 3), shift(0, 6), shift(2, 2)]).toEqual([5, -5, 2, 6, 6, 0]);
    expect(keyShift(phrase(make(["l1c"])), keyed(1), rat(0))).toBeUndefined();
    expect(keyShift(phrase(keyed(1)), make(["l1c"]), rat(0))).toBeUndefined();
  });
  it("옮길 수 있는 범위는 MIDI 0-127 안이고, 타악기 악구는 옮기지 않는다", () => {
    expect(shiftRange(phrase(make(["o4c"])), MOBILE_PROFILE)).toEqual([-24, 24]);
    const high = make(["o4c"]);
    expect(shiftRange({ ...high, tracks: high.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, pitch: 120 })) })) }, MOBILE_PROFILE)).toEqual([-24, 7]);
    const drum = phrase(make(["l4o4cccc"], {}, "bass-drum"));
    const home = make(["l1r"], {}, "bass-drum");
    expect(fixedPitch(drum, { pitchlessInstruments: ["bass-drum"] } as never)).toBe(true);
    expect(into(plan(home, drum, { semitones: 5 })).map((n) => n.pitch)).toEqual([60, 60, 60, 60]);
  });
  it("이 자리에 맞추기는 악구 안의 차이를 지키고, 범위를 넘으면 끝에 맞추고 센다", () => {
    const p = phrase(make(["l4v6cv10dv8e"]));
    const vols = (at: Rat, text: string) => {
      const done = plan(make([text]), p, { at, volume: "fit" });
      return [into(done).map((n) => n.vol), done.clamped];
    };
    expect(vols(rat(1), "l2v13cv12cv5l1c")).toEqual([[8, 12, 10], 0]);
    // 앞에 음이 없으면 그 트랙의 처음 볼륨
    expect(vols(rat(0), "l1rv5c")).toEqual([[1, 5, 3], 0]);
    expect(vols(rat(1), "l1v2cv5c")).toEqual([[0, 2, 0], 1]);
    expect(into(plan(make(["l1v2c"]), p)).map((n) => n.vol)).toEqual([6, 10, 8]);
  });
});

describe("PC 드럼과 악구", () => {
  it("드럼뿐인 악구는 높이를 옮기지 않고, 가락과 함께 담은 악구는 가락만 옮긴다", () => {
    const base = { ...make(["l4 o2fa", "l4 o4ce"]), meta: { title: "", author: "", profileId: "pc" } } as Song;
    const drumOnly: Song = { ...base, tracks: base.tracks.slice(0, 1), players: [{ id: "p1", name: "드럼", instrument: { canonical: "drum" } }] };
    expect(fixedPitch(phrase(drumOnly), PC_PROFILE)).toBe(true);
    const mixed: Song = { ...base, players: [{ id: "p1", name: "드럼", instrument: { canonical: "drum" } }, { id: "p2", name: "류트", instrument: { canonical: "lute" } }], tracks: [base.tracks[0]!, { ...base.tracks[1]!, playerId: "p2" }] };
    expect(fixedPitch(mixed, PC_PROFILE)).toBe(false);
    const { song } = shiftedPhrase(mixed, { semitones: 2, volume: 0, keepStrings: false, profile: PC_PROFILE });
    expect(song.tracks.map((t) => t.notes.map((n) => n.pitch))).toEqual([[41, 45], [62, 66]]);
  });
  it("가락과 함께 담은 심벌즈의 징(o2d+)도 옮기지 않는다", () => {
    const base = { ...make(["l4 o2d+o4c", "l4 o4ce"]), meta: { title: "", author: "", profileId: "pc" } } as Song;
    const mixed: Song = { ...base, players: [{ id: "p1", name: "심벌즈", instrument: { canonical: "cymbal" } }, { id: "p2", name: "류트", instrument: { canonical: "lute" } }], tracks: [base.tracks[0]!, { ...base.tracks[1]!, playerId: "p2" }] };
    const { song } = shiftedPhrase(mixed, { semitones: 12, volume: 0, keepStrings: false, profile: PC_PROFILE });
    expect(song.tracks.map((t) => t.notes.map((n) => n.pitch))).toEqual([[39, 60], [72, 76]]);
  });
});
