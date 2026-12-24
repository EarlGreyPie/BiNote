import { add, rat, type Marker, type Note, type Rat, type Song } from "@mmlce/core";
import { addTrack, newSong } from "@mmlce/mml";
import { applyArpeggio, applyBend, applyGate, applyGhost, applyGrace, applyHarmonic, applySlide, withoutSource } from "./tools";

/**
 * 예제 곡 "대니 보이"(아일랜드 전통 가락 "런던데리 에어", 1855년 출판). 선율은 O'Neill "Music of Ireland"(1903) 188번에서 옮겨
 * 사장조로 적고, 화성·베이스·끝맺음은 직접 붙였다 (편곡 EarlGreyPie·Claude, CC0). Percy Grainger 편곡은 쓰지 않았다.
 * 앱에 싣는 파일은 apps/web/src/examples/danny-boy.mme이고, 이 함수가 그 파일을 다시 만든다 (examples.test.ts가 같은지 본다).
 *
 * 느린 곡이라 두 배 길이로 적는다 (4/4 t120 = 실제 t60). 못갖춘마디 + 앞 절 실제 8마디(두 배 16마디) + 하모닉스 끝맺음 4마디, 약 45초.
 * 기타 한 대, 트랙 셋(선율·안쪽·베이스). 정거장 (설계_튜토리얼_예제곡 9장): 벤딩, 꾸밈음, 슬라이드, 고스트 노트, 짧게 끊기(뮤트),
 * 굴려 치기, 하모닉스. "연습 전"은 도구를 걸기 전 음이고, 완성본은 연습 전에 아래 STATIONS를 차례로 건 것이다
 */

const NAMES: Record<string, number> = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, B: 11 };
function pitch(name: string): number {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  if (!m) throw new Error(name);
  return (Number(m[2]) + 1) * 12 + NAMES[m[1]!]!;
}

/** 기타 개방현 높이 (표준 조율, 1번 줄 = 가장 높은 줄) */
const OPEN: Record<number, number> = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };

/** 박(4분음표) 단위. 못갖춘마디 = 3박, 두 배 적기 한 마디 = 4박 */
const B = (beats: number): Rat => rat(beats, 4);
const PICKUP = 3;
/** 두 배 적기 마디 m(1부터)의 시작 박 */
const barBeat = (m: number) => PICKUP + (m - 1) * 4;

interface Ev {
  readonly pitch: string | null;
  readonly beats: number;
  readonly tie?: true;
  readonly vol?: number;
  readonly tab?: number;
}
const n = (p: string, beats: number, tie = false): Ev => ({ pitch: p, beats, ...(tie ? { tie: true as const } : {}) });
const r = (beats: number): Ev => ({ pitch: null, beats });
const on = (p: string, beats: number, tab: number, vol?: number): Ev => ({ pitch: p, beats, tab, ...(vol !== undefined ? { vol } : {}) });

const MELODY_VOL = 13;
const INNER_VOL = 12;
const BASS_VOL = 12;

/** 선율 (다장조로 적고 사장조로 옮길 때 -5) */
function melody(): Ev[] {
  const m: Ev[] = [];
  m.push(n("G3", 1), n("C4", 1), n("D4", 1));
  // 1: 3 · 2를 쳐 두고 온음 올려 3으로 (벤딩 정거장: 연습 전은 레 2박)
  m.push(n("E4", 3), n("D4", 2), n("A4", 1), n("G4", 1), n("E4", 1));
  // 2
  m.push(n("D4", 1), n("C4", 1), n("A3", 3), n("C4", 1), n("E4", 1), n("F4", 1));
  // 3: 첫 솔에 꾸밈음 정거장
  m.push(n("G4", 3), n("A4", 1), n("G4", 1), n("E4", 1), n("C4", 1), n("E4", 1));
  // 4
  m.push(n("D4", 4), r(1), n("B3", 1), n("C4", 1), n("D4", 1));
  // 5: 솔 → 미 슬라이드 정거장
  m.push(n("E4", 3), n("D4", 1), n("E4", 1), n("A4", 1), n("G4", 1), n("E4", 1));
  // 6
  m.push(n("D4", 1), n("C4", 1), n("A3", 3), n("B3", 1), n("C4", 1), n("D4", 1));
  // 7
  m.push(n("E4", 3), n("F4", 1), n("E4", 1), n("D4", 1), n("C4", 1), n("B3", 1));
  // 8: 으뜸음 (굴려 치기 정거장의 맨 위)
  m.push(n("C4", 4, true), n("C4", 4));
  return m.map((e) => (e.pitch === null ? e : { ...e, pitch: shift(e.pitch, -5) }));
}

function shift(name: string, by: number): string {
  const p = pitch(name) + by;
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return `${names[p % 12]}${Math.floor(p / 12) - 1}`;
}

