import { BASIC_SCRIPTOR_ON } from "./basicScriptor";
import { currentIsBeta, labsStart } from "./labsStart";
import { loadStored, saveStored } from "./persist";

/**
 * 실험실: 정식판 전에 먼저 써 보는 기능을 모아 두는 곳 (설정 → 실험실). 정식으로 올린 기능은 LAB_FEATURES에서 빼고 labs.on 막음을 걷는다. 정식판은 기본 끔, 베타 페이지 판(-beta.N, -rc.N)은 기본 켬이고 직접 끈 선택은 기억한다 (labsStart).
 * 끄면 실험실 메뉴가 숨고 곡은 그대로다: 실험실 입력이 곡에 남기는 것은 음 표시(Note.lab)뿐이고, 그것도 프로젝트 파일(.mme)에만 저장된다.
 * 새 실험실 기능은 LAB_FEATURES에 하나 더하고, 메뉴 항목과 창을 App에 붙인다
 */
const LABS_KEY = "mmlce.labs";
const BUTTON_NAMES_KEY = "mmlce.labs.buttonNames";
const FADE_KEY = "mmlce.labs.fade";
const LIVE_EDIT_KEY = "mmlce.labs.liveEdit";
const IMPORT_GAME_KEY = "mmlce.labs.importGame";

/** 소리 줄어듦 알림: 가장 클 때보다 이만큼(dB) 작아진 뒤로도 이어지는 음을 검사에서 알린다 (곡 교정과 같은 값, @mmlce/core) */
export { FADE_DB } from "@mmlce/core";

/**
 * PC 마비노기 게임 바꾸기를 보일지 (실험실 안에서만). 1.1.0-beta.3에서 다시 설계해 실험실에 켰다가, PC 쪽 재측정이 남아
 * 1.1.0에서는 실험실에서도 숨기고 1.2로 미룬다 (EarlGreyPie 2026-12-22). 끄면 실험실 목록·게임 ▸·불러올 때 게임 ▸ 이 숨고,
 * 글은 늘 기본 게임으로 읽는다 (importGameId). 이미 PC 게임으로 저장된 곡은 그 게임 그대로 열린다
 */
export const PC_GAME_ON = false;

/**
 * 다른 곡 이어 붙이기를 보일지 (실험실 안에서만). 1.1.0-beta.2에서는 숨겼다가(Codex 점검 지적이 이어짐) beta.3에서
 * 다시 설계해(원본 조각·끝 장부·약속 검사) 켠다. 끄면 실험실 목록·실험실 메뉴(가져오기·내보내기 ▸)·마디 번호 줄 메뉴·MML@ 붙여넣기 창의 단추가 모두 숨는다
 */
export const PASTE_AT_ON = true;

/**
 * 1.1.0에서도 실험실에 남는 기능 (EarlGreyPie 2026-12-22 확정, 설계 "1.1.0 실험실 정식 승급 목록").
 * 나머지 39개(고스트 노트·오선보·명령 찾기·곡 버전 …)는 1.1.0에 정식이 되어 이 목록과 labs.on 막음에서 빠졌다.
 * 실측값·실기 확인이 남았거나 더 써 봐야 하는 것만 여기 남긴다. gameProfile은 1.2로 미뤄 1.1.0에서는 실험실에서도 숨긴다 (PC_GAME_ON)
 */
export type LabFeatureId = "pedal" | "accomp" | "midiBudget" | "mergeScore" | "mergeTarget" | "bookPeople" | "fitTrim" | "looseLength" | "reverb" | "videoBars" | "transcribe" | "songFix" | "tempoLength" | "timeScale" | "tempoFold" | "loudnessGuide" | "gameProfile" | "pasteAt" | "syncTap" | "referenceCut" | "penInput" | "beatGrid" | "minimap" | "chordRow" | "noteSymbols" | "stemWav" | "fullBackup" | "settingsFile" | "ensembleCard" | "recordTakes" | "shareLink";

