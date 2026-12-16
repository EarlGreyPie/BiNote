import { BASIC_SCRIPTOR_ON } from "./basicScriptor";
import { currentIsBeta, labsStart } from "./labsStart";
import { loadStored, saveStored } from "./persist";
import { rollRecordShown } from "./rollRecord";

/**
 * 실험실: 정식판 전에 먼저 써 보는 기능을 모아 두는 곳 (설정 → 실험실). 정식판은 기본 끔, 베타 페이지 판(-beta.N, -rc.N)은 기본 켬이고 직접 끈 선택은 기억한다 (labsStart).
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
 * PC 마비노기 게임 바꾸기를 보일지 (실험실 안에서만). 1.1.0-beta.1에서는 껐고, beta.2에서 다시 설계해 켰다가
 * Codex 점검에서 PC 틱 지적이 이어져(6번) beta.2에서도 숨긴다. 곡은 늘 정확한 분수로 두고 PC 틱 모양은
 * 글을 쓸 때만 계산한다 (core/game-view.ts). beta.3에서 다시 설계해(원문 셈 표시·게임 바꾸기는 이름표만·글 고치기 문
 * 하나 readEdit·게임 모양 곡 toGame·편집마다 굳음 검사) 다시 켠다
 */
export const PC_GAME_ON = true;

/**
 * 다른 곡 이어 붙이기를 보일지 (실험실 안에서만). 1.1.0-beta.2에서는 숨겼다가(Codex 점검 지적이 이어짐) beta.3에서
 * 다시 설계해(원본 조각·끝 장부·약속 검사) 켠다. 끄면 실험실 목록·실험실 메뉴(가져오기·내보내기 ▸)·마디 번호 줄 메뉴·MML@ 붙여넣기 창의 단추가 모두 숨는다
 */
export const PASTE_AT_ON = true;

export type LabFeatureId = "ghost" | "harmonic" | "reverb" | "videoBars" | "arpFold" | "loudness" | "staff" | "musicXml" | "transcribe" | "noteDrop" | "tempoSnap" | "tempoLength" | "tempoFold" | "memo" | "loudnessGuide" | "gameProfile" | "notePick" | "noteSnap" | "mergeListen" | "exportSlots" | "gate" | "tieShape" | "keyMode" | "pasteAt" | "rollRecord" | "syncTap" | "fermata" | "tempoList" | "referenceCut" | "penInput" | "modernTheme" | "commandFind" | "versions" | "templates" | "bend" | "newLayout" | "sectionCopy" | "markerList" | "legato" | "pedal" | "playPicked" | "volumeScatter" | "listenMix" | "recordScene" | "scoreColors" | "lengthSet" | "mixerTab" | "pickup" | "examples" | "keymapPresets" | "songFix" | "modelBand" | "listenVoice" | "accomp";

/** 고른 음을 바꾸는 창(LabNoteDialog)으로 여는 기능. 나머지는 저마다 메뉴·창이 있다 (새 기능이 이 창으로 잘못 열리지 않게 이름으로 적는다) */
export type NoteLabId = "ghost" | "harmonic";
export const isNoteLab = (id: LabFeatureId): id is NoteLabId => id === "ghost" || id === "harmonic";

