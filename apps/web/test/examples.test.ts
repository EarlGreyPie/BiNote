import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { barAt, cmp, compareToModel, MADE_TOOLS, maxChordsOf, songProfile, toggleTie, type Note, type Song } from "@mmlce/core";
import { read3mle, readMmi, readProject, write3mle, writeMmi, writeProject } from "@mmlce/fileio";
import { LOCALES, rawMessage, type MessageKey } from "@mmlce/i18n";
import { gamePaste, mergeTies, parseTrackText, textMatches, trackSource } from "@mmlce/mml";
import { analyzeSong } from "../src/lib/analysis";
import { EXAMPLES, isLessonKey, lessonKeysOf, localizeExample, practiceOf, type ExampleId } from "../src/lib/examples";
import { EXAMPLE_FILES } from "../src/examples/index";
import { buildDannyBoy, DANNY_BOY_STATIONS } from "./examples/dannyBoy.build";
import { buildOdeToJoy, ODE_BLANK_BARS, ODE_TIES } from "./examples/odeToJoy.build";
import { buildTurkishMarch, TURKISH_MARCH_STATIONS } from "./examples/turkishMarch.build";
import { techniquesOf as countTechniques } from "../src/lib/guide/techniques";
import { guideTopic } from "../src/lib/guide/topics/index";

/**
 * 예제 곡 검사 (설계_튜토리얼_예제곡 5장):
 * 1. 앱에 싣는 .mme가 만드는 함수(test/examples/*.build.ts)와 같다. 고친 뒤 UPDATE_EXAMPLES=1 로 돌리면 파일을 다시 적는다
 * 2. 열면 곡 검사 알림이 없고, 내보낸 MML이 게임 한도(GameProfile) 안이다
 * 3. "연습 전"에 걸음 글대로 손대면 "완성본"과 같은 음이 된다 (도구 동작이 바뀌면 예제나 걸음 글이 낡았다는 뜻)
 * 4. 곡 안의 글 열쇠가 다섯 언어에 모두 있다
 */

/** 연습 전 곡 + 곡 버전 "완성본" 하나로 적은 예제 파일 */
const fileOf = (build: () => { before: Song; final: Song }) => () => {
  const { before, final } = build();
  return writeProject(before, { savedAt: SAVED, snapshots: [{ id: "final", name: "lesson.final", savedAt: SAVED.toISOString(), song: final }] });
};
const FILES: Record<ExampleId, { path: string; build: () => string }> = {
  odeToJoy: { path: "../src/examples/ode-to-joy.mme", build: fileOf(buildOdeToJoy) },
  turkishMarch: { path: "../src/examples/turkish-march.mme", build: fileOf(buildTurkishMarch) },
  dannyBoy: { path: "../src/examples/danny-boy.mme", build: fileOf(buildDannyBoy) },
};
/** 예제 파일에 적는 시각 (다시 만들어도 같은 글이 되게 고정) */
const SAVED = new Date("2026-12-05T00:00:00Z");

const read = (id: ExampleId) => readProject(EXAMPLE_FILES[id]);
const finalOf = (id: ExampleId) => {
  const snap = read(id).snapshots.find((s) => s.name === "lesson.final");
  if (!snap) throw new Error(`${id}: 완성본 없음`);
  return snap.song;
};

/** 음을 견주기 쉬운 모양으로 (id·만든 기록은 빼고 자리·길이·높이·세기·이음만) */
const shape = (notes: readonly Note[]) =>
  [...notes]
    .sort((a, b) => cmp(a.start, b.start) || a.pitch - b.pitch)
    .map((n) => `${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d} ${n.pitch} v${n.vol}${n.tie === "next" ? "&" : ""}`);

