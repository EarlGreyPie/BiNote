import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, eq, foldPitch, MOBILE_PROFILE, normalizeTempo, PC_PROFILE, rat, soundingRangeOf, structureMarkers, toFloat, trackInstrument, ZERO, type GameProfile, type Note, type Player, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import {
  audibleTempo,
  autoSpreadSpans,
  BAR_SLACK_SEC,
  barStarts,
  distributeChords,
  findSpreadSpans,
  frontSeats,
  frontTracks,
  gamePaste,
  gameScores,
  mergeTies,
  movedToBack,
  optimizeMml,
  parseMml,
  parseTrackText,
  placeTempo,
  planBooks,
  type PrintableNote,
  splitSong,
  tempoSeats,
  type TempoMove,
} from "../src/index.js";
import { int, pick, rng } from "./paste-random.js";

/** 템포는 4번 이후 먼저, 화음 분산은 1~3번 먼저, 마디선 먼저, l1., 적을 수 없는 높이: 소리는 그대로인지 게임 글을 다시 읽어 본다 */
const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const text = (r: Rat) => `${r.n}/${r.d}`;

function track(id: string, notes: readonly Note[]): Track {
  return { id, playerId: "p1", name: id, color: "", role: "free", mute: false, solo: false, notes: [...notes], spelling: {} };
}
const read = (id: string, mml: string) => track(id, parseTrackText(id, { text: mml }).notes);

function song(tracks: Track[], tempo: TempoEvent[] = [], profileId = "mobile"): Song {
  return { ...emptySong({ title: "", author: "", profileId }), players: [piano], tracks, tempo };
}

/** 트랙마다 게임에서 나는 음: 시작, 길이, 나는 높이, 볼륨 (이은 음은 하나로) */
function sound(s: Song, id: string, notes: readonly PrintableNote[], profile: GameProfile): string[] {
  const range = soundingRangeOf(profile, trackInstrument(s, s.tracks.find((t) => t.id === id)!).canonical);
  return mergeTies(notes).map((n) => `${text(n.start)} ${text(n.dur)} ${foldPitch(n.pitch, range)} ${n.vol}`);
}

/** 게임 글을 다시 읽은 음과 템포가 곡과 같은지 (곡은 옛 코드와 상관없는 기준이다) */
function expectSame(s: Song, profile: GameProfile, note: string) {
  for (const score of gameScores(s, 6, 6)) {
    expect(score.asIs, note).toEqual([]);
    expect(score.blocked, note).toEqual([]);
    const parsed = new Map(score.texts.map((t) => [t.trackId, parseMml(t.text, { lengths: profile.length })]));
    for (const [id, p] of parsed) {
      expect(sound(s, id, p.notes, profile), `${note} ${id}`).toEqual(sound(s, id, s.tracks.find((t) => t.id === id)!.notes, profile));
    }
    const end = s.tracks.flatMap((t) => t.notes.map((n) => add(n.start, n.dur))).reduce((a, b) => (cmp(a, b) > 0 ? a : b), ZERO);
    const heard = (list: readonly TempoEvent[]) =>
      audibleTempo(normalizeTempo([{ at: ZERO, bpm: 120 }, ...list]))
        .filter((e) => cmp(e.at, end) < 0)
        .map((e) => `${text(e.at)} ${e.bpm}`);
    expect(heard([...parsed.values()].flatMap((p) => p.tempo)), note).toEqual(heard(s.tempo));
  }
}

