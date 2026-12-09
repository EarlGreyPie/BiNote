/**
 * 단축키. 명령 이름 → 키 목록으로 들고, 키 설정(MMLCE 기본 / 마비꼬 호환)을 고른 뒤
 * 사용자가 바꾼 것만 덧씌운다. 키 표기는 "Ctrl+Shift+S"처럼 Ctrl, Alt, Shift 순서다.
 * Ctrl은 맥의 Cmd도 함께 뜻한다. 글자 키는 한글 입력 중에도 같게 잡히도록 물리 키(code)로 읽는다.
 */

/** 격자 단축키가 고르는 칸 (온음표의 1/n) */
/**
 * 격자(편집 칸). 게임 음길이 한도(GameProfile.length)와 같을 필요는 없다: 격자가 게임 최단 길이보다 잘게 찍힌 음은
 * 출력할 때 검사(unrepresentable-length)가 알린다.
 * 1/96·1/128은 가장 짧은 길이가 l128인 게임(PC 마비노기)에서만 고를 수 있다. 목록은 곡 프로필의 길이 한도로 거른다(gridDivisions)
 */
export const GRID_DIVISIONS = [1, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96, 128] as const;
export type GridDivision = (typeof GRID_DIVISIONS)[number];

export const COMMANDS = [
  "file.open",
  "file.save3mle",
  "file.saveMmi",
  "file.saveProject",
  "file.saveProjectAs",
  "edit.undo",
  "edit.redo",
  "edit.selectAll",
  // 이 악보·보이는 트랙 모두 고르기 (1.1.0-beta.8): 기본 키 없이 명령만. Ctrl+A를 거듭 눌러도 넓어진다
  "edit.selectScore",
  "edit.selectShown",
  "edit.selectBefore",
  "edit.selectAfter",
  "edit.selectTracks",
  "edit.copy",
  "edit.cut",
  "edit.paste",
  "edit.pasteInPlace",
  "edit.duplicate",
  "edit.lengthDouble",
  "edit.lengthHalf",
  "edit.dotToggle",
  "edit.tripletToggle",
  "edit.lengthSet",
  "edit.legato",
  "edit.find",
  "edit.replace",
  "edit.findNext",
  "edit.findPrev",
  "edit.transpose",
  "edit.volume",
  "edit.keyLock",
  "edit.keyFit",
  "note.delete",
  "note.octaveUp",
  "note.octaveDown",
  "note.volumeUp",
  "note.volumeDown",
  "note.tie",
  "note.split",
  "note.glue",
  "staff.repitch",
  "staff.input",
  "event.tempo",
  "event.marker",
  "event.memo",
  "bar.insert",
  "bar.delete",
  "tempo.tap",
  "record.toggle",
  "play.toggle",
  "play.start",
  "play.stop",
  "play.fromEditCursor",
  "play.toStart",
  "play.toEnd",
  "play.prevBar",
  "play.nextBar",
  // 실험실 마커 목록(beta.6): 앞·뒤 구조 마커로, 마디로 가기. 실험실을 끄면 키를 그대로 넘긴다
  "play.prevMarker",
  "play.nextMarker",
  "play.goToBar",
  "play.picked",
  "track.prev",
  "track.next",
  "track.moveUp",
  "track.moveDown",
  // 트랙·악보 더하기: 기본 키 없이 명령만 둔다 (Ctrl+Shift+T 같은 자리는 브라우저가 먼저 가져간다). 키 설정에서 정할 수 있다
  "track.add",
  "score.add",
  "view.tab",
  "view.orientation",
  "view.keymap",
  "view.settings",
  "view.commandFind",
  // 새 배치(실험실)의 칸 여닫기. 실험실을 끄거나 기본 배치면 키를 그대로 넘긴다
  "view.trackPane",
  "view.inspector",
  "view.bottomFold",
  "help.guide",
  "grid.double",
  "grid.half",
  ...GRID_DIVISIONS.map((d) => `grid.${d}` as const),
] as const;
export type CommandId = (typeof COMMANDS)[number];

