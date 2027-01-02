import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, type Note, type Song, type Track } from "@mmlce/core";
import { mergeTracksResult, mergeTracksSong, type MergeTracksOptions } from "@mmlce/mml";
import { gameChars } from "../src/lib/chordTools";
import { planMergeResult, relinkResult, reuseResult, type MergeResultRequest } from "../src/lib/mergeResultPlan";

// 병합 결과를 워커에서 계산해도 화면 쪽에서 바로 계산한 것과 같고, 결과에 든 음은 원래 곡의 음 객체다

/** 피아노 악보 둘(3트랙씩)과 플루트 하나. 길이와 시작이 어긋나 병합하면 빠지는 음, 줄이는 음이 모두 생긴다. 앞 마디에는 굴린 화음이 있다 */
function sample(): Song {
  const track = (index: number, playerId: string, pitch: number): Track => {
    const id = `t${index}`;
    const roll: Note[] = index < 3 ? [{ id: `${id}.r`, start: rat(index, 64), dur: rat(32 - index, 64), pitch: pitch + index, vol: 12, tie: "none" }] : [];
    const notes = Array.from({ length: 24 }, (_, i) => i).filter((i) => (i * 7 + index * 5) % 4 !== 0)
      .map((i): Note => ({ id: `${id}.${i}`, start: rat(8 + i * 2 + (index % 2), 16), dur: rat(1 + ((i + index) % 2), 16), pitch: pitch + ((i * 5 + index) % 9), vol: 8 + ((i + index) % 5), tie: "none" }));
    return { id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, spelling: {}, notes: [...roll, ...notes] };
  };
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "가", instrument: { canonical: "piano" } }, { id: "p2", name: "나", instrument: { canonical: "piano" } }, { id: "f", name: "다", instrument: { canonical: "flute" } }],
    tracks: [track(0, "p1", 72), track(1, "p1", 60), track(2, "p1", 48), track(3, "p2", 67), track(4, "p2", 55), track(5, "p2", 43), track(6, "f", 84)],
  };
}
const LEVEL3: MergeTracksOptions = { keep: ["t0", "t1", "t2"], remove: ["t3", "t4", "t5"], level: 3, choose: "score", trim: true, groups: true, weights: { t0: "guard" }, join: { into: "p1", from: ["p2"] } };
const CASES: readonly [string, MergeTracksOptions][] = [
  ["여러 악보를 하나로", LEVEL3],
  ["한 악보, 3단계", { keep: ["t0", "t1"], remove: ["t2"], level: 3, choose: "score", trim: true, groups: true }],
  ["한 악보, 옛 방법", { keep: ["t0", "t1"], remove: ["t2"], level: 3, priority: "t0" }],
  ["1단계 (그대로 둠)", { keep: ["t0", "t1"], remove: ["t2"], level: 1, choose: "score", groups: true }],
  ["옮길 수 있는 음만", { keep: ["t0", "t1"], remove: ["t2"], level: 1, partial: true }],
];
const request = (song: Song, options: MergeTracksOptions, locked: string[] = []): MergeResultRequest => ({ song, profile: MOBILE_PROFILE, options, locked, slots: true });
/** 워커를 거친 것처럼: 요청도 답도 복사된다 */
const viaWorker = (r: MergeResultRequest) => relinkResult(structuredClone(planMergeResult(structuredClone(r))), r.song);

