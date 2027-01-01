import { describe, expect, it } from "vitest";
import { cmp, MOBILE_PROFILE, rat, type Rat, type Song } from "@mmlce/core";
import { validateSong, voiceDrops } from "@mmlce/mml";
import { readMmlAt } from "../src/index.js";

/*
 * 연주 누락음 규칙(GameProfile.voiceLimit, @mmlce/mml voice-limit.ts)을 게임 녹음과 견준다.
 * 1. 동시에 나는 수 시험 (2026-12-31, 피아노와 바이올린을 혼자 3트랙으로 두 번씩): 11가지 모두 맞는다.
 * 2. 아리아 24판 (2026-10-31, 모바일 피아노, dev docs/NOTE_DROP_RESEARCH.md 6.6~6.6.2절): 19판이 맞고 5판은 알려진 차이다.
 *    사용자 자작 편곡(G선상의 아리아 38~40마디)을 잘라 낸 짧은 조각이다. 모든 칸 첫머리에 t를 고정했고, 한 악보 6트랙으로 읽는다
 */
const A =
  "MML@t116r2r6<v12a24v11b24v10b+2v11b2v12ag,t116,t116v14c2&c6v12c24v11d24v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6v9e24f+24g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const SIXTEENTHS =
  "MML@t116r.r<v12a16v11b16v10b+2v11b2v12ag,t116,t116v14c.&cv12c16v11d16v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e.&ev9e16f+16g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const ONE_GRACE =
  "MML@t116r.r3<v11b24v10b+2v11b2v12ag,t116,t116v14c2&c6r24v11d24v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6r24v9f+24g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const R64 =
  "MML@t116r2r6<v12a24v11b24r64>v10c&c8.&c32.<v11b2v12ag,t116,t116v14c2&c6v12c24v11d24r64v10e&e8.&e32.v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6v9e24f+24r64g&g8.&g32.f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
// 이어서 잰 판(같은 날): M1 트랙 2개 × 빠른 음 3개(합 6, 같은 구간) → C4·G3 빠짐, M2 A판에서 계속 울리던 A3(트랙 4)만 뺌 → 그대로 빠짐
const M1 =
  "MML@t116r.r<v12l24aa+v11bv10l4b+2v11b2v12ag,t116,t116v14c2&c6r12v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e.&ev9l24eff+l4g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const M2 =
  "MML@t116r2r6<v12a24v11b24v10b+2v11b2v12ag,t116,t116v14c2&c6v12c24v11d24v10e2v11d2v12c<ba,t116,t116<v12e2&e6v9e24f+24g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const TWO_TRACKS = "MML@t116r2r6<v12a24v11b24v10b+2v11b2v12ag,t116,t116v14c2&c6v12c24v11d24v10e2v11d2v12c<ba,t116,t116,t116;";
// 같은 날 샘플 구간 시험: O1 착지 화음만 다른 구간(A#4·D#5·F5) → 나옴, Z2 같은 구간(C#4·D#4·G#3) → 빠짐,
// Z3 꾸밈음만 한 옥타브 위(E4 이상 구간) → 같은 구간인 E4만 빠지고 C4·G3은 나옴
const O1 =
  "MML@t116r2r6<v12a24v11b24>v12a+2<v11b2v12ag,t116,t116v14c2&c6v12c24v11d24>v12d+2<v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6v9e24f+24o5v12f2o3v9f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const Z2 =
  "MML@t116r2r6<v12a24v11b24>v12c+2<v11b2v12ag,t116,t116v14c2&c6v12c24v11d24v12d+2v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6v9e24f+24v12g+2v9f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const Z3 =
  "MML@t116r2r6v12a24v11b24v10c2<v11b2v12ag,t116,t116v14c2&c6>v12c24v11d24<v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6>v9e24f+24<g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
// 세 번째 시험(같은 날): 합 5도 빠짐. S5A 트랙 2개 × 3·2개(트랙 5는 꾸밈음 없이 쉼표 뒤 G3) → C4·G3 빠짐,
// S5B 트랙 3개 × 2·2·1개 → C4·G3 빠짐. EX62 아리아 62~63마디 원곡 조각(t114) → 화음 C5·E5·G4 셋 다 빠짐
const S5A =
  "MML@t116r.r<v12l24aa+v11bv10l4b+2v11b2v12ag,t116,t116v14c2&c6v12c24v11d24v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6r12v9g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const S5B =
  "MML@t116r2r6<v12a24v11b24v10b+2v11b2v12ag,t116,t116v14c2&c6v12c24v11d24v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6r24v9f+24g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const EX62 =
  "MML@t114>v11e2&e6<v10a24b24b+2v12b2a,t114v15a2&a6,t114l2>v15c&c6v13c24d24ev12dc4,t114,t114v14e2&e6v12e24f+24g2v10f+2e,t114o1v14l6a>a<a>v15a4&al24agf+2d2;";
