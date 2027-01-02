import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, MOBILE_PROFILE, rat, toFloat, type GameProfile, type Note, type Player, type Song, type Track } from "@mmlce/core";
import { fitTrim, gameTimeline, hitLengthSizes, measureTracks, type HitLength, type TrimLevelResult, type TrimOptions } from "../src/index.js";
import { alternateHits, hitGroups, hitSpot, longerEnds } from "../src/percussion.js";

const drum: Player = { id: "d", name: "큰북", instrument: { canonical: "bass-drum" } };
const cymbal: Player = { id: "c", name: "심벌즈", instrument: { canonical: "cymbal" } };
const limit = (chars: number): GameProfile => ({ ...MOBILE_PROFILE, charLimitPerScore: chars });
/** 마디마다 16칸 무늬 (x 치기, X 세게 치기, . 쉬기). 한 번에 32분음표만큼 울린다 */
const track = (id: string, playerId: string, bars: readonly string[], dur = rat(1, 32)): Track => ({
  id,
  playerId,
  name: id,
  color: "#000",
  role: "free",
  mute: false,
  solo: false,
  spelling: {},
  notes: bars.flatMap((bar, b) => [...bar].flatMap((c, i): Note[] => (c === "." ? [] : [{ id: `${id}.${b}.${i}`, start: rat(b * 16 + i, 16), dur, pitch: 60, vol: c === "X" ? 14 : 9, tie: "none" }]))),
});
const song = (tracks: Track[], players: Player[] = [drum]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks });
const beat = (bars: number, fills: readonly number[] = []) => Array.from({ length: bars }, (_, i) => (fills.includes(i) ? "x.xxx.xxx.xxxxxx" : "x..xx.x.x..xx.x."));
const run = (s: Song, p: GameProfile, options: TrimOptions = {}) => fitTrim(s, p, options);
const inner = (s: Song, p: GameProfile, options: TrimOptions = {}): TrimLevelResult => run(s, p, options).levels.find((l) => l.level === "inner")!;
const inBar = (n: Note) => Math.round((toFloat(n.start) % 1) * 16);
const charsOf = (s: Song, id = "t") => measureTracks(s, MOBILE_PROFILE).get(id)!.chars;

describe("타악기 자리 묶음", () => {
  it("박과 박 안 자리를 센다", () => {
    const four = [{ at: rat(0), beats: 4, unit: 4 }];
    expect(hitSpot(four, rat(1))).toEqual({ beat: 1, part: rat(0) });
    expect(hitSpot(four, rat(7, 16))).toEqual({ beat: 2, part: rat(3, 4) });
    // 6/8은 점4분음표가 한 박이다
    expect(hitSpot([{ at: rat(0), beats: 6, unit: 8 }], rat(5, 8))).toEqual({ beat: 2, part: rat(2, 3) });
  });

  it("강세와 필인은 한 단계 높고, 다른 타악기와 겹치면 한 단계 낮다. 마디 첫 박은 묶지 않는다", () => {
    const hits = track("t", "d", [...Array.from({ length: 4 }, () => "x..xx.X.x......."), "x.xx............"]).notes;
    const groups = hitGroups(hits, [], (at) => toFloat(at) % 1 === 0.5);
    const of = (beat: number, part: number, fill = false) => groups.find((g) => g.beat === beat && toFloat(g.part) === part && g.fill === fill)!;
    expect(groups.some((g) => g.beat === 1 && g.part.n === 0)).toBe(false);
    expect(of(1, 0.75)).toMatchObject({ tier: 1, accent: false });
    expect(of(2, 0.5)).toMatchObject({ tier: 3, accent: true });
    expect(of(3, 0)).toMatchObject({ tier: 2, doubled: true });
    expect(of(1, 0.5, true)).toMatchObject({ tier: 3, fill: true });
    expect(of(1, 0.75).hits).toHaveLength(4);
  });

  it("음 길이는 다음 음을 넘지 않게 고른 길이까지만 늘이고 마지막 음은 그대로 둔다", () => {
    const units = track("t", "d", ["xx..x...x......."]).notes.map((n) => [n]);
    const at = (upTo: HitLength) => longerEnds(units, upTo, MOBILE_PROFILE).map((e) => e && toFloat(e));
    expect(at("none")).toEqual([undefined, undefined, undefined, undefined]);
    expect(at("16")).toEqual([1 / 16, 2 / 16, 5 / 16, undefined]);
    expect(at("8")).toEqual([1 / 16, 3 / 16, 6 / 16, undefined]);
    expect(at("4")).toEqual([1 / 16, 4 / 16, 8 / 16, undefined]);
    expect(alternateHits(units, 2).map((t) => t.length)).toEqual([2, 2]);
  });
});

