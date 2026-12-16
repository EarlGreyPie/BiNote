import type { MessageKey } from "@mmlce/i18n";
import type { ExampleId } from "../../examples";
import type { GuideActionId } from "../actions";
import type { GuideFacts, GuideNeed, GuideStep, GuideTopic } from "../types";

/**
 * 예제 곡 따라 하기 (설계_튜토리얼_예제곡 9장, 설계_흐름_튜토리얼 4장 "예제 걸음을 주제 표로"):
 * 정거장 하나 = 걸음 하나. 걸음 글이 고를 음과 도구 설정을 말하고, 그 도구로 만든 것이 곡에 하나 더 생기면 ✓.
 * 곡에 붙은 작업 메모(lesson.*)가 같은 정거장을 마디 위에서 가리킨다. 마지막 걸음은 곡 버전 "완성본"과 견주어 듣기.
 * 주제를 처음 시작하면 그 예제를 새 이름 없는 곡으로 연다 (GuideTopic.example)
 */

/** 곡에 그 주법으로 만든 것이 늘었는지 (GuideFacts.song.techniques: 만든 기록·음 표시·이음줄 수) */
const added = (technique: string) => (now: GuideFacts, base: GuideFacts) => (now.song.techniques[technique] ?? 0) > (base.song.techniques[technique] ?? 0);

/** 주법 도구 메뉴 자리: 도구 → 묶음 → 맨 위 메뉴 (접힌 메뉴) */
const EDIT_TOOL = (slot: string) => [`cmd:edit.${slot}`, "group:edit.technique", "menu.edit", "menu.folded"];
const LAB_TOOL = (slot: string) => [`cmd:lab.${slot}`, "group:lab.technique", "menu.labs", "menu.folded"];

function needExample(id: ExampleId): GuideNeed {
  return { ok: (f) => f.song.example === id, text: "guide.example.needSong", command: `example.${id}` as GuideActionId, rebase: true };
}

/** 정거장 걸음: 글 열쇠 guide.{예제}.{정거장}(+More), 짚을 메뉴, 셀 주법 */
function station(example: ExampleId, id: string, target: readonly string[], technique: string, bars: readonly [number, number]): GuideStep {
  return {
    id,
    bars,
    text: `guide.${example}.${id}` as MessageKey,
    more: `guide.${example}.${id}More` as MessageKey,
    target,
    select: true,
    done: added(technique),
    needs: [needExample(example)],
  };
}

/** 마지막 걸음: 곡 버전 목록에서 "완성본"과 견주어 듣기 (읽기 걸음) */
function compare(example: ExampleId): GuideStep {
  return { id: "compare", text: "guide.example.compare", more: "guide.example.compareMore", target: ["cmd:lab.versionList", "group:lab.versions", "menu.labs", "menu.folded"], needs: [needExample(example)] };
}

/** 환희의 송가: 선율 채우기 → 트랙 더하기 → 이음줄 → 견주기 (걸음 1·2) */
export const ODE_TOPIC: GuideTopic = {
  id: "odeToJoy",
  title: "lesson.odeToJoy.title",
  about: "lesson.odeToJoy.about",
  minutes: 5,
  group: "start",
  available: () => true,
  example: "odeToJoy",
  parts: [
    {
      id: "basic",
      title: "guide.partBasic",
      core: true,
      steps: [
        { id: "fill", bars: [5, 8], text: "guide.odeToJoy.fill", more: "guide.odeToJoy.fillMore", select: true, keys: ["edit.copy", "edit.paste"], done: (now, base) => now.song.notes >= base.song.notes + 8, needs: [needExample("odeToJoy")] },
        {
          id: "track",
          text: "guide.odeToJoy.track",
          more: "guide.odeToJoy.trackMore",
          target: ["track.add", "track.addMenu"],
          keys: ["track.add"],
          command: "track.add",
          done: (now, base) => now.song.tracks > base.song.tracks,
          needs: [needExample("odeToJoy")],
        },
        { id: "tie", bars: [12, 13], text: "guide.odeToJoy.tie", more: "guide.odeToJoy.tieMore", target: ["cmd:edit.tie", "group:edit.noteEdit", "menu.edit", "menu.folded"], select: true, keys: ["note.tie"], done: added("tie"), needs: [needExample("odeToJoy")] },
        compare("odeToJoy"),
      ],
    },
  ],
};

/** 터키 행진곡 (피아노 롤): 짧게 끊기 → 꾸밈음 → 트릴 → 굴려 치기 → 끝 화음 굴려 치기 → 트레몰로 → 견주기 */
export const TURKISH_MARCH_TOPIC: GuideTopic = {
  id: "turkishMarch",
  title: "lesson.turkishMarch.title",
  about: "lesson.turkishMarch.about",
  minutes: 5,
  group: "tools",
  available: () => true,
  example: "turkishMarch",
  parts: [
    {
      id: "basic",
      title: "guide.partBasic",
      core: true,
      steps: [
        station("turkishMarch", "gate", LAB_TOOL("gate"), "gate", [1, 15]),
        station("turkishMarch", "grace", EDIT_TOOL("grace"), "grace", [5, 7]),
        station("turkishMarch", "trill", EDIT_TOOL("trill"), "trill", [15, 15]),
        station("turkishMarch", "roll", EDIT_TOOL("arpeggio"), "arpeggio", [17, 24]),
        station("turkishMarch", "strum", EDIT_TOOL("arpeggio"), "arpeggio", [25, 26]),
        station("turkishMarch", "tremolo", EDIT_TOOL("trill"), "tremolo", [28, 28]),
        compare("turkishMarch"),
      ],
    },
  ],
};

/** 대니 보이 (타브): 벤딩 → 꾸밈음 → 고스트 → 슬라이드 → 뮤트 → 굴려 치기 → 하모닉스 → 견주기 */
export const DANNY_BOY_TOPIC: GuideTopic = {
  id: "dannyBoy",
  title: "lesson.dannyBoy.title",
  about: "lesson.dannyBoy.about",
  minutes: 5,
  group: "tools",
  available: () => true,
  example: "dannyBoy",
  parts: [
    {
      id: "basic",
      title: "guide.partBasic",
      core: true,
      steps: [
        station("dannyBoy", "bend", LAB_TOOL("bend"), "bend", [1, 2]),
        station("dannyBoy", "grace", EDIT_TOOL("grace"), "grace", [5, 6]),
        station("dannyBoy", "ghost", LAB_TOOL("ghost"), "ghost", [7, 8]),
        station("dannyBoy", "slide", EDIT_TOOL("slide"), "slide", [9, 10]),
        station("dannyBoy", "mute", LAB_TOOL("gate"), "gate", [11, 12]),
        station("dannyBoy", "roll", EDIT_TOOL("arpeggio"), "arpeggio", [15, 16]),
        station("dannyBoy", "harmonics", LAB_TOOL("harmonic"), "harmonic", [17, 20]),
        compare("dannyBoy"),
      ],
    },
  ],
};
