import type { MenuSlot } from "./menuLayout";

/**
 * 도구 표 (1.1.0-beta.13): 고른 음에 쓰는 도구마다 무엇을 받는지. 실제로 고르는 셈은 picked.ts의 pickedNow 하나가 이 표를 보고 한다.
 * 새 도구를 메뉴 자리표(menuLayout.ts)에 더하면 여기나 NOT_PICKED_SLOTS에 적어야 시험(test/toolRules.test.ts)을 지난다.
 */
export interface ToolRule {
  /**
   * 여러 트랙의 음을 함께 골랐으면.
   * - each: 트랙마다 따로 한다
   * - score: 화음을 악보 하나에서 모으는 도구라 한 악보 안이면 하고, 두 악보 이상이면 열지 않고 알린다
   * - record: 고른 음에 남은 만든 기록마다
   */
  readonly across: "each" | "score" | "record";
  /**
   * 고른 음이 없으면.
   * - place: 자리의 음 (타브는 커서 줄의 음, 그 줄에 없으면 화음 전체)
   * - chord: 자리의 음인데 타브에서는 늘 화음 전체
   * - cursor: 타브에서만 커서 음 (롤·오선보의 같은 키는 새로 넣을 음의 길이를 바꾼다)
   * - scope: 창에서 범위를 고른다
   * - none: 하지 않는다
   */
  readonly empty: "place" | "chord" | "cursor" | "scope" | "none";
  /** 보이지 않는 트랙(롤 레이어 밖, 눈 끈 트랙)에서 함께 고른 음. drop은 빼고 창에 몇 개인지 적는다 */
  readonly hidden: "drop" | "keep";
  /**
   * 같은 높이를 &로 이은 조각 (core의 sounds.ts).
   * - one: 한 음으로 붙여 계산한다. 조각 하나만 골라도 그 소리 전체
   * - chain: 도구가 스스로 이은 음을 함께 다룬다
   * - piece: 고른 조각만
   */
  readonly sound: "one" | "chain" | "piece";
}

/** 주법·꾸밈 창: 트랙마다, 고른 음이 없으면 자리의 음 */
const TECHNIQUE = { across: "each", empty: "place", hidden: "drop", sound: "one" } as const satisfies ToolRule;
/** 고른 음에 바로 하는 키와 메뉴 */
const DIRECT = { across: "each", empty: "none", hidden: "keep", sound: "piece" } as const satisfies ToolRule;
/** 길이를 바꾸는 키: 타브는 고른 음이 없으면 커서 음 */
const LENGTH = { ...DIRECT, empty: "cursor" } as const satisfies ToolRule;
/** 창에서 범위(고른 음·트랙·곡 등)를 고르는 도구 */
const SCOPED = { ...DIRECT, empty: "scope" } as const satisfies ToolRule;

