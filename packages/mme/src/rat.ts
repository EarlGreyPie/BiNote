/**
 * 온음표 단위 분수. .mme는 음 위치·길이를 정수 tick이 아니라 {n, d} 분수로 적는다.
 * 읽기에 필요한 만큼만 둔다 (만들기·비교·더하기). 값은 늘 약분하고 분모는 양수다
 */
export interface Rat {
  readonly n: number;
  readonly d: number;
}

export const ZERO: Rat = Object.freeze({ n: 0, d: 1 });

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

function safe(x: number): number {
  if (!Number.isSafeInteger(x)) throw new RangeError(`분수 값이 안전한 정수 범위를 넘었습니다: ${x}`);
  return x;
}

/** n/d를 약분한 분수. 분모가 0이거나 안전한 정수가 아니면 RangeError */
export function rat(n: number, d = 1): Rat {
  if (d === 0) throw new RangeError("분모가 0입니다");
  safe(n);
  safe(d);
  if (n === 0) return ZERO;
  const g = gcd(n, d);
  const sign = d < 0 ? -1 : 1;
  return { n: (sign * n) / g, d: (sign * d) / g };
}

function bigGcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a;
  while (b !== 0n) [a, b] = [b, a % b];
  return a === 0n ? 1n : a;
}

function fromBig(x: bigint): number {
  const n = Number(x);
  if (!Number.isSafeInteger(n) || BigInt(n) !== x) throw new RangeError(`분수 값이 안전한 정수 범위를 넘었습니다: ${x}`);
  return n;
}

/** a + b. 중간 곱만 넘치면 BigInt로 정확히 다시 세고, 약분해도 넘치면 RangeError */
export function add(a: Rat, b: Rat): Rat {
  const g = gcd(a.d, b.d);
  const left = a.n * (b.d / g);
  const right = b.n * (a.d / g);
  const d = (a.d / g) * b.d;
  if (Number.isSafeInteger(left) && Number.isSafeInteger(right) && Number.isSafeInteger(left + right) && Number.isSafeInteger(d)) return rat(left + right, d);
  const bn = BigInt(a.n) * BigInt(b.d / g) + BigInt(b.n) * BigInt(a.d / g);
  const bd = BigInt(a.d / g) * BigInt(b.d);
  const bg = bigGcd(bn, bd);
  return rat(fromBig(bn / bg), fromBig(bd / bg));
}

/** 크기 비교 (-1, 0, 1). 예외를 던지지 않는다 */
export function cmp(a: Rat, b: Rat): number {
  if (a.d === b.d) return a.n < b.n ? -1 : a.n > b.n ? 1 : 0;
  const g = gcd(a.d, b.d);
  const left = a.n * (b.d / g);
  const right = b.n * (a.d / g);
  if (Number.isSafeInteger(left) && Number.isSafeInteger(right)) return left < right ? -1 : left > right ? 1 : 0;
  const bl = BigInt(a.n) * BigInt(b.d / g);
  const br = BigInt(b.n) * BigInt(a.d / g);
  return bl < br ? -1 : bl > br ? 1 : 0;
}
