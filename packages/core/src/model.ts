import { cmp, type Rat } from "./rat.js";
import type { MadeRecord } from "./made.js";

/**
 * 이 판이 모르는 프로젝트 파일 필드 (더 새 판이 더한 것). 읽은 그대로 들고 있다가 프로젝트로 저장할 때 같은 자리에 다시 적는다.
 * 편집기·출력기는 보지 않는다. 고친 음·트랙에도 그대로 따라가고, 새로 만든 것에는 없다
 */
export type Extras = Readonly<Record<string, unknown>>;

/** 곡 전체 하나의 템포 지도에 들어가는 변화. 편집기 안에서는 범위 제한이 없다. */
export interface TempoEvent {
  readonly at: Rat;
  readonly bpm: number;
  readonly extras?: Extras;
}

export interface TimeSigEvent {
  readonly at: Rat;
  readonly beats: number;
  readonly unit: number;
  /**
   * 못갖춘마디: 곡 처음(0)의 박자표에만 붙는다. 첫 마디는 이 박자표 길이의 짧은 마디(0번 마디)이고, 마디 번호는 다음 박자표부터 1이다.
   * 화면에는 이 박자표를 쓰지 않고 다음(본) 박자표만 보인다. 뒤에 박자표가 없으면 쓰지 않는다 (meter.ts pickupOf)
   */
  readonly pickup?: boolean;
  readonly extras?: Extras;
}

/** 조표 바뀜 (그 자리부터 곡 끝이나 다음 조표까지). fifths = 올림표 개수, 내림표면 음수 (-7~7). 피아노롤 조표 맞춤 입력에만 쓰고 출력과는 상관없다 */
export interface KeyEvent {
  readonly at: Rat;
  readonly fifths: number;
  readonly extras?: Extras;
}

/**
 * 마커. kind가 없으면 곡 구조 마커(A·B·후렴 등, 악보책 나누기·마비꼬·MIDI 내보내기가 읽는다).
 * kind가 "memo"면 작업 메모(할 일 쪽지): 프로젝트 파일(.mme)에만 저장하고 어떤 내보내기에도 나가지 않는다.
 * 옛 앱은 모르는 칸(kind·done·end)을 extras로 지켜 주므로 보통 마커로 보이고 다시 저장해도 사라지지 않는다
 */
export interface Marker {
  readonly id: string;
  readonly at: Rat;
  readonly label: string;
  /** "memo" = 작업 메모. 없으면 구조 마커 */
  readonly kind?: "memo";
  /** 작업 메모를 끝냈는지 (메모에만) */
  readonly done?: boolean;
  /** 범위 메모의 끝 (at보다 뒤, 메모에만). 없으면 한 자리 메모 */
  readonly end?: Rat;
  /**
   * 트랙 메모: 그 트랙 MML의 주석(/* *\/) 하나가 옮겨 온 작업 메모 (메모에만, 1.1 실험실 작업 메모). 이 트랙의 메모가 주석의 원본이고
   * 글 속 주석은 메모를 글에 비춘 모습이다 (@mmlce/mml comment-memos). label은 주석 안 글 그대로(앞뒤 빈칸 포함)이고
   * 머리의 [x]가 끝냄 표시다. 화면에는 memoText로 보인다. 트랙 메모는 범위가 없다
   */
  readonly trackId?: string;
  /** 나눌 자리 마커: 악보책을 나눌 때 이 자리에서 반드시 자른다 (구조 마커에만). 없으면 "가능하면 먼저 선택"하는 보통 마커 */
  readonly cut?: true;
  /** 나눌 자리 마커에서 소리 지키기: 앞 권을 끝까지 연주하고 쉰 뒤 넘어간다 (cut과 함께만). 없으면 박자 지키기: 앞 권을 일찍 끝내고 쉬지 않고 넘어간다 */
  readonly pause?: true;
  /**
   * 표시 마커: 연주 누락음 고치기의 "표시만"이 넣은 구조 마커. 이동, 마커 목록, .mmi 내보내기에서는 보통 마커와 같지만
   * 구간 이름이나 악보책을 나눌 자리로는 보지 않는다 (sectionMarkers). 다시 표시하면 바뀌고, 이름을 고치면 보통 마커가 된다
   */
  readonly check?: true;
  /** 인쇄 줄바꿈 메모 (메모에만): 이 마디부터 새 줄("line") 또는 새 쪽("page"). 읽기는 print-breaks.ts로만 한다. 할 일로 세지 않는다 */
  readonly print?: "line" | "page";
  readonly extras?: Extras;
}

