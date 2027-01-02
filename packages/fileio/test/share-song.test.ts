import { readFileSync } from "node:fs";
import { emptySong, maxChordsOf, rat, songProfile, type Note, type Song, type Track } from "@mmlce/core";
import { ensembleSummary, gameScores, parseMml, textMatches, widestLimit } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { readProject, readShareText, SHARE_NAME_MAX, shareText, ShareTextError } from "../src/index.js";

const example = (id: string) => {
  const read = readProject(readFileSync(new URL(`../../../apps/web/src/examples/${id}.mme`, import.meta.url), "utf8"));
  return read.snapshots.find((s) => s.id === "final")!.song;
};
const gameTexts = (song: Song) => {
  const profile = songProfile(song);
  return gameScores(song, (id) => maxChordsOf(profile, song.players.find((p) => p.id === id)?.instrument.canonical), profile.maxChordsPerPlayer, widestLimit(profile)).map((s) => s.text);
};
/** 트랙마다 이어 친 음, 템포 자리, 글자 수가 같다. 음 가운데에 템포가 있으면 "t140&c"와 "&t140c"처럼 이음표 자리만 다를 수 있다 */
const expectSameGame = (back: Song, song: Song) => {
  const [a, b] = [gameTexts(song), gameTexts(back)];
  expect(b).toHaveLength(a.length);
  a.forEach((text, k) => {
    const [x, y] = [text, b[k]!].map((s) => s.slice(4, -1).split(",").map((part) => ({ size: part.length, ...parseMml(part) })));
    expect(y!.map((p) => [p.size, p.tempo.map((e) => [e.at, e.bpm]), p.end])).toEqual(x!.map((p) => [p.size, p.tempo.map((e) => [e.at, e.bpm]), p.end]));
    x!.forEach((p, i) => expect(textMatches(y![i]!.notes, p.notes, undefined), `${text} ${b[k]}`).toBe(true));
  });
};
const written = (song: Song) => {
  const out = shareText(song);
  if (!("text" in out)) throw new Error("blocked");
  return out.text;
};
const track = (id: string, playerId: string, notes: readonly [number, number, number, number, number][], more: Partial<Track> = {}): Track => ({
  id,
  playerId,
  name: `트랙 ${id}`,
  color: "#112233",
  role: "free",
  mute: false,
  solo: false,
  notes: notes.map(([n, d, dn, dd, pitch], i): Note => ({ id: `${id}.${i}`, start: rat(n, d), dur: rat(dn, dd), pitch, vol: 8 + (i % 3), tie: "none" })),
  spelling: {},
  ...more,
});
const bars = (count: number, pitch: number): [number, number, number, number, number][] => Array.from({ length: count }, (_, i) => [i, 1, 1, 1, pitch + (i % 5)]);

/** 악보 셋: 류트 + 플루트 트랙, 오르골 6트랙(두 대로 나뉜다), 번호로만 아는 악기 */
function mixed(): Song {
  return {
    ...emptySong({ title: "밤  산책", author: "얼그레이", profileId: "mobile" }),
    tempo: [{ at: rat(0), bpm: 96 }, { at: rat(5, 2), bpm: 140 }, { at: rat(6), bpm: 72 }],
    timeSig: [{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 3, unit: 4 }, { at: rat(13, 4), beats: 6, unit: 8 }],
    keys: [{ at: rat(0), fifths: -3 }, { at: rat(13, 4), fifths: 2 }],
    markers: [{ id: "m", at: rat(0), label: "비밀 메모", kind: "memo" }],
    players: [
      { id: "p1", name: "기타", instrument: { canonical: "lute", program: 0, packId: "내 팩.dls" }, tab: { tuning: "custom", capo: 2, strings: [64, 59, 55, 50, 45, 36] } },
      { id: "p2", name: "오르골", instrument: { canonical: "music-box" } },
      { id: "p3", name: "모르는 악기", instrument: { canonical: "mabi:901", program: 901 } },
    ],
    tracks: [
      track("a", "p1", bars(8, 60), { mute: true }),
      ...[1, 2, 3, 4, 5, 6].map((n) => track(`b${n}`, "p2", bars(n, 60 + n))),
      track("c", "p1", bars(7, 72), { instrument: { canonical: "flute" }, name: "가락, 둘; \"셋\"" }),
      track("d", "p1", []),
      track("e", "p3", [[0, 1, 1, 12, 60], [1, 12, 1, 12, 62], [1, 6, 1, 12, 64], [1, 4, 3, 8, 65]]),
    ],
    sources: [],
    roles: [{ seat: "p1", who: "홍길동" }],
  };
}

