import { joinsPitches, applyVolumes, dbOfVolume, tieChains, volumeForDb, type GameProfile, type Note } from "@mmlce/core";

/**
 * 트랙별 볼륨 (1.1.0-beta.6, 설계_DAW기능_보강.md 9-2·9-3).
 * 듣기 층: 트랙마다 앱에서 들을 때만 더하는 dB. 곡(Song)·MML·곡 검사·WAV에는 닿지 않고, 화면 상태(.mme editor 칸)에 남는다.
 * "v로 옮기기"는 손잡이로 맞춘 dB를 게임 음량 법칙(GameProfile.volumeCurve)으로 그 트랙 음의 v에 굳히고 손잡이를 0으로 돌린다
 */
export const LISTEN_DB_MIN = -30;
export const LISTEN_DB_MAX = 6;
export const LISTEN_DB_STEP = 0.5;

/** 손잡이 값으로 쓸 수 있게: 범위 안, 0.5 dB 칸. 숫자가 아니면 undefined */
export function clampListenDb(raw: unknown): number | undefined {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return undefined;
  const v = Math.round(raw / LISTEN_DB_STEP) * LISTEN_DB_STEP;
  return Math.max(LISTEN_DB_MIN, Math.min(LISTEN_DB_MAX, v));
}

/** 손잡이 값 글: 0 dB, +2.5 dB, −12.0 dB (패널과 믹서 탭이 같이 쓴다) */
export function listenDbText(db: number): string {
  return db === 0 ? "0 dB" : `${db > 0 ? "+" : "−"}${Math.abs(db).toFixed(1)} dB`;
}

/** 0이 아닌 트랙만 남긴 새 표 */
export function withListenDb(map: Readonly<Record<string, number>>, trackId: string, db: number): Readonly<Record<string, number>> {
  const v = clampListenDb(db) ?? 0;
  const { [trackId]: _old, ...rest } = map;
  return v === 0 ? rest : { ...rest, [trackId]: v };
}

/** 엔진에 넘길 표 (게임처럼 듣기면 빈 표) */
export function listenDbMap(map: Readonly<Record<string, number>>, trackIds: readonly string[], gameLike: boolean): ReadonlyMap<string, number> {
  if (gameLike) return new Map();
  return new Map(trackIds.flatMap((id) => (map[id] ? [[id, map[id]!] as const] : [])));
}

export interface MoveToVResult {
  /** 바꾼 트랙 음 (vol만 바뀐다) */
  readonly notes: Note[];
  /** 소리 수 (& 사슬은 하나) */
  readonly count: number;
  /** v가 바뀐 소리 수 */
  readonly changed: number;
  /** v 끝값(최소·최대)에서 멈춰 목표만큼 못 옮긴 소리 수 */
  readonly clamped: number;
  /** 목표 dB와 실제로 옮겨진 평균 dB (소리 나는 음끼리) */
  readonly target: number;
  readonly actual: number;
}

/**
 * 트랙 음의 v를 목표 dB만큼 옮긴다. 소리마다(& 사슬은 첫 음 v) 지금 v의 dB에 목표를 더해 가장 가까운 v로:
 * 음끼리 dB 차이(화음 감쇠 등)를 지킨 채 옮긴다. 무음 v는 그대로 둔다
 */
export function moveToV(notes: readonly Note[], db: number, profile: Pick<GameProfile, "volume" | "volumeCurve"> & Partial<Pick<GameProfile, "tieBendLimit">>): MoveToVResult {
  const { min, max } = profile.volume;
  const byHead = new Map<string, number>();
  let count = 0;
  let changed = 0;
  let clamped = 0;
  let sum = 0;
  let heard = 0;
  const topDb = dbOfVolume(profile, max);
  const lowDb = profile.volumeCurve.find((d) => Number.isFinite(d)) ?? -Infinity;
  for (const chain of tieChains(notes, joinsPitches(profile))) {
    const head = chain[0]!;
    count++;
    const was = dbOfVolume(profile, head.vol);
    if (!Number.isFinite(was)) continue;
    const want = was + db;
    const vol = Math.max(min, Math.min(max, volumeForDb(profile, want)));
    const now = dbOfVolume(profile, vol);
    if ((db > 0 && want > topDb + 0.5) || (db < 0 && want < lowDb - 0.5)) clamped++;
    if (vol !== head.vol) changed++;
    byHead.set(head.id, vol);
    sum += now - was;
    heard++;
  }
  return { notes: applyVolumes(notes, byHead, joinsPitches(profile)), count, changed, clamped, target: db, actual: heard > 0 ? sum / heard : 0 };
}
