import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, normalizeTempo, PROFILES, rat, toGame, type Note, type Rat, type Song, type TempoEvent } from "@mmlce/core";
import { parseMml, placeTempoByScore, setTrackNotes, songChordsPerScore } from "@mmlce/mml";
import { read3mle, readBack, readBackNotice, readMmi, write3mle, writeMmi, type FileDiagnostic } from "../src/index.js";

/** 악보마다 트랙 원문들이 있는 곡 */
function songOf(scores: readonly (readonly string[])[], tempo: readonly TempoEvent[], profileId = MOBILE_PROFILE.id): Song {
  const base = emptySong({ title: "다시 읽기", author: "", profileId });
  const lengths = PROFILES[profileId]!.length;
  return {
    ...base,
    tempo: [...tempo],
    players: scores.map((_, p) => ({ id: `p${p}`, name: `악보 ${p + 1}`, instrument: { canonical: "piano", program: 21 } })),
    tracks: scores.flatMap((texts, p) =>
      texts.map((text, k) => ({
        id: `t${p}-${k}`,
        playerId: `p${p}`,
        name: `트랙 ${p + 1}-${k + 1}`,
        color: "#888888",
        role: "free" as const,
        mute: false,
        solo: false,
        spelling: {},
        notes: parseMml(text, { lengths }).notes.map((n, i) => ({ id: `n${p}-${k}-${i}`, start: n.start, dur: n.dur, pitch: n.pitch, vol: n.vol, tie: n.tie })),
        ...(profileId === MOBILE_PROFILE.id ? { mml: { text } } : {}),
      })),
    ),
  };
}

const notices = (list: readonly FileDiagnostic[]) => list.filter((d) => d.code === "file-read-back");
const edit = (song: Song, id: string, change: (n: Note, i: number) => Note | undefined): Song => ({
  ...song,
  tracks: song.tracks.map((t) => (t.id === id ? { ...t, notes: t.notes.flatMap((n, i) => change(n, i) ?? []) } : t)),
});

describe("저장한 글을 다시 읽어 곡과 견주기", () => {
  const song = songOf([["t150l4cdefgab>c"], ["o3l1cc"]], [{ at: rat(0), bpm: 150 }, { at: rat(1), bpm: 90 }]);

  it("같은 곡이면 알릴 것이 없다", () => {
    expect(readBack(song, song)).toEqual({ count: 0 });
  });

  it("빠진 음, 더 생긴 음, 높이·볼륨·길이가 다른 음을 음마다 하나로 센다", () => {
    expect(readBack(song, edit(song, "t0-0", (n, i) => (i === 2 ? undefined : n)))).toEqual({ count: 1, first: { trackId: "t0-0", at: rat(1, 2) } });
    expect(readBack(edit(song, "t0-0", (n, i) => (i === 2 ? undefined : n)), song).count).toBe(1);
    expect(readBack(song, edit(song, "t0-0", (n, i) => (i === 1 ? { ...n, pitch: n.pitch + 12 } : i === 3 ? { ...n, vol: 3 } : i === 5 ? { ...n, dur: rat(1, 8) } : n))).count).toBe(3);
  });

  it("템포가 사라지면 그 뒤에 울리는 음을 모두 센다", () => {
    const lost = { ...song, tempo: [{ at: rat(0), bpm: 150 }] };
    expect(readBackNotice(song, lost)).toMatchObject([{ level: "warning", code: "file-read-back", params: { bar: 2 } }]);
    // 앞 마디 음 4개와 둘째 트랙 첫 음은 그대로 울린다
    expect(readBack(song, lost).count).toBe(5);
  });

  it("&로 나뉜 한 음과 이은 음은 같은 소리다", () => {
    const long = songOf([["l1c"]], [{ at: rat(0), bpm: 120 }]);
    const pieces = songOf([["l2c&c"]], [{ at: rat(0), bpm: 120 }]);
    expect(readBack(long, pieces).count).toBe(0);
    expect(readBack(long, songOf([["l2cc"]], [{ at: rat(0), bpm: 120 }])).count).toBe(2);
  });
});

