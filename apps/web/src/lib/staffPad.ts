/**
 * 오선보 화면 입력판(입력 4단계)의 건반 셈. 두 옥타브(+ 위 도) 건반: 흰 건반 15개, 검은 건반 10개.
 * 누른 높이는 조표를 보지 않고 그대로 보낸다 (MIDI 건반과 같음)
 */

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const BLACK = new Set([1, 3, 6, 8, 10]);

export interface PadKey {
  readonly pitch: number;
  /** MML 표기 (o4c 등) */
  readonly name: string;
  readonly black: boolean;
  /** 흰 건반 칸 자리 (0부터). 검은 건반은 두 흰 건반 사이 (경계 자리) */
  readonly x: number;
}

/** base(도)부터 두 옥타브와 위 도까지의 건반. 0-127 밖은 뺀다 */
export function padKeys(base: number): PadKey[] {
  const out: PadKey[] = [];
  let white = 0;
  for (let i = 0; i <= 24; i++) {
    const pitch = base + i;
    if (pitch < 0 || pitch > 127) continue;
    const pc = ((pitch % 12) + 12) % 12;
    const black = BLACK.has(pc);
    const name = `o${Math.floor(pitch / 12) - 1}${NAMES[pc]!.toLowerCase().replace("#", "+")}`;
    out.push({ pitch, name, black, x: black ? white : white++ });
  }
  return out;
}

/**
 * 건반 아래 옥타브의 도. 맞출 높이(around)가 지금 건반(base부터 두 옥타브) 안이면 그대로, 밖이면 그 높이가 아래 옥타브에 들게 옮긴다.
 * 0-96 안 (위 도가 127을 넘지 않는 가장 높은 도)
 */
export function padOctaveFor(around: number, base: number): number {
  if (around >= base && around <= base + 24) return base;
  const c = Math.floor(around / 12) * 12;
  return Math.max(0, Math.min(96, c));
}
