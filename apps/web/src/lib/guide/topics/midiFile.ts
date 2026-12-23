import type { GuideTopic } from "../types";
import { CHECK_STEP, COPY_STEP, EXPORT_STEP, FIT_STEP } from "./shared";

/**
 * 주제 "MIDI 파일 가져와 다듬기" (기본 약 5분, 모든 기기): 불러오기 → 트랙·악기 고르기 → 가져오기 → 곡 검사 → 글자 수 맞추기 → 내보내기 → 복사.
 * 연습 파일은 예제 곡 완성본을 앱이 MIDI로 바꿔 쓴다 (새 파일을 싣지 않음, 설계_흐름_튜토리얼 5장).
 * 넘치는 트랙이 없으면 맞추기 걸음을, 검사 알림이 없으면 검사 걸음을 지나간다
 */
export const MIDI_FILE_TOPIC: GuideTopic = {
  id: "midiFile",
  title: "guide.midiFile.title",
  about: "guide.midiFile.about",
  minutes: 5,
  group: "import",
  available: () => true,
  parts: [
    {
      id: "basic",
      title: "guide.partBasic",
      core: true,
      steps: [
        {
          id: "open",
          text: "guide.midiFile.open",
          more: "guide.midiFile.openMore",
          target: ["cmd:file.open", "menu.file", "menu.folded"],
          keys: ["file.open"],
          command: "practice.midiFile",
          done: (now) => now.ui.open.includes("midiImport"),
        },
        {
          id: "parts",
          text: "guide.midiFile.parts",
          more: "guide.midiFile.partsMore",
          target: "midiImport.parts",
          needs: [{ ok: (f) => f.ui.open.includes("midiImport"), text: "guide.midiFile.needDialog", back: "open" }],
        },
        {
          id: "import",
          text: "guide.midiFile.import",
          target: "midiImport.import",
          done: (now, base) => (now.ui.commands["midi.import"] ?? 0) > (base.ui.commands["midi.import"] ?? 0),
          needs: [{ ok: (f) => f.ui.open.includes("midiImport"), text: "guide.midiFile.needDialog", back: "open" }],
        },
        CHECK_STEP,
        FIT_STEP,
        EXPORT_STEP,
        COPY_STEP,
      ],
    },
  ],
};
