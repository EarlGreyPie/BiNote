import { DEFAULT_PROFILE, emptySong, normalizeTempo, rat, type Song } from "@mmlce/core";
import { parseTrackText, timeScalePlan } from "@mmlce/mml";
import { translate } from "@mmlce/i18n";
import { describe, expect, it } from "vitest";
import { timeScaleDoneText, timeScaleExample, timeScaleView, type TimeScaleInput } from "../src/lib/timeScaleView";
import { movedSpot, restoredSpot, type ViewSpot } from "../src/lib/viewSpot";

const t = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate("ko", key, params);
/** 트랙 하나인 곡 (원문의 t를 곡 템포로) */
function songOf(text: string): Song {
  const { notes, tempo } = parseTrackText("t1", { text });
  return {
    ...emptySong({ title: "", author: "", profileId: DEFAULT_PROFILE.id }),
    tempo: normalizeTempo(tempo),
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "피아노 1", color: "#000", role: "free", mute: false, solo: false, notes, spelling: {}, mml: { text } }],
  };
}
const ALL = [[rat(0), undefined]] as const;
const view = (text: string, factor: "double" | "half", more: Partial<TimeScaleInput> = {}) =>
  timeScaleView({ song: songOf(text), factor, spans: ALL, profile: DEFAULT_PROFILE, division: 16, gridLimit: DEFAULT_PROFILE.length, hasReference: false, hasFixedCut: false, ...more }, t);
const rowsOf = (v: ReturnType<typeof view>) => v.rows.map((r) => r.value);

describe("박자 두 배·반 창에 보이는 숫자", () => {
  it("두 배: 템포, 마디 수, 음 수, 글자 수가 적용할 곡에서 나온다", () => {
    const v = view("t120l8cdefgab>c", "double");
    expect(v.blocked).toBeUndefined();
    expect(rowsOf(v).slice(0, 3)).toEqual(["t120 → t240", "1 → 2 (박자표 그대로)", "8개 가운데 너무 짧아지는 음 0개"]);
    expect(v.plan!.song!.tracks[0]!.notes[1]!.start).toEqual(rat(1, 4));
    expect(v.grid).toBeUndefined();
    expect(timeScaleDoneText(v, t)).toBe("박자를 두 배로 바꿨습니다. 템포 t120 → t240, 1 → 2마디");
  });

  it("반: 짧아지는 음과 쉼표를 따로 세고 처음 다섯 곳만 적는다", () => {
    const v = view(`t120${"c64r64".repeat(4)}c4`, "half");
    expect(rowsOf(v)[2]).toBe("5개 가운데 너무 짧아지는 음 4개, 쉼표 4곳");
    expect(v.rows[2]!.warn).toBe(true);
    expect(v.shortRows).toHaveLength(5);
    expect(v.shortRows[0]).toContain("1마디 1박 · 음 1/64 → 1/128");
    expect(v.shortRows[1]).toContain("쉼표 1/64 → 1/128");
    expect(v.shortMore).toBe(3);
  });

  it("반: 음이 격자 사이로 가면 한 단계 촘촘한 격자, 넉넉하면 그대로", () => {
    expect(view("t120l16cdef", "half").grid).toBe(32);
    expect(view("t120l8cdef", "half").grid).toBeUndefined();
    expect(view("t120l16cdef", "half", { division: 64 }).grid).toBeUndefined();
    expect(timeScaleDoneText(view("t120l16cdef", "half"), t)).toContain("격자를 1/32로 바꿨습니다");
  });

  it("반올림한 템포는 달라지는 비율을, 원곡이 있으면 어긋남까지 알린다", () => {
    const v = view("t121l8cdef", "half", { hasReference: true });
    expect(v.warnings).toHaveLength(1);
    expect(v.warnings[0]).toContain("t121 → t61 (0.8%)");
    expect(v.warnings[0]).toContain("원곡");
    expect(view("t120l8cdef", "half", { hasReference: true }).warnings).toEqual([]);
  });

  it("게임 템포 범위 밖은 알리기만 한다", () => {
    const v = view("t140l8cdef", "double");
    expect(v.blocked).toBeUndefined();
    expect(v.warnings).toEqual([t("ui.tempoChangeOut", { n: 1, min: DEFAULT_PROFILE.tempo.min, max: DEFAULT_PROFILE.tempo.max })]);
  });

  it("구간만 바꾸면 뒤가 몇 마디 밀리는지, 덜 찬 마디가 어디인지 알린다", () => {
    const five = "t120l1cdefg";
    expect(view(five, "double", { spans: [[rat(1), rat(3)]] }).hints[0]).toContain("2마디 뒤로");
    expect(view(five, "half", { spans: [[rat(1), rat(3)]] }).hints[0]).toContain("1마디 앞으로");
    const odd = view(five, "half", { spans: [[rat(1), rat(2)]] });
    expect(odd.hints[0]).toBe(t("ui.timeScaleShiftSame"));
    expect(odd.warnings[0]).toContain("2마디가 박자표보다 짧은");
    expect(view(five, "double").hints).toEqual([t("ui.timeScaleRewrite")]);
  });

  it("고정한 자르는 자리와 3박 계열 박자를 알린다", () => {
    const waltz: Song = { ...songOf("t120l4cdecde"), timeSig: [{ at: rat(0), beats: 3, unit: 4 }] };
    const v = view("t120c", "double", { song: waltz, hasFixedCut: true });
    expect(v.hints).toEqual([t("ui.timeScaleMeter"), t("ui.timeScaleFixed"), t("ui.timeScaleRewrite")]);
  });

  it("한도를 새로 넘는 트랙을 이름과 글자 수로 알린다", () => {
    // 온음표의 두 배는 &로 이어 쓰므로 글자 수가 늘어난다
    const v = view(`t120l1${"cdefgab".repeat(300)}`, "double");
    expect(v.warnings.some((w) => w.includes("글자 수 한도"))).toBe(true);
  });

  it("곡 끝 뒤 마디, 문법 오류 원문은 바꿀 수 없다", () => {
    expect(view("t120c", "double", { spans: [[rat(9), rat(10)]] }).blocked).toBe(t("ui.timeScaleNoBars"));
    expect(view("t120c4td4", "double").blocked).toContain("오류");
  });

  it("예시 줄은 곡의 첫 템포와 가장 많은 음 길이로 적는다", () => {
    const song = songOf("t96l16cdefg4");
    expect(timeScaleExample(song, "double", t)).toBe("16분음표 → 8분음표, t96 → t192");
    expect(timeScaleExample(song, "half", t)).toBe("16분음표 → 32분음표, t96 → t48");
  });
});

