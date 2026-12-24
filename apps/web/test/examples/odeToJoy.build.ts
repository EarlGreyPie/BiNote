import { add, rat, type Marker, type Note, type Rat, type Song } from "@mmlce/core";
import { addTrack, newSong } from "@mmlce/mml";
import { withoutSource } from "./tools";

/**
 * 예제 곡 "환희의 송가"(베토벤 교향곡 9번 4악장 주제, 1824, 베토벤 1827년 사망) 만들기.
 * 선율은 원곡(라장조)을 다장조로 옮겨 흰 건반만 쓰게 했고, 왼손 화음은 직접 붙였다 (편곡 EarlGreyPie·Claude, CC0).
 * 앱에 싣는 파일은 apps/web/src/examples/ode-to-joy.mme이고, 이 함수가 그 파일을 다시 만든다 (examples.test.ts가 같은지 본다).
 *
 * 곡 안의 글(제목·트랙 이름·걸음 메모·완성본 이름)은 i18n 열쇠(lesson.*)로 적고, 열 때 지금 언어의 글로 바꾼다.
 */

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function pitch(name: string): number {
  const m = /^([A-G])(\d)$/.exec(name);
  if (!m) throw new Error(name);
  return (Number(m[2]) + 1) * 12 + NAMES[m[1]!]!;
}

/** [음 이름, 박 수(4분음표 = 1)] */
type Ev = readonly [string, number];

/** 한 마디씩 적은 선율 (다장조, 4/4, 16마디) */
const MELODY: readonly (readonly Ev[])[] = [
  [["E4", 1], ["E4", 1], ["F4", 1], ["G4", 1]],
  [["G4", 1], ["F4", 1], ["E4", 1], ["D4", 1]],
  [["C4", 1], ["C4", 1], ["D4", 1], ["E4", 1]],
  [["E4", 1.5], ["D4", 0.5], ["D4", 2]],
  [["E4", 1], ["E4", 1], ["F4", 1], ["G4", 1]],
  [["G4", 1], ["F4", 1], ["E4", 1], ["D4", 1]],
  [["C4", 1], ["C4", 1], ["D4", 1], ["E4", 1]],
  [["D4", 1.5], ["C4", 0.5], ["C4", 2]],
  [["D4", 1], ["D4", 1], ["E4", 1], ["C4", 1]],
  [["D4", 1], ["E4", 0.5], ["F4", 0.5], ["E4", 1], ["C4", 1]],
  [["D4", 1], ["E4", 0.5], ["F4", 0.5], ["E4", 1], ["D4", 1]],
  // 12마디 넷째 박의 미가 13마디 첫 박까지 이어지는 당김음 (완성본에서 붙임줄)
  [["C4", 1], ["D4", 1], ["G3", 1], ["E4", 1]],
  [["E4", 1], ["E4", 1], ["F4", 1], ["G4", 1]],
  [["G4", 1], ["F4", 1], ["E4", 1], ["D4", 1]],
  [["C4", 1], ["C4", 1], ["D4", 1], ["E4", 1]],
  [["D4", 1.5], ["C4", 0.5], ["C4", 2]],
];

/** 반 마디마다 화음: C = 도 화음, G = 솔 화음 */
const CHORDS = "CC GG CC CG CC GG CC GC GC GC GG CG CC GG CC GC".split(" ");
const BASS: Record<string, string> = { C: "C3", G: "G2" };
const UPPER: Record<string, string> = { C: "E3", G: "B2" };

const MELODY_VOL = 10;
const LEFT_VOL = 8;
const beats = (n: number): Rat => rat(Math.round(n * 2), 8);
const barAt = (bar: number): Rat => rat(bar - 1, 1);

function melodyNotes(): Note[] {
  const out: Note[] = [];
  MELODY.forEach((events, i) => {
    let at = barAt(i + 1);
    for (const [name, b] of events) {
      out.push({ id: `m${out.length + 1}`, start: at, dur: beats(b), pitch: pitch(name), vol: MELODY_VOL, tie: "none" });
      at = add(at, beats(b));
    }
  });
  return out;
}

function chordNotes(prefix: string, voice: Record<string, string>): Note[] {
  const out: Note[] = [];
  CHORDS.forEach((pair, i) => {
    [...pair].forEach((c, half) => {
      out.push({ id: `${prefix}${out.length + 1}`, start: add(barAt(i + 1), rat(half, 2)), dur: rat(1, 2), pitch: pitch(voice[c]!), vol: LEFT_VOL, tie: "none" });
    });
  });
  return out;
}

const startsAt = (n: Note, bar: number, beat: number) => n.start.n * 8 === (bar - 1 + (beat - 1) / 4) * 8 * n.start.d;

/**
 * 완성본에서 &로 잇는 음: 8·16마디 점4분음표(다음 8분음표와 이어 치기)와 12마디 넷째 박 미(13마디로 붙임줄).
 * 4마디 미.→레는 피아노 음색 경계(64와 63 사이)를 넘어 곡 검사가 알리므로 잇지 않는다
 */
export const ODE_TIES: readonly (readonly [bar: number, beat: number])[] = [
  [8, 1],
  [12, 4],
  [16, 1],
];
/** 연습 전 곡에서 비워 둔 마디 (걸음 1에서 넣는다) */
export const ODE_BLANK_BARS: readonly [number, number] = [5, 8];

function memo(id: string, fromBar: number, toBar: number, label: string): Marker {
  return { id, kind: "memo", at: barAt(fromBar), end: barAt(toBar + 1), label };
}

/** 연습 전 곡과 완성본 곡 */
export function buildOdeToJoy(): { before: Song; final: Song } {
  let song = newSong({ title: "lesson.odeToJoy.title", playerName: "lesson.track.piano", trackName: "lesson.track.melody" });
  song = addTrack("p1", "lesson.track.leftLow").apply(song);
  song = addTrack("p1", "lesson.track.leftHigh").apply(song);
  const [melody, low, high] = song.tracks;
  const full = melodyNotes();
  const tied = full.map((n) => (ODE_TIES.some(([bar, beat]) => startsAt(n, bar, beat)) ? { ...n, tie: "next" as const } : n));
  const markers: Marker[] = [memo("lesson1", 5, 8, "lesson.odeToJoy.step1"), memo("lesson2", 12, 13, "lesson.odeToJoy.step2")];
  const final: Song = {
    ...song,
    markers,
    tracks: [
      { ...melody!, notes: tied },
      { ...low!, notes: chordNotes("l", BASS) },
      { ...high!, notes: chordNotes("h", UPPER) },
    ],
  };
  const [from, to] = ODE_BLANK_BARS;
  const blank = (n: Note) => n.start.n >= (from - 1) * n.start.d && n.start.n < to * n.start.d;
  const before: Song = { ...song, tracks: [{ ...melody!, notes: full.filter((n) => !blank(n)) }], markers };
  return { before: withoutSource(before), final: withoutSource(final) };
}
