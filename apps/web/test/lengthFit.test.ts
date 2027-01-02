import { add, cmp, History, MADE_TOOLS, emptySong, fitSounds, keepReceived, matchReceived, mul, planLengthFit, rat, storedMatch, type Song } from "@mmlce/core";
import { canWriteExactly, parseTrackText } from "@mmlce/mml";
import { MOBILE_PROFILE, shortestLength } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { projectObject } from "@mmlce/fileio";
import { lengthFitCommand } from "@mmlce/mml";
import { mmeFromObject } from "../../../packages/mme/src/index";
import { barsText, fitRequest, heardSong, LENGTH_FIT_CHOICE, lengthFitMade, parseLengthFitChoice, parseLengthFitMade, pianoConfirmed, stripRows, withPlan } from "../src/lib/lengthFit";

const song = (...texts: string[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
  players: [{ id: "p1", name: "악보", instrument: { canonical: "piano" } }],
  tracks: texts.map((text, k) => ({ id: `t${k + 1}`, playerId: "p1", name: `${k + 1}`, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(`t${k + 1}`, { text }).notes, spelling: {}, mml: { text } })),
});
const RANGE = [rat(0), rat(1)] as const;
const OPTIONS = { canWrite: (d: Parameters<typeof canWriteExactly>[0]) => canWriteExactly(d, MOBILE_PROFILE.length), shortest: shortestLength(MOBILE_PROFILE.length), locked: new Set<string>(), join: true, move: true, fadeEnd: () => undefined };

/** t120 4분음표 4개를 8분음표만 누르고, 페달은 앞의 두 박을 잇는 연주 */
function fitted() {
  const base = song("t120l4o4cdef", "");
  const sounds = fitSounds(base, RANGE, new Set(["t1"]), new Set());
  const match = matchReceived(base, sounds, {
    sounds: [60, 62, 64, 65].map((pitch, i) => ({ pitch, start: i * 0.5, hand: i * 0.5 + 0.25, pedal: i < 2 ? 1 : i * 0.5 + 0.25 })),
    pedals: [{ down: 0, up: 1 }],
  } as unknown as Parameters<typeof matchReceived>[2]);
  return { base, sounds, match, fit: planLengthFit(base, sounds, match, OPTIONS) };
}

describe("받아 적기 요청과 피아노 엔진 확인", () => {
  it("합주는 악기 분리를 켜서 보내고, 나눌 수 없으면 피아노 엔진도 켜지 않는다", () => {
    expect(fitRequest("solo", { piano: true, separate: true })).toEqual({ instrument: "piano" });
    expect(fitRequest("ensemble", { piano: true, separate: true })).toEqual({ separate: "on", piano_engine: "transkun" });
    expect(fitRequest("ensemble", { piano: false, separate: true })).toEqual({ separate: "on" });
    expect(fitRequest("ensemble", { piano: true, separate: false })).toEqual({});
  });
  it("독주는 transkun이나 페달로 확인한다", () => {
    expect(pianoConfirmed("solo", "transkun", false)).toBe(true);
    expect(pianoConfirmed("solo", "", true)).toBe(true);
    expect(pianoConfirmed("solo", "fusion", false)).toBe(false);
  });
  it("합주는 나눈 피아노 소리에서 나온 것만 믿는다", () => {
    expect(pianoConfirmed("ensemble", "stems", true)).toBe(true);
    expect(pianoConfirmed("ensemble", "stems", false)).toBe(true);
    expect(pianoConfirmed("ensemble", "stems", false, ["piano_stem_without_transkun"])).toBe(false);
    expect(pianoConfirmed("ensemble", "stems", false, [], false)).toBe(false);
    // 섞인 소리 전체를 피아노로 적은 것
    expect(pianoConfirmed("ensemble", "transkun", true)).toBe(false);
    expect(pianoConfirmed("ensemble", "", true)).toBe(true);
  });
});