/**
 * 단축키 창에 보이지 않는 명령. 저장해 둔 단축키 설정이 깨지지 않게 이름은 남긴다.
 * play.fromEditCursor: 자리가 하나라(1.1.0-beta.8) 편집 커서가 곧 재생 자리다. 이 명령은 "재생"과 같은 일을 한다
 */
export const HIDDEN_COMMANDS: ReadonlySet<CommandId> = new Set<CommandId>(["play.fromEditCursor"]);

export type Bindings = Readonly<Partial<Record<CommandId, readonly string[]>>>;

export const PRESETS = ["mmlce", "mabiicco"] as const;
export type PresetId = (typeof PRESETS)[number];

function grid(keys: Partial<Record<GridDivision, readonly string[]>>): Bindings {
  return Object.fromEntries(Object.entries(keys).map(([d, k]) => [`grid.${d}`, k]));
}

const COMMON: Bindings = {
  "file.open": ["Ctrl+O"],
  // Ctrl+S는 BiNote 자기 형식(.mme). 3MLE·마비꼬는 내보내기라 Alt·Shift를 붙인다
  "file.save3mle": ["Ctrl+Alt+S"],
  "file.saveMmi": ["Ctrl+Shift+S"],
  "file.saveProject": ["Ctrl+S"],
  // 다른 이름으로 저장은 기본 키를 비워 둔다 (Ctrl+Shift+S는 마비꼬 저장). 키 설정에서 정할 수 있다
  "edit.undo": ["Ctrl+Z"],
  "edit.redo": ["Ctrl+Y", "Ctrl+Shift+Z"],
  "edit.selectAll": ["Ctrl+A"],
  // 편집 커서 앞·뒤 음 모두 고르기 (Shift+Home / End는 글 칸 밖에서만 받는다)
  "edit.selectBefore": ["Shift+Home"],
  "edit.selectAfter": ["Shift+End"],
  // 반복 구간(없으면 고른 음이 걸친 시간)의 모든 트랙 음 고르기 (피아노롤)
  "edit.selectTracks": ["Alt+A"],
  "edit.copy": ["Ctrl+C"],
  "edit.cut": ["Ctrl+X"],
  "edit.paste": ["Ctrl+V"],
  // 복사한 원래 마디·박에 붙이기 (다른 트랙에 같은 자리로 파트를 옮길 때)
  "edit.pasteInPlace": ["Ctrl+Shift+V"],
  // 고른 음을 바로 뒤에 한 벌 더 (FL·Ableton의 Ctrl+D). 클립보드는 건드리지 않는다
  "edit.duplicate": ["Ctrl+D"],
  "edit.lengthDouble": ["Ctrl+]"],
  "edit.lengthHalf": ["Ctrl+["],
  // 점음표 붙이기·떼기 (고른 음, 타브는 커서 음, 없으면 새 음 길이)
  "edit.dotToggle": [".", "Num."],
  // 실험실 셋잇단으로·풀기 (점 키 옆자리) · 길이 맞추기 창 (길이 ½·×2 Ctrl+[ ] 옆자리). 실험실을 끄면 키를 그대로 넘긴다
  "edit.tripletToggle": ["/", "Num/"],
  "edit.lengthSet": ["Ctrl+\\"],
  // MML 편집기 찾기·바꾸기 (편집기 밖에서 눌러도 고른 트랙 편집기로 간다)
  "edit.find": ["Ctrl+F"],
  "edit.replace": ["Ctrl+H"],
  "edit.findNext": ["F3"],
  "edit.findPrev": ["Shift+F3"],
  "edit.transpose": ["Alt+P"],
  // 피아노롤 조표 맞춤 입력 켜기·끄기 (임시표를 잠깐 찍을 때)
  "edit.keyLock": ["Alt+K"],
  "note.octaveUp": ["Shift+Up"],
  "note.octaveDown": ["Shift+Down"],
  "note.volumeUp": ["Alt+Up"],
  "note.volumeDown": ["Alt+Down"],
  "note.tie": ["Alt+L"],
  "note.split": ["Alt+S"],
  "note.glue": ["Alt+G"],
  // 오선보 탭(실험실): 높이만 다시 넣기 켜기·끄기
  "staff.repitch": ["Alt+E"],
  // 오선보 탭(실험실): 음 넣기 켜기·끄기 (Alt+N은 작업 메모 넣기가 쓴다)
  "staff.input": ["Alt+W"],
  "event.tempo": ["Alt+B"],
  "event.marker": ["Alt+M"],
  // 작업 메모 넣기 (실험실): 반복 구간이 있으면 그 범위, 없으면 편집 커서 자리
  "event.memo": ["Alt+N"],
  // 커서 자리(없으면 곡 처음)에 한 마디 넣기·빼기. 좁은 화면에서 도구줄 단추가 숨어도 쓸 수 있게
  "bar.insert": ["Alt+I"],
  "bar.delete": ["Alt+Shift+I"],
  // 탭 템포를 켰을 때만 쓴다 (꺼져 있으면 키를 그대로 넘긴다)
  "tempo.tap": ["T"],
  // MIDI 건반 녹음 줄(실험실)이 열려 있을 때만 쓴다: 녹음 시작 / 멈추고 넣기
  "record.toggle": ["R"],
  "track.moveUp": ["Alt+Shift+Up"],
  "track.moveDown": ["Alt+Shift+Down"],
  "play.start": ["F5"],
  "play.stop": ["Escape"],
  // 재생 커서를 곡 처음·끝으로 (재생 중이면 거기서 이어 재생)
  "play.toStart": ["Home"],
  "play.toEnd": ["End"],
  // 격자 칸 ×2(성기게)·½(촘촘히). 길이 ×2·½(Ctrl+] / Ctrl+[)과 같은 [ ] 자리에 Shift.
  // 숫자 키(격자·MIDI 건반 스텝)·+/−·점 키와 겹치지 않고, Ctrl+Alt+방향키는 윈도우 화면 회전과 겹칠 수 있어 피한다
  // 공통 UI 규격 "되면 쓰는 키": 설정(Ctrl+쉼표)·도움말(F1). 브라우저가 먼저 잡는 기기에서는 메뉴로 간다
  "view.settings": ["Ctrl+,"],
  "help.guide": ["F1"],
  // 명령 찾기(실험실): 공통 UI 규격 "꼭 지키는 키". 실험실을 끄면 키를 그대로 넘긴다
  "view.commandFind": ["Ctrl+K"],
  // 마디로 가기(실험실): 마디 번호를 물어 그 첫머리로 (브라우저의 다음 찾기 Ctrl+G 자리)
  "play.goToBar": ["Ctrl+G"],
  // 새 배치(실험실) 칸 여닫기: 왼쪽 칸 [, 오른쪽 칸 ], 아래 칸 \ (Alt+숫자는 v 넣기, F6은 다음 마디가 쓴다)
  "view.trackPane": ["Alt+["],
  "view.inspector": ["Alt+]"],
  "view.bottomFold": ["Alt+\\"],
  "grid.double": ["Shift+]"],
  "grid.half": ["Shift+["],
};

