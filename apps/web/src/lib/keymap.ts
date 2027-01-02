/**
 * 단축키. 명령 이름 → 키 목록으로 들고, 키 설정(MMLCE 기본 / 마비꼬 호환)을 고른 뒤
 * 사용자가 바꾼 것만 덧씌운다. 키 표기는 "Ctrl+Shift+S"처럼 Ctrl, Alt, Shift 순서다.
 * Ctrl은 맥의 Cmd도 함께 뜻한다. 글자 키는 한글 입력 중에도 같게 잡히도록 물리 키(code)로 읽는다.
 */

/** 격자 단축키가 고르는 칸 (온음표의 1/n) */
/**
 * 격자(편집 칸). 게임 음길이 한도(GameProfile.length)와 같을 필요는 없다: 격자가 게임 최단 길이보다 잘게 찍힌 음은
 * 출력할 때 검사(unrepresentable-length)가 알린다.
 * 1/96·1/128은 게임 밖 길이를 허용할 때만 고를 수 있다. 목록은 길이 한도(editLimit)로 거른다(gridDivisions)
 */
export const GRID_DIVISIONS = [1, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96, 128] as const;
export type GridDivision = (typeof GRID_DIVISIONS)[number];

/** 스텝 입력 숫자 키가 고르는 새 음 길이 (온음표의 1/n). 차례는 기본 키 1-8 차례 */
export const STEP_LENGTHS = ["1", "2", "4", "8", "16", "32", "12", "24"] as const;
export type StepLength = (typeof STEP_LENGTHS)[number];