/** 주석 글 머리의 끝냄 표시 [x] (앞 빈칸 허용, 대소문자 무관) */
const DONE_HEAD = /^(\s*)\[[xX]\]/;

/** 주석 글이 끝냄 표시 [x]로 시작하는지 */
export function doneHead(text: string): boolean {
  return DONE_HEAD.test(text);
}

/** 주석 글에서 끝냄 표시 [x]와 그 뒤 빈칸 하나를 뗀다 (앞 빈칸은 둔다) */
export function withoutDoneHead(text: string): string {
  const m = DONE_HEAD.exec(text);
  if (!m) return text;
  const rest = text.slice(m[0].length);
  return m[1] + (rest.startsWith(" ") ? rest.slice(1) : rest);
}

/** 화면에 보일 메모 글. 트랙 메모는 주석 글에서 끝냄 표시 [x]와 앞뒤 빈칸을 뺀 것 */
export function memoText(m: Pick<Marker, "label" | "trackId">): string {
  return m.trackId === undefined ? m.label : withoutDoneHead(m.label).trim();
}

/** 작업 메모인지 */
export function isMemo(m: Pick<Marker, "kind">): boolean {
  return m.kind === "memo";
}

/** 곡 구조 마커만 (작업 메모를 뺀다). 표시 마커도 든다: 보이기, 이동, 내보내기에 쓴다 */
export function structureMarkers<M extends Pick<Marker, "kind">>(markers: readonly M[]): M[] {
  return markers.filter((m) => !isMemo(m));
}

/** 구간 이름과 나눌 자리로 읽는 마커만 (작업 메모와 표시 마커를 뺀다) */
export function sectionMarkers<M extends Pick<Marker, "kind" | "check">>(markers: readonly M[]): M[] {
  return markers.filter((m) => !isMemo(m) && !m.check);
}

/** 나눌 자리 마커만 (악보책을 반드시 자르는 구조 마커, 자리순) */
export function cutMarkers<M extends Pick<Marker, "kind" | "cut" | "at">>(markers: readonly M[]): M[] {
  return structureMarkers(markers)
    .filter((m) => m.cut === true)
    .sort((a, b) => cmp(a.at, b.at));
}

/** 나눌 자리 표시와 넘어가는 방법을 뗀 마커 (이름과 자리는 그대로). 마커를 복제하거나 메모로 바꿀 때 쓴다 */
export function withoutCut<M extends { readonly cut?: true; readonly pause?: true }>(marker: M): Omit<M, "cut" | "pause"> {
  const { cut: _cut, pause: _pause, ...rest } = marker;
  return rest;
}

/** 작업 메모만 (자리순) */
export function memoMarkers<M extends Pick<Marker, "kind">>(markers: readonly M[]): M[] {
  return markers.filter(isMemo);
}

/**
 * 악기는 사운드팩 번호가 아니라 공통 ID로 저장한다.
 * 팩마다 같은 악기의 번호가 다르기 때문이다(기타 30/40 등).
 */
export interface InstrumentRef {
  readonly canonical: string;
  /**
   * 이 악기를 들을 사운드팩의 파일 이름 (트랙 편집기에서 고른 팩). 없으면 자동(설정의 위쪽 팩부터).
   * 그 이름의 팩이 지금 올라와 있지 않으면 자동처럼 찾되, 값은 지우지 않아 팩을 다시 올리면 그대로 쓴다
   */
  readonly packId?: string;
  readonly program?: number;
}

