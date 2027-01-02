/**
 * 위 띠 메뉴(파일·편집·곡·보기·도구·실험실)의 자리표.
 *
 * 메뉴에 무엇이 어느 자리(맨 위 줄, 어느 하위 메뉴 ▸)에 있는지는 여기 한 곳에서만 정한다. App.svelte는 자리 이름마다
 * 항목(이름·단축키·막힘·하는 일)만 채우고, 자리표대로 짜는 일은 buildMenu가 한다. 시험(menuLayout.test.ts)이
 * 항목이 빠지거나 두 군데 있지 않은지, 맨 위가 12줄 이하인지, 하위 메뉴가 한 단계인지를 지킨다.
 *
 * 규칙 (1.1.0-beta.4, EarlGreyPie 확정):
 * - 정식 기능은 종류별 하위 메뉴에 둔다. 실험 기능은 실험실 메뉴에만 두고, 실험실 안도 같은 종류 이름으로 묶는다.
 * - 실험 기능을 정식으로 올릴 때 그 종류의 정식 메뉴 묶음으로 옮긴다 (설계 문서 "새 메뉴 구조 제안"이 옮길 자리).
 * - 하위 메뉴는 한 단계만 (하위 안에 하위 없음). 맨 위 줄은 12줄 이하.
 */

import type { MessageKey } from "@mmlce/i18n";

/** 눌러서 고르는 항목 */
export interface MenuAction {
  readonly label: string;
  /** 오른쪽에 흐리게 보이는 단축키 */
  readonly hint?: string | undefined;
  readonly title?: string;
  readonly disabled?: boolean;
  /** 이름 아래 작은 설명 한 줄 */
  readonly note?: string;
  /** 켜고 끄는 항목이면 지금 상태 (✓ 표시) */
  readonly checked?: boolean;
  readonly run: () => void;
  /** 짚어 주기 이름표 (기능 따라 하기). 자리표에서 채운 항목은 "cmd:자리 이름"이 저절로 붙는다 */
  readonly guide?: string;
}

/** 줄만 긋는 칸 */
export interface MenuSeparator {
  readonly separator: true;
}

/** 하위 메뉴(▸). 눌러야 열린다. 한 단계만 둔다(하위 안에 하위 없음) */
export interface MenuSub {
  readonly label: string;
  readonly title?: string;
  readonly disabled?: boolean;
  /** 짚어 주기 이름표. 자리표의 묶음은 "group:묶음 이름" */
  readonly guide?: string;
  readonly items: readonly (MenuAction | MenuSeparator)[];
}

/** 메뉴 항목. separator면 줄만 긋는다 */
export type MenuItem = MenuSeparator | MenuAction | MenuSub;

/** 하위 메뉴 줄이 꺼졌는지: 직접 껐거나, 고를 수 있는 항목이 하나도 없으면 */
export function subDisabled(sub: MenuSub): boolean {
  return !!sub.disabled || !sub.items.some((it) => !("separator" in it) && !it.disabled);
}

/** 맨 위 메뉴 */
export const TOP_MENUS = ["file", "edit", "song", "view", "tools", "labs"] as const;
export type TopMenuId = (typeof TOP_MENUS)[number];

/**
 * 메뉴 자리 이름. 자리 하나에 항목 하나(언어·편집기 수·게임처럼 고르는 목록은 여러 줄)가 들어간다.
 * lab.* 은 실험 기능이라 실험실 메뉴에만 둔다
 */
