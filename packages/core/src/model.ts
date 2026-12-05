import type { Rat } from "./rat.js";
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
  readonly extras?: Extras;
}

/** 조표 바뀜 (그 자리부터 곡 끝이나 다음 조표까지). fifths = 올림표 개수, 내림표면 음수 (-7~7). 피아노롤 조표 맞춤 입력에만 쓰고 출력과는 상관없다 */
export interface KeyEvent {
  readonly at: Rat;
  readonly fifths: number;
  readonly extras?: Extras;
}

export interface Marker {
  readonly id: string;
  readonly at: Rat;
  readonly label: string;
  readonly extras?: Extras;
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
  readonly extras?: Extras;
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
}

/**
 * 원문이 버려진 트랙에 담아 둔 주석(/* *\/)이나 줄바꿈 하나. 원문 글 순서대로 Track.comments에 든다.
 * at은 곡 위치: 원문에서 그 바로 뒤에 오던 음·쉼표의 시작 자리 (뒤에 아무것도 없으면 글 끝 자리).
 * 출력기가 글을 새로 쓸 때 그 자리에 다시 적는다 (@mmlce/mml withComments). 게임에 넣는 글에는 넣지 않는다
 */
export type TrackComment =
  /** 주석. text는 /* 와 *\/ 사이의 글 그대로 (빈칸·줄바꿈 포함) */
  | { readonly kind: "comment"; readonly at: Rat; readonly text: string }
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
  readonly extras?: Extras;
}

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
  readonly extras?: Extras;
}

/** 트랙이 실제로 쓰는 악기: 트랙에 따로 정했으면 그것, 아니면 악보 악기, 둘 다 없으면 피아노 */
export function trackInstrument(song: Pick<Song, "players">, track: Pick<Track, "playerId" | "instrument">): InstrumentRef {
  return track.instrument ?? song.players.find((p) => p.id === track.playerId)?.instrument ?? { canonical: "piano" };
}

export function emptySong(meta: SongMeta): Song {
  return { meta, tempo: [], timeSig: [], markers: [], players: [], tracks: [], sources: [] };
}