describe("예제 곡 파일", () => {
  it("목록의 예제마다 파일이 있고, 만드는 함수로 다시 만든 것과 같다", () => {
    for (const ex of EXAMPLES) {
      const file = FILES[ex.id];
      const url = new URL(file.path, import.meta.url);
      const built = file.build();
      if (process.env.UPDATE_EXAMPLES) writeFileSync(url, built);
      expect(readFileSync(url, "utf8"), ex.id).toBe(built);
      expect(EXAMPLE_FILES[ex.id], ex.id).toBe(built);
    }
  });

  it("열면 진단이 없고, 템플릿 표시 없이 곡 버전 완성본이 함께 있다", () => {
    for (const ex of EXAMPLES) {
      const r = read(ex.id);
      expect(r.diagnostics, ex.id).toEqual([]);
      expect(r.template, ex.id).toBeUndefined();
      expect(r.snapshots.map((s) => s.name), ex.id).toEqual(["lesson.final"]);
    }
  });

  it("연습 전·완성본 모두 곡 검사 알림이 없고, 내보낸 MML이 게임 한도 안이다", () => {
    for (const ex of EXAMPLES) {
      for (const [stage, song] of [
        ["before", read(ex.id).song],
        ["final", finalOf(ex.id)],
      ] as const) {
        const profile = songProfile(song);
        const analysis = analyzeSong(song, profile);
        expect(analysis.song, `${ex.id} ${stage}`).toEqual([]);
        for (const tr of analysis.tracks) expect(tr.diagnostics, `${ex.id} ${stage} ${tr.track.name}`).toEqual([]);
        const chords = (playerId: string) => maxChordsOf(profile, song.players.find((p) => p.id === playerId)?.instrument.canonical);
        for (const player of song.players) {
          const ids = song.tracks.filter((t) => t.playerId === player.id).map((t) => t.id);
          expect(ids.length, `${ex.id} ${stage} 트랙 수`).toBeLessThanOrEqual(chords(player.id));
          const paste = gamePaste(song, ids, chords, profile.maxChordsPerPlayer, { tempo: true });
          for (const { trackId, text } of paste.texts) expect(text.length, `${ex.id} ${stage} ${trackId}`).toBeLessThanOrEqual(paste.limits.get(trackId)!);
        }
      }
    }
  });

  // 예제의 모든 트랙에 빈 원문이 들어 있어 MML 칸이 비고, .mmi·.mml로 저장하면 음이 빠지던 문제 (1.1.0)
  it("연습 전·완성본의 모든 트랙에서 코드가 음과 같고, .mmi와 .mml로 저장했다 다시 열어도 음이 같다", () => {
    // 같은 높이로 이은 음은 하나로 합쳐 견준다 (소리로 같은 음). 원문 없이 다시 쓴 글이라 나누는 자리는 다를 수 있다
    const sound = (song: Song) => song.tracks.map((t) => mergeTies(t.notes).map((n) => `${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d} ${n.pitch} v${n.vol}`));
    for (const ex of EXAMPLES) {
      for (const [stage, song] of [
        ["before", read(ex.id).song],
        ["final", finalOf(ex.id)],
      ] as const) {
        const { length } = songProfile(song);
        for (const track of song.tracks) {
          const at = `${ex.id} ${stage} ${track.name}`;
          expect(track.notes.length, at).toBeGreaterThan(0);
          const source = trackSource(song, track);
          expect(source.text, at).not.toBe("");
          expect(textMatches(parseTrackText(track.id, source, length).notes, track.notes, length), at).toBe(true);
        }
        expect(sound(readMmi(writeMmi(song).text).song), `${ex.id} ${stage} .mmi`).toEqual(sound(song));
        expect(sound(read3mle(write3mle(song).text).song), `${ex.id} ${stage} .mml`).toEqual(sound(song));
      }
    }
  });

  it("곡 안의 글 열쇠가 다섯 언어에 모두 있다", () => {
    for (const ex of EXAMPLES) {
      const keys = lessonKeysOf(read(ex.id));
      expect(keys.length, ex.id).toBeGreaterThan(0);
      for (const key of [...keys, ex.title, ex.about]) {
        for (const l of LOCALES) expect(rawMessage(l, key as MessageKey), `${l} ${key}`).toBeTruthy();
      }
    }
  });

  it("열 때 열쇠를 지금 언어의 글로 바꾼다 (곡·트랙 이름, 메모, 완성본 이름)", () => {
    const tr = (key: string) => `[${key}]`;
    const { song, snapshots } = localizeExample(read("odeToJoy"), tr);
    expect(song.meta.title).toBe("[lesson.odeToJoy.title]");
    expect(song.tracks.map((t) => t.name)).toEqual(["[lesson.track.melody]"]);
    expect(song.markers.map((m) => m.label)).toEqual(["[lesson.odeToJoy.step1]", "[lesson.odeToJoy.step2]"]);
    expect(snapshots[0]!.name).toBe("[lesson.final]");
    expect(snapshots[0]!.song.tracks.map((t) => t.name)).toEqual(["[lesson.track.melody]", "[lesson.track.leftLow]", "[lesson.track.leftHigh]"]);
    const strings = (s: Song) => [s.meta.title, ...s.players.map((p) => p.name), ...s.tracks.map((t) => t.name), ...s.markers.map((m) => m.label)];
    for (const s of [song, ...snapshots.map((x) => x.song)]) expect(strings(s).filter(isLessonKey)).toEqual([]);
  });

  it("녹음 연습 곡: 완성본에서 선율만 비우고, 알림 없이 다섯 언어 제목이 있다", () => {
    for (const ex of EXAMPLES) {
      const practice = practiceOf(read(ex.id), ex.id);
      const final = finalOf(ex.id);
      expect(practice.snapshots).toEqual([]);
      expect(practice.song.markers).toEqual([]);
      expect(practice.song.tracks[0]!.notes).toEqual([]);
      expect(practice.song.tracks.slice(1)).toEqual(final.tracks.slice(1));
      expect(practice.song.tracks.slice(1).some((t) => t.notes.length > 0), ex.id).toBe(true);
      const analysis = analyzeSong(practice.song, songProfile(practice.song));
      expect(analysis.song, ex.id).toEqual([]);
      for (const l of LOCALES) expect(rawMessage(l, practice.song.meta.title as MessageKey), `${l} ${ex.id}`).toBeTruthy();
    }
  });

  it("열쇠 모양이 아닌 글은 그대로 둔다", () => {
    expect(isLessonKey("lesson.odeToJoy.step1")).toBe(true);
    expect(isLessonKey("lesson.")).toBe(false);
    expect(isLessonKey("lesson 1")).toBe(false);
    expect(isLessonKey("내 메모")).toBe(false);
  });
});

