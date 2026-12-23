import { describe, expect, it } from "vitest";
import { add, firstBarNumber, History, meterMap, playedOf, MOBILE_PROFILE, rat, type Note, type Rat, type Song } from "@mmlce/core";
import { METER_FIXTURES } from "../../core/test/meterFixtures.js";
import { addTrack, barBeat, changeTemposKeepTimeInSpans, gameTimeline, mergeBars, mergeBarsResult, newSong, shiftBarLine, shiftBarLineResult } from "../src/index.js";

/** 마디선 고치기 (설계 "마디별 템포 받기와 격자 맞추기" 8장): 박자표만 바꾸고 음·템포·출력은 그대로 */
const note = (id: string, start: [number, number], dur: [number, number], pitch = 60): Note => ({ id, start: rat(...start), dur: rat(...dur), pitch, vol: 8, tie: "none" });
function song(beats: number, unit: number, bars: number, pickup?: [number, number]): Song {
  const s = addTrack("p1", "t2").apply(newSong({ playerName: "피아노", trackName: "트랙 1" }));
  const measure = rat(beats, unit);
  const offset = pickup ? rat(...pickup) : rat(0);
  const notes: Note[] = [];
  for (let k = 0; k < bars * beats; k++) notes.push(note(`n${k}`, [offset.n * unit + k * offset.d, offset.d * unit], [1, unit], 60 + (k % 12)));
  void measure;
  return {
    ...s,
    timeSig: pickup ? [{ at: rat(0), beats: pickup[0], unit: pickup[1], pickup: true }, { at: offset, beats, unit }] : [{ at: rat(0), beats, unit }],
    tracks: s.tracks.map(({ mml: _mml, ...t }) => ({ ...t, notes: t.id === "t1" ? notes : [] })),
  };
}
const sigs = (s: { timeSig: readonly { at: { n: number; d: number }; beats: number; unit: number }[] }) => s.timeSig.map((e) => `${e.at.n}/${e.at.d}:${e.beats}/${e.unit}`);

describe("마디선 밀기", () => {
  it("4/4 곡 3마디를 한 박 늘리고 5마디에서 되맞추기: 3마디 5/4, 4마디 4/4, 5마디 3/4, 그 뒤 4/4. 음·출력은 그대로", () => {
    const s = song(4, 4, 8);
    const h = new History(s);
    h.run(shiftBarLine(3, 5, barBeat(s, 3), true));
    expect(sigs(h.song)).toEqual(["0/1:4/4", "2/1:5/4", "13/4:4/4", "17/4:3/4", "5/1:4/4"]);
    expect(h.song.tracks).toBe(s.tracks);
    expect(h.song.tempo).toBe(s.tempo);
    expect(gameTimeline(h.song, MOBILE_PROFILE)).toBe(gameTimeline(s, MOBILE_PROFILE));
    // 반대로 한 번 더 밀면 처음과 같다
    h.run(shiftBarLine(3, 5, rat(-1, 4), true));
    expect(sigs(h.song)).toEqual(sigs(s));
    h.undo();
    h.undo();
    expect(h.song).toEqual(s);
  });

  it("되맞추기를 끄면 뒤 마디선이 모두 밀린다. 반 박도 된다", () => {
    const s = song(4, 4, 4);
    expect(sigs({ timeSig: shiftBarLineResult(s, 2, 2, rat(1, 8), false).timeSig! })).toEqual(["0/1:4/4", "1/1:9/8", "17/8:4/4"]);
  });

  it("길이가 0 이하가 되거나 0번 마디(못갖춘마디)면 고치지 않는다. 못갖춘마디 표시는 지킨다", () => {
    const s = song(1, 4, 4);
    expect(shiftBarLineResult(s, 1, 2, rat(-1, 4), true).refused).toBe("length");
    const p = song(3, 4, 4, [1, 4]);
    expect(shiftBarLineResult(p, 0, 1, rat(1, 4), false).refused).toBe("pickup");
    const r = shiftBarLineResult(p, 1, 2, rat(1, 4), true).timeSig!;
    expect(r[0]).toMatchObject({ beats: 1, unit: 4, pickup: true });
    expect(sigs({ timeSig: r })).toEqual(["0/1:1/4", "1/4:4/4", "5/4:2/4", "7/4:3/4"]);
  });
});

describe("마디 합치기", () => {
  it("3/4 네 마디 → 6/4 두 마디, 홀수면 마지막 마디는 남는다", () => {
    const s = song(3, 4, 6);
    expect(sigs({ timeSig: mergeBarsResult(s, 1, 4).timeSig! })).toEqual(["0/1:6/4", "3/1:3/4"]);
    expect(sigs({ timeSig: mergeBarsResult(s, 1, 3).timeSig! })).toEqual(["0/1:6/4", "3/2:3/4"]);
    const h = new History(s);
    h.run(mergeBars(1, 6));
    expect(gameTimeline(h.song, MOBILE_PROFILE)).toBe(gameTimeline(s, MOBILE_PROFILE));
  });

  it("박자표가 다른 두 마디는 길이를 더한다 (3/4 + 3/8 → 9/8)", () => {
    const base = song(3, 4, 4);
    const s = { ...base, timeSig: [{ at: rat(0), beats: 3, unit: 4 }, { at: rat(3, 4), beats: 3, unit: 8 }, { at: rat(9, 8), beats: 3, unit: 4 }] };
    expect(sigs({ timeSig: mergeBarsResult(s, 1, 2).timeSig! })).toEqual(["0/1:9/8", "9/8:3/4"]);
  });
});