describe("원곡에 길이 맞추기 창의 계산", () => {
  it("미리 보기 띠: 손 길이는 바뀐 음과 줄어드는 부분, 페달 울림은 늘어난 부분과 옮겨 간 트랙", () => {
    const { base, match, fit } = fitted();
    expect(match.matched).toBe(4);
    const [hand, held] = [withPlan(base, fit.hand.changes), withPlan(base, fit.pedal.changes)];
    const first = stripRows(base, hand, hand, RANGE, new Set(["t1"]));
    expect(first).toHaveLength(1);
    expect(first[0]!.bars.map((b) => [b.kind, b.from, b.to]).slice(0, 2)).toEqual([["hand", 0, 0.125], ["gone", 0.125, 0.25]]);
    const second = stripRows(base, hand, held, RANGE, new Set(["t1"]));
    expect(second.flatMap((r) => r.bars).some((b) => b.kind === "pedal" && b.to === 0.5)).toBe(true);
    if (fit.pedal.moved > 0) expect(second.map((r) => r.trackId)).toEqual(["t1", "t2"]);
  });
  it("범위 밖의 음은 띠에 없다", () => {
    const base = song("t120l1o4cd");
    expect(stripRows(base, base, base, [rat(1), rat(2)], new Set(["t1"]))[0]!.bars).toHaveLength(1);
  });
  it("보관한 길이로 다시 맞추면 같은 결과가 된다", () => {
    const { base, sounds, match, fit } = fitted();
    const kept = withPlan(base, keepReceived(base, match));
    const again = fitSounds(kept, RANGE, new Set(["t1"]), new Set());
    const stored = storedMatch(again);
    expect([stored.matched, stored.eligible]).toEqual([sounds.length, sounds.length]);
    const ends = (s: Song) => s.tracks.flatMap((t) => t.notes.map((n) => [n.id, add(n.start, n.dur)]));
    expect(ends(withPlan(kept, planLengthFit(kept, again, stored, OPTIONS).hand.changes))).toEqual(ends(withPlan(base, fit.hand.changes)));
  });
  it("들어 보기: 원곡만이면 음은 남기고 소리만 없애고, 앞 트랙만이면 나머지를 비운다", () => {
    const base = song("l4cd", "l4ef");
    expect(heardSong(base, "reference").tracks.flatMap((t) => t.notes).every((n) => n.vol === 0)).toBe(true);
    expect(heardSong(base, "reference").tracks[0]!.notes).toHaveLength(2);
    expect(heardSong(base, "now", new Set(["t1"])).tracks.map((t) => t.notes.length)).toEqual([2, 0]);
    expect(heardSong(base, "now")).toBe(base);
  });
  it("만든 기록과 기억한 고르기를 읽고, 모르는 모양은 처음 값으로", () => {
    const choice = { pedal: true, join: false, move: false, instrument: "ensemble" } as const;
    const made = parseLengthFitMade(JSON.parse(JSON.stringify(lengthFitMade(choice, [rat(1, 3), rat(2)], ["a"]))));
    expect(made).toEqual({ ...choice, range: [rat(1, 3), rat(2)], tracks: ["a"] });
    expect(cmp(mul(made.range![0], rat(3)), rat(1))).toBe(0);
    expect(parseLengthFitMade({ range: ["x", "1/0"], tracks: [1] })).toEqual({ ...LENGTH_FIT_CHOICE, range: undefined, tracks: [] });
    // 길이는 기억하지 않는다: 늘 손 뗀 자리까지로 연다
    expect(parseLengthFitChoice(choice)).toEqual({ ...choice, pedal: false });
    expect([barsText([3, 3]), barsText([1, 4])]).toEqual(["3", "1-4"]);
  });
  it("이전 버전의 읽기 규칙(lengthFit 기록을 모름)으로 열어도 음은 보통 음으로 그대로 열린다", () => {
    const { base, match, fit } = fitted();
    const made = new History(base).run(lengthFitCommand({ fit, pedal: true, keep: match, options: lengthFitMade({ ...LENGTH_FIT_CHOICE, pedal: true }, RANGE, ["t1"]), picked: [] }, "원곡에 길이 맞추기"));
    const file = JSON.parse(JSON.stringify(projectObject(made)));
    const old = mmeFromObject(file, { madeTools: MADE_TOOLS.filter((t) => t !== "lengthFit") }).song;
    expect(old.made?.map((r) => r.tool)).toEqual(["pedal"]);
    const plain = (tracks: readonly { notes: readonly { id: string; start: unknown; dur: unknown; pitch: number; vol: number }[] }[]) => tracks.map((t) => t.notes.map((n) => [n.id, n.start, n.dur, n.pitch, n.vol]));
    expect(plain(old.tracks)).toEqual(plain(made.tracks));
  });
});