export interface LabFeature {
  readonly id: LabFeatureId;
  /** 메뉴·설정에 쓰는 이름과 설명 문구 키 */
  readonly label: "ui.labPedal" | "ui.labAccomp" | "ui.labMidiBudget" | "ui.labMergeScore" | "ui.labMergeTarget" | "ui.labBookPeople" | "ui.labFitTrim" | "ui.labLooseLength" | "ui.labReverb" | "ui.labVideoBars" | "ui.labTranscribe" | "ui.labSongFix" | "ui.labTempoLength" | "ui.labTimeScale" | "ui.labTempoFold" | "ui.labLoudnessGuide" | "ui.labGameProfile" | "ui.labPasteAt" | "ui.labSyncTap" | "ui.labReferenceCut" | "ui.labPenInput" | "ui.labBeatGrid" | "ui.labMinimap" | "ui.labChordRow" | "ui.labNoteSymbols" | "ui.labStemWav" | "ui.labFullBackup" | "ui.labSettingsFile" | "ui.labEnsemble" | "ui.labRecordTakes" | "ui.labShare";
  readonly help: "ui.labPedalHelp" | "ui.labAccompHelp" | "ui.labMidiBudgetHelp" | "ui.labMergeScoreHelp" | "ui.labMergeTargetHelp" | "ui.labBookPeopleHelp" | "ui.labFitTrimHelp" | "ui.labLooseLengthHelp" | "ui.labReverbHelp" | "ui.labVideoBarsHelp" | "ui.labTranscribeHelp" | "ui.labTranscribeHelpScriptor" | "ui.labSongFixHelp" | "ui.labTempoLengthHelp" | "ui.labTimeScaleHelp" | "ui.labTempoFoldHelp" | "ui.labLoudnessGuideHelp" | "ui.labGameProfileHelp" | "ui.labPasteAtHelp" | "ui.labSyncTapHelp" | "ui.labReferenceCutHelp" | "ui.labPenInputHelp" | "ui.labBeatGridHelp" | "ui.labMinimapHelp" | "ui.labChordRowHelp" | "ui.labNoteSymbolsHelp" | "ui.labStemWavHelp" | "ui.labFullBackupHelp" | "ui.labSettingsFileHelp" | "ui.labEnsembleHelp" | "ui.labRecordTakesHelp" | "ui.shareHelp";
}