export const COMMANDS = [
  "file.open",
  "file.save3mle",
  "file.saveMmi",
  "file.saveProject",
  "file.saveProjectAs",
  // MML로 내보내기 창 열기 (1.1.5)
  "file.exportMml",
  // 트랙별 WAV로 저장 (실험실). 기본 키 없이 명령만 둔다
  "file.saveStems",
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
  // 나눌 자리 마커(실험실 cutMarker): 편집 커서 자리에서 켜고 끈다
  "event.cutMarker",
  "event.memo",
  // 인쇄 줄바꿈 (실험실 scorePrint): 편집 커서가 있는 마디에. 처음 키는 없다
  "event.printLine",
  "event.printPage",
  "event.printClear",
  "bar.insert",
  "bar.delete",
  "tempo.tap",
  "record.toggle",
  // 건반 녹음 여러 번 해서 선택하기 (실험실, 1.1.5). 녹음 줄이 열려 있을 때만 쓴다
  "record.again",
  "record.takePrev",
  "record.takeNext",
  "record.takeBase",
  "record.takesDone",
  "play.toggle",
  "play.start",
  "play.stop",
  "play.fromEditCursor",
  "play.toStart",
  "play.toEnd",
  "play.prevBar",
  "play.nextBar",
  // 마커 목록(beta.6): 앞·뒤 구조 마커로, 마디로 가기
  "play.prevMarker",
  "play.nextMarker",
  "play.goToBar",
  "play.picked",
  // 선택한 음(없으면 편집 커서)이 든 마디를 반복 구간으로. 기본 키 없이 명령만 둔다
  "play.loopBars",
  // 반복 구간 켜기·끄기: 재생 줄의 반복 버튼과 같은 동작
  "play.loopToggle",
  // 재생 메트로놈 켜기·끄기. 기본 키 없이 명령만 둔다
  "play.metronome",
  "track.prev",
  "track.next",
  "track.moveUp",
  "track.moveDown",
  // 지금 트랙의 악기를 메뉴 차례로 이전·다음 (장식품 악기는 건너뛴다, instrumentStep.ts). 실행 취소 한 칸씩
  "track.instrumentPrev",
  "track.instrumentNext",
  // 지금 트랙 모든 음의 v를 차이를 지킨 채 ±1 (trackVolumeStep.ts). 고른 음은 note.volumeUp/Down
  "track.volumeUp",
  "track.volumeDown",
  // 악보·곡 전체의 v ±1과 그 창. 범위가 넓어 잘못 누르면 값이 크므로 기본 키를 주지 않는다 (키 설정에서 정할 수 있다)
  "score.volumeUp",
  "score.volumeDown",
  "song.volumeUp",
  "song.volumeDown",
  // 선택한 마디만 (반복 구간이 걸친 마디)
  "bars.volumeUp",
  "bars.volumeDown",
  "song.volumeSheet",
  // 트랙·악보 더하기: 기본 키 없이 명령만 둔다 (Ctrl+Shift+T 같은 자리는 브라우저가 먼저 가져간다). 키 설정에서 정할 수 있다
  "track.add",
  "score.add",
  // 지금 트랙 이름 바꾸기 (공통 UI 규격 "꼭 지키는 키" F2)
  "track.rename",
  // 지금 트랙 음소거·솔로. 기본 키 없이 명령만 둔다
  "track.mute",
  "track.solo",
  "view.tab",
  "view.orientation",
  "view.keymap",
  "view.settings",
  "view.commandFind",
  // 새 배치의 칸 여닫기. 이전 배치이거나 새 배치가 쓰이지 않는 폭(폰)이면 키를 그대로 넘긴다
  "view.trackPane",
  "view.inspector",
  "view.bottomFold",
  // 곡 전체 미니맵 켜고 끄기 (실험실). 기본 키 없이 명령만 둔다
  "view.minimap",
  // 화음 이름 줄 켜고 끄기 (실험실). 기본 키 없이 명령만 둔다
  "view.chordRow",
  // 박자 두 배·반으로 바꾸기 창 (실험실). 기본 키 없이 명령만 둔다
  "song.timeScale",
  // 악보 인쇄 창 (실험실). 실험실이 꺼져 있으면 키를 브라우저 인쇄로 넘긴다
  "file.print",
  // 기호로 묶어 보기 켜고 끄기 (실험실). 기본 키 없이 명령만 둔다
  "view.noteSymbols",
  // 드럼보로 모아 보기 켜고 끄기 (실험실). 기본 키 없이 명령만 둔다
  "view.drumStaff",
  // 드럼 소리 이름 보기 켜고 끄기 (실험실). 기본 키 없이 명령만 둔다
  "view.drumNames",
  // 조표에 맞는 임시표 켜고 끄기 (실험실). 기본 키 없이 명령만 둔다
  "view.keyNames",
  // 오선보 다듬기 (실험실 staffPolish): 임시표 이름 다음·이전·자동, 구간 8va·8vb. 실험실이 꺼져 있으면 키를 그대로 넘긴다
  "note.nameNext",
  "note.namePrev",
  "note.nameAuto",
  "note.ottavaUp",
  "note.ottavaDown",
  "note.ottavaOff",
  // 레이어 "파트", 파트에서 현악기 모으기와 소리 나는 높이로 적기 (실험실). 기본 키 없이 명령만 둔다
  "view.layerPart",
  "view.oneStaff",
  "view.sounding",
  "help.guide",
  "grid.double",
  "grid.half",
  ...GRID_DIVISIONS.map((d) => `grid.${d}` as const),
  // ── 보기 키 (beta.9 키 층). 전에는 보기 안에 박혀 있던 키를 명령으로 올렸다. 키는 범위를 붙여 적는다("tab:L") ──
  // 고른 음 반음 (피아노롤·오선보의 ↑↓. 조표 맞춤이면 음계 한 칸)
  "note.pitchUp",
  "note.pitchDown",
  // 고른 음을 격자 한 칸 앞·뒤로 (피아노롤의 ←→)
  "note.nudgeLeft",
  "note.nudgeRight",
  // 같은 트랙의 앞·뒤 음 고르기 (오선보의 ←→)
  "note.selectPrev",
  "note.selectNext",
  // 바이노트 단축키 v2의 새 동작 (기존 두 키 설정에서는 키 없이 명령만 있다)
  // 편집 자리를 격자 한 칸 앞·뒤로 (고른 음이 없을 때의 맨 ←→)
  "place.left",
  "place.right",
  // 자리에서부터 고르기 넓히기·좁히기 (Shift+←→, 세 보기)
  "edit.extendLeft",
  "edit.extendRight",
  // Esc 한 겹씩: 입력 방식 끄기 → 재생 멈춤 → 고르기 풀기 → 타브 숫자판 닫기
  "edit.escape",
  // 도구 바꾸기 (피아노롤 범위에서만. 타브와 오선보는 도구 구성이 달라 쓰지 않는다)
  "tool.pen",
  "tool.select",
  "tool.eraser",
  "tool.split",
  // 타브 커서
  "tab.cursorLeft",
  "tab.cursorRight",
  "tab.cursorUp",
  "tab.cursorDown",
  "tab.extendLeft",
  "tab.extendRight",
  "tab.escape",
  // 높이만 다시 넣기 (오선보)
  "staffRe.prev",
  "staffRe.next",
  "staffRe.sharpen",
  "staffRe.flatten",
  "staffRe.exit",
  // 음 넣기 (오선보)
  "staffIn.cursorPrev",
  "staffIn.cursorNext",
  "staffIn.lastUp",
  "staffIn.lastDown",
  "staffIn.lastOctaveUp",
  "staffIn.lastOctaveDown",
  "staffIn.extend",
  "staffIn.undo",
  "staffIn.exit",
  // 스텝 입력 (MIDI 건반을 켰을 때, 오선보 음 넣기): 새 음 길이와 쉼표
  ...STEP_LENGTHS.map((l) => `step.${l}` as const),
  "step.rest",
] as const;
export type CommandId = (typeof COMMANDS)[number];

/**
 * 단축키 창에 보이지 않는 명령. 저장해 둔 단축키 설정이 깨지지 않게 이름은 남긴다.
 * play.fromEditCursor: 자리가 하나라(1.1.0-beta.8) 편집 커서가 곧 재생 자리다. 이 명령은 "재생"과 같은 일을 한다
 */
export const HIDDEN_COMMANDS: ReadonlySet<CommandId> = new Set<CommandId>(["play.fromEditCursor"]);

export type Bindings = Readonly<Partial<Record<CommandId, readonly string[]>>>;

/**
 * 키 층(범위). 키를 받는 차례: 켜진 입력 방식(음 넣기·높이만 다시 넣기·스텝 입력) → 보고 있는 보기 → 공통.
 * 같은 키가 다른 범위에 걸린 것은 겹침이 아니다(타브의 1 = 프렛, 공통의 1 = 격자). 범위 안에서 할 일이 없으면 다음 범위로 넘긴다.
 * 공통이 아닌 키는 "tab:L"처럼 범위를 앞에 붙여 적는다. "tab:"(키 없이 범위만)은 "이 범위의 키를 모두 뺐다"는 표시다 (keysOf에는 안 나온다)
 */
