import { emptySong, MOBILE_PROFILE, type Player, type Song, type Track } from "@mmlce/core";
import { countCase, instrumentSlots, parseTrackText } from "@mmlce/mml";
import { describe, expect, test } from "vitest";
import { caseKey, countRows, withSlot, type CountedRow, type CountItem } from "../src/lib/instrumentKeyJob";

const P = MOBILE_PROFILE;
const player = (id: string, canonical: string, extra: Partial<Player> = {}): Player => ({ id, name: canonical, instrument: { canonical }, ...extra });
const track = (id: string, playerId: string, text: string): Track => ({ id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, mml: { text } });
const song: Song = {
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [player("p1", "piano"), player("p2", "folk-guitar", { tab: { tuning: "standard", capo: 0 } })],
  tracks: [track("a", "p1", "o2l4cdefg"), track("b", "p2", "o2l4efga")],
};
const SAME = { semitones: 0, instruments: {}, octaves: {} };
const [piano, guitar] = instrumentSlots(song, P) as [ReturnType<typeof instrumentSlots>[0], ReturnType<typeof instrumentSlots>[0]];
function count(items: CountItem[]): CountedRow[] {
  const out: CountedRow[] = [];
  countRows({ song, profile: P, sounding: {}, tuning: { tuning: "standard", capo: 0 }, items }, (row) => out.push(row));
  return out;
}

describe("악기와 조 비교의 줄 세기", () => {
  test("같은 경우는 적은 차례와 상관없이 열쇠가 같고, 지금 악기로 돌아오면 바꾸지 않은 경우와 같다", () => {
    const a = withSlot(withSlot(SAME, piano, "flute", 1), guitar, "lute", 0);
    const b = withSlot(withSlot(SAME, guitar, "lute", 0), piano, "flute", 1);
    expect(caseKey(a)).toBe(caseKey(b));
    expect(caseKey(withSlot(withSlot(SAME, piano, "flute", 1), piano, "piano", 0))).toBe(caseKey(SAME));
  });

  test("auto 줄은 옥타브를 정해서 세고, 정한 옥타브를 함께 돌려준다. 악기 줄은 그 악보만 센다", () => {
    const [row] = count([{ id: "x", case: SAME, slot: piano, auto: "flute" }]);
    expect(row!.case.octaves[piano.key]).toBeGreaterThan(0);
    expect(row!.stats).toEqual(countCase(song, P, row!.case, { playerId: "p1" }));
    expect(row!.stats!.tracks.map((x) => x.trackId)).toEqual(["a"]);
  });

  test("타브에 놓이지 않는 음은 튜닝을 정한 악보만 센다", () => {
    const down = { ...SAME, semitones: -2 };
    const [now, low, own, other] = count([
      { id: "now", case: SAME },
      { id: "low", case: down },
      { id: "own", case: down, slot: guitar },
      { id: "other", case: down, slot: piano },
    ]);
    expect(now!.tabMissing).toBe(0);
    // 두 음 내리면 가장 낮은 줄의 개방현(미)보다 낮아지는 미와 파
    expect(low!.tabMissing).toBe(2);
    expect(own!.tabMissing).toBe(2);
    expect(other!.tabMissing).toBeUndefined();
  });

  test("MIDI 범위를 넘으면 값이 없다", () => {
    expect(count([{ id: "x", case: { ...SAME, semitones: 120 } }])[0]!.stats).toBeUndefined();
  });
});
