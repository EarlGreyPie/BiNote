/**
 * 드럼보로 모아 보기(실험실 drumStaff, 설계_오선보_드럼보_보기.md)의 자리 표. 게임 한도가 아니라 악보 표기 규칙이라 프로필에 두지 않는다.
 * 새 타악기가 생기면 이 표에 한 줄만 더한다. 높이와 상관없이 같은 소리인 악기(큰북·심벌즈)는 자리 하나, 높이마다 다른 부위가 나는 악기(PC 드럼)는 높이마다 자리를 적는다
 */

/** 음표 머리: 둥근 머리, ×, 빗금 친 둥근 머리(림샷), 마름모(라이드 컵), 괄호 친 둥근 머리(고스트) */
export type DrumHead = "normal" | "x" | "slash" | "diamond" | "ghost";

/** 드럼보의 자리 하나. step·octave는 타악기 음자리표를 높은음자리표처럼 읽은 글자 자리다 (f4 = 맨 아래 칸, a5 = 위 첫 덧줄) */
export interface DrumSeat {
  readonly step: "c" | "d" | "e" | "f" | "g" | "a" | "b";
  readonly octave: number;
  readonly head: DrumHead;
  /** 0 = 위 성부(기둥 위, 손으로 치는 것), 1 = 아래 성부(기둥 아래, 발로 치는 것) */
  readonly voice: 0 | 1;
  /** 머리 위에 붙이는 표시: 열린 하이햇 ○, 크래시 초크 */
  readonly mark?: "open" | "choke";
}

/** 높이마다 다른 부위가 나는 악기 */
export interface DrumKit {
  readonly byPitch: Readonly<Record<number, DrumSeat>>;
}

const seat = (at: `${DrumSeat["step"]}${number}`, head: DrumHead, voice: 0 | 1, mark?: DrumSeat["mark"]): DrumSeat => ({
  step: at[0] as DrumSeat["step"],
  octave: Number(at.slice(1)),
  head,
  voice,
  ...(mark ? { mark } : {}),
});

/** 악기 id → 드럼보 자리 */
export const DRUM_STAFF: Readonly<Record<string, DrumSeat | DrumKit>> = {
  "bass-drum": seat("f4", "normal", 1),
  cymbal: seat("a5", "x", 0),
  // PC 마비노기의 "작은북": 높이와 상관없이 같은 소리다. 드럼의 스네어와 같은 자리
  "snare-drum": seat("c5", "normal", 0),
  // PC 마비노기의 "드럼" (pc-drum.ts의 DRUM_PARTS와 같은 15곳). 게임 안내의 음표 표 그대로: o2f = 41
  drum: {
    byPitch: {
      41: seat("f4", "normal", 1), // o2f 베이스 드럼
      43: seat("a4", "normal", 0), // o2g 로우 탐
      45: seat("c5", "normal", 0), // o2a 스네어
      47: seat("c5", "slash", 0), // o2b 스네어 림샷
      48: seat("c5", "x", 0), // o3c 사이드 스틱
      50: seat("c5", "ghost", 0), // o3d 스네어 고스트
      52: seat("d5", "normal", 0), // o3e 미들 탐
      53: seat("e5", "normal", 0), // o3f 하이 탐
      55: seat("g5", "x", 0, "open"), // o3g 오픈 하이햇
      57: seat("g5", "x", 0), // o3a 클로즈 하이햇
      59: seat("d4", "x", 1), // o3b 풋 하이햇
      60: seat("a5", "x", 0), // o4c 크래시
      62: seat("a5", "x", 0, "choke"), // o4d 크래시 초크
      64: seat("f5", "x", 0), // o4e 라이드
      65: seat("f5", "diamond", 0), // o4f 라이드 컵
    },
  },
};

/** 표에 없는 높이의 음: 다른 부위가 쓰지 않는 가운데 줄에 둔다 (음이 악보에서 사라지지 않게) */
const UNKNOWN_SEAT = seat("b4", "normal", 0);

/** 드럼보로 그릴 수 있는 악기인가 */
export function onDrumStaff(canonical: string): boolean {
  return Object.hasOwn(DRUM_STAFF, canonical);
}

/** 그 악기의 그 높이를 그릴 자리. 드럼보 악기가 아니면 undefined */
export function drumSeat(canonical: string | undefined, pitch: number): DrumSeat | undefined {
  if (canonical === undefined || !onDrumStaff(canonical)) return undefined;
  const entry = DRUM_STAFF[canonical]!;
  return "byPitch" in entry ? (entry.byPitch[pitch] ?? UNKNOWN_SEAT) : entry;
}

/** 같은 자리·같은 모양이면 같은 글 (겹친 음을 머리 하나로 그릴 때 견준다) */
export const drumSeatKey = (s: DrumSeat): string => `${s.step}${s.octave}/${s.head}/${s.mark ?? ""}`;

/** 온음 자리 (옥타브 × 7 + 글자 순서) */
export const drumSeatStep = (s: DrumSeat): number => s.octave * 7 + "cdefgab".indexOf(s.step);