/** 악기 하나를 든 연주자. 화음 수 제한의 단위. */
export interface Player {
  readonly id: string;
  readonly name: string;
  readonly instrument: InstrumentRef;
  /**
   * 오르골·축음기 악보에서 다른 악기 트랙을 떼어 내 만든 악보면 원래 악보 id.
   * 원래 악보를 다시 보통 악기로 바꾸면 이 악보 트랙을 원래 악보로 돌려보낸다
   */
  readonly splitFrom?: string;
  /** 이 악보에 고른 타브 보기 튜닝(앱이 아는 이름)과 카포. 없으면 앱 기본 튜닝. 실행 취소·다시 실행을 곡과 함께 따른다 */
  readonly tab?: PlayerTab;
  /** 이 악보를 두 사람이 한 장씩 붙여넣어 나눠 연주한다 (duo-play.ts). 끄면 칸을 두지 않는다 */
  readonly duoPlay?: true;
  readonly extras?: Extras;
}

/** 악보 하나의 타브 튜닝 이름과 카포 (0~24) */
export interface PlayerTab {
  readonly tuning: string;
  readonly capo: number;
  /** 직접 입력한 튜닝(tuning "custom")의 개방현 MIDI 번호. 1번(가장 높은 줄)부터 1~12줄 */
  readonly strings?: readonly number[];
}

/** 두 타브 튜닝이 같은지 (이름·카포·직접 입력한 줄 높이) */
export function samePlayerTab(a: PlayerTab | undefined, b: PlayerTab | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.tuning !== b.tuning || a.capo !== b.capo) return false;
  const x = a.strings ?? [];
  const y = b.strings ?? [];
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

export interface Note {
  readonly id: string;
  readonly start: Rat;
  readonly dur: Rat;
  /** MIDI 음 번호 (o4c = 60) */
  readonly pitch: number;
  /** 프로필 범위의 v 값 */
  readonly vol: number;
  /** "next"면 & 로 다음 음과 잇는다 */
  readonly tie: "none" | "next";
  /** 타브에서 고른 줄 (1 = 가장 높은 줄). 타브 자동 배정이 이 줄을 먼저 지킨다. 소리·출력과는 상관없다 */
  readonly tabString?: number;
  /** 실험실 입력으로 만든 음의 표시 (프로젝트 파일에만 저장. 출력은 보통 v·높이 그대로). 풀면 처음 값으로 돌아간다 */
  readonly lab?: NoteLab;
  /** 아르페지오·꾸밈음·슬라이드·트릴 창이 만들거나 바꾼 음이면 그 만든 기록 id (Song.made, 프로젝트 파일에만 저장. 출력과는 상관없다) */
  readonly made?: string;
  /**
   * 연주 시각 (실험실 beatGrid): 격자에 붙이기 전 받은 시작·끝이 지금 자리에서 어긋난 양. 연주 시작 = start + dStart,
   * 연주 끝 = start + dur + dEnd. 프로젝트 파일에만 저장하고 출력·재생과는 상관없다. 읽기는 played.ts의 playedOf로만 한다
   * (주인 표시 of가 이 음의 id일 때만 유효하다)
   */
  readonly played?: NotePlayed;
  /**
   * 직접 고른 음 이름 (실험실 staffPolish): "db", "c##" 따위. 오선보·인쇄·MusicXML에 적는 방법일 뿐이라 소리·출력과는 상관없다.
   * 읽기는 staff-name.ts의 pitchNameOf로만 한다: 지금 높이의 이름이 아니면 (반음을 옮긴 뒤의 옛 이름) 없는 것이다
   */
  readonly pitchName?: string;
  /** 옥타브 표시 (실험실 staffPolish): 1 = 8va (한 옥타브 낮게 적는다), -1 = 8vb. 오선보·인쇄·MusicXML에 적는 방법일 뿐이다 */
  readonly ottava?: 1 | -1;
  /**
   * 원곡에서 받은 길이 (실험실 lengthFit): 음의 시작부터 손을 뗀 자리와 페달 울림 끝까지. 프로젝트 파일에만 저장하고
   * 출력·재생과는 상관없다. 읽기는 heard.ts의 heardOf로만 한다 (주인 표시 of가 이 음의 id일 때만 유효하다)
   */
  readonly heard?: NoteHeard;
  readonly extras?: Extras;
}