export const KEY_SCOPES = ["common", "roll", "tab", "staff", "staffRe", "staffIn", "step", "tapIn"] as const;
export type KeyScope = (typeof KEY_SCOPES)[number];

/** 범위 키 글 ("tab" + "L" → "tab:L", 공통은 키 그대로) */
export function scopedKey(scope: KeyScope, key: string): string {
  return scope === "common" ? key : `${scope}:${key}`;
}

/** "tab:L" → { scope: "tab", key: "L" }. 범위가 없으면 공통. "tab:" 표시는 key가 "" */
export function splitKey(k: string): { scope: KeyScope; key: string } {
  const m = /^([A-Za-z]+):(.*)$/.exec(k);
  if (m && (KEY_SCOPES as readonly string[]).includes(m[1]!) && m[1] !== "common") return { scope: m[1] as KeyScope, key: m[2]! };
  return { scope: "common", key: k };
}

/** 범위만 적은 표시인지 ("tab:") */
const isMarker = (k: string) => k.endsWith(":") && splitKey(k).key === "";

/**
 * 범위마다 키를 걸 수 있는 명령 (단축키 창의 묶음). 공통은 아래 COMMON_EXCLUDE를 뺀 모든 명령.
 * 공통 명령도 보기 범위에 키를 걸 수 있다: 타브의 + - L Delete는 공통 명령(길이 ×2·½, 잇기, 지우기)에 타브 범위로 건 키다
 */
export const SCOPE_COMMANDS: Readonly<Record<Exclude<KeyScope, "common">, readonly CommandId[]>> = {
  roll: ["note.pitchUp", "note.pitchDown", "note.nudgeLeft", "note.nudgeRight", "tool.pen", "tool.select", "tool.eraser", "tool.split"],
  tab: ["tab.cursorLeft", "tab.cursorRight", "tab.cursorUp", "tab.cursorDown", "tab.extendLeft", "tab.extendRight", "edit.lengthDouble", "edit.lengthHalf", "note.tie", "note.delete", "tab.escape"],
  staff: ["note.selectPrev", "note.selectNext", "note.pitchUp", "note.pitchDown"],
  staffRe: ["staffRe.prev", "staffRe.next", "staffRe.sharpen", "staffRe.flatten", "staffRe.exit"],
  staffIn: ["staffIn.cursorPrev", "staffIn.cursorNext", "staffIn.lastUp", "staffIn.lastDown", "staffIn.lastOctaveUp", "staffIn.lastOctaveDown", "staffIn.extend", "staffIn.undo", "staffIn.exit"],
  step: [...STEP_LENGTHS.map((l) => `step.${l}` as const), "step.rest"],
  // 두드려 넣기 녹음 중: F·J만 고정으로 받는다 (tapEntry.ts TAP_KEYS). 걸 수 있는 명령은 없다
  tapIn: [],
};

/** 공통 범위에 키를 걸 수 없는 명령 (보기 안에서만 뜻이 있는 것) */
const COMMON_EXCLUDE = /^(tab|staffRe|staffIn|step|tool)\.|^note\.(pitchUp|pitchDown)$/;

/** 그 범위에서 키를 걸 수 있는 명령 */
export function scopeCommands(scope: KeyScope): readonly CommandId[] {
  return scope === "common" ? COMMANDS.filter((c) => !COMMON_EXCLUDE.test(c)) : SCOPE_COMMANDS[scope];
}

/** 명령의 키 가운데 그 범위 것만 (범위는 떼고) */
export function keysIn(bindings: Bindings, command: CommandId, scope: KeyScope): string[] {
  return keysOf(bindings, command)
    .map(splitKey)
    .filter((k) => k.scope === scope)
    .map((k) => k.key);
}

/** 범위 안에서 그 키를 받는 명령 */
export function scopedCommand(bindings: Bindings, scope: KeyScope, key: string): CommandId | undefined {
  return commandFor(bindings, scopedKey(scope, key));
}

/** 기본 제공 키 설정. binote2 = "바이노트 단축키 v2" (beta.9, 세 보기 교통정리: 화살표 규칙·둘째 키·Esc 한 겹씩) */
export const PRESETS = ["mmlce", "mabiicco", "binote2"] as const;
export type PresetId = (typeof PRESETS)[number];

function grid(keys: Partial<Record<GridDivision, readonly string[]>>): Bindings {
  return Object.fromEntries(Object.entries(keys).map(([d, k]) => [`grid.${d}`, k]));
}

