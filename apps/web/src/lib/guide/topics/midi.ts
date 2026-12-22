import type { CommandId } from "../../keymap";
import type {
  GuideFacts,
  GuideNeed,
  GuideStep,
  GuideTopic,
  RecordSummary,
} from "../types";

/** 걸음에 들어선 뒤 녹음이 한 번 끝났고, 그 요약이 조건에 맞는지 */
const took =
  (ok: (last: RecordSummary) => boolean) =>
  (now: GuideFacts, base: GuideFacts): boolean =>
    now.record.takes > base.record.takes &&
    !!now.record.last &&
    ok(now.record.last);

/** 앞 조건: 기본 조각에서는 그 걸음으로 돌아가고, 더 해 보기 조각에서는 바로 고친다 */
const connected = {
  ok: (f: GuideFacts) => f.midi.connected,
  text: "guide.midi.needConnect",
  back: "connect",
} as const satisfies GuideNeed;
const recordOpen = {
  ok: (f: GuideFacts) => f.record.open,
  text: "guide.midi.needRecordBar",
  back: "open",
} as const satisfies GuideNeed;
const connectedHere = {
  ok: connected.ok,
  text: connected.text,
  command: "midi.connect",
} as const satisfies GuideNeed;
const recordOpenHere = {
  ok: recordOpen.ok,
  text: recordOpen.text,
  command: "record.open",
} as const satisfies GuideNeed;
const MORE_NEEDS = [connectedHere, recordOpenHere];

/** 녹음 시작 단추 (녹음 줄이 닫혀 있으면 녹음 줄을 여는 메뉴 자리) */
const START = [
  "record.start",
  "cmd:tools.midiRecord",
  "menu.tools",
  "menu.folded",
];
/** 녹음 걸음에 붙이는 키: 녹음 시작·멈춤 */
const RECORD_KEYS: readonly CommandId[] = ["record.toggle"];

/**
 * 주제 "MIDI 건반 연결과 녹음" (기본 약 5분, Web MIDI가 있는 브라우저): 설계_흐름_튜토리얼 4장.
 * 기본 = 연결하고 처음 녹음하기 (표의 1-7. MIDI 건반 녹음이 1.1.0-beta.7에 정식이 되어 0번 "실험실 켜기"는 없다). 더 해 보기 = 화음과 넘칠 때 (8-10), 덧녹음과 바꿔 녹음 (11-12), 페달 (13-16).
 * 시작할 때 연습 곡(환희의 송가에서 선율을 비운 것)을 열고, 녹음 줄 설정은 닫거나 끝낼 때 처음 값으로 돌린다.
 * 손이 따라 줘야 하는 걸음(넘치게 치기 등)은 탓하지 않는 글로 쓰고 늘 건너뛸 수 있다.
 * 페달 조각의 글은 실제 페달 확인(2026-12-06, 페달이 있는 사용자가 확인)을 거쳐 굳혔다
 */
const CORE: readonly GuideStep[] = [
  {
    id: "connect",
    text: "guide.midi.connect",
    more: "guide.midi.connectMore",
    target: ["record.connect", "cmd:tools.midiKeys", "menu.tools", "menu.folded"],
    command: "midi.connect",
    done: (now) => now.midi.connected && now.midi.devices > 0,
    // 연결은 됐는데 장치가 없으면: 케이블·전원 확인
    needs: [
      {
        ok: (f) => !f.midi.connected || f.midi.devices > 0,
        text: "guide.midi.noDevice",
        back: "connect",
      },
    ],
  },
  {
    id: "press",
    text: "guide.midi.press",
    more: "guide.midi.pressMore",
    done: (now, base) => now.midi.presses > base.midi.presses,
    needs: [connected],
  },
  {
    id: "undo",
    text: "guide.midi.undo",
    target: ["cmd:edit.undo", "menu.edit", "menu.folded"],
    keys: ["edit.undo"],
    command: "edit.undo",
    done: (now, base) =>
      (now.ui.commands["edit.undo"] ?? 0) >
      (base.ui.commands["edit.undo"] ?? 0),
  },
  {
    id: "open",
    text: "guide.midi.open",
    target: ["cmd:tools.midiRecord", "menu.tools", "menu.folded"],
    command: "record.open",
    done: (now) => now.record.open,
  },
  {
    id: "look",
    text: "guide.midi.look",
    more: "guide.midi.lookMore",
    target: ["record.targets", "record.speed"],
    needs: [recordOpen],
  },
  {
    id: "record",
    text: "guide.midi.record",
    more: "guide.midi.recordMore",
    target: START,
    keys: RECORD_KEYS,
    command: "record.start",
    done: took((last) => last.notes > 0),
    needs: [connected, recordOpen],
  },
  {
    id: "listen",
    text: "guide.midi.listen",
    target: "play.start",
    keys: ["play.toggle", "play.start", "edit.undo"],
  },
];