/** 원곡에서 받은 길이 (음의 시작부터, 온음표 단위)와 주인 음 id. 파일에는 hand·pedal만 적는다 */
export interface NoteHeard {
  /** 손을 뗀 자리까지 */
  readonly hand: Rat;
  /** 페달 울림이 끝나는 자리까지 (hand보다 길다). 페달로 늘지 않은 음은 없다 */
  readonly pedal?: Rat;
  readonly of: string;
}

/** 연주 시각의 어긋난 양 (온음표 단위, 음수도 된다)과 주인 음 id. 파일에는 dStart·dEnd만 적고 읽을 때 그 음의 id로 of를 채운다 */
export interface NotePlayed {
  readonly dStart: Rat;
  readonly dEnd: Rat;
  /** 이 연주 시각의 주인 음 id. 음의 id와 다르면(복사해 새 id를 받은 음) 없는 것이다 */
  readonly of: string;
}

/**
 * 실험실 표시. vol·pitch는 실험실 입력 전의 값 (풀기로 되돌린다).
 * 하모닉스 string·fret은 타브에서 만들었을 때 그 줄과 누른(자연이면 짚은) 프렛
 */
export type NoteLab =
  | { readonly kind: "ghost"; readonly vol: number }
  | {
      readonly kind: "harmonic";
      readonly type: "natural" | "artificial";
      readonly pitch: number;
      readonly vol: number;
      readonly string?: number;
      readonly fret?: number;
    };

/** 출력할 때 존중할 사용자 표기 습관. 비어 있으면 최적화기가 마음대로 고른다. */
export interface SpellingHints {
  readonly preferRelativeOctave?: boolean;
  readonly defaultLength?: number;
}

export type TrackRole = "melody" | "harmony" | "bass" | "free";

/**
 * 사용자가 쓴 MML 원문. 있으면 화면과 글자 수에 원문을 그대로 쓴다(쓴 사람의 표기를 바꾸지 않음).
 * 피아노롤처럼 음을 직접 고치는 편집은 원문을 지우고, 그때부터는 출력기가 다시 쓴다.
 */
export interface TrackText {
  readonly text: string;
  /** 마비꼬 startDelta처럼 원문 앞에 붙는 시작 위치 */
  readonly offset?: Rat;
  /**
   * 이 글을 쓴 셈: 온음표 하나의 틱 수 (PC 마비노기·마비꼬 384). 없으면 정확한 분수 셈 (모바일).
   * 원문은 늘 자기 셈으로 읽는다 (곡의 게임으로 읽지 않는다). 게임 바꾸기는 곡 이름표만 바꾸고 원문을 다시 쓰지 않으며,
   * 지금 게임의 셈과 다른 원문은 화면·출력에 그대로 쓰지 않고 곡에서 쓴 글을 보여 준다 (원문은 그대로 남아 돌아오면 다시 보인다)
   */
  readonly count?: number;
}

/**
 * 원문이 버려진 트랙에 담아 둔 주석(/* *\/)이나 줄바꿈 하나. 원문 글 순서대로 Track.comments에 든다.
 * at은 곡 위치: 원문에서 그 바로 뒤에 오던 음·쉼표의 시작 자리 (뒤에 아무것도 없으면 글 끝 자리).
 * 출력기가 글을 새로 쓸 때 그 자리에 다시 적는다 (@mmlce/mml withComments). 게임에 넣는 글에는 넣지 않는다
 */
