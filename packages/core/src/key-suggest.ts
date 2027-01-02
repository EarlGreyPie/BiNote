import { rat, toFloat, type Rat } from "./rat.js";
import { keyScale } from "./key.js";
import { correlation, fifthsOf } from "./mode.js";

/**
 * 조표 제안 (실험실 keySuggest): 조표가 없는 곡의 음을 보고 조표를 추정한다. 여기는 계산만 하고 곡은 바꾸지 않는다.
 * 조표는 올림표·내림표 개수만 뜻하므로 장조인지 단조인지는 정하지 않는다. guessKeys(mode.ts)는 으뜸음과 장·단을 고르는 다른 계산이다
 */
export interface KeySuggestion {
  /** 가장 잘 맞는 조표 (♭5~#6) */
  readonly fifths: number;
  /** 두 번째로 잘 맞는 조표 */
  readonly alt: number;
  /** 앞섬: 1등 점수 − 2등 점수 */
  readonly lead: number;
  /** 알림을 띄울 만큼 확실한지 (앞섬과 길이가 모두 충분할 때) */
  readonly sure: boolean;
}

/**
 * 기준 숫자 (설계_조표_제안.md 2.4에서 재서 정한 값. 게임 한도가 아니다).
 * 앞섬 0.2 이상이면 팝·민요에서 99%쯤 맞았고, 음이 있는 길이가 온음표 8개보다 짧으면 정확도가 떨어져 확실하지 않은 것으로 본다
 */
export const KEY_SUGGEST: { readonly sureLead: number; readonly minSpan: Rat; readonly minNotes: number } = { sureLead: 0.2, minSpan: rat(8), minNotes: 16 };

// 조마다의 음 비중 (으뜸음 자리부터). Temperley가 Kostka-Payne 화성 교재의 곡에서 센 값
const MAJOR = [0.748, 0.06, 0.488, 0.082, 0.67, 0.46, 0.096, 0.715, 0.104, 0.366, 0.057, 0.4];
const MINOR = [0.712, 0.084, 0.474, 0.618, 0.049, 0.46, 0.105, 0.747, 0.404, 0.067, 0.133, 0.33];

const pc = (x: number) => ((x % 12) + 12) % 12;

/**
 * 조표 12개의 점수를 매겨 1등과 2등을 준다. 점수 = 장조와 나란한 단조 가운데 더 닮은 쪽의 상관 + 음계 안에 든 음 길이의 비율.
 * 점수가 같으면 올림표·내림표가 적은 조표가 먼저다. 음이 너무 적으면 undefined.
 * 길이는 실수로 더한다: 비중만 재고 곡에 돌려놓지 않으며, 분모가 제각각인 음 길이(c7, c11, c13 …)를 분수로 더하면 Rat의 정수 범위를 넘어 예외가 난다
 */
export function suggestKeySignature(notes: readonly { readonly pitch: number; readonly start: Rat; readonly dur: Rat }[]): KeySuggestion | undefined {
  if (notes.length < KEY_SUGGEST.minNotes) return undefined;
  const hist: number[] = Array(12).fill(0);
  let from = Infinity;
  let to = -Infinity;
  for (const n of notes) {
    const start = toFloat(n.start);
    const dur = toFloat(n.dur);
    hist[pc(n.pitch)]! += dur;
    from = Math.min(from, start);
    to = Math.max(to, start + dur);
  }
  const total = hist.reduce((a, b) => a + b, 0);
  if (total <= 0) return undefined;
  const like = (shape: readonly number[], tonic: number) => correlation(hist, hist.map((_, i) => shape[pc(i - tonic)]!));
  const scored = Array.from({ length: 12 }, (_, tonic) => {
    const fifths = fifthsOf(tonic, "major");
    const inside = keyScale(fifths).reduce((a, p) => a + hist[p]!, 0) / total;
    const score = Math.max(like(MAJOR, tonic), like(MINOR, pc(tonic + 9))) + inside;
    // 더하는 차례에 따라 생기는 실수 오차로 같은 점수가 갈리지 않게 한다
    return { fifths, score: Math.round(score * 1e9) / 1e9 };
  }).sort((a, b) => b.score - a.score || Math.abs(a.fifths) - Math.abs(b.fifths) || b.fifths - a.fifths);
  const [first, second] = [scored[0]!, scored[1]!];
  const lead = first.score - second.score;
  return { fifths: first.fifths, alt: second.fifths, lead, sure: lead >= KEY_SUGGEST.sureLead && to - from >= toFloat(KEY_SUGGEST.minSpan) - 1e-9 };
}