/** 무작위 곡: 트랙 4~6개, 긴 쉼표와 긴 음, 이은 음, 적을 수 없는 높이(PC는 옮겨 쓰면 나지 않던 음이 소리 날 수 있어 빼고, 소리 나지 않는 음을 넣는다). 모두 16분 자리라 템포도 정확히 쓸 수 있다 */
function randomSong(seed: number, profileId = "mobile", most = 24): Song {
  const r = rng(seed);
  const tracks = Array.from({ length: int(r, 4, 6) }, (_, k) => {
    const notes: Note[] = [];
    let at = 0;
    const count = int(r, 4, most);
    for (let i = 0; i < count; i++) {
      if (r() < 0.25) at += r() < 0.3 ? int(r, 32, 180) : int(r, 1, 12);
      const len = r() < 0.12 ? int(r, 32, 130) : pick(r, [1, 2, 2, 3, 4, 6, 8]);
      const prev = notes[notes.length - 1];
      const tied = prev !== undefined && r() < 0.15 && eq(add(prev.start, prev.dur), rat(at, 16));
      const pitch = tied ? prev.pitch : r() < 0.08 ? pick(r, profileId === "pc" ? [12, 20, 98, 110] : [3, 8, 10, 122, 126]) : int(r, 36, 90);
      if (tied) notes[notes.length - 1] = { ...prev, tie: "next" };
      notes.push({ id: `n${k}_${i}`, start: rat(at, 16), dur: rat(len, 16), pitch, vol: tied ? prev.vol : pick(r, [8, 8, 8, 11, 15]), tie: "none" });
      at += len;
    }
    return track(`t${k + 1}`, notes);
  });
  const last = Math.max(...tracks.flatMap((t) => t.notes.map((n) => toFloat(add(n.start, n.dur)) * 16)));
  const tempo = new Map<number, number>([[0, 100]]);
  for (let i = 0; i < 12; i++) tempo.set(int(r, 1, last - 1), int(r, 60, 180));
  return song(tracks, [...tempo].sort((a, b) => a[0] - b[0]).map(([at, bpm]) => ({ at: rat(at, 16), bpm })), profileId);
}

const tempoCount = (mml: string) => mml.match(/t\d/g)?.length ?? 0;

describe("게임 글을 다시 읽으면 곡과 같다", { timeout: 60_000 }, () => {
  it("무작위 곡 60개: 높이(나는 높이), 시작, 길이, 볼륨, 템포 자리. 템포는 모두 4번 이후 트랙에 있다", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = randomSong(seed);
      expectSame(s, MOBILE_PROFILE, `씨앗 ${seed}`);
      const texts = gameScores(s, 6, 6)[0]!.texts;
      // 16분 자리는 어느 트랙에서도 정확히 나눌 수 있으므로 1~3번에는 템포를 쓸 까닭이 없다
      expect(texts.slice(0, 3).map((t) => tempoCount(t.text)), `씨앗 ${seed}`).toEqual([0, 0, 0]);
      // 게임에 넣기(gamePaste)도 같은 규칙
      const paste = gamePaste(s, s.tracks.map((t) => t.id), 6, 6, { tempo: true });
      expect(paste.texts.slice(0, 3).every((t) => tempoCount(t.text) === 0), `씨앗 ${seed}`).toBe(true);
    }
  });

  it("PC 프로필도 소리가 같다", () => {
    for (let seed = 1; seed <= 15; seed++) expectSame(randomSong(seed, "pc"), PC_PROFILE, `씨앗 ${seed}`);
  });
});

