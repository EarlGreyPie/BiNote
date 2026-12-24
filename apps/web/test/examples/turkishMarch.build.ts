import { rat, type Marker, type Note, type Rat, type Song } from "@mmlce/core";
import { addTrack, newSong } from "@mmlce/mml";
import { applyArpeggio, applyGate, applyGrace, applyTrill, withoutSource } from "./tools";

/**
 * 예제 곡 "터키 행진곡"(모차르트 피아노 소나타 K.331 3악장 "Rondo alla Turca", 1784년 출판, 모차르트 1791년 사망).
 * 음은 Mutopia Project의 퍼블릭 도메인 악보(piece 108, 바탕 판본 IMSLP)에서 옮겼고, 줄이기·끝맺음은 직접 붙였다 (편곡 EarlGreyPie·Claude, CC0).
 * 앱에 싣는 파일은 apps/web/src/examples/turkish-march.mme이고, 이 함수가 그 파일을 다시 만든다 (examples.test.ts가 같은지 본다).
 *
 * 구성 (2/4, t120, 못갖춘마디 + 28마디, 약 30초): 가단조 주제 1-16마디, 가장조 후렴 17-24마디, 끝맺음 25-28마디.
 * 정거장 (설계_튜토리얼_예제곡 9장, 걸음 하나 = 도구 하나): 짧게 끊기(1-15마디 왼손), 꾸밈음(5-7마디), 트릴(15마디),
 * 굴려 치기(17-24마디 왼손, 25-26마디 오른손 화음), 트레몰로(28마디 마지막 화음).
 * "연습 전"은 도구를 걸기 전 음이고, 완성본은 연습 전에 아래 STATIONS를 차례로 건 것이다
 */

const NAMES: Record<string, number> = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, B: 11 };
function pitch(name: string): number {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  if (!m) throw new Error(name);
  return (Number(m[2]) + 1) * 12 + NAMES[m[1]!]!;
}

/** 시간 단위: 32분음표. 못갖춘마디 = 8, 2/4 한 마디 = 16 */
const U = 32;
const barAt = (bar: number) => 8 + (bar - 1) * 16;
const T = (u: number): Rat => rat(u, U);
const unitsOf = (r: Rat) => (r.n * U) / r.d;

const TRACKS = ["melody", "melodyLow", "accomp1", "accomp2", "accomp3", "accomp4"] as const;
type Voice = (typeof TRACKS)[number];
const VOL: Record<Voice, number> = { melody: 12, melodyLow: 11, accomp1: 9, accomp2: 9, accomp3: 9, accomp4: 9 };

