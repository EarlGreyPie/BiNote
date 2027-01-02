import type { TakeKey } from "../midiRecord";

/** 녹음기가 받은 건반 그대로 (곡 초). 반복해도 접지 않아, 두 번째 바퀴는 구간 끝을 지난 시각이다 */
export interface RawKey {
  readonly pitch: number;
  readonly velocity: number;
  readonly on: number;
  readonly off: number;
  /** 페달로 이어졌으면 손을 뗀 시각 */
  readonly release?: number;
}

/** 녹음 구간 (곡 초). early는 다음 바퀴(또는 구간)의 첫 음으로 볼 만큼 일찍 친 폭: 격자 반 칸 */
export interface LapWindow {
  readonly from: number;
  readonly to: number;
  /** 구간 처음 앞에서 받아 주는 폭 (앞 마디의 템포로 잰 격자 반 칸) */
  readonly earlyStart: number;
  /** 구간 끝 앞에서 다음 바퀴로 넘기는 폭 (구간 끝의 템포로 잰 격자 반 칸) */
  readonly earlyEnd: number;
  /** 되풀이하는지. 아니면 한 바퀴만 받는다 */
  readonly repeat: boolean;
}

export interface Lap {
  /** 몇 번째 바퀴인지 (0부터) */
  readonly index: number;
  /** 곡 위치(온음표)로 바꾼 건반. 모두 구간 안이다 */
  readonly keys: TakeKey[];
  /** 구간 끝까지 돌았는지 (아니면 치다 멈춘 바퀴) */
  readonly complete: boolean;
}

/** 계산 오차로 경계 바로 위의 건반이 앞 바퀴로 가지 않게 하는 폭 (초) */
const EPS = 1e-6;

/** 지금 몇 번째 바퀴인지 (0부터). 앞 마디를 듣는 동안과 반복하지 않을 때는 0 */
export function lapAt(seconds: number, w: LapWindow): number {
  return w.repeat ? Math.max(0, Math.floor((seconds - w.from + EPS) / (w.to - w.from))) : 0;
}

/**
 * 받은 건반을 바퀴로 나눈다. 바퀴의 시작은 그때그때 더해 가지 않고 늘 `구간 처음 + 번호 × 구간 길이`로 셈해, 여러 바퀴를 돌아도
 * 오차가 쌓이지 않는다. 자리는 초로 나눈 뒤 곡 위치로 바꾸므로(toWhole) 구간 안에서 템포가 바뀌어도 맞는다.
 * - 구간 처음보다 조금(earlyStart) 일찍 친 건반은 첫 바퀴의 첫 자리로 받고, 더 앞의 것은 버린다
 * - 구간 끝 직전(earlyEnd)에 친 건반은 다음 바퀴의 첫 음이다. 다음 바퀴가 시작하지 않았으면(한 번만 녹음, 또는 그 전에 멈춤) 버린다
 * - 누른 채(또는 페달로) 경계를 넘은 건반은 구간 끝에서 끊고 그 바퀴 것으로 둔다. 다음 바퀴에 새 음은 생기지 않는다
 * - 한 음도 치지 않은 바퀴는 돌려주지 않는다
 * heardTo: 멈춘 순간 들리던 시각
 */
export function splitLaps(keys: readonly RawKey[], w: LapWindow, heardTo: number, toWhole: (seconds: number) => number): Lap[] {
  const length = w.to - w.from;
  if (!(length > 0)) return [];
  const laps = new Map<number, TakeKey[]>();
  for (const key of keys) {
    const at = key.on - w.from;
    if (at < -w.earlyStart - EPS) continue;
    let lap = Math.max(0, Math.floor((at + EPS) / length));
    if (at - lap * length > length - w.earlyEnd - EPS) lap++;
    const start = w.from + lap * length;
    if (lap > 0 && (!w.repeat || heardTo < start)) continue;
    const inLap = (seconds: number) => Math.min(length, Math.max(0, seconds - start));
    const on = inLap(key.on);
    const off = Math.max(on, inLap(key.off));
    const release = key.release === undefined ? off : Math.max(on, inLap(key.release));
    const place = (seconds: number) => toWhole(w.from + seconds);
    const list = laps.get(lap) ?? [];
    list.push({ pitch: key.pitch, velocity: key.velocity, on: place(on), off: place(off), ...(release < off ? { release: place(release) } : {}) });
    laps.set(lap, list);
  }
  return [...laps]
    .sort(([a], [b]) => a - b)
    .map(([index, list]) => ({ index, keys: list.sort((a, b) => a.on - b.on), complete: heardTo >= w.from + (index + 1) * length - w.earlyEnd - EPS }));
}
