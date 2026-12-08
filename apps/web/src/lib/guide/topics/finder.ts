import type { GuideTopic } from "../types";

/**
 * 주제 "명령 찾기 (Ctrl+K)" (약 2분, 모든 기기): 써 본 사람들이 좋아한 기능이라 "시작" 묶음 맨 앞.
 * 이것을 먼저 익히면 다른 주제의 "메뉴에서 찾기"가 쉬워진다 (설계_흐름_튜토리얼 5.2)
 */
export const FINDER_TOPIC: GuideTopic = {
  id: "finder",
  title: "guide.finder.title",
  about: "guide.finder.about",
  minutes: 2,
  group: "start",
  available: () => true,
  parts: [
    {
      id: "basic",
      title: "guide.partBasic",
      core: true,
      steps: [
        // 명령 찾기는 실험실 기능이라 실험실이 꺼져 있으면 먼저 켠다 (승급하면 이 걸음을 지운다)
        {
          id: "labs",
          text: "guide.finder.labs",
          target: "settings.labs",
          command: "labs.settings",
          when: (f) => !f.labsOn,
          done: (now) => now.labsOn,
        },
        {
          id: "open",
          text: "guide.finder.open",
          target: "finder.button",
          command: "finder.open",
          when: (f) => f.env.keyboard,
          done: (now) => now.ui.finder.open,
        },
        {
          id: "openTouch",
          text: "guide.finder.openTouch",
          target: "finder.button",
          command: "finder.open",
          when: (f) => !f.env.keyboard,
          done: (now) => now.ui.finder.open,
        },
        {
          id: "type",
          text: "guide.finder.type",
          target: "finder.query",
          done: (now) => now.ui.finder.open && now.ui.finder.query >= 2,
        },
        {
          id: "run",
          text: "guide.finder.run",
          more: "guide.finder.runMore",
          target: "finder.list",
          done: (now, base) => now.ui.finder.runs > base.ui.finder.runs,
        },
        { id: "names", text: "guide.finder.names", target: "finder.button" },
        { id: "end", text: "guide.finder.end" },
      ],
    },
  ],
};
