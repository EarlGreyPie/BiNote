import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, PC_PROFILE, duoPlayBlock, rat, staffBars, type Song } from "@mmlce/core";
import { chordsPerScore, ensembleSummary, gamePaste, parseTrackText } from "@mmlce/mml";
import { analyzeSong } from "../src/lib/analysis";
import { duoBlockText, partTags } from "../src/lib/duoPlay";
import { roleTable } from "../src/lib/ensembleText";
import { nextExportPick, outputRows } from "../src/lib/output";
import { scoreGroups } from "../src/lib/scores";
import { staffRowLabels } from "../src/lib/staffLayout";
import { staffRows } from "../src/lib/staffRows";
import { translate, type MessageKey, type Params } from "@mmlce/i18n";

// 둘이 나눠 연주(실험실 duoPlay): 내보내기 창의 줄, 트랙 목록·오선보 이름표, 역할표

const say = (key: MessageKey, params?: Params) => translate("ko", key, params);
const words = { say, instrument: (c: string) => say(`inst.${c}` as MessageKey) };
function song(texts: readonly string[], instrument = "lute", duo = true): Song {
  return {
    ...emptySong({ title: "곡", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "", instrument: { canonical: instrument }, ...(duo ? { duoPlay: true as const } : {}) }],
    tempo: [{ at: rat(0), bpm: 100 }],
    tracks: texts.map((text, i) => {
      const id = `t${i + 1}`;
      return { id, playerId: "p1", name: `트랙 ${i + 1}`, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} };
    }),
  };
}
const HIGH = ["o5c", "o5d", "o5e"];
const LOW = ["o3c", "o3d", "o3e"];
const rowsOf = (s: Song) => outputRows(s, MOBILE_PROFILE, analyzeSong(s, MOBILE_PROFILE));
const tagsOf = (s: Song, boxes = true) => partTags(s, scoreGroups(s, chordsPerScore(s, MOBILE_PROFILE)), MOBILE_PROFILE, boxes, words);

describe("둘이 나눠 연주 화면", () => {
  it("내보내기 창: 악보 하나가 연주자마다 한 줄이 되고, 줄의 글은 그 줄을 복사한 글과 같다", () => {
    const s = song([...HIGH, ...LOW.slice(0, 2)]);
    const rows = rowsOf(s);
    expect(rows.map((r) => [r.number, r.person, r.maxChords, r.silent, r.tracks.map((x) => x.trackId)])).toEqual([
      [1, 1, 3, 2, ["t1", "t2", "t3"]],
      [1, 2, 3, 3, ["t4", "t5"]],
    ]);
    for (const row of rows) {
      const ids = row.tracks.map((x) => x.trackId);
      expect(gamePaste(s, ids, chordsPerScore(s, MOBILE_PROFILE), 6, { tempo: true }).text).toBe(row.text);
    }
    // 첫 장을 복사하면 다음은 둘째 장
    const list = rows.map((r) => ({ trackIds: r.tracks.map((x) => x.trackId) }));
    expect(nextExportPick(list, () => false, 6)).toEqual(["t1", "t2", "t3"]);
    expect(nextExportPick(list, (id) => list[0]!.trackIds.includes(id), 6)).toEqual(["t4", "t5"]);
    // 끄면 지금까지와 같은 한 줄
    expect(rowsOf(song([...HIGH, ...LOW], "lute", false)).map((r) => [r.person, r.maxChords, r.tracks.length])).toEqual([[undefined, 6, 6]]);
  });

  it("이름표: 첫째 연주자·2, 오르골은 대마다. 조건이 안 맞는 악보에는 없다", () => {
    const first = (m: ReturnType<typeof tagsOf>) => [...m].filter(([, t]) => t.first).map(([id, t]) => [id, t.text]);
    expect(first(tagsOf(song([...HIGH, ...LOW])))).toEqual([["t1", "첫째 연주자"], ["t4", "둘째 연주자"]]);
    expect(first(tagsOf(song([...HIGH, ...LOW], "music-box", false)))).toEqual([["t1", "오르골 1"], ["t4", "오르골 2"]]);
    expect(tagsOf(song([...HIGH, ...LOW], "music-box", false), false).size).toBe(0);
    expect(tagsOf(song(HIGH, "music-box", false)).size).toBe(0);
    expect(tagsOf(song(HIGH)).size).toBe(0);
  });

  it("오선보: 단 이름 위에 이름표를 적고, 큰보표 한 단에 두 몫이 섞이면 모아 적는다", () => {
    const labels = (s: Song, colors: boolean) =>
      staffRows(s, s.tracks.map((t) => t.id), staffBars(s), new Map(), MOBILE_PROFILE.volume, {}, [], undefined, tagsOf(s)).map((r) => staffRowLabels(r, colors).map((l) => l.name));
    expect(labels(song([...HIGH, LOW[0]!]), false)).toEqual([["첫째 연주자", "트랙 1"], ["트랙 2"], ["트랙 3"], ["둘째 연주자", "트랙 4"]]);
    // 피아노: 높은 1-3번이 위 단, 낮은 4-6번이 아래 단
    const split = song([...HIGH, ...LOW], "piano");
    expect(labels(split, false).map((x) => x[0])).toEqual(["첫째 연주자", "둘째 연주자"]);
    // 1·4·5번이 위 단에 섞인다
    const mixed = song(["o5c", "o3d", "o3e", "o5g", "o5e"], "piano");
    expect(labels(mixed, true)[0]!.slice(-5)).toEqual(["첫째 연주자", "트랙 1", "둘째 연주자", "트랙 4", "트랙 5"]);
    const codes = (s: Song) => analyzeSong(s, MOBILE_PROFILE).song.map((d) => d.code);
    expect(codes(split)).not.toContain("duo-grand-staff");
    expect(codes(mixed)).toContain("duo-grand-staff");
    expect(codes({ ...mixed, players: song([], "piano", false).players })).not.toContain("duo-grand-staff");
  });

  it("역할표와 까닭", () => {
    const s = song([...HIGH, ...LOW]);
    expect(roleTable(s, ensembleSummary(s, MOBILE_PROFILE), words)!.split("\n").slice(2)).toEqual([
      "악보1",
      "두 사람이 각자 악보를 붙여넣고 동시에 시작합니다.",
      "- 첫째 연주자 · 트랙 1-3 류트: (미정)",
      "- 둘째 연주자 · 트랙 4-6 류트: (미정)",
    ]);
    const why = (x: Song, p = MOBILE_PROFILE) => duoBlockText(duoPlayBlock(x, "p1", p), p, say);
    expect(why(s)).toBeUndefined();
    expect(why(song(HIGH))).toBe("음이 있는 트랙이 4개 이상일 때 사용할 수 있습니다.");
    expect(why(song([...HIGH, ...LOW], "gramophone"))).toContain("이미 여러 대로");
    expect(why(s, PC_PROFILE)).toBeUndefined();
  });
});
