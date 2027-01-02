import { DEFAULT_PROFILE, songProfile, type GameProfile } from "@mmlce/core";
import { currentIsBeta, labsStart } from "./labsStart";
import { loadStored, saveStored } from "./persist";
import { scriptorOn } from "./scriptorGate.svelte";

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
 * PC 마비노기 게임 바꾸기를 보일지 (실험실 안에서만). 베타 판(-beta.N, -rc.N)에서만 켜고 정식판에서는 숨긴다 (EarlGreyPie 2026-12-30):
 * 값이 대부분 PC에서 잰 것이 아니라(GameProfile.pending) 베타에서 PC 연주자가 써 보고 확인한다. 끄면 실험실 목록·게임 ▸·새 곡과 불러올 때 게임 ▸·시작 화면 게임 스위치·편집 화면 게임 표시가 숨고,
 * 새 곡과 글은 늘 기본 게임이다 (newSongProfile). 이미 PC 게임으로 저장된 곡은 그 게임 그대로 열린다
 */
export const PC_GAME_ON: boolean = currentIsBeta();

/**
 * 다른 곡 이어 붙이기를 보일지 (실험실 안에서만). 1.1.0-beta.2에서는 숨겼다가(Codex 점검 지적이 이어짐) beta.3에서
 * 다시 설계해(원본 조각·끝 장부·약속 검사) 켠다. 끄면 실험실 목록·실험실 메뉴(가져오기·내보내기 ▸)·마디 번호 줄 메뉴·MML@ 붙여넣기 창의 단추가 모두 숨는다
 */
export const PASTE_AT_ON = true;

/**
 * 구글 드라이브에 저장·열기를 보일지 (1.1.5에 정식). 배포하는 곳에 로그인 함수(server/driveAuth.ts)와 비밀 값이 있어야 쓸 수 있으니,
 * 준비되지 않은 채 공개할 때는 끈다. 끄면 메뉴·명령 찾기에서 모두 숨는다
 */
export const DRIVE_ON = true;

/**
 * 드라이브 자동 이어 쓰기를 보일지 (1.1.5에 정식, DRIVE_ON도 켜야 한다). 기기마다 설정 → 저장에서 켜며 처음 값은 끔이다 (EarlGreyPie 2027-01-01).
 * 끄면 메뉴·설정·상태줄·명령 찾기에서 모두 숨고 코드도 불러오지 않는다
 */
export const DRIVE_AUTO_ON = true;

/**
 * 1.1.0에서도 실험실에 남는 기능 (EarlGreyPie 2026-12-22 확정, 설계 "1.1.0 실험실 정식 승급 목록").
 * 나머지 39개(고스트 노트·오선보·명령 찾기·곡 버전 …)는 1.1.0에 정식이 되어 이 목록과 labs.on 막음에서 빠졌다.
 * 실측값·실기 확인이 남았거나 더 써 봐야 하는 것만 여기 남긴다. gameProfile은 1.1.5-beta.9부터 베타 판에서만 보인다 (PC_GAME_ON)
 * 1.1.5에는 전체 백업, 설정 내보내기·가져오기, 트랙별 WAV로 저장, 곡 전체 미니맵(EarlGreyPie 2026-12-26), 구글 드라이브 저장과 자동 이어 쓰기(EarlGreyPie 2027-01-01)가 정식이 되었다
 */
export type LabFeatureId = "midiOut" | "pedal" | "lengthFit" | "chordStart" | "accomp" | "reharm" | "midiBudget" | "mergeTarget" | "mergeJoin" | "bookPeople" | "fitTrim" | "fitPlan" | "instrumentKey" | "looseLength" | "reverb" | "videoBars" | "transcribe" | "songFix" | "tempoLength" | "timeScale" | "scorePrint" | "tempoFit" | "tempoFold" | "volumeFit" | "loudnessGuide" | "gameProfile" | "gameMove" | "pasteAt" | "syncTap" | "referenceCut" | "sectionOrder" | "similarSpans" | "phraseBank" | "drumPattern" | "penInput" | "beatGrid" | "chordRow" | "noteSymbols" | "drumStaff" | "drumNames" | "keyNames" | "scoreParts" | "staffClef" | "staffPolish" | "staffClick" | "ensembleCard" | "duoPlay" | "keySuggest" | "recordTakes" | "tapEntry" | "shareLink" | "keepPitch" | "soundMap" | "gpImport" | "cutMarker";