export interface LabFeature {
  readonly id: LabFeatureId;
  /** 메뉴·설정에 쓰는 이름과 설명 문구 키 */
  readonly label: "ui.labGhost" | "ui.labHarmonic" | "ui.labReverb" | "ui.labMidiRecord" | "ui.labVideoBars" | "ui.labArpFold" | "ui.labLoudness" | "ui.labStaff" | "ui.labMusicXml" | "ui.labTranscribe" | "ui.labNoteDrop" | "ui.labTempoSnap" | "ui.labTempoLength" | "ui.labTempoFold" | "ui.labMemo" | "ui.labLoudnessGuide" | "ui.labGameProfile" | "ui.pickNotes" | "ui.snapNotes" | "ui.labMergeListen" | "ui.labExportSlots" | "ui.labGate" | "ui.labTieShape" | "ui.labKeyMode" | "ui.labPasteAt" | "ui.rollRecord" | "ui.labSyncTap" | "ui.labFermata" | "ui.labTempoList" | "ui.labReferenceCut" | "ui.labPenInput" | "ui.labModernTheme" | "ui.labCommandFind" | "ui.labVersions" | "ui.labTemplates" | "ui.labBend" | "ui.labNewLayout" | "ui.labSectionCopy" | "ui.labMarkerList" | "ui.labLegato" | "ui.labPedal" | "ui.labPlayPicked" | "ui.labVolumeScatter" | "ui.labListenMix" | "ui.labRecordScene" | "ui.labScoreColors" | "ui.labLengthSet" | "ui.labMixerTab" | "ui.labPickup" | "ui.labExamples" | "ui.labKeymapPresets" | "ui.labSongFix" | "ui.labModelBand" | "ui.labListenVoice" | "ui.labAccomp";
  readonly help: "ui.labTranscribeHelpScriptor" | "ui.labGhostHelp" | "ui.labHarmonicHelp" | "ui.labReverbHelp" | "ui.labMidiRecordHelp" | "ui.labVideoBarsHelp" | "ui.labArpFoldHelp" | "ui.labLoudnessHelp" | "ui.labStaffHelp" | "ui.labMusicXmlHelp" | "ui.labTranscribeHelp" | "ui.labNoteDropHelp" | "ui.labTempoSnapHelp" | "ui.labTempoLengthHelp" | "ui.labTempoFoldHelp" | "ui.labMemoHelp" | "ui.labLoudnessGuideHelp" | "ui.labGameProfileHelp" | "ui.labPickNotesHelp" | "ui.labSnapNotesHelp" | "ui.labMergeListenHelp" | "ui.labExportSlotsHelp" | "ui.labGateHelp" | "ui.labTieShapeHelp" | "ui.labKeyModeHelp" | "ui.labPasteAtHelp" | "ui.labRollRecordHelp" | "ui.labSyncTapHelp" | "ui.labFermataHelp" | "ui.labTempoListHelp" | "ui.labReferenceCutHelp" | "ui.labPenInputHelp" | "ui.labModernThemeHelp" | "ui.labCommandFindHelp" | "ui.labVersionsHelp" | "ui.labTemplatesHelp" | "ui.labBendHelp" | "ui.labNewLayoutHelp" | "ui.labSectionCopyHelp" | "ui.labMarkerListHelp" | "ui.labLegatoHelp" | "ui.labPedalHelp" | "ui.labPlayPickedHelp" | "ui.labVolumeScatterHelp" | "ui.labListenMixHelp" | "ui.labRecordSceneHelp" | "ui.labScoreColorsHelp" | "ui.labLengthSetHelp" | "ui.labMixerTabHelp" | "ui.labPickupHelp" | "ui.labExamplesHelp" | "ui.labKeymapPresetsHelp" | "ui.labSongFixHelp" | "ui.labModelBandHelp" | "ui.labListenVoiceHelp" | "ui.labAccompHelp";
}

