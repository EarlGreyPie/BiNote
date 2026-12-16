import type { MessageKey } from "@mmlce/i18n";
import type { ExampleId } from "../examples";
import type { GuideActionId } from "./actions";
import type { CommandId } from "../keymap";
import type { ViewMode } from "../viewRules";

/**
 * 기능 따라 하기 (흐름 튜토리얼, 실험실 examples): 설계_흐름_튜토리얼.md 3장.
 * 사실 모음(GuideFacts)은 앱의 지금 상태를 읽기 전용으로 모은 값이다. "무슨 일이 일어났다"는 횟수로 적고,
 * 걸음에 들어설 때의 사실(base)과 견준다. 그래서 진행기는 이벤트를 듣지 않는 순수 함수로 남는다.
 * 진행(GuideProgress)에 base를 함께 저장하므로 사실 모음은 JSON으로 적을 수 있는 값만 담는다 (Set 대신 배열)
 */
export interface GuideFacts {
  /** keyboard = 글쇠판이 있을 법한 기기 (마우스·트랙패드 포인터) */
  readonly env: { readonly webMidi: boolean; readonly online: boolean; readonly keyboard: boolean; readonly width: "phone" | "narrow" | "wide"; readonly beta: boolean };
  /** 실험실 전체 스위치 */
  readonly labsOn: boolean;
  /** 켜진 실험실 기능 (실험실 전체 스위치가 꺼져 있으면 빈 목록) */
  readonly labs: readonly string[];
  readonly song: {
    readonly open: boolean;
    /** 연습 곡으로 연 곡이면 그 예제 id */
    readonly practice: string | undefined;
    /** 예제 곡을 열고 그 곡에서 하고 있으면 그 예제 id (다른 곡을 열면 없음) */
    readonly example: string | undefined;
    /**
     * 곡에 쓰인 주법의 수: 만든 기록은 도구마다(트릴 창은 trill·tremolo로 나눔), 실험실 음 표시는 종류마다(ghost·harmonic) 음 수,
     * tie는 &로 이은 음 수. 예제 걸음이 "하나 더 생겼는지"로 본다
     */
    readonly techniques: Readonly<Record<string, number>>;
    readonly tracks: number;
    readonly scores: number;
    readonly notes: number;
    /** 모든 음 높이의 합: 음 수가 그대로인 높이 바꾸기(타브의 프렛 다시 치기)를 알아보는 표시 */
    readonly pitchSum: number;
    /** 모든 음 길이의 합 (정확한 분수 "n/d"): 끌어 늘이기·길이 단추로 길이가 바뀐 것을 알아보는 표시 (터치용) */
    readonly lengthSum: string;
    /** 모든 음 볼륨(v)의 합: 볼륨 상자로 바꾼 것을 알아보는 표시 (터치용) */
    readonly volSum: number;
    /** 곡 검사 알림 수 */
    readonly checks: number;
    /** 고른 트랙 악보의 화음 한도 (GameProfile) */
    readonly chordLimit: number;
    /** 글자 수 한도를 넘친 트랙 수 */
    readonly over: number;
  };
  /** MIDI 건반: 연결, 장치 수, 이 페이지에서 누른 건반 수, 페달 신호를 받았는지, 페달을 밟았다 뗀 횟수 */
  readonly midi: { readonly connected: boolean; readonly devices: number; readonly presses: number; readonly pedalSeen: boolean; readonly pedalCycles: number };
  /** MIDI 건반 녹음 줄: 열림, 지금 설정, 넣은 녹음 횟수와 마지막 녹음 요약 */
  readonly record: {
    readonly open: boolean;
    readonly mode: "overdub" | "replace";
    readonly overflow: "middle" | "spill";
    readonly pedal: "trim" | "keep" | "ignore";
    /** 끝난 녹음 수 (음이 없던 녹음도 센다) */
    readonly takes: number;
    readonly last: RecordSummary | undefined;
  };
  /** pack = 사용자가 더한 사운드팩, basic = 기본 소리 */
  readonly sound: { readonly pack: boolean; readonly basic: boolean; readonly basicGetting: boolean };
  readonly ui: {
    /** 지금 열린 창·줄 이름 (예 "settings", "output") */
    readonly open: readonly string[];
    /** 명령(걸음이 세는 것)마다 실행 횟수. 이 세션에서 센다 */
    readonly commands: Readonly<Record<string, number>>;
    /** 명령 찾기 창: 열림, 찾는 글 길이, 그 창으로 실행한 횟수 */
    readonly finder: { readonly open: boolean; readonly query: number; readonly runs: number };
    /** 보고 있는 보기 (보기마다 다른 걸음 글·갈래) */
    readonly view: ViewMode;
    /** 명령마다 **키로** 실행한 횟수 (이 세션, 주제가 떠 있을 때만 센다). 기본 기능 써 보기의 키 걸음이 본다 */
    readonly keys: Readonly<Record<string, number>>;
    /** 고른 음 수 */
    readonly picked: number;
    /** 지금 키 설정의 바탕 (기본 제공 키 설정 id. 내 키 설정이면 그 바탕) */
    readonly preset: string;
    /** 기본 기능 써 보기가 쓰는 명령 가운데 지금 보기에서 키가 있는 것 (키가 없는 명령의 걸음은 숨긴다) */
    readonly bound: readonly string[];
    /** 새 음 길이 (도구 줄 "새 음"·타브 숫자 입력기·오선보 입력판의 길이 단추) */
    readonly newLength: string;
    /** 펜 모드 (손가락은 편집하지 않음) */
    readonly pen: boolean;
  };
}