export interface LabFeature {
  readonly id: LabFeatureId;
  /** 메뉴·설정에 쓰는 이름과 설명 문구 키 */
  readonly label: "ui.trackClef" | "ui.midiOut" | "ui.labPedal" | "ui.lengthFit" | "ui.labChordStart" | "ui.labAccomp" | "ui.labReharm" | "ui.labMidiBudget" | "ui.labMergeTarget" | "ui.labMergeJoin" | "ui.labBookPeople" | "ui.labFitTrim" | "ui.labFitPlan" | "ui.instrumentKey" | "ui.labLooseLength" | "ui.labReverb" | "ui.labVideoBars" | "ui.labTranscribe" | "ui.labSongFix" | "ui.labTempoLength" | "ui.labTimeScale" | "ui.print" | "ui.tempoFit" | "ui.volumeFit" | "ui.labTempoFold" | "ui.labLoudnessGuide" | "ui.labGameProfile" | "ui.gameMove" | "ui.labPasteAt" | "ui.labSyncTap" | "ui.labReferenceCut" | "ui.labSectionOrder" | "ui.labSimilarSpans" | "ui.labPhraseBank" | "ui.labDrumPattern" | "ui.labPenInput" | "ui.labBeatGrid" | "ui.labChordRow" | "ui.labNoteSymbols" | "ui.labDrumStaff" | "ui.labDrumNames" | "ui.labKeyNames" | "ui.labScoreParts" | "ui.labStaffPolish" | "ui.labStaffClick" | "ui.labEnsemble" | "ui.duoPlay" | "ui.labKeySuggest" | "ui.labRecordTakes" | "ui.tapEntry" | "ui.labShare" | "ui.keepPitch" | "ui.soundMap" | "ui.labGpImport" | "ui.labCutMarker";
  readonly help: "ui.labStaffClefHelp" | "ui.labMidiOutHelp" | "ui.labPedalHelp" | "ui.labLengthFitHelp" | "ui.labLengthFitHelpScriptor" | "ui.labChordStartHelp" | "ui.labAccompHelp" | "ui.labReharmHelp" | "ui.labMidiBudgetHelp" | "ui.labMergeTargetHelp" | "ui.labMergeJoinHelp" | "ui.labBookPeopleHelp" | "ui.labFitTrimHelp" | "ui.labFitPlanHelp" | "ui.labInstrumentKeyHelp" | "ui.labLooseLengthHelp" | "ui.labReverbHelp" | "ui.labVideoBarsHelp" | "ui.labTranscribeHelp" | "ui.labTranscribeHelpScriptor" | "ui.labSongFixHelp" | "ui.labTempoLengthHelp" | "ui.labTimeScaleHelp" | "ui.labPrintHelp" | "ui.labTempoFitHelp" | "ui.labVolumeFitHelp" | "ui.labTempoFoldHelp" | "ui.labLoudnessGuideHelp" | "ui.labGameProfileHelp" | "ui.labGameMoveHelp" | "ui.labPasteAtHelp" | "ui.labSyncTapHelp" | "ui.labReferenceCutHelp" | "ui.labSectionOrderHelp" | "ui.labSimilarSpansHelp" | "ui.labPhraseBankHelp" | "ui.labDrumPatternHelp" | "ui.labPenInputHelp" | "ui.labBeatGridHelp" | "ui.labChordRowHelp" | "ui.labNoteSymbolsHelp" | "ui.labDrumStaffHelp" | "ui.labDrumNamesHelp" | "ui.labKeyNamesHelp" | "ui.labScorePartsHelp" | "ui.labStaffPolishHelp" | "ui.labStaffClickHelp" | "ui.labEnsembleHelp" | "ui.labDuoPlayHelp" | "ui.labKeySuggestHelp" | "ui.labRecordTakesHelp" | "ui.tapEntryHelp" | "ui.shareHelp" | "ui.labKeepPitchHelp" | "ui.labSoundMapHelp" | "ui.labGpImportHelp" | "ui.labCutMarkerHelp";
}