describe("fitTrim 타악기", () => {
  const s = song([track("t", "d", beat(24, [11, 23]))]);
  const size = charsOf(s);

  it("같은 자리의 음을 함께 빼서 한도에 맞추고, 마디 첫 박과 연달아 두 음은 빼지 않는다", () => {
    for (const share of [0.9, 0.8]) {
      const p = limit(Math.floor(size * share));
      const r = inner(s, p);
      expect(r.fits).toBe(true);
      expect(measureTracks(r.song!, p).get("t")!.chars).toBeLessThanOrEqual(p.charLimitPerScore);
      const gone = new Set(r.dropped.map((d) => d.notes[0]!.id));
      expect(gone.size).toBeGreaterThan(0);
      expect(r.dropped.every((d) => d.why === "hit")).toBe(true);
      expect(r.dropped.some((d) => inBar(d.notes[0]!) === 0)).toBe(false);
      const order = s.tracks[0]!.notes;
      order.forEach((n, i) => expect(gone.has(n.id) && gone.has(order[i + 1]?.id ?? "")).toBe(false));
      expect(r.hits.reduce((n, h) => n + h.dropped, 0)).toBe(gone.size);
      // 마지막 묶음만 일부를 되살린다. 나머지 묶음은 되풀이하는 마디마다 함께 빠진다
      expect(r.hits.filter((h) => h.dropped < h.notes && !h.fill).length).toBeLessThanOrEqual(1);
      // 뺀 음만 없는 소리와 같다
      const { mml: _mml, ...rest } = s.tracks[0]!;
      const left = new Map(r.song!.tracks[0]!.notes.map((n) => [toFloat(n.start), n]));
      const expected = song([{ ...rest, notes: order.filter((n) => !gone.has(n.id)).map((n) => ({ ...n, dur: left.get(toFloat(n.start))!.dur, vol: left.get(toFloat(n.start))!.vol })) }]);
      expect(gameTimeline(r.song!, p, "d")).toBe(gameTimeline(expected, p, "d"));
    }
  });

  it("소리만 다듬기는 음을 빼지 않고, 겹친 음까지는 다른 타악기와 함께 치는 음만 뺀다", () => {
    const both = song([track("t", "d", beat(24)), track("h", "c", Array.from({ length: 24 }, () => "x...x...x...x..."))], [drum, cymbal]);
    const p = limit(charsOf(both) - 60);
    const r = run(both, p);
    expect(r.levels[0]).toMatchObject({ level: "sound", dropped: [], hits: [] });
    const double = r.levels[1]!;
    expect(double.dropped.length).toBeGreaterThan(0);
    for (const d of double.dropped) {
      expect(inBar(d.notes[0]!) % 4).toBe(0);
      expect(cmp(d.partner!.notes[0]!.start, d.notes[0]!.start)).toBe(0);
    }
  });

  it("끈 묶음은 빼지 않고 목록에 남는다", () => {
    const p = limit(Math.floor(size * 0.9));
    const first = inner(s, p).hits[0]!;
    const r = inner(s, p, { keepHits: new Set([first.key]) });
    expect(r.hits.find((h) => h.key === first.key)).toMatchObject({ kept: true, dropped: 0 });
    expect(r.dropped.length).toBeGreaterThan(0);
  });

  it("음 길이를 늘이면 음을 빼지 않고 들어가고, 늘이지 않으면 글자 수를 미리 알려 준다", () => {
    const sizes = hitLengthSizes(s, MOBILE_PROFILE, "t");
    expect(sizes.chars.none).toBe(size);
    expect(sizes.chars["16"]).toBeLessThan(size);
    const p = limit(sizes.chars["16"] + 2);
    const none = run(s, p);
    expect(none.percussion).toEqual([{ trackId: "t", limit: p.charLimitPerScore, chars: sizes.chars }]);
    const long = run(s, p, { longer: "16" }).levels[0]!;
    expect(long).toMatchObject({ level: "sound", fits: true, dropped: [] });
    expect(long.trimmed.filter((c) => c.end).length).toBeGreaterThan(s.tracks[0]!.notes.length / 2);
    const notes = long.song!.tracks[0]!.notes;
    notes.forEach((n, i) => i + 1 < notes.length && expect(cmp(add(n.start, n.dur), notes[i + 1]!.start)).toBeLessThanOrEqual(0));
  });
});

it("쉼표 더 메우기는 소리가 줄어드는 악기의 8분음표 쉼표까지 채운다", () => {
  const play = (canonical: string) => song([{ ...track("t", "d", Array.from({ length: 30 }, () => "x.x.x...x.x.x..."), rat(1, 32)) }], [{ ...drum, instrument: { canonical } }]);
  const sound = (canonical: string, moreRest: boolean) => run(play(canonical), limit(charsOf(play(canonical)) - 80), { moreRest, levels: ["sound"] }).levels[0]!;
  expect(sound("piano", false).fits).toBe(false);
  expect(sound("piano", true)).toMatchObject({ fits: true, dropped: [] });
  expect(sound("violin", true).fits).toBe(sound("violin", false).fits);
});