const MMLCE: Bindings = {
  ...COMMON,
  "note.delete": ["Delete", "Backspace"],
  "play.toggle": ["Space"],
  "track.prev": ["PageUp"],
  "track.next": ["PageDown"],
  "view.tab": ["Alt+T"],
  "view.orientation": ["Alt+O"],
  "view.keymap": ["Ctrl+/"],
  // 재생 커서를 앞·뒤 마디 첫머리로 (글 칸에서는 낱말 건너뛰기로 둔다)
  "play.prevBar": ["Ctrl+Left"],
  "play.nextBar": ["Ctrl+Right"],
  // 앞·뒤 구조 마커로 (실험실). 마디 앞·뒤에 Shift
  "play.prevMarker": ["Ctrl+Shift+Left"],
  "play.nextMarker": ["Ctrl+Shift+Right"],
  // 타브 보기의 +/−와 같게: 고른 음 길이, 고른 음이 없으면 새 음 길이를 ×2 / ½ (Shift를 눌러 치는 +도)
  "edit.lengthDouble": ["Ctrl+]", "=", "Shift+=", "Num+"],
  "edit.lengthHalf": ["Ctrl+[", "-", "Num-"],
  // 숫자 키: 앞쪽은 2의 거듭제곱, 뒤쪽은 셋잇단
  ...grid({ 4: ["1"], 8: ["2"], 16: ["3"], 32: ["4"], 64: ["5"], 12: ["6"], 24: ["7"], 48: ["8"] }),
};