export const TOOL_RULES = {
  // 주법·꾸밈
  "edit.slide": TECHNIQUE,
  "edit.grace": TECHNIQUE,
  "edit.trill": TECHNIQUE,
  "edit.gate": TECHNIQUE,
  "edit.bend": TECHNIQUE,
  "edit.ghost": TECHNIQUE,
  "edit.harmonic": TECHNIQUE,
  "edit.arpeggio": { ...TECHNIQUE, across: "score", empty: "chord" },
  "edit.arpAdopt": { ...TECHNIQUE, across: "score", empty: "chord", sound: "chain" },
  "edit.madeRestore": { across: "record", empty: "chord", hidden: "drop", sound: "chain" },
  "edit.madeReedit": { across: "record", empty: "chord", hidden: "drop", sound: "chain" },
  // 길이·자리
  "edit.lengthSet": { ...LENGTH, sound: "chain" },
  "edit.dotToggle": LENGTH,
  "edit.tripletToggle": LENGTH,
  "edit.lengthDouble": LENGTH,
  "edit.lengthHalf": LENGTH,
  "edit.legato": { ...SCOPED, sound: "chain" },
  "edit.snapNotes": { ...DIRECT, sound: "chain" },
  "lab.clearPlayed": DIRECT,
  "lab.pedal": { ...SCOPED, sound: "chain" },
  "lab.lengthFit": { ...SCOPED, sound: "chain" },
  "lab.accomp": SCOPED,
  "lab.reverb": SCOPED,
  // 선택한 음의 마디와 트랙이 원본이다. 고른 음이 없으면 반복 구간, 커서가 든 마디
  "lab.similarSpans": SCOPED,
  "lab.phraseSave": DIRECT,
  "lab.nameNext": DIRECT,
  "lab.namePrev": DIRECT,
  "lab.nameAuto": DIRECT,
  "lab.ottavaUp": DIRECT,
  "lab.ottavaDown": DIRECT,
  "lab.ottavaOff": DIRECT,
  "edit.playPicked": SCOPED,
  // 고른 음에 바로. 타브의 지우기·잇기·자르기·붙이기는 타브 키가 커서 음에도 스스로 쓴다
  "edit.delete": DIRECT,
  "edit.cut": DIRECT,
  "edit.copy": DIRECT,
  "edit.duplicate": DIRECT,
  "edit.volumeUp": DIRECT,
  "edit.volumeDown": DIRECT,
  "edit.octaveUp": DIRECT,
  "edit.octaveDown": DIRECT,
  "edit.tie": DIRECT,
  "edit.split": DIRECT,
  "edit.glue": DIRECT,
  "edit.pickNotes": SCOPED,
  "song.transpose": SCOPED,
  "song.keyFit": SCOPED,
  "song.keyMode": SCOPED,
  "song.volume": SCOPED,
  "song.chordAtt": SCOPED,
} as const satisfies Partial<Record<MenuSlot, ToolRule>>;

export type ToolId = keyof typeof TOOL_RULES;

/** 편집·곡·실험실 메뉴에서 고른 음에 하지 않는 자리 (고르기 자체, 실행 취소, 자리·곡·트랙 단위) */
export const NOT_PICKED_SLOTS: ReadonlySet<MenuSlot> = new Set<MenuSlot>([
  "edit.undo",
  "edit.redo",
  "edit.paste",
  "edit.pasteInPlace",
  "edit.selectAll",
  "edit.selectScore",
  "edit.selectShown",
  "edit.selectTracks",
  "edit.selectBefore",
  "edit.selectAfter",
  "edit.pickBackground",
  // 고른 음이 아니라 지금 트랙을 통째로
  "edit.deleteTrack",
  "song.info",
  // 고른 음이 아니라 지금 트랙 전체
  "song.trackVolumeUp",
  "song.trackVolumeDown",
  "song.volumeSheet",
  "song.scoreVolumeUp",
  "song.scoreVolumeDown",
  "song.songVolumeUp",
  "song.songVolumeDown",
  "song.barsVolumeUp",
  "song.barsVolumeDown",
  "song.meter",
  "song.insertBar",
  "song.deleteBar",
  "song.deleteBars",
  "song.sectionCopy",
  "song.goToBar",
  "song.memoAdd",
  "lab.printLine",
  "lab.printPage",
  "lab.printClear",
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
  "lab.reverbStamp",
  "lab.videoBars",
  "lab.tempoLength",
  "lab.timeScale",
  "lab.tempoFit",
  "lab.fitPlan",
  "lab.fitTrim",
  "lab.instrumentKey",
  "lab.print",
  "lab.clearPlayedAll",
  "lab.playedTicks",
  "lab.barLines",
  "lab.looseLength",
  "lab.songFix",
  "lab.keySuggest",
  "lab.pasteAt",
  "lab.referenceCut",
  "lab.share",
  "file.driveSave",
  "file.driveOpen",
  "file.driveAuto",
  "file.driveSync",
  "lab.midiOut",
  // 두드려 넣기는 편집 커서의 마디부터 새 음을 넣는다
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
  // 선택한 음이 아니라 커서 자리에 넣는다
  "lab.phraseBank",
  "lab.drumPattern",
  "lab.duoPlay",
  "lab.transcribeLoop",
  "lab.chordStart",
  "lab.reharm",
  "lab.chordRow",
  "lab.noteSymbols",
  "lab.drumStaff",
  "lab.drumNames",
  "lab.drumNamesShort",
  "lab.keyNames",
  "lab.oneStaff",
  "lab.sounding",
  "lab.musicXmlSymbols",
  "lab.game",
  "lab.gameMove",
  "lab.importGame",
]);