export const MIDI_TOPIC: GuideTopic = {
  id: "midi",
  title: "guide.midi.title",
  about: "guide.midi.about",
  minutes: 5,
  group: "input",
  available: (f) => (f.env.webMidi ? true : "guide.midi.unsupported"),
  practice: "odeToJoy",
  restoreRecord: true,
  parts: [
    { id: "basic", title: "guide.partBasic", core: true, steps: CORE },
    {
      id: "chords",
      title: "guide.midi.partChords",
      steps: [
        {
          id: "chord",
          text: "guide.midi.chord",
          more: "guide.midi.chordMore",
          target: START,
          keys: RECORD_KEYS,
          done: took((last) => last.chord >= 3),
          needs: MORE_NEEDS,
        },
        {
          id: "overflow",
          text: "guide.midi.overflow",
          target: ["record.overflow", ...START],
          keys: RECORD_KEYS,
          done: took((last) => last.dropped > 0),
          needs: MORE_NEEDS,
        },
        {
          id: "spill",
          text: "guide.midi.spill",
          more: "guide.midi.spillMore",
          target: ["record.overflow", ...START],
          keys: RECORD_KEYS,
          done: took((last) => last.spilled > 0),
          needs: MORE_NEEDS,
        },
      ],
    },
    {
      id: "modes",
      title: "guide.midi.partModes",
      steps: [
        {
          id: "overdub",
          text: "guide.midi.overdub",
          target: ["record.mode", ...START],
          keys: RECORD_KEYS,
          done: took((last) => last.mode === "overdub" && last.notes > 0),
          needs: MORE_NEEDS,
        },
        {
          id: "replace",
          text: "guide.midi.replace",
          more: "guide.midi.replaceMore",
          target: ["record.mode", ...START],
          keys: RECORD_KEYS,
          done: took((last) => last.mode === "replace" && last.notes > 0),
          needs: MORE_NEEDS,
        },
      ],
    },
    {
      id: "pedal",
      title: "guide.midi.partPedal",
      steps: [
        // 페달 신호를 아직 못 받았을 때만. 페달이 없으면 건너뛰면 된다
        {
          id: "try",
          text: "guide.midi.pedalTry",
          target: ["record.pedalState", ...START],
          when: (f) => !f.midi.pedalSeen,
          done: (now) => now.midi.pedalSeen,
          needs: MORE_NEEDS,
        },
        {
          id: "state",
          text: "guide.midi.pedalState",
          more: "guide.midi.pedalStateMore",
          target: ["record.pedalState", "record.pedalInvert"],
          done: (now, base) => now.midi.pedalCycles > base.midi.pedalCycles,
          needs: MORE_NEEDS,
        },
        {
          id: "record",
          text: "guide.midi.pedalRecord",
          target: START,
          keys: RECORD_KEYS,
          done: took((last) => last.pedaled > 0),
          needs: MORE_NEEDS,
        },
        {
          id: "values",
          text: "guide.midi.pedalValues",
          more: "guide.midi.pedalValuesMore",
          target: "record.pedal",
        },
      ],
    },
  ],
};
