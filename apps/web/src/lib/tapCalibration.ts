/**
 * 실험실 "눌러서 맞추기": 들리는 딸깍에 맞춰 누른 시각으로 화면 싱크 보정(설정 → 재생) 값을 셈한다.
 *
 * 딸깍은 곡 소리와 같은 길(리미터 포함)로 오디오 시계의 정해진 시각 T에 예약한다. 사람이 소리를 듣고 누른 시각은
 * T + (브라우저가 알려 준 지연 + 리미터 지연) + (브라우저가 모르는 지연: 블루투스 무선 구간 등)에 가깝다.
 * 그래서 누른 시각 - T - 자동 지연 = 모자란 지연 = 보정 값. 이미 넣어 둔 보정 값은 셈에 넣지 않는다(지금 값에 끌려가지 않게).
 * 화면과 떼어 둔 순수 함수다 (Vitest로 확인).
 */

/** 딸깍 빠르기 (분당). 분당 100 = 0.6초마다 */
export const TAP_BPM = 100;
/** 딸깍 사이(초) */
export const TAP_INTERVAL = 60 / TAP_BPM;
/** 딸깍 수 */
export const TAP_COUNT = 12;
/** 박자를 잡는 동안이라 버리는 처음 딸깍 수 */
export const TAP_WARMUP = 4;
/** 가운데 값에서 이만큼(초) 넘게 벗어난 누름은 버린다 */
export const TAP_OUTLIER = 0.06;
/** 버리고 남은 누름이 이보다 적으면 실패 */
export const TAP_MIN_KEPT = 6;
/** 흔들림(가운데 절대 편차)이 이만큼(초) 넘으면 실패 */
export const TAP_MAX_SPREAD = 0.04;
/**
 * 첫 딸깍은 박자를 모른 채 듣고 누르므로 반응 시간만큼 늦게 누른다(보통 0.15-0.35초). 첫 누름에서 이만큼 빼서
 * 모자란 지연을 어림한다
 */
export const TAP_FIRST_REACTION = 0.25;
/**
 * 첫 딸깍을 예약한 오디오 시각에서 이만큼(초)도 지나기 전에 누른 것은 들은 뒤 누른 것이 아니므로 어림에 쓰지 않는다.
 * 자동 지연을 빼기 전 시각으로 본다: 소리는 예약 시각보다 먼저 날 수 없으니, 브라우저가 지연을 실제보다 크게 알려
 * 자동 지연을 뺀 값이 −가 되어도 첫 누름은 그대로 어림에 쓴다 (빼면 다음 누름이 한 박 밀려 짝지어진다)
 */
export const TAP_FIRST_MIN = 0.05;
/** 어림한 지연에서 이만큼(초) 안의 누름만 짝짓는다. 딸깍 사이(0.6초)의 반이라 한 누름이 두 딸깍에 걸리지 않는다 */
export const TAP_WINDOW = TAP_INTERVAL / 2;
/** 첫 누름 어림이 이보다 크면(초) 범위 밖으로 보고 실패 (숫자 칸 끝 1초 + 반응 시간) */
export const TAP_ANCHOR_MAX = 1 + TAP_FIRST_REACTION;
/** 보정 값 단위(ms) */
export const TAP_STEP_MS = 10;
/** 보정 값 범위(ms): 설정 숫자 칸과 같다 */
export const SYNC_MIN_MS = -1000;
export const SYNC_MAX_MS = 1000;

/** 화면 싱크 보정 값(ms)을 숫자 칸 범위로 자르고 정수로 */
export function clampSync(ms: number): number {
  return Math.min(SYNC_MAX_MS, Math.max(SYNC_MIN_MS, Math.round(ms)));
}

/** 딸깍 예약 시각(오디오 시각, 초). start에서 시작해 TAP_INTERVAL마다 count개 */
export function tapClickTimes(start: number, count = TAP_COUNT, interval = TAP_INTERVAL): number[] {
  return Array.from({ length: count }, (_, i) => start + i * interval);
}

/** 눌러서 맞추기가 엔진에서 쓰는 것 (Engine이 채운다) */
export interface TapEngine {
  /** 오디오를 켜고 오디오 차례 번호를 돌려준다 (못 켜면 undefined) */
  tapStart(): Promise<number | undefined>;
  /** 지금 오디오 시각·performance 시각·자동 지연·차례 번호 (오디오가 돌지 않으면 undefined) */
  tapClock(): { audio: number; ms: number; auto: number; generation: number } | undefined;
  tapClick(at: number, accent: boolean): void;
  clearClicks(): void;
}

/** 한 번 누름: 누른 오디오 시각과, 그때 자동으로 쓰던 지연(브라우저가 알려 준 지연 + 리미터 지연, 사용자 보정 뺌) */
export interface Tap {
  at: number;
  auto: number;
}

export type TapResult =
  | { ok: true; offsetMs: number; spreadMs: number; kept: number }
  /** few: 짝지은 누름이 모자람. uneven: 흔들림이 큼 */
  | { ok: false; reason: "few" | "uneven"; kept: number };

function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/**
 * 모자란 지연의 어림(초): 첫 딸깍 뒤 처음 누른 것 - 반응 시간. 딸깍이 0.6초마다라 누름만 보면 0.6초 차이가 구별되지 않으므로
 * (0.45초 늦은 것과 0.15초 이른 것이 같아 보임) 박자를 모르는 첫 누름으로 몇 번째 딸깍인지 정한다. 쓸 누름이 없으면 undefined
 */