/** 분수는 값으로만 견주므로 객체가 같은지는 보지 않는다 (0 같은 분수는 코드 상수를 함께 쓴다) */
const isObject = (v: unknown): v is object => typeof v === "object" && v !== null && !("n" in v && "d" in v);
function objectsOf(root: unknown, found = new Set<object>()): Set<object> {
  if (!isObject(root) || found.has(root)) return found;
  found.add(root);
  for (const v of root instanceof Map ? [...root].flat() : root instanceof Set ? root : Object.values(root)) objectsOf(v, found);
  return found;
}
/** 두 결과의 같은 자리마다: 바로 계산한 쪽이 원래 곡의 객체면 다른 쪽도 바로 그 객체다. 함께 가리키던 것은 함께 가리킨다 */
function sameLinks(direct: unknown, other: unknown, own: ReadonlySet<object>, seen = new Map<object, unknown>()): void {
  if (!isObject(direct) || !isObject(other)) return;
  if (own.has(direct)) {
    if (direct !== other) throw new Error("원래 곡의 객체가 아니다");
    return;
  }
  if (seen.has(direct)) {
    if (seen.get(direct) !== other) throw new Error("함께 가리키던 객체가 나뉘었다");
    return;
  }
  seen.set(direct, other);
  const parts = (v: object) => (v instanceof Map ? [...v].flat() : v instanceof Set ? [...v] : Object.values(v));
  const b = parts(other);
  parts(direct).forEach((v, i) => sameLinks(v, b[i], own, seen));
}

describe("워커에서 계산한 병합 결과", () => {
  it.each(CASES)("%s: 바로 계산한 결과와 같고 원래 곡의 음을 가리킨다", (_, options) => {
    const song = sample();
    const before = structuredClone(song);
    const direct = mergeTracksResult(song, MOBILE_PROFILE, options, new Set(), true);
    const result = viaWorker(request(song, options));
    expect(result).toEqual(direct);
    sameLinks(direct, result, objectsOf(song));
    expect(song).toEqual(before);
  });

  it("시험하는 곡에서 빠지는 음, 줄이는 음, 꼬리표가 실제로 나온다", () => {
    const song = sample();
    const result = viaWorker(request(song, LEVEL3));
    expect(result.kept).toBeUndefined();
    const own = new Set(song.tracks.flatMap((t) => t.notes));
    for (const notes of [result.dropped.map((d) => d.note), result.trimmed.flatMap((u) => u.notes), result.moves.map((m) => m.note), [...result.techniques!.tags.keys()]]) {
      expect(notes.length).toBeGreaterThan(0);
      expect(notes.every((n) => own.has(n))).toBe(true);
    }
    // 손대지 않은 트랙은 트랙째 원래 것
    expect(result.song.tracks.find((t) => t.id === "t6")).toBe(song.tracks[6]);
  });

  it("잠근 트랙을 넘긴다", () => {
    const song = sample();
    const options = CASES[1]![1];
    expect(viaWorker(request(song, options, ["t1"]))).toEqual(mergeTracksResult(song, MOBILE_PROFILE, options, new Set(["t1"]), true));
  });

  it("함께 보낸 글자 수는 병합한 곡을 화면 쪽에서 센 것과 같다", () => {
    const song = sample();
    const reply = structuredClone(planMergeResult(structuredClone(request(song, LEVEL3))));
    expect(reply.chars.size).toBeGreaterThan(0);
    expect(reply.chars).toEqual(gameChars(mergeTracksResult(song, MOBILE_PROFILE, LEVEL3).song, MOBILE_PROFILE));
  });

  it("화면 쪽에서 계산했으면 그대로 쓴다", () => {
    const song = sample();
    const reply = planMergeResult(request(song, LEVEL3));
    expect(relinkResult(reply, song)).toBe(reply.result);
  });

  it("적용은 계산해 둔 곡을 쓰고, 다른 곡이면 다시 계산한다", () => {
    const song = sample();
    const result = viaWorker(request(song, LEVEL3));
    const plain = mergeTracksSong(MOBILE_PROFILE, LEVEL3);
    const command = reuseResult(plain, song, result);
    expect(command.apply(song)).toBe(result.song);
    expect(result.song).toEqual(plain.apply(song));
    const other = { ...song, tracks: song.tracks.map((t) => (t.id === "t3" ? { ...t, notes: t.notes.slice(0, 5) } : t)) };
    expect(command.apply(other)).toEqual(plain.apply(other));
    expect(command.invert(song).apply(result.song)).toEqual(song);
  });
});