/** 실험실 기능 목록 (메뉴와 설정 설명이 이 순서를 따른다) */
export const LAB_FEATURES: readonly LabFeature[] = ([
  // 이미 있는 음에 나중에 서스테인 페달(타브는 울리게 두기)을 건다. 범위·떼는 자리·늘일 음·트랙을 고르고 만든 기록에 남는다 (beta.9)
  { id: "pedal", label: "ui.labPedal", help: "ui.labPedalHelp" },
  // 실험실 → 주법·꾸밈 ▸ 화음 반주 넣기 (beta.10). 멜로디를 보고 칸마다 화음을 골라 새 트랙에 반주를 깐다 (세 보기 같은 창, 만든 기록에 남아 되돌리기·다시 고치기)
  { id: "accomp", label: "ui.labAccomp", help: "ui.labAccompHelp" },
  // 메뉴 항목 없이 MIDI·MusicXML 가져오기 창의 "곡 전체 화음" 옆에 나누는 법(새 방식·예전 방식), 빠지는 음 칸, 빼도 됨·빼면 좋은 악기 권유가 생긴다 (beta.12)
  { id: "midiBudget", label: "ui.labMidiBudget", help: "ui.labMidiBudgetHelp" },
  // 메뉴 항목 없이 MIDI 가져오기 창에 템포 받는 방식(오차 묶기)과 격자 "박마다 고르기"가 생긴다. Basic Scriptor 마디별 템포 파일(kind=variable, bars=beats)은
  // 처음부터 둘 다 켜고 연다. 실험실 메뉴에 연주 시각·마디선 고치기 항목. 끄면 가져오기는 전과 한 글자도 다르지 않다 (beta.13, 설계_마디별템포_격자맞추기.md)
  { id: "beatGrid", label: "ui.labBeatGrid", help: "ui.labBeatGridHelp" },
  // 메뉴 항목 없이 글자 수 맞추기 → 화음 병합 칸에 트랙 중요도, 빼는 음 고르기(중요한 음 남기기·예전 방식), 끝 줄여 넣기가 생긴다 (beta.13)
  { id: "mergeScore", label: "ui.labMergeScore", help: "ui.labMergeScoreHelp" },
  // 메뉴 항목 없이 글자 수 맞추기 → 화음 병합 칸 위쪽에 목표 트랙 수가 생긴다. 수를 선택하면 비울 트랙 조합을 찾아 역할 표를 채운다 (1.1.5, 설계 "악보책 인원 고르기와 병합 목표 트랙 수")
  { id: "mergeTarget", label: "ui.labMergeTarget", help: "ui.labMergeTargetHelp" },
  // 메뉴 항목 없이 글자 수 맞추기 → 악보책 나누기 칸 맨 위에 "혼자 2권", "둘이 1권" 카드가 생긴다. 한 악보를 여러 명이 나눠 치는 게임(모바일)에서만 (1.1.5, 같은 설계)
  { id: "bookPeople", label: "ui.labBookPeople", help: "ui.labBookPeopleHelp" },
  // 실험실 → 글자 수 조정하기와 그 창의 네 번째 칸. 분산을 해도 한도를 넘는 트랙에서 소리를 가장 덜 해치는 음부터 줄이거나 뺀다. 모바일 규칙에서만 (1.1.5, 설계 "글자 수 조정하기")
  { id: "fitTrim", label: "ui.labFitTrim", help: "ui.labFitTrimHelp" },
  // 편집할 때 1/64보다 짧은 조각을 막지 않고 알리기만 한다 (격자 1/128·1/96, 롤·타브·오선보 표시, 실험실 → 고르기·고치기 ▸ 게임 밖 길이). 게임에 넣는 글은 실험실과 상관없이 내보내기에서 고치게 한다 (beta.13)
  { id: "looseLength", label: "ui.labLooseLength", help: "ui.labLooseLengthHelp" },
  { id: "reverb", label: "ui.labReverb", help: "ui.labReverbHelp" },
  { id: "videoBars", label: "ui.labVideoBars", help: "ui.labVideoBarsHelp" },
  // 곡 없이도 쓴다: 받아 적은 음은 MIDI 불러오기 창으로 새 곡이 된다 (모든 기기는 브라우저 안 basic-pitch, BASIC_SCRIPTOR_ON이면 PC는 Basic Scriptor도)
  { id: "transcribe", label: "ui.labTranscribe", help: BASIC_SCRIPTOR_ON ? "ui.labTranscribeHelpScriptor" : "ui.labTranscribeHelp" },
  // 실험실 → 고르기·고치기 ▸ 곡 교정과 곡 검사 패널 맨 아래 단추. 기존 찾기·고치기를 범위째 모아 한 번에 건다 (song-fix.ts, 실행 취소 한 칸)
  { id: "songFix", label: "ui.labSongFix", help: "ui.labSongFixHelp" },
  // 실험실 → 템포 ▸ 에 템포를 음 길이로 바꾸기. 고른 구간의 템포를 펴고 음 자리·길이를 다시 쓴다 (실행 취소 한 칸)
  { id: "tempoLength", label: "ui.labTempoLength", help: "ui.labTempoLengthHelp" },
  // 실험실 → 템포 ▸ 에 박자 두 배·반으로 바꾸기. 음 길이와 템포를 함께 바꿔 들리는 빠르기는 그대로 둔다. 승급하면 곡 → 템포 ▸ 로 옮긴다 (1.1.5, 설계_박자_두배_반.md)
  { id: "timeScale", label: "ui.labTimeScale", help: "ui.labTimeScaleHelp" },
  // 메뉴 항목 없이 탭 템포·마디선 끌기·템포 창·음 시작 맞추기가 범위 밖 템포를 음 길이로 풀고, 곡 검사에 끝값에 닿은 템포를 정보로 더한다
  { id: "tempoFold", label: "ui.labTempoFold", help: "ui.labTempoFoldHelp" },
  // 보기만: 메뉴 항목 없이 음량 레인(펼침)에 "원곡 세기" 단추가 생긴다 (원곡을 불러온 곡에서). 단추는 기본 끔
  { id: "loudnessGuide", label: "ui.labLoudnessGuide", help: "ui.labLoudnessGuideHelp" },
  // 실험실 메뉴의 게임 하위 메뉴: 곡의 게임 이름표를 바꾼다 (음은 움직이지 않고 글만 그 게임 모양으로 쓴다, 실행 취소 한 칸)
  { id: "gameProfile", label: "ui.labGameProfile", help: "ui.labGameProfileHelp" },
  // 실험실 → 가져오기·내보내기 ▸ "다른 곡 이어 붙이기…"로 연다 (다른 곡의 마디 구간을 이 곡의 고른 마디부터 모든 트랙째 붙이기)
  { id: "pasteAt", label: "ui.labPasteAt", help: "ui.labPasteAtHelp" },
  // 설정 → 재생 → 화면 싱크 보정 옆 단추. 딸깍에 맞춰 눌러 보정 숫자를 채운다 (곡은 바꾸지 않는다, 숫자 칸은 실험실을 꺼도 그대로)
  { id: "syncTap", label: "ui.labSyncTap", help: "ui.labSyncTapHelp" },
  // 실험실 → 가져오기·내보내기 ▸ "원곡 다듬기…", 원곡 줄의 [다듬기…], 음원을 두 개 이상 놓을 때 묻기. 원곡 파일 여러 개에서 구간을 골라 .wav 하나로 구워 원곡으로 쓴다 (곡은 바꾸지 않는다)
  { id: "referenceCut", label: "ui.labReferenceCut", help: "ui.labReferenceCutHelp" },
  // 실험실 → 가져오기·내보내기 ▸ "트랙별 WAV로 저장…", 트랙 메뉴, 믹서 탭. 트랙마다·악보마다 WAV를 하나씩 같은 배율로 굽는다 (곡은 바꾸지 않는다, 1.1.5, 설계_트랙별_WAV_저장.md)
  { id: "stemWav", label: "ui.labStemWav", help: "ui.labStemWavHelp" },
  // 메뉴 항목 없이 펜이 닿으면 펜 모드: 롤·타브에서 손가락은 화면 옮기기·확대만, 손바닥 터치 버림, 띄운 펜으로 미리 보기 (penMode.svelte.ts)
  { id: "penInput", label: "ui.labPenInput", help: "ui.labPenInputHelp" },
  // 보기만: 실험실 메뉴에서 켜고 끈다. 세 보기 위에 곡 전체를 줄여 그린 띠를 두고, 누르거나 끌어 보기를 옮긴다 (1.1.5, 설계_곡전체_미니맵.md)
  { id: "minimap", label: "ui.labMinimap", help: "ui.labMinimapHelp" },
  // 보기만: 실험실 메뉴에서 켜고 끈다. 세 보기의 음 바로 위(오선보는 보표 위)에 지금 울리는 화음 이름을 적는다 (1.1.5, 설계_화음이름_줄.md)
  { id: "chordRow", label: "ui.labChordRow", help: "ui.labChordRowHelp" },
  // 보기만: 실험실 메뉴와 오선보 머리줄에서 켜고 끈다. 만든 기록(짧게 끊기·꾸밈음·트릴·아르페지오)을 오선보와 타브에서 악보 기호로 그린다. 피아노롤은 실제 음 그대로 (1.1.5, 설계_악상기호_MusicXML_MIDI.md 7.2)
  { id: "noteSymbols", label: "ui.labNoteSymbols", help: "ui.labNoteSymbolsHelp" },
  // 메뉴 항목 없이 설정 → 저장, 지난 작업 목록 아래, 명령 찾기, 열기와 끌어다 놓기(.zip)에서 연다. 보기와 상관없는 창이다 (1.1.5, 설계_자동버전과_전체백업.md)
  { id: "fullBackup", label: "ui.labFullBackup", help: "ui.labFullBackupHelp" },
  // 메뉴 항목 없이 설정 → 저장에 설정 파일 묶음이 생기고, 명령 찾기에서도 찾는다. 세 보기와 상관없는 창이다 (1.1.5, 설계_설정_내보내기.md)
  { id: "settingsFile", label: "ui.labSettingsFile", help: "ui.labSettingsFileHelp" },
  // 실험실 → 합주 안내…, 살펴보기 칸의 곡 묶음, 명령 찾기, MML로 내보내기 창 위의 접는 띠. 세 보기에서 같은 창이다 (1.1.5, 설계_합주안내_카드와_공유링크.md)
  // 붙여넣은 직후와 공유받은 곡을 연 직후의 요약 알림도 이 기능에 든다 (1.1.5)
  { id: "ensembleCard", label: "ui.labEnsemble", help: "ui.labEnsembleHelp" },
  // MIDI 건반 녹음 줄에 구간만 녹음·반복 녹음이 생기고, 둘째 줄에서 여러 번 친 녹음 가운데 하나(또는 마디마다)를 선택한다. 세 보기 모두, 오선보는 치는 동안 음을 그리지 않는다 (1.1.5, 설계_건반녹음_여러번_고르기.md)
  { id: "recordTakes", label: "ui.labRecordTakes", help: "ui.labRecordTakesHelp" },
  // 실험실 → 가져오기·내보내기 ▸ 공유…, 명령 찾기, MML로 내보내기 창의 합주 안내 띠. 짧은 곡을 주소 하나에 담는다. 받는 화면은 실험실을 꺼도 뜬다
  // (승급하면 파일 메뉴로 옮긴다, 1.1.5, 설계_합주안내_카드와_공유링크.md)
  { id: "shareLink", label: "ui.labShare", help: "ui.shareHelp" },
] satisfies LabFeature[]).filter((f) => (PC_GAME_ON || f.id !== "gameProfile") && (PASTE_AT_ON || f.id !== "pasteAt"));