/** 실험실 기능 목록 (메뉴와 설정 설명이 이 순서를 따른다) */
export const LAB_FEATURES: readonly LabFeature[] = ([
  { id: "ghost", label: "ui.labGhost", help: "ui.labGhostHelp" },
  { id: "harmonic", label: "ui.labHarmonic", help: "ui.labHarmonicHelp" },
  // 고른 음을 짧게 쓰고 남은 자리를 쉼표로 (만든 기록에 남아 되돌리기·다시 고치기가 된다)
  { id: "gate", label: "ui.labGate", help: "ui.labGateHelp" },
  // 고른 음을 반음 걸음 & 사슬로 바꿔 기타 벤딩을 흉내 낸다 (만든 기록에 남아 되돌리기·다시 고치기, 타브에 7b9 글자)
  { id: "bend", label: "ui.labBend", help: "ui.labBendHelp" },
  // 짧게 끊기의 반대: 고른 음 끝을 같은 트랙 다음 음 시작까지 (만든 기록에 남아 되돌리기가 된다, beta.6)
  { id: "legato", label: "ui.labLegato", help: "ui.labLegatoHelp" },
  // 이미 있는 음에 나중에 서스테인 페달(타브는 울리게 두기)을 건다. 범위·떼는 자리·늘일 음·트랙을 고르고 만든 기록에 남는다 (beta.9)
  { id: "pedal", label: "ui.labPedal", help: "ui.labPedalHelp" },
  // 실험실 → 주법·꾸밈 ▸ 화음 반주 넣기 (beta.10). 멜로디를 보고 칸마다 화음을 골라 새 트랙에 반주를 깐다 (세 보기 같은 창, 만든 기록에 남아 되돌리기·다시 고치기)
  { id: "accomp", label: "ui.labAccomp", help: "ui.labAccompHelp" },
  // 고른 음(없으면 반복 구간의 지금 트랙)만 들려준다. 곡·M·S는 바꾸지 않는다 (beta.6)
  // 고른 음 길이 맞추기 창(Ctrl+\)과 셋잇단으로·풀기(/) (beta.7). 실험실 → 고르기·고치기 ▸
  { id: "lengthSet", label: "ui.labLengthSet", help: "ui.labLengthSetHelp" },
  { id: "playPicked", label: "ui.labPlayPicked", help: "ui.labPlayPickedHelp" },
  // 메뉴 항목 없이 볼륨 일괄 조정 창에 "흩뜨리기" 방식이 생긴다 (beta.6)
  { id: "volumeScatter", label: "ui.labVolumeScatter", help: "ui.labVolumeScatterHelp" },
  { id: "reverb", label: "ui.labReverb", help: "ui.labReverbHelp" },
  { id: "videoBars", label: "ui.labVideoBars", help: "ui.labVideoBarsHelp" },
  // 메뉴 항목 없이 아르페지오 창(굴려 치기) 안에 칸이 생긴다
  { id: "arpFold", label: "ui.labArpFold", help: "ui.labArpFoldHelp" },
  // 보기만: 곡을 바꾸지 않는다 (원곡을 불러온 곡에서 실험실 메뉴)
  { id: "loudness", label: "ui.labLoudness", help: "ui.labLoudnessHelp" },
  // 실험실 → 녹음·녹화 ▸ 듣기 음량: 트랙마다 앱에서만 듣는 dB(듣기 층, 곡 밖)와 v로 옮기기 (beta.6)
  { id: "listenMix", label: "ui.labListenMix", help: "ui.labListenMixHelp" },
  // 메뉴 항목 없음: 트랙 편집기·속성 칸의 "듣기 소리"로 트랙마다 팩의 아무 프리셋(게임에 없는 악기 포함)으로 듣는다 (듣기 층, 곡 밖, beta.10)
  { id: "listenVoice", label: "ui.labListenVoice", help: "ui.labListenVoiceHelp" },
  // 보기만: 편집기 위 오선보 칸 (실험실 메뉴에서 켜고 끈다)
  { id: "staff", label: "ui.labStaff", help: "ui.labStaffHelp" },
  // 실험실 메뉴에 가져오기·내보내기 두 항목 (가져오기는 MIDI 가져오기 창을 같이 쓴다)
  { id: "musicXml", label: "ui.labMusicXml", help: "ui.labMusicXmlHelp" },
  // 곡 없이도 쓴다: 받아 적은 음은 MIDI 불러오기 창으로 새 곡이 된다 (모든 기기는 브라우저 안 basic-pitch, BASIC_SCRIPTOR_ON이면 PC는 Basic Scriptor도)
  { id: "transcribe", label: "ui.labTranscribe", help: BASIC_SCRIPTOR_ON ? "ui.labTranscribeHelpScriptor" : "ui.labTranscribeHelp" },
  // 메뉴 항목 없이 곡 검사에 연주 누락음 위험(fast-run-drop)이 더해지고, 그 줄의 고치기 창으로 고친다 (기준은 GameProfile.fastRunDrop, 실측 전)
  { id: "noteDrop", label: "ui.labNoteDrop", help: "ui.labNoteDropHelp" },
  // 실험실 → 고르기·고치기 ▸ 곡 교정과 곡 검사 패널 맨 아래 단추. 기존 찾기·고치기를 범위째 모아 한 번에 건다 (song-fix.ts, 실행 취소 한 칸)
  { id: "songFix", label: "ui.labSongFix", help: "ui.labSongFixHelp" },
  // 실험실 → 템포 ▸ 에 음 시작을 원곡에 맞추기(원곡이 있을 때)와 템포 정리 두 항목. 곡 템포만 바꾼다 (실행 취소 한 칸)
  { id: "tempoSnap", label: "ui.labTempoSnap", help: "ui.labTempoSnapHelp" },
  // 실험실 → 템포 ▸ 에 템포를 음 길이로 바꾸기. 고른 구간의 템포를 펴고 음 자리·길이를 다시 쓴다 (실행 취소 한 칸)
  { id: "tempoLength", label: "ui.labTempoLength", help: "ui.labTempoLengthHelp" },
  // 메뉴 항목 없이 탭 템포·마디선 끌기·템포 창·음 시작 맞추기가 범위 밖 템포를 음 길이로 풀고, 곡 검사에 끝값에 닿은 템포를 정보로 더한다
  { id: "tempoFold", label: "ui.labTempoFold", help: "ui.labTempoFoldHelp" },
  // 작업 메모: 마커 칸에 할 일 쪽지 (프로젝트 파일에만 저장, 내보내기에는 나가지 않는다). 실험실 메뉴의 목록 패널과 Alt+N으로 넣는다.
  // 실험실을 꺼도 곡에 있는 메모는 그대로 남고 이벤트 줄에 그려진다 (넣기·목록만 숨는다)
  { id: "memo", label: "ui.labMemo", help: "ui.labMemoHelp" },
  // 보기만: 메뉴 항목 없이 음량 레인(펼침)에 "원곡 세기" 단추가 생긴다 (원곡을 불러온 곡에서). 단추는 기본 끔
  { id: "loudnessGuide", label: "ui.labLoudnessGuide", help: "ui.labLoudnessGuideHelp" },
  // 실험실 메뉴의 게임 하위 메뉴: 곡의 게임 이름표를 바꾼다 (음은 움직이지 않고 글만 그 게임 모양으로 쓴다, 실행 취소 한 칸)
  { id: "gameProfile", label: "ui.labGameProfile", help: "ui.labGameProfileHelp" },
  // 실험실 → 고르기·고치기 ▸ 에 한 항목. 곡은 바꾸지 않고 고르기만 한다 (고른 뒤 볼륨 일괄 조정 등 이미 있는 도구가 그 음에 작용)
  { id: "notePick", label: "ui.pickNotes", help: "ui.labPickNotesHelp" },
  // 실험실 → 고르기·고치기 ▸ 에 한 항목. 고른 음을 격자에 맞춘다 (실행 취소 한 칸)
  { id: "noteSnap", label: "ui.snapNotes", help: "ui.labSnapNotesHelp" },
  // 메뉴 항목 없이 화음 병합 칸(글자 수 맞추기)에 빠지는 음 강조 단추·롤 표시·띠 재생선이 더해진다. 곡은 바꾸지 않는다
  { id: "mergeListen", label: "ui.labMergeListen", help: "ui.labMergeListenHelp" },
  // 메뉴 항목 없이 MML로 내보내기 창의 붙여넣는 순서가 게임 칸 목록이 된다 (넓은 화면 두 단, 끌어 옮기기, 소리 없는 칸·빈 칸). 곡은 바꾸지 않는다
  { id: "exportSlots", label: "ui.labExportSlots", help: "ui.labExportSlotsHelp" },
  // 메뉴 항목 없이 트릴·트레몰로 창에서 &로 잇기를 켜면 모양·다시 치기 섞기 칸이 생긴다
  { id: "tieShape", label: "ui.labTieShape", help: "ui.labTieShapeHelp" },
  // 실험실 메뉴 "조성 변환…" 창. 곡에 남는 것은 보통 음과 보통 조표뿐이다 (Note.lab·만든 기록을 붙이지 않는다)
  { id: "keyMode", label: "ui.labKeyMode", help: "ui.labKeyModeHelp" },
  // 실험실 → 가져오기·내보내기 ▸ "다른 곡 이어 붙이기…"로 연다 (다른 곡의 마디 구간을 이 곡의 고른 마디부터 모든 트랙째 붙이기)
  { id: "pasteAt", label: "ui.labPasteAt", help: "ui.labPasteAtHelp" },
  // 실험실 메뉴 "롤 녹화…": 지금 보는 피아노롤·타브 영역만 재생하며 영상 파일로 찍는다. 곡은 바꾸지 않는다 (PC Chrome·Edge, 아이패드는 숨김)
  { id: "rollRecord", label: "ui.rollRecord", help: "ui.labRollRecordHelp" },
  // 메뉴 항목 없이 롤 녹화 창에 "꾸미기" 칸이 생긴다 (배경 이미지). 이미지는 이 기기에만 두고 곡·.mme에는 이름과 손잡이 값만 (recordScene.ts)
  { id: "recordScene", label: "ui.labRecordScene", help: "ui.labRecordSceneHelp" },
  // 설정 → 재생 → 화면 싱크 보정 옆 단추. 딸깍에 맞춰 눌러 보정 숫자를 채운다 (곡은 바꾸지 않는다, 숫자 칸은 실험실을 꺼도 그대로)
  { id: "syncTap", label: "ui.labSyncTap", help: "ui.labSyncTapHelp" },
  // 실험실 → 템포 ▸ 에 늘임표·숨표 한 항목. 고른 음(없으면 커서가 걸린 음) 구간의 템포만 낮춘다 (음 길이는 그대로, 실행 취소 한 칸)
  { id: "fermata", label: "ui.labFermata", help: "ui.labFermataHelp" },
  // 실험실 → 템포 ▸ 에 템포 목록 한 항목. 띄운 채로 쓰는 표 창이고, 고치는 것은 이미 있는 템포 명령으로 넣는다 (실행 취소 한 칸씩)
  { id: "tempoList", label: "ui.labTempoList", help: "ui.labTempoListHelp" },
  // 실험실 → 가져오기·내보내기 ▸ "원곡 다듬기…", 원곡 줄의 [다듬기…], 음원을 두 개 이상 놓을 때 묻기. 원곡 파일 여러 개에서 구간을 골라 .wav 하나로 구워 원곡으로 쓴다 (곡은 바꾸지 않는다)
  { id: "referenceCut", label: "ui.labReferenceCut", help: "ui.labReferenceCutHelp" },
  // 메뉴 항목 없이 펜이 닿으면 펜 모드: 롤·타브에서 손가락은 화면 옮기기·확대만, 손바닥 터치 버림, 띄운 펜으로 미리 보기 (penMode.svelte.ts)
  { id: "penInput", label: "ui.labPenInput", help: "ui.labPenInputHelp" },
  // 메뉴 항목 없이 설정 → 화면에 "색 묶음" 줄이 생긴다 (공통 UI 규격 2판 모던 미니멀, appearance.ts paletteIn). 곡은 바꾸지 않는다
  { id: "modernTheme", label: "ui.labModernTheme", help: "ui.labModernThemeHelp" },
  // Ctrl+K·위 띠 돋보기 단추·? 메뉴로 여는 명령 찾기 창. 지금 메뉴를 그대로 펼쳐 찾으므로 실행은 메뉴를 누른 것과 같다 (commandFind.ts). 곡은 바꾸지 않는다
  { id: "commandFind", label: "ui.labCommandFind", help: "ui.labCommandFindHelp" },
  // 실험실 → 배치 ▸ 에서 고른다 (기본은 기본 배치). 옆 칸 둘·숫자판·아래 칸 탭으로 자리만 바꾼다 (shellLayout.ts). 곡은 바꾸지 않는다
  { id: "newLayout", label: "ui.labNewLayout", help: "ui.labNewLayoutHelp" },
  // 새 배치 아래 칸의 믹서 탭: 트랙마다 끄기·솔로·듣기 음량 손잡이·v로 옮기기 (beta.7). 듣기 음량 패널과 같은 값·함수를 쓰고 새 편집 길은 없다
  { id: "mixerTab", label: "ui.labMixerTab", help: "ui.labMixerTabHelp" },
  // 실험실 → 버전·서식 ▸ 지금 판 남기기·버전 목록. 판 목록은 곡 밖에서 .mme 파일과 자동 보존에 함께 적힌다 (되살리기만 실행 취소 한 칸으로 곡을 바꾼다)
  { id: "versions", label: "ui.labVersions", help: "ui.labVersionsHelp" },
  // 실험실 → 버전·서식 ▸ 서식에서 새 곡·트랙 서식. 서식은 이 브라우저에 남고 파일로 내보내고 가져온다 (서식 파일은 늘 이름 없는 새 곡으로 열린다)
  { id: "templates", label: "ui.labTemplates", help: "ui.labTemplatesHelp" },
  // 실험실 → 고르기·고치기 ▸ 구간 복제. 마디 구간을 모든 트랙·템포·박자째 1-8번 끼워 넣는다 (이어 붙이기 엔진, 실행 취소 한 칸)
  { id: "sectionCopy", label: "ui.labSectionCopy", help: "ui.labSectionCopyHelp" },
  // 실험실 → 고르기·고치기 ▸ 마커 목록·마디로 가기, 앞·뒤 마커 키. 곡은 바꾸지 않는다
  { id: "markerList", label: "ui.labMarkerList", help: "ui.labMarkerListHelp" },
  // 새 트랙·새 악보·가져온 곡이 받는 색을 악보마다 톤(24색)으로. 실험실 → 고르기·고치기 ▸ 칠하기 두 항목과 트랙 목록 악보 줄의 색 점·띠.
  // 끄면 새 색 규칙과 색 점만 빠지고, 이미 칠한 색은 트랙에 저장된 그대로 테마 색으로 보인다 (track-color.ts)
  { id: "scoreColors", label: "ui.labScoreColors", help: "ui.labScoreColorsHelp" },
  // 메뉴 항목 없이 박자 바꾸기 창에 "못갖춘마디로 시작" 칸이 생긴다. 곡 처음에 짧은 0번 마디를 두거나 없앤다 (음은 그대로, 실행 취소 한 칸)
  { id: "pickup", label: "ui.labPickup", help: "ui.labPickupHelp" },
  // 첫 화면 "처음이라면" 카드와 ? 메뉴의 처음이라면·예제 곡. 예제는 앱에 딸린 .mme를 이름 없는 새 곡으로 연다 (examples.ts)
  { id: "examples", label: "ui.labExamples", help: "ui.labExamplesHelp" },
  // 예제 곡을 열면 롤 아래에 완성본(본보기)을 오선보·타브·MML로 띄우고 마디마다 견준다 (ModelBand.svelte). 닫으면 실험실 → 버전·서식 ▸ 본보기 악보 띠. 곡은 바꾸지 않는다
  { id: "modelBand", label: "ui.labModelBand", help: "ui.labModelBandHelp" },
  // 단축키 창의 ⋯ 메뉴(다른 이름으로 저장·이름 바꾸기·지우기·파일로 내보내기·가져오기)와 찾기 칸 (beta.9). 내 키 설정 저장 모양과
  // 기본 제공을 고치면 사본이 생기는 규칙은 실험실과 상관없이 늘 쓴다 (keymapStore.ts). 곡은 바꾸지 않는다
  { id: "keymapPresets", label: "ui.labKeymapPresets", help: "ui.labKeymapPresetsHelp" },
] satisfies LabFeature[]).filter((f) => (PC_GAME_ON || f.id !== "gameProfile") && (PASTE_AT_ON || f.id !== "pasteAt") && ((f.id !== "rollRecord" && f.id !== "recordScene") || rollRecordShown()));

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

/** 연주 누락음 검사을 지금 쓰는지 (실험실을 켜면 함께 켜진다. 곡은 고치기를 고를 때만 바뀐다) */
export function noteDropOn(): boolean {
  return labs.on;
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