describe("템포는 4번 이후 트랙에 먼저 (placeTempo)", () => {
  const note = (start: Rat, dur: Rat): Note => ({ id: "", start, dur, pitch: 60, vol: 8, tie: "none" });
  const long = [note(ZERO, rat(1))];
  const cut = [note(ZERO, rat(1, 2)), note(rat(1, 2), rat(1, 2))];
  const place = (channels: Note[][], tempo: TempoEvent[], prefer?: boolean[], moved: TempoMove[] = []) => placeTempo(channels, tempo, moved, undefined, undefined, undefined, undefined, prefer);
  const back = tempoSeats([0, 1, 2, 3], MOBILE_PROFILE);

  it("먼저 쓰는 자리는 모바일이 4번 이후, 3트랙 이하 악보와 PC는 가리지 않는다", () => {
    expect(frontSeats(MOBILE_PROFILE)).toBe(3);
    expect(tempoSeats([0, 1, 2, 3, 4, 5], MOBILE_PROFILE)).toEqual([false, false, false, true, true, true]);
    expect(tempoSeats([0, 1, 2], MOBILE_PROFILE)).toEqual([false, false, false]);
    expect(tempoSeats([0, 1, 2, 3], PC_PROFILE)).toEqual([false, false, false, false]);
  });

  it("1번에 음 경계가 있어도 4번이 음을 정확히 나눌 수 있으면 4번에 쓴다. 자리를 가리지 않으면 1번", () => {
    const at = [{ at: rat(1, 2), bpm: 90 }];
    const channels = [cut, long, long, long];
    expect(place(channels, at, back).map((x) => x.length)).toEqual([0, 0, 0, 1]);
    expect(place(channels, at).map((x) => x.length)).toEqual([1, 0, 0, 0]);
  });

  it("음이 하나도 없는 4번에도 쉼표와 템포만으로 쓴다. 1~3번 가운데서는 빈 트랙이 맨 나중이다", () => {
    const tempo = [{ at: ZERO, bpm: 90 }, { at: rat(1, 8), bpm: 100 }, { at: rat(3, 4), bpm: 110 }];
    const s = song([read("t1", "c1c1"), read("t2", "e2e2e1"), read("t3", "g1g1"), track("t4", []), track("t5", [])], tempo);
    const texts = gameScores(s, 6, 6)[0]!.texts;
    expect(texts.slice(0, 3).every((t) => tempoCount(t.text) === 0)).toBe(true);
    expect(texts.slice(3).reduce((n, t) => n + tempoCount(t.text), 0)).toBe(3);
    expectSame(s, MOBILE_PROFILE, "빈 4번");
    // 4번이 정확히 못 쓰는 자리는 음이 있는 1~3번에 쓴다
    const at = rat(1, 300);
    const gap = place([[], [note(ZERO, at)], [], []], [{ at, bpm: 90 }], back);
    expect(gap.map((x) => x.length)).toEqual([0, 1, 0, 0]);
  });

  it("4번이 못 나누면 1~3번에 정확히 쓰고, 템포 자리는 밀리지 않는다", () => {
    // 1/300 자리에서는 온음표를 게임 길이로 나눌 수 없다
    const at = rat(1, 300);
    const moved: TempoMove[] = [];
    expect(place([[note(ZERO, at)], long, long, long], [{ at, bpm: 90 }], back, moved)).toEqual([[{ at, bpm: 90 }], [], [], []]);
    expect(moved).toEqual([]);
  });

  it("어느 트랙도 정확히 못 쓰면 전처럼 가장 덜 밀리는 자리다", () => {
    const at = rat(1, 300);
    const channels = [[note(ZERO, rat(1, 2))], long, long, long];
    const placed = place(channels, [{ at, bpm: 90 }], back);
    expect(placed).toEqual(place(channels, [{ at, bpm: 90 }]));
    expect(placed[0]).toEqual([{ at: rat(1, 2), bpm: 90 }]);
  });

  it("4번 이후에 모으면 한도를 넘지만 흩어 쓰면 들어가는 악보는 흩어 쓴다", () => {
    const tempo = Array.from({ length: 12 }, (_, k) => ({ at: rat(k, 4), bpm: 100 + k }));
    const s = song(Array.from({ length: 6 }, (_, k) => read(`t${k + 1}`, "c4".repeat(12))), tempo);
    const roomy = gameScores(s, 6, 6)[0]!.texts;
    expect(roomy.slice(0, 3).every((t) => tempoCount(t.text) === 0)).toBe(true);
    const widest = Math.max(...roomy.map((t) => t.text.length));
    const tight = gameScores(s, 6, 6, widest - 1)[0]!.texts;
    expect(tight.every((t) => t.text.length < widest)).toBe(true);
    expect(tight.slice(0, 3).some((t) => tempoCount(t.text) > 0)).toBe(true);
    expect(tight.reduce((n, t) => n + tempoCount(t.text), 0)).toBe(12);
  });
});