const COMMON: Bindings = {
  "file.open": ["Ctrl+O"],
  // Ctrl+S는 BiNote 자기 형식(.mme), Ctrl+Shift+S는 다른 이름으로 저장. 3MLE·마비꼬는 내보내기라 Ctrl+Alt에 붙인다.
  // 1.1.5-beta.9까지 Ctrl+Shift+S는 마비꼬 저장이었다 (EarlGreyPie 확정). 그때 만든 내 키 설정은 옛 키로 둔다 (keymapStore.ts)
  "file.save3mle": ["Ctrl+Alt+S"],
  "file.saveMmi": ["Ctrl+Alt+Shift+S"],
  "file.saveProject": ["Ctrl+S"],
  "file.saveProjectAs": ["Ctrl+Shift+S"],
  // MML로 내보내기 창: 마비꼬와 같은 키
  "file.exportMml": ["Ctrl+Shift+C"],
  "file.print": ["Ctrl+P"],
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
  // 셋잇단으로·풀기 (점 키 옆자리) · 길이 맞추기 창 (길이 ½·×2 Ctrl+[ ] 옆자리)
  "edit.tripletToggle": ["/", "Num/"],
  "edit.lengthSet": ["Ctrl+\\"],
  // MML 편집기 찾기·바꾸기 (편집기 밖에서 눌러도 고른 트랙 편집기로 간다)
  "edit.find": ["Ctrl+F"],
  // 맥은 Cmd+H가 앱 숨기기라 Cmd+Option+F로 (맥 표기는 shownKeys가 이것만 보인다)
  "edit.replace": ["Ctrl+H", "Ctrl+Alt+F"],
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
  // 임시표 이름 바꾸기 (실험실). 세 키 설정에서 비어 있던 자리
  "note.nameNext": ["Alt+J"],
  "note.namePrev": ["Alt+Shift+J"],
  // 오선보 탭: 높이만 다시 넣기 켜기·끄기
  "staff.repitch": ["Alt+E"],
  // 오선보 탭: 음 넣기 켜기·끄기 (Alt+N은 작업 메모 넣기가 쓴다)
  "staff.input": ["Alt+W"],
  "event.tempo": ["Alt+B"],
  "event.marker": ["Alt+M"],
  "event.cutMarker": ["Alt+Shift+M"],
  // 작업 메모 넣기: 반복 구간이 있으면 그 범위, 없으면 편집 커서 자리
  "event.memo": ["Alt+N"],
  // 커서 자리(없으면 곡 처음)에 한 마디 넣기·빼기. 좁은 화면에서 도구줄 단추가 숨어도 쓸 수 있게
  "bar.insert": ["Alt+I"],
  "bar.delete": ["Alt+Shift+I"],
  // 탭 템포를 켰을 때만 쓴다 (꺼져 있으면 키를 그대로 넘긴다)
  "tempo.tap": ["T"],
  // MIDI 건반 녹음 줄이 열려 있을 때만 쓴다: 녹음 시작 / 멈추고 넣기
  "record.toggle": ["R"],
  "record.again": ["Shift+R"],
  "record.takePrev": ["["],
  "record.takeNext": ["]"],
  "track.moveUp": ["Alt+Shift+Up"],
  "track.moveDown": ["Alt+Shift+Down"],
  // 이전·다음 악기: Ctrl+↑/↓ (맥은 Cmd+↑/↓. 맥의 Ctrl+↑/↓는 Mission Control이 먼저 가져간다)
  "track.instrumentPrev": ["Ctrl+Up"],
  "track.instrumentNext": ["Ctrl+Down"],
  // 트랙 볼륨: 화살표에 Ctrl+Shift. Ctrl+Alt+↑/↓는 일부 윈도우 PC에서 화면을 돌려 피한다
  "track.volumeUp": ["Ctrl+Shift+Up"],
  "track.volumeDown": ["Ctrl+Shift+Down"],
  // 이름 바꾸기: 공통 UI 규격 "꼭 지키는 키" (모비캣·BiNote·베이직 스크립터)
  "track.rename": ["F2"],
  "play.start": ["F5"],
  "play.stop": ["Escape"],
  "play.loopToggle": ["Alt+R"],
  // 편집 커서를 곡 처음·끝으로 (재생 중이면 거기서 이어 재생)
  "play.toStart": ["Home"],
  "play.toEnd": ["End"],
  // 격자 칸 ×2(성기게)·½(촘촘히). 길이 ×2·½(Ctrl+] / Ctrl+[)과 같은 [ ] 자리에 Shift.
  // 숫자 키(격자·MIDI 건반 스텝)·+/−·점 키와 겹치지 않고, Ctrl+Alt+방향키는 윈도우 화면 회전과 겹칠 수 있어 피한다
  // 공통 UI 규격 "되면 쓰는 키": 설정(Ctrl+쉼표)·도움말(F1). 브라우저가 먼저 잡는 기기에서는 메뉴로 간다
  "view.settings": ["Ctrl+,"],
  "help.guide": ["F1"],
  // 명령 찾기: 공통 UI 규격 "꼭 지키는 키"
  "view.commandFind": ["Ctrl+K"],
  // 마디로 가기: 마디 번호를 물어 그 첫머리로 (브라우저의 다음 찾기 Ctrl+G 자리)
  "play.goToBar": ["Ctrl+G"],
  // 새 배치 칸 여닫기: 왼쪽 칸 [, 오른쪽 칸 ], 아래 칸 \ (Alt+숫자는 v 넣기, F6은 다음 마디가 쓴다)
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
  // 편집 커서를 앞·뒤 마디 첫머리로 (글 칸에서는 낱말 건너뛰기로 둔다)
  "play.prevBar": ["Ctrl+Left"],
  "play.nextBar": ["Ctrl+Right"],
  // 앞·뒤 구조 마커로. 마디 앞·뒤에 Shift
  "play.prevMarker": ["Ctrl+Shift+Left"],
  "play.nextMarker": ["Ctrl+Shift+Right"],
  // 타브 보기의 +/−와 같게: 고른 음 길이, 고른 음이 없으면 새 음 길이를 ×2 / ½ (Shift를 눌러 치는 +도)
  "edit.lengthDouble": ["Ctrl+]", "=", "Shift+=", "Num+"],
  "edit.lengthHalf": ["Ctrl+[", "-", "Num-"],
  // 숫자 키: 앞쪽은 2의 거듭제곱, 뒤쪽은 셋잇단
  ...grid({ 4: ["1"], 8: ["2"], 16: ["3"], 32: ["4"], 64: ["5"], 12: ["6"], 24: ["7"], 48: ["8"] }),
};