/** 저장한 뒤 다시 읽은 결과가 곡과 같은지는 파일마다 이미 시험한다. 여기서는 멀쩡한 저장에 헛알림을 내지 않는지 본다 */
describe("멀쩡하게 저장한 곡에는 알리지 않는다", () => {
  let seed = 20261222;
  const roll = (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
  const pick = <T,>(items: readonly T[]) => items[roll(items.length)]!;
  const PLAIN = ["1", "2", "4", "8", "2.", "4.", "12", "16", "24", "32"];
  const TUPLETS = [...PLAIN, "5", "7", "9", "64"];
  const body = (lengths: readonly string[]) => () =>
    Array.from({ length: 1 + roll(12) }, () => (roll(4) ? "" : pick(["v5", "v12", "o3", "o5", "o0", "o8", "v0"])) + pick(["c", "e", "g+", "b-", "r"]) + pick(lengths) + (roll(6) ? "" : "&")).join("") +
    Array.from({ length: roll(3) }, () => "r" + pick(lengths)).join("");
  const random = (profileId: string): Song => {
    // 5·7·9잇단 음 가운데의 템포는 쓸 자리가 없어 수십 ms 넘게 밀리는 일이 드물게 있다 (그때는 알리는 것이 맞다). 잇단이 있으면 템포는 처음에만 둔다
    const tuplets = !roll(3);
    const scores = Array.from({ length: 1 + roll(3) }, () => Array.from({ length: 1 + roll(4) }, body(tuplets ? TUPLETS : PLAIN)));
    const ends = scores.flat().flatMap((t) => { const p = parseMml(t); return [p.gameEnd, p.end]; });
    const at = (): Rat => (roll(2) ? pick(ends) : rat(roll(96), 16));
    const tempo = normalizeTempo([...(roll(5) ? [{ at: rat(0), bpm: 40 + roll(200) }] : []), ...Array.from({ length: tuplets ? 0 : roll(roll(8) ? 5 : 30) }, () => ({ at: at(), bpm: 40 + roll(200) }))]);
    let song = songOf(scores, tempo, profileId);
    // 반쯤은 음을 고쳐 출력기로 새로 쓰게 한다
    for (const t of song.tracks) if (!roll(2) && t.notes.length > 0) song = setTrackNotes(t.id, t.notes.map((n) => (roll(3) ? n : { ...n, vol: 1 + roll(15) }))).apply(song);
    return song;
  };
  const runs = Number(process.env.READBACK_FUZZ ?? 400);
  const check = (write: (song: Song) => FileDiagnostic[], profileId: string) => {
    const failed: string[] = [];
    for (let i = 0; i < runs; i++) {
      const song = random(profileId);
      // 음 경계에서 게임의 가장 짧은 길이보다 가까운 템포는 쓸 자리가 없어 빠지는 일이 드물게 있다. 그 저장은 실제로 때가 어긋나므로 알리는 것이 맞다
      const dropped: TempoEvent[] = [];
      placeTempoByScore(toGame(song), songChordsPerScore(song), undefined, undefined, dropped);
      if (dropped.length > 0) continue;
      const found = notices(write(song));
      if (found.length > 0) failed.push(JSON.stringify({ found, tempo: song.tempo, tracks: song.tracks.map((t) => t.mml?.text ?? t.notes.map((n) => `${n.pitch}@${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}${n.tie}`)) }));
    }
    expect(failed.length, failed.sort((a, b) => a.length - b.length)[0]).toBe(0);
  };
  it.each(["mobile", "pc"])(".mml (%s)", (id) => check((s) => write3mle(s).diagnostics, id));
  it.each(["mobile", "pc"])(".mmi (%s)", (id) => check((s) => writeMmi(s).diagnostics, id));
  it(".mmi 마비꼬 틱 셈으로 쓰기", () => check((s) => writeMmi(s, { ticks: true }).diagnostics, "mobile"));
});

describe("전에 있던 저장 버그를 이 검사가 잡는다", () => {
  const ends = [{ at: rat(0), bpm: 150 }, { at: rat(3), bpm: 90 }];
  it(".mml: 먼저 끝나는 악보 끝에 앞 빠르기를 적은 파일", () => {
    const song = songOf([["l1ccccc"], ["l1eer1r1"]], ends);
    const text = write3mle(song).text;
    expect(notices(write3mle(song).diagnostics)).toEqual([]);
    const bad = text.replace(/(l1eer1|e\.?[^\r\n]*r1)t90/, "$1t150");
    expect(bad).not.toBe(text);
    expect(readBack(song, read3mle(bad).song).count).toBeGreaterThan(0);
  });
  it(".mmi: 끝에 앞 빠르기를 적은 파일", () => {
    const song = songOf([["l1ccccc", "l1eer1r1"]], ends);
    const text = writeMmi(setTrackNotes("t0-0", song.tracks[0]!.notes.map((n) => ({ ...n, vol: 9 }))).apply(song)).text;
    const bad = text.replace(/r1t90/, "r1t150");
    expect(bad).not.toBe(text);
    const model = edit(song, "t0-0", (n) => ({ ...n, vol: 9 }));
    expect(readBack(model, readMmi(text).song).count).toBe(0);
    expect(readBack(model, readMmi(bad).song).count).toBeGreaterThan(0);
  });
});