/** 녹음 한 번의 요약 (녹음 줄 결과 글과 같은 셈) */
export interface RecordSummary {
  /** 넣은 음 수 */
  readonly notes: number;
  /** 한 자리에 함께 친 가장 많은 음 수 */
  readonly chord: number;
  /** 악보 한도를 넘쳐 뺀 음 수 */
  readonly dropped: number;
  /** 다음 악보로 넘겨 늘어난 악보 수 */
  readonly spilled: number;
  /** 페달로 늘어난 음 수 */
  readonly pedaled: number;
  readonly mode: "overdub" | "replace";
}

export interface GuideNeed {
  readonly ok: (f: GuideFacts) => boolean;
  readonly text: MessageKey;
  /** 깨졌을 때 돌아갈 걸음 id (같은 조각 안) */
  readonly back?: string;
  /** 돌아갈 걸음이 이 조각에 없으면: 바로 고치는 동작 ("대신 열기") */
  readonly command?: GuideActionId;
  /** 기준(base)이 이 조건을 못 갖췄으면 기준을 지금 사실로 다시 잡는다: 조건을 고칠 때(예: 예제 곡을 열 때) 생긴 변화를 "해냈다"로 세지 않는다 */
  readonly rebase?: boolean;
}

export interface GuideStep {
  readonly id: string;
  /** 걸음 줄 글 (다섯 언어) */
  readonly text: MessageKey;
  /** 펼친 글 */
  readonly more?: MessageKey;
  /** 짚을 이름표(data-guide). 여럿이면 앞에서부터 보이는 것 (닫힌 메뉴 안이면 그 메뉴를 여는 단추를 뒤에 적는다) */
  readonly target?: string | readonly string[];
  /** "대신 열기"가 부를 동작 */
  readonly command?: GuideActionId;
  /** 거짓이면 이 걸음은 없는 걸음 (갈래). 늘 다시 본다 */
  readonly when?: (f: GuideFacts) => boolean;
  /** 한 일이 확인됐는지. 없으면 읽기 걸음 ("다음"을 눌러 넘어감) */
  readonly done?: (now: GuideFacts, base: GuideFacts) => boolean;
  /** 앞 조건. 깨지면 걸음 줄에 알리기만 한다 */
  readonly needs?: readonly GuideNeed[];
  /** 예제 걸음이 다루는 마디 [첫, 끝] (본보기 띠가 이 마디를 보여 주고 견준다) */
  readonly bars?: readonly [number, number];
  /** 음을 고르는 걸음: 걸음 줄에 그 보기에서 여러 음을 한 번에 고르는 법을 붙인다 (keys.ts) */
  readonly select?: boolean;
  /** 걸음이 쓰는 명령: 걸음 줄에 지금 키 설정의 단축키를 붙인다 (키가 없으면 안 보인다) */
  readonly keys?: readonly CommandId[];
  /** 보기마다 다른 걸음 글 (없는 보기는 text). 걸음 id는 같아서 보기를 바꿔도 진행이 이어진다 */
  readonly textBy?: Partial<Readonly<Record<ViewMode, MessageKey>>>;
  /** 보기마다 다른 펼친 글 (없는 보기는 more) */
  readonly moreBy?: Partial<Readonly<Record<ViewMode, MessageKey>>>;
  /** 보기마다 다른 짚을 이름표 (없는 보기는 target) */
  readonly targetBy?: Partial<Readonly<Record<ViewMode, string | readonly string[]>>>;
  /** "대신 열기" 단추 글을 바꾼다 (예: "v2로 바꾸기") */
  readonly actionLabel?: MessageKey;
}