export type TrackComment =
  /**
   * 주석. text는 /* 와 *\/ 사이의 글 그대로 (빈칸·줄바꿈 포함).
   * memo는 이 주석과 짝인 트랙 작업 메모 id (1.1 실험실 작업 메모. 주석이 자리를 옮겨도 짝이 따라간다)
   */
  | { readonly kind: "comment"; readonly at: Rat; readonly text: string; readonly memo?: string }
  /** 줄바꿈. lines는 이어진 줄바꿈 수 (빈 줄 하나면 2) */
  | { readonly kind: "break"; readonly at: Rat; readonly lines: number };

/** 화음 하나 = 트랙 하나 = MML 채널 하나. 한 트랙은 동시에 한 음만 낸다. */
export interface Track {
  readonly id: string;
  readonly playerId: string;
  readonly name: string;
  readonly color: string;
  /**
   * 사용자가 이 트랙 색을 정했는지(색 고정). 켜져 있으면 설정의 트랙 색 방식(악보 안 위치·악보마다)과
   * 상관없이 color를 그대로 쓴다. 트랙 순서를 바꾸거나 다른 악보로 옮겨도 색이 따라간다
   */
  readonly colorPinned?: boolean;
  readonly role: TrackRole;
  readonly mute: boolean;
  readonly solo: boolean;
  /** 시작 위치 순, 서로 겹치지 않음 */
  readonly notes: readonly Note[];
  readonly spelling: SpellingHints;
  readonly mml?: TrackText;
  /**
   * 원문(mml)이 버려질 때 그 글에 있던 주석과 줄바꿈 (원문 순서). 원문이 있는 트랙에는 두지 않는다 (주석은 원문 글 안에 있다).
   * 실행 취소 기록(History)이 원문이 사라진 트랙마다 담고, 화면 글·.mml 저장이 출력기 글에 다시 적는다
   */
  readonly comments?: readonly TrackComment[];
  /**
   * 이 트랙의 주석을 작업 메모(Marker.trackId)로 옮겼는지 (1.1 실험실 작업 메모, 처음 한 번만). 옮긴 트랙은 메모가 주석의 원본이라
   * 글 속 주석이 메모와 다르면 메모대로 다시 적는다. 사용자가 MML 칸에서 쓴 주석은 메모 고치기로 받는다 (@mmlce/mml comment-memos)
   */
  readonly commentMemos?: true;
  /**
   * 원문(mml) 글 속 메모 주석(닫혔고 빈칸 아닌 주석, 글 순서)마다 짝인 트랙 작업 메모 id ("" = 짝 없음).
   * text는 이 목록을 만든 때의 원문 글: 원문 글이 그 뒤 바뀌었으면 이 목록은 쓰지 않는다 (글을 고친 명령이 목록을 몰라도 틀린 짝이 생기지 않게).
   * 원문이 없는 트랙은 Track.comments의 주석마다 memo로 단다
   */
  readonly memoIds?: { readonly text: string; readonly ids: readonly string[] };
  /**
   * 이 트랙만 다른 악기로 연주할 때. 없으면 악보(연주자) 악기를 쓴다.
   * 게임은 악보 하나(최대 6트랙)에 연주자 여럿이 들어가고 연주자마다 악기가 따로다
   * (첫 연주자 1~3트랙, 그다음부터 한 명이 1트랙씩)
   */
  readonly instrument?: InstrumentRef;
  /**
   * 3MLE·마비꼬 파일의 채널 볼륨(0~127)·팬(0~127, 64 가운데)과 마비꼬 트랙 보이기(visible=false일 때만 false).
   * 편집기는 쓰지 않고 저장할 때 그대로 돌려준다
   */
  readonly mix?: { readonly volume?: number; readonly pan?: number; readonly visible?: boolean };
  /**
   * 마비꼬 .mmi의 노래 칸(멜로디·화음1·화음2 다음 4번째 칸)에서 읽은 트랙이면 true.
   * .mmi로 저장할 때 다시 노래 칸에 쓴다. 다른 출력·편집과는 상관없다
   */
  readonly mmiSong?: boolean;
  /**
   * 원문(mml)을 쓴 프로그램이 길이를 고유하게 바꿔 적는 곳이면 그 이름. 지금은 마비꼬 .mmi에서 읽은 트랙만 "mabiicco".
   * 어긋난 길이 찾기가 그 프로그램의 규칙으로 원래 길이를 짐작한다. 다른 출력·편집과는 상관없다
   */
  readonly mmlDialect?: "mabiicco";
  /**
   * 오선보에서 이 트랙을 적을 음자리표. 없으면 자동(악기와 음역). 큰보표 악기와 타악기에는 쓰지 않는다.
   * 악보를 적는 방법일 뿐이라 소리와 MML은 바뀌지 않는다
   */
  readonly staffClef?: TrackClef;
  readonly extras?: Extras;
}