/** 실험실 기능 목록 (메뉴와 설정 설명이 이 순서를 따른다) */
export const LAB_FEATURES: readonly LabFeature[] = ([
  // 이미 있는 음에 나중에 서스테인 페달(타브는 울리게 두기)을 건다. 범위·떼는 자리·늘일 음·트랙을 고르고 만든 기록에 남는다 (beta.9)
  { id: "pedal", label: "ui.labPedal", help: "ui.labPedalHelp" },
  // 실험실 → 주법·꾸밈 ▸ 원곡에 길이 맞추기. 원곡을 다시 받아 적어 음 길이와 페달 구간만 가져온다 (PC의 Basic Scriptor). 음에 보관된 길이가 있으면 어느 기기에서나 쓴다.
  // 같은 스위치가 Basic Scriptor MIDI를 가져올 때 음마다 손 길이와 페달 울림을 보관하게 한다 (1.2.0, 설계_원곡에_길이_맞추기.md)
  {
    id: "lengthFit",
    label: "ui.lengthFit",
    get help() {
      return scriptorOn() ? ("ui.labLengthFitHelpScriptor" as const) : ("ui.labLengthFitHelp" as const);
    },
  },
  // 실험실 → 주법·꾸밈 ▸ 화음 반주 넣기 (beta.10). 멜로디를 보고 칸마다 화음을 골라 새 트랙에 반주를 깐다 (세 보기 같은 창, 만든 기록에 남아 되돌리기·다시 고치기)
  { id: "chordStart", label: "ui.labChordStart", help: "ui.labChordStartHelp" },
  { id: "accomp", label: "ui.labAccomp", help: "ui.labAccompHelp" },
  { id: "reharm", label: "ui.labReharm", help: "ui.labReharmHelp" },
  // 메뉴 항목 없이 MIDI·MusicXML 가져오기 창의 "곡 전체 화음" 옆에 나누는 법(새 방식·예전 방식), 빠지는 음 칸, 빼도 됨·빼도 괜찮은 악기 권유가 생긴다 (beta.12)
  { id: "midiBudget", label: "ui.labMidiBudget", help: "ui.labMidiBudgetHelp" },
  // 메뉴 항목 없이 MIDI 가져오기 창에 템포 받는 방식(오차 묶기)과 격자 "박마다 고르기"가 생긴다. Basic Scriptor 마디별 템포 파일(kind=variable, bars=beats)은
  // 처음부터 둘 다 켜고 연다. 실험실 메뉴에 연주 시각·마디선 고치기 항목. 끄면 가져오기는 전과 한 글자도 다르지 않다 (beta.13, 설계_마디별템포_격자맞추기.md)
  { id: "beatGrid", label: "ui.labBeatGrid", help: "ui.labBeatGridHelp" },
  // 메뉴 항목 없이 글자 수 맞추기 → 화음 병합 칸 위쪽에 목표 트랙 수가 생긴다. 수를 선택하면 비울 트랙 조합을 찾아 역할 표를 채운다 (1.1.5, 설계 "악보책 인원 고르기와 병합 목표 트랙 수")
  { id: "mergeTarget", label: "ui.labMergeTarget", help: "ui.labMergeTargetHelp" },
  // 메뉴 항목 없이 글자 수 맞추기 → 화음 병합 칸의 트랙 묶음에 "악보 2개, 12트랙" 묶음이 생긴다. 모든 트랙을 함께 줄여 첫 악보 하나로 만들고, 조합 목록은 "병합 계획"이 된다
  // (1.1.5, 설계 "같은 악기 악보 여러 개를 하나로 병합하기")
  { id: "mergeJoin", label: "ui.labMergeJoin", help: "ui.labMergeJoinHelp" },
  // 메뉴 항목 없이 글자 수 맞추기 → 악보책 나누기 칸 맨 위에 "혼자 2권", "둘이 1권" 카드가 생긴다. 한 악보를 여러 명이 나눠 치는 게임(모바일)에서만 (1.1.5, 같은 설계)
  { id: "bookPeople", label: "ui.labBookPeople", help: "ui.labBookPeopleHelp" },
  // 실험실 → 한 장으로 줄이기와 그 창의 마지막 칸. 분산을 해도 한도를 넘는 트랙에서 소리를 가장 덜 해치는 음부터 줄이거나 뺀다. 모바일 규칙에서만 (1.1.5, 설계 "한 장으로 줄이기")
  { id: "fitTrim", label: "ui.labFitTrim", help: "ui.labFitTrimHelp" },
  // 실험실 → 곡 전체 계획과 글자 수 맞추기 창의 첫 칸. 곡 전체 트랙 수 목표에 맞게 병합, 분산, 음 빼기를 악기마다 정해 한 번에 적용한다. 모바일 규칙에서만 (1.1.5, 설계 "곡 전체 계획")
  { id: "fitPlan", label: "ui.labFitPlan", help: "ui.labFitPlanHelp" },
  // 실험실 → 악기와 조 비교…, 명령 찾기. 조 13줄과 악보마다의 악기를 비교하고 한 번에 적용한다 (실행 취소 한 칸). 창 하나라 세 보기에서 같다
  // (승급하면 곡 → 조옮김 아래로 옮긴다, 1.1.5, 설계 "악기와 조 비교")
  { id: "instrumentKey", label: "ui.instrumentKey", help: "ui.labInstrumentKeyHelp" },
  // 편집할 때 1/64보다 짧은 조각을 막지 않고 알리기만 한다 (격자 1/128·1/96, 롤·타브·오선보 표시, 실험실 → 고르기·고치기 ▸ 게임 밖 길이). 게임에 넣는 글은 실험실과 상관없이 내보내기에서 고치게 한다 (beta.13)
  { id: "looseLength", label: "ui.labLooseLength", help: "ui.labLooseLengthHelp" },
  { id: "reverb", label: "ui.labReverb", help: "ui.labReverbHelp" },
  { id: "videoBars", label: "ui.labVideoBars", help: "ui.labVideoBarsHelp" },
  // 곡 없이도 쓴다: 받아 적은 음은 MIDI 불러오기 창으로 새 곡이 된다 (모든 기기는 브라우저 안 basic-pitch, 열쇠가 있으면(scriptorOn) PC는 Basic Scriptor도)
  {
    id: "transcribe",
    label: "ui.labTranscribe",
    // 열쇠는 앱이 뜬 뒤에 검증되고 실행 중에도 바뀐다: 읽을 때마다 정한다
    get help() {
      return scriptorOn() ? ("ui.labTranscribeHelpScriptor" as const) : ("ui.labTranscribeHelp" as const);
    },
  },
  // 실험실 → 고르기·고치기 ▸ 곡 교정과 곡 검사 패널 맨 아래 단추. 기존 찾기·고치기를 범위째 모아 한 번에 건다 (song-fix.ts, 실행 취소 한 칸)
  { id: "songFix", label: "ui.labSongFix", help: "ui.labSongFixHelp" },
  // 실험실 → 템포 ▸ 에 템포를 음 길이로 바꾸기. 고른 구간의 템포를 펴고 음 자리·길이를 다시 쓴다 (실행 취소 한 칸)
  { id: "tempoLength", label: "ui.labTempoLength", help: "ui.labTempoLengthHelp" },
  // 실험실 → 템포 ▸ 에 박자 두 배·반으로 바꾸기. 음 길이와 템포를 함께 바꿔 들리는 빠르기는 그대로 둔다. 승급하면 곡 → 템포 ▸ 로 옮긴다 (1.1.5, 설계_박자_두배_반.md)
  { id: "timeScale", label: "ui.labTimeScale", help: "ui.labTimeScaleHelp" },
  // 실험실 → 템포 ▸ 원곡에 템포 맞추기와 음 시작 맞추기 창의 단추. 원곡 대조가 찾은 어긋남을 마디 템포로 바꿔 넣는다. 승급하면 곡 → 템포 ▸ 로 옮긴다 (1.1.5, 설계_원곡에_템포_볼륨_맞추기.md)
  { id: "tempoFit", label: "ui.tempoFit", help: "ui.labTempoFitHelp" },
  // 메뉴 항목 없이 원곡 대조 셈여림 창의 표 위에 "모두 맞추기…" 단추가 생긴다. 칸마다 나온 차이를 v로 한 번에 옮긴다 (1.1.5, 같은 설계)
  { id: "volumeFit", label: "ui.volumeFit", help: "ui.labVolumeFitHelp" },
  // 메뉴 항목 없이 탭 템포·마디선 끌기·템포 창·음 시작 맞추기가 범위 밖 템포를 음 길이로 풀고, 곡 검사에 끝값에 닿은 템포를 정보로 더한다
  { id: "tempoFold", label: "ui.labTempoFold", help: "ui.labTempoFoldHelp" },
  // 보기만: 메뉴 항목 없이 음량 레인(펼침)에 "원곡 세기" 단추가 생긴다 (원곡을 불러온 곡에서). 단추는 기본 끔
  { id: "loudnessGuide", label: "ui.labLoudnessGuide", help: "ui.labLoudnessGuideHelp" },
  // 실험실 메뉴의 게임 하위 메뉴: 곡의 게임 이름표를 바꾼다 (음은 움직이지 않고 글만 그 게임 모양으로 쓴다, 실행 취소 한 칸)
  { id: "gameProfile", label: "ui.labGameProfile", help: "ui.labGameProfileHelp" },
  // 실험실 → 게임 ▸ "다른 게임용으로 옮기기…", 제목 옆 게임 표시, 게임을 바꾼 뒤 안내 줄, 곡 검사 줄, 명령 찾기. 세 보기에서 같은 창이다
  // (1.1.5, 설계_다른게임용으로_옮기기.md)
  { id: "gameMove", label: "ui.gameMove", help: "ui.labGameMoveHelp" },
  // 실험실 → 가져오기·내보내기 ▸ "다른 곡 이어 붙이기…"로 연다 (다른 곡의 마디 구간을 이 곡의 고른 마디부터 모든 트랙째 붙이기)
  { id: "pasteAt", label: "ui.labPasteAt", help: "ui.labPasteAtHelp" },
  // 설정 → 재생 → 화면 싱크 보정 옆 단추. 딸깍에 맞춰 눌러 보정 숫자를 채운다 (곡은 바꾸지 않는다, 숫자 칸은 실험실을 꺼도 그대로)
  { id: "syncTap", label: "ui.labSyncTap", help: "ui.labSyncTapHelp" },
  // 실험실 → 가져오기·내보내기 ▸ "원곡 다듬기…", 원곡 줄의 [다듬기…], 음원을 두 개 이상 놓을 때 묻기. 원곡 파일 여러 개에서 구간을 골라 .wav 하나로 구워 원곡으로 쓴다 (곡은 바꾸지 않는다)
  { id: "referenceCut", label: "ui.labReferenceCut", help: "ui.labReferenceCutHelp" },
  // 실험실 → 구간 순서 바꾸기…, 마커 목록 창의 [순서 바꾸기…], 명령 찾기. 구간을 옮기거나 빼거나 한 번 더 넣은 새 순서를 새 곡으로 연다 (지금 곡은 바꾸지 않는다). 세 보기에서 같은 창이다
  // (승급하면 곡 → 마디·박자 ▸ 구간 복제 아래로 옮긴다, 1.1.5, 설계_구간_순서_바꾸기.md)
  { id: "sectionOrder", label: "ui.labSectionOrder", help: "ui.labSectionOrderHelp" },
  // 실험실 → 선택·고치기 ▸ "비슷한 구간 찾기…"와 명령 찾기. 원본과 같거나 비슷한 곳을 같은 트랙에서 찾아 선택한 곳에 한 번 옮긴다. 세 보기에서 같은 패널, 같은 표시다
  // (승급하면 편집 메뉴로 옮긴다, 1.1.5, 설계_비슷한_구간_함께_고치기.md)
  { id: "similarSpans", label: "ui.labSimilarSpans", help: "ui.labSimilarSpansHelp" },
  // 실험실 → 선택·고치기 ▸ "악구로 담기…", "악구 보관함…"과 명령 찾기. 자주 쓰는 대목을 이름을 붙여 담아 두고 다른 곡의 커서 자리에 넣는다. 세 보기에서 같은 패널, 같은 표시다
  // (승급하면 편집 메뉴의 붙여넣기 묶음 아래로 옮긴다, 1.1.5, 설계_악구_보관함.md)
  { id: "phraseBank", label: "ui.labPhraseBank", help: "ui.labPhraseBankHelp" },
  // 실험실 → 주법·꾸밈 ▸ "드럼 무늬 넣기…"와 명령 찾기. 줄마다 칸을 켜서 만든 1마디나 2마디 무늬를 커서의 마디부터 되풀이해 넣는다. 세 보기에서 같은 패널, 같은 표시다
  // (승급하면 도구 메뉴의 화음 반주 넣기 아래로 옮긴다, 1.1.5, 설계_드럼_무늬_넣기.md)
  { id: "drumPattern", label: "ui.labDrumPattern", help: "ui.labDrumPatternHelp" },
  // 메뉴 항목 없이 펜이 닿으면 펜 모드: 롤·타브에서 손가락은 화면 옮기기·확대만, 손바닥 터치 버림, 띄운 펜으로 미리 보기 (penMode.svelte.ts)
  { id: "penInput", label: "ui.labPenInput", help: "ui.labPenInputHelp" },
  // 보기만: 실험실 메뉴에서 켜고 끈다. 세 보기의 음 바로 위(오선보는 보표 위)에 지금 울리는 화음 이름을 적는다 (1.1.5, 설계_화음이름_줄.md)
  { id: "chordRow", label: "ui.labChordRow", help: "ui.labChordRowHelp" },
  // 보기만: 실험실 메뉴와 오선보 머리줄에서 켜고 끈다. 만든 기록(짧게 끊기·꾸밈음·트릴·아르페지오)을 오선보와 타브에서 악보 기호로 그린다. 피아노롤은 실제 음 그대로 (1.1.5, 설계_악상기호_MusicXML_MIDI.md 7.2)
  { id: "noteSymbols", label: "ui.labNoteSymbols", help: "ui.labNoteSymbolsHelp" },
  // 보기만: 실험실 메뉴에서 켜고 끈다. 오선보(와 인쇄, MusicXML)에서 큰북·심벌즈 트랙을 한 단에 모아 드럼 악보 자리와 머리로 그린다. 악보 표기라 피아노롤과 타브는 그대로다 (설계_오선보_드럼보_보기.md)
  { id: "drumStaff", label: "ui.labDrumStaff", help: "ui.labDrumStaffHelp" },
  // 보기만: 실험실 메뉴에서 켜고 끈다. 마비노기의 드럼 트랙을 선택하면 피아노롤 건반에 소리 이름을 적고 소리 없는 줄을 흐리게 한다. 타브에는 건반이 없고 오선보는 드럼보가 구분하므로 피아노롤에만 뜻이 있다
  { id: "drumNames", label: "ui.labDrumNames", help: "ui.labDrumNamesHelp" },
  // 보기만: 실험실 메뉴에서 켜고 끈다. 오선보(와 인쇄, MusicXML)에서 조 밖 음의 이름과 임시표를 조표와 다음 음에 맞춘다. 피아노롤과 타브에는 임시표가 없어 오선보에만 뜻이 있다
  { id: "keyNames", label: "ui.labKeyNames", help: "ui.labKeyNamesHelp" },
  // 실험실 → 오선보 표기 ▸, 도구 줄 ⋯, 명령 찾기 (이름 바꾸기는 Alt+J). 임시표 이름을 직접 바꾸고 구간에 8va·8vb를 붙인다. 음에 적어 .mme에 남고 소리와 MML은 그대로다.
  // 세 보기에서 같은 명령이고, 피아노롤과 타브에는 임시표와 꺾쇠가 없어 오선보(와 인쇄, MusicXML)에만 보인다
  { id: "staffPolish", label: "ui.labStaffPolish", help: "ui.labStaffPolishHelp" },
  // 메뉴 항목 없이 오선보의 음 넣기 동안: 마우스와 펜으로 빈 오선을 누르면 음을 넣는다 (손가락은 전처럼 커서만). 놓일 음 미리 보기는 오선보, 피아노롤(펜 도구)에 같은 뜻으로 뜬다. 타브는 누를 칸 네모가 원래 있다
  { id: "staffClick", label: "ui.labStaffClick", help: "ui.labStaffClickHelp" },
  // 보기만: 피아노롤과 오선보의 레이어에 "파트"(같은 악보에서 같은 악기)가 생기고, 인쇄 창에서 파트마다 따로 인쇄한다. 타브는 원래 악보 하나를 보여 주므로 화면은 그대로고 인쇄만 나뉜다
  // 실험실 → 표시 ▸ 에서 현악기를 한 단에 모으기와 소리 나는 높이로 적기를 켜고 끈다 (설계_오선보_파트보.md)
  { id: "scoreParts", label: "ui.labScoreParts", help: "ui.labScorePartsHelp" },
  // 트랙 메뉴(트랙 목록과 아래 트랙 줄의 ⋮, 오른쪽 클릭)에 "오선보 음자리표…"가 생긴다. 곡에 저장되고 오선보, 인쇄, MusicXML이 따른다. 악기마다 관례대로 쓰는 음자리표(첼로는 낮은음자리표)도 이 기능에 든다
  // 피아노롤과 타브에는 음자리표가 없어 오선보에만 뜻이 있다
  { id: "staffClef", label: "ui.trackClef", help: "ui.labStaffClefHelp" },
  // 실험실 → 합주 안내…, 살펴보기 칸의 곡 묶음, 명령 찾기, MML로 내보내기 창 위의 접는 띠. 세 보기에서 같은 창이다 (1.1.5, 설계_합주안내_카드와_공유링크.md)
  // 붙여넣은 직후와 공유받은 곡을 연 직후의 요약 알림도 이 기능에 든다 (1.1.5)
  { id: "ensembleCard", label: "ui.labEnsemble", help: "ui.labEnsembleHelp" },
  // 실험실 → 가져오기·내보내기 ▸ 둘이 나눠 연주(선택한 트랙의 악보), MML로 내보내기 창, 악보책 연주 방법, 명령 찾기. 악보마다 켜고 .mme에 남는다. 악보를 나눠 맡는 게임(모바일)에서만
  // (승급하면 곡 메뉴로 옮긴다, 1.1.5, 설계 "둘이 나눠 연주 (3+3)")
  { id: "duoPlay", label: "ui.duoPlay", help: "ui.labDuoPlayHelp" },
  // 조표 없는 곡을 받아 적거나 MIDI로 연 직후의 알림, 조표 창과 도구 줄 조표 칸의 추천 줄, 실험실 → 선택·고치기 ▸ 조표 제안 받기…, 명령 찾기. 세 보기에서 같다. 누를 때만 넣는다
  // (승급하면 곡 → 한꺼번에 바꾸기 ▸ 로 옮긴다, 1.2.0, 설계_조표_제안.md)
  { id: "keySuggest", label: "ui.labKeySuggest", help: "ui.labKeySuggestHelp" },
  // MIDI 건반 녹음 줄에 구간만 녹음·반복 녹음이 생기고, 둘째 줄에서 여러 번 친 녹음 가운데 하나(또는 마디마다)를 선택한다. 세 보기 모두, 오선보는 치는 동안 음을 그리지 않는다 (1.1.5, 설계_건반녹음_여러번_고르기.md)
  { id: "recordTakes", label: "ui.labRecordTakes", help: "ui.labRecordTakesHelp" },
  // 실험실 → 두드려 넣기…, 명령 찾기. 곡(또는 원곡)을 들으며 F·J 키나 화면 아래 판을 두드린 리듬대로 음을 넣고, 높이는 높이만 다시 넣기로 채운다.
  // 세 보기에서 같고, 높이만 다시 넣기도 이 기능과 함께 피아노롤·타브에서 켜진다 (승급하면 도구 메뉴의 MIDI 건반 녹음 아래로, 1.1.5, 설계_두드려_음_넣기.md)
  { id: "tapEntry", label: "ui.tapEntry", help: "ui.tapEntryHelp" },
  // 실험실 → 인쇄…, Ctrl+P, 명령 찾기. 오선보·타브·화음 이름을 A4에 쪽으로 나눠 브라우저 인쇄로 넘긴다. 세 보기에서 같은 창이고 처음 값만 여는 보기를 따른다
  // (승급하면 파일 메뉴로 옮긴다, 1.1.5, 설계 "악보 인쇄와 PDF")
  { id: "scorePrint", label: "ui.print", help: "ui.labPrintHelp" },
  // 실험실 → 가져오기·내보내기 ▸ 공유…, 명령 찾기, MML로 내보내기 창의 합주 안내 띠. 짧은 곡을 주소 하나에 담는다. 받는 화면은 실험실을 꺼도 뜬다
  // (승급하면 파일 메뉴로 옮긴다, 1.1.5, 설계_합주안내_카드와_공유링크.md)
  { id: "shareLink", label: "ui.labShare", help: "ui.shareHelp" },
  // 메뉴 항목 없이 악보 열기, 시작 화면, 끌어다 놓기, 설치한 앱의 파일 열기가 기타 프로 파일(.gp3·.gp4·.gp5·.gpx·.gp)을 받는다. 실험실을 끄면 열지 않고 알린다
  // (읽는 기능은 처음 열 때 받는다. 1.1.5, 설계_기타프로_파일_가져오기.md)
  { id: "gpImport", label: "ui.labGpImport", help: "ui.labGpImportHelp" },
  // 메뉴 항목 없이 재생 버튼 옆 메뉴에 "원곡 음높이 지키기"가, 원곡 줄에 음높이(반음·센트)가 생긴다. 듣기만 바뀌고 곡은 그대로다. 탭 템포 줄이 열려 있으면 쉰다
  // (1.1.5, 설계_느린재생_소리지도.md 4장)
  { id: "keepPitch", label: "ui.keepPitch", help: "ui.labKeepPitchHelp" },
  // 실험실 → 가져오기·내보내기 ▸ MIDI 출력…, 명령 찾기, 상태줄, 악기와 소리 창의 다른 소리로 듣기 → 외부 MIDI. 고른 트랙의 연주를 신디사이저나 PC의 가상 악기로 보낸다.
  // 듣기만 바뀌고 곡은 그대로다. 트랙에 거는 설정이라 세 보기에서 같다 (승급하면 도구 메뉴의 MIDI 건반 연결 옆으로, 1.1.5, 설계_MIDI출력과_드럼키트_듣기.md 4장)
  { id: "midiOut", label: "ui.midiOut", help: "ui.labMidiOutHelp" },
  // 메뉴 항목 없이 원곡 줄에 "소리 지도" 버튼이 생긴다. 피아노롤 음 뒤에만 그리고, 타브·오선보는 피아노롤을 나란히 여는 안내를 보인다. 켤 때만 계산하고 곡은 그대로다
  // (1.1.5, 설계_느린재생_소리지도.md 5장)
  { id: "soundMap", label: "ui.soundMap", help: "ui.labSoundMapHelp" },
  // 템포·박자·마커 창의 "여기서 악보책 나누기", 곡 → 글자 수 맞추기 ▸ 커서 자리에서 악보책 나누기(Alt+Shift+M), 마커 목록의 가위 버튼, 악보책 나누기 창의 고정.
  // 세 보기에서 같고 곡에 저장된다. 실험실을 꺼도 곡에 있는 나눌 자리 마커는 지킨다 (1.1.5, 설계_악보책_나눌자리_마커.md)
  { id: "cutMarker", label: "ui.labCutMarker", help: "ui.labCutMarkerHelp" },
] satisfies LabFeature[]).filter((f) => (PC_GAME_ON || (f.id !== "gameProfile" && f.id !== "gameMove")) && (PASTE_AT_ON || f.id !== "pasteAt"));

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