/** 트랙마다 "음이름/길이(32분음표 수)" 또는 "r/길이"를 bar부터 차례로 (bar 0 = 못갖춘마디) */
function voices(): Record<Voice, Note[]> {
  const out = Object.fromEntries(TRACKS.map((v) => [v, [] as Note[]])) as Record<Voice, Note[]>;
  let k = 0;
  const put = (voice: Voice, bar: number, text: string) => {
    let at = bar === 0 ? 0 : barAt(bar);
    for (const tok of text.trim().split(/\s+/)) {
      const [name, len] = tok.split("/");
      const u = Number(len);
      if (name !== "r") out[voice].push({ id: `${voice[0]}${voice.at(-1)}${++k}`, start: T(at), dur: T(u), pitch: pitch(name!), vol: VOL[voice], tie: "none" });
      at += u;
    }
  };

  // ---- 가단조 주제 1-8마디 ----
  const pickup = "B4/2 A4/2 G#4/2 A4/2";
  put("melody", 0, pickup);
  put("melody", 1, "C5/4 r/4 D5/2 C5/2 B4/2 C5/2  E5/4 r/4 F5/2 E5/2 D#5/2 E5/2  B5/2 A5/2 G#5/2 A5/2 B5/2 A5/2 G#5/2 A5/2  C6/8 A5/4 C6/4");
  put("melody", 5, `B5/4 A5/4 G5/4 A5/4  B5/4 A5/4 G5/4 A5/4  B5/4 A5/4 G5/4 F#5/4  E5/8 ${pickup}`);
  put("melodyLow", 5, "r/4 F#5/4 E5/4 F#5/4  r/4 F#5/4 E5/4 F#5/4  r/4 F#5/4 E5/4 D#5/4");
  /** 왼손: 베이스 한 번 + 화음 세 번 (8분음표) */
  const left = (bar: number, bass: string, low: string, high: string) => {
    put("accomp3", bar, `${bass}/4 r/12`);
    put("accomp2", bar, `r/4 ${low}/4 ${low}/4 ${low}/4`);
    put("accomp1", bar, `r/4 ${high}/4 ${high}/4 ${high}/4`);
  };
  const leftSplit = (bar: number) => {
    put("accomp3", bar, "A3/4 r/4 A3/4 r/4");
    put("accomp2", bar, "r/4 C4/4 r/4 C4/4");
    put("accomp1", bar, "r/4 E4/4 r/4 E4/4");
  };
  left(1, "A3", "C4", "E4");
  left(2, "A3", "C4", "E4");
  leftSplit(3);
  left(4, "A3", "C4", "E4");
  left(5, "E3", "B3", "E4");
  left(6, "E3", "B3", "E4");
  put("accomp3", 7, "E3/4 r/4 B2/4 r/4");
  put("accomp2", 7, "r/4 B3/4 r/4 B3/4");
  put("accomp1", 7, "r/4 E4/4 r/8");
  put("accomp3", 8, "E3/8");

  // ---- 9-16마디 (주제가 다시 나오고 트릴로 마친다) ----
  put("melody", 9, "C5/4 r/4 D5/2 C5/2 B4/2 C5/2  E5/4 r/4 F5/2 E5/2 D#5/2 E5/2  B5/2 A5/2 G#5/2 A5/2 B5/2 A5/2 G#5/2 A5/2  C6/8 A5/4 B5/4");
  put("melody", 13, "C6/4 B5/4 A5/4 G#5/4  A5/4 E5/4 F5/4 D5/4  C5/8 B4/6 A4/1 B4/1  A4/8 A5/4 B5/4");
  put("melodyLow", 16, "r/8 A4/4 B4/4");
  left(9, "A3", "C4", "E4");
  left(10, "A3", "C4", "E4");
  leftSplit(11);
  left(12, "F3", "A3", "D#4");
  put("accomp3", 13, "E3/4 r/4 D3/4 r/4");
  put("accomp2", 13, "r/4 A3/4 r/4 F3/4");
  put("accomp1", 13, "r/4 E4/4 r/4 B3/4");
  put("accomp3", 14, "C3/4 r/4 D3/4 r/4");
  put("accomp2", 14, "r/4 E3/4 r/4 F3/4");
  put("accomp1", 14, "r/4 A3/4 r/4 B3/4");
  put("accomp2", 15, "E3/4 E3/4 E3/4 E3/4");
  put("accomp1", 15, "A3/4 A3/4 G#3/4 G#3/4");
  put("accomp2", 16, "A3/8");
  put("accomp3", 16, "A2/8");

  // ---- 가장조 후렴 17-24마디: 오른손 옥타브, 왼손 화음 (굴려 칠 화음) ----
  const refrain = "C#6/8 A5/4 B5/4  C#6/4 B5/4 A5/4 G#5/4  F#5/4 G#5/4 A5/4 B5/4  G#5/4 E5/4 A5/4 B5/4  C#6/8 A5/4 B5/4  C#6/4 B5/4 A5/4 G#5/4  F#5/4 B5/4 G#5/4 E5/4  A5/8 r/8";
  put("melody", 17, refrain);
  put("melodyLow", 17, refrain.replace(/([A-G]#?)(\d)/g, (_, n: string, o: string) => `${n}${Number(o) - 1}`));
  const chords: Record<string, readonly string[]> = {
    A: ["A3", "E3", "C#3", "A2"],
    D: ["D3", "A2", "F#2", "D2"],
    "D#": ["D#3", "A2", "F#2", "D#2"],
    E: ["E3", "B2", "G#2", "E2"],
  };
  const plan = ["A A A A", "A A A A", "D D D# D#", "E E E E", "A A A A", "A A A A", "D D E E", "A"];
  plan.forEach((row, i) => {
    const names = row.split(" ");
    (["accomp1", "accomp2", "accomp3", "accomp4"] as const).forEach((voice, v) => {
      put(voice, 17 + i, names.length === 1 ? `${chords[names[0]!]![v]}/8` : names.map((c) => `${chords[c]![v]}/4`).join(" "));
    });
  });

  // ---- 끝맺음 25-28마디: 화음 두 번(굴려 칠 화음), 16분음표, 마지막 화음(트레몰로) ----
  for (const bar of [25, 26]) {
    put("melody", bar, "C#6/16");
    put("melodyLow", bar, "A5/8 r/8");
    put("accomp1", bar, "E5/8 r/8");
    put("accomp2", bar, "C#5/8 r/8");
    put("accomp3", bar, "A3/8 A3/8");
    put("accomp4", bar, "A2/8 A2/8");
  }
  put("melody", 27, "D6/2 C#6/2 B5/2 C#6/2 D6/2 C#6/2 B5/2 C#6/2");
  put("melodyLow", 27, "G#5/8 G#5/8");
  put("accomp3", 27, "E3/8 E3/8");
  put("accomp4", 27, "E2/8 E2/8");
  put("melody", 28, "A5/16");
  put("melodyLow", 28, "E5/16");
  put("accomp1", 28, "C#5/16");
  put("accomp2", 28, "A4/16");
  put("accomp3", 28, "A3/16");
  put("accomp4", 28, "A2/16");
  return out;
}

const inBars = (n: Note, from: number, to: number) => unitsOf(n.start) >= barAt(from) && unitsOf(n.start) < barAt(to + 1);
const notesOf = (song: Song, voices: readonly number[], from: number, to: number, keep: (n: Note) => boolean = () => true) =>
  voices.flatMap((i) => song.tracks[i]!.notes.filter((n) => inBars(n, from, to) && keep(n)));
const trackId = (song: Song, i: number) => song.tracks[i]!.id;

/**
 * 정거장: 걸음 글(lesson.turkishMarch.*)에 적힌 고르기와 설정 그대로. 차례대로 걸면 완성본.
 * id는 메모(작업 메모 줄)와 기능 따라 하기 걸음이 함께 쓴다
 */
export const TURKISH_MARCH_STATIONS = [
  {
    id: "gate",
    bars: [1, 15],
    // 1-15마디 왼손(반주 1-3)을 모두 골라 짧게 끊기 50%
    apply: (s: Song) => applyGate(s, notesOf(s, [2, 3, 4], 1, 15), { mode: "ratio", percent: 50 }),
  },
  {
    id: "grace",
    bars: [5, 7],
    // 5-7마디 첫 박 시(B5)에 솔·라 꾸밈음 (32분음표, 박 앞)
    apply: (s: Song) => applyGrace(s, notesOf(s, [0], 5, 7, (n) => n.pitch === pitch("B5") && (unitsOf(n.start) - 8) % 16 === 0), { offsets: [-4, -2], length: "32", timing: "before" }),
  },
  {
    id: "trill",
    bars: [15, 15],
    // 15마디 점8분음표 시(B4)에 위 반음(도) 트릴, 위 음부터, 본음으로 끝내기, 32분음표. 세기는 창의 기본(전체 낮추기 자동)
    apply: (s: Song) =>
      applyTrill(s, notesOf(s, [0], 15, 15, (n) => n.pitch === pitch("B4") && unitsOf(n.dur) === 6), {
        kind: "trill",
        offset: 1,
        length: "32",
        startOther: true,
        endOnMain: true,
      }),
  },
  {
    id: "roll",
    bars: [17, 24],
    // 17-24마디 왼손(반주 1-4) 화음을 굴려 치기, 위로, 64분음표 (선율 트랙은 같은 시간 음에서 뺀다)
    apply: (s: Song) => applyArpeggio(s, trackId(s, 5), notesOf(s, [5], 17, 24), [2, 3, 4, 5].map((i) => trackId(s, i)), { style: "roll", order: "up", length: "64" }),
  },
  {
    id: "strum",
    bars: [25, 26],
    // 25-26마디 오른손 화음(선율·오른손 아래·반주 1-2)을 굴려 치기, 위로, 64분음표
    apply: (s: Song) => applyArpeggio(s, trackId(s, 3), notesOf(s, [3], 25, 26), [0, 1, 2, 3].map((i) => trackId(s, i)), { style: "roll", order: "up", length: "64" }),
  },
  {
    id: "tremolo",
    bars: [28, 28],
    // 28마디 오른손 화음(선율·오른손 아래·반주 1-2)을 트레몰로, 32분음표, 점점 크게(깊이 3). 전체 낮추기는 창의 기본(자동)
    apply: (s: Song) => applyTrill(s, notesOf(s, [0, 1, 2, 3], 28, 28), { kind: "tremolo", length: "32", volumePattern: "crescendo", volumeDepth: 3 }),
  },
] as const satisfies readonly { id: string; bars: readonly [number, number]; apply: (s: Song) => Song }[];

function memo(id: string, from: number, to: number): Marker {
  return { id, kind: "memo", at: T(barAt(from)), end: T(barAt(to + 1)), label: `lesson.turkishMarch.${id}` };
}

/** 연습 전 곡과 완성본 곡 */
export function buildTurkishMarch(): { before: Song; final: Song } {
  let song = newSong({ title: "lesson.turkishMarch.title", playerName: "lesson.track.piano", trackName: "lesson.track.melody", canonical: "piano" });
  for (const name of ["lesson.track.melodyLow", "lesson.track.accomp1", "lesson.track.accomp2", "lesson.track.accomp3", "lesson.track.accomp4"]) song = addTrack("p1", name).apply(song);
  const notes = voices();
  const before: Song = {
    ...song,
    tempo: [{ at: T(0), bpm: 120 }],
    timeSig: [
      { at: T(0), beats: 1, unit: 4, pickup: true },
      { at: T(8), beats: 2, unit: 4 },
    ],
    keys: [
      { at: T(0), fifths: 0 },
      { at: T(barAt(17)), fifths: 3 },
    ],
    markers: TURKISH_MARCH_STATIONS.map((s) => memo(s.id, s.bars[0], s.bars[1])),
    tracks: song.tracks.map((t, i) => ({ ...t, notes: notes[TRACKS[i]!] })),
  };
  const final = TURKISH_MARCH_STATIONS.reduce<Song>((s, station) => station.apply(s), before);
  return { before: withoutSource(before), final: withoutSource(final) };
}
