import type { GuideFacts, GuideTopic } from "../types";

const hasSound = (f: GuideFacts) => f.sound.pack || f.sound.basic;
const ran = (id: string) => (now: GuideFacts, base: GuideFacts) =>
  (now.ui.commands[id] ?? 0) > (base.ui.commands[id] ?? 0);

/**
 * 주제 "소리 준비" (약 3분, 모든 기기): 소리 상태 보기 → 기본 소리 받기 또는 사운드팩 더하기 → 곡 열기 → 듣기 → 음량.
 * 틀을 검증하는 첫 주제. "사운드팩 없음"을 오류로 읽는다는 의견에도 답한다 (설계_흐름_튜토리얼 5장)
 */
export const SOUND_TOPIC: GuideTopic = {
  id: "sound",
  title: "guide.sound.title",
  about: "guide.sound.about",
  minutes: 3,
  group: "start",
  available: () => true,
  parts: [
    {
      id: "basic",
      title: "guide.partBasic",
      core: true,
      steps: [
        { id: "status", text: "guide.sound.status", target: "status.sound" },
        {
          id: "get",
          text: "guide.sound.get",
          more: "guide.sound.getMore",
          target: ["start.basicSound", "status.sound"],
          command: "sound.getBasic",
          // 이미 소리가 있으면 들어서자마자 "이미 되어 있습니다"로 지나간다
          done: (now) => hasSound(now),
          when: (f) => f.env.online || hasSound(f) || f.sound.basicGetting,
        },
        {
          id: "offline",
          text: "guide.sound.offline",
          target: "status.sound",
          command: "sound.settings",
          when: (f) => !f.env.online && !hasSound(f) && !f.sound.basicGetting,
          done: (now) => hasSound(now),
        },
        {
          id: "song",
          text: "guide.sound.song",
          target: "firstSteps.example.odeToJoy",
          command: "example.odeToJoy",
          done: (now) => now.song.open,
        },
        {
          id: "play",
          text: "guide.sound.play",
          target: "play.start",
          keys: ["play.toggle", "play.start"],
          command: "play.start",
          done: ran("play.start"),
          needs: [
            {
              ok: (f) => f.song.open,
              text: "guide.sound.needSong",
              back: "song",
            },
            { ok: hasSound, text: "guide.sound.needSound", back: "get" },
          ],
        },
        { id: "volume", text: "guide.sound.volume", target: "play.volume" },
        { id: "end", text: "guide.sound.end" },
      ],
    },
  ],
};