export const MENU_SLOTS = [
  // 파일
  "file.new",
  "file.open",
  "file.paste",
  "file.recover",
  "file.reference",
  "file.video",
  "file.musicXmlImport",
  "file.saveProject",
  "file.saveAs",
  "file.save3mle",
  "file.saveMmi",
  "file.saveMidi",
  "file.saveWav",
  "file.saveStems",
  "file.musicXmlExport",
  "file.driveSave",
  "file.driveOpen",
  "file.driveAuto",
  "file.driveSync",
  "file.versionSave",
  "file.versionList",
  "file.versionOverlayOff",
  "file.templateNew",
  "file.templateTrack",
  "file.output",
  // 편집
  "edit.undo",
  "edit.redo",
  "edit.delete",
  "edit.cut",
  "edit.copy",
  "edit.paste",
  "edit.pasteInPlace",
  "edit.duplicate",
  "edit.deleteTrack",
  "edit.selectAll",
  "edit.selectScore",
  "edit.selectShown",
  "edit.selectTracks",
  "edit.selectBefore",
  "edit.selectAfter",
  "edit.pickBackground",
  "edit.pickNotes",
  "edit.snapNotes",
  "edit.playPicked",
  "edit.lengthDouble",
  "edit.lengthHalf",
  "edit.dotToggle",
  "edit.lengthSet",
  "edit.tripletToggle",
  "edit.volumeUp",
  "edit.volumeDown",
  "edit.octaveUp",
  "edit.octaveDown",
  "edit.tie",
  "edit.split",
  "edit.glue",
  "edit.arpeggio",
  "edit.slide",
  "edit.grace",
  "edit.trill",
  "edit.ghost",
  "edit.harmonic",
  "edit.gate",
  "edit.legato",
  "edit.bend",
  "edit.madeRestore",
  "edit.madeReedit",
  "edit.arpAdopt",
  // 곡
  "song.info",
  "song.transpose",
  "song.keyFit",
  "song.keyMode",
  "song.volumeSheet",
  "song.volume",
  "song.trackVolumeUp",
  "song.trackVolumeDown",
  "song.scoreVolumeUp",
  "song.scoreVolumeDown",
  "song.songVolumeUp",
  "song.songVolumeDown",
  "song.barsVolumeUp",
  "song.barsVolumeDown",
  "song.chordAtt",
  "song.meter",
  "song.insertBar",
  "song.deleteBar",
  "song.deleteBars",
  "song.sectionCopy",
  "song.goToBar",
  "song.memoAdd",
  "song.tapTempo",
  "song.tempoClear",
  "song.tempoChange",
  "song.tempoRamp",
  "song.fermata",
  "song.tempoSnap",
  "song.tempoTidy",
  "song.tempoFillScores",
  "song.addTrack",
  "song.addScore",
  "song.voice",
  "song.paintScoreColors",
  "song.paintSixColors",
  "song.checks",
  "song.fastRun",
  "song.offgrid",
  "song.foldReview",
  "song.restoreTuplets",
  "song.distribute",
  "song.merge",
  "song.split",
  "song.cutHere",
  "song.bookTurnHere",
  "song.compact",
  // 보기
  "view.roll",
  "view.tab",
  "view.staff",
  "view.layoutNew",
  "view.layoutClassic",
  "view.trackPane",
  "view.inspector",
  "view.bottomFold",
  "view.mixerTab",
  "view.dockBottom",
  "view.dockRight",
  "view.sideBySide",
  "view.vertical",
  "view.editorCount",
  "view.minimap",
  "view.staffPane",
  "view.events",
  "view.memoRow",
  "view.splitPreview",
  "view.pauseMark",
  "view.followCursor",
  "view.modelBand",
  "view.noteList",
  "view.tempoList",
  "view.markerList",
  "view.memoPanel",
  "view.listenMix",
  "view.mmlPad",
  "view.tabPad",
  "view.language",
  // 도구
  "tools.midiKeys",
  "tools.midiRecord",
  "tools.rollRecord",
  "tools.loudness",
  "tools.addPack",
  // 실험실
  "lab.pedal",
  "lab.lengthFit",
  "lab.chordStart",
  "lab.accomp",
  "lab.drumPattern",
  "lab.reharm",
  "lab.reverb",
  "lab.reverbStamp",
  "lab.videoBars",
  "lab.tempoLength",
  "lab.timeScale",
  "lab.tempoFit",
  "lab.fitPlan",
  "lab.fitTrim",
  "lab.instrumentKey",
  "lab.print",
  "lab.clearPlayed",
  "lab.clearPlayedAll",
  "lab.playedTicks",
  "lab.barLines",
  "lab.looseLength",
  "lab.songFix",
  "lab.keySuggest",
  "lab.pasteAt",
  "lab.referenceCut",
  "lab.share",
  "lab.midiOut",
  "lab.tapEntry",
  "lab.recordAgain",
  "lab.recordPrev",
  "lab.recordNext",
  "lab.recordBase",
  "lab.recordBars",
  "lab.recordDone",
  "lab.loopBars",
  "lab.transcribe",
  "lab.ensemble",
  "lab.sectionOrder",
  "lab.similarSpans",
  "lab.phraseSave",
  "lab.phraseBank",
  "lab.duoPlay",
  "lab.transcribeLoop",
  "lab.chordRow",
  "lab.noteSymbols",
  "lab.drumStaff",
  "lab.drumNames",
  "lab.drumNamesShort",
  "lab.keyNames",
  "lab.printLine",
  "lab.printPage",
  "lab.printClear",
  "lab.nameNext",
  "lab.namePrev",
  "lab.nameAuto",
  "lab.ottavaUp",
  "lab.ottavaDown",
  "lab.ottavaOff",
  "lab.oneStaff",
  "lab.sounding",
  "lab.musicXmlSymbols",
  "lab.game",
  "lab.gameMove",
  "lab.importGame",
] as const;
export type MenuSlot = (typeof MENU_SLOTS)[number];

