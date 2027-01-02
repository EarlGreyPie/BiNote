import type { MessageKey } from "@mmlce/i18n";

/**
 * 큰 작업 전 자동 버전: 어떤 작업 직전에 지금 곡을 남기는지와 그 버전의 이름 (1.1.5, 설계_자동버전과_전체백업.md 3장).
 * 남기는 곳은 App의 commitBig 하나다. 목록 다루기(한도, 같은 곡 거르기)는 snapshots.ts의 keepAuto가 한다.
 * 작업 값은 .mme의 버전 항목 task 칸에 그대로 적히므로, 한번 공개한 값은 바꾸지 않는다
 */
export const AUTO_TASKS = {
  /** 화음 병합 */
  merge: "ui.autoVersion.merge",
  /** 화음 분산 */
  spread: "ui.autoVersion.spread",
  /** 템포 한꺼번에 바꾸기 (실제 시간 지키기 포함) */
  tempo: "ui.autoVersion.tempo",
  /** MML 붙여넣기: 악보로 더하기, 이 트랙 바꾸기 */
  paste: "ui.autoVersion.paste",
  /** 다른 곡 이어 붙이기 */
  pasteAt: "ui.autoVersion.pasteAt",
  /** 반복 구간만 받아 적어 넣기 */
  transcribeLoop: "ui.autoVersion.transcribeLoop",
  /** 다음 음까지 늘이기, 모든 트랙 */
  legato: "ui.autoVersion.legato",
  /** 페달 넣기, 곡 전체 */
  pedal: "ui.autoVersion.pedal",
  /** 울리게 두기 (타브에서 연 페달 넣기), 곡 전체 */
  letRing: "ui.autoVersion.letRing",
  /** 원곡에 길이 맞추기 (실험실 lengthFit. 구간만 맞춰도 남긴다) */
  lengthFit: "ui.autoVersion.lengthFit",
  /** 곡 교정 */
  songFix: "ui.autoVersion.songFix",
  /** 내보내기 창의 실제 시간 지키며 바꾸기, 곡 전체 */
  tempoConvert: "ui.autoVersion.tempoConvert",
  /** 템포를 음 길이로 바꾸기, 곡 전체 */
  tempoLength: "ui.autoVersion.tempoLength",
  /** 박자 두 배·반으로 바꾸기 (구간만 바꿔도 남긴다. 이름은 방향까지 적는다: timeScaleTaskName) */
  timeScale: "ui.autoVersion.timeScale",
  /** 음 시작을 원곡에 맞추기, 곡 전체 */
  tempoSnap: "ui.autoVersion.tempoSnap",
  /** 원곡에 템포 맞추기 (실험실 tempoFit. 구간만 맞춰도 남긴다) */
  tempoFit: "ui.autoVersion.tempoFit",
  /** 템포 정리, 곡 전체 */
  tempoTidy: "ui.autoVersion.tempoTidy",
  /** 악보책 권 수 줄이기 */
  splitFewer: "ui.autoVersion.splitFewer",
  /** 한 장으로 줄이기 (실험실 fitTrim. 함께 한 화음 분산까지 한 버전) */
  fitTrim: "ui.autoVersion.fitTrim",
  /** 곡 전체 계획 (실험실 fitPlan. 병합, 분산, 음 빼기를 한 버전으로) */
  fitPlan: "ui.autoVersion.fitPlan",
  /** 연주 누락음 고치기 창 (음 빼기·줄이기, 주선율 먼저 시작, 한 옥타브 옮기기). 창에서 이어서 적용하면 처음 것 하나만 */
  voiceFix: "ui.autoVersion.voiceFix",
  /** 악기와 조 비교에서 적용 (실험실 instrumentKey) */
  instrumentKey: "ui.autoVersion.instrumentKey",
  /** 원곡에 볼륨 맞추기, 모두 맞추기 */
  volumeFit: "ui.autoVersion.volumeFit",
  /** 조옮김, 곡 전체 */
  transpose: "ui.autoVersion.transpose",
  /** 장조·단조 바꾸기, 곡 전체 */
  keyMode: "ui.autoVersion.keyMode",
  /** 조표에 맞추기, 곡 전체 */
  keyFit: "ui.autoVersion.keyFit",
  /** 볼륨 일괄 조정, 곡 전체 */
  volume: "ui.autoVersion.volume",
  /** 화음 감쇠, 곡 전체 */
  chordAtt: "ui.autoVersion.chordAtt",
  /** 잇단음 되살리기, 곡 전체 */
  tuplets: "ui.autoVersion.tuplets",
} as const satisfies Record<string, MessageKey>;

export type AutoTask = keyof typeof AUTO_TASKS;

export const AUTO_VERSION_KEY = "mmlce.autoVersion";

/** 저장한 설정 읽기. 끈 적이 있을 때만 끔 */
export const parseAutoVersion = (raw: string | null): boolean => raw !== "0";