type Chord = { root: string; fifth: string; lo: string; hi: string };
const CHORDS: Record<string, Chord> = {
  G: { root: "G2", fifth: "D3", lo: "B3", hi: "D4" },
  Em: { root: "E2", fifth: "B2", lo: "G3", hi: "B3" },
  C: { root: "C3", fifth: "G2", lo: "G3", hi: "C4" },
  D: { root: "D3", fifth: "A2", lo: "F#3", hi: "A3" },
  D7: { root: "D3", fifth: "A2", lo: "F#3", hi: "C4" },
};
const PLAN = ["G", "Em", "C", "Em", "G", "G", "D", "D", "G", "Em", "C", "D", "G", "D7", "G", "G"];
const HOLD = new Set([2, 7, 10]);
/** 고스트 노트 정거장: 베이스 넷째 박 (두 배 적기 마디) */
export const DANNY_GHOST_BARS: readonly number[] = [5, 6, 7, 8, 13, 14];
/** 짧게 끊기(뮤트) 정거장: 베이스 4분음표 (두 배 적기 마디) */
export const DANNY_MUTE_BARS: readonly number[] = [11, 12];

function accompaniment(): { inner: Ev[]; bass: Ev[] } {
  const bass: Ev[] = [r(PICKUP)];
  const inner: Ev[] = [r(PICKUP)];
  PLAN.forEach((name, i) => {
    const c = CHORDS[name]!;
    const bar = i + 1;
    if (bar === 15) {
      // 굴려 치기 정거장: 베이스·안쪽·선율이 한 박에 함께 (연습 전)
      bass.push(n(c.root, 4));
      inner.push(n(c.lo, 4));
      return;
    }
    if (bar === 16) {
      bass.push(n(c.fifth, 2), r(2));
      inner.push(n(c.lo, 2), r(2));
      return;
    }
    inner.push(r(1), n(c.lo, 1), n(c.hi, 2));
    if (HOLD.has(bar)) bass.push(n(c.root, 4));
    else if (DANNY_MUTE_BARS.includes(bar)) bass.push(n(c.root, 1), n(c.fifth, 1), n(c.root, 1), n(c.fifth, 1));
    else if (DANNY_GHOST_BARS.includes(bar)) bass.push(n(c.root, 2), n(c.fifth, 1), n(c.root, 1));
    else bass.push(n(c.root, 2), n(c.fifth, 2));
  });
  // 끝맺음 (두 배 적기 17-20마디): 딸림화음 → 으뜸화음. 하모닉스 정거장 (연습 전은 누른 음 그대로, 줄 번호를 적어 둔다)
  // 베이스 레는 선율 레(인공 하모닉스 전 높이)와 겹치지 않게 한 마디만
  bass.push(on("D4", 4, 4), r(4), n("G2", 4), r(4));
  inner.push(r(2), on("A3", 6, 5), r(2), on("G3", 6, 4));
  return { inner, bass };
}

let nid = 0;
function notes(prefix: string, evs: readonly Ev[], vol: number): Note[] {
  let at: Rat = rat(0);
  const out: Note[] = [];
  for (const e of evs) {
    if (e.pitch !== null) {
      out.push({
        id: `${prefix}${++nid}`,
        start: at,
        dur: B(e.beats),
        pitch: pitch(e.pitch),
        vol: e.vol ?? vol,
        tie: e.tie ? "next" : "none",
        ...(e.tab ? { tabString: e.tab } : {}),
      });
    }
    at = add(at, B(e.beats));
  }
  return out;
}

const beatOf = (x: Note) => (x.start.n * 4) / x.start.d;
const end = (x: Note) => add(x.start, x.dur);
const lt = (a: Rat, b: Rat) => a.n * b.d < b.n * a.d;
const overlaps = (a: Note, b: Note) => lt(a.start, end(b)) && lt(b.start, end(a));
const at = (song: Song, track: number, bar: number, beat: number, keep: (x: Note) => boolean = () => true) =>
  song.tracks[track]!.notes.filter((x) => beatOf(x) === barBeat(bar) + beat - 1 && keep(x));
const inBars = (song: Song, track: number, from: number, to: number, keep: (x: Note) => boolean) =>
  song.tracks[track]!.notes.filter((x) => beatOf(x) >= barBeat(from) && beatOf(x) < barBeat(to + 1) && keep(x));
const id = (song: Song, track: number) => song.tracks[track]!.id;

/**
 * 정거장: 걸음 글(lesson.dannyBoy.*)에 적힌 고르기와 설정 그대로. 차례대로 걸면 완성본. bars는 메모를 다는 마디 (두 배 적기 마디 번호)
 * id는 메모(작업 메모 줄)와 기능 따라 하기 걸음이 함께 쓴다
 */