/** 마비꼬에서 쓰던 손에 맞춘 키. 동작만 맞추고 MMLCE에 없는 기능은 비워 둔다 */
const MABIICCO: Bindings = {
  ...COMMON,
  "note.delete": ["Delete"],
  // 마디 앞·뒤로는 재생(F5) 양옆의 F4·F6 (F3은 다음 찾기)
  "play.prevBar": ["F4"],
  "play.nextBar": ["F6"],
  ...grid({
    1: ["1", "Num1"],
    2: ["2", "Num2"],
    4: ["3", "Num3"],
    8: ["4", "Num4"],
    16: ["5", "Num5"],
    32: ["6", "Num6"],
    64: ["7", "Num7"],
    12: ["8", "Num8"],
    24: ["9", "Num9"],
    48: ["0", "Num0"],
  }),
};

export const PRESET_BINDINGS: Readonly<Record<PresetId, Bindings>> = { mmlce: MMLCE, mabiicco: MABIICCO };

export interface KeymapSettings {
  readonly preset: PresetId;
  /** 사용자가 바꾼 명령만. 빈 배열은 "키 없음" */
  readonly overrides: Bindings;
}

export const DEFAULT_SETTINGS: KeymapSettings = { preset: "mmlce", overrides: {} };

/**
 * 키 설정 위에 사용자가 바꾼 것을 덧씌운다. 사용자가 다른 명령에 걸어 둔 키는 키 설정 쪽에서 뺀다:
 * 새 판에서 키 설정에 새 명령 키(예: Ctrl+D 복제)가 생겨도, 예전에 그 키를 직접 걸어 둔 명령이 그대로 받게
 */
export function resolve(settings: KeymapSettings): Bindings {
  const taken = new Set(Object.values(settings.overrides).flat());
  const out: Partial<Record<CommandId, readonly string[]>> = {};
  for (const [c, keys] of Object.entries(PRESET_BINDINGS[settings.preset]) as [CommandId, readonly string[]][]) {
    out[c] = c in settings.overrides ? keys : keys.filter((k) => !taken.has(k));
  }
  return { ...out, ...settings.overrides };
}

export function keysOf(bindings: Bindings, command: CommandId): readonly string[] {
  return bindings[command] ?? [];
}

export function commandFor(bindings: Bindings, key: string): CommandId | undefined {
  return COMMANDS.find((c) => bindings[c]?.includes(key));
}

/** 키를 명령에 더한다. 그 키를 쓰던 다른 명령에서는 뺀다 */
export function bind(settings: KeymapSettings, command: CommandId, key: string): KeymapSettings {
  const current = resolve(settings);
  const overrides: Partial<Record<CommandId, readonly string[]>> = { ...settings.overrides };
  for (const c of COMMANDS) {
    const keys = keysOf(current, c);
    if (c !== command && keys.includes(key)) overrides[c] = keys.filter((k) => k !== key);
  }
  const mine = keysOf(current, command);
  if (!mine.includes(key)) overrides[command] = [...mine, key];
  return { ...settings, overrides: tidy(settings.preset, overrides) };
}

export function unbind(settings: KeymapSettings, command: CommandId, key: string): KeymapSettings {
  const keys = keysOf(resolve(settings), command).filter((k) => k !== key);
  return { ...settings, overrides: tidy(settings.preset, { ...settings.overrides, [command]: keys }) };
}

