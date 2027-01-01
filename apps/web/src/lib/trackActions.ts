import type { Track, TrackClef } from "@mmlce/core";
import type { ListenAll } from "./listenAll";
import type { TrackViewState } from "./projectEditor";
import type { VolumeStepper } from "./trackVolumeStep";

/** 구조 목록·트랙 띠·오른쪽 클릭 메뉴가 같이 쓰는 트랙·악보 조작 */
export interface TrackActions {
  select(trackId: string): void;
  renameTrack(trackId: string, name: string): void;
  renamePlayer(playerId: string, name: string): void;
  /** 화면에 보이는 트랙 색 (설정의 색 방식·고정 색을 따른 값) */
  colorOf(trackId: string): string;
  /** 지금 곡에서 트랙 색이 고정됐는지 (메뉴를 연 뒤 실행 취소해도 맞게, 연 때의 트랙이 아니라 지금 곡을 본다) */
  isColorPinned(trackId: string): boolean;
  /** 트랙 색을 정해 고정한다(#rrggbb). undefined면 고정을 푼다 (실행 취소에 들어간다) */
  setColor(trackId: string, color: string | undefined): void;
  /** 악보마다 톤(scoreColors)을 보일지: 트랙 목록 악보 줄의 색 점·띠, 악보 메뉴의 톤 고르기 */
  scoreTonesShown?: (() => boolean) | undefined;
  /** 악보(연주자)의 톤 (트랙 색에서 읽는다, 0 기본·1 연한·2 진한·3 사이 색). 읽을 색이 없으면 undefined */
  scoreTone?: ((playerId: string) => number | undefined) | undefined;
  /** 톤 하나의 화면 색 6개 (고르기 판 미리 보기) */
  toneSwatches?: ((tone: number) => readonly string[]) | undefined;
  toneCount?: number | undefined;
  /** 악보 톤 바꾸기 (고정 안 한 트랙, 실행 취소 한 칸) */
  setScoreTone?: ((playerId: string, tone: number) => void) | undefined;
  /** 곡 전체를 악보마다 톤으로 칠하기, 6색으로 다시 칠하기 (실행 취소 한 칸) */
  paintScoreColors?: (() => void) | undefined;
  paintSixColors?: (() => void) | undefined;
  playerInstrument(playerId: string, canonical: string): void;
  trackInstrument(trackId: string, canonical: string): void;
  /** 끄기·솔로 (듣는 방법이라 실행 취소에 안 들어간다) */
  listen(trackId: string, change: { mute?: boolean; solo?: boolean }): void;
  /** 모든 트랙 끄기·켜기, 이 트랙만 켜기 (끄기·솔로처럼 실행 취소에 안 들어간다) */
  listenAll(how: ListenAll): void;
  /** 이 방법으로 바꿀 것이 있는지 (지금 곡 기준, 메뉴 항목을 막을 때) */
  canListenAll(how: ListenAll): boolean;
  /** 눈(롤에서 숨김)·잠금(편집 막기). 실행 취소에 안 들어간다 */
  viewOf(trackId: string): TrackViewState;
  view(trackId: string, change: { hidden?: boolean; locked?: boolean }): void;
  remove(track: Track): void;
  /** 같은 악보 안에서 한 칸 위(-1)·아래(+1)로. 끝이면 false */
  canShift(trackId: string, step: -1 | 1): boolean;
  shift(trackId: string, step: -1 | 1): void;
  /** 연주자 playerId의 index번째 자리로 (옮길 트랙을 뺀 순서 기준) */
  move(trackId: string, playerId: string, index: number): void;
  /** 옮길 수 있는 악보(연주자)들. 못 옮기면 reason에 까닭 */
  moveTargets(trackId: string): readonly { readonly playerId: string; readonly label: string; readonly reason?: string | undefined }[];
  toNewScore(trackId: string): void;
  /** 복제본만 든 새 악보를 만든다 */
  copyToNewScore(trackId: string): void;
  duplicate(trackId: string): void;
  /** 트랙 더하기. playerId가 없으면 고른 트랙의 악보 끝, after를 주면 그 트랙 바로 아래 (다 찬 악보면 App이 먼저 묻는다) */
  addTrack(playerId?: string, after?: string): void;
  addScore(): void;
  /** 멜로디 트랙인지 (표시했거나 악보 첫 트랙), 표시 켜고 끄기 (실행 취소에 들어간다) */
  isMelody(trackId: string): boolean;
  setMelody(trackId: string, on: boolean): void;
  /** 오선보의 음자리표 (실험실). 선택할 수 없는 트랙(큰보표 악기, 타악기)이면 undefined */
  clefOf?(trackId: string): TrackClef | "auto" | undefined;
  setClef?(trackId: string, clef: TrackClef | "auto"): void;
  /**
   * 볼륨 일괄 조정 창을 이 트랙("track") 또는 이 트랙이 든 악보("score") 범위, 방식 "올리고 내리기"로 연다.
   * 그 트랙을 고른 트랙으로 삼는다. 없으면 메뉴에 안 보인다
   */
  openVolume?: ((scope: "track" | "score", trackId: string) => void) | undefined;
  /** 곡·악보 MML 볼륨(v) 창을 이 트랙이 든 악보로 연다 (악보 줄 메뉴). 없으면 메뉴에 안 보인다 */
  openVolumeSheet?: ((trackId: string) => void) | undefined;
  /** 메뉴 맨 위 "트랙 볼륨 v" −/+ (악보 줄은 "악보 볼륨 v"). 없으면 메뉴에 안 보인다 */
  volumeStep?: VolumeStepper | undefined;
  /** 이 트랙과 함께 선택한 트랙 수 (자기 포함). 혼자거나 함께 선택한 트랙이 아니면 1. 2 이상이면 메뉴 맨 위 −/+가 모두 바꾼다 */
  togetherCount?: ((trackId: string) => number) | undefined;
  /** 지금 편집 중인(고른) 트랙인지. 음량 레인 메뉴 항목을 고른 트랙에는 안 띄운다 */
  isActive?: ((trackId: string) => boolean) | undefined;
  /** 편집 중인 트랙과 함께 선택한 트랙인지, 넣고 빼기 (트랙 목록 Ctrl+클릭, 터치는 길게 눌러 메뉴). MML 볼륨(v)과 볼륨 레인이 함께 바뀐다 */
  inLane?: ((trackId: string) => boolean) | undefined;
  toggleLane?: ((trackId: string) => void) | undefined;
  /** 이 트랙만 WAV로 저장. blocked: 지금 할 수 없는 까닭. 없으면 메뉴에 안 보인다 */
  readonly saveStem?: { run(trackId: string): void; blocked(trackId: string): string | undefined } | undefined;
  /** 이 트랙을 아래 편집기(편집기 둘 나란히)에 연다. 없으면 메뉴에 안 보인다 */
  openSecond?: ((trackId: string) => void) | undefined;
}