/** 하위 메뉴(묶음) 이름. 이름 문구 키는 GROUP_LABELS */
export type MenuGroupId =
  | "file.import"
  | "file.saveOther"
  | "file.drive"
  | "file.versions"
  | "edit.select"
  | "edit.noteEdit"
  | "edit.technique"
  | "song.bulk"
  | "song.bars"
  | "song.tempo"
  | "song.tracks"
  | "song.checks"
  | "song.fitChars"
  | "view.layout"
  | "view.show"
  | "view.windows"
  | "view.inputs"
  | "view.language"
  | "lab.technique"
  | "lab.tempo"
  | "lab.pickFix"
  | "lab.wholeSong"
  | "lab.recordTakes"
  | "lab.show"
  | "lab.notation"
  | "lab.importExport"
  | "lab.game"
  | "lab.importGame";

/** 묶음 이름 문구 키. 실험실 안 묶음은 그 기능이 정식으로 올라갈 정식 메뉴 묶음과 같은 이름을 쓴다 */
export const GROUP_LABELS = {
  "file.import": "ui.menuImport",
  "file.saveOther": "ui.menuSaveOther",
  "file.drive": "ui.driveAutoGroup",
  "file.versions": "ui.menuVersions",
  "edit.select": "ui.menuSelect",
  "edit.noteEdit": "ui.menuNoteEdit",
  "edit.technique": "ui.menuTechnique",
  "song.bulk": "ui.menuBulk",
  "song.bars": "ui.menuBars",
  "song.tempo": "ui.menuTempo",
  "song.tracks": "ui.menuTracks",
  "song.checks": "ui.menuChecks",
  "song.fitChars": "ui.menuFitChars",
  "view.layout": "ui.menuLayout",
  "view.show": "ui.menuShow",
  "view.windows": "ui.menuWindows",
  "view.inputs": "ui.menuInputs",
  "view.language": "ui.menuLanguage",
  "lab.technique": "ui.menuTechnique",
  "lab.tempo": "ui.menuTempo",
  "lab.pickFix": "ui.menuPickFix",
  "lab.wholeSong": "ui.menuWholeSong",
  "lab.recordTakes": "ui.menuRecordTakes",
  "lab.show": "ui.menuShow",
  "lab.notation": "ui.menuNotation",
  "lab.importExport": "ui.menuImportExport",
  "lab.game": "ui.menuGame",
  "lab.importGame": "ui.menuImportGame",
} as const satisfies Record<MenuGroupId, MessageKey>;

/** 하위 메뉴 안 한 칸: 자리 이름 또는 줄 긋기("-") */
export type GroupRow = MenuSlot | "-";
/** 맨 위 한 줄: 자리 이름, 줄 긋기, 또는 하위 메뉴 */
export type TopRow = GroupRow | { readonly group: MenuGroupId; readonly items: readonly GroupRow[] };