describe("화음 분산도 1~3번 안에서 먼저", () => {
  const busy = "l16" + "cdefgab>c<".repeat(10) + "r1r1r1";
  const empty = "r1r1r1r1r1r1r1r1c1";
  const taken = "c1".repeat(9);
  const p = { ...MOBILE_PROFILE, charLimitPerScore: 60 };
  const of = (texts: string[]) => song(texts.map((t, k) => read(`t${k + 1}`, t)));
  const changed = (a: Song, b: Song) => b.tracks.filter((t, k) => t.notes.length !== a.tracks[k]!.notes.length).map((t) => t.id);

  it("받을 자리가 1~3번에 있으면 4번 이후로는 옮기지 않는다", () => {
    const s = of([busy, taken, empty, empty, empty]);
    expect([...frontTracks(s, p)]).toEqual(["t1", "t2", "t3"]);
    const r = distributeChords(s, p);
    expect(r.over).toEqual([]);
    expect(changed(s, r.song)).toEqual(["t1", "t3"]);
    expect(movedToBack(s, r.song, p).count).toBe(0);
  });

  it("1~3번으로 모자라면 4번 이후를 쓰고, 옮긴 음 수를 센다", () => {
    const s = of([busy, taken, taken, empty]);
    const r = distributeChords(s, p);
    expect(r.over).toEqual([]);
    expect(r.moved).toBeGreaterThan(0);
    expect(movedToBack(s, r.song, p).count).toBe(r.moved);
    // 자리를 가리지 않는 게임은 늘 0
    expect(movedToBack(s, r.song, PC_PROFILE).count).toBe(0);
    expect(movedToBack(s, r.song, p).seat).toBe(4);
    // 큰북은 혼자 연주하면 첫 트랙만 나므로 2번부터가 뒤 자리다
    const drum: Song = { ...of([taken, empty]), players: [{ ...piano, instrument: { canonical: "bass-drum" } }] };
    const swapped: Song = { ...drum, tracks: drum.tracks.map((t, k) => ({ ...t, notes: drum.tracks[1 - k]!.notes })) };
    expect(movedToBack(drum, swapped, p)).toEqual({ count: 8, seat: 2 });
  });

  it("악보책 결과에도 4번 이후로 옮긴 음 수가 있다", () => {
    const s = of([busy, taken, taken, empty]);
    const plan = planBooks(s, p);
    expect(plan.spread?.to).toBe(1);
    expect(plan.spread!.toBack.count).toBeGreaterThan(0);
    expect(plan.spread!.toBack).toEqual(movedToBack(s, plan.song, p));
    expect(planBooks(of([busy, taken, empty, empty]), p).spread?.toBack.count).toBe(0);
  });

  it("화음 분산 창의 자동 선택도 1~3번으로 가는 구간부터 고른다", () => {
    const pick = (texts: string[]) => {
      const s = of(texts);
      const targets = s.tracks.slice(1).map((t) => t.id);
      return new Set(autoSpreadSpans(s, p, "t1", findSpreadSpans(s, "t1", targets)).map((x) => x.targetId));
    };
    // 받는 트랙이 3마디에서 울려, 옮길 구간이 1~2마디와 4~5마디로 나뉜다
    const rest = "r1r1o3c1r1r1";
    const near = [...pick([busy, rest, rest, rest, rest])];
    expect(near.length).toBeGreaterThan(0);
    expect(near.every((id) => id === "t2" || id === "t3")).toBe(true);
    expect([...pick([busy, taken, taken, rest])]).toEqual(["t4"]);
  });
});

