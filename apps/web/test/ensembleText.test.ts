import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, type Player, type Song, type Track } from "@mmlce/core";
import { LOCALES, translate, type Locale } from "@mmlce/i18n";
import { ensembleSummary, parseTrackText } from "@mmlce/mml";
import { instrumentNameIn } from "../src/lib/instrumentLabel";
import { clocks, ensembleLine, heardSong, numberRanges, ROLE_TABLE_LIMIT, roleTable, tempoText, type EnsembleWords } from "../src/lib/ensembleText";

const words = (locale: Locale): EnsembleWords => ({ say: (key, params) => translate(locale, key, params), instrument: (canonical) => instrumentNameIn(locale, canonical) });
const track = (id: string, playerId: string, own?: string): Track => ({
  id,
  playerId,
  name: id,
  color: "",
  role: "free",
  mute: id === "p1a",
  solo: id === "p1b",
  notes: parseTrackText(id, { text: "c1" }).notes,
  spelling: {},
  ...(own ? { instrument: { canonical: own } } : {}),
});
/** 악보마다 첫 연주자 1트랙 + 플루트 5트랙 */
function song(scores: number, title = "밤 산책"): Song {
  const players: Player[] = Array.from({ length: scores }, (_, i) => ({ id: `p${i + 1}`, name: "", instrument: { canonical: "piano" } }));
  return {
    ...emptySong({ title, author: "", profileId: "mobile" }),
    players,
    tracks: players.flatMap((p) => ["a", "b", "c", "d", "e", "f"].map((x, i) => track(p.id + x, p.id, i ? "flute" : undefined))),
    tempo: [{ at: rat(0), bpm: 96 }],
  };
}
const sum = (s: Song) => ensembleSummary(s, MOBILE_PROFILE);

describe("합주 안내 글", () => {
  it("트랙 차례, 템포, 악보 길이를 짧게 적는다", () => {
    expect(numberRanges([5, 1, 2, 3])).toBe("1-3, 5");
    expect(tempoText({ min: 96, max: 96 })).toBe("t96");
    expect(tempoText({ min: 90, max: 140 })).toBe("t90-140");
    expect(clocks([65, 130])).toEqual(["1:05", "2:10"]);
    expect(clocks([65.21, 65.9])).toEqual(["1:05.2", "1:05.9"]);
  });

  it("역할표: 정한 사람은 이름으로, 안 정한 자리는 (미정)", () => {
    const s = { ...song(1), roles: [{ seat: "p1", who: "얼그레이" }] };
    const text = roleTable(s, sum(s), words("ko"))!;
    expect(text.split("\n").slice(0, 5)).toEqual(["밤 산책 합주 안내", "연주자 6명 · 2초 · 1마디 · t96", "악보1", "- 트랙 1 피아노: 얼그레이", "- 트랙 2 플루트: (미정)"]);
    expect(ensembleLine(sum(s), words("ko"), true)).toBe("연주자 6명 · 2초 · 1마디 · t96 · 트랙 6개");
  });

  it("다섯 언어 모두: 24자리에 긴 이름이어도 한도 안이고, 줄이면 마디 수, 이름 차례로 줄인다", () => {
    const s = song(4, "아주 긴 곡 제목".repeat(12));
    const named: Song = { ...s, roles: sum(s).seats.map((x) => ({ seat: x.id, who: "가나다라마바사아자차".repeat(4) })) };
    for (const locale of LOCALES) {
      const say = words(locale);
      const text = roleTable(named, sum(named), say)!;
      expect(text.length).toBeLessThanOrEqual(ROLE_TABLE_LIMIT);
      expect(text).not.toMatch(/[~*_`|]/);
      expect(text.match(/^- /gm)).toHaveLength(24);
      const full = roleTable(named, sum(named), say, 1e6)!;
      const brief = roleTable(named, sum(named), say, full.length - 1)!;
      expect(brief).toContain(named.roles![0]!.who);
      expect(brief.length).toBeLessThan(full.length);
      expect(roleTable(named, sum(named), say, 100)).toBeUndefined();
    }
  });

  it("듣기는 고른 트랙만 소리 나는 곡을 따로 만들고, 곡의 뮤트와 솔로는 그대로 둔다", () => {
    const s = song(1);
    expect(heardSong(s, ["p1a"]).tracks.map((t) => [t.mute, t.solo])).toEqual([[false, false], ...Array(5).fill([true, false])]);
    expect(heardSong(s).tracks.some((t) => t.mute || t.solo)).toBe(false);
    expect(s.tracks[0]!.mute && s.tracks[1]!.solo).toBe(true);
  });
});
