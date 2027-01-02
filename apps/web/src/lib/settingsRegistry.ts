/**
 * 저장 칸 목록 (설계_설정_내보내기 3.1장). 브라우저에 남기는 `mmlce.` 칸은 모두 여기에 한 줄씩 있어야 한다.
 * 설정 내보내기·가져오기·기본값으로 되돌리기(settingsFile.ts)는 이 목록만 보고, 목록에 없는 칸은 읽지도 쓰지도 않는다.
 *
 * 새 설정을 만들 때: 아래에 줄을 하나 더한다. 그러면 내보내기·가져오기·되돌리기에 저절로 들어간다.
 * 빠뜨리면 settingsRegistry.test.ts가 소스에서 칸 이름을 찾아 실패한다.
 * - portable: 다른 기기로 옮겨도 되는 값
 * - device: 화면 크기나 소리 출력처럼 기기마다 다른 값. 파일을 만든 기기와 종류가 같을 때만 처음부터 고른다
 * - never: 파일에 넣지 않는 값. 까닭을 함께 적는다
 *
 * 규칙: 저장 칸의 모양을 바꿀 때는 읽기 함수가 옛 모양도 계속 읽어야 한다 (옛 판에서 만든 설정 파일이 그대로 들어온다)
 */
export type SettingScope = "portable" | "device" | "never";

/** 창에서 한 번에 고르는 묶음. 기기마다 다른 값(device)은 어느 묶음의 값이든 "기기마다 다른 값" 하나로 고른다 */
export const SETTING_GROUPS = ["display", "input", "tools", "playback", "keys", "templates", "phrases", "labs", "guide", "device"] as const;
export type SettingGroup = (typeof SETTING_GROUPS)[number];

export interface SettingEntry {
  /** 저장 칸 이름 */
  readonly key: string;
  readonly scope: SettingScope;
  /** scope가 device면 늘 "device" */
  readonly group: SettingGroup;
  /** 목록이 든 칸: 통째로 바꾸지 않고 있던 것에 더한다 */
  readonly merge?: "keymaps" | "templates" | "phrases";
  /** 옮겨도 되는 JSON 칸에서 기기마다 다른 값으로 떼는 속성 */
  readonly split?: readonly string[];
  /** 글자 수 한도 (없으면 SETTING_MAX) */
  readonly max?: number;
}

/** 칸 하나의 글자 수 한도 */
export const SETTING_MAX = 16 * 1024;

const portable = (group: Exclude<SettingGroup, "device">, ...names: string[]): SettingEntry[] => names.map((n) => ({ key: `mmlce.${n}`, scope: "portable", group }));
const device = (...names: string[]): SettingEntry[] => names.map((n) => ({ key: `mmlce.${n}`, scope: "device", group: "device" }));
const never = (...names: string[]): SettingEntry[] => names.map((n) => ({ key: `mmlce.${n}`, scope: "never", group: "device" }));