describe("음표값 2배·½배 (템포 한꺼번에 바꾸기 → 실제 시간 지키기)", () => {
  it("템포 ½로 음 길이 ½: 구간(2마디)의 박자표가 같은 배율로 따라간다 (4/4 → 4/8), 연주 시각도 ½", () => {
    const base = song(4, 4, 4);
    const s = { ...base, tracks: base.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, played: { dStart: rat(1, 64), dEnd: rat(0), of: n.id } })) })) };
    const h = new History(s);
    h.run(changeTemposKeepTimeInSpans({ mode: "scale", value: 50 }, [[rat(1), rat(2)]]));
    expect(h.song).not.toBe(s);
    expect(sigs(h.song)).toEqual(["0/1:4/4", "1/1:4/8", "3/2:4/4"]);
    const inside = h.song.tracks[0]!.notes.find((n) => n.start.n === 1 && n.start.d === 1)!;
    expect(inside.dur).toEqual(rat(1, 8));
    expect(playedOf(inside)).toEqual({ dStart: rat(1, 128), dEnd: rat(0), of: inside.id });
  });
});

describe("온음표 둘보다 긴 마디", () => {
  it("16/4 곡 끝 마디도 닫는 마디선까지 세어 합치기·밀기가 된다", () => {
    const base = song(16, 4, 1);
    const s: Song = { ...base, tracks: base.tracks.map((t) => (t.id === "t1" ? { ...t, notes: [...t.notes, note("last", [4, 1], [1, 4])] } : t)) };
    expect(sigs(mergeBarsResult(s, 1, 2) as { timeSig: Song["timeSig"] })).toEqual(["0/1:32/4", "8/1:16/4"]);
    expect(shiftBarLineResult(s, 2, 2, rat(1, 4), false).refused).toBeUndefined();
  });
});

describe("박자표 본보기 (재설계 9장 METER_FIXTURES): 고른 마디만 고친다", () => {
  for (const f of METER_FIXTURES) {
    it(`${f.name}: 밀기·되맞추기·합치기가 고른 마디와 그 다음 마디 밖의 마디선을 옮기지 않는다`, () => {
      const base = newSong({ playerName: "피아노", trackName: "트랙 1" });
      const s: Song = { ...base, timeSig: [...f.timeSig] };
      const before = meterMap(s.timeSig);
      // 0번 마디(못갖춘마디)는 고를 수 없으니 1번부터
      const a = 1;
      expect(shiftBarLineResult(s, 0, 1, barBeat(s, 1), false).refused).toBe(firstBarNumber(s.timeSig) === 0 ? "pickup" : "range");
      const b = before.barAt(f.end).number;
      const far = add(f.end, rat(20));
      const outside = (map: ReturnType<typeof meterMap>, from: Rat) => map.lines(from, far).map((x) => `${x.n}/${x.d}`);
      // 되맞추기: B 다음 마디선부터는 제자리
      const beat = barBeat(s, a);
      const rebalanced = shiftBarLineResult(s, a, b + 1, beat, true);
      if (rebalanced.timeSig) {
        const after = meterMap(rebalanced.timeSig);
        const from = before.bar(b + 1)!.end;
        expect(outside(after, from)).toEqual(outside(before, from));
        // 0번 마디(못갖춘마디)와 그 앞은 그대로
        expect(after.lines(rat(0), before.bar(a)!.start).map((x) => `${x.n}/${x.d}`)).toEqual(before.lines(rat(0), before.bar(a)!.start).map((x) => `${x.n}/${x.d}`));
      } else expect(rebalanced.refused).toBe("length");
      // 합치기: 마디선을 빼기만 한다 (남은 마디선은 모두 원래 마디선)
      const merged = mergeBarsResult(s, a, b + 1);
      if (merged.timeSig) {
        const lines = new Set(outside(before, rat(0)));
        for (const x of outside(meterMap(merged.timeSig), rat(0))) expect(lines.has(x)).toBe(true);
        const from = before.bar(b + 1)!.end;
        expect(outside(meterMap(merged.timeSig), from)).toEqual(outside(before, from));
      } else expect(merged.refused).toBe("meter");
    });
  }
});

describe("Codex 지적 (beta.12 통합 점검 #508)", () => {
  it("3차: 16/4 곡에서 마디 합치기와 밀기가 된다 (곡 끝 뒤 마디도)", () => {
    const s = song(16, 4, 2);
    expect(sigs(mergeBarsResult(s, 1, 2) as { timeSig: Song["timeSig"] })).toEqual(["0/1:32/4", "8/1:16/4"]);
    expect(sigs(mergeBarsResult(s, 2, 3) as { timeSig: Song["timeSig"] })).toEqual(["0/1:16/4", "4/1:32/4", "12/1:16/4"]);
    expect(sigs(shiftBarLineResult(s, 2, 2, rat(1, 4), false) as { timeSig: Song["timeSig"] })).toEqual(["0/1:16/4", "4/1:17/4", "33/4:16/4"]);
    expect(sigs(shiftBarLineResult(s, 1, 2, rat(1, 4), true) as { timeSig: Song["timeSig"] })).toEqual(["0/1:17/4", "17/4:15/4", "8/1:16/4"]);
    expect(barBeat(s, 2)).toEqual(rat(1, 4));
  });

  it("고른 마디 밖 박자표는 건드리지 않는다: 뒤에 있는 3/4 바뀜은 제자리", () => {
    const s: Song = { ...song(4, 4, 6), timeSig: [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(4), beats: 3, unit: 4 }] };
    expect(sigs(shiftBarLineResult(s, 2, 3, rat(1, 4), true) as { timeSig: Song["timeSig"] })).toEqual(["0/1:4/4", "1/1:5/4", "9/4:3/4", "3/1:4/4", "4/1:3/4"]);
  });
});
