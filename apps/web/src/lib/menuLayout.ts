/**
 * 위 띠 메뉴(파일·편집·곡·보기·실험실)의 자리표.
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
export const TOP_MENUS = ["file", "edit", "song", "view", "labs"] as const;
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
  "file.saveProject",
  "file.saveAs",
  "file.save3mle",
  "file.saveMmi",
  "file.saveMidi",
  "file.saveWav",
  "file.output",
  "file.addPack",
  "file.midiKeys",
  "file.midiRecord",
  // 편집
  "edit.undo",
  "edit.redo",
  "edit.delete",
  "edit.cut",
  "edit.copy",
  "edit.paste",
  "edit.pasteInPlace",
  "edit.duplicate",
  "edit.selectAll",
  "edit.selectScore",
  "edit.selectShown",
  "edit.selectTracks",
  "edit.selectBefore",
  "edit.selectAfter",
  "edit.pickBackground",
  "edit.lengthDouble",
  "edit.lengthHalf",
  "edit.dotToggle",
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
  "edit.madeRestore",
  "edit.madeReedit",
  "edit.arpAdopt",
  // 곡
  "song.info",
  "song.transpose",
  "song.keyFit",
  "song.volume",
  "song.chordAtt",
  "song.meter",
  "song.insertBar",
  "song.deleteBar",
  "song.deleteBars",
  "song.tapTempo",
  "song.tempoClear",
  "song.tempoChange",
  "song.tempoRamp",
  "song.tempoFillScores",
  "song.addTrack",
  "song.addScore",
  "song.voice",
  "song.checks",
  "song.offgrid",
  "song.foldReview",
  "song.restoreTuplets",
  "song.distribute",
  "song.merge",
  "song.split",
  "song.compact",
  // 보기
  "view.roll",
  "view.tab",
  "view.dockBottom",
  "view.dockRight",
  "view.sideBySide",
  "view.vertical",
  "view.editorCount",
  "view.events",
  "view.splitPreview",
  "view.pauseMark",
  "view.followCursor",
  "view.noteList",
  "view.mmlPad",
  "view.tabPad",
  "view.language",
  // 실험실
  "lab.ghost",
  "lab.harmonic",
  "lab.gate",
  "lab.legato",
  "lab.pedal",
  "lab.accomp",
  "lab.playPicked",
  "lab.lengthSet",
  "lab.tripletToggle",
  "lab.bend",
  "lab.reverb",
  "lab.reverbStamp",
  "lab.tempoList",
  "lab.fermata",
  "lab.tempoSnap",
  "lab.tempoTidy",
  "lab.videoBars",
  "lab.tempoLength",
  "lab.pickNotes",
  "lab.snapNotes",
  "lab.sectionCopy",
  "lab.markerList",
  "lab.goToBar",
  "lab.keyMode",
  "lab.paintScoreColors",
  "lab.paintSixColors",
  "lab.fastRun",
  "lab.songFix",
  "lab.rollRecord",
  "lab.loudness",
  "lab.listenMix",
  "lab.pasteAt",
  "lab.referenceCut",
  "lab.versionSave",
  "lab.versionList",
  "lab.versionOverlayOff",
  "lab.templateNew",
  "lab.templateTrack",
  "lab.modelBand",
  "lab.musicXmlImport",
  "lab.musicXmlExport",
  "lab.transcribe",
  "lab.staffView",
  "lab.staff",
  "lab.memoPanel",
  "lab.memoAdd",
  "lab.memoRow",
  "lab.game",
  "lab.importGame",
  "lab.layoutClassic",
  "lab.layoutNew",
  "lab.trackPane",
  "lab.inspector",
  "lab.bottomFold",
  "lab.mixerTab",
] as const;
export type MenuSlot = (typeof MENU_SLOTS)[number];

/** 하위 메뉴(묶음) 이름. 이름 문구 키는 GROUP_LABELS */
export type MenuGroupId =
  | "file.import"
  | "file.saveOther"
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
  | "lab.record"
  | "lab.importExport"
  | "lab.versions"
  | "lab.memo"
  | "lab.layout"
  | "lab.game"
  | "lab.importGame";