export const SETTINGS: readonly SettingEntry[] = [
  // ── 화면·보기 (세 보기 모두) ──
  // 화면 배율과 화면 간격은 기기마다 다르고, 나머지(테마·색·입력란 테두리 등)는 옮긴다
  { key: "mmlce.appearance", scope: "portable", group: "display", split: ["uiScale", "density"] },
  // 레인의 접힘과 높이는 기기 값, 긋는 방식과 성부마다 더하는 차이는 옮긴다
  { key: "mmlce.volumeLane", scope: "portable", group: "display", split: ["state", "size"] },
  ...portable("display", "colorScheme", "locale", "showEvents", "timbreZones", "volumeLabels", "lightKeys", "selectKeys", "pauseMark", "playedTicks"),
  ...portable("display", "instrumentPick", "memoRow", "memoPanel.onlyOpen", "inspector.checksOpen", "inspector.memoOpen"),
  ...portable("display", "minimap", "chordRow", "chordRow.sevenths", "chordRow.weak"),
  ...portable("display", "soundMapOpacity", "rollLayer", "rollFlow", "rollKeySide", "rollWheel"),
  ...portable("display", "tabTrackTint", "tabEventFont", "tabFollowCursor", "tabAlign"),
  ...portable("display", "staffView", "staffTrackColors", "staffTempo", "noteSymbols", "drumStaff", "drumNames", "drumNames.short", "keyNames", "oneStaff", "staffSounding", "staffTidy", "print"),

  // ── 입력 ──
  ...portable("input", "selectMove", "keyLock", "keySuggest", "barDragMode", "pickBackground", "referenceLock"),
  ...portable("input", "tabPad", "staffPad", "staffTap", "fretPadAdvanceDir", "lengthPadTriplets", "lengthPadTuplet", "tuplet"),
  ...portable("input", "midiVelocity", "midiRecord", "midiMerge", "tapEntry"),
  ...portable("input", "tapUnit", "tapMerge", "tapFlag", "tapSnap", "tapSpeed", "tapClose"),

  // ── 도구 창에서 마지막에 고른 값 ──
  ...portable("tools", "arpeggio", "trill", "slide", "grace", "labBend", "labGate", "labReverb", "labChoice", "pedal", "pedal.tab", "lengthFit", "accomp", "drumPattern"),
  ...portable("tools", "chordAtt", "voice", "notePick", "noteSnap", "lengthSet.mode", "legato.scope", "legato.gap", "songFix", "similarSpans.volumes", "phrase.mode", "phrase.volume", "autoVersion"),
  ...portable("tools", "fitPlanTarget", "fitSummary", "mergeChoose", "mergeGroups", "mergeLevel", "mergePartial", "mergeTrim", "splitPreview", "splitSpread", "splitThorough"),
  ...portable("tools", "mmiExportQuick", "mmiExportTicks", "mmiImportQuick"),
  ...portable("tools", "tempoSnap.window", "tempoSnap.snapTolerance", "tempoSnap.tidyTolerance", "tempoFit.unit"),
  ...portable("tools", "tempoLength.unit", "tempoLength.grid", "tempoLength.tolerance", "tempoLength.lockScale"),
  ...portable("tools", "rollRecord.lead", "rollRecord.marks", "rollRecord.scene", "rollRecord.size", "videoBarsSpeed"),

  // ── 재생·소리 (악기별 볼륨의 열쇠에는 사운드팩 파일 이름이 들어 있다) ──
  ...portable("playback", "playMetronome", "playCountIn", "playSpeed", "playKeepPitch"),
  { key: "mmlce.instrumentGains", scope: "portable", group: "playback", max: 64 * 1024 },

  // ── 목록: 있던 것에 더한다 ──
  { key: "mmlce.keymaps", scope: "portable", group: "keys", merge: "keymaps", max: 256 * 1024 },
  { key: "mmlce.templates", scope: "portable", group: "templates", merge: "templates", max: 1024 * 1024 },

  // ── 악구 보관함 ──
  { key: "mmlce.phrases", scope: "portable", group: "phrases", merge: "phrases", max: 1024 * 1024 },

  ...portable("labs", "labs", "labs.buttonNames", "labs.fade", "labs.liveEdit", "labs.importGame"),
  ...portable("guide", "firstSteps.closed", "guide.progress"),

  // ── 기기마다 다른 값 ──
  // 낮은 화면에서 접은 기억은 shell 안(bottomFoldedLow)에 있다
  ...device("shell", "paneWidth", "paneDock", "sideBySide", "rollShareV", "editorHeight", "editorCount", "editorMax", "dualEditor"),
  ...device("staffHeight", "staffZoom", "tabGap", "referenceVideo.box", "loudnessPanel"),
  ...device("masterVolume", "syncOffsetMs", "midiPedalInvert", "labs.penFingers"),
  // 출력 장치 이름과 박자 맞추기 값은 그 기기에 꽂은 악기의 것이다
  ...device("midiOut"),
  // 저장 방식은 브라우저가 저장 창·공유 창을 띄울 수 있는지에 달렸다
  ...device("saveMode", "saveShare"),

  // ── 넣지 않는 값 ──
  // 앱이 붙을 곳이라 남이 준 파일이 바꾸면 안 된다 (연결 토큰은 저장하지 않는다)
  ...never("basicScriptor.port"),
  // Basic Scriptor를 받은 사람의 열쇠다. 설정 파일을 남에게 줘도 따라가지 않아야 하고, 남이 준 파일이 바꾸지도 않는다. 지우는 길은 설정 → 실험실의 숨기기뿐이다
  ...never("bsKey"),
  // 기본 소리 파일을 이 브라우저에 받아 두었는지의 기록이다. 파일은 옮기지 않으므로 기록만 옮기면 어긋난다
  ...never("basicSound"),
  // keymaps로 이미 옮겨 온 옛 칸
  ...never("keymap"),
  // 이 브라우저에서 마지막으로 백업한 날. 옮기면 백업한 적 없는 기기에 날짜가 보인다
  ...never("backup.last"),
  // 이 기기에서만 켜는 자동 올리기라, 남이 준 설정 파일이나 다른 기기의 설정이 켜면 안 된다. 기기 이름과 권한 적 있는지도 이 기기의 것이다
  ...never("driveAuto", "deviceName", "driveAuto.offered", "driveAuto.intro", "driveLogin"),
  // 드라이브 맞추기 기록 (진단 정보)
  ...never("driveLog"),
  // 가져오기 전 설정 한 벌
  ...never("settingsBackup"),
];

const BY_KEY: ReadonlyMap<string, SettingEntry> = new Map(SETTINGS.map((s) => [s.key, s]));

export const settingOf = (key: string): SettingEntry | undefined => BY_KEY.get(key);
