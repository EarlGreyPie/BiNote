import type { CommandId } from "./keymap";

/**
 * 편집 칸 보기: 피아노롤 · 타브 · 오선보.
 * 오선보 탭도 고르기·편집·주법·꾸밈을 피아노 롤과 똑같이 받고(1.1.0-beta.13), 녹음은 실험실을 켰을 때만 받는다. 그 규칙을 이 파일 한 곳에 둔다
 * (App의 run 입구와 메뉴 회색 처리, MIDI 건반 입력이 모두 여기를 묻는다).
 */
export type ViewMode = "roll" | "tab" | "staff";

export const VIEW_MODES: readonly ViewMode[] = ["roll", "tab", "staff"];

export function isViewMode(v: unknown): v is ViewMode {
  return (VIEW_MODES as readonly unknown[]).includes(v);
}

/**
 * 오선보에서도 되는 명령. 곡 단위(실행 취소·템포·이조·트랙 순서 등)와 재생·이동·저장·보기는 오선보와 상관없이 된다.
 * 이조·볼륨 창은 고른 음이 없으니 트랙 전체에 쓰인다
 */
const STAFF_ALLOWED: ReadonlySet<string> = new Set([
  "file.open",
  "file.save3mle",
  "file.saveMmi",
  "file.saveProject",
  "file.saveProjectAs",
  // 내보내기 창은 보기와 상관없이 같은 창이다
  "file.exportMml",
  "file.saveStems",
  // 인쇄는 곡을 바꾸지 않고, 세 보기에서 같은 창이다
  "file.print",
  "edit.undo",
  "edit.redo",
  "edit.find",
  "edit.replace",
  "edit.findNext",
  "edit.findPrev",
  "edit.transpose",
  "edit.volume",
  // 조표에 맞추기는 이조처럼 마디 범위 창으로 곡 단위. 조표 맞춤 입력 켜기·끄기는 입력 방식 설정일 뿐 곡을 바꾸지 않는다
  "edit.keyFit",
  "edit.keyLock",
  "event.tempo",
  "event.marker",
  // 나눌 자리 마커도 마커처럼 곡 위치에 붙는다
  "event.cutMarker",
  // 작업 메모 넣기는 마커처럼 곡 위치에 쪽지를 붙일 뿐 고른 음을 바꾸지 않는다
  "event.memo",
  // 인쇄 줄바꿈도 메모처럼 곡 위치에 붙는다
  "event.printLine",
  "event.printPage",
  "event.printClear",
  // 마디 넣기·빼기는 템포처럼 곡 단위(모든 트랙을 밀고 당김). 오선보에서는 편집 커서, 없으면 곡 처음
  "bar.insert",
  "bar.delete",
  "tempo.tap",
  "play.toggle",
  "play.start",
  "play.stop",
  "play.fromEditCursor",
  "play.toStart",
  "play.toEnd",
  "play.prevBar",
  "play.nextBar",
  "play.prevMarker",
  "play.nextMarker",
  "play.goToBar",
  "play.picked",
  "track.prev",
  "track.next",
  "track.moveUp",
  "track.moveDown",
  // 악기 바꾸기는 트랙 단위 (음의 자리·길이와 상관없음)
  "track.instrumentPrev",
  "track.instrumentNext",
  "track.volumeUp",
  "track.volumeDown",
  "score.volumeUp",
  "score.volumeDown",
  "song.volumeUp",
  "song.volumeDown",
  "bars.volumeUp",
  "bars.volumeDown",
  "song.volumeSheet",
  // 트랙·악보 더하기는 곡 구성만 바꾼다 (음의 자리·길이와 상관없음)
  "track.add",
  "score.add",
  // 이름 바꾸기(F2)는 트랙 이름만
  "track.rename",
  // 음소거·솔로는 듣는 방법, 메트로놈·반복 구간은 재생 방법
  "track.mute",
  "track.solo",
  "play.loopToggle",
  "play.metronome",
  "view.tab",
  "view.orientation",
  "view.keymap",
  "view.settings",
  "view.commandFind",
  "view.trackPane",
  "view.inspector",
  "view.bottomFold",
  "view.minimap",
  "view.chordRow",
  // 곡 단위 도구라 세 보기에서 같다
  "song.timeScale",
  "view.noteSymbols",
  // 오선보에만 보이지만 어느 보기에서나 켜 두면 다음에 오선보를 열 때 적용된다
  "view.drumStaff",
  // 피아노롤에만 보이지만 어느 보기에서나 켜 두면 다음에 피아노롤을 열 때 적용된다
  "view.drumNames",
  "view.keyNames",
  // 임시표 이름과 옥타브 표시는 오선보에 그려지지만 세 보기에서 같은 명령으로 붙인다
  "note.nameNext",
  "note.namePrev",
  "note.nameAuto",
  "note.ottavaUp",
  "note.ottavaDown",
  "note.ottavaOff",
  "view.layerPart",
  "view.oneStaff",
  "view.sounding",
  "help.guide",
  // 오선보 고르기(1단계)
  "edit.selectAll",
  "edit.copy",
  "edit.cut",
  "note.delete",
  "note.octaveUp",
  "note.octaveDown",
  "note.volumeUp",
  "note.volumeDown",
  "note.tie",
  // 높이만 다시 넣기(2단계): 리듬은 둔 채 높이만 차례로 바꾼다. 피아노롤·타브에서는 실험실(두드려 넣기)을 켰을 때만
  "staff.repitch",
  // 음 넣기(3-나): 편집 커서 자리에 음 이름·건반으로 한 음씩 넣는다. 피아노롤·타브에서는 할 일이 없다
  "staff.input",
  // 건반 녹음 여러 번 해서 선택하기 (1.1.5): 녹음 시작은 viewTakesRecording이 다시 본다
  "record.toggle",
  "record.again",
  "record.takePrev",
  "record.takeNext",
  "record.takeBase",
  "record.takesDone",
  "play.loopBars",
  // 길이·자리 편집(3-가): 고른 트랙 안에서 피아노 롤과 같은 셈으로 (selectionEdit.ts). 붙여넣기·복제는 한 트랙 묶음만
  "edit.lengthDouble",
  "edit.lengthHalf",
  "edit.dotToggle",
  "note.split",
  "note.glue",
  "edit.paste",
  "edit.pasteInPlace",
  "edit.duplicate",
  "edit.selectBefore",
  "edit.selectAfter",
  // 5단계: 여러 트랙 고르기 (오선보에 그린 트랙만). Ctrl+A를 거듭 누르거나 메뉴로 이 악보·그린 트랙 모두까지 넓힌다
  "edit.selectTracks",
  "edit.selectScore",
  "edit.selectShown",
  // 길이 도구: 피아노 롤과 같은 셈 (1.1.0-beta.13)
  "edit.legato",
  "edit.lengthSet",
  "edit.tripletToggle",
  // 바이노트 단축키 v2: 자리 한 칸, 고르기 넓히기(오선보는 앞·뒤 음 더하기), Esc 한 겹씩
  "place.left",
  "place.right",
  "edit.extendLeft",
  "edit.extendRight",
  "edit.escape",
]);

