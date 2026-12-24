import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, MOBILE_PROFILE, normalizeTempo, rat, ZERO, type Note, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { audibleTempo, gamePaste, gameScores, parseMml, parseTrackText } from "../src/index.js";
import { int, pick, rng } from "./paste-random.js";

/**
 * 다시 쓸 수 없는 트랙(범위 밖 높이, 겹친 음)에 맡긴 템포가 게임 글에서 빠지던 문제 (1.1.1까지).
 * 앱은 템포를 음 경계가 있는 트랙 하나에만 맡기므로, 그 트랙 글에서 빠지면 악보 전체가 앞 빠르기로 계속 간다
 */
const lengths = MOBILE_PROFILE.length;
const key = (e: TempoEvent) => `${e.at.n}/${e.at.d}:${e.bpm}`;

function song(tracks: Pick<Track, "id" | "notes" | "mml">[], tempo: TempoEvent[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
    tracks: tracks.map((t) => ({ playerId: "p1", name: t.id, color: "", role: "free", mute: false, solo: false, spelling: {}, ...t })),
    tempo,
  };
}

const heard = (list: readonly TempoEvent[], end = rat(1000)) =>
  audibleTempo(normalizeTempo([{ at: ZERO, bpm: 120 }, ...list])).filter((e) => cmp(e.at, end) < 0).map(key);
const read = (texts: readonly { text: string }[]) => texts.flatMap((t) => parseMml(t.text, { lengths }).tempo);

/** 게임에 넣기(gamePaste)와 내보내기(gameScores) 글에 곡 템포가 모두 있다 */
function expectTempo(s: Song, note = "") {
  const end = s.tracks.flatMap((t) => t.notes.map((n) => add(n.start, n.dur))).reduce((a, b) => (cmp(a, b) > 0 ? a : b), ZERO);
  const want = heard(s.tempo, end);
  expect(heard(read(gameScores(s, 6, 6)[0]!.texts), end), note).toEqual(want);
  expect(heard(read(gamePaste(s, s.tracks.map((t) => t.id), 6, 6, { tempo: true }).texts), end), note).toEqual(want);
}

const notesOf = (id: string, text: string) => parseTrackText(id, { text }).notes;
const change = (notes: readonly Note[], k: number, to: Partial<Note>) => notes.map((n, i) => (i === k ? { ...n, ...to } : n));

describe("다시 쓸 수 없는 트랙에 맡긴 템포", () => {
  const tempo = [{ at: rat(1), bpm: 80 }, { at: rat(3, 2), bpm: 200 }];
  const long = { id: "a", notes: notesOf("a", "c1&c1") };
  const halves = notesOf("b", "c2c2c2c2");

  it("너무 낮거나 높은 음이 있는 트랙에 맡겨도 빠지지 않는다", () => {
    for (const pitch of [3, 10, 121, 126]) expectTempo(song([long, { id: "b", notes: change(halves, 0, { pitch }) }], tempo), `${pitch}`);
  });

  it("원문이 있는 트랙도 같다 (화면의 글에 템포만 끼운다)", () => {
    const text = "o0<c2 >>>>c2 /* 메모 */ c2 c2";
    const s = song([long, { id: "b", notes: notesOf("b", text), mml: { text } }], tempo);
    expectTempo(s);
    expect(gameScores(s, 6, 6)[0]!.texts[1]!.text).toBe("o0<c2>>>>c2c2t200c2");
  });

  it("음 가운데 템포도 음을 나눠 적는다", () => {
    expectTempo(song([{ id: "b", notes: change(notesOf("b", "c1c1"), 0, { pitch: 5 }) }], [{ at: rat(1, 2), bpm: 90 }, { at: rat(5, 4), bpm: 150 }]));
  });

  it("음이 겹친 트랙에 맡겨도 빠지지 않는다", () => {
    expectTempo(song([long, { id: "b", notes: change(halves, 0, { dur: rat(3, 4) }) }], tempo));
  });

  it("맡긴 템포가 없으면 글이 전과 같다", () => {
    const s = song([{ id: "b", notes: notesOf("b", "o0<c4d4"), mml: { text: "o0<c4d4" } }], []);
    expect(gameScores(s, 6, 6)[0]!.texts[0]!.text).toBe("o0<c4d4");
  });

  it("무작위 곡 200개", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = rng(seed);
      const tracks = Array.from({ length: int(r, 1, 4) }, (_, k) => {
        const notes: Note[] = [];
        let at = 0;
        for (let i = int(r, 3, 12); i > 0; i--) {
          if (r() < 0.2) at += int(r, 1, 6);
          const len = pick(r, [2, 4, 4, 6, 8, 16]);
          const over = r() < 0.08 ? 1 : 0;
          notes.push({ id: `${k}_${i}`, start: rat(at, 16), dur: rat(len + over, 16), pitch: r() < 0.15 ? pick(r, [4, 9, 122]) : int(r, 40, 80), vol: 8, tie: "none" });
          at += len;
        }
        return { id: `t${k}`, notes };
      });
      const tempo = new Map([[0, 100]]);
      for (let i = 0; i < 6; i++) tempo.set(int(r, 1, 40), int(r, 60, 200));
      expectTempo(song(tracks, [...tempo].sort((a, b) => a[0] - b[0]).map(([at, bpm]) => ({ at: rat(at, 16), bpm }))), `씨앗 ${seed}`);
    }
  });
});