export const labs = $state({
  on: loadStored(LABS_KEY, (raw) => labsStart(raw, currentIsBeta())),
  /** 단추 이름 펼치기 (실험실을 켰을 때만 쓴다). 곡에는 아무것도 남기지 않는 화면 설정 */
  buttonNames: loadStored(BUTTON_NAMES_KEY, (raw) => raw === "1"),
  /** 소리 줄어듦 알림 (실험실을 켰을 때만 쓴다). 곡은 바꾸지 않고 검사 안내만 더한다 */
  fade: loadStored(FADE_KEY, (raw) => raw === "1"),
  /** 재생 중 고친 것 바로 듣기 (실험실을 켰을 때만 쓴다). 실험실을 켜면 처음부터 켜져 있고, 끈 것만 기억한다. 곡은 바꾸지 않고 재생만 따라간다 */
  liveEdit: loadStored(LIVE_EDIT_KEY, (raw) => raw !== "0"),
  /** 3MLE·마비꼬·MML@ 글을 열 때 어느 게임의 글로 읽을지 (게임 프로필 id, 실험실을 켰을 때만 쓴다). 없으면 기본 게임 */
  importGame: loadStored<string | undefined>(IMPORT_GAME_KEY, (raw) => raw ?? undefined),
});

/** 단추 이름 펼치기를 지금 쓰는지 */
export function buttonNamesOn(): boolean {
  return labs.on && labs.buttonNames;
}