/**
 * 메뉴 자리표. 1.1.0에 실험실에서 정식으로 올린 기능(설계 "1.1.0 실험실 정식 승급 목록")은 메뉴 재정리 설계가 정해 둔 제자리로 옮겼다:
 * 주법·꾸밈은 편집 → 주법·꾸밈 ▸, 템포 도구는 곡 → 템포 ▸, 목록 창은 보기 → 창 ▸, 버전·템플릿은 파일 → 버전·템플릿 ▸,
 * 녹음·녹화와 기기·소리는 새 도구 메뉴 (녹음·녹화가 정식이 되면 만들기로 한 메뉴)
 */
export const MENU_LAYOUT: Readonly<Record<TopMenuId, readonly TopRow[]>> = {
  file: [
    "file.new",
    "file.open",
    "file.paste",
    "file.recover",
    // 원곡·배경 영상은 도구 막대 더 보기(⋯)에도 있다. 메뉴에서 찾을 수 있게 가져오기에 둔다 (배경 영상은 피아노롤에서만)
    { group: "file.import", items: ["file.reference", "file.video", "-", "file.musicXmlImport"] },
    "-",
    "file.saveProject",
    "file.saveAs",
    // 프로젝트(.mme) 말고는 하위 메뉴로 (단축키는 그대로 쓴다)
    { group: "file.saveOther", items: ["file.save3mle", "file.saveMmi", "file.saveMidi", "file.saveWav", "file.saveStems", "-", "file.musicXmlExport"] },
    // 구글 드라이브 (1.1.5에 실험실에서 정식으로). 저장·열기와 자동 이어 쓰기를 한곳에 둔다
    { group: "file.drive", items: ["file.driveSave", "file.driveOpen", "-", "file.driveAuto", "file.driveSync"] },
    // 곡 버전(스냅샷)과 템플릿 (1.1.0에 실험실에서 정식으로)
    { group: "file.versions", items: ["file.versionSave", "file.versionList", "file.versionOverlayOff", "-", "file.templateNew", "file.templateTrack"] },
    "-",
    "file.output",
  ],
  edit: [
    "edit.undo",
    "edit.redo",
    "-",
    "edit.delete",
    "edit.cut",
    "edit.copy",
    "edit.paste",
    "edit.pasteInPlace",
    "edit.duplicate",
    "-",
    // 새 배치의 트랙 줄에는 ⋯ 단추가 없다 (오른쪽 클릭·길게 누르기). 메뉴에서 찾을 수 있게 둔다
    "edit.deleteTrack",
    "-",
    {
      group: "edit.select",
      items: ["edit.selectAll", "edit.selectScore", "edit.selectShown", "edit.selectTracks", "edit.selectBefore", "edit.selectAfter", "-", "edit.pickBackground", "-", "edit.pickNotes", "edit.snapNotes", "edit.playPicked"],
    },
    // 한 음 고치기는 모두 단축키가 있어 하위 메뉴로 묶는다
    {
      group: "edit.noteEdit",
      items: [
        "edit.lengthDouble",
        "edit.lengthHalf",
        "edit.dotToggle",
        "edit.lengthSet",
        "edit.tripletToggle",
        "-",
        "edit.volumeUp",
        "edit.volumeDown",
        "edit.octaveUp",
        "edit.octaveDown",
        "-",
        "edit.tie",
        "edit.split",
        "edit.glue",
      ],
    },
    {
      group: "edit.technique",
      items: ["edit.arpeggio", "edit.slide", "edit.grace", "edit.trill", "-", "edit.ghost", "edit.harmonic", "edit.gate", "edit.legato", "edit.bend", "-", "edit.madeRestore", "edit.madeReedit", "edit.arpAdopt"],
    },
  ],
  song: [
    "song.info",
    // 트랙·악보 더하기는 자주 쓰므로 하위 메뉴 밖 맨 위 단계에 둔다 (1.1.0-beta.5, 쓰기 쉬움 재검토 4-A)
    "song.addTrack",
    "song.addScore",
    // 폰에는 살펴보기 칸이 없어 두 번 눌러 닿는 맨 위 단계에 둔다 (1.1.5)
    "song.volumeSheet",
    "-",
    { group: "song.bulk", items: ["song.transpose", "song.keyFit", "song.keyMode", "song.volume", "song.chordAtt", "-", "song.trackVolumeUp", "song.trackVolumeDown", "song.scoreVolumeUp", "song.scoreVolumeDown", "song.songVolumeUp", "song.songVolumeDown", "song.barsVolumeUp", "song.barsVolumeDown"] },
    { group: "song.bars", items: ["song.meter", "-", "song.insertBar", "song.deleteBar", "song.deleteBars", "-", "song.sectionCopy", "song.goToBar", "-", "song.memoAdd"] },
    { group: "song.tempo", items: ["song.tapTempo", "song.tempoClear", "song.tempoChange", "song.tempoRamp", "song.tempoFillScores", "-", "song.fermata", "song.tempoSnap", "song.tempoTidy"] },
    { group: "song.tracks", items: ["song.voice", "-", "song.paintScoreColors", "song.paintSixColors"] },
    { group: "song.checks", items: ["song.checks", "song.fastRun", "song.offgrid", "song.foldReview", "song.restoreTuplets"] },
    // MML로 내보내기는 파일 메뉴와 패널 ⋯ 메뉴에 있다
    { group: "song.fitChars", items: ["song.distribute", "song.merge", "song.split", "song.cutHere", "song.bookTurnHere", "-", "song.compact"] },
  ],
  view: [
    "view.roll",
    "view.tab",
    "view.staff",
    "-",
    // 편집기 수는 하위 메뉴가 한 단계뿐이라 화면 배치 안에 줄로 펼친다
    // 새 배치 · 이전 배치(1.1.0-beta.12에 실험실에서 정식으로, 새 배치가 처음 값)와 새 배치의 칸 여닫기. 붙이는 자리·가로 나눔은 이전 배치에서만
    {
      group: "view.layout",
      items: ["view.layoutNew", "view.layoutClassic", "-", "view.trackPane", "view.inspector", "view.bottomFold", "view.mixerTab", "-", "view.dockBottom", "view.dockRight", "view.sideBySide", "view.vertical", "-", "view.editorCount"],
    },
    { group: "view.show", items: ["view.minimap", "view.staffPane", "view.events", "view.memoRow", "view.splitPreview", "view.pauseMark", "view.followCursor", "-", "view.modelBand"] },
    // 창 ▸ 은 띄운 채로 쓰는 목록 창, 입력기 ▸ 는 눌러서 글자·숫자를 넣는 도구 (1.1.0-beta.5)
    { group: "view.windows", items: ["view.noteList", "view.tempoList", "view.markerList", "view.memoPanel", "-", "view.listenMix"] },
    { group: "view.inputs", items: ["view.mmlPad", "view.tabPad"] },
    "-",
    { group: "view.language", items: ["view.language"] },
  ],
  // 도구 (1.1.0): 기기·녹음·녹화·원곡 대조. 녹음·녹화가 정식이 되어 메뉴 재정리 설계대로 만들었다
  tools: ["tools.midiKeys", "tools.midiRecord", "-", "tools.rollRecord", "-", "tools.loudness", "-", "tools.addPack"],
  // 1.1.0에도 실험실에 남는 기능만 (실측·실기 확인이 남았거나 더 써 볼 것)
  labs: [
    { group: "lab.technique", items: ["lab.pedal", "lab.lengthFit", "-", "lab.chordStart", "lab.accomp", "lab.drumPattern", "lab.reharm", "-", "lab.reverb", "lab.reverbStamp"] },
    { group: "lab.tempo", items: ["lab.videoBars", "lab.tempoLength", "lab.timeScale", "lab.tempoFit"] },
    { group: "lab.pickFix", items: ["lab.clearPlayed", "lab.clearPlayedAll", "lab.playedTicks", "-", "lab.barLines", "-", "lab.looseLength", "lab.songFix", "lab.similarSpans", "-", "lab.phraseSave", "lab.phraseBank", "-", "lab.keySuggest"] },
    // 승급하면 곡 메뉴로 옮긴다 (악기와 조 비교는 조옮김 아래)
    { group: "lab.wholeSong", items: ["lab.ensemble", "-", "lab.sectionOrder", "lab.instrumentKey", "-", "lab.fitPlan", "lab.fitTrim"] },
    { group: "lab.recordTakes", items: ["lab.loopBars", "-", "lab.recordAgain", "lab.recordPrev", "lab.recordNext", "lab.recordBase", "lab.recordBars", "-", "lab.recordDone"] },
    { group: "lab.importExport", items: ["lab.pasteAt", "lab.referenceCut", "-", "lab.transcribe", "lab.transcribeLoop", "-", "lab.duoPlay", "lab.share", "lab.musicXmlSymbols", "-", "lab.midiOut"] },
    "-",
    // 승급하면 도구 메뉴의 MIDI 건반 녹음 아래로 옮긴다
    "lab.tapEntry",
    "-",
    // 승급하면 파일 메뉴의 다른 형식으로 저장 ▸ 아래로 옮긴다
    "lab.print",
    "-",
    // 승급하면 보기 → 표시 ▸ 로 옮긴다
    { group: "lab.show", items: ["lab.chordRow", "lab.noteSymbols", "lab.drumStaff", "lab.keyNames", "lab.oneStaff", "lab.sounding", "-", "lab.drumNames", "lab.drumNamesShort"] },
    // 승급하면 편집 메뉴로 옮긴다. 도구 줄 ⋯에도 같은 묶음이 있다
    { group: "lab.notation", items: ["lab.nameNext", "lab.namePrev", "lab.nameAuto", "-", "lab.ottavaUp", "lab.ottavaDown", "lab.ottavaOff", "-", "lab.printLine", "lab.printPage", "lab.printClear"] },
    "-",
    { group: "lab.game", items: ["lab.game", "-", "lab.gameMove"] },
    { group: "lab.importGame", items: ["lab.importGame"] },
  ],
};