describe("악보책: 값이 같으면 마디선에서 자른다", { timeout: 60_000 }, () => {
  const small = { ...MOBILE_PROFILE, charLimitPerScore: 40 };
  /** 마디선이 처음 자리뿐인 같은 곡: 마디선 규칙이 없을 때의 결과 */
  const noBars = (s: Song): Song => ({ ...s, timeSig: [{ at: ZERO, beats: 64, unit: 1 }] });
  const isBar = (s: Song, at: Rat) => barStarts(s.timeSig, rat(400)).some((b) => eq(b, at));

  it("무작위 곡: 권 수는 같고, 옮긴 자리의 잃는 소리는 0.05초 안쪽으로만 다르며, 완전히 쉬는 자리는 그대로 쉬는 자리다", () => {
    let more = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const s: Song = { ...randomSong(seed, "mobile", 9), timeSig: [{ at: ZERO, beats: 4, unit: 4 }] };
      const now = splitSong(s, small);
      const before = splitSong(noBars(s), small);
      expect(now.parts.length, `씨앗 ${seed}`).toBe(before.parts.length);
      now.parts.slice(0, -1).forEach((part, k) => {
        const old = before.parts[k]!;
        if (eq(part.end, old.end)) return;
        more++;
        expect(isBar(s, part.end), `씨앗 ${seed}`).toBe(true);
        expect(isBar(s, old.end), `씨앗 ${seed}`).toBe(false);
        if (old.clean) expect(part.clean, `씨앗 ${seed}`).toBe(true);
        // 앞 권 끝이 함께 옮겨졌으면 잃는 소리를 재는 구간은 같다 (자르는 자리 앞 약 1초)
        expect(part.lost, `씨앗 ${seed}`).toBeLessThanOrEqual(old.lost + BAR_SLACK_SEC + 1e-9);
      });
      for (const t of now.parts.flatMap((x) => x.texts)) expect(t.text.length).toBeLessThanOrEqual(40);
    }
    expect(more).toBeGreaterThan(0);
  });

  it("마커와 고정한 자리는 옮기지 않는다", () => {
    const s = song([read("t1", "l8" + "cdefgab>c<".repeat(12))]);
    const p = { ...MOBILE_PROFILE, charLimitPerScore: 60 };
    // 그냥 두면 자르는 마디선의 8분음표 앞 (마디 가운데)
    const at = add(splitSong(s, p).parts[0]!.end, rat(-1, 8));
    expect(isBar(s, at)).toBe(false);
    const marked: Song = { ...s, markers: [{ id: "m", at, label: "A" }] };
    expect(structureMarkers(marked.markers)).toHaveLength(1);
    expect(splitSong(marked, p).parts.some((x) => eq(x.end, at))).toBe(true);
    expect(splitSong(s, p, { fixed: [at] }).parts.some((x) => eq(x.end, at))).toBe(true);
  });
});

describe("두 마디보다 긴 쉼표와 음에 l1.", () => {
  const written = (rest: Rat, dur: Rat) => optimizeMml([
    { start: ZERO, dur: rat(1, 4), pitch: 60, vol: 8, tie: "none" },
    { start: add(rat(1, 4), rest), dur, pitch: 62, vol: 8, tie: "none" },
  ]).text;

  it("여섯 마디 쉼표와 여섯 마디 음이 짧아진다", () => {
    expect(written(rat(6), rat(1, 4))).toContain("rrrr");
    expect(written(rat(6), rat(1, 4))).not.toContain("rrrrr");
    expect(written(rat(1, 4), rat(6)).match(/d/g)).toHaveLength(4);
  });

  it("4분음표 하나부터 스무 마디까지 어느 길이든 다시 읽으면 같다", () => {
    for (let k = 1; k <= 160; k++) {
      const rest = rat(k, 8);
      const notes = mergeTies(parseMml(written(rest, rest)).notes);
      expect(notes.map((n) => [text(n.start), text(n.dur)]), `${k}/8`).toEqual([["0/1", "1/4"], [text(add(rat(1, 4), rest)), text(rest)]]);
    }
  });
});

describe("적을 수 없는 높이가 든 트랙", () => {
  const high = (extra: Partial<Note>[] = []) => {
    const notes = read("t1", "v12v12c4v12v12e4g4>c4").notes;
    return song([track("t1", notes.map((n, k) => ({ ...n, ...extra[k] })))]);
  };

  it("곡의 음은 그대로 두고, 게임에서 나는 높이가 같은 옥타브로 짧게 쓴다", () => {
    const s = high([{ pitch: 124 }, {}, { pitch: 5 }]);
    const copy = structuredClone(s);
    expectSame(s, MOBILE_PROFILE, "범위 밖");
    expect(gameScores(s, 6, 6)[0]!.texts[0]!.text.match(/v12/g)).toHaveLength(1);
    expect(s).toEqual(copy);
  });

  it("&로 이은 음은 함께 옮겨 이어진 채로 남는다", () => {
    const s = high([{ pitch: 124, tie: "next" }, { pitch: 124 }]);
    expectSame(s, MOBILE_PROFILE, "이은 음");
    expect(gameScores(s, 6, 6)[0]!.texts[0]!.text).not.toMatch(/v12.*v12/);
  });
});
