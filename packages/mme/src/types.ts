import type { Rat } from "./rat.js";

/**
 * .mme에서 읽은 곡의 모양. BiNote 앱의 곡 모델(@mmlce/core Song)과 필드가 똑같다
 * (BiNote 저장소의 fileio가 두 모양이 어긋나면 타입 검사에서 막는다).
 * 위치·길이는 모두 온음표 단위 분수(Rat)다. 1/4 = 4분음표
 */

/** 이 판이 모르는 필드 (더 새 판이 더한 것). 읽은 그대로 들고 있다가 다시 저장할 때 같은 자리에 적는다 */
export type MmeExtras = Readonly<Record<string, unknown>>;

/** 템포 바뀜 (곡 전체에 하나인 템포 지도) */
export interface MmeTempoEvent {
  readonly at: Rat;
  readonly bpm: number;
  readonly extras?: MmeExtras;
}

/** 박자표 바뀜. pickup은 곡 처음(0)의 못갖춘마디 표시 */
export interface MmeTimeSigEvent {
  readonly at: Rat;
  readonly beats: number;
  readonly unit: number;
  readonly pickup?: boolean;
  readonly extras?: MmeExtras;
}

/** 조표 바뀜. fifths = 올림표 개수 (내림표면 음수, -7~7) */
export interface MmeKeyEvent {
  readonly at: Rat;
  readonly fifths: number;
  readonly extras?: MmeExtras;
}

/**
 * 마커. kind가 없으면 곡 구조 마커(A·B·후렴 등), "memo"면 작업 메모.
 * 메모만 done(끝냄)·end(범위 끝)·trackId(그 트랙 MML 주석과 짝인 트랙 메모)를 쓴다.
 * 구조 마커만 cut(악보책을 반드시 이 자리에서 나눔)을 쓴다. pause(앞 권을 끝까지 연주하고 쉰 뒤 넘어감)는 cut과 함께만 쓴다.
 * check는 연주 누락음 고치기가 자리를 표시하려고 넣은 구조 마커다 (구간 이름으로 읽지 않는다)
 */
export interface MmeMarker {
  readonly id: string;
  readonly at: Rat;
  readonly label: string;
  readonly kind?: "memo";
  readonly done?: boolean;
  readonly end?: Rat;
  readonly trackId?: string;
  readonly cut?: true;
  readonly pause?: true;
  readonly check?: true;
  /** 인쇄 줄바꿈 메모: 이 마디부터 새 줄 또는 새 쪽 (메모에만) */
  readonly print?: "line" | "page";
  readonly extras?: MmeExtras;
}

/** 악기. canonical은 공통 악기 ID(예: "piano", 모르는 번호면 "mabi:번호"), packId는 사운드팩 파일 이름 */
export interface MmeInstrumentRef {
  readonly canonical: string;
  readonly packId?: string;
  readonly program?: number;
}

/** 악보 하나의 타브 튜닝 이름과 카포 (0~24). strings는 직접 입력한 튜닝("custom")의 개방현 MIDI 번호 */
export interface MmePlayerTab {
  readonly tuning: string;
  readonly capo: number;
  readonly strings?: readonly number[];
}

/** 악기 하나를 든 연주자 (게임의 악보 하나) */
export interface MmePlayer {
  readonly id: string;
  readonly name: string;
  readonly instrument: MmeInstrumentRef;
  /** 오르골·축음기 악보에서 떼어 낸 악보면 원래 악보 id */
  readonly splitFrom?: string;
  readonly tab?: MmePlayerTab;
  /** 두 사람이 한 장씩 붙여넣어 나눠 연주하는 악보 */
  readonly duoPlay?: true;
  readonly extras?: MmeExtras;
}

/** 실험실 표시. vol·pitch는 실험실 입력 전의 값 */
export type MmeNoteLab =
  | { readonly kind: "ghost"; readonly vol: number }
  | {
      readonly kind: "harmonic";
      readonly type: "natural" | "artificial";
      readonly pitch: number;
      readonly vol: number;
      readonly string?: number;
      readonly fret?: number;
    };

export interface MmeNote {
  readonly id: string;
  readonly start: Rat;
  readonly dur: Rat;
  /** MIDI 음 번호 (o4c = 60) */
  readonly pitch: number;
  /** 곡 게임의 v 값 */
  readonly vol: number;
  /** "next"면 &로 다음 음과 잇는다 */
  readonly tie: "none" | "next";
  /** 타브에서 고른 줄 (1 = 가장 높은 줄) */
  readonly tabString?: number;
  readonly lab?: MmeNoteLab;
  /** 만든 기록(MmeSong.made) id */
  readonly made?: string;
  /** 연주 시각: 격자에 붙이기 전 받은 시작·끝이 지금 자리에서 어긋난 양 (온음표 단위, 음수 가능). 출력·재생과는 상관없다 */
  readonly played?: MmeNotePlayed;
  /** 악보에 적을 음 이름을 직접 고른 것 ("db", "c##"). 음 높이와 맞는 이름만 읽는다. 소리와는 상관없다 */
  readonly pitchName?: string;
  /** 옥타브 표시: 1 = 8va, -1 = 8vb. 소리와는 상관없다 */
  readonly ottava?: 1 | -1;
  /** 원곡에서 받은 길이: 음의 시작부터 손을 뗀 자리와 페달 울림 끝까지. 출력·재생과는 상관없다 */
  readonly heard?: MmeNoteHeard;
  readonly extras?: MmeExtras;
}