describe("함께 옮기는 화면 자리", () => {
  const { move } = timeScalePlan(songOf("t120l1cdef"), "double", ALL);
  const now: ViewSpot = { cursor: 0.75, cursorExact: undefined, loop: [1, 2], loopExact: undefined, loopStash: [0, 0.5], division: 16 };
  const exact = { cursor: rat(3, 4), loop: [rat(1), rat(2)] as const, asRat: (x: number) => rat(x * 4, 4) };
  const after = movedSpot(now, exact, move!, 32);

  it("커서, 반복 구간, 꺼 둔 반복 구간이 음을 따라간다", () => {
    expect(after).toEqual({ cursor: 1.5, cursorExact: rat(3, 2), loop: [2, 4], loopExact: [rat(2), rat(4)], loopStash: [0, 1], division: 32 });
  });
  it("실행 취소는 그 뒤에 따로 바꾼 것만 남기고 되돌린다", () => {
    expect(restoredSpot(after, after, now)).toEqual(now);
    expect(restoredSpot({ ...after, cursor: 5, division: 8 }, after, now)).toEqual({ ...now, cursor: 5, cursorExact: after.cursorExact, division: 8 });
  });
  it("자리가 없으면 없는 채로 둔다", () => {
    const none: ViewSpot = { cursor: undefined, cursorExact: undefined, loop: undefined, loopExact: undefined, loopStash: undefined, division: 16 };
    expect(movedSpot(none, { ...exact, cursor: undefined, loop: undefined }, move!)).toEqual(none);
  });
});