/**
 * 마비꼬에서 쓰던 손에 맞춘 키. 마비꼬 키의 뜻은 그대로 두고, 비어 있던 자리만 BiNote 기본 키로 채운다 (beta.9):
 * 재생·멈춤 Space(공통 UI 규격), 이전·다음 트랙, 롤·타브, 가로·세로, 단축키 창, 앞·뒤 마커, F 키 없는 키보드의 Ctrl+←→ 마디
 */
const MABIICCO: Bindings = {
  ...COMMON,
  "note.delete": ["Delete"],
  // 마디 앞·뒤로는 재생(F5) 양옆의 F4·F6 (F3은 마비꼬처럼 곡 처음으로). F 키가 없는 키보드(아이패드·작은 맥)를 위해 Ctrl+←→ 도
  "play.prevBar": ["F4", "Ctrl+Left"],
  "play.nextBar": ["F6", "Ctrl+Right"],
  // 마비꼬의 F3은 곡 처음으로다 (1.1.5, EarlGreyPie 확정). 다음 찾기는 찾기 칸에서 Enter로 하고 기본 키를 비운다. 이전 찾기 Shift+F3은 그대로
  "play.toStart": ["Home", "F3"],
  "edit.findNext": [],
  "play.toggle": ["Space"],
  "track.prev": ["PageUp"],
  "track.next": ["PageDown"],
  "view.tab": ["Alt+T"],
  "view.orientation": ["Alt+O"],
  "view.keymap": ["Ctrl+/"],
  "play.prevMarker": ["Ctrl+Shift+Left"],
  "play.nextMarker": ["Ctrl+Shift+Right"],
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

/**
 * 보기 키: 전에는 보기 안에 박혀 있던 키 (beta.9에 표로 올림). 기본 제공 키 설정 모두 같은 키이고 뜻도 전과 같다
 */
const VIEW_KEYS: Bindings = {
  // 피아노롤: 고른 음 반음·격자 한 칸 (세로 롤은 화면 방향대로 돌려 읽는다)
  "note.pitchUp": ["roll:Up", "staff:Up"],
  "note.pitchDown": ["roll:Down", "staff:Down"],
  "note.nudgeLeft": ["roll:Left"],
  "note.nudgeRight": ["roll:Right"],
  // 피아노롤 도구. 초점이 롤 밖(도구 버튼 등)이어도 앱이 받아 넘긴다 (App.svelte onKeydown)
  "tool.pen": ["roll:P"],
  "tool.select": ["roll:E"],
  "tool.eraser": ["roll:D"],
  "tool.split": ["roll:C"],
  // 오선보: 같은 트랙의 앞·뒤 음 고르기
  "note.selectPrev": ["staff:Left"],
  "note.selectNext": ["staff:Right"],
  // 타브: 커서 한 칸·한 줄 (Shift+↑↓도 줄 이동. 고른 음이 있으면 옥타브 키는 앱으로 넘긴다)
  "tab.cursorLeft": ["tab:Left"],
  "tab.cursorRight": ["tab:Right"],
  "tab.cursorUp": ["tab:Up", "tab:Shift+Up"],
  "tab.cursorDown": ["tab:Down", "tab:Shift+Down"],
  "tab.extendLeft": ["tab:Shift+Left"],
  "tab.extendRight": ["tab:Shift+Right"],
  "tab.escape": ["tab:Escape"],
  // 타브의 길이·잇기·지우기는 공통 명령에 타브 범위로 건 키 (마비꼬 호환도 타브에서는 Backspace를 받는다)
  "edit.lengthDouble": ["tab:=", "tab:Shift+=", "tab:Num+"],
  "edit.lengthHalf": ["tab:-", "tab:Num-"],
  "note.tie": ["tab:L", "tab:Shift+L", "tab:Shift+7"],
  "note.delete": ["tab:Delete", "tab:Backspace"],
  // 높이만 다시 넣기
  "staffRe.prev": ["staffRe:Left"],
  "staffRe.next": ["staffRe:Right"],
  "staffRe.sharpen": ["staffRe:Up"],
  "staffRe.flatten": ["staffRe:Down"],
  "staffRe.exit": ["staffRe:Escape"],
  // 음 넣기
  "staffIn.cursorPrev": ["staffIn:Left"],
  "staffIn.cursorNext": ["staffIn:Right"],
  "staffIn.lastUp": ["staffIn:Up"],
  "staffIn.lastDown": ["staffIn:Down"],
  "staffIn.lastOctaveUp": ["staffIn:Shift+Up"],
  "staffIn.lastOctaveDown": ["staffIn:Shift+Down"],
  "staffIn.extend": ["staffIn:=", "staffIn:Shift+=", "staffIn:Num+"],
  "staffIn.undo": ["staffIn:Backspace"],
  "staffIn.exit": ["staffIn:Escape"],
  // 스텝 입력: 1 온, 2 2분, 3 4분, 4 8분, 5 16분, 6 32분, 7 12분, 8 24분, 0 쉼표 (숫자판도)
  ...Object.fromEntries(STEP_LENGTHS.map((l, i) => [`step.${l}`, [`step:${i + 1}`, `step:Num${i + 1}`]])),
  "step.rest": ["step:0", "step:Num0"],
};

/** 키 설정에 보기 키를 더한다 (같은 명령이면 키를 이어 붙인다) */
function withViewKeys(b: Bindings): Bindings {
  const out: Partial<Record<CommandId, readonly string[]>> = { ...b };
  for (const [c, keys] of Object.entries(VIEW_KEYS) as [CommandId, readonly string[]][]) out[c] = [...(out[c] ?? []), ...keys];
  return out;
}

/**
 * 바이노트 단축키 v2: BiNote 기본에서 시작해 세 보기의 키를 맞춘다 (설계 4.2-4.4).
 * 1. 고른 음이 없으면 맨 화살표는 자리를 옮긴다 (롤은 ←→ 가 편집 자리 한 칸. 롤 범위 키가 할 일이 없으면 공통으로 넘어온다)
 * 2. Shift+←→ 는 자리에서부터 고르기를 넓힌다 (세 보기)
 * 3. 고른 음이 있을 때 맨 ←→ 는 보기마다 그대로 (롤 = 옮기기, 오선보 = 앞·뒤 음, 타브 = 커서),
 *    대신 어느 보기에서나 같은 둘째 키: Alt+Shift+←→ 한 칸 옮기기, Alt+, / Alt+. 앞·뒤 음 고르기
 * 4. Esc는 한 겹씩 (edit.escape). 그래서 Esc = 정지, 타브 Esc 범위 키는 비운다
 * 기본 키를 나중에 바꿀 때는 판 기록에 적고, 크게 바뀌면 v3을 새로 낸다 (쓰던 사람의 키가 말없이 바뀌지 않게)
 */
function binote2(): Bindings {
  const b: Partial<Record<CommandId, readonly string[]>> = { ...withViewKeys(MMLCE) };
  const add = (c: CommandId, keys: readonly string[]) => (b[c] = [...(b[c] ?? []), ...keys]);
  b["place.left"] = ["Left"];
  b["place.right"] = ["Right"];
  b["edit.extendLeft"] = ["Shift+Left"];
  b["edit.extendRight"] = ["Shift+Right"];
  add("note.nudgeLeft", ["Alt+Shift+Left"]);
  add("note.nudgeRight", ["Alt+Shift+Right"]);
  add("note.selectPrev", ["Alt+,"]);
  add("note.selectNext", ["Alt+."]);
  b["edit.escape"] = ["Escape"];
  b["play.stop"] = [];
  b["tab.escape"] = [];
  return b;
}

export const PRESET_BINDINGS: Readonly<Record<PresetId, Bindings>> = { mmlce: withViewKeys(MMLCE), mabiicco: withViewKeys(MABIICCO), binote2: binote2() };

export interface KeymapSettings {
  readonly preset: PresetId;
  /** 사용자가 바꾼 명령만. 빈 배열은 "키 없음" */
  readonly overrides: Bindings;
}

export const DEFAULT_SETTINGS: KeymapSettings = { preset: "mmlce", overrides: {} };

/**
 * 덮어쓰기 한 줄을 키 설정 키에 씌운다. 덮어쓰기는 자기가 적은 범위의 키만 바꾼다:
 * 공통 범위는 늘 적은 것으로 보고, 보기 범위는 그 범위 키(또는 "tab:" 표시)가 있을 때만.
 * 그래서 보기 키가 생기기 전(beta.8까지)에 note.tie 같은 명령을 바꿔 둔 사람도 타브의 L은 그대로 쓴다
 */
function applyOverride(base: readonly string[], override: readonly string[]): string[] {
  const named = new Set<KeyScope>(["common", ...override.map((k) => splitKey(k).scope)]);
  return [...base.filter((k) => !named.has(splitKey(k).scope)), ...override.filter((k) => !isMarker(k))];
}

/**
 * 키 설정 위에 사용자가 바꾼 것을 덧씌운다. 사용자가 다른 명령에 걸어 둔 키는 키 설정 쪽에서 뺀다:
 * 새 판에서 키 설정에 새 명령 키(예: Ctrl+D 복제)가 생겨도, 예전에 그 키를 직접 걸어 둔 명령이 그대로 받게
 */
export function resolve(settings: KeymapSettings): Bindings {
  const base = PRESET_BINDINGS[settings.preset];
  const taken = new Set(Object.values(settings.overrides).flat());
  const out: Partial<Record<CommandId, readonly string[]>> = {};
  for (const c of COMMANDS) {
    const keys = base[c] ?? [];
    const override = settings.overrides[c];
    const mine = override ? applyOverride(keys, override) : [];
    // 내 덮어쓰기에서 온 키는 그대로, 키 설정에서 온 키는 다른 명령이 가져갔으면 뺀다
    // 도구 키(롤 범위의 P·E·D·C)는 그 글자를 공통 키로 직접 걸어 둔 것에도 양보한다: 새로 생긴 키가 사용자가 정한 키를 롤에서 가리지 않게
    const gone = (k: string) => taken.has(k) || (c.startsWith("tool.") && taken.has(splitKey(k).key));
    const next = override ? mine.filter((k) => override.includes(k) || !gone(k)) : keys.filter((k) => !gone(k));
    if (next.length > 0 || override || c in base) out[c] = next;
  }
  return out;
}

export function keysOf(bindings: Bindings, command: CommandId): readonly string[] {
  return bindings[command] ?? [];
}

export function commandFor(bindings: Bindings, key: string): CommandId | undefined {
  return COMMANDS.find((c) => bindings[c]?.includes(key));
}

/**
 * 명령의 지금 키 전체를 덮어쓰기로 적는다. 키 설정에 키가 있던 범위가 비면 "tab:" 표시를 남겨
 * 키 설정의 그 범위 키가 되살아나지 않게 한다
 */
function fullOverride(preset: PresetId, command: CommandId, keys: readonly string[]): string[] {
  const scopes = new Set(keys.map((k) => splitKey(k).scope));
  const markers = [...new Set((PRESET_BINDINGS[preset][command] ?? []).map((k) => splitKey(k).scope))]
    .filter((sc) => sc !== "common" && !scopes.has(sc))
    .map((sc) => `${sc}:`);
  return [...keys, ...markers];
}

/** 키를 명령에 더한다. 그 키를 쓰던 다른 명령(같은 범위)에서는 뺀다. key는 범위를 붙인 글 ("tab:L") */
export function bind(settings: KeymapSettings, command: CommandId, key: string): KeymapSettings {
  const current = resolve(settings);
  const overrides: Partial<Record<CommandId, readonly string[]>> = { ...settings.overrides };
  for (const c of COMMANDS) {
    const keys = keysOf(current, c);
    if (c !== command && keys.includes(key)) overrides[c] = fullOverride(settings.preset, c, keys.filter((k) => k !== key));
  }
  const mine = keysOf(current, command);
  if (!mine.includes(key)) overrides[command] = fullOverride(settings.preset, command, [...mine, key]);
  return { ...settings, overrides: tidy(settings.preset, overrides) };
}

export function unbind(settings: KeymapSettings, command: CommandId, key: string): KeymapSettings {
  const keys = keysOf(resolve(settings), command).filter((k) => k !== key);
  return { ...settings, overrides: tidy(settings.preset, { ...settings.overrides, [command]: fullOverride(settings.preset, command, keys) }) };
}

/** 키 설정과 같아진 덮어쓰기는 지운다 (키 설정을 바꿔도 따라가도록) */
function tidy(preset: PresetId, overrides: Bindings): Bindings {
  const base = PRESET_BINDINGS[preset];
  const out: Partial<Record<CommandId, readonly string[]>> = {};
  for (const c of COMMANDS) {
    const keys = overrides[c];
    if (keys && !sameKeys(applyOverride(base[c] ?? [], keys), base[c] ?? [])) out[c] = keys;
  }
  return out;
}

function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((k) => b.includes(k));
}