/** 키 설정과 같아진 덮어쓰기는 지운다 (키 설정을 바꿔도 따라가도록) */
function tidy(preset: PresetId, overrides: Bindings): Bindings {
  const base = PRESET_BINDINGS[preset];
  const out: Partial<Record<CommandId, readonly string[]>> = {};
  for (const c of COMMANDS) {
    const keys = overrides[c];
    if (keys && !sameKeys(keys, base[c] ?? [])) out[c] = keys;
  }
  return out;
}

function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((k) => b.includes(k));
}

/** 같은 키가 두 명령에 걸려 있으면 [키, 명령들] */
export function conflicts(bindings: Bindings): [string, CommandId[]][] {
  const seen = new Map<string, CommandId[]>();
  for (const c of COMMANDS) for (const k of keysOf(bindings, c)) seen.set(k, [...(seen.get(k) ?? []), c]);
  return [...seen].filter(([, cs]) => cs.length > 1);
}

/** 저장해 둔 값을 읽는다. 모르는 명령·형식은 버린다 */
export function parseSettings(raw: unknown): KeymapSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS;
  const { preset, overrides } = raw as { preset?: unknown; overrides?: unknown };
  const p = PRESETS.includes(preset as PresetId) ? (preset as PresetId) : "mmlce";
  const out: Partial<Record<CommandId, readonly string[]>> = {};
  if (overrides && typeof overrides === "object") {
    for (const [c, keys] of Object.entries(overrides)) {
      if (COMMANDS.includes(c as CommandId) && Array.isArray(keys) && keys.every((k) => typeof k === "string")) {
        out[c as CommandId] = keys;
      }
    }
  }
  return { preset: p, overrides: out };
}

export interface KeyLike {
  readonly code: string;
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

const NAMED: Record<string, string> = {
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Slash: "/",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Comma: ",",
  Period: ".",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Backquote: "`",
  NumpadAdd: "Num+",
  NumpadSubtract: "Num-",
  NumpadMultiply: "Num*",
  NumpadDivide: "Num/",
  NumpadDecimal: "Num.",
  NumpadEnter: "Enter",
};

const MODIFIER_CODES = /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/;

/** 키 입력을 키 표기로. 수식 키만 눌렀으면 undefined */
export function keyName(e: KeyLike): string | undefined {
  const code = e.code || e.key;
  if (!code || MODIFIER_CODES.test(code)) return undefined;
  let main = NAMED[code];
  if (!main) {
    const m = /^(?:Key|Digit)(.)$/.exec(code) ?? /^Numpad(\d)$/.exec(code);
    if (m) main = code.startsWith("Numpad") ? `Num${m[1]}` : m[1]!;
    else main = code;
  }
  const mods = [e.ctrlKey || e.metaKey ? "Ctrl" : "", e.altKey ? "Alt" : "", e.shiftKey ? "Shift" : ""].filter(Boolean);
  return [...mods, main].join("+");
}

/**
 * 글자를 치는 곳(편집기·입력칸·버튼)에서는 Ctrl·Alt 조합과 F 키, Esc만 단축키로 본다.
 * 그래야 MML을 치거나 버튼을 Space로 누를 때 단축키가 끼어들지 않는다.
 */
export function allowedWhileTyping(key: string): boolean {
  return /^(Ctrl|Alt)\+/.test(key) || /^(Shift\+)?(F\d{1,2}|Escape)$/.test(key);
}

/**
 * Alt+숫자로 넣는 v (EarlGreyPie 배치). 자주 쓰는 v6~15를 숫자 하나로:
 * 6~9 → v6~9, 0 → v10, 1~5 → v11~15. Alt+Shift+숫자는 숫자 그대로(v0~9). v0은 Alt+`로도 (App이 처리).
 * 게임 v 범위 밖이면 undefined
 */
export function volumeForDigit(digit: number, shift: boolean, range: { readonly min: number; readonly max: number }): number | undefined {
  const v = shift ? digit : digit === 0 ? 10 : digit <= 5 ? 10 + digit : digit;
  return v >= range.min && v <= range.max ? v : undefined;
}
