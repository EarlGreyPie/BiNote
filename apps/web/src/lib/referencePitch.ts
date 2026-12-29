/** 원곡 음높이 조절 한도: 반음 ±12, 센트 ±50 */
export const PITCH_SEMITONES = 12;
export const PITCH_CENTS = 50;

/** 원곡 음높이 조절 (원곡마다 기억한다). 둘 다 0이면 없는 것과 같다 */
export interface ReferencePitch {
  readonly semitones: number;
  readonly cents: number;
}

export const NO_PITCH: ReferencePitch = { semitones: 0, cents: 0 };

const within = (v: unknown, limit: number): number => {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : 0;
  // -0이 나오지 않게 (파일과 비교 글에 "-0"으로 남지 않는다)
  return Math.min(limit, Math.max(-limit, n)) || 0;
};

/** 적힌 값이나 입력한 값을 한도 안의 정수로 맞춘다. 숫자가 아니면 0 */
export function clampPitch(semitones: unknown, cents: unknown): ReferencePitch {
  return { semitones: within(semitones, PITCH_SEMITONES), cents: within(cents, PITCH_CENTS) };
}

/** 반음 단위 소수로 (소리와 소리 지도가 쓴다) */
export function pitchShift(p: ReferencePitch): number {
  return p.semitones + p.cents / 100;
}

/** 원곡을 어떻게 들려줄지: 느릴 때 음높이를 지킬지, 몇 반음 옮길지 */
export interface ReferenceTone {
  readonly keep: boolean;
  readonly shift: number;
}

/** 늘이는 노드로 재생해야 하는지. 아니면 지금까지처럼 테이프 방식(AudioBufferSource)이다 */
export function needsStretch(rate: number, tone: ReferenceTone): boolean {
  return tone.shift !== 0 || (tone.keep && rate !== 1);
}
