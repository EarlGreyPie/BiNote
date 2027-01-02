import { emptySong, KEY_FIFTHS, MOBILE_PROFILE, rat, type Song, type Track } from "@mmlce/core";
import { parseTrackText } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { keyToOffer, parseKeySuggest, pickedFifths, suggestedFifths, suggestedValue, suggestKeyFor } from "../src/lib/keySuggest";

// 조표 제안(실험실 keySuggest): 곡에서 음 모으기, 알림을 띄울지, 추천 줄 값

/** 사장조 선율 (l4, 세 번 되풀이하면 온음표 15개) */
const G_TUNE = "l4o4gb>d<b>cedc<bagbab>f+dgd<bg".repeat(3);
const C_TUNE = "l4o4cegefagfedcedgbg>c<gec".repeat(3);

function song(parts: readonly { text: string; instrument?: string; mute?: boolean }[], keys?: Song["keys"]): Song {
  return {
    ...emptySong({ title: "곡", author: "", profileId: "mobile" }),
    players: parts.map((p, i) => ({ id: `p${i}`, name: "", instrument: { canonical: p.instrument ?? "lute" } })),
    tracks: parts.map((p, i): Track => ({ id: `t${i}`, playerId: `p${i}`, name: `트랙 ${i + 1}`, color: "", role: "free", mute: !!p.mute, solo: false, notes: parseTrackText(`t${i}`, { text: p.text }).notes, spelling: {} })),
    ...(keys ? { keys } : {}),
  };
}

describe("조표 제안: 곡", () => {
  it("확실하면 알릴 조표를 주고, 다장조로 보이는 곡은 추천만 있고 알리지 않는다", () => {
    expect(keyToOffer(song([{ text: G_TUNE }]), MOBILE_PROFILE)).toBe(1);
    const c = song([{ text: C_TUNE }]);
    expect(suggestKeyFor(c, MOBILE_PROFILE)).toMatchObject({ fifths: 0, sure: true });
    expect(keyToOffer(c, MOBILE_PROFILE)).toBeUndefined();
  });

  it("조표가 하나라도 있으면(다장조로 정한 것 포함) 제안하지 않는다", () => {
    for (const fifths of [0, 3]) expect(suggestKeyFor(song([{ text: G_TUNE }], [{ at: rat(0), fifths }]), MOBILE_PROFILE)).toBeUndefined();
    expect(suggestKeyFor(song([{ text: G_TUNE }], [{ at: rat(4), fifths: 2 }]), MOBILE_PROFILE)).toBeUndefined();
    expect(keyToOffer(song([{ text: G_TUNE }], []), MOBILE_PROFILE)).toBe(1);
  });

  it("모든 악보의 트랙을 끈 것까지 세고, 타악기 트랙은 뺀다", () => {
    const drum = MOBILE_PROFILE.pitchlessInstruments[0]!;
    const noise = "l1o4" + "c+d+f+g+a+".repeat(20);
    expect(keyToOffer(song([{ text: G_TUNE }, { text: noise, instrument: drum }]), MOBILE_PROFILE)).toBe(1);
    expect(keyToOffer(song([{ text: G_TUNE }, { text: noise }]), MOBILE_PROFILE)).not.toBe(1);
    expect(keyToOffer(song([{ text: G_TUNE, mute: true }]), MOBILE_PROFILE)).toBe(1);
    expect(suggestKeyFor(song([{ text: G_TUNE, instrument: drum }]), MOBILE_PROFILE)).toBeUndefined();
  });

  it("빈 곡과 음이 적은 곡은 제안이 없다", () => {
    expect(suggestKeyFor(song([]), MOBILE_PROFILE)).toBeUndefined();
    expect(suggestKeyFor(song([{ text: "o4gab" }]), MOBILE_PROFILE)).toBeUndefined();
  });
});

describe("조표 제안: 추천 줄과 설정", () => {
  it("확실하면 하나, 아니면 후보 둘", () => {
    expect(suggestedFifths(undefined)).toEqual([]);
    expect(suggestedFifths({ fifths: 1, alt: 2, lead: 0.3, sure: true })).toEqual([1]);
    expect(suggestedFifths({ fifths: 1, alt: 2, lead: 0.1, sure: false })).toEqual([1, 2]);
  });

  it("추천 줄 값은 목록 값과 겹치지 않고 같은 조표로 읽힌다", () => {
    for (const f of KEY_FIFTHS) {
      expect(suggestedValue(f)).not.toBe(String(f));
      expect(pickedFifths(suggestedValue(f))).toBe(f);
      expect(pickedFifths(String(f))).toBe(f);
    }
  });

  it("설정은 처음에 켜져 있고 끈 것만 기억한다", () => {
    expect([null, "1", "0"].map(parseKeySuggest)).toEqual([true, true, false]);
  });
});