/** 게임을 고르는 화면(시작 화면 스위치, 편집 화면 게임 표시, 목록의 이름표, 게임마다 강조색)을 보일지 */
export function gameChoiceOn(): boolean {
  return labs.on && PC_GAME_ON;
}

/**
 * 새로 생기는 곡의 게임. 새 악보, 화음으로 시작, 템플릿, 3MLE·마비꼬·MML@ 글, MIDI·MusicXML·기타 프로 가져오기가 모두 이 값 하나로 정한다.
 * 시작 화면의 스위치와 실험실 메뉴가 바꾸는 저장 값이며, 열려 있던 곡의 게임은 따르지 않는다. 보이지 않을 때(gameChoiceOn)와 모르는 값이면 기본 게임.
 * 저장된 곡(.mme, 지난 작업, 공유 링크, 예제)은 자기 게임 그대로 열리므로 이 값을 보지 않는다
 */
export function newSongProfile(): GameProfile {
  return songProfile({ meta: { profileId: (gameChoiceOn() ? labs.importGame : undefined) ?? DEFAULT_PROFILE.id } });
}

export function setImportGame(profileId: string): void {
  labs.importGame = profileId;
  saveStored(IMPORT_GAME_KEY, profileId);
}

export function setLabs(on: boolean): void {
  labs.on = on;
  saveStored(LABS_KEY, on ? "1" : "0");
}