// 네 번째 시험(같은 날): S4 빠른 음 2·2개(6트랙 판) → C4는 나고 G3만 빠짐. EX62 착지 음 앞 r64(33ms) → G4만 빠짐, r48(44ms) → 모두 남
const S4 =
  "MML@t116r2r6<v12a24v11b24v10b+2v11b2v12ag,t116,t116v14c2&c6v12c24v11d24v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6r12v9g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
const EX62FIX =
  "MML@t114>v11e2&e6<v10a24b24r64>c&c8.&c32.<v12b2a,t114v15a2&a6,t114>v15c2&c6v13c24d24r64e&e8.&e32.v12d2c,t114,t114v14e2&e6v12e24f+24r64g&g8.&g32.v10f+2e,t114o1v14l6a>a<a>v15a4&al24agf+2d2;";
const EX62R48 =
  "MML@t114>v11e2&e6<v10a24b24r48>c4&c8&c12&c48<v12b2a,t114v15a2&a6,t114>v15c2&c6v13c24d24r48e4&e8&e12&e48v12d2c,t114,t114v14e2&e6v12e24f+24r48g4&g8&g12&g48v10f+2e,t114o1v14l6a>a<a>v15a4&al24agf+2d2;";
const NO_GRACE = "MML@t116r2.v10c2<v11b2v12ag,t116,t116v14c2&c6r12v10e2v11d2v12c<ba,t116<v12a2&a6,t116<v12e2&e6r12v9g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";

const AUP2 =
  "MML@t116>>r2r6<v12a24v11b24v10b+2v11b2v12ag,t116,t116>>v14c2&c6v12c24v11d24v10e2v11d2v12c<ba,t116>><v12a2&a6,t116>><v12e2&e6v9e24f+24g2f+2edc,t116o1v13b>a<a&a6>l24agl2f+v15dv14g;";
/** 악보 악기만 바꾼다 */
const as = (song: Song, canonical: string): Song => ({ ...song, players: song.players.map((p) => ({ ...p, instrument: { ...p.instrument, canonical } })) });
const read = (text: string): Song => {
  const { song, diagnostics } = readMmlAt(text);
  expect(diagnostics).toEqual([]);
  return song;
};

describe("동시에 나는 수 시험", () => {
  const SOLO =
    "MML@t120v12o5g+2r1o5f32o5f+32o5g+2r2.r8.o5f32o5f+32o5g32o5g+2r2.r8r32o5f32o5f+32o5g32r64o5g+2r2.r8r64o5f32o5f+32o5g32r64.o5g+2r2.r16.r64.r64o5f32o5f+32o5g32r32o5g+2r2.r8o5f32o5f+32o5g32r32.o5g+2r2.r16.r64o5f32o5f+32o5g32r16o5g+2r2.r16.o5f32o5f+32o5g32r16.o5g+2r2.r16o5f32o5f+32o5g32r8o5g+2r2.r32o5f32o5f+32o5g16.o5g+2r2.r16.,t120v12o6c2r1o5a32o5a+32o6c2r2.r8.o5a32o5a+32o5b32o6c2r2.r8r32o5a32o5a+32o5b32r64o6c2r2.r8r64o5a32o5a+32o5b32r64.o6c2r2.r16.r64.r64o5a32o5a+32o5b32r32o6c2r2.r8o5a32o5a+32o5b32r32.o6c2r2.r16.r64o5a32o5a+32o5b32r16o6c2r2.r16.o5a32o5a+32o5b32r16.o6c2r2.r16o5a32o5a+32o5b32r8o6c2r2.r32o5a32o5a+32o5b16.o6c2r2.r16.,t120v12o6e2r1o6c+32o6d32o6e2r2.r8.o6c+32o6d32o6d+32o6e2r2.r8r32o6c+32o6d32o6d+32r64o6e2r2.r8r64o6c+32o6d32o6d+32r64.o6e2r2.r16.r64.r64o6c+32o6d32o6d+32r32o6e2r2.r8o6c+32o6d32o6d+32r32.o6e2r2.r16.r64o6c+32o6d32o6d+32r16o6e2r2.r16.o6c+32o6d32o6d+32r16.o6e2r2.r16o6c+32o6d32o6d+32r8o6e2r2.r32o6c+32o6d32o6d+16.o6e2r2.r16.;";
  /** 시험마다 화음이 시작한 자리(온음표)와 게임에서 난 음 수. 화음 사이 쉼이 1박보다 길면 다음 시험이다 */
  const cases = (song: Song): number[][] => {
    const gone = new Set(voiceDrops(song, MOBILE_PROFILE).flatMap((p) => (p.level === "drop" ? p.dropped.map((n) => n.noteId) : [])));
    const chords = new Map<string, { at: Rat; end: number; n: number }>();
    for (const t of song.tracks)
      for (const n of t.notes) {
        const key = `${n.start.n}/${n.start.d}`;
        const c = chords.get(key) ?? { at: n.start, end: (n.start.n / n.start.d) + n.dur.n / n.dur.d, n: 0 };
        chords.set(key, { ...c, n: c.n + (gone.has(n.id) ? 0 : 1) });
      }
    const out: number[][] = [];
    let last = -Infinity;
    for (const c of [...chords.values()].sort((a, b) => cmp(a.at, b.at))) {
      if (c.at.n / c.at.d - last > 1 / 4) out.push([]);
      out.at(-1)!.push(c.n);
      last = c.end;
    }
    return out;
  };

  it.each(["piano", "violin"])("%s: 11가지 모두 녹음에서 난 음 수와 같다", (canonical) => {
    expect(cases(as(read(SOLO), canonical))).toEqual([
      [3],
      [3, 3, 2],
      ...Array(6).fill([3, 3, 2, 0]),
      [3, 3, 2, 3],
      [3, 3, 2, 3],
      [3, 3, 2, 0],
    ]);
  });
});