/** 같은 키(같은 범위)가 두 명령에 걸려 있으면 [키, 명령들] */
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

/**
 * 단축키 표에 걸 수 없는 고정 키. App.svelte onKeydown이 키 표보다 먼저 받는다:
 * Alt+숫자·Alt+Shift+숫자(숫자판 포함)는 고른 음 v 넣기, Alt+`는 v0 (피아노롤)
 */
export function isFixedKey(key: string): boolean {
  const { scope, key: k } = splitKey(key);
  // 타브의 숫자는 프렛 입력, 오선보 높이만 다시 넣기·음 넣기의 A-G는 음 이름 (묶음으로 받는 키라 낱개로 바꾸지 않는다)
  if (scope === "tab" && /^(Num)?[0-9]$/.test(k)) return true;
  if ((scope === "staffRe" || scope === "staffIn") && /^(Shift\+)?[A-G]$/.test(k)) return true;
  if (scope === "tapIn" && /^[FJ]$/.test(k)) return true;
  return /^Alt\+(Shift\+)?(Num)?[0-9]$/.test(k) || /^Alt\+(Shift\+)?`$/.test(k);
}

/** 단축키 창에 보이기만 하는 고정 줄 (범위, 키 글, 하는 일 문구 키) */
export const FIXED_ROWS: readonly { scope: KeyScope; keys: string; what: string }[] = [
  { scope: "common", keys: "Alt+0-9", what: "ui.keymapFixedVolume" },
  { scope: "common", keys: "Alt+Shift+0-9", what: "ui.keymapFixedVolumeRaw" },
  { scope: "common", keys: "Alt+`", what: "ui.keymapFixedVolumeZero" },
  { scope: "tab", keys: "0-9", what: "ui.keymapFixedFret" },
  { scope: "staffRe", keys: "A-G", what: "ui.keymapFixedRepitch" },
  { scope: "staffRe", keys: "0-9", what: "ui.keymapFixedRepitchFret" },
  { scope: "staffIn", keys: "A-G", what: "ui.keymapFixedInput" },
  { scope: "staffIn", keys: "Shift+A-G", what: "ui.keymapFixedStack" },
  { scope: "tapIn", keys: "F, J", what: "ui.keymapFixedTap" },
];