/** 직접 고를 수 있는 음자리표: 높은, 낮은, 가온(알토), 가온(테너) */
export const TRACK_CLEFS = ["treble", "bass", "alto", "tenor"] as const;
export type TrackClef = (typeof TRACK_CLEFS)[number];

export interface SourceRef {
  readonly id: string;
  readonly kind: "audio" | "midi";
  readonly fileName: string;
  /** 원곡 시작과 MML 시작의 차이(초) */
  readonly offsetSec: number;
  readonly extras?: Extras;
}

export interface SongMeta {
  readonly title: string;
  readonly author: string;
  readonly profileId: string;
  /** 3MLE 파일의 메모. 저장할 때 그대로 돌려준다 */
  readonly memo?: string;
  readonly extras?: Extras;
}

export interface Song {
  readonly meta: SongMeta;
  readonly tempo: readonly TempoEvent[];
  readonly timeSig: readonly TimeSigEvent[];
  readonly markers: readonly Marker[];
  /** 조표 (위치 순, 프로젝트 파일에만 저장). 없으면 곡 전체 다장조 */
  readonly keys?: readonly KeyEvent[];
  readonly players: readonly Player[];
  readonly tracks: readonly Track[];
  readonly sources: readonly SourceRef[];
  /** 창으로 만든 기록 (만든 순서). 원래대로 되돌리기·다시 고치기에 쓴다 (made.ts, 프로젝트 파일에만 저장) */
  readonly made?: readonly MadeRecord[];
  /**
   * 트랙 색(color)을 트랙마다 정해 둔 곡이면 true (1.0.0-rc.3부터 곡을 열 때 붙인다).
   * 없으면 예전 곡이라, 열 때 그때까지 보이던 색(악보 안 위치 색)으로 한 번 맞춘다
   */
  readonly colorsKept?: boolean;
  /** 합주에서 자리마다 맡을 사람 (roles.ts). 프로젝트 파일(.mme)에만 저장하고 어떤 내보내기에도 나가지 않는다. 하나도 없으면 두지 않는다 */
  readonly roles?: readonly SeatRole[];
  readonly extras?: Extras;
}

/** 합주 자리 하나를 맡을 사람. seat은 자리 id (첫 연주자 자리면 악보 id, 한 트랙 자리면 트랙 id. roles.ts) */
export interface SeatRole {
  readonly seat: string;
  readonly who: string;
}

/** 트랙이 실제로 쓰는 악기: 트랙에 따로 정했으면 그것, 아니면 악보 악기, 둘 다 없으면 피아노 */
export function trackInstrument(song: Pick<Song, "players">, track: Pick<Track, "playerId" | "instrument">): InstrumentRef {
  return track.instrument ?? song.players.find((p) => p.id === track.playerId)?.instrument ?? { canonical: "piano" };
}

export function emptySong(meta: SongMeta): Song {
  return { meta, tempo: [], timeSig: [], markers: [], players: [], tracks: [], sources: [] };
}
