import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, toFloat, type Song } from "@mmlce/core";
import { parseTrackText, type TrimLevelResult } from "@mmlce/mml";
import { boundLevel, changedTail, dropCount, dropsByBar, firstLevel, isShorter, joinCount, planTrim, trimMarks } from "../src/lib/trimPlan";

const track = (id: string, text: string) => ({ id, playerId: "p", name: id, color: "", role: "free" as const, mute: false, solo: false, spelling: {}, notes: parseTrackText(id, { text }).notes });
const song: Song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [{ id: "p", name: "", instrument: { canonical: "piano" } }], tracks: [track("a", "c4d4e4f4g4a4b4a4"), track("b", "o3c1c1")] };
const [c, d, e, f, g] = song.tracks[0]!.notes;
const level = (extra: Partial<TrimLevelResult> = {}): TrimLevelResult => ({ level: "inner", fits: true, dropped: [], trimmed: [], heavy: [], hits: [], chars: [], left: 0, ...extra });

describe("한 장으로 줄이기 칸", () => {
  it("한도에 들어가는 가장 낮은 단계를 먼저 선택하고, 없으면 가장 깊은 단계", () => {
    const all = (["sound", "double", "inner"] as const).map((id, i) => level({ level: id, fits: i > 0 }));
    expect(firstLevel(all)).toBe("double");
    expect(firstLevel(all.map((l) => ({ ...l, fits: false })))).toBe("inner");
    expect(firstLevel([])).toBeUndefined();
  });

  it("워커를 거친 결과에서 바뀌지 않은 음과 트랙은 지금 곡의 객체로 되돌린다", () => {
    const after: Song = { ...song, tracks: [{ ...song.tracks[0]!, notes: song.tracks[0]!.notes.slice(1) }, song.tracks[1]!] };
    const got = boundLevel(song, structuredClone(level({ song: after, dropped: [{ trackId: "a", notes: [c!], why: "inner" }] })));
    expect(got.dropped[0]!.notes[0]).toBe(c);
    expect(got.song!.tracks[1]).toBe(song.tracks[1]);
    expect(got.song!.tracks[0]).not.toBe(song.tracks[0]);
    expect(got.song!.tracks[0]!.notes[0]).toBe(d);
  });

  it("빠지는 음을 마디로 묶고, 이어 붙인 음은 따로 센다", () => {
    const l = level({ dropped: [{ trackId: "a", notes: [g!], why: "join" }, { trackId: "a", notes: [c!], why: "inner" }, { trackId: "a", notes: [d!], why: "double" }], heavy: [{ playerId: "p", bar: 1, lost: 2, notes: 5 }] });
    expect([dropCount(l), joinCount(l)]).toEqual([2, 1]);
    const groups = dropsByBar(l, (n) => Math.floor(toFloat(n.start)) + 1);
    expect(groups.map((x) => [x.bar, x.drops.length, x.heavy.length])).toEqual([[1, 2, 1], [2, 1, 0]]);
  });

  it("세 보기 표시: 빠지는 음, 길이가 바뀌는 음과 그 구간, 많이 빠지는 마디. 볼륨만 바뀌는 음은 표시하지 않는다", () => {
    const shorter = { trackId: "a", notes: [d!], end: rat(7, 16) };
    const longer = { trackId: "a", notes: [e!], end: rat(13, 16) };
    expect([isShorter(shorter), isShorter(longer)]).toEqual([true, false]);
    expect(changedTail(shorter).map((n) => [toFloat(n.start), toFloat(n.dur)])).toEqual([[7 / 16, 1 / 16]]);
    expect(changedTail(longer).map((n) => [toFloat(n.start), toFloat(n.dur)])).toEqual([[3 / 4, 1 / 16]]);
    const marks = trimMarks(song, level({ dropped: [{ trackId: "a", notes: [c!], why: "inner" }], trimmed: [shorter, longer, { trackId: "a", notes: [f!], vol: 9 }], heavy: [{ playerId: "p", bar: 1, lost: 2, notes: 5 }] }));
    expect([...marks.dropped]).toEqual([c!.id]);
    expect([...marks.trimmed]).toEqual([d!.id, e!.id]);
    expect(marks.ghosts).toHaveLength(3);
    expect(marks.bands).toEqual([{ from: 0, to: 1, label: "−2", active: true }]);
  });

  it("워커 요청은 그대로 복사할 수 있고 한도 안인 곡은 할 일이 없다", () => {
    const request = structuredClone({ song, profile: MOBILE_PROFILE, locked: [], weights: {}, keep: [], outer: false });
    expect(planTrim(request, () => {}).status).toBe("fits");
  });
});