/** 원곡에서 받은 길이 (온음표 단위). pedal은 페달로 늘어난 음에만 있고 hand보다 길다 */
export interface MmeNoteHeard {
  readonly hand: Rat;
  readonly pedal?: Rat;
}

/** 연주 시각 (연주 시작 = start + dStart, 연주 끝 = start + dur + dEnd) */
export interface MmeNotePlayed {
  readonly dStart: Rat;
  readonly dEnd: Rat;
}

/** 출력할 때 지킬 표기 습관 */
export interface MmeSpellingHints {
  readonly preferRelativeOctave?: boolean;
  readonly defaultLength?: number;
}

export type MmeTrackRole = "melody" | "harmony" | "bass" | "free";

/** 사용자가 쓴 MML 원문. count는 그 글을 쓴 셈(온음표 하나의 틱 수, 없으면 정확한 분수 셈) */
export interface MmeTrackText {
  readonly text: string;
  readonly offset?: Rat;
  readonly count?: number;
}

/** 원문이 없는 트랙에 담아 둔 주석이나 줄바꿈 (at = 그 뒤에 오던 음의 자리) */
export type MmeTrackComment =
  | { readonly kind: "comment"; readonly at: Rat; readonly text: string; readonly memo?: string }
  | { readonly kind: "break"; readonly at: Rat; readonly lines: number };

/** 화음 하나 = 트랙 하나 = MML 채널 하나. 음은 시작 순이고 서로 겹치지 않는다 */
export interface MmeTrack {
  readonly id: string;
  readonly playerId: string;
  readonly name: string;
  readonly color: string;
  readonly colorPinned?: boolean;
  readonly role: MmeTrackRole;
  readonly mute: boolean;
  readonly solo: boolean;
  readonly notes: readonly MmeNote[];
  readonly spelling: MmeSpellingHints;
  readonly mml?: MmeTrackText;
  readonly comments?: readonly MmeTrackComment[];
  readonly commentMemos?: true;
  readonly memoIds?: { readonly text: string; readonly ids: readonly string[] };
  /** 이 트랙만 다른 악기로 연주할 때. 없으면 연주자 악기 */
  readonly instrument?: MmeInstrumentRef;
  /** 3MLE·마비꼬 파일의 채널 볼륨·팬(0~127)과 마비꼬 트랙 보이기 */
  readonly mix?: { readonly volume?: number; readonly pan?: number; readonly visible?: boolean };
  readonly mmiSong?: boolean;
  readonly mmlDialect?: "mabiicco";
  /** 오선보 음자리표. 없으면 자동 */
  readonly staffClef?: "treble" | "bass" | "alto" | "tenor";
  readonly extras?: MmeExtras;
}

/** 원곡(소리·MIDI) 연결. offsetSec = 원곡 시작과 MML 시작의 차이(초) */
export interface MmeSourceRef {
  readonly id: string;
  readonly kind: "audio" | "midi";
  readonly fileName: string;
  readonly offsetSec: number;
  readonly extras?: MmeExtras;
}

export interface MmeSongMeta {
  readonly title: string;
  readonly author: string;
  /** 게임 프로필 id (어느 게임의 곡인지) */
  readonly profileId: string;
  readonly memo?: string;
  readonly extras?: MmeExtras;
}

/** 트랙 하나의 음 묶음 (만든 기록 안) */
export interface MmeMadeNotes {
  readonly trackId: string;
  readonly notes: readonly MmeNote[];
}

/**
 * 만든 기록: 아르페지오·꾸밈음 등 편집 창으로 만든 결과를 되돌리려고 남긴 것. Tool은 도구 이름
 * (읽을 때 madeTools를 주면 그 이름만 받는다)
 */
export interface MmeMadeRecord<Tool extends string = string> {
  readonly id: string;
  readonly tool: Tool;
  readonly options: unknown;
  readonly trackId?: string;
  readonly picked: readonly string[];
  readonly before: readonly MmeMadeNotes[];
  readonly after: readonly MmeMadeNotes[];
  readonly addedTracks?: readonly string[];
  readonly extras?: MmeExtras;
}

export interface MmeSong<Tool extends string = string> {
  readonly meta: MmeSongMeta;
  readonly tempo: readonly MmeTempoEvent[];
  readonly timeSig: readonly MmeTimeSigEvent[];
  readonly markers: readonly MmeMarker[];
  readonly keys?: readonly MmeKeyEvent[];
  readonly players: readonly MmePlayer[];
  readonly tracks: readonly MmeTrack[];
  readonly sources: readonly MmeSourceRef[];
  readonly made?: readonly MmeMadeRecord<Tool>[];
  readonly colorsKept?: boolean;
  /** 합주에서 자리마다 맡을 사람 */
  readonly roles?: readonly MmeSeatRole[];
  readonly extras?: MmeExtras;
}

/** 합주 자리 하나를 맡을 사람. seat은 악보 id(뒤쪽 악보면 "id#2")나 트랙 id */
export interface MmeSeatRole {
  readonly seat: string;
  readonly who: string;
}