/**
 * 공통 키가 어느 보기 범위에서 가려지는지: 그 범위에 같은 키가 걸려 있거나 고정 키(타브 숫자 = 프렛 등)일 때.
 * 단축키 창이 "타브에서는 프렛 입력이 먼저 받습니다" 같은 알림을 붙인다
 */
export function shadowedIn(bindings: Bindings, key: string): KeyScope[] {
  if (splitKey(key).scope !== "common") return [];
  return KEY_SCOPES.filter((sc) => sc !== "common" && (isFixedKey(scopedKey(sc, key)) || !!scopedCommand(bindings, sc, key)));
}

/**
 * 브라우저·운영체제가 먼저 가져갈 수 있는 키 (걸 수는 있되 안내한다). 설치한 앱에서는 될 수도 있다.
 * mac: 맥·아이패드면 Cmd(키 글로는 Ctrl) 조합의 운영체제 키(Cmd+H·M·Q·Space·Tab)를, 아니면 윈도우 브라우저의 Alt+←→·Home(뒤로·앞으로·홈)을 더 본다
 */
export function isBrowserKey(key: string, mac = false): boolean {
  if (/^Ctrl\+(Shift\+)?(T|W|N|Tab|[1-9])$/.test(key) || /^Ctrl\+(Shift\+)?(PageUp|PageDown)$/.test(key) || key === "F11" || key === "Ctrl+L") return true;
  if (mac) return /^Ctrl\+(H|M|Q|Space|Tab)$/.test(key);
  return /^Alt\+(Left|Right|Home)$/.test(key);
}

