import type { GuideTopic } from "../types";
import { CHECK_STEP, COPY_STEP, EXPORT_STEP, FIT_STEP } from "./shared";

/**
 * 주제 "게임에 넣기" (기본 약 5분, 모든 기기): 트랙 더하기 → 악보 더하기 → 글자 수 → 곡 검사 → 내보내기 → 복사 → 붙여넣는 차례.
 * "트랙·악보 더하기를 못 찾겠다"는 의견에 맞춘 주제 (설계_흐름_튜토리얼 5장).
 * 글자 수가 넘치면 더 해 보기 "글자 수가 넘칠 때"가 생긴다
 */
export const GAME_TOPIC: GuideTopic = {
  id: "game",
  title: "guide.game.title",
  about: "guide.game.about",
  minutes: 5,
  group: "start",
  available: () => true,
  parts: [
    {
      id: "basic",
      title: "guide.partBasic",
      core: true,
      steps: [
        { id: "song", text: "guide.game.song", target: "firstSteps.example.odeToJoy", command: "example.odeToJoy", done: (now) => now.song.open },
        {
          id: "track",
          text: "guide.game.track",
          more: "guide.game.trackMore",
          target: ["track.add", "track.addMenu"],
          keys: ["track.add"],
          command: "track.add",
          done: (now, base) => now.song.tracks > base.song.tracks,
          needs: [{ ok: (f) => f.song.open, text: "guide.game.needSong", back: "song" }],
        },
        {
          id: "score",
          text: "guide.game.score",
          more: "guide.game.scoreMore",
          target: ["score.add", "track.addMenu"],
          keys: ["score.add"],
          command: "score.add",
          done: (now, base) => now.song.scores > base.song.scores,
          needs: [{ ok: (f) => f.song.open, text: "guide.game.needSong", back: "song" }],
        },
        { id: "chars", text: "guide.game.chars", more: "guide.game.charsMore", target: "status.chars" },
        CHECK_STEP,
        EXPORT_STEP,
        COPY_STEP,
        { id: "paste", text: "guide.game.paste", more: "guide.game.pasteMore" },
      ],
    },
    {
      id: "fit",
      title: "guide.game.partFit",
      when: (f) => f.song.over > 0,
      steps: [FIT_STEP, EXPORT_STEP],
    },
  ],
};
