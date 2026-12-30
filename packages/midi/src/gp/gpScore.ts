/**
 * 기타 프로 악보의 중간 모양. 파일을 읽는 쪽(apps/web/src/lib/gpRead.ts)이 이 모양으로 바꿔 주고, 펼치기(gpUnroll.ts)와
 * 음으로 바꾸기(gpAnalysis.ts)는 이것만 본다. 읽는 라이브러리를 바꿔도 여기와 그 뒤는 그대로다. 다른 패키지를 불러오지 않는다
 */

/** 적힌 음표 길이. type: 1(온음표)·2·4·8…, 겹온음표처럼 온음표보다 길면 음수(-2 = 온음표 2개) */
export interface GpDuration {
  readonly type: number;
  readonly dots: number;
  /** 잇단음: normal개 자리에 actual개 (셋잇단 = 3, 2) */
  readonly tuplet?: { readonly actual: number; readonly normal: number };
}

export type GpDynamic = "ppp" | "pp" | "p" | "mp" | "mf" | "f" | "ff" | "fff";

/** 벤딩 곡선의 점. at: 음 길이에서의 자리(0~1), semitones: 올린 높이 (소수 = 반음보다 좁음) */
export interface GpBendPoint {
  readonly at: number;
  readonly semitones: number;
}

export type GpHarmonicType = "natural" | "artificial" | "pinch" | "tap" | "semi" | "feedback";

export interface GpNote {
  /** 줄 (1 = 가장 높은 줄). 줄 없는 트랙과 드럼은 없다 */
  readonly string?: number;
  readonly fret?: number;
  /** 누른 자리의 높이 (개방현 + 카포 + 프렛, 하모닉스를 치지 않았을 때). 드럼은 MIDI 드럼 번호 */
  readonly pitch: number;
  /** 드럼: MIDI 번호로는 나뉘지 않는 치는 방법 (고스트는 ghost) */
  readonly stroke?: "rim-shot" | "choke";
  /** 앞 음에 붙임줄로 이어진 음 */
  readonly tie?: boolean;
  /** 뮤트 음 (x): 높이가 없다 */
  readonly dead?: boolean;
  readonly letRing?: boolean;
  readonly ghost?: boolean;
  readonly accent?: "normal" | "heavy";
  readonly staccato?: boolean;
  readonly palmMute?: boolean;
  readonly bend?: readonly GpBendPoint[];
  readonly slideIn?: "below" | "above";
  /** next: 다음 음으로 (shift·legato), pick: 피크 슬라이드 */
  readonly slideOut?: "next" | "up" | "down" | "pick";
  /** 해머링·풀링으로 같은 줄 다음 음에 이어진다 */
  readonly hammer?: boolean;
  /** pitch: 실제로 울리는 높이 */
  readonly harmonic?: { readonly type: GpHarmonicType; readonly pitch: number };
  readonly vibrato?: boolean;
  /** pitch: 번갈아 칠 높이, length: 음 하나 길이 (16 = 16분음표) */
  readonly trill?: { readonly pitch: number; readonly length: number };
}

/** 박에 붙은 주법 가운데 옮기지 않는 것 */
export type GpBeatEffect = "vibrato" | "whammy" | "tap" | "slap" | "pop" | "wah" | "fade" | "pick" | "strum" | "crescendo" | "ornament";

export interface GpBeat {
  readonly dur: GpDuration;
  /** 비어 있으면 쉼표 */
  readonly notes: readonly GpNote[];
  /** 꾸밈음 박: 자리를 차지하지 않는다. bend = 벤딩 꾸밈음 */
  readonly grace?: "before" | "on" | "bend";
  readonly dynamic?: GpDynamic;
  /** 트레몰로 피킹 음 하나 길이 (32 = 32분음표) */
  readonly tremolo?: number;
  readonly effects?: readonly GpBeatEffect[];
}

/** 이동 표시 */
export type GpDirection =
  | "fine" | "segno" | "segnoSegno" | "coda" | "doubleCoda" | "daCoda" | "daDoubleCoda"
  | "dc" | "dcCoda" | "dcDoubleCoda" | "dcFine"
  | "ds" | "dsCoda" | "dsDoubleCoda" | "dsFine"
  | "dss" | "dssCoda" | "dssDoubleCoda" | "dssFine";

export interface GpTempo {
  /** 마디 안의 자리 (박자표대로의 마디 길이에서 0~1) */
  readonly ratio: number;
  readonly bpm: number;
  /** 다음 템포까지 서서히 바뀜 */
  readonly linear?: boolean;
}

export interface GpBar {
  readonly beats: number;
  readonly unit: number;
  /** 못갖춘마디: 길이는 든 음만큼 */
  readonly anacrusis?: boolean;
  readonly repeatStart?: boolean;
  /** 도돌이표 끝: 모두 몇 번 치는지 (2 이상) */
  readonly repeatEnd?: number;
  /** 끝맺음 괄호: 1번 = 1, 2번 = 2, 3번 = 4 … 을 더한 값 */
  readonly endings?: number;
  readonly directions?: readonly GpDirection[];
  readonly section?: string;
  readonly tempos?: readonly GpTempo[];
  readonly fifths: number;
  /** 스윙 표시 (셋잇단 느낌 등) */
  readonly swing?: boolean;
}

/** 보표 하나. 보표가 둘인 트랙(피아노)은 group이 같은 둘로 나뉜다 */
export interface GpTrack {
  readonly group: string;
  readonly name: string;
  /** GM 악기 번호 (0~127) */
  readonly program: number;
  readonly drum: boolean;
  /** 개방현 높이 (1번 = 가장 높은 줄부터, 카포 빼고). 줄이 없으면 빈 목록 */
  readonly strings: readonly number[];
  readonly capo: number;
  /** [마디][성부] = 박 */
  readonly bars: readonly (readonly (readonly GpBeat[])[])[];
}

export interface GpScore {
  /** 화면에 보일 형식 이름 (Guitar Pro 5 등) */
  readonly format: string;
  readonly title: string;
  readonly bars: readonly GpBar[];
  readonly tracks: readonly GpTrack[];
}