/** 묶음 이름 문구 키. 실험실 안 묶음은 그 기능이 정식으로 올라갈 정식 메뉴 묶음과 같은 이름을 쓴다 */
export const GROUP_LABELS = {
  "file.import": "ui.menuImport",
  "file.saveOther": "ui.menuSaveOther",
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
  "lab.record": "ui.menuRecord",
  "lab.importExport": "ui.menuImportExport",
  "lab.versions": "ui.menuVersions",
  "lab.memo": "ui.labMemo",
  "lab.layout": "ui.menuShellLayout",
  "lab.game": "ui.menuGame",
  "lab.importGame": "ui.menuImportGame",
} as const satisfies Record<MenuGroupId, MessageKey>;

/** 하위 메뉴 안 한 칸: 자리 이름 또는 줄 긋기("-") */
export type GroupRow = MenuSlot | "-";
/** 맨 위 한 줄: 자리 이름, 줄 긋기, 또는 하위 메뉴 */
export type TopRow = GroupRow | { readonly group: MenuGroupId; readonly items: readonly GroupRow[] };

/** 메뉴 자리표 */
export const MENU_LAYOUT: Readonly<Record<TopMenuId, readonly TopRow[]>> = {
  file: [
    "file.new",
    "file.open",
    "file.paste",
    "file.recover",
    // 원곡·배경 영상은 도구 막대 더 보기(⋯)에도 있다. 메뉴에서 찾을 수 있게 가져오기에 둔다 (배경 영상은 피아노롤에서만)
    { group: "file.import", items: ["file.reference", "file.video"] },
    "-",
    "file.saveProject",
    "file.saveAs",
    // 프로젝트(.mme) 말고는 하위 메뉴로 (단축키는 그대로 쓴다)
    { group: "file.saveOther", items: ["file.save3mle", "file.saveMmi", "file.saveMidi", "file.saveWav"] },
    "-",
    "file.output",
    "-",
    // 도구 메뉴는 녹음·녹화가 정식이 될 때 만든다. 그때까지 기기·소리 항목은 파일 끝에 둔다
    "file.addPack",
    "file.midiKeys",
    // MIDI 건반 녹음 (1.1.0-beta.7에 실험실에서 정식으로)
    "file.midiRecord",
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
    { group: "edit.select", items: ["edit.selectAll", "edit.selectScore", "edit.selectShown", "edit.selectTracks", "edit.selectBefore", "edit.selectAfter", "-", "edit.pickBackground"] },
    // 한 음 고치기는 모두 단축키가 있어 하위 메뉴로 묶는다
    {
      group: "edit.noteEdit",
      items: [
        "edit.lengthDouble",
        "edit.lengthHalf",
        "edit.dotToggle",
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
      items: ["edit.arpeggio", "edit.slide", "edit.grace", "edit.trill", "-", "edit.madeRestore", "edit.madeReedit", "edit.arpAdopt"],
    },
  ],
  song: [
    "song.info",
    // 트랙·악보 더하기는 자주 쓰므로 하위 메뉴 밖 맨 위 단계에 둔다 (1.1.0-beta.5, 쓰기 쉬움 재검토 4-A)
    "song.addTrack",
    "song.addScore",
    "-",
    { group: "song.bulk", items: ["song.transpose", "song.keyFit", "song.volume", "song.chordAtt"] },
    { group: "song.bars", items: ["song.meter", "-", "song.insertBar", "song.deleteBar", "song.deleteBars"] },
    { group: "song.tempo", items: ["song.tapTempo", "song.tempoClear", "song.tempoChange", "song.tempoRamp", "song.tempoFillScores"] },
    { group: "song.tracks", items: ["song.voice"] },
    { group: "song.checks", items: ["song.checks", "song.offgrid", "song.foldReview", "song.restoreTuplets"] },
    // MML로 내보내기는 파일 메뉴와 패널 ⋯ 메뉴에 있다
    { group: "song.fitChars", items: ["song.distribute", "song.merge", "song.split", "-", "song.compact"] },
  ],
  view: [
    "view.roll",
    "view.tab",
    "-",
    // 편집기 수는 하위 메뉴가 한 단계뿐이라 화면 배치 안에 줄로 펼친다
    { group: "view.layout", items: ["view.dockBottom", "view.dockRight", "view.sideBySide", "view.vertical", "-", "view.editorCount"] },
    { group: "view.show", items: ["view.events", "view.splitPreview", "view.pauseMark", "view.followCursor"] },
    // 창 ▸ 은 목록 창(지금은 음 목록, 템포 목록·작업 메모 목록이 정식이 되면 여기로), 입력기 ▸ 는 눌러서 글자·숫자를 넣는 도구 (1.1.0-beta.5)
    { group: "view.windows", items: ["view.noteList"] },
    { group: "view.inputs", items: ["view.mmlPad", "view.tabPad"] },
    "-",
    { group: "view.language", items: ["view.language"] },
  ],
  labs: [
    { group: "lab.technique", items: ["lab.ghost", "lab.harmonic", "lab.gate", "lab.legato", "lab.pedal", "lab.bend", "-", "lab.accomp", "-", "lab.reverb", "lab.reverbStamp"] },
    { group: "lab.tempo", items: ["lab.tempoList", "lab.fermata", "-", "lab.tempoSnap", "lab.videoBars", "lab.tempoTidy", "lab.tempoLength"] },
    // 구간 복제·마커 목록·마디로 가기(beta.6)는 맨 위 12줄 한도 때문에 여기 둔다. 정식으로 올리면 곡 → 마디·박자 ▸ 로 옮긴다
    { group: "lab.pickFix", items: ["lab.pickNotes", "lab.snapNotes", "lab.playPicked", "-", "lab.lengthSet", "lab.tripletToggle", "-", "lab.keyMode", "lab.fastRun", "lab.songFix", "-", "lab.sectionCopy", "lab.markerList", "lab.goToBar", "-", "lab.paintScoreColors", "lab.paintSixColors"] },
    // 원곡이 필요한 실험 기능(원곡 대조 셈여림, 음 시작을 원곡에 맞추기)의 원곡은 파일 → 가져오기 ▸ 에서 불러온다
    { group: "lab.record", items: ["lab.rollRecord", "-", "lab.loudness", "lab.listenMix"] },
    { group: "lab.importExport", items: ["lab.pasteAt", "lab.referenceCut", "-", "lab.musicXmlImport", "lab.musicXmlExport", "lab.transcribe"] },
    // 곡 스냅샷과 서식. 정식으로 올리면 파일 메뉴(새 악보·저장 곁)로 옮긴다
    { group: "lab.versions", items: ["lab.versionSave", "lab.versionList", "lab.versionOverlayOff", "-", "lab.templateNew", "lab.templateTrack", "-", "lab.modelBand"] },
    "-",
    "lab.staffView",
    "lab.staff",
    "-",
    // 작업 메모(목록·넣기·메모 줄). 맨 위 12줄 한도 때문에 묶음으로 (1.1.0-beta.5 통합)
    { group: "lab.memo", items: ["lab.memoPanel", "lab.memoAdd", "-", "lab.memoRow"] },
    // 새 배치(1.1.0-beta.5): 배치 고르기와 새 배치의 칸 여닫기. 정식으로 올리면 보기 → 화면 배치 ▸ 로 옮긴다
    { group: "lab.layout", items: ["lab.layoutClassic", "lab.layoutNew", "-", "lab.trackPane", "lab.inspector", "lab.bottomFold", "lab.mixerTab"] },
    "-",
    { group: "lab.game", items: ["lab.game"] },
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
