/**
 * 걸음의 "대신 열기"가 부르는 동작. 화면 자리가 아니라 이름으로 부르므로 배치가 바뀌어도 걸음 글이 낡지 않는다.
 * 앱(App.svelte)이 이 목록마다 실행 함수를 하나씩 준다 (Record<GuideActionId, …>라 빠지면 타입 검사가 막는다)
 */
export const GUIDE_ACTIONS = [
  // 설정 → 사운드팩
  "sound.settings",
  // 기본 소리 받기
  "sound.getBasic",
  // 재생
  "play.start",
  // 예제 곡 열기
  "example.odeToJoy",
  "example.turkishMarch",
  "example.dannyBoy",
  // 명령 찾기 창 열기
  "finder.open",
  // 설정 → 실험실
  "labs.settings",
  // MIDI 건반 연결 (파일 → MIDI 키보드 연결)
  "midi.connect",
  // MIDI 건반 녹음 줄 열기
  "record.open",
  // 녹음 시작
  "record.start",
  // 실행 취소
  "edit.undo",
  // 녹음 연습 곡 열기 (환희의 송가 반주만)
  "practice.odeToJoy",
  // 트랙 더하기 / 악보 더하기 창
  "track.add",
  "score.add",
  // MML로 내보내기 창
  "export.open",
  // 곡 검사 알림 판
  "checks.open",
  // 글자 수 맞추기 창 (화음 분산)
  "fit.open",
  // MIDI 가져오기 연습 (예제 완성본을 MIDI로 바꿔 가져오기 창에)
  "practice.midiFile",
  // 키 설정을 바이노트 단축키 v2로 (기본 기능 써 보기 첫 걸음)
  "keymap.useV2",
  // 단축키 창 열기
  "keymap.open",
  // 기본 기능 써 보기의 연습 곡 (보기에 맞는 예제의 연습 전 모습)
  "basics.practice",
] as const;

export type GuideActionId = (typeof GUIDE_ACTIONS)[number];