describe("환희의 송가: 걸음대로 하면 완성본이 된다", () => {
  // 파일은 첫 검사가 다시 적을 수 있으므로 검사 안에서 읽는다
  const before = () => read("odeToJoy").song;
  const final = () => finalOf("odeToJoy");
  const [from, to] = ODE_BLANK_BARS;
  const inBlank = (n: Note) => cmp(n.start, { n: from - 1, d: 1 }) >= 0 && cmp(n.start, { n: to, d: 1 }) < 0;

  it("연습 전은 선율 트랙 하나, 5-8마디가 비어 있고 &가 없다", () => {
    const song = before();
    expect(song.tracks).toHaveLength(1);
    expect(song.tracks[0]!.notes.filter(inBlank)).toEqual([]);
    expect(song.tracks[0]!.notes.some((n) => n.tie === "next")).toBe(false);
  });

  it("걸음 1(5-8마디 넣기, 왼손 트랙 더하기) + 걸음 2(이음줄)", () => {
    const start = before();
    const done = final();
    const melodyId = start.tracks[0]!.id;
    const finalMelody = done.tracks.find((t) => t.id === melodyId)!;
    // 걸음 1: 비운 마디에 완성본의 음을 그대로 넣고(이음은 아직 없음), 왼손 트랙을 더한다
    let notes: Note[] = [...start.tracks[0]!.notes, ...finalMelody.notes.filter(inBlank).map((n) => ({ ...n, tie: "none" as const }))];
    // 걸음 2: 걸음 글의 자리(마디, 박)마다 이음줄 명령(toggleTie)
    for (const [bar, beat] of ODE_TIES) {
      const at = { n: (bar - 1) * 4 + (beat - 1), d: 4 };
      const target = notes.find((n) => cmp(n.start, at) === 0);
      expect(target, `${bar}:${beat}`).toBeDefined();
      notes = toggleTie(notes, target!.id)!;
    }
    expect(shape(notes)).toEqual(shape(finalMelody.notes));
    // 왼손은 완성본에만 있고, 반 마디마다 한 음
    const left = done.tracks.filter((t) => t.id !== melodyId);
    expect(left).toHaveLength(2);
    for (const t of left) expect(t.notes).toHaveLength(32);
  });
});

/**
 * 주법 도구마다 정거장 (설계_튜토리얼_예제곡 9장, EarlGreyPie 2026-12-06): 주법 도구가 새로 생기면 예제 한 곳에 그 도구의 정거장을 더한다.
 * 도구 목록은 만든 기록의 도구 종류(MADE_TOOLS)에서 읽고, 트릴 창의 트레몰로와 실험실 음 표시(고스트·하모닉스)를 더한다
 */