/** 자리를 채운 것: 항목 하나, 고르는 목록(여러 줄), 또는 지금 보이지 않음(undefined) */
export type SlotFill = MenuAction | readonly MenuAction[] | undefined;

/** 묶음 줄에 붙일 것: 이름과 (있으면) 풀이 */
export interface GroupHead {
  readonly label: string;
  readonly title?: string;
}

function fillRows(rows: readonly GroupRow[], fill: (slot: MenuSlot) => SlotFill): (MenuAction | MenuSeparator)[] {
  const out: (MenuAction | MenuSeparator)[] = [];
  for (const row of rows) {
    if (row === "-") {
      out.push({ separator: true });
      continue;
    }
    const got = fill(row);
    if (got === undefined) continue;
    if (Array.isArray(got)) out.push(...(got as readonly MenuAction[]));
    else {
      const one = got as MenuAction;
      out.push(one.guide === undefined ? { ...one, guide: `cmd:${row}` } : one);
    }
  }
  return tidySeparators(out);
}

/** 처음·끝·겹친 줄 긋기를 지운다 (숨은 항목 때문에 생긴 빈 칸) */
function tidySeparators<T extends MenuItem>(items: readonly T[]): T[] {
  const out: T[] = [];
  for (const it of items) {
    const sep = "separator" in it;
    if (sep && (out.length === 0 || "separator" in out[out.length - 1]!)) continue;
    out.push(it);
  }
  while (out.length > 0 && "separator" in out[out.length - 1]!) out.pop();
  return out;
}

/**
 * 자리표대로 메뉴를 짠다. 보이지 않는 자리(undefined)는 빼고, 안이 빈 하위 메뉴는 묶음째 숨기며, 남는 줄 긋기를 정리한다.
 * 보기마다 막히는 항목은 채우는 쪽이 disabled로 흐리게 둔다 (자리가 보기마다 달라지지 않게)
 */
export function buildMenu(rows: readonly TopRow[], fill: (slot: MenuSlot) => SlotFill, head: (group: MenuGroupId) => GroupHead): MenuItem[] {
  const out: MenuItem[] = [];
  for (const row of rows) {
    if (row === "-") {
      out.push({ separator: true });
      continue;
    }
    if (typeof row === "string") {
      out.push(...fillRows([row], fill));
      continue;
    }
    const items = fillRows(row.items, fill);
    if (!items.some((it) => !("separator" in it))) continue;
    const h = head(row.group);
    out.push({ label: h.label, ...(h.title !== undefined ? { title: h.title } : {}), items, guide: `group:${row.group}` });
  }
  return tidySeparators(out);
}