export type GuideGroup = "start" | "input" | "import" | "game" | "tools";

/**
 * 주제의 조각: 기본(core) 하나 + 골라서 하는 "더 해 보기" 조각들 (설계_흐름_튜토리얼 2.4).
 * 기본은 걸음 8개·5분 안, 더 해 보기는 2-4걸음. 기본만 끝내도 주제는 끝 ✓
 */
export interface GuidePart {
  readonly id: string;
  readonly title: MessageKey;
  readonly core?: true;
  /** 거짓이면 이 조각은 없음 (예: 페달 신호가 없으면 페달 조각) */
  readonly when?: (f: GuideFacts) => boolean;
  readonly steps: readonly GuideStep[];
}

export interface GuideTopic {
  readonly id: string;
  readonly title: MessageKey;
  readonly about: MessageKey;
  readonly minutes: number;
  readonly group: GuideGroup;
  /** 이 기기에서 할 수 있는지. 못 하면 까닭 글 */
  readonly available: (f: GuideFacts) => true | MessageKey;
  /** 연습 곡 (곡을 바꾸는 주제). 처음 시작할 때 새 이름 없는 곡으로 연다 */
  readonly practice?: ExampleId;
  /** 예제 곡 따라 하기: 처음 시작할 때 이 예제(연습 전)를 새 이름 없는 곡으로 연다 */
  readonly example?: ExampleId;
  /** 보기마다 다른 연습 곡 (기본 기능 써 보기: 피아노롤·오선보는 환희의 송가, 타브는 대니 보이). 없는 보기는 example */
  readonly exampleBy?: Partial<Readonly<Record<ViewMode, ExampleId>>>;
  /** 녹음 줄 설정을 바꾸는 주제: 닫거나 끝낼 때 처음 값으로 돌린다 */
  readonly restoreRecord?: true;
  readonly parts: readonly GuidePart[];
}

/** 주제 하나의 진행. 이 기기에 남긴다 (곡 파일·실행 취소 기록에는 넣지 않는다) */
export interface GuideProgress {
  readonly topic: string;
  /** 조각 id */
  readonly part: string;
  /** 지금 걸음 id */
  readonly step: string;
  /** 지금 걸음에 들어설 때의 사실 */
  readonly base: GuideFacts;
  /** 한 일이 확인된 걸음 */
  readonly done: readonly string[];
  /** 건너뛴 걸음 */
  readonly skipped: readonly string[];
  /** 지금 걸음이 들어설 때 이미 되어 있었는지 ("이미 되어 있어요 ✓") */
  readonly already?: boolean;
  readonly finished?: boolean;
}