describe("주법 도구마다 정거장이 하나 이상 있다", () => {
  /** 완성본에서 쓰인 주법: 만든 기록의 도구 (트릴 창은 트릴·트레몰로로 나눔) + 음 표시 종류 (이음줄은 주법 도구가 아니라 뺀다) */
  const techniquesOf = (song: Song) => new Set(Object.keys(countTechniques(song)).filter((k) => k !== "tie"));
  /**
   * 정거장을 두지 않는 만든 기록 도구: legato("다음 음까지 늘이기", 1.1.0-beta.6)는 꾸밈이 아니라 끊긴 음을 잇는 길이 편집
   * (음 끝을 다음 음 시작까지 늘임)이라 이음줄처럼 주법 정거장으로 세지 않는다.
   * pedal("페달 넣기", 1.1.0-beta.9 실험실)과 accomp("화음 반주 넣기", 1.1.0-beta.10 실험실)는 아직 예제 정거장이 없다 (실험실을 나올 때 정거장을 더한다).
   * accomp는 주법이 아니라 반주 트랙을 새로 까는 도구라, 정거장을 둔다면 환희의 송가 예제의 "반주 붙이기" 걸음이 된다 (설계 7절)
   * reharm("화음 바꾸기", 1.1.5 실험실)도 반주의 화음을 바꾸는 도구라 같은 까닭으로 뺀다.
   * seed("화음으로 시작"의 멜로디 후보, 1.1.5 실험실)도 빈 곡을 시작하는 도구라 뺀다
   */
  const NOT_STATIONS: ReadonlySet<string> = new Set(["legato", "pedal", "accomp", "reharm", "seed", "lengthFit"]);
  const ALL = [...MADE_TOOLS.filter((x) => x !== "trill" && !NOT_STATIONS.has(x)), "trill", "tremolo", "ghost", "harmonic"];

  it("예제 완성본을 모두 모으면 모든 주법이 쓰였고, 연습 전에는 하나도 없다", () => {
    const used = new Set<string>();
    for (const ex of EXAMPLES) {
      const before = read(ex.id).song;
      expect([...techniquesOf(before)], `${ex.id} 연습 전`).toEqual([]);
      for (const x of techniquesOf(finalOf(ex.id))) used.add(x);
    }
    for (const x of ALL) expect(used.has(x), x).toBe(true);
  });

  it("정거장마다 작업 메모가 있고, 메모 글 열쇠는 정거장 id다", () => {
    for (const [id, stations] of [
      ["turkishMarch", TURKISH_MARCH_STATIONS],
      ["dannyBoy", DANNY_BOY_STATIONS],
    ] as const) {
      const song = read(id).song;
      expect(song.markers.map((m) => m.label)).toEqual(stations.map((s) => `lesson.${id}.${s.id}`));
    }
  });

  it("피아노 예제는 피아노, 기타 예제는 기타 한 대", () => {
    expect(read("turkishMarch").song.players.map((p) => p.instrument.canonical)).toEqual(["piano"]);
    expect(read("dannyBoy").song.players.map((p) => p.instrument.canonical)).toEqual(["folk-guitar"]);
  });
});

describe("본보기 띠의 견주기 (설계_튜토리얼_예제곡 4.4)", () => {
  const STATIONS = { turkishMarch: TURKISH_MARCH_STATIONS, dannyBoy: DANNY_BOY_STATIONS } as const;
  const lastBar = (song: Song) => Math.max(...song.tracks.flatMap((t) => t.notes.map((n) => barAt(song.timeSig, n.start))));

  it("따라 하기 정거장 걸음의 마디는 예제를 만든 정거장 마디와 같다", () => {
    for (const id of ["turkishMarch", "dannyBoy"] as const) {
      const steps = guideTopic(id)!.parts[0]!.steps.filter((s) => s.bars);
      expect(steps.map((s) => [s.id, s.bars]), id).toEqual(STATIONS[id].map((s) => [s.id, s.bars]));
    }
  });

  it("완성본끼리는 모든 마디가 맞음", () => {
    for (const ex of EXAMPLES) {
      const final = finalOf(ex.id);
      const r = compareToModel(final, final, [0, lastBar(final)]);
      expect([...r.bars.values()].every((s) => s === "ok"), ex.id).toBe(true);
      expect(r.extra, ex.id).toEqual([]);
    }
  });

  it("연습 전은 정거장 마디마다 다르고, 정거장 밖 마디는 맞음", () => {
    for (const id of ["turkishMarch", "dannyBoy"] as const) {
      const final = finalOf(id);
      const r = compareToModel(final, read(id).song, [0, lastBar(final)]);
      // 대니 보이 고스트 정거장(7-8마디)은 13-14마디 베이스 넷째 박에도 건다 (dannyBoy.build.ts)
      const also: Record<string, readonly (readonly [number, number])[]> = { dannyBoy: [[13, 14]] };
      const inStation = (bar: number) => [...STATIONS[id].map((s) => s.bars), ...(also[id] ?? [])].some(([a, b]) => bar >= a && bar <= b);
      for (const [bar, state] of r.bars) if (!inStation(bar)) expect(state, `${id} ${bar}마디`).toBe("ok");
      for (const s of STATIONS[id]) {
        const states = Array.from({ length: s.bars[1] - s.bars[0] + 1 }, (_, i) => r.bars.get(s.bars[0] + i));
        expect(states.some((x) => x !== "ok"), `${id} ${s.id}`).toBe(true);
      }
    }
  });
});
