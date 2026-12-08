import type { Song } from "@mmlce/core";
import { readProject, type ProjectReadResult, type ProjectSnapshot } from "@mmlce/fileio";
import type { MessageKey } from "@mmlce/i18n";
import { loadStored, saveStored } from "./persist";

/**
 * 예제 곡 (실험실 "예제 곡"): 앱에 딸린 .mme를 늘 이름 없는 새 곡으로 연다. 사용자가 고쳐도 예제 원본은 그대로다.
 * - 지금 곡 = 연습 전, 곡 버전(스냅샷) "완성본" = 걸음을 다 해 본 모습
 * - 곡 파일에는 글을 넣지 않고 i18n 열쇠(lesson.*)만 적는다. 열 때 지금 언어의 글로 바꾼다 (곡 제목, 연주자·트랙 이름, 작업 메모, 버전 이름)
 */

export type ExampleId = "odeToJoy" | "turkishMarch" | "dannyBoy";

export interface ExampleInfo {
  readonly id: ExampleId;
  readonly title: MessageKey;
  /** 무엇을 연습하는지 한 줄 */
  readonly about: MessageKey;
  /** 열 때 보여 줄 보기: 피아노 예제는 피아노 롤, 기타 예제는 타브 (따라 하기 걸음 글도 그 보기에 맞춰 썼다) */
  readonly view: "roll" | "tab";
}

export const EXAMPLES: readonly ExampleInfo[] = [
  { id: "odeToJoy", title: "lesson.odeToJoy.title", about: "lesson.odeToJoy.about", view: "roll" },
  { id: "turkishMarch", title: "lesson.turkishMarch.title", about: "lesson.turkishMarch.about", view: "roll" },
  { id: "dannyBoy", title: "lesson.dannyBoy.title", about: "lesson.dannyBoy.about", view: "tab" },
];

/** 곡 파일 안의 글 자리에 적는 열쇠 모양 */
const LESSON_KEY = /^lesson\.[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/;
export const isLessonKey = (text: string): boolean => LESSON_KEY.test(text);

/** 곡에서 열쇠로 적은 글 자리를 모두 바꾼다 (열쇠가 아닌 글은 그대로) */
function localizeSong(song: Song, tr: (key: string) => string): Song {
  const text = (s: string) => (isLessonKey(s) ? tr(s) : s);
  return {
    ...song,
    meta: { ...song.meta, title: text(song.meta.title) },
    players: song.players.map((p) => ({ ...p, name: text(p.name) })),
    tracks: song.tracks.map((t) => ({ ...t, name: text(t.name) })),
    markers: song.markers.map((m) => ({ ...m, label: text(m.label) })),
  };
}

/** 예제 파일에 쓰인 열쇠 모두 (다섯 언어에 빠짐없이 있는지 검사에 쓴다) */
export function lessonKeysOf(read: Pick<ProjectReadResult, "song" | "snapshots">): string[] {
  const keys = new Set<string>();
  const collect = (song: Song) => localizeSong(song, (k) => (keys.add(k), k));
  collect(read.song);
  for (const s of read.snapshots) {
    collect(s.song);
    if (isLessonKey(s.name)) keys.add(s.name);
  }
  return [...keys].sort();
}

/** 읽은 예제를 지금 언어로 (곡과 곡 버전 목록) */
export function localizeExample(read: Pick<ProjectReadResult, "song" | "snapshots">, tr: (key: string) => string): { song: Song; snapshots: readonly ProjectSnapshot[] } {
  return {
    song: localizeSong(read.song, tr),
    snapshots: read.snapshots.map((s) => ({ ...s, name: isLessonKey(s.name) ? tr(s.name) : s.name, song: localizeSong(s.song, tr) })),
  };
}

/** 예제 파일 글 (필요할 때만 불러온다) */
export async function exampleText(id: ExampleId): Promise<string> {
  const { EXAMPLE_FILES } = await import("../examples/index");
  return EXAMPLE_FILES[id];
}

/** 예제 하나를 읽는다 (프로젝트 파일과 같은 검사를 거친다) */
export async function readExample(id: ExampleId): Promise<ProjectReadResult> {
  return readProject(await exampleText(id));
}

/**
 * 녹음 연습 곡 (기능 따라 하기 MIDI 주제): 예제의 완성본에서 선율 트랙(첫 트랙)을 비운 것.
 * 반주가 깔려 있어 박을 맞추기 쉽다. 걸음 메모와 곡 버전은 빼고, 제목은 "lesson.{id}.practice" 열쇠
 */
export function practiceOf(read: Pick<ProjectReadResult, "song" | "snapshots">, id: ExampleId): Pick<ProjectReadResult, "song" | "snapshots"> {
  const final = read.snapshots.find((s) => s.name === "lesson.final")?.song ?? read.song;
  return {
    song: {
      ...final,
      meta: { ...final.meta, title: `lesson.${id}.practice` },
      tracks: final.tracks.map((t, i) => (i === 0 ? { ...t, notes: [] } : t)),
      markers: [],
    },
    snapshots: [],
  };
}

const DISMISS_KEY = "mmlce.firstSteps.closed";
/** 첫 화면 "처음이라면" 카드를 닫았는지 (이 브라우저) */
export function firstStepsClosed(): boolean {
  return loadStored(DISMISS_KEY, (raw) => raw === "1");
}
/** 닫기는 이 브라우저에 남긴다. 다시 열면(? 메뉴) 닫은 표시를 지운다 */
export function setFirstStepsClosed(closed: boolean): void {
  saveStored(DISMISS_KEY, closed ? "1" : "0");
}
