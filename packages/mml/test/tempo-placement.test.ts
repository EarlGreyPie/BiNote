import { describe, expect, it } from "vitest";
import { add, emptySong, MOBILE_PROFILE, rat, ZERO, type Note, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { canWriteExactly, gameScores, lengthPieces, parseMml, parseTrackText, placeTempo, printMml, sameSound, type PrintableNote } from "../src/index.js";

const note = (start: [number, number], dur: [number, number]): PrintableNote => ({
  start: rat(...start), dur: rat(...dur), pitch: 60, vol: 8, tie: "none",
});

describe("placeTempo", () => {
  it("음을 쪼개지 않는 채널에 템포를 넣는다", () => {
    const a = [note([0, 1], [1, 1])];                       // 온음표 하나
    const b = [note([0, 1], [1, 2]), note([1, 2], [1, 2])]; // 2분음표 둘
    const placed = placeTempo([a, b], [{ at: rat(1, 2), bpm: 90 }]);
    expect(placed).toEqual([[], [{ at: rat(1, 2), bpm: 90 }]]);
  });

  it("쓸 수 있는 채널이 없으면 첫 채널", () => {
    const a = [note([0, 1], [1, 1])];
    expect(placeTempo([a], [{ at: rat(1, 3), bpm: 90 }])[0]).toHaveLength(1);
  });
});

describe("canWriteExactly", () => {
  it("1~64와 점 토막 조합으로 쓸 수 있는지", () => {
    expect(canWriteExactly(rat(17, 48), MOBILE_PROFILE.length)).toBe(true);   // l3 + l48
    expect(canWriteExactly(rat(113, 48), MOBILE_PROFILE.length)).toBe(true);  // l1 l1 + l3 + l48
    expect(canWriteExactly(rat(1, 240), MOBILE_PROFILE.length)).toBe(false);  // l64보다 짧음
  });
});

describe("음길이 한도를 받아 쓴다 (lengthPieces·printMml)", () => {
  it("지금 한도: 3/128은 64., 1/32는 32", () => {
    expect(lengthPieces(rat(3, 128), MOBILE_PROFILE.length)).toEqual(["64."]);
    expect(lengthPieces(rat(1, 32), MOBILE_PROFILE.length)).toEqual(["32"]);
  });

  it("가짜 한도(128, 점 둘)에서는 1/128과 7/512(128..)를 쓰고, 지금 한도로는 못 쓰며 진단이 나온다", () => {
    const wide = { min: 1, max: 128, dots: 2 };
    expect(lengthPieces(rat(1, 128), wide)).toEqual(["128"]);
    expect(lengthPieces(rat(7, 512), wide)).toEqual(["128.."]);
    expect(lengthPieces(rat(1, 128), MOBILE_PROFILE.length)).toBeUndefined();
    expect(lengthPieces(rat(7, 512), MOBILE_PROFILE.length)).toBeUndefined();
    const note = { start: rat(0), dur: rat(1, 128), pitch: 60, vol: 8, tie: "none" as const };
    expect(printMml([note]).diagnostics.map((d) => [d.code, d.params])).toEqual([["unrepresentable-length", { min: 1, max: 64 }]]);
    expect(printMml([note], { lengths: wide }).diagnostics).toEqual([]);
  });
});

describe("다음 템포가 가까워 음 경계로 옮길 수 없는 템포", () => {
  const songOf = (text: string): Song => {
    const { notes } = parseTrackText("a", { text });
    const track: Track = { id: "a", playerId: "p1", name: "a", color: "#000", role: "free", mute: false, solo: false, notes, mml: { text }, spelling: {} };
    return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [{ id: "p1", name: "p1", instrument: { canonical: "piano", program: 0 } }], tracks: [track], tempo: [{ at: ZERO, bpm: 120 }] };
  };
  const random = (seed: number) => {
    let s = seed;
    return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  };
  const withTempo = (song: Song, tempo: Song["tempo"]): Song => ({ ...song, tempo });
  const heard = (song: Song) => parseMml(gameScores(song, 6)[0]!.texts[0]!.text).tempo.map((t) => t.bpm);

  it("앞 템포를 버리지 않고 가장 가까운 쓸 수 있는 자리로 옮겨 적고 moved에 남긴다", () => {
    const base = songOf("c1");
    const track = { ...base.tracks[0]!, mml: undefined, notes: [{ ...base.tracks[0]!.notes[0]!, start: rat(287, 96), dur: rat(1, 2) }] } as unknown as Track;
    const song = withTempo({ ...base, tracks: [track] }, [{ at: ZERO, bpm: 120 }, { at: rat(3), bpm: 177 }, { at: rat(13, 4), bpm: 68 }]);
    const score = gameScores(song, 6)[0]!;
    expect(score.text).toContain("t177");
    expect(heard(song).slice(-2)).toEqual([177, 68]);
    expect(score.moved.length).toBe(1);
    expect(score.moved[0]!.to).toEqual(rat(577, 192));
    expect(sameSound(parseMml(score.texts[0]!.text).notes, track.notes)).toBe(true);
  });

  it("무작위 곡: 템포가 64분음표보다 멀리 떨어져 있으면 하나도 빠지지 않고 음도 그대로다", () => {
    const rnd = random(11);
    for (let k = 0; k < 150; k++) {
      let pos: Rat = ZERO;
      const notes: Note[] = Array.from({ length: 6 }, (_, i) => {
        const dur = [rat(1, 2), rat(1, 3), rat(3, 8), rat(1, 1)][Math.floor(rnd() * 4)]!;
        const note: Note = { id: `n${i}`, start: pos, dur, pitch: 60 + i, vol: 8, tie: "none" };
        pos = add(pos, dur);
        return note;
      });
      let at = 0;
      const tempo = [{ at: ZERO, bpm: 100 }, ...Array.from({ length: 5 }, (_, i) => ({ at: rat((at += 12 + Math.floor(rnd() * 60)), 384), bpm: 101 + i }))];
      const base = songOf("c1");
      const song = withTempo({ ...base, tracks: [{ ...base.tracks[0]!, mml: undefined, notes } as unknown as Track] }, tempo);
      const text = gameScores(song, 6)[0]!.texts[0]!.text;
      const read = parseMml(text);
      expect(read.tempo.map((t) => t.bpm), text).toEqual(tempo.map((t) => t.bpm));
      expect(sameSound(read.notes, notes), text).toBe(true);
    }
  });
});

describe("placeTempo: 가까운 자리로 옮기기", () => {
  it("뒤로만 옮기고, 다음 템포 앞에 쓸 수 있는 자리가 없으면 dropped로 알린다", () => {
    const channel = [note([287, 96], [1, 2])];
    const event = { at: rat(3), bpm: 177 };
    expect(placeTempo([channel], [event], undefined, () => rat(13, 4))).toEqual([[{ at: rat(577, 192), bpm: 177 }]]);
    const dropped: TempoEvent[] = [];
    expect(placeTempo([channel], [event], undefined, () => rat(3 * 384 + 1, 384), dropped)).toEqual([[]]);
    expect(dropped).toEqual([event]);
  });
});