export const DANNY_BOY_STATIONS = [
  {
    id: "bend",
    bars: [1, 2],
    // 1마디(두 배 1마디) 넷째 박 라(A3, 사장조 2)를 골라 벤딩: 올리기, 온음, 고른 음 = 벤딩 전 높이, 늦은 벤딩 4분음표
    apply: (s: Song) => applyBend(s, at(s, 0, 1, 4), { shape: "up", semitones: 2, picked: "base", delayed: true, hold: "4", speed: "step", step: "32" }),
  },
  {
    id: "grace",
    bars: [5, 6],
    // 3마디(두 배 5마디) 첫 레(D4)에 온음 아래 꾸밈음, 16분음표, 박 위
    apply: (s: Song) => applyGrace(s, at(s, 0, 5, 1), { offsets: [-2], length: "16", timing: "on" }),
  },
  {
    id: "ghost",
    bars: [7, 8],
    // 베이스 넷째 박(두 배 5-8마디, 13-14마디)을 골라 고스트 노트, 5단계 작게
    apply: (s: Song) => applyGhost(s, DANNY_GHOST_BARS.flatMap((bar) => at(s, 2, bar, 4)), 5),
  },
  {
    id: "slide",
    bars: [9, 10],
    // 5마디(두 배 10마디) 셋째·넷째 박 레 → 시(D4 → B3)를 골라 사이 잇기, 반음씩, 32분음표, 64분음표 걸음
    apply: (s: Song) => applySlide(s, [...at(s, 0, 10, 3), ...at(s, 0, 10, 4)], { kind: "between", path: "chromatic", length: "32", step: "64" }),
  },
  {
    id: "mute",
    bars: [11, 12],
    // 베이스 4분음표(두 배 11-12마디)를 골라 짧게 끊기 50%
    apply: (s: Song) => applyGate(s, inBars(s, 2, 11, 12, () => true), { mode: "ratio", percent: 50 }),
  },
  {
    id: "roll",
    bars: [15, 16],
    // 8마디(두 배 15마디) 첫 박 화음을 베이스에서 굴려 치기, 위로, 32분음표
    apply: (s: Song) => applyArpeggio(s, id(s, 2), at(s, 2, 15, 1), [0, 1, 2].map((i) => id(s, i)), { style: "roll", order: "up", length: "32" }),
  },
  {
    id: "harmonics",
    bars: [17, 20],
    // 끝맺음: 베이스 레(D4, 4번 줄 12프렛)·안쪽 라(A3, 5번 줄 12프렛)는 자연 하모닉스, 안쪽 솔·선율 둘은 인공 하모닉스 (2단계 작게)
    apply: (s: Song) => {
      const natural = [...at(s, 2, 17, 1), ...at(s, 1, 17, 3)];
      const artificial = [...at(s, 1, 19, 3), ...at(s, 0, 18, 1), ...at(s, 0, 20, 1)];
      const open = (string: number) => OPEN[string]!;
      return applyHarmonic(applyHarmonic(s, natural, "natural", 2, open), artificial, "artificial", 2, open);
    },
  },
] as const satisfies readonly { id: string; bars: readonly [number, number]; apply: (s: Song) => Song }[];

function memo(station: string, from: number, to: number): Marker {
  return { id: station, kind: "memo", at: B(barBeat(from)), end: B(barBeat(to + 1)), label: `lesson.dannyBoy.${station}` };
}

/** 연습 전 곡과 완성본 곡 */
export function buildDannyBoy(): { before: Song; final: Song } {
  nid = 0;
  let song = newSong({ title: "lesson.dannyBoy.title", playerName: "lesson.track.guitar", trackName: "lesson.track.melody", canonical: "folk-guitar" });
  song = addTrack("p1", "lesson.track.inner").apply(song);
  song = addTrack("p1", "lesson.track.bass").apply(song);
  const mel = melody();
  // 끝맺음 선율: 인공 하모닉스로 바꿀 음 (2번 줄 3프렛 레, 3번 줄 4프렛 시)
  mel.push(r(4), on("D4", 4, 2), r(4), on("B3", 4, 3));
  const { inner, bass } = accompaniment();
  const melNotes = notes("m", mel, MELODY_VOL);
  const bassNotes = notes("b", bass, BASS_VOL);
  // 안쪽이 선율과 같은 높이로 겹치면 한 옥타브 아래로 (같은 음 겹침 알림을 없앤다. 베이스와도 겹치면 뺀다)
  const innerNotes = notes("i", inner, INNER_VOL).flatMap((x) => {
    if (x.tabString || !melNotes.some((m) => m.pitch === x.pitch && overlaps(m, x))) return [x];
    const low = { ...x, pitch: x.pitch - 12 };
    return bassNotes.some((b) => b.pitch === low.pitch && overlaps(b, low)) ? [] : [low];
  });
  const before: Song = {
    ...song,
    tempo: [{ at: rat(0), bpm: 120 }],
    timeSig: [
      { at: rat(0), beats: 3, unit: 4, pickup: true },
      { at: B(PICKUP), beats: 4, unit: 4 },
    ],
    keys: [{ at: rat(0), fifths: 1 }],
    markers: DANNY_BOY_STATIONS.map((s) => memo(s.id, s.bars[0], s.bars[1])),
    tracks: [
      { ...song.tracks[0]!, notes: melNotes },
      { ...song.tracks[1]!, notes: innerNotes },
      { ...song.tracks[2]!, notes: bassNotes },
    ],
  };
  const final = DANNY_BOY_STATIONS.reduce<Song>((s, station) => station.apply(s), before);
  return { before: withoutSource(before), final: withoutSource(final) };
}
