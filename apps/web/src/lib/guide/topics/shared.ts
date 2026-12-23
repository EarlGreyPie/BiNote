import type { GuideFacts, GuideStep } from "../types";

/**
 * 여러 주제가 함께 쓰는 걸음: 곡 검사, 글자 수 맞추기, 내보내기, 복사.
 * 걸음 id는 주제(조각) 안에서만 겹치지 않으면 된다
 */

const ran = (id: string) => (now: GuideFacts, base: GuideFacts) => (now.ui.commands[id] ?? 0) > (base.ui.commands[id] ?? 0);
const isOpen = (name: string) => (now: GuideFacts) => now.ui.open.includes(name);

/** 곡 검사 알림이 있으면 읽어 보기 (없으면 없는 걸음) */
export const CHECK_STEP: GuideStep = {
  id: "check",
  text: "guide.game.check",
  more: "guide.game.checkMore",
  target: "status.checks",
  command: "checks.open",
  when: (f) => f.song.checks > 0,
  done: isOpen("checks"),
};

/** 글자 수가 넘친 트랙이 있으면 맞추기 (넘친 트랙이 없어지면 끝) */
export const FIT_STEP: GuideStep = {
  id: "fit",
  text: "guide.game.fit",
  more: "guide.game.fitMore",
  target: ["group:song.fitChars", "menu.song", "menu.folded"],
  command: "fit.open",
  when: (f) => f.song.over > 0,
  done: (now) => now.song.over === 0,
};

export const EXPORT_STEP: GuideStep = {
  id: "export",
  text: "guide.game.export",
  target: ["cmd:file.output", "menu.file", "menu.folded"],
  command: "export.open",
  done: isOpen("output"),
  needs: [{ ok: (f) => f.song.open, text: "guide.game.needSong", command: "example.odeToJoy" }],
};

export const COPY_STEP: GuideStep = {
  id: "copy",
  text: "guide.game.copy",
  more: "guide.game.copyMore",
  target: "output.copy",
  done: ran("export.copy"),
  needs: [{ ok: isOpen("output"), text: "guide.game.needOutput", back: "export" }],
};