/**
 * 오선보에서 막는 명령. 지금은 없다: 녹음은 실험실을 켰을 때만 받으므로 viewTakesRecording이 정한다.
 * 새 명령을 더하면 위나 여기 둘 중 한 곳에 넣어야 테스트(viewRules.test.ts)를 지난다
 */
export const STAFF_BLOCKED: ReadonlySet<string> = new Set();

/**
 * 보기 키 명령 (beta.9 키 층): 그 보기·입력 방식이 스스로 받는 키라, 받는 보기가 할 일을 정한다
 * (오선보 범위 키는 오선보 것이고, 타브·높이만 다시 넣기·음 넣기·스텝 입력 범위 키는 그 자리에서만 쓰인다. 도구 키는 피아노롤에서만)
 */
const VIEW_KEY_COMMAND = /^(tab|staffRe|staffIn|step|tool)\.|^note\.(pitchUp|pitchDown|nudgeLeft|nudgeRight|selectPrev|selectNext)$/;

/** 이 보기에서 명령을 받는지. 피아노롤·타브는 지금까지처럼 모두 받는다 (각 명령이 알아서 할 일을 정한다) */
export function viewAllows(view: ViewMode, command: CommandId): boolean {
  if (view !== "staff") return true;
  // 격자는 화면 설정일 뿐 곡을 바꾸지 않는다
  if (command.startsWith("grid.") || VIEW_KEY_COMMAND.test(command)) return true;
  return STAFF_ALLOWED.has(command);
}

/** 명령이 오선보 규칙 표에 있는지 (테스트용: 새 명령을 표에 넣지 않으면 실패하게) */
export function staffRuleKnown(command: CommandId): boolean {
  return command.startsWith("grid.") || VIEW_KEY_COMMAND.test(command) || STAFF_ALLOWED.has(command) || STAFF_BLOCKED.has(command);
}

/**
 * MIDI 건반 스텝 입력을 받는 보기인지. 오선보는 "음 넣기"가 켜져 있을 때만(entering) 받는다 (녹음은 viewTakesRecording).
 * 오선보에서 높이만 다시 넣기가 켜져 있으면(repitching) 건반은 새 음이 아니라 높이 바꾸기로만 간다 (그 길은 repitchTakesMidi)
 */
export function viewTakesNoteInput(view: ViewMode, entering: boolean): boolean {
  return view !== "staff" || entering;
}

/** MIDI 건반 녹음을 받는 보기인지. 오선보는 실험실을 켰을 때만 (치는 동안 음을 그리지 않고 재생선과 음 수만 보인다) */
export function viewTakesRecording(view: ViewMode, lab: boolean): boolean {
  return view !== "staff" || lab;
}

/** MIDI 건반을 높이만 다시 넣기로 보내는지: 오선보 탭에서 그 방식이 켜져 있을 때만. 녹음은 계속 막는다 */
export function repitchTakesMidi(view: ViewMode, repitching: boolean): boolean {
  return view === "staff" && repitching;
}

/** Alt+T(타브 보기): 타브면 피아노롤로, 피아노롤·오선보면 타브로 */
export function toggledTabView(view: ViewMode): ViewMode {
  return view === "tab" ? "roll" : "tab";
}