/**
 * 표에 묶인 키인데 명령이 할 일이 없을 때도 브라우저로 넘기지 않을 키 (설계 P3). 넘기면 맥·아이패드의 Cmd+[ ] ←→ 는 뒤로·앞으로 가기,
 * 윈도우의 Alt+←→·Home은 뒤로·앞으로·홈, Alt+글자는 크롬 메뉴가 되어 앱을 떠나거나 메뉴가 열린다.
 * inText(글 칸): 글 칸 안에서도 이동하는 키만 (Cmd+[ ], 윈도우 Alt+←→). 맥의 Option+←→ 는 글 칸의 낱말 건너뛰기라 둔다
 */
export function isLeakKey(key: string, inText: boolean, mac = false): boolean {
  if (/^Ctrl\+[[\]]$/.test(key) || (!mac && /^Alt\+(Left|Right)$/.test(key))) return true;
  if (inText) return false;
  return /^Ctrl\+(Shift\+)?(Left|Right|[[\]])$/.test(key) || /^Alt\+(Shift\+)?(Home|[A-Z])$/.test(key);
}

/**
 * 화면에 보일 키: 맥에서는 앱에 오지 않는 Cmd+H(앱 숨기기)를 다른 키가 있을 때 빼고 보인다.
 * 그래서 찾아 바꾸기가 맥에서는 ⌘⌥F로, 그 밖에서는 Ctrl+H로 먼저 보인다
 */
export function shownKeys(keys: readonly string[], mac: boolean): readonly string[] {
  if (!mac) return keys;
  const rest = keys.filter((k) => k !== "Ctrl+H");
  return rest.length > 0 ? rest : keys;
}

/** 맥·아이패드 표기: Ctrl → ⌘, Alt → ⌥ (키 글은 그대로 "Ctrl+"로 저장한다). 범위 키 글은 범위를 뗀 키만 */
export function keyLabel(key: string, mac: boolean): string {
  const k = splitKey(key).key;
  return mac ? k.replace(/^Ctrl\+/, "⌘").replace(/(^|\+|⌘)Alt\+/, "$1⌥") : k;
}

/** 공통 UI 규격 2판 "꼭 지키는 키": 모비캣·BiNote·베이직 스크립터가 같이 쓴다 (바꿀 수는 있되 안내한다) */
export const STANDARD_KEYS: readonly string[] = ["Enter", "Escape", "Ctrl+S", "Ctrl+Z", "Ctrl+Y", "Ctrl+F", "F2", "Delete", "Space", "Ctrl+K"];

/** 가운데 키로 받는 이름: keyName이 만드는 글자(NAMED 값, 글자·숫자 하나, Num 키) 또는 물리 키 이름(F5, PageUp, IntlBackslash 등) */
const MAIN_KEY = /^(?:[A-Z0-9]|Num[0-9+\-*/.]|[/\\\-=,.;'[\]`]|[A-Z][A-Za-z0-9]{1,24})$/;

/** keyName()이 만드는 꼴의 키 글인지 ("Ctrl+Alt+Shift+키" 차례). 파일에서 가져올 때 거른다 */
export function isKeyName(s: unknown): s is string {
  if (typeof s !== "string" || s.length > 40) return false;
  const scoped = splitKey(s);
  if (scoped.scope !== "common") {
    if (/^common:/.test(s)) return false;
    // "tab:" = 그 범위 키를 모두 뺀 표시
    return scoped.key === "" || isKeyName(scoped.key);
  }
  const m = /^(Ctrl\+)?(Alt\+)?(Shift\+)?(.+)$/.exec(s);
  if (!m) return false;
  const main = m[4]!;
  return MAIN_KEY.test(main) && !/^(Ctrl|Alt|Shift|Meta|Control)$/.test(main);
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