export function setButtonNames(on: boolean): void {
  labs.buttonNames = on;
  saveStored(BUTTON_NAMES_KEY, on ? "1" : "0");
}

/** 소리 줄어듦 알림을 지금 쓰는지 */
export function fadeOn(): boolean {
  return labs.on && labs.fade;
}

/** 범위 밖 템포를 길이로 풀기를 지금 쓰는지 (실험실을 켜면 함께 켜진다. 곡은 넣는 순간에만 바뀌고 실행 취소 한 칸이다) */
export function tempoFoldOn(): boolean {
  return labs.on;
}

export function setFade(on: boolean): void {
  labs.fade = on;
  saveStored(FADE_KEY, on ? "1" : "0");
}

/** 재생 중 고친 것 바로 듣기를 지금 쓰는지 */
export function liveEditOn(): boolean {
  return labs.on && labs.liveEdit;
}

export function setLiveEdit(on: boolean): void {
  labs.liveEdit = on;
  saveStored(LIVE_EDIT_KEY, on ? "1" : "0");
}

/** 파일·MML@ 글을 읽을 게임 (실험실을 껐으면 기본 게임, undefined) */
export function importGameId(): string | undefined {
  return labs.on && PC_GAME_ON ? labs.importGame : undefined;
}

export function setImportGame(profileId: string): void {
  labs.importGame = profileId;
  saveStored(IMPORT_GAME_KEY, profileId);
}

export function setLabs(on: boolean): void {
  labs.on = on;
  saveStored(LABS_KEY, on ? "1" : "0");
}