describe("아리아 24판", () => {
  /** 꾸밈음 뒤 화음(온음표 3/4 자리부터)에서 빠질 음: 트랙 번호(1부터)와 MIDI 높이 */
  const landed = (song: Song) =>
    voiceDrops(song, MOBILE_PROFILE)
      .filter((p) => p.level === "drop" && cmp(p.at, rat(3, 4)) >= 0)
      .flatMap((p) => p.notes.map((n) => [song.tracks.findIndex((t) => t.id === n.trackId) + 1, n.pitch]));
  const C4G3 = [[1, 60], [5, 55]];
  const CHORD = [[1, 60], [3, 64], [5, 55]];
  const EX = [[1, 72], [3, 76], [5, 67]];

  it.each<[string, Song, number[][]]>([
    ["A(t116, 24분음표 둘 뒤 화음)", read(A), C4G3],
    ["t200", read(A.replaceAll("t116", "t200")), C4G3],
    ["t60", read(A.replaceAll("t116", "t60")), []],
    ["16분음표 둘", read(SIXTEENTHS), C4G3],
    ["꾸밈음 하나", read(ONE_GRACE), []],
    ["꾸밈음 없음", read(NO_GRACE), []],
    ["트랙 2개", read(TWO_TRACKS), []],
    ["M1", read(M1), C4G3],
    ["M2", read(M2), C4G3],
    ["O1(화음만 다른 구간)", read(O1), []],
    ["Z2(화음을 같은 구간으로)", read(Z2), [[1, 61], [3, 63], [5, 56]]],
    ["S5A", read(S5A), C4G3],
    ["S5B", read(S5B), C4G3],
    ["S4", read(S4), [[5, 55]]],
    ["EX62", read(EX62), EX],
    ["A, 실로폰", as(read(A), "xylophone"), CHORD],
    ["A, 바이올린", as(read(A), "violin"), []],
    // o4c 위와 아래를 따로 세면서 게임과 맞게 되었다 (2027-01-01)
    ["A, 플루트(낮은 음역)", as(read(A), "flute"), []],
    ["두 옥타브 올림, 바이올린", as(read(AUP2), "violin"), [[1, 84], [3, 88], [5, 79]]],
    ["두 옥타브 올림, 플루트", as(read(AUP2), "flute"), [[1, 84], [5, 79]]],
  ])("맞음: %s", (_name, song, game) => {
    expect(landed(song)).toEqual(game);
  });

  /** 게임 결과와 계산이 다른 판. 값을 바꿔 맞게 되면 위 목록으로 옮긴다 */
  it.each<[string, Song, { game: number[][]; computed: number[][] }]>([
    // 화음을 32~44ms 늦춘 판: 게임에서는 (거의) 다 났다. 앞 음이 끝난 지 0.21초인 자리다
    ["R64", read(R64), { game: [], computed: C4G3 }],
    ["EX62 r64", read(EX62FIX), { game: [[5, 67]], computed: EX }],
    ["EX62 r48", read(EX62R48), { game: [], computed: EX }],
    ["Z3(꾸밈음만 한 옥타브 위)", read(Z3), { game: [[3, 64]], computed: [] }],
  ])("알려진 차이: %s", (_name, song, { game, computed }) => {
    expect(landed(song)).toEqual(computed);
    expect(computed).not.toEqual(game);
  });

  it("곡 검사에는 켰을 때만 나온다", () => {
    const codes = (voiceDrop: boolean) => validateSong(read(A), MOBILE_PROFILE, { voiceDrop }).filter((d) => d.code === "voice-drop").length;
    expect([codes(false), codes(true)]).toEqual([0, 2]);
  });
});