describe("공유 링크의 글", () => {
  for (const id of ["ode-to-joy", "danny-boy", "turkish-march"]) {
    it("트랙이 없거나 빈 트랙뿐인 곡도 던지지 않는다", () => {
    const none: Song = { ...mixed(), tracks: [] };
    expect("text" in shareText(none)).toBe(true);
    expect("text" in shareText({ ...none, players: [] })).toBe(true);
    expect("text" in shareText({ ...none, tracks: [track("a", "p1", [])] })).toBe(true);
    const half: Song = { ...none, tracks: [track("a", "p1", bars(2, 60)), track("b", "p2", [])] };
    expect(readShareText(written(half)).tracks.map((t) => t.notes.length)).toEqual([2, 0]);
    const many: Song = { ...none, tracks: Array.from({ length: 20 }, (_, i) => track(`m${i}`, "p1", bars(1, 50 + i))) };
    expect(readShareText(written(many)).tracks).toHaveLength(20);
  });
  it(`예제 ${id}: 다시 읽은 곡의 게임 글이 글자까지 같다`, () => {
      const song = example(id);
      const back = readShareText(written(song));
      expect(gameTexts(back)).toEqual(gameTexts(song));
      expect(back.timeSig).toEqual(song.timeSig);
      expect(back.players.map((p) => p.tab)).toEqual(song.players.map((p) => p.tab));
      expect(back.tracks.map((t) => t.name)).toEqual(song.tracks.map((t) => t.name));
    });
  }

  it("여러 악보: 게임 글, 박자, 조표, 조율, 악기, 이름, 템포와 합주 안내 값이 같다", () => {
    const song = mixed();
    const back = readShareText(written(song));
    expectSameGame(back, song);
    expect(back.tempo.filter((e) => e.at.n < 8 * e.at.d)).toEqual(song.tempo);
    expect(back.timeSig).toEqual(song.timeSig);
    expect(back.keys).toEqual(song.keys);
    expect(back.players.map((p) => [p.name, p.instrument.canonical, p.tab])).toEqual(song.players.map((p) => [p.name, p.instrument.canonical, p.tab]));
    expect(back.players[2]!.instrument.program).toBe(901);
    // 트랙은 악보 차례로 모인다
    expect(back.tracks.map((t) => [t.name, t.instrument?.canonical])).toEqual(["a", "c", "d", "b1", "b2", "b3", "b4", "b5", "b6", "e"].map((id) => song.tracks.find((t) => t.id === id)!).map((t) => [t.name, t.instrument?.canonical]));
    const [a, b] = [ensembleSummary(song), ensembleSummary(back)];
    expect({ people: b.people, props: b.props, seconds: b.seconds, bars: b.bars, tempo: b.tempo, over: b.over.length }).toEqual({ people: a.people, props: a.props, seconds: a.seconds, bars: a.bars, tempo: a.tempo, over: a.over.length });
  });

  it("둘이 나눠 연주하는 악보는 받은 쪽도 두 장으로 나뉜다. 켜지 않은 악보에는 아무것도 적지 않는다", () => {
    const base = mixed();
    const song = { ...base, players: base.players.map((p, i) => (i === 0 ? { ...p, duoPlay: true as const } : p)) };
    expect(readShareText(written(song)).players.map((p) => p.duoPlay)).toEqual([true, undefined, undefined]);
    expect(written(base)).not.toContain('"d":1');
  });

  it("작업 메모, 맡을 사람, 사운드팩 이름, 뮤트는 담지 않는다", () => {
    const text = written(mixed());
    for (const secret of ["비밀 메모", "홍길동", "내 팩"]) expect(text).not.toContain(secret);
    expect(readShareText(text).tracks.every((t) => !t.mute)).toBe(true);
  });

  it("긴 음 가운데의 템포처럼 글만으로 되살아나지 않는 템포는 따로 담는다", () => {
    const song: Song = { ...mixed(), tempo: [{ at: rat(0), bpm: 100 }, { at: rat(1, 2), bpm: 150 }], players: [mixed().players[0]!], tracks: [track("a", "p1", [[0, 1, 4, 1, 60]])] };
    const back = readShareText(written(song));
    expect(back.tempo).toEqual(song.tempo);
    expectSameGame(back, song);
  });

  it("셋잇단음표는 담고, 게임에서 쓸 수 없는 길이는 트랙을 알려 막는다", () => {
    const one = (notes: readonly [number, number, number, number, number][]): Song => ({ ...mixed(), players: [mixed().players[0]!], tracks: [track("a", "p1", notes)] });
    expect("text" in shareText(one([[0, 1, 1, 12, 60]]))).toBe(true);
    expect(shareText(one([[0, 1, 1, 128, 60]]))).toEqual({ blocked: ["a"] });
  });

  it("긴 제목과 이름은 자른다", () => {
    const song = { ...mixed(), meta: { title: "가".repeat(500), author: "", profileId: "mobile" } };
    expect([...readShareText(written(song)).meta.title]).toHaveLength(SHARE_NAME_MAX);
  });

  it("깨진 글과 모르는 게임을 가려낸다", () => {
    const code = (text: string) => {
      try {
        readShareText(text);
        return "ok";
      } catch (e) {
        return (e as ShareTextError).reason;
      }
    };
    const text = written(mixed());
    expect(code("")).toBe("broken");
    expect(code("MML@c;")).toBe("broken");
    expect(code(text.slice(0, text.lastIndexOf("\n")))).toBe("broken");
    expect(code(text.replace('"c":[', '"c":["더",'))).toBe("broken");
    expect(code(text.replace('"m":[[0,1,4,1]', '"m":[[[1,0],1,4,1]'))).toBe("broken");
    expect(code(text.replace('"g":"mobile"', '"g":"next"'))).toBe("newer");
  });
});