export function tapAnchor(clicks: readonly number[], taps: readonly Tap[]): number | undefined {
  const first = clicks[0];
  if (first === undefined) return undefined;
  for (const tap of taps) {
    if (tap.at - first >= TAP_FIRST_MIN) return tap.at - tap.auto - first - TAP_FIRST_REACTION;
  }
  return undefined;
}

/**
 * 누른 시각을 딸깍에 짝짓는다: 누름마다 (누른 시각 - 자동 지연 - 딸깍)이 어림(anchor)에서 TAP_WINDOW 안에 드는 딸깍.
 * 한 딸깍에 누름이 여럿이면 처음 것만 쓴다(두 번 누름). 짝이 없는 누름은 버린다. 돌려주는 것은 딸깍 번호마다 모자란 지연(초)
 */
export function pairTaps(clicks: readonly number[], taps: readonly Tap[], anchor = tapAnchor(clicks, taps)): Map<number, number> {
  const out = new Map<number, number>();
  if (anchor === undefined) return out;
  for (const tap of taps) {
    const heard = tap.at - tap.auto;
    clicks.forEach((t, i) => {
      const gap = heard - t;
      if (gap >= anchor - TAP_WINDOW && gap < anchor + TAP_WINDOW && !out.has(i)) out.set(i, gap);
    });
  }
  return out;
}

/**
 * 누름으로 보정 값을 셈한다. 처음 TAP_WARMUP 딸깍에 짝지은 누름은 버리고, 가운데 값에서 TAP_OUTLIER 넘게 벗어난 것도 버린다.
 * 남은 것이 TAP_MIN_KEPT보다 적거나 흔들림이 TAP_MAX_SPREAD를 넘으면 실패(다시 해 달라고 한다).
 * 보정 값 = 남은 것의 가운데 값, 10ms 단위로 반올림, 숫자 칸 범위로 자름
 */
export function tapResult(clicks: readonly number[], taps: readonly Tap[]): TapResult {
  const anchor = tapAnchor(clicks, taps);
  // 첫 누름이 숫자 칸 범위를 훨씬 넘게 늦으면 몇 번째 딸깍인지 믿을 수 없다
  if (anchor !== undefined && anchor > TAP_ANCHOR_MAX) return { ok: false, reason: "few", kept: 0 };
  const paired = pairTaps(clicks, taps, anchor);
  const gaps = [...paired].filter(([i]) => i >= TAP_WARMUP).map(([, g]) => g);
  if (gaps.length < TAP_MIN_KEPT) return { ok: false, reason: "few", kept: gaps.length };
  const mid = median(gaps);
  const kept = gaps.filter((g) => Math.abs(g - mid) <= TAP_OUTLIER);
  if (kept.length < TAP_MIN_KEPT) return { ok: false, reason: "uneven", kept: kept.length };
  const center = median(kept);
  const spread = median(kept.map((g) => Math.abs(g - center)));
  if (spread > TAP_MAX_SPREAD) return { ok: false, reason: "uneven", kept: kept.length };
  const offsetMs = clampSync(Math.round((center * 1000) / TAP_STEP_MS) * TAP_STEP_MS);
  return { ok: true, offsetMs, spreadMs: Math.round(spread * 1000), kept: kept.length };
}

/**
 * 누른 이벤트의 오디오 시각. eventMs는 event.timeStamp(누른 때의 performance 시각), nowAudio·nowMs는 지금 읽은 오디오 시계와
 * performance.now(). 처리가 밀린 만큼(이벤트가 늦게 온 만큼) 앞당긴다. 이벤트 시각이 이상하면(미래·1초 넘게 지남) 지금 시각을 쓴다
 */
export function tapAudioTime(eventMs: number, nowAudio: number, nowMs: number): number {
  const late = (nowMs - eventMs) / 1000;
  if (!Number.isFinite(late) || late < 0 || late > 1) return nowAudio;
  return nowAudio - late;
}

/** 지금까지 들렸을 딸깍 수 (남은 횟수를 보여 주려고). heardNow = 오디오 시계 - 자동 지연 */
export function clicksHeard(clicks: readonly number[], heardNow: number): number {
  return clicks.filter((t) => t <= heardNow).length;
}

/**
 * 보고 확인 단계에서 딸깍을 몇 초 앞까지 예약할지. 보정이 −로 크면(lag < 0) 점은 딸깍 예약 시각보다 먼저 켜져야 하므로
 * 그만큼 더 앞까지 넣어 둔다 (lag는 자동 지연 + 보정, 초)
 */
export function tapLookahead(lag: number): number {
  return 0.4 + Math.max(0, -lag);
}

/**
 * 보고 확인 단계: 깜박이는 점을 켤지. 딸깍이 at(오디오 시각)에 났고 지금 오디오 시계가 now, 보정을 넣은 지연이 lag면
 * 재생선과 같은 셈(now - lag)으로 딸깍이 들린 뒤 FLASH초 동안 켠다
 */
export const TAP_FLASH = 0.09;
export function flashOn(clicks: readonly number[], now: number, lag: number): boolean {
  const heard = now - lag;
  return clicks.some((t) => heard >= t && heard < t + TAP_FLASH);
}

/**
 * 보정 값이 0이 아닐 때 출력이 바뀌면(헤드셋 연결·끊김) "다시 맞춰 보세요" 안내를 낼지.
 * 실험실 기능이라 실험실을 켰을 때만
 */
export function syncRecheckHint(labsOn: boolean, outputChanged: boolean, syncOffsetMs: number): boolean {
  return labsOn && outputChanged && syncOffsetMs !== 0;
}
